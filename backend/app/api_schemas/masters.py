from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ServiceTypeOut(BaseModel):
    id: UUID
    code: str
    label: str
    active: bool = True
    requires_approval: bool
    checklist: list[str] = Field(default_factory=list)
    # G11/MDA-061: number of tickets referencing this service type.
    ticket_count: int = 0


class ServiceTypeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=2, max_length=40)
    label: str = Field(min_length=2, max_length=120)
    requires_approval: bool = True
    checklist: list[str] = Field(default_factory=list, max_length=50)


class ServiceTypeUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str | None = Field(default=None, min_length=2, max_length=120)
    active: bool | None = None
    requires_approval: bool | None = None
    checklist: list[str] | None = Field(default=None, max_length=50)


# --- T13/AND-03: billable Service Master (separate from service_types) ---


class ServiceCatalogueOut(BaseModel):
    id: UUID
    code: str
    name: str
    description: str | None = None
    sac_code: str | None = None
    # T13/AND-03: charge and GST are master pricing data. They are null for
    # callers outside PRICE_ROLES (field users), the same masking rule the
    # materials master applies (MW-05 / DEC-02).
    standard_charge_paise: int | None = None
    gst_rate_bp: int | None = None
    active: bool = True


class ServiceCatalogueCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    sac_code: str | None = Field(default=None, max_length=20)
    standard_charge_paise: int = Field(ge=0, le=1_000_000_000)
    gst_rate_bp: int = Field(ge=0, le=10000)


class ServiceCatalogueUpdate(BaseModel):
    """Allow-listed catalogue edits; ``code`` is immutable once created."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    sac_code: str | None = Field(default=None, max_length=20)
    standard_charge_paise: int | None = Field(default=None, ge=0, le=1_000_000_000)
    gst_rate_bp: int | None = Field(default=None, ge=0, le=10000)
    active: bool | None = None


class ModelOut(BaseModel):
    id: UUID
    product_code: str
    name: str
    brand: str | None = None
    family: str | None = None
    active: bool
    public_description: str | None = None
    website_published: bool
    # G11/MDA-041: number of equipment records linked to this model.
    equipment_usage_count: int = 0


class ModelCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_code: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=200)
    brand: str | None = Field(default=None, max_length=120)
    family: str | None = Field(default=None, max_length=120)
    active: bool = True
    public_description: str | None = Field(default=None, max_length=2000)
    website_published: bool = False


class ModelUpdate(BaseModel):
    """Allow-listed model edits; ``product_code`` is immutable."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=200)
    brand: str | None = Field(default=None, max_length=120)
    family: str | None = Field(default=None, max_length=120)
    active: bool | None = None
    public_description: str | None = Field(default=None, max_length=2000)
    website_published: bool | None = None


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
    nameplate_attachment_id: UUID | None = None


class EquipmentOut(BaseModel):
    id: UUID
    centre_id: UUID
    centre_name: str | None = None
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
    nameplate_attachment_id: UUID | None = None
    model_review_state: str
    model_review_note: str | None = None
    model_reviewed_by: UUID | None = None
    model_reviewed_by_name: str | None = None
    model_reviewed_at: datetime | None = None
    created_by: UUID | None = None
    created_by_name: str | None = None
    created_at: datetime


class ModelReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["link", "approve_text", "reject"]
    model_id: UUID | None = None
    note: str | None = Field(default=None, max_length=500)


class EquipmentList(BaseModel):
    items: list[EquipmentOut]
    next_cursor: str | None = None
    # G10/MDA-020/023/295: filtered total for paging plus unfiltered backlog
    # counts by review state for tabs/navigation (centre-scoped when supplied).
    total_count: int = 0
    state_counts: dict[str, int] = Field(default_factory=dict)


class EquipmentHistoryOut(BaseModel):
    equipment: EquipmentOut
    tickets: list[dict[str, Any]]
    ticket_count: int
