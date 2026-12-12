"""D-04 Phase 1: generic HTTP SMS gateway provider + dispatcher wiring."""
from __future__ import annotations

import json
import uuid
from types import SimpleNamespace

import pytest
from sqlalchemy import select

from app.db.models import NotificationOutbox
from app.integrations.notifications.sms import HttpSmsNotificationProvider
from app.security.delivery_crypto import decrypt_code
from app.services.notifications import (
    VERIFICATION_CODE_TEMPLATE,
    build_notification_provider,
    dispatch_pending,
)
from tests.conftest import ADMIN_PHONE
from tests.step5_support import in_progress_ticket


def test_sms_provider_renders_message_and_parses_provider_id():
    captured: dict = {}

    def transport(url, headers, body):
        captured["url"] = url
        captured["headers"] = headers
        captured["json"] = json.loads(body.decode("utf-8"))
        return 200, b'{"message_id": "msg-123", "status": "queued"}'

    provider = HttpSmsNotificationProvider(
        "https://sms-gateway.example.com/send",
        api_key="key-abc",
        sender_id="ANITMED",
        transport=transport,
    )
    message_id = provider.send(
        phone="+919876543210",
        template_key=VERIFICATION_CODE_TEMPLATE,
        payload={"ticket_id": "t-1", "ticket_code": "TKT-001", "expires_at": "2026-12-06T10:00:00Z"},
        code="482916",
    )
    assert message_id == "msg-123"
    assert captured["headers"]["Authorization"] == "Bearer key-abc"
    payload = captured["json"]
    assert payload["to"] == "+919876543210"
    assert payload["sender"] == "ANITMED"
    assert "482916" in payload["message"]
    assert "TKT-001" in payload["message"]
    assert payload["variables"]["code"] == "482916"


def test_sms_provider_http_error_and_unknown_template():
    failing = HttpSmsNotificationProvider(
        "https://sms-gateway.example.com/send",
        api_key="key-abc",
        transport=lambda url, headers, body: (500, b'{"error":"boom 482916"}'),
    )
    with pytest.raises(RuntimeError) as excinfo:
        failing.send(
            phone="+919876543210",
            template_key=VERIFICATION_CODE_TEMPLATE,
            payload={"ticket_code": "TKT-1"},
            code="482916",
        )
    # Provider error bodies (which may echo the code) never leak into errors.
    assert "482916" not in str(excinfo.value)

    with pytest.raises(ValueError):
        failing.render_message("no_such_template", {}, "123456")


def test_build_notification_provider_sms_requires_url():
    with pytest.raises(RuntimeError, match="SMS_PROVIDER_URL"):
        build_notification_provider(
            SimpleNamespace(
                verification_delivery_channel="sms",
                sms_provider_url=None,
                sms_provider_api_key="k",
                sms_sender_id="",
                sms_provider_timeout_seconds=10,
            )
        )
    provider = build_notification_provider(
        SimpleNamespace(
            verification_delivery_channel="sms",
            sms_provider_url="https://sms-gateway.example.com/send",
            sms_provider_api_key="k",
            sms_sender_id="",
            sms_provider_timeout_seconds=10,
        )
    )
    assert isinstance(provider, HttpSmsNotificationProvider)
    assert provider.name == "sms_http"


def test_dispatcher_sends_customer_code_via_sms_provider(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="sms-d04"
    )
    settings = client.app.state.settings
    settings.verification_expose_code = False
    settings.verification_delivery_channel = "sms"
    settings.sms_provider_url = "https://sms-gateway.example.com/send"
    settings.sms_provider_api_key = "key-abc"
    settings.sms_sender_id = "ANITMED"

    issued = client.post(
        f"/v1/tickets/{ticket['id']}/verification",
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert issued.status_code == 200, issued.text
    assert issued.json()["code"] is None

    captured: list[dict] = []

    def transport(url, hdrs, body):
        captured.append(json.loads(body.decode("utf-8")))
        return 201, b'{"id": "sms-987"}'

    provider = HttpSmsNotificationProvider(
        settings.sms_provider_url, api_key="key-abc", transport=transport
    )
    factory = client.app.state.session_factory
    with factory() as db:
        # R-06: other ticket templates are dispatched too; assert the code one.
        assert dispatch_pending(db, provider, settings) >= 1
        verification_bodies = [
            body
            for body in captured
            if body["template_key"] == VERIFICATION_CODE_TEMPLATE
        ]
        assert len(verification_bodies) == 1
        row = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == VERIFICATION_CODE_TEMPLATE
            )
        )
        assert row is not None
        assert row.provider == "sms_http"
        assert row.provider_message_id == "sms-987"
        assert row.code_ciphertext is None  # purged after send
        sent_code = verification_bodies[0]["variables"]["code"]
        assert len(sent_code) == 6 and sent_code.isdigit()
        assert sent_code in verification_bodies[0]["message"]
        assert uuid.UUID(row.payload["ticket_id"]) == uuid.UUID(ticket["id"])
