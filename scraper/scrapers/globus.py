from __future__ import annotations

from datetime import date, timedelta
from html.parser import HTMLParser
import os
import re
from urllib.parse import urljoin

from .base import ScrapedFlyer, StoreScraper, make_stable_flyer_id
from .pdf_utils import render_pdf_bytes_to_webp

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "cs-CZ,cs;q=0.9,en;q=0.8",
}

DATE_RANGE_RE = re.compile(r"(\d{1,2})\.\s*(\d{1,2})\.\s*[–-]\s*(\d{1,2})\.\s*(\d{1,2})\.")


class _GlobusLinkParser(HTMLParser):
    """Lehký HTML parser bez externích závislostí – sbírá odkazy včetně kontextu karty."""

    def __init__(self) -> None:
        super().__init__()
        self.links: list[tuple[str, str, str]] = []
        self._block_stack: list[list[str]] = [[]]
        self._in_a_href: str | None = None
        self._a_text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if tag in {"div", "article", "section", "li"}:
            self._block_stack.append([])
        elif tag == "a" and attr_map.get("href"):
            self._in_a_href = (attr_map["href"] or "").strip()
            self._a_text = []

    def handle_data(self, data: str) -> None:
        txt = data.strip()
        if not txt:
            return
        self._block_stack[-1].append(txt)
        if self._in_a_href is not None:
            self._a_text.append(txt)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self._in_a_href is not None:
            block_text = " ".join(self._block_stack[-1])
            self.links.append((self._in_a_href, " ".join(self._a_text), block_text))
            self._in_a_href = None
            self._a_text = []
        elif tag in {"div", "article", "section", "li"} and len(self._block_stack) > 1:
            self._block_stack.pop()


def find_globus_pdf_candidates(html: str, base_url: str) -> list[tuple[int, str, str]]:
    parser = _GlobusLinkParser()
    parser.feed(html)
    candidates: list[tuple[int, str, str]] = []
    seen: set[str] = set()

    for href, link_text, parent_text in parser.links:
        full_url = urljoin(base_url, href)
        lower_url = full_url.lower()
        if full_url in seen:
            continue
        if ".pdf" not in lower_url and "stahnout" not in lower_url and "download" not in lower_url:
            continue
        seen.add(full_url)

        context = f"{link_text} {parent_text} {lower_url}".lower()

        score = 0
        if lower_url.split("?")[0].endswith(".pdf"):
            score += 8
        if "pardubice" in context or "pa_" in lower_url or "_pa" in lower_url:
            score += 6
        if "hlavni" in context or "hlavní" in context or "akcni letak" in context or "akční leták" in context:
            score += 5
        if "katalog" in context or "restaurace" in context or "kavarna" in context or "kavárna" in context:
            score -= 6
        if "vikend" in context or "víkend" in context or "recepty" in context or "vino" in context or "víno" in context:
            score -= 3
        candidates.append((score, full_url, parent_text))

    candidates.sort(key=lambda item: item[0], reverse=True)
    return candidates


def extract_globus_pardubice_pdf(html: str, base_url: str) -> tuple[str | None, str | None, str | None]:
    """
    Z oficiální stránky Globus Pardubice (`globus.cz/pardubice/letaky`) vyhledá odkaz na PDF
    hlavního akčního letáku a volitelně vyparsuje platnost (valid_from, valid_to).
    """
    candidates = find_globus_pdf_candidates(html, base_url)
    if not candidates:
        return None, None, None

    _, best_url, best_context = candidates[0]

    valid_from: str | None = None
    valid_to: str | None = None
    m = DATE_RANGE_RE.search(best_context)
    if m:
        year = date.today().year
        d1, m1, d2, m2 = map(int, m.groups())
        y2 = year + 1 if m2 < m1 else year
        try:
            valid_from = date(year, m1, d1).isoformat()
            valid_to = date(y2, m2, d2).isoformat()
        except ValueError:
            pass

    return best_url, valid_from, valid_to


class GlobusPardubiceScraper(StoreScraper):
    store_id = "globus-pardubice"
    store_name = "Globus Pardubice"
    subtitle = "Pardubice · Poděbradská 293"
    brand_color = "#E87722"

    landing_url = "https://www.globus.cz/pardubice/letaky"

    def fetch_current_flyer(self, url_override: str | None = None) -> ScrapedFlyer:
        import httpx

        env_override = os.getenv("GLOBUS_PARDUBICE_PDF_URL", "").strip()
        target_url = env_override or (url_override or "").strip() or self.landing_url
        print(f"[{self.store_id}] Zdrojová URL: {target_url}")

        with httpx.Client(headers=DEFAULT_HEADERS, follow_redirects=True, timeout=40.0) as client:
            valid_from: str | None = None
            valid_to: str | None = None

            if target_url.lower().split("?")[0].endswith(".pdf"):
                pdf_url = target_url
            else:
                resp = client.get(target_url)
                resp.raise_for_status()
                candidates = find_globus_pdf_candidates(resp.text, str(resp.url))
                for score, cand_url, _ in candidates[:5]:
                    print(f"[{self.store_id}] Kandidát (skóre {score}): {cand_url}")
                pdf_url, valid_from, valid_to = extract_globus_pardubice_pdf(resp.text, str(resp.url))

            if not pdf_url:
                raise RuntimeError(
                    f"Na {target_url} se nepodařilo najít PDF odkaz. "
                    "Vlož přímou URL PDF v aplikaci (Pořadí uliček -> Zdrojová URL) nebo nahraj PDF ručně."
                )

            print(f"[{self.store_id}] Vybrané PDF: {pdf_url}")
            pdf_resp = client.get(pdf_url)
            pdf_resp.raise_for_status()

            content_type = pdf_resp.headers.get("content-type", "").lower()
            if "pdf" not in content_type and not pdf_resp.content.startswith(b"%PDF"):
                raise RuntimeError(
                    f"URL {pdf_url} nevrátila PDF soubor (Content-Type: {content_type})."
                )

            pages = render_pdf_bytes_to_webp(pdf_resp.content)
            today = date.today()
            return ScrapedFlyer(
                store_id=self.store_id,
                flyer_id=make_stable_flyer_id(self.store_id, pdf_url),
                title="Akční leták Globus Pardubice",
                valid_from=valid_from or today.isoformat(),
                valid_to=valid_to or (today + timedelta(days=6)).isoformat(),
                source_url=pdf_url,
                pages=pages,
            )
