from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import (
    ClientAuth,
    require_client,
    require_inventory_or_service,
    resolve_actor,
)
from app.api.errors import validation_error
from app.api_schemas.inventory import (
    AvailabilityList,
    InventoryBalanceList,
    MaterialCreate,
    MaterialList,
    MaterialOut,
    MaterialTxnCreate,
    MaterialTxnDecision,
    MaterialTxnList,
    MaterialTxnOut,
    StockLocationCreate,
    StockLocationList,
    StockLocationOut,
    StockLocationUpdate,
)
from app.db.models.enums import InventoryTxnStatus
from app.db.session import get_db
from app.services import inventory as inventory_service

router = APIRouter(tags=["inventory"])


@router.get("/materials", response_model=MaterialList)
def list_materials(
    _auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=50, ge=1, le=200),
    include_inactive: bool = Query(default=False),
):
    items = inventory_service.list_materials(
        db, q=q, limit=limit, include_inactive=include_inactive
    )
    return {"items": items}


@router.post("/materials", response_model=MaterialOut, status_code=201)
def create_material(
    payload: MaterialCreate,
    request: Request,
    _auth: ClientAuth = Depends(require_inventory_or_service),
    db: Session = Depends(get_db),
):
    actor = resolve_actor(request, db)
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "materials.create", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.create_material(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_material(row)
    idempotency.save_result(
        db,
        "materials.create",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/inventory/transactions", response_model=MaterialTxnList)
def list_inventory_transactions(
    _auth: ClientAuth = Depends(require_inventory_or_service),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    ticket_id: uuid.UUID | None = Query(default=None),
    material_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    cursor: str | None = Query(default=None),
):
    if status:
        try:
            status = InventoryTxnStatus(status).value
        except ValueError as exc:
            raise validation_error(
                "Unknown inventory status.",
                fields=[
                    {
                        "field": "status",
                        "message": "Use proposed, approved or rejected.",
                    }
                ],
            ) from exc
    items, next_cursor = inventory_service.list_transactions(
        db,
        status=status,
        ticket_id=ticket_id,
        material_id=material_id,
        limit=limit,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get(
    "/inventory/transactions/{transaction_id}",
    response_model=MaterialTxnOut,
)
def get_inventory_transaction(
    transaction_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_inventory_or_service),
    db: Session = Depends(get_db),
):
    row = inventory_service.get_transaction(db, transaction_id)
    return inventory_service.serialize_transaction(db, row)


@router.post(
    "/inventory/transactions/{transaction_id}/decision",
    response_model=MaterialTxnOut,
)
def decide_inventory_transaction(
    transaction_id: uuid.UUID,
    payload: MaterialTxnDecision,
    request: Request,
    _auth: ClientAuth = Depends(require_inventory_or_service),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    reviewer = resolve_actor(request, db, payload.reviewer_phone)
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "inventory.transaction.decision",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.get_transaction(db, transaction_id)
    row = inventory_service.decide_transaction(
        db,
        row,
        decision=payload.decision,
        comment=payload.comment,
        reviewer=reviewer,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transaction(db, row)
    idempotency.save_result(
        db,
        "inventory.transaction.decision",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/stock-locations", response_model=StockLocationList)
def list_stock_locations(
    _auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
    include_inactive: bool = Query(default=False),
):
    return {"items": inventory_service.list_locations(db, include_inactive=include_inactive)}


@router.post("/stock-locations", response_model=StockLocationOut, status_code=201)
def create_stock_location(
    payload: StockLocationCreate,
    request: Request,
    _auth: ClientAuth = Depends(require_inventory_or_service),
    db: Session = Depends(get_db),
):
    actor = resolve_actor(request, db)
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "stock_locations.create", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.create_location(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_location(row)
    idempotency.save_result(
        db, "stock_locations.create", key, body, 201, result, settings.idempotency_ttl_hours
    )
    db.commit()
    return result


@router.patch("/stock-locations/{location_id}", response_model=StockLocationOut)
def update_stock_location(
    location_id: uuid.UUID,
    payload: StockLocationUpdate,
    request: Request,
    _auth: ClientAuth = Depends(require_inventory_or_service),
    db: Session = Depends(get_db),
):
    actor = resolve_actor(request, db)
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "stock_locations.update",
        key,
        {"location_id": str(location_id), **body},
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.get_location(db, location_id)
    row = inventory_service.update_location(
        db,
        row,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_location(row)
    idempotency.save_result(
        db,
        "stock_locations.update",
        key,
        {"location_id": str(location_id), **body},
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/inventory/availability", response_model=AvailabilityList)
def inventory_availability(
    _auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
    material_id: uuid.UUID | None = Query(default=None),
    part: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=80),
    location_id: uuid.UUID | None = Query(default=None),
    view: str | None = Query(default=None, max_length=30),
    limit: int = Query(default=200, ge=1, le=500),
):
    return inventory_service.availability(
        db,
        material_id=material_id,
        part=part,
        category=category,
        location_id=location_id,
        view=view,
        limit=limit,
    )


@router.get("/inventory/balances", response_model=InventoryBalanceList)
def inventory_balances(
    _auth: ClientAuth = Depends(require_inventory_or_service),
    db: Session = Depends(get_db),
    material_id: uuid.UUID | None = Query(default=None),
    stock_location: str | None = Query(default=None, max_length=120),
):
    items = inventory_service.balances(
        db,
        material_id=material_id,
        stock_location=stock_location,
    )
    return {"items": items}
