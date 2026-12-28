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
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Protocol

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.api.errors import conflict, forbidden, not_found, validation_error
from app.db.models import (
    CentreContactVerification,
    InventoryTransaction,
    Material,
    NotificationInboxState,
    NotificationOutbox,
    Role,
    Team,
    TeamMember,
    Ticket,
    User,
    UserRole,
    VerificationCode,
)
from app.db.models.enums import NotificationStatus
from app.integrations.notifications.templates import (
    CODE_TEMPLATES,
    MESSAGE_TEMPLATES,
    VERIFICATION_CODE_TEMPLATE,
    render_template,
)
from app.security.delivery_crypto import decrypt_reference_code
from app.security.secrets import build_delivery_keyring
from app.services import audit
from app.services.pagination import decode_cursor, encode_cursor

MAX_DELIVERY_ATTEMPTS = 3

# MW-10: approval-request/reminder/escalation rows are gated at dispatch time:
# if the target transaction is no longer proposed, delivery is skipped and the
# row is marked failed so approvers are not spammed after a decision.
APPROVAL_GATE_EVENTS = frozenset(
    {
        "material_pending_approval",
        "material_approval_reminder",
        "material_approval_escalation",
    }
)


OUTBOX_FRESHNESS_SLO_SECONDS = 60


def _oldest_pending_outbox_at(db: Session) -> datetime | None:
    oldest = db.scalar(
        select(func.min(NotificationOutbox.created_at)).where(
            NotificationOutbox.status == NotificationStatus.PENDING
        )
    )
    return _aware(oldest)


def outbox_age_seconds(db: Session) -> float:
    """Age of the oldest pending outbox row, used by the NTF freshness SLO."""
    oldest = _oldest_pending_outbox_at(db)
    if oldest is None:
        return 0.0
    return max(0.0, (datetime.now(timezone.utc) - oldest).total_seconds())


def outbox_summary(db: Session) -> dict[str, Any]:
    """MDA-290: outbox-wide delivery health for the system-admin monitor.

    Deliberately unfiltered so status counts and oldest-pending age always
    describe the whole outbox, not just the current table page/filter.
    Approval ageing and broader integration health remain undefined by
    product/ops and are not inferred here.
    """
    now = datetime.now(timezone.utc)
    counts = {"pending": 0, "sent": 0, "failed": 0}
    rows = db.execute(
        select(NotificationOutbox.status, func.count())
        .select_from(NotificationOutbox)
        .group_by(NotificationOutbox.status)
    ).all()
    for raw_status, count in rows:
        key = (
            raw_status.value
            if hasattr(raw_status, "value")
            else str(raw_status)
        )
        if key in counts:
            counts[key] = int(count or 0)
    total = sum(counts.values())
    oldest = _oldest_pending_outbox_at(db)
    age_seconds = (
        None
        if oldest is None
        else max(0, int((now - oldest).total_seconds()))
    )
    return {
        "generated_at": now,
        "total": total,
        "pending": counts["pending"],
        "sent": counts["sent"],
        "failed": counts["failed"],
        "oldest_pending_at": oldest,
        "oldest_pending_age_seconds": age_seconds,
        "freshness_slo_seconds": OUTBOX_FRESHNESS_SLO_SECONDS,
        "freshness_slo_breached": (
            age_seconds is not None
            and age_seconds > OUTBOX_FRESHNESS_SLO_SECONDS
        ),
    }


def enqueue(
    db: Session,
    *,
    phone: str | None = None,
    template_key: str,
    payload: dict[str, Any],
    channel: str | None = None,
    provider: str | None = None,
    code_ciphertext: str | None = None,
    code_key_id: str | None = None,
    code_scope: str = "ticket_verification",
    code_reference: str | None = None,
    recipient_user_id: uuid.UUID | None = None,
    recipient_phone: str | None = None,
    dedupe_key: str | None = None,
    event: str | None = None,
    status: NotificationStatus = NotificationStatus.PENDING,
    last_error_code: str | None = None,
) -> NotificationOutbox:
    if template_key not in MESSAGE_TEMPLATES:
        # Fail loudly at the call site instead of leaving a row no dispatcher
        # can ever render (R-06).
        raise ValueError(f"No notification template registered for '{template_key}'.")
    if code_ciphertext is not None and code_reference is None:
        raise ValueError("A code row needs code_reference (the decryption binding).")
    if dedupe_key is not None:
        existing = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.dedupe_key == dedupe_key
            )
        )
        if existing is not None:
            return existing
    target_phone = phone if phone is not None else recipient_phone
    row = NotificationOutbox(
        phone=target_phone,
        template_key=template_key,
        payload=payload,
        channel=channel,
        provider=provider,
        code_ciphertext=code_ciphertext,
        code_key_id=code_key_id,
        code_scope=code_scope,
        code_reference=code_reference,
        recipient_user_id=recipient_user_id,
        recipient_phone=recipient_phone,
        dedupe_key=dedupe_key,
        event=event,
        status=status,
        last_error_code=last_error_code,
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
        if row.event in APPROVAL_GATE_EVENTS:
            raw_transaction = (row.payload or {}).get("transaction_id")
            try:
                transaction_id = uuid.UUID(str(raw_transaction))
            except (TypeError, ValueError):
                transaction_id = None
            transaction = (
                db.get(InventoryTransaction, transaction_id)
                if transaction_id is not None
                else None
            )
            if (
                transaction is None
                or transaction.status.value != "proposed"
            ):
                row.status = NotificationStatus.FAILED
                row.last_error_code = "TRANSACTION_NOT_PENDING"
                row.next_attempt_at = None
                _purge_code(row)
                db.commit()
                continue
        is_code = row.template_key in CODE_TEMPLATES
        target = _code_target(db, row) if is_code else None
        error_code: str | None = None
        code: str | None = None
        target_phone = (row.phone or row.recipient_phone or "").strip()
        if not target_phone:
            row.status = NotificationStatus.FAILED
            row.last_error_code = "NO_RECIPIENT_PHONE"
            row.next_attempt_at = None
            _purge_code(row)
            db.commit()
            continue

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
                    phone=target_phone,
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


# --- MW-16 / DEC-08: per-user notification inbox + admin delivery monitor ---

# Mirrors backend deps.INVENTORY_ROLES (dashboard inventory pages + movement
# detail link target) and TICKET_APPROVER_ROLES (dashboard ticket page gate).
INBOX_INVENTORY_VIEW_ROLES = frozenset(
    {"inventory_user", "master_data_admin", "system_admin"}
)
INBOX_TICKET_VIEW_ROLES = frozenset({"reporting_manager", "system_admin"})

INBOX_STATUSES = frozenset({"unread", "all", "archived"})

# Payload keys that must never leave the backend in an inbox response. The
# stored outbox payload stays intact for delivery; sanitization happens only
# on read.
SENSITIVE_PAYLOAD_KEYS = frozenset(
    {
        "code",
        "verification_code",
        "code_ciphertext",
        "code_key_id",
        "code_reference",
        "otp",
        "secret",
        "token",
        "access_token",
        "refresh_token",
        "password",
        "password_hash",
        "ciphertext",
        "private_key",
        "api_key",
        "phone",
        "recipient_phone",
        "email",
        "gstin",
        "pan",
    }
)
SENSITIVE_PAYLOAD_SUBSTRINGS = (
    "secret",
    "password",
    "token",
    "cipher",
    "private_key",
    "api_key",
    "otp",
)
# Events whose payload may include the decision reason only for permitted
# recipients (the submitter or inventory decision roles).
REASON_GATED_TEMPLATES = frozenset({"material_rejected"})
APPROVAL_COPY_TEMPLATES = frozenset(
    {
        "material_pending_approval",
        "material_approval_reminder",
        "material_approval_escalation",
        "material_proposal_submitted",
        "material_approved",
        "material_rejected",
        "material_negative_override",
    }
)
BUILT_IN_APPROVAL_TITLES = {
    "material_pending_approval": "Material approval needed",
    "material_approval_reminder": "Material approval reminder",
    "material_approval_escalation": "Material approval escalation",
    "material_proposal_submitted": "Material proposal submitted",
    "material_approved": "Material request approved",
    "material_rejected": "Material request rejected",
    "material_negative_override": "Negative stock override approved",
    # G09 / MDA-100: centre proposal decision notifications (requester inbox).
    "centre_proposal_pending": "Centre change request pending",
    "centre_proposal_approved": "Centre change request approved",
    "centre_proposal_rejected": "Centre change request rejected",
    "centre_proposal_returned": "Centre change request returned",
}


def _mask_phone(phone: str | None) -> str | None:
    if not phone:
        return None
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) <= 3:
        return "***"
    return f"***{digits[-3:]}"


def _uuid_or_none(value: Any) -> uuid.UUID | None:
    if isinstance(value, uuid.UUID):
        return value
    if value is None:
        return None
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def _humanize_key(value: str | None) -> str:
    if not value:
        return "Notification"
    words = value.replace(".", " ").replace("_", " ").split()
    if not words:
        return "Notification"
    return " ".join(word[:1].upper() + word[1:] for word in words)


def _actor_role_codes(db: Session, actor: User) -> set[str]:
    rows = db.scalars(
        select(Role.code)
        .join(UserRole, UserRole.role_id == Role.id)
        .where(UserRole.user_id == actor.id)
    ).all()
    return set(rows)


def _managed_team_user_ids(db: Session, manager_id: uuid.UUID) -> set[uuid.UUID]:
    rows = db.scalars(
        select(TeamMember.user_id)
        .join(Team, Team.id == TeamMember.team_id)
        .where(Team.manager_user_id == manager_id)
    ).all()
    return set(rows)


def _is_sensitive_payload_key(key: str) -> bool:
    normalized = key.strip().lower()
    if normalized in SENSITIVE_PAYLOAD_KEYS:
        return True
    return any(token in normalized for token in SENSITIVE_PAYLOAD_SUBSTRINGS)


def _sanitize_payload_value(value: Any) -> Any:
    if isinstance(value, dict):
        cleaned: dict[str, Any] = {}
        for raw_key, item in value.items():
            key = str(raw_key)
            if _is_sensitive_payload_key(key):
                continue
            cleaned[key] = _sanitize_payload_value(item)
        return cleaned
    if isinstance(value, (list, tuple)):
        return [_sanitize_payload_value(item) for item in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


def _sanitize_inbox_payload(
    row: NotificationOutbox,
    *,
    actor: User,
    roles: set[str],
    transaction: InventoryTransaction | None,
    can_transaction: bool,
    can_ticket: bool,
    can_material: bool,
) -> dict[str, Any]:
    raw = row.payload if isinstance(row.payload, dict) else {}
    safe = _sanitize_payload_value(raw)
    # Resolved identifiers are exposed only where the recipient may open the
    # linked dashboard entity; otherwise drop them from the payload too.
    if not can_transaction:
        safe.pop("transaction_id", None)
    if not can_ticket:
        safe.pop("ticket_id", None)
    if not can_material:
        safe.pop("material_id", None)
    for internal_key in ("decided_by", "actor_id", "reviewer_id", "submitted_by"):
        safe.pop(internal_key, None)
    if row.template_key in REASON_GATED_TEMPLATES:
        if transaction is not None:
            permitted = (
                transaction.submitted_by == actor.id
                or bool(roles & INBOX_INVENTORY_VIEW_ROLES)
            )
        else:
            # A self-addressed synthetic row without the transaction cannot be
            # verified as another user's decision, so keep the reason only for
            # the recipient (never for a different actor's row).
            permitted = row.recipient_user_id == actor.id
        if not permitted:
            safe.pop("reason", None)
    return safe


def _can_view_ticket(
    *,
    roles: set[str],
    actor_id: uuid.UUID,
    ticket: Ticket | None,
    managed_team_ids: set[uuid.UUID],
) -> bool:
    if ticket is None:
        return False
    if "system_admin" in roles:
        return True
    if not roles & INBOX_TICKET_VIEW_ROLES:
        return False
    if ticket.visitor_user_id == actor_id or ticket.manager_user_id == actor_id:
        return True
    return ticket.visitor_user_id in managed_team_ids


def _format_quantity(value: Any) -> str:
    if value is None:
        return ""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return str(value)
    if number.is_integer():
        return str(int(number))
    return f"{number:.2f}".rstrip("0").rstrip(".")


def _notification_title_summary(
    row: NotificationOutbox,
    *,
    safe_payload: dict[str, Any],
    transaction: InventoryTransaction | None,
    material: Material | None,
    ticket: Ticket | None,
) -> tuple[str, str]:
    template_key = row.template_key
    event = row.event or template_key
    payload = safe_payload
    material_code = (
        payload.get("material_code")
        or (material.code if material is not None else None)
        or "material"
    )
    quantity = _format_quantity(payload.get("quantity"))
    unit = payload.get("unit") or (material.unit if material is not None else "")
    quantity_text = " ".join(part for part in (quantity, str(unit)) if part)
    ticket_code = payload.get("ticket_code") or (
        ticket.code if ticket is not None else None
    )
    ticket_context = payload.get("ticket_context")
    if not ticket_context and ticket_code:
        ticket_context = f" on ticket {ticket_code}"
    location = payload.get("location")
    location_context = payload.get("location_context")
    if not location_context and location and str(location) != "Unassigned":
        location_context = f" at {location}"
    ticket_context = ticket_context or ""
    location_context = location_context or ""
    current_status = transaction.status.value if transaction is not None else None
    title = BUILT_IN_APPROVAL_TITLES.get(
        template_key,
        _humanize_key(event or template_key),
    )
    reason = payload.get("reason")
    if template_key == "material_pending_approval":
        summary = (
            f"{material_code} ({quantity_text}){ticket_context}{location_context} "
            "needs approval."
        )
    elif template_key == "material_approval_reminder":
        summary = (
            f"Reminder: {material_code} ({quantity_text}){ticket_context}"
            f"{location_context} is still waiting for approval."
        )
    elif template_key == "material_approval_escalation":
        hours = _format_quantity(payload.get("hours"))
        hours_text = f" for more than {hours} hours" if hours else ""
        summary = (
            f"Escalation: {material_code} ({quantity_text}){ticket_context}"
            f"{location_context} has been waiting for approval{hours_text}."
        )
    elif template_key == "material_proposal_submitted":
        summary = (
            f"Your material proposal {material_code} ({quantity_text})"
            f"{ticket_context} was submitted for approval."
        )
    elif template_key == "material_approved":
        summary = (
            f"Your material request {material_code} ({quantity_text}) was approved."
        )
    elif template_key == "material_rejected":
        summary = (
            f"Your material request {material_code} ({quantity_text}) was rejected"
        )
        if reason:
            summary = f"{summary}: {reason}"
        else:
            summary = f"{summary}."
    elif template_key == "material_negative_override":
        location_label = location or "location"
        summary = (
            f"Negative stock approved for {material_code} ({quantity_text}) at "
            f"{location_label}: {reason or 'override approved'}."
        )
    elif template_key in {
        "centre_proposal_approved",
        "centre_proposal_rejected",
        "centre_proposal_returned",
    }:
        verb = {
            "centre_proposal_approved": "approved",
            "centre_proposal_rejected": "rejected",
            "centre_proposal_returned": "returned for correction",
        }[template_key]
        summary = f"Your centre change request was {verb}."
        note = payload.get("comment")
        if note:
            summary = f"{summary} Reviewer note: {note}"
    elif template_key == "centre_proposal_pending":
        summary = "Your centre change request is pending review."
    elif template_key in MESSAGE_TEMPLATES:
        try:
            summary = render_template(template_key, payload, None)
        except (KeyError, ValueError):
            summary = title
    else:
        summary = title
    if current_status and template_key in APPROVAL_COPY_TEMPLATES:
        if not summary.endswith("."):
            summary += "."
        summary += f" Current status: {current_status}."
    return title, summary


def _inbox_join(actor_id: uuid.UUID):
    return and_(
        NotificationInboxState.notification_id == NotificationOutbox.id,
        NotificationInboxState.user_id == actor_id,
    )


def _inbox_filters(actor_id: uuid.UUID):
    return (
        NotificationOutbox.recipient_user_id == actor_id,
        NotificationOutbox.template_key.notin_(tuple(sorted(CODE_TEMPLATES))),
    )


def unread_notification_count(db: Session, *, actor: User) -> dict[str, int]:
    count = db.scalar(
        select(func.count(NotificationOutbox.id))
        .select_from(NotificationOutbox)
        .outerjoin(NotificationInboxState, _inbox_join(actor.id))
        .where(
            NotificationOutbox.recipient_user_id == actor.id,
            NotificationOutbox.template_key.notin_(tuple(sorted(CODE_TEMPLATES))),
            NotificationInboxState.read_at.is_(None),
            NotificationInboxState.dismissed_at.is_(None),
        )
    )
    value = int(count or 0)
    return {"unread_count": value, "count": value}


def _related_entities(db: Session, rows: list[NotificationOutbox]):
    transaction_ids: set[uuid.UUID] = set()
    ticket_ids: set[uuid.UUID] = set()
    material_ids: set[uuid.UUID] = set()
    for row in rows:
        payload = row.payload if isinstance(row.payload, dict) else {}
        tx_id = _uuid_or_none(payload.get("transaction_id"))
        if tx_id is not None:
            transaction_ids.add(tx_id)
        ticket_id = _uuid_or_none(payload.get("ticket_id"))
        if ticket_id is not None:
            ticket_ids.add(ticket_id)
        material_id = _uuid_or_none(payload.get("material_id"))
        if material_id is not None:
            material_ids.add(material_id)
    transactions = (
        {
            item.id: item
            for item in db.scalars(
                select(InventoryTransaction).where(
                    InventoryTransaction.id.in_(tuple(transaction_ids))
                )
            ).all()
        }
        if transaction_ids
        else {}
    )
    for item in transactions.values():
        material_ids.add(item.material_id)
        if item.ticket_id is not None:
            ticket_ids.add(item.ticket_id)
    tickets = (
        {
            item.id: item
            for item in db.scalars(
                select(Ticket).where(Ticket.id.in_(tuple(ticket_ids)))
            ).all()
        }
        if ticket_ids
        else {}
    )
    materials = (
        {
            item.id: item
            for item in db.scalars(
                select(Material).where(Material.id.in_(tuple(material_ids)))
            ).all()
        }
        if material_ids
        else {}
    )
    return transactions, tickets, materials


def _serialize_inbox_rows(
    db: Session,
    actor: User,
    pairs: list[tuple[NotificationOutbox, NotificationInboxState | None]],
) -> list[dict[str, Any]]:
    if not pairs:
        return []
    rows = [row for row, _state in pairs]
    roles = _actor_role_codes(db, actor)
    managed_team_ids = (
        _managed_team_user_ids(db, actor.id)
        if roles & INBOX_TICKET_VIEW_ROLES
        else set()
    )
    transactions, tickets, materials = _related_entities(db, rows)
    items: list[dict[str, Any]] = []
    for row, state in pairs:
        payload = row.payload if isinstance(row.payload, dict) else {}
        transaction = transactions.get(
            _uuid_or_none(payload.get("transaction_id")) or uuid.UUID(int=0)
        )
        ticket_id = _uuid_or_none(payload.get("ticket_id"))
        if transaction is not None and transaction.ticket_id is not None:
            ticket_id = transaction.ticket_id
        ticket = tickets.get(ticket_id) if ticket_id else None
        material_id = _uuid_or_none(payload.get("material_id"))
        if transaction is not None:
            material_id = transaction.material_id
        material = materials.get(material_id) if material_id else None
        can_transaction = transaction is not None and bool(
            roles & INBOX_INVENTORY_VIEW_ROLES
        )
        can_ticket = _can_view_ticket(
            roles=roles,
            actor_id=actor.id,
            ticket=ticket,
            managed_team_ids=managed_team_ids,
        )
        can_material = material is not None and bool(
            roles & INBOX_INVENTORY_VIEW_ROLES
        )
        safe_payload = _sanitize_inbox_payload(
            row,
            actor=actor,
            roles=roles,
            transaction=transaction,
            can_transaction=can_transaction,
            can_ticket=can_ticket,
            can_material=can_material,
        )
        current_status = (
            transaction.status.value if transaction is not None else None
        )
        if current_status:
            safe_payload["current_status"] = current_status
        title, summary = _notification_title_summary(
            row,
            safe_payload=safe_payload,
            transaction=transaction,
            material=material,
            ticket=ticket,
        )
        links: list[dict[str, Any]] = []
        if can_transaction and transaction is not None:
            links.append(
                {
                    "entity": "transaction",
                    "entity_id": transaction.id,
                    "href": f"/inventory/{transaction.id}",
                    "label": "View movement",
                }
            )
        if can_ticket and ticket is not None:
            links.append(
                {
                    "entity": "ticket",
                    "entity_id": ticket.id,
                    "href": f"/tickets/{ticket.id}",
                    "label": "View ticket",
                }
            )
        if can_material and material is not None:
            links.append(
                {
                    "entity": "material",
                    "entity_id": material.id,
                    "href": f"/inventory/materials/{material.id}",
                    "label": "View material",
                }
            )
        read_at = _aware(state.read_at) if state is not None else None
        dismissed_at = _aware(state.dismissed_at) if state is not None else None
        items.append(
            {
                "id": row.id,
                "template_key": row.template_key,
                "event": row.event,
                "created_at": row.created_at,
                "read_at": read_at,
                "dismissed_at": dismissed_at,
                "unread": read_at is None and dismissed_at is None,
                "title": title,
                "summary": summary,
                "payload": safe_payload,
                "entity_links": links,
                "transaction_id": (
                    transaction.id if can_transaction and transaction else None
                ),
                "ticket_id": ticket.id if can_ticket and ticket else None,
                "material_id": material.id if can_material and material else None,
                "current_status": current_status,
            }
        )
    return items


def list_inbox(
    db: Session,
    *,
    actor: User,
    status: str = "all",
    cursor: str | None = None,
    limit: int = 50,
    include_dismissed: bool = False,
) -> dict[str, Any]:
    if status not in INBOX_STATUSES:
        raise validation_error(
            "Unknown notification status.",
            fields=[
                {
                    "field": "status",
                    "message": "Use unread, all or archived.",
                }
            ],
        )
    safe_limit = max(1, min(int(limit), 200))
    stmt = (
        select(NotificationOutbox, NotificationInboxState)
        .outerjoin(NotificationInboxState, _inbox_join(actor.id))
        .where(*_inbox_filters(actor.id))
    )
    if status == "unread":
        stmt = stmt.where(
            NotificationInboxState.read_at.is_(None),
            NotificationInboxState.dismissed_at.is_(None),
        )
    elif status == "archived":
        stmt = stmt.where(NotificationInboxState.dismissed_at.is_not(None))
    elif not include_dismissed:
        stmt = stmt.where(NotificationInboxState.dismissed_at.is_(None))
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                NotificationOutbox.created_at < created_at,
                and_(
                    NotificationOutbox.created_at == created_at,
                    NotificationOutbox.id < row_id,
                ),
            )
        )
    rows = db.execute(
        stmt.order_by(
            NotificationOutbox.created_at.desc(),
            NotificationOutbox.id.desc(),
        ).limit(safe_limit + 1)
    ).all()
    has_more = len(rows) > safe_limit
    page = rows[:safe_limit]
    pairs = [(row, state) for row, state in page]
    next_cursor = (
        encode_cursor(page[-1][0].created_at, page[-1][0].id)
        if has_more and page
        else None
    )
    unread = unread_notification_count(db, actor=actor)["unread_count"]
    return {
        "items": _serialize_inbox_rows(db, actor, pairs),
        "next_cursor": next_cursor,
        "unread_count": unread,
    }


def _owned_inbox_row(
    db: Session, actor: User, notification_id: uuid.UUID
) -> tuple[NotificationOutbox, NotificationInboxState | None]:
    row = db.get(NotificationOutbox, notification_id)
    if row is None or row.recipient_user_id is None:
        raise not_found("Notification")
    if row.template_key in CODE_TEMPLATES:
        raise not_found("Notification")
    if row.recipient_user_id != actor.id:
        raise forbidden("You can only update your own notifications.")
    state = db.scalar(
        select(NotificationInboxState).where(
            NotificationInboxState.notification_id == row.id,
            NotificationInboxState.user_id == actor.id,
        )
    )
    return row, state


def _state_for_update(
    db: Session,
    *,
    row: NotificationOutbox,
    actor: User,
    state: NotificationInboxState | None,
) -> NotificationInboxState:
    if state is None:
        state = NotificationInboxState(
            notification_id=row.id,
            user_id=actor.id,
        )
        db.add(state)
        db.flush()
    return state


def mark_notification_read(
    db: Session, *, actor: User, notification_id: uuid.UUID
) -> dict[str, Any]:
    row, state = _owned_inbox_row(db, actor, notification_id)
    state = _state_for_update(db, row=row, actor=actor, state=state)
    if state.read_at is None:
        state.read_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    if state is not None:
        db.refresh(state)
    return _serialize_inbox_rows(db, actor, [(row, state)])[0]


def mark_all_notifications_read(
    db: Session, *, actor: User
) -> dict[str, int]:
    rows = db.execute(
        select(NotificationOutbox, NotificationInboxState)
        .outerjoin(NotificationInboxState, _inbox_join(actor.id))
        .where(
            NotificationOutbox.recipient_user_id == actor.id,
            NotificationOutbox.template_key.notin_(tuple(sorted(CODE_TEMPLATES))),
            NotificationInboxState.read_at.is_(None),
            NotificationInboxState.dismissed_at.is_(None),
        )
    ).all()
    moment = datetime.now(timezone.utc)
    marked = 0
    for row, state in rows:
        state = _state_for_update(db, row=row, actor=actor, state=state)
        if state.read_at is None:
            state.read_at = moment
            marked += 1
    db.commit()
    unread = unread_notification_count(db, actor=actor)["unread_count"]
    return {"marked_read": marked, "updated": marked, "unread_count": unread}


def dismiss_notification(
    db: Session, *, actor: User, notification_id: uuid.UUID
) -> dict[str, Any]:
    row, state = _owned_inbox_row(db, actor, notification_id)
    state = _state_for_update(db, row=row, actor=actor, state=state)
    if state.dismissed_at is None:
        state.dismissed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    if state is not None:
        db.refresh(state)
    return _serialize_inbox_rows(db, actor, [(row, state)])[0]


def restore_notification(
    db: Session, *, actor: User, notification_id: uuid.UUID
) -> dict[str, Any]:
    """Idempotently clear dismissed_at for one own notification."""

    row, state = _owned_inbox_row(db, actor, notification_id)
    if state is not None and state.dismissed_at is not None:
        state.dismissed_at = None
        db.commit()
        db.refresh(row)
        db.refresh(state)
    return _serialize_inbox_rows(db, actor, [(row, state)])[0]


def _coerce_filter_datetime(
    raw: datetime | date | str | None,
    *,
    field: str,
    end_of_day: bool = False,
) -> datetime | None:
    if raw is None:
        return None
    if isinstance(raw, str):
        text = raw.strip()
        if not text:
            return None
        try:
            if len(text) == 10:
                parsed_date = date.fromisoformat(text)
                parsed = datetime.combine(
                    parsed_date,
                    time.max if end_of_day else time.min,
                    tzinfo=timezone.utc,
                )
            else:
                parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError as exc:
            raise validation_error(
                f"{field} is not a valid date/time.",
                fields=[
                    {
                        "field": field,
                        "message": "Use ISO-8601 (YYYY-MM-DD or date-time).",
                    }
                ],
            ) from exc
    elif isinstance(raw, date) and not isinstance(raw, datetime):
        parsed = datetime.combine(
            raw,
            time.max if end_of_day else time.min,
            tzinfo=timezone.utc,
        )
    else:
        parsed = raw
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def serialize_outbox_item(
    row: NotificationOutbox,
    *,
    recipient_name: str | None = None,
) -> dict[str, Any]:
    raw_phone = row.recipient_phone or row.phone
    status = (
        row.status.value if hasattr(row.status, "value") else str(row.status)
    )
    return {
        "id": row.id,
        "template_key": row.template_key,
        "event": row.event,
        "status": status,
        "attempts": row.attempts,
        "next_attempt_at": _aware(row.next_attempt_at),
        "channel": row.channel,
        "provider": row.provider,
        "last_error_code": row.last_error_code,
        "created_at": row.created_at,
        "sent_at": _aware(row.sent_at),
        "recipient_user_id": row.recipient_user_id,
        "recipient_name": recipient_name,
        "recipient_phone_masked": _mask_phone(raw_phone),
    }


def list_notification_outbox(
    db: Session,
    *,
    status: str | None = None,
    template_key: str | None = None,
    date_from: datetime | date | str | None = None,
    date_to: datetime | date | str | None = None,
    cursor: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    status_filter: NotificationStatus | None = None
    if status:
        try:
            status_filter = NotificationStatus(status)
        except ValueError as exc:
            raise validation_error(
                "Unknown notification delivery status.",
                fields=[
                    {
                        "field": "status",
                        "message": "Use pending, sent or failed.",
                    }
                ],
            ) from exc
    start = _coerce_filter_datetime(
        date_from, field="date_from", end_of_day=False
    )
    end = _coerce_filter_datetime(date_to, field="date_to", end_of_day=True)
    if start is not None and end is not None and start > end:
        raise validation_error(
            "date_from must be before or equal to date_to.",
            fields=[
                {
                    "field": "date_from",
                    "message": "Choose a start date before the end date.",
                }
            ],
        )
    safe_limit = max(1, min(int(limit), 200))
    stmt = select(NotificationOutbox)
    if status_filter is not None:
        stmt = stmt.where(NotificationOutbox.status == status_filter)
    if template_key:
        stmt = stmt.where(NotificationOutbox.template_key == template_key.strip())
    if start is not None:
        stmt = stmt.where(NotificationOutbox.created_at >= start)
    if end is not None:
        stmt = stmt.where(NotificationOutbox.created_at <= end)
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                NotificationOutbox.created_at < created_at,
                and_(
                    NotificationOutbox.created_at == created_at,
                    NotificationOutbox.id < row_id,
                ),
            )
        )
    rows = db.scalars(
        stmt.order_by(
            NotificationOutbox.created_at.desc(),
            NotificationOutbox.id.desc(),
        ).limit(safe_limit + 1)
    ).all()
    has_more = len(rows) > safe_limit
    page = rows[:safe_limit]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id)
        if has_more and page
        else None
    )
    user_ids = {
        row.recipient_user_id for row in page if row.recipient_user_id is not None
    }
    names = (
        {
            user.id: user.name
            for user in db.scalars(select(User).where(User.id.in_(tuple(user_ids)))).all()
        }
        if user_ids
        else {}
    )
    return {
        "items": [
            serialize_outbox_item(
                row,
                recipient_name=(
                    names.get(row.recipient_user_id)
                    if row.recipient_user_id is not None
                    else None
                ),
            )
            for row in page
        ],
        "next_cursor": next_cursor,
        "summary": outbox_summary(db),
    }


def retry_outbox_notification(
    db: Session,
    *,
    outbox_id: uuid.UUID,
    actor: User,
    request_id: str | None = None,
) -> dict[str, Any]:
    row = db.get(NotificationOutbox, outbox_id)
    if row is None:
        raise not_found("Notification outbox row")
    status = row.status.value if hasattr(row.status, "value") else str(row.status)
    if status == NotificationStatus.SENT.value:
        raise conflict(
            "NOT_RETRYABLE",
            "Sent notifications cannot be retried.",
            allowed_actions=["view_notification_outbox"],
        )
    if status == NotificationStatus.PENDING.value:
        # Idempotent retry: already queued, so no new transition/audit row.
        return serialize_outbox_item(row)
    before = {
        "status": status,
        "attempts": row.attempts,
        "last_error_code": row.last_error_code,
    }
    row.status = NotificationStatus.PENDING
    row.attempts = 0
    row.next_attempt_at = None
    row.last_error_code = None
    row.sent_at = None
    row.provider = None
    row.provider_message_id = None
    audit.record(
        db,
        entity="notification_outbox",
        entity_id=row.id,
        action="notification.outbox_retried",
        actor_user_id=actor.id,
        before=before,
        after={
            "status": NotificationStatus.PENDING.value,
            "attempts": 0,
            "last_error_code": None,
            "template_key": row.template_key,
            "event": row.event,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return serialize_outbox_item(row)
