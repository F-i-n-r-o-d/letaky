from __future__ import annotations

import base64
import io
from pathlib import Path

from .base import ScrapedPage

# Bezpečný limit binárních bajtů před Base64 zakódováním,
# aby každý dokument ve Firestore zůstal bezpečně pod limitem 1 MiB.
MAX_FIRESTORE_IMAGE_BYTES = 600_000


def _encode_pil_within_limit(
    rgb_img,
    max_bytes: int = MAX_FIRESTORE_IMAGE_BYTES,
    initial_quality: int = 80,
) -> tuple[bytes, int, int]:
    from PIL import Image

    working = rgb_img
    for quality in (initial_quality, 68, 56):
        buf = io.BytesIO()
        working.save(buf, format="WEBP", quality=quality, method=6)
        data = buf.getvalue()
        if len(data) <= max_bytes:
            return data, working.width, working.height

    # Pokud je stránka mimořádně fotohustá, lehce ji zmenšíme a znovu zkomprimujeme
    new_w = max(720, int(working.width * 0.78))
    ratio = new_w / float(working.width)
    resized = working.resize((new_w, max(1, int(round(working.height * ratio)))), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    resized.save(buf, format="WEBP", quality=60, method=6)
    return buf.getvalue(), resized.width, resized.height


def optimize_image_bytes_to_webp(
    raw_bytes: bytes,
    max_width: int = 1250,
    quality: int = 80,
    max_bytes: int = MAX_FIRESTORE_IMAGE_BYTES,
) -> tuple[bytes, int, int]:
    """Zmenší obrázek na rozumnou šířku a zkomprimuje jej do WebP pod limit Firestore dokumentu."""
    from PIL import Image

    with Image.open(io.BytesIO(raw_bytes)) as img:
        rgb = img.convert("RGB")
        if rgb.width > max_width:
            ratio = max_width / float(rgb.width)
            new_size = (max_width, max(1, int(round(rgb.height * ratio))))
            rgb = rgb.resize(new_size, Image.Resampling.LANCZOS)
        return _encode_pil_within_limit(rgb, max_bytes=max_bytes, initial_quality=quality)


def make_cover_thumbnail_data_url(image_bytes: bytes, max_width: int = 440) -> str:
    """Vytvoří malý WebP náhled (~15–30 KB) titulní strany pro rychlé načítání domovské obrazovky."""
    thumb_bytes, _, _ = optimize_image_bytes_to_webp(
        image_bytes, max_width=max_width, quality=74, max_bytes=90_000
    )
    b64 = base64.b64encode(thumb_bytes).decode("ascii")
    return f"data:image/webp;base64,{b64}"


def bytes_to_data_url(image_bytes: bytes, mime_type: str = "image/webp") -> str:
    b64 = base64.b64encode(image_bytes).decode("ascii")
    return f"data:{mime_type};base64,{b64}"


def render_pdf_bytes_to_webp(
    pdf_bytes: bytes,
    target_width: int = 1250,
    quality: int = 80,
) -> list[ScrapedPage]:
    """
    Převede PDF leták na ostré WebP stránky pomocí PyMuPDF (fitz).
    Velikost každé stránky je hlídaná pod 600 KB pro bezpečné uložení přímo do Firestore.
    """
    import fitz  # PyMuPDF
    from PIL import Image

    pages: list[ScrapedPage] = []
    with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
        for idx, page in enumerate(doc, start=1):
            rect = page.rect
            scale = min(2.2, target_width / max(1.0, rect.width))
            mat = fitz.Matrix(scale, scale)
            pix = page.get_pixmap(matrix=mat, alpha=False)

            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            webp_bytes, w, h = _encode_pil_within_limit(img, initial_quality=quality)

            pages.append(
                ScrapedPage(
                    page_number=idx,
                    image_bytes=webp_bytes,
                    width=w,
                    height=h,
                    mime_type="image/webp",
                )
            )
    return pages


def load_local_images_to_webp(
    image_paths: list[Path],
    max_width: int = 1250,
    quality: int = 80,
) -> list[ScrapedPage]:
    """Načte sadu lokálních obrázků stránek (PNG/JPG/WebP) a převede je do WebP."""
    pages: list[ScrapedPage] = []
    for idx, path in enumerate(sorted(image_paths), start=1):
        webp_bytes, w, h = optimize_image_bytes_to_webp(
            path.read_bytes(), max_width=max_width, quality=quality
        )
        pages.append(
            ScrapedPage(
                page_number=idx,
                image_bytes=webp_bytes,
                width=w,
                height=h,
                mime_type="image/webp",
            )
        )
    return pages
