from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.errors import AppError
from app.api_schemas.auth import LoginRequest, LoginResponse
from app.db.session import get_db
from app.services import auth as auth_service
from app.services import identity

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    try:
        rate_key = identity.normalize_phone(payload.phone)
    except ValueError:
        rate_key = payload.phone
    await request.app.state.login_limiter.check(f"login:{rate_key}")

    user = auth_service.authenticate(db, payload.phone, payload.password)
    if user is None:
        raise AppError(
            401,
            "INVALID_CREDENTIALS",
            "The phone number or password is incorrect.",
            title="Invalid credentials",
            allowed_actions=["retry"],
        )

    roles = identity.role_codes(db, user.id)
    token = auth_service.create_access_token(user, roles, settings)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": settings.jwt_ttl_minutes * 60,
        "user": identity.to_public(db, user),
    }


@router.get("/me")
def me(request: Request, db: Session = Depends(get_db)):
    settings = request.app.state.settings
    header = request.headers.get("Authorization", "")
    if not header.lower().startswith("bearer "):
        raise AppError(
            401,
            "SESSION_REQUIRED",
            "A session token is required.",
            title="Session required",
        )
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
    return identity.to_public(db, user)
