from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, forbidden, not_found, validation_error
from app.db.models import (
    ApprovalRule,
    Attachment,
    Centre,
    Equipment,
    InventoryTransaction,
    ServiceReport,
    ServiceType,
    Team,
    TeamMember,
    Ticket,
    TicketEvent,
    User,
    VerificationCode,
)
from app.db.models.enums import (
    ApprovalState,
    AttachmentKind,
    InventoryTxnStatus,
    RoleCode,
    TicketStatus,
)
from app.api_schemas.tickets import TicketCompleteRequest, TicketFeedbackRequest, TicketCreate
from app.services import audit, centres, identity, notifications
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
    # Slice C: legacy ticket/material evaluation must ignore
    # quotation/purchase_order workflow rules (their empty conditions would
    # otherwise match every service type).
    if rule.scope != "ticket":
        return False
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


def required_approver_roles(
    db: Session, service_type_id: uuid.UUID
) -> set[str]:
    """Approver roles from the applicable active rules, with a safe default."""

    service_type = db.get(ServiceType, service_type_id)
    if service_type is None:
        return {RoleCode.REPORTING_MANAGER.value}
    rules = db.scalars(
        select(ApprovalRule)
        .where(ApprovalRule.active.is_(True))
        .order_by(ApprovalRule.priority)
    ).all()
    roles = {
        rule.approver_role
        for rule in rules
        if rule.approver_role and _rule_applies(rule, service_type)
    }
    return roles or {RoleCode.REPORTING_MANAGER.value}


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
            "shared_at": ticket.location_shared_at,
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
        "completion_notes": ticket.completion_notes,
        "feedback_rating": ticket.feedback_rating,
        "feedback_text": ticket.feedback_text,
        "verification_status": _verification_status(db, ticket),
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


def ensure_can_view(
    ticket: Ticket,
    *,
    actor: User,
    is_approver: bool,
    is_admin: bool = False,
    team_user_ids: set[uuid.UUID] | None = None,
) -> None:
    if is_admin:
        return
    if ticket.visitor_user_id == actor.id:
        return
    if is_approver:
        if ticket.manager_user_id == actor.id:
            return
        if team_user_ids and ticket.visitor_user_id in team_user_ids:
            return
    raise forbidden("You can only view your own or your team's tickets.")


def ensure_can_update(
    ticket: Ticket,
    *,
    actor: User,
    is_approver: bool,
    is_admin: bool = False,
) -> None:
    if is_admin or ticket.visitor_user_id == actor.id:
        return
    if is_approver and ticket.manager_user_id == actor.id:
        return
    raise forbidden("You can only update your own tickets or tickets assigned to you.")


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


def _customer_contact_phone(db: Session, ticket: Ticket) -> str | None:
    """First reachable customer phone from the ticket's centre, normalized.

    Delegates to the shared resolver in centres (D-04 Phase 0); kept as a
    local name because the feedback flow below is written against it.
    """
    return centres.resolve_customer_contact_phone(db, ticket.centre_id)


def _verification_status(db: Session, ticket: Ticket) -> str:
    row = db.get(VerificationCode, ticket.id)
    if row is None:
        return "not_issued"
    if row.verified_at is not None:
        return "verified"
    if row.result == "locked":
        return "locked"
    if row.expires_at is not None:
        expires = row.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if expires <= _now():
            return "expired"
    return row.result or "pending"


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
        ticket.location_shared_at = payload.location.shared_at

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
    is_admin: bool = False,
    team_user_ids: set[uuid.UUID] | None = None,
    status: str | None = None,
    centre_id: uuid.UUID | None = None,
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
    stmt = select(Ticket).order_by(Ticket.created_at.desc(), Ticket.id.desc())
    if actor is not None and not is_admin:
        conditions = [Ticket.visitor_user_id == actor.id]
        if is_approver:
            conditions.append(Ticket.manager_user_id == actor.id)
            if team_user_ids:
                conditions.append(Ticket.visitor_user_id.in_(team_user_ids))
        stmt = stmt.where(or_(*conditions))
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
    if new_status == TicketStatus.COMPLETED:
        raise conflict(
            "COMPLETION_ENDPOINT_REQUIRED",
            "Use the completion endpoint so notes, evidence, material approvals and the owner code are checked.",
            allowed_actions=["complete_ticket"],
        )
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


_COMPLETION_MESSAGES = {
    "completion_notes": "Add completion notes describing the work.",
    "completion_evidence": "Upload at least one completion-evidence photo.",
    "owner_verification": "Get the owner code and verify it.",
    "material_approvals": "Wait for all material transactions to be approved or rejected.",
    "manager_approval": "The ticket still needs manager approval.",
}


def _completion_missing(
    db: Session,
    ticket: Ticket,
    completion_notes: str,
) -> list[str]:
    missing: list[str] = []
    if not completion_notes.strip():
        missing.append("completion_notes")

    evidence_count = db.scalar(
        select(func.count())
        .select_from(Attachment)
        .where(
            Attachment.ticket_id == ticket.id,
            Attachment.kind == AttachmentKind.COMPLETION_EVIDENCE,
        )
    )
    if not evidence_count:
        missing.append("completion_evidence")

    verification = db.get(VerificationCode, ticket.id)
    if verification is None or verification.verified_at is None:
        missing.append("owner_verification")

    pending_materials = db.scalar(
        select(func.count())
        .select_from(InventoryTransaction)
        .where(
            InventoryTransaction.ticket_id == ticket.id,
            InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
        )
    )
    if pending_materials:
        missing.append("material_approvals")

    if ticket.approval_state not in {
        ApprovalState.APPROVED,
        ApprovalState.NOT_REQUIRED,
    }:
        missing.append("manager_approval")

    return missing


def _service_report_number() -> str:
    return f"SR-{_now().year}-{uuid.uuid4().hex[:8].upper()}"


def _ensure_service_report(
    db: Session,
    ticket: Ticket,
    *,
    actor: User,
    request_id: str | None = None,
) -> ServiceReport:
    existing = db.scalar(
        select(ServiceReport).where(ServiceReport.ticket_id == ticket.id)
    )
    if existing is not None:
        return existing

    verification = db.get(VerificationCode, ticket.id)
    centre = db.get(Centre, ticket.centre_id)
    equipment = (
        db.get(Equipment, ticket.equipment_id)
        if ticket.equipment_id is not None
        else None
    )
    materials = db.scalars(
        select(InventoryTransaction)
        .where(InventoryTransaction.ticket_id == ticket.id)
        .order_by(InventoryTransaction.created_at, InventoryTransaction.id)
    ).all()
    signature_name = (
        (centre.owner_name or centre.contact_name or "Customer")
        if centre is not None
        else "Customer"
    )
    snapshot = {
        "ticket_id": str(ticket.id),
        "ticket_code": ticket.code,
        "centre_id": str(ticket.centre_id),
        "centre_name": centre.centre_name if centre is not None else None,
        "equipment_id": str(ticket.equipment_id) if ticket.equipment_id else None,
        "equipment_label": (
            (equipment.serial_number or equipment.model_text)
            if equipment is not None
            else None
        ),
        "service_type": (
            db.get(ServiceType, ticket.service_type_id).code
            if db.get(ServiceType, ticket.service_type_id) is not None
            else None
        ),
        "completion_notes": ticket.completion_notes,
        "completed_at": _now().isoformat(),
        "verification": {
            "status": "verified" if verification and verification.verified_at else "not_verified",
            "verified_at": (
                verification.verified_at.isoformat()
                if verification and verification.verified_at
                else None
            ),
        },
        "materials": [
            {
                "id": str(row.id),
                "material_id": str(row.material_id),
                "transaction_type": row.transaction_type.value,
                "quantity": float(row.quantity),
                "unit": row.unit,
                "status": row.status.value,
                "stock_location": row.stock_location,
            }
            for row in materials
        ],
        "signature": {
            "method": "customer_verification_code",
            "name": signature_name,
            "reference": f"verification:{ticket.id}",
        },
    }
    report = ServiceReport(
        ticket_id=ticket.id,
        report_number=_service_report_number(),
        version=1,
        status="issued",
        snapshot=snapshot,
        customer_signature_name=signature_name,
        customer_signature_ref=f"verification:{ticket.id}",
        generated_by=actor.id,
    )
    db.add(report)
    try:
        db.flush()
    except IntegrityError:
        # Cleanup (ex-#12): a concurrent completion won the report insert.
        # Roll back our uncommitted work and adopt the winner's report.
        db.rollback()
        existing = db.scalar(
            select(ServiceReport).where(ServiceReport.ticket_id == ticket.id)
        )
        if existing is None:
            raise
        return existing
    _add_event(
        db,
        ticket,
        event_type="ticket.report_generated",
        actor_id=actor.id,
        from_status=ticket.status,
        to_status=ticket.status,
        payload={"report_number": report.report_number},
    )
    audit.record(
        db,
        entity="service_report",
        entity_id=report.id,
        action="report.issued",
        actor_user_id=actor.id,
        after={
            "ticket_id": str(ticket.id),
            "report_number": report.report_number,
            "version": report.version,
        },
        request_id=request_id,
    )
    return report


def complete_ticket(
    db: Session,
    ticket: Ticket,
    payload: TicketCompleteRequest,
    *,
    actor: User,
    request_id: str | None = None,
) -> Ticket:
    # Cleanup (ex-#12): serialize concurrent completions on the ticket row.
    # populate_existing forces the FOR UPDATE read even though the route
    # already loaded the ticket into this session's identity map. The loser
    # re-reads COMPLETED below and returns without a second report.
    locked = db.scalar(
        select(Ticket)
        .where(Ticket.id == ticket.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if locked is not None:
        ticket = locked
    if ticket.status == TicketStatus.COMPLETED:
        return ticket
    if ticket.status != TicketStatus.IN_PROGRESS:
        raise conflict(
            "INVALID_TICKET_TRANSITION",
            "Only an in-progress ticket can be completed.",
            allowed_actions=["start_ticket", "view_ticket"],
        )

    missing = _completion_missing(db, ticket, payload.completion_notes)
    if missing:
        detail = " ".join(_COMPLETION_MESSAGES[field] for field in missing)
        raise AppError(
            422,
            "COMPLETION_INCOMPLETE",
            detail,
            title="Visit is not ready to complete",
            fields=[
                {
                    "field": field,
                    "message": _COMPLETION_MESSAGES[field],
                }
                for field in missing
            ],
            allowed_actions=["complete_missing_steps", "view_ticket"],
            missing_fields=missing,
        )

    ticket.completion_notes = payload.completion_notes.strip()
    _ensure_service_report(db, ticket, actor=actor, request_id=request_id)
    # If _ensure adopted a concurrent winner's report it rolled back first,
    # expiring this assignment - re-assert the notes before completing.
    ticket.completion_notes = payload.completion_notes.strip()

    before = {"status": ticket.status.value}
    now = _now()
    ticket.status = TicketStatus.COMPLETED
    ticket.completed_at = now
    _add_event(
        db,
        ticket,
        event_type="ticket.completed",
        actor_id=actor.id,
        from_status=TicketStatus.IN_PROGRESS,
        to_status=TicketStatus.COMPLETED,
        comment=ticket.completion_notes,
        payload={"verified": True},
    )
    audit.record(
        db,
        entity="ticket",
        entity_id=ticket.id,
        action="ticket.completed",
        actor_user_id=actor.id,
        before=before,
        after={
            "status": ticket.status.value,
            "completion_notes": ticket.completion_notes,
            "completed_at": now.isoformat(),
        },
        request_id=request_id,
    )
    visitor = db.get(User, ticket.visitor_user_id)
    _notify(db, user=visitor, template_key="ticket_completed", ticket=ticket)
    if ticket.manager_user_id is not None:
        manager = db.get(User, ticket.manager_user_id)
        _notify(db, user=manager, template_key="ticket_completed", ticket=ticket)
    db.commit()
    db.refresh(ticket)
    return ticket


def add_feedback(
    db: Session,
    ticket: Ticket,
    payload: TicketFeedbackRequest,
    *,
    actor: User,
    request_id: str | None = None,
) -> Ticket:
    if ticket.status != TicketStatus.COMPLETED:
        raise conflict(
            "TICKET_NOT_COMPLETED",
            "Feedback can be recorded only after the visit is completed.",
            allowed_actions=["complete_ticket", "view_ticket"],
        )
    if ticket.feedback_rating is not None:
        raise conflict(
            "FEEDBACK_ALREADY_RECORDED",
            "Feedback has already been recorded for this ticket.",
            allowed_actions=["view_ticket"],
        )

    before = {"feedback_rating": ticket.feedback_rating}
    ticket.feedback_rating = payload.rating
    ticket.feedback_text = (payload.text or "").strip() or None
    _add_event(
        db,
        ticket,
        event_type="ticket.feedback",
        actor_id=actor.id,
        from_status=ticket.status,
        to_status=ticket.status,
        payload={"rating": payload.rating},
    )
    audit.record(
        db,
        entity="ticket",
        entity_id=ticket.id,
        action="ticket.feedback",
        actor_user_id=actor.id,
        before=before,
        after={
            "feedback_rating": payload.rating,
            "feedback_text": ticket.feedback_text,
        },
        request_id=request_id,
    )
    # Defect #15 (BR-22): the thank-you and brochure go only to the customer
    # contact (the centre's first reachable phone), never to the engineer.
    customer_phone = _customer_contact_phone(db, ticket)
    if customer_phone is not None:
        notifications.enqueue(
            db,
            phone=customer_phone,
            template_key="feedback_thanks",
            payload={
                "ticket_id": str(ticket.id),
                "ticket_code": ticket.code,
                "centre_id": str(ticket.centre_id),
                "status": ticket.status.value,
            },
        )
        notifications.enqueue(
            db,
            phone=customer_phone,
            template_key="brochure",
            payload={
                "ticket_id": str(ticket.id),
                "ticket_code": ticket.code,
                "brochure": "Anita service brochure",
            },
        )
    db.commit()
    db.refresh(ticket)
    return ticket
