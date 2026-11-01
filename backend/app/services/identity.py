from __future__ import annotations

import re
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.errors import conflict, validation_error
from app.db.models import Role, Team, TeamMember, User, UserRole, UserStatus
from app.db.models.enums import RoleCode


def normalize_phone(value: str) -> str:
    """Normalise Indian and international numbers to a comparable E.164 form."""

    raw = (value or "").strip()
    digits = re.sub(r"\D", "", raw)
    if not digits:
        raise ValueError("Phone number has no digits.")
    if len(digits) == 10 and digits[0] != "0":
        return f"+91{digits}"
    if len(digits) == 11 and digits.startswith("0"):
        return f"+91{digits[1:]}"
    if len(digits) == 12 and digits.startswith("91"):
        return f"+{digits}"
    if len(digits) == 13 and digits.startswith("091"):
        return f"+91{digits[3:]}"
    if raw.startswith("+"):
        if 7 <= len(digits) <= 15:
            return f"+{digits}"
        raise ValueError("Phone number must have 7 to 15 digits.")
    if 7 <= len(digits) <= 15:
        return f"+{digits}"
    raise ValueError("Phone number must have 7 to 15 digits.")


def get_user_by_phone(db: Session, phone: str) -> User | None:
    return db.scalar(select(User).where(User.phone == phone))


def role_codes(db: Session, user_id: uuid.UUID) -> list[str]:
    rows = db.scalars(
        select(Role.code)
        .join(UserRole, UserRole.role_id == Role.id)
        .where(UserRole.user_id == user_id)
        .order_by(Role.code)
    ).all()
    return list(rows)


def team_for(db: Session, user_id: uuid.UUID) -> dict[str, object] | None:
    row = db.execute(
        select(Team)
        .join(TeamMember, TeamMember.team_id == Team.id)
        .where(TeamMember.user_id == user_id)
        .limit(1)
    ).scalar_one_or_none()
    if row is None:
        return None
    return {"id": row.id, "name": row.name}


def to_public(db: Session, user: User) -> dict[str, object]:
    return {
        "id": user.id,
        "name": user.name,
        "phone": user.phone,
        "status": user.status.value if hasattr(user.status, "value") else str(user.status),
        "roles": role_codes(db, user.id),
        "team": team_for(db, user.id),
    }


def resolve(db: Session, phone: str) -> dict[str, object]:
    try:
        normalized = normalize_phone(phone)
    except ValueError as exc:
        raise validation_error(
            "Phone number is not valid.",
            fields=[{"field": "phone", "message": str(exc)}],
            allowed_actions=["correct_phone"],
        ) from exc

    user = get_user_by_phone(db, normalized)
    if user is None:
        return {"registered": False, "user": None, "allowed_actions": ["register"]}

    active = user.status == UserStatus.ACTIVE
    return {
        "registered": True,
        "user": to_public(db, user),
        "allowed_actions": (
            ["create_submission", "create_proposal", "create_ticket"] if active else []
        ),
    }


def register(
    db: Session,
    *,
    phone: str,
    name: str,
    employee_code: str | None,
    auto_activate: bool,
    request_id: str | None = None,
) -> User:
    try:
        normalized = normalize_phone(phone)
    except ValueError as exc:
        raise validation_error(
            "Phone number is not valid.",
            fields=[{"field": "phone", "message": str(exc)}],
            allowed_actions=["correct_phone"],
        ) from exc

    if get_user_by_phone(db, normalized) is not None:
        raise conflict(
            "USER_ALREADY_REGISTERED",
            "A user with this phone number already exists.",
            allowed_actions=["resolve_user"],
        )

    user = User(
        phone=normalized,
        name=name.strip(),
        employee_code=(employee_code.strip() or None) if employee_code else None,
        status=UserStatus.ACTIVE if auto_activate else UserStatus.PENDING_VERIFICATION,
    )
    db.add(user)
    db.flush()

    role = db.scalar(select(Role).where(Role.code == RoleCode.FIELD_VISITOR.value))
    if role is None:
        role = Role(code=RoleCode.FIELD_VISITOR.value, label="Field visitor / service engineer")
        db.add(role)
        db.flush()
    db.add(UserRole(user_id=user.id, role_id=role.id))

    from app.services import audit

    audit.record(
        db,
        entity="user",
        entity_id=user.id,
        action="user.registered",
        actor_user_id=user.id,
        after={"phone": user.phone, "name": user.name, "status": user.status.value},
        request_id=request_id,
    )
    db.commit()
    db.refresh(user)
    return user
