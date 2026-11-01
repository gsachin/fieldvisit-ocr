from __future__ import annotations

from typing import Any

import httpx

from app.api.errors import AppError
from app.integrations.geocoding.base import AddressSuggestion

NOMINATIM_URL = "https://nominatim.openstreetmap.org"


def _first(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _from_payload(payload: dict[str, Any], latitude: float, longitude: float) -> AddressSuggestion:
    address = payload.get("address") or {}
    house = _first(address.get("house_number"))
    road = _first(address.get("road"))
    line1_parts = [part for part in (house, road) if part]
    line1 = " ".join(line1_parts) if line1_parts else (
        _first(payload.get("display_name")) or ""
    )
    locality = (
        _first(address.get("suburb"))
        or _first(address.get("neighbourhood"))
        or _first(address.get("village"))
    )
    district = (
        _first(address.get("city_district"))
        or _first(address.get("city"))
        or _first(address.get("town"))
        or _first(address.get("county"))
    )
    return AddressSuggestion(
        line1=line1,
        locality=locality,
        district=district,
        state=_first(address.get("state")),
        pin=_first(address.get("postcode")),
        post_office=_first(address.get("post_office")),
        post_office_name=_first(address.get("post_office")),
        latitude=latitude,
        longitude=longitude,
        source="nominatim",
        verification_status="suggested",
    )


class NominatimGeocoder:
    def __init__(self, user_agent: str, timeout: float = 8.0) -> None:
        self.headers = {"User-Agent": user_agent}
        self.timeout = timeout

    async def _get(self, path: str, params: dict[str, object]) -> Any:
        try:
            async with httpx.AsyncClient(
                base_url=NOMINATIM_URL,
                headers=self.headers,
                timeout=self.timeout,
            ) as client:
                response = await client.get(path, params=params)
                response.raise_for_status()
                return response.json()
        except httpx.HTTPError as exc:
            raise AppError(
                502,
                "GEOCODER_UNAVAILABLE",
                "The address provider could not be reached.",
                title="Geocoder unavailable",
                allowed_actions=["enter_address_manually", "retry"],
            ) from exc

    async def reverse(self, latitude: float, longitude: float) -> AddressSuggestion:
        payload = await self._get(
            "/reverse",
            {"lat": latitude, "lon": longitude, "format": "jsonv2", "addressdetails": 1},
        )
        if not isinstance(payload, dict) or payload.get("error"):
            raise AppError(
                404,
                "ADDRESS_NOT_FOUND",
                "No address matched that location.",
                title="Address not found",
                allowed_actions=["enter_address_manually"],
            )
        return _from_payload(payload, latitude, longitude)

    async def forward(self, query: str) -> AddressSuggestion:
        payload = await self._get(
            "/search",
            {"q": query, "format": "jsonv2", "addressdetails": 1, "limit": 1},
        )
        if not isinstance(payload, list) or not payload:
            raise AppError(
                404,
                "ADDRESS_NOT_FOUND",
                "No address matched that search.",
                title="Address not found",
                allowed_actions=["enter_address_manually"],
            )
        first = payload[0]
        lat = float(first.get("lat", 0.0))
        lon = float(first.get("lon", 0.0))
        return _from_payload(first, lat, lon)
