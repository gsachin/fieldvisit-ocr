from __future__ import annotations

from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AddressResolveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    query: str | None = Field(default=None, min_length=3, max_length=300)
    pin: str | None = Field(default=None, max_length=20)

    @model_validator(mode="after")
    def exactly_one_mode(self) -> Self:
        has_coords = self.latitude is not None and self.longitude is not None
        has_query = bool(self.query and self.query.strip())
        has_pin = bool(self.pin and self.pin.strip())
        if sum([has_coords, has_query, has_pin]) != 1:
            raise ValueError(
                "Provide exactly one of: latitude and longitude, a query, or a PIN code."
            )
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Provide both latitude and longitude.")
        return self


class AddressOut(BaseModel):
    line1: str | None = None
    line2: str | None = None
    locality: str | None = None
    district: str | None = None
    state: str | None = None
    pin: str | None = None
    post_office: str | None = None
    post_office_name: str | None = None
    latitude: float | None = None
    longitude: float | None = None


class AddressResolveResponse(BaseModel):
    address: AddressOut
    source: str
    verification_status: str
