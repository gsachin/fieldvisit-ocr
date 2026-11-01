from __future__ import annotations

import time
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.errors import AppError, validation_error
from app.db.models import Attachment, Submission, SubmissionStatus
from app.db.models.enums import DocumentType, SubmissionKind
from app.extraction.centre_prompt import build_messages
from app.extraction.centre_schema import CENTRE_PROMPT_VERSION, CENTRE_SCHEMA
from app.extraction.centre_validation import normalize_centre
from app.integrations.ocr.base import OcrUnavailable
from app.llm import ModelOutputError, UpstreamError, UpstreamTimeout
from app.services import audit


def _latest_attachment(db: Session, submission: Submission) -> Attachment | None:
    return db.scalar(
        select(Attachment)
        .where(Attachment.submission_id == submission.id)
        .order_by(Attachment.created_at.desc())
        .limit(1)
    )


async def extract_centre(
    db: Session,
    submission: Submission,
    *,
    document_type: DocumentType,
    locale: str,
    llm,
    ocr,
    storage,
    settings,
    actor_id,
    request_id: str | None = None,
) -> dict[str, Any]:
    if document_type != DocumentType.CENTRE_CARD:
        raise validation_error(
            "Only centre_card extraction is available in this phase.",
            fields=[{"field": "document_type", "message": "Use centre_card."}],
        )
    if submission.kind != SubmissionKind.CENTRE:
        raise validation_error("This submission is not a centre submission.")

    text = (submission.raw_ocr or "").strip()
    confidence: float | None = (
        float(submission.ocr_confidence)
        if submission.ocr_confidence is not None
        else None
    )

    if not text:
        attachment = _latest_attachment(db, submission)
        if attachment is None:
            raise AppError(
                422,
                "NO_TEXT_FOUND",
                "No OCR text or attachment is available for extraction.",
                title="No text found",
                allowed_actions=["upload_image", "provide_ocr_text"],
            )
        try:
            content = storage.read(attachment.storage_key)
            result = await ocr.recognize(
                content,
                attachment.mime,
                [part.strip() for part in settings.ocr_languages.split(",")],
            )
        except OcrUnavailable as exc:
            raise AppError(
                503,
                "OCR_UNAVAILABLE",
                str(exc),
                title="OCR unavailable",
                allowed_actions=["provide_ocr_text", "retry"],
            ) from exc
        text = (result.text or "").strip()
        confidence = result.confidence
        if not text:
            raise AppError(
                422,
                "NO_TEXT_FOUND",
                "OCR produced no usable text. Ask the visitor to retake the photo.",
                title="No text found",
                allowed_actions=["retake_photo", "provide_ocr_text"],
            )

    messages = build_messages(text, locale)
    started = time.perf_counter()
    try:
        raw, usage = await llm.complete_json(
            messages,
            schema=CENTRE_SCHEMA,
            schema_name="centre_extraction",
        )
    except UpstreamTimeout as exc:
        raise AppError(
            504,
            "MODEL_TIMEOUT",
            "The extraction model timed out.",
            title="Model timeout",
            allowed_actions=["retry"],
        ) from exc
    except ModelOutputError as exc:
        raise AppError(
            502,
            "MODEL_OUTPUT_INVALID",
            str(exc),
            title="Model output invalid",
            allowed_actions=["retry", "enter_details_manually"],
        ) from exc
    except UpstreamError as exc:
        raise AppError(
            502,
            "MODEL_UNAVAILABLE",
            str(exc),
            title="Model unavailable",
            allowed_actions=["retry"],
        ) from exc
    elapsed_ms = int((time.perf_counter() - started) * 1000)

    normalization = normalize_centre(
        raw,
        text,
        settings.mandatory_centre_field_set,
    )

    before = {
        "extraction": submission.extraction,
        "status": submission.status.value,
    }
    submission.raw_ocr = text
    submission.ocr_confidence = (
        Decimal(str(confidence)) if confidence is not None else None
    )
    submission.extraction = normalization.data
    submission.warnings = normalization.warnings
    submission.auto_fixes = normalization.auto_fixes
    submission.missing_fields = normalization.missing_fields
    submission.status = SubmissionStatus.EXTRACTED

    audit.record(
        db,
        entity="submission",
        entity_id=submission.id,
        action="submission.extracted",
        actor_user_id=actor_id,
        before=before,
        after={
            "extraction": normalization.data,
            "warnings": normalization.warnings,
            "missing_fields": normalization.missing_fields,
            "status": submission.status.value,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(submission)

    return {
        "submission_id": submission.id,
        "document_type": document_type,
        "data": normalization.data,
        "warnings": normalization.warnings,
        "auto_fixes": normalization.auto_fixes,
        "missing_fields": normalization.missing_fields,
        "confidence": {"ocr": confidence},
        "meta": {
            "model": settings.llm_model,
            "prompt_version": CENTRE_PROMPT_VERSION,
            "latency_ms": elapsed_ms,
            "usage": usage,
        },
    }
