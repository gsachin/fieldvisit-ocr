from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol


class OcrUnavailable(Exception):
    pass


@dataclass
class OcrResult:
    text: str
    confidence: float | None = None


class OcrProvider(Protocol):
    async def recognize(
        self,
        content: bytes,
        mime: str,
        languages: list[str],
    ) -> OcrResult: ...
