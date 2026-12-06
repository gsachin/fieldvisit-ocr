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

    if getattr(settings, "user_auth_mode", "inhouse") == "oidc":
        # Break-glass (ADR-003): flagged emergency admins may still use
        # password login while explicitly enabled; everyone else is bounced
        # to the IdP. The 409 is identical either way (no account oracle).
        if getattr(settings, "break_glass_enabled", False):
            bg_user = auth_service.authenticate(db, payload.phone, payload.password)
            if bg_user is not None and bg_user.is_break_glass:
                from app.services import audit

                audit.record(
                    db, entity="user", entity_id=bg_user.id, action="user.break_glass_login",
                    actor_user_id=bg_user.id, after={"provider": "break_glass"},
                )
                db.commit()
                roles = identity.role_codes(db, bg_user.id)
                token = auth_service.create_access_token(bg_user, roles, settings)
                return {
                    "access_token": token,
                    "token_type": "bearer",
                    "expires_in": settings.jwt_ttl_minutes * 60,
                    "user": identity.to_public(db, bg_user),
                }
        raise AppError(
            409,
            "USER_OIDC_REQUIRED",
            "Password login is disabled in this environment. Sign in through the identity provider.",
            title="OIDC sign-in required",
            allowed_actions=["oidc_login"],
        )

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
    user = auth_service.user_from_token(
        db, token, settings, oidc_verifier=getattr(request.app.state, "user_oidc", None)
    )
    if user is None:
        raise AppError(
            401,
            "SESSION_INVALID",
            "The session token is invalid or expired.",
            title="Session invalid",
            allowed_actions=["login"],
        )
    return identity.to_public(db, user)
