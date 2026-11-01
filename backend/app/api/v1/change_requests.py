from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import resolve_actor
from app.api.errors import validation_error
from app.db.models.enums import ChangeRequestKind, ChangeRequestStatus
from app.db.session import get_db
from app.api_schemas.centres import (
    ChangeRequestList,
    DecisionRequest,
    DecisionResponse,
    ProposalOut,
)
from app.services import centres as centre_service

router = APIRouter(prefix="/change-requests", tags=["change-requests"])


@router.get("", response_model=ChangeRequestList)
def list_change_requests(
    db: Session = Depends(get_db),
    status: str = Query(default="pending", max_length=20),
    kind: str | None = Query(default=None, max_length=20),
    centre_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    cursor: str | None = Query(default=None),
):
    try:
        status_value = ChangeRequestStatus(status).value if status else None
        kind_value = ChangeRequestKind(kind).value if kind else None
    except ValueError as exc:
        raise validation_error(
            "Unknown change-request filter.",
            fields=[{"field": "status", "message": "Check the status and kind filters."}],
        ) from exc

    items, next_cursor = centre_service.list_change_requests(
        db,
        status=status_value,
        kind=kind_value,
        centre_id=centre_id,
        limit=limit,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get("/{request_id}", response_model=ProposalOut)
def get_change_request(request_id: uuid.UUID, db: Session = Depends(get_db)):
    change_request = centre_service.get_change_request(db, request_id)
    return centre_service.serialize_request(change_request, db)


@router.post("/{request_id}/decision", response_model=DecisionResponse)
def decide_change_request(
    request_id: uuid.UUID,
    payload: DecisionRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    reviewer = resolve_actor(request, db, payload.reviewer_phone)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "change_requests.decision", key, body, settings.idempotency_ttl_hours
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    change_request = centre_service.get_change_request(db, request_id)
    change_request, centre_id = centre_service.decide(
        db,
        change_request,
        decision=payload.decision,
        comment=payload.comment,
        reviewer=reviewer,
        mandatory_fields=settings.mandatory_centre_field_set,
        request_id=getattr(request.state, "request_id", None),
    )
    result = {
        "request": centre_service.serialize_request(change_request, db),
        "centre_id": centre_id,
    }
    idempotency.save_result(
        db,
        "change_requests.decision",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result
