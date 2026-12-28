from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    CHAR,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, JSONType, TimestampMixin, utcnow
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
    __table_args__ = (
        # MDA-013: at most one active engineer kit per linked user. Inactive
        # historical kits remain allowed.
        Index(
            "ux_stock_locations_active_engineer_user",
            "user_id",
            unique=True,
            sqlite_where=text(
                "kind = 'engineer' AND active = 1 AND user_id IS NOT NULL"
            ),
            postgresql_where=text(
                "kind = 'engineer' AND active AND user_id IS NOT NULL"
            ),
        ),
    )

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


class MaterialLocationMinimum(TimestampMixin, Base):
    """MW-08/DEC-03: per-location minimum-level override (fallback: material)."""

    __tablename__ = "material_location_minimums"
    __table_args__ = (
        UniqueConstraint(
            "material_id",
            "location_id",
            name="uq_material_location_minimums_material_location",
        ),
        CheckConstraint(
            "minimum_level >= 0",
            name="ck_material_location_minimums_non_negative",
        ),
        Index(
            "ix_material_location_minimums_location_material",
            "location_id",
            "material_id",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("materials.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_locations.id"),
        nullable=False,
        index=True,
    )
    minimum_level: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)


class StockTransfer(TimestampMixin, Base):
    """MW-19: paired stock transfer between two active stock locations."""

    __tablename__ = "stock_transfers"
    __table_args__ = (
        Index("ix_stock_transfers_status_created", "status", "created_at"),
        Index(
            "ix_stock_transfers_source_destination",
            "source_location_id",
            "destination_location_id",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    source_location_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("stock_locations.id"), nullable=False, index=True
    )
    destination_location_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("stock_locations.id"), nullable=False, index=True
    )
    # dispatched | received | cancelled
    status: Mapped[str] = mapped_column(
        String(20), default="dispatched", nullable=False, index=True
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    cancel_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    dispatched_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    dispatched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    received_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    received_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    cancelled_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class StockTransferLine(TimestampMixin, Base):
    """One material+condition line of a stock transfer."""

    __tablename__ = "stock_transfer_lines"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_stock_transfer_lines_quantity"),
        CheckConstraint(
            "in_transit_quantity >= 0",
            name="ck_stock_transfer_lines_in_transit_non_negative",
        ),
        CheckConstraint(
            "condition IN ('new', 'used')",
            name="ck_stock_transfer_lines_condition",
        ),
        Index("ix_stock_transfer_lines_transfer_line", "transfer_id", "line_no"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    transfer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_transfers.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    line_no: Mapped[int] = mapped_column(Integer, nullable=False)
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("materials.id"), nullable=False, index=True
    )
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit: Mapped[str] = mapped_column(String(20), nullable=False)
    condition: Mapped[str] = mapped_column(String(10), nullable=False)
    part_serials: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    # Derived in-transit bucket: quantity while dispatched, 0 after receive/cancel.
    in_transit_quantity: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), default=Decimal("0"), nullable=False
    )
    # First ledger row of the paired out/in movements (all serial rows share
    # transfer_line_id). Plain UUIDs avoid a circular FK with the ledger table.
    out_transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), nullable=True
    )
    in_transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), nullable=True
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
        # MW-04: explicit chargeability and optional standard cost.
        CheckConstraint(
            "cost_price_minor IS NULL OR cost_price_minor >= 0",
            name="ck_materials_cost_price_non_negative",
        ),
        CheckConstraint(
            "(chargeable AND unit_price_minor > 0) OR "
            "(NOT chargeable AND unit_price_minor = 0)",
            name="ck_materials_chargeable_price",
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
    # MW-04: chargeable is explicit (never inferred from price at read time).
    # chargeable=true requires unit_price_minor > 0; false requires 0.
    chargeable: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    unit_price_minor: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # MW-04: standard cost in paise for stock valuation; NULL = not set.
    cost_price_minor: Mapped[int | None] = mapped_column(Integer, nullable=True)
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
            "quantity <> 0 AND (quantity > 0 OR transaction_type IN ('adjustment', 'transfer_out'))",
            name="ck_inventory_quantity_positive",
        ),
        # DG-MM-01: the condition of the stock being moved. Legacy rows are
        # backfilled by type/sign in migration 0026.
        CheckConstraint(
            "condition IN ('new', 'used')",
            name="ck_inventory_txn_condition",
        ),
        # MW-04: optional received cost snapshot used by stock valuation.
        CheckConstraint(
            "received_cost_price_minor IS NULL OR received_cost_price_minor >= 0",
            name="ck_inventory_txn_received_cost_non_negative",
        ),
        # US-004: a used serial is unique within a centre. Returned/replaced
        # rows are exempt so a failed part can be replaced and re-stocked.
        # MW-18: supplier receipt lookup/duplicate indexes.
        Index(
            "ix_inventory_txn_supplier_grn",
            "supplier_name",
            "grn_reference",
        ),
        Index(
            "ix_inventory_txn_material_created",
            "material_id",
            "created_at",
        ),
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
        # T15: one non-serialised issue deduction per parts release, and one
        # serialised issue row per (release, serial).
        Index(
            "ux_inventory_issued_release_nonserial",
            "parts_release_id",
            unique=True,
            sqlite_where=text(
                "transaction_type = 'issued' AND parts_release_id IS NOT NULL "
                "AND part_serial IS NULL"
            ),
            postgresql_where=text(
                "transaction_type = 'issued' AND parts_release_id IS NOT NULL "
                "AND part_serial IS NULL"
            ),
        ),
        Index(
            "ux_inventory_issued_release_serial",
            "parts_release_id",
            "part_serial",
            unique=True,
            sqlite_where=text(
                "transaction_type = 'issued' AND parts_release_id IS NOT NULL "
                "AND part_serial IS NOT NULL"
            ),
            postgresql_where=text(
                "transaction_type = 'issued' AND parts_release_id IS NOT NULL "
                "AND part_serial IS NOT NULL"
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
    # MW-04/MW-18: cost snapshot at receipt/opening; NULL falls back to the
    # material's current standard cost when valuing stock.
    received_cost_price_minor: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    # MW-17/DEC-09: trimmed approval note or mandatory reject/withdraw reason
    # recorded with the decision (legacy rows stay NULL).
    decision_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    # MW-18: supplier receipt / GRN references (received rows only).
    supplier_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    grn_reference: Mapped[str | None] = mapped_column(String(80), nullable=True)
    invoice_reference: Mapped[str | None] = mapped_column(String(80), nullable=True)
    invoice_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    grn_line_no: Mapped[str | None] = mapped_column(String(40), nullable=True)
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
    # MW-10: submission-time routing flags (override-needed / no other
    # approver available) exposed to the dashboard pending view.
    override_required: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    no_approver_available: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    # T15: true on used/replaced consumption rows whose stock was already
    # deducted by the linked release's ``issued`` movement. The raw quantity
    # still counts against the release; stock maths treats the row as zero.
    stock_prepaid: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    # R-04: the FK is authoritative; the legacy string is a fallback only.
    location: Mapped["StockLocation | None"] = relationship(
        "StockLocation", foreign_keys=[location_id]
    )
    # MOD-04 Slice C: the approved parts release this consumption draws on
    # (negative-signed quantities only; legacy-gate transactions stay NULL).
    parts_release_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("parts_releases.id", ondelete="SET NULL"), nullable=True
    )
    # MW-02 / DEC-04: for returned movements, the original issue transaction
    # whose consumption/release the return references (optional).
    original_transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("inventory_transactions.id", ondelete="SET NULL"),
        nullable=True,
    )
    # MW-19: paired transfer links. transfer_group_id is the StockTransfer id;
    # transfer_line_id is the StockTransferLine id (nullable on manual rows).
    transfer_group_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_transfers.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    transfer_line_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_transfer_lines.id", ondelete="SET NULL"),
        nullable=True,
    )
    # MW-20: variance adjustments proposed from a cycle-count session/line.
    count_session_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_count_sessions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    count_line_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_count_lines.id", ondelete="SET NULL"),
        nullable=True,
    )


class StockCountSession(TimestampMixin, Base):
    """MW-20: physical stock count session for one active location."""

    __tablename__ = "stock_count_sessions"
    __table_args__ = (
        Index(
            "ix_stock_count_sessions_status_created",
            "status",
            "created_at",
        ),
        Index(
            "ix_stock_count_sessions_location_created",
            "location_id",
            "created_at",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    code: Mapped[str] = mapped_column(
        String(32), unique=True, nullable=False, index=True
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_locations.id"),
        nullable=False,
        index=True,
    )
    # all | category | materials
    scope_type: Mapped[str] = mapped_column(
        String(20), default="all", nullable=False
    )
    scope_category: Mapped[str | None] = mapped_column(
        String(80), nullable=True
    )
    scope_material_ids: Mapped[list] = mapped_column(
        JSONType, default=list, nullable=False
    )
    blind_count: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="1", nullable=False
    )
    # draft | in_progress | submitted | closed | closed_with_rejections | cancelled
    status: Mapped[str] = mapped_column(
        String(30), default="draft", nullable=False, index=True
    )
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    snapshot_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    submitted_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    closed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    admin_closed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    admin_closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    admin_close_reason: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )
    cancelled_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    cancel_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    previous_count_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_count_sessions.id", ondelete="SET NULL"),
        nullable=True,
    )


class StockCountLine(TimestampMixin, Base):
    """MW-20: expected vs counted quantity for one material + condition."""

    __tablename__ = "stock_count_lines"
    __table_args__ = (
        UniqueConstraint(
            "session_id",
            "material_id",
            "condition",
            name="uq_stock_count_lines_session_material_condition",
        ),
        CheckConstraint(
            "condition IN ('new', 'used')",
            name="ck_stock_count_lines_condition",
        ),
        CheckConstraint(
            "counted_quantity IS NULL OR counted_quantity >= 0",
            name="ck_stock_count_lines_counted_non_negative",
        ),
        Index(
            "ix_stock_count_lines_session_line",
            "session_id",
            "line_no",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    session_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_count_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    line_no: Mapped[int] = mapped_column(Integer, nullable=False)
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("materials.id"),
        nullable=False,
        index=True,
    )
    condition: Mapped[str] = mapped_column(String(10), nullable=False)
    unit: Mapped[str] = mapped_column(String(20), nullable=False)
    expected_quantity: Mapped[Decimal] = mapped_column(
        Numeric(12, 3),
        nullable=False,
        default=Decimal("0"),
        server_default="0",
    )
    counted_quantity: Mapped[Decimal | None] = mapped_column(
        Numeric(12, 3), nullable=True
    )
    variance_quantity: Mapped[Decimal | None] = mapped_column(
        Numeric(12, 3), nullable=True
    )
    adjustment_transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), nullable=True, index=True
    )
    last_counted_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    last_counted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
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


class InventoryProjectionCheck(TimestampMixin, Base):
    """MW-15: last projection drift-check metadata per scope.

    Drives the honest ``projection_status`` on availability responses and the
    admin drift panel. Kept as metadata only; never affects ledger/balances.
    """

    __tablename__ = "inventory_projection_checks"
    __table_args__ = (
        UniqueConstraint(
            "scope_key",
            name="uq_inventory_projection_checks_scope_key",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    scope_key: Mapped[str] = mapped_column(
        String(120), nullable=False, index=True
    )
    material_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("materials.id", ondelete="SET NULL"),
        nullable=True,
    )
    location_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("stock_locations.id", ondelete="SET NULL"),
        nullable=True,
    )
    checked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    in_sync: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="1", nullable=False
    )
    drift_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    checked_materials: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    drift_version: Mapped[str | None] = mapped_column(
        String(80), nullable=True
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
