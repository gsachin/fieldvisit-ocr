from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse

PROBLEM_BASE = "https://anita.local/problems"


@dataclass
class AppError(Exception):
    status_code: int
    code: str
    detail: str
    title: str = "Request failed"
    fields: list[dict[str, str]] = field(default_factory=list)
    allowed_actions: list[str] = field(default_factory=list)
    missing_fields: list[str] = field(default_factory=list)
    headers: dict[str, str] = field(default_factory=dict)
    # Optional structured problem extension (e.g. cycle-count stale line/movement
    # details) merged into the problem JSON alongside the standard keys.
    extra: dict[str, Any] | None = None

    def __post_init__(self) -> None:
        super().__init__(self.detail)


def problem_response(request: Request, exc: AppError) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None)
    content: dict[str, object] = {
        "type": f"{PROBLEM_BASE}/{exc.code.lower()}",
        "title": exc.title,
        "status": exc.status_code,
        "code": exc.code,
        "detail": exc.detail,
        "allowed_actions": exc.allowed_actions,
        "request_id": request_id,
    }
    if exc.fields:
        content["fields"] = exc.fields
    if exc.missing_fields:
        content["missing_fields"] = exc.missing_fields
    if exc.extra:
        for key, value in exc.extra.items():
            content.setdefault(key, value)
    headers = dict(exc.headers)
    if request_id:
        headers.setdefault("X-Request-ID", request_id)
    return JSONResponse(
        status_code=exc.status_code,
        content=content,
        media_type="application/problem+json",
        headers=headers or None,
    )


def unauthorized(detail: str = "A valid service key is required.") -> AppError:
    return AppError(401, "UNAUTHORIZED", detail, title="Unauthorized")


def forbidden(detail: str = "The actor is not allowed to perform this action.") -> AppError:
    return AppError(403, "FORBIDDEN", detail, title="Forbidden")


def not_found(entity: str) -> AppError:
    return AppError(404, "NOT_FOUND", f"{entity} was not found.", title="Not found")


def validation_error(
    detail: str,
    fields: list[dict[str, str]] | None = None,
    allowed_actions: list[str] | None = None,
) -> AppError:
    return AppError(
        422,
        "VALIDATION_FAILED",
        detail,
        title="Validation failed",
        fields=fields or [],
        allowed_actions=allowed_actions or [],
    )


def conflict(
    code: str,
    detail: str,
    allowed_actions: list[str] | None = None,
    fields: list[dict[str, str]] | None = None,
    extra: dict[str, Any] | None = None,
) -> AppError:
    return AppError(
        409,
        code,
        detail,
        title="Conflict",
        fields=fields or [],
        allowed_actions=allowed_actions or [],
        extra=extra,
    )
