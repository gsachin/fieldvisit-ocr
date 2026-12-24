from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import (
    ClientAuth,
    require_approver,
    require_centre_read,
    require_centre_write,
    resolve_actor,
)
from app.api.errors import AppError, validation_error
from app.db.models.enums import CentreStatus
from app.db.session import get_db
from app.api_schemas.centres import (
    CentreList,
    CentreOut,
    ContactVerificationIssue,
    ContactVerificationOut,
    ContactVerificationVerify,
    MatchRequest,
    MatchResponse,
    ProposalCreate,
    ProposalOut,
    UpdateRequestCreate,
)
from app.services import centre_contact as contact_service
from app.services import centres as centre_service
from app.services import matching

router = APIRouter(prefix="/centres", tags=["centres"])


@router.post("/match", response_model=MatchResponse)
def match_centres(
    payload: MatchRequest,
    request: Request,
    _auth: ClientAuth = Depends(require_centre_read),
    db: Session = Depends(get_db),
):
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
    _auth: ClientAuth = Depends(require_centre_write),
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
    _auth: ClientAuth = Depends(require_centre_read),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=200),
    district: str | None = Query(default=None, max_length=120),
    pin: str | None = Query(default=None, max_length=10),
    status: str | None = Query(default="active", max_length=20),
    sort: str = Query(default="newest", max_length=32),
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

    items, next_cursor, total_count = centre_service.list_centres(
        db,
        q=q,
        district=district,
        pin=pin,
        status=status,
        limit=limit,
        cursor=cursor,
        sort=sort,
    )
    return {"items": items, "next_cursor": next_cursor, "total_count": total_count}


@router.get("/{centre_id}", response_model=CentreOut)
def get_centre(
    centre_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_centre_read),
    db: Session = Depends(get_db),
):
    centre = centre_service.get_centre(db, centre_id)
    return centre_service.serialize_centre(centre)


@router.post("/{centre_id}/change-requests", response_model=ProposalOut, status_code=201)
def create_change_request(
    centre_id: uuid.UUID,
    payload: UpdateRequestCreate,
    request: Request,
    _auth: ClientAuth = Depends(require_centre_write),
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


# --- R-03: verified primary contact -------------------------------------


def _rate_limited(request: Request, centre_id: uuid.UUID) -> None:
    limiter = getattr(request.app.state, "contact_verification_limiter", None)
    if limiter is None:
        return
    retry_after = limiter.hit(str(centre_id))
    if retry_after is not None:
        raise AppError(
            429,
            "RATE_LIMITED",
            f"Too many verification requests; retry in {retry_after} seconds.",
            title="Rate limit exceeded",
            allowed_actions=["retry_later"],
        )


@router.post(
    "/{centre_id}/contact-verification",
    response_model=ContactVerificationOut,
    status_code=201,
)
def issue_contact_verification(
    centre_id: uuid.UUID,
    payload: ContactVerificationIssue,
    request: Request,
    auth: ClientAuth = Depends(require_approver),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    centre = centre_service.get_centre(db, centre_id)
    assert auth.user is not None
    actor = auth.user
    _rate_limited(request, centre_id)
    record, code = contact_service.issue(
        db,
        centre,
        phone=payload.phone,
        actor=actor,
        settings=settings,
        request_id=getattr(request.state, "request_id", None),
    )
    body = contact_service.status(db, centre)
    body["code"] = code if settings.verification_expose_code else None
    return body


@router.post(
    "/{centre_id}/contact-verification/verify",
    response_model=ContactVerificationOut,
)
def verify_contact(
    centre_id: uuid.UUID,
    payload: ContactVerificationVerify,
    request: Request,
    auth: ClientAuth = Depends(require_approver),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    centre = centre_service.get_centre(db, centre_id)
    assert auth.user is not None
    actor = auth.user
    contact_service.verify(
        db,
        centre,
        code=payload.code,
        actor=actor,
        settings=settings,
        request_id=getattr(request.state, "request_id", None),
    )
    return contact_service.status(db, centre)


@router.get(
    "/{centre_id}/contact-verification",
    response_model=ContactVerificationOut,
)
def get_contact_verification(
    centre_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_centre_read),
    db: Session = Depends(get_db),
):
    centre = centre_service.get_centre(db, centre_id)
    return contact_service.status(db, centre)
