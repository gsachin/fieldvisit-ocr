from __future__ import annotations

from app.api.errors import AppError
from app.integrations.geocoding.base import AddressSuggestion


class NullGeocoder:
    """Development default: manual addresses pass through, reverse lookup is off."""

    async def reverse(self, latitude: float, longitude: float) -> AddressSuggestion:
        raise AppError(
            503,
            "GEOCODER_NOT_CONFIGURED",
            "Reverse geocoding is not configured on this host.",
            title="Geocoder unavailable",
            allowed_actions=["enter_address_manually"],
        )

    async def forward(self, query: str) -> AddressSuggestion:
        return AddressSuggestion(
            line1=query.strip(),
            source="manual",
            verification_status="unverified",
        )
