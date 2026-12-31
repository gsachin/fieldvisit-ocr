from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, ValidationInfo, field_validator, model_validator

from app.db.models.enums import InventoryTxnType


class StockLocationOut(BaseModel):
    id: UUID
    code: str
    name: str
    kind: str
    active: bool
    user_id: UUID | None = None
    warehouse_location_id: UUID | None = None
    # G07 / MDA-006: joined display names so tables render people/stores by
    # name and code instead of raw UUIDs.
    user_name: str | None = None
    warehouse_location_code: str | None = None
    warehouse_location_name: str | None = None


class StockLocationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=120)
    kind: Literal["stores", "van", "engineer"] = "stores"
    active: bool = True
    user_id: UUID | None = None
    warehouse_location_id: UUID | None = None


class StockLocationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=120)
    kind: Literal["stores", "van", "engineer"] | None = None
    active: bool | None = None
    user_id: UUID | None = None
    warehouse_location_id: UUID | None = None


class StockLocationList(BaseModel):
    items: list[StockLocationOut]


class MaterialOut(BaseModel):
    id: UUID
    code: str
    name: str
    description: str | None = None
    unit: str
    active: bool
    default_stock_location: str | None = None
    default_location_id: UUID | None = None
    category: str | None = None
    # MW-04: explicit chargeability; sale price/GST are null for roles outside
    # PRICE_ROLES and cost/valuation for roles outside COST_ROLES (MW-05).
    chargeable: bool = False
    unit_price_minor: int | None = None
    cost_price_minor: int | None = None
    stock_value_minor: int | None = None
    hsn_sac: str | None = None
    gst_rate_bp: int | None = None
    price_visible: bool = False
    cost_visible: bool = False
    part_number: str | None = None
    barcode: str | None = None
    # MM-B: material-level minimum stock threshold (DG-MM-03).
    minimum_level: float | None = None
    serialised: bool = False
    # Derived from image_storage_key; storage keys never leave the service.
    has_image: bool = False


class MaterialCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    unit: str = Field(min_length=1, max_length=20)
    active: bool = True
    # DEC-05/MW-09: deprecated read-only legacy field; writes return
    # 422 LOCATION_ID_REQUIRED. Use default_location_id.
    default_stock_location: str | None = Field(
        default=None, max_length=120, json_schema_extra={"deprecated": True}
    )
    default_location_id: UUID | None = None
    category: str | None = Field(default=None, max_length=80)
    chargeable: bool = False
    unit_price_minor: int = Field(default=0, ge=0, le=100_000_000)
    cost_price_minor: int | None = Field(default=None, ge=0)
    hsn_sac: str | None = Field(default=None, max_length=20)
    gst_rate_bp: int | None = Field(default=None, ge=0, le=10000)
    part_number: str | None = Field(default=None, max_length=80)
    barcode: str | None = Field(default=None, max_length=80)
    minimum_level: float | None = Field(default=None, ge=0)
    serialised: bool = False


class MaterialList(BaseModel):
    items: list[MaterialOut]
    next_cursor: str | None = None
    # MDA-143: total materials matching q/include_inactive across all pages.
    total_count: int | None = None


class MaterialUpdate(BaseModel):
    """Partial master-data correction (F-09).

    ``code`` is intentionally absent: it is immutable. Sending it fails with
    422 because ``extra`` is forbidden.
    """

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    unit: str | None = Field(default=None, min_length=1, max_length=20)
    active: bool | None = None
    # DEC-05/MW-09: deprecated; non-empty writes return LOCATION_ID_REQUIRED.
    default_stock_location: str | None = Field(
        default=None, max_length=120, json_schema_extra={"deprecated": True}
    )
    default_location_id: UUID | None = None
    category: str | None = Field(default=None, max_length=80)
    chargeable: bool | None = None
    unit_price_minor: int | None = Field(default=None, ge=0, le=100_000_000)
    # Null clears the standard cost ("Not set").
    cost_price_minor: int | None = Field(default=None, ge=0)
    hsn_sac: str | None = Field(default=None, max_length=20)
    gst_rate_bp: int | None = Field(default=None, ge=0, le=10000)
    part_number: str | None = Field(default=None, max_length=80)
    barcode: str | None = Field(default=None, max_length=80)
    minimum_level: float | None = Field(default=None, ge=0)
    serialised: bool | None = None

    @model_validator(mode="after")
    def _validate_update(self) -> "MaterialUpdate":
        # Null only means "clear" for the location and barcode fields.
        for field in (
            "name",
            "unit",
            "active",
            "chargeable",
            "unit_price_minor",
            "gst_rate_bp",
            "serialised",
        ):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null.")
        if {
            "default_location_id",
            "default_stock_location",
        } <= self.model_fields_set:
            raise ValueError(
                "Provide either default_location_id or default_stock_location, not both."
            )
        return self


class MaterialTxnCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    material_id: UUID
    # Ticket movements only: opening stock is direct-posted via
    # POST /v1/inventory/opening-stock (MW-01.1), not proposed on a ticket.
    transaction_type: Literal[
        "used", "damaged", "returned", "replaced", "adjustment"
    ]
    # DG-MM-01: explicit stock condition. Omitted, the service derives it by
    # type/sign (used/damaged/replaced -> used; returned/positive adjustment
    # -> new; negative adjustment -> used) so existing clients keep working.
    condition: Literal["new", "used"] | None = None
    # Defect #32 (BR-15): adjustments may decrease stock. The magnitude stays
    # positive; direction carries the sign (decrease is stored signed).
    direction: Literal["increase", "decrease"] = "increase"
    quantity: float = Field(gt=0, le=1_000_000)
    unit: str | None = Field(default=None, max_length=20)
    reason: str | None = Field(default=None, max_length=2000)
    part_serial: str | None = Field(default=None, max_length=120)
    evidence_attachment_id: UUID | None = None
    stock_location: str | None = Field(default=None, max_length=120)
    location_id: UUID | None = None
    # MW-02: returned movements may reference the original issue/release.
    original_transaction_id: UUID | None = None
    parts_release_id: UUID | None = None


    @model_validator(mode="after")
    def _adjustment_rules(self) -> "MaterialTxnCreate":
        if (
            self.direction == "decrease"
            and self.transaction_type != "adjustment"
        ):
            raise ValueError("Only adjustment transactions can decrease stock.")
        if (
            self.transaction_type == "adjustment"
            and self.direction == "decrease"
            and not (self.reason and self.reason.strip())
        ):
            raise ValueError(
                "A reason is required for a stock-decreasing adjustment."
            )
        return self


class TransferLineCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    material_id: UUID
    quantity: float = Field(gt=0, le=1_000_000)
    condition: Literal["new", "used"] = "new"
    # Serialised materials: one serial per unit (length == quantity).
    part_serials: list[str] = Field(default_factory=list, max_length=1000)

    @field_validator("part_serials")
    @classmethod
    def _clean_serials(cls, value: list[str]) -> list[str]:
        cleaned: list[str] = []
        for raw in value:
            serial = (raw or "").strip()
            if not serial:
                raise ValueError("Serial numbers cannot be blank.")
            if len(serial) > 120:
                raise ValueError("Each serial must be 120 characters or fewer.")
            cleaned.append(serial)
        return cleaned


class StockTransferCreate(BaseModel):
    """MW-19/DEC-01: create and dispatch a stock transfer."""

    model_config = ConfigDict(extra="forbid")

    source_location_id: UUID
    destination_location_id: UUID
    # IU-046: align the schema contract with the service rule (10-500 trimmed
    # characters) so short/whitespace-only reasons fail at the schema boundary.
    reason: str = Field(min_length=10, max_length=500)
    lines: list[TransferLineCreate] = Field(min_length=1, max_length=200)

    @field_validator("reason")
    @classmethod
    def _reason_not_blank(cls, value: str) -> str:
        trimmed = (value or "").strip()
        if len(trimmed) < 10:
            raise ValueError("Reason must be at least 10 characters.")
        return trimmed


class StockTransferCancelRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=1, max_length=500)


class StockTransferTransactionLinkOut(BaseModel):
    """IU-022: one ledger row for a transfer line (serial-level when serialised)."""

    transaction_id: UUID
    part_serial: str | None = None


class StockTransferLineOut(BaseModel):
    id: UUID
    line_no: int
    material_id: UUID
    material_code: str | None = None
    material_name: str | None = None
    quantity: float
    unit: str
    condition: str
    part_serials: list[str] = Field(default_factory=list)
    in_transit_quantity: float = 0.0
    out_transaction_id: UUID | None = None
    in_transaction_id: UUID | None = None
    # IU-022: complete per-line dispatch / receive-or-return transaction set.
    out_transactions: list[StockTransferTransactionLinkOut] = Field(
        default_factory=list
    )
    in_transactions: list[StockTransferTransactionLinkOut] = Field(
        default_factory=list
    )


class StockTransferOut(BaseModel):
    id: UUID
    transfer_group_id: UUID
    code: str
    status: str
    source_location_id: UUID
    source_location_code: str | None = None
    source_location_name: str | None = None
    source_location_kind: str | None = None
    destination_location_id: UUID
    destination_location_code: str | None = None
    destination_location_name: str | None = None
    destination_location_kind: str | None = None
    reason: str
    cancel_reason: str | None = None
    created_by: UUID
    created_by_name: str | None = None
    created_at: datetime
    dispatched_by: UUID
    dispatched_by_name: str | None = None
    dispatched_at: datetime
    received_by: UUID | None = None
    received_by_name: str | None = None
    received_at: datetime | None = None
    cancelled_by: UUID | None = None
    cancelled_by_name: str | None = None
    cancelled_at: datetime | None = None
    lines: list[StockTransferLineOut] = Field(default_factory=list)


class StockTransferList(BaseModel):
    items: list[StockTransferOut] = Field(default_factory=list)
    next_cursor: str | None = None


class MaterialLocationMinimumUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    minimum_level: float | None = Field(ge=0, le=1_000_000)


class MaterialLocationMinimumOut(BaseModel):
    location_id: UUID
    location_code: str
    location_name: str
    location_kind: str
    location_active: bool
    minimum_level: float | None = None


class MaterialLocationMinimumList(BaseModel):
    items: list[MaterialLocationMinimumOut] = Field(default_factory=list)


class StockSummaryOut(BaseModel):
    below_minimum: int = 0
    out_of_stock: int = 0
    low_stock: int = 0
    in_stock: int = 0
    no_minimum_set: int = 0
    reorder_total: float = 0.0


class ProjectionDriftFieldOut(BaseModel):
    field: str
    balance: float
    ledger: float
    difference: float


class ProjectionDriftItemOut(BaseModel):
    material_id: UUID
    material_code: str | None = None
    location_id: UUID | None = None
    location_code: str | None = None
    balance_on_hand: float
    ledger_on_hand: float
    balance_proposed: float
    ledger_proposed: float
    balance_new_quantity: float = 0.0
    ledger_new_quantity: float = 0.0
    balance_used_quantity: float = 0.0
    ledger_used_quantity: float = 0.0
    difference: float
    fields: list[ProjectionDriftFieldOut] = Field(default_factory=list)


class ProjectionStatusOut(BaseModel):
    checked_at: datetime
    in_sync: bool
    projection_status: Literal["in_sync", "stale"] = "in_sync"
    checked_materials: int = 0
    checked_pairs: int = 0
    drift_count: int = 0
    drift_version: str
    items: list[ProjectionDriftItemOut] = Field(default_factory=list)
    next_offset: int | None = None


class ProjectionRepairRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    material_id: UUID | None = None
    location_id: UUID | None = None
    reason: str = Field(max_length=500)
    expected_drift_version: str | None = Field(default=None, max_length=80)


class ProjectionRepairScopeOut(BaseModel):
    material_id: UUID | None = None
    location_id: UUID | None = None
    scope_key: str


class ProjectionRepairOut(BaseModel):
    repaired: bool = True
    checked_at: datetime
    scope: ProjectionRepairScopeOut
    reason: str
    before_drift_count: int
    after_drift_count: int
    corrected_balances: int
    recomputed_balances: int
    ledger_changed: bool = False
    before: list[ProjectionDriftItemOut] = Field(default_factory=list)
    after: list[ProjectionDriftItemOut] = Field(default_factory=list)
    drift_version_after: str


class SupplierReceiptCreate(BaseModel):
    """MW-18/DEC-01: direct-post supplier receipt / GRN (received type)."""

    model_config = ConfigDict(extra="forbid")

    material_id: UUID
    location_id: UUID
    quantity: float = Field(gt=0, le=1_000_000)
    # MVP: supplier receipts are new stock only; used stock uses adjustment.
    condition: Literal["new"] = "new"
    supplier_name: str = Field(min_length=1, max_length=120)
    grn_reference: str | None = Field(default=None, max_length=80)
    invoice_reference: str | None = Field(default=None, max_length=80)
    invoice_date: date | None = None
    grn_line_no: str | None = Field(default=None, max_length=40)
    part_serial: str | None = Field(default=None, max_length=120)
    reason: str | None = Field(default=None, max_length=500)
    received_cost_price_minor: int | None = Field(default=None, ge=0)


class OpeningStockCreate(BaseModel):
    """MW-01.1: direct-post opening stock for a material at a location."""

    model_config = ConfigDict(extra="forbid")

    material_id: UUID
    location_id: UUID
    quantity: float = Field(gt=0, le=1_000_000)
    condition: Literal["new", "used"] = "new"
    reason: str = Field(min_length=10, max_length=500)
    part_serial: str | None = Field(default=None, max_length=120)
    # Optional cost snapshot; restricted to COST_ROLES in the route.
    received_cost_price_minor: int | None = Field(default=None, ge=0)
    # Optional preview snapshot: when supplied, the server rejects a stale
    # submission with STOCK_CHANGED instead of posting from old figures.
    expected_on_hand: float | None = None
    expected_proposed: float | None = None
    expected_held: float | None = None

    @model_validator(mode="after")
    def _reason_not_blank(self) -> "OpeningStockCreate":
        if len((self.reason or "").strip()) < 10:
            raise ValueError("Reason must be at least 10 characters.")
        return self


class AdjustmentCreate(BaseModel):
    """MW-01.2: propose an adjustment (increase or decrease) for approval.

    Adjustments are never direct-posted: the route always creates a PROPOSED
    ledger row and a different inventory approver decides it (DEC-01). The
    reason is required for both directions (10–500 trimmed chars).
    """

    model_config = ConfigDict(extra="forbid")

    material_id: UUID
    location_id: UUID
    direction: Literal["increase", "decrease"]
    quantity: float = Field(gt=0, le=1_000_000)
    # Optional explicit condition; omitted derives from direction
    # (increase -> new, decrease -> used) via _resolve_condition.
    condition: Literal["new", "used"] | None = None
    reason: str = Field(min_length=10, max_length=500)
    part_serial: str | None = Field(default=None, max_length=120)
    # Optional preview snapshot: stale submissions -> 409 STOCK_CHANGED.
    expected_on_hand: float | None = None
    expected_proposed: float | None = None
    expected_held: float | None = None

    @model_validator(mode="after")
    def _reason_not_blank(self) -> "AdjustmentCreate":
        if len((self.reason or "").strip()) < 10:
            raise ValueError("Reason must be at least 10 characters.")
        return self


class MaterialEvidenceUpdate(BaseModel):
    """Attach or replace material-slip/replacement evidence on a ticket movement."""

    model_config = ConfigDict(extra="forbid")

    evidence_attachment_id: UUID


class MaterialTxnDecision(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    decision: Literal["approve", "reject"]
    comment: str | None = Field(default=None, max_length=2000)
    reviewer_phone: str | None = Field(default=None, max_length=24)
    allow_negative: bool = False
    # MW-07/DEC-09: trimmed 10–500 characters when allow_negative=true.
    override_reason: str | None = Field(
        default=None, max_length=500, validate_default=True
    )
    # MW-07: optional page-load projection snapshot. On approve, a mismatch
    # with the server projection under lock returns 409 STOCK_CHANGED.
    expected_projected: float | None = None

    @field_validator("override_reason", mode="after")
    @classmethod
    def _override_reason_bounds(
        cls, value: str | None, info: ValidationInfo
    ) -> str | None:
        if info.data.get("allow_negative"):
            trimmed = (value or "").strip()
            if len(trimmed) < 10 or len(trimmed) > 500:
                raise ValueError(
                    "An override reason of 10–500 characters is required for "
                    "negative stock."
                )
        return value


class MaterialTxnOut(BaseModel):
    id: UUID
    ticket_id: UUID | None = None
    ticket_code: str | None = None
    material_id: UUID
    material_code: str | None = None
    material_name: str | None = None
    transaction_type: str
    condition: str
    quantity: float
    unit: str
    reason: str | None = None
    decision_comment: str | None = None
    evidence_attachment_id: UUID | None = None
    status: str
    submitted_by: UUID
    submitted_by_name: str | None = None
    approved_by: UUID | None = None
    approved_by_name: str | None = None
    approved_at: datetime | None = None
    stock_location: str | None = None
    location_id: UUID | None = None
    part_serial: str | None = None
    parts_release_id: UUID | None = None
    original_transaction_id: UUID | None = None
    # MW-02 / DEC-04: server-derived commercial-release context.
    material_chargeable: bool = False
    ticket_billing_mode: str | None = None
    release_required: bool = False
    # T15: true when stock for this consumption row was already deducted by
    # the linked release's issue movement (quantity counts as consumption only).
    stock_prepaid: bool = False
    # MW-18: supplier receipt / GRN fields (received rows only).
    supplier_name: str | None = None
    grn_reference: str | None = None
    invoice_reference: str | None = None
    invoice_date: date | None = None
    grn_line_no: str | None = None
    received_cost_price_minor: int | None = None
    # MW-19: paired stock transfer links (null for non-transfer rows).
    transfer_group_id: UUID | None = None
    transfer_line_id: UUID | None = None
    # MW-10: submission-time approval routing flags.
    override_required: bool = False
    no_approver_available: bool = False
    # MW-20: cycle count session/line provenance (null for other movements).
    count_session_id: UUID | None = None
    count_line_id: UUID | None = None
    count_code: str | None = None
    created_at: datetime


class MaterialTxnList(BaseModel):
    items: list[MaterialTxnOut]
    next_cursor: str | None = None
    # MDA-186: filtered total across all pages for list pagers.
    total_count: int | None = None


class InventoryBalanceOut(BaseModel):
    material_id: UUID
    material_code: str
    material_name: str
    unit: str
    stock_location: str
    on_hand: float
    proposed: float
    last_activity_at: datetime | None = None
    # MW-07: on-hand below zero is an audited exception state.
    negative_exception: bool = False
    # MW-08/DEC-03: optional aggregate-list threshold fields (availability is
    # authoritative per location).
    minimum_level: float | None = None
    minimum_source: Literal["material", "location", "none"] = "none"
    stock_status: Literal[
        "out_of_stock", "below_minimum", "in_stock", "no_minimum_set"
    ] | None = None
    reorder_quantity: float = 0.0


class InventoryBalanceList(BaseModel):
    items: list[InventoryBalanceOut]


class PendingSummaryOut(BaseModel):
    """MW-01.3/MW-10: accurate SQL-counted pending proposals summary."""

    pending_count: int = 0
    oldest_age_minutes: float | None = None
    override_pending_count: int = 0
    no_approver_pending_count: int = 0


class AvailabilityOut(BaseModel):
    material_id: UUID
    material_code: str
    material_name: str
    part_number: str | None = None
    category: str | None = None
    unit: str
    location_id: UUID | None = None
    location_code: str
    location_name: str
    location_kind: str | None = None
    location_active: bool | None = None
    on_hand: float
    # Pending outgoing quantity (magnitude), matching the US-002 example:
    # on_hand 10, proposed 2 -> available 8.
    proposed: float
    held: float
    available: float
    new_quantity: float
    used_collected_quantity: float
    last_activity_at: datetime | None = None
    # MW-03/MW-08: effective minimum threshold and derived stock status.
    effective_minimum: float | None = None
    stock_status: Literal[
        "out_of_stock", "below_minimum", "in_stock", "no_minimum_set"
    ] = "no_minimum_set"
    # MW-07: on-hand below zero is an audited exception state.
    negative_exception: bool = False
    # MW-19: dispatched transfer quantities not yet received/cancelled.
    incoming_in_transit: float = 0.0
    outgoing_in_transit: float = 0.0
    # MW-08/DEC-03: effective minimum (location override else material global),
    # its source, reorder quantity = max(0, min - available), and pending
    # incoming (proposed receipts/adjustments, not counted in available).
    minimum_level: float | None = None
    minimum_source: Literal["material", "location", "none"] = "none"
    reorder_quantity: float = 0.0
    incoming_pending: float = 0.0


class AvailabilityList(BaseModel):
    items: list[AvailabilityOut]
    view: str | None = None
    next_cursor: str | None = None
    # MW-15: honest status from the last drift check within TTL, else unknown.
    projection_status: Literal["in_sync", "stale", "unknown"] = "unknown"
    projection_checked_at: datetime | None = None


class MaterialWithAvailability(BaseModel):
    """US-003 scan result: the part plus its current location availability.

    Pricing/GST fields are null for roles without pricing access (TAC-4 /
    MW-05); ``price_visible`` and ``cost_visible`` say whether the caller may
    rely on sale-price and cost/valuation values respectively.
    """

    id: UUID
    code: str
    name: str
    unit: str
    active: bool
    category: str | None = None
    part_number: str | None = None
    barcode: str | None = None
    hsn_sac: str | None = None
    gst_rate_bp: int | None = None
    chargeable: bool = False
    unit_price_minor: int | None = None
    cost_price_minor: int | None = None
    stock_value_minor: int | None = None
    default_stock_location: str | None = None
    default_location_id: UUID | None = None
    serialised: bool = False
    # MM-E: the barcode lookup also tells the client whether to request the
    # private image endpoint (the storage key itself is never exposed).
    has_image: bool = False
    price_visible: bool = False
    cost_visible: bool = False
    availability: list[AvailabilityOut] = Field(default_factory=list)
    projection_status: Literal["in_sync", "stale", "unknown"] = "unknown"
    projection_checked_at: datetime | None = None


class InventoryHoldCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    material_id: UUID
    location_id: UUID
    quantity: float = Field(gt=0, le=1_000_000)
    source_type: str = Field(default="manual", min_length=1, max_length=30)
    source_id: str | None = Field(default=None, max_length=80)
    expires_at: datetime | None = None


class InventoryHoldRelease(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str | None = Field(default=None, max_length=500)


class InventoryHoldOut(BaseModel):
    id: UUID
    material_id: UUID
    material_code: str | None = None
    location_id: UUID
    location_code: str | None = None
    quantity: float
    source_type: str
    source_id: str | None = None
    status: str
    expires_at: datetime | None = None
    created_by: UUID
    created_at: datetime
    released_at: datetime | None = None
    release_reason: str | None = None


class InventoryHoldList(BaseModel):
    items: list[InventoryHoldOut]


# --- MW-20 / DEC-01: cycle count sessions, lines and variance workflow ---


class StockCountScopeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["all", "category", "materials"] = "all"
    category: str | None = Field(default=None, max_length=80)
    material_ids: list[UUID] = Field(default_factory=list, max_length=1000)

    @model_validator(mode="after")
    def _scope_rules(self) -> "StockCountScopeIn":
        category = (self.category or "").strip() or None
        self.category = category
        seen: list[UUID] = []
        for material_id in self.material_ids:
            if material_id not in seen:
                seen.append(material_id)
        self.material_ids = seen
        if "type" not in self.model_fields_set:
            if self.material_ids:
                self.type = "materials"
            elif category:
                self.type = "category"
        if self.type == "category" and not category:
            raise ValueError("Choose a category for a category-scoped count.")
        if self.type == "materials" and not seen:
            raise ValueError("Choose at least one material for a material-scoped count.")
        if self.type != "category":
            self.category = None
        if self.type != "materials":
            self.material_ids = []
        return self


class StockCountCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    location_id: UUID | None = None
    scope: StockCountScopeIn | Literal["all", "category", "materials"] | None = None
    # Shorthand accepted alongside a string/omitted scope.
    category: str | None = Field(default=None, max_length=80)
    material_ids: list[UUID] = Field(default_factory=list, max_length=1000)
    blind_count: bool = True
    note: str | None = Field(default=None, max_length=1000)
    previous_count_id: UUID | None = None
    start: bool = False
    # Fields explicitly supplied by the caller before normalisation assigns
    # scope/note (MDA-207 recount lock and previous-scope copy).
    _provided_fields: set[str] = PrivateAttr(default_factory=set)

    @property
    def provided_fields(self) -> set[str]:
        return set(self._provided_fields)

    @model_validator(mode="after")
    def _normalise(self) -> "StockCountCreate":
        self._provided_fields = set(self.model_fields_set)
        if self.location_id is None and self.previous_count_id is None:
            raise ValueError("Choose a location or a previous count to recount.")
        if isinstance(self.scope, StockCountScopeIn):
            scope = self.scope
        elif isinstance(self.scope, str):
            scope = StockCountScopeIn(
                type=self.scope,
                category=self.category,
                material_ids=self.material_ids,
            )
        else:
            if self.category is not None or self.material_ids:
                inferred = "category" if self.category else "materials"
                scope = StockCountScopeIn(
                    type=inferred,
                    category=self.category,
                    material_ids=self.material_ids,
                )
            else:
                scope = StockCountScopeIn(type="all")
        self.scope = StockCountScopeIn(
            type=scope.type,
            category=scope.category,
            material_ids=scope.material_ids,
        )
        self.note = (self.note or "").strip() or None
        return self


class StockCountLineUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    counted_quantity: float | None = Field(default=None, ge=0, le=1_000_000)
    counted: bool | None = None

    @field_validator("counted_quantity")
    @classmethod
    def _max_three_decimals(cls, value: float | None) -> float | None:
        """MDA-227/MDA-244: reject precision the ledger would silently round."""

        if value is None:
            return None
        if Decimal(str(value)).as_tuple().exponent < -3:
            raise ValueError(
                "Enter a counted quantity with at most 3 decimal places."
            )
        return value


class StockCountCancel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=1, max_length=500)

    @field_validator("reason")
    @classmethod
    def _reason_trimmed(cls, value: str) -> str:
        trimmed = (value or "").strip()
        if not trimmed:
            raise ValueError("Add a cancellation reason.")
        return trimmed


class StockCountAdminClose(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=10, max_length=500)

    @field_validator("reason")
    @classmethod
    def _reason_trimmed(cls, value: str) -> str:
        trimmed = (value or "").strip()
        if len(trimmed) < 10 or len(trimmed) > 500:
            raise ValueError(
                "Add an administrative close reason (10–500 characters)."
            )
        return trimmed


class StockCountScopeOut(BaseModel):
    type: str
    category: str | None = None
    material_ids: list[UUID] = Field(default_factory=list)


class StockCountLineOut(BaseModel):
    id: UUID
    session_id: UUID
    line_no: int
    material_id: UUID
    material_code: str | None = None
    material_name: str | None = None
    material_barcode: str | None = None
    material_part_number: str | None = None
    condition: str
    unit: str
    counted: bool = False
    # Null while a blind count is still in progress; revealed after submit/close.
    expected_quantity: float | None = None
    expected_on_hand: float | None = None
    counted_quantity: float | None = None
    variance_quantity: float | None = None
    status: str
    adjustment_transaction_id: UUID | None = None
    adjustment_status: str | None = None
    last_counted_by: UUID | None = None
    last_counted_by_name: str | None = None
    last_counted_at: datetime | None = None


class StockCountSessionOut(BaseModel):
    id: UUID
    code: str
    location_id: UUID
    location_code: str | None = None
    location_name: str | None = None
    scope: StockCountScopeOut
    blind_count: bool
    status: str
    note: str | None = None
    created_by: UUID
    created_by_name: str | None = None
    created_at: datetime
    started_at: datetime | None = None
    snapshot_at: datetime | None = None
    submitted_by: UUID | None = None
    submitted_by_name: str | None = None
    submitted_at: datetime | None = None
    closed_by: UUID | None = None
    closed_by_name: str | None = None
    closed_at: datetime | None = None
    # MDA-250: administrative recovery traceability for stuck submitted counts.
    admin_closed_by: UUID | None = None
    admin_closed_by_name: str | None = None
    admin_closed_at: datetime | None = None
    admin_close_reason: str | None = None
    cancelled_by: UUID | None = None
    cancelled_by_name: str | None = None
    cancelled_at: datetime | None = None
    cancel_reason: str | None = None
    previous_count_id: UUID | None = None
    # MDA-241: false when no other active inventory approver exists for the
    # acting user (pre-submit warning).
    other_approver_available: bool = True
    line_count: int = 0
    counted_line_count: int = 0
    match_count: int = 0
    variance_count: int = 0
    adjustment_count: int = 0
    pending_adjustment_count: int = 0
    approved_adjustment_count: int = 0
    rejected_adjustment_count: int = 0
    # MDA-222: populated by the refresh action response; empty/0 elsewhere.
    cleared_line_ids: list[UUID] = Field(default_factory=list)
    cleared_counted_line_count: int = 0
    lines: list[StockCountLineOut] = Field(default_factory=list)


class StockCountSessionList(BaseModel):
    items: list[StockCountSessionOut] = Field(default_factory=list)
    next_cursor: str | None = None


class StockCountPreviewOut(BaseModel):
    """MDA-206/MDA-226: pre-flight scope preview before starting a count."""

    location_id: UUID
    location_code: str | None = None
    location_name: str | None = None
    scope: StockCountScopeOut
    material_count: int = 0
    line_count: int = 0


class StockCountStaleLineOut(BaseModel):
    line_id: UUID
    material_id: UUID
    material_code: str | None = None
    material_name: str | None = None
    condition: str
    unit: str | None = None
    snapshot_expected: float
    current_expected: float
    counted: bool = False
    counted_quantity: float | None = None


class StockCountStaleMovementOut(BaseModel):
    id: UUID
    material_id: UUID
    material_code: str | None = None
    material_name: str | None = None
    transaction_type: str
    condition: str
    quantity: float
    approved_at: datetime | None = None
    created_at: datetime | None = None


class StockCountRefreshPreviewOut(BaseModel):
    """Structured stale details used for refresh confirmation and recovery."""

    snapshot_at: datetime | None = None
    stale_lines: list[StockCountStaleLineOut] = Field(default_factory=list)
    movements: list[StockCountStaleMovementOut] = Field(default_factory=list)
    cleared_counted_line_count: int = 0
    cleared_counted_line_ids: list[UUID] = Field(default_factory=list)
