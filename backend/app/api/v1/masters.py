from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import (
    MASTER_DATA_ROLES,
    TICKET_APPROVER_ROLES,
    ClientAuth,
    actor_roles,
    require_actor,
    require_master_data,
    require_model_reviewer,
    require_system_admin,
)
from app.api.errors import forbidden
from app.db.models.enums import RoleCode
from app.services import identity
from app.api_schemas.admin_config import (
    AdminConfigOut,
    TaxProfileOut,
    TaxProfileUpdate,
)
from app.api_schemas.masters import (
    EquipmentCreate,
    EquipmentHistoryOut,
    EquipmentList,
    EquipmentOut,
    ModelCreate,
    ModelOut,
    ModelReviewRequest,
    ModelUpdate,
    ServiceCatalogueCreate,
    ServiceCatalogueOut,
    ServiceCatalogueUpdate,
    ServiceTypeCreate,
    ServiceTypeOut,
    ServiceTypeUpdate,
)
from app.integrations.notifications.templates import MESSAGE_TEMPLATES
from app.db.session import get_db
from app.services import commercial as commercial_service
from app.services import history as history_service
from app.services import inventory as inventory_service
from app.services import masters as master_service

router = APIRouter(tags=["masters"])


@router.get("/service-types", response_model=list[ServiceTypeOut])
def list_service_types(
    _auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    include_inactive: bool = Query(default=False),
):
    return master_service.list_service_types(db, include_inactive=include_inactive)


@router.post("/service-types", response_model=ServiceTypeOut, status_code=201)
def create_service_type(
    payload: ServiceTypeCreate,
    request: Request,
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    # G11/MDA-054: optional Idempotency-Key protects double-submitted creates.
    key = (request.headers.get("Idempotency-Key") or "").strip() or None
    settings = request.app.state.settings
    body = payload.model_dump(mode="json")
    if key is not None:
        replay = idempotency.get_replay(
            db,
            "service_types.create",
            key,
            body,
            settings.idempotency_ttl_hours,
            request=request,
        )
        if replay is not None:
            return idempotency.replay_response(replay)
    row = master_service.create_service_type(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = master_service.serialize_service_type(row)
    if key is not None:
        idempotency.save_result(
            db,
            "service_types.create",
            key,
            body,
            201,
            result,
            settings.idempotency_ttl_hours,
        )
        db.commit()
    return result


@router.patch("/service-types/{service_type_id}", response_model=ServiceTypeOut)
def update_service_type(
    service_type_id: uuid.UUID,
    payload: ServiceTypeUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    row = master_service.update_service_type(
        db,
        service_type_id,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    return master_service.serialize_service_type(row)


@router.get("/service-catalogue", response_model=list[ServiceCatalogueOut])
def list_service_catalogue(
    q: str | None = Query(default=None, max_length=200),
    include_inactive: bool = Query(default=False),
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """T13/AND-03: Service Master search for pickers, full list for admins.

    With ``q`` any active user searches active services (at most 20 rows) and
    the charge/GST rate are masked for callers outside PRICE_ROLES (field
    users). Without ``q`` the full list (optionally including inactive rows)
    is limited to master-data administrators.
    """
    assert auth.user is not None
    show_price = inventory_service.pricing_visibility(db, auth.user).price_visible
    term = (q or "").strip()
    if term:
        return master_service.search_service_catalogue(
            db, term, show_price=show_price
        )
    if not actor_roles(db, auth.user) & MASTER_DATA_ROLES:
        raise forbidden(
            "Only master-data administrators can list the Service Master."
        )
    return master_service.list_service_catalogue(
        db, include_inactive=include_inactive, show_price=show_price
    )


@router.post("/service-catalogue", response_model=ServiceCatalogueOut, status_code=201)
def create_service_catalogue(
    payload: ServiceCatalogueCreate,
    request: Request,
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    # T13/AND-03: optional Idempotency-Key protects double-submitted creates.
    key = (request.headers.get("Idempotency-Key") or "").strip() or None
    settings = request.app.state.settings
    body = payload.model_dump(mode="json")
    if key is not None:
        replay = idempotency.get_replay(
            db,
            "service_catalogue.create",
            key,
            body,
            settings.idempotency_ttl_hours,
            request=request,
        )
        if replay is not None:
            return idempotency.replay_response(replay)
    row = master_service.create_service_catalogue(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = master_service.serialize_service_catalogue(row)
    if key is not None:
        idempotency.save_result(
            db,
            "service_catalogue.create",
            key,
            body,
            201,
            result,
            settings.idempotency_ttl_hours,
        )
        db.commit()
    return result


@router.patch("/service-catalogue/{service_id}", response_model=ServiceCatalogueOut)
def update_service_catalogue(
    service_id: uuid.UUID,
    payload: ServiceCatalogueUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    row = master_service.update_service_catalogue(
        db,
        service_id,
        payload,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )
    return master_service.serialize_service_catalogue(row)


@router.get("/models", response_model=list[ModelOut])
def list_models(
    _auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=50, ge=1, le=200),
    include_inactive: bool = Query(default=False),
    active: bool | None = Query(default=None),
    website_published: bool | None = Query(default=None),
):
    return master_service.list_models(
        db,
        q=q,
        limit=limit,
        include_inactive=include_inactive,
        active=active,
        website_published=website_published,
    )


@router.post("/models", response_model=ModelOut, status_code=201)
def create_model(
    payload: ModelCreate,
    request: Request,
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    row = master_service.create_model(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    return master_service.serialize_model(db, row)


@router.patch("/models/{model_id}", response_model=ModelOut)
def update_model(
    model_id: uuid.UUID,
    payload: ModelUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    row = master_service.update_model(
        db,
        model_id,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    return master_service.serialize_model(db, row)


@router.get("/equipment", response_model=EquipmentList)
def list_equipment(
    _auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    centre_id: uuid.UUID | None = Query(default=None),
    q: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=50, ge=1, le=200),
    cursor: str | None = Query(default=None),
    model_review_state: str | None = Query(default=None, max_length=20),
    order: str | None = Query(default=None, max_length=10),
):
    items, next_cursor, total_count, state_counts = (
        master_service.list_equipment(
            db,
            centre_id=centre_id,
            q=q,
            limit=limit,
            cursor=cursor,
            model_review_state=model_review_state,
            order=order,
        )
    )
    return {
        "items": items,
        "next_cursor": next_cursor,
        "total_count": total_count,
        "state_counts": state_counts,
    }


@router.post("/equipment", response_model=EquipmentOut, status_code=201)
def create_equipment(
    payload: EquipmentCreate,
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    settings = request.app.state.settings
    replay = idempotency.get_replay(
        db, "equipment.create", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    row = master_service.create_equipment(
        db,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = master_service.serialize_equipment(db, row)
    idempotency.save_result(
        db,
        "equipment.create",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/equipment/{equipment_id}", response_model=EquipmentOut)
def get_equipment(
    equipment_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    row = master_service.get_equipment(db, equipment_id)
    return master_service.serialize_equipment(db, row)


@router.post("/equipment/{equipment_id}/model-review", response_model=EquipmentOut)
def review_equipment_model(
    equipment_id: uuid.UUID,
    payload: ModelReviewRequest,
    request: Request,
    auth: ClientAuth = Depends(require_model_reviewer),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db,
        "equipment.model_review",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        return idempotency.replay_response(replay)
    row = master_service.review_equipment_model(
        db,
        equipment_id,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = master_service.serialize_equipment(db, row)
    idempotency.save_result(
        db,
        "equipment.model_review",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/equipment/{equipment_id}/history", response_model=EquipmentHistoryOut)
def get_equipment_history(
    equipment_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    row = master_service.get_equipment(db, equipment_id)
    assert auth.user is not None
    roles = actor_roles(db, auth.user)
    return history_service.equipment_history(
        db,
        row,
        actor=auth.user,
        is_approver=bool(roles & TICKET_APPROVER_ROLES),
        is_admin=RoleCode.SYSTEM_ADMIN.value in roles,
        team_user_ids=identity.team_user_ids_for_manager(db, auth.user.id),
    )


@router.get("/admin/config", response_model=AdminConfigOut)
def get_admin_config(
    request: Request,
    _auth: ClientAuth = Depends(require_system_admin),
):
    """Read-only configuration surface (FR-036d Option B: env stays authoritative)."""
    settings = request.app.state.settings
    return {
        "mandatory_centre_fields": sorted(settings.mandatory_centre_field_set),
        "notification_template_keys": sorted(MESSAGE_TEMPLATES),
        "runtime_editable": False,
        "source": "environment",
    }


@router.get("/admin/tax-profile", response_model=TaxProfileOut)
def get_admin_tax_profile(
    _auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    """Read the company tax profile (empty shape until first saved)."""
    return commercial_service.serialize_company_tax_profile(
        commercial_service.get_company_tax_profile(db)
    )


@router.put("/admin/tax-profile", response_model=TaxProfileOut)
def put_admin_tax_profile(
    payload: TaxProfileUpdate,
    request: Request,
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    """Save the single-row company tax profile and audit the change."""
    assert auth.user is not None
    row = commercial_service.upsert_company_tax_profile(
        db,
        payload,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )
    return commercial_service.serialize_company_tax_profile(row)
