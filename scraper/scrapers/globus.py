from __future__ import annotations

from datetime import date, timedelta
import json
import os
import re

from .base import ScrapedFlyer, ScrapedPage, StoreScraper, make_stable_flyer_id
from .pdf_utils import optimize_image_bytes_to_webp, render_pdf_bytes_to_webp

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "cs-CZ,cs;q=0.9,en;q=0.8",
}

NUXT_DATA_RE = re.compile(r'<script[^>]+id="__NUXT_DATA__"[^>]*>(.*?)</script>', re.DOTALL)


def _resolve_nuxt_value(data: list, val, depth: int = 0):
    """Dekóduje Nuxt 3 `__NUXT_DATA__` (devalue) reference zpět na běžný Python slovník/seznam."""
    if depth > 24:
        return None
    if isinstance(val, int) and 0 <= val < len(data):
        return _resolve_nuxt_value(data, data[val], depth + 1)
    if isinstance(val, list):
        if (
            len(val) >= 2
            and isinstance(val[0], str)
            and val[0] in {"Reactive", "ShallowReactive", "Ref", "EmptyRef", "ShallowRef"}
        ):
            return _resolve_nuxt_value(data, val[1], depth + 1)
        return [_resolve_nuxt_value(data, x, depth + 1) for x in val]
    if isinstance(val, dict):
        return {k: _resolve_nuxt_value(data, v, depth + 1) for k, v in val.items()}
    return val


def extract_globus_nuxt_active_leaflet(html: str) -> dict | None:
    """
    Z Nuxt SSR stránky Globusu (`globus.cz/pardubice/letaky/aktualni` nebo
    `globus.cz/globus/letaky/aktualni`) vyparsuje strukturovaný objekt aktivního hlavního letáku
    (`actionOfferId`, `validFrom`, `validTo`, `storeDocuments[].jpgAssetsProcessed`, `pdfAsset`).
    """
    m = NUXT_DATA_RE.search(html)
    if not m:
        return None

    try:
        data = json.loads(m.group(1))
    except ValueError:
        return None
    if not isinstance(data, list):
        return None

    # Hledáme klíč `leaflet-detail-active-pardubice` (nebo obecně `leaflet-detail-active-*`)
    for item in data:
        if not isinstance(item, dict):
            continue
        preferred_keys = [k for k in item.keys() if k == "leaflet-detail-active-pardubice"]
        fallback_keys = [k for k in item.keys() if k.startswith("leaflet-detail-active-")]
        for key in preferred_keys + fallback_keys:
            resolved = _resolve_nuxt_value(data, item[key])
            if isinstance(resolved, dict) and resolved.get("actionOfferId"):
                return resolved
    return None


def extract_globus_page_urls(leaflet: dict) -> tuple[list[str], str | None]:
    """
    Z objektu aktivního letáku Globusu vybere seznam přímých URL obrázků stránek
    (`action-offers.globus.cz/...-1218`) a volitelně záložní `pdfAsset` URL.
    """
    store_docs = leaflet.get("storeDocuments") or []
    if not isinstance(store_docs, list) or not store_docs:
        return [], None

    first_doc = store_docs[0]
    if not isinstance(first_doc, dict):
        return [], None

    pdf_asset = first_doc.get("pdfAsset") if isinstance(first_doc.get("pdfAsset"), str) else None
    urls: list[str] = []

    processed = first_doc.get("jpgAssetsProcessed")
    if isinstance(processed, list):
        for entry in processed:
            if not isinstance(entry, dict):
                continue
            opt = entry.get("optimized") if isinstance(entry.get("optimized"), dict) else {}
            best = (
                opt.get("1218")
                or opt.get("1540")
                or opt.get("866")
                or opt.get("original")
                or entry.get("original")
            )
            if isinstance(best, str) and best.startswith("http"):
                urls.append(best)

    if not urls:
        raw_jpgs = first_doc.get("jpgAssets")
        if isinstance(raw_jpgs, list):
            for u in raw_jpgs:
                if isinstance(u, str) and u.startswith("http"):
                    urls.append(u)

    return urls, pdf_asset


def _iso_date_prefix(value: str | None, fallback: str) -> str:
    if isinstance(value, str) and len(value) >= 10 and value[4] == "-" and value[7] == "-":
        return value[:10]
    return fallback


class GlobusPardubiceScraper(StoreScraper):
    store_id = "globus-pardubice"
    store_name = "Globus Pardubice"
    subtitle = "Pardubice · Poděbradská 293"
    brand_color = "#E87722"

    # Přímá URL na aktuální hlavní leták pobočky Pardubice (bez GDPR PDF z patičky!)
    landing_url = "https://www.globus.cz/pardubice/letaky/aktualni"
    fallback_landing_url = "https://www.globus.cz/globus/letaky/aktualni"

    def fetch_current_flyer(
        self,
        url_override: str | None = None,
        known_flyer_id: str | None = None,
    ) -> ScrapedFlyer | None:
        import httpx

        env_override = os.getenv("GLOBUS_PARDUBICE_PDF_URL", "").strip()
        raw_override = env_override or (url_override or "").strip()

        # Pokud má uživatel ze starší verze v nastavení uložen obecný rozcestník `/pardubice/letaky`,
        # automaticky jej přepíšeme na `/pardubice/letaky/aktualni` (hlavní leták).
        if raw_override.rstrip("/") == "https://www.globus.cz/pardubice/letaky":
            target_url = self.landing_url
        else:
            target_url = raw_override or self.landing_url

        print(f"[{self.store_id}] Zdrojová URL: {target_url}")

        with httpx.Client(headers=DEFAULT_HEADERS, follow_redirects=True, timeout=40.0) as client:
            today = date.today()

            # Varianta A: Přímé PDF z ručního override
            if target_url.lower().split("?")[0].endswith(".pdf"):
                flyer_id = make_stable_flyer_id(self.store_id, target_url)
                if known_flyer_id and known_flyer_id == flyer_id:
                    print(f"[{self.store_id}] Žádný nový leták (aktuální: {flyer_id}), přeskakuji.")
                    return None
                pdf_resp = client.get(target_url)
                pdf_resp.raise_for_status()
                pages = render_pdf_bytes_to_webp(pdf_resp.content)
                return ScrapedFlyer(
                    store_id=self.store_id,
                    flyer_id=flyer_id,
                    title="Akční leták Globus Pardubice",
                    valid_from=today.isoformat(),
                    valid_to=(today + timedelta(days=6)).isoformat(),
                    source_url=target_url,
                    pages=pages,
                )

            # Varianta B: Nuxt SSR stránka Globusu (`.../letaky/aktualni`)
            leaflet: dict | None = None
            used_url = target_url
            for candidate_url in (target_url, self.fallback_landing_url):
                resp = client.get(candidate_url)
                if resp.status_code != 200:
                    print(f"[{self.store_id}] {candidate_url} -> HTTP {resp.status_code}")
                    continue
                leaflet = extract_globus_nuxt_active_leaflet(resp.text)
                if leaflet:
                    used_url = str(resp.url)
                    break

            if not leaflet:
                raise RuntimeError(
                    f"Na {target_url} se nepodařilo vyparsovat aktivní leták z __NUXT_DATA__. "
                    "Vlož přímou URL PDF v aplikaci (Pořadí uliček -> Zdrojová URL) nebo nahraj PDF ručně."
                )

            offer_id = str(leaflet.get("actionOfferId"))
            flyer_id = f"globus-pardubice-{offer_id}"
            valid_from = _iso_date_prefix(leaflet.get("validFrom"), today.isoformat())
            valid_to = _iso_date_prefix(leaflet.get("validTo"), (today + timedelta(days=6)).isoformat())

            # Rychlé ukončení před stahováním obrázků, pokud už tento leták máme!
            if known_flyer_id and known_flyer_id == flyer_id:
                print(
                    f"[{self.store_id}] Žádný nový leták "
                    f"(aktuální: {flyer_id}, platnost {valid_from} – {valid_to}), přeskakuji."
                )
                return None

            page_urls, pdf_asset = extract_globus_page_urls(leaflet)

            if page_urls:
                print(
                    f"[{self.store_id}] Stahuji {len(page_urls)} stránek z Globus CDN "
                    f"(offerId={offer_id}, platnost {valid_from} – {valid_to})…"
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
            elif pdf_asset:
                print(f"[{self.store_id}] Fallback na Globus PDF asset: {pdf_asset}")
                pdf_resp = client.get(pdf_asset)
                pdf_resp.raise_for_status()
                pages = render_pdf_bytes_to_webp(pdf_resp.content, target_width=1150, quality=76)
            else:
                raise RuntimeError(f"Aktivní leták Globus ({offer_id}) neobsahuje obrázky ani PDF.")

            return ScrapedFlyer(
                store_id=self.store_id,
                flyer_id=flyer_id,
                title="Akční leták Globus Pardubice",
                valid_from=valid_from,
                valid_to=valid_to,
                source_url=used_url,
                pages=pages,
            )
