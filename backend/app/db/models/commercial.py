from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    CHAR,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, JSONType, TimestampMixin, utcnow

# Singleton row primary key for the company tax profile.
COMPANY_TAX_PROFILE_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")


class CompanyTaxProfile(Base):
    """Single-row company GST identity used for quotation tax and PDFs.

    The profile overrides the environment-backed company tax settings. Only
    one row is kept; the service always reads/updates the singleton key.
    """

    __tablename__ = "company_tax_profile"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=COMPANY_TAX_PROFILE_ID
    )
    legal_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    state_code: Mapped[str] = mapped_column(CHAR(2), nullable=False)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class CommercialRelease(Base):
    """Minimal BR-14 release control for chargeable parts.

    A quotation and customer PO reference are recorded by an approver before a
    chargeable material can be proposed. The full quotation/PDF/register module
    remains MOD-04; this table is the gate that prevents ungated parts.
    """

    __tablename__ = "commercial_releases"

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
    quotation_ref: Mapped[str] = mapped_column(String(80), nullable=False)
    po_ref: Mapped[str] = mapped_column(String(80), nullable=False)
    quotation_amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    po_amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="approved", nullable=False)
    released_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    released_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class QuotationNumberCounter(Base):
    """Per-financial-year quotation numbering (MOD-04 TRD-11).

    A counter row per Indian financial year (April-March, keyed by the year
    it starts in) allocated under row lock at issue time. Portable across
    SQLite (tests) and PostgreSQL (production), unlike a native SEQUENCE.
    """

    __tablename__ = "quotation_number_counters"

    financial_year_start: Mapped[int] = mapped_column(Integer, primary_key=True)
    last_sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Quotation(TimestampMixin, Base):
    """GST quotation aggregate (MOD-04 Slice A, US-005/TRD-11).

    Status machine (T14): draft -> pending_approval -> commercial_approved ->
    inventory_verified -> issued -> accepted | rejected | expired; rejection
    at the Accounts or inventory gate returns to draft. ``number`` is
    allocated once at formal issuance (send-for-acceptance) and is inherited
    by revisions, so uniqueness is ``(number, version)``. Totals are always
    server-computed in paise (see app/finance/gst.py); ``contingency_paise``
    sits outside the GST base and is added after tax (T14/D6).
    """

    __tablename__ = "quotations"
    __table_args__ = (
        UniqueConstraint("number", "version", name="uq_quotations_number_version"),
        Index("ix_quotations_status_created", "status", "created_at"),
        Index("ix_quotations_centre_created", "centre_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    number: Mapped[str | None] = mapped_column(String(30), nullable=True)
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    centre_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("centres.id"), nullable=False, index=True
    )
    crm_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    engineer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", index=True)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    subtotal_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    discount_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    taxable_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cgst_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sgst_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    igst_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tax_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # T14/D6: contingency is outside the GST base (no HSN/SAC or rate) and is
    # added after tax to total_paise. Web preparers only; never from mobile.
    contingency_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # T14/D3: latest point-in-time stock verification (approve or return) with
    # its per-line requested/available/shortage snapshot. Informational only —
    # verification never reserves, holds or deducts stock.
    stock_verification: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    customer_gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    place_of_supply_state_code: Mapped[str | None] = mapped_column(String(2), nullable=True)
    terms: Mapped[str | None] = mapped_column(Text, nullable=True)
    # CQW/Step 5 (D-CQW-04): field-captured internal context for web roles
    # only. Never embedded in the issued PDF, never shown to the customer,
    # not rendered on Android after submit. Optional free text.
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    # G12/RM-045: customer rejection rationale captured on issued -> rejected.
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    # MDA-113: revision chain; an amended draft points at the issued/expired
    # source quotation it was copied from. The source stays retained and is
    # marked superseded in the register/contract via this link.
    parent_quotation_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("quotations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    issued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Slice B PDF state: not_generated -> pending -> ready | failed(pending retry).
    pdf_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="not_generated", index=True
    )
    pdf_storage_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    pdf_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    pdf_template_version: Mapped[str | None] = mapped_column(String(40), nullable=True)
    pdf_error_code: Mapped[str | None] = mapped_column(String(80), nullable=True)
    pdf_generated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )

    lines: Mapped[list["QuotationLine"]] = relationship(
        "QuotationLine",
        back_populates="quotation",
        cascade="all, delete-orphan",
        order_by="QuotationLine.line_no",
    )


class QuotationLine(TimestampMixin, Base):
    __tablename__ = "quotation_lines"
    __table_args__ = (
        UniqueConstraint("quotation_id", "line_no", name="uq_quotation_lines_no"),
        CheckConstraint("quantity > 0", name="ck_quotation_lines_quantity_positive"),
        CheckConstraint("rate_paise >= 0", name="ck_quotation_lines_rate_nonnegative"),
        CheckConstraint("discount_paise >= 0", name="ck_quotation_lines_discount_nonnegative"),
        CheckConstraint("gst_rate_bp >= 0 AND gst_rate_bp <= 10000", name="ck_quotation_lines_gst_rate"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    quotation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("quotations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    line_no: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(String(10), nullable=False)  # service | part
    material_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("materials.id"), nullable=True
    )
    # T13/AND-03: billable Service Master link. When present the server has
    # filled description/hsn_sac/rate/gst_rate_bp from service_catalogue.
    service_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("service_catalogue.id"), nullable=True
    )
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    hsn_sac: Mapped[str | None] = mapped_column(String(20), nullable=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    rate_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    discount_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gst_rate_bp: Mapped[int] = mapped_column(Integer, nullable=False)
    line_total_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tax_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    quotation: Mapped["Quotation"] = relationship("Quotation", back_populates="lines")


class CommercialDeliveryEvent(TimestampMixin, Base):
    """Append-only quotation delivery log (MOD-04 Slice B, TRD-13).

    One row per send attempt (resend = new row). Interim channel is a
    signed link issued to the sender; email rows join when the PD-11
    provider lands. Recipient is stored masked/display-safe only.
    """

    __tablename__ = "commercial_delivery_events"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    quotation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("quotations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    channel: Mapped[str] = mapped_column(String(20), nullable=False)
    recipient_masked: Mapped[str | None] = mapped_column(String(120), nullable=True)
    sender_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    provider: Mapped[str | None] = mapped_column(String(40), nullable=True)
    provider_message_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="sent", index=True)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PurchaseOrder(TimestampMixin, Base):
    """Customer purchase order against a quotation (MOD-04 Slice A, US-009).

    Status: draft -> approved | rejected. ``value_paise`` is server-computed
    from PO lines (taxable + tax); mismatch against the quotation total is
    enforced at approval time (exception path), not silently at capture.
    """

    __tablename__ = "purchase_orders"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    quotation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("quotations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    po_number: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    po_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    value_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    billing_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    delivery_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    pan: Mapped[str | None] = mapped_column(String(10), nullable=True)
    gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    contact: Mapped[str | None] = mapped_column(String(200), nullable=True)
    terms: Mapped[str | None] = mapped_column(Text, nullable=True)
    document_attachment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("attachments.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", index=True)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    exception_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )

    lines: Mapped[list["PurchaseOrderLine"]] = relationship(
        "PurchaseOrderLine",
        back_populates="purchase_order",
        cascade="all, delete-orphan",
        order_by="PurchaseOrderLine.line_no",
    )


class PurchaseOrderLine(TimestampMixin, Base):
    __tablename__ = "purchase_order_lines"
    __table_args__ = (
        UniqueConstraint("po_id", "line_no", name="uq_po_lines_no"),
        CheckConstraint("quantity > 0", name="ck_po_lines_quantity_positive"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    po_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("purchase_orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    line_no: Mapped[int] = mapped_column(Integer, nullable=False)
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    hsn_sac: Mapped[str | None] = mapped_column(String(20), nullable=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    rate_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    discount_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gst_rate_bp: Mapped[int] = mapped_column(Integer, nullable=False)
    taxable_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tax_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    purchase_order: Mapped["PurchaseOrder"] = relationship(
        "PurchaseOrder", back_populates="lines"
    )


class PartsRelease(TimestampMixin, Base):
    """Per-line parts release decision (MOD-04 Slice A, TRD-16 lite).

    Created only after the quotation is Accepted and the PO Approved (or an
    audited warranty/AMC/goodwill exception). The inventory guard accepts a
    chargeable material on a ticket once a release row covers that material;
    cumulative quantity enforcement against the quoted line happens here.
    """

    __tablename__ = "parts_releases"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    quotation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    purchase_order_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("purchase_orders.id", ondelete="SET NULL"), nullable=True
    )
    quotation_line_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("quotation_lines.id", ondelete="CASCADE"), nullable=False
    )
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("materials.id"), nullable=False, index=True
    )
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="approved", index=True)
    exception_type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    exception_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Slice C hardening: blocked attempts are recorded (never consume the
    # quoted quantity); reversals are compensating rows pointing at the
    # approved row they undo (originals are never mutated/deleted).
    blocked_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    reversal_of_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("parts_releases.id", ondelete="SET NULL"), nullable=True
    )
    reversal_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    released_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    released_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    # T15: set in the same transaction as the ``issued`` ledger movement that
    # deducts stock once for this release. NULL marks pre-T15 (legacy) releases
    # and blocked/reversal rows, which keep the old consumption-at-approval path.
    stock_posted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class CommercialOutboxEvent(Base):
    """Transactional outbox for COM domain events (MOD-04 Slice C).

    Rows are written in the same transaction as the state change they
    describe, with payloads shaped exactly to the frozen event schemas
    (contracts/events/*.schema.json). ``pending`` until the dispatcher
    publishes them; publication is gated by
    ``settings.commercial_events_enabled`` because the four families stay
    blocked on unevidenced D-03 conditions in the event registry.
    """

    __tablename__ = "commercial_outbox_events"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    event_type: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    ordering_key: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    payload: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
