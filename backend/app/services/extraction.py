from __future__ import annotations

import time
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.errors import AppError, validation_error
from app.db.models import Attachment, Submission, SubmissionStatus
from app.db.models.enums import DocumentType, SubmissionKind
from app.extraction.centre_prompt import build_messages as build_centre_messages
from app.extraction.centre_schema import CENTRE_PROMPT_VERSION, CENTRE_SCHEMA
from app.extraction.centre_validation import normalize_centre
from app.extraction.nameplate_prompt import build_messages as build_nameplate_messages
from app.extraction.nameplate_schema import NAMEPLATE_PROMPT_VERSION, NAMEPLATE_SCHEMA
from app.extraction.nameplate_validation import normalize_nameplate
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


async def _obtain_text(
    db: Session,
    submission: Submission,
    *,
    ocr,
    storage,
    settings,
) -> tuple[str, float | None]:
    text = (submission.raw_ocr or "").strip()
    confidence: float | None = (
        float(submission.ocr_confidence)
        if submission.ocr_confidence is not None
        else None
    )
    if text:
        if len(text) > settings.max_input_chars:
            raise AppError(
                422,
                "OCR_TEXT_TOO_LARGE",
                f"OCR text exceeds the {settings.max_input_chars} character limit.",
                title="OCR text too large",
                allowed_actions=["provide_shorter_text"],
            )
        return text, confidence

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
    return text, confidence


async def _complete_json(llm, messages, schema: dict, schema_name: str):
    started = time.perf_counter()
    try:
        raw, usage = await llm.complete_json(
            messages,
            schema=schema,
            schema_name=schema_name,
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
    return raw, usage, elapsed_ms


def _save_extraction(
    db: Session,
    submission: Submission,
    *,
    text: str,
    confidence: float | None,
    extraction: dict[str, Any],
    warnings: list[str],
    auto_fixes: list[str],
    missing_fields: list[str],
    actor_id,
    request_id: str | None,
) -> None:
    before = {
        "extraction": submission.extraction,
        "status": submission.status.value,
    }
    submission.raw_ocr = text
    submission.ocr_confidence = (
        Decimal(str(confidence)) if confidence is not None else None
    )
    submission.extraction = extraction
    submission.warnings = warnings
    submission.auto_fixes = auto_fixes
    submission.missing_fields = missing_fields
    submission.status = SubmissionStatus.EXTRACTED

    audit.record(
        db,
        entity="submission",
        entity_id=submission.id,
        action="submission.extracted",
        actor_user_id=actor_id,
        before=before,
        after={
            "extraction": extraction,
            "warnings": warnings,
            "missing_fields": missing_fields,
            "status": submission.status.value,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(submission)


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
            "Only centre_card extraction is available on this endpoint.",
            fields=[{"field": "document_type", "message": "Use centre_card."}],
        )
    if submission.kind != SubmissionKind.CENTRE:
        raise validation_error("This submission is not a centre submission.")

    text, confidence = await _obtain_text(
        db, submission, ocr=ocr, storage=storage, settings=settings
    )
    messages = build_centre_messages(text, locale)
    raw, usage, elapsed_ms = await _complete_json(
        llm, messages, CENTRE_SCHEMA, "centre_extraction"
    )
    normalization = normalize_centre(
        raw,
        text,
        settings.mandatory_centre_field_set,
    )
    _save_extraction(
        db,
        submission,
        text=text,
        confidence=confidence,
        extraction=normalization.data,
        warnings=normalization.warnings,
        auto_fixes=normalization.auto_fixes,
        missing_fields=normalization.missing_fields,
        actor_id=actor_id,
        request_id=request_id,
    )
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


async def extract_nameplate(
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
    if document_type != DocumentType.NAMEPLATE:
        raise validation_error(
            "Only nameplate extraction is available on this endpoint.",
            fields=[{"field": "document_type", "message": "Use nameplate."}],
        )
    if submission.kind != SubmissionKind.EQUIPMENT:
        raise validation_error("This submission is not an equipment submission.")

    text, confidence = await _obtain_text(
        db, submission, ocr=ocr, storage=storage, settings=settings
    )
    messages = build_nameplate_messages(text, locale)
    raw, usage, elapsed_ms = await _complete_json(
        llm, messages, NAMEPLATE_SCHEMA, "nameplate_extraction"
    )
    normalization = normalize_nameplate(raw, text)
    _save_extraction(
        db,
        submission,
        text=text,
        confidence=confidence,
        extraction=normalization.data,
        warnings=normalization.warnings,
        auto_fixes=normalization.auto_fixes,
        missing_fields=normalization.missing_fields,
        actor_id=actor_id,
        request_id=request_id,
    )
    return {
        "submission_id": submission.id,
        "document_type": document_type,
        "data": {
            "make": normalization.data.get("make"),
            "model": normalization.data.get("model"),
            "serial_number": normalization.data.get("serial_number"),
            "equipment_type": normalization.data.get("equipment_type"),
        },
        "warnings": normalization.warnings,
        "auto_fixes": normalization.auto_fixes,
        "missing_fields": normalization.missing_fields,
        "confidence": {"ocr": confidence},
        "meta": {
            "model": settings.llm_model,
            "prompt_version": NAMEPLATE_PROMPT_VERSION,
            "latency_ms": elapsed_ms,
            "usage": usage,
        },
    }


async def extract(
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
    if document_type == DocumentType.CENTRE_CARD:
        return await extract_centre(
            db,
            submission,
            document_type=document_type,
            locale=locale,
            llm=llm,
            ocr=ocr,
            storage=storage,
            settings=settings,
            actor_id=actor_id,
            request_id=request_id,
        )
    if document_type == DocumentType.NAMEPLATE:
        return await extract_nameplate(
            db,
            submission,
            document_type=document_type,
            locale=locale,
            llm=llm,
            ocr=ocr,
            storage=storage,
            settings=settings,
            actor_id=actor_id,
            request_id=request_id,
        )
    raise validation_error(
        "This document type is not supported yet.",
        fields=[
            {
                "field": "document_type",
                "message": "Use centre_card or nameplate.",
            }
        ],
    )
