from __future__ import annotations

from datetime import date, datetime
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


class TicketBillingModeUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    billing_mode: Literal["customer_billable", "warranty", "contract", "internal"]


class TicketStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: TicketStatus
    note: str | None = Field(default=None, max_length=2000)


class TicketDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approve", "reject", "return"]
    comment: str | None = Field(default=None, max_length=2000)
    reviewer_phone: str | None = Field(default=None, max_length=24)


class TicketCompleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    completion_notes: str = Field(min_length=3, max_length=5000)
    outcome: Literal["complete", "incomplete", "under_observation", "parts_awaited"] = "complete"
    reason: str | None = Field(default=None, max_length=500)
    follow_up_date: date | None = None


class TicketFeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: int = Field(ge=1, le=5)
    text: str | None = Field(default=None, max_length=2000)


class VerificationIssueResponse(BaseModel):
    ticket_id: UUID
    code: str | None = None
    expires_at: datetime
    max_attempts: int
    delivery: str = "show_to_owner"
    # D-04 customer delivery (additive): delivery_status is not_applicable in
    # pilot show-to-owner mode, otherwise queued/sent/delivered/failed/expired.
    delivery_status: str = "not_applicable"
    masked_recipient: str | None = None


class VerificationStatusOut(BaseModel):
    ticket_id: UUID
    status: str = "not_issued"
    attempts: int = 0
    max_attempts: int = 5
    expires_at: datetime | None = None
    verified_at: datetime | None = None
    delivery_channel: str | None = None
    delivery_status: str = "not_applicable"
    masked_recipient: str | None = None
    delivered_at: datetime | None = None


class VerificationVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class VerificationVerifyResponse(BaseModel):
    ticket_id: UUID
    verified: bool
    result: str
    attempts_remaining: int = 0
    expires_at: datetime | None = None
    allowed_actions: list[str] = Field(default_factory=list)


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
    billing_mode: str = "customer_billable"
    manager_user_id: UUID | None = None
    summary: str | None = None
    completion_notes: str | None = None
    job_outcome: str | None = None
    job_outcome_reason: str | None = None
    follow_up_date: date | None = None
    outcome_recorded_at: datetime | None = None
    feedback_rating: int | None = None
    feedback_text: str | None = None
    verification_status: str = "not_issued"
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


class ServiceReportOut(BaseModel):
    id: UUID
    report_number: str
    ticket_id: UUID
    version: int
    status: str
    pdf_status: str = "not_generated"
    pdf_template_version: str | None = None
    pdf_generated_at: datetime | None = None
    signed_uploaded_at: datetime | None = None
    generated_at: datetime
    created_at: datetime


class ServiceReportPdfGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    force: bool = False


class ServiceReportAmendRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=1, max_length=500)
    completion_notes: str | None = Field(default=None, min_length=3, max_length=5000)


class ServiceReportVersionOut(BaseModel):
    id: UUID
    report_id: UUID
    version: int
    amendment_reason: str | None = None
    created_by: UUID
    created_at: datetime
