from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class VisitReportRow(BaseModel):
    ticket_id: UUID
    ticket_code: str
    status: str
    approval_state: str
    centre_id: UUID
    centre_name: str | None = None
    district: str | None = None
    engineer_id: UUID
    engineer_name: str | None = None
    service_type: str | None = None
    model_id: UUID | None = None
    model_name: str | None = None
    equipment_serial: str | None = None
    created_at: datetime
    completed_at: datetime | None = None
    verification: str


class VisitReportPage(BaseModel):
    items: list[VisitReportRow] = Field(default_factory=list)
    next_cursor: str | None = None


class MaterialReportRow(BaseModel):
    transaction_id: UUID
    ticket_id: UUID | None = None
    ticket_code: str | None = None
    material_id: UUID
    material_code: str
    material_name: str
    transaction_type: str
    quantity: float
    unit: str
    status: str
    centre_id: UUID | None = None
    centre_name: str | None = None
    engineer_id: UUID
    engineer_name: str | None = None
    created_at: datetime
    approved_at: datetime | None = None


class MaterialReportPage(BaseModel):
    items: list[MaterialReportRow] = Field(default_factory=list)
    next_cursor: str | None = None
