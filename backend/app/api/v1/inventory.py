from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import (
    INVENTORY_ROLES,
    ClientAuth,
    actor_roles,
    ensure_roles,
    require_actor,
    require_client,
    require_inventory,
    resolve_actor,
)
from app.api.errors import AppError, forbidden, validation_error
from app.api.uploads import read_upload_limited
from app.api_schemas.inventory import (
    AvailabilityList,
    InventoryBalanceList,
    InventoryHoldCreate,
    InventoryHoldList,
    InventoryHoldOut,
    InventoryHoldRelease,
    MaterialCreate,
    MaterialList,
    MaterialOut,
    MaterialTxnCreate,
    MaterialTxnDecision,
    MaterialTxnList,
    MaterialTxnOut,
    MaterialUpdate,
    MaterialWithAvailability,
    StockLocationCreate,
    StockLocationList,
    StockLocationOut,
    StockLocationUpdate,
)
from app.db.models import User
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType, RoleCode
from app.db.session import get_db
from app.services import inventory as inventory_service

router = APIRouter(tags=["inventory"])

# US-004: a negative-stock override is an inventory controller / system action.
OVERRIDE_ROLES = {
    RoleCode.INVENTORY_USER.value,
    RoleCode.SYSTEM_ADMIN.value,
}

# R-05: these roles are not restricted to a personal engineer kit.
NON_FIELD_ROLES = {
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.MASTER_DATA_ADMIN.value,
    RoleCode.INVENTORY_USER.value,
    RoleCode.SYSTEM_ADMIN.value,
    RoleCode.WEBSITE_ADMIN.value,
}


def _field_location_scope(db: Session, actor: User) -> uuid.UUID | None:
    if actor_roles(db, actor) & NON_FIELD_ROLES:
        return None
    return inventory_service.engineer_location_id(db, actor.id)


@router.get("/materials", response_model=MaterialList)
def list_materials(
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=50, ge=1, le=200),
    include_inactive: bool = Query(default=False),
    cursor: str | None = Query(default=None, max_length=500),
):
    assert auth.user is not None
    visibility = inventory_service.pricing_visibility(db, auth.user)
    items, next_cursor = inventory_service.list_materials(
        db,
        q=q,
        limit=limit,
        include_inactive=include_inactive,
        visibility=visibility,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get(
    "/materials/by-barcode/{code}", response_model=MaterialWithAvailability
)
def lookup_material_by_barcode(
    code: str,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    if inventory_service.normalize_barcode(code) is None:
        raise validation_error(
            "Barcode is required.",
            fields=[{"field": "code", "message": "Scan or enter a barcode."}],
        )

    material = inventory_service.find_material_by_barcode(db, code)
    if material is None:
        raise AppError(
            404,
            "BARCODE_NOT_FOUND",
            "No part matches this barcode.",
            title="Barcode not found",
            allowed_actions=["search_materials", "request_master_data"],
        )
    if not material.active:
        raise AppError(
            404,
            "BARCODE_NOT_FOUND",
            "This part is inactive. Request master-data correction.",
            title="Barcode not found",
            fields=[{"field": "barcode", "message": "inactive"}],
            allowed_actions=["search_materials", "request_master_data"],
        )

    assert auth.user is not None
    visibility = inventory_service.pricing_visibility(db, auth.user)
    return inventory_service.material_with_availability(
        db,
        material,
        visibility=visibility,
        location_id=_field_location_scope(db, auth.user),
    )


@router.post("/materials", response_model=MaterialOut, status_code=201)
def create_material(
    payload: MaterialCreate,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    inventory_service.ensure_commercial_fields_allowed(
        db, actor, payload.model_fields_set
    )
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
    result = inventory_service.serialize_material(
        row, visibility=inventory_service.pricing_visibility(db, actor)
    )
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


@router.patch("/materials/{material_id}", response_model=MaterialOut)
def update_material(
    material_id: uuid.UUID,
    payload: MaterialUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    inventory_service.ensure_commercial_fields_allowed(
        db, actor, payload.model_fields_set
    )
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = {
        "material_id": str(material_id),
        **payload.model_dump(mode="json", exclude_unset=True),
    }
    replay = idempotency.get_replay(
        db, "materials.update", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.update_material(
        db,
        material_id,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_material(
        row, visibility=inventory_service.pricing_visibility(db, actor)
    )
    idempotency.save_result(
        db,
        "materials.update",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.put("/materials/{material_id}/image", response_model=MaterialOut)
async def put_material_image(
    material_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    content = await read_upload_limited(
        file,
        inventory_service.MATERIAL_IMAGE_MAX_BYTES,
        code="MATERIAL_IMAGE_TOO_LARGE",
        label="Material image",
    )
    row = inventory_service.set_material_image(
        db,
        material_id,
        content=content,
        mime=file.content_type or "",
        storage=request.app.state.storage,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    return inventory_service.serialize_material(
        row, visibility=inventory_service.pricing_visibility(db, actor)
    )


def _etag_matches(if_none_match: str | None, etag: str) -> bool:
    """Weak comparison for If-None-Match (RFC 9110 §13.1.2).

    Accepts ``*``, a single tag (strong or ``W/`` weak), or a comma-separated
    list. Our ETag is a strong quoted SHA-256; weak comparison ignores the
    ``W/`` prefix and the quotes are part of the tag, as Android echoes them.
    """
    if not if_none_match:
        return False
    target = etag.strip()
    if target.startswith("W/"):
        target = target[2:].strip()
    for raw in if_none_match.split(","):
        candidate = raw.strip()
        if not candidate:
            continue
        if candidate == "*":
            return True
        if candidate.startswith("W/"):
            candidate = candidate[2:].strip()
        if candidate == target:
            return True
    return False


@router.get("/materials/{material_id}/image")
def get_material_image(
    material_id: uuid.UUID,
    request: Request,
    _auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    mime, sha256 = inventory_service.material_image_metadata(
        db, material_id, storage=request.app.state.storage
    )
    etag = f'"{sha256}"'
    headers = {
        "Cache-Control": "private, max-age=300",
        "ETag": etag,
        "X-Content-Type-Options": "nosniff",
    }
    if _etag_matches(request.headers.get("if-none-match"), etag):
        return Response(status_code=304, headers=headers)
    content, mime, sha256 = inventory_service.read_material_image(
        db, material_id, storage=request.app.state.storage
    )
    return Response(content=content, media_type=mime, headers=headers)


@router.delete("/materials/{material_id}/image", status_code=204)
def delete_material_image(
    material_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    inventory_service.delete_material_image(
        db,
        material_id,
        storage=request.app.state.storage,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    return Response(status_code=204)


@router.get("/inventory/transactions", response_model=MaterialTxnList)
def list_inventory_transactions(
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    ticket_id: uuid.UUID | None = Query(default=None),
    material_id: uuid.UUID | None = Query(default=None),
    transaction_type: str | None = Query(default=None, max_length=20),
    location_id: uuid.UUID | None = Query(default=None),
    centre_id: uuid.UUID | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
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
    if transaction_type:
        try:
            transaction_type = InventoryTxnType(transaction_type).value
        except ValueError as exc:
            raise validation_error(
                "Unknown inventory transaction type.",
                fields=[
                    {
                        "field": "transaction_type",
                        "message": (
                            "Use used, damaged, returned, replaced or adjustment."
                        ),
                    }
                ],
            ) from exc
    items, next_cursor = inventory_service.list_transactions(
        db,
        status=status,
        ticket_id=ticket_id,
        material_id=material_id,
        transaction_type=transaction_type,
        location_id=location_id,
        centre_id=centre_id,
        date_from=date_from,
        date_to=date_to,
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
    auth: ClientAuth = Depends(require_inventory),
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
    _auth: ClientAuth = Depends(require_client),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    reviewer = resolve_actor(request, db, payload.reviewer_phone)
    ensure_roles(
        db,
        reviewer,
        INVENTORY_ROLES,
        "This action requires an inventory or master-data role.",
    )
    roles = actor_roles(db, reviewer)
    override_authorised = bool(roles & OVERRIDE_ROLES)
    if payload.allow_negative and not override_authorised:
        raise forbidden(
            "Negative-stock override requires an inventory or system-admin role."
        )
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
        allow_negative=payload.allow_negative,
        override_reason=payload.override_reason,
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
    _auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    include_inactive: bool = Query(default=False),
):
    return {"items": inventory_service.list_locations(db, include_inactive=include_inactive)}


@router.post("/stock-locations", response_model=StockLocationOut, status_code=201)
def create_stock_location(
    payload: StockLocationCreate,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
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
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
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
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    material_id: uuid.UUID | None = Query(default=None),
    part: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=80),
    location_id: uuid.UUID | None = Query(default=None),
    view: str | None = Query(default=None, max_length=30),
    limit: int = Query(default=200, ge=1, le=500),
    include_inactive: bool = Query(default=False),
    cursor: str | None = Query(default=None, max_length=500),
):
    assert auth.user is not None
    scope = _field_location_scope(db, auth.user)
    if scope is not None:
        if location_id is not None and location_id != scope:
            raise forbidden("You can only view availability for your own kit.")
        location_id = scope
    return inventory_service.availability(
        db,
        material_id=material_id,
        part=part,
        category=category,
        location_id=location_id,
        view=view,
        limit=limit,
        include_inactive=include_inactive,
        cursor=cursor,
    )


@router.get("/inventory/holds", response_model=InventoryHoldList)
def list_inventory_holds(
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    material_id: uuid.UUID | None = Query(default=None),
    location_id: uuid.UUID | None = Query(default=None),
):
    return {
        "items": inventory_service.list_holds(
            db,
            status=status,
            material_id=material_id,
            location_id=location_id,
        )
    }


@router.post("/inventory/holds", response_model=InventoryHoldOut, status_code=201)
def create_inventory_hold(
    payload: InventoryHoldCreate,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "inventory.holds.create", key, body, settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.create_hold(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_hold(db, row)
    idempotency.save_result(
        db, "inventory.holds.create", key, body, 201, result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.post(
    "/inventory/holds/{hold_id}/release", response_model=InventoryHoldOut
)
def release_inventory_hold(
    hold_id: uuid.UUID,
    payload: InventoryHoldRelease,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = {"hold_id": str(hold_id), **payload.model_dump(mode="json")}
    replay = idempotency.get_replay(
        db, "inventory.holds.release", key, body, settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.release_hold(
        db,
        hold_id,
        reason=payload.reason,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_hold(db, row)
    idempotency.save_result(
        db, "inventory.holds.release", key, body, 200, result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/inventory/balances", response_model=InventoryBalanceList)
def inventory_balances(
    _auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
    material_id: uuid.UUID | None = Query(default=None),
    stock_location: str | None = Query(default=None, max_length=120),
    include_zero: bool = Query(default=True),
    include_inactive: bool = Query(default=False),
):
    items = inventory_service.balances(
        db,
        material_id=material_id,
        stock_location=stock_location,
        include_zero=include_zero,
        include_inactive=include_inactive,
    )
    return {"items": items}
