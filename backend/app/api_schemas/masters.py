from __future__ import annotations

from datetime import date, datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ServiceTypeOut(BaseModel):
    id: UUID
    code: str
    label: str
    requires_approval: bool
    checklist: list[str] = Field(default_factory=list)


class ModelOut(BaseModel):
    id: UUID
    product_code: str
    name: str
    brand: str | None = None
    family: str | None = None
    active: bool
    public_description: str | None = None
    website_published: bool


class ModelCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_code: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=200)
    brand: str | None = Field(default=None, max_length=120)
    family: str | None = Field(default=None, max_length=120)
    active: bool = True
    public_description: str | None = None
    website_published: bool = False


class EquipmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_id: UUID
    make: str | None = Field(default=None, max_length=120)
    model_id: UUID | None = None
    model_text: str | None = Field(default=None, max_length=200)
    serial_number: str | None = Field(default=None, max_length=120)
    asset_ref: str | None = Field(default=None, max_length=120)
    install_date: date | None = None
    warranty_until: date | None = None


class EquipmentOut(BaseModel):
    id: UUID
    centre_id: UUID
    make: str | None = None
    model_id: UUID | None = None
    model_name: str | None = None
    model_code: str | None = None
    model_text: str | None = None
    serial_number: str | None = None
    asset_ref: str | None = None
    status: str
    install_date: date | None = None
    warranty_until: date | None = None
    created_at: datetime


class EquipmentList(BaseModel):
    items: list[EquipmentOut]
    next_cursor: str | None = None


class EquipmentHistoryOut(BaseModel):
    equipment: EquipmentOut
    tickets: list[dict[str, Any]]
    ticket_count: int
