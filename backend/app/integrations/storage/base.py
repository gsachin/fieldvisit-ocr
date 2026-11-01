from __future__ import annotations

from typing import Protocol


class Storage(Protocol):
    def save(self, content: bytes, sha256: str, extension: str) -> str: ...

    def read(self, storage_key: str) -> bytes: ...
