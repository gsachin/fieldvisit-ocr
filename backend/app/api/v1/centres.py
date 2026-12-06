from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import resolve_actor
from app.api.errors import validation_error
from app.db.models.enums import CentreStatus
from app.db.session import get_db
from app.api_schemas.centres import (
    CentreList,
    CentreOut,
    MatchRequest,
    MatchResponse,
    ProposalCreate,
    ProposalOut,
    UpdateRequestCreate,
)
from app.services import centres as centre_service
from app.services import matching

router = APIRouter(prefix="/centres", tags=["centres"])


@router.post("/match", response_model=MatchResponse)
def match_centres(payload: MatchRequest, request: Request, db: Session = Depends(get_db)):
    settings = request.app.state.settings
    candidates = matching.find_candidates(
        db,
        payload,
        threshold=settings.match_threshold,
        limit=settings.match_limit,
    )
    return {"threshold": settings.match_threshold, "candidates": candidates}


@router.post("/proposals", response_model=ProposalOut, status_code=201)
def create_proposal(
    payload: ProposalCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    actor = resolve_actor(request, db, payload.requested_by_phone)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "centres.proposals", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    change_request = centre_service.create_proposal(
        db,
        payload,
        actor,
        settings.mandatory_centre_field_set,
        request_id=getattr(request.state, "request_id", None),
    )
    result = centre_service.serialize_request(change_request, db)
    idempotency.save_result(
        db,
        "centres.proposals",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("", response_model=CentreList)
def list_centres(
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=200),
    district: str | None = Query(default=None, max_length=120),
    pin: str | None = Query(default=None, max_length=10),
    status: str | None = Query(default="active", max_length=20),
    limit: int = Query(default=50, ge=1, le=200),
    cursor: str | None = Query(default=None),
):
    if status:
        try:
            status = CentreStatus(status).value
        except ValueError as exc:
            raise validation_error(
                "Unknown centre status.",
                fields=[{"field": "status", "message": "Use active, inactive or merged."}],
            ) from exc

    items, next_cursor = centre_service.list_centres(
        db,
        q=q,
        district=district,
        pin=pin,
        status=status,
        limit=limit,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get("/{centre_id}", response_model=CentreOut)
def get_centre(centre_id: uuid.UUID, db: Session = Depends(get_db)):
    centre = centre_service.get_centre(db, centre_id)
    return centre_service.serialize_centre(centre)


@router.post("/{centre_id}/change-requests", response_model=ProposalOut, status_code=201)
def create_change_request(
    centre_id: uuid.UUID,
    payload: UpdateRequestCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    actor = resolve_actor(request, db, payload.requested_by_phone)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "centres.update_request", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    centre = centre_service.get_centre(db, centre_id)
    change_request = centre_service.create_update_request(
        db,
        centre,
        payload,
        actor,
        settings.mandatory_centre_field_set,
        request_id=getattr(request.state, "request_id", None),
    )
    result = centre_service.serialize_request(change_request, db)
    idempotency.save_result(
        db,
        "centres.update_request",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result
