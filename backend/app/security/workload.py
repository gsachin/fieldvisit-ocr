from __future__ import annotations

import json
import threading
import time
import urllib.request
from typing import Callable

import jwt
from jwt import PyJWK

# Cleanup (ex-#36): a workload token is a short-lived bootstrap credential,
# never a static bearer secret. Tokens claiming a longer lifetime than this
# are rejected even if correctly signed - the BFF mints fresh tokens in-line.
MAX_TOKEN_LIFETIME_SECONDS = 15 * 60
_CLOCK_SKEW_SECONDS = 60


def _lifetime_ok(claims: dict, now: float) -> bool:
    try:
        issued_at = int(claims["iat"])
        expires_at = int(claims["exp"])
    except (KeyError, TypeError, ValueError):
        return False
    if expires_at <= issued_at or expires_at - issued_at > MAX_TOKEN_LIFETIME_SECONDS:
        return False
    return issued_at <= now + _CLOCK_SKEW_SECONDS


class WorkloadIdentityVerifier:
    """Verify a short-lived BFF workload JWT (HS256 interim mode).

    The token identifies the dashboard BFF (not an end user); the BFF passes
    the acting user in ``X-Actor-Id``/``X-Actor-Phone``. Production supplies
    the signing secret through the managed secret provider. A full OIDC/JWKS
    verifier is the ADR-004 target; this verifier is the interim workload
    credential that replaces the fleet-wide service key.
    """

    def __init__(
        self,
        secret: str,
        issuer: str,
        audience: str,
        subject: str = "dashboard-bff",
    ) -> None:
        if not secret or not issuer or not audience or not subject:
            raise ValueError(
                "Workload identity secret, issuer, audience and subject are required."
            )
        self.secret = secret
        self.issuer = issuer
        self.audience = audience
        self.subject = subject

    def verify(self, token: str) -> dict | None:
        try:
            claims = jwt.decode(
                token,
                self.secret,
                algorithms=["HS256"],
                issuer=self.issuer,
                audience=self.audience,
                options={"require": ["exp", "iat", "iss", "aud", "sub"]},
            )
        except jwt.PyJWTError:
            return None
        if claims.get("sub") != self.subject:
            return None
        if not _lifetime_ok(claims, time.time()):
            return None
        return claims


def _fetch_jwks(url: str) -> dict:
    request = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=5) as response:  # noqa: S310 - configured IdP URL
        payload = json.loads(response.read().decode("utf-8"))
    if not isinstance(payload, dict):
        raise ValueError("JWKS document is not a JSON object.")
    return payload


class JwksKeyCache:
    """kid-addressed JWKS key cache with rotation refetch (shared by the
    workload and user OIDC verifiers). Fetch failures fail closed to the
    last known keys; an empty cache yields None."""

    def __init__(
        self,
        jwks_url: str,
        *,
        cache_seconds: int = 300,
        fetcher: Callable[[str], dict] | None = None,
    ) -> None:
        self.jwks_url = jwks_url
        self.cache_seconds = max(0, int(cache_seconds))
        self._fetcher = fetcher or _fetch_jwks
        self._keys: dict[str, PyJWK] = {}
        self._fetched_at: float | None = None
        self._lock = threading.Lock()

    def _refresh(self) -> None:
        document = self._fetcher(self.jwks_url)
        keys: dict[str, PyJWK] = {}
        for jwk_data in document.get("keys") or []:
            kid = jwk_data.get("kid") if isinstance(jwk_data, dict) else None
            if not kid:
                continue
            try:
                keys[str(kid)] = PyJWK.from_dict(jwk_data)
            except Exception:
                continue
        self._keys = keys
        self._fetched_at = time.time()

    def key_for(self, kid: str) -> PyJWK | None:
        now = time.time()
        with self._lock:
            fresh = (
                self._fetched_at is not None
                and now - self._fetched_at < self.cache_seconds
            )
            if not fresh or kid not in self._keys:
                try:
                    self._refresh()
                except Exception:
                    return self._keys.get(kid)
            return self._keys.get(kid)


class JwksWorkloadIdentityVerifier:
    """Verify BFF workload JWTs against an OIDC provider's JWKS (ADR-004 step).

    Asymmetric verification only (RS256/ES256): the BFF holds no shared
    secret with this service. Keys are cached by ``kid`` for
    ``cache_seconds``; an unknown ``kid`` triggers one refetch so provider
    key rotation lands without a restart. Fetch failures fail closed
    (return None) rather than raising into the auth path.
    """

    def __init__(
        self,
        jwks_url: str,
        issuer: str,
        audience: str,
        subject: str = "dashboard-bff",
        *,
        cache_seconds: int = 300,
        fetcher: Callable[[str], dict] | None = None,
    ) -> None:
        if not jwks_url or not issuer or not audience or not subject:
            raise ValueError(
                "Workload JWKS URL, issuer, audience and subject are required."
            )
        self.jwks_url = jwks_url
        self.issuer = issuer
        self.audience = audience
        self.subject = subject
        self._cache = JwksKeyCache(jwks_url, cache_seconds=cache_seconds, fetcher=fetcher)

    def _key_for(self, kid: str) -> PyJWK | None:
        return self._cache.key_for(kid)

    def verify(self, token: str) -> dict | None:
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError:
            return None
        kid = header.get("kid")
        algorithm = header.get("alg")
        if not kid or algorithm not in ("RS256", "ES256"):
            return None
        key = self._key_for(str(kid))
        if key is None:
            return None
        try:
            claims = jwt.decode(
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
        if claims.get("sub") != self.subject:
            return None
        if not _lifetime_ok(claims, time.time()):
            return None
        return claims


def build_workload_identity(settings) -> WorkloadIdentityVerifier | JwksWorkloadIdentityVerifier | None:
    if settings.bff_identity_mode != "workload_identity":
        return None
    subject = getattr(settings, "workload_identity_subject", "dashboard-bff")
    jwks_url = (getattr(settings, "workload_jwks_url", None) or "").strip()
    if jwks_url:
        return JwksWorkloadIdentityVerifier(
            jwks_url,
            settings.workload_identity_issuer,
            settings.workload_identity_audience,
            subject=subject,
            cache_seconds=int(getattr(settings, "workload_jwks_cache_seconds", 300) or 300),
        )
    if not settings.workload_identity_secret:
        return None
    return WorkloadIdentityVerifier(
        settings.workload_identity_secret,
        settings.workload_identity_issuer,
        settings.workload_identity_audience,
        subject=subject,
    )
