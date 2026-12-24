from __future__ import annotations

import copy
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
    Material,
    ServiceReport,
    ServiceReportVersion,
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
    InventoryTxnType,
    RoleCode,
    TicketStatus,
)
from app.api_schemas.tickets import (
    ServiceReportAmendRequest,
    TicketCompleteRequest,
    TicketFeedbackRequest,
    TicketCreate,
)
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
        "billing_mode": ticket.billing_mode,
        "manager_user_id": ticket.manager_user_id,
        "summary": ticket.summary,
        "completion_notes": ticket.completion_notes,
        "job_outcome": ticket.job_outcome,
        "job_outcome_reason": ticket.job_outcome_reason,
        "follow_up_date": ticket.follow_up_date,
        "outcome_recorded_at": ticket.outcome_recorded_at,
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


def _customer_contact_phone(
    db: Session, ticket: Ticket, *, require_verified: bool = False
) -> str | None:
    """Customer phone for the ticket's centre (R-03 gating aware)."""
    return centres.resolve_customer_contact_phone(
        db, ticket.centre_id, require_verified=require_verified
    )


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
        billing_mode="customer_billable",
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


def update_billing_mode(
    db: Session,
    ticket: Ticket,
    *,
    billing_mode: str,
    actor: User,
    request_id: str | None = None,
) -> Ticket:
    """MW-02: change ticket billing context with ticket event + audit."""

    from app.db.models.enums import TICKET_BILLING_MODES

    if billing_mode not in TICKET_BILLING_MODES:
        raise validation_error(
            "Unknown billing mode.",
            fields=[
                {
                    "field": "billing_mode",
                    "message": (
                        "Use customer_billable, warranty, contract or internal."
                    ),
                }
            ],
        )
    locked = db.scalar(
        select(Ticket).where(Ticket.id == ticket.id).with_for_update()
    )
    if locked is not None:
        ticket = locked
    previous = ticket.billing_mode or "customer_billable"
    if previous != billing_mode:
        ticket.billing_mode = billing_mode
        _add_event(
            db,
            ticket,
            event_type="ticket.billing_mode_changed",
            actor_id=actor.id,
            from_status=ticket.status,
            to_status=ticket.status,
            payload={"from": previous, "to": billing_mode},
        )
        audit.record(
            db,
            entity="ticket",
            entity_id=ticket.id,
            action="ticket.billing_mode_changed",
            actor_user_id=actor.id,
            before={"billing_mode": previous},
            after={"billing_mode": billing_mode},
            request_id=request_id,
        )
        db.commit()
        db.refresh(ticket)
    return ticket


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
    if decision in {"return", "reject"} and not (comment and comment.strip()):
        if decision == "return":
            detail = "A note is required when returning a ticket for correction."
            field_message = "Explain what needs correction."
        else:
            detail = "A note is required when rejecting a ticket."
            field_message = "Explain why the ticket is rejected."
        raise validation_error(
            detail,
            fields=[{"field": "comment", "message": field_message}],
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
    "replacement_photo": "Upload evidence for each replaced part.",
    "manager_approval": "The ticket still needs manager approval.",
}


def _completion_missing(
    db: Session,
    ticket: Ticket,
    completion_notes: str,
) -> list[str]:
    """Completion gates for a *complete* outcome.

    SERVICE_REPORT is deliberately **not** a gate: ``_ensure_service_report``
    generates the report as part of completion, so checking for it here would
    always fail before the report exists (false positive).
    """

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

    # F-05: a replacement is only evidenced when the approved REPLACED
    # transaction carries an attachment that belongs to this ticket.
    replacement_without_evidence = db.scalar(
        select(func.count())
        .select_from(InventoryTransaction)
        .outerjoin(
            Attachment,
            Attachment.id == InventoryTransaction.evidence_attachment_id,
        )
        .where(
            InventoryTransaction.ticket_id == ticket.id,
            InventoryTransaction.transaction_type == InventoryTxnType.REPLACED,
            InventoryTransaction.status == InventoryTxnStatus.APPROVED,
            or_(
                InventoryTransaction.evidence_attachment_id.is_(None),
                Attachment.id.is_(None),
                Attachment.ticket_id != ticket.id,
            ),
        )
    )
    if replacement_without_evidence:
        missing.append("replacement_photo")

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
    service_type_row = db.get(ServiceType, ticket.service_type_id)
    visitor = db.get(User, ticket.visitor_user_id)
    centre_address: list[str] = []
    if centre is not None and centre.address is not None:
        address = centre.address
        for part in (address.line1, address.line2, address.locality):
            if part:
                centre_address.append(part)
        tail = " ".join(p for p in (address.district, address.state, address.pin) if p)
        if tail:
            centre_address.append(tail)
    enriched_materials = []
    for row in materials:
        material_row = db.get(Material, row.material_id)
        location_code = (
            row.location.code
            if row.location is not None
            else (
                material_row.default_location.code
                if material_row is not None
                and material_row.default_location is not None
                else None
            )
        )
        enriched_materials.append(
            {
                "id": str(row.id),
                "material_id": str(row.material_id),
                "material_code": material_row.code if material_row else None,
                "material_name": material_row.name if material_row else None,
                "transaction_type": row.transaction_type.value,
                "quantity": float(row.quantity),
                "unit": row.unit,
                "status": row.status.value,
                "stock_location": location_code,
            }
        )
    snapshot = {
        "ticket_id": str(ticket.id),
        "ticket_code": ticket.code,
        "centre_id": str(ticket.centre_id),
        "centre_name": centre.centre_name if centre is not None else None,
        "centre_code": centre.centre_code if centre is not None else None,
        "centre_gstin": centre.gstin if centre is not None else None,
        "centre_address": centre_address,
        "equipment_id": str(ticket.equipment_id) if ticket.equipment_id else None,
        "equipment_label": (
            (equipment.serial_number or equipment.model_text)
            if equipment is not None
            else None
        ),
        "equipment_serial_number": equipment.serial_number if equipment else None,
        "equipment_model_text": equipment.model_text if equipment else None,
        "equipment_make": equipment.make if equipment else None,
        "equipment_asset_ref": equipment.asset_ref if equipment else None,
        "equipment_warranty_until": (
            equipment.warranty_until.isoformat() if equipment and equipment.warranty_until else None
        ),
        "service_type": service_type_row.code if service_type_row else None,
        "service_type_label": service_type_row.label if service_type_row else None,
        "checklist": list(service_type_row.checklist or []) if service_type_row else [],
        "problem": ticket.summary,
        "job_status": "complete",
        "started_at": ticket.started_at.isoformat() if ticket.started_at else None,
        "engineer_name": visitor.name if visitor else None,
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
        "materials": enriched_materials,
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
    outcome = getattr(payload, "outcome", "complete") or "complete"
    if ticket.status == TicketStatus.COMPLETED:
        if outcome != "complete":
            raise conflict(
                "JOB_ALREADY_CLOSED",
                "This job is already completed; its outcome can no longer be changed.",
                allowed_actions=["view_ticket"],
            )
        return ticket
    if ticket.status != TicketStatus.IN_PROGRESS:
        raise conflict(
            "INVALID_TICKET_TRANSITION",
            "Only an in-progress ticket can be completed.",
            allowed_actions=["start_ticket", "view_ticket"],
        )

    # F-05: keep the recorded outcome consistent when completing. A completed
    # visit cannot carry a follow-up date, and closing an under-observation
    # follow-up requires an explicit reason (the prior outcome/date stay in
    # the completion event).
    previous_outcome = ticket.job_outcome
    previous_follow_up = ticket.follow_up_date
    if outcome == "complete":
        consistency_errors: list[dict[str, str]] = []
        if getattr(payload, "follow_up_date", None) is not None:
            consistency_errors.append(
                {
                    "field": "follow_up_date",
                    "message": "A completed visit cannot have a follow-up date.",
                }
            )
        if previous_outcome == "under_observation" and not (
            (getattr(payload, "reason", None) or "").strip()
        ):
            consistency_errors.append(
                {
                    "field": "reason",
                    "message": "Explain why the under-observation follow-up is being closed.",
                }
            )
        if consistency_errors:
            raise validation_error(
                "Some outcome fields are inconsistent.", fields=consistency_errors
            )

    if outcome != "complete":
        # US-013: non-complete outcomes keep the ticket open; the completion
        # gate (evidence/verification/report) does not apply.
        reason = (getattr(payload, "reason", None) or "").strip() or None
        errors: list[dict[str, str]] = []
        if outcome in {"parts_awaited", "incomplete"} and not reason:
            errors.append(
                {"field": "reason", "message": "Give the reason for this outcome."}
            )
        if outcome == "under_observation" and getattr(payload, "follow_up_date", None) is None:
            errors.append(
                {
                    "field": "follow_up_date",
                    "message": "Under Observation requires a follow-up date.",
                }
            )
        if errors:
            raise validation_error("Some outcome fields are missing.", fields=errors)
        before = {"job_outcome": ticket.job_outcome}
        now = _now()
        ticket.completion_notes = payload.completion_notes.strip()
        ticket.job_outcome = outcome
        ticket.job_outcome_reason = reason
        ticket.follow_up_date = payload.follow_up_date
        ticket.outcome_recorded_at = now
        ticket.outcome_recorded_by = actor.id
        _add_event(
            db,
            ticket,
            event_type="ticket.outcome_recorded",
            actor_id=actor.id,
            from_status=ticket.status,
            to_status=ticket.status,
            comment=reason,
            payload={
                "outcome": outcome,
                "reason": reason,
                "follow_up_date": payload.follow_up_date.isoformat()
                if payload.follow_up_date
                else None,
            },
        )
        audit.record(
            db,
            entity="ticket",
            entity_id=ticket.id,
            action="ticket.outcome_recorded",
            actor_user_id=actor.id,
            before=before,
            after={
                "job_outcome": outcome,
                "job_outcome_reason": reason,
                "follow_up_date": payload.follow_up_date.isoformat()
                if payload.follow_up_date
                else None,
            },
            request_id=request_id,
        )
        if ticket.manager_user_id is not None:
            manager = db.get(User, ticket.manager_user_id)
            _notify(db, user=manager, template_key="ticket_outcome_recorded", ticket=ticket)
        db.commit()
        db.refresh(ticket)
        return ticket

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
    ticket.job_outcome = "complete"
    ticket.job_outcome_reason = (getattr(payload, "reason", None) or "").strip() or None
    ticket.follow_up_date = None
    ticket.outcome_recorded_at = now
    ticket.outcome_recorded_by = actor.id
    completion_payload: dict[str, Any] = {"verified": True}
    if previous_outcome and previous_outcome != "complete":
        completion_payload["previous_outcome"] = previous_outcome
    if previous_follow_up is not None:
        completion_payload["previous_follow_up_date"] = previous_follow_up.isoformat()
    _add_event(
        db,
        ticket,
        event_type="ticket.completed",
        actor_id=actor.id,
        from_status=TicketStatus.IN_PROGRESS,
        to_status=TicketStatus.COMPLETED,
        comment=ticket.completion_notes,
        payload=completion_payload,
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


def get_service_report(db: Session, ticket_id: uuid.UUID) -> ServiceReport | None:
    return db.scalar(
        select(ServiceReport).where(ServiceReport.ticket_id == ticket_id)
    )


def get_service_report_by_id(db: Session, report_id: uuid.UUID) -> ServiceReport:
    row = db.get(ServiceReport, report_id)
    if row is None:
        raise not_found("Service report")
    return row


def serialize_service_report(row: ServiceReport) -> dict[str, Any]:
    return {
        "id": row.id,
        "report_number": row.report_number,
        "ticket_id": row.ticket_id,
        "version": row.version,
        "status": row.status,
        "pdf_status": row.pdf_status,
        "pdf_template_version": row.pdf_template_version,
        "pdf_generated_at": row.pdf_generated_at,
        "signed_uploaded_at": row.signed_uploaded_at,
        "generated_at": row.generated_at,
        "created_at": row.generated_at,
    }


def _current_snapshot(db: Session, report: ServiceReport) -> dict[str, Any]:
    latest = db.scalar(
        select(ServiceReportVersion)
        .where(ServiceReportVersion.report_id == report.id)
        .order_by(ServiceReportVersion.version.desc())
    )
    if latest is not None:
        return latest.snapshot or {}
    return report.snapshot or {}


def serialize_service_report_version(row: ServiceReportVersion) -> dict[str, Any]:
    return {
        "id": row.id,
        "report_id": row.report_id,
        "version": row.version,
        "amendment_reason": row.amendment_reason,
        "created_by": row.created_by,
        "created_at": row.created_at,
    }


def list_service_report_versions(db: Session, report: ServiceReport) -> list[ServiceReportVersion]:
    return list(
        db.scalars(
            select(ServiceReportVersion)
            .where(ServiceReportVersion.report_id == report.id)
            .order_by(ServiceReportVersion.version)
        ).all()
    )


def _retain_version_pdf(
    report: ServiceReport, version: ServiceReportVersion
) -> bool:
    """Copy the current rendered artifact onto the version it belongs to.

    Returns False when the report has no ready PDF (for example a failed
    render); the amendment still proceeds and the version keeps null fields.
    """
    if (
        report.pdf_status != "ready"
        or not report.pdf_storage_key
        or not report.pdf_sha256
    ):
        return False
    version.pdf_storage_key = report.pdf_storage_key
    version.pdf_sha256 = report.pdf_sha256
    version.pdf_template_version = report.pdf_template_version
    version.pdf_generated_at = report.pdf_generated_at
    return True


def amend_service_report(
    db: Session,
    ticket: Ticket,
    payload: ServiceReportAmendRequest,
    *,
    actor: User,
    request_id: str | None = None,
) -> ServiceReport:
    """Manager amendment (US-013): new version snapshot, same report number.

    The issued snapshot is never rewritten: version 1 is backfilled from
    the report row on first amendment, and the new version deep-copies the
    current snapshot with any corrected completion notes. PDF fields reset
    to pending for regeneration against the new version.

    R-01: before resetting, the current PDF metadata is copied onto the
    version row being superseded, so the artifact the customer received is
    retained per version (content-addressed storage keeps the bytes).
    """
    report = db.scalar(
        select(ServiceReport)
        .where(ServiceReport.ticket_id == ticket.id)
        .with_for_update()
    )
    if report is None:
        raise not_found("Service report")
    versions = list_service_report_versions(db, report)
    retained = False
    if not versions:
        first = ServiceReportVersion(
            report_id=report.id,
            version=1,
            snapshot=copy.deepcopy(report.snapshot or {}),
            amendment_reason=None,
            created_by=report.generated_by,
        )
        db.add(first)
        db.flush()
        retained = _retain_version_pdf(report, first)
        versions = [first]
    else:
        target = next(
            (row for row in versions if row.version == report.version),
            versions[-1],
        )
        retained = _retain_version_pdf(report, target)
    latest = versions[-1]
    new_snapshot = copy.deepcopy(latest.snapshot or {})
    if payload.completion_notes:
        new_snapshot["completion_notes"] = payload.completion_notes.strip()
    new_snapshot["amendment"] = {
        "reason": payload.reason.strip(),
        "amended_by": str(actor.id),
        "amended_at": _now().isoformat(),
    }
    new_version = latest.version + 1
    db.add(
        ServiceReportVersion(
            report_id=report.id,
            version=new_version,
            snapshot=new_snapshot,
            amendment_reason=payload.reason.strip(),
            created_by=actor.id,
        )
    )
    report.version = new_version
    report.pdf_status = "pending"
    report.pdf_storage_key = None
    report.pdf_sha256 = None
    report.pdf_template_version = None
    report.pdf_error_code = None
    report.pdf_generated_at = None
    db.flush()
    audit.record(
        db, entity="service_report", entity_id=report.id, action="report.amended",
        actor_user_id=actor.id,
        after={
            "report_number": report.report_number,
            "version": new_version,
            "reason": payload.reason.strip(),
            "pdf_retained_for_version": new_version - 1 if retained else None,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(report)
    return report


def _build_report_pdf_data(db: Session, report: ServiceReport, settings) -> dict[str, Any]:
    snapshot = _current_snapshot(db, report)
    centre = db.get(Centre, uuid.UUID(snapshot["centre_id"])) if snapshot.get("centre_id") else None
    address_lines = list(snapshot.get("centre_address") or [])
    if not address_lines and centre is not None and centre.address is not None:
        address = centre.address
        for part in (address.line1, address.line2, address.locality):
            if part:
                address_lines.append(part)
        tail = " ".join(p for p in (address.district, address.state, address.pin) if p)
        if tail:
            address_lines.append(tail)
    return {
        "seller": {
            "legal_name": getattr(settings, "company_legal_name", "") or "Anita Medical Systems",
            "address": getattr(settings, "company_address", "") or None,
            "gstin": getattr(settings, "company_gstin", None),
        },
        "report": {
            "number": report.report_number,
            "ticket_code": snapshot.get("ticket_code"),
        },
        "customer": {
            "centre_name": snapshot.get("centre_name") or (centre.centre_name if centre else None),
            "address_lines": address_lines,
            "gstin": snapshot.get("centre_gstin") or (centre.gstin if centre else None),
            "crm_id": snapshot.get("centre_code") or (centre.centre_code if centre else None),
        },
        "equipment": {
            "label": snapshot.get("equipment_label"),
            "serial_number": snapshot.get("equipment_serial_number"),
            "model_text": snapshot.get("equipment_model_text"),
            "make": snapshot.get("equipment_make"),
            "asset_ref": snapshot.get("equipment_asset_ref"),
            "warranty_until": snapshot.get("equipment_warranty_until"),
        },
        "visit": {
            "problem": snapshot.get("problem"),
            "checklist": snapshot.get("checklist") or [],
            "action_notes": snapshot.get("completion_notes"),
            "engineer_name": snapshot.get("engineer_name"),
        },
        "job": {
            "status_label": "Complete",
            "started_at": snapshot.get("started_at"),
            "completed_at": snapshot.get("completed_at"),
        },
        "materials": snapshot.get("materials") or [],
        "verification": snapshot.get("verification") or {},
        "signature": {
            "name": report.customer_signature_name,
            "reference": report.customer_signature_ref,
        },
    }


def _generate_report_pdf_strict(
    db: Session,
    report: ServiceReport,
    *,
    settings,
    actor: User,
    request_id: str | None = None,
    force: bool = False,
) -> ServiceReport:
    if report.pdf_status == "ready" and not force:
        return report
    import hashlib

    from app.integrations.pdf.service_report import (
        TEMPLATE_VERSION,
        render_service_report_pdf,
    )
    from app.integrations.storage.factory import build_storage

    try:
        content = render_service_report_pdf(_build_report_pdf_data(db, report, settings))
        sha256 = hashlib.sha256(content).hexdigest()
        storage_key = build_storage(settings).save(content, sha256, ".pdf")
    except Exception as exc:
        report.pdf_status = "pending"
        report.pdf_error_code = type(exc).__name__[:80]
        db.flush()
        audit.record(
            db, entity="service_report", entity_id=report.id, action="report.pdf_failed",
            actor_user_id=actor.id,
            after={"pdf_status": "pending", "pdf_error_code": report.pdf_error_code},
            request_id=request_id,
        )
        db.commit()
        db.refresh(report)
        raise AppError(
            502, "PDF_FAILED", "Service report PDF generation failed; it can be regenerated.",
            title="PDF generation failed", allowed_actions=["regenerate_pdf"],
        ) from None
    report.pdf_status = "ready"
    report.pdf_storage_key = storage_key
    report.pdf_sha256 = sha256
    report.pdf_template_version = TEMPLATE_VERSION
    report.pdf_error_code = None
    report.pdf_generated_at = _now()
    db.flush()
    audit.record(
        db, entity="service_report", entity_id=report.id, action="report.pdf_generated",
        actor_user_id=actor.id,
        after={
            "pdf_status": "ready",
            "pdf_sha256": sha256,
            "pdf_template_version": TEMPLATE_VERSION,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(report)
    return report


def generate_service_report_pdf(db, report, *, settings, actor, request_id=None, force=False):
    return _generate_report_pdf_strict(
        db, report, settings=settings, actor=actor, request_id=request_id, force=force
    )


def try_generate_service_report_pdf(db, report, *, settings, actor, request_id=None) -> ServiceReport:
    """Best-effort at completion: failure leaves pdf_status=pending and
    never fails the completion itself (US-012 degradation)."""
    try:
        return _generate_report_pdf_strict(
            db, report, settings=settings, actor=actor, request_id=request_id
        )
    except Exception:
        db.rollback()
        db.refresh(report)
        return report


def _stored_file_download(settings, storage_key: str | None, filename: str):
    from app.integrations.storage.factory import build_storage

    if not storage_key:
        raise conflict(
            "PDF_NOT_READY",
            "No file is stored for this service report yet.",
            allowed_actions=["generate_pdf"],
        )
    storage = build_storage(settings)
    expires = int(getattr(settings, "s3_presign_expires_seconds", 300) or 300)
    try:
        return ("redirect", storage.signed_url(storage_key, expires_in=expires))
    except Exception:
        pass
    try:
        return ("stream", storage.read(storage_key), filename)
    except Exception:
        raise AppError(
            502, "PDF_FAILED", "The stored service report file could not be read.",
            title="PDF download failed", allowed_actions=["regenerate_pdf"],
        ) from None


def service_report_pdf_download(db: Session, report: ServiceReport, settings):
    if report.pdf_status != "ready" or not report.pdf_storage_key:
        raise conflict(
            "PDF_NOT_READY",
            "The service report PDF is not ready yet. Generate it first.",
            allowed_actions=["generate_pdf"],
        )
    return _stored_file_download(settings, report.pdf_storage_key, f"{report.report_number}.pdf")


def signed_copy_download(db: Session, report: ServiceReport, settings):
    if not report.signed_storage_key:
        raise not_found("Signed report copy")
    return _stored_file_download(settings, report.signed_storage_key, f"{report.report_number}-signed.pdf")


def store_signed_copy(
    db: Session,
    report: ServiceReport,
    attachment: Attachment,
    *,
    actor: User,
    request_id: str | None = None,
) -> ServiceReport:
    """Link an already-pipelined attachment as the signed customer copy.

    The caller stores the upload through the normal attachment evidence
    pipeline (size cap, AV/CDR, dedupe); this only records the link.
    """
    report.signed_storage_key = attachment.storage_key
    report.signed_sha256 = attachment.sha256
    report.signed_uploaded_by = actor.id
    report.signed_uploaded_at = _now()
    db.flush()
    audit.record(
        db, entity="service_report", entity_id=report.id, action="report.signed_copy_uploaded",
        actor_user_id=actor.id,
        after={"signed_sha256": attachment.sha256, "attachment_id": str(attachment.id)},
        request_id=request_id,
    )
    db.commit()
    db.refresh(report)
    return report


def add_feedback(
    db: Session,
    ticket: Ticket,
    payload: TicketFeedbackRequest,
    *,
    actor: User,
    request_id: str | None = None,
    settings=None,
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
    # R-03: when CONTACT_VERIFICATION_REQUIRED is on, an unverified centre has
    # no customer phone here, so the customer messages are skipped (feedback
    # itself is still recorded).
    require_verified = bool(
        settings is not None
        and getattr(settings, "contact_verification_required", False)
    )
    customer_phone = _customer_contact_phone(
        db, ticket, require_verified=require_verified
    )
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
