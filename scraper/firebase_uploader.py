from __future__ import annotations

import json
import os
import time
from urllib.parse import quote
import uuid

import firebase_admin
from firebase_admin import credentials, firestore, storage

from scrapers.base import ScrapedFlyer, StoreScraper


def init_firebase(bucket_name: str) -> None:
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

    firebase_admin.initialize_app(cred, {"storageBucket": bucket_name})


def _make_download_url(bucket_name: str, blob_path: str, token: str) -> str:
    encoded = quote(blob_path, safe="")
    return (
        f"https://firebasestorage.googleapis.com/v0/b/{bucket_name}/o/"
        f"{encoded}?alt=media&token={token}"
    )


def upload_flyer_to_firebase(
    scraper: StoreScraper,
    flyer: ScrapedFlyer,
    bucket_name: str,
    force: bool = False,
) -> bool:
    """
    Nahraje stránky letáku do Firebase Storage a zapíše metadata do Firestore.
    Vrací True, pokud byl nahrán nový leták, nebo False, pokud už je aktuální (idempotence).
    """
    init_firebase(bucket_name)
    db = firestore.client()
    bucket = storage.bucket(bucket_name)

    store_ref = db.collection("stores").document(flyer.store_id)
    existing = store_ref.get()
    if existing.exists and not force:
        active = (existing.to_dict() or {}).get("activeFlyer") or {}
        if active.get("id") == flyer.flyer_id:
            print(f"[{flyer.store_id}] Leták {flyer.flyer_id} je již aktuální, přeskakuji.")
            return False

    uploaded_pages = []
    for page in flyer.pages:
        padded = f"{page.page_number:03d}"
        storage_path = f"flyers/{flyer.store_id}/{flyer.flyer_id}/page-{padded}.webp"
        token = str(uuid.uuid4())
        blob = bucket.blob(storage_path)
        blob.metadata = {"firebaseStorageDownloadTokens": token}
        blob.cache_control = "public, max-age=1209600"
        blob.upload_from_string(page.image_bytes, content_type=page.mime_type)

        uploaded_pages.append(
            {
                "pageNumber": page.page_number,
                "imageUrl": _make_download_url(bucket_name, storage_path, token),
                "storagePath": storage_path,
                "width": page.width,
                "height": page.height,
            }
        )

    now_ms = int(time.time() * 1000)
    summary = {
        "id": flyer.flyer_id,
        "title": flyer.title,
        "validFrom": flyer.valid_from,
        "validTo": flyer.valid_to,
        "pageCount": len(uploaded_pages),
        "coverUrl": uploaded_pages[0]["imageUrl"] if uploaded_pages else "",
        "source": flyer.source,
        "updatedAt": now_ms,
    }

    flyer_doc = {
        **summary,
        "storeId": flyer.store_id,
        "sourceUrl": flyer.source_url,
        "pages": uploaded_pages,
        "createdAt": now_ms,
    }

    store_ref.collection("flyers").document(flyer.flyer_id).set(flyer_doc)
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
    print(f"[{flyer.store_id}] Nahráno {len(uploaded_pages)} stránek -> {flyer.flyer_id}")
    return True
