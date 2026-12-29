from __future__ import annotations

import hashlib
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, forbidden, not_found, validation_error
from app.db.models import Attachment, Submission, SubmissionStatus, Ticket, User, UserStatus
from app.db.models.enums import AttachmentKind, SubmissionKind, TicketStatus
from app.api_schemas.submissions import SubmissionCreate
from app.security.evidence import (
    UNSUPPORTED_MEDIA_MESSAGE,
    EvidenceError,
    EvidencePipeline,
)
from app.security.docx import DOCX_EXTENSION, DOCX_MIME
from app import address_fields
from app.services import audit, identity, notifications

ALLOWED_UPLOADS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
    # CQW/Step 5 (D-CQW-06): .docx only — container-validated by
    # app.security.docx before it reaches storage. Legacy .doc stays out.
    DOCX_MIME: DOCX_EXTENSION,
}

EDITABLE_STATUSES = {
    SubmissionStatus.RECEIVED,
    SubmissionStatus.EXTRACTED,
    SubmissionStatus.CORRECTED,
}


def serialize(submission: Submission) -> dict[str, Any]:
    location = None
    if submission.location_lat is not None and submission.location_lon is not None:
        location = {
            "latitude": float(submission.location_lat),
            "longitude": float(submission.location_lon),
            "accuracy": (
                float(submission.location_accuracy)
                if submission.location_accuracy is not None
                else None
            ),
            "shared_at": submission.location_shared_at,
        }
    return {
        "id": submission.id,
        "message_id": submission.message_id,
        "sender_phone": submission.sender_phone,
        "user_id": submission.user_id,
        "kind": submission.kind.value,
        "status": submission.status.value,
        "raw_ocr": submission.raw_ocr,
        "extraction": submission.extraction,
        "warnings": submission.warnings or [],
        "auto_fixes": submission.auto_fixes or [],
        "missing_fields": submission.missing_fields or [],
        "location": location,
        "captured_at": submission.captured_at,
        "received_at": submission.received_at,
        "updated_at": submission.updated_at,
    }


def get(db: Session, submission_id: uuid.UUID) -> Submission:
    submission = db.get(Submission, submission_id)
    if submission is None:
        raise not_found("Submission")
    return submission


def create(
    db: Session,
    payload: SubmissionCreate,
    request_id: str | None = None,
) -> tuple[Submission, bool]:
    try:
        sender = identity.normalize_phone(payload.sender_phone)
    except ValueError as exc:
        raise validation_error(
            "Sender phone is not valid.",
            fields=[{"field": "sender_phone", "message": str(exc)}],
        ) from exc

    existing = db.scalar(
        select(Submission).where(Submission.message_id == payload.message_id)
    )
    if existing is not None:
        if existing.sender_phone != sender or existing.kind != payload.kind:
            raise conflict(
                "MESSAGE_ID_CONFLICT",
                "This message id is already used by another submission.",
                allowed_actions=["use_new_message_id"],
            )
        return existing, True

    user = identity.get_user_by_phone(db, sender)
    if user is None:
        raise conflict(
            "USER_NOT_REGISTERED",
            "The sender is not registered. Resolve or register the phone first.",
            allowed_actions=["register"],
        )
    if user.status != UserStatus.ACTIVE:
        raise forbidden("The sender account is not active.")

    submission = Submission(
        message_id=payload.message_id,
        sender_phone=sender,
        user_id=user.id,
        kind=payload.kind,
        status=SubmissionStatus.RECEIVED,
        raw_ocr=payload.ocr_text,
        captured_at=payload.captured_at,
    )
    if payload.location is not None:
        submission.location_lat = Decimal(str(payload.location.latitude))
        submission.location_lon = Decimal(str(payload.location.longitude))
        if payload.location.accuracy is not None:
            submission.location_accuracy = Decimal(str(payload.location.accuracy))
        submission.location_shared_at = payload.location.shared_at

    db.add(submission)
    try:
        db.flush()
    except IntegrityError:
        # Cleanup (ex-#2): a concurrent create with the same message_id won
        # the insert race. Re-read the winner: same sender+kind is a benign
        # duplicate delivery; anything else is the conflict case.
        db.rollback()
        winner = db.scalar(
            select(Submission).where(Submission.message_id == payload.message_id)
        )
        if winner is not None and winner.sender_phone == sender and winner.kind == payload.kind:
            return winner, True
        raise conflict(
            "MESSAGE_ID_CONFLICT",
            "This message id is already used by another submission.",
            allowed_actions=["use_new_message_id"],
        ) from None
    audit.record(
        db,
        entity="submission",
        entity_id=submission.id,
        action="submission.created",
        actor_user_id=user.id,
        after={
            "message_id": submission.message_id,
            "kind": submission.kind.value,
            "sender_phone": submission.sender_phone,
        },
        request_id=request_id,
    )
    notifications.enqueue(
        db,
        phone=user.phone,
        template_key="submission_received",
        payload={
            "submission_id": str(submission.id),
            "kind": submission.kind.value,
            "status": submission.status.value,
        },
    )
    db.commit()
    db.refresh(submission)
    return submission, False


def patch(
    db: Session,
    submission: Submission,
    data: dict[str, Any],
    warnings: list[str] | None,
    actor: User,
    request_id: str | None = None,
) -> Submission:
    if submission.status not in EDITABLE_STATUSES:
        raise conflict(
            "INVALID_STATE_TRANSITION",
            f"A submission in status '{submission.status.value}' cannot be corrected.",
            allowed_actions=["view_submission"],
        )
    if submission.user_id is not None and submission.user_id != actor.id:
        raise forbidden("Only the submitting user can correct this submission.")
    if not data and warnings is None:
        raise validation_error("Provide at least one field to correct.")

    data = dict(data)
    if isinstance(data.get("address"), dict):
        data["address"] = address_fields.normalize_address_values(data["address"])

    previous_status = submission.status.value
    before = dict(submission.extraction or {})
    merged = {**before, **data}
    submission.extraction = merged
    if warnings is not None:
        submission.warnings = warnings
    submission.status = SubmissionStatus.CORRECTED

    audit.record(
        db,
        entity="submission",
        entity_id=submission.id,
        action="submission.corrected",
        actor_user_id=actor.id,
        before={"extraction": before, "status": previous_status},
        after={"extraction": merged, "status": submission.status.value},
        request_id=request_id,
    )
    db.commit()
    db.refresh(submission)
    return submission


def list_attachments(db: Session, submission_id: uuid.UUID) -> list[Attachment]:
    return list(
        db.scalars(
            select(Attachment)
            .where(Attachment.submission_id == submission_id)
            .order_by(Attachment.created_at.desc())
        ).all()
    )


def serialize_attachment(attachment: Attachment) -> dict[str, Any]:
    return {
        "id": attachment.id,
        "submission_id": attachment.submission_id,
        "ticket_id": attachment.ticket_id,
        "equipment_id": attachment.equipment_id,
        "kind": attachment.kind.value,
        "mime": attachment.mime,
        "size_bytes": attachment.size_bytes,
        "sha256": attachment.sha256,
        "original_filename": attachment.original_filename,
        "created_at": attachment.created_at,
    }


def add_attachment(
    db: Session,
    submission: Submission | None = None,
    *,
    ticket: Ticket | None = None,
    kind: AttachmentKind,
    content: bytes,
    filename: str | None,
    mime: str,
    storage,
    evidence_pipeline: EvidencePipeline | None = None,
    max_bytes: int,
    actor: User,
    request_id: str | None = None,
    allow_completed_ticket: bool = False,
) -> tuple[Attachment, bool]:
    if submission is None and ticket is None:
        raise validation_error("Attach the evidence to a submission or a ticket.")
    if (
        ticket is not None
        and not allow_completed_ticket
        and ticket.status
        in {
            TicketStatus.COMPLETED,
            TicketStatus.CANCELLED,
            TicketStatus.REJECTED,
        }
    ):
        raise conflict(
            "TICKET_EVIDENCE_CLOSED",
            "Evidence cannot be added after the ticket is completed, cancelled or rejected.",
            allowed_actions=["view_ticket"],
        )
    if filename is not None and len(filename) > 255:
        raise validation_error(
            "The file name is too long.",
            fields=[
                {
                    "field": "filename",
                    "message": "Use a file name of 255 characters or fewer.",
                }
            ],
        )
    if len(content) > max_bytes:
        raise AppError(
            413,
            "ATTACHMENT_TOO_LARGE",
            f"Attachment exceeds the {max_bytes} byte limit.",
            title="Attachment too large",
        )
    if mime not in ALLOWED_UPLOADS:
        raise AppError(
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            UNSUPPORTED_MEDIA_MESSAGE,
            title="Unsupported media type",
        )
    if not content:
        raise validation_error("The uploaded file is empty.")

    original_sha = hashlib.sha256(content).hexdigest()
    stored_content = content
    stored_mime = mime
    extension = ALLOWED_UPLOADS[mime]
    scan = None
    cdr_applied = False
    if evidence_pipeline is not None:
        try:
            evidence = evidence_pipeline.process(content, mime)
        except EvidenceError as exc:
            raise AppError(
                exc.status_code,
                exc.code,
                exc.detail,
                title="Evidence rejected",
            ) from exc
        stored_content = evidence.content
        stored_mime = evidence.mime
        extension = evidence.extension
        scan = evidence.scan
        cdr_applied = evidence.cdr_applied
    sha = hashlib.sha256(stored_content).hexdigest()
    owner_filter = (
        Attachment.submission_id == submission.id
        if submission is not None
        else Attachment.ticket_id == ticket.id
    )
    existing = db.scalar(
        select(Attachment).where(
            owner_filter,
            Attachment.sha256 == sha,
        )
    )
    if existing is not None:
        return existing, True

    key = storage.save(stored_content, sha, extension)
    attachment = Attachment(
        submission_id=submission.id if submission is not None else None,
        ticket_id=ticket.id if ticket is not None else None,
        kind=kind,
        storage_key=key,
        sha256=sha,
        mime=stored_mime,
        size_bytes=len(stored_content),
        original_filename=filename,
    )
    try:
        db.add(attachment)
        db.flush()
        audit.record(
            db,
            entity="attachment",
            entity_id=attachment.id,
            action="attachment.uploaded",
            actor_user_id=actor.id,
            after={
                "submission_id": str(submission.id) if submission is not None else None,
                "ticket_id": str(ticket.id) if ticket is not None else None,
                "kind": kind.value,
                "mime": mime,
                "size_bytes": len(stored_content),
                "sha256": sha,
                "original_sha256": original_sha,
                "stored_sha256": sha,
                "av_verdict": scan.verdict.value if scan else "not_scanned",
                "av_engine": scan.engine if scan else None,
                "cdr_applied": cdr_applied,
            },
            request_id=request_id,
        )
        db.commit()
    except Exception:
        # Defect #8: never leave an orphan object behind a failed DB write.
        db.rollback()
        try:
            storage.delete(key)
        except Exception:
            pass
        raise
    db.refresh(attachment)
    return attachment, False
