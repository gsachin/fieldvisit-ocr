from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.db.models import Role, User, UserRole, UserStatus
from app.security.user_oidc import UserOidcVerifier, build_user_oidc_verifier
from app.services import identity

_hasher = PasswordHasher()

MIN_PASSWORD_LENGTH = 10


def hash_password(password: str) -> str:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def set_password(db: Session, user: User, password: str) -> None:
    user.password_hash = hash_password(password)
    db.commit()
    db.refresh(user)


def ensure_role(db: Session, user: User, role_code: str) -> None:
    role = db.scalar(select(Role).where(Role.code == role_code))
    if role is None:
        role = Role(code=role_code, label=role_code.replace("_", " ").title())
        db.add(role)
        db.flush()
    existing = db.scalar(
        select(UserRole).where(
            UserRole.user_id == user.id,
            UserRole.role_id == role.id,
        )
    )
    if existing is None:
        db.add(UserRole(user_id=user.id, role_id=role.id))
        db.commit()


def authenticate(db: Session, phone: str, password: str) -> User | None:
    try:
        normalized = identity.normalize_phone(phone)
    except ValueError:
        return None
    user = identity.get_user_by_phone(db, normalized)
    if user is None or user.status != UserStatus.ACTIVE:
        return None
    if not verify_password(password, user.password_hash):
        return None
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)
    return user


def create_access_token(user: User, roles: list[str], settings: Settings) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "phone": user.phone,
        "name": user.name,
        "roles": roles,
        "iss": settings.jwt_issuer,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_ttl_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_access_token(token: str, settings: Settings) -> dict:
    try:
        return jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=["HS256"],
            issuer=settings.jwt_issuer,
            options={"require": ["exp", "iat", "sub", "iss"]},
        )
    except jwt.PyJWTError as exc:
        raise ValueError("Invalid or expired session token.") from exc


def user_from_oidc_token(
    db: Session,
    token: str,
    settings: Settings,
    oidc_verifier: UserOidcVerifier | None = None,
) -> User | None:
    """Resolve a local user from a presented IdP user token (Phase 1
    present-both BFF flow: workload Authorization + X-User-Token)."""
    verifier = oidc_verifier or build_user_oidc_verifier(settings)
    if verifier is None:
        return None
    claims = verifier.verify(token)
    if claims is None:
        return None
    return identity.user_from_oidc_claims(db, claims, settings)


def user_from_token(
    db: Session,
    token: str,
    settings: Settings,
    oidc_verifier: UserOidcVerifier | None = None,
) -> User | None:
    if getattr(settings, "user_auth_mode", "inhouse") == "oidc":
        user = user_from_oidc_token(db, token, settings, oidc_verifier)
        if user is not None:
            return user
        # Break-glass fallback (ADR-003): only flagged accounts, only while
        # explicitly enabled, only via the in-house issuer used at login.
        if getattr(settings, "break_glass_enabled", False):
            try:
                payload = decode_access_token(token, settings)
                bg_user = db.get(User, uuid.UUID(str(payload["sub"])))
            except (ValueError, KeyError):
                return None
            if (
                bg_user is not None
                and bg_user.is_break_glass
                and bg_user.status == UserStatus.ACTIVE
            ):
                return bg_user
        return None
    try:
        payload = decode_access_token(token, settings)
        user_id = uuid.UUID(str(payload["sub"]))
    except (ValueError, KeyError):
        return None
    user = db.get(User, user_id)
    if user is None or user.status != UserStatus.ACTIVE:
        return None
    return user
