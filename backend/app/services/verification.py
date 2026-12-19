from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, validation_error
from app.db.models import (
    NotificationOutbox,
    Ticket,
    TicketEvent,
    User,
    VerificationCode,
)
from app.db.models.enums import NotificationStatus, TicketStatus
from app.services import audit, centres, notifications
from app.security.delivery_crypto import encrypt_code
from app.security.secrets import build_delivery_keyring, build_hmac_keyring


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _hash_code(ticket_id, code: str, secret: str) -> str:
    message = f"{ticket_id}:{code}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def _mask_phone(phone: str) -> str:
    """Last-3-digits display form; the full customer number never reaches
    the verification API/status payloads the engineer can read."""
    return f"••• ••• {phone[-3:]}" if len(phone) >= 3 else "•••"


def status_for(db: Session, ticket: Ticket) -> dict:
    row = db.get(VerificationCode, ticket.id)
    if row is None:
        return {
            "ticket_id": ticket.id,
            "status": "not_issued",
            "attempts": 0,
            # Matches the API schema default and ADR-013/Control Book §5.
            "max_attempts": 5,
            "expires_at": None,
            "verified_at": None,
            "delivery_channel": None,
            "delivery_status": "not_applicable",
            "masked_recipient": None,
            "delivered_at": None,
        }
    status = row.result or "pending"
    if row.verified_at is not None:
        status = "verified"
    elif status != "locked" and _aware(row.expires_at) <= _now():
        status = "expired"
    return {
        "ticket_id": ticket.id,
        "status": status,
        "attempts": row.attempts,
        "max_attempts": row.max_attempts,
        "expires_at": row.expires_at,
        "verified_at": row.verified_at,
        "delivery_channel": row.delivery_channel,
        "delivery_status": row.delivery_status or "not_applicable",
        "masked_recipient": row.masked_recipient,
        "delivered_at": row.delivered_at,
    }


def verification_status_value(db: Session, ticket: Ticket) -> str:
    return status_for(db, ticket)["status"]


def issue(
    db: Session,
    ticket: Ticket,
    *,
    actor: User,
    settings,
    request_id: str | None = None,
    allow_unverified: bool = False,
    override_reason: str | None = None,
) -> tuple[VerificationCode, str]:
    if ticket.status not in {TicketStatus.IN_PROGRESS, TicketStatus.AWAITING_INFORMATION}:
        raise conflict(
            "TICKET_NOT_IN_PROGRESS",
            "An owner code can be issued only while the visit is in progress.",
            allowed_actions=["start_ticket"],
        )
    # populate_existing: force the FOR UPDATE read even if the row is already
    # in this session's identity map (db.get(with_for_update=True) would
    # silently skip the lock in that case) - cleanup ex-#18.
    existing = db.scalar(
        select(VerificationCode)
        .where(VerificationCode.ticket_id == ticket.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if existing is not None and existing.verified_at is not None:
        raise conflict(
            "VERIFICATION_ALREADY_VERIFIED",
            "This ticket has already been verified by the owner.",
            allowed_actions=["complete_ticket"],
        )

    # D-04 customer mode: the code goes to the centre contact, never to the
    # engineer. Resolve the recipient before generating anything so a ticket
    # with no reachable customer phone issues no code at all.
    customer_mode = not getattr(settings, "verification_expose_code", True)
    customer_phone: str | None = None
    if customer_mode:
        gating = bool(getattr(settings, "contact_verification_required", False))
        if gating and allow_unverified and not (override_reason or "").strip():
            raise validation_error(
                "An override reason is required to send to an unverified contact.",
                fields=[
                    {
                        "field": "override_reason",
                        "message": "Explain why delivery is allowed without verification.",
                    }
                ],
            )
        customer_phone = centres.resolve_customer_contact_phone(
            db, ticket.centre_id, require_verified=gating and not allow_unverified
        )
        if customer_phone is None:
            if gating and not allow_unverified:
                # R-03: the centre has a number, but nobody verified it. Block
                # with an actionable conflict instead of sending to a guess.
                raise AppError(
                    409,
                    "CONTACT_UNVERIFIED",
                    "This centre has no verified customer contact. Verify the "
                    "number or record an override reason.",
                    title="Customer contact unverified",
                    allowed_actions=["verify_contact", "send_with_override"],
                )
            raise AppError(
                409,
                "NO_CUSTOMER_CONTACT",
                "This centre has no reachable phone for the owner code. "
                "The service desk must update the centre contact first.",
                title="No customer contact",
                allowed_actions=["contact_service_desk"],
            )
        if gating and allow_unverified and (override_reason or "").strip():
            audit.record(
                db,
                entity="centre",
                entity_id=ticket.centre_id,
                action="centre.contact_delivery_override",
                actor_user_id=actor.id,
                after={
                    "context": "ticket_verification",
                    "ticket_id": str(ticket.id),
                    "masked_phone": f"***{customer_phone[-3:]}",
                    "reason": (override_reason or "").strip(),
                },
                request_id=request_id,
            )

    code = f"{secrets.randbelow(900_000) + 100_000:06d}"
    expires_at = _now() + timedelta(minutes=settings.verification_ttl_minutes)
    max_attempts = max(1, min(int(settings.verification_max_attempts), 10))
    before = (
        {
            "attempts": existing.attempts,
            "result": existing.result,
            "expires_at": existing.expires_at,
        }
        if existing is not None
        else None
    )
    keyring = build_hmac_keyring(settings)
    active_secret = keyring.secret_for(keyring.active_key_id)
    if customer_mode:
        delivery_channel = "sms"
        delivery_status = "queued"
        masked_recipient = _mask_phone(customer_phone or "")
    else:
        delivery_channel = "show_to_owner"
        delivery_status = "not_applicable"
        masked_recipient = None
    if existing is None:
        row = VerificationCode(
            id=ticket.id,
            ticket_id=ticket.id,
            centre_id=ticket.centre_id,
            code_hash=_hash_code(ticket.id, code, active_secret),
            hmac_key_id=keyring.active_key_id,
            expires_at=expires_at,
            attempts=0,
            max_attempts=max_attempts,
            result="pending",
            delivery_channel=delivery_channel,
            delivery_status=delivery_status,
            masked_recipient=masked_recipient,
            delivered_at=None,
        )
        db.add(row)
    else:
        row = existing
        row.code_hash = _hash_code(ticket.id, code, active_secret)
        row.hmac_key_id = keyring.active_key_id
        row.expires_at = expires_at
        row.attempts = 0
        row.max_attempts = max_attempts
        row.verified_at = None
        row.result = "pending"
        row.delivery_channel = delivery_channel
        row.delivery_status = delivery_status
        row.masked_recipient = masked_recipient
        row.delivered_at = None
    db.flush()

    db.add(
        TicketEvent(
            ticket_id=ticket.id,
            event_type="ticket.verification_issued",
            to_status=ticket.status.value,
            actor_user_id=actor.id,
            payload={
                "expires_at": expires_at.isoformat(),
                "max_attempts": max_attempts,
                "delivery_channel": delivery_channel,
                "delivery_status": delivery_status,
                "masked_recipient": masked_recipient,
            },
        )
    )
    audit.record(
        db,
        entity="verification_code",
        entity_id=row.id,
        action="verification.issued",
        actor_user_id=actor.id,
        before=before,
        after={
            "ticket_id": str(ticket.id),
            "expires_at": expires_at.isoformat(),
            "max_attempts": max_attempts,
            "hmac_key_id": keyring.active_key_id,
            "delivery_channel": delivery_channel,
            "delivery_status": delivery_status,
            "masked_recipient": masked_recipient,
        },
        request_id=request_id,
    )
    if customer_mode:
        # A reissue supersedes any still-pending delivery for the previous
        # code: purge its ciphertext so the dispatcher can never send a
        # code that no longer verifies.
        stale = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.status == NotificationStatus.PENDING,
                NotificationOutbox.template_key == notifications.VERIFICATION_CODE_TEMPLATE,
            )
        ).all()
        for stale_row in stale:
            if (stale_row.payload or {}).get("ticket_id") == str(ticket.id):
                stale_row.status = NotificationStatus.FAILED
                stale_row.last_error_code = "CODE_SUPERSEDED"
                stale_row.code_ciphertext = None
                stale_row.code_key_id = None
        delivery_keyring = build_delivery_keyring(settings)
        delivery_secret = delivery_keyring.secret_for(delivery_keyring.active_key_id)
        notifications.enqueue(
            db,
            phone=customer_phone or "",
            template_key=notifications.VERIFICATION_CODE_TEMPLATE,
            payload={
                "ticket_id": str(ticket.id),
                "ticket_code": ticket.code,
                "expires_at": expires_at.isoformat(),
                "delivery": "customer_sms",
            },
            channel="sms",
            code_ciphertext=encrypt_code(
                delivery_secret, ticket_id=str(ticket.id), code=code
            ),
            code_key_id=delivery_keyring.active_key_id,
            code_scope="ticket_verification",
            code_reference=str(ticket.id),
        )
    else:
        notifications.enqueue(
            db,
            phone=actor.phone,
            template_key="verification_code_ready",
            payload={
                "ticket_id": str(ticket.id),
                "ticket_code": ticket.code,
                "expires_at": expires_at.isoformat(),
                "delivery": "show_to_owner",
            },
        )
    db.commit()
    db.refresh(row)
    return row, code


def verify(
    db: Session,
    ticket: Ticket,
    *,
    code: str,
    actor: User,
    settings,
    request_id: str | None = None,
) -> dict:
    row = db.scalar(
        select(VerificationCode)
        .where(VerificationCode.ticket_id == ticket.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if row is None:
        raise AppError(
            409,
            "VERIFICATION_NOT_ISSUED",
            "Issue an owner code before verifying.",
            title="Verification not issued",
            allowed_actions=["issue_code"],
        )

    if row.verified_at is not None:
        return {
            "ticket_id": ticket.id,
            "verified": True,
            "result": "verified",
            "attempts_remaining": max(0, row.max_attempts - row.attempts),
            "expires_at": row.expires_at,
            "allowed_actions": ["complete_ticket"],
        }

    now = _now()
    if _aware(row.expires_at) <= now:
        before = {"result": row.result, "attempts": row.attempts}
        row.result = "expired"
        audit.record(
            db,
            entity="verification_code",
            entity_id=row.id,
            action="verification.expired",
            actor_user_id=actor.id,
            before=before,
            after={"result": "expired", "hmac_key_id": row.hmac_key_id},
            request_id=request_id,
        )
        db.commit()
        return {
            "ticket_id": ticket.id,
            "verified": False,
            "result": "expired",
            "attempts_remaining": 0,
            "expires_at": row.expires_at,
            "allowed_actions": ["issue_new_code"],
        }

    if row.attempts >= row.max_attempts:
        row.result = "locked"
        db.commit()
        return {
            "ticket_id": ticket.id,
            "verified": False,
            "result": "locked",
            "attempts_remaining": 0,
            "expires_at": row.expires_at,
            "allowed_actions": ["issue_new_code"],
        }

    keyring = build_hmac_keyring(settings)
    try:
        stored_secret = keyring.secret_for(row.hmac_key_id)
    except RuntimeError:
        raise AppError(
            409,
            "VERIFICATION_KEY_WINDOW_CLOSED",
            "This verification code cannot be checked with the configured key window.",
            title="Verification unavailable",
            allowed_actions=["issue_new_code"],
        )
    expected = _hash_code(ticket.id, code, stored_secret)
    if hmac.compare_digest(expected, row.code_hash):
        row.verified_at = now
        row.result = "verified"
        db.add(
            TicketEvent(
                ticket_id=ticket.id,
                event_type="ticket.verification_verified",
                to_status=ticket.status.value,
                actor_user_id=actor.id,
                payload={"verified_at": now.isoformat()},
            )
        )
        audit.record(
            db,
            entity="verification_code",
            entity_id=row.id,
            action="verification.verified",
            actor_user_id=actor.id,
            before={"result": "pending", "attempts": row.attempts},
            after={
                "result": "verified",
                "verified_at": now.isoformat(),
                "hmac_key_id": row.hmac_key_id,
            },
            request_id=request_id,
        )
        db.commit()
        return {
            "ticket_id": ticket.id,
            "verified": True,
            "result": "verified",
            "attempts_remaining": max(0, row.max_attempts - row.attempts),
            "expires_at": row.expires_at,
            "allowed_actions": ["complete_ticket"],
        }

    row.attempts += 1
    row.result = "locked" if row.attempts >= row.max_attempts else "failed"
    db.add(
        TicketEvent(
            ticket_id=ticket.id,
            event_type="ticket.verification_failed",
            to_status=ticket.status.value,
            actor_user_id=actor.id,
            payload={"attempts": row.attempts, "result": row.result},
        )
    )
    audit.record(
        db,
        entity="verification_code",
        entity_id=row.id,
        action="verification.failed",
        actor_user_id=actor.id,
        before={"attempts": row.attempts - 1},
        after={
            "attempts": row.attempts,
            "result": row.result,
            "hmac_key_id": row.hmac_key_id,
        },
        request_id=request_id,
    )
    visitor = db.get(User, ticket.visitor_user_id)
    if visitor is not None:
        notifications.enqueue(
            db,
            phone=visitor.phone,
            template_key="verification_failed",
            payload={
                "ticket_id": str(ticket.id),
                "ticket_code": ticket.code,
                "result": row.result,
                "attempts": row.attempts,
            },
        )
    db.commit()
    return {
        "ticket_id": ticket.id,
        "verified": False,
        "result": row.result,
        "attempts_remaining": max(0, row.max_attempts - row.attempts),
        "expires_at": row.expires_at,
        "allowed_actions": (
            ["issue_new_code"] if row.result == "locked" else ["retry_code"]
        ),
    }
