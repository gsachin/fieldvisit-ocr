from __future__ import annotations

import os


class LocalStorage:
    """Content-addressed local storage. Replace with S3 for production scale."""

    def __init__(self, root: str) -> None:
        self.root = os.path.abspath(root)
        os.makedirs(self.root, exist_ok=True)

    def save(self, content: bytes, sha256: str, extension: str) -> str:
        key = os.path.join(sha256[:2], f"{sha256}{extension}")
        path = os.path.join(self.root, key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            with open(path, "wb") as handle:
                handle.write(content)
        return key.replace(os.sep, "/")

    def read(self, storage_key: str) -> bytes:
        path = os.path.join(self.root, storage_key)
        with open(path, "rb") as handle:
            return handle.read()
