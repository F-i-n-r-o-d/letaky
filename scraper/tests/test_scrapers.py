from __future__ import annotations

from datetime import date
import json
from pathlib import Path
import sys
import unittest

SCRAPER_DIR = Path(__file__).resolve().parents[1]
if str(SCRAPER_DIR) not in sys.path:
    sys.path.insert(0, str(SCRAPER_DIR))

from scrapers.albert import (
    build_albert_hm_base_url,
    extract_publitas_page_urls,
    extract_publitas_pid,
    get_candidate_iso_weeks,
    parse_albert_validity_dates,
)
from scrapers.base import make_stable_flyer_id
from scrapers.globus import (
    extract_globus_nuxt_active_leaflet,
    extract_globus_page_urls,
)
from scrapers.registry import SCRAPER_REGISTRY, get_scraper


class TestScraperParsers(unittest.TestCase):
    def test_registry_contains_mvp_stores(self) -> None:
        self.assertIn("albert-hypermarket", SCRAPER_REGISTRY)
        self.assertIn("globus-pardubice", SCRAPER_REGISTRY)
        self.assertEqual(get_scraper("albert-hypermarket").store_name, "Albert Hypermarket")
        self.assertEqual(get_scraper("globus-pardubice").store_name, "Globus Pardubice")

    def test_albert_candidate_weeks_across_year_boundary(self) -> None:
        weeks = get_candidate_iso_weeks(date(2026, 12, 29))
        self.assertEqual(weeks, [52, 53, 1])
        self.assertEqual(build_albert_hm_base_url(52), "https://letaky.albert.cz/52hm_akcni_letak")
        self.assertEqual(build_albert_hm_base_url(1), "https://letaky.albert.cz/01hm_akcni_letak")

    def test_publitas_relative_urls_and_pid_extraction(self) -> None:
        payload = [
            {
                "pages": [
                    {"images": {"at1200": "/90263/3621412/pages/p1-at1200.jpg"}},
                    {"images": {"at1600": "/90263/3621412/pages/p2-at1600.jpg"}},
                ]
            },
            {
                "pages": [
                    {"image": "https://cdn.publitas.com/p3.jpg"},
                ]
            },
        ]
        self.assertEqual(extract_publitas_pid(payload), 3621412)
        urls = extract_publitas_page_urls(payload, base_host="https://letaky.albert.cz")
        self.assertEqual(
            urls,
            [
                "https://letaky.albert.cz/90263/3621412/pages/p1-at1200.jpg",
                "https://letaky.albert.cz/90263/3621412/pages/p2-at1600.jpg",
                "https://cdn.publitas.com/p3.jpg",
            ],
        )

    def test_albert_validity_date_parsing(self) -> None:
        html = (
            '<meta name="description" '
            'content="Od pondělí 21. 12. do čtvrtka 24. 12. 2026 ZAVŘENO – SVÁTEK" />'
        )
        v_from, v_to = parse_albert_validity_dates(html, today=date(2026, 12, 22))
        self.assertEqual(v_from, "2026-12-21")
        self.assertEqual(v_to, "2026-12-24")

        # Přelom roku
        html_ny = '<meta name="description" content="Od úterý 29. 12. do neděle 3. 1. 2027" />'
        v_from2, v_to2 = parse_albert_validity_dates(html_ny, today=date(2026, 12, 28))
        self.assertEqual(v_from2, "2026-12-29")
        self.assertEqual(v_to2, "2027-01-03")

    def test_globus_nuxt_active_leaflet_parsing(self) -> None:
        # Simulace Nuxt 3 devalue pole v __NUXT_DATA__
        nuxt_array = [
            ["ShallowReactive", 1],
            {"leaflet-detail-active-pardubice": 2},
            {
                "actionOfferId": 3,
                "validFrom": 4,
                "validTo": 5,
                "storeDocuments": 6,
            },
            "6b1c0e029410cc8d220ce72b",
            "2026-12-16T00:00:00.000+01:00",
            "2026-12-24T23:59:59.000+01:00",
            [7],
            {"pdfAsset": 8, "jpgAssetsProcessed": 9},
            "https://gapi.globus.cz/OnlineAsset/3/asset?assetID=pdf-1",
            [10],
            {"optimized": 11},
            {"1218": 12},
            "https://action-offers.globus.cz/abc123-1218",
        ]
        html = f'<html><script id="__NUXT_DATA__" type="application/json">{json.dumps(nuxt_array)}</script></html>'

        leaflet = extract_globus_nuxt_active_leaflet(html)
        self.assertIsNotNone(leaflet)
        assert leaflet is not None
        self.assertEqual(leaflet["actionOfferId"], "6b1c0e029410cc8d220ce72b")

        urls, pdf_asset = extract_globus_page_urls(leaflet)
        self.assertEqual(urls, ["https://action-offers.globus.cz/abc123-1218"])
        self.assertEqual(pdf_asset, "https://gapi.globus.cz/OnlineAsset/3/asset?assetID=pdf-1")

    def test_stable_flyer_id_is_deterministic(self) -> None:
        a = make_stable_flyer_id("albert-hypermarket", "https://example.com/w51")
        b = make_stable_flyer_id("albert-hypermarket", "https://example.com/w51")
        c = make_stable_flyer_id("albert-hypermarket", "https://example.com/w52")
        self.assertEqual(a, b)
        self.assertNotEqual(a, c)


if __name__ == "__main__":
    unittest.main()
