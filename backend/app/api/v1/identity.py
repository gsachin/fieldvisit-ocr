from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import require_service_only
from app.api.errors import not_found
from app.db.models import User
from app.db.session import get_db
from app.api_schemas.identity import RegisterRequest, ResolveRequest, ResolveResponse, UserOut
from app.services import identity

router = APIRouter(
    prefix="/users",
    tags=["identity"],
    dependencies=[Depends(require_service_only)],
)


@router.post("/resolve", response_model=ResolveResponse)
def resolve_user(payload: ResolveRequest, db: Session = Depends(get_db)) -> dict:
    return identity.resolve(db, payload.phone)


@router.post("/register", response_model=ResolveResponse, status_code=201)
def register_user(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "users.register", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    user = identity.register(
        db,
        phone=payload.phone,
        name=payload.name,
        employee_code=payload.employee_code,
        auto_activate=settings.auto_activate_registration,
        request_id=getattr(request.state, "request_id", None),
    )
    result = identity.resolve(db, user.phone)
    idempotency.save_result(
        db,
        "users.register",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/{user_id}", response_model=UserOut)
def get_user(user_id: uuid.UUID, db: Session = Depends(get_db)) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User")
    return identity.to_public(db, user)
