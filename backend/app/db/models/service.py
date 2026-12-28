from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, JSONType, TimestampMixin, utcnow
from app.db.models.enums import ApprovalState, TicketStatus


def _enum(enum_cls, name: str, length: int) -> SAEnum:
    return SAEnum(
        enum_cls,
        native_enum=False,
        length=length,
        create_constraint=True,
        name=name,
        values_callable=lambda cls: [item.value for item in cls],
    )


class ServiceType(TimestampMixin, Base):
    __tablename__ = "service_types"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    requires_approval: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    checklist: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)

    @classmethod
    def seed_rows(cls) -> list[dict[str, object]]:
        return [
            {"code": "amc", "label": "AMC", "requires_approval": True},
            {"code": "preventive", "label": "Regular / preventive service", "requires_approval": True},
            {"code": "ad_hoc", "label": "Ad-hoc service", "requires_approval": True},
            {"code": "breakdown", "label": "Breakdown", "requires_approval": True},
            {"code": "business_development", "label": "Business development", "requires_approval": False},
            {"code": "other", "label": "Other", "requires_approval": True},
        ]


class ServiceCatalogue(TimestampMixin, Base):
    """T13/AND-03: billable Service Master for quotation service lines.

    Deliberately separate from ``service_types`` (ticket-purpose labels with no
    commercial fields). A quotation line referencing ``service_id`` snapshots
    the description, SAC/HSN, standard charge and GST rate from this table at
    write time; the client never supplies them (D1: the server prices).
    """

    __tablename__ = "service_catalogue"
    __table_args__ = (
        CheckConstraint(
            "standard_charge_paise >= 0",
            name="ck_service_catalogue_charge_nonnegative",
        ),
        CheckConstraint(
            "gst_rate_bp >= 0 AND gst_rate_bp <= 10000",
            name="ck_service_catalogue_gst_rate",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    sac_code: Mapped[str | None] = mapped_column(String(20), nullable=True)
    standard_charge_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gst_rate_bp: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Ticket(TimestampMixin, Base):
    __tablename__ = "tickets"
    __table_args__ = (
        CheckConstraint(
            "feedback_rating IS NULL OR (feedback_rating >= 1 AND feedback_rating <= 5)",
            name="ck_tickets_feedback_rating",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    centre_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("centres.id"), nullable=False, index=True
    )
    equipment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("equipment.id", ondelete="SET NULL"), nullable=True
    )
    visitor_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    service_type_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("service_types.id"), nullable=False
    )
    status: Mapped[TicketStatus] = mapped_column(
        _enum(TicketStatus, "ticket_status", 30),
        default=TicketStatus.DRAFT,
        nullable=False,
        index=True,
    )
    approval_state: Mapped[ApprovalState] = mapped_column(
        _enum(ApprovalState, "approval_state", 20),
        default=ApprovalState.NOT_REQUIRED,
        nullable=False,
    )
    # MW-02 / DEC-04: customer-billable consumption requires a parts release;
    # warranty/contract/internal tickets are non-billable for the gate.
    billing_mode: Mapped[str] = mapped_column(
        String(30),
        default="customer_billable",
        server_default="customer_billable",
        nullable=False,
    )
    manager_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    location_lat: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    location_lon: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    location_accuracy: Mapped[Decimal | None] = mapped_column(Numeric(8, 2), nullable=True)
    location_shared_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    completion_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    feedback_rating: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    feedback_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    # US-013 close-job outcome (complete | incomplete | under_observation |
    # parts_awaited). Non-complete outcomes keep the ticket open.
    job_outcome: Mapped[str | None] = mapped_column(String(30), nullable=True, index=True)
    job_outcome_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    follow_up_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    outcome_recorded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    outcome_recorded_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class TicketEvent(Base):
    __tablename__ = "ticket_events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    event_type: Mapped[str] = mapped_column(String(30), nullable=False)
    from_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    to_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    payload: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )


class ServiceReport(Base):
    __tablename__ = "service_reports"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("tickets.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    report_number: Mapped[str] = mapped_column(
        String(40), unique=True, nullable=False, index=True
    )
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="issued", nullable=False)
    snapshot: Mapped[dict] = mapped_column(JSONType, nullable=False)
    customer_signature_name: Mapped[str] = mapped_column(String(200), nullable=False)
    customer_signature_ref: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )
    generated_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )
    # US-012 PDF lifecycle: not_generated -> pending -> ready (failed renders
    # stay pending with an error code for retry; the report itself is issued
    # at completion regardless). Signed customer copy is stored separately
    # and never replaces the generated system PDF.
    pdf_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="not_generated", index=True
    )
    pdf_storage_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    pdf_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    pdf_template_version: Mapped[str | None] = mapped_column(String(40), nullable=True)
    pdf_error_code: Mapped[str | None] = mapped_column(String(80), nullable=True)
    pdf_generated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    signed_storage_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    signed_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    signed_uploaded_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    signed_uploaded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ServiceReportVersion(Base):
    """Append-only snapshot versions of a service report (US-013).

    Version 1 is backfilled from the report's original snapshot on first
    amendment; each manager amendment adds a row. The report's own
    ``snapshot`` column remains the originally issued snapshot.
    """

    __tablename__ = "service_report_versions"
    __table_args__ = (
        UniqueConstraint("report_id", "version", name="uq_service_report_versions_number"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    report_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("service_reports.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot: Mapped[dict] = mapped_column(JSONType, nullable=False)
    amendment_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    # R-01: the rendered artifact for this version. Captured when the version
    # is superseded by an amendment; storage is content-addressed so the bytes
    # remain available. Retained for the 5-year record period (NFR-10); no
    # automatic purge is implemented.
    pdf_storage_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    pdf_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    pdf_template_version: Mapped[str | None] = mapped_column(String(40), nullable=True)
    pdf_generated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class VerificationCode(Base):
    __tablename__ = "verification_codes"
    __table_args__ = (
        CheckConstraint("attempts >= 0", name="ck_verification_attempts"),
        CheckConstraint(
            "max_attempts >= 1 AND max_attempts <= 10", name="ck_verification_max_attempts"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tickets.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    centre_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("centres.id"), nullable=False
    )
    code_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    hmac_key_id: Mapped[str] = mapped_column(String(64), nullable=False, default="dev-hmac-v1")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_attempts: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    result: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # D-04 customer delivery state. `masked_recipient` holds last-3-digits
    # display text only - never the full customer phone on this row's API.
    delivery_channel: Mapped[str | None] = mapped_column(String(20), nullable=True)
    delivery_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="not_applicable"
    )
    masked_recipient: Mapped[str | None] = mapped_column(String(20), nullable=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
