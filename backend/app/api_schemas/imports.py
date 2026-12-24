from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class ImportErrorOut(BaseModel):
    line: int
    column: str
    code: str
    message: str
    value: str | None = None


class ImportPreviewRowOut(BaseModel):
    line: int
    action: str | None = None
    reference: str | None = None
    changed_fields: list[str] = Field(default_factory=list)
    material_code: str
    material_name: str | None = None
    location_code: str | None = None
    quantity: float | None = None
    unit: str | None = None
    current_on_hand: float | None = None
    projected_on_hand: float | None = None
    condition: str | None = None
    reason: str | None = None


class ImportResultRowOut(BaseModel):
    line: int
    action: str
    reference: str
    status: str
    message: str | None = None
    entity_id: str | None = None


class ImportBatchOut(BaseModel):
    id: UUID
    dataset: str
    mode: str
    filename: str
    file_sha256: str
    status: str
    row_count: int
    create_count: int
    update_count: int
    skip_count: int
    error_count: int
    created_by: UUID
    created_by_name: str | None = None
    applied_by: UUID | None = None
    applied_by_name: str | None = None
    created_at: datetime
    validated_at: datetime | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    error_message: str | None = None
    errors: list[ImportErrorOut] = Field(default_factory=list)
    preview: list[ImportPreviewRowOut] = Field(default_factory=list)
    result_rows: list[ImportResultRowOut] = Field(default_factory=list)


class ImportBatchSummaryOut(BaseModel):
    """MDA-071: recent import batch row without heavy errors/preview payloads."""

    id: UUID
    dataset: str
    mode: str
    filename: str
    status: str
    row_count: int
    create_count: int
    update_count: int
    skip_count: int
    error_count: int
    created_by: UUID
    created_by_name: str | None = None
    created_at: datetime
    validated_at: datetime | None = None
    completed_at: datetime | None = None
    error_message: str | None = None


class ImportBatchListOut(BaseModel):
    items: list[ImportBatchSummaryOut] = Field(default_factory=list)
    total_count: int = 0
