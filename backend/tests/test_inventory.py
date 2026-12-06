from __future__ import annotations

from typing import Any

from tests.conftest import ADMIN_PHONE
from tests.step5_support import (
    add_material,
    approve_material,
    create_material,
    in_progress_ticket,
    seed_stock,
    upload_ticket_evidence,
)


def _in_progress_ticket(
    client, headers, approved_centre, mobile_headers, key: str
) -> dict[str, Any]:
    return in_progress_ticket(
        client,
        headers,
        approved_centre["id"],
        mobile_headers,
        key=key,
    )


def test_material_master_is_created_and_searchable(client, headers, approved_centre):
    material = create_material(client, headers, key="material-master")
    assert material["code"] == "FILTER-CT-01"
    assert material["unit"] == "pcs"

    response = client.get(
        "/v1/materials", params={"q": "filter"}, headers=headers
    )
    assert response.status_code == 200, response.text
    assert [item["id"] for item in response.json()["items"]] == [material["id"]]


def test_material_transaction_changes_stock_only_after_approval(
    client, headers, approved_centre, mobile_headers
):
    ticket = _in_progress_ticket(
        client, headers, approved_centre, mobile_headers, "stock"
    )
    material = create_material(client, headers, key="material-stock")
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=2,
        key="material-stock",
    )
    proposed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=2,
        key="material-proposed",
    )
    assert proposed.status_code == 201, proposed.text
    transaction = proposed.json()
    assert transaction["status"] == "proposed"
    assert transaction["quantity"] == 2
    assert transaction["unit"] == "pcs"
    assert transaction["submitted_by_name"] == "Field User"

    detail = client.get(
        f"/v1/inventory/transactions/{transaction['id']}", headers=headers
    )
    assert detail.status_code == 200, detail.text
    assert detail.json()["material_code"] == "FILTER-CT-01"

    before = client.get("/v1/inventory/balances", headers=headers)
    assert before.status_code == 200, before.text
    before_row = before.json()["items"][0]
    assert before_row["on_hand"] == 2
    assert before_row["proposed"] == -2

    approved = approve_material(
        client, headers, transaction["id"], key="material-approve"
    )
    assert approved["status"] == "approved"

    after = client.get("/v1/inventory/balances", headers=headers)
    assert after.status_code == 200, after.text
    after_row = after.json()["items"][0]
    assert after_row["on_hand"] == 0
    assert after_row["proposed"] == 0

    duplicate = client.post(
        f"/v1/inventory/transactions/{transaction['id']}/decision",
        json={"decision": "reject", "reviewer_phone": "919812345678"},
        headers={**headers, "Idempotency-Key": "material-approve-2"},
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "INVENTORY_TXN_ALREADY_DECIDED"


def test_chargeable_part_requires_commercial_release(
    client, headers, approved_centre, mobile_headers
):
    ticket = _in_progress_ticket(
        client, headers, approved_centre, mobile_headers, "commercial"
    )
    material = create_material(
        client,
        headers,
        code="CHARGEABLE-01",
        unit_price_minor=12_500,
        key="commercial-material",
    )
    assert material["unit_price_minor"] == 12_500

    blocked = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=1,
        key="commercial-blocked",
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "COMMERCIAL_RELEASE_REQUIRED"

    release = client.post(
        f"/v1/tickets/{ticket['id']}/commercial-release",
        json={
            "quotation_ref": "Q-2026-001",
            "po_ref": "PO-2026-001",
            "quotation_amount_minor": 12_500,
            "po_amount_minor": 12_500,
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "commercial-release",
        },
    )
    assert release.status_code == 201, release.text
    assert release.json()["status"] == "approved"

    allowed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=1,
        key="commercial-allowed",
    )
    assert allowed.status_code == 201, allowed.text


def test_negative_stock_is_blocked_on_approval(
    client, headers, approved_centre, mobile_headers
):
    ticket = _in_progress_ticket(
        client, headers, approved_centre, mobile_headers, "negative"
    )
    material = create_material(
        client, headers, code="FILTER-NEG-01", key="negative-material"
    )
    proposed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=1,
        key="negative-proposed",
    )
    assert proposed.status_code == 201, proposed.text

    response = client.post(
        f"/v1/inventory/transactions/{proposed.json()['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Trying to issue without stock.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": "negative-approve"},
    )
    assert response.status_code == 409, response.text
    body = response.json()
    assert body["code"] == "NEGATIVE_STOCK_BLOCKED"
    assert "record_opening_stock" in body["allowed_actions"]


def test_material_evidence_is_linked_to_the_ticket(
    client, headers, approved_centre, mobile_headers
):
    ticket = _in_progress_ticket(
        client, headers, approved_centre, mobile_headers, "evidence"
    )
    material = create_material(client, headers, key="material-evidence")
    evidence = upload_ticket_evidence(
        client,
        mobile_headers,
        ticket["id"],
        kind="material_slip",
        key="material-slip",
    )
    response = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="material-with-evidence",
        evidence_attachment_id=evidence["id"],
    )
    assert response.status_code == 201, response.text
    assert response.json()["evidence_attachment_id"] == evidence["id"]

    listing = client.get(
        f"/v1/tickets/{ticket['id']}/materials", headers=mobile_headers
    )
    assert listing.status_code == 200, listing.text
    assert [item["id"] for item in listing.json()["items"]] == [
        response.json()["id"]
    ]

    evidence_list = client.get(
        f"/v1/tickets/{ticket['id']}/attachments", headers=mobile_headers
    )
    assert evidence_list.status_code == 200, evidence_list.text
    assert [item["id"] for item in evidence_list.json()] == [evidence["id"]]


def test_material_rejects_a_unit_mismatch(
    client, headers, approved_centre, mobile_headers
):
    ticket = _in_progress_ticket(
        client, headers, approved_centre, mobile_headers, "unit"
    )
    material = create_material(client, headers, key="material-unit")
    response = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "used",
            "quantity": 1,
            "unit": "box",
        },
        headers={**mobile_headers, "Idempotency-Key": "material-unit-bad"},
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"


def test_field_user_cannot_read_the_inventory_ledger(
    client, headers, approved_centre, mobile_headers
):
    response = client.get("/v1/inventory/balances", headers=mobile_headers)
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_second_approval_sees_first_consumption_and_cannot_go_negative(
    client, headers, approved_centre, mobile_headers
):
    # Cleanup (ex-#3): on-hand is recomputed under the material-row lock at
    # approval time, so approving the second of two competing issues against
    # insufficient remaining stock is blocked (SQLite exercises the
    # sequential path; PostgreSQL additionally serializes via the lock).
    ticket = _in_progress_ticket(
        client, headers, approved_centre, mobile_headers, "stock-race"
    )
    material = create_material(client, headers, code="RACE-01", key="stock-race-mat")
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=3, key="stock-race-seed",
    )
    first = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        quantity=2, key="stock-race-first",
    )
    second = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        quantity=2, key="stock-race-second",
    )
    assert first.status_code == 201 and second.status_code == 201

    approve_material(client, headers, first.json()["id"], key="stock-race-approve-1")
    blocked = client.post(
        f"/v1/inventory/transactions/{second.json()['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Would take stock below zero.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": "stock-race-approve-2"},
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "NEGATIVE_STOCK_BLOCKED"
