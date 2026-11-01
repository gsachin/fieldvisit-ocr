from __future__ import annotations

import secrets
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

INVENTORY_ROLES = {
    RoleCode.INVENTORY_USER.value,
    RoleCode.MASTER_DATA_ADMIN.value,
    RoleCode.SYSTEM_ADMIN.value,
}


@dataclass
class ClientAuth:
    """The authenticated caller: a service client or an app user."""

    kind: str  # "service" | "user"
    user: User | None = None
    phone: str | None = None


async def require_service(request: Request) -> str:
    settings = request.app.state.settings
    if not settings.require_service_auth:
        return "dev"

    supplied = request.headers.get("X-Service-Key", "")
    expected = settings.service_api_key
    if not supplied or not secrets.compare_digest(supplied, expected):
        raise unauthorized()
    return "service"


async def require_client(
    request: Request,
    db: Session = Depends(get_db),
) -> ClientAuth:
    """Accept either the dashboard service key or an app user JWT."""

    settings = request.app.state.settings
    if not settings.require_service_auth:
        return ClientAuth(kind="service")

    supplied = request.headers.get("X-Service-Key", "")
    if supplied and secrets.compare_digest(supplied, settings.service_api_key):
        return ClientAuth(kind="service")

    header = request.headers.get("Authorization", "")
    if header.lower().startswith("bearer "):
        token = header.split(" ", 1)[1].strip()
        user = auth_service.user_from_token(db, token, settings)
        if user is None:
            raise AppError(
                401,
                "SESSION_INVALID",
                "The session token is invalid or expired.",
                title="Session invalid",
                allowed_actions=["login"],
            )
        return ClientAuth(kind="user", user=user, phone=user.phone)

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
    authorization = request.headers.get("Authorization", "")

    if authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        user = auth_service.user_from_token(db, token, settings)
        if user is None:
            raise AppError(
                401,
                "SESSION_INVALID",
                "The session token is invalid or expired.",
                title="Session invalid",
                allowed_actions=["login"],
            )
        if phone and _normalize(phone) != user.phone:
            raise forbidden("The request phone does not match the signed-in user.")
        if header_phone and _normalize(header_phone) != user.phone:
            raise forbidden("The actor header does not match the signed-in user.")
        if user.status != UserStatus.ACTIVE:
            raise forbidden("The actor account is not active.")
        return user

    chosen = phone or header_phone
    if not chosen:
        raise AppError(
            401,
            "ACTOR_REQUIRED",
            "An actor phone is required for this action.",
            title="Actor required",
            allowed_actions=["provide_actor_phone"],
        )

    normalized = _normalize(chosen)
    if header_phone and phone and _normalize(header_phone) != normalized:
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
