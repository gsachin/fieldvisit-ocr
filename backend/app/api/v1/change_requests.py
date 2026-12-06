from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import (
    APPROVER_ROLES,
    ClientAuth,
    require_approver_or_service,
    require_client,
    resolve_actor,
)
from app.api.errors import forbidden, validation_error
from app.db.models.enums import ChangeRequestKind, ChangeRequestStatus
from app.db.session import get_db
from app.api_schemas.centres import (
    ChangeRequestList,
    DecisionRequest,
    DecisionResponse,
    ProposalOut,
)
from app.services import centres as centre_service
from app.services import identity

router = APIRouter(prefix="/change-requests", tags=["change-requests"])


def _is_approver(db, user) -> bool:
    return bool(set(identity.role_codes(db, user.id)) & APPROVER_ROLES)


@router.get("", response_model=ChangeRequestList)
def list_change_requests(
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    kind: str | None = Query(default=None, max_length=20),
    centre_id: uuid.UUID | None = Query(default=None),
    requester_phone: str | None = Query(default=None, max_length=24),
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

    # A field user may only see their own proposals. An approver or the service
    # client may filter by any requester.
    effective_requester = requester_phone
    if auth.kind == "user":
        assert auth.user is not None
        if not _is_approver(db, auth.user):
            effective_requester = auth.user.phone

    items, next_cursor = centre_service.list_change_requests(
        db,
        status=status_value,
        kind=kind_value,
        centre_id=centre_id,
        requester_phone=effective_requester,
        limit=limit,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get("/{request_id}", response_model=ProposalOut)
def get_change_request(
    request_id: uuid.UUID,
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
):
    change_request = centre_service.get_change_request(db, request_id)
    if auth.kind == "user":
        assert auth.user is not None
        if (
            not _is_approver(db, auth.user)
            and change_request.requester_user_id != auth.user.id
        ):
            raise forbidden("You can only view your own requests.")
    return centre_service.serialize_request(change_request, db)


@router.post("/{request_id}/decision", response_model=DecisionResponse)
def decide_change_request(
    request_id: uuid.UUID,
    payload: DecisionRequest,
    request: Request,
    _auth: ClientAuth = Depends(require_approver_or_service),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    reviewer = resolve_actor(request, db, payload.reviewer_phone)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "change_requests.decision", key, body, settings.idempotency_ttl_hours, request=request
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
