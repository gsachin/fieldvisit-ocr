from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass, field

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.api.errors import AppError, forbidden, unauthorized
from app.db.models import User, UserStatus
from app.db.models.enums import RoleCode
from app.db.session import get_db
from app.services import auth as auth_service
from app.services import identity as identity_service

APPROVER_ROLES = {
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.MASTER_DATA_ADMIN.value,
    RoleCode.SYSTEM_ADMIN.value,
}

# Ticket decisions are a reporting-manager function. Master-data admins approve
# centres/models, not field work.
TICKET_APPROVER_ROLES = {
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.SYSTEM_ADMIN.value,
}

INVENTORY_ROLES = {
    RoleCode.INVENTORY_USER.value,
    RoleCode.MASTER_DATA_ADMIN.value,
    RoleCode.SYSTEM_ADMIN.value,
}

# DEC-01 / MW-01.1: opening stock is direct-posted only by inventory users or
# system admins (a master-data admin needs one of those roles too).
OPENING_STOCK_ROLES = {
    RoleCode.INVENTORY_USER.value,
    RoleCode.SYSTEM_ADMIN.value,
}
# DEC-01 / MW-18: supplier receipts are direct-posted by the same roles.
RECEIPT_ROLES = OPENING_STOCK_ROLES
# DEC-01 / MW-19: transfer dispatch/receive/cancel use stock-posting roles.
TRANSFER_ROLES = RECEIPT_ROLES

# T14/D7 + design §4: quotation submission (POST …/issue) and formal issuance
# (send-for-acceptance) are web-preparer functions. Field visitors prepare
# drafts on mobile but never submit or issue (D1).
PREPARER_ROLES = {
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.SYSTEM_ADMIN.value,
}
# T14/Q6 (D7 "inventory_user releases"): parts release/reverse is an
# inventory function, not a ticket-approval one.
PARTS_RELEASE_ROLES = {
    RoleCode.INVENTORY_USER.value,
    RoleCode.SYSTEM_ADMIN.value,
}

# Model review is a master-data function; reporting managers do not curate models.
MASTER_DATA_ROLES = {
    RoleCode.MASTER_DATA_ADMIN.value,
    RoleCode.SYSTEM_ADMIN.value,
}
MODEL_REVIEW_ROLES = MASTER_DATA_ROLES

SYSTEM_ADMIN_ROLES = {RoleCode.SYSTEM_ADMIN.value}

# Internal operations roles that may view submissions/evidence inside the
# dashboard (mirrors dashboard/app INTERNAL_ROLES). Field users see only their
# own submissions unless they also hold one of these roles.
INTERNAL_ROLES = APPROVER_ROLES | TICKET_APPROVER_ROLES | {
    RoleCode.INVENTORY_USER.value,
    RoleCode.WEBSITE_ADMIN.value,
}

# MDA-263 / MDA-269 / BRD v1.0 §2.3 Centre master matrix: approvers (manager
# read, master-data/system-admin yes), inventory read, and the Android field
# app (field_visitor). Website admin has NO centre master access — catalogue
# publication only. Mirrors dashboard CENTRE_ROLES plus field_visitor.
CENTRE_READ_ROLES = APPROVER_ROLES | INVENTORY_ROLES | {
    RoleCode.FIELD_VISITOR.value,
}

# RM-058 / BRD v1.0 §2.3: centre master edits (new-centre proposals and
# change requests) are master-data/system-admin in the dashboard, plus the
# Android field app (field_visitor) capture flows. Manager/inventory read
# only; website_admin has no centre master access.
CENTRE_WRITE_ROLES = MASTER_DATA_ROLES | {
    RoleCode.FIELD_VISITOR.value,
}

# Machine-only endpoints (identity register/resolve) require a service
# credential. Workload tokens must carry this explicit scope claim; the local
# dev service key is only enabled outside production (config guard).
SERVICE_MACHINE_SCOPE = "service:machine"


@dataclass
class ClientAuth:
    """Authenticated caller.

    ``transport`` identifies how the caller authenticated (a user session JWT,
    the local service key, a short-lived BFF workload token, or dev no-auth).
    ``kind``/``user`` describe the effective actor: ``kind="service"`` means
    the transport is trusted but no end user has been resolved yet; actor-aware
    dependencies (``require_actor``/``require_roles``) resolve the acting user
    from the request and enforce the same role and record scope as a user JWT.
    """

    kind: str  # "user" | "service"
    user: User | None = None
    phone: str | None = None
    transport: str = "user_jwt"  # "user_jwt" | "service_key" | "workload" | "dev"
    scopes: set[str] = field(default_factory=set)


def _parse_scopes(raw: object) -> set[str]:
    if isinstance(raw, str):
        return {part for part in raw.split() if part}
    if isinstance(raw, (list, tuple, set)):
        return {str(part) for part in raw if part}
    return set()


def _workload_claims(request: Request, token: str) -> dict | None:
    cached = getattr(request.state, "workload_claims", None)
    if cached is not None:
        return cached
    verifier = getattr(request.app.state, "workload_identity", None)
    if verifier is None:
        return None
    claims = verifier.verify(token)
    if claims is not None:
        request.state.workload_claims = claims
    return claims


async def require_service(request: Request) -> str:
    settings = request.app.state.settings
    if not settings.require_service_auth:
        return "dev"
    if not settings.service_key_auth_enabled:
        raise unauthorized("Service-key auth is disabled in this environment.")

    supplied = request.headers.get("X-Service-Key", "")
    expected = settings.service_api_key
    if not supplied or not secrets.compare_digest(supplied, expected):
        raise unauthorized()
    return "service"


async def require_client(
    request: Request,
    db: Session = Depends(get_db),
) -> ClientAuth:
    """Authenticate the transport: user JWT, workload JWT or local service key.

    This deliberately does not resolve the acting user for service/workload
    callers. Routes that serve interactive users must use ``require_actor`` /
    ``require_roles`` (or ``resolve_actor`` for body-phone routes) so the
    transport credential can never grant role or record scope by itself.
    """

    settings = request.app.state.settings
    if not settings.require_service_auth:
        return ClientAuth(kind="service", transport="dev")

    supplied = request.headers.get("X-Service-Key", "")
    if (
        settings.service_key_auth_enabled
        and supplied
        and secrets.compare_digest(supplied, settings.service_api_key)
    ):
        return ClientAuth(kind="service", transport="service_key")

    header = request.headers.get("Authorization", "")
    if header.lower().startswith("bearer "):
        token = header.split(" ", 1)[1].strip()
        user = auth_service.user_from_token(
            db, token, settings, oidc_verifier=getattr(request.app.state, "user_oidc", None)
        )
        if user is not None:
            return ClientAuth(
                kind="user", user=user, phone=user.phone, transport="user_jwt"
            )
        claims = _workload_claims(request, token)
        if claims is not None:
            # Trusted BFF transport; the acting user comes from
            # X-User-Token / X-Actor-Id / X-Actor-Phone via require_actor().
            return ClientAuth(
                kind="service",
                transport="workload",
                scopes=_parse_scopes(claims.get("scope")),
            )
        raise AppError(
            401,
            "SESSION_INVALID",
            "The session token is invalid or expired.",
            title="Session invalid",
            allowed_actions=["login"],
        )

    raise unauthorized("A service key or user session is required.")


def require_service_only(auth: ClientAuth = Depends(require_client)) -> ClientAuth:
    """Machine-only endpoint gate: trusted service credential + scope.

    User session JWTs are never accepted. Workload tokens must carry the
    explicit ``service:machine`` scope claim. The shared service key is a
    local-dev fallback only (production config forbids it).
    """

    if auth.transport in {"service_key", "dev"}:
        return auth
    if auth.transport == "workload":
        if SERVICE_MACHINE_SCOPE not in auth.scopes:
            raise forbidden("The service token does not carry the required scope.")
        return auth
    raise forbidden("This action requires the service credential.")


def _parse_actor_identifier(raw: str) -> tuple[uuid.UUID | None, str | None]:
    """Interpret X-Actor-Id as a user UUID when it parses as one, else a phone."""

    try:
        return uuid.UUID(raw.strip()), None
    except (ValueError, AttributeError):
        return None, _normalize(raw)


def _lookup_actor(
    db: Session,
    *,
    user_id: uuid.UUID | None = None,
    phone: str | None = None,
) -> User:
    user = db.get(User, user_id) if user_id is not None else None
    if user is None and phone is not None:
        user = identity_service.get_user_by_phone(db, phone)
    if user is None:
        raise AppError(
            404,
            "ACTOR_NOT_FOUND",
            "No registered user matches this actor.",
            title="Actor not found",
            allowed_actions=["register"],
        )
    if user.status != UserStatus.ACTIVE:
        raise forbidden("The actor account is not active.")
    return user


def resolve_actor(
    request: Request,
    db: Session,
    phone: str | None = None,
) -> User:
    """Resolve the acting user for this request.

    A user JWT identifies the actor directly; any body/header actor fields must
    agree with it. A trusted service/workload caller must name the actor via
    X-User-Token, X-Actor-Id, X-Actor-Phone or the endpoint's declared actor
    phone field. In every case the actor is a real, active user and roles are
    read from the database by the caller of this function.
    """

    settings = request.app.state.settings
    header_phone = request.headers.get("X-Actor-Phone")
    header_actor = request.headers.get("X-Actor-Id")
    authorization = request.headers.get("Authorization", "")
    user_token = request.headers.get("X-User-Token")
    oidc_verifier = getattr(request.app.state, "user_oidc", None)

    def _ensure_actor_matches(resolved: User) -> None:
        if phone and _normalize(phone) != resolved.phone:
            raise forbidden("The request phone does not match the signed-in user.")
        if header_phone and _normalize(header_phone) != resolved.phone:
            raise forbidden("The actor header does not match the signed-in user.")
        if header_actor:
            # X-Actor-Id may carry a UUID (workload/BFF) or, from the
            # dashboard, the actor's phone (cleanup ex-#36): compare
            # UUIDs as ids, everything else as a normalized phone.
            actor_uuid, actor_phone = _parse_actor_identifier(header_actor)
            if actor_uuid is not None:
                if actor_uuid != resolved.id:
                    raise forbidden(
                        "The actor header does not match the signed-in user."
                    )
            elif actor_phone != resolved.phone:
                raise forbidden("The actor header does not match the signed-in user.")
        if resolved.status != UserStatus.ACTIVE:
            raise forbidden("The actor account is not active.")

    if authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        user = auth_service.user_from_token(
            db, token, settings, oidc_verifier=oidc_verifier
        )
        if user is not None:
            _ensure_actor_matches(user)
            return user
        if _workload_claims(request, token) is None:
            raise AppError(
                401,
                "SESSION_INVALID",
                "The session token is invalid or expired.",
                title="Session invalid",
                allowed_actions=["login"],
            )
        # Present-both BFF flow (ADR-003 Phase 1): a workload-authenticated
        # caller may present the end user's IdP token in X-User-Token; the
        # actor is then derived from verified claims, never from headers.
        # A presented-but-invalid user token fails closed (no header-trust
        # fallback), and actor headers are only cross-checked.
        if user_token and getattr(settings, "user_auth_mode", "inhouse") == "oidc":
            user = auth_service.user_from_oidc_token(
                db, user_token, settings, oidc_verifier=oidc_verifier
            )
            if user is None:
                raise AppError(
                    401,
                    "SESSION_INVALID",
                    "The presented user token is invalid or expired.",
                    title="Session invalid",
                    allowed_actions=["login"],
                )
            _ensure_actor_matches(user)
            return user
    else:
        if user_token and getattr(settings, "user_auth_mode", "inhouse") == "oidc":
            user = auth_service.user_from_oidc_token(
                db, user_token, settings, oidc_verifier=oidc_verifier
            )
            if user is None:
                raise AppError(
                    401,
                    "SESSION_INVALID",
                    "The presented user token is invalid or expired.",
                    title="Session invalid",
                    allowed_actions=["login"],
                )
            _ensure_actor_matches(user)
            return user
        if not settings.service_key_auth_enabled:
            raise unauthorized("Service-key auth is disabled in this environment.")

    if not settings.service_key_auth_enabled and not authorization.lower().startswith("bearer "):
        raise unauthorized("Service-key auth is disabled in this environment.")

    identifiers: list[tuple[str, object]] = []
    if phone:
        identifiers.append(("phone", _normalize(phone)))
    if header_phone:
        identifiers.append(("phone", _normalize(header_phone)))
    if header_actor:
        actor_uuid, actor_phone = _parse_actor_identifier(header_actor)
        if actor_uuid is not None:
            identifiers.append(("id", actor_uuid))
        else:
            identifiers.append(("phone", actor_phone))

    if not identifiers:
        raise AppError(
            401,
            "ACTOR_REQUIRED",
            "An actor identity is required for this action.",
            title="Actor required",
            allowed_actions=["provide_actor_phone"],
        )

    phones = {value for kind, value in identifiers if kind == "phone"}
    user_ids = {value for kind, value in identifiers if kind == "id"}
    if len(phones) > 1 or len(user_ids) > 1:
        raise AppError(
            400,
            "ACTOR_MISMATCH",
            "The actor headers and body phone refer to different people.",
            title="Actor mismatch",
        )
    if user_ids:
        user = _lookup_actor(db, user_id=next(iter(user_ids)))
        if phones and user.phone != next(iter(phones)):
            raise AppError(
                400,
                "ACTOR_MISMATCH",
                "The actor headers and body phone refer to different people.",
                title="Actor mismatch",
            )
        return user
    return _lookup_actor(db, phone=next(iter(phones)))


def require_actor(
    request: Request,
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
) -> ClientAuth:
    """Require an acting end user for this route.

    A user JWT is already the actor. Service/workload callers must present a
    valid actor identity (X-User-Token, X-Actor-Id or X-Actor-Phone); missing
    or invalid actors fail closed with ``ACTOR_REQUIRED``. The returned
    ``ClientAuth`` has ``kind="user"`` and the resolved active user.
    """

    if auth.kind == "user" and auth.user is not None:
        if auth.user.status != UserStatus.ACTIVE:
            raise forbidden("The actor account is not active.")
        return auth
    user = resolve_actor(request, db)
    return ClientAuth(
        kind="user",
        user=user,
        phone=user.phone,
        transport=auth.transport,
        scopes=auth.scopes,
    )


def actor_roles(db: Session, actor: User) -> set[str]:
    """Load the actor's role codes from the database for this request."""

    return set(identity_service.role_codes(db, actor.id))


def ensure_roles(
    db: Session,
    actor: User,
    required: set[str],
    message: str,
) -> None:
    if actor.status != UserStatus.ACTIVE:
        raise forbidden("The actor account is not active.")
    if not (actor_roles(db, actor) & required):
        raise forbidden(message)


def require_roles(required: set[str], message: str):
    """Build a dependency that resolves the actor and checks database roles."""

    def dependency(
        auth: ClientAuth = Depends(require_actor),
        db: Session = Depends(get_db),
    ) -> ClientAuth:
        assert auth.user is not None
        ensure_roles(db, auth.user, required, message)
        return auth

    return dependency


require_approver = require_roles(
    APPROVER_ROLES, "This action requires an approval role."
)
require_ticket_approver = require_roles(
    TICKET_APPROVER_ROLES, "This action requires a ticket-approval role."
)
require_inventory = require_roles(
    INVENTORY_ROLES, "This action requires an inventory or master-data role."
)
require_opening_stock = require_roles(
    OPENING_STOCK_ROLES,
    "This action requires an inventory user or system-admin role.",
)
require_receipt = require_roles(
    RECEIPT_ROLES,
    "This action requires an inventory user or system-admin role.",
)
require_transfer = require_roles(
    TRANSFER_ROLES,
    "This action requires an inventory user or system-admin role.",
)
require_master_data = require_roles(
    MASTER_DATA_ROLES, "This action requires a master-data or system-admin role."
)
require_model_reviewer = require_roles(
    MODEL_REVIEW_ROLES, "This action requires a master-data or system-admin role."
)
# T14/Q5 (D7 "system_admin administers rules"): rule administration leaves
# master data so master_data_admin loses its commercial write path.
require_approval_admin = require_roles(
    SYSTEM_ADMIN_ROLES, "Approval rule administration requires the system-admin role."
)
require_finance_reader = require_roles(
    APPROVER_ROLES | {RoleCode.ACCOUNTS.value},
    "Finance exports require a manager, accounts or admin role.",
)
require_preparer = require_roles(
    PREPARER_ROLES,
    "This action requires a reporting-manager or system-admin role.",
)
require_parts_release = require_roles(
    PARTS_RELEASE_ROLES,
    "This action requires an inventory or system-admin role.",
)
require_system_admin = require_roles(
    SYSTEM_ADMIN_ROLES, "This action requires the system-admin role."
)
require_centre_read = require_roles(
    CENTRE_READ_ROLES,
    "This action requires a role that may view the centre master.",
)
require_centre_write = require_roles(
    CENTRE_WRITE_ROLES,
    "This action requires a role that may propose centre master changes.",
)


def _normalize(value: str) -> str:
    try:
        return identity_service.normalize_phone(value)
    except ValueError as exc:
        raise AppError(
            422,
            "VALIDATION_FAILED",
            "The phone number is not valid.",
            title="Validation failed",
            fields=[{"field": "phone", "message": str(exc)}],
        ) from exc
