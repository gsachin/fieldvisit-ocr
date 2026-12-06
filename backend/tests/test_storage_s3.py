from __future__ import annotations

import io

import pytest

from app.config import Settings
from app.integrations.storage.factory import build_storage
from app.integrations.storage.local import LocalStorage
from app.integrations.storage.s3 import S3Storage

SHA = "a" * 64


class FakeNotFound(Exception):
    response = {"Error": {"Code": "404"}}


class FakeS3:
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}
        self.calls: list[tuple[str, dict]] = []

    def put_object(self, **kwargs):
        self.calls.append(("put_object", kwargs))
        self.objects[kwargs["Key"]] = kwargs["Body"]
        return {"ETag": "etag"}

    def get_object(self, **kwargs):
        self.calls.append(("get_object", kwargs))
        if kwargs["Key"] not in self.objects:
            raise FakeNotFound()
        return {"Body": io.BytesIO(self.objects[kwargs["Key"]])}

    def head_object(self, **kwargs):
        self.calls.append(("head_object", kwargs))
        if kwargs["Key"] not in self.objects:
            raise FakeNotFound()
        return {"ContentLength": len(self.objects[kwargs["Key"]])}

    def delete_object(self, **kwargs):
        self.calls.append(("delete_object", kwargs))
        self.objects.pop(kwargs["Key"], None)
        return {}

    def generate_presigned_url(self, operation, Params, ExpiresIn):
        self.calls.append(("presign", {"operation": operation, "Params": Params, "ExpiresIn": ExpiresIn}))
        return (
            f"https://s3.example/{Params['Key']}?op={operation}"
            f"&expires={ExpiresIn}&sse={Params.get('ServerSideEncryption', '')}"
        )


@pytest.fixture
def storage() -> S3Storage:
    return S3Storage(
        "anita-evidence",
        prefix="evidence",
        kms_key_id="kms-key",
        presign_expires_seconds=300,
        client=FakeS3(),
    )


def test_save_uses_content_addressed_key_and_sse(storage: S3Storage):
    key = storage.save(b"payload", SHA, ".jpg")
    assert key == f"evidence/aa/{SHA}.jpg"
    _, kwargs = storage.client.calls[0]
    assert kwargs["Bucket"] == "anita-evidence"
    assert kwargs["Key"] == key
    assert kwargs["ServerSideEncryption"] == "aws:kms"
    assert kwargs["SSEKMSKeyId"] == "kms-key"


def test_read_exists_delete(storage: S3Storage):
    key = storage.save(b"payload", SHA, ".jpg")
    assert storage.read(key) == b"payload"
    assert storage.exists(key) is True
    storage.delete(key)
    assert storage.exists(key) is False
    with pytest.raises(FileNotFoundError):
        storage.read(key)


def test_signed_urls_are_scoped_and_expiring(storage: S3Storage):
    key = f"evidence/aa/{SHA}.jpg"
    url = storage.signed_url(key)
    assert "op=get_object" in url and "expires=300" in url
    upload = storage.signed_upload_url(key, "image/jpeg", expires_in=120)
    assert "op=put_object" in upload and "expires=120" in upload and "sse=aws:kms" in upload


def test_rejects_path_traversal(storage: S3Storage):
    with pytest.raises(ValueError):
        storage.read("../secret")


def test_factory_defaults_to_local(tmp_path):
    settings = Settings(attachment_dir=str(tmp_path), storage_backend="local")
    assert isinstance(build_storage(settings), LocalStorage)


def test_factory_s3_requires_bucket():
    settings = Settings(storage_backend="s3", s3_bucket=None)
    with pytest.raises(ValueError):
        build_storage(settings)


def test_local_storage_rejects_path_traversal(tmp_path):
    storage = LocalStorage(str(tmp_path))
    with pytest.raises(ValueError):
        storage.read("../secret")
