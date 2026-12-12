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


class StockLocationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=120)
    kind: Literal["stores", "van", "engineer"] = "stores"
    active: bool = True


class StockLocationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=120)
    kind: Literal["stores", "van", "engineer"] | None = None
    active: bool | None = None


class StockLocationList(BaseModel):
    items: list[StockLocationOut]


class MaterialOut(BaseModel):
    id: UUID
    code: str
    name: str
    unit: str
    active: bool
    default_stock_location: str | None = None
    default_location_id: UUID | None = None
    category: str | None = None
    unit_price_minor: int = 0
    hsn_sac: str | None = None
    gst_rate_bp: int | None = None
    part_number: str | None = None
    barcode: str | None = None


class MaterialCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=200)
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


class MaterialList(BaseModel):
    items: list[MaterialOut]


class MaterialTxnCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    material_id: UUID
    transaction_type: InventoryTxnType
    # Defect #32 (BR-15): adjustments may decrease stock. The magnitude stays
    # positive; direction carries the sign (decrease is stored signed).
    direction: Literal["increase", "decrease"] = "increase"
    quantity: float = Field(gt=0, le=1_000_000)
    unit: str | None = Field(default=None, max_length=20)
    reason: str | None = Field(default=None, max_length=2000)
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


class MaterialTxnOut(BaseModel):
    id: UUID
    ticket_id: UUID | None = None
    ticket_code: str | None = None
    material_id: UUID
    material_code: str | None = None
    material_name: str | None = None
    transaction_type: str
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


class AvailabilityList(BaseModel):
    items: list[AvailabilityOut]
    view: str | None = None
    stale: bool = False


class MaterialWithAvailability(BaseModel):
    """US-003 scan result: the part plus its current location availability.

    Pricing/GST fields are null for roles without pricing access (TAC-4);
    ``price_visible`` says whether the caller may rely on them.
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
    price_visible: bool = False
    availability: list[AvailabilityOut] = Field(default_factory=list)
    availability_stale: bool = False
