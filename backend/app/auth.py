from __future__ import annotations

import hashlib
import secrets
from typing import Annotated

from fastapi import Header, HTTPException, Request, status

from app.config import Settings


async def require_token(
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
) -> str:
    """Validate a pilot bearer token and return an opaque rate-limit key.

    This is intentionally small. Before a wider rollout, replace it with
    Firebase ID-token verification (firebase-admin) and per-employee identity.
    """

    settings: Settings = request.app.state.settings
    if not settings.require_auth:
        return "dev"

    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = authorization.split(" ", 1)[1].strip()
    for expected in settings.token_set:
        if secrets.compare_digest(token, expected):
            return hashlib.sha256(token.encode("utf-8")).hexdigest()[:16]

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid bearer token.",
        headers={"WWW-Authenticate": "Bearer"},
    )
