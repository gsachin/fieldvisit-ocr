"""F-09: audited material PATCH (master-data correction)."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select

from app.db.models import AuditLog
from tests.conftest import (
    DASHBOARD_PASSWORD,
    FIELD_PHONE,
    MOBILE_PHONE,
)


def _create_material(
    client,
    auth_headers,
    *,
    code: str,
    key: str,
    barcode: str | None = None,
    default_stock_location: str | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {"code": code, "name": code, "unit": "pcs"}
    if barcode is not None:
        body["barcode"] = barcode
    if default_stock_location is not None:
        body["default_stock_location"] = default_stock_location
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**auth_headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _login_headers(client, phone: str) -> dict[str, str]:
    response = client.post(
        "/v1/auth/login",
        json={"phone": phone, "password": DASHBOARD_PASSWORD},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _inventory_headers(client, mobile_user, grant_role) -> dict[str, str]:
    grant_role(MOBILE_PHONE, "inventory_user")
    return _login_headers(client, MOBILE_PHONE)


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


def test_patch_updates_barcode_price_gst_and_audits(
    client, mobile_user, grant_role
):
    auth = _inventory_headers(client, mobile_user, grant_role)
    material = _create_material(
        client, auth, code="PATCH-1", key="patch-create-1", barcode="890-0001"
    )
    assert material["barcode"] == "8900001"

    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={
            "name": "Filter v2",
            "barcode": "890 0002",
            "unit_price_minor": 12345,
            "gst_rate_bp": 1800,
        },
        headers={**auth, "Idempotency-Key": "patch-update-1"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["code"] == "PATCH-1"
    assert body["name"] == "Filter v2"
    assert body["barcode"] == "8900002"
    assert body["unit_price_minor"] == 12345
    assert body["gst_rate_bp"] == 1800

    audits = _audit_rows(client, "material.updated")
    assert len(audits) == 1
    assert audits[0].before["barcode"] == "8900001"
    assert audits[0].before["unit_price_minor"] == 0
    assert audits[0].after["barcode"] == "8900002"
    assert audits[0].after["unit_price_minor"] == 12345


def test_patch_rejects_duplicate_barcode(client, headers, mobile_user, grant_role):
    auth = _inventory_headers(client, mobile_user, grant_role)
    first = _create_material(
        client, auth, code="DUP-A", key="dup-a", barcode="8901111"
    )
    second = _create_material(
        client, auth, code="DUP-B", key="dup-b", barcode="8902222"
    )

    response = client.patch(
        f"/v1/materials/{second['id']}",
        json={"barcode": first["barcode"]},
        headers={**auth, "Idempotency-Key": "dup-patch"},
    )
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "BARCODE_DUPLICATE"

    lookup = client.get("/v1/materials/by-barcode/8902222", headers=headers)
    assert lookup.status_code == 200, lookup.text
    assert lookup.json()["id"] == second["id"]


def test_patch_rejects_code_change(client, mobile_user, grant_role):
    auth = _inventory_headers(client, mobile_user, grant_role)
    material = _create_material(client, auth, code="IMMUTABLE-1", key="immut-1")

    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={"code": "CHANGED-1"},
        headers={**auth, "Idempotency-Key": "immut-patch"},
    )
    assert response.status_code == 422, response.text

    lookup = client.get("/v1/materials", params={"q": "IMMUTABLE-1"}, headers=auth)
    assert lookup.status_code == 200, lookup.text
    assert [item["code"] for item in lookup.json()["items"]] == ["IMMUTABLE-1"]


def test_patch_requires_inventory_role(client, dashboard_user, mobile_headers):
    create_auth = _login_headers(client, FIELD_PHONE)
    material = _create_material(client, create_auth, code="ROLE-1", key="role-1")

    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={"name": "Not allowed"},
        headers={**mobile_headers, "Idempotency-Key": "role-patch"},
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_patch_is_idempotent(client, mobile_user, grant_role):
    auth = _inventory_headers(client, mobile_user, grant_role)
    material = _create_material(client, auth, code="IDEMP-1", key="idemp-1")
    request = {
        "json": {"unit_price_minor": 500},
        "headers": {**auth, "Idempotency-Key": "idemp-patch"},
    }

    first = client.patch(f"/v1/materials/{material['id']}", **request)
    second = client.patch(f"/v1/materials/{material['id']}", **request)
    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    assert first.json() == second.json()
    assert len(_audit_rows(client, "material.updated")) == 1


def test_patch_deactivate_removes_barcode_lookup(
    client, headers, mobile_user, grant_role
):
    auth = _inventory_headers(client, mobile_user, grant_role)
    material = _create_material(
        client, auth, code="OFF-1", key="off-1", barcode="8909999"
    )
    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={"active": False},
        headers={**auth, "Idempotency-Key": "off-patch"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["active"] is False

    lookup = client.get("/v1/materials/by-barcode/8909999", headers=headers)
    assert lookup.status_code == 404, lookup.text
    assert lookup.json()["code"] == "BARCODE_NOT_FOUND"


def test_patch_can_clear_default_location(client, mobile_user, grant_role):
    auth = _inventory_headers(client, mobile_user, grant_role)
    material = _create_material(
        client,
        auth,
        code="LOC-1",
        key="loc-1",
        default_stock_location="STORE-A",
    )
    assert material["default_location_id"] is not None

    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={"default_stock_location": None},
        headers={**auth, "Idempotency-Key": "loc-clear"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["default_stock_location"] is None
    assert response.json()["default_location_id"] is None
