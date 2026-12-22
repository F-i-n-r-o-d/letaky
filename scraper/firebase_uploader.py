from __future__ import annotations

import json
import os
import time

import firebase_admin
from firebase_admin import credentials, firestore

from scrapers.base import ScrapedFlyer, StoreScraper
from scrapers.pdf_utils import bytes_to_data_url, make_cover_thumbnail_data_url


def init_firebase() -> None:
    if firebase_admin._apps:
        return

    sa_json = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    sa_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip()

    if sa_json:
        cred = credentials.Certificate(json.loads(sa_json))
    elif sa_path:
        cred = credentials.Certificate(sa_path)
    else:
        raise RuntimeError(
            "Chybí Firebase credentials. Nastavte FIREBASE_SERVICE_ACCOUNT_JSON nebo "
            "GOOGLE_APPLICATION_CREDENTIALS."
        )

    firebase_admin.initialize_app(cred)


def get_store_state(store_id: str) -> tuple[str | None, str | None]:
    """
    V jediném čtení z Firestore vrátí `(active_flyer_id, scraper_url)` pro daný obchod.
    Díky tomu 2x denní kontrola pozná bez stahování obrázků, zda už vyšel nový leták.
    """
    init_firebase()
    db = firestore.client()
    snap = db.collection("stores").document(store_id).get()
    if not snap.exists:
        return None, None
    data = snap.to_dict() or {}
    active = data.get("activeFlyer") or {}
    active_id = active.get("id") if isinstance(active.get("id"), str) else None
    url = data.get("scraperUrl")
    clean_url = url.strip() if isinstance(url, str) and url.strip() else None
    return active_id, clean_url


def _delete_old_flyer(db, store_id: str, old_flyer_id: str) -> None:
    """Smaže předchozí leták i jeho podkolekci `pages`, aby se šetřil bezplatný 1 GiB Firestore limit."""
    old_ref = db.collection("stores").document(store_id).collection("flyers").document(old_flyer_id)
    page_docs = list(old_ref.collection("pages").stream())
    for i in range(0, len(page_docs), 400):
        batch = db.batch()
        for pdoc in page_docs[i : i + 400]:
            batch.delete(pdoc.reference)
        batch.commit()
    old_ref.delete()


def upload_flyer_to_firebase(
    scraper: StoreScraper,
    flyer: ScrapedFlyer,
    force: bool = False,
) -> bool:
    """
    Nahraje stránky letáku přímo do Firestore (podkolekce `pages/{001}`) – funguje 100 % zdarma
    na Firebase Spark bez Firebase Storage a bez platební karty.
    Vrací True, pokud byl nahrán nový leták, nebo False, pokud už je aktuální (idempotence).
    """
    init_firebase()
    db = firestore.client()

    store_ref = db.collection("stores").document(flyer.store_id)
    existing = store_ref.get()
    prev_flyer_id: str | None = None
    if existing.exists:
        active = (existing.to_dict() or {}).get("activeFlyer") or {}
        prev_flyer_id = active.get("id")
        if prev_flyer_id == flyer.flyer_id and not force:
            print(f"[{flyer.store_id}] Leták {flyer.flyer_id} je již aktuální, přeskakuji.")
            return False

    cover_url = (
        make_cover_thumbnail_data_url(flyer.pages[0].image_bytes) if flyer.pages else ""
    )

    now_ms = int(time.time() * 1000)
    summary = {
        "id": flyer.flyer_id,
        "title": flyer.title,
        "validFrom": flyer.valid_from,
        "validTo": flyer.valid_to,
        "pageCount": len(flyer.pages),
        "coverUrl": cover_url,
        "source": flyer.source,
        "updatedAt": now_ms,
    }

    flyer_ref = store_ref.collection("flyers").document(flyer.flyer_id)
    flyer_ref.set(
        {
            **summary,
            "storeId": flyer.store_id,
            "sourceUrl": flyer.source_url,
            "createdAt": now_ms,
        }
    )

    # Každá stránka = samostatný dokument v podkolekci `pages` (< 1 MiB)
    for page in flyer.pages:
        padded = f"{page.page_number:03d}"
        flyer_ref.collection("pages").document(padded).set(
            {
                "pageNumber": page.page_number,
                "imageUrl": bytes_to_data_url(page.image_bytes, page.mime_type),
                "width": page.width,
                "height": page.height,
            }
        )

    store_ref.set(
        {
            "id": scraper.store_id,
            "name": scraper.store_name,
            "subtitle": scraper.subtitle,
            "brandColor": scraper.brand_color,
            "activeFlyer": summary,
            "updatedAt": now_ms,
        },
        merge=True,
    )

    if prev_flyer_id and prev_flyer_id != flyer.flyer_id:
        try:
            _delete_old_flyer(db, flyer.store_id, prev_flyer_id)
        except Exception as exc:
            print(f"[{flyer.store_id}] Pozn.: starý leták {prev_flyer_id} se nepodařilo smazat: {exc}")

    print(f"[{flyer.store_id}] Nahráno {len(flyer.pages)} stránek do Firestore -> {flyer.flyer_id}")
    return True
