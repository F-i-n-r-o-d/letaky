from __future__ import annotations

from datetime import date, timedelta
import os
import re
from urllib.parse import urljoin

from .base import FlyerProbe, ScrapedFlyer, ScrapedPage, StoreScraper, make_stable_flyer_id
from .pdf_utils import optimize_image_bytes_to_webp, render_pdf_bytes_to_webp

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "cs-CZ,cs;q=0.9,en;q=0.8",
}

PUBLITAS_PID_RE = re.compile(r"/\d+/(\d+)/pages/")

# Parsuje např. "Od pondělí 21. 12. do čtvrtka 24. 12. 2026" z meta description
ALBERT_VALIDITY_RE = re.compile(
    r"od\s+\S+\s+(\d{1,2})\.\s*(\d{1,2})\.\s*(?:(\d{4}))?\s+do\s+\S+\s+(\d{1,2})\.\s*(\d{1,2})\.\s*(?:(\d{4}))?",
    re.IGNORECASE,
)


def get_candidate_iso_weeks(today: date | None = None) -> list[int]:
    """
    Vrátí seznam ISO týdnů pro prozkoumání: minulý, aktuální a příští týden (bez duplicit).
    Korektně zvládá přelom roku (týden 52/53 -> 01).
    """
    ref = today or date.today()
    weeks: list[int] = []
    for delta in (-7, 0, 7):
        w = (ref + timedelta(days=delta)).isocalendar().week
        if w not in weeks:
            weeks.append(w)
    return weeks


def build_albert_hm_base_url(iso_week: int) -> str:
    return f"https://letaky.albert.cz/{iso_week:02d}hm_akcni_letak"


def extract_publitas_pid(spreads_payload: list | dict) -> int:
    """
    Vytáhne monotónně rostoucí Publitas publication ID (pId) z cest obrázků v `spreads.json`.
    Vyšší pId = novější publikovaný leták (zabrání vytažení rok starého letáku na přelomu roku).
    """
    spreads = spreads_payload if isinstance(spreads_payload, list) else spreads_payload.get("spreads", [])
    for spread in spreads:
        if not isinstance(spread, dict):
            continue
        for page in spread.get("pages", []):
            if not isinstance(page, dict):
                continue
            images = page.get("images") or {}
            for val in images.values():
                if isinstance(val, str):
                    m = PUBLITAS_PID_RE.search(val)
                    if m:
                        return int(m.group(1))
    return 0


def extract_publitas_page_urls(
    spreads_payload: list | dict,
    base_host: str = "https://letaky.albert.cz",
) -> list[str]:
    """
    Extrahuje seřazený seznam absolutních URL obrázků stránek z Publitas `spreads.json`.
    Podporuje jak relativní cesty (`/90263/3621412/pages/...`), tak plné `https://` URL.
    """
    spreads = spreads_payload if isinstance(spreads_payload, list) else spreads_payload.get("spreads", [])
    urls: list[str] = []

    for spread in spreads:
        if not isinstance(spread, dict):
            continue
        for page in spread.get("pages", []):
            if not isinstance(page, dict):
                continue
            images = page.get("images") or {}
            best = (
                images.get("at1200")
                or images.get("at1600")
                or images.get("at1000")
                or images.get("at800")
                or page.get("image")
            )
            if isinstance(best, str) and best.strip():
                urls.append(urljoin(base_host.rstrip("/") + "/", best.strip()))
    return urls


def parse_albert_validity_dates(html: str, today: date | None = None) -> tuple[str | None, str | None]:
    """Vytáhne platnost letáku (valid_from, valid_to) z meta description na `/page/1`."""
    m = ALBERT_VALIDITY_RE.search(html)
    if not m:
        return None, None
    ref = today or date.today()
    d1, m1, y1, d2, m2, y2 = m.groups()
    year_to = int(y2) if y2 else ref.year
    if y1:
        year_from = int(y1)
    else:
        # Přelom roku: např. 29. 12. – 4. 1. 2027 -> year_from = 2026
        year_from = year_to - 1 if int(m1) > int(m2) else year_to
    try:
        return (
            date(year_from, int(m1), int(d1)).isoformat(),
            date(year_to, int(m2), int(d2)).isoformat(),
        )
    except ValueError:
        return None, None


def _normalize_publitas_base(url: str) -> str:
    clean = url.split("#")[0].split("?")[0].rstrip("/")
    clean = re.sub(r"/page/\d+$", "", clean)
    clean = re.sub(r"/spreads\.json$", "", clean)
    return clean


def _is_manual_specific_url(url: str) -> bool:
    """Rozliší, zda uživatel zadal přímý leták (`letaky.albert.cz/...` nebo `.pdf`), nikoliv obecný rozcestník."""
    lower = url.lower().strip()
    if not lower:
        return False
    if lower.split("?")[0].endswith(".pdf"):
        return True
    if "letaky.albert.cz/" in lower or "publitas.com/" in lower:
        return True
    return False


class AlbertHypermarketScraper(StoreScraper):
    store_id = "albert-hypermarket"
    store_name = "Albert Hypermarket"
    subtitle = "Celorepublikový týdenní leták"
    brand_color = "#0085CA"

    landing_url = "https://www.albert.cz/aktualni-letaky"

    def _discover_latest_publitas(self, client, specific_url: str | None = None) -> tuple[str, int, list, int | None]:
        """
        Vrátí `(clean_base_url, pid, spreads_json, iso_week)` pro nejnovější dostupný Albert HM leták.
        """
        if specific_url:
            clean_base = _normalize_publitas_base(specific_url)
            resp = client.get(f"{clean_base}/spreads.json")
            resp.raise_for_status()
            payload = resp.json()
            pid = extract_publitas_pid(payload)
            m = re.search(r"/(\d{2})hm_", clean_base, re.IGNORECASE)
            week_num = int(m.group(1)) if m else None
            return clean_base, pid, payload, week_num

        # Automatický týdenní probe přes `https://letaky.albert.cz/{WW}hm_akcni_letak/spreads.json`
        candidates: list[tuple[int, int, str, list]] = []
        for week in get_candidate_iso_weeks():
            base_url = build_albert_hm_base_url(week)
            spreads_url = f"{base_url}/spreads.json"
            resp = client.get(spreads_url)
            if resp.status_code != 200:
                print(f"[{self.store_id}] Týden {week:02d}: HTTP {resp.status_code} ({base_url})")
                continue
            try:
                payload = resp.json()
            except ValueError:
                continue
            pid = extract_publitas_pid(payload)
            page_count = len(extract_publitas_page_urls(payload))
            print(f"[{self.store_id}] Týden {week:02d}: NALEZEN (pId={pid}, {page_count} stránek)")
            if page_count > 0:
                candidates.append((pid, week, base_url, payload))

        if not candidates:
            raise RuntimeError(
                "Nepodařilo se najít žádný aktivní leták na letaky.albert.cz/{týden}hm_akcni_letak. "
                "Vlož přímou URL letáku v aplikaci (Pořadí uliček -> Zdrojová URL) nebo nahraj PDF ručně."
            )

        # Vybereme leták s nejvyšším Publitas pId (zaručeně nejnovější vydaný leták)
        candidates.sort(key=lambda item: item[0], reverse=True)
        best_pid, best_week, best_base, best_payload = candidates[0]
        return best_base, best_pid, best_payload, best_week

    def fetch_current_flyer(
        self,
        url_override: str | None = None,
        known_flyer_id: str | None = None,
    ) -> ScrapedFlyer | None:
        import httpx

        env_override = os.getenv("ALBERT_FLYER_URL", "").strip()
        raw_override = env_override or (url_override or "").strip()
        specific_url = raw_override if _is_manual_specific_url(raw_override) else None

        with httpx.Client(headers=DEFAULT_HEADERS, follow_redirects=True, timeout=30.0) as client:
            today = date.today()

            # Varianta A: Přímé PDF z override
            if specific_url and specific_url.lower().split("?")[0].endswith(".pdf"):
                flyer_id = make_stable_flyer_id(self.store_id, specific_url)
                if known_flyer_id and known_flyer_id == flyer_id:
                    print(f"[{self.store_id}] Žádný nový leták (aktuální: {flyer_id}), přeskakuji.")
                    return None
                pdf_resp = client.get(specific_url)
                pdf_resp.raise_for_status()
                pages = render_pdf_bytes_to_webp(pdf_resp.content)
                return ScrapedFlyer(
                    store_id=self.store_id,
                    flyer_id=flyer_id,
                    title="Akční leták Albert Hypermarket",
                    valid_from=today.isoformat(),
                    valid_to=(today + timedelta(days=6)).isoformat(),
                    source_url=specific_url,
                    pages=pages,
                )

            # Varianta B: Publitas (`letaky.albert.cz/{WW}hm_akcni_letak`)
            clean_base, pid, payload, week_num = self._discover_latest_publitas(
                client, specific_url=specific_url
            )
            flyer_id = (
                f"albert-hm-w{week_num:02d}-{pid}"
                if week_num is not None and pid > 0
                else make_stable_flyer_id(self.store_id, f"{clean_base}:{pid}")
            )

            # Rychlé ukončení před stahováním desítek stránek, pokud už tento leták máme!
            if known_flyer_id and known_flyer_id == flyer_id:
                print(f"[{self.store_id}] Žádný nový leták (aktuální: {flyer_id}), přeskakuji.")
                return None

            # Zkusíme vytáhnout přesná data platnosti z `/page/1`
            valid_from: str | None = None
            valid_to: str | None = None
            try:
                p1_resp = client.get(f"{clean_base}/page/1")
                if p1_resp.status_code == 200:
                    valid_from, valid_to = parse_albert_validity_dates(p1_resp.text, today=today)
            except Exception:
                pass

            # Určíme host pro relativní cesty obrázků
            host_match = re.match(r"^(https?://[^/]+)", clean_base)
            base_host = host_match.group(1) if host_match else "https://letaky.albert.cz"
            page_urls = extract_publitas_page_urls(payload, base_host=base_host)
            if not page_urls:
                raise RuntimeError(f"Publitas manifest {clean_base}/spreads.json neobsahuje žádné stránky.")

            print(
                f"[{self.store_id}] Stahuji {len(page_urls)} stránek z {clean_base} "
                f"(platnost {valid_from or '?'} – {valid_to or '?'})…"
            )

            pages: list[ScrapedPage] = []
            for idx, img_url in enumerate(page_urls, start=1):
                img_resp = client.get(img_url)
                img_resp.raise_for_status()
                webp_bytes, w, h = optimize_image_bytes_to_webp(
                    img_resp.content, max_width=1150, quality=76
                )
                pages.append(
                    ScrapedPage(
                        page_number=idx,
                        image_bytes=webp_bytes,
                        width=w,
                        height=h,
                    )
                )

            title = (
                f"Albert Hypermarket · {week_num}. týden"
                if week_num is not None
                else "Akční leták Albert Hypermarket"
            )
            return ScrapedFlyer(
                store_id=self.store_id,
                flyer_id=flyer_id,
                title=title,
                valid_from=valid_from or today.isoformat(),
                valid_to=valid_to or (today + timedelta(days=6)).isoformat(),
                source_url=f"{clean_base}/page/1",
                pages=pages,
            )

    def probe_latest_flyer(self, url_override: str | None = None) -> FlyerProbe | None:
        import httpx

        env_override = os.getenv("ALBERT_FLYER_URL", "").strip()
        raw_override = env_override or (url_override or "").strip()
        specific_url = raw_override if _is_manual_specific_url(raw_override) else None
        if specific_url and specific_url.lower().split("?")[0].endswith(".pdf"):
            return None

        with httpx.Client(headers=DEFAULT_HEADERS, follow_redirects=True, timeout=20.0) as client:
            clean_base, pid, payload, week_num = self._discover_latest_publitas(
                client, specific_url=specific_url
            )
            flyer_id = (
                f"albert-hm-w{week_num:02d}-{pid}"
                if week_num is not None and pid > 0
                else make_stable_flyer_id(self.store_id, f"{clean_base}:{pid}")
            )
            today = date.today()
            return FlyerProbe(
                store_id=self.store_id,
                flyer_id=flyer_id,
                title=f"Albert Hypermarket · {week_num}. týden" if week_num else "Albert Hypermarket",
                valid_from=today.isoformat(),
                valid_to=(today + timedelta(days=6)).isoformat(),
                source_url=f"{clean_base}/page/1",
                page_count=len(extract_publitas_page_urls(payload)),
            )
