from __future__ import annotations

import asyncio

from app.integrations.ocr.base import OcrResult, OcrUnavailable


class PaddleOcr:
    """Self-hosted PaddleOCR provider, matching the original prototype.

    The dependency is optional. Selecting this provider without the packages
    installed returns a clear 503 instead of breaking application start-up.
    """

    def __init__(self, languages: list[str]) -> None:
        self.languages = languages
        self._engine = None

    def _load(self):
        if self._engine is not None:
            return self._engine
        try:
            from paddleocr import PaddleOCR  # type: ignore
        except ImportError as exc:  # pragma: no cover - optional dependency
            raise OcrUnavailable("PaddleOCR is not installed on this host.") from exc

        # PaddleOCR uses one recognition model per language pass. English is
        # the primary pass; Devanagari is handled by the same package's model
        # set in production configuration.
        self._engine = PaddleOCR(
            lang="en",
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False,
            enable_mkldnn=False,
        )
        return self._engine

    def _recognize(self, content: bytes) -> OcrResult:
        try:
            import io

            import numpy as np
            from PIL import Image
        except ImportError as exc:  # pragma: no cover - optional dependency
            raise OcrUnavailable("Pillow and NumPy are required for server OCR.") from exc

        engine = self._load()
        image = Image.open(io.BytesIO(content)).convert("RGB")
        results = engine.predict(np.array(image))
        lines: list[str] = []
        scores: list[float] = []
        for result in results:
            lines.extend(result.get("rec_texts", []))
            scores.extend(result.get("rec_scores", []))
        confidence = float(sum(scores) / len(scores)) if scores else None
        return OcrResult(text="\n".join(lines), confidence=confidence)

    async def recognize(
        self,
        content: bytes,
        mime: str,
        languages: list[str],
    ) -> OcrResult:
        return await asyncio.to_thread(self._recognize, content)
