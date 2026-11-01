from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db.models import AuditLog, NotificationOutbox, VerificationCode
from tests.step5_support import create_ticket, in_progress_ticket, service_type


def test_issue_and_verify_owner_code(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="verify"
    )
    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification",
        headers=mobile_headers,
    )
    assert issued.status_code == 200, issued.text
    body = issued.json()
    assert len(body["code"]) == 6 and body["code"].isdigit()
    assert body["delivery"] == "show_to_owner"
    assert body["max_attempts"] == 3

    status = client.get(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert status.status_code == 200, status.text
    assert status.json()["status"] == "pending"

    wrong_code = "000000" if body["code"] != "000000" else "999999"
    wrong = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": wrong_code},
        headers=mobile_headers,
    )
    assert wrong.status_code == 200, wrong.text
    assert wrong.json()["verified"] is False
    assert wrong.json()["result"] == "failed"
    assert wrong.json()["attempts_remaining"] == 2

    verified = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": body["code"]},
        headers=mobile_headers,
    )
    assert verified.status_code == 200, verified.text
    assert verified.json()["verified"] is True
    assert verified.json()["result"] == "verified"

    after = client.get(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert after.json()["status"] == "verified"


def test_code_is_hashed_and_not_stored_in_audit_or_outbox(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="hash"
    )
    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification",
        headers=mobile_headers,
    )
    assert issued.status_code == 200, issued.text
    code = issued.json()["code"]

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(VerificationCode, uuid.UUID(ticket["id"]))
        assert row is not None
        assert row.code_hash != code
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "verification.issued")
        ).all()
        assert audits
        assert all(code not in str(audit.after) for audit in audits)
        outbox = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "verification_code_ready"
            )
        ).all()
        assert outbox
        assert all(code not in str(row.payload) for row in outbox)


def test_expired_code_is_rejected_and_can_be_reissued(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="expiry"
    )
    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert issued.status_code == 200, issued.text
    code = issued.json()["code"]

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(VerificationCode, uuid.UUID(ticket["id"]))
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()

    expired = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": code},
        headers=mobile_headers,
    )
    assert expired.status_code == 200, expired.text
    assert expired.json()["verified"] is False
    assert expired.json()["result"] == "expired"
    assert "issue_new_code" in expired.json()["allowed_actions"]

    status = client.get(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert status.json()["status"] == "expired"

    reissued = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert reissued.status_code == 200, reissued.text
    new_code = reissued.json()["code"]
    verified = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": new_code},
        headers=mobile_headers,
    )
    assert verified.status_code == 200, verified.text
    assert verified.json()["verified"] is True


def test_failed_attempt_limit_locks_the_code(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="lock"
    )
    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert issued.status_code == 200, issued.text
    code = issued.json()["code"]
    wrong = "000000" if code != "000000" else "999999"

    results = []
    for _ in range(3):
        response = client.post(
            f"/v1/tickets/{ticket['id']}/verify-code",
            json={"code": wrong},
            headers=mobile_headers,
        )
        assert response.status_code == 200, response.text
        results.append(response.json())
    assert [item["result"] for item in results] == ["failed", "failed", "locked"]
    assert results[-1]["attempts_remaining"] == 0

    blocked = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": code},
        headers=mobile_headers,
    )
    assert blocked.status_code == 200, blocked.text
    assert blocked.json()["verified"] is False
    assert blocked.json()["result"] == "locked"
    assert "issue_new_code" in blocked.json()["allowed_actions"]


def test_code_cannot_be_issued_before_work_starts(
    client, headers, approved_centre, mobile_headers
):
    amc = service_type(client, headers, "amc")
    ticket = create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="verify-pending-ticket",
    )
    response = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "TICKET_NOT_IN_PROGRESS"
