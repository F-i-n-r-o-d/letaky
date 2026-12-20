from __future__ import annotations

from .albert import AlbertHypermarketScraper
from .base import StoreScraper
from .globus import GlobusPardubiceScraper

# Přidání nového obchodu = implementace StoreScraper + registrace zde
SCRAPER_REGISTRY: dict[str, type[StoreScraper]] = {
    AlbertHypermarketScraper.store_id: AlbertHypermarketScraper,
    GlobusPardubiceScraper.store_id: GlobusPardubiceScraper,
}


def get_scraper(store_id: str) -> StoreScraper:
    cls = SCRAPER_REGISTRY.get(store_id)
    if not cls:
        available = ", ".join(sorted(SCRAPER_REGISTRY.keys()))
        raise KeyError(f"Neznámý obchod '{store_id}'. Dostupné: {available}")
    return cls()
