"""Optional local OCR.

OCR is best-effort: if Tesseract (and its Python binding) are unavailable, the
function returns an empty string and the caller falls back to pasted text. This
keeps GuardianPost fully usable on machines without the tesseract binary.
"""
from __future__ import annotations

import io
import logging
from typing import Optional

logger = logging.getLogger("guardianpost.ocr")


def ocr_available() -> bool:
    try:
        import pytesseract  # noqa: F401
        from PIL import Image  # noqa: F401
    except Exception:
        return False
    try:
        import pytesseract

        pytesseract.get_tesseract_version()
        return True
    except Exception:
        return False


def extract_text(image_bytes: bytes, filename: Optional[str] = None) -> str:
    """Return text extracted from an image, or "" if OCR is not possible."""
    if not image_bytes:
        return ""
    try:
        import pytesseract
        from PIL import Image
    except Exception:
        logger.info("OCR libraries not installed; skipping image OCR.")
        return ""
    try:
        image = Image.open(io.BytesIO(image_bytes))
        text = pytesseract.image_to_string(image)
        return (text or "").strip()
    except Exception as exc:  # pragma: no cover - depends on system tesseract
        logger.warning("OCR failed (%s); falling back to pasted text.", exc)
        return ""
