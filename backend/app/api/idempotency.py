from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.errors import AppError
from app.db.models import IdempotencyKey


def payload_hash(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, default=str, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def idempotency_key(request: Request) -> str:
    key = request.headers.get("Idempotency-Key", "").strip()
    if not key:
        raise AppError(
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "This request requires an Idempotency-Key header.",
            title="Idempotency key required",
        )
    if len(key) > 128:
        raise AppError(
            400,
            "IDEMPOTENCY_KEY_TOO_LONG",
            "Idempotency-Key must be 128 characters or fewer.",
        )
    return key


def get_replay(
    db: Session,
    scope: str,
    key: str,
    payload: Any,
    ttl_hours: int,
) -> IdempotencyKey | None:
    record = db.get(IdempotencyKey, (scope, key))
    if record is None:
        return None

    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= datetime.now(timezone.utc):
        db.delete(record)
        db.flush()
        return None

    if record.request_hash != payload_hash(payload):
        raise AppError(
            409,
            "IDEMPOTENCY_CONFLICT",
            "This Idempotency-Key was already used with a different request body.",
            title="Idempotency conflict",
        )
    return record


def save_result(
    db: Session,
    scope: str,
    key: str,
    payload: Any,
    status_code: int,
    body: dict[str, Any],
    ttl_hours: int,
) -> None:
    db.add(
        IdempotencyKey(
            scope=scope,
            key=key,
            request_hash=payload_hash(payload),
            response_status=status_code,
            response_body=jsonable_encoder(body),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=ttl_hours),
        )
    )
    db.flush()


def replay_response(record: IdempotencyKey) -> JSONResponse:
    return JSONResponse(
        status_code=record.response_status,
        content=record.response_body,
        headers={"Idempotent-Replay": "true"},
    )
