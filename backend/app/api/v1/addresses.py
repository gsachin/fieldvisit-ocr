from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from app.api.deps import ClientAuth, require_actor
from app.api_schemas.addresses import AddressResolveRequest, AddressResolveResponse
from app.services import addresses as address_service

router = APIRouter(prefix="/address", tags=["addresses"])


@router.post("/resolve", response_model=AddressResolveResponse)
async def resolve_address(
    payload: AddressResolveRequest,
    request: Request,
    _auth: ClientAuth = Depends(require_actor),
):
    result = await address_service.resolve(request.app.state.geocoder, payload)
    return result
