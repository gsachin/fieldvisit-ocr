from __future__ import annotations

from typing import Any

from tests.step5_support import (
    add_material,
    approve_material,
    create_material,
    in_progress_ticket,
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
    assert before_row["on_hand"] == 0
    assert before_row["proposed"] == -2

    approved = approve_material(
        client, headers, transaction["id"], key="material-approve"
    )
    assert approved["status"] == "approved"

    after = client.get("/v1/inventory/balances", headers=headers)
    assert after.status_code == 200, after.text
    after_row = after.json()["items"][0]
    assert after_row["on_hand"] == -2
    assert after_row["proposed"] == 0

    duplicate = client.post(
        f"/v1/inventory/transactions/{transaction['id']}/decision",
        json={"decision": "reject", "reviewer_phone": "919812345678"},
        headers={**headers, "Idempotency-Key": "material-approve-2"},
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "INVENTORY_TXN_ALREADY_DECIDED"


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
