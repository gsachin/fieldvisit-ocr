from __future__ import annotations

import re
import uuid

from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.errors import conflict, forbidden, not_found, validation_error
from app.db.models import Role, Team, TeamMember, User, UserRole, UserStatus
from app.db.models.enums import RoleCode


# IU-007 / MW-10: inventory approval roles are global (no site/team scope in
# the routing model), and self-approval is always forbidden. Keeping at least
# two active normal approvers and two active override-authorised approvers
# guarantees that every movement has an eligible second person.
NORMAL_APPROVER_ROLE_CODES = frozenset(
    {
        RoleCode.INVENTORY_USER.value,
        RoleCode.MASTER_DATA_ADMIN.value,
        RoleCode.SYSTEM_ADMIN.value,
    }
)
OVERRIDE_APPROVER_ROLE_CODES = frozenset(
    {
        RoleCode.INVENTORY_USER.value,
        RoleCode.SYSTEM_ADMIN.value,
    }
)
APPROVER_COVERAGE_MINIMUM = 2
APPROVER_COVERAGE_ERROR = "APPROVER_COVERAGE_REQUIRED"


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


def _active_approver_users(
    db: Session, role_codes_wanted: frozenset[str]
) -> list[User]:
    return list(
        db.scalars(
            select(User)
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, Role.id == UserRole.role_id)
            .where(
                User.status == UserStatus.ACTIVE,
                Role.code.in_(tuple(role_codes_wanted)),
            )
            .distinct()
            .order_by(User.name, User.id)
        ).all()
    )


def approval_coverage(db: Session) -> dict[str, object]:
    """IU-007: active global approver counts and notice readiness."""

    normal = _active_approver_users(db, NORMAL_APPROVER_ROLE_CODES)
    override = _active_approver_users(db, OVERRIDE_APPROVER_ROLE_CODES)
    normal_count = len(normal)
    override_count = len(override)
    return {
        "minimum_required": APPROVER_COVERAGE_MINIMUM,
        "normal_approver_count": normal_count,
        "override_approver_count": override_count,
        "normal_covered": normal_count >= APPROVER_COVERAGE_MINIMUM,
        "override_covered": override_count >= APPROVER_COVERAGE_MINIMUM,
        "needs_attention": (
            normal_count < APPROVER_COVERAGE_MINIMUM
            or override_count < APPROVER_COVERAGE_MINIMUM
        ),
        "active_approvers": [
            {
                "id": user.id,
                "name": user.name,
                "roles": role_codes(db, user.id),
            }
            for user in normal
        ],
    }


def _coverage_violations(db: Session, user: User, data: dict) -> list[str]:
    """Return role groups where this update removes coverage below minimum."""

    before_normal = {
        row.id for row in _active_approver_users(db, NORMAL_APPROVER_ROLE_CODES)
    }
    before_override = {
        row.id for row in _active_approver_users(db, OVERRIDE_APPROVER_ROLE_CODES)
    }
    if user.id not in before_normal and user.id not in before_override:
        return []
    current_roles = set(role_codes(db, user.id))
    proposed_status = (
        UserStatus(data["status"]) if "status" in data else user.status
    )
    proposed_roles = (
        set(_clean_roles(data["roles"]))
        if "roles" in data
        else current_roles
    )
    active_after = proposed_status == UserStatus.ACTIVE
    violations: list[str] = []
    if user.id in before_normal:
        after_normal = set(before_normal)
        after_normal.discard(user.id)
        if active_after and proposed_roles & NORMAL_APPROVER_ROLE_CODES:
            after_normal.add(user.id)
        if (
            user.id not in after_normal
            and len(after_normal) < APPROVER_COVERAGE_MINIMUM
        ):
            violations.append("normal")
    if user.id in before_override:
        after_override = set(before_override)
        after_override.discard(user.id)
        if active_after and proposed_roles & OVERRIDE_APPROVER_ROLE_CODES:
            after_override.add(user.id)
        if (
            user.id not in after_override
            and len(after_override) < APPROVER_COVERAGE_MINIMUM
        ):
            violations.append("override")
    return violations


def _enforce_approver_coverage(db: Session, user: User, data: dict) -> None:
    violations = _coverage_violations(db, user, data)
    if not violations:
        return
    if set(violations) == {"normal", "override"}:
        detail = (
            "At least two active inventory approvers and two active override "
            "approvers are required so another person can approve every "
            "movement. Assign another eligible approver before removing this "
            "role or suspending this account."
        )
    elif violations == ["normal"]:
        detail = (
            "At least two active inventory approvers are required so another "
            "person can approve every movement. Assign another eligible "
            "approver before removing this role or suspending this account."
        )
    else:
        detail = (
            "At least two active override approvers (inventory user or system "
            "admin) are required so negative-stock overrides can be approved "
            "by another person. Assign another override approver before "
            "removing this role or suspending this account."
        )
    field = "roles" if "roles" in data else "status"
    raise conflict(
        APPROVER_COVERAGE_ERROR,
        detail,
        allowed_actions=["assign_another_approver", "view_approval_coverage"],
        fields=[{"field": field, "message": detail}],
    )


def team_user_ids_for_manager(db: Session, manager_id: uuid.UUID) -> set[uuid.UUID]:
    """Users in teams managed by this manager; used for ticket scope."""

    rows = db.scalars(
        select(TeamMember.user_id)
        .join(Team, Team.id == TeamMember.team_id)
        .where(Team.manager_user_id == manager_id)
    ).all()
    return set(rows)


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

    normalized_code = (employee_code.strip() or None) if employee_code else None
    if normalized_code is not None:
        existing = db.scalar(
            select(User).where(User.employee_code == normalized_code)
        )
        if existing is not None:
            raise conflict(
                "EMPLOYEE_CODE_EXISTS",
                "A user with this employee code already exists.",
                allowed_actions=["resolve_user"],
            )

    user = User(
        phone=normalized,
        name=name.strip(),
        employee_code=normalized_code,
        status=UserStatus.ACTIVE if auto_activate else UserStatus.PENDING_VERIFICATION,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise conflict(
            "EMPLOYEE_CODE_EXISTS" if normalized_code is not None else "USER_ALREADY_REGISTERED",
            "A user with this employee code already exists."
            if normalized_code is not None
            else "A user with this phone number already exists.",
            allowed_actions=["resolve_user"],
        ) from None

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


def _sync_oidc_roles(db: Session, user: User, claims: dict, settings) -> bool:
    """Phase 2 role-claim sync: apply the configured IdP->app role mapping.

    Only roles inside the mapping's universe are reconciled (added when the
    IdP asserts them, removed when it no longer does); locally granted
    roles outside the mapping are never touched. Empty/unparseable mapping
    is a no-op (local roles stay authoritative, Phase 0 behaviour).
    Returns True when roles changed (caller commits).
    """
    import json

    from app.services import audit

    raw_mapping = (getattr(settings, "user_oidc_role_mapping", "") or "").strip()
    if not raw_mapping:
        return False
    try:
        mapping = json.loads(raw_mapping)
    except ValueError:
        return False
    if not isinstance(mapping, dict) or not mapping:
        return False
    claim_name = getattr(settings, "user_oidc_roles_claim", "roles") or "roles"
    raw_values = claims.get(claim_name)
    values = (
        raw_values
        if isinstance(raw_values, list)
        else ([raw_values] if isinstance(raw_values, str) else [])
    )
    known = {role.value for role in RoleCode}
    universe: set[str] = set()
    desired: set[str] = set()
    for idp_value, mapped in mapping.items():
        mapped_list = [mapped] if isinstance(mapped, str) else mapped
        if not isinstance(mapped_list, list):
            continue
        valid = [m for m in mapped_list if isinstance(m, str) and m in known]
        universe.update(valid)
        if str(idp_value) in values:
            desired.update(valid)
    if not universe:
        return False
    current = set(role_codes(db, user.id))
    to_add = desired - current
    to_remove = (current & universe) - desired
    if not to_add and not to_remove:
        return False
    for code in sorted(to_add):
        role = db.scalar(select(Role).where(Role.code == code))
        if role is None:
            role = Role(code=code, label=code.replace("_", " ").title())
            db.add(role)
            db.flush()
        db.add(UserRole(user_id=user.id, role_id=role.id))
    if to_remove:
        stale = db.scalars(
            select(UserRole)
            .join(Role, Role.id == UserRole.role_id)
            .where(UserRole.user_id == user.id, Role.code.in_(sorted(to_remove)))
        ).all()
        for link in stale:
            db.delete(link)
    db.flush()
    audit.record(
        db, entity="user", entity_id=user.id, action="user.oidc_roles_synced",
        actor_user_id=user.id,
        after={"added": sorted(to_add), "removed": sorted(to_remove)},
    )
    return True


def user_from_oidc_claims(db: Session, claims: dict, settings) -> User | None:
    """Resolve IdP token claims to a local user (ADR-003 Phase 0 linking).

    Order: linked (provider, subject) -> verified phone-claim binding ->
    deny. Conflicts deny and audit; they never silently rebind. Roles stay
    local unless a role mapping is configured (Phase 2 sync, universe-scoped).
    """
    from datetime import datetime, timezone

    from app.services import audit

    provider = (getattr(settings, "user_oidc_provider", "") or "oidc").strip() or "oidc"
    subject = str(claims.get("sub") or "")
    if not subject:
        return None
    phone_claim = getattr(settings, "user_oidc_phone_claim", "phone_number") or "phone_number"
    normalized_phone: str | None = None
    raw_phone = claims.get(phone_claim)
    if isinstance(raw_phone, str) and raw_phone.strip():
        try:
            normalized_phone = normalize_phone(raw_phone)
        except ValueError:
            normalized_phone = None

    user = db.scalar(
        select(User).where(
            User.external_provider == provider,
            User.external_subject == subject,
        )
    )
    if user is not None:
        if normalized_phone and normalized_phone != user.phone:
            audit.record(
                db, entity="user", entity_id=user.id, action="user.oidc_link_conflict",
                actor_user_id=user.id,
                after={"provider": provider, "subject": subject, "reason": "phone_claim_mismatch"},
            )
            db.commit()
            return None
        if user.status != UserStatus.ACTIVE:
            return None
        if _sync_oidc_roles(db, user, claims, settings):
            db.commit()
            db.refresh(user)
        return user

    verified_phone = claims.get("phone_number_verified") is True or bool(
        getattr(settings, "user_oidc_trust_phone_claim", False)
    )
    if not normalized_phone or not verified_phone:
        return None
    candidate = get_user_by_phone(db, normalized_phone)
    if candidate is None or candidate.status != UserStatus.ACTIVE:
        return None
    if candidate.external_subject is not None or (
        candidate.external_provider is not None and candidate.external_provider != provider
    ):
        audit.record(
            db, entity="user", entity_id=candidate.id, action="user.oidc_link_conflict",
            actor_user_id=candidate.id,
            after={"provider": provider, "subject": subject, "reason": "phone_already_linked"},
        )
        db.commit()
        return None
    candidate.external_provider = provider
    candidate.external_subject = subject
    candidate.last_login_at = datetime.now(timezone.utc)
    db.flush()
    audit.record(
        db, entity="user", entity_id=candidate.id, action="user.oidc_linked",
        actor_user_id=candidate.id,
        after={"provider": provider, "subject": subject},
    )
    _sync_oidc_roles(db, candidate, claims, settings)
    db.commit()
    db.refresh(candidate)
    return candidate


# --- FR-036c: system-admin user, role and team administration ----------------


def admin_user(db: Session, user: User) -> dict[str, object]:
    return {
        "id": user.id,
        "phone": user.phone,
        "name": user.name,
        "email": user.email,
        "employee_code": user.employee_code,
        "status": user.status.value,
        "roles": role_codes(db, user.id),
        "team": team_for(db, user.id),
        "is_break_glass": user.is_break_glass,
    }


def list_users_admin(
    db: Session, *, q: str | None = None, limit: int = 50
) -> list[dict[str, object]]:
    stmt = select(User).order_by(User.name, User.id)
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                User.name.ilike(term),
                User.phone.ilike(term),
                User.employee_code.ilike(term),
            )
        )
    rows = db.scalars(stmt.limit(limit)).all()
    return [admin_user(db, row) for row in rows]


def _clean_roles(codes: list[str] | None) -> list[str]:
    cleaned: list[str] = []
    for code in codes or []:
        value = (code or "").strip().lower()
        if value and value not in cleaned:
            cleaned.append(value)
    return cleaned


def _set_roles(db: Session, user: User, codes: list[str] | None) -> None:
    cleaned = _clean_roles(codes)
    found: dict[str, uuid.UUID] = {}
    if cleaned:
        rows = db.scalars(select(Role).where(Role.code.in_(cleaned))).all()
        found = {row.code: row.id for row in rows}
        missing = [code for code in cleaned if code not in found]
        if missing:
            raise validation_error(
                "Unknown role code.",
                fields=[
                    {
                        "field": "roles",
                        "message": f"Unknown role: {', '.join(missing)}.",
                    }
                ],
            )
    db.execute(delete(UserRole).where(UserRole.user_id == user.id))
    for code in cleaned:
        db.add(UserRole(user_id=user.id, role_id=found[code]))


def _set_team(db: Session, user: User, team_id: uuid.UUID | None) -> None:
    if team_id is not None and db.get(Team, team_id) is None:
        raise validation_error(
            "The team does not exist.",
            fields=[{"field": "team_id", "message": "Choose an existing team."}],
        )
    db.execute(delete(TeamMember).where(TeamMember.user_id == user.id))
    if team_id is not None:
        db.add(TeamMember(team_id=team_id, user_id=user.id))


def _validate_manager(db: Session, manager_user_id: uuid.UUID | None) -> None:
    if manager_user_id is None:
        return
    manager = db.get(User, manager_user_id)
    if manager is None or manager.status != UserStatus.ACTIVE:
        raise validation_error(
            "The manager is not available.",
            fields=[
                {
                    "field": "manager_user_id",
                    "message": "Choose an active user as the team manager.",
                }
            ],
        )


def _unique_email(db: Session, email: str | None, *, exclude: uuid.UUID | None) -> str | None:
    value = (email or "").strip() or None
    if value is None:
        return None
    stmt = select(User).where(func.lower(User.email) == value.casefold())
    if exclude is not None:
        stmt = stmt.where(User.id != exclude)
    if db.scalar(stmt) is not None:
        raise conflict(
            "EMAIL_EXISTS",
            "A user with this email already exists.",
            allowed_actions=["resolve_user"],
        )
    return value


def _unique_employee_code(
    db: Session, employee_code: str | None, *, exclude: uuid.UUID | None
) -> str | None:
    value = (employee_code or "").strip() or None
    if value is None:
        return None
    stmt = select(User).where(User.employee_code == value)
    if exclude is not None:
        stmt = stmt.where(User.id != exclude)
    if db.scalar(stmt) is not None:
        raise conflict(
            "EMPLOYEE_CODE_EXISTS",
            "A user with this employee code already exists.",
            allowed_actions=["resolve_user"],
        )
    return value


def create_user_admin(
    db: Session,
    *,
    phone: str,
    name: str,
    email: str | None,
    employee_code: str | None,
    status: str,
    roles: list[str] | None,
    team_id: uuid.UUID | None,
    actor: User,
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
    clean_name = " ".join(name.split()).strip()
    if not clean_name:
        raise validation_error(
            "Enter the user name.",
            fields=[{"field": "name", "message": "Enter the user name."}],
        )
    email_value = _unique_email(db, email, exclude=None)
    code_value = _unique_employee_code(db, employee_code, exclude=None)
    if status not in {item.value for item in UserStatus}:
        raise validation_error(
            "Unknown user status.",
            fields=[{"field": "status", "message": "Use active, suspended or pending_verification."}],
        )

    user = User(
        phone=normalized,
        name=clean_name,
        email=email_value,
        employee_code=code_value,
        status=UserStatus(status),
    )
    db.add(user)
    db.flush()
    _set_roles(db, user, roles or [RoleCode.FIELD_VISITOR.value])
    _set_team(db, user, team_id)

    from app.services import audit

    audit.record(
        db,
        entity="user",
        entity_id=user.id,
        action="user.created",
        actor_user_id=actor.id,
        after=admin_user(db, user),
        request_id=request_id,
    )
    db.commit()
    db.refresh(user)
    return user


def update_user_admin(
    db: Session,
    user_id: uuid.UUID,
    payload,
    *,
    actor: User,
    request_id: str | None = None,
) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User")
    data = payload.model_dump(exclude_unset=True)
    if user.id == actor.id and ({"roles", "status"} & set(data)):
        raise forbidden("You cannot change your own roles or status.")

    _enforce_approver_coverage(db, user, data)
    before = admin_user(db, user)
    if "name" in data:
        name = " ".join((data["name"] or "").split()).strip()
        if not name:
            raise validation_error(
                "Enter the user name.",
                fields=[{"field": "name", "message": "Enter the user name."}],
            )
        user.name = name
    if "email" in data:
        user.email = _unique_email(db, data["email"], exclude=user.id)
    if "employee_code" in data:
        user.employee_code = _unique_employee_code(
            db, data["employee_code"], exclude=user.id
        )
    if "status" in data:
        user.status = UserStatus(data["status"])
    if "roles" in data:
        _set_roles(db, user, data["roles"])
    if "team_id" in data:
        _set_team(db, user, data["team_id"])
    db.flush()

    from app.services import audit

    audit.record(
        db,
        entity="user",
        entity_id=user.id,
        action="user.updated",
        actor_user_id=actor.id,
        before=before,
        after=admin_user(db, user),
        request_id=request_id,
    )
    db.commit()
    db.refresh(user)
    return user


def admin_team(db: Session, team: Team) -> dict[str, object]:
    manager = db.get(User, team.manager_user_id) if team.manager_user_id else None
    member_count = db.scalar(
        select(func.count()).select_from(TeamMember).where(TeamMember.team_id == team.id)
    )
    return {
        "id": team.id,
        "name": team.name,
        "manager_user_id": team.manager_user_id,
        "manager_name": manager.name if manager is not None else None,
        "member_count": int(member_count or 0),
    }


def list_teams_admin(db: Session, *, limit: int = 200) -> list[dict[str, object]]:
    rows = db.scalars(select(Team).order_by(Team.name).limit(limit)).all()
    return [admin_team(db, row) for row in rows]


def create_team_admin(
    db: Session,
    *,
    name: str,
    manager_user_id: uuid.UUID | None,
    actor: User,
    request_id: str | None = None,
) -> Team:
    clean_name = " ".join(name.split()).strip()
    if not clean_name:
        raise validation_error(
            "Enter the team name.",
            fields=[{"field": "name", "message": "Enter the team name."}],
        )
    _validate_manager(db, manager_user_id)
    team = Team(name=clean_name, manager_user_id=manager_user_id)
    db.add(team)
    db.flush()

    from app.services import audit

    audit.record(
        db,
        entity="team",
        entity_id=team.id,
        action="team.created",
        actor_user_id=actor.id,
        after=admin_team(db, team),
        request_id=request_id,
    )
    db.commit()
    db.refresh(team)
    return team


def update_team_admin(
    db: Session,
    team_id: uuid.UUID,
    payload,
    *,
    actor: User,
    request_id: str | None = None,
) -> Team:
    team = db.get(Team, team_id)
    if team is None:
        raise not_found("Team")
    before = admin_team(db, team)
    data = payload.model_dump(exclude_unset=True)
    if "name" in data:
        name = " ".join((data["name"] or "").split()).strip()
        if not name:
            raise validation_error(
                "Enter the team name.",
                fields=[{"field": "name", "message": "Enter the team name."}],
            )
        team.name = name
    if "manager_user_id" in data:
        _validate_manager(db, data["manager_user_id"])
        team.manager_user_id = data["manager_user_id"]
    db.flush()

    from app.services import audit

    audit.record(
        db,
        entity="team",
        entity_id=team.id,
        action="team.updated",
        actor_user_id=actor.id,
        before=before,
        after=admin_team(db, team),
        request_id=request_id,
    )
    db.commit()
    db.refresh(team)
    return team
