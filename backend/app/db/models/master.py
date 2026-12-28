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
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, JSONType, TimestampMixin, utcnow
from app.db.models.enums import (
    AddressSource,
    AddressVerification,
    CentreStatus,
    ChangeRequestKind,
    ChangeRequestStatus,
)


def _enum(enum_cls, name: str, length: int) -> SAEnum:
    return SAEnum(
        enum_cls,
        native_enum=False,
        length=length,
        create_constraint=True,
        name=name,
        values_callable=lambda cls: [item.value for item in cls],
    )


class Address(TimestampMixin, Base):
    __tablename__ = "addresses"
    __table_args__ = (
        CheckConstraint(
            "pin IS NULL OR length(pin) = 6", name="ck_addresses_pin_length"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    line1: Mapped[str] = mapped_column(String(255), nullable=False)
    line2: Mapped[str | None] = mapped_column(String(255), nullable=True)
    locality: Mapped[str | None] = mapped_column(String(120), nullable=True)
    district: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    pin: Mapped[str | None] = mapped_column(String(10), nullable=True, index=True)
    post_office: Mapped[str | None] = mapped_column(String(120), nullable=True)
    post_office_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    source: Mapped[AddressSource] = mapped_column(
        _enum(AddressSource, "address_source", 20),
        default=AddressSource.MANUAL,
        nullable=False,
    )
    verification_status: Mapped[AddressVerification] = mapped_column(
        _enum(AddressVerification, "address_verification", 20),
        default=AddressVerification.UNVERIFIED,
        nullable=False,
    )


class Centre(TimestampMixin, Base):
    __tablename__ = "centres"
    __table_args__ = (
        # T8/WEB-04: case-insensitive uniqueness for supplied/generated codes.
        Index(
            "uq_centres_centre_code_lower",
            text("lower(centre_code)"),
            unique=True,
            sqlite_where=text("centre_code IS NOT NULL"),
            postgresql_where=text("centre_code IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    centre_name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    centre_code: Mapped[str | None] = mapped_column(
        String(60), unique=True, nullable=True, index=True
    )
    owner_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    contact_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # MOD-04 customer tax identity (validated format; PAN masked in APIs).
    gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    pan: Mapped[str | None] = mapped_column(String(10), nullable=True)
    phones: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    address_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("addresses.id"), nullable=False, index=True
    )
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    services: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    working_hours: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[CentreStatus] = mapped_column(
        _enum(CentreStatus, "centre_status", 20),
        default=CentreStatus.ACTIVE,
        nullable=False,
        index=True,
    )
    source_submission_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("submissions.id", ondelete="SET NULL"), nullable=True
    )
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    approved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # R-03: the one verified primary contact for customer delivery. Cached on
    # the centre so the delivery path stays a single row read; any edit to
    # `phones` that removes it clears these columns and forces re-verification.
    primary_contact_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    primary_contact_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    primary_contact_verified_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    address: Mapped[Address] = relationship("Address", lazy="joined")


class CentreCodeCounter(Base):
    """T8/WEB-04: per-state sequence for generated centre codes.

    A row is locked (SELECT ... FOR UPDATE) and incremented inside the same
    transaction as the centre approval, mirroring QuotationNumberCounter.
    """

    __tablename__ = "centre_code_counters"

    state_code: Mapped[str] = mapped_column(String(2), primary_key=True)
    last_sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class CentreContactVerification(TimestampMixin, Base):
    """R-03: append-only attempts to verify a centre's primary contact.

    The code is stored only as an HMAC (same policy as ticket verification);
    delivery goes through the outbox with AES-GCM ciphertext and is decrypted
    in the dispatcher. A successful row sets the centre cache columns.
    """

    __tablename__ = "centre_contact_verifications"
    __table_args__ = (
        Index(
            "ix_centre_contact_verifications_centre_status",
            "centre_id",
            "status",
        ),
        # At most one pending code per centre.
        Index(
            "ux_centre_contact_verifications_pending",
            "centre_id",
            unique=True,
            sqlite_where=text("status = 'pending'"),
            postgresql_where=text("status = 'pending'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    centre_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("centres.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    code_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    hmac_key_id: Mapped[str] = mapped_column(
        String(64), nullable=False, default="dev-hmac-v1"
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_attempts: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="pending", nullable=False, index=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    request_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    delivery_status: Mapped[str] = mapped_column(
        String(20), default="queued", nullable=False
    )
    delivered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class CentreChangeRequest(TimestampMixin, Base):
    __tablename__ = "centre_change_requests"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    centre_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("centres.id", ondelete="SET NULL"), nullable=True, index=True
    )
    kind: Mapped[ChangeRequestKind] = mapped_column(
        _enum(ChangeRequestKind, "change_request_kind", 20), nullable=False
    )
    previous_values: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    proposed_values: Mapped[dict] = mapped_column(JSONType, nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    requester_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    submission_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("submissions.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[ChangeRequestStatus] = mapped_column(
        _enum(ChangeRequestStatus, "change_request_status", 20),
        default=ChangeRequestStatus.PENDING,
        nullable=False,
        index=True,
    )
    reviewer_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    decision_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    centre: Mapped[Centre | None] = relationship(
        "Centre",
        lazy="joined",
        foreign_keys="CentreChangeRequest.centre_id",
    )
    # MDA-096: when a create request is resolved against an existing centre
    # (linked as duplicate or rejected as duplicate) record that centre here.
    # It is a plain FK column (no relationship) so the row lock in decide()
    # stays scoped to centre_change_requests (RM-018).
    duplicate_of_centre_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("centres.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    # MDA-103: returned request that this fresh request replaces/resubmits.
    supersedes_request_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("centre_change_requests.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )


class EquipmentModel(TimestampMixin, Base):
    __tablename__ = "models"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    product_code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    brand: Mapped[str | None] = mapped_column(String(120), nullable=True)
    family: Mapped[str | None] = mapped_column(String(120), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    public_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    website_published: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Equipment(TimestampMixin, Base):
    __tablename__ = "equipment"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    centre_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("centres.id"), nullable=False, index=True
    )
    make: Mapped[str | None] = mapped_column(String(120), nullable=True)
    model_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("models.id", ondelete="SET NULL"), nullable=True, index=True
    )
    model_text: Mapped[str | None] = mapped_column(String(200), nullable=True)
    serial_number: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    asset_ref: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    model_review_state: Mapped[str] = mapped_column(
        String(20), default="not_required", nullable=False, index=True
    )
    model_review_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    model_reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    model_reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    install_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    warranty_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    # MDA-292: who recorded the equipment (review queue context); backfilled
    # from the earliest equipment.created audit row when available.
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    meta: Mapped[dict] = mapped_column("metadata", JSONType, default=dict, nullable=False)
