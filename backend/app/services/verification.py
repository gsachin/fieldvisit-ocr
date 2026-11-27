from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict
from app.db.models import Ticket, TicketEvent, User, VerificationCode
from app.db.models.enums import TicketStatus
from app.services import audit, notifications
from app.security.secrets import build_hmac_keyring


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _hash_code(ticket_id, code: str, secret: str) -> str:
    message = f"{ticket_id}:{code}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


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
) -> tuple[VerificationCode, str]:
    if ticket.status not in {TicketStatus.IN_PROGRESS, TicketStatus.AWAITING_INFORMATION}:
        raise conflict(
            "TICKET_NOT_IN_PROGRESS",
            "An owner code can be issued only while the visit is in progress.",
            allowed_actions=["start_ticket"],
        )
    existing = db.get(VerificationCode, ticket.id)
    if existing is not None and existing.verified_at is not None:
        raise conflict(
            "VERIFICATION_ALREADY_VERIFIED",
            "This ticket has already been verified by the owner.",
            allowed_actions=["complete_ticket"],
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
    db.flush()

    db.add(
        TicketEvent(
            ticket_id=ticket.id,
            event_type="ticket.verification_issued",
            to_status=ticket.status.value,
            actor_user_id=actor.id,
            payload={"expires_at": expires_at.isoformat(), "max_attempts": max_attempts},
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
        },
        request_id=request_id,
    )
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
    row = db.get(VerificationCode, ticket.id)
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
