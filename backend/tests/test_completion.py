from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import NotificationOutbox, ServiceReport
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


def test_completion_explains_missing_steps(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="complete-missing"
    )
    response = complete_ticket(
        client,
        mobile_headers,
        ticket["id"],
        key="complete-missing-1",
    )
    assert response.status_code == 422, response.text
    body = response.json()
    assert body["code"] == "COMPLETION_INCOMPLETE"
    assert set(body["missing_fields"]) == {
        "completion_evidence",
        "owner_verification",
    }
    assert "Upload at least one completion-evidence photo." in body["detail"]


def test_completion_succeeds_with_evidence_and_owner_code(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "complete-ok"
    )
    response = complete_ticket(
        client,
        mobile_headers,
        ticket["id"],
        notes="Replaced the filter and completed the AMC checklist.",
        key="complete-ok-1",
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "completed"
    assert body["completion_notes"] == "Replaced the filter and completed the AMC checklist."
    assert body["completed_at"] is not None
    assert body["verification_status"] == "verified"
    assert any(event["event_type"] == "ticket.completed" for event in body["events"])


def test_completion_creates_one_immutable_service_report(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "report"
    )
    first = complete_ticket(
        client,
        mobile_headers,
        ticket["id"],
        notes="Replaced the filter and completed the AMC checklist.",
        key="report-complete-1",
    )
    assert first.status_code == 200, first.text

    factory = client.app.state.session_factory
    with factory() as db:
        reports = db.scalars(
            select(ServiceReport).where(
                ServiceReport.ticket_id == uuid.UUID(ticket["id"])
            )
        ).all()
    assert len(reports) == 1
    report = reports[0]
    assert report.report_number.startswith("SR-")
    assert report.version == 1
    assert report.snapshot["ticket_id"] == ticket["id"]
    assert report.snapshot["signature"]["method"] == "customer_verification_code"
    assert report.snapshot["verification"]["status"] == "verified"

    replay = complete_ticket(
        client,
        mobile_headers,
        ticket["id"],
        notes="Replaced the filter and completed the AMC checklist.",
        key="report-complete-2",
    )
    assert replay.status_code == 200, replay.text
    with factory() as db:
        again = db.scalars(
            select(ServiceReport).where(
                ServiceReport.ticket_id == uuid.UUID(ticket["id"])
            )
        ).all()
    assert [row.report_number for row in again] == [report.report_number]


def test_completion_waits_for_material_approval(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "complete-material"
    )
    material = create_material(
        client, headers, code="FILTER-CMP-01", key="complete-material-master"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="complete-material-stock",
    )
    proposed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=1,
        key="complete-material-txn",
    )
    assert proposed.status_code == 201, proposed.text

    blocked = complete_ticket(
        client,
        mobile_headers,
        ticket["id"],
        key="complete-material-blocked",
    )
    assert blocked.status_code == 422, blocked.text
    assert "material_approvals" in blocked.json()["missing_fields"]

    approve_material(
        client, headers, proposed.json()["id"], key="complete-material-approve"
    )
    completed = complete_ticket(
        client,
        mobile_headers,
        ticket["id"],
        key="complete-material-ok",
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["status"] == "completed"


def test_feedback_is_recorded_after_completion(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "feedback"
    )
    early = client.post(
        f"/v1/tickets/{ticket['id']}/feedback",
        json={"rating": 4, "text": "Too early."},
        headers={**mobile_headers, "Idempotency-Key": "feedback-early"},
    )
    assert early.status_code == 409, early.text
    assert early.json()["code"] == "TICKET_NOT_COMPLETED"

    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key="feedback-complete"
    )
    assert completed.status_code == 200, completed.text

    feedback = client.post(
        f"/v1/tickets/{ticket['id']}/feedback",
        json={"rating": 5, "text": "Quick and tidy service."},
        headers={**mobile_headers, "Idempotency-Key": "feedback-1"},
    )
    assert feedback.status_code == 200, feedback.text
    assert feedback.json()["feedback_rating"] == 5
    assert feedback.json()["feedback_text"] == "Quick and tidy service."

    duplicate = client.post(
        f"/v1/tickets/{ticket['id']}/feedback",
        json={"rating": 4},
        headers={**mobile_headers, "Idempotency-Key": "feedback-2"},
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "FEEDBACK_ALREADY_RECORDED"

    factory = client.app.state.session_factory
    with factory() as db:
        templates = {
            row.template_key
            for row in db.scalars(select(NotificationOutbox)).all()
            if row.payload.get("ticket_id") == ticket["id"]
        }
    assert "feedback_thanks" in templates
    assert "brochure" in templates


def test_double_complete_with_different_keys_keeps_one_report(
    client, headers, approved_centre, mobile_headers
):
    # Cleanup (ex-#12): completion is serialized on the ticket row lock, so a
    # second completion (different idempotency key) replays the completed
    # state instead of racing a second service report.
    ticket = _ready_ticket(client, headers, approved_centre["id"], mobile_headers, "double")
    first = complete_ticket(client, mobile_headers, ticket["id"], key="double-1")
    assert first.status_code == 200, first.text
    second = complete_ticket(client, mobile_headers, ticket["id"], key="double-2")
    assert second.status_code == 200, second.text

    factory = client.app.state.session_factory
    with factory() as db:
        reports = db.scalars(
            select(ServiceReport).where(
                ServiceReport.ticket_id == uuid.UUID(ticket["id"])
            )
        ).all()
    assert len(reports) == 1
