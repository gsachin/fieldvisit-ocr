from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AdminConfigOut(BaseModel):
    """Read-only view of the environment-backed configuration (FR-036d, Option B)."""

    mandatory_centre_fields: list[str] = Field(default_factory=list)
    notification_template_keys: list[str] = Field(default_factory=list)
    runtime_editable: bool = False
    source: str = "environment"


class TaxProfileUpdate(BaseModel):
    """Editable company tax profile (G1 / AND-05).

    Field validation (GST state code, GSTIN format and GSTIN/state match)
    happens in the commercial service so errors use the standard problem
    field shape.
    """

    model_config = ConfigDict(extra="forbid")

    legal_name: str | None = Field(default=None, max_length=200)
    gstin: str | None = Field(default=None, max_length=32)
    state_code: str = Field(default="", max_length=8)
    address: str | None = Field(default=None, max_length=500)


class TaxProfileOut(BaseModel):
    id: UUID | None = None
    legal_name: str | None = None
    gstin: str | None = None
    state_code: str | None = None
    address: str | None = None
    updated_by: UUID | None = None
    updated_at: datetime | None = None
