"""R-03: centre primary-contact verification (OTP) and delivery gating.

The centre phone list is master data, but customer delivery must not trust a
number just because it was typed. This service verifies one primary contact per
centre:

* a 6-digit code is generated, stored only as an HMAC, and delivered to the
  phone being verified through the outbox (AES-GCM ciphertext, scope
  ``centre_contact``);
* a successful verify sets ``centres.primary_contact_phone`` (+ who/when) and
  makes sure the number is in ``centres.phones``;
* ``centres.resolve_customer_contact_phone`` returns the verified number only
  when gating is on, and never returns an unverified one silently.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, validation_error
from app.db.models import Centre, CentreContactVerification, User
from app.services import audit, identity, notifications
from app.security.delivery_crypto import encrypt_reference_code
from app.security.secrets import build_delivery_keyring, build_hmac_keyring

CODE_TEMPLATE = "centre_contact_code"
VERIFIED_TEMPLATE = "centre_contact_verified"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _hash(centre_id: uuid.UUID, phone: str, code: str, secret: str) -> str:
    message = f"centre:{centre_id}:{phone}:{code}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def mask_phone(phone: str | None) -> str | None:
    if not phone:
        return None
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) <= 3:
        return "***"
    return f"***{digits[-3:]}"


def _normalise(phone: str) -> str:
    try:
        return identity.normalize_phone(phone)
    except ValueError:
        raise validation_error(
            "Enter a valid phone number.",
            fields=[{"field": "phone", "message": "Use an E.164 or 10-digit number."}],
        ) from None


def _pending(
    db: Session, centre_id: uuid.UUID, *, for_update: bool = True
) -> CentreContactVerification | None:
    stmt = (
        select(CentreContactVerification)
        .where(
            CentreContactVerification.centre_id == centre_id,
            CentreContactVerification.status == "pending",
        )
        .order_by(CentreContactVerification.created_at.desc())
    )
    if for_update:
        stmt = stmt.with_for_update()
    return db.scalar(stmt)


def _latest(db: Session, centre_id: uuid.UUID) -> CentreContactVerification | None:
    return db.scalar(
        select(CentreContactVerification)
        .where(CentreContactVerification.centre_id == centre_id)
        .order_by(CentreContactVerification.created_at.desc())
    )


def issue(
    db: Session,
    centre: Centre,
    *,
    phone: str,
    actor: User,
    settings,
    request_id: str | None = None,
) -> tuple[CentreContactVerification, str]:
    """Issue (or re-issue) a code for the phone being verified."""
    normalised = _normalise(phone)
    previous = db.scalars(
        select(CentreContactVerification).where(
            CentreContactVerification.centre_id == centre.id,
            CentreContactVerification.status == "pending",
        )
    ).all()
    for row in previous:
        row.status = "superseded"

    code = f"{secrets.randbelow(900_000) + 100_000:06d}"
    expires_at = _now() + timedelta(minutes=settings.verification_ttl_minutes)
    keyring = build_hmac_keyring(settings)
    secret = keyring.secret_for(keyring.active_key_id)
    record = CentreContactVerification(
        id=uuid.uuid4(),
        centre_id=centre.id,
        phone=normalised,
        code_hash=_hash(centre.id, normalised, code, secret),
        hmac_key_id=keyring.active_key_id,
        expires_at=expires_at,
        attempts=0,
        max_attempts=max(1, min(int(settings.verification_max_attempts), 10)),
        status="pending",
        created_by=actor.id,
        request_id=request_id,
        delivery_status="queued",
    )
    db.add(record)
    db.flush()

    delivery_keyring = build_delivery_keyring(settings)
    ciphertext = encrypt_reference_code(
        delivery_keyring.secret_for(delivery_keyring.active_key_id),
        reference=f"centre_contact:{record.id}",
        code=code,
    )
    notifications.enqueue(
        db,
        phone=normalised,
        template_key=CODE_TEMPLATE,
        payload={
            "centre_id": str(centre.id),
            "minutes": settings.verification_ttl_minutes,
            "expires_at": expires_at.isoformat(),
        },
        channel=settings.verification_delivery_channel,
        code_ciphertext=ciphertext,
        code_key_id=delivery_keyring.active_key_id,
        code_scope="centre_contact",
        code_reference=str(record.id),
    )
    audit.record(
        db,
        entity="centre_contact_verification",
        entity_id=record.id,
        action="centre.contact_verification_issued",
        actor_user_id=actor.id,
        after={
            "centre_id": str(centre.id),
            "masked_phone": mask_phone(normalised),
            "expires_at": expires_at.isoformat(),
        },
        request_id=request_id,
    )
    db.commit()
    return record, code


def verify(
    db: Session,
    centre: Centre,
    *,
    code: str,
    actor: User,
    settings,
    request_id: str | None = None,
) -> CentreContactVerification:
    record = _pending(db, centre.id)
    if record is None:
        raise conflict(
            "CONTACT_VERIFICATION_NOT_PENDING",
            "No code is pending for this centre. Request a new one.",
            allowed_actions=["issue_contact_code", "view_centre"],
        )

    if _aware(record.expires_at) <= _now():
        record.status = "expired"
        audit.record(
            db,
            entity="centre_contact_verification",
            entity_id=record.id,
            action="centre.contact_verification_expired",
            actor_user_id=actor.id,
            after={"centre_id": str(centre.id), "masked_phone": mask_phone(record.phone)},
            request_id=request_id,
        )
        db.commit()
        raise conflict(
            "CONTACT_VERIFICATION_EXPIRED",
            "This code has expired. Request a new one.",
            allowed_actions=["issue_contact_code"],
        )

    keyring = build_hmac_keyring(settings)
    expected = record.code_hash
    supplied = _hash(centre.id, record.phone, code, keyring.secret_for(record.hmac_key_id))
    if not hmac.compare_digest(expected, supplied):
        record.attempts += 1
        remaining = max(0, record.max_attempts - record.attempts)
        locked = remaining == 0
        if locked:
            record.status = "locked"
        audit.record(
            db,
            entity="centre_contact_verification",
            entity_id=record.id,
            action="centre.contact_verification_failed",
            actor_user_id=actor.id,
            after={
                "centre_id": str(centre.id),
                "masked_phone": mask_phone(record.phone),
                "attempts": record.attempts,
                "status": record.status,
            },
            request_id=request_id,
        )
        db.commit()
        if locked:
            raise conflict(
                "CONTACT_VERIFICATION_LOCKED",
                "Too many incorrect codes. Request a new one.",
                allowed_actions=["issue_contact_code"],
            )
        raise validation_error(
            "The code is not correct.",
            fields=[
                {
                    "field": "code",
                    "message": f"Incorrect code; {remaining} attempt(s) left.",
                }
            ],
        )

    record.status = "verified"
    record.verified_at = _now()
    record.verified_by = actor.id
    centre.primary_contact_phone = record.phone
    centre.primary_contact_verified_at = record.verified_at
    centre.primary_contact_verified_by = actor.id
    phones = [str(value) for value in (centre.phones or [])]
    if record.phone not in phones:
        centre.phones = [record.phone, *phones]
    audit.record(
        db,
        entity="centre",
        entity_id=centre.id,
        action="centre.contact_verification_verified",
        actor_user_id=actor.id,
        after={
            "masked_phone": mask_phone(record.phone),
            "verification_id": str(record.id),
        },
        request_id=request_id,
    )
    notifications.enqueue(
        db,
        phone=record.phone,
        template_key=VERIFIED_TEMPLATE,
        payload={"centre_id": str(centre.id)},
        channel=settings.verification_delivery_channel,
    )
    db.commit()
    return record


def status(db: Session, centre: Centre) -> dict:
    verified = (
        centre.primary_contact_phone is not None
        and centre.primary_contact_verified_at is not None
    )
    pending = _pending(db, centre.id, for_update=False) if not verified else None
    latest = pending or (None if verified else _latest(db, centre.id))
    state = "verified" if verified else "not_verified"
    if not verified and latest is not None:
        state = latest.status
        if state == "pending" and _aware(latest.expires_at) <= _now():
            state = "expired"
    remaining = None
    if pending is not None:
        remaining = max(0, pending.max_attempts - pending.attempts)
    phone = centre.primary_contact_phone if verified else (pending.phone if pending else None)
    actions = ["view_centre"]
    if not verified:
        actions = ["issue_contact_code", "view_centre"]
    return {
        "centre_id": centre.id,
        "status": state,
        "verified": verified,
        "masked_phone": mask_phone(phone),
        "verified_at": centre.primary_contact_verified_at,
        "expires_at": pending.expires_at if pending is not None else None,
        "attempts_remaining": remaining,
        "allowed_actions": actions,
    }


def clear(db: Session, centre: Centre, *, actor: User, reason: str | None, request_id=None) -> None:
    """Revoke the verified contact (phones edited, or an explicit revocation)."""
    if centre.primary_contact_phone is None:
        return
    previous = mask_phone(centre.primary_contact_phone)
    centre.primary_contact_phone = None
    centre.primary_contact_verified_at = None
    centre.primary_contact_verified_by = None
    audit.record(
        db,
        entity="centre",
        entity_id=centre.id,
        action="centre.contact_verification_cleared",
        actor_user_id=actor.id,
        after={"masked_phone": previous, "reason": (reason or "").strip() or None},
        request_id=request_id,
    )


def resolve_delivery_phone(
    db: Session, centre: Centre, *, require_verified: bool
) -> str | None:
    """Verified contact when available; otherwise legacy first reachable phone."""
    if (
        centre.primary_contact_phone is not None
        and centre.primary_contact_verified_at is not None
    ):
        return centre.primary_contact_phone
    if require_verified:
        return None
    for raw in centre.phones or []:
        try:
            return identity.normalize_phone(str(raw))
        except ValueError:
            continue
    return None


def gating_error(centre: Centre) -> AppError:
    return AppError(
        409,
        "CONTACT_UNVERIFIED",
        "This centre has no verified customer contact. Verify the number or "
        "record an override reason.",
        title="Customer contact unverified",
        allowed_actions=["verify_contact", "send_with_override"],
    )
