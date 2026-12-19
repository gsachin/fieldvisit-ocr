from __future__ import annotations

import os


class LocalStorage:
    """Content-addressed local storage for development and the local fallback."""

    def __init__(self, root: str) -> None:
        self.root = os.path.abspath(root)
        os.makedirs(self.root, exist_ok=True)

    def _path(self, storage_key: str) -> str:
        normalized = storage_key.replace("\\", "/").lstrip("/")
        if ".." in normalized.split("/"):
            raise ValueError("storage key must not escape the storage root")
        path = os.path.abspath(os.path.join(self.root, *normalized.split("/")))
        if path != self.root and not path.startswith(self.root + os.sep):
            raise ValueError("storage key must not escape the storage root")
        return path

    def save(self, content: bytes, sha256: str, extension: str) -> str:
        key = f"{sha256[:2]}/{sha256}{extension}"
        path = self._path(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            with open(path, "wb") as handle:
                handle.write(content)
        return key

    def save_at(self, storage_key: str, content: bytes) -> str:
        """Write at an explicit key (e.g. a material-owned image path)."""
        key = storage_key.replace("\\", "/").lstrip("/")
        path = self._path(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as handle:
            handle.write(content)
        return key

    def read(self, storage_key: str) -> bytes:
        with open(self._path(storage_key), "rb") as handle:
            return handle.read()

    def exists(self, storage_key: str) -> bool:
        return os.path.isfile(self._path(storage_key))

    def delete(self, storage_key: str) -> None:
        path = self._path(storage_key)
        if os.path.exists(path):
            os.remove(path)

    def signed_url(self, storage_key: str, expires_in: int | None = None) -> str:
        raise NotImplementedError("signed URLs require STORAGE_BACKEND=s3")

    def signed_upload_url(
        self, storage_key: str, content_type: str, expires_in: int | None = None
    ) -> str:
        raise NotImplementedError("signed upload URLs require STORAGE_BACKEND=s3")
