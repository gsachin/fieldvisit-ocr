"""US-013: Close Job outcomes (parts awaited / under observation /
incomplete keep the ticket open) and service-report manager amendment."""
from __future__ import annotations

from sqlalchemy import select

from app.db.models import ServiceReport, ServiceReportVersion, Ticket
from tests.conftest import ADMIN_PHONE
from tests.step5_support import (
    complete_ticket,
    in_progress_ticket,
    issue_and_verify_code,
    upload_ticket_evidence,
)


def _start_ticket(client, headers, centre_id, mobile_headers, key: str):
    return in_progress_ticket(
        client, headers, centre_id, mobile_headers, key=f"{key}-ticket"
    )


def _ready_ticket(client, headers, centre_id, mobile_headers, key: str):
    ticket = _start_ticket(client, headers, centre_id, mobile_headers, key)
    upload_ticket_evidence(
        client, mobile_headers, ticket["id"], kind="completion_evidence", key=f"{key}-ev"
    )
    issue_and_verify_code(client, mobile_headers, ticket["id"])
    return ticket


def _record_outcome(client, mobile_headers, ticket_id: str, payload: dict, key: str):
    return client.post(
        f"/v1/tickets/{ticket_id}/complete",
        json={"completion_notes": "Work paused pending follow-up.", **payload},
        headers={**mobile_headers, "Idempotency-Key": key},
    )


def test_parts_awaited_requires_reason_and_keeps_ticket_open(
    client, headers, approved_centre, mobile_headers
):
    ticket = _start_ticket(client, headers, approved_centre["id"], mobile_headers, "parts")

    missing = _record_outcome(
        client, mobile_headers, ticket["id"], {"outcome": "parts_awaited"}, "parts-1"
    )
    assert missing.status_code == 422, missing.text
    assert missing.json()["fields"][0]["field"] == "reason"

    recorded = _record_outcome(
        client,
        mobile_headers,
        ticket["id"],
        {"outcome": "parts_awaited", "reason": "Compressor part on order.", "follow_up_date": "2026-12-20"},
        "parts-2",
    )
    assert recorded.status_code == 200, recorded.text
    body = recorded.json()
    assert body["status"] == "in_progress"
    assert body["job_outcome"] == "parts_awaited"
    assert body["job_outcome_reason"] == "Compressor part on order."
    assert body["follow_up_date"] == "2026-12-20"

    factory = client.app.state.session_factory
    with factory() as db:
        assert db.scalars(select(ServiceReport)).all() == []


def test_under_observation_requires_follow_up_date(
    client, headers, approved_centre, mobile_headers
):
    ticket = _start_ticket(client, headers, approved_centre["id"], mobile_headers, "obs")

    missing = _record_outcome(
        client, mobile_headers, ticket["id"], {"outcome": "under_observation"}, "obs-1"
    )
    assert missing.status_code == 422, missing.text
    assert missing.json()["fields"][0]["field"] == "follow_up_date"

    recorded = _record_outcome(
        client,
        mobile_headers,
        ticket["id"],
        {"outcome": "under_observation", "follow_up_date": "2026-12-27"},
        "obs-2",
    )
    assert recorded.status_code == 200, recorded.text
    assert recorded.json()["job_outcome"] == "under_observation"
    assert recorded.json()["status"] == "in_progress"


def test_incomplete_requires_reason_and_outcome_on_completed_ticket_conflicts(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(client, headers, approved_centre["id"], mobile_headers, "inc")

    missing = _record_outcome(
        client, mobile_headers, ticket["id"], {"outcome": "incomplete"}, "inc-1"
    )
    assert missing.status_code == 422, missing.text

    recorded = _record_outcome(
        client,
        mobile_headers,
        ticket["id"],
        {"outcome": "incomplete", "reason": "Customer premises locked; site not ready."},
        "inc-2",
    )
    assert recorded.status_code == 200, recorded.text
    assert recorded.json()["job_outcome"] == "incomplete"
    assert recorded.json()["status"] == "in_progress"

    # Complete the job for real (default outcome), then a non-complete
    # outcome must be refused rather than rewriting history.
    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key="inc-complete"
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["job_outcome"] == "complete"

    late = _record_outcome(
        client,
        mobile_headers,
        ticket["id"],
        {"outcome": "parts_awaited", "reason": "Too late."},
        "inc-late",
    )
    assert late.status_code == 409, late.text
    assert late.json()["code"] == "JOB_ALREADY_CLOSED"


def test_manager_amendment_creates_version_keeps_number_and_regenerates_pdf(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(client, headers, approved_centre["id"], mobile_headers, "amend")
    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key="amend-complete"
    )
    assert completed.status_code == 200, completed.text

    before = client.get(
        f"/v1/tickets/{ticket['id']}/service-report", headers=mobile_headers
    )
    assert before.status_code == 200, before.text
    number_before = before.json()["report_number"]
    assert before.json()["version"] == 1
    assert before.json()["pdf_status"] == "ready"

    # The visiting engineer (not an approver) cannot amend.
    as_engineer = client.post(
        f"/v1/tickets/{ticket['id']}/service-report/amend",
        json={"reason": "Wording fix.", "completion_notes": "Corrected notes."},
        headers={**mobile_headers, "Idempotency-Key": "amend-eng"},
    )
    assert as_engineer.status_code == 403, as_engineer.text

    amended = client.post(
        f"/v1/tickets/{ticket['id']}/service-report/amend",
        json={
            "reason": "Corrected action wording after manager review.",
            "completion_notes": "Corrected: replaced filter, tested scanner output.",
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "amend-mgr",
        },
    )
    assert amended.status_code == 200, amended.text
    body = amended.json()
    assert body["report_number"] == number_before
    assert body["version"] == 2
    assert body["pdf_status"] == "ready"

    versions = client.get(
        f"/v1/tickets/{ticket['id']}/service-report/versions",
        headers=mobile_headers,
    )
    assert versions.status_code == 200, versions.text
    items = versions.json()
    assert [v["version"] for v in items] == [1, 2]
    assert items[1]["amendment_reason"] == "Corrected action wording after manager review."

    factory = client.app.state.session_factory
    with factory() as db:
        rows = list(
            db.scalars(
                select(ServiceReportVersion).order_by(ServiceReportVersion.version)
            ).all()
        )
        assert len(rows) == 2
        # Version 1 snapshot is the original; version 2 carries the correction.
        assert rows[0].snapshot["completion_notes"] != "Corrected: replaced filter, tested scanner output."
        assert rows[1].snapshot["completion_notes"] == "Corrected: replaced filter, tested scanner output."

    download = client.get(
        f"/v1/tickets/{ticket['id']}/service-report/pdf",
        headers=mobile_headers,
        follow_redirects=False,
    )
    assert download.status_code == 200, download.text
    assert download.content.startswith(b"%PDF")
