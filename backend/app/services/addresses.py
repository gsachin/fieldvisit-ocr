from __future__ import annotations

from app.integrations.geocoding.base import AddressSuggestion
from app.api_schemas.addresses import AddressResolveRequest


def _as_dict(suggestion: AddressSuggestion) -> dict[str, object]:
    return {
        "line1": suggestion.line1,
        "line2": suggestion.line2,
        "locality": suggestion.locality,
        "district": suggestion.district,
        "state": suggestion.state,
        "pin": suggestion.pin,
        "post_office": suggestion.post_office,
        "post_office_name": suggestion.post_office_name,
        "latitude": suggestion.latitude,
        "longitude": suggestion.longitude,
    }


async def resolve(geocoder, payload: AddressResolveRequest) -> dict[str, object]:
    if payload.latitude is not None and payload.longitude is not None:
        suggestion = await geocoder.reverse(payload.latitude, payload.longitude)
    elif payload.pin and payload.pin.strip():
        suggestion = await geocoder.forward(f"{payload.pin.strip()}, India")
    else:
        suggestion = await geocoder.forward(payload.query or "")
    return {
        "address": _as_dict(suggestion),
        "source": suggestion.source,
        "verification_status": suggestion.verification_status,
    }
