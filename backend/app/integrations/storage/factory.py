from __future__ import annotations

from app.config import Settings
from app.integrations.storage.base import Storage
from app.integrations.storage.local import LocalStorage
from app.integrations.storage.s3 import S3Storage


def build_storage(settings: Settings) -> Storage:
    if settings.storage_backend == "s3":
        if not settings.s3_bucket or not str(settings.s3_bucket).strip():
            raise ValueError("S3_BUCKET is required when STORAGE_BACKEND=s3")
        return S3Storage(
            settings.s3_bucket,
            prefix=settings.s3_prefix,
            region=settings.s3_region,
            kms_key_id=settings.s3_kms_key_id,
            endpoint_url=settings.s3_endpoint_url,
            force_path_style=settings.s3_force_path_style,
            presign_expires_seconds=settings.s3_presign_expires_seconds,
        )
    return LocalStorage(settings.attachment_dir)
