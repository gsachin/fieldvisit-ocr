from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from app import address_fields
from app.api.deps import ClientAuth, require_actor
from app.api.errors import AppError, validation_error
from app.api_schemas.addresses import AddressResolveRequest, AddressResolveResponse
from app.services import addresses as address_service

router = APIRouter(prefix="/address", tags=["addresses"])


@router.post("/resolve", response_model=AddressResolveResponse)
async def resolve_address(
    payload: AddressResolveRequest,
    request: Request,
    _auth: ClientAuth = Depends(require_actor),
):
    pin = payload.pin.strip() if payload.pin and payload.pin.strip() else None
    if pin is not None:
        message = address_fields.pin_validation_error(pin, required=True)
        if message:
            raise validation_error(
                "The PIN code is not valid.",
                fields=[{"field": "pin", "message": message}],
            )
    result = await address_service.resolve(request.app.state.geocoder, payload)
    if pin is not None:
        address = result.get("address") or {}
        if (
            isinstance(address, dict)
            and (address.get("latitude") is None or address.get("longitude") is None)
        ):
            raise AppError(
                503,
                "GEOCODER_NOT_CONFIGURED",
                "PIN code location lookup is not configured on this host.",
                title="Geocoder unavailable",
                allowed_actions=["enter_address_manually", "retry"],
            )
    return result
