from __future__ import annotations

from typing import Any


class S3Storage:
    """Content-addressed S3 storage with SSE-KMS and presigned access.

    The key layout matches LocalStorage (`<prefix>/<sha[:2]>/<sha><ext>`) so a
    migrated object keeps its stable storage key. The bucket policy, default
    encryption and lifecycle live in Terraform; this adapter only writes objects
    and issues short-lived signed URLs.
    """

    def __init__(
        self,
        bucket: str,
        *,
        prefix: str = "evidence",
        region: str = "ap-south-1",
        kms_key_id: str | None = None,
        endpoint_url: str | None = None,
        force_path_style: bool = False,
        presign_expires_seconds: int = 300,
        client: Any | None = None,
    ) -> None:
        if not bucket or not str(bucket).strip():
            raise ValueError("S3 bucket is required when STORAGE_BACKEND=s3")
        self.bucket = str(bucket).strip()
        self.prefix = prefix.strip("/")
        self.kms_key_id = kms_key_id
        self.presign_expires_seconds = max(1, min(int(presign_expires_seconds), 604800))
        if client is not None:
            self.client = client
        else:
            import boto3
            from botocore.config import Config

            config = Config(s3={"addressing_style": "path"}) if force_path_style else None
            self.client = boto3.client(
                "s3", region_name=region, endpoint_url=endpoint_url, config=config
            )

    def _key(self, sha256: str, extension: str) -> str:
        return f"{self.prefix}/{sha256[:2]}/{sha256}{extension}" if self.prefix else f"{sha256[:2]}/{sha256}{extension}"

    def _safe_key(self, storage_key: str) -> str:
        normalized = storage_key.replace("\\", "/").lstrip("/")
        if ".." in normalized.split("/"):
            raise ValueError("storage key must not escape the object prefix")
        return normalized

    def _sse_args(self) -> dict[str, str]:
        if not self.kms_key_id:
            return {}
        return {"ServerSideEncryption": "aws:kms", "SSEKMSKeyId": self.kms_key_id}

    def save(self, content: bytes, sha256: str, extension: str) -> str:
        key = self._key(sha256, extension)
        self.client.put_object(Bucket=self.bucket, Key=key, Body=content, **self._sse_args())
        return key

    def save_at(self, storage_key: str, content: bytes) -> str:
        """Write at an explicit key (e.g. a material-owned image path)."""
        key = self._safe_key(storage_key)
        self.client.put_object(Bucket=self.bucket, Key=key, Body=content, **self._sse_args())
        return key

    def read(self, storage_key: str) -> bytes:
        key = self._safe_key(storage_key)
        try:
            response = self.client.get_object(Bucket=self.bucket, Key=key)
        except Exception as exc:  # botocore ClientError; keep the adapter dependency-light
            if _is_not_found(exc):
                raise FileNotFoundError(key) from exc
            raise
        body = response.get("Body")
        if body is None:
            return b""
        return body.read()

    def exists(self, storage_key: str) -> bool:
        key = self._safe_key(storage_key)
        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
        except Exception as exc:
            if _is_not_found(exc):
                return False
            raise
        return True

    def delete(self, storage_key: str) -> None:
        key = self._safe_key(storage_key)
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def signed_url(self, storage_key: str, expires_in: int | None = None) -> str:
        key = self._safe_key(storage_key)
        return self.client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=self._expiry(expires_in),
        )

    def signed_upload_url(
        self, storage_key: str, content_type: str, expires_in: int | None = None
    ) -> str:
        key = self._safe_key(storage_key)
        params = {"Bucket": self.bucket, "Key": key, "ContentType": content_type}
        params.update(self._sse_args())
        return self.client.generate_presigned_url(
            "put_object", Params=params, ExpiresIn=self._expiry(expires_in)
        )

    def _expiry(self, expires_in: int | None) -> int:
        if expires_in is None:
            return self.presign_expires_seconds
        return max(1, min(int(expires_in), 604800))


def _is_not_found(exc: Exception) -> bool:
    response = getattr(exc, "response", None)
    if not isinstance(response, dict):
        return False
    code = str((response.get("Error") or {}).get("Code", ""))
    return code in {"404", "NoSuchKey", "NotFound"}
