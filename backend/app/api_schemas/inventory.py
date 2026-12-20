from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.db.models.enums import InventoryTxnType


class StockLocationOut(BaseModel):
    id: UUID
    code: str
    name: str
    kind: str
    active: bool
    user_id: UUID | None = None
    warehouse_location_id: UUID | None = None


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
    # MW-05: pricing/GST are null for roles outside PRICE_ROLES; the flags
    # tell the caller whether price/cost values may be relied on.
    unit_price_minor: int | None = None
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
    default_stock_location: str | None = Field(default=None, max_length=120)
    default_location_id: UUID | None = None
    category: str | None = Field(default=None, max_length=80)
    unit_price_minor: int = Field(default=0, ge=0, le=100_000_000)
    hsn_sac: str | None = Field(default=None, max_length=20)
    gst_rate_bp: int | None = Field(default=None, ge=0, le=10000)
    part_number: str | None = Field(default=None, max_length=80)
    barcode: str | None = Field(default=None, max_length=80)
    minimum_level: float | None = Field(default=None, ge=0)
    serialised: bool = False


class MaterialList(BaseModel):
    items: list[MaterialOut]
    next_cursor: str | None = None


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
    default_stock_location: str | None = Field(default=None, max_length=120)
    default_location_id: UUID | None = None
    category: str | None = Field(default=None, max_length=80)
    unit_price_minor: int | None = Field(default=None, ge=0, le=100_000_000)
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
    transaction_type: InventoryTxnType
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


    @model_validator(mode="after")
    def _adjustment_rules(self) -> "MaterialTxnCreate":
        if (
            self.direction == "decrease"
            and self.transaction_type is not InventoryTxnType.ADJUSTMENT
        ):
            raise ValueError("Only adjustment transactions can decrease stock.")
        if (
            self.transaction_type is InventoryTxnType.ADJUSTMENT
            and self.direction == "decrease"
            and not (self.reason and self.reason.strip())
        ):
            raise ValueError(
                "A reason is required for a stock-decreasing adjustment."
            )
        return self


class MaterialTxnDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approve", "reject"]
    comment: str | None = Field(default=None, max_length=2000)
    reviewer_phone: str | None = Field(default=None, max_length=24)
    allow_negative: bool = False
    override_reason: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _override_reason_required(self) -> "MaterialTxnDecision":
        if self.allow_negative and not (self.override_reason or "").strip():
            raise ValueError("An override reason is required for negative stock.")
        return self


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
    created_at: datetime


class MaterialTxnList(BaseModel):
    items: list[MaterialTxnOut]
    next_cursor: str | None = None


class InventoryBalanceOut(BaseModel):
    material_id: UUID
    material_code: str
    material_name: str
    unit: str
    stock_location: str
    on_hand: float
    proposed: float
    last_activity_at: datetime | None = None


class InventoryBalanceList(BaseModel):
    items: list[InventoryBalanceOut]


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


class AvailabilityList(BaseModel):
    items: list[AvailabilityOut]
    view: str | None = None
    next_cursor: str | None = None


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
    unit_price_minor: int | None = None
    default_stock_location: str | None = None
    default_location_id: UUID | None = None
    serialised: bool = False
    # MM-E: the barcode lookup also tells the client whether to request the
    # private image endpoint (the storage key itself is never exposed).
    has_image: bool = False
    price_visible: bool = False
    cost_visible: bool = False
    availability: list[AvailabilityOut] = Field(default_factory=list)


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
