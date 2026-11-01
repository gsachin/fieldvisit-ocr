from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.api_schemas.common import LocationIn, LocationOut
from app.db.models.enums import TicketStatus


class TicketCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_id: UUID
    equipment_id: UUID | None = None
    service_type_id: UUID
    summary: str | None = Field(default=None, max_length=2000)
    visitor_phone: str | None = Field(default=None, max_length=24)
    location: LocationIn | None = None


class TicketStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: TicketStatus
    note: str | None = Field(default=None, max_length=2000)


class TicketDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approve", "reject", "return"]
    comment: str | None = Field(default=None, max_length=2000)
    reviewer_phone: str | None = Field(default=None, max_length=24)


class TicketEventOut(BaseModel):
    id: UUID
    event_type: str
    from_status: str | None = None
    to_status: str | None = None
    actor_user_id: UUID | None = None
    comment: str | None = None
    created_at: datetime


class TicketOut(BaseModel):
    id: UUID
    code: str
    centre_id: UUID
    centre_name: str | None = None
    equipment_id: UUID | None = None
    equipment_label: str | None = None
    visitor_user_id: UUID
    visitor_name: str | None = None
    service_type_id: UUID
    service_type_code: str | None = None
    service_type_label: str | None = None
    status: str
    approval_state: str
    manager_user_id: UUID | None = None
    summary: str | None = None
    location: LocationOut | None = None
    created_at: datetime
    submitted_at: datetime | None = None
    approved_at: datetime | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    cancelled_at: datetime | None = None
    events: list[TicketEventOut] = Field(default_factory=list)


class TicketList(BaseModel):
    items: list[TicketOut]
    next_cursor: str | None = None
