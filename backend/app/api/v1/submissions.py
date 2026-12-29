from __future__ import annotations

import hashlib
import uuid

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.uploads import read_upload_limited
from app.api.deps import (
    INTERNAL_ROLES,
    INVENTORY_ROLES,
    MODEL_REVIEW_ROLES,
    TICKET_APPROVER_ROLES,
    ClientAuth,
    actor_roles,
    require_actor,
    require_client,
    resolve_actor,
)
from app.api.errors import AppError, forbidden, not_found
from app.db.models import (
    Attachment,
    Equipment,
    InventoryTransaction,
    Submission,
    Ticket,
    User,
)
from app.db.models.enums import AttachmentKind, RoleCode
from app.db.session import get_db
from app.services import identity
from app.api_schemas.extraction import CentreExtractRequest
from app.api_schemas.submissions import (
    AttachmentOut,
    SubmissionCreate,
    SubmissionOut,
    SubmissionPatch,
)
from app.services import extraction as extraction_service
from app.services import submissions as submission_service
from app.services.commercial import QUOTATION_CONTEXT_READ_ROLES

router = APIRouter(prefix="/submissions", tags=["submissions"])
attachments_router = APIRouter(prefix="/attachments", tags=["attachments"])


def _submission_visible_to(db: Session, actor: User, submission: Submission) -> bool:
    if submission.user_id == actor.id:
        return True
    return bool(actor_roles(db, actor) & INTERNAL_ROLES)


def _ensure_submission_access(db: Session, actor: User, submission: Submission) -> None:
    if not _submission_visible_to(db, actor, submission):
        raise forbidden("You can only access your own submissions.")


def _ensure_submission_write_access(actor: User, submission: Submission) -> None:
    if submission.user_id != actor.id:
        raise forbidden("You can only modify your own submissions.")


def _ticket_visible_to(
    db: Session, actor: User, ticket: Ticket, roles: set[str]
) -> bool:
    if ticket.visitor_user_id == actor.id:
        return True
    if RoleCode.SYSTEM_ADMIN.value in roles:
        return True
    if roles & TICKET_APPROVER_ROLES:
        if ticket.manager_user_id == actor.id:
            return True
        if ticket.visitor_user_id in identity.team_user_ids_for_manager(
            db, actor.id
        ):
            return True
    return False


def _inventory_evidence_access(
    db: Session, attachment: Attachment, roles: set[str]
) -> bool:
    if not (roles & INVENTORY_ROLES):
        return False
    referenced = db.scalar(
        select(InventoryTransaction.id)
        .where(InventoryTransaction.evidence_attachment_id == attachment.id)
        .limit(1)
    )
    return referenced is not None


def _ensure_attachment_access(
    db: Session,
    actor: User,
    attachment: Attachment,
) -> None:
    roles = actor_roles(db, actor)
    # CQW/D-CQW-04: a file linked to a quotation is internal context for web
    # roles only. Checked first, ahead of the equipment/submission/ticket
    # branches, so ticket visibility can never reach a linked file — metadata
    # travels with the quotation, bytes are authorised here.
    if attachment.quotation_id is not None:
        if roles & QUOTATION_CONTEXT_READ_ROLES:
            return
        raise forbidden(
            "Quotation context files are visible to reporting managers, "
            "system admins and accounts only."
        )
    if attachment.equipment_id is not None:
        # MDA-300 / EQ-F-02: equipment-linked evidence (nameplate photos) is
        # governed by equipment review scope and ownership, never by broad
        # INTERNAL_ROLES submission visibility (e.g. website_admin).
        if roles & MODEL_REVIEW_ROLES:
            return
        equipment = db.get(Equipment, attachment.equipment_id)
        if equipment is not None and equipment.created_by == actor.id:
            return
        if attachment.submission_id is not None:
            submission = db.get(Submission, attachment.submission_id)
            if submission is not None and submission.user_id == actor.id:
                return
        if attachment.ticket_id is not None:
            ticket = db.get(Ticket, attachment.ticket_id)
            if ticket is not None and _ticket_visible_to(
                db, actor, ticket, roles
            ):
                return
        if _inventory_evidence_access(db, attachment, roles):
            return
        raise forbidden("You can only access equipment evidence permitted for your role.")
    if attachment.submission_id is not None:
        submission = db.get(Submission, attachment.submission_id)
        if submission is not None and _submission_visible_to(db, actor, submission):
            return
    if attachment.ticket_id is not None:
        ticket = db.get(Ticket, attachment.ticket_id)
        if ticket is not None and _ticket_visible_to(db, actor, ticket, roles):
            return
    if _inventory_evidence_access(db, attachment, roles):
        return
    raise forbidden("You can only access your own evidence.")


@router.post("", response_model=SubmissionOut, status_code=201)
def create_submission(
    payload: SubmissionCreate,
    request: Request,
    _auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    # The sender is the acting user: a user JWT must match it, and a
    # service/workload caller must name a real active user (body phone or
    # actor headers, which must agree). An unregistered sender falls through
    # to the service layer's 409 USER_NOT_REGISTERED contract.
    try:
        resolve_actor(request, db, payload.sender_phone)
    except AppError as exc:
        has_actor_header = any(
            request.headers.get(name)
            for name in ("X-Actor-Id", "X-Actor-Phone", "X-User-Token")
        )
        if not (exc.code == "ACTOR_NOT_FOUND" and not has_actor_header):
            raise

    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "submissions.create", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    submission, duplicate_message = submission_service.create(
        db, payload, request_id=getattr(request.state, "request_id", None)
    )
    result = submission_service.serialize(submission)
    status_code = 200 if duplicate_message else 201
    idempotency.save_result(
        db,
        "submissions.create",
        key,
        body,
        status_code,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    if duplicate_message:
        return JSONResponse(
            status_code=200,
            content=jsonable_encoder(result),
            headers={"Idempotent-Replay": "true"},
        )
    return result


@router.get("/{submission_id}", response_model=SubmissionOut)
def get_submission(
    submission_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    submission = submission_service.get(db, submission_id)
    assert auth.user is not None
    _ensure_submission_access(db, auth.user, submission)
    return submission_service.serialize(submission)


@router.patch("/{submission_id}", response_model=SubmissionOut)
def patch_submission(
    submission_id: uuid.UUID,
    payload: SubmissionPatch,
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
        db, "submissions.patch", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    submission = submission_service.get(db, submission_id)
    _ensure_submission_write_access(actor, submission)
    submission = submission_service.patch(
        db,
        submission,
        payload.data,
        payload.warnings,
        actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = submission_service.serialize(submission)
    idempotency.save_result(
        db,
        "submissions.patch",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/{submission_id}/attachments", response_model=list[AttachmentOut])
def list_submission_attachments(
    submission_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    submission = submission_service.get(db, submission_id)
    assert auth.user is not None
    _ensure_submission_access(db, auth.user, submission)
    attachments = submission_service.list_attachments(db, submission_id)
    return [submission_service.serialize_attachment(item) for item in attachments]


@router.post("/{submission_id}/attachments", response_model=AttachmentOut, status_code=201)
async def upload_attachment(
    submission_id: uuid.UUID,
    request: Request,
    kind: AttachmentKind = Form(...),
    file: UploadFile = File(...),
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    submission = submission_service.get(db, submission_id)
    _ensure_submission_write_access(actor, submission)

    content = await read_upload_limited(file, settings.ocr_max_bytes)
    sha = hashlib.sha256(content).hexdigest()
    body = {"submission_id": str(submission_id), "kind": kind.value, "sha256": sha}

    key = idempotency.idempotency_key(request)
    replay = idempotency.get_replay(
        db, "attachments.upload", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    attachment, _duplicate = submission_service.add_attachment(
        db,
        submission,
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
    status_code = 200 if _duplicate else 201
    idempotency.save_result(
        db,
        "attachments.upload",
        key,
        body,
        status_code,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.post("/{submission_id}/extract")
async def extract_submission(
    submission_id: uuid.UUID,
    request: Request,
    extract_request: CentreExtractRequest | None = None,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    extract_request = extract_request or CentreExtractRequest()
    key = idempotency.idempotency_key(request)
    body = {"submission_id": str(submission_id), **extract_request.model_dump(mode="json")}
    replay = idempotency.get_replay(
        db, "submissions.extract", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    submission = submission_service.get(db, submission_id)
    _ensure_submission_write_access(actor, submission)
    result = await extraction_service.extract(
        db,
        submission,
        document_type=extract_request.document_type,
        locale=extract_request.locale,
        llm=request.app.state.llm,
        ocr=request.app.state.ocr,
        storage=request.app.state.storage,
        settings=settings,
        actor_id=actor.id,
        request_id=getattr(request.state, "request_id", None),
    )
    response = jsonable_encoder(result)
    idempotency.save_result(
        db,
        "submissions.extract",
        key,
        body,
        200,
        response,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return response


@attachments_router.get("/{attachment_id}", response_model=AttachmentOut)
def get_attachment(
    attachment_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    attachment = db.get(Attachment, attachment_id)
    if attachment is None:
        raise not_found("Attachment")
    assert auth.user is not None
    _ensure_attachment_access(db, auth.user, attachment)
    return submission_service.serialize_attachment(attachment)


@attachments_router.get("/{attachment_id}/content")
def get_attachment_content(
    attachment_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    attachment = db.get(Attachment, attachment_id)
    if attachment is None:
        raise not_found("Attachment")
    assert auth.user is not None
    _ensure_attachment_access(db, auth.user, attachment)
    content = request.app.state.storage.read(attachment.storage_key)
    return Response(
        content=content,
        media_type=attachment.mime,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
