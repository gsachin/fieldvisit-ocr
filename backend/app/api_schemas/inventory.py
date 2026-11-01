from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.db.models.enums import InventoryTxnType


class MaterialOut(BaseModel):
    id: UUID
    code: str
    name: str
    unit: str
    active: bool
    default_stock_location: str | None = None


class MaterialCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=200)
    unit: str = Field(min_length=1, max_length=20)
    active: bool = True
    default_stock_location: str | None = Field(default=None, max_length=120)


class MaterialList(BaseModel):
    items: list[MaterialOut]


class MaterialTxnCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    material_id: UUID
    transaction_type: InventoryTxnType
    quantity: float = Field(gt=0, le=1_000_000)
    unit: str | None = Field(default=None, max_length=20)
    reason: str | None = Field(default=None, max_length=2000)
    evidence_attachment_id: UUID | None = None
    stock_location: str | None = Field(default=None, max_length=120)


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
