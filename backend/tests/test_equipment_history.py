from __future__ import annotations

from tests.conftest import ADMIN_PHONE
from tests.step5_support import (
    add_material,
    approve_material,
    approve_ticket,
    complete_ticket,
    create_material,
    create_ticket,
    issue_and_verify_code,
    service_type,
    start_ticket,
    upload_ticket_evidence,
)


def _equipment(client, headers, centre_id: str) -> dict:
    model = client.post(
        "/v1/models",
        json={"product_code": "ANITA-HIST-1", "name": "Anita History CT"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert model.status_code == 201, model.text
    equipment = client.post(
        "/v1/equipment",
        json={
            "centre_id": centre_id,
            "model_id": model.json()["id"],
            "serial_number": "HIST-778812",
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "history-equipment",
        },
    )
    assert equipment.status_code == 201, equipment.text
    return equipment.json()


def test_equipment_history_includes_materials_approval_completion_and_feedback(
    client, headers, approved_centre, mobile_headers
):
    equipment = _equipment(client, headers, approved_centre["id"])
    amc = service_type(client, headers, "amc")
    ticket = create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="history-ticket",
        equipment_id=equipment["id"],
    )
    approve_ticket(client, headers, ticket["id"], key="history-approve")
    start_ticket(client, mobile_headers, ticket["id"], key="history-start")

    evidence = upload_ticket_evidence(
        client,
        mobile_headers,
        ticket["id"],
        kind="completion_evidence",
        key="history-evidence",
    )
    material = create_material(
        client, headers, code="HIST-FILTER-01", key="history-material"
    )
    proposed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="history-material-txn",
    )
    assert proposed.status_code == 201, proposed.text
    approve_material(
        client, headers, proposed.json()["id"], key="history-material-approve"
    )
    issue_and_verify_code(client, mobile_headers, ticket["id"])

    completed = complete_ticket(
        client,
        mobile_headers,
        ticket["id"],
        notes="Checked the tube and replaced the filter.",
        key="history-complete",
    )
    assert completed.status_code == 200, completed.text
    feedback = client.post(
        f"/v1/tickets/{ticket['id']}/feedback",
        json={"rating": 5, "text": "Excellent service."},
        headers={**mobile_headers, "Idempotency-Key": "history-feedback"},
    )
    assert feedback.status_code == 200, feedback.text

    history = client.get(
        f"/v1/equipment/{equipment['id']}/history", headers=headers
    )
    assert history.status_code == 200, history.text
    body = history.json()
    assert body["equipment"]["id"] == equipment["id"]
    assert body["ticket_count"] == 1
    item = body["tickets"][0]
    assert item["code"] == ticket["code"]
    assert item["service_type_code"] == "amc"
    assert item["status"] == "completed"
    assert item["completion_notes"] == "Checked the tube and replaced the filter."
    assert item["feedback_rating"] == 5
    assert item["verification_status"] == "verified"
    assert item["materials"][0]["material_code"] == "HIST-FILTER-01"
    assert item["materials"][0]["status"] == "approved"
    assert [attachment["id"] for attachment in item["attachments"]] == [
        evidence["id"]
    ]
    event_types = {event["event_type"] for event in item["events"]}
    assert {
        "ticket.created",
        "ticket.approve",
        "ticket.material_proposed",
        "ticket.material_approve",
        "ticket.verification_verified",
        "ticket.completed",
        "ticket.feedback",
    } <= event_types
