from __future__ import annotations

import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import RedirectResponse, Response
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import (
    APPROVER_ROLES,
    TICKET_APPROVER_ROLES,
    ClientAuth,
    actor_roles,
    require_actor,
    require_approval_admin,
    require_finance_reader,
    require_inventory,
    require_parts_release,
    require_preparer,
    require_ticket_approver,
)
from app.api.errors import AppError, conflict, forbidden
from app.api_schemas.commercial import (
    ApprovalChainOut,
    ApprovalDecisionOut,
    ApprovalInboxList,
    ApprovalDecisionRequest,
    ApprovalDelegationCreate,
    ApprovalDelegationOut,
    ApprovalRuleCreate,
    ApprovalRuleOut,
    ApprovalRuleUpdate,
    CommercialDeliveryEventList,
    CommercialOutboxReportOut,
    CommercialRegisterList,
    CommercialRegisterSummaryOut,
    FinanceExportOut,
    CommercialReleaseCreate,
    CommercialReleaseOut,
    PartsReleaseList,
    PurchaseOrderApproveRequest,
    PurchaseOrderCreate,
    PurchaseOrderOut,
    PurchaseOrderUpdate,
    QuotationCreate,
    QuotationOut,
    PartsReleaseOut,
    QuotationPdfGenerateRequest,
    QuotationSendOut,
    QuotationSendRequest,
    QuotationStatusRequest,
    QuotationUpdate,
    QuotationVerifyStockRequest,
    ReleaseCreate,
    ReleaseReverseRequest,
)
from app.db.models import Ticket, User
from app.db.models.enums import RoleCode, TicketStatus
from app.db.session import get_db
from app.services import audit
from app.services import commercial as commercial_service
from app.services import identity, tickets as ticket_service

router = APIRouter(tags=["commercial"])

RELEASABLE_STATUSES = {
    TicketStatus.APPROVED,
    TicketStatus.IN_PROGRESS,
    TicketStatus.AWAITING_INFORMATION,
}


def _approval_participant(
    db: Session, actor: User, entity_type: str, entity_id: uuid.UUID
) -> bool:
    """G12/MDA-114/115: approvers may review documents assigned to them.

    Keeps commercial detail reads aligned with configured approval chains
    (including master_data_admin steps) without granting global ticket scope.
    """

    roles = actor_roles(db, actor)
    from datetime import datetime, timezone

    from sqlalchemy import exists, or_, select

    from app.db.models import ApprovalDecision, ApprovalDelegation

    moment = datetime.now(timezone.utc)
    delegation = exists(
        select(ApprovalDelegation.id)
        .where(
            ApprovalDelegation.delegate_user_id == actor.id,
            ApprovalDelegation.approver_role == ApprovalDecision.approver_role,
            ApprovalDelegation.starts_at <= moment,
            ApprovalDelegation.ends_at > moment,
        )
        .correlate(ApprovalDecision)
    )
    eligibility = [delegation, ApprovalDecision.decided_by == actor.id]
    if roles:
        eligibility.append(ApprovalDecision.approver_role.in_(roles))
    row = db.scalar(
        select(ApprovalDecision.id)
        .where(
            ApprovalDecision.entity_type == entity_type,
            ApprovalDecision.entity_id == entity_id,
            or_(*eligibility),
        )
        .limit(1)
    )
    return row is not None


def _ensure_view(
    db: Session,
    actor: User,
    ticket: Ticket,
    *,
    entity_type: str | None = None,
    entity_id: uuid.UUID | None = None,
) -> None:
    roles = actor_roles(db, actor)
    try:
        ticket_service.ensure_can_view(
            ticket,
            actor=actor,
            is_approver=bool(roles & TICKET_APPROVER_ROLES),
            is_admin=RoleCode.SYSTEM_ADMIN.value in roles,
            team_user_ids=identity.team_user_ids_for_manager(db, actor.id),
        )
    except AppError as exc:
        if (
            exc.status_code == 403
            and entity_type is not None
            and entity_id is not None
            and _approval_participant(db, actor, entity_type, entity_id)
        ):
            return
        raise


def _ensure_update(db: Session, actor: User, ticket: Ticket) -> None:
    roles = actor_roles(db, actor)
    ticket_service.ensure_can_update(
        ticket,
        actor=actor,
        is_approver=bool(roles & TICKET_APPROVER_ROLES),
        is_admin=RoleCode.SYSTEM_ADMIN.value in roles,
    )


def _replay(db: Session, request: Request, scope: str, body: dict):
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    return idempotency.get_replay(
        db, scope, key, body, settings.idempotency_ttl_hours, request=request
    ), key


def _save_replay(db: Session, request: Request, scope: str, key: str, body: dict, status: int, result) -> None:
    settings = request.app.state.settings
    idempotency.save_result(
        db, scope, key, body, status, result, settings.idempotency_ttl_hours
    )
    db.commit()


@router.post(
    "/tickets/{ticket_id}/commercial-release",
    response_model=CommercialReleaseOut,
    status_code=201,
)
def record_commercial_release(
    ticket_id: uuid.UUID,
    payload: CommercialReleaseCreate,
    request: Request,
    auth: ClientAuth = Depends(require_ticket_approver),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    reviewer = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    if ticket.status not in RELEASABLE_STATUSES:
        raise conflict(
            "TICKET_NOT_RELEASABLE",
            "A commercial release requires an approved or in-progress ticket.",
            allowed_actions=["view_ticket"],
        )

    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.commercial_release", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    release = commercial_service.create_release(
        db,
        ticket,
        payload,
        reviewer=reviewer,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_release(release)
    idempotency.save_result(
        db,
        "tickets.commercial_release",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


# --- MOD-04 Slice A: quotations -------------------------------------------


@router.post("/quotations", response_model=QuotationOut, status_code=201)
def create_quotation(
    payload: QuotationCreate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, payload.ticket_id)
    _ensure_update(db, actor, ticket)
    body = payload.model_dump(mode="json")
    replay, key = _replay(db, request, "quotations.create", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.create_quotation(
        db, ticket, payload, actor=actor, settings=settings,
        actor_roles=actor_roles(db, actor),
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.create", key, body, 201, result)
    return result


@router.get("/quotations/{quotation_id}", response_model=QuotationOut)
def get_quotation(
    quotation_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    assert auth.user is not None
    actor = auth.user
    _ensure_view(db, actor, ticket, entity_type="quotation", entity_id=row.id)
    if commercial_service._refresh_expiry(
        db, row, actor=actor, request_id=getattr(request.state, "request_id", None)
    ):
        db.commit()
        db.refresh(row)
    return commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))


@router.patch("/quotations/{quotation_id}", response_model=QuotationOut)
def update_quotation(
    quotation_id: uuid.UUID,
    payload: QuotationUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    _ensure_update(db, actor, ticket)
    body = payload.model_dump(mode="json")
    replay, key = _replay(db, request, "quotations.update", {"id": str(quotation_id), **body})
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.update_quotation(
        db, row, payload, actor=actor, settings=settings,
        actor_roles=actor_roles(db, actor),
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.update", key, {"id": str(quotation_id), **body}, 200, result)
    return result


@router.post(
    "/quotations/{quotation_id}/issue",
    response_model=QuotationOut,
    summary="Submit for approval",
    description=(
        "T14/Q3: narrows to submit-for-approval only. The quotation enters "
        "the approval chain (draft -> pending_approval); there is no "
        "auto-issue. Formal issuance happens at send-for-acceptance after "
        "Accounts approval and inventory stock verification."
    ),
)
def issue_quotation(
    quotation_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_preparer),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"id": str(quotation_id)}
    replay, key = _replay(db, request, "quotations.issue", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.issue_quotation(
        db, row, actor=actor, settings=settings,
        request_id=getattr(request.state, "request_id", None),
    )
    # T14: no PDF here any more. The document is formally issued (and the
    # PDF generated) by send-for-acceptance once both gates have passed.
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.issue", key, body, 200, result)
    return result


@router.post("/quotations/{quotation_id}/verify-stock", response_model=QuotationOut)
def verify_quotation_stock(
    quotation_id: uuid.UUID,
    payload: QuotationVerifyStockRequest,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    """T14/D3 + §6: point-in-time stock verification (approve or return).

    Reads current approved on-hand for each material line and records the
    requested/available/shortage snapshot. Verification never reserves,
    holds or writes inventory ledger rows (BR-14). Role-gated only: stock
    verification is a global inventory authority, not a ticket-scope action.
    """
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    body = {"id": str(quotation_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "quotations.verify_stock", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.verify_stock(
        db, row, actor=actor, decision=payload.decision, reason=payload.reason,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.verify_stock", key, body, 200, result)
    return result


@router.post(
    "/quotations/{quotation_id}/send-for-acceptance",
    response_model=QuotationOut,
)
def send_quotation_for_acceptance(
    quotation_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_preparer),
    db: Session = Depends(get_db),
):
    """T14/§3 row 6: formal issuance of an inventory-verified quotation.

    Allocates the quotation number (first revision only; revisions inherit
    it), stamps issued_at, emits the outbox event and generates the PDF.
    """
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"id": str(quotation_id)}
    replay, key = _replay(db, request, "quotations.send_for_acceptance", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.send_for_acceptance(
        db, row, actor=actor, settings=settings,
        request_id=getattr(request.state, "request_id", None),
    )
    row = commercial_service.try_generate_quotation_pdf(
        db, row, settings=settings, actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.send_for_acceptance", key, body, 200, result)
    return result


@router.post("/quotations/{quotation_id}/accept", response_model=QuotationOut)
def accept_quotation(
    quotation_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"id": str(quotation_id)}
    replay, key = _replay(db, request, "quotations.accept", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.accept_quotation(
        db, row, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.accept", key, body, 200, result)
    return result


@router.post("/quotations/{quotation_id}/reject", response_model=QuotationOut)
def reject_quotation(
    quotation_id: uuid.UUID,
    payload: QuotationStatusRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"id": str(quotation_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "quotations.reject", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.reject_quotation(
        db, row, actor=actor, reason=payload.reason,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.reject", key, body, 200, result)
    return result


@router.post("/quotations/{quotation_id}/amend", response_model=QuotationOut, status_code=201)
def amend_quotation(
    quotation_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"id": str(quotation_id)}
    replay, key = _replay(db, request, "quotations.amend", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.amend_quotation(
        db, row, actor=actor, settings=settings,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.amend", key, body, 201, result)
    return result


# --- MOD-04 Slice A: purchase orders --------------------------------------


@router.post("/purchase-orders", response_model=PurchaseOrderOut, status_code=201)
def create_purchase_order(
    payload: PurchaseOrderCreate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    quotation = commercial_service.get_quotation(db, payload.quotation_id)
    ticket = ticket_service.get_ticket(db, quotation.ticket_id)
    _ensure_update(db, actor, ticket)
    body = payload.model_dump(mode="json")
    replay, key = _replay(db, request, "purchase_orders.create", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.create_purchase_order(
        db, payload, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    result = commercial_service.serialize_purchase_order(row, quotation, db)
    _save_replay(db, request, "purchase_orders.create", key, body, 201, result)
    return result


@router.get("/purchase-orders/{po_id}", response_model=PurchaseOrderOut)
def get_purchase_order(
    po_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    row = commercial_service.get_purchase_order(db, po_id)
    quotation = commercial_service.get_quotation(db, row.quotation_id)
    ticket = ticket_service.get_ticket(db, quotation.ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket, entity_type="purchase_order", entity_id=row.id)
    return commercial_service.serialize_purchase_order(row, quotation, db)


@router.patch("/purchase-orders/{po_id}", response_model=PurchaseOrderOut)
def update_purchase_order(
    po_id: uuid.UUID,
    payload: PurchaseOrderUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_purchase_order(db, po_id)
    quotation = commercial_service.get_quotation(db, row.quotation_id)
    ticket = ticket_service.get_ticket(db, quotation.ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"id": str(po_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "purchase_orders.update", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.update_purchase_order(
        db, row, payload, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    result = commercial_service.serialize_purchase_order(row, quotation, db)
    _save_replay(db, request, "purchase_orders.update", key, body, 200, result)
    return result


@router.post("/purchase-orders/{po_id}/approve", response_model=PurchaseOrderOut)
def approve_purchase_order(
    po_id: uuid.UUID,
    payload: PurchaseOrderApproveRequest,
    request: Request,
    auth: ClientAuth = Depends(require_ticket_approver),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_purchase_order(db, po_id)
    body = {"id": str(po_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "purchase_orders.approve", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.approve_purchase_order(
        db, row, actor=actor, settings=settings,
        exception_reason=payload.exception_reason,
        request_id=getattr(request.state, "request_id", None),
    )
    quotation = commercial_service.get_quotation(db, row.quotation_id)
    result = commercial_service.serialize_purchase_order(row, quotation, db)
    _save_replay(db, request, "purchase_orders.approve", key, body, 200, result)
    return result


# --- MOD-04 Slice A: parts releases ---------------------------------------


@router.post("/releases", response_model=PartsReleaseList, status_code=201)
def create_releases(
    payload: ReleaseCreate,
    request: Request,
    auth: ClientAuth = Depends(require_parts_release),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    body = payload.model_dump(mode="json")
    replay, key = _replay(db, request, "releases.create", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    rows = commercial_service.create_parts_releases(
        db, payload, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    result = {"items": [commercial_service.serialize_parts_release(r) for r in rows]}
    _save_replay(db, request, "releases.create", key, body, 201, result)
    return result


# --- MOD-04 Slice B: PDF, delivery, register -------------------------------


@router.post("/quotations/{quotation_id}/pdf", response_model=QuotationOut)
def generate_quotation_pdf(
    quotation_id: uuid.UUID,
    payload: QuotationPdfGenerateRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"id": str(quotation_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "quotations.pdf_generate", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.generate_quotation_pdf(
        db, row, settings=settings, actor=actor, force=payload.force,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_quotation(row, db, roles=actor_roles(db, actor))
    _save_replay(db, request, "quotations.pdf_generate", key, body, 200, result)
    return result


@router.get("/quotations/{quotation_id}/pdf")
def download_quotation_pdf(
    quotation_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket, entity_type="quotation", entity_id=row.id)
    target = commercial_service.pdf_download(db, row, settings)
    if target[0] == "redirect":
        return RedirectResponse(url=target[1], status_code=307)
    _, content, filename = target
    return Response(
        content=content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/quotations/{quotation_id}/send", response_model=QuotationSendOut)
def send_quotation(
    quotation_id: uuid.UUID,
    payload: QuotationSendRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"id": str(quotation_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "quotations.send", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    event, download_url, expires_at = commercial_service.send_quotation(
        db, row, channel=payload.channel, actor=actor, settings=settings,
        request_id=getattr(request.state, "request_id", None),
    )
    result = {
        "delivery": commercial_service.serialize_delivery_event(event),
        "download_url": download_url,
        "expires_at": expires_at,
    }
    _save_replay(db, request, "quotations.send", key, body, 200, result)
    return result


@router.get("/quotations/{quotation_id}/deliveries", response_model=CommercialDeliveryEventList)
def list_quotation_deliveries(
    quotation_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket, entity_type="quotation", entity_id=row.id)
    rows = commercial_service.list_deliveries(db, quotation_id)
    return {"items": [commercial_service.serialize_delivery_event(r) for r in rows]}


_QUOTATION_STATUSES = {
    "draft",
    "pending_approval",
    # T14: post-approval gates before formal issuance.
    "commercial_approved",
    "inventory_verified",
    "issued",
    "accepted",
    "rejected",
    "expired",
}
_PO_STATUSES = {"draft", "pending_approval", "approved", "rejected", "none"}


def _validate_register_filters(status: str | None, po_status: str | None) -> None:
    if status is not None and status not in _QUOTATION_STATUSES:
        raise AppError(
            422, "VALIDATION_FAILED", "Unknown quotation status filter.",
            title="Validation failed",
            fields=[{"field": "status", "message": "Use a known quotation status."}],
        )
    if po_status is not None and po_status not in _PO_STATUSES:
        raise AppError(
            422, "VALIDATION_FAILED", "Unknown purchase order status filter.",
            title="Validation failed",
            fields=[{"field": "po_status", "message": "Use a known PO status."}],
        )


def _register_scope(db: Session, auth: ClientAuth):
    assert auth.user is not None
    actor = auth.user
    roles = actor_roles(db, actor)
    return (
        actor,
        roles,
        bool(roles & TICKET_APPROVER_ROLES),
        RoleCode.SYSTEM_ADMIN.value in roles,
        identity.team_user_ids_for_manager(db, actor.id),
    )


@router.get("/commercial/register", response_model=CommercialRegisterList)
def commercial_register(
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    ticket_id: uuid.UUID | None = Query(default=None),
    centre_id: uuid.UUID | None = Query(default=None),
    engineer_id: uuid.UUID | None = Query(default=None),
    crm_id: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=200),
    status: str | None = Query(default=None),
    po_status: str | None = Query(default=None),
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    min_value: int | None = Query(default=None, ge=0),
    max_value: int | None = Query(default=None, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    cursor: str | None = Query(default=None),
):
    _validate_register_filters(status, po_status)
    actor, roles, is_approver, is_admin, team_ids = _register_scope(db, auth)
    commercial_service.expire_due_quotations(
        db, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    items, next_cursor = commercial_service.list_commercial_register(
        db,
        actor=actor,
        roles=roles,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_ids,
        ticket_id=ticket_id,
        centre_id=centre_id,
        engineer_id=engineer_id,
        crm_id=crm_id,
        q=q,
        status=status,
        po_status=po_status,
        from_date=from_date,
        to_date=to_date,
        min_value=min_value,
        max_value=max_value,
        limit=limit,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get(
    "/commercial/register/summary",
    response_model=CommercialRegisterSummaryOut,
)
def commercial_register_summary(
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    ticket_id: uuid.UUID | None = Query(default=None),
    centre_id: uuid.UUID | None = Query(default=None),
    engineer_id: uuid.UUID | None = Query(default=None),
    crm_id: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=200),
    status: str | None = Query(default=None),
    po_status: str | None = Query(default=None),
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    min_value: int | None = Query(default=None, ge=0),
    max_value: int | None = Query(default=None, ge=0),
):
    """G12/MDA-121: KPI/ageing summary over the same scoped register filters."""

    _validate_register_filters(status, po_status)
    actor, roles, is_approver, is_admin, team_ids = _register_scope(db, auth)
    commercial_service.expire_due_quotations(
        db, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    return commercial_service.summarize_commercial_register(
        db,
        actor=actor,
        roles=roles,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_ids,
        ticket_id=ticket_id,
        centre_id=centre_id,
        engineer_id=engineer_id,
        crm_id=crm_id,
        q=q,
        status=status,
        po_status=po_status,
        from_date=from_date,
        to_date=to_date,
        min_value=min_value,
        max_value=max_value,
    )


# --- MOD-07 Phase 0: finance handoff export + outbox report ----------------


@router.get("/commercial/finance-export", response_model=FinanceExportOut)
def finance_export(
    request: Request,
    auth: ClientAuth = Depends(require_finance_reader),
    db: Session = Depends(get_db),
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    export_format: str = Query(default="json", alias="format"),
    preview: bool = Query(default=False),
):
    if export_format not in {"json", "csv"}:
        raise AppError(
            422, "VALIDATION_FAILED", "Unknown export format.",
            title="Validation failed",
            fields=[{"field": "format", "message": "Use json or csv."}],
        )
    if from_date is not None and to_date is not None and from_date > to_date:
        raise AppError(
            422, "VALIDATION_FAILED", "The export window is inverted.",
            title="Validation failed",
            fields=[{"field": "from", "message": "from must be on or before to."}],
        )
    assert auth.user is not None
    actor = auth.user
    export = commercial_service.build_finance_export(
        db, from_date=from_date, to_date=to_date
    )
    audit.record(
        db,
        entity="commercial_finance_export",
        entity_id=actor.id if actor is not None else uuid.UUID(int=0),
        action="finance_export_previewed" if preview else "finance_exported",
        actor_user_id=actor.id if actor is not None else None,
        after={
            "format": export_format,
            "preview": preview,
            "from": from_date.isoformat() if from_date else None,
            "to": to_date.isoformat() if to_date else None,
            "counts": export["counts"],
        },
        request_id=getattr(request.state, "request_id", None),
    )
    db.commit()
    if export_format == "csv":
        content = commercial_service.build_finance_export_csv(export)
        filename = (
            f"finance-export-{from_date or 'start'}-{to_date or 'end'}.csv"
        )
        return Response(
            content=content,
            media_type="text/csv",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )
    return export


@router.get("/commercial/outbox-report", response_model=CommercialOutboxReportOut)
def commercial_outbox_report(
    request: Request,
    _auth: ClientAuth = Depends(require_finance_reader),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    return commercial_service.commercial_outbox_report(db, settings=settings)


# --- MOD-04 Slice C: configurable approvals, release reversal --------------


def _actor_roles(db: Session, actor) -> set[str]:
    return set(identity.role_codes(db, actor.id))


@router.get("/commercial/approval-inbox", response_model=ApprovalInboxList)
def list_approval_inbox(
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=200),
    cursor: str | None = Query(default=None),
):
    """Sequence-ready approval steps the caller can decide now.

    Mirrors the register's actor scoping: only steps for the resolved
    actor's roles/delegations are returned, never their own documents.
    """
    assert auth.user is not None
    actor = auth.user
    caller_roles = actor_roles(db, actor)
    items, next_cursor, actionable_count, recently_decided = (
        commercial_service.list_approval_inbox(
            db, actor=actor, actor_roles=caller_roles, limit=limit, cursor=cursor
        )
    )
    return {
        "items": items,
        "next_cursor": next_cursor,
        "actionable_count": actionable_count,
        "recently_decided": recently_decided,
    }


@router.get("/approval-rules", response_model=list[ApprovalRuleOut])
def list_approval_rules(
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    scope: str | None = Query(default=None),
    active_only: bool = Query(default=False),
):
    rows = commercial_service.list_approval_rules(db, scope=scope, active_only=active_only)
    return [commercial_service.serialize_approval_rule(r) for r in rows]


@router.post("/approval-rules", response_model=ApprovalRuleOut, status_code=201)
def create_approval_rule(
    payload: ApprovalRuleCreate,
    request: Request,
    auth: ClientAuth = Depends(require_approval_admin),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    body = payload.model_dump(mode="json")
    replay, key = _replay(db, request, "approval_rules.create", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.create_approval_rule(
        db, payload, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    result = commercial_service.serialize_approval_rule(row)
    _save_replay(db, request, "approval_rules.create", key, body, 201, result)
    return result


@router.patch("/approval-rules/{rule_id}", response_model=ApprovalRuleOut)
def update_approval_rule(
    rule_id: uuid.UUID,
    payload: ApprovalRuleUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_approval_admin),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    body = {"id": str(rule_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "approval_rules.update", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.update_approval_rule(
        db, rule_id, payload, actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_approval_rule(row)
    _save_replay(db, request, "approval_rules.update", key, body, 200, result)
    return result


@router.post("/approval-delegations", response_model=ApprovalDelegationOut, status_code=201)
def create_approval_delegation(
    payload: ApprovalDelegationCreate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    body = payload.model_dump(mode="json")
    replay, key = _replay(db, request, "approval_delegations.create", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.create_delegation(
        db,
        actor=actor,
        delegate_user_id=payload.delegate_user_id,
        approver_role=payload.approver_role,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        actor_roles=_actor_roles(db, actor),
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_delegation(row)
    _save_replay(db, request, "approval_delegations.create", key, body, 201, result)
    return result


@router.get("/approval-delegations", response_model=list[ApprovalDelegationOut])
def list_approval_delegations(
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    rows = commercial_service.list_delegations(db, actor)
    return [commercial_service.serialize_delegation(r) for r in rows]


@router.post("/approval-decisions/{decision_id}/decision", response_model=ApprovalDecisionOut)
def decide_approval(
    decision_id: uuid.UUID,
    payload: ApprovalDecisionRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    body = {"id": str(decision_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "approval_decisions.decide", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.decide_approval(
        db, decision_id, actor=actor, actor_roles=_actor_roles(db, actor),
        decision=payload.decision, reason=payload.reason,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_approval_decision(row)
    _save_replay(db, request, "approval_decisions.decide", key, body, 200, result)
    return result


def _chain_response(db: Session, entity_type: str, entity_id: uuid.UUID) -> dict:
    chain = commercial_service.get_approval_chain(db, entity_type, entity_id)
    return {
        "entity_type": chain["entity_type"],
        "entity_id": chain["entity_id"],
        "entity_status": chain["entity_status"],
        "batch": chain["batch"],
        "items": [commercial_service.serialize_approval_decision(r) for r in chain["items"]],
    }


@router.get("/quotations/{quotation_id}/approvals", response_model=ApprovalChainOut)
def get_quotation_approvals(
    quotation_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket, entity_type="quotation", entity_id=row.id)
    return _chain_response(db, "quotation", quotation_id)


@router.get("/purchase-orders/{po_id}/approvals", response_model=ApprovalChainOut)
def get_purchase_order_approvals(
    po_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    row = commercial_service.get_purchase_order(db, po_id)
    quotation = commercial_service.get_quotation(db, row.quotation_id)
    ticket = ticket_service.get_ticket(db, quotation.ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket, entity_type="purchase_order", entity_id=row.id)
    return _chain_response(db, "purchase_order", po_id)


@router.get("/quotations/{quotation_id}/releases", response_model=PartsReleaseList)
def list_quotation_releases(
    quotation_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """G12/MDA-119: parts releases linked to a quotation for detail view."""

    row = commercial_service.get_quotation(db, quotation_id)
    ticket = ticket_service.get_ticket(db, row.ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket, entity_type="quotation", entity_id=row.id)
    rows = commercial_service.list_parts_releases(db, quotation_id)
    return {"items": [commercial_service.serialize_parts_release(r) for r in rows]}


@router.post("/releases/{release_id}/reverse", response_model=PartsReleaseOut)
def reverse_release(
    release_id: uuid.UUID,
    payload: ReleaseReverseRequest,
    request: Request,
    auth: ClientAuth = Depends(require_parts_release),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    body = {"id": str(release_id), **payload.model_dump(mode="json")}
    replay, key = _replay(db, request, "releases.reverse", body)
    if replay is not None:
        return idempotency.replay_response(replay)
    row = commercial_service.reverse_parts_release(
        db, release_id, actor=actor, reason=payload.reason,
        request_id=getattr(request.state, "request_id", None),
    )
    result = commercial_service.serialize_parts_release(row)
    _save_replay(db, request, "releases.reverse", key, body, 200, result)
    return result
