from __future__ import annotations

import secrets

from fastapi import Request
from sqlalchemy.orm import Session

from app.api.errors import AppError, forbidden, unauthorized
from app.db.models import User, UserStatus
from app.services import identity as identity_service


async def require_service(request: Request) -> str:
    settings = request.app.state.settings
    if not settings.require_service_auth:
        return "dev"

    supplied = request.headers.get("X-Service-Key", "")
    expected = settings.service_api_key
    if not supplied or not secrets.compare_digest(supplied, expected):
        raise unauthorized()
    return "service"


def resolve_actor(
    request: Request,
    db: Session,
    phone: str | None = None,
) -> User:
    """Resolve the acting user from the body phone or the trusted header.

    The service key authenticates the caller. The actor phone is only trusted
    from that authenticated caller. If both are supplied they must agree.
    """

    header_phone = request.headers.get("X-Actor-Phone")
    chosen = phone or header_phone
    if not chosen:
        raise AppError(
            401,
            "ACTOR_REQUIRED",
            "An actor phone is required for this action.",
            title="Actor required",
            allowed_actions=["provide_actor_phone"],
        )

    try:
        normalized = identity_service.normalize_phone(chosen)
    except ValueError as exc:
        raise AppError(
            422,
            "VALIDATION_FAILED",
            "The actor phone is not a valid number.",
            title="Validation failed",
            fields=[{"field": "phone", "message": str(exc)}],
        ) from exc

    if header_phone and phone:
        try:
            if identity_service.normalize_phone(header_phone) != normalized:
                raise AppError(
                    400,
                    "ACTOR_MISMATCH",
                    "The actor header and body phone refer to different people.",
                    title="Actor mismatch",
                )
        except ValueError as exc:
            raise AppError(
                422,
                "VALIDATION_FAILED",
                "The actor phone is not a valid number.",
                title="Validation failed",
            ) from exc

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
