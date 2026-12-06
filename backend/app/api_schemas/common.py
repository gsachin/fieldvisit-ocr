from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class LocationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    # Bounded to the Numeric(8, 2) column width (defect #31).
    accuracy: float | None = Field(default=None, ge=0, le=999999.99)
    shared_at: datetime | None = None


class LocationOut(BaseModel):
    latitude: float | None = None
    longitude: float | None = None
    accuracy: float | None = None
    shared_at: datetime | None = None
