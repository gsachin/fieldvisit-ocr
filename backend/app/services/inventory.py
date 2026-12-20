from __future__ import annotations

import base64
import hashlib
import json
import logging
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, not_found, validation_error
from app.integrations.storage.base import Storage
from app.api_schemas.inventory import (
    InventoryHoldCreate,
    MaterialCreate,
    MaterialTxnCreate,
    MaterialUpdate,
    StockLocationCreate,
    StockLocationUpdate,
)
from app.db.models import (
    Attachment,
    CommercialRelease,
    InventoryBalance,
    InventoryHold,
    InventoryTransaction,
    Material,
    PartsRelease,
    Role,
    StockLocation,
    Ticket,
    TicketEvent,
    User,
    UserRole,
)
from app.db.models.enums import (
    AttachmentKind,
    InventoryTxnStatus,
    InventoryTxnType,
    RoleCode,
    TicketStatus,
    UserStatus,
)
from app.services import audit, notifications
from app.services.pagination import decode_cursor, encode_cursor

MATERIAL_EVIDENCE_KINDS = {AttachmentKind.MATERIAL_SLIP, AttachmentKind.OTHER}
MATERIAL_TICKET_STATUSES = {
    TicketStatus.APPROVED,
    TicketStatus.IN_PROGRESS,
    TicketStatus.AWAITING_INFORMATION,
}
# Quantities are signed in the ledger. Used, damaged and replacement stock leave
# the store; returns add stock; adjustments carry their signed quantity (BR-15).
NEGATIVE_TYPES = {
    InventoryTxnType.USED,
    InventoryTxnType.DAMAGED,
    InventoryTxnType.REPLACED,
}


LOCATION_KINDS = {"stores", "van", "engineer"}
_BARCODE_STRIP = re.compile(r"[\s-]+")

# DG-MM-06: a hold without an explicit expiry lives for 30 days. Explicit
# future expiries remain allowed; inventory roles are unchanged.
HOLD_DEFAULT_TTL_DAYS = 30

# MM-C (DG-MM-02): product images are JPEG/PNG/WebP only, up to 5 MB. The
# bytes live in private object storage; the master row keeps the key/hash.
MATERIAL_IMAGE_MAX_BYTES = 5 * 1024 * 1024
MATERIAL_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

logger = logging.getLogger(__name__)

# MW-05 / DEC-02 / DEC-07: one masking rule for material pricing everywhere.
# Sale price/GST are visible to PRICE_ROLES; standard cost/valuation is
# restricted to COST_ROLES. Service/workload callers act as the actor resolved
# by MW-13, so there is no implicit service bypass.
PRICE_ROLES = frozenset(
    {
        RoleCode.REPORTING_MANAGER.value,
        RoleCode.MASTER_DATA_ADMIN.value,
        RoleCode.SYSTEM_ADMIN.value,
        RoleCode.INVENTORY_USER.value,
    }
)
COST_ROLES = frozenset(
    {
        RoleCode.MASTER_DATA_ADMIN.value,
        RoleCode.SYSTEM_ADMIN.value,
    }
)
# Keys that carry cost/valuation data and follow COST_ROLES when present.
_COST_KEYS = (
    "cost_price_minor",
    "received_cost_price_minor",
    "valuation_minor",
    "stock_value_minor",
)

# MW-06 / DEC-02: commercial fields are editable only by master-data/system
# admins; inventory_user edits stock fields and sees commercial fields
# read-only. Future commercial fields (cost_price_minor, chargeable) are
# listed now so MW-04 inherits the same guard.
COMMERCIAL_FIELDS = frozenset(
    {
        "unit_price_minor",
        "gst_rate_bp",
        "hsn_sac",
        "cost_price_minor",
        "chargeable",
    }
)


@dataclass(frozen=True)
class PricingVisibility:
    price_visible: bool
    cost_visible: bool
    roles: frozenset[str]


def pricing_visibility(db: Session, actor: User) -> PricingVisibility:
    """Resolve the material pricing/cost visibility for an acting user."""

    roles = frozenset(
        db.scalars(
            select(Role.code)
            .join(UserRole, UserRole.role_id == Role.id)
            .where(UserRole.user_id == actor.id)
        ).all()
    )
    return PricingVisibility(
        price_visible=bool(roles & PRICE_ROLES),
        cost_visible=bool(roles & COST_ROLES),
        roles=roles,
    )


def ensure_commercial_fields_allowed(
    db: Session, actor: User, supplied_fields: set[str] | frozenset[str]
) -> None:
    """Reject commercial-field mutations from roles outside COMMERCIAL editors.

    Only the presence of a commercial field in the request payload matters
    (PATCH omit = unchanged); the UI omits disabled fields for
    ``inventory_user``.
    """

    restricted = sorted(set(supplied_fields) & COMMERCIAL_FIELDS)
    if not restricted:
        return
    if pricing_visibility(db, actor).roles & COST_ROLES:
        return
    raise AppError(
        403,
        "COMMERCIAL_FIELD_FORBIDDEN",
        "Only master-data or system admins can edit commercial fields.",
        title="Commercial field forbidden",
        fields=[
            {
                "field": field,
                "message": "Only master-data or system admins can edit this field.",
            }
            for field in restricted
        ],
        allowed_actions=["ask_administrator"],
    )


def mask_material_pricing(
    data: dict[str, Any], visibility: PricingVisibility
) -> dict[str, Any]:
    """Apply the single MW-05 masking rule to a material-bearing payload."""

    masked = dict(data)
    masked["price_visible"] = visibility.price_visible
    masked["cost_visible"] = visibility.cost_visible
    if not visibility.price_visible:
        masked["unit_price_minor"] = None
        masked["gst_rate_bp"] = None
    if not visibility.cost_visible:
        for key in _COST_KEYS:
            if key in masked:
                masked[key] = None
    return masked


def normalize_barcode(value: str | None) -> str | None:
    """Canonical barcode form (US-003 TAC-2): uppercase, no spaces/hyphens."""

    if value is None:
        return None
    canonical = _BARCODE_STRIP.sub("", value).strip().upper()
    return canonical or None


def _clean(value: str | None) -> str | None:
    cleaned = " ".join((value or "").split()).strip()
    return cleaned or None


def serialize_location(row: StockLocation) -> dict[str, Any]:
    return {
        "id": row.id,
        "code": row.code,
        "name": row.name,
        "kind": row.kind,
        "active": row.active,
        "user_id": row.user_id,
        "warehouse_location_id": row.warehouse_location_id,
    }


def _validate_location_links(
    db: Session,
    kind: str,
    user_id: uuid.UUID | None,
    warehouse_location_id: uuid.UUID | None,
    *,
    current_id: uuid.UUID | None = None,
) -> None:
    """R-05: engineer -> user; van -> stores warehouse; stores -> optional parent."""
    if kind not in LOCATION_KINDS:
        raise validation_error(
            "Unknown stock-location kind.",
            fields=[{"field": "kind", "message": "Use stores, van or engineer."}],
        )
    if user_id is not None:
        if kind != "engineer":
            raise validation_error(
                "Only engineer locations can link to a user.",
                fields=[{"field": "user_id", "message": "Clear the user link."}],
            )
        user = db.get(User, user_id)
        if user is None or user.status != UserStatus.ACTIVE:
            raise validation_error(
                "The linked engineer account is not active.",
                fields=[{"field": "user_id", "message": "Choose an active user."}],
            )
    elif kind == "engineer":
        raise validation_error(
            "An engineer location needs a linked user.",
            fields=[{"field": "user_id", "message": "Choose the engineer."}],
        )
    if kind == "van" and warehouse_location_id is None:
        raise validation_error(
            "A van location needs a warehouse link.",
            fields=[
                {
                    "field": "warehouse_location_id",
                    "message": "Choose the stores location.",
                }
            ],
        )
    if warehouse_location_id is not None:
        if current_id is not None and warehouse_location_id == current_id:
            raise validation_error(
                "A location cannot be its own warehouse.",
                fields=[
                    {
                        "field": "warehouse_location_id",
                        "message": "Choose a different stores location.",
                    }
                ],
            )
        target = db.get(StockLocation, warehouse_location_id)
        if target is None or target.kind != "stores" or not target.active:
            raise validation_error(
                "The warehouse must be an active stores location.",
                fields=[
                    {
                        "field": "warehouse_location_id",
                        "message": "Choose an active stores location.",
                    }
                ],
            )


def engineer_location_id(
    db: Session, user_id: uuid.UUID
) -> uuid.UUID | None:
    """The active engineer kit linked to this user, if any (R-05)."""
    return db.scalar(
        select(StockLocation.id).where(
            StockLocation.kind == "engineer",
            StockLocation.user_id == user_id,
            StockLocation.active.is_(True),
        ).limit(1)
    )


def find_location(db: Session, code: str) -> StockLocation | None:
    cleaned = _clean(code)
    if cleaned is None:
        return None
    return db.scalar(
        select(StockLocation).where(func.lower(StockLocation.code) == cleaned.casefold())
    )


def get_location(db: Session, location_id: uuid.UUID) -> StockLocation:
    row = db.get(StockLocation, location_id)
    if row is None:
        raise not_found("Stock location")
    return row


def list_locations(db: Session, *, include_inactive: bool = False) -> list[dict[str, Any]]:
    stmt = select(StockLocation)
    if not include_inactive:
        stmt = stmt.where(StockLocation.active.is_(True))
    rows = db.scalars(stmt.order_by(StockLocation.name, StockLocation.code)).all()
    return [serialize_location(row) for row in rows]


def create_location(
    db: Session,
    payload: StockLocationCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> StockLocation:
    code = _clean(payload.code)
    assert code is not None
    if find_location(db, code) is not None:
        raise conflict(
            "LOCATION_ALREADY_EXISTS",
            "A stock location with this code already exists.",
            allowed_actions=["list_locations"],
        )
    kind = payload.kind
    if kind not in LOCATION_KINDS:
        raise validation_error(
            "Unknown stock-location kind.",
            fields=[{"field": "kind", "message": "Use stores, van or engineer."}],
        )
    _validate_location_links(
        db, kind, payload.user_id, payload.warehouse_location_id
    )
    row = StockLocation(
        code=code,
        name=_clean(payload.name) or code,
        kind=kind,
        active=payload.active,
        user_id=payload.user_id,
        warehouse_location_id=payload.warehouse_location_id,
    )
    db.add(row)
    db.flush()
    audit.record(
        db,
        entity="stock_location",
        entity_id=row.id,
        action="stock_location.created",
        actor_user_id=actor.id,
        after=serialize_location(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def update_location(
    db: Session,
    row: StockLocation,
    payload: StockLocationUpdate,
    *,
    actor: User,
    request_id: str | None = None,
) -> StockLocation:
    before = serialize_location(row)
    fields = payload.model_fields_set
    if payload.name is not None:
        row.name = _clean(payload.name) or row.name
    if "kind" in fields and payload.kind is not None:
        if payload.kind not in LOCATION_KINDS:
            raise validation_error(
                "Unknown stock-location kind.",
                fields=[{"field": "kind", "message": "Use stores, van or engineer."}],
            )
        row.kind = payload.kind
    if "active" in fields and payload.active is not None:
        row.active = payload.active
    if "user_id" in fields:
        row.user_id = payload.user_id
    if "warehouse_location_id" in fields:
        row.warehouse_location_id = payload.warehouse_location_id
    if {"kind", "user_id", "warehouse_location_id"} & fields:
        _validate_location_links(
            db,
            row.kind,
            row.user_id,
            row.warehouse_location_id,
            current_id=row.id,
        )
    db.flush()
    audit.record(
        db,
        entity="stock_location",
        entity_id=row.id,
        action="stock_location.updated",
        actor_user_id=actor.id,
        before=before,
        after=serialize_location(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def ensure_location(
    db: Session,
    name: str,
    *,
    kind: str = "stores",
) -> StockLocation:
    """Resolve a location by code or create it (master-data convenience)."""

    existing = find_location(db, name)
    if existing is not None:
        return existing
    code = _clean(name)
    assert code is not None
    row = StockLocation(code=code[:60], name=code[:120], kind=kind, active=True)
    db.add(row)
    db.flush()
    return row


def serialize_material(
    row: Material, *, visibility: PricingVisibility | None = None
) -> dict[str, Any]:
    """Serialize a material.

    With ``visibility`` the response applies the MW-05 masking rule and carries
    ``price_visible``/``cost_visible``. Without it (audit snapshots and other
    internal callers) the raw stored values are preserved.
    """

    default_code = (
        row.default_location.code if row.default_location is not None else None
    )
    data = {
        "id": row.id,
        "code": row.code,
        "name": row.name,
        "description": row.description,
        "unit": row.unit,
        "active": row.active,
        "default_stock_location": default_code,
        "default_location_id": row.default_location_id,
        "category": row.category,
        "unit_price_minor": row.unit_price_minor,
        "hsn_sac": row.hsn_sac,
        "gst_rate_bp": row.gst_rate_bp,
        "part_number": row.part_number,
        "barcode": row.barcode,
        "minimum_level": (
            float(row.minimum_level) if row.minimum_level is not None else None
        ),
        "serialised": row.serialised,
        "has_image": row.image_storage_key is not None,
    }
    if visibility is None:
        return data
    return mask_material_pricing(data, visibility)


def _encode_pair_cursor(first: str, second: str) -> str:
    raw = json.dumps([first, second], ensure_ascii=False).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def _decode_pair_cursor(cursor: str, field: str = "cursor") -> tuple[str, str]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8")
        pair = json.loads(raw)
        if not isinstance(pair, list) or len(pair) != 2:
            raise ValueError("cursor shape")
        first, second = str(pair[0]), str(pair[1])
        return first, second
    except (ValueError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise validation_error(
            "Cursor is not valid.",
            fields=[
                {
                    "field": field,
                    "message": "Use the next_cursor value from the previous page.",
                }
            ],
        ) from exc


def list_materials(
    db: Session,
    *,
    q: str | None,
    limit: int,
    include_inactive: bool = False,
    visibility: PricingVisibility,
    cursor: str | None = None,
) -> tuple[list[dict[str, Any]], str | None]:
    """List materials (MW-03 keyset cursor on name + unique code)."""

    stmt = select(Material)
    if not include_inactive:
        stmt = stmt.where(Material.active.is_(True))
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Material.code.ilike(term),
                Material.name.ilike(term),
            )
        )
    if cursor:
        after_name, after_code = _decode_pair_cursor(cursor)
        stmt = stmt.where(
            or_(
                Material.name > after_name,
                and_(
                    Material.name == after_name,
                    Material.code > after_code,
                ),
            )
        )
    rows = db.scalars(
        stmt.order_by(Material.name.asc(), Material.code.asc()).limit(limit + 1)
    ).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        _encode_pair_cursor(page[-1].name, page[-1].code)
        if has_more and page
        else None
    )
    return (
        [serialize_material(row, visibility=visibility) for row in page],
        next_cursor,
    )


def create_material(
    db: Session,
    payload: MaterialCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> Material:
    code = payload.code.strip()
    existing = db.scalar(
        select(Material).where(func.lower(Material.code) == code.casefold())
    )
    if existing is not None:
        raise conflict(
            "MATERIAL_ALREADY_EXISTS",
            "A material with this code already exists.",
            allowed_actions=["search_materials"],
        )

    barcode = normalize_barcode(payload.barcode)
    if barcode is not None:
        duplicate = db.scalar(select(Material).where(Material.barcode == barcode))
        if duplicate is not None:
            raise conflict(
                "BARCODE_DUPLICATE",
                "Another material already uses this barcode.",
                allowed_actions=["search_materials", "request_master_data"],
            )
    part_number = _clean(payload.part_number)
    if part_number is not None:
        duplicate = db.scalar(
            select(Material).where(Material.part_number == part_number)
        )
        if duplicate is not None:
            raise conflict(
                "PART_NUMBER_DUPLICATE",
                "Another material already uses this part number.",
                allowed_actions=["search_materials", "request_master_data"],
            )

    default_location: StockLocation | None = None
    if payload.default_location_id is not None:
        default_location = get_location(db, payload.default_location_id)
    elif _clean(payload.default_stock_location) is not None:
        # US-002: a material's default location is a real master row; the
        # free-text field remains as the legacy display hint.
        default_location = ensure_location(
            db, _clean(payload.default_stock_location) or ""
        )
    if default_location is not None and not default_location.active:
        raise AppError(
            422,
            "LOCATION_INACTIVE",
            "The default stock location is inactive.",
            title="Location inactive",
            allowed_actions=["activate_location", "choose_another_location"],
        )

    row = Material(
        code=code,
        name=payload.name.strip(),
        description=(payload.description or "").strip() or None,
        unit=payload.unit.strip(),
        active=payload.active,
        default_location_id=(
            default_location.id if default_location is not None else None
        ),
        category=_clean(payload.category),
        unit_price_minor=payload.unit_price_minor,
        hsn_sac=(payload.hsn_sac or "").strip() or None,
        gst_rate_bp=payload.gst_rate_bp,
        part_number=part_number,
        barcode=barcode,
        minimum_level=(
            Decimal(str(payload.minimum_level))
            if payload.minimum_level is not None
            else None
        ),
        serialised=payload.serialised,
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        detail = str(getattr(exc, "orig", exc)).lower()
        if "part_number" in detail or "ix_materials_part_number_unique" in detail:
            raise conflict(
                "PART_NUMBER_DUPLICATE",
                "Another material already uses this part number.",
                allowed_actions=["search_materials", "request_master_data"],
            ) from None
        raise conflict(
            "BARCODE_DUPLICATE" if barcode is not None else "MATERIAL_ALREADY_EXISTS",
            "Another material already uses this barcode."
            if barcode is not None
            else "A material with this code already exists.",
            allowed_actions=["search_materials", "request_master_data"],
        ) from None
    audit.record(
        db,
        entity="material",
        entity_id=row.id,
        action="material.created",
        actor_user_id=actor.id,
        after=serialize_material(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def find_material_by_barcode(db: Session, barcode: str | None) -> Material | None:
    canonical = normalize_barcode(barcode)
    if canonical is None:
        return None
    return db.scalar(select(Material).where(Material.barcode == canonical))


def get_material(
    db: Session, material_id: uuid.UUID, *, for_update: bool = False
) -> Material:
    stmt = select(Material).where(Material.id == material_id)
    if for_update:
        stmt = stmt.with_for_update()
    row = db.scalar(stmt)
    if row is None:
        raise not_found("Material")
    return row


def update_material(
    db: Session,
    material_id: uuid.UUID,
    payload: MaterialUpdate,
    *,
    actor: User,
    request_id: str | None = None,
) -> Material:
    """Audited partial update for master-data correction (F-09).

    ``code`` is immutable (not in the request schema). Price/GST editing is
    gated by the route's inventory-role dependency; there is no finance role
    in the current role model.
    """
    row = get_material(db, material_id, for_update=True)
    before = serialize_material(row)
    fields = payload.model_fields_set

    if "name" in fields:
        name = (payload.name or "").strip()
        if not name:
            raise validation_error(
                "Material name is required.",
                fields=[{"field": "name", "message": "Enter a material name."}],
            )
        row.name = name
    if "description" in fields:
        row.description = (payload.description or "").strip() or None
    if "unit" in fields:
        unit = (payload.unit or "").strip()
        if not unit:
            raise validation_error(
                "Unit is required.",
                fields=[{"field": "unit", "message": "Enter a unit."}],
            )
        row.unit = unit
    if "active" in fields:
        assert payload.active is not None
        row.active = payload.active
    if "category" in fields:
        row.category = _clean(payload.category)
    if "unit_price_minor" in fields:
        assert payload.unit_price_minor is not None
        row.unit_price_minor = payload.unit_price_minor
    if "hsn_sac" in fields:
        row.hsn_sac = _clean(payload.hsn_sac)
    if "gst_rate_bp" in fields:
        assert payload.gst_rate_bp is not None
        row.gst_rate_bp = payload.gst_rate_bp
    if "minimum_level" in fields:
        if payload.minimum_level is not None and payload.minimum_level < 0:
            raise validation_error(
                "The minimum level cannot be negative.",
                fields=[
                    {
                        "field": "minimum_level",
                        "message": "Enter zero or a positive quantity.",
                    }
                ],
            )
        row.minimum_level = (
            Decimal(str(payload.minimum_level))
            if payload.minimum_level is not None
            else None
        )
    if "part_number" in fields:
        part_number = _clean(payload.part_number)
        if part_number is not None:
            duplicate = db.scalar(
                select(Material).where(
                    Material.part_number == part_number,
                    Material.id != row.id,
                )
            )
            if duplicate is not None:
                raise conflict(
                    "PART_NUMBER_DUPLICATE",
                    "Another material already uses this part number.",
                    allowed_actions=["search_materials", "request_master_data"],
                )
        row.part_number = part_number
    if "serialised" in fields:
        assert payload.serialised is not None
        row.serialised = payload.serialised

    if "barcode" in fields:
        barcode = normalize_barcode(payload.barcode)
        if barcode is not None:
            duplicate = db.scalar(
                select(Material).where(
                    Material.barcode == barcode,
                    Material.id != row.id,
                )
            )
            if duplicate is not None:
                raise conflict(
                    "BARCODE_DUPLICATE",
                    "Another material already uses this barcode.",
                    allowed_actions=["search_materials", "request_master_data"],
                )
        row.barcode = barcode

    default_changed = False
    if "default_location_id" in fields or "default_stock_location" in fields:
        previous_default = row.default_location_id
        default_location: StockLocation | None = None
        if (
            "default_location_id" in fields
            and payload.default_location_id is not None
        ):
            default_location = get_location(db, payload.default_location_id)
        elif (
            "default_stock_location" in fields
            and _clean(payload.default_stock_location) is not None
        ):
            default_location = ensure_location(
                db, _clean(payload.default_stock_location) or ""
            )
        if default_location is not None and not default_location.active:
            raise AppError(
                422,
                "LOCATION_INACTIVE",
                "The default stock location is inactive.",
                title="Location inactive",
                allowed_actions=["activate_location", "choose_another_location"],
            )
        row.default_location_id = (
            default_location.id if default_location is not None else None
        )
        default_changed = row.default_location_id != previous_default

    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        detail = str(getattr(exc, "orig", exc)).lower()
        if "part_number" in detail or "ix_materials_part_number_unique" in detail:
            raise conflict(
                "PART_NUMBER_DUPLICATE",
                "Another material already uses this part number.",
                allowed_actions=["search_materials", "request_master_data"],
            ) from None
        raise conflict(
            "BARCODE_DUPLICATE",
            "Another material already uses this barcode.",
            allowed_actions=["search_materials", "request_master_data"],
        ) from None

    # F-03 follow-up: a default-location move re-keys every ledger row that
    # falls back to it, so rebuild this material's projection in-transaction.
    if default_changed:
        recompute_balances(db, material_id=row.id, commit=False)

    audit.record(
        db,
        entity="material",
        entity_id=row.id,
        action="material.updated",
        actor_user_id=actor.id,
        before=before,
        after=serialize_material(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def _image_meta(row: Material) -> dict[str, Any]:
    return {
        "has_image": row.image_storage_key is not None,
        "mime": row.image_mime,
        "sha256": row.image_sha256,
    }


def _sniff_material_image(content: bytes, mime: str) -> None:
    """Reject a declared MIME type that does not match the bytes.

    Images are served with ``nosniff``; checking the signature prevents a
    mislabeled payload from being echoed back under an image content type.
    """
    if mime == "image/jpeg":
        valid = content.startswith(b"\xff\xd8\xff")
    elif mime == "image/png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n")
    elif mime == "image/webp":
        valid = (
            len(content) >= 12
            and content[:4] == b"RIFF"
            and content[8:12] == b"WEBP"
        )
    else:
        valid = False
    if not valid:
        raise AppError(
            422,
            "MATERIAL_IMAGE_INVALID",
            "The file is not a valid JPEG, PNG or WebP image.",
            title="Invalid material image",
        )


def _delete_stored_image(storage: Storage, storage_key: str) -> None:
    """Best-effort cleanup after the database row no longer references it."""
    try:
        storage.delete(storage_key)
    except FileNotFoundError:
        return
    except Exception:  # noqa: BLE001 - cleanup must not fail a committed write
        logger.warning(
            "Could not delete material image object %s", storage_key, exc_info=True
        )


def set_material_image(
    db: Session,
    material_id: uuid.UUID,
    *,
    content: bytes,
    mime: str,
    storage: Storage,
    actor: User,
    request_id: str | None = None,
) -> Material:
    """Upload/replace a material image (MM-C).

    The object is written before the row changes; a failed commit leaves the
    previous row intact and at worst orphans the new object. The previous
    object is deleted only after the new row commits.
    """
    mime = (mime or "").split(";", 1)[0].strip().lower()
    extension = MATERIAL_IMAGE_TYPES.get(mime)
    if extension is None:
        raise AppError(
            415,
            "MATERIAL_IMAGE_INVALID",
            "Only JPEG, PNG and WebP images are accepted.",
            title="Unsupported media type",
        )
    if not content:
        raise AppError(
            422,
            "MATERIAL_IMAGE_INVALID",
            "The uploaded image is empty.",
            title="Invalid material image",
        )
    if len(content) > MATERIAL_IMAGE_MAX_BYTES:
        raise AppError(
            413,
            "MATERIAL_IMAGE_TOO_LARGE",
            f"Material image exceeds the {MATERIAL_IMAGE_MAX_BYTES} byte limit.",
            title="Material image too large",
        )
    _sniff_material_image(content, mime)

    row = get_material(db, material_id, for_update=True)
    sha = hashlib.sha256(content).hexdigest()
    key = f"materials/{row.id}/{sha}{extension}"
    before = _image_meta(row)
    previous_key = row.image_storage_key
    changed = (
        row.image_storage_key != key
        or row.image_sha256 != sha
        or row.image_mime != mime
    )

    storage.save_at(key, content)
    if not changed:
        return row

    row.image_storage_key = key
    row.image_mime = mime
    row.image_sha256 = sha
    row.image_updated_at = datetime.now(timezone.utc)
    audit.record(
        db,
        entity="material",
        entity_id=row.id,
        action="material.image_updated",
        actor_user_id=actor.id,
        before=before,
        after={**_image_meta(row), "operation": "upload"},
        request_id=request_id,
    )
    db.commit()
    if previous_key is not None and previous_key != key:
        _delete_stored_image(storage, previous_key)
    db.refresh(row)
    return row


def _material_image_row(db: Session, material_id: uuid.UUID) -> Material:
    row = get_material(db, material_id)
    if (
        row.image_storage_key is None
        or row.image_mime is None
        or row.image_sha256 is None
    ):
        raise not_found("Material image")
    return row


def material_image_metadata(
    db: Session,
    material_id: uuid.UUID,
    *,
    storage: Storage,
) -> tuple[str, str]:
    """Return ``(mime, sha256)`` for a stored image without reading its bytes.

    Used to answer a conditional GET (If-None-Match) before paying for a
    storage read. A missing object still raises 404 so a stale row can never
    produce a 304 for an image that cannot be served.
    """
    row = _material_image_row(db, material_id)
    assert row.image_storage_key is not None
    if not storage.exists(row.image_storage_key):
        raise not_found("Material image")
    assert row.image_mime is not None and row.image_sha256 is not None
    return row.image_mime, row.image_sha256


def read_material_image(
    db: Session,
    material_id: uuid.UUID,
    *,
    storage: Storage,
) -> tuple[bytes, str, str]:
    """Return ``(content, mime, sha256)`` for a stored material image."""
    row = _material_image_row(db, material_id)
    assert row.image_storage_key is not None
    try:
        content = storage.read(row.image_storage_key)
    except FileNotFoundError:
        raise not_found("Material image") from None
    assert row.image_mime is not None and row.image_sha256 is not None
    return content, row.image_mime, row.image_sha256


def delete_material_image(
    db: Session,
    material_id: uuid.UUID,
    *,
    storage: Storage,
    actor: User,
    request_id: str | None = None,
) -> Material:
    """Clear the image fields, audit the change, then delete the object."""
    row = get_material(db, material_id, for_update=True)
    if row.image_storage_key is None:
        raise not_found("Material image")
    before = _image_meta(row)
    previous_key = row.image_storage_key
    row.image_storage_key = None
    row.image_mime = None
    row.image_sha256 = None
    row.image_updated_at = None
    audit.record(
        db,
        entity="material",
        entity_id=row.id,
        action="material.image_updated",
        actor_user_id=actor.id,
        before=before,
        after={**_image_meta(row), "operation": "delete"},
        request_id=request_id,
    )
    db.commit()
    _delete_stored_image(storage, previous_key)
    db.refresh(row)
    return row


def material_with_availability(
    db: Session,
    material: Material,
    *,
    visibility: PricingVisibility,
    location_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    data = serialize_material(material, visibility=visibility)
    projection = availability(
        db,
        material_id=material.id,
        part=None,
        category=None,
        location_id=location_id,
        view=None,
        limit=200,
        include_inactive=not material.active,
    )
    data["availability"] = projection["items"]
    return data


def serialize_transaction(db: Session, row: InventoryTransaction) -> dict[str, Any]:
    material = db.get(Material, row.material_id)
    submitter = db.get(User, row.submitted_by)
    approver = db.get(User, row.approved_by) if row.approved_by else None
    ticket = db.get(Ticket, row.ticket_id) if row.ticket_id else None
    return {
        "id": row.id,
        "ticket_id": row.ticket_id,
        "ticket_code": ticket.code if ticket is not None else None,
        "material_id": row.material_id,
        "material_code": material.code if material is not None else None,
        "material_name": material.name if material is not None else None,
        "transaction_type": row.transaction_type.value,
        "condition": row.condition,
        "quantity": float(row.quantity),
        "unit": row.unit,
        "reason": row.reason,
        "evidence_attachment_id": row.evidence_attachment_id,
        "status": row.status.value,
        "submitted_by": row.submitted_by,
        "submitted_by_name": submitter.name if submitter is not None else None,
        "approved_by": row.approved_by,
        "approved_by_name": approver.name if approver is not None else None,
        "approved_at": row.approved_at,
        "stock_location": _location_code(row, material),
        "location_id": row.location_id,
        "part_serial": row.part_serial,
        "parts_release_id": row.parts_release_id,
        "created_at": row.created_at,
    }


def get_transaction(db: Session, transaction_id: uuid.UUID) -> InventoryTransaction:
    row = db.get(InventoryTransaction, transaction_id)
    if row is None:
        raise not_found("Inventory transaction")
    return row


def _resolve_movement_location(
    db: Session,
    payload: MaterialTxnCreate,
    material: Material,
) -> StockLocation | None:
    """Resolve the movement's location and enforce US-002 master rules.

    Explicit input must reference a known location (unknown -> 422); an
    inactive location cannot receive a new movement (AC-4). Absence falls back
    to the material's default; legacy free-text rows without a master remain
    display-only.
    """

    location: StockLocation | None = None
    if payload.location_id is not None:
        location = db.get(StockLocation, payload.location_id)
        if location is None:
            raise AppError(
                422,
                "LOCATION_UNKNOWN",
                "The requested stock location does not exist.",
                title="Unknown stock location",
                allowed_actions=["list_locations", "create_location"],
            )
    elif _clean(payload.stock_location) is not None:
        location = find_location(db, payload.stock_location or "")
        if location is None:
            raise AppError(
                422,
                "LOCATION_UNKNOWN",
                "The stock location is not in the location master.",
                title="Unknown stock location",
                allowed_actions=["list_locations", "create_location"],
            )
    elif material.default_location_id is not None:
        location = db.get(StockLocation, material.default_location_id)

    if location is not None and not location.active:
        raise AppError(
            422,
            "LOCATION_INACTIVE",
            f"The stock location {location.code} is inactive.",
            title="Location inactive",
            allowed_actions=["activate_location", "choose_another_location"],
        )
    return location


def create_ticket_material(
    db: Session,
    ticket: Ticket,
    payload: MaterialTxnCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> InventoryTransaction:
    if ticket.status not in MATERIAL_TICKET_STATUSES:
        raise conflict(
            "INVALID_TICKET_TRANSITION",
            f"Materials cannot be added while the ticket is {ticket.status.value}.",
            allowed_actions=["view_ticket"],
        )
    material = db.get(Material, payload.material_id)
    if material is None or not material.active:
        raise validation_error(
            "The material is not available.",
            fields=[
                {
                    "field": "material_id",
                    "message": "Choose an active material from the master.",
                }
            ],
        )
    covering_release = None
    if material.unit_price_minor > 0:
        # MOD-04 Slice A/C: a per-line parts release covering this material
        # is the primary gate (net of reversals). The legacy free-text
        # commercial release still unlocks its ticket (grandfathered) until
        # a real release supersedes it; both are checked here so in-flight
        # pilot tickets do not break.
        candidates = db.scalars(
            select(PartsRelease)
            .where(
                PartsRelease.ticket_id == ticket.id,
                PartsRelease.material_id == material.id,
                PartsRelease.status == "approved",
            )
            .order_by(PartsRelease.created_at, PartsRelease.id)
        ).all()
        reversed_by_original: dict = {}
        if candidates:
            reversals = db.scalars(
                select(PartsRelease).where(
                    PartsRelease.reversal_of_id.in_([c.id for c in candidates]),
                    PartsRelease.status == "reversed",
                )
            ).all()
            for reversal in reversals:
                reversed_by_original[reversal.reversal_of_id] = (
                    reversed_by_original.get(reversal.reversal_of_id, Decimal("0"))
                    + reversal.quantity
                )
        for candidate in candidates:
            remaining = candidate.quantity - reversed_by_original.get(
                candidate.id, Decimal("0")
            )
            if remaining > 0:
                covering_release = candidate
                break
        legacy_release = None
        if covering_release is None:
            legacy_release = db.scalar(
                select(CommercialRelease).where(
                    CommercialRelease.ticket_id == ticket.id,
                    CommercialRelease.status == "approved",
                )
            )
        if covering_release is None and legacy_release is None:
            raise conflict(
                "COMMERCIAL_RELEASE_REQUIRED",
                "This chargeable part needs a recorded quotation and customer PO release.",
                allowed_actions=["record_commercial_release"],
            )

    unit = (payload.unit or material.unit).strip()
    if unit.casefold() != material.unit.casefold():
        raise validation_error(
            "The unit does not match the material master.",
            fields=[
                {
                    "field": "unit",
                    "message": f"Use {material.unit} for this material.",
                }
            ],
        )

    if payload.evidence_attachment_id is not None:
        attachment = db.get(Attachment, payload.evidence_attachment_id)
        if (
            attachment is None
            or attachment.ticket_id != ticket.id
            or attachment.kind not in MATERIAL_EVIDENCE_KINDS
        ):
            raise validation_error(
                "The evidence attachment is not linked to this ticket.",
                fields=[
                    {
                        "field": "evidence_attachment_id",
                        "message": "Upload a material slip or photo to this ticket first.",
                    }
                ],
            )

    movement_location = _resolve_movement_location(db, payload, material)

    # US-004: serials. Serialised parts require a serial for every movement
    # except a bulk adjustment. A *used* serial is unique within the centre;
    # returned/replaced rows are exempt so a failed part can be replaced and
    # re-stocked.
    part_serial = _clean(payload.part_serial)
    if (
        material.serialised
        and payload.transaction_type is not InventoryTxnType.ADJUSTMENT
        and part_serial is None
    ):
        raise validation_error(
            "A serial number is required for this part.",
            fields=[
                {
                    "field": "part_serial",
                    "message": "Scan or enter the part serial.",
                }
            ],
        )
    if part_serial is not None and payload.transaction_type is InventoryTxnType.USED:
        duplicate = db.scalar(
            select(InventoryTransaction).where(
                InventoryTransaction.centre_id == ticket.centre_id,
                InventoryTransaction.part_serial == part_serial,
                InventoryTransaction.transaction_type == InventoryTxnType.USED,
                InventoryTransaction.status != InventoryTxnStatus.REJECTED,
            )
        )
        if duplicate is not None:
            raise conflict(
                "SERIAL_ALREADY_USED",
                f"Serial {part_serial} is already recorded as used at this centre.",
                allowed_actions=["use_another_serial", "record_replacement_reason"],
            )

    signed_quantity = Decimal(str(payload.quantity))
    if (
        payload.transaction_type is InventoryTxnType.ADJUSTMENT
        and payload.direction == "decrease"
    ):
        signed_quantity = -signed_quantity
    condition = _resolve_condition(
        payload.condition, payload.transaction_type, signed_quantity
    )

    row = InventoryTransaction(
        material_id=material.id,
        ticket_id=ticket.id,
        centre_id=ticket.centre_id,
        transaction_type=payload.transaction_type,
        condition=condition,
        quantity=signed_quantity,
        unit=unit,
        reason=payload.reason,
        part_serial=part_serial,
        evidence_attachment_id=payload.evidence_attachment_id,
        status=InventoryTxnStatus.PROPOSED,
        submitted_by=actor.id,
        location_id=(
            movement_location.id if movement_location is not None else None
        ),
        # Slice C linkage: consumption draws on the covering parts release.
        parts_release_id=(
            covering_release.id
            if covering_release is not None
            and (payload.transaction_type in NEGATIVE_TYPES or signed_quantity < 0)
            else None
        ),
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        detail = str(getattr(exc, "orig", exc)).lower()
        if "part_serial" in detail or "used_serial" in detail:
            raise conflict(
                "SERIAL_ALREADY_USED",
                "This serial is already recorded as used at this centre.",
                allowed_actions=["use_another_serial", "record_replacement_reason"],
            ) from None
        raise

    # F-03 follow-up: lock the material row (same order as decide_transaction)
    # then record the pending quantity in the balance projection.
    locked_material = db.scalar(
        select(Material).where(Material.id == material.id).with_for_update()
    )
    if locked_material is not None:
        material = locked_material
    _apply_balance_delta(
        db,
        material_id=material.id,
        location_id=_resolved_location_id(row, material),
        proposed=_signed(row),
        occurred_at=row.created_at,
    )
    db.add(
        TicketEvent(
            ticket_id=ticket.id,
            event_type="ticket.material_proposed",
            to_status=ticket.status.value,
            actor_user_id=actor.id,
            payload={
                "transaction_id": str(row.id),
                "material_code": material.code,
                "quantity": float(row.quantity),
                "transaction_type": row.transaction_type.value,
            },
        )
    )
    audit.record(
        db,
        entity="inventory_transaction",
        entity_id=row.id,
        action="inventory.proposed",
        actor_user_id=actor.id,
        after=serialize_transaction(db, row),
        request_id=request_id,
    )
    notifications.enqueue(
        db,
        phone=actor.phone,
        template_key="material_pending_approval",
        payload={
            "ticket_id": str(ticket.id),
            "ticket_code": ticket.code,
            "material_code": material.code,
            "quantity": float(row.quantity),
            "unit": row.unit,
        },
    )
    db.commit()
    db.refresh(row)
    return row


def list_ticket_materials(
    db: Session,
    ticket_id: uuid.UUID,
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(InventoryTransaction)
        .where(InventoryTransaction.ticket_id == ticket_id)
        .order_by(InventoryTransaction.created_at.desc(), InventoryTransaction.id.desc())
    ).all()
    return [serialize_transaction(db, row) for row in rows]


def list_transactions(
    db: Session,
    *,
    status: str | None,
    ticket_id: uuid.UUID | None,
    material_id: uuid.UUID | None,
    transaction_type: str | None = None,
    location_id: uuid.UUID | None = None,
    centre_id: uuid.UUID | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
    if (
        date_from is not None
        and date_to is not None
        and _hold_aware(date_from) > _hold_aware(date_to)
    ):
        raise validation_error(
            "The date range is invalid.",
            fields=[
                {
                    "field": "date_from",
                    "message": "date_from must be on or before date_to.",
                }
            ],
        )
    stmt = select(InventoryTransaction).order_by(
        InventoryTransaction.created_at.desc(),
        InventoryTransaction.id.desc(),
    )
    if status:
        stmt = stmt.where(InventoryTransaction.status == status)
    if ticket_id is not None:
        stmt = stmt.where(InventoryTransaction.ticket_id == ticket_id)
    if material_id is not None:
        stmt = stmt.where(InventoryTransaction.material_id == material_id)
    if transaction_type:
        stmt = stmt.where(InventoryTransaction.transaction_type == transaction_type)
    if location_id is not None:
        stmt = stmt.where(InventoryTransaction.location_id == location_id)
    if centre_id is not None:
        stmt = stmt.where(InventoryTransaction.centre_id == centre_id)
    if date_from is not None:
        stmt = stmt.where(
            InventoryTransaction.created_at >= _hold_aware(date_from)
        )
    if date_to is not None:
        stmt = stmt.where(
            InventoryTransaction.created_at <= _hold_aware(date_to)
        )
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                InventoryTransaction.created_at < created_at,
                and_(
                    InventoryTransaction.created_at == created_at,
                    InventoryTransaction.id < row_id,
                ),
            )
        )
    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id)
        if has_more and page
        else None
    )
    return [serialize_transaction(db, row) for row in page], next_cursor


def _location_code(
    row: InventoryTransaction, material: Material | None
) -> str | None:
    if row.location is not None:
        return row.location.code
    if material is not None and material.default_location is not None:
        return material.default_location.code
    return None


def _effective_location(row: InventoryTransaction, material: Material | None) -> str:
    return _location_code(row, material) or "Unassigned"


def _on_hand(db: Session, material: Material, stock_location: str) -> Decimal:
    rows = db.scalars(
        select(InventoryTransaction).where(
            InventoryTransaction.material_id == material.id,
            InventoryTransaction.status == InventoryTxnStatus.APPROVED,
        )
    ).all()
    total = Decimal("0")
    for approved in rows:
        if _effective_location(approved, material) == stock_location:
            total += _signed(approved)
    return total


# --- F-03 follow-up: materialised balance projection -----------------------

ZERO = Decimal("0")


def _resolved_location_id(
    row: InventoryTransaction, material: Material | None
) -> uuid.UUID | None:
    """FK location for a ledger row: explicit FK, else the material default."""
    if row.location_id is not None:
        return row.location_id
    if material is not None:
        return material.default_location_id
    return None


def _balance_query(
    material_id: uuid.UUID, location_id: uuid.UUID | None
):
    stmt = select(InventoryBalance).where(
        InventoryBalance.material_id == material_id
    )
    if location_id is None:
        stmt = stmt.where(InventoryBalance.location_id.is_(None))
    else:
        stmt = stmt.where(InventoryBalance.location_id == location_id)
    return stmt


def _get_balance(
    db: Session,
    material_id: uuid.UUID,
    location_id: uuid.UUID | None,
    *,
    for_update: bool = False,
) -> InventoryBalance | None:
    stmt = _balance_query(material_id, location_id)
    if for_update:
        stmt = stmt.with_for_update()
    return db.scalar(stmt)


def _apply_balance_delta(
    db: Session,
    *,
    material_id: uuid.UUID,
    location_id: uuid.UUID | None,
    approved: Decimal = ZERO,
    proposed: Decimal = ZERO,
    condition: str | None = None,
    occurred_at: datetime | None = None,
) -> InventoryBalance:
    """Maintain one projection row inside the caller's ledger transaction.

    DG-MM-01: ``new_quantity`` is the net signed stock of new-condition rows;
    ``used_quantity`` is the gross used/collected flow (absolute quantity) of
    used-condition rows. Legacy callers without a condition fall back to the
    old sign split (positive -> new, negative -> used).

    Relative deltas (``+=``/``-=``) are applied under the balance row lock, so
    concurrent writers for the same material + location cannot overwrite each
    other. The caller must already hold the material row lock.
    """
    balance = _get_balance(db, material_id, location_id, for_update=True)
    if balance is None:
        balance = InventoryBalance(
            material_id=material_id,
            location_id=location_id,
            on_hand=ZERO,
            new_quantity=ZERO,
            used_quantity=ZERO,
            proposed_signed=ZERO,
        )
        db.add(balance)
        db.flush()
    if approved:
        balance.on_hand = Decimal(balance.on_hand or 0) + approved
        resolved = condition if condition in ("new", "used") else None
        if resolved is None:
            resolved = "new" if approved > 0 else "used"
        if resolved == "new":
            balance.new_quantity = Decimal(balance.new_quantity or 0) + approved
        else:
            balance.used_quantity = Decimal(balance.used_quantity or 0) + abs(approved)
    if proposed:
        balance.proposed_signed = Decimal(balance.proposed_signed or 0) + proposed
    if occurred_at is not None:
        previous = balance.last_activity_at
        if previous is None or _hold_aware(occurred_at) > _hold_aware(previous):
            balance.last_activity_at = occurred_at
    db.flush()
    return balance


def _fold_ledger(
    db: Session, *, material_id: uuid.UUID | None = None
) -> dict[tuple[uuid.UUID, uuid.UUID | None], dict[str, Any]]:
    """Fold approved/proposed ledger rows into per (material, location) totals."""
    stmt = select(InventoryTransaction).where(
        InventoryTransaction.status.in_(
            [InventoryTxnStatus.APPROVED, InventoryTxnStatus.PROPOSED]
        )
    )
    if material_id is not None:
        stmt = stmt.where(InventoryTransaction.material_id == material_id)
    rows = db.scalars(stmt).all()
    material_ids = {row.material_id for row in rows}
    materials = (
        {
            material.id: material
            for material in db.scalars(
                select(Material).where(Material.id.in_(material_ids))
            ).all()
        }
        if material_ids
        else {}
    )

    totals: dict[tuple[uuid.UUID, uuid.UUID | None], dict[str, Any]] = {}
    for row in rows:
        material = materials.get(row.material_id)
        key = (row.material_id, _resolved_location_id(row, material))
        entry = totals.setdefault(
            key,
            {
                "on_hand": ZERO,
                "new_quantity": ZERO,
                "used_quantity": ZERO,
                "proposed_signed": ZERO,
                "last_activity_at": None,
            },
        )
        signed = _signed(row)
        if row.status == InventoryTxnStatus.APPROVED:
            entry["on_hand"] += signed
            condition = (
                row.condition
                if row.condition in ("new", "used")
                else ("new" if signed > 0 else "used")
            )
            if condition == "new":
                entry["new_quantity"] += signed
            else:
                entry["used_quantity"] += abs(signed)
        else:
            entry["proposed_signed"] += signed
        if (
            entry["last_activity_at"] is None
            or row.created_at > entry["last_activity_at"]
        ):
            entry["last_activity_at"] = row.created_at
    return totals


def recompute_balances(
    db: Session,
    *,
    material_id: uuid.UUID | None = None,
    commit: bool = True,
) -> int:
    """Rebuild the projection from the ledger (offline/repair path).

    Returns the number of balance rows written. Rows whose ledger totals no
    longer exist are removed. ``commit=False`` leaves the work in the caller's
    transaction (used when a material's default location moves).
    """
    totals = _fold_ledger(db, material_id=material_id)
    stmt = select(InventoryBalance)
    if material_id is not None:
        stmt = stmt.where(InventoryBalance.material_id == material_id)
    current = {
        (row.material_id, row.location_id): row
        for row in db.scalars(stmt).all()
    }

    for (key_material, key_location), entry in totals.items():
        balance = current.pop((key_material, key_location), None)
        if balance is None:
            balance = InventoryBalance(
                material_id=key_material, location_id=key_location
            )
            db.add(balance)
        balance.on_hand = entry["on_hand"]
        balance.new_quantity = entry["new_quantity"]
        balance.used_quantity = entry["used_quantity"]
        balance.proposed_signed = entry["proposed_signed"]
        balance.last_activity_at = entry["last_activity_at"]
    for stale in current.values():
        db.delete(stale)
    if commit:
        db.commit()
    else:
        db.flush()
    return len(totals)


def balance_drift(
    db: Session, *, material_id: uuid.UUID | None = None
) -> list[dict[str, Any]]:
    """Compare the projection with a from-ledger recompute (empty = in sync)."""
    totals = _fold_ledger(db, material_id=material_id)
    stmt = select(InventoryBalance)
    if material_id is not None:
        stmt = stmt.where(InventoryBalance.material_id == material_id)
    current = {
        (row.material_id, row.location_id): row
        for row in db.scalars(stmt).all()
    }
    fields = (
        "on_hand",
        "new_quantity",
        "used_quantity",
        "proposed_signed",
    )
    drift: list[dict[str, Any]] = []
    for key in set(totals) | set(current):
        expected_entry = totals.get(key)
        actual = current.get(key)
        for field in fields:
            expected = Decimal(expected_entry[field] if expected_entry else 0)
            actual_value = Decimal(getattr(actual, field) or 0) if actual else ZERO
            if expected != actual_value:
                drift.append(
                    {
                        "material_id": str(key[0]),
                        "location_id": str(key[1]) if key[1] else None,
                        "field": field,
                        "expected": float(expected),
                        "actual": float(actual_value),
                    }
                )
    return drift



def decide_transaction(
    db: Session,
    row: InventoryTransaction,
    *,
    decision: str,
    comment: str | None,
    reviewer: User,
    allow_negative: bool = False,
    override_reason: str | None = None,
    request_id: str | None = None,
) -> InventoryTransaction:
    # Defect #20: lock the transaction row so concurrent decisions serialize;
    # the second caller re-reads PROPOSED only after the first commits.
    locked = db.scalar(
        select(InventoryTransaction)
        .where(InventoryTransaction.id == row.id)
        .with_for_update()
    )
    if locked is not None:
        row = locked
    if row.status != InventoryTxnStatus.PROPOSED:
        raise conflict(
            "INVENTORY_TXN_ALREADY_DECIDED",
            "This material transaction has already been decided.",
            allowed_actions=["view_ticket"],
        )
    # Cleanup (ex-#3): lock the material row before computing on-hand so
    # concurrent approvals of *different* transactions for the same material
    # serialize - the second approver re-reads on-hand only after the first
    # commits, closing the cross-transaction negative-stock race. Lock order
    # is always transaction row -> material row, matching every caller.
    material = db.scalar(
        select(Material).where(Material.id == row.material_id).with_for_update()
    )
    override_used = False
    projected = ZERO
    if decision == "approve" and material is not None:
        location = _effective_location(row, material)
        location_id = _resolved_location_id(row, material)
        balance = _get_balance(db, material.id, location_id)
        if balance is None:
            on_hand = _on_hand(db, material, location)
            if on_hand != 0:
                audit.record(
                    db,
                    entity="inventory_balance",
                    entity_id=material.id,
                    action="inventory_balance.missing",
                    actor_user_id=reviewer.id,
                    after={
                        "material_id": str(material.id),
                        "location_id": str(location_id) if location_id else None,
                        "ledger_on_hand": float(on_hand),
                    },
                    request_id=request_id,
                )
        else:
            on_hand = Decimal(balance.on_hand or 0)
        projected = on_hand + _signed(row)
        if _signed(row) < 0 and projected < 0:
            if not allow_negative or not (override_reason or "").strip():
                raise conflict(
                    "NEGATIVE_STOCK_BLOCKED",
                    (
                        f"This movement would take {material.code} below zero at "
                        f"{location}. Record opening stock, reduce the quantity, "
                        "or approve with an audited override."
                    ),
                    allowed_actions=[
                        "record_opening_stock",
                        "adjust_quantity",
                        "override_negative_stock",
                    ],
                )
            override_used = True
    before = {"status": row.status.value}
    row.status = (
        InventoryTxnStatus.APPROVED
        if decision == "approve"
        else InventoryTxnStatus.REJECTED
    )
    row.approved_by = reviewer.id
    row.approved_at = datetime.now(timezone.utc)

    # F-03 follow-up: keep the balance projection in the same transaction as
    # the ledger state change. The row is locked by the status transition, so
    # the delta is applied exactly once.
    if material is not None:
        balance_location_id = _resolved_location_id(row, material)
        signed = _signed(row)
        if row.status == InventoryTxnStatus.APPROVED:
            _apply_balance_delta(
                db,
                material_id=material.id,
                location_id=balance_location_id,
                approved=signed,
                proposed=-signed,
                condition=row.condition,
                occurred_at=row.created_at,
            )
        else:
            _apply_balance_delta(
                db,
                material_id=material.id,
                location_id=balance_location_id,
                proposed=-signed,
                condition=row.condition,
                occurred_at=row.created_at,
            )

    if row.ticket_id is not None:
        ticket = db.get(Ticket, row.ticket_id)
        if ticket is not None:
            db.add(
                TicketEvent(
                    ticket_id=ticket.id,
                    event_type=f"ticket.material_{decision}",
                    to_status=ticket.status.value,
                    actor_user_id=reviewer.id,
                    comment=comment,
                    payload={
                        "transaction_id": str(row.id),
                        "status": row.status.value,
                    },
                )
            )
    audit.record(
        db,
        entity="inventory_transaction",
        entity_id=row.id,
        action=(
            "inventory.approved_with_override"
            if override_used
            else f"inventory.{decision}"
        ),
        actor_user_id=reviewer.id,
        before=before,
        after={
            "status": row.status.value,
            "comment": comment,
            "override_reason": (override_reason or "").strip() or None
            if override_used
            else None,
            "projected_before": float(projected) if override_used else None,
        },
        request_id=request_id,
    )
    submitter = db.get(User, row.submitted_by)
    if submitter is not None:
        notifications.enqueue(
            db,
            phone=submitter.phone,
            template_key=(
                "material_approved" if decision == "approve" else "material_rejected"
            ),
            payload={
                "transaction_id": str(row.id),
                "ticket_id": str(row.ticket_id) if row.ticket_id else None,
                "status": row.status.value,
            },
        )
    db.commit()
    db.refresh(row)
    return row


def _resolve_condition(
    explicit: str | None,
    transaction_type: InventoryTxnType,
    signed_quantity: Decimal,
) -> str:
    """DG-MM-01 default: use the explicit condition, else derive by type/sign.

    Used/damaged/replaced are consumption -> used; returned and positive
    adjustments are receipts -> new; a negative adjustment is shrinkage ->
    used. This is the same rule migration 0026 applies to legacy rows, so the
    projection rebuild reproduces pre-decision totals.
    """
    if explicit is not None:
        if explicit not in ("new", "used"):
            raise validation_error(
                "Unknown stock condition.",
                fields=[
                    {
                        "field": "condition",
                        "message": "Use new or used.",
                    }
                ],
            )
        return explicit
    if transaction_type in NEGATIVE_TYPES or signed_quantity < 0:
        return "used"
    return "new"


def _signed(row: InventoryTransaction) -> Decimal:
    return -row.quantity if row.transaction_type in NEGATIVE_TYPES else row.quantity


def balances(
    db: Session,
    *,
    material_id: uuid.UUID | None,
    stock_location: str | None,
    include_zero: bool = True,
    include_inactive: bool = False,
) -> list[dict[str, Any]]:
    """Per (material, location) on-hand/proposed read model (MW-03).

    Existing ``inventory_balances`` rows are always included (subject to
    filters). With ``include_zero`` (default true) active materials without a
    balance row at their default location receive a read-side zero row; active
    materials without a default location and without any balance row appear in
    the ``Unassigned`` group (still no DB row is written). No material ×
    location cartesian product is generated.
    """

    term = (stock_location or "").strip().casefold() or None
    items: list[dict[str, Any]] = []
    seen_keys: set[tuple[uuid.UUID, str]] = set()

    def _append(
        material: Material,
        location_code: str,
        balance: InventoryBalance | None,
    ) -> None:
        key = (material.id, location_code)
        if key in seen_keys:
            return
        seen_keys.add(key)
        items.append(
            {
                "material_id": material.id,
                "material_code": material.code,
                "material_name": material.name,
                "unit": material.unit,
                "stock_location": location_code,
                "on_hand": (
                    float(Decimal(balance.on_hand or 0))
                    if balance is not None
                    else 0.0
                ),
                "proposed": (
                    float(Decimal(balance.proposed_signed or 0))
                    if balance is not None
                    else 0.0
                ),
                "last_activity_at": (
                    balance.last_activity_at if balance is not None else None
                ),
            }
        )

    # 1) Materialised rows (including the legacy NULL-location bucket).
    stmt = (
        select(InventoryBalance, Material, StockLocation)
        .join(Material, Material.id == InventoryBalance.material_id)
        .outerjoin(StockLocation, StockLocation.id == InventoryBalance.location_id)
    )
    if not include_inactive:
        stmt = stmt.where(Material.active.is_(True))
    if material_id is not None:
        stmt = stmt.where(InventoryBalance.material_id == material_id)
    if term:
        stmt = stmt.where(
            func.lower(func.coalesce(StockLocation.code, "Unassigned")) == term
        )
    stmt = stmt.order_by(
        Material.code.asc(),
        func.coalesce(StockLocation.code, "Unassigned").asc(),
    )
    for balance, material, master in db.execute(stmt).all():
        _append(
            material,
            master.code if master is not None else "Unassigned",
            balance,
        )

    if not include_zero:
        items.sort(key=lambda row: (row["material_code"], row["stock_location"]))
        return items

    # 2) Zero row at the active default location when no balance row exists.
    if term != "unassigned":
        zero_default = (
            select(Material, StockLocation)
            .join(StockLocation, StockLocation.id == Material.default_location_id)
            .where(StockLocation.active.is_(True))
            .where(
                ~select(InventoryBalance.id)
                .where(
                    InventoryBalance.material_id == Material.id,
                    InventoryBalance.location_id == Material.default_location_id,
                )
                .exists()
            )
        )
        if not include_inactive:
            zero_default = zero_default.where(Material.active.is_(True))
        if material_id is not None:
            zero_default = zero_default.where(Material.id == material_id)
        if term:
            zero_default = zero_default.where(
                func.lower(StockLocation.code) == term
            )
        zero_default = zero_default.order_by(
            Material.code.asc(), StockLocation.code.asc()
        )
        for material, location in db.execute(zero_default).all():
            _append(material, location.code, None)

    # 3) "Unassigned" zero row for no-default-location materials with no
    #    balance rows at all (summary only; availability omits these).
    if term in (None, "unassigned"):
        zero_unassigned = (
            select(Material)
            .where(Material.default_location_id.is_(None))
            .where(
                ~select(InventoryBalance.id)
                .where(InventoryBalance.material_id == Material.id)
                .exists()
            )
        )
        if not include_inactive:
            zero_unassigned = zero_unassigned.where(Material.active.is_(True))
        if material_id is not None:
            zero_unassigned = zero_unassigned.where(Material.id == material_id)
        zero_unassigned = zero_unassigned.order_by(Material.code.asc())
        for material in db.scalars(zero_unassigned).all():
            _append(material, "Unassigned", None)

    items.sort(key=lambda row: (row["material_code"], row["stock_location"]))
    return items


def _hold_aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def serialize_hold(db: Session, row: InventoryHold) -> dict[str, Any]:
    material = db.get(Material, row.material_id)
    location = db.get(StockLocation, row.location_id)
    return {
        "id": row.id,
        "material_id": row.material_id,
        "material_code": material.code if material is not None else None,
        "location_id": row.location_id,
        "location_code": location.code if location is not None else None,
        "quantity": float(row.quantity),
        "source_type": row.source_type,
        "source_id": row.source_id,
        "status": row.status,
        "expires_at": row.expires_at,
        "created_by": row.created_by,
        "created_at": row.created_at,
        "released_at": row.released_at,
        "release_reason": row.release_reason,
    }


def expire_due_holds(
    db: Session, *, now: datetime | None = None
) -> int:
    """Mark active holds past ``expires_at`` as expired and audit each one."""
    moment = now or datetime.now(timezone.utc)
    rows = db.scalars(
        select(InventoryHold).where(
            InventoryHold.status == "active",
            InventoryHold.expires_at.is_not(None),
            InventoryHold.expires_at <= moment,
        )
    ).all()
    expired = 0
    for hold in rows:
        if hold.expires_at is None or _hold_aware(hold.expires_at) > moment:
            continue
        hold.status = "expired"
        hold.released_at = moment
        audit.record(
            db,
            entity="inventory_hold",
            entity_id=hold.id,
            action="inventory_hold.expired",
            after={
                "status": "expired",
                "material_id": str(hold.material_id),
                "location_id": str(hold.location_id),
                "quantity": float(hold.quantity),
                "expired_at": moment.isoformat(),
            },
        )
        expired += 1
    if expired:
        db.commit()
    return expired


def _proposed_at(
    db: Session, material_id: uuid.UUID, location_id: uuid.UUID
) -> Decimal:
    signed = db.scalar(
        select(func.coalesce(func.sum(InventoryTransaction.quantity), 0)).where(
            InventoryTransaction.material_id == material_id,
            InventoryTransaction.location_id == location_id,
            InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
        )
    )
    return max(Decimal("0"), -Decimal(str(signed or 0)))


def _held_at(
    db: Session,
    material_id: uuid.UUID,
    location_id: uuid.UUID,
    *,
    now: datetime | None = None,
) -> Decimal:
    moment = now or datetime.now(timezone.utc)
    rows = db.scalars(
        select(InventoryHold).where(
            InventoryHold.material_id == material_id,
            InventoryHold.location_id == location_id,
            InventoryHold.status == "active",
        )
    ).all()
    total = Decimal("0")
    for hold in rows:
        if hold.expires_at is not None and _hold_aware(hold.expires_at) <= moment:
            continue
        total += hold.quantity
    return total


def create_hold(
    db: Session,
    payload: InventoryHoldCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> InventoryHold:
    expire_due_holds(db)
    material = db.scalar(
        select(Material).where(Material.id == payload.material_id).with_for_update()
    )
    if material is None or not material.active:
        raise validation_error(
            "The material is not available.",
            fields=[
                {
                    "field": "material_id",
                    "message": "Choose an active material from the master.",
                }
            ],
        )
    location = get_location(db, payload.location_id)
    if not location.active:
        raise AppError(
            422,
            "LOCATION_INACTIVE",
            "The hold location is inactive.",
            title="Location inactive",
            allowed_actions=["activate_location", "choose_another_location"],
        )
    moment = datetime.now(timezone.utc)
    expires_at = payload.expires_at
    if expires_at is None:
        # DG-MM-06: default every hold to a 30-day TTL so reservations cannot
        # live forever merely because the caller omitted the field.
        expires_at = moment + timedelta(days=HOLD_DEFAULT_TTL_DAYS)
    else:
        expires_at = _hold_aware(expires_at)
        if expires_at <= moment:
            raise validation_error(
                "The hold expiry must be in the future.",
                fields=[
                    {
                        "field": "expires_at",
                        "message": "Choose a future expiry or leave it blank.",
                    }
                ],
            )
    quantity = Decimal(str(payload.quantity))
    available = max(
        Decimal("0"),
        _on_hand(db, material, location.code)
        - _proposed_at(db, material.id, location.id)
        - _held_at(db, material.id, location.id, now=moment),
    )
    if quantity > available:
        raise conflict(
            "HOLD_EXCEEDS_AVAILABLE",
            (
                f"Only {available} {material.unit} of {material.code} is "
                f"available at {location.code}."
            ),
            allowed_actions=["reduce_hold_quantity", "record_opening_stock"],
        )
    row = InventoryHold(
        material_id=material.id,
        location_id=location.id,
        quantity=quantity,
        source_type=payload.source_type.strip(),
        source_id=_clean(payload.source_id),
        status="active",
        expires_at=expires_at,
        created_by=actor.id,
    )
    db.add(row)
    db.flush()
    audit.record(
        db,
        entity="inventory_hold",
        entity_id=row.id,
        action="inventory_hold.created",
        actor_user_id=actor.id,
        after=serialize_hold(db, row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def list_holds(
    db: Session,
    *,
    status: str | None = None,
    material_id: uuid.UUID | None = None,
    location_id: uuid.UUID | None = None,
) -> list[dict[str, Any]]:
    expire_due_holds(db)
    stmt = select(InventoryHold).order_by(InventoryHold.created_at.desc())
    if status:
        stmt = stmt.where(InventoryHold.status == status)
    if material_id is not None:
        stmt = stmt.where(InventoryHold.material_id == material_id)
    if location_id is not None:
        stmt = stmt.where(InventoryHold.location_id == location_id)
    return [serialize_hold(db, row) for row in db.scalars(stmt).all()]


def release_hold(
    db: Session,
    hold_id: uuid.UUID,
    *,
    reason: str | None,
    actor: User,
    request_id: str | None = None,
) -> InventoryHold:
    row = db.scalar(
        select(InventoryHold)
        .where(InventoryHold.id == hold_id)
        .with_for_update()
    )
    if row is None:
        raise not_found("Inventory hold")
    if row.status != "active":
        raise conflict(
            "HOLD_NOT_ACTIVE",
            f"This hold is already {row.status}.",
            allowed_actions=["list_holds"],
        )
    row.status = "released"
    row.released_at = datetime.now(timezone.utc)
    row.release_reason = (reason or "").strip() or None
    db.flush()
    audit.record(
        db,
        entity="inventory_hold",
        entity_id=row.id,
        action="inventory_hold.released",
        actor_user_id=actor.id,
        after=serialize_hold(db, row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


AVAILABILITY_VIEWS = {"new_for_replacement", "used_collected"}



def _stock_status(available: Decimal, minimum: Decimal | None) -> tuple[str, float | None]:
    """DEC-03-style stock status used by MW-03/MW-08.

    A material with no stock (``available <= 0``) reports ``out_of_stock``
    even when no threshold is configured (MW-03: "No stock recorded"); with
    stock present and no effective minimum it reports ``no_minimum_set``.
    """

    effective = float(minimum) if minimum is not None else None
    if available <= 0:
        return "out_of_stock", effective
    if minimum is None:
        return "no_minimum_set", effective
    if minimum > 0 and available < minimum:
        return "below_minimum", effective
    return "in_stock", effective


def availability(
    db: Session,
    *,
    material_id: uuid.UUID | None,
    part: str | None,
    category: str | None,
    location_id: uuid.UUID | None,
    view: str | None,
    limit: int = 200,
    include_inactive: bool = False,
    cursor: str | None = None,
) -> dict[str, Any]:
    """Materialised availability projection + read-side zero rows (MW-03).

    Left-joins active materials to the balance projection and active stock
    locations. An active material with a default location and no balance row
    for that location gets a read-side zero row (no DB write). Materials with
    no default location do not get a NULL-location row here; they appear in
    the balances/stock-on-hand summary as ``Unassigned``. Rows carry
    ``effective_minimum`` and ``stock_status`` for low-stock evaluation.
    ``availability_stale`` was removed (no honest drift source until MW-15).
    """

    if view is not None and view not in AVAILABILITY_VIEWS:
        raise validation_error(
            "Unknown availability view.",
            fields=[
                {
                    "field": "view",
                    "message": "Use new_for_replacement or used_collected.",
                }
            ],
        )

    expire_due_holds(db)

    part_term = (part or "").strip().casefold()
    category_term = (category or "").strip().casefold()
    after_mat: str | None = None
    after_loc: str | None = None
    if cursor:
        after_mat, after_loc = _decode_pair_cursor(cursor)

    def _material_filters(stmt):
        if not include_inactive:
            stmt = stmt.where(Material.active.is_(True))
        if part_term:
            stmt = stmt.where(
                or_(
                    func.lower(func.coalesce(Material.code, "")).contains(
                        part_term, autoescape=True
                    ),
                    func.lower(func.coalesce(Material.part_number, "")).contains(
                        part_term, autoescape=True
                    ),
                    func.lower(func.coalesce(Material.barcode, "")).contains(
                        part_term, autoescape=True
                    ),
                )
            )
        if category_term:
            stmt = stmt.where(
                func.lower(func.coalesce(Material.category, "")) == category_term
            )
        return stmt

    held_subquery = (
        select(func.coalesce(func.sum(InventoryHold.quantity), 0))
        .where(
            InventoryHold.material_id == InventoryBalance.material_id,
            InventoryHold.location_id == InventoryBalance.location_id,
            InventoryHold.status == "active",
            or_(
                InventoryHold.expires_at.is_(None),
                InventoryHold.expires_at > func.now(),
            ),
        )
        .scalar_subquery()
        .label("held")
    )

    def _with_cursor(stmt, loc_expr):
        if after_mat is None:
            return stmt
        return stmt.where(
            or_(
                Material.code > after_mat,
                and_(Material.code == after_mat, loc_expr > (after_loc or "")),
            )
        )

    # 1) Materialised balance rows.
    loc_expr = func.coalesce(StockLocation.code, "Unassigned")
    balance_stmt = (
        select(InventoryBalance, Material, StockLocation, held_subquery)
        .join(Material, Material.id == InventoryBalance.material_id)
        .outerjoin(StockLocation, StockLocation.id == InventoryBalance.location_id)
    )
    balance_stmt = _material_filters(balance_stmt)
    if material_id is not None:
        balance_stmt = balance_stmt.where(
            InventoryBalance.material_id == material_id
        )
    if location_id is not None:
        balance_stmt = balance_stmt.where(
            InventoryBalance.location_id == location_id
        )
    if view == "new_for_replacement":
        balance_stmt = balance_stmt.where(InventoryBalance.new_quantity > 0)
    elif view == "used_collected":
        balance_stmt = balance_stmt.where(InventoryBalance.used_quantity > 0)
    balance_stmt = _with_cursor(balance_stmt, loc_expr).order_by(
        Material.code.asc(), loc_expr.asc()
    ).limit(limit + 1)
    balance_rows = db.execute(balance_stmt).all()

    # 2) Read-side zero rows at the active default location (never in views).
    zero_rows = []
    if view is None:
        zero_stmt = (
            select(Material, StockLocation)
            .join(StockLocation, StockLocation.id == Material.default_location_id)
            .where(StockLocation.active.is_(True))
            .where(
                ~select(InventoryBalance.id)
                .where(
                    InventoryBalance.material_id == Material.id,
                    InventoryBalance.location_id == Material.default_location_id,
                )
                .exists()
            )
        )
        zero_stmt = _material_filters(zero_stmt)
        if material_id is not None:
            zero_stmt = zero_stmt.where(Material.id == material_id)
        if location_id is not None:
            zero_stmt = zero_stmt.where(
                Material.default_location_id == location_id
            )
        zero_stmt = _with_cursor(zero_stmt, StockLocation.code).order_by(
            Material.code.asc(), StockLocation.code.asc()
        ).limit(limit + 1)
        zero_rows = db.execute(zero_stmt).all()

    items: list[dict[str, Any]] = []

    def _item(
        material: Material,
        master: StockLocation | None,
        balance: InventoryBalance | None,
        held_quantity: Decimal | None,
    ) -> dict[str, Any]:
        on_hand = Decimal(balance.on_hand or 0) if balance is not None else ZERO
        new_quantity = (
            Decimal(balance.new_quantity or 0) if balance is not None else ZERO
        )
        used_quantity = (
            Decimal(balance.used_quantity or 0) if balance is not None else ZERO
        )
        proposed = (
            max(ZERO, -Decimal(balance.proposed_signed or 0))
            if balance is not None
            else ZERO
        )
        held = max(ZERO, Decimal(held_quantity or 0))
        available = max(ZERO, on_hand - proposed - held)
        code = master.code if master is not None else "Unassigned"
        status, effective_minimum = _stock_status(
            available, material.minimum_level
        )
        return {
            "material_id": material.id,
            "material_code": material.code,
            "material_name": material.name,
            "part_number": material.part_number,
            "category": material.category,
            "unit": material.unit,
            "location_id": master.id if master is not None else None,
            "location_code": code,
            "location_name": master.name if master is not None else code,
            "location_kind": master.kind if master is not None else None,
            "location_active": master.active if master is not None else None,
            "on_hand": float(on_hand),
            "proposed": float(proposed),
            "held": float(held),
            "available": float(available),
            "new_quantity": float(new_quantity),
            "used_collected_quantity": float(used_quantity),
            "last_activity_at": (
                balance.last_activity_at if balance is not None else None
            ),
            "effective_minimum": effective_minimum,
            "stock_status": status,
        }

    for balance, material, master, held_quantity in balance_rows:
        items.append(_item(material, master, balance, held_quantity))
    for material, location in zero_rows:
        items.append(_item(material, location, None, None))

    items.sort(key=lambda row: (row["material_code"], row["location_code"]))
    has_more = len(items) > limit
    page = items[:limit]
    next_cursor = (
        _encode_pair_cursor(page[-1]["material_code"], page[-1]["location_code"])
        if has_more and page
        else None
    )

    if location_id is not None and not page:
        if db.get(StockLocation, location_id) is None:
            raise validation_error(
                "Unknown stock location.",
                fields=[
                    {
                        "field": "location_id",
                        "message": "Choose a location from the master.",
                    }
                ],
            )

    return {"items": page, "view": view, "next_cursor": next_cursor}
