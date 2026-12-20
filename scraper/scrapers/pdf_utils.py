from __future__ import annotations

import io
from pathlib import Path

from .base import ScrapedPage


def optimize_image_bytes_to_webp(
    raw_bytes: bytes,
    max_width: int = 1400,
    quality: int = 82,
) -> tuple[bytes, int, int]:
    """Zmenší obrázek na rozumnou šířku pro mobil/desktop a zkomprimuje jej do WebP."""
    from PIL import Image

    with Image.open(io.BytesIO(raw_bytes)) as img:
        rgb = img.convert("RGB")
        if rgb.width > max_width:
            ratio = max_width / float(rgb.width)
            new_size = (max_width, max(1, int(round(rgb.height * ratio))))
            rgb = rgb.resize(new_size, Image.Resampling.LANCZOS)

        buf = io.BytesIO()
        rgb.save(buf, format="WEBP", quality=quality, method=6)
        return buf.getvalue(), rgb.width, rgb.height


def render_pdf_bytes_to_webp(
    pdf_bytes: bytes,
    target_width: int = 1400,
    quality: int = 82,
) -> list[ScrapedPage]:
    """
    Převede PDF leták na ostré WebP stránky pomocí PyMuPDF (fitz).
    Nevyžaduje systémový Poppler, takže běží bez problémů na Windows i v GitHub Actions.
    """
    import fitz  # PyMuPDF
    from PIL import Image

    pages: list[ScrapedPage] = []
    with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
        for idx, page in enumerate(doc, start=1):
            rect = page.rect
            scale = min(2.5, target_width / max(1.0, rect.width))
            mat = fitz.Matrix(scale, scale)
            pix = page.get_pixmap(matrix=mat, alpha=False)

            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            buf = io.BytesIO()
            img.save(buf, format="WEBP", quality=quality, method=6)

            pages.append(
                ScrapedPage(
                    page_number=idx,
                    image_bytes=buf.getvalue(),
                    width=pix.width,
                    height=pix.height,
                    mime_type="image/webp",
                )
            )
    return pages


def load_local_images_to_webp(
    image_paths: list[Path],
    max_width: int = 1400,
    quality: int = 82,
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
