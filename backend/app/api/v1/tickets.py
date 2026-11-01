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
from app.api.errors import validation_error
from app.api_schemas.tickets import (
    TicketCreate,
    TicketDecision,
    TicketList,
    TicketOut,
    TicketStatusUpdate,
)
from app.db.models.enums import TicketStatus
from app.db.session import get_db
from app.services import identity
from app.services import tickets as ticket_service

router = APIRouter(prefix="/tickets", tags=["tickets"])


def _is_approver(db: Session, auth: ClientAuth) -> bool:
    if auth.kind == "service":
        return True
    assert auth.user is not None
    return bool(set(identity.role_codes(db, auth.user.id)) & APPROVER_ROLES)


@router.post("", response_model=TicketOut, status_code=201)
def create_ticket(
    payload: TicketCreate,
    request: Request,
    _auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    actor = resolve_actor(request, db, payload.visitor_phone)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.create", key, body, settings.idempotency_ttl_hours
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    ticket = ticket_service.create_ticket(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = ticket_service.serialize_ticket(db, ticket, include_events=True)
    idempotency.save_result(
        db,
        "tickets.create",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("", response_model=TicketList)
def list_tickets(
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=30),
    centre_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    cursor: str | None = Query(default=None),
):
    if status:
        try:
            status = TicketStatus(status).value
        except ValueError as exc:
            raise validation_error(
                "Unknown ticket status.",
                fields=[{"field": "status", "message": "Use a valid ticket status."}],
            ) from exc

    items, next_cursor = ticket_service.list_tickets(
        db,
        actor=auth.user,
        is_approver=_is_approver(db, auth),
        status=status,
        centre_id=centre_id,
        limit=limit,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get("/{ticket_id}", response_model=TicketOut)
def get_ticket(
    ticket_id: uuid.UUID,
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
):
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None or auth.kind == "service"
    if auth.kind == "user":
        ticket_service.ensure_can_view(
            ticket,
            actor=auth.user,
            is_approver=_is_approver(db, auth),
        )
    return ticket_service.serialize_ticket(db, ticket, include_events=True)


@router.patch("/{ticket_id}/status", response_model=TicketOut)
def update_ticket_status(
    ticket_id: uuid.UUID,
    payload: TicketStatusUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    actor = resolve_actor(request, db)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.status", key, body, settings.idempotency_ttl_hours
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    ticket = ticket_service.get_ticket(db, ticket_id)
    ticket_service.ensure_can_update(
        ticket,
        actor=actor,
        is_approver=_is_approver(db, auth),
    )
    ticket = ticket_service.update_status(
        db,
        ticket,
        new_status=payload.status,
        note=payload.note,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = ticket_service.serialize_ticket(db, ticket, include_events=True)
    idempotency.save_result(
        db,
        "tickets.status",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.post("/{ticket_id}/decision", response_model=TicketOut)
def decide_ticket(
    ticket_id: uuid.UUID,
    payload: TicketDecision,
    request: Request,
    _auth: ClientAuth = Depends(require_approver_or_service),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    reviewer = resolve_actor(request, db, payload.reviewer_phone)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.decision", key, body, settings.idempotency_ttl_hours
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    ticket = ticket_service.get_ticket(db, ticket_id)
    ticket = ticket_service.decide(
        db,
        ticket,
        decision=payload.decision,
        comment=payload.comment,
        reviewer=reviewer,
        request_id=getattr(request.state, "request_id", None),
    )
    result = ticket_service.serialize_ticket(db, ticket, include_events=True)
    idempotency.save_result(
        db,
        "tickets.decision",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result
