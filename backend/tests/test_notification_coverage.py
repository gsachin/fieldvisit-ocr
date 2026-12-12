"""R-06: every enqueued notification template is dispatchable."""

from __future__ import annotations

import json

import pytest
from sqlalchemy import select

from app.db.models import NotificationOutbox
from app.db.models.enums import (
    ChangeRequestStatus,
    NotificationStatus,
    TicketStatus,
)
from app.integrations.notifications.sms import HttpSmsNotificationProvider
from app.integrations.notifications.templates import (
    CODE_TEMPLATES,
    MESSAGE_TEMPLATES,
    VERIFICATION_TEMPLATES,
    render_template,
)
from app.services.notifications import (
    LogNotificationProvider,
    dispatch_pending,
    enqueue,
    unsupported_pending,
)

GENERIC_TEMPLATES = sorted(set(MESSAGE_TEMPLATES) - CODE_TEMPLATES)

PAYLOAD = {
    "ticket_id": "00000000-0000-0000-0000-000000000001",
    "ticket_code": "TKT-TEST-1",
    "expires_at": "2026-12-31T10:00:00+00:00",
    "material_code": "FILTER-1",
    "quantity": 2,
    "unit": "pcs",
    "transaction_id": "00000000-0000-0000-0000-000000000002",
}


def test_every_registered_generic_template_dispatches(client):
    settings = client.app.state.settings
    sink: list[dict] = []
    provider = LogNotificationProvider(sink)
    factory = client.app.state.session_factory
    with factory() as db:
        for key in GENERIC_TEMPLATES:
            enqueue(db, phone="+919876543210", template_key=key, payload=PAYLOAD)
        db.commit()
        assert dispatch_pending(db, provider, settings) == len(GENERIC_TEMPLATES)
        assert {row["template_key"] for row in sink} == set(GENERIC_TEMPLATES)
        assert unsupported_pending(db, provider) == []
        pending = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.status == NotificationStatus.PENDING
            )
        ).all()
        assert pending == []


def test_every_ticket_status_and_centre_status_has_a_template():
    for status in TicketStatus:
        assert f"ticket_{status.value}" in MESSAGE_TEMPLATES
    for status in ChangeRequestStatus:
        assert f"centre_proposal_{status.value}" in MESSAGE_TEMPLATES


def test_enqueue_rejects_an_unknown_template(client):
    factory = client.app.state.session_factory
    with factory() as db:
        with pytest.raises(ValueError):
            enqueue(db, phone="+919876543210", template_key="not_a_template", payload={})


def test_legacy_unsupported_rows_are_reported_not_deleted(client):
    provider = LogNotificationProvider([])
    factory = client.app.state.session_factory
    with factory() as db:
        db.add(
            NotificationOutbox(
                phone="+919876543210",
                template_key="legacy_unknown",
                payload={},
                status=NotificationStatus.PENDING,
            )
        )
        db.commit()
        assert unsupported_pending(db, provider) == [("legacy_unknown", 1)]
        # The report does not mutate the legacy row.
        assert db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "legacy_unknown"
            )
        ) is not None


def test_http_provider_renders_code_and_generic_templates():
    captured: list[dict] = []

    def transport(url, headers, body):
        captured.append(json.loads(body.decode("utf-8")))
        return 200, b'{"id": "sms-1"}'

    provider = HttpSmsNotificationProvider(
        "https://sms-gateway.example.com/send", transport=transport
    )
    provider.send(
        phone="+919876543210",
        template_key="verification_code_customer",
        payload=PAYLOAD,
        code="482916",
    )
    provider.send(
        phone="+919876543210",
        template_key="material_pending_approval",
        payload=PAYLOAD,
        code=None,
    )
    assert captured[0]["variables"]["code"] == "482916"
    assert "482916" in captured[0]["message"]
    assert "FILTER-1" in captured[1]["message"]
    assert captured[1]["variables"]["code"] is None


def test_render_leaves_missing_optional_values_blank():
    message = render_template("ticket_completed", {"ticket_code": "TKT-9"}, None)
    assert "TKT-9" in message
    assert "{" not in message
