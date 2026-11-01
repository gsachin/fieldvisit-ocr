from __future__ import annotations

from app.integrations.ocr.base import OcrResult


class PassthroughOcr:
    """Used when the bot already supplied OCR text with the submission."""

    async def recognize(
        self,
        content: bytes,
        mime: str,
        languages: list[str],
    ) -> OcrResult:
        return OcrResult(text="", confidence=None)
