from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db.models import AuditLog, NotificationOutbox, VerificationCode
from tests.conftest import ADMIN_PHONE, MOBILE_PHONE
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
    assert body["max_attempts"] == 5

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
    assert wrong.json()["attempts_remaining"] == 4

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
        assert all(
            audit.after is not None
            and audit.after.get("hmac_key_id") == "dev-hmac-v1"
            for audit in audits
        )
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
    for _ in range(5):
        response = client.post(
            f"/v1/tickets/{ticket['id']}/verify-code",
            json={"code": wrong},
            headers=mobile_headers,
        )
        assert response.status_code == 200, response.text
        results.append(response.json())
    assert [item["result"] for item in results] == [
        "failed",
        "failed",
        "failed",
        "failed",
        "locked",
    ]
    assert results[-1]["attempts_remaining"] == 0

    status = client.get(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert status.status_code == 200, status.text
    assert status.json()["status"] == "locked"

    # The per-ticket window is also five attempts per 15 minutes, so the next
    # request is rate-limited before the code can be checked.
    blocked = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": code},
        headers=mobile_headers,
    )
    assert blocked.status_code == 429, blocked.text
    assert blocked.json()["code"] == "VERIFICATION_RATE_LIMITED"
    assert int(blocked.headers["Retry-After"]) >= 1

    factory = client.app.state.session_factory
    with factory() as db:
        failed_audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "verification.failed")
        ).all()
        assert len(failed_audits) == 5
        assert all(
            audit.after is not None
            and audit.after.get("hmac_key_id") == "dev-hmac-v1"
            for audit in failed_audits
        )


def test_reissue_invalidates_the_previous_code(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="reissue"
    )
    first = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert first.status_code == 200, first.text
    first_code = first.json()["code"]

    second = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert second.status_code == 200, second.text
    second_code = second.json()["code"]

    stale = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": first_code},
        headers=mobile_headers,
    )
    assert stale.status_code == 200, stale.text
    assert stale.json()["verified"] is False
    assert stale.json()["result"] == "failed"

    verified = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": second_code},
        headers=mobile_headers,
    )
    assert verified.status_code == 200, verified.text
    assert verified.json()["verified"] is True


def test_unknown_hmac_key_fails_closed_and_reissue_recovers(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="key-window"
    )
    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert issued.status_code == 200, issued.text
    code = issued.json()["code"]

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(VerificationCode, uuid.UUID(ticket["id"]))
        assert row is not None
        row.hmac_key_id = "retired-hmac-key"
        db.commit()

    closed = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": code},
        headers=mobile_headers,
    )
    assert closed.status_code == 409, closed.text
    assert closed.json()["code"] == "VERIFICATION_KEY_WINDOW_CLOSED"
    assert "issue_new_code" in closed.json()["allowed_actions"]

    with factory() as db:
        row = db.get(VerificationCode, uuid.UUID(ticket["id"]))
        assert row is not None
        assert row.attempts == 0
        assert row.result == "pending"

    reissued = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert reissued.status_code == 200, reissued.text
    verified = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": reissued.json()["code"]},
        headers=mobile_headers,
    )
    assert verified.status_code == 200, verified.text
    assert verified.json()["verified"] is True


def test_verification_rate_limit_per_actor(
    client, headers, approved_centre, mobile_headers
):
    tickets = [
        in_progress_ticket(
            client,
            headers,
            approved_centre["id"],
            mobile_headers,
            key=f"actor-limit-{index}",
        )
        for index in range(3)
    ]
    codes = []
    for ticket in tickets:
        issued = client.post(
            f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
        )
        assert issued.status_code == 200, issued.text
        codes.append(issued.json()["code"])

    def wrong(code: str) -> str:
        return "000000" if code != "000000" else "999999"

    # Ten attempts across two tickets exhaust the per-actor hourly window.
    for ticket, code in zip(tickets[:2], codes[:2]):
        for _ in range(5):
            response = client.post(
                f"/v1/tickets/{ticket['id']}/verify-code",
                json={"code": wrong(code)},
                headers=mobile_headers,
            )
            assert response.status_code == 200, response.text

    limited = client.post(
        f"/v1/tickets/{tickets[2]['id']}/verify-code",
        json={"code": wrong(codes[2])},
        headers=mobile_headers,
    )
    assert limited.status_code == 429, limited.text
    assert limited.json()["code"] == "VERIFICATION_RATE_LIMITED"
    assert int(limited.headers["Retry-After"]) >= 1


def test_manager_only_flag_blocks_field_user_issue(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="issue-flag"
    )
    client.app.state.settings.verification_issue_requires_manager = True

    denied = client.post(
        f"/v1/tickets/{ticket['id']}/verification",
        headers=mobile_headers,
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "FORBIDDEN"

    allowed = client.post(
        f"/v1/tickets/{ticket['id']}/verification",
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
        },
    )
    assert allowed.status_code == 200, allowed.text


def test_hidden_code_is_not_returned_in_production_mode(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="hidden-code"
    )
    client.app.state.settings.verification_expose_code = False

    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification",
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
        },
    )
    assert issued.status_code == 200, issued.text
    body = issued.json()
    assert body["code"] is None
    assert body["delivery"] == "customer_sms"
    assert body["delivery_status"] == "queued"
    # Masked recipient only: last three digits, never the full customer or
    # actor phone (D-04 Phase 0).
    assert body["masked_recipient"] is not None
    assert body["masked_recipient"].endswith("210")
    assert "+919876543210" not in body["masked_recipient"]
    assert ADMIN_PHONE not in body["masked_recipient"]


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


def test_failed_owner_code_queues_a_notice(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="verify-notice"
    )
    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification",
        headers=mobile_headers,
    )
    assert issued.status_code == 200, issued.text
    code = issued.json()["code"]
    wrong_code = "000000" if code != "000000" else "999999"

    failed = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": wrong_code},
        headers=mobile_headers,
    )
    assert failed.status_code == 200, failed.text
    assert failed.json()["verified"] is False

    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "verification_failed"
            )
        ).all()
    assert len(rows) == 1
    assert rows[0].phone == MOBILE_PHONE
    assert rows[0].payload["ticket_code"] == ticket["code"]
    # The one-time code must never leak into the outbox payload.
    assert code not in str(rows[0].payload)
