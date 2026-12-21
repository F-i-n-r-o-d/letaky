from __future__ import annotations

from pathlib import Path
import sys
import unittest

SCRAPER_DIR = Path(__file__).resolve().parents[1]
if str(SCRAPER_DIR) not in sys.path:
    sys.path.insert(0, str(SCRAPER_DIR))

from scrapers.albert import (
    extract_albert_hypermarket_source,
    extract_albert_hypermarket_subpage,
    extract_publitas_page_urls,
)
from scrapers.base import make_stable_flyer_id
from scrapers.globus import extract_globus_pardubice_pdf
from scrapers.registry import SCRAPER_REGISTRY, get_scraper


class TestScraperParsers(unittest.TestCase):
    def test_registry_contains_mvp_stores(self) -> None:
        self.assertIn("albert-hypermarket", SCRAPER_REGISTRY)
        self.assertIn("globus-pardubice", SCRAPER_REGISTRY)
        self.assertEqual(get_scraper("albert-hypermarket").store_name, "Albert Hypermarket")
        self.assertEqual(get_scraper("globus-pardubice").store_name, "Globus Pardubice")

    def test_albert_prefers_hypermarket_over_supermarket(self) -> None:
        html = """
        <html><body>
          <a href="https://view.publitas.com/albert-ceska-republika/letak-supermarket-w48">Supermarket leták</a>
          <a href="https://view.publitas.com/albert-ceska-republika/letak-hypermarket-w48">Hypermarket leták</a>
        </body></html>
        """
        found = extract_albert_hypermarket_source(html, "https://www.albert.cz/aktualni-letaky")
        self.assertEqual(
            found,
            "https://view.publitas.com/albert-ceska-republika/letak-hypermarket-w48",
        )

    def test_albert_subpage_discovery(self) -> None:
        html = """
        <html><body>
          <a href="/aktualni-letaky/supermarket">Leták Supermarket</a>
          <a href="/aktualni-letaky/hypermarket">Leták Hypermarket</a>
        </body></html>
        """
        sub = extract_albert_hypermarket_subpage(html, "https://www.albert.cz/aktualni-letaky")
        self.assertEqual(sub, "https://www.albert.cz/aktualni-letaky/hypermarket")

    def test_publitas_spreads_extraction(self) -> None:
        payload = [
            {
                "pages": [
                    {"images": {"at1600": "https://cdn.publitas.com/p1-1600.webp"}},
                    {"images": {"at1200": "https://cdn.publitas.com/p2-1200.webp"}},
                ]
            },
            {
                "pages": [
                    {"image": "https://cdn.publitas.com/p3.jpg"},
                ]
            },
        ]
        urls = extract_publitas_page_urls(payload)
        self.assertEqual(
            urls,
            [
                "https://cdn.publitas.com/p1-1600.webp",
                "https://cdn.publitas.com/p2-1200.webp",
                "https://cdn.publitas.com/p3.jpg",
            ],
        )

    def test_globus_pardubice_pdf_and_dates(self) -> None:
        html = """
        <html><body>
          <div class="card">
            <span>Katalog restaurace</span>
            <a href="/media/restaurace.pdf">Stáhnout PDF</a>
          </div>
          <div class="card">
            <h3>Hlavní akční leták Pardubice 16. 12. – 22. 12.</h3>
            <a href="/media/letaky/globus-pardubice-w51.pdf">Stáhnout PDF</a>
          </div>
        </body></html>
        """
        pdf_url, valid_from, valid_to = extract_globus_pardubice_pdf(
            html, "https://www.globus.cz/pardubice/letaky"
        )
        self.assertEqual(pdf_url, "https://www.globus.cz/media/letaky/globus-pardubice-w51.pdf")
        self.assertIsNotNone(valid_from)
        self.assertIsNotNone(valid_to)
        assert valid_from is not None and valid_to is not None
        self.assertTrue(valid_from.endswith("-12-16"))
        self.assertTrue(valid_to.endswith("-12-22"))

    def test_stable_flyer_id_is_deterministic(self) -> None:
        a = make_stable_flyer_id("albert-hypermarket", "https://example.com/w51")
        b = make_stable_flyer_id("albert-hypermarket", "https://example.com/w51")
        c = make_stable_flyer_id("albert-hypermarket", "https://example.com/w52")
        self.assertEqual(a, b)
        self.assertNotEqual(a, c)


if __name__ == "__main__":
    unittest.main()
