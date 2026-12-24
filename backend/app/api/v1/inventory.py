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
    require_opening_stock,
    require_receipt,
    require_system_admin,
    require_transfer,
    resolve_actor,
)
from app.api.errors import AppError, forbidden, validation_error
from app.api.uploads import read_upload_limited
from app.api_schemas.inventory import (
    AdjustmentCreate,
    AvailabilityList,
    InventoryBalanceList,
    InventoryHoldCreate,
    InventoryHoldList,
    InventoryHoldOut,
    InventoryHoldRelease,
    MaterialCreate,
    MaterialList,
    MaterialLocationMinimumList,
    MaterialLocationMinimumOut,
    MaterialLocationMinimumUpdate,
    MaterialOut,
    MaterialTxnCreate,
    MaterialTxnDecision,
    MaterialTxnList,
    MaterialTxnOut,
    MaterialUpdate,
    MaterialWithAvailability,
    OpeningStockCreate,
    PendingSummaryOut,
    ProjectionRepairOut,
    ProjectionRepairRequest,
    ProjectionStatusOut,
    StockCountAdminClose,
    StockCountCancel,
    StockCountCreate,
    StockCountLineUpdate,
    StockCountPreviewOut,
    StockCountRefreshPreviewOut,
    StockCountSessionList,
    StockCountSessionOut,
    StockLocationCreate,
    StockLocationList,
    StockLocationOut,
    StockLocationUpdate,
    StockSummaryOut,
    StockTransferCancelRequest,
    StockTransferCreate,
    StockTransferList,
    StockTransferOut,
    SupplierReceiptCreate,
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
    items, next_cursor, total_count = inventory_service.list_materials(
        db,
        q=q,
        limit=limit,
        include_inactive=include_inactive,
        visibility=visibility,
        cursor=cursor,
    )
    return {
        "items": items,
        "next_cursor": next_cursor,
        "total_count": total_count,
    }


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


@router.get("/materials/{material_id}", response_model=MaterialOut)
def get_material(
    material_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """MDA-143: direct by-ID read for the dashboard detail/edit pages.

    Returns active and inactive materials (the detail and edit pages show
    inactive records) with the same MW-05 pricing/cost masking as the list.
    """

    assert auth.user is not None
    row = inventory_service.get_material(db, material_id)
    visibility = inventory_service.pricing_visibility(db, auth.user)
    return inventory_service.material_response(db, row, visibility=visibility)


@router.get(
    "/materials/{material_id}/location-minimums",
    response_model=MaterialLocationMinimumList,
)
def list_material_location_minimums(
    material_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    """MW-08: per-location minimum overrides for a material."""

    return {"items": inventory_service.list_location_minimums(db, material_id)}


@router.put(
    "/materials/{material_id}/location-minimums/{location_id}",
    response_model=MaterialLocationMinimumOut,
)
def set_material_location_minimum(
    material_id: uuid.UUID,
    location_id: uuid.UUID,
    payload: MaterialLocationMinimumUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    """MW-08: set (or clear with null) a per-location minimum override."""

    assert auth.user is not None
    return inventory_service.set_location_minimum(
        db,
        material_id,
        location_id,
        payload.minimum_level,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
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
    result = inventory_service.material_response(
        db, row, visibility=inventory_service.pricing_visibility(db, actor)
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
    result = inventory_service.material_response(
        db, row, visibility=inventory_service.pricing_visibility(db, actor)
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
    return inventory_service.material_response(
        db, row, visibility=inventory_service.pricing_visibility(db, actor)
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
    date_to_exclusive: datetime | None = Query(default=None),
    count_session_id: uuid.UUID | None = Query(default=None),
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
                            "Use used, damaged, returned, replaced, "
                            "adjustment or opening."
                        ),
                    }
                ],
            ) from exc
    items, next_cursor, total_count = inventory_service.list_transactions(
        db,
        status=status,
        ticket_id=ticket_id,
        material_id=material_id,
        transaction_type=transaction_type,
        location_id=location_id,
        centre_id=centre_id,
        date_from=date_from,
        date_to=date_to,
        date_to_exclusive=date_to_exclusive,
        count_session_id=count_session_id,
        limit=limit,
        cursor=cursor,
        include_cost=inventory_service.pricing_visibility(db, auth.user).cost_visible,
    )
    return {
        "items": items,
        "next_cursor": next_cursor,
        "total_count": total_count,
    }


@router.post(
    "/inventory/transfers",
    response_model=StockTransferOut,
    status_code=201,
)
def create_stock_transfer(
    payload: StockTransferCreate,
    request: Request,
    auth: ClientAuth = Depends(require_transfer),
    db: Session = Depends(get_db),
):
    """MW-19: create and dispatch a stock transfer (paired transfer_out)."""

    assert auth.user is not None
    actor = auth.user
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "inventory.transfer.dispatch",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    transfer = inventory_service.create_stock_transfer(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transfer(db, transfer)
    idempotency.save_result(
        db,
        "inventory.transfer.dispatch",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/inventory/transfers", response_model=StockTransferList)
def list_stock_transfers(
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    source_location_id: uuid.UUID | None = Query(default=None),
    destination_location_id: uuid.UUID | None = Query(default=None),
    material_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    cursor: str | None = Query(default=None),
):
    assert auth.user is not None
    items, next_cursor = inventory_service.list_transfers(
        db,
        status=status,
        source_location_id=source_location_id,
        destination_location_id=destination_location_id,
        material_id=material_id,
        limit=limit,
        cursor=cursor,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.get(
    "/inventory/transfers/{transfer_id}", response_model=StockTransferOut
)
def get_stock_transfer(
    transfer_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    transfer = inventory_service.get_transfer(db, transfer_id)
    return inventory_service.serialize_transfer(db, transfer)


@router.post(
    "/inventory/transfers/{transfer_id}/receive",
    response_model=StockTransferOut,
)
def receive_stock_transfer(
    transfer_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_transfer),
    db: Session = Depends(get_db),
):
    """MW-19: receive all lines at the destination (paired transfer_in)."""

    assert auth.user is not None
    actor = auth.user
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = {"transfer_id": str(transfer_id)}
    replay = idempotency.get_replay(
        db,
        "inventory.transfer.receive",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    transfer = inventory_service.receive_stock_transfer(
        db,
        transfer_id,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transfer(db, transfer)
    idempotency.save_result(
        db,
        "inventory.transfer.receive",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.post(
    "/inventory/transfers/{transfer_id}/cancel",
    response_model=StockTransferOut,
)
def cancel_stock_transfer(
    transfer_id: uuid.UUID,
    payload: StockTransferCancelRequest,
    request: Request,
    auth: ClientAuth = Depends(require_transfer),
    db: Session = Depends(get_db),
):
    """MW-19: cancel a dispatched transfer before receipt."""

    assert auth.user is not None
    actor = auth.user
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = {"transfer_id": str(transfer_id), **payload.model_dump(mode="json")}
    replay = idempotency.get_replay(
        db,
        "inventory.transfer.cancel",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    transfer = inventory_service.cancel_stock_transfer(
        db,
        transfer_id,
        reason=payload.reason,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transfer(db, transfer)
    idempotency.save_result(
        db,
        "inventory.transfer.cancel",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.post(
    "/inventory/receipts",
    response_model=MaterialTxnOut,
    status_code=201,
)
def create_supplier_receipt(
    payload: SupplierReceiptCreate,
    request: Request,
    auth: ClientAuth = Depends(require_receipt),
    db: Session = Depends(get_db),
):
    """MW-18: direct-post a supplier receipt / GRN (received movement)."""

    assert auth.user is not None
    actor = auth.user
    commercial_fields = set(payload.model_fields_set)
    if payload.received_cost_price_minor is None:
        # Explicit null carries no snapshot; only a non-null cost is restricted.
        commercial_fields.discard("received_cost_price_minor")
    inventory_service.ensure_commercial_fields_allowed(
        db, actor, commercial_fields
    )
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "inventory.supplier_receipt",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.create_supplier_receipt(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transaction(
        db,
        row,
        include_cost=inventory_service.pricing_visibility(db, actor).cost_visible,
    )
    idempotency.save_result(
        db,
        "inventory.supplier_receipt",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/inventory/receipts", response_model=MaterialTxnList)
def list_supplier_receipts(
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
    supplier: str | None = Query(default=None, max_length=120),
    material_id: uuid.UUID | None = Query(default=None),
    location_id: uuid.UUID | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    date_to_exclusive: datetime | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    cursor: str | None = Query(default=None),
):
    """MW-18: paginated supplier receipt list.

    Filters: supplier, material, stock location, free-text ``q`` (partial,
    case-insensitive across supplier name, GRN reference, GRN line, invoice
    reference and material code), and date range (``date_from`` inclusive,
    ``date_to_exclusive`` half-open). Returns the filtered ``total_count``.
    """

    assert auth.user is not None
    items, next_cursor, total_count = inventory_service.list_transactions(
        db,
        status=None,
        ticket_id=None,
        material_id=material_id,
        transaction_type=InventoryTxnType.RECEIVED.value,
        location_id=location_id,
        centre_id=None,
        date_from=date_from,
        date_to=date_to,
        date_to_exclusive=date_to_exclusive,
        supplier=supplier,
        reference=q,
        limit=limit,
        cursor=cursor,
        include_cost=inventory_service.pricing_visibility(db, auth.user).cost_visible,
    )
    return {
        "items": items,
        "next_cursor": next_cursor,
        "total_count": total_count,
    }


@router.post(
    "/inventory/opening-stock",
    response_model=MaterialTxnOut,
    status_code=201,
)
def create_opening_stock(
    payload: OpeningStockCreate,
    request: Request,
    auth: ClientAuth = Depends(require_opening_stock),
    db: Session = Depends(get_db),
):
    """MW-01.1: direct-post opening stock once per material/location."""

    assert auth.user is not None
    actor = auth.user
    inventory_service.ensure_commercial_fields_allowed(
        db, actor, payload.model_fields_set
    )
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "inventory.opening_stock",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.create_opening_stock(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transaction(
        db,
        row,
        include_cost=inventory_service.pricing_visibility(db, actor).cost_visible,
    )
    idempotency.save_result(
        db,
        "inventory.opening_stock",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.post(
    "/inventory/adjustments",
    response_model=MaterialTxnOut,
    status_code=201,
)
def create_adjustment(
    payload: AdjustmentCreate,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    """MW-01.2: propose an adjustment (increase/decrease) for second-person approval."""

    assert auth.user is not None
    actor = auth.user
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "inventory.adjustment.propose",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = inventory_service.create_adjustment(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transaction(
        db,
        row,
        include_cost=inventory_service.pricing_visibility(db, actor).cost_visible,
    )
    idempotency.save_result(
        db,
        "inventory.adjustment.propose",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get(
    "/inventory/transactions/{transaction_id}",
    response_model=MaterialTxnOut,
)
def get_inventory_transaction(
    transaction_id: uuid.UUID,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    row = inventory_service.get_transaction(db, transaction_id)
    return inventory_service.serialize_transaction(
        db,
        row,
        include_cost=inventory_service.pricing_visibility(db, auth.user).cost_visible,
    )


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
            "Your role cannot approve negative-stock overrides. Ask an "
            "inventory user or system admin."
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
        expected_projected=payload.expected_projected,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_transaction(
        db,
        row,
        include_cost=inventory_service.pricing_visibility(db, reviewer).cost_visible,
    )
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
    result = inventory_service.serialize_locations(db, [row])[0]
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
    result = inventory_service.serialize_locations(db, [row])[0]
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


@router.get("/inventory/stock-summary", response_model=StockSummaryOut)
def inventory_stock_summary(
    _auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
    material_id: uuid.UUID | None = Query(default=None),
    location_id: uuid.UUID | None = Query(default=None),
    part: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=80),
):
    """MW-08: low-stock count/reorder aggregate consistent with availability."""

    return inventory_service.stock_summary(
        db,
        material_id=material_id,
        location_id=location_id,
        part=part,
        category=category,
    )


@router.get("/inventory/availability", response_model=AvailabilityList)
def inventory_availability(
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    material_id: uuid.UUID | None = Query(default=None),
    part: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=80),
    location_id: uuid.UUID | None = Query(default=None),
    view: str | None = Query(default=None, max_length=30),
    stock_status: str | None = Query(default=None, max_length=30),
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
        stock_status=stock_status,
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


@router.get("/inventory/pending-summary", response_model=PendingSummaryOut)
def inventory_pending_summary(
    _auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    """MW-01.3: accurate server count/oldest age of proposed movements."""

    return inventory_service.pending_summary(db)


@router.get("/inventory/projection-status", response_model=ProjectionStatusOut)
def inventory_projection_status(
    _auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
    material_id: uuid.UUID | None = Query(default=None),
    location_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
):
    """MW-15: system-admin projection drift check (metadata recorded)."""

    return inventory_service.projection_status(
        db,
        material_id=material_id,
        location_id=location_id,
        limit=limit,
        offset=offset,
    )


@router.post("/inventory/projection-repair", response_model=ProjectionRepairOut)
def inventory_projection_repair(
    payload: ProjectionRepairRequest,
    request: Request,
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    """MW-15: admin-only, reasoned projection rebuild from the ledger."""

    assert auth.user is not None
    return inventory_service.repair_projection(
        db,
        actor=auth.user,
        reason=payload.reason,
        material_id=payload.material_id,
        location_id=payload.location_id,
        expected_drift_version=payload.expected_drift_version,
        request_id=getattr(request.state, "request_id", None),
    )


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


# --- MW-20 / DEC-01: cycle count sessions and variance proposals ----------


@router.post(
    "/inventory/counts", response_model=StockCountSessionOut, status_code=201
)
def create_inventory_count(
    payload: StockCountCreate,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    """Create a draft count session for one active location/scope.

    MDA-243: creation is idempotent on ``Idempotency-Key`` so a retry or
    double-submit replays the original session instead of creating a second
    count.
    """

    assert auth.user is not None
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "inventory.counts.create",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)
    session = inventory_service.create_count_session(
        db,
        payload,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_count_session(
        db, session, actor_id=auth.user.id
    )
    idempotency.save_result(
        db,
        "inventory.counts.create",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/inventory/counts", response_model=StockCountSessionList)
def list_inventory_counts(
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=30),
    location_id: uuid.UUID | None = Query(default=None),
    q: str | None = Query(default=None, max_length=100),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    cursor: str | None = Query(default=None, max_length=500),
    limit: int = Query(default=50, ge=1, le=200),
):
    assert auth.user is not None
    items, next_cursor = inventory_service.list_count_sessions(
        db,
        status=status,
        location_id=location_id,
        q=q,
        date_from=date_from,
        date_to=date_to,
        cursor=cursor,
        limit=limit,
        actor_id=auth.user.id,
    )
    return {"items": items, "next_cursor": next_cursor}


@router.post(
    "/inventory/counts/preview", response_model=StockCountPreviewOut
)
def preview_inventory_count(
    payload: StockCountCreate,
    _auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    """MDA-206/MDA-226: pre-flight material/line count without creating."""

    return inventory_service.preview_count_scope(db, payload)


@router.get(
    "/inventory/counts/{count_id}", response_model=StockCountSessionOut
)
def get_inventory_count(
    count_id: uuid.UUID,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    session = inventory_service.get_count_session(db, count_id)
    return inventory_service.serialize_count_session(
        db, session, actor_id=auth.user.id
    )


@router.post(
    "/inventory/counts/{count_id}/start", response_model=StockCountSessionOut
)
def start_inventory_count(
    count_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    session = inventory_service.start_count_session(
        db,
        count_id,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )
    return inventory_service.serialize_count_session(
        db, session, actor_id=auth.user.id
    )


@router.patch(
    "/inventory/counts/{count_id}/lines/{line_id}",
    response_model=StockCountSessionOut,
)
def update_inventory_count_line(
    count_id: uuid.UUID,
    line_id: uuid.UUID,
    payload: StockCountLineUpdate,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    session = inventory_service.update_count_line(
        db,
        count_id,
        line_id,
        payload,
        actor=auth.user,
    )
    return inventory_service.serialize_count_session(
        db, session, actor_id=auth.user.id
    )


@router.get(
    "/inventory/counts/{count_id}/refresh-preview",
    response_model=StockCountRefreshPreviewOut,
)
def preview_inventory_count_refresh(
    count_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    """MDA-222: preview which lines/counts a snapshot refresh will clear."""

    return inventory_service.preview_count_refresh(db, count_id)


@router.post(
    "/inventory/counts/{count_id}/refresh", response_model=StockCountSessionOut
)
def refresh_inventory_count(
    count_id: uuid.UUID,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    session, cleared_ids = inventory_service.refresh_count_session(
        db, count_id, actor=auth.user
    )
    payload = inventory_service.serialize_count_session(
        db, session, actor_id=auth.user.id
    )
    payload["cleared_line_ids"] = cleared_ids
    payload["cleared_counted_line_count"] = len(cleared_ids)
    return payload


@router.post(
    "/inventory/counts/{count_id}/submit", response_model=StockCountSessionOut
)
def submit_inventory_count(
    count_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    session = inventory_service.submit_count_session(
        db,
        count_id,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )
    return inventory_service.serialize_count_session(
        db, session, actor_id=auth.user.id
    )


@router.post(
    "/inventory/counts/{count_id}/admin-close",
    response_model=StockCountSessionOut,
)
def admin_close_inventory_count(
    count_id: uuid.UUID,
    payload: StockCountAdminClose,
    request: Request,
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    """G06/MDA-250: system-admin recovery for a stuck submitted count."""

    assert auth.user is not None
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "inventory.count.admin_close",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)
    session = inventory_service.admin_close_count_session(
        db,
        count_id,
        payload,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )
    result = inventory_service.serialize_count_session(
        db, session, actor_id=auth.user.id
    )
    idempotency.save_result(
        db,
        "inventory.count.admin_close",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.post(
    "/inventory/counts/{count_id}/cancel", response_model=StockCountSessionOut
)
def cancel_inventory_count(
    count_id: uuid.UUID,
    payload: StockCountCancel,
    request: Request,
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    session = inventory_service.cancel_count_session(
        db,
        count_id,
        payload,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )
    return inventory_service.serialize_count_session(
        db, session, actor_id=auth.user.id
    )
