from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.db.models.enums import ChangeRequestKind, ChangeRequestStatus


class MatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_name: str | None = Field(default=None, max_length=200)
    centre_code: str | None = Field(default=None, max_length=60)
    phones: list[str] = Field(default_factory=list, max_length=10)
    pin: str | None = Field(default=None, max_length=20)
    address_text: str | None = Field(default=None, max_length=500)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class MatchCandidate(BaseModel):
    centre_id: UUID
    centre_name: str
    centre_code: str | None = None
    phones: list[str] = Field(default_factory=list)
    address: str | None = None
    score: float
    reasons: list[str] = Field(default_factory=list)


class MatchResponse(BaseModel):
    threshold: float
    candidates: list[MatchCandidate] = Field(default_factory=list)


class ProposalCentre(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_name: str = Field(min_length=2, max_length=200)
    owner_name: str | None = Field(default=None, max_length=200)
    contact_name: str | None = Field(default=None, max_length=200)
    phones: list[str] = Field(default_factory=list, max_length=10)
    services: list[str] = Field(default_factory=list)
    working_hours: str | None = Field(default=None, max_length=200)
    centre_code: str | None = Field(default=None, max_length=60)
    # Lengths are deliberately generous here so the service returns a
    # specific structural message (e.g. "GSTIN must be exactly 15 characters")
    # instead of a generic schema max-length error.
    gstin: str | None = Field(default=None, max_length=32)
    pan: str | None = Field(default=None, max_length=32)


class ProposalAddress(BaseModel):
    model_config = ConfigDict(extra="forbid")

    line1: str = Field(min_length=1, max_length=255)
    line2: str | None = Field(default=None, max_length=255)
    locality: str | None = Field(default=None, max_length=120)
    district: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    pin: str | None = Field(default=None, max_length=20)
    post_office: str | None = Field(default=None, max_length=120)
    post_office_name: str | None = Field(default=None, max_length=120)


class CentreAddressUpdate(BaseModel):
    """Partial address for centre update requests (cleanup ex-#4).

    Every field is optional: omitted fields keep their current values.
    An explicitly provided field (including null, to clear an optional
    field) is applied; mandatory-field checks still guard required values.
    """

    model_config = ConfigDict(extra="forbid")

    line1: str | None = Field(default=None, min_length=1, max_length=255)
    line2: str | None = Field(default=None, max_length=255)
    locality: str | None = Field(default=None, max_length=120)
    district: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    pin: str | None = Field(default=None, max_length=20)
    post_office: str | None = Field(default=None, max_length=120)
    post_office_name: str | None = Field(default=None, max_length=120)


class ProposalLocation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class ProposalCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    submission_id: UUID
    requested_by_phone: str | None = Field(default=None, max_length=24)
    centre: ProposalCentre
    address: ProposalAddress
    location: ProposalLocation | None = None
    duplicate_candidate_id: UUID | None = None
    reason: str | None = Field(default=None, max_length=2000)
    # MDA-103: returned request being resubmitted (optional; inferred when clear).
    supersedes_request_id: UUID | None = None


class UpdateRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requested_by_phone: str | None = Field(default=None, max_length=24)
    changes: dict[str, Any] = Field(default_factory=dict)
    address: CentreAddressUpdate | None = None
    # Optional corrected map location (e.g. resolved from the PIN code);
    # applied to the centre and its address when the request is approved.
    location: ProposalLocation | None = None
    reason: str | None = Field(default=None, max_length=2000)
    supersedes_request_id: UUID | None = None


class ReadinessCheckOut(BaseModel):
    key: str
    label: str
    status: Literal["ok", "warning", "blocked"]
    detail: str | None = None


class ReadinessDuplicateOut(BaseModel):
    centre_id: UUID
    centre_name: str
    centre_code: str | None = None
    score: float
    reasons: list[str] = Field(default_factory=list)


class ChangeRequestReadinessOut(BaseModel):
    ready: bool
    blockers: list[str] = Field(default_factory=list)
    checks: list[ReadinessCheckOut] = Field(default_factory=list)
    duplicates: list[ReadinessDuplicateOut] = Field(default_factory=list)
    duplicate_candidate_id: UUID | None = None
    current_centre_version: int | None = None
    expected_centre_version: int | None = None


class SubmissionSummaryOut(BaseModel):
    """Safe, non-PII submission summary for queue rows (MDA-079/MDA-102)."""

    id: UUID
    message_id: str
    kind: str
    status: str
    received_at: datetime
    attachment_count: int = 0


class ProposalOut(BaseModel):
    id: UUID
    centre_id: UUID | None = None
    kind: str
    status: str
    previous_values: dict[str, Any] | None = None
    proposed_values: dict[str, Any]
    reason: str | None = None
    requester_user_id: UUID
    requester_name: str | None = None
    requester_phone: str | None = None
    submission_id: UUID | None = None
    reviewer_user_id: UUID | None = None
    reviewer_name: str | None = None
    decision_comment: str | None = None
    created_at: datetime
    decided_at: datetime | None = None
    # G09 / MDA-096: duplicate resolution trail (request flag + resolved link).
    duplicate_candidate_id: UUID | None = None
    duplicate_of_centre_id: UUID | None = None
    # G09 / MDA-078/090/097: populated on the pending request detail.
    readiness: ChangeRequestReadinessOut | None = None
    # G09 P1 batch: row facts, ageing, tax/diff and returned-loop context.
    age_hours: float | None = None
    evidence_count: int = 0
    submission_summary: SubmissionSummaryOut | None = None
    supersedes_request_id: UUID | None = None
    superseded_by_request_id: UUID | None = None
    # G09 / MDA-083: pending queue position and next item for reviewers
    # (detail response only; list rows leave these null).
    queue_position: int | None = None
    queue_total: int | None = None
    next_pending_request_id: UUID | None = None


class CentreAddressOut(BaseModel):
    id: UUID
    line1: str
    line2: str | None = None
    locality: str | None = None
    district: str | None = None
    state: str | None = None
    pin: str | None = None
    post_office: str | None = None
    post_office_name: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    verification_status: str


class CentreOut(BaseModel):
    id: UUID
    centre_name: str
    centre_code: str | None = None
    owner_name: str | None = None
    contact_name: str | None = None
    phones: list[str] = Field(default_factory=list)
    services: list[str] = Field(default_factory=list)
    working_hours: str | None = None
    gstin: str | None = None
    pan_masked: str | None = None
    status: str
    version: int
    latitude: float | None = None
    longitude: float | None = None
    address: CentreAddressOut
    approved_at: datetime
    updated_at: datetime


class CentreList(BaseModel):
    items: list[CentreOut]
    next_cursor: str | None = None
    # RM-054: filtered total across all pages for honest "Showing X-Y of Z".
    total_count: int | None = None


class ContactVerificationIssue(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phone: str = Field(min_length=6, max_length=24)


class ContactVerificationVerify(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class ContactVerificationOut(BaseModel):
    centre_id: UUID
    status: str
    verified: bool
    masked_phone: str | None = None
    verified_at: datetime | None = None
    expires_at: datetime | None = None
    attempts_remaining: int | None = None
    allowed_actions: list[str] = Field(default_factory=list)
    # Returned only when VERIFICATION_EXPOSE_CODE is on (pilot/tests).
    code: str | None = None


class ChangeRequestList(BaseModel):
    items: list[ProposalOut]
    next_cursor: str | None = None
    # G09 / MDA-073: scoped request counts per status for the queue tabs.
    counts: dict[str, int] = Field(default_factory=dict)


class DecisionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal[
        "approve", "reject", "return", "link_duplicate", "reject_duplicate"
    ]
    comment: str | None = Field(default=None, max_length=2000)
    reviewer_phone: str | None = Field(default=None, max_length=24)
    # G09 / MDA-096: existing centre for Link / Reject as duplicate and the
    # explicit acknowledgement required to approve past a duplicate match.
    duplicate_centre_id: UUID | None = None
    duplicate_acknowledged: bool = False


class DecisionResponse(BaseModel):
    request: ProposalOut
    centre_id: UUID | None = None
    duplicate_of_centre_id: UUID | None = None


class ChangeRequestFilter(BaseModel):
    status: ChangeRequestStatus = ChangeRequestStatus.PENDING
    kind: ChangeRequestKind | None = None
    centre_id: UUID | None = None
