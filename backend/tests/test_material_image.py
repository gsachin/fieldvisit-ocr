"""MM-C: material image upload, private read and delete."""

from __future__ import annotations

import hashlib
import uuid
from typing import Any

from sqlalchemy import select

from app.db.models import AuditLog, Material
from tests.conftest import DASHBOARD_PASSWORD, FIELD_PHONE

PNG = b"\x89PNG\r\n\x1a\n" + b"mm-c-image-bytes"
MAX_BYTES = 5 * 1024 * 1024


def _login_headers(client, phone: str) -> dict[str, str]:
    response = client.post(
        "/v1/auth/login",
        json={"phone": phone, "password": DASHBOARD_PASSWORD},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _create_material(
    client,
    auth_headers,
    *,
    code: str,
    barcode: str | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {"code": code, "name": code, "unit": "pcs"}
    if barcode is not None:
        body["barcode"] = barcode
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**auth_headers, "Idempotency-Key": f"{code}-create"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _audit_rows(client, action: str) -> list[AuditLog]:
    factory = client.app.state.session_factory
    with factory() as db:
        return list(
            db.scalars(
                select(AuditLog)
                .where(AuditLog.action == action)
                .order_by(AuditLog.created_at)
            ).all()
        )


def _image_url(material_id: str) -> str:
    return f"/v1/materials/{material_id}/image"


def test_upload_read_and_delete_material_image(
    client, dashboard_user, mobile_headers
):
    auth = _login_headers(client, FIELD_PHONE)
    material = _create_material(client, auth, code="IMG-1")
    sha = hashlib.sha256(PNG).hexdigest()

    upload = client.put(
        _image_url(material["id"]),
        files={"file": ("part.png", PNG, "image/png")},
        headers=auth,
    )
    assert upload.status_code == 200, upload.text
    assert upload.json()["has_image"] is True

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Material, uuid.UUID(material["id"]))
        assert row is not None
        assert row.image_storage_key == f"materials/{row.id}/{sha}.png"
        assert row.image_mime == "image/png"
        assert row.image_sha256 == sha
        assert row.image_updated_at is not None
        storage_key = row.image_storage_key
    assert client.app.state.storage.exists(storage_key)

    image = client.get(_image_url(material["id"]), headers=mobile_headers)
    assert image.status_code == 200, image.text
    assert image.content == PNG
    assert image.headers["content-type"] == "image/png"
    assert image.headers["cache-control"] == "private, max-age=300"
    assert image.headers["etag"] == f'"{sha}"'
    assert image.headers["x-content-type-options"] == "nosniff"

    audits = _audit_rows(client, "material.image_updated")
    assert len(audits) == 1
    assert audits[0].before["has_image"] is False
    assert audits[0].after["has_image"] is True
    assert audits[0].after["operation"] == "upload"
    assert audits[0].after["sha256"] == sha

    delete = client.delete(_image_url(material["id"]), headers=auth)
    assert delete.status_code == 204, delete.text

    with factory() as db:
        row = db.get(Material, uuid.UUID(material["id"]))
        assert row is not None
        assert row.image_storage_key is None
        assert row.image_mime is None
        assert row.image_sha256 is None
        assert row.image_updated_at is None
    assert not client.app.state.storage.exists(storage_key)

    missing = client.get(_image_url(material["id"]), headers=mobile_headers)
    assert missing.status_code == 404, missing.text

    audits = _audit_rows(client, "material.image_updated")
    assert len(audits) == 2
    assert audits[1].after["operation"] == "delete"
    assert audits[1].after["has_image"] is False


def test_conditional_get_returns_304_when_etag_matches(
    client, dashboard_user, mobile_headers
):
    auth = _login_headers(client, FIELD_PHONE)
    material = _create_material(client, auth, code="IMG-ETAG")
    upload = client.put(
        _image_url(material["id"]),
        files={"file": ("part.png", PNG, "image/png")},
        headers=auth,
    )
    assert upload.status_code == 200, upload.text
    etag = f'"{hashlib.sha256(PNG).hexdigest()}"'

    for header in (
        etag,
        f"W/{etag}",
        f'"other", {etag}',
        "*",
    ):
        conditional = client.get(
            _image_url(material["id"]),
            headers={**mobile_headers, "If-None-Match": header},
        )
        assert conditional.status_code == 304, (header, conditional.text)
        assert conditional.content == b""
        assert conditional.headers["etag"] == etag
        assert conditional.headers["cache-control"] == "private, max-age=300"
        assert conditional.headers["x-content-type-options"] == "nosniff"

    # A different validator still returns the full image.
    stale = client.get(
        _image_url(material["id"]),
        headers={**mobile_headers, "If-None-Match": '"stale"'},
    )
    assert stale.status_code == 200, stale.text
    assert stale.content == PNG
    assert stale.headers["etag"] == etag

    # Uploading a new image changes the ETag; the old validator no longer matches.
    replacement = b"\x89PNG\r\n\x1a\n" + b"replacement-image"
    replaced = client.put(
        _image_url(material["id"]),
        files={"file": ("part.png", replacement, "image/png")},
        headers=auth,
    )
    assert replaced.status_code == 200, replaced.text
    refreshed = client.get(
        _image_url(material["id"]),
        headers={**mobile_headers, "If-None-Match": etag},
    )
    assert refreshed.status_code == 200, refreshed.text
    assert refreshed.content == replacement

    # A missing image is 404 even with a matching validator.
    deleted = client.delete(_image_url(material["id"]), headers=auth)
    assert deleted.status_code == 204, deleted.text
    missing = client.get(
        _image_url(material["id"]),
        headers={**mobile_headers, "If-None-Match": etag},
    )
    assert missing.status_code == 404, missing.text


def test_barcode_lookup_exposes_has_image(client, dashboard_user, mobile_headers):
    """MM-E: the mobile lookup can decide whether to request the image."""
    auth = _login_headers(client, FIELD_PHONE)
    material = _create_material(client, auth, code="IMG-LOOKUP", barcode="IMGBC1")

    before = client.get("/v1/materials/by-barcode/IMGBC1", headers=mobile_headers)
    assert before.status_code == 200, before.text
    assert before.json()["has_image"] is False

    upload = client.put(
        _image_url(material["id"]),
        files={"file": ("part.png", PNG, "image/png")},
        headers=auth,
    )
    assert upload.status_code == 200, upload.text

    after = client.get("/v1/materials/by-barcode/IMGBC1", headers=mobile_headers)
    assert after.status_code == 200, after.text
    assert after.json()["has_image"] is True


def test_material_image_rejects_wrong_type_and_bytes(client, dashboard_user):
    auth = _login_headers(client, FIELD_PHONE)
    material = _create_material(client, auth, code="IMG-BAD")

    unsupported = client.put(
        _image_url(material["id"]),
        files={"file": ("part.gif", b"GIF89a-not-accepted", "image/gif")},
        headers=auth,
    )
    assert unsupported.status_code == 415, unsupported.text
    assert unsupported.json()["code"] == "MATERIAL_IMAGE_INVALID"

    spoofed = client.put(
        _image_url(material["id"]),
        files={"file": ("part.png", b"not-a-png", "image/png")},
        headers=auth,
    )
    assert spoofed.status_code == 422, spoofed.text
    assert spoofed.json()["code"] == "MATERIAL_IMAGE_INVALID"

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Material, uuid.UUID(material["id"]))
        assert row is not None and row.image_storage_key is None
    assert _audit_rows(client, "material.image_updated") == []


def test_material_image_rejects_oversized_upload(client, dashboard_user):
    auth = _login_headers(client, FIELD_PHONE)
    material = _create_material(client, auth, code="IMG-BIG")
    oversized = PNG + b"\x00" * MAX_BYTES

    response = client.put(
        _image_url(material["id"]),
        files={"file": ("part.png", oversized, "image/png")},
        headers=auth,
    )
    assert response.status_code == 413, response.text
    assert response.json()["code"] == "MATERIAL_IMAGE_TOO_LARGE"

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Material, uuid.UUID(material["id"]))
        assert row is not None and row.image_storage_key is None


def test_material_image_requires_inventory_role_and_auth(
    client, dashboard_user, mobile_headers
):
    auth = _login_headers(client, FIELD_PHONE)
    material = _create_material(client, auth, code="IMG-AUTH")
    url = _image_url(material["id"])

    upload = client.put(
        url,
        files={"file": ("part.png", PNG, "image/png")},
        headers=mobile_headers,
    )
    assert upload.status_code == 403, upload.text
    assert upload.json()["code"] == "FORBIDDEN"

    delete = client.delete(url, headers=mobile_headers)
    assert delete.status_code == 403, delete.text
    assert delete.json()["code"] == "FORBIDDEN"

    anonymous = client.get(url)
    assert anonymous.status_code == 401, anonymous.text
    assert anonymous.json()["code"] == "UNAUTHORIZED"
