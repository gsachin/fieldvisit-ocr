from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.errors import AppError
from app.db.models import IdempotencyKey

# Defect #7 claim-first idempotency: get_replay reserves the key in a
# committed "processing" row BEFORE the business service runs (services
# commit internally, so the result cannot share their transaction). A crash
# after the service commit but before save_result therefore leaves a
# processing claim: a retry with the same key gets 409 IDEMPOTENCY_IN_PROGRESS
# instead of silently duplicating the operation. save_result completes the
# claim in the route's final commit; the AppError handlers abandon the claim
# when the operation fails cleanly; a processing claim older than the stale
# window is treated as abandoned (crash recovery).
PROCESSING_STATUS = 0
PROCESSING_STALE_AFTER = timedelta(minutes=10)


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


def _in_progress() -> AppError:
    return AppError(
        409,
        "IDEMPOTENCY_IN_PROGRESS",
        "This Idempotency-Key is already being processed. Retry after it finishes.",
        title="Idempotency in progress",
        allowed_actions=["retry"],
    )


def _claim(
    db: Session,
    scope: str,
    key: str,
    payload: Any,
    ttl_hours: int,
    request: Request | None,
) -> None:
    db.add(
        IdempotencyKey(
            scope=scope,
            key=key,
            request_hash=payload_hash(payload),
            response_status=PROCESSING_STATUS,
            response_body={},
            expires_at=datetime.now(timezone.utc) + timedelta(hours=ttl_hours),
        )
    )
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise _in_progress() from None
    db.commit()
    if request is not None:
        request.state.idempotency_claim = (scope, key)


def _is_stale_processing(record: IdempotencyKey) -> bool:
    created_at = record.created_at
    if created_at is None:
        return True
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    return created_at <= datetime.now(timezone.utc) - PROCESSING_STALE_AFTER


def get_replay(
    db: Session,
    scope: str,
    key: str,
    payload: Any,
    ttl_hours: int,
    request: Request | None = None,
) -> IdempotencyKey | None:
    """Return a completed record to replay, or claim the key and return None.

    When None is returned the key has been reserved (see module note) and the
    caller proceeds to execute the operation exactly once.
    """

    record = db.get(IdempotencyKey, (scope, key))
    if record is None:
        _claim(db, scope, key, payload, ttl_hours, request)
        return None

    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= datetime.now(timezone.utc):
        db.delete(record)
        db.flush()
        _claim(db, scope, key, payload, ttl_hours, request)
        return None

    if record.request_hash != payload_hash(payload):
        raise AppError(
            409,
            "IDEMPOTENCY_CONFLICT",
            "This Idempotency-Key was already used with a different request body.",
            title="Idempotency conflict",
        )

    if record.response_status == PROCESSING_STATUS:
        if _is_stale_processing(record):
            db.delete(record)
            db.flush()
            _claim(db, scope, key, payload, ttl_hours, request)
            return None
        raise _in_progress()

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
    record = db.get(IdempotencyKey, (scope, key))
    if record is None:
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
    else:
        record.request_hash = payload_hash(payload)
        record.response_status = status_code
        record.response_body = jsonable_encoder(body)
        record.expires_at = datetime.now(timezone.utc) + timedelta(hours=ttl_hours)
    db.flush()


def abandon_claim_for_request(request: Request) -> None:
    """Delete this request's processing claim after a clean failure.

    Called by the exception handlers so a failed operation does not block
    retries with the same key. Completed claims are never touched.
    """

    claim = getattr(request.state, "idempotency_claim", None)
    factory = getattr(request.app.state, "session_factory", None)
    if claim is None or factory is None:
        return
    scope, key = claim
    try:
        with factory() as db:
            record = db.get(IdempotencyKey, (scope, key))
            if record is not None and record.response_status == PROCESSING_STATUS:
                db.delete(record)
                db.commit()
    except Exception:
        pass


def replay_response(record: IdempotencyKey) -> JSONResponse:
    return JSONResponse(
        status_code=record.response_status,
        content=record.response_body,
        headers={"Idempotent-Replay": "true"},
    )
