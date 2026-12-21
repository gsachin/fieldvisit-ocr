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
    default_location_id: str | None = None,
    part_number: str | None = None,
    description: str | None = None,
    minimum_level: float | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {"code": code, "name": code, "unit": "pcs"}
    if barcode is not None:
        body["barcode"] = barcode
    if default_location_id is not None:
        body["default_location_id"] = default_location_id
    if part_number is not None:
        body["part_number"] = part_number
    if description is not None:
        body["description"] = description
    if minimum_level is not None:
        body["minimum_level"] = minimum_level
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
    # DEC-02/MW-06: commercial fields (sale price/GST/HSN) are editable only
    # by master-data/system admins; inventory_user edits stock fields only.
    grant_role(MOBILE_PHONE, "master_data_admin")
    auth = _login_headers(client, MOBILE_PHONE)
    material = _create_material(
        client, auth, code="PATCH-1", key="patch-create-1", barcode="890-0001"
    )
    assert material["barcode"] == "8900001"

    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={
            "name": "Filter v2",
            "barcode": "890 0002",
            "chargeable": True,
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
    assert body["chargeable"] is True
    assert body["unit_price_minor"] == 12345
    assert body["gst_rate_bp"] == 1800

    audits = _audit_rows(client, "material.updated")
    assert len(audits) == 1
    assert audits[0].before["barcode"] == "8900001"
    assert audits[0].before["unit_price_minor"] == 0
    assert audits[0].before["chargeable"] is False
    assert audits[0].after["barcode"] == "8900002"
    assert audits[0].after["unit_price_minor"] == 12345
    assert audits[0].after["chargeable"] is True


def test_inventory_user_cannot_edit_commercial_fields(
    client, mobile_user, grant_role
):
    """DEC-02/MW-06: inventory_user edits stock fields, not pricing/tax."""
    auth = _inventory_headers(client, mobile_user, grant_role)
    material = _create_material(client, auth, code="COMM-1", key="comm-1")

    # Crafted create/patch with any commercial field is rejected.
    create_denied = client.post(
        "/v1/materials",
        json={
            "code": "COMM-2",
            "name": "Denied price",
            "unit": "pcs",
            "unit_price_minor": 100,
        },
        headers={**auth, "Idempotency-Key": "comm-create-denied"},
    )
    assert create_denied.status_code == 403, create_denied.text
    assert create_denied.json()["code"] == "COMMERCIAL_FIELD_FORBIDDEN"
    assert [row["field"] for row in create_denied.json()["fields"]] == [
        "unit_price_minor"
    ]

    patch_denied = client.patch(
        f"/v1/materials/{material['id']}",
        json={
            "name": "Stock rename still blocked?",
            "unit_price_minor": 12345,
            "gst_rate_bp": 1800,
            "hsn_sac": "8481",
        },
        headers={**auth, "Idempotency-Key": "comm-patch-denied"},
    )
    assert patch_denied.status_code == 403, patch_denied.text
    body = patch_denied.json()
    assert body["code"] == "COMMERCIAL_FIELD_FORBIDDEN"
    assert {row["field"] for row in body["fields"]} == {
        "unit_price_minor",
        "gst_rate_bp",
        "hsn_sac",
    }

    # Stock-field patch still works and leaves commercial values untouched.
    allowed = client.patch(
        f"/v1/materials/{material['id']}",
        json={"name": "Stock rename", "minimum_level": 3},
        headers={**auth, "Idempotency-Key": "comm-patch-stock"},
    )
    assert allowed.status_code == 200, allowed.text
    saved = allowed.json()
    assert saved["name"] == "Stock rename"
    assert saved["minimum_level"] == 3
    assert saved["unit_price_minor"] == 0
    assert saved["gst_rate_bp"] is None
    assert saved["price_visible"] is True
    assert saved["cost_visible"] is False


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

    lookup = client.get("/v1/materials/by-barcode/8902222", headers=auth)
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
        "json": {"minimum_level": 5},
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

    lookup = client.get("/v1/materials/by-barcode/8909999", headers=auth)
    assert lookup.status_code == 404, lookup.text
    assert lookup.json()["code"] == "BARCODE_NOT_FOUND"


def test_patch_can_clear_default_location(client, mobile_user, grant_role):
    auth = _inventory_headers(client, mobile_user, grant_role)
    location = client.post(
        "/v1/stock-locations",
        json={"code": "STORE-A", "name": "Store A", "kind": "stores"},
        headers={**auth, "Idempotency-Key": "loc-store-a"},
    )
    assert location.status_code == 201, location.text
    material = _create_material(
        client,
        auth,
        code="LOC-1",
        key="loc-1",
        default_location_id=location.json()["id"],
    )
    assert material["default_location_id"] == location.json()["id"]

    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={"default_location_id": None},
        headers={**auth, "Idempotency-Key": "loc-clear"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["default_stock_location"] is None
    assert response.json()["default_location_id"] is None


def test_create_and_patch_master_fields(client, mobile_user, grant_role):
    """MM-B: description, minimum level and derived image state."""
    auth = _inventory_headers(client, mobile_user, grant_role)
    material = _create_material(
        client,
        auth,
        code="MM-B-1",
        key="mm-b-create",
        part_number="PN-1001",
        description="  Replacement filter  ",
        minimum_level=2.5,
    )
    assert material["description"] == "Replacement filter"
    assert material["minimum_level"] == 2.5
    assert material["part_number"] == "PN-1001"
    assert material["has_image"] is False

    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={
            "description": "  Updated filter  ",
            "minimum_level": 4,
            "part_number": "PN-1002",
        },
        headers={**auth, "Idempotency-Key": "mm-b-patch"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["description"] == "Updated filter"
    assert body["minimum_level"] == 4
    assert body["part_number"] == "PN-1002"
    assert body["has_image"] is False

    audits = _audit_rows(client, "material.updated")
    assert len(audits) == 1
    assert audits[0].before["description"] == "Replacement filter"
    assert audits[0].after["description"] == "Updated filter"
    assert audits[0].before["minimum_level"] == 2.5
    assert audits[0].after["minimum_level"] == 4
    assert audits[0].before["part_number"] == "PN-1001"
    assert audits[0].after["part_number"] == "PN-1002"


def test_negative_minimum_level_rejected_on_create_and_patch(
    client, mobile_user, grant_role
):
    auth = _inventory_headers(client, mobile_user, grant_role)

    create = client.post(
        "/v1/materials",
        json={
            "code": "NEG-MIN",
            "name": "Negative minimum",
            "unit": "pcs",
            "minimum_level": -1,
        },
        headers={**auth, "Idempotency-Key": "neg-min-create"},
    )
    assert create.status_code == 422, create.text

    material = _create_material(
        client, auth, code="NEG-MIN-OK", key="neg-min-ok"
    )
    patch = client.patch(
        f"/v1/materials/{material['id']}",
        json={"minimum_level": -0.5},
        headers={**auth, "Idempotency-Key": "neg-min-patch"},
    )
    assert patch.status_code == 422, patch.text

    lookup = client.get(
        "/v1/materials", params={"q": "NEG-MIN-OK"}, headers=auth
    )
    assert lookup.status_code == 200, lookup.text
    assert lookup.json()["items"][0]["minimum_level"] is None


def test_part_number_is_unique_when_present(client, mobile_user, grant_role):
    auth = _inventory_headers(client, mobile_user, grant_role)
    first = _create_material(
        client, auth, code="PN-A", key="pn-a", part_number="UNIQ-1"
    )
    second = _create_material(
        client, auth, code="PN-B", key="pn-b", part_number="UNIQ-2"
    )

    create_duplicate = client.post(
        "/v1/materials",
        json={
            "code": "PN-C",
            "name": "Part C",
            "unit": "pcs",
            "part_number": "UNIQ-1",
        },
        headers={**auth, "Idempotency-Key": "pn-c"},
    )
    assert create_duplicate.status_code == 409, create_duplicate.text
    assert create_duplicate.json()["code"] == "PART_NUMBER_DUPLICATE"

    patch_duplicate = client.patch(
        f"/v1/materials/{second['id']}",
        json={"part_number": "UNIQ-1"},
        headers={**auth, "Idempotency-Key": "pn-patch-dup"},
    )
    assert patch_duplicate.status_code == 409, patch_duplicate.text
    assert patch_duplicate.json()["code"] == "PART_NUMBER_DUPLICATE"

    # Re-saving a row's own part number (after whitespace trim) is not a clash.
    same_row = client.patch(
        f"/v1/materials/{first['id']}",
        json={"part_number": "  UNIQ-1  "},
        headers={**auth, "Idempotency-Key": "pn-same"},
    )
    assert same_row.status_code == 200, same_row.text
    assert same_row.json()["part_number"] == "UNIQ-1"
