"""F-05: replacement evidence and outcome-consistency completion gates."""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import TicketEvent
from tests.image_fixtures import image_bytes
from tests.step5_support import (
    add_material,
    approve_material,
    complete_ticket,
    create_material,
    in_progress_ticket,
    issue_and_verify_code,
    seed_stock,
    upload_ticket_evidence,
)


def _ready_ticket(client, headers, centre_id, mobile_headers, key: str):
    ticket = in_progress_ticket(
        client, headers, centre_id, mobile_headers, key=f"{key}-ticket"
    )
    upload_ticket_evidence(
        client,
        mobile_headers,
        ticket["id"],
        kind="completion_evidence",
        key=f"{key}-evidence",
    )
    issue_and_verify_code(client, mobile_headers, ticket["id"])
    return ticket


def _upload_replacement_evidence(client, mobile_headers, ticket_id: str, key: str):
    response = client.post(
        f"/v1/tickets/{ticket_id}/attachments",
        data={"kind": "other"},
        files={"file": ("replacement.jpg", image_bytes("JPEG"), "image/jpeg")},
        headers={**mobile_headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_replacement_without_evidence_blocks_completion(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "repl-missing"
    )
    material = create_material(
        client, headers, code="REPL-MISSING-1", key="repl-missing-master"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=1,
        key="repl-missing-stock",
    )
    replaced = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="replaced",
        quantity=1,
        key="repl-missing-txn",
    )
    assert replaced.status_code == 201, replaced.text
    approve_material(
        client, headers, replaced.json()["id"], key="repl-missing-approve"
    )

    response = complete_ticket(
        client, mobile_headers, ticket["id"], key="repl-missing-complete"
    )
    assert response.status_code == 422, response.text
    body = response.json()
    assert "replacement_photo" in body["missing_fields"]
    assert "Upload evidence for each replaced part." in body["detail"]


def test_replacement_with_evidence_completes(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "repl-ok"
    )
    material = create_material(
        client, headers, code="REPL-OK-1", key="repl-ok-master"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=1,
        key="repl-ok-stock",
    )
    evidence = _upload_replacement_evidence(
        client, mobile_headers, ticket["id"], "repl-ok-replacement-ev"
    )
    replaced = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="replaced",
        quantity=1,
        evidence_attachment_id=evidence["id"],
        key="repl-ok-txn",
    )
    assert replaced.status_code == 201, replaced.text
    approve_material(client, headers, replaced.json()["id"], key="repl-ok-approve")

    response = complete_ticket(client, mobile_headers, ticket["id"], key="repl-ok-complete")
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "completed"


def test_under_observation_requires_reason_before_completion(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "obs-close"
    )
    recorded = client.post(
        f"/v1/tickets/{ticket['id']}/complete",
        json={
            "completion_notes": "Site observed; revisit scheduled.",
            "outcome": "under_observation",
            "follow_up_date": "2026-12-27",
        },
        headers={**mobile_headers, "Idempotency-Key": "obs-close-record"},
    )
    assert recorded.status_code == 200, recorded.text
    assert recorded.json()["job_outcome"] == "under_observation"

    blocked = complete_ticket(
        client, mobile_headers, ticket["id"], key="obs-close-blocked"
    )
    assert blocked.status_code == 422, blocked.text
    fields = {item["field"] for item in blocked.json()["fields"]}
    assert fields == {"reason"}

    completed = client.post(
        f"/v1/tickets/{ticket['id']}/complete",
        json={
            "completion_notes": "Follow-up resolved; unit stable after observation.",
            "reason": "Observed for one week with no recurrence.",
        },
        headers={**mobile_headers, "Idempotency-Key": "obs-close-complete"},
    )
    assert completed.status_code == 200, completed.text
    body = completed.json()
    assert body["job_outcome"] == "complete"
    assert body["follow_up_date"] is None
    factory = client.app.state.session_factory
    with factory() as db:
        event = db.scalar(
            select(TicketEvent).where(
                TicketEvent.ticket_id == uuid.UUID(ticket["id"]),
                TicketEvent.event_type == "ticket.completed",
            )
        )
    assert event is not None
    assert event.payload["previous_outcome"] == "under_observation"
    assert event.payload["previous_follow_up_date"] == "2026-12-27"


def test_complete_rejects_follow_up_date(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "complete-date"
    )
    response = client.post(
        f"/v1/tickets/{ticket['id']}/complete",
        json={
            "completion_notes": "Completed the visit.",
            "follow_up_date": "2026-12-27",
        },
        headers={**mobile_headers, "Idempotency-Key": "complete-date-bad"},
    )
    assert response.status_code == 422, response.text
    assert {item["field"] for item in response.json()["fields"]} == {"follow_up_date"}

    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key="complete-date-good"
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["status"] == "completed"
