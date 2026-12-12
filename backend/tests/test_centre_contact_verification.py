"""R-03 — verified primary centre contact (OTP) and delivery gating."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update

from app.db.models import (
    AuditLog,
    Centre,
    CentreContactVerification,
    NotificationOutbox,
    User,
)
from app.services.centres import resolve_customer_contact_phone
from app.services.notifications import LogNotificationProvider, dispatch_pending
from tests.conftest import ADMIN_PHONE, SERVICE_KEY
from tests.step5_support import in_progress_ticket

ADMIN_HEADERS = {
    "X-Service-Key": SERVICE_KEY,
    "X-Actor-Phone": ADMIN_PHONE,
}
PHONE = "+919812345678"


def _issue(client, centre_id, phone=PHONE):
    return client.post(
        f"/v1/centres/{centre_id}/contact-verification",
        json={"phone": phone},
        headers=ADMIN_HEADERS,
    )


def _verify(client, centre_id, code):
    return client.post(
        f"/v1/centres/{centre_id}/contact-verification/verify",
        json={"code": code},
        headers=ADMIN_HEADERS,
    )


def _status(client, centre_id):
    response = client.get(
        f"/v1/centres/{centre_id}/contact-verification", headers=ADMIN_HEADERS
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_issue_verify_sets_primary_and_audits(client, approved_centre):
    centre_id = approved_centre["id"]
    issued = _issue(client, centre_id)
    assert issued.status_code == 201, issued.text
    body = issued.json()
    assert body["status"] == "pending"
    assert body["masked_phone"] == "***678"
    code = body["code"]
    assert code and len(code) == 6

    verified = _verify(client, centre_id, code)
    assert verified.status_code == 200, verified.text
    body = verified.json()
    assert body["verified"] is True
    assert body["status"] == "verified"
    assert body["masked_phone"] == "***678"

    with client.app.state.session_factory() as db:
        centre = db.get(Centre, uuid.UUID(centre_id))
        assert centre.primary_contact_phone == PHONE
        assert centre.primary_contact_verified_at is not None
        assert PHONE in centre.phones
        actions = {
            row.action
            for row in db.scalars(
                select(AuditLog).where(AuditLog.entity_id == centre.id)
            ).all()
        }
        assert "centre.contact_verification_verified" in actions


def test_wrong_code_locks_the_attempt(client, approved_centre):
    centre_id = approved_centre["id"]
    code = _issue(client, centre_id).json()["code"]
    wrong = "000000" if code != "000000" else "111111"
    for attempt in range(1, 6):
        response = _verify(client, centre_id, wrong)
        assert response.status_code in (422, 409), response.text
        if attempt < 5:
            assert response.json()["title"] == "Validation failed"
    assert response.status_code == 409
    assert response.json()["code"] == "CONTACT_VERIFICATION_LOCKED"
    status = _status(client, centre_id)
    assert status["status"] == "locked"
    assert status["verified"] is False


def test_expired_code_is_rejected(client, approved_centre):
    centre_id = approved_centre["id"]
    code = _issue(client, centre_id).json()["code"]
    with client.app.state.session_factory() as db:
        db.execute(
            update(CentreContactVerification)
            .where(CentreContactVerification.centre_id == uuid.UUID(centre_id))
            .values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
        )
        db.commit()
    response = _verify(client, centre_id, code)
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "CONTACT_VERIFICATION_EXPIRED"
    assert _status(client, centre_id)["status"] == "expired"


def test_resolver_requires_verified_when_gated(client, approved_centre):
    centre_id = uuid.UUID(approved_centre["id"])
    with client.app.state.session_factory() as db:
        assert (
            resolve_customer_contact_phone(db, centre_id, require_verified=True)
            is None
        )
        # Pilot mode (gating off) keeps the legacy first-phone behaviour.
        assert resolve_customer_contact_phone(db, centre_id) is not None


def test_gated_issue_blocks_unverified_and_allows_override(
    client, approved_centre, mobile_headers, monkeypatch
):
    settings = client.app.state.settings
    monkeypatch.setattr(settings, "verification_expose_code", False)
    monkeypatch.setattr(settings, "contact_verification_required", True)
    centre_id = approved_centre["id"]
    ticket = in_progress_ticket(
        client, ADMIN_HEADERS, centre_id, mobile_headers, key="r03-ticket"
    )

    blocked = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=ADMIN_HEADERS
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "CONTACT_UNVERIFIED"
    assert "send_with_override" in blocked.json()["allowed_actions"]

    overridden = client.post(
        f"/v1/tickets/{ticket['id']}/verification",
        params={"override_reason": "Owner confirmed the number by phone."},
        headers=ADMIN_HEADERS,
    )
    assert overridden.status_code == 200, overridden.text
    with client.app.state.session_factory() as db:
        assert db.scalar(
            select(AuditLog).where(
                AuditLog.action == "centre.contact_delivery_override"
            )
        ) is not None


def test_verified_contact_is_used_for_customer_delivery(
    client, approved_centre, mobile_headers, monkeypatch
):
    settings = client.app.state.settings
    centre_id = approved_centre["id"]

    code = _issue(client, centre_id).json()["code"]
    assert _verify(client, centre_id, code).status_code == 200

    monkeypatch.setattr(settings, "verification_expose_code", False)
    monkeypatch.setattr(settings, "contact_verification_required", True)
    monkeypatch.setattr(settings, "verification_delivery_channel", "log")

    ticket = in_progress_ticket(
        client, ADMIN_HEADERS, centre_id, mobile_headers, key="r03-deliver"
    )
    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification", headers=ADMIN_HEADERS
    )
    assert issued.status_code == 200, issued.text

    sink: list[dict] = []
    with client.app.state.session_factory() as db:
        outbox = db.scalar(
            select(NotificationOutbox)
            .where(NotificationOutbox.template_key == "verification_code_customer")
            .order_by(NotificationOutbox.created_at.desc())
        )
        assert outbox is not None and outbox.phone == PHONE
        dispatch_pending(db, LogNotificationProvider(sink), settings)
    assert any(item["template_key"] == "verification_code_customer" for item in sink)


def test_phones_change_revokes_verification(client, approved_centre):
    centre_id = uuid.UUID(approved_centre["id"])
    code = _issue(client, str(centre_id)).json()["code"]
    assert _verify(client, str(centre_id), code).status_code == 200

    from app.services import centres as centre_service

    with client.app.state.session_factory() as db:
        centre = db.get(Centre, centre_id)
        actor = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        centre_service._apply_update(
            centre,
            {"phones": ["+919800000123"]},
            db=db,
            actor=actor,
        )
        db.commit()
        db.refresh(centre)
        assert centre.primary_contact_phone is None
        assert centre.primary_contact_verified_at is None
        assert db.scalar(
            select(AuditLog).where(
                AuditLog.action == "centre.contact_verification_cleared"
            )
        ) is not None
