from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass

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

# Model review is a master-data function; reporting managers do not curate models.
MASTER_DATA_ROLES = {
    RoleCode.MASTER_DATA_ADMIN.value,
    RoleCode.SYSTEM_ADMIN.value,
}
MODEL_REVIEW_ROLES = MASTER_DATA_ROLES

SYSTEM_ADMIN_ROLES = {RoleCode.SYSTEM_ADMIN.value}


@dataclass
class ClientAuth:
    """The authenticated caller: a service client or an app user."""

    kind: str  # "service" | "user"
    user: User | None = None
    phone: str | None = None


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
    """Accept an app user JWT, a verified BFF workload JWT, or (when enabled) the service key."""

    settings = request.app.state.settings
    if not settings.require_service_auth:
        return ClientAuth(kind="service")

    supplied = request.headers.get("X-Service-Key", "")
    if (
        settings.service_key_auth_enabled
        and supplied
        and secrets.compare_digest(supplied, settings.service_api_key)
    ):
        return ClientAuth(kind="service")

    header = request.headers.get("Authorization", "")
    if header.lower().startswith("bearer "):
        token = header.split(" ", 1)[1].strip()
        user = auth_service.user_from_token(
            db, token, settings, oidc_verifier=getattr(request.app.state, "user_oidc", None)
        )
        if user is not None:
            return ClientAuth(kind="user", user=user, phone=user.phone)
        if _workload_claims(request, token) is not None:
            # The BFF is authenticated as a workload; resolve_actor() supplies
            # the acting user from X-Actor-Id/X-Actor-Phone.
            return ClientAuth(kind="service")
        raise AppError(
            401,
            "SESSION_INVALID",
            "The session token is invalid or expired.",
            title="Session invalid",
            allowed_actions=["login"],
        )

    raise unauthorized("A service key or user session is required.")


def require_service_only(auth: ClientAuth = Depends(require_client)) -> ClientAuth:
    if auth.kind != "service":
        raise forbidden("This action requires the service credential.")
    return auth


def require_approver_or_service(
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
) -> ClientAuth:
    if auth.kind == "service":
        return auth
    user = auth.user
    if user is None or user.status != UserStatus.ACTIVE:
        raise forbidden("The actor account is not active.")
    if not (set(identity_service.role_codes(db, user.id)) & APPROVER_ROLES):
        raise forbidden("This action requires an approval role.")
    return auth


def require_inventory_or_service(
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
) -> ClientAuth:
    if auth.kind == "service":
        return auth
    user = auth.user
    if user is None or user.status != UserStatus.ACTIVE:
        raise forbidden("The actor account is not active.")
    if not (set(identity_service.role_codes(db, user.id)) & INVENTORY_ROLES):
        raise forbidden("This action requires an inventory or master-data role.")
    return auth


def require_master_data_or_service(
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
) -> ClientAuth:
    if auth.kind == "service":
        return auth
    user = auth.user
    if user is None or user.status != UserStatus.ACTIVE:
        raise forbidden("The actor account is not active.")
    if not (set(identity_service.role_codes(db, user.id)) & MASTER_DATA_ROLES):
        raise forbidden("This action requires a master-data or system-admin role.")
    return auth


def require_model_reviewer_or_service(
    auth: ClientAuth = Depends(require_master_data_or_service),
) -> ClientAuth:
    """Model review uses the same gate; kept as a named dependency."""
    return auth


def require_system_admin_or_service(
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
) -> ClientAuth:
    if auth.kind == "service":
        return auth
    user = auth.user
    if user is None or user.status != UserStatus.ACTIVE:
        raise forbidden("The actor account is not active.")
    if not (set(identity_service.role_codes(db, user.id)) & SYSTEM_ADMIN_ROLES):
        raise forbidden("This action requires the system-admin role.")
    return auth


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


def resolve_actor(
    request: Request,
    db: Session,
    phone: str | None = None,
) -> User:
    """Resolve the acting user from an app token or a trusted service caller.

    If a user JWT is present, the body/header phone must agree with it. A
    service caller may act for a phone, because the service key authenticated it.
    """

    settings = request.app.state.settings
    header_phone = request.headers.get("X-Actor-Phone")
    header_actor = request.headers.get("X-Actor-Id")
    authorization = request.headers.get("Authorization", "")

    def _ensure_actor_matches(resolved: User) -> None:
        if phone and _normalize(phone) != resolved.phone:
            raise forbidden("The request phone does not match the signed-in user.")
        if header_phone and _normalize(header_phone) != resolved.phone:
            raise forbidden("The actor header does not match the signed-in user.")
        if header_actor:
            # X-Actor-Id may carry a UUID (workload/BFF) or, from the
            # dashboard, the actor's phone (cleanup ex-#36): compare
            # UUIDs as ids, everything else as a normalized phone.
            try:
                actor_uuid = uuid.UUID(header_actor)
            except ValueError:
                actor_uuid = None
            if actor_uuid is not None:
                if actor_uuid != resolved.id:
                    raise forbidden(
                        "The actor header does not match the signed-in user."
                    )
            elif _normalize(header_actor) != resolved.phone:
                raise forbidden("The actor header does not match the signed-in user.")
        if resolved.status != UserStatus.ACTIVE:
            raise forbidden("The actor account is not active.")

    if authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        user = auth_service.user_from_token(
            db, token, settings, oidc_verifier=getattr(request.app.state, "user_oidc", None)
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
        user_token = request.headers.get("X-User-Token")
        if user_token and getattr(settings, "user_auth_mode", "inhouse") == "oidc":
            user = auth_service.user_from_oidc_token(
                db,
                user_token,
                settings,
                oidc_verifier=getattr(request.app.state, "user_oidc", None),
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

    if not settings.service_key_auth_enabled and not authorization.lower().startswith("bearer "):
        raise unauthorized("Service-key auth is disabled in this environment.")

    chosen = phone or header_phone or header_actor
    if not chosen:
        raise AppError(
            401,
            "ACTOR_REQUIRED",
            "An actor phone is required for this action.",
            title="Actor required",
            allowed_actions=["provide_actor_phone"],
        )

    normalized = _normalize(chosen)
    if phone and header_phone and _normalize(header_phone) != normalized:
        raise AppError(
            400,
            "ACTOR_MISMATCH",
            "The actor header and body phone refer to different people.",
            title="Actor mismatch",
        )

    user = identity_service.get_user_by_phone(db, normalized)
    if user is None:
        raise AppError(
            404,
            "ACTOR_NOT_FOUND",
            "No registered user matches this phone.",
            title="Actor not found",
            allowed_actions=["register"],
        )
    if user.status != UserStatus.ACTIVE:
        raise forbidden("The actor account is not active.")
    return user
