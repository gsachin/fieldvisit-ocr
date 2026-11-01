from __future__ import annotations

from app.config import Settings
from app.integrations.ocr.base import OcrProvider
from app.integrations.ocr.paddle import PaddleOcr
from app.integrations.ocr.passthrough import PassthroughOcr


def build_ocr_provider(settings: Settings) -> OcrProvider:
    if settings.ocr_provider == "paddle":
        return PaddleOcr([part.strip() for part in settings.ocr_languages.split(",")])
    return PassthroughOcr()
