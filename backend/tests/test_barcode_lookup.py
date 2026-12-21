"""US-003 — barcode lookup: canonicalisation, unique index, pricing gate."""

from __future__ import annotations

from tests.conftest import ADMIN_PHONE, SERVICE_KEY
from tests.step5_support import add_material, approve_material, in_progress_ticket

ADMIN_HEADERS = {"X-Service-Key": SERVICE_KEY, "X-Actor-Phone": ADMIN_PHONE}


def _material(
    client,
    *,
    code,
    barcode,
    price=12_345,
    gst=1800,
    active=True,
    key,
):
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": f"{code} part",
            "unit": "pcs",
            "active": active,
            "barcode": barcode,
            "chargeable": price > 0,
            "unit_price_minor": price,
            "gst_rate_bp": gst,
            "hsn_sac": "8481",
            "part_number": f"PN-{code}",
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _lookup(client, code, headers=ADMIN_HEADERS):
    return client.get(f"/v1/materials/by-barcode/{code}", headers=headers)


def test_known_barcode_is_canonical_and_returns_availability(
    client, headers, approved_centre, mobile_headers
):
    material = _material(
        client, code="BC-1", barcode=" 890 1234-567890 ", price=0, gst=None,
        key="bc-1",
    )
    assert material["barcode"] == "8901234567890"

    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="bc-t1"
    )
    seeded = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="returned", quantity=3, key="bc-seed",
    )
    assert seeded.status_code == 201, seeded.text
    approve_material(client, headers, seeded.json()["id"], key="bc-seed-a")

    # Lookup by a differently formatted variant of the same symbology.
    found = _lookup(client, "890-1234%20567890")
    assert found.status_code == 200, found.text
    body = found.json()
    assert body["code"] == "BC-1"
    assert body["barcode"] == "8901234567890"
    assert body["price_visible"] is True
    assert "availability_stale" not in body
    assert sum(item["on_hand"] for item in body["availability"]) == 3


def test_pricing_hidden_from_roles_without_pricing_access(
    client, approved_centre, mobile_headers
):
    material = _material(client, code="BC-2", barcode="BC2-0001", key="bc-2")
    assert material["barcode"] == "BC20001"

    hidden = _lookup(client, "bc2-0001", headers=mobile_headers)
    assert hidden.status_code == 200, hidden.text
    body = hidden.json()
    assert body["price_visible"] is False
    assert body["unit_price_minor"] is None
    assert body["gst_rate_bp"] is None
    # The part itself is still usable for material capture.
    assert body["code"] == "BC-2"
    assert body["name"] == "BC-2 part"


def test_unknown_barcode_returns_404_with_actions_and_creates_nothing(
    client, register_user, grant_role
):
    register_user(phone=ADMIN_PHONE, name="Inventory Admin", key="bc-admin-0")
    grant_role(ADMIN_PHONE, "master_data_admin")
    response = _lookup(client, "0000000000000")
    assert response.status_code == 404, response.text
    body = response.json()
    assert body["code"] == "BARCODE_NOT_FOUND"
    assert set(body["allowed_actions"]) == {"search_materials", "request_master_data"}

    owner = client.app.state.session_factory
    from sqlalchemy import func, select

    from app.db.models import InventoryTransaction, Material

    with owner() as db:
        assert db.scalar(select(func.count()).select_from(Material)) == 0
        assert db.scalar(select(func.count()).select_from(InventoryTransaction)) == 0


def test_inactive_part_reports_inactive(client, register_user, grant_role):
    register_user(phone=ADMIN_PHONE, name="Inventory Admin", key="bc-admin-1")
    grant_role(ADMIN_PHONE, "master_data_admin")
    _material(
        client, code="BC-3", barcode="BC30001", active=False, key="bc-3"
    )
    response = _lookup(client, "BC3-0001")
    assert response.status_code == 404, response.text
    body = response.json()
    assert body["code"] == "BARCODE_NOT_FOUND"
    assert body["fields"][0]["message"] == "inactive"


def test_duplicate_barcode_rejected(client, register_user, grant_role):
    register_user(phone=ADMIN_PHONE, name="Inventory Admin", key="bc-admin-2")
    grant_role(ADMIN_PHONE, "master_data_admin")
    _material(client, code="BC-4", barcode="8900000000001", key="bc-4")
    duplicate = client.post(
        "/v1/materials",
        json={
            "code": "BC-5",
            "name": "Duplicate barcode part",
            "unit": "pcs",
            "barcode": "890-0000 000001",
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": "bc-5"},
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "BARCODE_DUPLICATE"


def test_blank_barcode_is_validation_error(client, register_user, grant_role):
    register_user(phone=ADMIN_PHONE, name="Inventory Admin", key="bc-admin-3")
    grant_role(ADMIN_PHONE, "master_data_admin")
    response = _lookup(client, "%20%20%20")
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"
