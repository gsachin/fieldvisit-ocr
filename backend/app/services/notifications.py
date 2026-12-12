"""Notification outbox enqueue + dispatcher.

The dispatcher claims due rows for the configured provider. Verification-code
rows are decrypted in memory only, delivered, and their ciphertext is purged on
any terminal status. Every other template is rendered from the outbox payload
(R-06/BR-22), which is why ``enqueue`` validates the key against the reviewed
registry in ``app.integrations.notifications.templates``.

The real SMS provider (PD-11) plugs into the same protocol; until then
``verification_delivery_channel`` selects the fake log provider for
local/staging or nothing at all.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Protocol

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import CentreContactVerification, NotificationOutbox, VerificationCode
from app.db.models.enums import NotificationStatus
from app.integrations.notifications.templates import (
    CODE_TEMPLATES,
    MESSAGE_TEMPLATES,
    VERIFICATION_CODE_TEMPLATE,
)
from app.security.delivery_crypto import decrypt_reference_code
from app.security.secrets import build_delivery_keyring

MAX_DELIVERY_ATTEMPTS = 3


def outbox_age_seconds(db: Session) -> float:
    """Age of the oldest pending outbox row, used by the NTF freshness SLO."""
    oldest = db.scalar(
        select(NotificationOutbox.created_at)
        .where(NotificationOutbox.status == NotificationStatus.PENDING)
        .order_by(NotificationOutbox.created_at)
        .limit(1)
    )
    if oldest is None:
        return 0.0
    if oldest.tzinfo is None:
        oldest = oldest.replace(tzinfo=timezone.utc)
    return max(0.0, (datetime.now(timezone.utc) - oldest).total_seconds())


def enqueue(
    db: Session,
    *,
    phone: str,
    template_key: str,
    payload: dict[str, Any],
    channel: str | None = None,
    provider: str | None = None,
    code_ciphertext: str | None = None,
    code_key_id: str | None = None,
    code_scope: str = "ticket_verification",
    code_reference: str | None = None,
) -> NotificationOutbox:
    if template_key not in MESSAGE_TEMPLATES:
        # Fail loudly at the call site instead of leaving a row no dispatcher
        # can ever render (R-06).
        raise ValueError(f"No notification template registered for '{template_key}'.")
    if code_ciphertext is not None and code_reference is None:
        raise ValueError("A code row needs code_reference (the decryption binding).")
    row = NotificationOutbox(
        phone=phone,
        template_key=template_key,
        payload=payload,
        channel=channel,
        provider=provider,
        code_ciphertext=code_ciphertext,
        code_key_id=code_key_id,
        code_scope=code_scope,
        code_reference=code_reference,
    )
    db.add(row)
    return row


class NotificationProvider(Protocol):
    name: str
    supported_templates: set[str]

    def send(
        self,
        *,
        phone: str,
        template_key: str,
        payload: dict[str, Any],
        code: str | None,
    ) -> str:
        """Deliver one rendered message; returns the provider message ID."""
        ...


class LogNotificationProvider:
    """Local/staging fake provider. Records sends to a sink list instead of
    a network; the sink is how tests assert the customer channel received
    the exact code. Never used in production (config guard forbids it)."""

    name = "log"
    supported_templates = set(MESSAGE_TEMPLATES)

    def __init__(self, sink: list[dict[str, Any]] | None = None, *, echo: bool = False) -> None:
        self.sink: list[dict[str, Any]] = sink if sink is not None else []
        self.echo = echo

    def send(
        self,
        *,
        phone: str,
        template_key: str,
        payload: dict[str, Any],
        code: str | None,
    ) -> str:
        message_id = f"log-{uuid.uuid4()}"
        self.sink.append(
            {
                "provider_message_id": message_id,
                "phone": phone,
                "template_key": template_key,
                "payload": dict(payload),
                "code": code,
            }
        )
        if self.echo:
            print(
                f"[notification:log] to {phone} template={template_key} "
                f"code={code} expires={payload.get('expires_at')}"
            )
        return message_id


def build_notification_provider(
    settings, *, echo: bool = False, transport=None
) -> NotificationProvider | None:
    channel = getattr(settings, "verification_delivery_channel", "none")
    if channel == "none":
        return None
    if channel == "log":
        return LogNotificationProvider(echo=echo)
    if channel == "sms":
        from app.integrations.notifications.sms import HttpSmsNotificationProvider

        return HttpSmsNotificationProvider(
            getattr(settings, "sms_provider_url", None) or "",
            api_key=getattr(settings, "sms_provider_api_key", None),
            sender_id=getattr(settings, "sms_sender_id", "") or "",
            timeout_seconds=int(getattr(settings, "sms_provider_timeout_seconds", 10) or 10),
            transport=transport,
        )
    raise RuntimeError(f"Unknown verification delivery channel: {channel!r}")


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _verification_row(db: Session, row: NotificationOutbox) -> VerificationCode | None:
    raw_ticket_id = (row.payload or {}).get("ticket_id")
    try:
        ticket_id = uuid.UUID(str(raw_ticket_id))
    except (TypeError, ValueError):
        return None
    return db.get(VerificationCode, ticket_id)


@dataclass
class _CodeTarget:
    """The record a code row belongs to, plus its decryption reference."""

    reference: str
    expires_at: datetime | None
    record: Any


def _code_target(db: Session, row: NotificationOutbox) -> _CodeTarget | None:
    scope = row.code_scope or "ticket_verification"
    if scope == "ticket_verification":
        verification = _verification_row(db, row)
        if verification is None:
            return None
        return _CodeTarget(
            reference=str(verification.ticket_id),
            expires_at=verification.expires_at,
            record=verification,
        )
    if scope == "centre_contact":
        try:
            contact_id = uuid.UUID(str(row.code_reference))
        except (TypeError, ValueError):
            return None
        contact = db.get(CentreContactVerification, contact_id)
        if contact is None:
            return None
        return _CodeTarget(
            reference=f"centre_contact:{contact.id}",
            expires_at=contact.expires_at,
            record=contact,
        )
    return None


def _purge_code(row: NotificationOutbox) -> None:
    row.code_ciphertext = None
    row.code_key_id = None


def dispatch_pending(
    db: Session,
    provider: NotificationProvider,
    settings,
    *,
    limit: int = 100,
    now: datetime | None = None,
) -> int:
    """Send due rows the provider supports. Returns the sent count.

    Row-level state machine, one commit per row (template pattern):
    pending -> sent (ciphertext purged, verification delivery_status=sent),
    pending -> pending with backoff on provider failure, and
    pending -> failed after MAX_DELIVERY_ATTEMPTS or on a terminal problem
    (expired / superseded / undecryptable code), always purging ciphertext.
    """
    moment = now or datetime.now(timezone.utc)
    rows = db.scalars(
        select(NotificationOutbox)
        .where(
            NotificationOutbox.status == NotificationStatus.PENDING,
            NotificationOutbox.template_key.in_(provider.supported_templates),
        )
        .where(
            (NotificationOutbox.next_attempt_at.is_(None))
            | (NotificationOutbox.next_attempt_at <= moment)
        )
        .order_by(NotificationOutbox.created_at)
        .limit(limit)
        .with_for_update(skip_locked=True)
    ).all()

    keyring = build_delivery_keyring(settings)
    sent = 0
    for row in rows:
        is_code = row.template_key in CODE_TEMPLATES
        target = _code_target(db, row) if is_code else None
        error_code: str | None = None
        code: str | None = None

        if is_code:
            if target is None or row.code_ciphertext is None:
                error_code = "DELIVERY_CODE_MISSING"
            elif _aware(target.expires_at) is not None and _aware(target.expires_at) <= moment:
                error_code = "CODE_EXPIRED"
                target.record.delivery_status = "expired"
            else:
                try:
                    secret = keyring.secret_for(row.code_key_id or keyring.active_key_id)
                    code = decrypt_reference_code(
                        secret,
                        reference=target.reference,
                        ciphertext_b64=row.code_ciphertext,
                    )
                except Exception:
                    error_code = "DELIVERY_DECRYPT_FAILED"

        if error_code is None:
            try:
                message_id = provider.send(
                    phone=row.phone,
                    template_key=row.template_key,
                    payload=dict(row.payload or {}),
                    code=code,
                )
            except Exception:
                error_code = "PROVIDER_ERROR"
            else:
                row.status = NotificationStatus.SENT
                row.sent_at = moment
                row.provider = provider.name
                row.provider_message_id = message_id
                row.attempts += 1
                row.last_error_code = None
                row.next_attempt_at = None
                _purge_code(row)
                if target is not None:
                    target.record.delivery_status = "sent"
                    if hasattr(target.record, "delivered_at") and target.record.delivered_at is None:
                        target.record.delivered_at = moment
                db.commit()
                sent += 1
                continue

        # Failure path: bounded retry with backoff, then terminal failed.
        row.attempts += 1
        row.last_error_code = error_code
        if error_code == "CODE_EXPIRED":
            row.status = NotificationStatus.FAILED
            row.next_attempt_at = None
            _purge_code(row)
        elif row.attempts >= MAX_DELIVERY_ATTEMPTS:
            row.status = NotificationStatus.FAILED
            row.next_attempt_at = None
            _purge_code(row)
            if target is not None and target.record.delivery_status not in {
                "verified",
                "expired",
            }:
                target.record.delivery_status = (
                    "expired" if error_code == "CODE_EXPIRED" else "failed"
                )
        else:
            row.next_attempt_at = moment + timedelta(seconds=30 * row.attempts)
        db.commit()
    return sent


def unsupported_pending(
    db: Session, provider: NotificationProvider
) -> list[tuple[str, int]]:
    """Pending rows whose template the provider cannot dispatch (R-06).

    ``enqueue`` now rejects unknown keys, so this should be empty for rows
    written by the current code. It exists to report legacy stuck rows; they
    are not deleted automatically.
    """
    rows = db.execute(
        select(NotificationOutbox.template_key, func.count())
        .where(
            NotificationOutbox.status == NotificationStatus.PENDING,
            NotificationOutbox.template_key.not_in(
                tuple(provider.supported_templates)
            ),
        )
        .group_by(NotificationOutbox.template_key)
        .order_by(NotificationOutbox.template_key)
    ).all()
    return [(key, int(count)) for key, count in rows]
