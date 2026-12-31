from __future__ import annotations

import hashlib
import uuid

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from fastapi.responses import RedirectResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.uploads import read_upload_limited
from app.api.deps import (
    TICKET_APPROVER_ROLES,
    ClientAuth,
    actor_roles,
    require_actor,
    require_client,
    require_ticket_approver,
    resolve_actor,
)
from app.api.errors import AppError, forbidden, not_found, validation_error
from app.api_schemas.inventory import (
    MaterialEvidenceUpdate,
    MaterialTxnCreate,
    MaterialTxnList,
    MaterialTxnOut,
)
from app.api_schemas.submissions import AttachmentOut
from app.api_schemas.tickets import (
    ServiceReportAmendRequest,
    ServiceReportOut,
    ServiceReportPdfGenerateRequest,
    ServiceReportVersionOut,
    TicketBillingModeUpdate,
    TicketCompleteRequest,
    TicketCreate,
    TicketDecision,
    TicketFeedbackRequest,
    TicketList,
    TicketOut,
    TicketStatusUpdate,
    VerificationIssueResponse,
    VerificationStatusOut,
    VerificationVerifyRequest,
    VerificationVerifyResponse,
)
from app.db.models import Attachment, Ticket, User
from app.db.models.enums import AttachmentKind, RoleCode, TicketStatus
from app.db.session import get_db
from app.services import identity
from app.services import inventory as inventory_service
from app.services import submissions as submission_service
from app.services import tickets as ticket_service
from app.services import verification as verification_service

router = APIRouter(prefix="/tickets", tags=["tickets"])

TICKET_ATTACHMENT_KINDS = {
    AttachmentKind.MATERIAL_SLIP,
    AttachmentKind.COMPLETION_EVIDENCE,
    AttachmentKind.OTHER,
    # CQW/Step 5: field-captured quotation context (D-CQW-04/05). Linked to
    # a quotation at create/update; unlinked files stay in ticket scope.
    AttachmentKind.QUOTATION_NOTE,
}


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _enforce_verification_rate_limits(
    request: Request,
    ticket_id: uuid.UUID,
    actor: User,
) -> None:
    """Apply Control Book §5 limits before a code is checked.

    Order is most-specific first: ticket, actor, then IP. Each limiter is a
    single-process in-memory window; the production design moves these counters
    to Redis or the API gateway.
    """

    checks = (
        (request.app.state.verification_ticket_limiter, f"ticket:{ticket_id}"),
        (request.app.state.verification_actor_limiter, f"actor:{actor.id}"),
        (request.app.state.verification_ip_limiter, f"ip:{_client_ip(request)}"),
    )
    for limiter, key in checks:
        retry_after = limiter.hit(key)
        if retry_after is not None:
            raise AppError(
                429,
                "VERIFICATION_RATE_LIMITED",
                "Too many verification attempts. Try again later.",
                title="Too many attempts",
                allowed_actions=["wait_and_retry"],
                headers={"Retry-After": str(retry_after)},
            )


def _scope(
    db: Session, actor: User
) -> tuple[bool, bool, set[uuid.UUID]]:
    """Return (is_ticket_approver, is_admin, managed_team_user_ids)."""

    roles = actor_roles(db, actor)
    return (
        bool(roles & TICKET_APPROVER_ROLES),
        RoleCode.SYSTEM_ADMIN.value in roles,
        identity.team_user_ids_for_manager(db, actor.id),
    )


def _ensure_view(db: Session, actor: User, ticket: Ticket) -> None:
    is_approver, is_admin, team_user_ids = _scope(db, actor)
    ticket_service.ensure_can_view(
        ticket,
        actor=actor,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_user_ids,
    )


def _ensure_update(db: Session, actor: User, ticket: Ticket) -> None:
    is_approver, is_admin, _ = _scope(db, actor)
    ticket_service.ensure_can_update(
        ticket,
        actor=actor,
        is_approver=is_approver,
        is_admin=is_admin,
    )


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
        db, "tickets.create", key, body, settings.idempotency_ttl_hours, request=request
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
    auth: ClientAuth = Depends(require_actor),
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

    assert auth.user is not None
    is_approver, is_admin, team_user_ids = _scope(db, auth.user)
    items, next_cursor = ticket_service.list_tickets(
        db,
        actor=auth.user,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_user_ids,
        status=status,
        centre_id=centre_id,
        limit=limit,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get("/{ticket_id}", response_model=TicketOut)
def get_ticket(
    ticket_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket)
    return ticket_service.serialize_ticket(db, ticket, include_events=True)


@router.patch("/{ticket_id}/billing-mode", response_model=TicketOut)
def update_ticket_billing_mode(
    ticket_id: uuid.UUID,
    payload: TicketBillingModeUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_ticket_approver),
    db: Session = Depends(get_db),
):
    """MW-02: manager/system-admin edits the ticket billing context (audited)."""

    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "tickets.billing_mode",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    ticket = ticket_service.get_ticket(db, ticket_id)
    ticket = ticket_service.update_billing_mode(
        db,
        ticket,
        billing_mode=payload.billing_mode,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = ticket_service.serialize_ticket(db, ticket, include_events=True)
    idempotency.save_result(
        db,
        "tickets.billing_mode",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.patch("/{ticket_id}/status", response_model=TicketOut)
def update_ticket_status(
    ticket_id: uuid.UUID,
    payload: TicketStatusUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.status", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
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
    _auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    reviewer = resolve_actor(request, db, payload.reviewer_phone)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.decision", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    ticket = ticket_service.get_ticket(db, ticket_id)
    roles = actor_roles(db, reviewer)
    required = ticket_service.required_approver_roles(db, ticket.service_type_id)
    if not (roles & required) and RoleCode.SYSTEM_ADMIN.value not in roles:
        raise forbidden("Your role is not an approver for this ticket type.")
    if (
        ticket.manager_user_id is not None
        and ticket.manager_user_id != reviewer.id
        and RoleCode.SYSTEM_ADMIN.value not in roles
    ):
        raise forbidden("Only the assigned manager can decide this ticket.")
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


@router.get("/{ticket_id}/attachments", response_model=list[AttachmentOut])
def list_ticket_attachments(
    ticket_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket)
    rows = db.scalars(
        select(Attachment)
        .where(Attachment.ticket_id == ticket.id)
        .order_by(Attachment.created_at.desc())
    ).all()
    return [submission_service.serialize_attachment(row) for row in rows]


@router.post("/{ticket_id}/attachments", response_model=AttachmentOut, status_code=201)
async def upload_ticket_attachment(
    ticket_id: uuid.UUID,
    request: Request,
    response: Response,
    kind: AttachmentKind = Form(...),
    file: UploadFile = File(...),
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    if kind not in TICKET_ATTACHMENT_KINDS:
        raise validation_error(
            "That evidence type cannot be attached to a ticket.",
            fields=[
                {
                    "field": "kind",
                    "message": "Use material_slip, completion_evidence or other.",
                }
            ],
        )

    content = await read_upload_limited(file, settings.ocr_max_bytes)
    sha = hashlib.sha256(content).hexdigest()
    key = idempotency.idempotency_key(request)
    body = {"ticket_id": str(ticket_id), "kind": kind.value, "sha256": sha}
    replay = idempotency.get_replay(
        db, "tickets.attachments", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    attachment, duplicate = submission_service.add_attachment(
        db,
        None,
        ticket=ticket,
        kind=kind,
        content=content,
        filename=file.filename,
        mime=file.content_type or "application/octet-stream",
        storage=request.app.state.storage,
        evidence_pipeline=request.app.state.evidence_pipeline,
        max_bytes=settings.ocr_max_bytes,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = submission_service.serialize_attachment(attachment)
    status_code = 200 if duplicate else 201
    # CQW-02 §6.4: a sha256 dedupe within the ticket returns 200 (not the
    # route's default 201) so the client can tell a fresh upload from a dupe.
    response.status_code = status_code
    idempotency.save_result(
        db,
        "tickets.attachments",
        key,
        body,
        status_code,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/{ticket_id}/materials", response_model=MaterialTxnList)
def list_ticket_materials(
    ticket_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket)
    return {
        "items": inventory_service.list_ticket_materials(
            db,
            ticket.id,
            include_cost=inventory_service.pricing_visibility(
                db, auth.user
            ).cost_visible,
        )
    }


@router.post("/{ticket_id}/materials", response_model=MaterialTxnOut, status_code=201)
def add_ticket_material(
    ticket_id: uuid.UUID,
    payload: MaterialTxnCreate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.materials", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.create_ticket_material(
        db,
        ticket,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transaction(
        db,
        row,
        include_cost=inventory_service.pricing_visibility(db, actor).cost_visible,
    )
    idempotency.save_result(
        db,
        "tickets.materials",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.post(
    "/{ticket_id}/materials/{transaction_id}/evidence",
    response_model=MaterialTxnOut,
)
def attach_ticket_material_evidence(
    ticket_id: uuid.UUID,
    transaction_id: uuid.UUID,
    payload: MaterialEvidenceUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """Attach or replace a material-slip / replacement photo on a movement.

    Recovery path for a ticket movement saved or approved without evidence
    (for example a REPLACED part blocking completion). The ticket owner, the
    assigned manager or a system admin may call it while the ticket is open.
    """
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    key = idempotency.idempotency_key(request)
    body = {
        "ticket_id": str(ticket_id),
        "transaction_id": str(transaction_id),
        "evidence_attachment_id": str(payload.evidence_attachment_id),
    }
    replay = idempotency.get_replay(
        db,
        "tickets.material_evidence",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.get_transaction(db, transaction_id)
    row = inventory_service.attach_ticket_material_evidence(
        db,
        ticket,
        row,
        evidence_attachment_id=payload.evidence_attachment_id,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transaction(
        db,
        row,
        include_cost=inventory_service.pricing_visibility(db, actor).cost_visible,
    )
    idempotency.save_result(
        db,
        "tickets.material_evidence",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/{ticket_id}/verification", response_model=VerificationStatusOut)
def get_ticket_verification(
    ticket_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket)
    return verification_service.status_for(db, ticket)


@router.post("/{ticket_id}/verification", response_model=VerificationIssueResponse)
def issue_ticket_verification(
    ticket_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    override_reason: str | None = Query(default=None, max_length=500),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    roles = actor_roles(db, actor)
    if override_reason is not None:
        if not (roles & TICKET_APPROVER_ROLES):
            raise forbidden(
                "Only a manager or the service desk can override an unverified contact."
            )
    if settings.verification_issue_requires_manager:
        if not (roles & TICKET_APPROVER_ROLES):
            raise forbidden("Only a manager or the service desk can issue the code.")
        if (
            ticket.manager_user_id is not None
            and ticket.manager_user_id != actor.id
            and RoleCode.SYSTEM_ADMIN.value not in roles
        ):
            raise forbidden("Only the assigned manager can issue this ticket's code.")
    row, code = verification_service.issue(
        db,
        ticket,
        actor=actor,
        settings=settings,
        request_id=getattr(request.state, "request_id", None),
        allow_unverified=override_reason is not None,
        override_reason=override_reason,
    )
    return {
        "ticket_id": ticket.id,
        "code": code if settings.verification_expose_code else None,
        "expires_at": row.expires_at,
        "max_attempts": row.max_attempts,
        "delivery": (
            "show_to_owner"
            if settings.verification_expose_code
            else "customer_sms"
        ),
        "delivery_status": row.delivery_status or "not_applicable",
        "masked_recipient": row.masked_recipient,
    }


@router.post("/{ticket_id}/verify-code", response_model=VerificationVerifyResponse)
def verify_ticket_code(
    ticket_id: uuid.UUID,
    payload: VerificationVerifyRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    _enforce_verification_rate_limits(request, ticket.id, actor)
    return verification_service.verify(
        db,
        ticket,
        code=payload.code,
        actor=actor,
        settings=request.app.state.settings,
        request_id=getattr(request.state, "request_id", None),
    )


@router.post("/{ticket_id}/complete", response_model=TicketOut)
def complete_ticket(
    ticket_id: uuid.UUID,
    payload: TicketCompleteRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.complete", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    ticket = ticket_service.complete_ticket(
        db,
        ticket,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    # US-012: best-effort PDF at completion; failure leaves the report
    # pdf_status=pending for retry and never fails the completion.
    report = ticket_service.get_service_report(db, ticket.id)
    if report is not None:
        ticket_service.try_generate_service_report_pdf(
            db, report, settings=settings, actor=actor,
            request_id=getattr(request.state, "request_id", None),
        )
        db.refresh(ticket)
    result = ticket_service.serialize_ticket(db, ticket, include_events=True)
    idempotency.save_result(
        db,
        "tickets.complete",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


def _report_or_404(db: Session, ticket_id: uuid.UUID):
    report = ticket_service.get_service_report(db, ticket_id)
    if report is None:
        raise not_found("Service report")
    return report


def _pdf_response(target):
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


@router.get("/{ticket_id}/service-report", response_model=ServiceReportOut)
def get_ticket_service_report(
    ticket_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket)
    report = _report_or_404(db, ticket_id)
    return ticket_service.serialize_service_report(report)


@router.post("/{ticket_id}/service-report/pdf", response_model=ServiceReportOut)
def generate_ticket_service_report_pdf(
    ticket_id: uuid.UUID,
    payload: ServiceReportPdfGenerateRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    body = {"ticket_id": str(ticket_id), **payload.model_dump(mode="json")}
    key = idempotency.idempotency_key(request)
    replay = idempotency.get_replay(
        db, "reports.pdf_generate", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)
    report = _report_or_404(db, ticket_id)
    report = ticket_service.generate_service_report_pdf(
        db, report, settings=settings, actor=actor, force=payload.force,
        request_id=getattr(request.state, "request_id", None),
    )
    result = ticket_service.serialize_service_report(report)
    idempotency.save_result(
        db, "reports.pdf_generate", key, body, 200, result, settings.idempotency_ttl_hours
    )
    db.commit()
    return result


@router.get("/{ticket_id}/service-report/pdf")
def download_ticket_service_report_pdf(
    ticket_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket)
    report = _report_or_404(db, ticket_id)
    return _pdf_response(ticket_service.service_report_pdf_download(db, report, settings))


@router.post("/{ticket_id}/service-report/signed-copy", response_model=ServiceReportOut, status_code=201)
async def upload_signed_report_copy(
    ticket_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    report = _report_or_404(db, ticket_id)
    content = await read_upload_limited(file, settings.ocr_max_bytes)
    sha = hashlib.sha256(content).hexdigest()
    key = idempotency.idempotency_key(request)
    body = {"ticket_id": str(ticket_id), "sha256": sha}
    replay = idempotency.get_replay(
        db, "reports.signed_copy", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)
    attachment, _duplicate = submission_service.add_attachment(
        db,
        None,
        ticket=ticket,
        kind=AttachmentKind.OTHER,
        content=content,
        filename=file.filename,
        mime=file.content_type or "application/octet-stream",
        storage=request.app.state.storage,
        evidence_pipeline=request.app.state.evidence_pipeline,
        max_bytes=settings.ocr_max_bytes,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        allow_completed_ticket=True,
    )
    report = ticket_service.store_signed_copy(
        db, report, attachment, actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = ticket_service.serialize_service_report(report)
    idempotency.save_result(
        db, "reports.signed_copy", key, body, 201, result, settings.idempotency_ttl_hours
    )
    db.commit()
    return result


@router.get("/{ticket_id}/service-report/signed-copy")
def download_signed_report_copy(
    ticket_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket)
    report = _report_or_404(db, ticket_id)
    return _pdf_response(ticket_service.signed_copy_download(db, report, settings))


def _ensure_report_approver(db: Session, actor: User) -> None:
    roles = actor_roles(db, actor)
    if not (roles & TICKET_APPROVER_ROLES) and RoleCode.SYSTEM_ADMIN.value not in roles:
        raise forbidden("Amending a service report requires a manager role.")


@router.post("/{ticket_id}/service-report/amend", response_model=ServiceReportOut)
def amend_ticket_service_report(
    ticket_id: uuid.UUID,
    payload: ServiceReportAmendRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_view(db, actor, ticket)
    _ensure_report_approver(db, actor)
    body = {"ticket_id": str(ticket_id), **payload.model_dump(mode="json")}
    key = idempotency.idempotency_key(request)
    replay = idempotency.get_replay(
        db, "reports.amend", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)
    report = ticket_service.amend_service_report(
        db, ticket, payload, actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    report = ticket_service.try_generate_service_report_pdf(
        db, report, settings=settings, actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = ticket_service.serialize_service_report(report)
    idempotency.save_result(
        db, "reports.amend", key, body, 200, result, settings.idempotency_ttl_hours
    )
    db.commit()
    return result


@router.get("/{ticket_id}/service-report/versions", response_model=list[ServiceReportVersionOut])
def list_ticket_service_report_versions(
    ticket_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    ticket = ticket_service.get_ticket(db, ticket_id)
    assert auth.user is not None
    _ensure_view(db, auth.user, ticket)
    report = _report_or_404(db, ticket_id)
    rows = ticket_service.list_service_report_versions(db, report)
    return [ticket_service.serialize_service_report_version(r) for r in rows]


@router.post("/{ticket_id}/feedback", response_model=TicketOut)
def submit_ticket_feedback(
    ticket_id: uuid.UUID,
    payload: TicketFeedbackRequest,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    ticket = ticket_service.get_ticket(db, ticket_id)
    _ensure_update(db, actor, ticket)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "tickets.feedback", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    ticket = ticket_service.add_feedback(
        db,
        ticket,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        settings=settings,
    )
    result = ticket_service.serialize_ticket(db, ticket, include_events=True)
    idempotency.save_result(
        db,
        "tickets.feedback",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result
