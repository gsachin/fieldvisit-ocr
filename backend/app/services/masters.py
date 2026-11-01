from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.api.errors import conflict, not_found, validation_error
from app.db.models import Centre, Equipment, EquipmentModel, ServiceType, User
from app.api_schemas.masters import EquipmentCreate, ModelCreate
from app.services import audit
from app.services.pagination import decode_cursor, encode_cursor


def serialize_service_type(row: ServiceType) -> dict[str, Any]:
    return {
        "id": row.id,
        "code": row.code,
        "label": row.label,
        "requires_approval": row.requires_approval,
        "checklist": list(row.checklist or []),
    }


def list_service_types(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(ServiceType)
        .where(ServiceType.active.is_(True))
        .order_by(ServiceType.code)
    ).all()
    return [serialize_service_type(row) for row in rows]


def get_service_type(db: Session, service_type_id: uuid.UUID) -> ServiceType:
    row = db.get(ServiceType, service_type_id)
    if row is None or not row.active:
        raise not_found("Service type")
    return row


def serialize_model(row: EquipmentModel) -> dict[str, Any]:
    return {
        "id": row.id,
        "product_code": row.product_code,
        "name": row.name,
        "brand": row.brand,
        "family": row.family,
        "active": row.active,
        "public_description": row.public_description,
        "website_published": row.website_published,
    }


def list_models(
    db: Session,
    *,
    q: str | None,
    limit: int,
    include_inactive: bool = False,
) -> list[dict[str, Any]]:
    stmt = select(EquipmentModel)
    if not include_inactive:
        stmt = stmt.where(EquipmentModel.active.is_(True))
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                EquipmentModel.product_code.ilike(term),
                EquipmentModel.name.ilike(term),
                EquipmentModel.brand.ilike(term),
                EquipmentModel.family.ilike(term),
            )
        )
    rows = db.scalars(
        stmt.order_by(EquipmentModel.name, EquipmentModel.product_code).limit(limit)
    ).all()
    return [serialize_model(row) for row in rows]


def create_model(
    db: Session,
    payload: ModelCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> EquipmentModel:
    product_code = payload.product_code.strip()
    existing = db.scalar(
        select(EquipmentModel).where(
            func.lower(EquipmentModel.product_code) == product_code.casefold()
        )
    )
    if existing is not None:
        raise conflict(
            "MODEL_ALREADY_EXISTS",
            "A model with this product code already exists.",
            allowed_actions=["search_models"],
        )

    row = EquipmentModel(
        product_code=product_code,
        name=payload.name.strip(),
        brand=(payload.brand or "").strip() or None,
        family=(payload.family or "").strip() or None,
        active=payload.active,
        public_description=payload.public_description,
        website_published=payload.website_published,
    )
    db.add(row)
    db.flush()
    audit.record(
        db,
        entity="model",
        entity_id=row.id,
        action="model.created",
        actor_user_id=actor.id,
        after=serialize_model(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def serialize_equipment(db: Session, row: Equipment) -> dict[str, Any]:
    model = db.get(EquipmentModel, row.model_id) if row.model_id else None
    return {
        "id": row.id,
        "centre_id": row.centre_id,
        "make": row.make,
        "model_id": row.model_id,
        "model_name": model.name if model is not None else None,
        "model_code": model.product_code if model is not None else None,
        "model_text": row.model_text,
        "serial_number": row.serial_number,
        "asset_ref": row.asset_ref,
        "status": row.status,
        "install_date": row.install_date,
        "warranty_until": row.warranty_until,
        "created_at": row.created_at,
    }


def get_equipment(db: Session, equipment_id: uuid.UUID) -> Equipment:
    row = db.get(Equipment, equipment_id)
    if row is None:
        raise not_found("Equipment")
    return row


def create_equipment(
    db: Session,
    payload: EquipmentCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> Equipment:
    centre = db.get(Centre, payload.centre_id)
    if centre is None:
        raise validation_error(
            "The centre does not exist.",
            fields=[{"field": "centre_id", "message": "Choose an existing centre."}],
        )

    model = None
    if payload.model_id is not None:
        model = db.get(EquipmentModel, payload.model_id)
        if model is None or not model.active:
            raise validation_error(
                "The selected model is not available.",
                fields=[
                    {"field": "model_id", "message": "Choose an active model or enter the model manually."}
                ],
            )

    model_text = (payload.model_text or "").strip() or None
    if model is not None and not model_text:
        model_text = model.name
    if model is None and not model_text:
        raise validation_error(
            "Enter the equipment model.",
            fields=[
                {
                    "field": "model_text",
                    "message": "Choose a model or type the model printed on the equipment.",
                }
            ],
        )

    serial_number = (payload.serial_number or "").strip() or None
    if serial_number:
        duplicate = db.scalar(
            select(Equipment).where(
                Equipment.centre_id == centre.id,
                func.lower(Equipment.serial_number) == serial_number.casefold(),
            )
        )
        if duplicate is not None:
            raise conflict(
                "EQUIPMENT_ALREADY_EXISTS",
                "Equipment with this serial number is already recorded at the centre.",
                allowed_actions=["open_existing", "correct_serial_number"],
            )

    row = Equipment(
        centre_id=centre.id,
        make=(payload.make or (model.brand if model is not None else None) or "").strip()
        or None,
        model_id=model.id if model is not None else None,
        model_text=model_text,
        serial_number=serial_number,
        asset_ref=(payload.asset_ref or "").strip() or None,
        status="active",
        install_date=payload.install_date,
        warranty_until=payload.warranty_until,
    )
    db.add(row)
    db.flush()
    audit.record(
        db,
        entity="equipment",
        entity_id=row.id,
        action="equipment.created",
        actor_user_id=actor.id,
        after=serialize_equipment(db, row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def list_equipment(
    db: Session,
    *,
    centre_id: uuid.UUID | None,
    q: str | None,
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
    stmt = select(Equipment).order_by(
        Equipment.created_at.desc(), Equipment.id.desc()
    )
    if centre_id is not None:
        stmt = stmt.where(Equipment.centre_id == centre_id)
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.outerjoin(
            EquipmentModel, Equipment.model_id == EquipmentModel.id
        ).where(
            or_(
                Equipment.serial_number.ilike(term),
                Equipment.asset_ref.ilike(term),
                Equipment.model_text.ilike(term),
                Equipment.make.ilike(term),
                EquipmentModel.name.ilike(term),
                EquipmentModel.product_code.ilike(term),
            )
        )
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                Equipment.created_at < created_at,
                and_(Equipment.created_at == created_at, Equipment.id < row_id),
            )
        )
    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id) if has_more and page else None
    )
    return [serialize_equipment(db, row) for row in page], next_cursor
