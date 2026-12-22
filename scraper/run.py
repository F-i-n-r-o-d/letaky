from __future__ import annotations

import argparse
from datetime import date, timedelta
from pathlib import Path
import sys

from scrapers.base import ScrapedFlyer, make_stable_flyer_id
from scrapers.pdf_utils import load_local_images_to_webp, render_pdf_bytes_to_webp
from scrapers.registry import SCRAPER_REGISTRY, get_scraper


def save_dry_run(flyer: ScrapedFlyer, out_dir: Path) -> None:
    target = out_dir / flyer.store_id / flyer.flyer_id
    target.mkdir(parents=True, exist_ok=True)
    for page in flyer.pages:
        (target / f"page-{page.page_number:03d}.webp").write_bytes(page.image_bytes)
    print(f"[dry-run] Uloženo {len(flyer.pages)} stránek do {target}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Pipeline pro stahování a import akčních letáků do Firestore (Firebase Spark)."
    )
    parser.add_argument(
        "--stores",
        nargs="+",
        default=list(SCRAPER_REGISTRY.keys()),
        help="ID obchodů ke stažení (výchozí: všechny registrované).",
    )
    parser.add_argument(
        "--manual-pdf",
        type=Path,
        help="Fallback: cesta k lokálnímu PDF letáku (vyžaduje 1 obchod v --stores).",
    )
    parser.add_argument(
        "--manual-images-dir",
        type=Path,
        help="Fallback: složka s obrázky stránek letáku (PNG/JPG/WebP).",
    )
    parser.add_argument("--title", type=str, help="Volitelný název pro manuální import.")
    parser.add_argument("--valid-from", type=str, help="Platnost od (YYYY-MM-DD).")
    parser.add_argument("--valid-to", type=str, help="Platnost do (YYYY-MM-DD).")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Nenahrává do Firestore; uloží vygenerované WebP stránky do scraper/output/.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Vynutí přepsání i když má leták stejné ID.",
    )
    args = parser.parse_args()

    # Manuální fallback z lokálního PDF nebo složky obrázků
    if args.manual_pdf or args.manual_images_dir:
        if len(args.stores) != 1:
            print("CHYBA: Pro manuální import zadejte přesně jeden obchod přes --stores.", file=sys.stderr)
            return 2

        store_id = args.stores[0]
        scraper = get_scraper(store_id)
        today = date.today()
        v_from = args.valid_from or today.isoformat()
        v_to = args.valid_to or (today + timedelta(days=6)).isoformat()

        if args.manual_pdf:
            pages = render_pdf_bytes_to_webp(args.manual_pdf.read_bytes())
            ident = f"{args.manual_pdf.name}-{v_from}"
        else:
            img_paths = [
                p
                for p in args.manual_images_dir.iterdir()
                if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
            ]
            pages = load_local_images_to_webp(img_paths)
            ident = f"{args.manual_images_dir.name}-{v_from}"

        flyer = ScrapedFlyer(
            store_id=store_id,
            flyer_id=make_stable_flyer_id(store_id, ident),
            title=args.title or f"Akční leták {scraper.store_name}",
            valid_from=v_from,
            valid_to=v_to,
            source="manual",
            pages=pages,
        )

        if args.dry_run:
            save_dry_run(flyer, Path(__file__).parent / "output")
        else:
            from firebase_uploader import upload_flyer_to_firebase

            upload_flyer_to_firebase(scraper, flyer, force=args.force)
        return 0

    # Automatizovaný režim přes StoreScraper (rychlá kontrola stavu -> stahuje jen když je nový leták)
    had_error = False
    for store_id in args.stores:
        try:
            scraper = get_scraper(store_id)
            active_flyer_id: str | None = None
            configured_url: str | None = None
            if not args.dry_run:
                from firebase_uploader import get_store_state

                active_flyer_id, configured_url = get_store_state(store_id)

            print(f"[{store_id}] Kontroluji aktuální leták…")
            flyer = scraper.fetch_current_flyer(
                url_override=configured_url,
                known_flyer_id=None if args.force else active_flyer_id,
            )
            if flyer is None:
                continue

            if args.dry_run:
                save_dry_run(flyer, Path(__file__).parent / "output")
            else:
                from firebase_uploader import upload_flyer_to_firebase

                upload_flyer_to_firebase(scraper, flyer, force=args.force)
        except Exception as exc:
            had_error = True
            print(f"[{store_id}] CHYBA: {exc}", file=sys.stderr)

    return 1 if had_error else 0


if __name__ == "__main__":
    raise SystemExit(main())
