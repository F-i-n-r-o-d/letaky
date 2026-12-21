from __future__ import annotations

from datetime import date, timedelta
from html.parser import HTMLParser
import os
import re
from urllib.parse import urljoin

from .base import ScrapedFlyer, ScrapedPage, StoreScraper, make_stable_flyer_id
from .pdf_utils import optimize_image_bytes_to_webp, render_pdf_bytes_to_webp

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "cs-CZ,cs;q=0.9,en;q=0.8",
}

PUBLITAS_URL_RE = re.compile(
    r"https?://view\.publitas\.com/[a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+",
    re.IGNORECASE,
)


class _LinkAndIframeParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.items: list[tuple[str, str]] = []
        self._current_href: str | None = None
        self._current_text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if tag == "a" and attr_map.get("href"):
            self._current_href = attr_map["href"]
            self._current_text = []
        elif tag == "iframe" and attr_map.get("src"):
            self.items.append((attr_map["src"] or "", attr_map.get("title") or ""))

    def handle_data(self, data: str) -> None:
        if self._current_href is not None:
            self._current_text.append(data.strip())

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self._current_href is not None:
            self.items.append((self._current_href, " ".join(filter(None, self._current_text))))
            self._current_href = None
            self._current_text = []


def _is_direct_flyer_url(url: str) -> bool:
    lower = url.lower().split("?")[0]
    return "publitas.com" in lower or lower.endswith(".pdf")


def extract_albert_hypermarket_source(html: str, base_url: str) -> str | None:
    """
    Z HTML stránky albert.cz/aktualni-letaky najde primární URL aktuálního letáku pro Hypermarket:
    1) Odkaz/iframe na Publitas publikaci obsahující 'hypermarket' (nebo první Publitas odkaz).
    2) Případný přímý PDF odkaz pro hypermarket.
    """
    parser = _LinkAndIframeParser()
    parser.feed(html)

    candidates: list[tuple[int, str]] = []

    for raw_url, label in parser.items:
        if not raw_url:
            continue
        full_url = urljoin(base_url, raw_url)
        context_text = f"{label} {full_url}".lower()

        is_publitas = "publitas.com" in full_url.lower()
        is_pdf = full_url.lower().split("?")[0].endswith(".pdf")

        if not (is_publitas or is_pdf):
            continue

        score = 0
        if "hypermarket" in context_text or "-hm-" in context_text or "/hm" in context_text:
            score += 10
        if "supermarket" in context_text or "-sm-" in context_text:
            score -= 5
        if is_publitas:
            score += 3
        if is_pdf:
            score += 2
        candidates.append((score, full_url))

    # Záloha: Publitas URL zapsaná v inline JSON/skriptu (např. __NEXT_DATA__)
    for match in PUBLITAS_URL_RE.findall(html):
        score = 10 if "hypermarket" in match.lower() or "hm" in match.lower() else 1
        candidates.append((score, match))

    if not candidates:
        return None

    candidates.sort(key=lambda pair: pair[0], reverse=True)
    return candidates[0][1]


def extract_albert_hypermarket_subpage(html: str, base_url: str) -> str | None:
    """
    Pokud vstupní stránka (např. albert.cz/aktualni-letaky) neobsahuje Publitas přímo,
    ale vede odkazem na podstránku pro Hypermarket, vrátí její URL.
    """
    parser = _LinkAndIframeParser()
    parser.feed(html)
    for raw_url, label in parser.items:
        if not raw_url or raw_url.startswith("#"):
            continue
        full_url = urljoin(base_url, raw_url)
        context = f"{label} {full_url}".lower()
        if "albert.cz" in full_url.lower() and "hypermarket" in context and "letak" in context:
            if full_url.rstrip("/") != base_url.rstrip("/"):
                return full_url
    return None


def extract_publitas_page_urls(spreads_payload: list | dict) -> list[str]:
    """
    Extrahuje seřazený seznam URL obrázků jednotlivých stránek z Publitas `spreads.json`.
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
                images.get("at1600")
                or images.get("at1200")
                or images.get("at1000")
                or images.get("at800")
                or page.get("image")
            )
            if isinstance(best, str) and best.startswith("http"):
                urls.append(best)
    return urls


class AlbertHypermarketScraper(StoreScraper):
    store_id = "albert-hypermarket"
    store_name = "Albert Hypermarket"
    subtitle = "Celorepublikový týdenní leták"
    brand_color = "#0085CA"

    landing_url = "https://www.albert.cz/aktualni-letaky"

    def fetch_current_flyer(self, url_override: str | None = None) -> ScrapedFlyer:
        import httpx

        env_override = os.getenv("ALBERT_FLYER_URL", "").strip()
        target_url = env_override or (url_override or "").strip() or self.landing_url
        print(f"[{self.store_id}] Zdrojová URL: {target_url}")

        with httpx.Client(headers=DEFAULT_HEADERS, follow_redirects=True, timeout=30.0) as client:
            if _is_direct_flyer_url(target_url):
                source_url = target_url
            else:
                resp = client.get(target_url)
                resp.raise_for_status()
                source_url = extract_albert_hypermarket_source(resp.text, str(resp.url))

                # 2. krok: pokud na landing page byl jen odkaz na podstránku Hypermarketu
                if not source_url:
                    subpage = extract_albert_hypermarket_subpage(resp.text, str(resp.url))
                    if subpage:
                        print(f"[{self.store_id}] Následuji podstránku Hypermarketu: {subpage}")
                        sub_resp = client.get(subpage)
                        sub_resp.raise_for_status()
                        source_url = extract_albert_hypermarket_source(sub_resp.text, str(sub_resp.url))

            if not source_url:
                raise RuntimeError(
                    f"Na {target_url} se nepodařilo najít odkaz na Publitas ani PDF. "
                    "Vlož přímou URL letáku v aplikaci (Pořadí uliček -> Zdrojová URL) nebo nahraj PDF ručně."
                )

            print(f"[{self.store_id}] Nalezen zdroj letáku: {source_url}")
            today = date.today()
            valid_from = today.isoformat()
            valid_to = (today + timedelta(days=6)).isoformat()

            # Varianta A: Přímé PDF
            if source_url.lower().split("?")[0].endswith(".pdf"):
                pdf_resp = client.get(source_url)
                pdf_resp.raise_for_status()
                pages = render_pdf_bytes_to_webp(pdf_resp.content)
                return ScrapedFlyer(
                    store_id=self.store_id,
                    flyer_id=make_stable_flyer_id(self.store_id, source_url),
                    title="Akční leták Albert Hypermarket",
                    valid_from=valid_from,
                    valid_to=valid_to,
                    source_url=source_url,
                    pages=pages,
                )

            # Varianta B: Publitas publikace -> spreads.json
            clean_base = source_url.split("#")[0].split("?")[0].rstrip("/")
            clean_base = re.sub(r"/page/\d+$", "", clean_base)
            spreads_url = f"{clean_base}/spreads.json"

            spreads_resp = client.get(spreads_url)
            spreads_resp.raise_for_status()
            page_urls = extract_publitas_page_urls(spreads_resp.json())

            if not page_urls:
                raise RuntimeError(f"Publitas manifest {spreads_url} neobsahuje žádné stránky.")

            pages: list[ScrapedPage] = []
            for idx, img_url in enumerate(page_urls, start=1):
                img_resp = client.get(img_url)
                img_resp.raise_for_status()
                webp_bytes, w, h = optimize_image_bytes_to_webp(img_resp.content)
                pages.append(
                    ScrapedPage(
                        page_number=idx,
                        image_bytes=webp_bytes,
                        width=w,
                        height=h,
                    )
                )

            return ScrapedFlyer(
                store_id=self.store_id,
                flyer_id=make_stable_flyer_id(self.store_id, clean_base),
                title="Akční leták Albert Hypermarket",
                valid_from=valid_from,
                valid_to=valid_to,
                source_url=clean_base,
                pages=pages,
            )
