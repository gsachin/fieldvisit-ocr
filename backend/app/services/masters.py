from __future__ import annotations

import re
import uuid
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.api.errors import conflict, forbidden, not_found, validation_error
from app.db.base import utcnow
from app.db.models.enums import AttachmentKind, ModelReviewState
from app.db.models import (
    Attachment,
    Centre,
    Equipment,
    EquipmentModel,
    Role,
    ServiceCatalogue,
    ServiceType,
    Submission,
    Ticket,
    User,
    UserRole,
)
from app.api_schemas.masters import (
    EquipmentCreate,
    ModelCreate,
    ModelReviewRequest,
    ModelUpdate,
    ServiceCatalogueCreate,
    ServiceCatalogueUpdate,
    ServiceTypeCreate,
    ServiceTypeUpdate,
)
from app.services import audit
from app.services.pagination import decode_cursor, encode_cursor

# Roles that may link a nameplate photo uploaded by another user's submission.
_NAMEPLATE_REVIEW_ROLES = {"master_data_admin", "system_admin"}


def serialize_service_type(
    row: ServiceType, *, ticket_count: int = 0
) -> dict[str, Any]:
    return {
        "id": row.id,
        "code": row.code,
        "label": row.label,
        "active": row.active,
        "requires_approval": row.requires_approval,
        "checklist": list(row.checklist or []),
        "ticket_count": int(ticket_count),
    }


def list_service_types(
    db: Session, *, include_inactive: bool = False
) -> list[dict[str, Any]]:
    stmt = select(ServiceType).order_by(ServiceType.code)
    if not include_inactive:
        stmt = stmt.where(ServiceType.active.is_(True))
    rows = db.scalars(stmt).all()
    usage_counts: dict[uuid.UUID, int] = {}
    if rows:
        count_rows = db.execute(
            select(Ticket.service_type_id, func.count(Ticket.id))
            .where(Ticket.service_type_id.in_([row.id for row in rows]))
            .group_by(Ticket.service_type_id)
        ).all()
        usage_counts = {service_type_id: int(count) for service_type_id, count in count_rows}
    return [
        serialize_service_type(row, ticket_count=usage_counts.get(row.id, 0))
        for row in rows
    ]


def get_service_type(db: Session, service_type_id: uuid.UUID) -> ServiceType:
    row = db.get(ServiceType, service_type_id)
    if row is None or not row.active:
        raise not_found("Service type")
    return row


_SERVICE_CODE_RE = re.compile(r"^[a-z0-9][a-z0-9_]{1,39}$")


def _service_code(value: str) -> str:
    code = (
        " ".join((value or "").split())
        .strip()
        .lower()
        .replace("-", "_")
        .replace(" ", "_")
    )
    if not _SERVICE_CODE_RE.match(code):
        raise validation_error(
            "The service code is not valid.",
            fields=[
                {
                    "field": "code",
                    "message": "Use 2-40 letters, digits or underscores.",
                }
            ],
        )
    return code


def _service_checklist(values: list[str] | None) -> list[str]:
    cleaned: list[str] = []
    for item in values or []:
        text = " ".join(str(item).split()).strip()
        if not text:
            continue
        if len(text) > 200:
            raise validation_error(
                "A checklist item is too long.",
                fields=[
                    {
                        "field": "checklist",
                        "message": "Keep each item to 200 characters or fewer.",
                    }
                ],
            )
        if text not in cleaned:
            cleaned.append(text)
    return cleaned


def create_service_type(
    db: Session,
    payload: ServiceTypeCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> ServiceType:
    code = _service_code(payload.code)
    existing = db.scalar(
        select(ServiceType).where(func.lower(ServiceType.code) == code)
    )
    if existing is not None:
        raise conflict(
            "SERVICE_TYPE_ALREADY_EXISTS",
            "A service type with this code already exists.",
            allowed_actions=["edit_service_type"],
        )
    label = " ".join(payload.label.split()).strip()
    if not label:
        raise validation_error(
            "Enter a service type label.",
            fields=[{"field": "label", "message": "Enter a label."}],
        )
    row = ServiceType(
        code=code,
        label=label,
        active=True,
        requires_approval=payload.requires_approval,
        checklist=_service_checklist(payload.checklist),
    )
    db.add(row)
    db.flush()
    audit.record(
        db,
        entity="service_type",
        entity_id=row.id,
        action="service_type.created",
        actor_user_id=actor.id,
        after=serialize_service_type(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def update_service_type(
    db: Session,
    service_type_id: uuid.UUID,
    payload: ServiceTypeUpdate,
    *,
    actor: User,
    request_id: str | None = None,
) -> ServiceType:
    row = db.get(ServiceType, service_type_id)
    if row is None:
        raise not_found("Service type")
    before = serialize_service_type(row)
    data = payload.model_dump(exclude_unset=True)
    if "label" in data:
        label = " ".join((data["label"] or "").split()).strip()
        if not label:
            raise validation_error(
                "Enter a service type label.",
                fields=[{"field": "label", "message": "Enter a label."}],
            )
        row.label = label
    if "requires_approval" in data:
        row.requires_approval = bool(data["requires_approval"])
    if "active" in data:
        row.active = bool(data["active"])
    if "checklist" in data:
        row.checklist = _service_checklist(data["checklist"])
    audit.record(
        db,
        entity="service_type",
        entity_id=row.id,
        action="service_type.updated",
        actor_user_id=actor.id,
        before=before,
        after=serialize_service_type(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


# --- T13/AND-03: billable Service Master ---


def serialize_service_catalogue(
    row: ServiceCatalogue, *, show_price: bool = True
) -> dict[str, Any]:
    """Catalogue row for API responses.

    ``show_price=False`` masks the charge and GST rate (null) for callers
    outside PRICE_ROLES, the same masking rule the materials master uses.
    """
    return {
        "id": row.id,
        "code": row.code,
        "name": row.name,
        "description": row.description,
        "sac_code": row.sac_code,
        "standard_charge_paise": row.standard_charge_paise if show_price else None,
        "gst_rate_bp": row.gst_rate_bp if show_price else None,
        "active": row.active,
    }


def list_service_catalogue(
    db: Session, *, include_inactive: bool = False, show_price: bool = True
) -> list[dict[str, Any]]:
    stmt = select(ServiceCatalogue)
    if not include_inactive:
        stmt = stmt.where(ServiceCatalogue.active.is_(True))
    rows = db.scalars(stmt.order_by(ServiceCatalogue.code)).all()
    return [serialize_service_catalogue(row, show_price=show_price) for row in rows]


def search_service_catalogue(
    db: Session, q: str, *, show_price: bool = True, limit: int = 20
) -> list[dict[str, Any]]:
    """Field-user picker search: active services only, at most 20 rows."""
    term = f"%{q.strip()}%"
    stmt = (
        select(ServiceCatalogue)
        .where(
            ServiceCatalogue.active.is_(True),
            or_(
                ServiceCatalogue.code.ilike(term),
                ServiceCatalogue.name.ilike(term),
                ServiceCatalogue.description.ilike(term),
            ),
        )
        .order_by(ServiceCatalogue.name, ServiceCatalogue.code)
        .limit(max(1, min(int(limit), 20)))
    )
    rows = db.scalars(stmt).all()
    return [serialize_service_catalogue(row, show_price=show_price) for row in rows]


def _catalogue_code(value: str) -> str:
    code = " ".join((value or "").split()).strip()
    if len(code) < 2 or len(code) > 40:
        raise validation_error(
            "The service code is not valid.",
            fields=[
                {
                    "field": "code",
                    "message": "Use 2-40 characters for the service code.",
                }
            ],
        )
    return code


def _catalogue_name(value: str | None) -> str:
    name = " ".join((value or "").split()).strip()
    if not name:
        raise validation_error(
            "Enter a service name.",
            fields=[{"field": "name", "message": "Enter a name."}],
        )
    if len(name) > 200:
        raise validation_error(
            "The service name is too long.",
            fields=[
                {"field": "name", "message": "Keep the name to 200 characters or fewer."}
            ],
        )
    return name


def _catalogue_optional_text(value: str | None) -> str | None:
    text = " ".join((value or "").split()).strip()
    return text or None


def create_service_catalogue(
    db: Session,
    payload: ServiceCatalogueCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> ServiceCatalogue:
    code = _catalogue_code(payload.code)
    existing = db.scalar(
        select(ServiceCatalogue).where(func.lower(ServiceCatalogue.code) == code.casefold())
    )
    if existing is not None:
        raise conflict(
            "SERVICE_CATALOGUE_ALREADY_EXISTS",
            "A service with this code already exists.",
            allowed_actions=["edit_service_catalogue"],
        )
    row = ServiceCatalogue(
        code=code,
        name=_catalogue_name(payload.name),
        description=_catalogue_optional_text(payload.description),
        sac_code=_catalogue_optional_text(payload.sac_code),
        standard_charge_paise=payload.standard_charge_paise,
        gst_rate_bp=payload.gst_rate_bp,
        active=True,
    )
    db.add(row)
    db.flush()
    audit.record(
        db,
        entity="service_catalogue",
        entity_id=row.id,
        action="service_catalogue.created",
        actor_user_id=actor.id,
        after=serialize_service_catalogue(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def update_service_catalogue(
    db: Session,
    service_id: uuid.UUID,
    payload: ServiceCatalogueUpdate,
    *,
    actor: User,
    request_id: str | None = None,
) -> ServiceCatalogue:
    row = db.get(ServiceCatalogue, service_id)
    if row is None:
        raise not_found("Service")
    before = serialize_service_catalogue(row)
    data = payload.model_dump(exclude_unset=True)
    if "name" in data:
        row.name = _catalogue_name(data["name"])
    if "description" in data:
        row.description = _catalogue_optional_text(data["description"])
    if "sac_code" in data:
        row.sac_code = _catalogue_optional_text(data["sac_code"])
    if "standard_charge_paise" in data:
        charge = data["standard_charge_paise"]
        if charge is None:
            raise validation_error(
                "Enter a standard charge.",
                fields=[
                    {
                        "field": "standard_charge_paise",
                        "message": "The standard charge is required.",
                    }
                ],
            )
        row.standard_charge_paise = charge
    if "gst_rate_bp" in data:
        gst = data["gst_rate_bp"]
        if gst is None:
            raise validation_error(
                "Enter a GST rate.",
                fields=[{"field": "gst_rate_bp", "message": "The GST rate is required."}],
            )
        row.gst_rate_bp = gst
    if "active" in data:
        row.active = bool(data["active"])
    audit.record(
        db,
        entity="service_catalogue",
        entity_id=row.id,
        action="service_catalogue.updated",
        actor_user_id=actor.id,
        before=before,
        after=serialize_service_catalogue(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def _model_usage_counts(
    db: Session, model_ids: list[uuid.UUID]
) -> dict[uuid.UUID, int]:
    if not model_ids:
        return {}
    rows = db.execute(
        select(Equipment.model_id, func.count())
        .where(Equipment.model_id.in_(model_ids))
        .group_by(Equipment.model_id)
    ).all()
    return {model_id: int(count) for model_id, count in rows}


def serialize_model(
    db: Session,
    row: EquipmentModel,
    usage_counts: dict[uuid.UUID, int] | None = None,
) -> dict[str, Any]:
    if usage_counts is not None:
        usage = usage_counts.get(row.id, 0)
    else:
        usage = int(
            db.scalar(
                select(func.count())
                .select_from(Equipment)
                .where(Equipment.model_id == row.id)
            )
            or 0
        )
    return {
        "id": row.id,
        "product_code": row.product_code,
        "name": row.name,
        "brand": row.brand,
        "family": row.family,
        "active": row.active,
        "public_description": row.public_description,
        "website_published": row.website_published,
        "equipment_usage_count": usage,
    }


def list_models(
    db: Session,
    *,
    q: str | None,
    limit: int,
    include_inactive: bool = False,
    active: bool | None = None,
    website_published: bool | None = None,
) -> list[dict[str, Any]]:
    stmt = select(EquipmentModel)
    if active is not None:
        stmt = stmt.where(EquipmentModel.active.is_(active))
    elif not include_inactive:
        stmt = stmt.where(EquipmentModel.active.is_(True))
    if website_published is not None:
        stmt = stmt.where(
            EquipmentModel.website_published.is_(website_published)
        )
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
    rows = list(
        db.scalars(
            stmt.order_by(EquipmentModel.name, EquipmentModel.product_code).limit(limit)
        ).all()
    )
    counts = _model_usage_counts(db, [row.id for row in rows])
    return [serialize_model(db, row, counts) for row in rows]


def _validate_model_publication(active: bool, website_published: bool) -> None:
    """G11/MDA-043: an inactive model cannot remain published on the website."""
    if not active and website_published:
        raise validation_error(
            "An inactive model cannot be published to the website.",
            fields=[
                {
                    "field": "website_published",
                    "message": (
                        "Unpublish the model or keep it active before saving; "
                        "inactive models cannot be published."
                    ),
                }
            ],
            allowed_actions=["unpublish_model", "reactivate_model"],
        )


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

    _validate_model_publication(payload.active, payload.website_published)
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
        after=serialize_model(db, row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def update_model(
    db: Session,
    model_id: uuid.UUID,
    payload: ModelUpdate,
    *,
    actor: User,
    request_id: str | None = None,
) -> EquipmentModel:
    row = db.get(EquipmentModel, model_id)
    if row is None:
        raise not_found("Model")
    before = serialize_model(db, row)
    data = payload.model_dump(exclude_unset=True)

    if "name" in data:
        name = " ".join((data["name"] or "").split()).strip()
        if not name:
            raise validation_error(
                "Enter the model name.",
                fields=[{"field": "name", "message": "Enter the model name."}],
            )
        row.name = name
    for field in ("brand", "family", "public_description"):
        if field in data:
            value = (data[field] or "").strip()
            setattr(row, field, value or None)
    effective_active = bool(data["active"]) if "active" in data else row.active
    effective_published = (
        bool(data["website_published"])
        if "website_published" in data
        else row.website_published
    )
    _validate_model_publication(effective_active, effective_published)
    if "active" in data:
        row.active = effective_active
    if "website_published" in data:
        row.website_published = effective_published

    audit.record(
        db,
        entity="model",
        entity_id=row.id,
        action="model.updated",
        actor_user_id=actor.id,
        before=before,
        after=serialize_model(db, row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def _nameplate_attachment_id(db: Session, equipment_id: uuid.UUID) -> uuid.UUID | None:
    return db.scalar(
        select(Attachment.id)
        .where(
            Attachment.equipment_id == equipment_id,
            Attachment.kind == AttachmentKind.SERIAL_PHOTO,
        )
        .order_by(Attachment.created_at.desc())
        .limit(1)
    )


def serialize_equipment(db: Session, row: Equipment) -> dict[str, Any]:
    model = db.get(EquipmentModel, row.model_id) if row.model_id else None
    centre = db.get(Centre, row.centre_id)
    creator = db.get(User, row.created_by) if row.created_by else None
    reviewer = (
        db.get(User, row.model_reviewed_by) if row.model_reviewed_by else None
    )
    return {
        "id": row.id,
        "centre_id": row.centre_id,
        "centre_name": centre.centre_name if centre is not None else None,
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
        "nameplate_attachment_id": _nameplate_attachment_id(db, row.id),
        "model_review_state": row.model_review_state,
        "model_review_note": row.model_review_note,
        "model_reviewed_by": row.model_reviewed_by,
        "model_reviewed_by_name": (
            reviewer.name if reviewer is not None else None
        ),
        "model_reviewed_at": row.model_reviewed_at,
        "created_by": row.created_by,
        "created_by_name": creator.name if creator is not None else None,
        "created_at": row.created_at,
    }


def get_equipment(db: Session, equipment_id: uuid.UUID) -> Equipment:
    row = db.get(Equipment, equipment_id)
    if row is None:
        raise not_found("Equipment")
    return row


def locked_equipment_stmt(equipment_id: uuid.UUID):
    """Row-lock one equipment record for a model-review decision (MDA-299).

    The lock serialises concurrent reviewers; the pending-state guard below
    then lets exactly one decision through.
    """

    return (
        select(Equipment)
        .where(Equipment.id == equipment_id)
        .with_for_update()
    )


def _resolve_nameplate_attachment(
    db: Session, attachment_id: uuid.UUID, *, actor: User
) -> Attachment:
    attachment = db.get(Attachment, attachment_id)
    if attachment is None:
        raise validation_error(
            "The nameplate photo was not found.",
            fields=[
                {
                    "field": "nameplate_attachment_id",
                    "message": "Upload the nameplate photo again.",
                }
            ],
        )
    if attachment.kind != AttachmentKind.SERIAL_PHOTO:
        raise validation_error(
            "This attachment is not a nameplate photo.",
            fields=[
                {
                    "field": "nameplate_attachment_id",
                    "message": "Choose the serial/nameplate photo.",
                }
            ],
        )
    if attachment.equipment_id is not None:
        raise conflict(
            "NAMEPLATE_ALREADY_LINKED",
            "This nameplate photo is already linked to another equipment record.",
            allowed_actions=["upload_another"],
        )
    owner_id = (
        db.scalar(select(Submission.user_id).where(Submission.id == attachment.submission_id))
        if attachment.submission_id is not None
        else None
    )
    if owner_id != actor.id and not _has_nameplate_review_role(db, actor.id):
        raise forbidden("The nameplate photo belongs to another user's submission.")
    return attachment


def _has_nameplate_review_role(db: Session, user_id: uuid.UUID) -> bool:
    roles = db.scalars(
        select(Role.code)
        .join(UserRole, UserRole.role_id == Role.id)
        .where(UserRole.user_id == user_id)
    ).all()
    return bool(set(roles) & _NAMEPLATE_REVIEW_ROLES)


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

    nameplate = (
        _resolve_nameplate_attachment(db, payload.nameplate_attachment_id, actor=actor)
        if payload.nameplate_attachment_id is not None
        else None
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
        model_review_state=(
            ModelReviewState.NOT_REQUIRED.value
            if model is not None
            else ModelReviewState.PENDING.value
        ),
        install_date=payload.install_date,
        warranty_until=payload.warranty_until,
        created_by=actor.id,
    )
    db.add(row)
    db.flush()
    if nameplate is not None:
        nameplate.equipment_id = row.id
        db.flush()
        audit.record(
            db,
            entity="equipment",
            entity_id=row.id,
            action="equipment.nameplate_linked",
            actor_user_id=actor.id,
            after={"attachment_id": nameplate.id},
            request_id=request_id,
        )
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
    model_review_state: str | None = None,
    order: str | None = None,
) -> tuple[list[dict[str, Any]], str | None, int, dict[str, int]]:
    """List equipment with review-queue totals, state counts and stable order.

    G10/MDA-020/023/295: ``order=oldest|newest`` (default newest for existing
    callers), cursor comparison follows the sort direction, ``total_count``
    matches the active filters and ``state_counts`` is the review-state
    backlog (ignores q and the state filter; honours centre_id) so a search
    that matches nothing can still show the real pending backlog.
    """
    sort_order = (order or "newest").strip().lower()
    if sort_order not in {"oldest", "newest"}:
        raise validation_error(
            "Unknown equipment order.",
            fields=[{"field": "order", "message": "Use oldest or newest."}],
        )

    base_conditions = []
    if centre_id is not None:
        base_conditions.append(Equipment.centre_id == centre_id)

    state_counts_raw: dict[str, int] = {}
    count_stmt = (
        select(Equipment.model_review_state, func.count(Equipment.id))
        .select_from(Equipment)
        .where(*base_conditions)
        .group_by(Equipment.model_review_state)
    )
    for state_value, count in db.execute(count_stmt).all():
        key = (
            state_value.value
            if hasattr(state_value, "value")
            else str(state_value)
        )
        state_counts_raw[key] = int(count)
    state_counts = {
        state.value: state_counts_raw.get(state.value, 0)
        for state in ModelReviewState
    }

    conditions = list(base_conditions)
    if model_review_state is not None:
        allowed_states = {state.value for state in ModelReviewState}
        if model_review_state not in allowed_states:
            raise validation_error(
                "Unknown model review state.",
                fields=[
                    {
                        "field": "model_review_state",
                        "message": "Use not_required, pending, approved or rejected.",
                    }
                ],
            )
        conditions.append(
            Equipment.model_review_state == model_review_state
        )
    q_condition = None
    if q:
        term = f"%{q.strip()}%"
        q_condition = or_(
            Equipment.serial_number.ilike(term),
            Equipment.asset_ref.ilike(term),
            Equipment.model_text.ilike(term),
            Equipment.make.ilike(term),
            EquipmentModel.name.ilike(term),
            EquipmentModel.product_code.ilike(term),
        )

    total_stmt = select(func.count(Equipment.id)).select_from(Equipment)
    if q_condition is not None:
        total_stmt = total_stmt.outerjoin(
            EquipmentModel, Equipment.model_id == EquipmentModel.id
        )
        total_stmt = total_stmt.where(*conditions, q_condition)
    else:
        total_stmt = total_stmt.where(*conditions)
    total_count = int(db.scalar(total_stmt) or 0)

    if sort_order == "oldest":
        stmt = select(Equipment).order_by(
            Equipment.created_at.asc(), Equipment.id.asc()
        )
    else:
        stmt = select(Equipment).order_by(
            Equipment.created_at.desc(), Equipment.id.desc()
        )
    if q_condition is not None:
        stmt = stmt.outerjoin(
            EquipmentModel, Equipment.model_id == EquipmentModel.id
        ).where(*conditions, q_condition)
    else:
        stmt = stmt.where(*conditions)
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        if sort_order == "oldest":
            stmt = stmt.where(
                or_(
                    Equipment.created_at > created_at,
                    and_(
                        Equipment.created_at == created_at,
                        Equipment.id > row_id,
                    ),
                )
            )
        else:
            stmt = stmt.where(
                or_(
                    Equipment.created_at < created_at,
                    and_(
                        Equipment.created_at == created_at,
                        Equipment.id < row_id,
                    ),
                )
            )
    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id) if has_more and page else None
    )
    return (
        [serialize_equipment(db, row) for row in page],
        next_cursor,
        total_count,
        state_counts,
    )


def review_equipment_model(
    db: Session,
    equipment_id: uuid.UUID,
    payload: ModelReviewRequest,
    *,
    actor: User,
    request_id: str | None = None,
) -> Equipment:
    row = db.scalar(locked_equipment_stmt(equipment_id))
    if row is None:
        raise not_found("Equipment")
    # MDA-299: only a pending review can be decided. A retry/second reviewer
    # must not silently overwrite the recorded state, reviewer and timestamp.
    if row.model_review_state != ModelReviewState.PENDING.value:
        raise conflict(
            "EQUIPMENT_REVIEW_ALREADY_DECIDED",
            (
                "This equipment model review is already "
                f"{row.model_review_state}; only a pending review can be decided."
            ),
            allowed_actions=["view_equipment"],
        )
    before = serialize_equipment(db, row)

    if payload.decision == "link":
        if payload.model_id is None:
            raise validation_error(
                "Choose a model to link.",
                fields=[{"field": "model_id", "message": "Choose an active model."}],
            )
        model = db.get(EquipmentModel, payload.model_id)
        if model is None or not model.active:
            raise validation_error(
                "The selected model is not available.",
                fields=[{"field": "model_id", "message": "Choose an active model."}],
            )
        row.model_id = model.id
        row.model_text = model.name
        if not (row.make or "").strip():
            row.make = model.brand
        state = ModelReviewState.APPROVED.value
    elif payload.decision == "approve_text":
        if not (row.model_text or "").strip():
            raise validation_error(
                "There is no model text to approve.",
                fields=[
                    {
                        "field": "model_text",
                        "message": "The equipment has no printed model to approve.",
                    }
                ],
            )
        state = ModelReviewState.APPROVED.value
    else:
        if not (payload.note or "").strip():
            raise validation_error(
                "Add a note explaining why the printed model text is rejected.",
                fields=[
                    {
                        "field": "note",
                        "message": "A review note is required when rejecting.",
                    }
                ],
                allowed_actions=["add_review_note"],
            )
        state = ModelReviewState.REJECTED.value

    row.model_review_state = state
    row.model_review_note = (payload.note or "").strip() or None
    row.model_reviewed_by = actor.id
    row.model_reviewed_at = utcnow()
    audit.record(
        db,
        entity="equipment",
        entity_id=row.id,
        action="equipment.model_reviewed",
        actor_user_id=actor.id,
        before=before,
        after=serialize_equipment(db, row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row
