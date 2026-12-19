from __future__ import annotations

from fastapi import UploadFile

from app.api.errors import AppError

_CHUNK_BYTES = 1024 * 1024


async def read_upload_limited(
    file: UploadFile,
    max_bytes: int,
    *,
    code: str = "ATTACHMENT_TOO_LARGE",
    label: str = "Attachment",
) -> bytes:
    """Read an upload in chunks, rejecting as soon as the limit is exceeded.

    The body is never buffered unbounded: at most ``max_bytes`` plus one
    chunk is held in memory (defect #6). ``code``/``label`` let callers keep
    their own problem-code vocabulary (e.g. material images).
    """

    declared = getattr(file, "size", None)
    if declared is not None and declared > max_bytes:
        raise AppError(
            413,
            code,
            f"{label} exceeds the {max_bytes} byte limit.",
            title=f"{label} too large",
        )
    chunks: list[bytes] = []
    total = 0
    while chunk := await file.read(_CHUNK_BYTES):
        total += len(chunk)
        if total > max_bytes:
            raise AppError(
                413,
                code,
                f"{label} exceeds the {max_bytes} byte limit.",
                title=f"{label} too large",
            )
        chunks.append(chunk)
    return b"".join(chunks)
