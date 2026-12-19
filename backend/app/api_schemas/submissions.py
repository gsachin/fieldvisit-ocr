from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.db.models.enums import SubmissionKind
from app.api_schemas.common import LocationIn, LocationOut


class SubmissionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message_id: str = Field(min_length=1, max_length=128)
    sender_phone: str = Field(min_length=7, max_length=24)
    kind: SubmissionKind = SubmissionKind.CENTRE
    # Defect #30: bound OCR text (matches the legacy extraction input cap) so
    # it cannot be stored or prompted unbounded.
    ocr_text: str | None = Field(default=None, max_length=8000)
    location: LocationIn | None = None
    captured_at: datetime | None = None


class SubmissionPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: dict[str, Any] = Field(default_factory=dict)
    warnings: list[str] | None = None


class SubmissionOut(BaseModel):
    id: UUID
    message_id: str
    sender_phone: str
    user_id: UUID | None = None
    kind: str
    status: str
    raw_ocr: str | None = None
    extraction: dict[str, Any] | None = None
    warnings: list[str] = Field(default_factory=list)
    auto_fixes: list[str] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)
    location: LocationOut | None = None
    captured_at: datetime | None = None
    received_at: datetime
    updated_at: datetime


class AttachmentOut(BaseModel):
    id: UUID
    submission_id: UUID | None = None
    ticket_id: UUID | None = None
    equipment_id: UUID | None = None
    kind: str
    mime: str
    size_bytes: int
    sha256: str
    original_filename: str | None = None
    created_at: datetime
