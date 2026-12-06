"""User-token OIDC verification (ADR-003 Phase 0).

The backend stays a resource server: user access tokens are issued by the
managed IdP (RS256/ES256, JWKS-published keys) and verified here. Unlike
workload tokens there is deliberately **no** maximum-lifetime cap in this
phase — access-token lifetime is IdP policy (ADR-003 target 15 minutes
once clients refresh in Phase 1); `exp` presence + expiry are enforced
by PyJWT as usual. Identity linking (subject/phone claim -> local user)
lives in services/auth.py where the user store is.
"""
from __future__ import annotations

from typing import Callable

import jwt

from app.security.workload import JwksKeyCache

_CLOCK_SKEW_SECONDS = 60


class UserOidcVerifier:
    def __init__(
        self,
        jwks_url: str,
        issuer: str,
        audience: str,
        *,
        cache_seconds: int = 300,
        fetcher: Callable[[str], dict] | None = None,
    ) -> None:
        if not jwks_url or not issuer or not audience:
            raise ValueError("User OIDC JWKS URL, issuer and audience are required.")
        self.jwks_url = jwks_url
        self.issuer = issuer
        self.audience = audience
        self._cache = JwksKeyCache(jwks_url, cache_seconds=cache_seconds, fetcher=fetcher)

    def verify(self, token: str) -> dict | None:
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError:
            return None
        kid = header.get("kid")
        algorithm = header.get("alg")
        if not kid or algorithm not in ("RS256", "ES256"):
            return None
        key = self._cache.key_for(str(kid))
        if key is None:
            return None
        try:
            return jwt.decode(
                token,
                key.key,
                algorithms=[algorithm],
                issuer=self.issuer,
                audience=self.audience,
                options={"require": ["exp", "iat", "iss", "aud", "sub"]},
                leeway=_CLOCK_SKEW_SECONDS,
            )
        except jwt.PyJWTError:
            return None


def build_user_oidc_verifier(settings) -> UserOidcVerifier | None:
    if getattr(settings, "user_auth_mode", "inhouse") != "oidc":
        return None
    jwks_url = (getattr(settings, "user_oidc_jwks_url", None) or "").strip()
    issuer = (getattr(settings, "user_oidc_issuer", None) or "").strip()
    audience = (getattr(settings, "user_oidc_audience", None) or "").strip()
    if not jwks_url or not issuer or not audience:
        return None
    return UserOidcVerifier(
        jwks_url,
        issuer,
        audience,
        cache_seconds=int(getattr(settings, "user_oidc_jwks_cache_seconds", 300) or 300),
    )
