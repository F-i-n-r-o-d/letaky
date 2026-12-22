from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
import hashlib


@dataclass
class ScrapedPage:
    page_number: int
    image_bytes: bytes
    width: int
    height: int
    mime_type: str = "image/webp"


@dataclass
class FlyerProbe:
    """Rychlá kontrola metadat nového letáku (bez stahování samotných obrázků stránek)."""

    store_id: str
    flyer_id: str
    title: str
    valid_from: str  # YYYY-MM-DD
    valid_to: str    # YYYY-MM-DD
    source_url: str | None = None
    page_count: int = 0


@dataclass
class ScrapedFlyer:
    store_id: str
    flyer_id: str
    title: str
    valid_from: str  # YYYY-MM-DD
    valid_to: str    # YYYY-MM-DD
    source_url: str | None = None
    source: str = "scraper"
    pages: list[ScrapedPage] = field(default_factory=list)


def make_stable_flyer_id(store_id: str, identifier: str) -> str:
    """Vytvoří deterministické ID letáku pro idempotentní opakované běhy cronu."""
    digest = hashlib.sha256(f"{store_id}:{identifier}".encode("utf-8")).hexdigest()[:12]
    return f"{store_id}-{digest}"


class StoreScraper(ABC):
    """
    Rozhraní pro přidávání dalších obchodních řetězců (např. Lidl, Kaufland, Billa).
    Podporuje dvoufázový běh: rychlý `probe_latest_flyer()` pro 2x denní kontrolu
    a `fetch_current_flyer()` pro stažení stránek jen tehdy, když vyšel nový leták.
    """

    store_id: str
    store_name: str
    subtitle: str
    brand_color: str

    def probe_latest_flyer(self, url_override: str | None = None) -> FlyerProbe | None:
        """
        Volitelná rychlá kontrola existence nového letáku.
        Pokud vrátí None, pipeline rovnou zavolá `fetch_current_flyer()`.
        """
        return None

    @abstractmethod
    def fetch_current_flyer(
        self,
        url_override: str | None = None,
        known_flyer_id: str | None = None,
    ) -> ScrapedFlyer | None:
        """
        Stáhne aktuální leták obchodu a vrátí jej jako sérii optimalizovaných obrázků stránek.
        Pokud je zadané `known_flyer_id` shodné s nalezeným nejnovějším letákem, vrátí None
        (nic nestahuje ani nekonvertuje).
        """
        raise NotImplementedError
