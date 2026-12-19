from __future__ import annotations

from pydantic import BaseModel, Field


class AdminConfigOut(BaseModel):
    """Read-only view of the environment-backed configuration (FR-036d, Option B)."""

    mandatory_centre_fields: list[str] = Field(default_factory=list)
    notification_template_keys: list[str] = Field(default_factory=list)
    runtime_editable: bool = False
    source: str = "environment"
