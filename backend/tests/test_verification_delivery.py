"""D-04 Phase 0: customer-held verification-code delivery.

Covers the signed D-04 conditions that Phase 0 can evidence: the engineer
never receives the code, the outbox carries ciphertext only, the customer
channel (fake log provider) receives the exact code, no-contact issues no
code, reissue supersedes pending deliveries, and provider failures are
bounded with ciphertext purged.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from cryptography.exceptions import InvalidTag
from sqlalchemy import select

from app.db.models import Centre, NotificationOutbox, VerificationCode
from app.db.models.enums import NotificationStatus
from app.security.delivery_crypto import decrypt_code, encrypt_code
from app.services.notifications import (
    VERIFICATION_CODE_TEMPLATE,
    LogNotificationProvider,
    dispatch_pending,
)
from tests.conftest import ADMIN_PHONE
from tests.step5_support import in_progress_ticket

CUSTOMER_PHONE = "+919876543210"


def _customer_mode(client) -> None:
    settings = client.app.state.settings
    settings.verification_expose_code = False
    settings.verification_delivery_channel = "log"


def _issue_as_admin(client, ticket_id: str):
    return client.post(
        f"/v1/tickets/{ticket_id}/verification",
        headers={"X-Service-Key": "test-service-key", "X-Actor-Phone": ADMIN_PHONE},
    )


def _customer_rows(db) -> list[NotificationOutbox]:
    return list(
        db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == VERIFICATION_CODE_TEMPLATE
            )
        ).all()
    )


def _decrypt(row: NotificationOutbox, settings, ticket_id: str) -> str:
    assert row.code_ciphertext is not None
    return decrypt_code(
        settings.verification_delivery_secret,
        ticket_id=ticket_id,
        ciphertext_b64=row.code_ciphertext,
    )


def test_customer_mode_delivers_exact_code_to_customer_and_purges(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="d04-main"
    )
    _customer_mode(client)
    settings = client.app.state.settings

    issued = _issue_as_admin(client, ticket["id"])
    assert issued.status_code == 200, issued.text
    body = issued.json()
    assert body["code"] is None
    assert body["delivery"] == "customer_sms"
    assert body["delivery_status"] == "queued"
    assert body["masked_recipient"].endswith("210")

    factory = client.app.state.session_factory
    with factory() as db:
        rows = _customer_rows(db)
        assert len(rows) == 1
        row = rows[0]
        # Recipient is the customer contact, never the issuing admin/engineer.
        assert row.phone == CUSTOMER_PHONE
        assert row.phone != ADMIN_PHONE
        assert row.channel == "sms"
        assert row.status == NotificationStatus.PENDING
        assert row.code_ciphertext is not None
        assert "code" not in (row.payload or {})
        code = _decrypt(row, settings, ticket["id"])
        assert len(code) == 6 and code.isdigit()
        assert code not in str(row.payload)

        sink: list[dict] = []
        provider = LogNotificationProvider(sink)
        # R-06: the log provider now supports every template, so the ticket
        # notifications enqueued by the flow are sent too. Assert the
        # verification message specifically.
        assert dispatch_pending(db, provider, settings) >= 1
        verification_messages = [
            message
            for message in sink
            if message["template_key"] == VERIFICATION_CODE_TEMPLATE
        ]
        assert len(verification_messages) == 1
        assert verification_messages[0]["phone"] == CUSTOMER_PHONE
        assert verification_messages[0]["code"] == code

        db.refresh(row)
        assert row.status == NotificationStatus.SENT
        assert row.provider == "log"
        assert (
            row.provider_message_id
            == verification_messages[0]["provider_message_id"]
        )
        assert row.sent_at is not None
        # Ciphertext purged on terminal status.
        assert row.code_ciphertext is None
        assert row.code_key_id is None

        code_row = db.get(VerificationCode, uuid.UUID(ticket["id"]))
        assert code_row.delivery_status == "sent"
        assert code_row.masked_recipient == body["masked_recipient"]

    status = client.get(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert status.json()["delivery_status"] == "sent"
    assert status.json()["delivery_channel"] == "sms"

    # The engineer completes by entering the customer-read code.
    verified = client.post(
        f"/v1/tickets/{ticket['id']}/verify-code",
        json={"code": code},
        headers=mobile_headers,
    )
    assert verified.status_code == 200, verified.text
    assert verified.json()["verified"] is True


def test_customer_mode_without_reachable_phone_issues_no_code(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="d04-nophone"
    )
    _customer_mode(client)

    before = client.get(
        f"/v1/tickets/{ticket['id']}/verification", headers=mobile_headers
    )
    assert before.json()["delivery_status"] == "not_applicable"
    assert before.json()["masked_recipient"] is None

    factory = client.app.state.session_factory
    with factory() as db:
        centre = db.get(Centre, uuid.UUID(approved_centre["id"]))
        centre.phones = []
        db.commit()

    issued = _issue_as_admin(client, ticket["id"])
    assert issued.status_code == 409, issued.text
    payload = issued.json()
    assert payload["code"] == "NO_CUSTOMER_CONTACT"
    assert "contact_service_desk" in payload["allowed_actions"]

    with factory() as db:
        assert db.get(VerificationCode, uuid.UUID(ticket["id"])) is None
        assert _customer_rows(db) == []


def test_reissue_supersedes_pending_customer_delivery(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="d04-reissue"
    )
    _customer_mode(client)
    settings = client.app.state.settings

    assert _issue_as_admin(client, ticket["id"]).status_code == 200
    assert _issue_as_admin(client, ticket["id"]).status_code == 200

    factory = client.app.state.session_factory
    with factory() as db:
        rows = sorted(_customer_rows(db), key=lambda r: r.created_at)
        assert len(rows) == 2
        first, second = rows
        assert first.status == NotificationStatus.FAILED
        assert first.last_error_code == "CODE_SUPERSEDED"
        assert first.code_ciphertext is None
        assert second.status == NotificationStatus.PENDING
        expected_code = _decrypt(second, settings, ticket["id"])

        sink: list[dict] = []
        # R-06: other templates are dispatched as well; assert the code message.
        assert dispatch_pending(db, LogNotificationProvider(sink), settings) >= 1
        assert [
            message["code"]
            for message in sink
            if message["template_key"] == VERIFICATION_CODE_TEMPLATE
        ] == [expected_code]


class _FailingProvider:
    name = "failing"
    supported_templates = {VERIFICATION_CODE_TEMPLATE}

    def send(self, *, phone, template_key, payload, code):
        raise RuntimeError("provider down")


def test_dispatcher_bounds_provider_failures_and_purges(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="d04-fail"
    )
    _customer_mode(client)
    settings = client.app.state.settings
    assert _issue_as_admin(client, ticket["id"]).status_code == 200

    start = datetime.now(timezone.utc)
    factory = client.app.state.session_factory
    with factory() as db:
        provider = _FailingProvider()
        assert dispatch_pending(db, provider, settings, now=start) == 0
        assert dispatch_pending(db, provider, settings, now=start + timedelta(seconds=31)) == 0
        assert dispatch_pending(db, provider, settings, now=start + timedelta(seconds=92)) == 0
        assert dispatch_pending(db, provider, settings, now=start + timedelta(minutes=5)) == 0

        rows = _customer_rows(db)
        assert len(rows) == 1
        row = rows[0]
        assert row.status == NotificationStatus.FAILED
        assert row.attempts == 3
        assert row.last_error_code == "PROVIDER_ERROR"
        assert row.code_ciphertext is None

        code_row = db.get(VerificationCode, uuid.UUID(ticket["id"]))
        assert code_row.delivery_status == "failed"


def test_delivery_crypto_roundtrip_ticket_binding_and_tamper():
    secret = "unit-test-delivery-secret-32-bytes-min"
    ciphertext = encrypt_code(secret, ticket_id="ticket-1", code="123456")
    assert "123456" not in ciphertext
    assert decrypt_code(secret, ticket_id="ticket-1", ciphertext_b64=ciphertext) == "123456"

    with pytest.raises(InvalidTag):
        decrypt_code(secret, ticket_id="ticket-2", ciphertext_b64=ciphertext)
    with pytest.raises(InvalidTag):
        decrypt_code("wrong-secret-wrong-secret-32-bytes", ticket_id="ticket-1", ciphertext_b64=ciphertext)

    raw = bytearray(__import__("base64").b64decode(ciphertext))
    raw[-1] ^= 0xFF
    tampered = __import__("base64").b64encode(bytes(raw)).decode("ascii")
    with pytest.raises(InvalidTag):
        decrypt_code(secret, ticket_id="ticket-1", ciphertext_b64=tampered)
