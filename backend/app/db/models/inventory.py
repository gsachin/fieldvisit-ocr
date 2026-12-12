from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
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
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, utcnow
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType


def _enum(enum_cls, name: str, length: int) -> SAEnum:
    return SAEnum(
        enum_cls,
        native_enum=False,
        length=length,
        create_constraint=True,
        name=name,
        values_callable=lambda cls: [item.value for item in cls],
    )


class StockLocation(TimestampMixin, Base):
    """Physical or virtual stock-holding location (US-002, TRD-02).

    ``kind`` is stores (warehouse), van (mobile stock) or engineer (personal
    kit). Locations are never deleted; deactivation is the only removal and
    historical ledger rows keep their reference (TAC-3).
    """

    __tablename__ = "stock_locations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(String(20), default="stores", nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Material(TimestampMixin, Base):
    __tablename__ = "materials"
    # US-003: canonical barcode is unique when present (partial index; parts
    # without a barcode are unaffected).
    __table_args__ = (
        Index(
            "ix_materials_barcode_canonical",
            "barcode",
            unique=True,
            sqlite_where=text("barcode IS NOT NULL"),
            postgresql_where=text("barcode IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    unit: Mapped[str] = mapped_column(String(20), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Display hint retained for legacy rows; the FK is the ledger default.
    default_stock_location: Mapped[str | None] = mapped_column(String(120), nullable=True)
    default_location_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_locations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    category: Mapped[str | None] = mapped_column(String(80), nullable=True)
    unit_price_minor: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # MOD-04 master-data (D-05 extract fills these; nullable until then).
    hsn_sac: Mapped[str | None] = mapped_column(String(20), nullable=True)
    gst_rate_bp: Mapped[int | None] = mapped_column(Integer, nullable=True)
    part_number: Mapped[str | None] = mapped_column(String(80), nullable=True)
    barcode: Mapped[str | None] = mapped_column(String(80), nullable=True)


class InventoryTransaction(TimestampMixin, Base):
    __tablename__ = "inventory_transactions"
    # Signed ledger (#32): only adjustments may carry a negative quantity.
    __table_args__ = (
        CheckConstraint(
            "quantity <> 0 AND (quantity > 0 OR transaction_type = 'adjustment')",
            name="ck_inventory_quantity_positive",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("materials.id"), nullable=False, index=True
    )
    ticket_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tickets.id", ondelete="SET NULL"), nullable=True, index=True
    )
    transaction_type: Mapped[InventoryTxnType] = mapped_column(
        _enum(InventoryTxnType, "inventory_txn_type", 20), nullable=False
    )
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit: Mapped[str] = mapped_column(String(20), nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence_attachment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("attachments.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[InventoryTxnStatus] = mapped_column(
        _enum(InventoryTxnStatus, "inventory_txn_status", 20),
        default=InventoryTxnStatus.PROPOSED,
        nullable=False,
        index=True,
    )
    submitted_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    stock_location: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # US-002: reference to the location master. The free-text column above is
    # kept during the expand/contract migration and always mirrors the code.
    location_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_locations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    # MOD-04 Slice C: the approved parts release this consumption draws on
    # (negative-signed quantities only; legacy-gate transactions stay NULL).
    parts_release_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("parts_releases.id", ondelete="SET NULL"), nullable=True
    )
