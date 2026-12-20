from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CHAR,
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
from sqlalchemy.orm import Mapped, mapped_column, relationship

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
    # R-05: engineer kits are linked to a user; van/store locations can point
    # at the stores row that acts as their warehouse.
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    warehouse_location_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_locations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )


class Material(TimestampMixin, Base):
    __tablename__ = "materials"
    # US-003: canonical barcode is unique when present (partial index; parts
    # without a barcode are unaffected).
    # MM-B / D-05: a part number is unique when present (MOD-03 INV-01).
    __table_args__ = (
        Index(
            "ix_materials_barcode_canonical",
            "barcode",
            unique=True,
            sqlite_where=text("barcode IS NOT NULL"),
            postgresql_where=text("barcode IS NOT NULL"),
        ),
        Index(
            "ix_materials_part_number_unique",
            "part_number",
            unique=True,
            sqlite_where=text("part_number IS NOT NULL"),
            postgresql_where=text("part_number IS NOT NULL"),
        ),
        # MW-03: zero-stock read model looks up active materials by default
        # location without scanning inactive rows.
        Index(
            "ix_materials_active_default_location",
            "active",
            "default_location_id",
        ),
        CheckConstraint(
            "minimum_level IS NULL OR minimum_level >= 0",
            name="ck_materials_minimum_level_non_negative",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    unit: Mapped[str] = mapped_column(String(20), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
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
    # MM-B (DG-MM-03): material-level minimum stock threshold.
    minimum_level: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    # MM-B/C (DG-MM-02): image bytes live in private object storage; only the
    # key and integrity metadata are stored on the master row.
    image_storage_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    image_mime: Mapped[str | None] = mapped_column(String(100), nullable=True)
    image_sha256: Mapped[str | None] = mapped_column(CHAR(64), nullable=True)
    image_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # US-004: serialised parts require a serial on every non-adjustment move.
    serialised: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # R-04: the FK is authoritative; the legacy string is a fallback only.
    default_location: Mapped["StockLocation | None"] = relationship(
        "StockLocation", foreign_keys=[default_location_id]
    )


class InventoryTransaction(TimestampMixin, Base):
    __tablename__ = "inventory_transactions"
    # Signed ledger (#32): only adjustments may carry a negative quantity.
    __table_args__ = (
        CheckConstraint(
            "quantity <> 0 AND (quantity > 0 OR transaction_type = 'adjustment')",
            name="ck_inventory_quantity_positive",
        ),
        # DG-MM-01: the condition of the stock being moved. Legacy rows are
        # backfilled by type/sign in migration 0026.
        CheckConstraint(
            "condition IN ('new', 'used')",
            name="ck_inventory_txn_condition",
        ),
        # US-004: a used serial is unique within a centre. Returned/replaced
        # rows are exempt so a failed part can be replaced and re-stocked.
        Index(
            "ux_inventory_used_serial_centre",
            "centre_id",
            "part_serial",
            unique=True,
            sqlite_where=text(
                "transaction_type = 'used' AND part_serial IS NOT NULL "
                "AND status <> 'rejected'"
            ),
            postgresql_where=text(
                "transaction_type = 'used' AND part_serial IS NOT NULL "
                "AND status <> 'rejected'"
            ),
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
    # DG-MM-01: new vs used/collected stock. `new_quantity` is net new stock;
    # `used_quantity` is the used/collected flow (see services/inventory.py).
    condition: Mapped[str] = mapped_column(String(10), nullable=False)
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
    # US-002: reference to the location master (R-04 contract complete).
    location_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_locations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    # US-004: denormalised from the ticket so the used-serial unique index is
    # scoped to a centre without a join. Backfilled in migration 0018.
    centre_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("centres.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    part_serial: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    # R-04: the FK is authoritative; the legacy string is a fallback only.
    location: Mapped["StockLocation | None"] = relationship(
        "StockLocation", foreign_keys=[location_id]
    )
    # MOD-04 Slice C: the approved parts release this consumption draws on
    # (negative-signed quantities only; legacy-gate transactions stay NULL).
    parts_release_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("parts_releases.id", ondelete="SET NULL"), nullable=True
    )


class InventoryBalance(TimestampMixin, Base):
    """Materialised availability projection (F-03 follow-up).

    Derived from the append-only ledger and maintained in the same transaction
    as every status change; the ledger remains the source of truth. Rows are
    keyed by material + the resolved location FK. A ``NULL`` location is the
    "unresolved" bucket (legacy free-text rows) so historical stock stays
    visible instead of disappearing. ``held`` is never stored here: active
    holds are aggregated live and only reduce ``available``.
    """

    __tablename__ = "inventory_balances"
    __table_args__ = (
        Index(
            "ux_inventory_balances_material_location",
            "material_id",
            "location_id",
            unique=True,
        ),
        # PostgreSQL/SQLite treat NULLs as distinct, so the unique index above
        # does not constrain the unresolved bucket; this partial index keeps it
        # at one row per material.
        Index(
            "ux_inventory_balances_material_unassigned",
            "material_id",
            unique=True,
            sqlite_where=text("location_id IS NULL"),
            postgresql_where=text("location_id IS NULL"),
        ),
        Index(
            "ix_inventory_balances_location_material",
            "location_id",
            "material_id",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("materials.id"), nullable=False, index=True
    )
    location_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("stock_locations.id"), nullable=True
    )
    on_hand: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, default=Decimal("0"), server_default="0"
    )
    new_quantity: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, default=Decimal("0"), server_default="0"
    )
    used_quantity: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, default=Decimal("0"), server_default="0"
    )
    # Raw signed sum of proposed rows; ``proposed`` stays a read-time rule.
    proposed_signed: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, default=Decimal("0"), server_default="0"
    )
    last_activity_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class InventoryHold(TimestampMixin, Base):
    """Reserved stock (US-004): a quantity held for a source until expiry.

    Holds are released explicitly or lazily expired on the next hold/
    availability read. They reduce ``available`` but never change on-hand.
    """

    __tablename__ = "inventory_holds"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_inventory_holds_quantity"),
        Index(
            "ix_inventory_holds_material_location_status",
            "material_id",
            "location_id",
            "status",
        ),
        Index("ix_inventory_holds_expires_at", "expires_at"),
        # F-03 follow-up: lazy expiry filters on status + expiry so the common
        # read scans zero rows instead of every active hold.
        Index("ix_inventory_holds_status_expires_at", "status", "expires_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("materials.id", ondelete="CASCADE"), nullable=False, index=True
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("stock_locations.id"), nullable=False, index=True
    )
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    source_type: Mapped[str] = mapped_column(String(30), default="manual", nullable=False)
    source_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False, index=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    release_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
