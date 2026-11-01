from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol


@dataclass
class AddressSuggestion:
    line1: str
    line2: str | None = None
    locality: str | None = None
    district: str | None = None
    state: str | None = None
    pin: str | None = None
    post_office: str | None = None
    post_office_name: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    source: str = "geocoder"
    verification_status: str = "suggested"


class Geocoder(Protocol):
    async def reverse(self, latitude: float, longitude: float) -> AddressSuggestion: ...

    async def forward(self, query: str) -> AddressSuggestion: ...
