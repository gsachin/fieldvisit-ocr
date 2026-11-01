from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.api.errors import conflict, forbidden, not_found, validation_error
from app.db.models import (
    ApprovalRule,
    Centre,
    Equipment,
    ServiceType,
    Team,
    TeamMember,
    Ticket,
    TicketEvent,
    User,
)
from app.db.models.enums import ApprovalState, TicketStatus
from app.api_schemas.tickets import TicketCreate
from app.services import audit, notifications
from app.services.pagination import decode_cursor, encode_cursor

_TRANSITIONS: dict[TicketStatus, set[TicketStatus]] = {
    TicketStatus.DRAFT: {TicketStatus.SUBMITTED, TicketStatus.CANCELLED},
    TicketStatus.SUBMITTED: {TicketStatus.IN_PROGRESS, TicketStatus.CANCELLED},
    TicketStatus.APPROVED: {TicketStatus.IN_PROGRESS, TicketStatus.CANCELLED},
    TicketStatus.PENDING_APPROVAL: {TicketStatus.CANCELLED},
    TicketStatus.IN_PROGRESS: {
        TicketStatus.AWAITING_INFORMATION,
        TicketStatus.COMPLETED,
        TicketStatus.CANCELLED,
    },
    TicketStatus.AWAITING_INFORMATION: {
        TicketStatus.PENDING_APPROVAL,
        TicketStatus.CANCELLED,
    },
    TicketStatus.COMPLETED: set(),
    TicketStatus.REJECTED: set(),
    TicketStatus.CANCELLED: set(),
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _ticket_code() -> str:
    return f"TKT-{_now().year}-{uuid.uuid4().hex[:8].upper()}"


def _manager_for(db: Session, user_id: uuid.UUID) -> uuid.UUID | None:
    return db.scalar(
        select(Team.manager_user_id)
        .join(TeamMember, TeamMember.team_id == Team.id)
        .where(TeamMember.user_id == user_id)
        .limit(1)
    )


def _rule_applies(rule: ApprovalRule, service_type: ServiceType) -> bool:
    if rule.service_type_id is not None and rule.service_type_id != service_type.id:
        return False
    condition = rule.condition or {}
    if not condition:
        return True
    if condition.get("always") is True:
        return True
    codes = condition.get("service_types")
    return isinstance(codes, list) and service_type.code in codes


def requires_approval(db: Session, service_type: ServiceType) -> bool:
    if service_type.requires_approval:
        return True
    rules = db.scalars(
        select(ApprovalRule)
        .where(ApprovalRule.active.is_(True))
        .order_by(ApprovalRule.priority)
    ).all()
    return any(_rule_applies(rule, service_type) for rule in rules)


def serialize_ticket(
    db: Session,
    ticket: Ticket,
    *,
    include_events: bool = False,
) -> dict[str, Any]:
    visitor = db.get(User, ticket.visitor_user_id)
    service_type = db.get(ServiceType, ticket.service_type_id)
    centre = db.get(Centre, ticket.centre_id)
    equipment = (
        db.get(Equipment, ticket.equipment_id)
        if ticket.equipment_id is not None
        else None
    )
    equipment_label = None
    if equipment is not None:
        equipment_label = equipment.serial_number or equipment.model_text
    location = None
    if ticket.location_lat is not None and ticket.location_lon is not None:
        location = {
            "latitude": float(ticket.location_lat),
            "longitude": float(ticket.location_lon),
            "accuracy": (
                float(ticket.location_accuracy)
                if ticket.location_accuracy is not None
                else None
            ),
            "shared_at": None,
        }

    events: list[dict[str, Any]] = []
    if include_events:
        rows = db.scalars(
            select(TicketEvent)
            .where(TicketEvent.ticket_id == ticket.id)
            .order_by(TicketEvent.created_at, TicketEvent.id)
        ).all()
        events = [
            {
                "id": row.id,
                "event_type": row.event_type,
                "from_status": row.from_status,
                "to_status": row.to_status,
                "actor_user_id": row.actor_user_id,
                "comment": row.comment,
                "created_at": row.created_at,
            }
            for row in rows
        ]

    return {
        "id": ticket.id,
        "code": ticket.code,
        "centre_id": ticket.centre_id,
        "centre_name": centre.centre_name if centre is not None else None,
        "equipment_id": ticket.equipment_id,
        "equipment_label": equipment_label,
        "visitor_user_id": ticket.visitor_user_id,
        "visitor_name": visitor.name if visitor is not None else None,
        "service_type_id": ticket.service_type_id,
        "service_type_code": (
            service_type.code if service_type is not None else None
        ),
        "service_type_label": (
            service_type.label if service_type is not None else None
        ),
        "status": ticket.status.value,
        "approval_state": ticket.approval_state.value,
        "manager_user_id": ticket.manager_user_id,
        "summary": ticket.summary,
        "location": location,
        "created_at": ticket.created_at,
        "submitted_at": ticket.submitted_at,
        "approved_at": ticket.approved_at,
        "started_at": ticket.started_at,
        "completed_at": ticket.completed_at,
        "cancelled_at": ticket.cancelled_at,
        "events": events,
    }


def get_ticket(db: Session, ticket_id: uuid.UUID) -> Ticket:
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise not_found("Ticket")
    return ticket


def ensure_can_view(ticket: Ticket, *, actor: User, is_approver: bool) -> None:
    if is_approver:
        return
    if ticket.visitor_user_id != actor.id:
        raise forbidden("You can only view your own tickets.")


def ensure_can_update(ticket: Ticket, *, actor: User, is_approver: bool) -> None:
    if is_approver:
        return
    if ticket.visitor_user_id != actor.id:
        raise forbidden("You can only update your own tickets.")


def _add_event(
    db: Session,
    ticket: Ticket,
    *,
    event_type: str,
    actor_id: uuid.UUID | None,
    from_status: TicketStatus | None,
    to_status: TicketStatus | None,
    comment: str | None = None,
    payload: dict[str, Any] | None = None,
) -> TicketEvent:
    event = TicketEvent(
        ticket_id=ticket.id,
        event_type=event_type,
        from_status=from_status.value if from_status is not None else None,
        to_status=to_status.value if to_status is not None else None,
        actor_user_id=actor_id,
        comment=comment,
        payload=payload or {},
    )
    db.add(event)
    return event


def _notify(
    db: Session,
    *,
    user: User | None,
    template_key: str,
    ticket: Ticket,
) -> None:
    if user is None:
        return
    notifications.enqueue(
        db,
        phone=user.phone,
        template_key=template_key,
        payload={
            "ticket_id": str(ticket.id),
            "ticket_code": ticket.code,
            "centre_id": str(ticket.centre_id),
            "status": ticket.status.value,
        },
    )


def create_ticket(
    db: Session,
    payload: TicketCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> Ticket:
    centre = db.get(Centre, payload.centre_id)
    if centre is None:
        raise validation_error(
            "The centre does not exist.",
            fields=[{"field": "centre_id", "message": "Choose an existing centre."}],
        )

    equipment = None
    if payload.equipment_id is not None:
        equipment = db.get(Equipment, payload.equipment_id)
        if equipment is None:
            raise validation_error(
                "The equipment does not exist.",
                fields=[
                    {
                        "field": "equipment_id",
                        "message": "Choose equipment recorded at this centre.",
                    }
                ],
            )
        if equipment.centre_id != centre.id:
            raise validation_error(
                "The equipment belongs to a different centre.",
                fields=[
                    {
                        "field": "equipment_id",
                        "message": "Choose equipment recorded at this centre.",
                    }
                ],
            )

    service_type = db.get(ServiceType, payload.service_type_id)
    if service_type is None or not service_type.active:
        raise validation_error(
            "The service type is not available.",
            fields=[
                {"field": "service_type_id", "message": "Choose an active service type."}
            ],
        )

    needs_approval = requires_approval(db, service_type)
    manager_id = _manager_for(db, actor.id)
    now = _now()
    ticket = Ticket(
        code=_ticket_code(),
        centre_id=centre.id,
        equipment_id=equipment.id if equipment is not None else None,
        visitor_user_id=actor.id,
        service_type_id=service_type.id,
        status=(
            TicketStatus.PENDING_APPROVAL if needs_approval else TicketStatus.APPROVED
        ),
        approval_state=(
            ApprovalState.PENDING if needs_approval else ApprovalState.NOT_REQUIRED
        ),
        manager_user_id=manager_id,
        summary=payload.summary,
        submitted_at=now,
        approved_at=None if needs_approval else now,
    )
    if payload.location is not None:
        ticket.location_lat = Decimal(str(payload.location.latitude))
        ticket.location_lon = Decimal(str(payload.location.longitude))
        if payload.location.accuracy is not None:
            ticket.location_accuracy = Decimal(str(payload.location.accuracy))

    db.add(ticket)
    db.flush()
    _add_event(
        db,
        ticket,
        event_type="ticket.created",
        actor_id=actor.id,
        from_status=None,
        to_status=ticket.status,
        payload={"requires_approval": needs_approval},
    )
    audit.record(
        db,
        entity="ticket",
        entity_id=ticket.id,
        action="ticket.created",
        actor_user_id=actor.id,
        after=serialize_ticket(db, ticket),
        request_id=request_id,
    )
    _notify(
        db,
        user=actor,
        template_key=(
            "ticket_pending_approval" if needs_approval else "ticket_approved"
        ),
        ticket=ticket,
    )
    if needs_approval and manager_id is not None:
        manager = db.get(User, manager_id)
        if manager is not None:
            notifications.enqueue(
                db,
                phone=manager.phone,
                template_key="ticket_approval_required",
                payload={
                    "ticket_id": str(ticket.id),
                    "ticket_code": ticket.code,
                    "centre_id": str(ticket.centre_id),
                    "visitor_name": actor.name,
                },
            )
    db.commit()
    db.refresh(ticket)
    return ticket


def list_tickets(
    db: Session,
    *,
    actor: User | None,
    is_approver: bool,
    status: str | None = None,
    centre_id: uuid.UUID | None = None,
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
    stmt = select(Ticket).order_by(Ticket.created_at.desc(), Ticket.id.desc())
    if actor is not None and not is_approver:
        stmt = stmt.where(Ticket.visitor_user_id == actor.id)
    if status:
        stmt = stmt.where(Ticket.status == status)
    if centre_id is not None:
        stmt = stmt.where(Ticket.centre_id == centre_id)
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                Ticket.created_at < created_at,
                and_(Ticket.created_at == created_at, Ticket.id < row_id),
            )
        )
    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id) if has_more and page else None
    )
    return [serialize_ticket(db, row) for row in page], next_cursor


def update_status(
    db: Session,
    ticket: Ticket,
    *,
    new_status: TicketStatus,
    note: str | None,
    actor: User,
    request_id: str | None = None,
) -> Ticket:
    current = ticket.status
    if new_status == current:
        return ticket
    if current == TicketStatus.PENDING_APPROVAL and new_status != TicketStatus.CANCELLED:
        raise conflict(
            "TICKET_PENDING_APPROVAL",
            "This ticket is waiting for a manager decision.",
            allowed_actions=["decide_ticket"],
        )
    allowed = _TRANSITIONS.get(current, set())
    if new_status not in allowed:
        raise conflict(
            "INVALID_TICKET_TRANSITION",
            f"A ticket cannot move from {current.value} to {new_status.value}.",
            allowed_actions=["view_ticket"],
        )

    before = {"status": current.value}
    now = _now()
    ticket.status = new_status
    if new_status == TicketStatus.IN_PROGRESS and ticket.started_at is None:
        ticket.started_at = now
    if new_status == TicketStatus.COMPLETED:
        ticket.completed_at = now
    if new_status == TicketStatus.CANCELLED:
        ticket.cancelled_at = now
    if new_status == TicketStatus.PENDING_APPROVAL:
        # A ticket returned for correction goes back to the manager before work
        # can start.
        ticket.approval_state = ApprovalState.PENDING
        ticket.approved_at = None

    _add_event(
        db,
        ticket,
        event_type="ticket.status_changed",
        actor_id=actor.id,
        from_status=current,
        to_status=new_status,
        comment=note,
    )
    audit.record(
        db,
        entity="ticket",
        entity_id=ticket.id,
        action="ticket.status_changed",
        actor_user_id=actor.id,
        before=before,
        after={"status": new_status.value},
        request_id=request_id,
    )
    visitor = db.get(User, ticket.visitor_user_id)
    _notify(db, user=visitor, template_key=f"ticket_{new_status.value}", ticket=ticket)
    if new_status == TicketStatus.PENDING_APPROVAL and ticket.manager_user_id is not None:
        manager = db.get(User, ticket.manager_user_id)
        _notify(
            db,
            user=manager,
            template_key="ticket_approval_required",
            ticket=ticket,
        )
    if new_status == TicketStatus.COMPLETED and ticket.manager_user_id is not None:
        manager = db.get(User, ticket.manager_user_id)
        _notify(
            db,
            user=manager,
            template_key="ticket_completed",
            ticket=ticket,
        )
    db.commit()
    db.refresh(ticket)
    return ticket


def decide(
    db: Session,
    ticket: Ticket,
    *,
    decision: str,
    comment: str | None,
    reviewer: User,
    request_id: str | None = None,
) -> Ticket:
    if ticket.status != TicketStatus.PENDING_APPROVAL:
        raise conflict(
            "TICKET_NOT_PENDING_APPROVAL",
            "This ticket is not waiting for approval.",
            allowed_actions=["view_ticket"],
        )

    before = {
        "status": ticket.status.value,
        "approval_state": ticket.approval_state.value,
    }
    now = _now()
    if decision == "approve":
        ticket.status = TicketStatus.APPROVED
        ticket.approval_state = ApprovalState.APPROVED
        ticket.approved_at = now
        template = "ticket_approved"
    elif decision == "reject":
        ticket.status = TicketStatus.REJECTED
        ticket.approval_state = ApprovalState.REJECTED
        template = "ticket_rejected"
    else:
        ticket.status = TicketStatus.AWAITING_INFORMATION
        ticket.approval_state = ApprovalState.RETURNED
        template = "ticket_returned"

    _add_event(
        db,
        ticket,
        event_type=f"ticket.{decision}",
        actor_id=reviewer.id,
        from_status=TicketStatus.PENDING_APPROVAL,
        to_status=ticket.status,
        comment=comment,
    )
    audit.record(
        db,
        entity="ticket",
        entity_id=ticket.id,
        action=f"ticket.{decision}",
        actor_user_id=reviewer.id,
        before=before,
        after={
            "status": ticket.status.value,
            "approval_state": ticket.approval_state.value,
        },
        request_id=request_id,
    )
    visitor = db.get(User, ticket.visitor_user_id)
    _notify(db, user=visitor, template_key=template, ticket=ticket)
    db.commit()
    db.refresh(ticket)
    return ticket
