from __future__ import annotations

import base64
import csv
import hashlib
import io
import json
import logging
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Sequence
from zoneinfo import ZoneInfo

from sqlalchemy import Text, and_, cast, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, forbidden, not_found, validation_error
from app.integrations.storage.base import Storage
from app.api_schemas.inventory import (
    AdjustmentCreate,
    InventoryHoldCreate,
    MaterialCreate,
    MaterialTxnCreate,
    MaterialUpdate,
    OpeningStockCreate,
    StockCountAdminClose,
    StockCountCancel,
    StockCountCreate,
    StockCountLineUpdate,
    StockLocationCreate,
    StockLocationUpdate,
    StockTransferCreate,
    SupplierReceiptCreate,
)
from app.db.models import (
    Attachment,
    AuditLog,
    CommercialRelease,
    InventoryBalance,
    InventoryHold,
    InventoryProjectionCheck,
    InventoryTransaction,
    NotificationOutbox,
    Material,
    MaterialLocationMinimum,
    PartsRelease,
    Role,
    StockCountLine,
    StockCountSession,
    StockLocation,
    StockTransfer,
    StockTransferLine,
    Ticket,
    TicketEvent,
    User,
    UserRole,
)
from app.db.models.enums import (
    AttachmentKind,
    InventoryTxnStatus,
    InventoryTxnType,
    NotificationStatus,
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
# the store; T15 ``issued`` (release stock-out) also leaves; returns and
# ``issue_reversed`` restore stock; adjustments carry their signed quantity
# (BR-15).
NEGATIVE_TYPES = {
    InventoryTxnType.USED,
    InventoryTxnType.DAMAGED,
    InventoryTxnType.REPLACED,
    InventoryTxnType.ISSUED,
}
# T15: stock-in/out types whose condition bucket follows the signed ledger
# direction (like transfers) rather than the gross used/collected flow.
SIGNED_CONDITION_TYPES = {
    InventoryTxnType.TRANSFER_OUT,
    InventoryTxnType.TRANSFER_IN,
    InventoryTxnType.ISSUED,
    InventoryTxnType.ISSUE_REVERSED,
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
# MW-07 / DEC-09: roles allowed to approve a movement taking stock below zero
# (mirrors OVERRIDE_ROLES in api/v1/inventory.py) and notified of overrides.
OVERRIDE_ROLE_CODES = frozenset(
    {
        RoleCode.INVENTORY_USER.value,
        RoleCode.SYSTEM_ADMIN.value,
    }
)
# MW-10 / DEC-08: approval recipients for normal movements and fallback.
INVENTORY_ROLE_CODES = frozenset(
    {
        RoleCode.INVENTORY_USER.value,
        RoleCode.MASTER_DATA_ADMIN.value,
        RoleCode.SYSTEM_ADMIN.value,
    }
)
# G06/MDA-250/MDA-248: turning blind count off is a system-admin policy
# decision. Every other inventory role must count blind.
BLIND_COUNT_OFF_ROLE_CODES = frozenset({RoleCode.SYSTEM_ADMIN.value})

# MW-10 / DEC-08: organisation business-hour arithmetic for approval SLAs.
_BUSINESS_DAY_NAMES = {
    "mon": 0,
    "monday": 0,
    "tue": 1,
    "tues": 1,
    "tuesday": 1,
    "wed": 2,
    "wednesday": 2,
    "thu": 3,
    "thur": 3,
    "thurs": 3,
    "thursday": 3,
    "fri": 4,
    "friday": 4,
    "sat": 5,
    "saturday": 5,
    "sun": 6,
    "sunday": 6,
}
DEFAULT_BUSINESS_DAYS = "mon,tue,wed,thu,fri"


def parse_business_days(raw: str | None) -> set[int]:
    days: set[int] = set()
    for token in (raw or DEFAULT_BUSINESS_DAYS).split(","):
        key = token.strip().lower()
        if key in _BUSINESS_DAY_NAMES:
            days.add(_BUSINESS_DAY_NAMES[key])
    return days or {0, 1, 2, 3, 4}


def business_hours_between(
    start: datetime,
    end: datetime,
    *,
    timezone_name: str = "Asia/Kolkata",
    start_hour: int = 9,
    end_hour: int = 18,
    business_days: str | None = DEFAULT_BUSINESS_DAYS,
) -> float:
    """Elapsed business hours in the configured org timezone (MW-10)."""

    if start_hour < 0 or end_hour > 24 or end_hour <= start_hour:
        return 0.0
    start_aware = _hold_aware(start)
    end_aware = _hold_aware(end)
    if start_aware is None or end_aware is None or end_aware <= start_aware:
        return 0.0
    zone = ZoneInfo(timezone_name)
    start_local = start_aware.astimezone(zone)
    end_local = end_aware.astimezone(zone)
    allowed = parse_business_days(business_days)
    total_seconds = 0.0
    day = start_local.date()
    last_day = end_local.date()
    while day <= last_day:
        if day.weekday() in allowed:
            window_start = datetime(
                day.year, day.month, day.day, start_hour, 0, tzinfo=zone
            )
            window_end = datetime(
                day.year, day.month, day.day, 0, 0, tzinfo=zone
            ) + timedelta(hours=end_hour)
            overlap_start = max(start_local, window_start)
            overlap_end = min(end_local, window_end)
            if overlap_end > overlap_start:
                total_seconds += (overlap_end - overlap_start).total_seconds()
        day += timedelta(days=1)
    return total_seconds / 3600.0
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
        # MW-01.1/MW-18: received cost snapshot on stock entry.
        "received_cost_price_minor",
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


def _validate_chargeable_price(chargeable: bool, unit_price_minor: int) -> None:
    """MW-04: chargeable and sale price must always agree.

    Chargeable parts require a positive sale price; non-chargeable parts carry
    a zero sale price. The invariant is also enforced by a DB check constraint.
    """

    if chargeable and unit_price_minor <= 0:
        raise validation_error(
            "Chargeable parts need a sale price above ₹0.",
            fields=[
                {
                    "field": "unit_price_minor",
                    "message": "Enter a sale price above ₹0 or untick Chargeable part.",
                }
            ],
        )
    if not chargeable and unit_price_minor != 0:
        raise validation_error(
            "Sale price must be ₹0 for a non-chargeable part.",
            fields=[
                {
                    "field": "unit_price_minor",
                    "message": "Sale price must be ₹0 for a non-chargeable part.",
                }
            ],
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


def serialize_location_out(
    row: StockLocation,
    *,
    user_names: dict[uuid.UUID, str],
    warehouses: dict[uuid.UUID, StockLocation],
) -> dict[str, Any]:
    """API payload with linked user/warehouse display names (MDA-006)."""
    data = serialize_location(row)
    warehouse = (
        warehouses.get(row.warehouse_location_id)
        if row.warehouse_location_id is not None
        else None
    )
    data["user_name"] = (
        user_names.get(row.user_id) if row.user_id is not None else None
    )
    data["warehouse_location_code"] = warehouse.code if warehouse is not None else None
    data["warehouse_location_name"] = warehouse.name if warehouse is not None else None
    return data


def serialize_locations(
    db: Session, rows: Sequence[StockLocation]
) -> list[dict[str, Any]]:
    """Batch-serialize locations with linked user and warehouse names."""
    user_ids = {row.user_id for row in rows if row.user_id is not None}
    warehouse_ids = {
        row.warehouse_location_id
        for row in rows
        if row.warehouse_location_id is not None
    }
    user_names: dict[uuid.UUID, str] = {}
    if user_ids:
        user_names = {
            user.id: user.name
            for user in db.scalars(select(User).where(User.id.in_(user_ids))).all()
        }
    warehouses: dict[uuid.UUID, StockLocation] = {}
    if warehouse_ids:
        warehouses = {
            location.id: location
            for location in db.scalars(
                select(StockLocation).where(StockLocation.id.in_(warehouse_ids))
            ).all()
        }
    return [
        serialize_location_out(row, user_names=user_names, warehouses=warehouses)
        for row in rows
    ]


def _validate_location_links(
    db: Session,
    kind: str,
    user_id: uuid.UUID | None,
    warehouse_location_id: uuid.UUID | None,
    *,
    current_id: uuid.UUID | None = None,
    active: bool = True,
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
        if active:
            # MDA-013: one active engineer kit per user; inactive historical
            # kits remain valid and are ignored here.
            existing = select(StockLocation.id).where(
                StockLocation.kind == "engineer",
                StockLocation.user_id == user_id,
                StockLocation.active.is_(True),
            )
            if current_id is not None:
                existing = existing.where(StockLocation.id != current_id)
            if db.scalar(existing.limit(1)) is not None:
                raise conflict(
                    "ENGINEER_KIT_ALREADY_EXISTS",
                    (
                        "This engineer already has an active kit location. "
                        "Deactivate the existing kit before creating another."
                    ),
                    allowed_actions=["list_locations", "deactivate_existing_location"],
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
    return serialize_locations(db, rows)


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
        db,
        kind,
        payload.user_id,
        payload.warehouse_location_id,
        active=payload.active,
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
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        detail = str(getattr(exc, "orig", exc)).lower()
        if "user_id" in detail or "ux_stock_locations_active_engineer_user" in detail:
            raise conflict(
                "ENGINEER_KIT_ALREADY_EXISTS",
                (
                    "This engineer already has an active kit location. "
                    "Deactivate the existing kit before creating another."
                ),
                allowed_actions=["list_locations", "deactivate_existing_location"],
            ) from None
        raise conflict(
            "LOCATION_ALREADY_EXISTS",
            "A stock location with this code already exists.",
            allowed_actions=["list_locations"],
        ) from None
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
    was_active = row.active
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
        if payload.active is False and row.active:
            transit = db.scalar(
                select(StockTransferLine.id)
                .join(
                    StockTransfer,
                    StockTransfer.id == StockTransferLine.transfer_id,
                )
                .where(
                    StockTransfer.status == "dispatched",
                    StockTransferLine.in_transit_quantity > 0,
                    or_(
                        StockTransfer.source_location_id == row.id,
                        StockTransfer.destination_location_id == row.id,
                    ),
                )
                .limit(1)
            )
            if transit is not None:
                raise conflict(
                    "LOCATION_HAS_TRANSIT",
                    (
                        f"{row.code} has stock in transit on a dispatched "
                        "transfer. Receive or cancel the transfer before "
                        "deactivating the location."
                    ),
                    allowed_actions=["view_transfers"],
                )
            stock = db.scalar(
                select(InventoryBalance.id)
                .where(
                    InventoryBalance.location_id == row.id,
                    or_(
                        InventoryBalance.on_hand != 0,
                        InventoryBalance.proposed_signed != 0,
                    ),
                )
                .limit(1)
            )
            if stock is not None:
                raise conflict(
                    "LOCATION_HAS_STOCK",
                    (
                        f"{row.code} still holds stock or pending movements. "
                        "Transfer or adjust the stock before deactivating the "
                        "location."
                    ),
                    allowed_actions=["view_location_stock", "transfer_stock"],
                )
        row.active = payload.active
    if "user_id" in fields:
        row.user_id = payload.user_id
    if "warehouse_location_id" in fields:
        row.warehouse_location_id = payload.warehouse_location_id
    links_touched = bool({"kind", "user_id", "warehouse_location_id"} & fields)
    reactivated = (not was_active) and row.active
    if links_touched or reactivated:
        _validate_location_links(
            db,
            row.kind,
            row.user_id,
            row.warehouse_location_id,
            current_id=row.id,
            active=row.active,
        )
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        detail = str(getattr(exc, "orig", exc)).lower()
        if "user_id" in detail or "ux_stock_locations_active_engineer_user" in detail:
            raise conflict(
                "ENGINEER_KIT_ALREADY_EXISTS",
                (
                    "This engineer already has an active kit location. "
                    "Deactivate the existing kit before creating another."
                ),
                allowed_actions=["list_locations", "deactivate_existing_location"],
            ) from None
        raise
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
        "chargeable": row.chargeable,
        "unit_price_minor": row.unit_price_minor,
        # MW-04: masked below unless the caller has COST_ROLES (MW-05).
        "cost_price_minor": row.cost_price_minor,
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
) -> tuple[list[dict[str, Any]], str | None, int]:
    """List materials (MW-03 keyset cursor on name + unique code).

    Returns ``(items, next_cursor, total_count)`` where ``total_count`` is the
    number of materials matching ``q``/``include_inactive`` across all pages
    (MDA-143: the list can page past the first 200 rows and label the total).
    """

    base_conditions = []
    if not include_inactive:
        base_conditions.append(Material.active.is_(True))
    if q:
        cleaned_q = q.strip()
        term = f"%{cleaned_q}%"
        conditions = [
            Material.code.ilike(term),
            Material.name.ilike(term),
            Material.barcode.ilike(term),
            Material.part_number.ilike(term),
        ]
        # S1/S5 scanner search: a formatted barcode matches its canonical row.
        canonical = normalize_barcode(cleaned_q)
        if canonical is not None:
            conditions.append(Material.barcode == canonical)
        base_conditions.append(or_(*conditions))

    stmt = select(Material)
    if base_conditions:
        stmt = stmt.where(*base_conditions)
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
    count_stmt = select(func.count()).select_from(Material)
    if base_conditions:
        count_stmt = count_stmt.where(*base_conditions)
    total_count = int(db.scalar(count_stmt) or 0)
    items = [serialize_material(row, visibility=visibility) for row in page]
    valuations = stock_valuations(db, page) if visibility.cost_visible else {}
    for item in items:
        item["stock_value_minor"] = valuations.get(item["id"])
    return items, next_cursor, total_count


def _round_paise(value: Decimal) -> int:
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def stock_valuations(
    db: Session, materials: list[Material]
) -> dict[uuid.UUID, int | None]:
    """MW-04: value each material's on-hand stock in paise.

    Effective cost at a location is the latest approved transaction snapshot
    (``received_cost_price_minor``) for that location, falling back to the
    material's current standard ``cost_price_minor``. A material with no
    usable cost returns ``None`` ("Valuation unavailable"), never 0. Only
    callers with ``COST_ROLES`` receive the result (masking happens at the
    response boundary).
    """

    if not materials:
        return {}
    material_ids = [material.id for material in materials]
    by_id = {material.id: material for material in materials}

    latest_snapshot: dict[tuple[uuid.UUID, uuid.UUID | None], int] = {}
    snapshot_rows = db.execute(
        select(
            InventoryTransaction.material_id,
            InventoryTransaction.location_id,
            InventoryTransaction.received_cost_price_minor,
        )
        .where(
            InventoryTransaction.material_id.in_(material_ids),
            InventoryTransaction.status == InventoryTxnStatus.APPROVED,
            InventoryTransaction.received_cost_price_minor.is_not(None),
        )
        .order_by(
            func.coalesce(
                InventoryTransaction.approved_at,
                InventoryTransaction.created_at,
            ).desc(),
            InventoryTransaction.created_at.desc(),
            InventoryTransaction.id.desc(),
        )
    ).all()
    for material_id, location_id, cost in snapshot_rows:
        material = by_id.get(material_id)
        if material is None or cost is None:
            continue
        resolved_location = location_id or material.default_location_id
        latest_snapshot.setdefault((material_id, resolved_location), int(cost))

    on_hand_by_material: dict[uuid.UUID, list[tuple[uuid.UUID | None, Decimal]]] = {}
    balance_rows = db.execute(
        select(
            InventoryBalance.material_id,
            InventoryBalance.location_id,
            InventoryBalance.on_hand,
        ).where(InventoryBalance.material_id.in_(material_ids))
    ).all()
    for material_id, location_id, on_hand in balance_rows:
        quantity = Decimal(on_hand or 0)
        if quantity == 0:
            continue
        on_hand_by_material.setdefault(material_id, []).append(
            (location_id, quantity)
        )

    result: dict[uuid.UUID, int | None] = {}
    for material in materials:
        rows = on_hand_by_material.get(material.id, [])
        has_snapshot = any(key[0] == material.id for key in latest_snapshot)
        has_any_cost = material.cost_price_minor is not None or has_snapshot
        if not rows:
            result[material.id] = 0 if has_any_cost else None
            continue
        total = Decimal("0")
        valuation_available = True
        for location_id, quantity in rows:
            resolved_location = location_id or material.default_location_id
            effective_cost = latest_snapshot.get(
                (material.id, resolved_location)
            )
            if effective_cost is None:
                effective_cost = material.cost_price_minor
            if effective_cost is None:
                valuation_available = False
                break
            total += quantity * Decimal(effective_cost)
        result[material.id] = _round_paise(total) if valuation_available else None
    return result


def material_response(
    db: Session,
    row: Material,
    *,
    visibility: PricingVisibility,
) -> dict[str, Any]:
    """Serialize a single material for a response, including cost valuation."""

    data = serialize_material(row, visibility=visibility)
    data["stock_value_minor"] = (
        stock_valuations(db, [row]).get(row.id)
        if visibility.cost_visible
        else None
    )
    return data


LOCATION_ID_REQUIRED_MESSAGE = (
    "Choose a stock location from the list. Free-text locations are no longer accepted."
)


def _raise_location_id_required() -> None:
    raise AppError(
        422,
        "LOCATION_ID_REQUIRED",
        LOCATION_ID_REQUIRED_MESSAGE,
        title="Stock location required",
        fields=[
            {
                "field": "default_location_id",
                "message": "Choose a stock location from the list.",
            }
        ],
        allowed_actions=["list_locations", "manage_locations"],
    )


def _active_holds_for_material(
    db: Session, material_id: uuid.UUID
) -> list[InventoryHold]:
    """Active, unexpired holds for a material (MW-09 guard helper)."""

    now = datetime.now(timezone.utc)
    rows = db.scalars(
        select(InventoryHold)
        .where(
            InventoryHold.material_id == material_id,
            InventoryHold.status == "active",
        )
        .order_by(InventoryHold.created_at.asc())
    ).all()
    return [
        hold
        for hold in rows
        if hold.expires_at is None or _hold_aware(hold.expires_at) > now
    ]


def _unit_is_locked(db: Session, material_id: uuid.UUID) -> bool:
    """DEC-05: unit is immutable once any non-rejected ledger or balance row exists."""

    ledger = db.scalar(
        select(InventoryTransaction.id)
        .where(
            InventoryTransaction.material_id == material_id,
            InventoryTransaction.status != InventoryTxnStatus.REJECTED,
        )
        .limit(1)
    )
    if ledger is not None:
        return True
    balance = db.scalar(
        select(InventoryBalance.id)
        .where(InventoryBalance.material_id == material_id)
        .limit(1)
    )
    return balance is not None


def _serial_tracking_is_locked(db: Session, material_id: uuid.UUID) -> bool:
    """DEC-05: serialised can change only with no stock, ledger, holds or pending."""

    ledger = db.scalar(
        select(InventoryTransaction.id)
        .where(
            InventoryTransaction.material_id == material_id,
            InventoryTransaction.status.in_(
                [InventoryTxnStatus.APPROVED, InventoryTxnStatus.PROPOSED]
            ),
        )
        .limit(1)
    )
    if ledger is not None:
        return True
    balance = db.scalar(
        select(InventoryBalance.id)
        .where(
            InventoryBalance.material_id == material_id,
            or_(
                InventoryBalance.on_hand != 0,
                InventoryBalance.proposed_signed != 0,
            ),
        )
        .limit(1)
    )
    if balance is not None:
        return True
    return bool(_active_holds_for_material(db, material_id))


def _guard_material_activation_change(
    db: Session, material: Material, *, target_active: bool
) -> None:
    """DEC-05/MW-09: block deactivation/reactivation with stock, holds or pending."""

    action_word = "reactivate" if target_active else "deactivate"
    balances = db.scalars(
        select(InventoryBalance).where(
            InventoryBalance.material_id == material.id
        )
    ).all()
    stock_rows: list[tuple[str, Decimal]] = []
    for balance in balances:
        on_hand = Decimal(balance.on_hand or 0)
        if on_hand == 0:
            continue
        location_code = "Unassigned"
        if balance.location_id is not None:
            location = db.get(StockLocation, balance.location_id)
            if location is not None:
                location_code = location.code
        stock_rows.append((location_code, on_hand))
    if stock_rows:
        summary = "; ".join(
            f"{float(qty):g} {material.unit} on hand at {code}"
            for code, qty in stock_rows
        )
        raise AppError(
            409,
            "MATERIAL_HAS_STOCK",
            f"Cannot {action_word} {material.code}: {summary}. Resolve stock first.",
            title="Material has stock",
            fields=[
                {
                    "field": "on_hand",
                    "message": (
                        f"{float(qty):g} {material.unit} on hand at {code}"
                    ),
                }
                for code, qty in stock_rows
            ],
            allowed_actions=["adjust_stock", "view_inventory"],
        )

    holds = _active_holds_for_material(db, material.id)
    if holds:
        hold_fields: list[dict[str, str]] = []
        for hold in holds:
            location = db.get(StockLocation, hold.location_id)
            location_code = location.code if location is not None else "Unknown"
            hold_fields.append(
                {
                    "field": "holds",
                    "message": (
                        f"Active hold {hold.id}: {float(hold.quantity):g} "
                        f"{material.unit} at {location_code}"
                    ),
                }
            )
        raise AppError(
            409,
            "MATERIAL_HAS_HOLDS",
            (
                f"Cannot {action_word} {material.code}: "
                f"{len(holds)} active hold(s). Release them first."
            ),
            title="Material has active holds",
            fields=hold_fields,
            allowed_actions=["release_hold", "view_holds"],
        )

    pending = db.scalars(
        select(InventoryTransaction)
        .where(
            InventoryTransaction.material_id == material.id,
            InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
        )
        .order_by(InventoryTransaction.created_at.asc())
    ).all()
    if pending:
        pending_fields: list[dict[str, str]] = []
        for txn in pending:
            location = (
                db.get(StockLocation, txn.location_id)
                if txn.location_id is not None
                else None
            )
            location_code = location.code if location is not None else "Unassigned"
            pending_fields.append(
                {
                    "field": "pending_txns",
                    "message": (
                        f"Pending {txn.transaction_type.value} "
                        f"{float(txn.quantity):g} {txn.unit} at {location_code} "
                        f"({txn.id})"
                    ),
                }
            )
        raise AppError(
            409,
            "MATERIAL_HAS_PENDING_TXNS",
            (
                f"Cannot {action_word} {material.code}: "
                f"{len(pending)} pending movement(s). Decide them first."
            ),
            title="Material has pending movements",
            fields=pending_fields,
            allowed_actions=["decide_movement", "view_inventory"],
        )


def material_unit_locked(db: Session, material_id: uuid.UUID) -> bool:
    """Public wrapper for the MW-09 unit lock (used by MW-12 import dry-run)."""

    return _unit_is_locked(db, material_id)


def material_serialisation_locked(db: Session, material_id: uuid.UUID) -> bool:
    """Public wrapper for the MW-09 serialised lock (MW-12 import)."""

    return _serial_tracking_is_locked(db, material_id)


def check_material_activation_change(
    db: Session, material: Material, *, target_active: bool
) -> None:
    """Public wrapper for the MW-09 activation guard (MW-12 import)."""

    _guard_material_activation_change(db, material, target_active=target_active)


def _material_duplicate_conflict(
    code: str,
    *,
    field: str,
    existing: Material | None,
    allowed_actions: list[str],
) -> AppError:
    """G07 / MDA-144: identify the conflicting field and existing material."""
    if field == "code":
        detail = (
            f"A material with this code already exists ({existing.code})."
            if existing is not None
            else "A material with this code already exists."
        )
        message = (
            f"This code is already used by material {existing.code}."
            if existing is not None
            else detail
        )
    elif field == "barcode":
        detail = (
            f"Another material ({existing.code}) already uses this barcode."
            if existing is not None
            else "Another material already uses this barcode."
        )
        message = detail
    else:
        detail = (
            f"Another material ({existing.code}) already uses this part number."
            if existing is not None
            else "Another material already uses this part number."
        )
        message = detail
    fields: list[dict[str, str]] = [{"field": field, "message": message}]
    if existing is not None:
        fields.append(
            {"field": "existing_material_id", "message": str(existing.id)}
        )
        fields.append(
            {"field": "existing_material_code", "message": existing.code}
        )
    return conflict(
        code,
        detail,
        allowed_actions=allowed_actions,
        fields=fields,
    )


def create_material(
    db: Session,
    payload: MaterialCreate,
    *,
    actor: User,
    request_id: str | None = None,
    commit: bool = True,
) -> Material:
    code = payload.code.strip()
    _validate_chargeable_price(payload.chargeable, payload.unit_price_minor)
    existing = db.scalar(
        select(Material).where(func.lower(Material.code) == code.casefold())
    )
    if existing is not None:
        raise _material_duplicate_conflict(
            "MATERIAL_ALREADY_EXISTS",
            field="code",
            existing=existing,
            allowed_actions=["search_materials"],
        )

    barcode = normalize_barcode(payload.barcode)
    if barcode is not None:
        duplicate = db.scalar(select(Material).where(Material.barcode == barcode))
        if duplicate is not None:
            raise _material_duplicate_conflict(
                "BARCODE_DUPLICATE",
                field="barcode",
                existing=duplicate,
                allowed_actions=["search_materials", "request_master_data"],
            )
    part_number = _clean(payload.part_number)
    if part_number is not None:
        duplicate = db.scalar(
            select(Material).where(Material.part_number == part_number)
        )
        if duplicate is not None:
            raise _material_duplicate_conflict(
                "PART_NUMBER_DUPLICATE",
                field="part_number",
                existing=duplicate,
                allowed_actions=["search_materials", "request_master_data"],
            )

    if _clean(payload.default_stock_location) is not None:
        _raise_location_id_required()

    default_location: StockLocation | None = None
    if payload.default_location_id is not None:
        default_location = get_location(db, payload.default_location_id)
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
        chargeable=payload.chargeable,
        unit_price_minor=payload.unit_price_minor,
        cost_price_minor=payload.cost_price_minor,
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
            existing_pn = (
                db.scalar(
                    select(Material).where(Material.part_number == part_number)
                )
                if part_number is not None
                else None
            )
            raise _material_duplicate_conflict(
                "PART_NUMBER_DUPLICATE",
                field="part_number",
                existing=existing_pn,
                allowed_actions=["search_materials", "request_master_data"],
            ) from None
        existing_bc = (
            db.scalar(select(Material).where(Material.barcode == barcode))
            if barcode is not None
            else None
        )
        if existing_bc is not None:
            raise _material_duplicate_conflict(
                "BARCODE_DUPLICATE",
                field="barcode",
                existing=existing_bc,
                allowed_actions=["search_materials", "request_master_data"],
            ) from None
        existing_code = db.scalar(
            select(Material).where(func.lower(Material.code) == code.casefold())
        )
        raise _material_duplicate_conflict(
            "MATERIAL_ALREADY_EXISTS",
            field="code",
            existing=existing_code,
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
    if commit:
        db.commit()
        db.refresh(row)
    else:
        db.flush()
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
    commit: bool = True,
) -> Material:
    """Audited partial update for master-data correction (F-09).

    ``code`` is immutable (not in the request schema). Price/GST editing is
    gated by the route's inventory-role dependency; there is no finance role
    in the current role model.
    """
    row = get_material(db, material_id, for_update=True)
    before = serialize_material(row)
    fields = payload.model_fields_set

    # MW-04: validate the effective chargeable/price pair before mutating so a
    # partial PATCH cannot leave the material in an inconsistent state.
    if "chargeable" in fields or "unit_price_minor" in fields:
        effective_chargeable = (
            payload.chargeable if "chargeable" in fields else row.chargeable
        )
        effective_price = (
            payload.unit_price_minor
            if "unit_price_minor" in fields
            else row.unit_price_minor
        )
        assert effective_chargeable is not None
        assert effective_price is not None
        _validate_chargeable_price(effective_chargeable, effective_price)

    # DEC-05 / MW-09: legacy free-text default location is no longer writable
    # (no auto-create of stock locations).
    if (
        "default_stock_location" in fields
        and _clean(payload.default_stock_location) is not None
    ):
        _raise_location_id_required()

    # DEC-05 / MW-09 lifecycle guards run under the material row lock and
    # before any mutation so a blocked PATCH leaves the row untouched.
    if "unit" in fields:
        unit_value = (payload.unit or "").strip()
        if not unit_value:
            raise validation_error(
                "Unit is required.",
                fields=[{"field": "unit", "message": "Enter a unit."}],
            )
        if unit_value != row.unit and _unit_is_locked(db, row.id):
            raise AppError(
                409,
                "MATERIAL_UNIT_LOCKED",
                (
                    "Unit cannot change because stock or ledger history exists "
                    "for this material. Create a new material if the unit is "
                    "different."
                ),
                title="Unit locked",
                fields=[
                    {
                        "field": "unit",
                        "message": "Unit is locked once stock or ledger history exists.",
                    }
                ],
                allowed_actions=["create_new_material", "view_material"],
            )
    if "serialised" in fields:
        assert payload.serialised is not None
        if payload.serialised != row.serialised and _serial_tracking_is_locked(
            db, row.id
        ):
            raise AppError(
                409,
                "MATERIAL_SERIALISED_LOCKED",
                (
                    "Serial tracking cannot change while stock, holds or "
                    "pending movements exist."
                ),
                title="Serial tracking locked",
                fields=[
                    {
                        "field": "serialised",
                        "message": "Serial tracking is locked while stock, holds or pending movements exist.",
                    }
                ],
                allowed_actions=["resolve_stock", "view_material"],
            )
    if "active" in fields:
        assert payload.active is not None
        if payload.active != row.active:
            _guard_material_activation_change(
                db, row, target_active=payload.active
            )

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
    if "chargeable" in fields:
        assert payload.chargeable is not None
        row.chargeable = payload.chargeable
    if "unit_price_minor" in fields:
        assert payload.unit_price_minor is not None
        row.unit_price_minor = payload.unit_price_minor
    if "cost_price_minor" in fields:
        row.cost_price_minor = payload.cost_price_minor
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
                raise _material_duplicate_conflict(
                    "PART_NUMBER_DUPLICATE",
                    field="part_number",
                    existing=duplicate,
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
                raise _material_duplicate_conflict(
                    "BARCODE_DUPLICATE",
                    field="barcode",
                    existing=duplicate,
                    allowed_actions=["search_materials", "request_master_data"],
                )
        row.barcode = barcode

    default_changed = False
    if "default_location_id" in fields:
        previous_default = row.default_location_id
        default_location: StockLocation | None = None
        if payload.default_location_id is not None:
            default_location = get_location(db, payload.default_location_id)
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

    saved_part_number = (
        _clean(payload.part_number) if "part_number" in fields else None
    )
    saved_barcode = (
        normalize_barcode(payload.barcode) if "barcode" in fields else None
    )
    row_id = row.id
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        detail = str(getattr(exc, "orig", exc)).lower()
        if "part_number" in detail or "ix_materials_part_number_unique" in detail:
            existing_pn = (
                db.scalar(
                    select(Material).where(
                        Material.part_number == saved_part_number,
                        Material.id != row_id,
                    )
                )
                if saved_part_number is not None
                else None
            )
            raise _material_duplicate_conflict(
                "PART_NUMBER_DUPLICATE",
                field="part_number",
                existing=existing_pn,
                allowed_actions=["search_materials", "request_master_data"],
            ) from None
        existing_bc = (
            db.scalar(
                select(Material).where(
                    Material.barcode == saved_barcode,
                    Material.id != row_id,
                )
            )
            if saved_barcode is not None
            else None
        )
        raise _material_duplicate_conflict(
            "BARCODE_DUPLICATE",
            field="barcode",
            existing=existing_bc,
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
    if commit:
        db.commit()
        db.refresh(row)
    else:
        db.flush()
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
    data["stock_value_minor"] = (
        stock_valuations(db, [material]).get(material.id)
        if visibility.cost_visible
        else None
    )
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
    data["projection_status"] = projection.get("projection_status", "unknown")
    data["projection_checked_at"] = projection.get("projection_checked_at")
    return data


def serialize_transaction(
    db: Session,
    row: InventoryTransaction,
    *,
    include_cost: bool = False,
) -> dict[str, Any]:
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
        "decision_comment": row.decision_comment,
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
        "original_transaction_id": row.original_transaction_id,
        "stock_prepaid": bool(getattr(row, "stock_prepaid", False)),
        "material_chargeable": (
            bool(material.chargeable) if material is not None else False
        ),
        "ticket_billing_mode": (
            ticket.billing_mode if ticket is not None else None
        ),
        "release_required": _movement_requires_customer_release(
            ticket, material, row.transaction_type
        ),
        "supplier_name": row.supplier_name,
        "grn_reference": row.grn_reference,
        "invoice_reference": row.invoice_reference,
        "invoice_date": row.invoice_date,
        "grn_line_no": row.grn_line_no,
        "received_cost_price_minor": (
            row.received_cost_price_minor if include_cost else None
        ),
        "transfer_group_id": row.transfer_group_id,
        "transfer_line_id": row.transfer_line_id,
        # MW-20: cycle count provenance (null for non-count movements).
        "count_session_id": row.count_session_id,
        "count_line_id": row.count_line_id,
        "count_code": (
            db.get(StockCountSession, row.count_session_id).code
            if getattr(row, "count_session_id", None) is not None
            else None
        ),
        # MW-10: submission-time approval routing flags.
        "override_required": bool(getattr(row, "override_required", False)),
        "no_approver_available": bool(
            getattr(row, "no_approver_available", False)
        ),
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


def _qty_3(value: Any) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.001"))


def _locked_active_material(db: Session, material_id: uuid.UUID) -> Material:
    """Lock the material row and require an active master row."""

    material = db.scalar(
        select(Material).where(Material.id == material_id).with_for_update()
    )
    if material is None:
        raise not_found("Material")
    if not material.active:
        raise validation_error(
            "The material is not active.",
            fields=[
                {
                    "field": "material_id",
                    "message": "Choose an active material from the master.",
                }
            ],
        )
    return material


def _active_stock_location(db: Session, location_id: uuid.UUID) -> StockLocation:
    location = db.get(StockLocation, location_id)
    if location is None:
        raise validation_error(
            "The stock location does not exist.",
            fields=[
                {
                    "field": "location_id",
                    "message": "Choose a location from the master.",
                }
            ],
        )
    if not location.active:
        raise AppError(
            422,
            "LOCATION_INACTIVE",
            f"The stock location {location.code} is inactive.",
            title="Location inactive",
            fields=[
                {
                    "field": "location_id",
                    "message": "Choose an active stock location.",
                }
            ],
            allowed_actions=["activate_location", "choose_another_location"],
        )
    return location


def _check_expected_stock_state(
    payload: Any,
    state: dict[str, Decimal],
    material: Material,
) -> None:
    """Reject a stale stock-entry preview with STOCK_CHANGED (MW-01)."""

    mismatches: list[dict[str, str]] = []
    for field, key, label in (
        ("expected_on_hand", "on_hand", "on-hand"),
        ("expected_proposed", "proposed", "proposed"),
        ("expected_held", "held", "held"),
    ):
        expected = getattr(payload, field, None)
        if expected is None:
            continue
        if _qty_3(expected) != _qty_3(state[key]):
            mismatches.append(
                {
                    "field": field,
                    "message": (
                        f"Current {label} is {float(state[key]):g} "
                        f"{material.unit}."
                    ),
                }
            )
    if mismatches:
        raise AppError(
            409,
            "STOCK_CHANGED",
            "Stock changed since the preview was shown. Review the updated "
            "figures and submit again.",
            title="Stock changed",
            fields=mismatches,
            allowed_actions=["refresh_preview"],
        )


def _audit_stock_state(state: dict[str, Decimal]) -> dict[str, float]:
    return {key: float(value) for key, value in state.items()}


def _stock_snapshot_for_row(
    db: Session,
    row: InventoryTransaction,
    material: Material,
) -> dict[str, float] | None:
    """Stock impact snapshot used to audit a decision before/after."""

    location_id = _resolved_location_id(row, material)
    if location_id is None:
        return None
    location = db.get(StockLocation, location_id)
    if location is None:
        return None
    return _audit_stock_state(stock_state_at_location(db, material, location))


def stock_state_at_location(
    db: Session,
    material: Material,
    location: StockLocation,
    *,
    for_update: bool = False,
    include_conditions: bool = False,
) -> dict[str, Decimal]:
    """Current on-hand/proposed/held/available at one location (MW-01.1).

    Uses the materialised balance when present, falling back to the approved
    ledger for legacy rows without a projection. Held sums active, unexpired
    holds. This mirrors the availability read model so stale-preview checks
    compare like-for-like figures. With ``include_conditions`` the per-condition
    bucket quantities (``new_quantity`` / ``used_quantity``) are included too
    (IU-040 transfer guard); other callers keep the original four-key shape.
    """

    balance = _get_balance(db, material.id, location.id, for_update=for_update)
    if balance is not None:
        on_hand = Decimal(balance.on_hand or 0)
        proposed = max(ZERO, -Decimal(balance.proposed_signed or 0))
    else:
        on_hand = _on_hand(db, material, location.code)
        proposed = ZERO
    holds = db.scalars(
        select(InventoryHold).where(
            InventoryHold.material_id == material.id,
            InventoryHold.location_id == location.id,
            InventoryHold.status == "active",
        )
    ).all()
    now = datetime.now(timezone.utc)
    held = ZERO
    for hold in holds:
        if hold.expires_at is None or _hold_aware(hold.expires_at) > now:
            held += Decimal(hold.quantity or 0)
    held = max(ZERO, held)
    available = max(ZERO, on_hand - proposed - held)
    state = {
        "on_hand": on_hand,
        "proposed": proposed,
        "held": held,
        "available": available,
    }
    if include_conditions:
        if balance is not None:
            state["new_quantity"] = Decimal(balance.new_quantity or 0)
            state["used_quantity"] = Decimal(balance.used_quantity or 0)
        else:
            # Legacy rows without a projection: derive the buckets from the
            # same approved/proposed ledger fold the repair path uses.
            totals = _fold_ledger(db, material_id=material.id)
            entry = totals.get((material.id, location.id)) or {}
            state["new_quantity"] = Decimal(entry.get("new_quantity", ZERO) or 0)
            state["used_quantity"] = Decimal(entry.get("used_quantity", ZERO) or 0)
    return state


def create_opening_stock(
    db: Session,
    payload: OpeningStockCreate,
    *,
    actor: User,
    request_id: str | None = None,
    commit: bool = True,
) -> InventoryTransaction:
    """MW-01.1 / DEC-01: direct-post opening stock once per material/location.

    The material row is locked for the whole check-and-post sequence so a
    concurrent opening cannot slip through on PostgreSQL. The balance
    projection is updated in the same transaction as the approved ledger row;
    opening is always an increase and can never create a negative balance.
    """

    reason = (payload.reason or "").strip()
    if len(reason) < 10 or len(reason) > 500:
        raise validation_error(
            "Opening stock needs a reason of 10–500 characters.",
            fields=[
                {
                    "field": "reason",
                    "message": "Add a reason of 10–500 characters.",
                }
            ],
        )

    material = db.scalar(
        select(Material)
        .where(Material.id == payload.material_id)
        .with_for_update()
    )
    if material is None:
        raise not_found("Material")
    if not material.active:
        raise validation_error(
            "The material is not active.",
            fields=[
                {
                    "field": "material_id",
                    "message": "Choose an active material from the master.",
                }
            ],
        )

    location = db.get(StockLocation, payload.location_id)
    if location is None:
        raise validation_error(
            "The stock location does not exist.",
            fields=[
                {
                    "field": "location_id",
                    "message": "Choose a location from the master.",
                }
            ],
        )
    if not location.active:
        raise AppError(
            422,
            "LOCATION_INACTIVE",
            f"The stock location {location.code} is inactive.",
            title="Location inactive",
            fields=[
                {
                    "field": "location_id",
                    "message": "Choose an active stock location.",
                }
            ],
            allowed_actions=["activate_location", "choose_another_location"],
        )

    part_serial = _clean(payload.part_serial)
    if material.serialised and part_serial is None:
        raise validation_error(
            "A serial number is required for this part.",
            fields=[
                {
                    "field": "part_serial",
                    "message": "Scan or enter the part serial.",
                }
            ],
        )

    quantity = Decimal(str(payload.quantity))
    if quantity <= 0:
        raise validation_error(
            "Quantity must be greater than zero.",
            fields=[
                {
                    "field": "quantity",
                    "message": "Enter a quantity greater than 0.",
                }
            ],
        )
    condition = payload.condition
    if condition not in ("new", "used"):
        raise validation_error(
            "Unknown stock condition.",
            fields=[
                {"field": "condition", "message": "Use new or used."}
            ],
        )

    state = stock_state_at_location(db, material, location, for_update=True)
    mismatches: list[dict[str, str]] = []
    for field, key, label in (
        ("expected_on_hand", "on_hand", "on-hand"),
        ("expected_proposed", "proposed", "proposed"),
        ("expected_held", "held", "held"),
    ):
        expected = getattr(payload, field)
        if expected is None:
            continue
        if _qty_3(expected) != _qty_3(state[key]):
            mismatches.append(
                {
                    "field": field,
                    "message": (
                        f"Current {label} is {float(state[key]):g} "
                        f"{material.unit}."
                    ),
                }
            )
    if mismatches:
        raise AppError(
            409,
            "STOCK_CHANGED",
            "Stock changed since the preview was shown. Review the updated "
            "figures and submit again.",
            title="Stock changed",
            fields=mismatches,
            allowed_actions=["refresh_preview"],
        )

    approved_rows = db.scalars(
        select(InventoryTransaction).where(
            InventoryTransaction.material_id == material.id,
            InventoryTransaction.status == InventoryTxnStatus.APPROVED,
        )
    ).all()
    if any(
        _resolved_location_id(existing, material) == location.id
        for existing in approved_rows
    ):
        raise AppError(
            409,
            "OPENING_STOCK_ALREADY_POSTED",
            "Opening stock has already been posted for this material at this "
            "location. Record an adjustment or supplier receipt instead.",
            title="Opening stock already posted",
            allowed_actions=["record_adjustment", "record_supplier_receipt"],
        )

    now = datetime.now(timezone.utc)
    row = InventoryTransaction(
        material_id=material.id,
        ticket_id=None,
        centre_id=None,
        transaction_type=InventoryTxnType.OPENING,
        condition=condition,
        quantity=quantity,
        unit=material.unit,
        reason=reason,
        part_serial=part_serial,
        evidence_attachment_id=None,
        status=InventoryTxnStatus.APPROVED,
        submitted_by=actor.id,
        approved_by=actor.id,
        approved_at=now,
        location_id=location.id,
        received_cost_price_minor=payload.received_cost_price_minor,
    )
    db.add(row)
    db.flush()
    _apply_balance_delta(
        db,
        material_id=material.id,
        location_id=location.id,
        approved=quantity,
        condition=condition,
        occurred_at=now,
    )
    after_state = {
        "on_hand": state["on_hand"] + quantity,
        "proposed": state["proposed"],
        "held": state["held"],
    }
    after_state["available"] = max(
        ZERO,
        after_state["on_hand"] - after_state["proposed"] - after_state["held"],
    )
    audit.record(
        db,
        entity="inventory_transaction",
        entity_id=row.id,
        action="inventory.opening",
        actor_user_id=actor.id,
        before={
            key: float(value) for key, value in state.items()
        },
        after={
            **serialize_transaction(db, row),
            "received_cost_price_minor": row.received_cost_price_minor,
            "balance_after": {
                key: float(value) for key, value in after_state.items()
            },
        },
        request_id=request_id,
    )
    if commit:
        db.commit()
        db.refresh(row)
    else:
        db.flush()
    return row


def create_adjustment(
    db: Session,
    payload: AdjustmentCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> InventoryTransaction:
    """MW-01.2 / DEC-01: propose an adjustment for second-person approval.

    Adjustments are never direct-posted. The material row is locked while the
    stale-preview check runs; the proposal writes a PROPOSED ledger row and a
    ``proposed_signed`` balance delta only. ``on_hand`` and condition buckets
    change only when a different inventory approver approves the movement.
    """

    reason = (payload.reason or "").strip()
    if len(reason) < 10 or len(reason) > 500:
        raise validation_error(
            "An adjustment needs a reason of 10–500 characters.",
            fields=[
                {
                    "field": "reason",
                    "message": "Add a reason of 10–500 characters.",
                }
            ],
        )
    material = _locked_active_material(db, payload.material_id)
    location = _active_stock_location(db, payload.location_id)

    quantity = Decimal(str(payload.quantity))
    if quantity <= 0:
        raise validation_error(
            "Quantity must be greater than zero.",
            fields=[
                {
                    "field": "quantity",
                    "message": "Enter a quantity greater than 0.",
                }
            ],
        )
    if payload.direction == "increase":
        signed_quantity = quantity
    elif payload.direction == "decrease":
        signed_quantity = -quantity
    else:
        raise validation_error(
            "Unknown adjustment direction.",
            fields=[
                {
                    "field": "direction",
                    "message": "Use increase or decrease.",
                }
            ],
        )
    condition = _resolve_condition(
        payload.condition, InventoryTxnType.ADJUSTMENT, signed_quantity
    )
    part_serial = _clean(payload.part_serial)
    if part_serial is not None and len(part_serial) > 120:
        raise validation_error(
            "The serial number is too long.",
            fields=[
                {
                    "field": "part_serial",
                    "message": "Use 120 characters or fewer.",
                }
            ],
        )

    state = stock_state_at_location(db, material, location, for_update=True)
    _check_expected_stock_state(payload, state, material)

    now = datetime.now(timezone.utc)
    override_required = (state["on_hand"] + signed_quantity) < 0
    row = InventoryTransaction(
        material_id=material.id,
        ticket_id=None,
        centre_id=None,
        transaction_type=InventoryTxnType.ADJUSTMENT,
        condition=condition,
        quantity=signed_quantity,
        unit=material.unit,
        reason=reason,
        part_serial=part_serial,
        evidence_attachment_id=None,
        status=InventoryTxnStatus.PROPOSED,
        submitted_by=actor.id,
        approved_by=None,
        approved_at=None,
        location_id=location.id,
        received_cost_price_minor=None,
        override_required=override_required,
    )
    db.add(row)
    db.flush()
    _apply_balance_delta(
        db,
        material_id=material.id,
        location_id=location.id,
        proposed=signed_quantity,
        occurred_at=now,
    )
    after_state = stock_state_at_location(db, material, location)
    _notify_proposal_created(
        db,
        row,
        material=material,
        ticket=None,
        location_label=location.code,
        actor=actor,
        request_id=request_id,
    )
    audit.record(
        db,
        entity="inventory_transaction",
        entity_id=row.id,
        action="inventory.proposed",
        actor_user_id=actor.id,
        before=_audit_stock_state(state),
        after={
            **serialize_transaction(db, row),
            "direction": payload.direction,
            "stock_after_proposal": _audit_stock_state(after_state),
            "projected_on_hand": float(state["on_hand"] + signed_quantity),
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def _movement_requires_customer_release(
    ticket: Ticket | None,
    material: Material | None,
    txn_type: InventoryTxnType,
) -> bool:
    """MW-02 / DEC-04: only chargeable used/replaced on customer-billable
    tickets need a customer parts release. Returns, damage, adjustments,
    opening/receipts and transfers never do."""

    if ticket is None or material is None:
        return False
    if txn_type not in {InventoryTxnType.USED, InventoryTxnType.REPLACED}:
        return False
    if not material.chargeable:
        return False
    billing_mode = (getattr(ticket, "billing_mode", None) or "customer_billable").strip()
    return billing_mode == "customer_billable"


def _consumed_qty_for_release(
    db: Session,
    *,
    release_id: uuid.UUID,
    ticket_id: uuid.UUID,
    material_id: uuid.UUID,
) -> Decimal:
    """Quantity already proposed/approved against a parts release (MW-02)."""

    total = db.scalar(
        select(func.coalesce(func.sum(InventoryTransaction.quantity), 0)).where(
            InventoryTransaction.parts_release_id == release_id,
            InventoryTransaction.ticket_id == ticket_id,
            InventoryTransaction.material_id == material_id,
            InventoryTransaction.transaction_type.in_(
                [InventoryTxnType.USED, InventoryTxnType.REPLACED]
            ),
            InventoryTransaction.status != InventoryTxnStatus.REJECTED,
        )
    )
    return Decimal(str(total or 0))


# --- T15: stock deduction at material issue (release) ----------------------


@dataclass(frozen=True)
class ReleaseMovementTotals:
    """Quantities linked to one parts release (T15 accounting)."""

    consumed: Decimal = Decimal("0")
    returned_unused: Decimal = Decimal("0")
    returned_used: Decimal = Decimal("0")

    @property
    def returned_total(self) -> Decimal:
        return self.returned_unused + self.returned_used


def release_movement_totals(
    db: Session,
    *,
    release_id: uuid.UUID,
    approved_only: bool = False,
) -> ReleaseMovementTotals:
    """Sum consumption/return rows linked to a release.

    ``approved_only=True`` is used for quote-cap accounting and reversal
    restoration; the default (all non-rejected rows) drives live release
    capacity and return bounds. Prepaid consumption rows are included by raw
    quantity: they record use even though they move no stock.
    """

    stmt = select(InventoryTransaction).where(
        InventoryTransaction.parts_release_id == release_id,
        InventoryTransaction.transaction_type.in_(
            [
                InventoryTxnType.USED,
                InventoryTxnType.REPLACED,
                InventoryTxnType.RETURNED,
            ]
        ),
    )
    if approved_only:
        stmt = stmt.where(
            InventoryTransaction.status == InventoryTxnStatus.APPROVED
        )
    else:
        stmt = stmt.where(
            InventoryTransaction.status != InventoryTxnStatus.REJECTED
        )
    consumed = Decimal("0")
    returned_unused = Decimal("0")
    returned_used = Decimal("0")
    for row in db.scalars(stmt).all():
        quantity = Decimal(str(row.quantity or 0))
        if row.transaction_type in {
            InventoryTxnType.USED,
            InventoryTxnType.REPLACED,
        }:
            consumed += quantity
        elif row.condition == "used":
            returned_used += quantity
        else:
            returned_unused += quantity
    return ReleaseMovementTotals(
        consumed=consumed,
        returned_unused=returned_unused,
        returned_used=returned_used,
    )


def release_has_pending_movements(db: Session, *, release_id: uuid.UUID) -> bool:
    """True when proposed consumption/return rows are linked to the release."""

    pending = db.scalar(
        select(func.count())
        .select_from(InventoryTransaction)
        .where(
            InventoryTransaction.parts_release_id == release_id,
            InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
            InventoryTransaction.transaction_type.in_(
                [
                    InventoryTxnType.USED,
                    InventoryTxnType.REPLACED,
                    InventoryTxnType.RETURNED,
                ]
            ),
        )
    )
    return bool(pending and int(pending) > 0)


def release_is_reversed(db: Session, *, release_id: uuid.UUID) -> bool:
    """True when a compensating reversed row points at the release."""

    reversal_id = db.scalar(
        select(PartsRelease.id).where(
            PartsRelease.reversal_of_id == release_id,
            PartsRelease.status == "reversed",
        )
    )
    return reversal_id is not None


def release_issue_rows(
    db: Session, *, release_id: uuid.UUID
) -> list[InventoryTransaction]:
    """The approved ``issued`` ledger movement(s) for a stock-posted release."""

    return list(
        db.scalars(
            select(InventoryTransaction)
            .where(
                InventoryTransaction.parts_release_id == release_id,
                InventoryTransaction.transaction_type == InventoryTxnType.ISSUED,
            )
            .order_by(
                InventoryTransaction.created_at.asc(),
                InventoryTransaction.id.asc(),
            )
        ).all()
    )


def release_stock_position(
    db: Session, material: Material
) -> tuple[str, Decimal, Decimal]:
    """Return (location code, approved on-hand, approved new-condition stock).

    T15 v1 issues material in ``new`` condition, so release availability needs
    both the total approved on-hand (the existing release/verification rule)
    and enough new-condition stock for the issue movement. Prepaid consumption
    rows carry zero stock effect via ``_signed``.
    """

    rows = db.scalars(
        select(InventoryTransaction).where(
            InventoryTransaction.material_id == material.id,
            InventoryTransaction.status == InventoryTxnStatus.APPROVED,
        )
    ).all()
    location_code = (
        material.default_location.code
        if material.default_location is not None
        else "Unassigned"
    )
    total = Decimal("0")
    new_total = Decimal("0")
    for row in rows:
        if _effective_location(row, material) != location_code:
            continue
        signed = _signed(row)
        total += signed
        condition = (
            row.condition
            if row.condition in ("new", "used")
            else ("new" if signed > 0 else "used")
        )
        if condition == "new":
            new_total += signed
    return location_code, total, new_total


def release_on_hand_at_location(
    db: Session, material: Material, stock_location: str
) -> Decimal:
    """Approved on-hand at a named location (mirrors inventory ledger signs)."""

    return _on_hand(db, material, stock_location)


def release_serials_available(
    db: Session, material: Material, serials: Sequence[str]
) -> bool:
    """Every requested serial is an approved unit at the material default site."""

    if not serials:
        return False
    target_location_id = material.default_location_id
    rows = db.scalars(
        select(InventoryTransaction).where(
            InventoryTransaction.material_id == material.id,
            InventoryTransaction.status == InventoryTxnStatus.APPROVED,
            InventoryTransaction.part_serial.in_(list(serials)),
        )
    ).all()
    totals: dict[str, Decimal] = {serial: Decimal("0") for serial in serials}
    for row in rows:
        if (
            row.part_serial in totals
            and _resolved_location_id(row, material) == target_location_id
        ):
            totals[row.part_serial] += _signed(row)
    return all(value >= Decimal("1") for value in totals.values())


def _ensure_balance_projection(
    db: Session,
    material: Material,
    location_id: uuid.UUID | None,
) -> InventoryBalance | None:
    """Rebuild a missing projection row from the ledger before posting.

    Direct ledger seeds (legacy data or tests) may not have a balance row.
    Rebuilding in the caller's transaction prevents ``_apply_balance_delta``
    from creating a zero-based row that omits historical ledger stock.
    """

    balance = _get_balance(db, material.id, location_id)
    if balance is not None:
        return balance
    has_ledger = db.scalar(
        select(func.count())
        .select_from(InventoryTransaction)
        .where(InventoryTransaction.material_id == material.id)
    )
    if has_ledger:
        recompute_balances(db, material_id=material.id, commit=False)
        return _get_balance(db, material.id, location_id)
    return None


def _release_issue_reason(release: PartsRelease) -> str:
    return f"Parts release {str(release.id)[:8]} issue for quotation {str(release.quotation_id)[:8]}"


def create_release_issue(
    db: Session,
    *,
    release: PartsRelease,
    material: Material,
    actor: User,
    part_serials: Sequence[str] | None = None,
    request_id: str | None = None,
) -> list[InventoryTransaction]:
    """Post the T15 stock-out movement(s) for an approved parts release.

    Runs in the caller's transaction (no commit): the commercial release row,
    ledger row(s) and balance projection change together. The caller holds the
    material row lock (sorted material lock order in ``create_parts_releases``).
    """

    if release.stock_posted_at is not None:
        raise conflict(
            "RELEASE_ALREADY_POSTED",
            "This release has already deducted its stock.",
            allowed_actions=["view_quotation"],
        )
    serials = list(part_serials or [])
    if material.serialised:
        if (
            not serials
            or len(serials) != int(release.quantity)
            or Decimal(str(release.quantity)) != Decimal(len(serials))
            or len(set(serials)) != len(serials)
        ):
            raise validation_error(
                "Provide one distinct serial number per issued unit.",
                fields=[
                    {
                        "field": "part_serials",
                        "message": "List one distinct serial per unit for this part.",
                    }
                ],
            )
    elif serials:
        raise validation_error(
            "Serial numbers are only accepted for serialised materials.",
            fields=[
                {
                    "field": "part_serials",
                    "message": "Remove serial numbers for non-serialised materials.",
                }
            ],
        )

    location_code, on_hand, new_on_hand = release_stock_position(db, material)
    if on_hand < release.quantity or new_on_hand < release.quantity:
        raise conflict(
            "RELEASE_BLOCKED",
            (
                f"Insufficient new-condition stock at {location_code} for "
                f"material {material.code}: requested {release.quantity}, "
                f"available {min(on_hand, new_on_hand)}."
            ),
            allowed_actions=["view_inventory"],
        )
    location_id = material.default_location_id
    _ensure_balance_projection(db, material, location_id)
    ticket = db.get(Ticket, release.ticket_id)
    centre_id = ticket.centre_id if ticket is not None else None
    now = datetime.now(timezone.utc)
    reason = _release_issue_reason(release)
    created: list[InventoryTransaction] = []
    serial_iter = iter(serials)
    if material.serialised:
        for _ in serials:
            row = InventoryTransaction(
                material_id=material.id,
                ticket_id=release.ticket_id,
                centre_id=centre_id,
                transaction_type=InventoryTxnType.ISSUED,
                condition="new",
                quantity=Decimal("1"),
                unit=material.unit,
                reason=reason,
                part_serial=next(serial_iter),
                status=InventoryTxnStatus.APPROVED,
                submitted_by=actor.id,
                approved_by=actor.id,
                approved_at=now,
                location_id=location_id,
                parts_release_id=release.id,
                stock_prepaid=False,
            )
            db.add(row)
            created.append(row)
    else:
        row = InventoryTransaction(
            material_id=material.id,
            ticket_id=release.ticket_id,
            centre_id=centre_id,
            transaction_type=InventoryTxnType.ISSUED,
            condition="new",
            quantity=release.quantity,
            unit=material.unit,
            reason=reason,
            status=InventoryTxnStatus.APPROVED,
            submitted_by=actor.id,
            approved_by=actor.id,
            approved_at=now,
            location_id=location_id,
            parts_release_id=release.id,
            stock_prepaid=False,
        )
        db.add(row)
        created.append(row)
    db.flush()
    release.stock_posted_at = now
    _apply_balance_delta(
        db,
        material_id=material.id,
        location_id=location_id,
        approved=-Decimal(str(release.quantity)),
        condition="new",
        occurred_at=now,
        signed_condition=True,
    )
    for row in created:
        audit.record(
            db,
            entity="inventory_transaction",
            entity_id=row.id,
            action="inventory.issued",
            actor_user_id=actor.id,
            after={
                **serialize_transaction(db, row),
                "release_id": str(release.id),
            },
            request_id=request_id,
        )
    return created


def restore_release_stock(
    db: Session,
    *,
    release: PartsRelease,
    quantity: Decimal,
    issued_rows: Sequence[InventoryTransaction],
    material: Material,
    actor: User,
    ticket_id: uuid.UUID | None = None,
    centre_id: uuid.UUID | None = None,
    request_id: str | None = None,
) -> list[InventoryTransaction]:
    """Restore unconsumed issued stock once when a release is reversed.

    Runs in the caller's transaction (no commit) under the material row lock.
    """

    if quantity <= 0:
        return []
    issue_rows = list(issued_rows)
    first_issue = issue_rows[0] if issue_rows else None
    location_id = (
        first_issue.location_id
        if first_issue is not None
        else material.default_location_id
    )
    condition = (
        first_issue.condition
        if first_issue is not None and first_issue.condition in ("new", "used")
        else "new"
    )
    _ensure_balance_projection(db, material, location_id)
    if ticket_id is None and first_issue is not None:
        ticket_id = first_issue.ticket_id
    if ticket_id is None:
        ticket_id = release.ticket_id
    if centre_id is None and first_issue is not None:
        centre_id = first_issue.centre_id
    if centre_id is None:
        ticket = db.get(Ticket, ticket_id) if ticket_id is not None else None
        centre_id = ticket.centre_id if ticket is not None else None
    now = datetime.now(timezone.utc)
    reason = f"Reversal of parts release {str(release.id)[:8]}"
    created: list[InventoryTransaction] = []
    serial_plan: list[tuple[str, uuid.UUID | None]] = []
    if material.serialised:
        issued_serials = [
            (row.part_serial, row.id)
            for row in issue_rows
            if row.part_serial
        ]
        linked_rows = db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.parts_release_id == release.id,
                InventoryTransaction.status == InventoryTxnStatus.APPROVED,
                InventoryTransaction.transaction_type.in_(
                    [
                        InventoryTxnType.USED,
                        InventoryTxnType.REPLACED,
                        InventoryTxnType.RETURNED,
                    ]
                ),
            )
        ).all()
        committed_serials = {
            row.part_serial for row in linked_rows if row.part_serial
        }
        remaining = [
            (serial, issue_id)
            for serial, issue_id in issued_serials
            if serial not in committed_serials
        ]
        if (
            Decimal(str(quantity)) == Decimal(len(remaining))
            and len(remaining) == int(quantity)
        ):
            serial_plan = remaining
    if serial_plan:
        for serial, issue_id in serial_plan:
            row = InventoryTransaction(
                material_id=material.id,
                ticket_id=ticket_id,
                centre_id=centre_id,
                transaction_type=InventoryTxnType.ISSUE_REVERSED,
                condition=condition,
                quantity=Decimal("1"),
                unit=material.unit,
                reason=reason,
                part_serial=serial,
                status=InventoryTxnStatus.APPROVED,
                submitted_by=actor.id,
                approved_by=actor.id,
                approved_at=now,
                location_id=location_id,
                parts_release_id=release.id,
                original_transaction_id=issue_id,
                stock_prepaid=False,
            )
            db.add(row)
            created.append(row)
    else:
        row = InventoryTransaction(
            material_id=material.id,
            ticket_id=ticket_id,
            centre_id=centre_id,
            transaction_type=InventoryTxnType.ISSUE_REVERSED,
            condition=condition,
            quantity=Decimal(str(quantity)),
            unit=material.unit,
            reason=reason,
            status=InventoryTxnStatus.APPROVED,
            submitted_by=actor.id,
            approved_by=actor.id,
            approved_at=now,
            location_id=location_id,
            parts_release_id=release.id,
            original_transaction_id=first_issue.id if first_issue is not None else None,
            stock_prepaid=False,
        )
        db.add(row)
        created.append(row)
    db.flush()
    _apply_balance_delta(
        db,
        material_id=material.id,
        location_id=location_id,
        approved=Decimal(str(quantity)),
        condition=condition,
        occurred_at=now,
        signed_condition=True,
    )
    for row in created:
        audit.record(
            db,
            entity="inventory_transaction",
            entity_id=row.id,
            action="inventory.issue_reversed",
            actor_user_id=actor.id,
            after={
                **serialize_transaction(db, row),
                "release_id": str(release.id),
            },
            request_id=request_id,
        )
    return created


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
    txn_type = InventoryTxnType(payload.transaction_type)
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
    billing_mode = (
        (getattr(ticket, "billing_mode", None) or "").strip()
    )
    if (
        txn_type in {InventoryTxnType.USED, InventoryTxnType.REPLACED}
        and not billing_mode
    ):
        raise conflict(
            "BILLABLE_CONTEXT_REQUIRED",
            "Set the ticket billing mode before recording consumption.",
            allowed_actions=["change_billing_mode"],
        )
    if (
        txn_type is not InventoryTxnType.RETURNED
        and (
            payload.original_transaction_id is not None
            or payload.parts_release_id is not None
        )
    ):
        raise validation_error(
            "Only returned movements can reference an original issue or release.",
            fields=[
                {
                    "field": (
                        "original_transaction_id"
                        if payload.original_transaction_id is not None
                        else "parts_release_id"
                    ),
                    "message": (
                        "Remove the return reference; the server derives billable "
                        "release links for consumption."
                    ),
                }
            ],
        )
    release_required = _movement_requires_customer_release(
        ticket, material, txn_type
    )
    covering_release = None
    if release_required:
        # MW-02 / DEC-04: only billable consumption (chargeable used/replaced
        # on customer-billable tickets) needs a release. Per-line parts
        # releases are checked net of reversals and existing consumption;
        # the legacy approved CommercialRelease remains grandfathered.
        requested = Decimal(str(payload.quantity))
        candidates = db.scalars(
            select(PartsRelease)
            .where(
                PartsRelease.ticket_id == ticket.id,
                PartsRelease.material_id == material.id,
                PartsRelease.status == "approved",
            )
            .order_by(PartsRelease.created_at, PartsRelease.id)
        ).all()
        reversed_ids: set = set()
        if candidates:
            reversals = db.scalars(
                select(PartsRelease).where(
                    PartsRelease.reversal_of_id.in_([c.id for c in candidates]),
                    PartsRelease.status == "reversed",
                )
            ).all()
            reversed_ids = {reversal.reversal_of_id for reversal in reversals}
        for candidate in candidates:
            if candidate.id in reversed_ids:
                continue
            consumed = _consumed_qty_for_release(
                db,
                release_id=candidate.id,
                ticket_id=ticket.id,
                material_id=material.id,
            )
            if candidate.stock_posted_at is not None:
                # T15: unused (new-condition) linked returns free consumption
                # capacity; legacy releases keep the original formula.
                totals = release_movement_totals(
                    db, release_id=candidate.id
                )
                remaining = (
                    candidate.quantity - consumed - totals.returned_unused
                )
            else:
                remaining = candidate.quantity - consumed
            if remaining >= requested:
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
                (
                    f"{material.code} is a chargeable part on customer-billable "
                    f"ticket {ticket.code}. Record an approved quotation/PO parts "
                    "release with sufficient remaining quantity before using it."
                ),
                allowed_actions=["record_commercial_release", "change_billing_mode"],
            )

    returned_original_id = None
    returned_release_id = None
    returned_release: PartsRelease | None = None
    return_issue_row: InventoryTransaction | None = None
    if txn_type is InventoryTxnType.RETURNED:
        # MW-02: returns never need a new release. When the return references
        # a prior issue/release it is validated and linked (no new charge).
        # T15: linked returns on stock-posted releases are bounded and inherit
        # the issue location; legacy releases keep their old rules.
        return_condition = _resolve_condition(
            payload.condition,
            txn_type,
            Decimal(str(payload.quantity)),
        )
        if payload.original_transaction_id is not None:
            original = db.get(InventoryTransaction, payload.original_transaction_id)
            if (
                original is None
                or original.ticket_id != ticket.id
                or original.material_id != material.id
                or original.transaction_type
                not in {InventoryTxnType.USED, InventoryTxnType.REPLACED}
                or original.status == InventoryTxnStatus.REJECTED
            ):
                raise validation_error(
                    "The original issue is not valid for this return.",
                    fields=[
                        {
                            "field": "original_transaction_id",
                            "message": (
                                "Choose a non-rejected used or replaced movement "
                                "for this ticket and material."
                            ),
                        }
                    ],
                )
            returned_original_id = original.id
            returned_release_id = original.parts_release_id
        if payload.parts_release_id is not None:
            release = db.get(PartsRelease, payload.parts_release_id)
            if (
                release is None
                or release.ticket_id != ticket.id
                or release.material_id != material.id
                or release.status != "approved"
            ):
                raise validation_error(
                    "The parts release does not cover this return.",
                    fields=[
                        {
                            "field": "parts_release_id",
                            "message": (
                                "Choose an approved parts release for this ticket "
                                "and material."
                            ),
                        }
                    ],
                )
            if (
                returned_release_id is not None
                and returned_release_id != release.id
            ):
                raise validation_error(
                    "The parts release does not match the original transaction.",
                    fields=[
                        {
                            "field": "parts_release_id",
                            "message": (
                                "Use the release linked to the original issue or "
                                "omit it."
                            ),
                        }
                    ],
                )
            returned_release_id = release.id
        if returned_release_id is not None:
            returned_release = db.get(PartsRelease, returned_release_id)
        if (
            returned_release is not None
            and returned_release.stock_posted_at is not None
        ):
            if returned_release.status != "approved" or release_is_reversed(
                db, release_id=returned_release.id
            ):
                raise validation_error(
                    "The parts release for this return has been reversed.",
                    fields=[
                        {
                            "field": "parts_release_id",
                            "message": (
                                "Reversed releases cannot receive returns."
                            ),
                        }
                    ],
                )
            issue_rows = release_issue_rows(
                db, release_id=returned_release.id
            )
            cleaned_return_serial = _clean(payload.part_serial)
            if cleaned_return_serial is not None:
                return_issue_row = next(
                    (
                        issue
                        for issue in issue_rows
                        if issue.part_serial == cleaned_return_serial
                    ),
                    issue_rows[0] if issue_rows else None,
                )
            else:
                return_issue_row = issue_rows[0] if issue_rows else None
            totals = release_movement_totals(
                db, release_id=returned_release.id
            )
            requested_return = Decimal(str(payload.quantity))
            if (
                totals.returned_total + requested_return
                > returned_release.quantity
            ):
                raise conflict(
                    "RETURN_EXCEEDS_RELEASE",
                    (
                        f"Only {returned_release.quantity - totals.returned_total} "
                        f"of release quantity {returned_release.quantity} remains "
                        "returnable."
                    ),
                    allowed_actions=["reduce_quantity", "view_ticket"],
                )
            if return_condition == "used":
                if totals.returned_used + requested_return > totals.consumed:
                    raise conflict(
                        "RETURN_EXCEEDS_CONSUMPTION",
                        (
                            "A used return cannot exceed the quantity consumed "
                            "against this release."
                        ),
                        allowed_actions=["reduce_quantity", "view_ticket"],
                    )
            elif (
                totals.consumed
                + totals.returned_unused
                + requested_return
                > returned_release.quantity
            ):
                raise conflict(
                    "RETURN_EXCEEDS_RELEASE",
                    (
                        "The unused return exceeds the quantity not yet "
                        "consumed on this release."
                    ),
                    allowed_actions=["reduce_quantity", "view_ticket"],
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
    if return_issue_row is not None:
        explicit_location = payload.location_id is not None or _clean(
            payload.stock_location
        ) is not None
        resolved_location_id = (
            movement_location.id if movement_location is not None else None
        )
        if (
            explicit_location
            and resolved_location_id != return_issue_row.location_id
        ):
            field_name = (
                "location_id"
                if payload.location_id is not None
                else "stock_location"
            )
            raise validation_error(
                "Return the material to the location it was issued from.",
                fields=[
                    {
                        "field": field_name,
                        "message": (
                            "Use the issue location for a linked return."
                        ),
                    }
                ],
            )
        movement_location = (
            db.get(StockLocation, return_issue_row.location_id)
            if return_issue_row.location_id is not None
            else None
        )

    # US-004: serials. Serialised parts require a serial for every movement
    # except a bulk adjustment. A *used* serial is unique within the centre;
    # returned/replaced rows are exempt so a failed part can be replaced and
    # re-stocked.
    part_serial = _clean(payload.part_serial)
    if (
        material.serialised
        and txn_type is not InventoryTxnType.ADJUSTMENT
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
    if part_serial is not None and txn_type is InventoryTxnType.USED:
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
        txn_type is InventoryTxnType.ADJUSTMENT
        and payload.direction == "decrease"
    ):
        signed_quantity = -signed_quantity
    condition = _resolve_condition(payload.condition, txn_type, signed_quantity)
    stock_prepaid = bool(
        txn_type in {InventoryTxnType.USED, InventoryTxnType.REPLACED}
        and covering_release is not None
        and covering_release.stock_posted_at is not None
    )

    row = InventoryTransaction(
        material_id=material.id,
        ticket_id=ticket.id,
        centre_id=ticket.centre_id,
        transaction_type=txn_type,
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
        # Slice C / MW-02 linkage: billable consumption draws on the covering
        # parts release; returned movements may reference an original issue
        # transaction/release without consuming a new charge.
        parts_release_id=(
            covering_release.id
            if covering_release is not None
            else returned_release_id
        ),
        original_transaction_id=returned_original_id,
        stock_prepaid=stock_prepaid,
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
    balance_location_id = _resolved_location_id(row, material)
    balance_before = _get_balance(db, material.id, balance_location_id)
    on_hand_before = (
        Decimal(balance_before.on_hand or 0)
        if balance_before is not None
        else _on_hand(db, material, _effective_location(row, material))
    )
    row.override_required = (
        False if stock_prepaid else (on_hand_before + _signed(row)) < 0
    )
    _apply_balance_delta(
        db,
        material_id=material.id,
        location_id=balance_location_id,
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
    _notify_proposal_created(
        db,
        row,
        material=material,
        ticket=ticket,
        location_label=_effective_location(row, material),
        actor=actor,
        request_id=request_id,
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
    db.commit()
    db.refresh(row)
    return row


def attach_ticket_material_evidence(
    db: Session,
    ticket: Ticket,
    row: InventoryTransaction,
    *,
    evidence_attachment_id: uuid.UUID,
    actor: User,
    request_id: str | None = None,
) -> InventoryTransaction:
    """Attach or replace evidence on an existing ticket material movement.

    Recovery path when a movement (for example a REPLACED part) was saved or
    approved without a material slip / replacement photo. The completion gate
    reads ``evidence_attachment_id`` from the movement row, so linking an
    uploaded ticket attachment here unblocks completion once all other gates
    pass. Allowed only while the ticket is open and the movement is not
    rejected.
    """
    if row.ticket_id != ticket.id:
        raise not_found("Inventory transaction")
    if ticket.status not in MATERIAL_TICKET_STATUSES:
        raise conflict(
            "INVALID_TICKET_TRANSITION",
            f"Evidence cannot be attached while the ticket is {ticket.status.value}.",
            allowed_actions=["view_ticket"],
        )
    locked = db.scalar(
        select(InventoryTransaction)
        .where(InventoryTransaction.id == row.id)
        .with_for_update()
    )
    if locked is not None:
        row = locked
    if row.status == InventoryTxnStatus.REJECTED:
        raise conflict(
            "INVALID_TICKET_TRANSITION",
            "Evidence cannot be attached to a rejected movement.",
            allowed_actions=["view_ticket"],
        )
    attachment = db.get(Attachment, evidence_attachment_id)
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
    before = (
        str(row.evidence_attachment_id)
        if row.evidence_attachment_id is not None
        else None
    )
    if row.evidence_attachment_id == attachment.id:
        return row
    row.evidence_attachment_id = attachment.id
    db.flush()
    material = db.get(Material, row.material_id)
    db.add(
        TicketEvent(
            ticket_id=ticket.id,
            event_type="ticket.material_evidence",
            to_status=ticket.status.value,
            actor_user_id=actor.id,
            payload={
                "transaction_id": str(row.id),
                "material_code": material.code if material is not None else None,
                "transaction_type": row.transaction_type.value,
                "evidence_attachment_id": str(attachment.id),
            },
        )
    )
    audit.record(
        db,
        entity="inventory_transaction",
        entity_id=row.id,
        action="inventory.evidence_attached",
        actor_user_id=actor.id,
        before={"evidence_attachment_id": before},
        after={"evidence_attachment_id": str(attachment.id)},
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def _receipt_key_part(value: str | None) -> str:
    return " ".join((value or "").split()).strip().casefold()


def _receipt_duplicate_key(
    *,
    supplier_name: str | None,
    grn_reference: str | None,
    invoice_reference: str | None,
    part_serial: str | None,
    grn_line_no: str | None,
) -> tuple[str, str, str, str, str]:
    grn = _receipt_key_part(grn_reference)
    invoice = _receipt_key_part(invoice_reference)
    return (
        _receipt_key_part(supplier_name),
        f"grn:{grn}" if grn else f"invoice:{invoice}",
        _receipt_key_part(part_serial),
        _receipt_key_part(grn_line_no),
        "",
    )


def _find_duplicate_receipt(
    db: Session,
    *,
    material_id: uuid.UUID,
    supplier_name: str,
    grn_reference: str | None,
    invoice_reference: str | None,
    part_serial: str | None,
    grn_line_no: str | None,
) -> InventoryTransaction | None:
    key = _receipt_duplicate_key(
        supplier_name=supplier_name,
        grn_reference=grn_reference,
        invoice_reference=invoice_reference,
        part_serial=part_serial,
        grn_line_no=grn_line_no,
    )
    existing_rows = db.scalars(
        select(InventoryTransaction)
        .where(
            InventoryTransaction.material_id == material_id,
            InventoryTransaction.transaction_type == InventoryTxnType.RECEIVED,
            InventoryTransaction.status != InventoryTxnStatus.REJECTED,
        )
        .order_by(InventoryTransaction.created_at.asc())
    ).all()
    for row in existing_rows:
        if (
            _receipt_duplicate_key(
                supplier_name=row.supplier_name,
                grn_reference=row.grn_reference,
                invoice_reference=row.invoice_reference,
                part_serial=row.part_serial,
                grn_line_no=row.grn_line_no,
            )
            == key
        ):
            return row
    return None


def create_supplier_receipt(
    db: Session,
    payload: SupplierReceiptCreate,
    *,
    actor: User,
    request_id: str | None = None,
    commit: bool = True,
) -> InventoryTransaction:
    """MW-18 / DEC-01: direct-post supplier receipt / GRN (received type).

    Received stock is new-condition only and never needs a customer release.
    Duplicate references for the same material/serial/line are blocked with
    RECEIPT_DUPLICATE under the material row lock (in addition to route
    idempotency, which replays the original result for the same key).
    """

    supplier = _clean(payload.supplier_name)
    if supplier is None:
        raise validation_error(
            "Supplier name is required.",
            fields=[
                {"field": "supplier_name", "message": "Enter the supplier name."}
            ],
        )
    grn = _clean(payload.grn_reference)
    invoice_ref = _clean(payload.invoice_reference)
    if grn is None and invoice_ref is None:
        raise validation_error(
            "A GRN reference or invoice reference is required.",
            fields=[
                {
                    "field": "grn_reference",
                    "message": "Enter a GRN reference or an invoice reference.",
                }
            ],
        )
    grn_line_no = _clean(payload.grn_line_no)
    reason = _clean(payload.reason)
    part_serial = _clean(payload.part_serial)
    condition = payload.condition
    if condition != "new":
        raise validation_error(
            "Supplier receipts are new stock only.",
            fields=[
                {
                    "field": "condition",
                    "message": "Use new; record used stock via an adjustment.",
                }
            ],
        )
    quantity = Decimal(str(payload.quantity))
    if quantity <= 0:
        raise validation_error(
            "Quantity must be greater than zero.",
            fields=[
                {"field": "quantity", "message": "Enter a quantity greater than 0."}
            ],
        )

    material = db.scalar(
        select(Material).where(Material.id == payload.material_id).with_for_update()
    )
    if material is None:
        raise not_found("Material")
    if not material.active:
        raise validation_error(
            "The material is not active.",
            fields=[
                {
                    "field": "material_id",
                    "message": "Choose an active material from the master.",
                }
            ],
        )
    if material.serialised and quantity != Decimal("1"):
        raise validation_error(
            "Serialised parts must be received with quantity 1.",
            fields=[
                {
                    "field": "quantity",
                    "message": (
                        "Serialised parts must be received one per line "
                        "with quantity 1."
                    ),
                }
            ],
        )
    location = _active_stock_location(db, payload.location_id)
    if material.serialised and part_serial is None:
        raise validation_error(
            "A serial number is required for this part.",
            fields=[
                {
                    "field": "part_serial",
                    "message": "Scan or enter the part serial.",
                }
            ],
        )

    duplicate = _find_duplicate_receipt(
        db,
        material_id=material.id,
        supplier_name=supplier,
        grn_reference=grn,
        invoice_reference=invoice_ref,
        part_serial=part_serial,
        grn_line_no=grn_line_no,
    )
    if duplicate is not None:
        raise AppError(
            409,
            "RECEIPT_DUPLICATE",
            (
                f"A supplier receipt with this reference already exists for "
                f"{material.code} (receipt {duplicate.id})."
            ),
            title="Duplicate receipt",
            fields=[
                {
                    "field": "existing_receipt_id",
                    "message": str(duplicate.id),
                }
            ],
            allowed_actions=["view_existing_receipt"],
        )
    if part_serial is not None:
        serial_duplicate = db.scalar(
            select(InventoryTransaction.id)
            .where(
                InventoryTransaction.part_serial == part_serial,
                InventoryTransaction.transaction_type == InventoryTxnType.RECEIVED,
                InventoryTransaction.status != InventoryTxnStatus.REJECTED,
            )
            .limit(1)
        )
        if serial_duplicate is not None:
            raise conflict(
                "SERIAL_ALREADY_RECEIVED",
                f"Serial {part_serial} has already been received.",
                fields=[
                    {
                        "field": "existing_receipt_id",
                        "message": str(serial_duplicate),
                    }
                ],
                allowed_actions=["view_existing_receipt", "use_another_serial"],
            )

    visibility = pricing_visibility(db, actor)
    if payload.received_cost_price_minor is not None:
        cost_snapshot = payload.received_cost_price_minor
    elif visibility.cost_visible:
        cost_snapshot = material.cost_price_minor
    else:
        cost_snapshot = None

    state = stock_state_at_location(db, material, location, for_update=True)
    now = datetime.now(timezone.utc)
    row = InventoryTransaction(
        material_id=material.id,
        ticket_id=None,
        centre_id=None,
        transaction_type=InventoryTxnType.RECEIVED,
        condition="new",
        quantity=quantity,
        unit=material.unit,
        reason=reason,
        part_serial=part_serial,
        evidence_attachment_id=None,
        status=InventoryTxnStatus.APPROVED,
        submitted_by=actor.id,
        approved_by=actor.id,
        approved_at=now,
        location_id=location.id,
        received_cost_price_minor=cost_snapshot,
        supplier_name=supplier,
        grn_reference=grn,
        invoice_reference=invoice_ref,
        invoice_date=payload.invoice_date,
        grn_line_no=grn_line_no,
    )
    db.add(row)
    db.flush()
    _apply_balance_delta(
        db,
        material_id=material.id,
        location_id=location.id,
        approved=quantity,
        condition="new",
        occurred_at=now,
    )
    after_state = {
        "on_hand": state["on_hand"] + quantity,
        "proposed": state["proposed"],
        "held": state["held"],
    }
    after_state["available"] = max(
        ZERO,
        after_state["on_hand"] - after_state["proposed"] - after_state["held"],
    )
    audit.record(
        db,
        entity="inventory_transaction",
        entity_id=row.id,
        action="inventory.received",
        actor_user_id=actor.id,
        before={key: float(value) for key, value in state.items()},
        after={
            **serialize_transaction(db, row, include_cost=True),
            "balance_after": {
                key: float(value) for key, value in after_state.items()
            },
        },
        request_id=request_id,
    )
    if commit:
        db.commit()
        db.refresh(row)
    else:
        db.flush()
    return row


def list_ticket_materials(
    db: Session,
    ticket_id: uuid.UUID,
    *,
    include_cost: bool = False,
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(InventoryTransaction)
        .where(InventoryTransaction.ticket_id == ticket_id)
        .order_by(InventoryTransaction.created_at.desc(), InventoryTransaction.id.desc())
    ).all()
    return [
        serialize_transaction(db, row, include_cost=include_cost) for row in rows
    ]


TRANSFER_STATUSES = {"dispatched", "received", "cancelled"}


def _transfer_code() -> str:
    now = datetime.now(timezone.utc)
    return f"TRF-{now.year}-{uuid.uuid4().hex[:8].upper()}"


def _transfer_location(
    db: Session, location_id: uuid.UUID, *, field: str
) -> StockLocation:
    location = db.get(StockLocation, location_id)
    if location is None:
        raise validation_error(
            "The stock location does not exist.",
            fields=[
                {
                    "field": field,
                    "message": "Choose a location from the master.",
                }
            ],
        )
    if not location.active:
        raise AppError(
            422,
            "LOCATION_INACTIVE",
            f"The stock location {location.code} is inactive.",
            title="Location inactive",
            fields=[
                {
                    "field": field,
                    "message": "Choose an active stock location.",
                }
            ],
            allowed_actions=["activate_location", "choose_another_location"],
        )
    return location


def _serial_state_at_location(
    db: Session,
    material: Material,
    serial: str,
    location_id: uuid.UUID,
) -> Decimal:
    rows = db.scalars(
        select(InventoryTransaction).where(
            InventoryTransaction.material_id == material.id,
            InventoryTransaction.part_serial == serial,
            InventoryTransaction.status == InventoryTxnStatus.APPROVED,
        )
    ).all()
    total = ZERO
    for row in rows:
        if _resolved_location_id(row, material) == location_id:
            total += _signed(row)
    return total


def _serial_in_transit(
    db: Session, material_id: uuid.UUID, serial: str
) -> bool:
    lines = db.scalars(
        select(StockTransferLine)
        .join(StockTransfer, StockTransfer.id == StockTransferLine.transfer_id)
        .where(
            StockTransfer.status == "dispatched",
            StockTransferLine.material_id == material_id,
            StockTransferLine.in_transit_quantity > 0,
        )
    ).all()
    for line in lines:
        if serial in list(line.part_serials or []):
            return True
    return False


def serialize_transfer(db: Session, transfer: StockTransfer) -> dict[str, Any]:
    source = db.get(StockLocation, transfer.source_location_id)
    destination = db.get(StockLocation, transfer.destination_location_id)
    names: dict[uuid.UUID, str] = {}
    for user_id in (
        transfer.created_by,
        transfer.dispatched_by,
        transfer.received_by,
        transfer.cancelled_by,
    ):
        if user_id is not None and user_id not in names:
            user = db.get(User, user_id)
            names[user_id] = user.name if user is not None else ""
    line_rows = db.scalars(
        select(StockTransferLine)
        .where(StockTransferLine.transfer_id == transfer.id)
        .order_by(StockTransferLine.line_no, StockTransferLine.id)
    ).all()
    line_ids = [line.id for line in line_rows]
    txns_by_line: dict[uuid.UUID, list[InventoryTransaction]] = {}
    if line_ids:
        line_txns = db.scalars(
            select(InventoryTransaction)
            .where(InventoryTransaction.transfer_line_id.in_(line_ids))
            .order_by(
                InventoryTransaction.created_at.asc(),
                InventoryTransaction.id.asc(),
            )
        ).all()
        for txn in line_txns:
            if txn.transfer_line_id is not None:
                txns_by_line.setdefault(txn.transfer_line_id, []).append(txn)
    lines = []
    for line in line_rows:
        material = db.get(Material, line.material_id)
        txns = txns_by_line.get(line.id, [])
        # IU-022: preserve every serial ledger transaction for the line rather
        # than exposing only the first out/in id.
        out_transactions = [
            {
                "transaction_id": txn.id,
                "part_serial": txn.part_serial,
            }
            for txn in txns
            if txn.transaction_type == InventoryTxnType.TRANSFER_OUT
        ]
        in_transactions = [
            {
                "transaction_id": txn.id,
                "part_serial": txn.part_serial,
            }
            for txn in txns
            if txn.transaction_type == InventoryTxnType.TRANSFER_IN
        ]
        lines.append(
            {
                "id": line.id,
                "line_no": line.line_no,
                "material_id": line.material_id,
                "material_code": material.code if material is not None else None,
                "material_name": material.name if material is not None else None,
                "quantity": float(line.quantity),
                "unit": line.unit,
                "condition": line.condition,
                "part_serials": list(line.part_serials or []),
                "in_transit_quantity": float(line.in_transit_quantity or 0),
                "out_transaction_id": line.out_transaction_id,
                "in_transaction_id": line.in_transaction_id,
                "out_transactions": out_transactions,
                "in_transactions": in_transactions,
            }
        )
    return {
        "id": transfer.id,
        "transfer_group_id": transfer.id,
        "code": transfer.code,
        "status": transfer.status,
        "source_location_id": transfer.source_location_id,
        "source_location_code": source.code if source is not None else None,
        "source_location_name": source.name if source is not None else None,
        "source_location_kind": source.kind if source is not None else None,
        "destination_location_id": transfer.destination_location_id,
        "destination_location_code": (
            destination.code if destination is not None else None
        ),
        "destination_location_name": (
            destination.name if destination is not None else None
        ),
        "destination_location_kind": (
            destination.kind if destination is not None else None
        ),
        "reason": transfer.reason,
        "cancel_reason": transfer.cancel_reason,
        "created_by": transfer.created_by,
        "created_by_name": names.get(transfer.created_by),
        "created_at": transfer.created_at,
        "dispatched_by": transfer.dispatched_by,
        "dispatched_by_name": names.get(transfer.dispatched_by),
        "dispatched_at": transfer.dispatched_at,
        "received_by": transfer.received_by,
        "received_by_name": (
            names.get(transfer.received_by)
            if transfer.received_by is not None
            else None
        ),
        "received_at": transfer.received_at,
        "cancelled_by": transfer.cancelled_by,
        "cancelled_by_name": (
            names.get(transfer.cancelled_by)
            if transfer.cancelled_by is not None
            else None
        ),
        "cancelled_at": transfer.cancelled_at,
        "lines": lines,
    }


def get_transfer(db: Session, transfer_id: uuid.UUID) -> StockTransfer:
    row = db.get(StockTransfer, transfer_id)
    if row is None:
        raise not_found("Stock transfer")
    return row


def _transfer_material_map(
    db: Session, lines: list[Any]
) -> dict[uuid.UUID, Material]:
    material_ids = sorted({line.material_id for line in lines}, key=str)
    loaded = db.scalars(
        select(Material)
        .where(Material.id.in_(material_ids))
        .order_by(Material.id)
        .with_for_update()
    ).all()
    return {material.id: material for material in loaded}


def create_stock_transfer(
    db: Session,
    payload: StockTransferCreate,
    *,
    actor: User,
    request_id: str | None = None,
    commit: bool = True,
) -> StockTransfer:
    """MW-19/DEC-01: create and dispatch a transfer (paired transfer_out)."""

    reason = (payload.reason or "").strip()
    if len(reason) < 10 or len(reason) > 500:
        raise validation_error(
            "A stock transfer needs a reason of 10–500 characters.",
            fields=[
                {
                    "field": "reason",
                    "message": "Add a reason of 10–500 characters.",
                }
            ],
        )
    source = _transfer_location(
        db, payload.source_location_id, field="source_location_id"
    )
    destination = _transfer_location(
        db, payload.destination_location_id, field="destination_location_id"
    )
    if source.id == destination.id:
        raise validation_error(
            "Source and destination must be different locations.",
            fields=[
                {
                    "field": "destination_location_id",
                    "message": "Choose a destination different from the source.",
                }
            ],
        )
    if not payload.lines:
        raise validation_error(
            "Add at least one material line.",
            fields=[{"field": "lines", "message": "Add a material line."}],
        )

    material_map = _transfer_material_map(db, payload.lines)
    seen_lines: set[tuple[uuid.UUID, str]] = set()
    seen_serials: set[str] = set()
    normalized_lines: list[dict[str, Any]] = []
    requested_by_material: dict[uuid.UUID, Decimal] = {}
    requested_by_condition: dict[tuple[uuid.UUID, str], Decimal] = {}

    for index, line in enumerate(payload.lines):
        material = material_map.get(line.material_id)
        if material is None:
            raise validation_error(
                "A material line is invalid.",
                fields=[
                    {
                        "field": f"lines[{index}].material_id",
                        "message": "Choose a material from the master.",
                    }
                ],
            )
        if not material.active:
            raise validation_error(
                f"{material.code} is inactive.",
                fields=[
                    {
                        "field": f"lines[{index}].material_id",
                        "message": "Choose an active material from the master.",
                    }
                ],
            )
        condition = line.condition
        if condition not in ("new", "used"):
            raise validation_error(
                "Unknown stock condition.",
                fields=[
                    {
                        "field": f"lines[{index}].condition",
                        "message": "Use new or used.",
                    }
                ],
            )
        key = (material.id, condition)
        if key in seen_lines:
            raise validation_error(
                "Duplicate material and condition lines are not allowed.",
                fields=[
                    {
                        "field": f"lines[{index}].material_id",
                        "message": (
                            "Merge duplicate lines for the same material and "
                            "condition."
                        ),
                    }
                ],
            )
        seen_lines.add(key)
        quantity = Decimal(str(line.quantity))
        if quantity <= 0:
            raise validation_error(
                "Quantity must be greater than zero.",
                fields=[
                    {
                        "field": f"lines[{index}].quantity",
                        "message": "Enter a quantity greater than 0.",
                    }
                ],
            )
        serials = [serial.strip() for serial in line.part_serials]
        if material.serialised:
            if (
                quantity != quantity.to_integral_value()
                or len(serials) != int(quantity)
            ):
                expected = (
                    str(int(quantity))
                    if quantity == quantity.to_integral_value()
                    else "whole-number"
                )
                raise validation_error(
                    (
                        f"Provide exactly one serial per unit for "
                        f"{material.code}."
                    ),
                    fields=[
                        {
                            "field": f"lines[{index}].part_serials",
                            "message": (
                                f"Provide {expected} serial number(s) for a "
                                f"quantity of {float(quantity):g}."
                            ),
                        }
                    ],
                )
            for serial in serials:
                serial_key = serial.casefold()
                if serial_key in seen_serials:
                    raise validation_error(
                        "Duplicate serial numbers in this transfer are not allowed.",
                        fields=[
                            {
                                "field": f"lines[{index}].part_serials",
                                "message": f"Serial {serial} appears twice.",
                            }
                        ],
                    )
                seen_serials.add(serial_key)
        elif serials:
            raise validation_error(
                "Only serialised materials accept serial numbers.",
                fields=[
                    {
                        "field": f"lines[{index}].part_serials",
                        "message": "Remove the serials for this non-serialised material.",
                    }
                ],
            )
        requested_by_material[material.id] = (
            requested_by_material.get(material.id, ZERO) + quantity
        )
        requested_by_condition[(material.id, condition)] = (
            requested_by_condition.get((material.id, condition), ZERO) + quantity
        )
        normalized_lines.append(
            {
                "material": material,
                "quantity": quantity,
                "condition": condition,
                "serials": serials,
            }
        )

    # Available = on_hand - proposed - held at source, under the material +
    # balance row locks (concurrent dispatches serialize on the material row).
    for material_id in sorted(requested_by_material, key=str):
        material = material_map[material_id]
        state = stock_state_at_location(
            db, material, source, for_update=True, include_conditions=True
        )
        requested = requested_by_material[material_id]
        if requested > state["available"]:
            raise conflict(
                "TRANSFER_SOURCE_INSUFFICIENT",
                (
                    f"Only {float(state['available']):g} {material.unit} of "
                    f"{material.code} is available at {source.code}. Reduce "
                    "the transfer quantity or record opening stock."
                ),
                allowed_actions=[
                    "reduce_quantity",
                    "record_opening_stock",
                    "adjust_stock",
                ],
            )
        # IU-040: the total-available check above ignores condition buckets,
        # so a line could overdraw one bucket and drive it negative (e.g.
        # 30 used dispatched from 50 new + 2 used). Validate every requested
        # condition against that bucket under the same locks.
        for bucket_condition in ("new", "used"):
            condition_requested = requested_by_condition.get(
                (material_id, bucket_condition), ZERO
            )
            if condition_requested <= ZERO:
                continue
            bucket_available = state[
                "new_quantity" if bucket_condition == "new" else "used_quantity"
            ]
            if condition_requested > bucket_available:
                raise conflict(
                    "TRANSFER_SOURCE_INSUFFICIENT",
                    (
                        f"Only {float(bucket_available):g} {material.unit} of "
                        f"{material.code} in {bucket_condition} condition is "
                        f"available at {source.code}. Reduce the transfer "
                        "quantity or record stock for that condition."
                    ),
                    allowed_actions=[
                        "reduce_quantity",
                        "record_opening_stock",
                        "adjust_stock",
                    ],
                )

    for line in normalized_lines:
        material = line["material"]
        if not material.serialised:
            continue
        for serial in line["serials"]:
            if _serial_in_transit(db, material.id, serial):
                raise conflict(
                    "SERIAL_IN_TRANSIT",
                    f"Serial {serial} is already in transit on another transfer.",
                    allowed_actions=["view_transfers", "use_another_serial"],
                )
            if _serial_state_at_location(db, material, serial, source.id) <= 0:
                raise conflict(
                    "SERIAL_NOT_AT_SOURCE",
                    (
                        f"Serial {serial} of {material.code} is not available "
                        f"at {source.code}."
                    ),
                    allowed_actions=["scan_another_serial", "view_location_stock"],
                )

    now = datetime.now(timezone.utc)
    transfer = StockTransfer(
        code=_transfer_code(),
        source_location_id=source.id,
        destination_location_id=destination.id,
        status="dispatched",
        reason=reason,
        created_by=actor.id,
        dispatched_by=actor.id,
        dispatched_at=now,
    )
    db.add(transfer)
    db.flush()

    for index, line in enumerate(normalized_lines, start=1):
        material = line["material"]
        quantity: Decimal = line["quantity"]
        condition: str = line["condition"]
        serials: list[str] = line["serials"]
        line_row = StockTransferLine(
            transfer_id=transfer.id,
            line_no=index,
            material_id=material.id,
            quantity=quantity,
            unit=material.unit,
            condition=condition,
            part_serials=serials,
            in_transit_quantity=quantity,
        )
        db.add(line_row)
        db.flush()
        out_rows: list[InventoryTransaction] = []
        if material.serialised:
            for serial in serials:
                out_row = InventoryTransaction(
                    material_id=material.id,
                    ticket_id=None,
                    centre_id=None,
                    transaction_type=InventoryTxnType.TRANSFER_OUT,
                    condition=condition,
                    quantity=Decimal("-1"),
                    unit=material.unit,
                    reason=reason,
                    part_serial=serial,
                    status=InventoryTxnStatus.APPROVED,
                    submitted_by=actor.id,
                    approved_by=actor.id,
                    approved_at=now,
                    location_id=source.id,
                    transfer_group_id=transfer.id,
                    transfer_line_id=line_row.id,
                )
                db.add(out_row)
                out_rows.append(out_row)
        else:
            out_row = InventoryTransaction(
                material_id=material.id,
                ticket_id=None,
                centre_id=None,
                transaction_type=InventoryTxnType.TRANSFER_OUT,
                condition=condition,
                quantity=-quantity,
                unit=material.unit,
                reason=reason,
                part_serial=None,
                status=InventoryTxnStatus.APPROVED,
                submitted_by=actor.id,
                approved_by=actor.id,
                approved_at=now,
                location_id=source.id,
                transfer_group_id=transfer.id,
                transfer_line_id=line_row.id,
            )
            db.add(out_row)
            out_rows.append(out_row)
        db.flush()
        line_row.out_transaction_id = out_rows[0].id
        _apply_balance_delta(
            db,
            material_id=material.id,
            location_id=source.id,
            approved=-quantity,
            condition=condition,
            occurred_at=now,
            signed_condition=True,
        )
    audit.record(
        db,
        entity="stock_transfer",
        entity_id=transfer.id,
        action="transfer.dispatched",
        actor_user_id=actor.id,
        after=serialize_transfer(db, transfer),
        request_id=request_id,
    )
    if commit:
        db.commit()
        db.refresh(transfer)
    else:
        db.flush()
    return transfer


def list_transfers(
    db: Session,
    *,
    status: str | None = None,
    source_location_id: uuid.UUID | None = None,
    destination_location_id: uuid.UUID | None = None,
    material_id: uuid.UUID | None = None,
    limit: int = 50,
    cursor: str | None = None,
) -> tuple[list[dict[str, Any]], str | None]:
    if status and status not in TRANSFER_STATUSES:
        raise validation_error(
            "Unknown transfer status.",
            fields=[
                {
                    "field": "status",
                    "message": "Use dispatched, received or cancelled.",
                }
            ],
        )
    # IU-087: the cancelled view is ordered by cancellation time so a recently
    # cancelled old transfer is not buried under newer creations. Other status
    # views keep created_at ordering. The cursor uses the active sort key and
    # the row id tie-breaker so pages stay stable.
    sort_column = (
        StockTransfer.cancelled_at
        if status == "cancelled"
        else StockTransfer.created_at
    )
    stmt = select(StockTransfer).order_by(
        sort_column.desc(), StockTransfer.id.desc()
    )
    if status:
        stmt = stmt.where(StockTransfer.status == status)
    if source_location_id is not None:
        stmt = stmt.where(StockTransfer.source_location_id == source_location_id)
    if destination_location_id is not None:
        stmt = stmt.where(
            StockTransfer.destination_location_id == destination_location_id
        )
    if material_id is not None:
        stmt = stmt.where(
            StockTransfer.id.in_(
                select(StockTransferLine.transfer_id).where(
                    StockTransferLine.material_id == material_id
                )
            )
        )
    if cursor:
        cursor_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                sort_column < cursor_at,
                and_(
                    sort_column == cursor_at,
                    StockTransfer.id < row_id,
                ),
            )
        )
    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = None
    if has_more and page:
        last = page[-1]
        next_at = getattr(last, sort_column.key, None) or last.created_at
        next_cursor = encode_cursor(next_at, last.id)
    return [serialize_transfer(db, row) for row in page], next_cursor


def receive_stock_transfer(
    db: Session,
    transfer_id: uuid.UUID,
    *,
    actor: User,
    request_id: str | None = None,
    commit: bool = True,
) -> StockTransfer:
    """MW-19: receive all transfer lines at the destination (paired transfer_in)."""

    transfer = db.scalar(
        select(StockTransfer)
        .where(StockTransfer.id == transfer_id)
        .with_for_update()
    )
    if transfer is None:
        raise not_found("Stock transfer")
    if transfer.status == "received":
        raise conflict(
            "TRANSFER_ALREADY_RECEIVED",
            "This transfer has already been received.",
            allowed_actions=["view_transfer"],
        )
    if transfer.status == "cancelled":
        raise conflict(
            "TRANSFER_ALREADY_CANCELLED",
            "This transfer was cancelled and cannot be received.",
            allowed_actions=["view_transfer"],
        )
    if transfer.status != "dispatched":
        raise conflict(
            "TRANSFER_NOT_DISPATCHED",
            f"This transfer is {transfer.status} and cannot be received.",
            allowed_actions=["view_transfer"],
        )
    destination = db.get(StockLocation, transfer.destination_location_id)
    if destination is None or not destination.active:
        raise AppError(
            422,
            "LOCATION_INACTIVE",
            (
                "The destination location is inactive; cancel the transfer "
                "or reactivate the location before receiving."
            ),
            title="Location inactive",
            allowed_actions=["activate_location", "cancel_transfer"],
        )
    lines = db.scalars(
        select(StockTransferLine)
        .where(StockTransferLine.transfer_id == transfer.id)
        .order_by(StockTransferLine.line_no)
    ).all()
    if not lines:
        raise conflict(
            "TRANSFER_EMPTY",
            "This transfer has no lines to receive.",
            allowed_actions=["view_transfer"],
        )
    material_map = _transfer_material_map(db, lines)
    now = datetime.now(timezone.utc)
    for line in lines:
        material = material_map.get(line.material_id)
        if material is None:
            raise not_found("Material")
        quantity = Decimal(line.quantity)
        serials = list(line.part_serials or [])
        in_rows: list[InventoryTransaction] = []
        if serials:
            for serial in serials:
                in_row = InventoryTransaction(
                    material_id=material.id,
                    ticket_id=None,
                    centre_id=None,
                    transaction_type=InventoryTxnType.TRANSFER_IN,
                    condition=line.condition,
                    quantity=Decimal("1"),
                    unit=line.unit,
                    reason=transfer.reason,
                    part_serial=serial,
                    status=InventoryTxnStatus.APPROVED,
                    submitted_by=actor.id,
                    approved_by=actor.id,
                    approved_at=now,
                    location_id=destination.id,
                    transfer_group_id=transfer.id,
                    transfer_line_id=line.id,
                )
                db.add(in_row)
                in_rows.append(in_row)
        else:
            in_row = InventoryTransaction(
                material_id=material.id,
                ticket_id=None,
                centre_id=None,
                transaction_type=InventoryTxnType.TRANSFER_IN,
                condition=line.condition,
                quantity=quantity,
                unit=line.unit,
                reason=transfer.reason,
                part_serial=None,
                status=InventoryTxnStatus.APPROVED,
                submitted_by=actor.id,
                approved_by=actor.id,
                approved_at=now,
                location_id=destination.id,
                transfer_group_id=transfer.id,
                transfer_line_id=line.id,
            )
            db.add(in_row)
            in_rows.append(in_row)
        db.flush()
        line.in_transaction_id = in_rows[0].id
        line.in_transit_quantity = ZERO
        _apply_balance_delta(
            db,
            material_id=material.id,
            location_id=destination.id,
            approved=quantity,
            condition=line.condition,
            occurred_at=now,
            signed_condition=True,
        )
    transfer.status = "received"
    transfer.received_by = actor.id
    transfer.received_at = now
    db.flush()
    audit.record(
        db,
        entity="stock_transfer",
        entity_id=transfer.id,
        action="transfer.received",
        actor_user_id=actor.id,
        before={"status": "dispatched"},
        after=serialize_transfer(db, transfer),
        request_id=request_id,
    )
    if commit:
        db.commit()
        db.refresh(transfer)
    else:
        db.flush()
    return transfer


def cancel_stock_transfer(
    db: Session,
    transfer_id: uuid.UUID,
    *,
    reason: str | None,
    actor: User,
    request_id: str | None = None,
    commit: bool = True,
) -> StockTransfer:
    """MW-19: cancel a dispatched transfer before receipt (compensating in)."""

    transfer = db.scalar(
        select(StockTransfer)
        .where(StockTransfer.id == transfer_id)
        .with_for_update()
    )
    if transfer is None:
        raise not_found("Stock transfer")
    if transfer.status == "received":
        raise conflict(
            "TRANSFER_ALREADY_RECEIVED",
            (
                "A received transfer cannot be cancelled. Use an adjustment "
                "or a transfer back instead."
            ),
            allowed_actions=["view_transfer", "create_adjustment"],
        )
    if transfer.status == "cancelled":
        raise conflict(
            "TRANSFER_ALREADY_CANCELLED",
            "This transfer was already cancelled.",
            allowed_actions=["view_transfer"],
        )
    if transfer.status != "dispatched":
        raise conflict(
            "TRANSFER_NOT_DISPATCHED",
            f"This transfer is {transfer.status} and cannot be cancelled.",
            allowed_actions=["view_transfer"],
        )
    cancel_reason = (reason or "").strip()
    if not cancel_reason:
        raise validation_error(
            "A cancellation reason is required.",
            fields=[
                {
                    "field": "reason",
                    "message": "Explain why the transfer is being cancelled.",
                }
            ],
        )
    if len(cancel_reason) > 500:
        raise validation_error(
            "The cancellation reason is too long.",
            fields=[
                {
                    "field": "reason",
                    "message": "Use 500 characters or fewer.",
                }
            ],
        )
    source = db.get(StockLocation, transfer.source_location_id)
    if source is None:
        raise not_found("Stock location")
    lines = db.scalars(
        select(StockTransferLine)
        .where(StockTransferLine.transfer_id == transfer.id)
        .order_by(StockTransferLine.line_no)
    ).all()
    material_map = _transfer_material_map(db, lines)
    now = datetime.now(timezone.utc)
    for line in lines:
        material = material_map.get(line.material_id)
        if material is None:
            raise not_found("Material")
        quantity = Decimal(line.quantity)
        serials = list(line.part_serials or [])
        return_rows: list[InventoryTransaction] = []
        if serials:
            for serial in serials:
                return_row = InventoryTransaction(
                    material_id=material.id,
                    ticket_id=None,
                    centre_id=None,
                    transaction_type=InventoryTxnType.TRANSFER_IN,
                    condition=line.condition,
                    quantity=Decimal("1"),
                    unit=line.unit,
                    reason=cancel_reason,
                    part_serial=serial,
                    status=InventoryTxnStatus.APPROVED,
                    submitted_by=actor.id,
                    approved_by=actor.id,
                    approved_at=now,
                    location_id=source.id,
                    transfer_group_id=transfer.id,
                    transfer_line_id=line.id,
                )
                db.add(return_row)
                return_rows.append(return_row)
        else:
            return_row = InventoryTransaction(
                material_id=material.id,
                ticket_id=None,
                centre_id=None,
                transaction_type=InventoryTxnType.TRANSFER_IN,
                condition=line.condition,
                quantity=quantity,
                unit=line.unit,
                reason=cancel_reason,
                part_serial=None,
                status=InventoryTxnStatus.APPROVED,
                submitted_by=actor.id,
                approved_by=actor.id,
                approved_at=now,
                location_id=source.id,
                transfer_group_id=transfer.id,
                transfer_line_id=line.id,
            )
            db.add(return_row)
            return_rows.append(return_row)
        db.flush()
        line.in_transaction_id = return_rows[0].id
        line.in_transit_quantity = ZERO
        _apply_balance_delta(
            db,
            material_id=material.id,
            location_id=source.id,
            approved=quantity,
            condition=line.condition,
            occurred_at=now,
            signed_condition=True,
        )
    transfer.status = "cancelled"
    transfer.cancel_reason = cancel_reason
    transfer.cancelled_by = actor.id
    transfer.cancelled_at = now
    db.flush()
    audit.record(
        db,
        entity="stock_transfer",
        entity_id=transfer.id,
        action="transfer.cancelled",
        actor_user_id=actor.id,
        before={"status": "dispatched"},
        after={
            **serialize_transfer(db, transfer),
            "cancel_reason": cancel_reason,
        },
        request_id=request_id,
    )
    if commit:
        db.commit()
        db.refresh(transfer)
    else:
        db.flush()
    return transfer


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
    date_to_exclusive: datetime | None = None,
    supplier: str | None = None,
    reference: str | None = None,
    count_session_id: uuid.UUID | None = None,
    limit: int,
    cursor: str | None,
    include_cost: bool = False,
) -> tuple[list[dict[str, Any]], str | None, int]:
    """List inventory transactions with keyset cursor pagination.

    Returns ``(items, next_cursor, total_count)``; ``total_count`` is the
    filtered count across all pages (MDA-186 receipts list pager).
    """

    if date_to is not None and date_to_exclusive is not None:
        raise validation_error(
            "Use either date_to or date_to_exclusive, not both.",
            fields=[
                {
                    "field": "date_to_exclusive",
                    "message": "Send date_to or date_to_exclusive, not both.",
                }
            ],
        )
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
    if (
        date_from is not None
        and date_to_exclusive is not None
        and _hold_aware(date_from) > _hold_aware(date_to_exclusive)
    ):
        raise validation_error(
            "The date range is invalid.",
            fields=[
                {
                    "field": "date_from",
                    "message": "date_from must be on or before date_to_exclusive.",
                }
            ],
        )
    conditions = []
    if status:
        conditions.append(InventoryTransaction.status == status)
    if ticket_id is not None:
        conditions.append(InventoryTransaction.ticket_id == ticket_id)
    if material_id is not None:
        conditions.append(InventoryTransaction.material_id == material_id)
    if transaction_type:
        conditions.append(
            InventoryTransaction.transaction_type == transaction_type
        )
    if supplier:
        term = " ".join(supplier.split()).strip().casefold()
        if term:
            conditions.append(
                func.lower(func.coalesce(InventoryTransaction.supplier_name, "")).contains(
                    term, autoescape=True
                )
            )
    if reference:
        # MDA-186/MDA-160 + IU-053: free-text records search across supplier,
        # GRN/GRN line, invoice reference and material code (partial,
        # case-insensitive; SQL wildcards escaped by autoescape).
        ref_term = " ".join(reference.split()).strip().casefold()
        if ref_term:
            material_code_match = select(Material.id).where(
                func.lower(func.coalesce(Material.code, "")).contains(
                    ref_term, autoescape=True
                )
            )
            conditions.append(
                or_(
                    func.lower(
                        func.coalesce(InventoryTransaction.supplier_name, "")
                    ).contains(ref_term, autoescape=True),
                    func.lower(
                        func.coalesce(InventoryTransaction.grn_reference, "")
                    ).contains(ref_term, autoescape=True),
                    func.lower(
                        func.coalesce(InventoryTransaction.grn_line_no, "")
                    ).contains(ref_term, autoescape=True),
                    func.lower(
                        func.coalesce(InventoryTransaction.invoice_reference, "")
                    ).contains(ref_term, autoescape=True),
                    InventoryTransaction.material_id.in_(material_code_match),
                )
            )
    if location_id is not None:
        conditions.append(InventoryTransaction.location_id == location_id)
    if centre_id is not None:
        conditions.append(InventoryTransaction.centre_id == centre_id)
    if count_session_id is not None:
        conditions.append(
            InventoryTransaction.count_session_id == count_session_id
        )
    if date_from is not None:
        conditions.append(
            InventoryTransaction.created_at >= _hold_aware(date_from)
        )
    if date_to is not None:
        conditions.append(
            InventoryTransaction.created_at <= _hold_aware(date_to)
        )
    if date_to_exclusive is not None:
        # MDA-161: half-open end boundary so sub-second records on the To day
        # are included and the next day's midnight is excluded.
        conditions.append(
            InventoryTransaction.created_at < _hold_aware(date_to_exclusive)
        )

    count_stmt = select(func.count()).select_from(InventoryTransaction)
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total_count = int(db.scalar(count_stmt) or 0)

    stmt = select(InventoryTransaction)
    if conditions:
        stmt = stmt.where(*conditions)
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
    rows = db.scalars(
        stmt.order_by(
            InventoryTransaction.created_at.desc(),
            InventoryTransaction.id.desc(),
        ).limit(limit + 1)
    ).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id)
        if has_more and page
        else None
    )
    return (
        [serialize_transaction(db, row, include_cost=include_cost) for row in page],
        next_cursor,
        total_count,
    )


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
    signed_condition: bool = False,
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
        elif signed_condition:
            # MW-19: transfers preserve the condition bucket directionally
            # (source dispatch decreases, destination receipt/cancel return
            # increases the used bucket). Other movements keep the gross
            # used/collected flow semantics.
            balance.used_quantity = Decimal(balance.used_quantity or 0) + approved
        else:
            balance.used_quantity = Decimal(balance.used_quantity or 0) + abs(approved)
        if signed_condition:
            updated_bucket = (
                Decimal(balance.new_quantity or 0)
                if resolved == "new"
                else Decimal(balance.used_quantity or 0)
            )
            if updated_bucket < ZERO:
                # IU-040 defence in depth: a transfer must never drive its
                # condition bucket negative. The service guard rejects this
                # before any row is written; keep the projection invariant
                # here too (covers serialised lines/concurrent writers).
                raise conflict(
                    "TRANSFER_SOURCE_INSUFFICIENT",
                    "The transfer would take a stock condition below zero.",
                    allowed_actions=["reduce_quantity", "record_opening_stock"],
                )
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
            if row.transaction_type in SIGNED_CONDITION_TYPES:
                if condition == "new":
                    entry["new_quantity"] += signed
                else:
                    entry["used_quantity"] += signed
            elif condition == "new":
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
    location_id: uuid.UUID | None = None,
    commit: bool = True,
) -> int:
    """Rebuild the projection from the ledger (offline/repair path).

    Returns the number of balance rows written. Rows whose ledger totals no
    longer exist are removed. ``commit=False`` leaves the work in the caller's
    transaction (used when a material's default location moves and MW-15
    projection repair). Optional ``location_id`` limits the rebuild to that
    location's keys while leaving other locations untouched.
    """
    totals = _fold_ledger(db, material_id=material_id)
    if location_id is not None:
        totals = {
            key: entry
            for key, entry in totals.items()
            if key[1] == location_id
        }
    stmt = select(InventoryBalance)
    if material_id is not None:
        stmt = stmt.where(InventoryBalance.material_id == material_id)
    if location_id is not None:
        stmt = stmt.where(InventoryBalance.location_id == location_id)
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



# --- MW-15 / DEC-07: projection drift status + admin-only repair ----------

PROJECTION_STATUS_TTL_HOURS = 24


def _projection_scope_key(
    material_id: uuid.UUID | None, location_id: uuid.UUID | None
) -> str:
    if material_id is not None and location_id is not None:
        return f"material_location:{material_id}:{location_id}"
    if material_id is not None:
        return f"material:{material_id}"
    if location_id is not None:
        return f"location:{location_id}"
    return "global"


def _projection_drift_snapshot(
    db: Session,
    *,
    material_id: uuid.UUID | None = None,
    location_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    """Compare projection rows with from-ledger totals, grouped per pair.

    The ledger is the source of truth; this function never writes business
    data. ``location_id`` filters the resolved location key.
    """

    totals = _fold_ledger(db, material_id=material_id)
    balance_stmt = select(InventoryBalance)
    if material_id is not None:
        balance_stmt = balance_stmt.where(
            InventoryBalance.material_id == material_id
        )
    if location_id is not None:
        balance_stmt = balance_stmt.where(
            InventoryBalance.location_id == location_id
        )
    current = {
        (row.material_id, row.location_id): row
        for row in db.scalars(balance_stmt).all()
    }
    keys = set(totals) | set(current)
    if location_id is not None:
        keys = {key for key in keys if key[1] == location_id}
    material_ids = {key[0] for key in keys}
    materials = (
        {
            row.id: row
            for row in db.scalars(
                select(Material).where(Material.id.in_(tuple(material_ids)))
            ).all()
        }
        if material_ids
        else {}
    )
    location_ids = {key[1] for key in keys if key[1] is not None}
    locations = (
        {
            row.id: row
            for row in db.scalars(
                select(StockLocation).where(
                    StockLocation.id.in_(tuple(location_ids))
                )
            ).all()
        }
        if location_ids
        else {}
    )
    fields = (
        "on_hand",
        "new_quantity",
        "used_quantity",
        "proposed_signed",
    )
    items: list[dict[str, Any]] = []
    for key in sorted(
        keys,
        key=lambda pair: (
            (materials.get(pair[0]).code if materials.get(pair[0]) else "") or "",
            str(pair[0]),
            (locations.get(pair[1]).code if pair[1] and locations.get(pair[1]) else "Unassigned"),
            str(pair[1] or ""),
        ),
    ):
        material_uuid, location_uuid = key
        expected_entry = totals.get(key)
        actual = current.get(key)
        field_diffs: list[dict[str, Any]] = []
        for field in fields:
            expected = Decimal(expected_entry[field] if expected_entry else 0)
            actual_value = (
                Decimal(getattr(actual, field) or 0) if actual else ZERO
            )
            if expected != actual_value:
                field_diffs.append(
                    {
                        "field": field,
                        "balance": float(actual_value),
                        "ledger": float(expected),
                        "difference": float(expected - actual_value),
                    }
                )
        if not field_diffs:
            continue
        balance_on_hand = (
            Decimal(actual.on_hand or 0) if actual is not None else ZERO
        )
        ledger_on_hand = Decimal(
            expected_entry["on_hand"] if expected_entry else 0
        )
        balance_proposed = (
            Decimal(actual.proposed_signed or 0) if actual is not None else ZERO
        )
        ledger_proposed = Decimal(
            expected_entry["proposed_signed"] if expected_entry else 0
        )
        balance_new = (
            Decimal(actual.new_quantity or 0) if actual is not None else ZERO
        )
        ledger_new = Decimal(
            expected_entry["new_quantity"] if expected_entry else 0
        )
        balance_used = (
            Decimal(actual.used_quantity or 0) if actual is not None else ZERO
        )
        ledger_used = Decimal(
            expected_entry["used_quantity"] if expected_entry else 0
        )
        material = materials.get(material_uuid)
        location = locations.get(location_uuid) if location_uuid else None
        items.append(
            {
                "material_id": material_uuid,
                "material_code": material.code if material is not None else None,
                "location_id": location_uuid,
                "location_code": (
                    location.code if location is not None else "Unassigned"
                ),
                "balance_on_hand": float(balance_on_hand),
                "ledger_on_hand": float(ledger_on_hand),
                "balance_proposed": float(balance_proposed),
                "ledger_proposed": float(ledger_proposed),
                "balance_new_quantity": float(balance_new),
                "ledger_new_quantity": float(ledger_new),
                "balance_used_quantity": float(balance_used),
                "ledger_used_quantity": float(ledger_used),
                "difference": float(ledger_on_hand - balance_on_hand),
                "fields": field_diffs,
            }
        )
    canonical = [
        {
            "material_id": str(item["material_id"]),
            "location_id": (
                str(item["location_id"]) if item["location_id"] else None
            ),
            "balance_on_hand": item["balance_on_hand"],
            "ledger_on_hand": item["ledger_on_hand"],
            "balance_proposed": item["balance_proposed"],
            "ledger_proposed": item["ledger_proposed"],
            "balance_new_quantity": item["balance_new_quantity"],
            "ledger_new_quantity": item["ledger_new_quantity"],
            "balance_used_quantity": item["balance_used_quantity"],
            "ledger_used_quantity": item["ledger_used_quantity"],
        }
        for item in items
    ]
    drift_version = hashlib.sha256(
        json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode(
            "utf-8"
        )
    ).hexdigest()[:32]
    checked_materials = len(material_ids)
    if material_id is not None and db.get(Material, material_id) is not None:
        checked_materials = max(checked_materials, 1)
    return {
        "items": items,
        "checked_materials": checked_materials,
        "checked_pairs": len(keys),
        "drift_version": drift_version,
    }


def _record_projection_check(
    db: Session,
    *,
    scope_key: str,
    material_id: uuid.UUID | None,
    location_id: uuid.UUID | None,
    checked_at: datetime,
    in_sync: bool,
    drift_count: int,
    checked_materials: int,
    drift_version: str,
    commit: bool = True,
) -> InventoryProjectionCheck:
    row = db.scalar(
        select(InventoryProjectionCheck).where(
            InventoryProjectionCheck.scope_key == scope_key
        )
    )
    if row is None:
        row = InventoryProjectionCheck(scope_key=scope_key)
        db.add(row)
    row.material_id = material_id
    row.location_id = location_id
    row.checked_at = checked_at
    row.in_sync = in_sync
    row.drift_count = drift_count
    row.checked_materials = checked_materials
    row.drift_version = drift_version
    if commit:
        db.commit()
    else:
        db.flush()
    return row


def _projection_status_for(
    db: Session,
    *,
    material_id: uuid.UUID | None = None,
    location_id: uuid.UUID | None = None,
    ttl_hours: int = PROJECTION_STATUS_TTL_HOURS,
    now: datetime | None = None,
) -> tuple[str, datetime | None]:
    """Honest projection status from the last check within TTL, else unknown."""

    if material_id is not None and location_id is not None:
        candidates = [
            f"material_location:{material_id}:{location_id}",
            f"material:{material_id}",
            f"location:{location_id}",
            "global",
        ]
    elif material_id is not None:
        candidates = [f"material:{material_id}", "global"]
    elif location_id is not None:
        candidates = [f"location:{location_id}", "global"]
    else:
        candidates = ["global"]
    moment = now or datetime.now(timezone.utc)
    cutoff = moment - timedelta(hours=max(0, int(ttl_hours)))
    rows = db.scalars(
        select(InventoryProjectionCheck).where(
            InventoryProjectionCheck.scope_key.in_(tuple(candidates))
        )
    ).all()
    eligible: list[tuple[datetime, int, InventoryProjectionCheck]] = []
    for row in rows:
        checked = _hold_aware(row.checked_at)
        if checked < cutoff:
            continue
        try:
            priority = candidates.index(row.scope_key)
        except ValueError:
            priority = len(candidates)
        eligible.append((checked, -priority, row))
    if not eligible:
        return "unknown", None
    checked_at, _neg_priority, chosen = max(
        eligible, key=lambda entry: (entry[0], entry[1])
    )
    return ("in_sync" if chosen.in_sync else "stale"), checked_at


def projection_status(
    db: Session,
    *,
    material_id: uuid.UUID | None = None,
    location_id: uuid.UUID | None = None,
    limit: int = 200,
    offset: int = 0,
    now: datetime | None = None,
) -> dict[str, Any]:
    """MW-15: read-only drift check returning diff items + metadata."""

    moment = now or datetime.now(timezone.utc)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    snapshot = _projection_drift_snapshot(
        db, material_id=material_id, location_id=location_id
    )
    items = snapshot["items"]
    drift_count = len(items)
    scope_key = _projection_scope_key(material_id, location_id)
    _record_projection_check(
        db,
        scope_key=scope_key,
        material_id=material_id,
        location_id=location_id,
        checked_at=moment,
        in_sync=drift_count == 0,
        drift_count=drift_count,
        checked_materials=snapshot["checked_materials"],
        drift_version=snapshot["drift_version"],
        commit=True,
    )
    safe_offset = max(0, int(offset))
    safe_limit = max(1, min(int(limit), 1000))
    page = items[safe_offset : safe_offset + safe_limit]
    next_offset = (
        safe_offset + safe_limit
        if safe_offset + safe_limit < drift_count
        else None
    )
    return {
        "checked_at": moment,
        "in_sync": drift_count == 0,
        "projection_status": "in_sync" if drift_count == 0 else "stale",
        "checked_materials": snapshot["checked_materials"],
        "checked_pairs": snapshot["checked_pairs"],
        "drift_count": drift_count,
        "drift_version": snapshot["drift_version"],
        "items": page,
        "next_offset": next_offset,
    }


def repair_projection(
    db: Session,
    *,
    actor: User,
    reason: str | None,
    material_id: uuid.UUID | None = None,
    location_id: uuid.UUID | None = None,
    expected_drift_version: str | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    """MW-15/DEC-07: rebuild projection rows from the immutable ledger.

    Only ``inventory_balances`` projection rows for the requested scope are
    rewritten; ledger rows/quantities are never changed. Requires a 10–500
    char reason and (when supplied) matching ``expected_drift_version``.
    """

    reason_clean = (reason or "").strip()
    if len(reason_clean) < 10 or len(reason_clean) > 500:
        raise validation_error(
            "Add a reason for repairing the projection (10–500 characters).",
            fields=[
                {
                    "field": "reason",
                    "message": "Add a reason of 10–500 characters.",
                }
            ],
        )
    if material_id is not None:
        material = db.scalar(
            select(Material)
            .where(Material.id == material_id)
            .with_for_update()
        )
        if material is None:
            raise validation_error(
                "The material does not exist.",
                fields=[
                    {
                        "field": "material_id",
                        "message": "Choose an existing material.",
                    }
                ],
            )
    if location_id is not None:
        location = db.scalar(
            select(StockLocation)
            .where(StockLocation.id == location_id)
            .with_for_update()
        )
        if location is None:
            raise validation_error(
                "The stock location does not exist.",
                fields=[
                    {
                        "field": "location_id",
                        "message": "Choose a location from the master.",
                    }
                ],
            )
    # Serialize projection repair scope under material/balance row locks.
    material_scope = select(Material).order_by(Material.id).with_for_update()
    if material_id is not None:
        material_scope = material_scope.where(Material.id == material_id)
    db.scalars(material_scope).all()
    balance_scope = select(InventoryBalance).with_for_update()
    if material_id is not None:
        balance_scope = balance_scope.where(
            InventoryBalance.material_id == material_id
        )
    if location_id is not None:
        balance_scope = balance_scope.where(
            InventoryBalance.location_id == location_id
        )
    db.scalars(balance_scope).all()

    moment = datetime.now(timezone.utc)
    scope_key = _projection_scope_key(material_id, location_id)
    scope = {
        "material_id": str(material_id) if material_id else None,
        "location_id": str(location_id) if location_id else None,
        "scope_key": scope_key,
    }
    before_snapshot = _projection_drift_snapshot(
        db, material_id=material_id, location_id=location_id
    )
    before_items = before_snapshot["items"]
    if not before_items:
        raise conflict(
            "NO_DRIFT_DETECTED",
            "The balance projection already matches the ledger for this scope. No repair was needed.",
            allowed_actions=["run_projection_check"],
        )
    expected_clean = (expected_drift_version or "").strip() or None
    if (
        expected_clean is not None
        and expected_clean != before_snapshot["drift_version"]
    ):
        raise AppError(
            409,
            "DRIFT_CHANGED",
            "The projection drift changed since it was checked. Run the check again and review the current differences before repairing.",
            title="Drift changed",
            allowed_actions=["run_projection_check"],
        )
    recomputed = recompute_balances(
        db,
        material_id=material_id,
        location_id=location_id,
        commit=False,
    )
    after_snapshot = _projection_drift_snapshot(
        db, material_id=material_id, location_id=location_id
    )
    after_items = after_snapshot["items"]
    if after_items:
        db.rollback()
        raise AppError(
            409,
            "PROJECTION_REPAIR_FAILED",
            "The projection still differs from the ledger after repair. No changes were saved.",
            title="Projection repair failed",
            allowed_actions=["run_projection_check"],
        )
    by_material: dict[uuid.UUID, list[dict[str, Any]]] = {}
    for item in before_items:
        by_material.setdefault(item["material_id"], []).append(item)
    try:
        for affected_material, material_items in by_material.items():
            audit.record(
                db,
                entity="inventory_balance",
                entity_id=affected_material,
                action="inventory.projection_repaired",
                actor_user_id=actor.id,
                before={
                    "scope": scope,
                    "material_id": str(affected_material),
                    "drift_count": len(material_items),
                    "differences": material_items,
                },
                after={
                    "scope": scope,
                    "material_id": str(affected_material),
                    "reason": reason_clean,
                    "in_sync": True,
                    "drift_count": 0,
                    "corrected_balances": len(material_items),
                    "differences": [],
                    "recomputed_balances": recomputed,
                    "ledger_changed": False,
                },
                request_id=request_id,
            )
        _record_projection_check(
            db,
            scope_key=scope_key,
            material_id=material_id,
            location_id=location_id,
            checked_at=moment,
            in_sync=True,
            drift_count=0,
            checked_materials=after_snapshot["checked_materials"],
            drift_version=after_snapshot["drift_version"],
            commit=False,
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {
        "repaired": True,
        "checked_at": moment,
        "scope": scope,
        "reason": reason_clean,
        "before_drift_count": len(before_items),
        "after_drift_count": 0,
        "corrected_balances": len(before_items),
        "recomputed_balances": recomputed,
        "ledger_changed": False,
        "before": before_items,
        "after": after_items,
        "drift_version_after": after_snapshot["drift_version"],
    }


def _active_users_with_roles(
    db: Session,
    role_codes: frozenset[str],
    *,
    exclude_ids: set[uuid.UUID],
) -> list[User]:
    rows = db.scalars(
        select(User)
        .join(UserRole, UserRole.user_id == User.id)
        .join(Role, Role.id == UserRole.role_id)
        .where(
            User.status == UserStatus.ACTIVE,
            Role.code.in_(tuple(role_codes)),
        )
        .distinct()
        .order_by(User.id)
    ).all()
    return [user for user in rows if user.id not in exclude_ids]


def _override_notification_recipients(
    db: Session, *, exclude_ids: set[uuid.UUID]
) -> list[User]:
    """Active override-authorised users, excluding the actor/submitter."""

    return _active_users_with_roles(
        db, OVERRIDE_ROLE_CODES, exclude_ids=exclude_ids
    )


def _approval_notification_recipients(
    db: Session,
    *,
    exclude_ids: set[uuid.UUID],
    override_required: bool,
) -> list[User]:
    """MW-10 / DEC-08: eligible approvers excluding the submitter.

    Normal movements target active INVENTORY_ROLES; movements that would
    require a negative-stock override target only active OVERRIDE_ROLES.
    If that set is empty, fall back to active system_admin users excluding
    the submitter (may still be empty when the submitter is the only admin).
    """

    codes = OVERRIDE_ROLE_CODES if override_required else INVENTORY_ROLE_CODES
    recipients = _active_users_with_roles(db, codes, exclude_ids=exclude_ids)
    if not recipients:
        recipients = _active_users_with_roles(
            db,
            frozenset({RoleCode.SYSTEM_ADMIN.value}),
            exclude_ids=exclude_ids,
        )
    return recipients


def _ticket_contexts(
    ticket: Ticket | None, location_label: str | None
) -> tuple[str, str]:
    ticket_context = f" on ticket {ticket.code}" if ticket is not None else ""
    location_context = (
        f" at {location_label}"
        if location_label and location_label != "Unassigned"
        else ""
    )
    return ticket_context, location_context


def _approval_payload(
    row: InventoryTransaction,
    *,
    material: Material | None,
    ticket: Ticket | None,
    location_label: str | None,
    event: str,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    ticket_context, location_context = _ticket_contexts(ticket, location_label)
    payload: dict[str, Any] = {
        "transaction_id": str(row.id),
        "event": event,
        "ticket_id": str(row.ticket_id) if row.ticket_id else None,
        "ticket_code": ticket.code if ticket is not None else None,
        "material_code": material.code if material is not None else None,
        "quantity": abs(float(row.quantity)),
        "unit": row.unit,
        "location": location_label,
        "ticket_context": ticket_context,
        "location_context": location_context,
        "status": row.status.value,
    }
    if extra:
        payload.update(extra)
    return payload


def _enqueue_recipient_notification(
    db: Session,
    *,
    transaction_id: uuid.UUID,
    recipient: User,
    template_key: str,
    event: str,
    payload: dict[str, Any],
    actor_id: uuid.UUID | None,
    request_id: str | None,
) -> tuple[NotificationOutbox, bool]:
    """Enqueue one per-recipient row with dedupe + phone-less audit fallback."""

    dedupe_key = f"{event}:{transaction_id}:{recipient.id}"
    existing = db.scalar(
        select(NotificationOutbox).where(
            NotificationOutbox.dedupe_key == dedupe_key
        )
    )
    if existing is not None:
        return existing, False
    phone = (recipient.phone or "").strip()
    row = notifications.enqueue(
        db,
        phone=phone or None,
        template_key=template_key,
        payload=payload,
        recipient_user_id=recipient.id,
        recipient_phone=phone or None,
        dedupe_key=dedupe_key,
        event=event,
        status=(
            NotificationStatus.PENDING
            if phone
            else NotificationStatus.FAILED
        ),
        last_error_code=None if phone else "NO_RECIPIENT_PHONE",
    )
    if not phone:
        audit.record(
            db,
            entity="inventory_transaction",
            entity_id=transaction_id,
            action="inventory.notification_skipped_no_phone",
            actor_user_id=actor_id,
            after={
                "transaction_id": str(transaction_id),
                "recipient_user_id": str(recipient.id),
                "event": event,
                "reason": "NO_RECIPIENT_PHONE",
            },
            request_id=request_id,
        )
    return row, True


def resolve_no_approver_pending(
    db: Session,
    *,
    actor: User | None = None,
    request_id: str | None = None,
) -> int:
    """IU-007: recover orphaned proposals once another approver is active.

    Called after IAM setup/role changes (without committing, so it shares the
    IAM transaction). Any still-proposed movement marked no_approver_available
    whose eligible recipient set is now non-empty has the flag cleared, gets
    one material_pending_approval notification per newly eligible recipient,
    and records an inventory.no_approver_resolved audit row.
    """

    rows = db.scalars(
        select(InventoryTransaction)
        .where(
            InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
            InventoryTransaction.no_approver_available.is_(True),
        )
        .order_by(InventoryTransaction.created_at, InventoryTransaction.id)
    ).all()
    resolved = 0
    for txn in rows:
        recipients = _approval_notification_recipients(
            db,
            exclude_ids={txn.submitted_by},
            override_required=bool(txn.override_required),
        )
        if not recipients:
            continue
        material = db.get(Material, txn.material_id)
        ticket = db.get(Ticket, txn.ticket_id) if txn.ticket_id else None
        location_label = (
            _effective_location(txn, material)
            if material is not None
            else "Unassigned"
        )
        payload = _approval_payload(
            txn,
            material=material,
            ticket=ticket,
            location_label=location_label,
            event="material_pending_approval",
            extra={"override_required": bool(txn.override_required)},
        )
        for recipient in recipients:
            _enqueue_recipient_notification(
                db,
                transaction_id=txn.id,
                recipient=recipient,
                template_key="material_pending_approval",
                event="material_pending_approval",
                payload=dict(payload),
                actor_id=actor.id if actor is not None else None,
                request_id=request_id,
            )
        txn.no_approver_available = False
        audit.record(
            db,
            entity="inventory_transaction",
            entity_id=txn.id,
            action="inventory.no_approver_resolved",
            actor_user_id=actor.id if actor is not None else None,
            after={
                "transaction_id": str(txn.id),
                "recipient_user_ids": [
                    str(recipient.id) for recipient in recipients
                ],
                "message": (
                    "Another eligible approver is active; pending approval "
                    "notifications were enqueued."
                ),
            },
            request_id=request_id,
        )
        resolved += 1
    if resolved:
        db.flush()
    return resolved


def _notify_proposal_created(
    db: Session,
    row: InventoryTransaction,
    *,
    material: Material | None,
    ticket: Ticket | None,
    location_label: str | None,
    actor: User,
    request_id: str | None = None,
) -> None:
    """MW-10/DEC-08: route approval requests to approvers and a receipt to
    the submitter. Never enqueues material_pending_approval to the submitter."""

    override_required = bool(row.override_required)
    recipients = _approval_notification_recipients(
        db,
        exclude_ids={actor.id},
        override_required=override_required,
    )
    if recipients:
        row.no_approver_available = False
        payload = _approval_payload(
            row,
            material=material,
            ticket=ticket,
            location_label=location_label,
            event="material_pending_approval",
            extra={"override_required": override_required},
        )
        for recipient in recipients:
            _enqueue_recipient_notification(
                db,
                transaction_id=row.id,
                recipient=recipient,
                template_key="material_pending_approval",
                event="material_pending_approval",
                payload=dict(payload),
                actor_id=actor.id,
                request_id=request_id,
            )
    else:
        row.no_approver_available = True
        audit.record(
            db,
            entity="inventory_transaction",
            entity_id=row.id,
            action="inventory.pending_no_approver",
            actor_user_id=actor.id,
            after={
                "transaction_id": str(row.id),
                "ticket_code": ticket.code if ticket is not None else None,
                "material_code": material.code if material is not None else None,
                "override_required": override_required,
                "message": (
                    "No other approver available — assign another inventory "
                    "approver."
                ),
            },
            request_id=request_id,
        )
    receipt_payload = _approval_payload(
        row,
        material=material,
        ticket=ticket,
        location_label=location_label,
        event="material_proposal_submitted",
        extra={"override_required": override_required},
    )
    _enqueue_recipient_notification(
        db,
        transaction_id=row.id,
        recipient=actor,
        template_key="material_proposal_submitted",
        event="material_proposal_submitted",
        payload=receipt_payload,
        actor_id=actor.id,
        request_id=request_id,
    )


def _cancel_pending_approval_notifications(
    db: Session, transaction_id: uuid.UUID
) -> int:
    """Mark pending approval/reminder/escalation rows obsolete after decision."""

    rows = db.scalars(
        select(NotificationOutbox).where(
            NotificationOutbox.event.in_(tuple(notifications.APPROVAL_GATE_EVENTS)),
            NotificationOutbox.status == NotificationStatus.PENDING,
            NotificationOutbox.dedupe_key.like(f"%:{transaction_id}:%"),
        )
    ).all()
    for row in rows:
        row.status = NotificationStatus.FAILED
        row.last_error_code = "TRANSACTION_DECIDED"
        row.next_attempt_at = None
    return len(rows)


def decide_transaction(
    db: Session,
    row: InventoryTransaction,
    *,
    decision: str,
    comment: str | None,
    reviewer: User,
    allow_negative: bool = False,
    override_reason: str | None = None,
    expected_projected: float | None = None,
    request_id: str | None = None,
    commit: bool = True,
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
    # DEC-09 / MW-01.2: four-eyes governance for every material decision.
    # Reject/withdraw requires a 10–500 char reason from any inventory actor
    # (including the submitter withdrawing their own proposal); approval is
    # forbidden for the submitter and notes stay optional (<=2000 chars).
    if decision == "reject":
        trimmed = (comment or "").strip()
        if len(trimmed) < 10 or len(trimmed) > 500:
            raise AppError(
                422,
                "REJECT_REASON_REQUIRED",
                "Add a reason for rejecting (10–500 characters) so the "
                "submitter and audit record know why.",
                title="Reject reason required",
                fields=[
                    {
                        "field": "comment",
                        "message": (
                            "Add a reason for rejecting (10–500 characters)."
                        ),
                    }
                ],
                allowed_actions=["enter_reject_reason"],
            )
        comment = trimmed
    else:
        if row.submitted_by == reviewer.id:
            raise conflict(
                "SELF_APPROVAL_FORBIDDEN",
                "You submitted this movement, so a different inventory "
                "approver must approve it. You can withdraw it with a reason.",
                allowed_actions=["withdraw_reject", "request_another_approver"],
            )
        comment = (comment or "").strip() or None
        if comment is not None and len(comment) > 2000:
            raise validation_error(
                "The approval note is too long.",
                fields=[
                    {
                        "field": "comment",
                        "message": "Use 2000 characters or fewer.",
                    }
                ],
            )
    # Cleanup (ex-#3): lock the material row before computing on-hand so
    # concurrent approvals of *different* transactions for the same material
    # serialize - the second approver re-reads on-hand only after the first
    # commits, closing the cross-transaction negative-stock race. Lock order
    # is always transaction row -> material row, matching every caller.
    material = db.scalar(
        select(Material).where(Material.id == row.material_id).with_for_update()
    )
    if decision == "approve" and material is not None and not material.active:
        raise conflict(
            "MATERIAL_INACTIVE",
            (
                "This material is inactive and cannot be approved for new "
                "stock movements. Reject the movement or reactivate the "
                "material."
            ),
            allowed_actions=["reactivate_material", "reject_movement"],
        )
    stock_before = (
        _stock_snapshot_for_row(db, row, material)
        if material is not None
        else None
    )
    override_used = False
    override_clean = (override_reason or "").strip()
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
        # MW-07: server re-checks the projection under the transaction and
        # material row locks against the page-load snapshot when supplied.
        if (
            expected_projected is not None
            and _qty_3(expected_projected) != _qty_3(projected)
        ):
            raise AppError(
                409,
                "STOCK_CHANGED",
                "Stock changed since the preview was shown. Review the updated "
                "figures and approve again.",
                title="Stock changed",
                fields=[
                    {
                        "field": "expected_projected",
                        "message": (
                            f"Projected on-hand is now {float(projected):g} "
                            f"{material.unit}."
                        ),
                    }
                ],
                allowed_actions=["refresh_preview"],
            )
        if _signed(row) < 0 and projected < 0:
            if not allow_negative or not override_clean:
                raise conflict(
                    "NEGATIVE_STOCK_BLOCKED",
                    (
                        f"This movement would take {material.code} to "
                        f"{float(projected):g} {material.unit} at {location} "
                        f"(on hand {float(on_hand):g}, movement "
                        f"{float(_signed(row)):g}). Record opening stock, "
                        "reduce the quantity, or approve with an audited "
                        "override."
                    ),
                    allowed_actions=[
                        "record_opening_stock",
                        "adjust_quantity",
                        "override_negative_stock",
                    ],
                )
            if len(override_clean) < 10 or len(override_clean) > 500:
                raise validation_error(
                    "Add an override reason (10–500 characters) explaining "
                    "why stock may go below zero.",
                    fields=[
                        {
                            "field": "override_reason",
                            "message": (
                                "An override reason of 10–500 characters is "
                                "required for negative stock."
                            ),
                        }
                    ],
                    allowed_actions=["enter_override_reason"],
                )
            override_used = True
    previous_status = row.status.value
    row.status = (
        InventoryTxnStatus.APPROVED
        if decision == "approve"
        else InventoryTxnStatus.REJECTED
    )
    row.decision_comment = comment
    row.approved_by = reviewer.id
    row.approved_at = datetime.now(timezone.utc)
    _cancel_pending_approval_notifications(db, row.id)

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

    stock_after = (
        _stock_snapshot_for_row(db, row, material)
        if material is not None
        else None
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
                        "override": override_used,
                        "override_reason": (
                            override_clean if override_used else None
                        ),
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
            else (
                "inventory.approved"
                if decision == "approve"
                else "inventory.rejected"
            )
        ),
        actor_user_id=reviewer.id,
        before={
            "status": previous_status,
            "reason": row.reason,
            "transaction_type": row.transaction_type.value,
            "quantity": float(row.quantity),
            "stock": stock_before,
        },
        after={
            "status": row.status.value,
            "reason": row.reason,
            "comment": comment,
            "override_reason": override_clean if override_used else None,
            "projected_before": float(projected) if override_used else None,
            "self_withdrawn": decision == "reject"
            and row.submitted_by == reviewer.id,
            "stock": stock_after,
        },
        request_id=request_id,
    )
    submitter = db.get(User, row.submitted_by)
    ticket = db.get(Ticket, row.ticket_id) if row.ticket_id else None
    location_label = (
        _effective_location(row, material) if material is not None else None
    )
    if submitter is not None:
        decision_template = (
            "material_approved" if decision == "approve" else "material_rejected"
        )
        decision_payload = _approval_payload(
            row,
            material=material,
            ticket=ticket,
            location_label=location_label,
            event=decision_template,
            extra={
                "reason": comment if decision == "reject" else None,
                "decision": decision,
                "decided_by": str(reviewer.id),
            },
        )
        _enqueue_recipient_notification(
            db,
            transaction_id=row.id,
            recipient=submitter,
            template_key=decision_template,
            event=decision_template,
            payload=decision_payload,
            actor_id=reviewer.id,
            request_id=request_id,
        )
    if override_used:
        # MW-07 / DEC-08: active OVERRIDE_ROLES users (inventory controllers
        # and system admins) are notified of the exception, excluding the
        # acting approver and the submitter (who gets the approval notice).
        recipients = _override_notification_recipients(
            db, exclude_ids={reviewer.id, row.submitted_by}
        )
        override_payload = _approval_payload(
            row,
            material=material,
            ticket=ticket,
            location_label=location_label,
            event="material_negative_override",
            extra={"reason": override_clean, "decision": "override"},
        )
        for recipient in recipients:
            _enqueue_recipient_notification(
                db,
                transaction_id=row.id,
                recipient=recipient,
                template_key="material_negative_override",
                event="material_negative_override",
                payload=dict(override_payload),
                actor_id=reviewer.id,
                request_id=request_id,
            )
    _sync_count_session_after_decision(
        db, row, reviewer=reviewer, request_id=request_id
    )
    if commit:
        db.commit()
        db.refresh(row)
    else:
        db.flush()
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
    if transaction_type in {
        InventoryTxnType.ISSUED,
        InventoryTxnType.ISSUE_REVERSED,
    }:
        return "new"
    if transaction_type in NEGATIVE_TYPES or signed_quantity < 0:
        return "used"
    return "new"


def _signed(row: InventoryTransaction) -> Decimal:
    # T15: consumption rows linked to a stock-posted release already had their
    # stock deducted at issue; they count as consumption but move no stock.
    if getattr(row, "stock_prepaid", False):
        return Decimal("0")
    return -row.quantity if row.transaction_type in NEGATIVE_TYPES else row.quantity


def pending_summary(db: Session) -> dict[str, Any]:
    """MW-01.3/MW-10: SQL-counted pending proposals (never capped by a list).

    Returns the total number of PROPOSED inventory transactions, the age of
    the oldest, and the subset needing an override / missing another approver.
    """

    pending_status = InventoryTxnStatus.PROPOSED
    base = (
        select(func.count())
        .select_from(InventoryTransaction)
        .where(InventoryTransaction.status == pending_status)
    )
    count = int(db.scalar(base) or 0)
    override_count = int(
        db.scalar(
            select(func.count())
            .select_from(InventoryTransaction)
            .where(
                InventoryTransaction.status == pending_status,
                InventoryTransaction.override_required.is_(True),
            )
        )
        or 0
    )
    no_approver_count = int(
        db.scalar(
            select(func.count())
            .select_from(InventoryTransaction)
            .where(
                InventoryTransaction.status == pending_status,
                InventoryTransaction.no_approver_available.is_(True),
            )
        )
        or 0
    )
    oldest = db.scalar(
        select(InventoryTransaction.created_at)
        .where(InventoryTransaction.status == pending_status)
        .order_by(InventoryTransaction.created_at.asc())
        .limit(1)
    )
    if oldest is None:
        return {
            "pending_count": count,
            "oldest_age_minutes": None,
            "override_pending_count": override_count,
            "no_approver_pending_count": no_approver_count,
        }
    age_minutes = (
        datetime.now(timezone.utc) - _hold_aware(oldest)
    ).total_seconds() / 60.0
    return {
        "pending_count": count,
        "oldest_age_minutes": round(max(0.0, age_minutes), 1),
        "override_pending_count": override_count,
        "no_approver_pending_count": no_approver_count,
    }


def process_inventory_approval_reminders(
    db: Session,
    *,
    now: datetime | None = None,
    settings: Any | None = None,
) -> dict[str, int]:
    """MW-10/DEC-08: enqueue reminder (4 business hours) and escalation
    (24 business hours) rows for still-proposed movements.

    Business hours are evaluated in ``settings.org_timezone`` (default
    Asia/Kolkata, Mon–Fri 09:00–18:00 local). Dedupe keys
    ``event:transaction_id:recipient_user_id`` make repeated runs idempotent.
    Reminders route like the original request (override roles for
    override-required movements, otherwise INVENTORY_ROLES, fallback system
    admin), excluding the submitter. Escalations target active system_admin
    users excluding the submitter. Once a movement is decided, dispatch skips
    any remaining gated rows (and decide_transaction marks pending ones).
    """

    moment = now or datetime.now(timezone.utc)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    timezone_name = getattr(settings, "org_timezone", "Asia/Kolkata")
    start_hour = int(getattr(settings, "inventory_business_day_start", 9))
    end_hour = int(getattr(settings, "inventory_business_day_end", 18))
    business_days = getattr(
        settings, "inventory_business_days", DEFAULT_BUSINESS_DAYS
    )
    reminder_hours = float(
        getattr(settings, "inventory_approval_reminder_hours", 4)
    )
    escalation_hours = float(
        getattr(settings, "inventory_approval_escalation_hours", 24)
    )
    rows = db.scalars(
        select(InventoryTransaction)
        .where(InventoryTransaction.status == InventoryTxnStatus.PROPOSED)
        .order_by(InventoryTransaction.created_at, InventoryTransaction.id)
    ).all()
    reminders = 0
    escalations = 0
    for txn in rows:
        created = _hold_aware(txn.created_at)
        if created is None:
            continue
        elapsed = business_hours_between(
            created,
            moment,
            timezone_name=timezone_name,
            start_hour=start_hour,
            end_hour=end_hour,
            business_days=business_days,
        )
        if elapsed < reminder_hours:
            continue
        material = db.get(Material, txn.material_id)
        ticket = db.get(Ticket, txn.ticket_id) if txn.ticket_id else None
        location_label = (
            _effective_location(txn, material)
            if material is not None
            else "Unassigned"
        )
        reminder_payload = _approval_payload(
            txn,
            material=material,
            ticket=ticket,
            location_label=location_label,
            event="material_approval_reminder",
            extra={
                "override_required": bool(txn.override_required),
                "hours": reminder_hours,
            },
        )
        for recipient in _approval_notification_recipients(
            db,
            exclude_ids={txn.submitted_by},
            override_required=bool(txn.override_required),
        ):
            _, created_row = _enqueue_recipient_notification(
                db,
                transaction_id=txn.id,
                recipient=recipient,
                template_key="material_approval_reminder",
                event="material_approval_reminder",
                payload=dict(reminder_payload),
                actor_id=None,
                request_id=None,
            )
            if created_row:
                reminders += 1
        if elapsed >= escalation_hours:
            escalation_payload = _approval_payload(
                txn,
                material=material,
                ticket=ticket,
                location_label=location_label,
                event="material_approval_escalation",
                extra={
                    "override_required": bool(txn.override_required),
                    "hours": escalation_hours,
                },
            )
            for recipient in _active_users_with_roles(
                db,
                frozenset({RoleCode.SYSTEM_ADMIN.value}),
                exclude_ids={txn.submitted_by},
            ):
                _, created_row = _enqueue_recipient_notification(
                    db,
                    transaction_id=txn.id,
                    recipient=recipient,
                    template_key="material_approval_escalation",
                    event="material_approval_escalation",
                    payload=dict(escalation_payload),
                    actor_id=None,
                    request_id=None,
                )
                if created_row:
                    escalations += 1
    db.commit()
    return {
        "reminders_enqueued": reminders,
        "escalations_enqueued": escalations,
    }


def list_location_minimums(
    db: Session, material_id: uuid.UUID
) -> list[dict[str, Any]]:
    """MW-08: per-location threshold overrides for a material."""

    rows = db.execute(
        select(MaterialLocationMinimum, StockLocation)
        .join(
            StockLocation,
            StockLocation.id == MaterialLocationMinimum.location_id,
        )
        .where(MaterialLocationMinimum.material_id == material_id)
        .order_by(StockLocation.code.asc())
    ).all()
    return [
        {
            "location_id": location.id,
            "location_code": location.code,
            "location_name": location.name,
            "location_kind": location.kind,
            "location_active": location.active,
            "minimum_level": float(Decimal(override.minimum_level)),
        }
        for override, location in rows
    ]


def set_location_minimum(
    db: Session,
    material_id: uuid.UUID,
    location_id: uuid.UUID,
    minimum_level: float | None,
    *,
    actor: User,
    request_id: str | None = None,
) -> dict[str, Any]:
    """MW-08: set or clear a per-location minimum override (audited)."""

    material = db.scalar(
        select(Material).where(Material.id == material_id).with_for_update()
    )
    if material is None:
        raise not_found("Material")
    location = db.get(StockLocation, location_id)
    if location is None:
        raise validation_error(
            "The stock location does not exist.",
            fields=[
                {
                    "field": "location_id",
                    "message": "Choose a location from the master.",
                }
            ],
        )
    existing = db.scalar(
        select(MaterialLocationMinimum)
        .where(
            MaterialLocationMinimum.material_id == material.id,
            MaterialLocationMinimum.location_id == location.id,
        )
        .with_for_update()
    )
    if minimum_level is not None and not location.active:
        raise AppError(
            422,
            "LOCATION_INACTIVE",
            f"The stock location {location.code} is inactive.",
            title="Location inactive",
            fields=[
                {
                    "field": "location_id",
                    "message": "Choose an active stock location.",
                }
            ],
            allowed_actions=["activate_location", "choose_another_location"],
        )
    value: Decimal | None = None
    if minimum_level is not None:
        value = Decimal(str(minimum_level))
        if value < 0:
            raise validation_error(
                "The minimum level cannot be negative.",
                fields=[
                    {
                        "field": "minimum_level",
                        "message": "Enter zero or a positive quantity.",
                    }
                ],
            )
    before_value = (
        float(Decimal(existing.minimum_level))
        if existing is not None
        else None
    )
    if value is None:
        if existing is not None:
            db.delete(existing)
    elif existing is not None:
        existing.minimum_level = value
    else:
        db.add(
            MaterialLocationMinimum(
                material_id=material.id,
                location_id=location.id,
                minimum_level=value,
            )
        )
    db.flush()
    if before_value != (float(value) if value is not None else None):
        audit.record(
            db,
            entity="material",
            entity_id=material.id,
            action="material.location_minimum_changed",
            actor_user_id=actor.id,
            before={
                "location_id": str(location.id),
                "location_code": location.code,
                "minimum_level": before_value,
            },
            after={
                "location_id": str(location.id),
                "location_code": location.code,
                "minimum_level": float(value) if value is not None else None,
            },
            request_id=request_id,
        )
    db.commit()
    return {
        "location_id": location.id,
        "location_code": location.code,
        "location_name": location.name,
        "location_kind": location.kind,
        "location_active": location.active,
        "minimum_level": float(value) if value is not None else None,
    }


def stock_summary(
    db: Session,
    *,
    material_id: uuid.UUID | None = None,
    location_id: uuid.UUID | None = None,
    part: str | None = None,
    category: str | None = None,
) -> dict[str, Any]:
    """MW-08: aggregate low-stock counts consistent with availability rows."""

    result = availability(
        db,
        material_id=material_id,
        part=part,
        category=category,
        location_id=location_id,
        view=None,
        stock_status=None,
        limit=1_000_000,
        include_inactive=False,
        cursor=None,
    )
    counts = {
        "below_minimum": 0,
        "out_of_stock": 0,
        "in_stock": 0,
        "no_minimum_set": 0,
    }
    reorder_total = ZERO
    for row in result["items"]:
        status = row["stock_status"]
        if status in counts:
            counts[status] += 1
        reorder_total += Decimal(str(row.get("reorder_quantity") or 0))
    return {
        **counts,
        "low_stock": counts["below_minimum"] + counts["out_of_stock"],
        "reorder_total": float(reorder_total),
    }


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
    min_overrides = _location_minimum_map(db, material_id=material_id)
    now = datetime.now(timezone.utc)
    held_map: dict[tuple[uuid.UUID, uuid.UUID | None], Decimal] = {}
    for hold in db.scalars(
        select(InventoryHold).where(InventoryHold.status == "active")
    ).all():
        if (
            hold.expires_at is not None
            and _hold_aware(hold.expires_at) <= now
        ):
            continue
        held_key = (hold.material_id, hold.location_id)
        held_map[held_key] = held_map.get(held_key, ZERO) + Decimal(
            hold.quantity or 0
        )

    def _append(
        material: Material,
        location_code: str,
        balance: InventoryBalance | None,
        master: StockLocation | None = None,
    ) -> None:
        key = (material.id, location_code)
        if key in seen_keys:
            return
        seen_keys.add(key)
        on_hand_value = (
            Decimal(balance.on_hand or 0) if balance is not None else ZERO
        )
        proposed_signed = (
            Decimal(balance.proposed_signed or 0)
            if balance is not None
            else ZERO
        )
        held_value = (
            held_map.get((material.id, master.id), ZERO)
            if master is not None
            else held_map.get((material.id, None), ZERO)
        )
        available = max(
            ZERO,
            on_hand_value
            - max(ZERO, -proposed_signed)
            - max(ZERO, held_value),
        )
        effective_min, min_source = _effective_minimum(
            material, master, min_overrides
        )
        status, effective_minimum = _stock_status(available, effective_min)
        reorder = (
            max(ZERO, effective_min - available)
            if effective_min is not None
            else ZERO
        )
        items.append(
            {
                "material_id": material.id,
                "material_code": material.code,
                "material_name": material.name,
                "unit": material.unit,
                "stock_location": location_code,
                "on_hand": float(on_hand_value),
                "proposed": float(proposed_signed),
                "last_activity_at": (
                    balance.last_activity_at if balance is not None else None
                ),
                "negative_exception": on_hand_value < 0,
                "minimum_level": effective_minimum,
                "minimum_source": min_source,
                "stock_status": status,
                "reorder_quantity": float(reorder),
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
            master,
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
            _append(material, location.code, None, location)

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
    rows = db.scalars(
        select(InventoryTransaction).where(
            InventoryTransaction.material_id == material_id,
            InventoryTransaction.location_id == location_id,
            InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
        )
    ).all()
    signed = sum((_signed(row) for row in rows), Decimal("0"))
    return max(Decimal("0"), -signed)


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
    on_hand = _on_hand(db, material, location.code)
    if on_hand < 0:
        raise conflict(
            "NEGATIVE_STOCK_HOLD_BLOCKED",
            (
                f"{material.code} has negative on-hand at {location.code}. "
                "Clear the negative balance with a receipt or adjustment "
                "before creating holds."
            ),
            allowed_actions=[
                "record_opening_stock",
                "adjust_stock",
                "view_inventory",
            ],
        )
    available = max(
        Decimal("0"),
        on_hand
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
    """MW-08/DEC-03 stock status.

    * no effective minimum (both location override and material global null)
      -> ``no_minimum_set`` (excluded from low-stock filter/count/alerts);
    * effective minimum set and ``available <= 0`` -> ``out_of_stock``;
    * effective minimum > 0 and ``0 < available < minimum`` -> ``below_minimum``
      (strict boundary: ``available == minimum`` is ``in_stock``);
    * otherwise ``in_stock``.
    """

    if minimum is None:
        return "no_minimum_set", None
    effective = float(minimum)
    if available <= 0:
        return "out_of_stock", effective
    if minimum > 0 and available < minimum:
        return "below_minimum", effective
    return "in_stock", effective


def _location_minimum_map(
    db: Session, *, material_id: uuid.UUID | None = None
) -> dict[tuple[uuid.UUID, uuid.UUID], Decimal]:
    stmt = select(
        MaterialLocationMinimum.material_id,
        MaterialLocationMinimum.location_id,
        MaterialLocationMinimum.minimum_level,
    )
    if material_id is not None:
        stmt = stmt.where(MaterialLocationMinimum.material_id == material_id)
    return {
        (row_material, row_location): Decimal(row_minimum)
        for row_material, row_location, row_minimum in db.execute(stmt).all()
    }


def _effective_minimum(
    material: Material,
    location: StockLocation | None,
    overrides: dict[tuple[uuid.UUID, uuid.UUID], Decimal],
) -> tuple[Decimal | None, str]:
    if (
        location is not None
        and location.active
        and (material.id, location.id) in overrides
    ):
        return overrides[(material.id, location.id)], "location"
    if material.minimum_level is not None:
        return Decimal(material.minimum_level), "material"
    return None, "none"


def availability(
    db: Session,
    *,
    material_id: uuid.UUID | None,
    part: str | None,
    category: str | None,
    location_id: uuid.UUID | None,
    view: str | None,
    stock_status: str | None = None,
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
    ``availability_stale`` was removed; MW-15 exposes honest
    ``projection_status``/``projection_checked_at`` from the last drift check
    within TTL (or ``unknown``).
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
    allowed_statuses = {
        "out_of_stock",
        "below_minimum",
        "in_stock",
        "no_minimum_set",
        "low",
    }
    if stock_status is not None and stock_status not in allowed_statuses:
        raise validation_error(
            "Unknown stock status filter.",
            fields=[
                {
                    "field": "stock_status",
                    "message": (
                        "Use out_of_stock, below_minimum, in_stock, "
                        "no_minimum_set or low."
                    ),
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
                    func.lower(func.coalesce(Material.name, "")).contains(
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
    )
    if stock_status is None:
        balance_stmt = balance_stmt.limit(limit + 1)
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
        )
        if stock_status is None:
            zero_stmt = zero_stmt.limit(limit + 1)
        zero_rows = list(db.execute(zero_stmt).all())

    min_overrides = _location_minimum_map(db, material_id=material_id)
    # MW-08: an active per-location threshold makes that (material, location)
    # visible as a read-side zero row even when it is not the default location.
    if view is None and min_overrides:
        balance_pairs = set(
            db.execute(
                select(
                    InventoryBalance.material_id,
                    InventoryBalance.location_id,
                ).where(
                    InventoryBalance.material_id.in_(
                        {key[0] for key in min_overrides}
                    )
                )
            ).all()
        )
        covered_zero = {
            (row[0].id, row[1].id) for row in zero_rows
        }
        override_stmt = (
            select(Material, StockLocation)
            .join(
                MaterialLocationMinimum,
                MaterialLocationMinimum.material_id == Material.id,
            )
            .join(
                StockLocation,
                StockLocation.id == MaterialLocationMinimum.location_id,
            )
            .where(StockLocation.active.is_(True))
        )
        override_stmt = _material_filters(override_stmt)
        if material_id is not None:
            override_stmt = override_stmt.where(Material.id == material_id)
        if location_id is not None:
            override_stmt = override_stmt.where(
                StockLocation.id == location_id
            )
        override_stmt = _with_cursor(
            override_stmt, StockLocation.code
        ).order_by(Material.code.asc(), StockLocation.code.asc())
        for material, location in db.execute(override_stmt).all():
            pair = (material.id, location.id)
            if pair in balance_pairs or pair in covered_zero:
                continue
            if not include_inactive and not material.active:
                continue
            zero_rows.append((material, location))

    in_transit_in: dict[tuple[uuid.UUID, uuid.UUID], Decimal] = {}
    in_transit_out: dict[tuple[uuid.UUID, uuid.UUID], Decimal] = {}
    transit_stmt = (
        select(
            StockTransferLine.material_id,
            StockTransferLine.in_transit_quantity,
            StockTransfer.source_location_id,
            StockTransfer.destination_location_id,
        )
        .join(StockTransfer, StockTransfer.id == StockTransferLine.transfer_id)
        .where(
            StockTransfer.status == "dispatched",
            StockTransferLine.in_transit_quantity > 0,
        )
    )
    if material_id is not None:
        transit_stmt = transit_stmt.where(StockTransferLine.material_id == material_id)
    for t_material, t_qty, t_source, t_destination in db.execute(transit_stmt).all():
        qty = Decimal(t_qty or 0)
        if t_destination is not None:
            key_in = (t_material, t_destination)
            in_transit_in[key_in] = in_transit_in.get(key_in, ZERO) + qty
        if t_source is not None:
            key_out = (t_material, t_source)
            in_transit_out[key_out] = in_transit_out.get(key_out, ZERO) + qty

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
        incoming_pending = (
            max(ZERO, Decimal(balance.proposed_signed or 0))
            if balance is not None
            else ZERO
        )
        code = master.code if master is not None else "Unassigned"
        effective_min_dec, minimum_source = _effective_minimum(
            material, master, min_overrides
        )
        status, effective_minimum = _stock_status(
            available, effective_min_dec
        )
        reorder_quantity = (
            max(ZERO, effective_min_dec - available)
            if effective_min_dec is not None
            else ZERO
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
            "minimum_level": effective_minimum,
            "minimum_source": minimum_source,
            "reorder_quantity": float(reorder_quantity),
            "incoming_pending": float(incoming_pending),
            "stock_status": status,
            "negative_exception": on_hand < 0,
            "incoming_in_transit": float(
                in_transit_in.get(
                    (material.id, master.id) if master is not None else (material.id, None),
                    ZERO,
                )
            )
            if master is not None
            else 0.0,
            "outgoing_in_transit": float(
                in_transit_out.get((material.id, master.id), ZERO)
            )
            if master is not None
            else 0.0,
        }

    for balance, material, master, held_quantity in balance_rows:
        items.append(_item(material, master, balance, held_quantity))
    for material, location in zero_rows:
        items.append(_item(material, location, None, None))
    # MW-19: show read-side rows for destinations holding incoming in-transit
    # stock even when they have no balance row/default location yet.
    covered = {(item["material_id"], item["location_id"]) for item in items}
    for (t_material_id, t_location_id), t_qty in in_transit_in.items():
        if t_qty <= 0 or (t_material_id, t_location_id) in covered:
            continue
        if location_id is not None and t_location_id != location_id:
            continue
        material = db.get(Material, t_material_id)
        location = db.get(StockLocation, t_location_id)
        if material is None or location is None:
            continue
        if not include_inactive and not material.active:
            continue
        if part_term and part_term not in " ".join(
            filter(
                None,
                [
                    (material.code or "").casefold(),
                    (material.part_number or "").casefold(),
                    (material.barcode or "").casefold(),
                ],
            )
        ):
            continue
        if category_term and (material.category or "").casefold() != category_term:
            continue
        items.append(_item(material, location, None, None))
        covered.add((t_material_id, t_location_id))

    if stock_status:
        if stock_status == "low":
            items = [
                row
                for row in items
                if row["stock_status"] in {"below_minimum", "out_of_stock"}
            ]
        else:
            items = [row for row in items if row["stock_status"] == stock_status]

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

    projection_state, projection_checked_at = _projection_status_for(
        db, material_id=material_id, location_id=location_id
    )
    return {
        "items": page,
        "view": view,
        "next_cursor": next_cursor,
        "projection_status": projection_state,
        "projection_checked_at": projection_checked_at,
    }


# --- MW-11 / DEC-07: audit read API (material/movement history) ------------

# Entities visible to non-system-admin audit readers in the MVP history API.
AUDIT_INVENTORY_ENTITIES = frozenset(
    {
        "material",
        "inventory_transaction",
        "inventory_balance",
        "inventory_hold",
        "stock_location",
        "stock_transfer",
        "stock_count_session",
        "import_batch",
    }
)
# MW-14 global /audit: master_data_admin may read material/stock/import plus
# master-data entities; users/security/tickets/centres remain system-admin only.
AUDIT_MDA_ENTITIES = AUDIT_INVENTORY_ENTITIES | frozenset(
    {
        "centre",
        "model",
        "service_type",
        "equipment",
        "audit_log",
    }
)
AUDIT_EXPORT_ROW_LIMIT = 10_000
AUDIT_EXPORT_COLUMNS = [
    "time_iso",
    "actor_name",
    "actor_role",
    "action",
    "entity",
    "entity_id",
    "summary",
    "reason",
    "request_id",
    "before_masked",
    "after_masked",
]
# MW-05 pricing keys (sale price/GST visible per PRICE_ROLES; cost/valuation
# visible per COST_ROLES). Keep identical to mask_material_pricing.
_AUDIT_PRICE_KEYS = frozenset({"unit_price_minor", "gst_rate_bp"})
_AUDIT_COST_KEYS = frozenset(
    {
        "cost_price_minor",
        "received_cost_price_minor",
        "valuation_minor",
        "stock_value_minor",
    }
)
# Sensitive payload keys removed for non-system-admin audit readers.
_AUDIT_SENSITIVE_KEYS = frozenset(
    {
        "pan",
        "gstin",
        "customer_gstin",
        "supplier_gstin",
        "phone",
        "phone_number",
        "actor_phone",
        "recipient_phone",
        "email",
        "code_ciphertext",
        "password_hash",
    }
)
_AUDIT_FIELD_LABELS = {
    "code": "code",
    "name": "name",
    "description": "description",
    "unit": "unit",
    "active": "active status",
    "category": "category",
    "chargeable": "chargeable",
    "unit_price_minor": "sale price",
    "cost_price_minor": "cost price",
    "hsn_sac": "HSN/SAC",
    "gst_rate_bp": "GST rate",
    "part_number": "part number",
    "barcode": "barcode",
    "minimum_level": "minimum level",
    "serialised": "serialised",
    "has_image": "image",
    "default_location_id": "default location",
    "default_stock_location": "default location",
    "status": "status",
    "condition": "condition",
    "quantity": "quantity",
    "reason": "reason",
    "comment": "comment",
    "decision_comment": "decision note",
    "override_reason": "override reason",
    "location_id": "location",
    "location_code": "location",
    "stock_location": "location",
    "material_id": "material",
    "material_code": "material",
    "material_name": "material",
    "ticket_id": "ticket",
    "ticket_code": "ticket",
    "supplier_name": "supplier",
    "grn_reference": "GRN reference",
    "invoice_reference": "invoice reference",
    "invoice_date": "invoice date",
    "grn_line_no": "GRN line",
    "received_cost_price_minor": "received cost",
    "source_location_code": "source location",
    "destination_location_code": "destination location",
    "cancel_reason": "cancel reason",
    "release_reason": "release reason",
    "kind": "kind",
    "user_id": "engineer user",
    "warehouse_location_id": "warehouse",
    "row_count": "row count",
    "create_count": "created rows",
    "update_count": "updated rows",
    "skip_count": "skipped rows",
    "error_count": "error count",
    "dataset": "dataset",
    "filename": "filename",
}


def _audit_mask_phone(phone: str | None) -> str | None:
    if not phone:
        return None
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) <= 3:
        return "***"
    return f"***{digits[-3:]}"


def _audit_mask_value(
    value: Any,
    visibility: PricingVisibility,
    *,
    redact_sensitive: bool,
) -> Any:
    """Recursively apply MW-05 pricing masking + sensitive-key redaction."""

    if isinstance(value, dict):
        masked: dict[str, Any] = {}
        for raw_key, item in value.items():
            key = str(raw_key)
            lowered = key.lower()
            if redact_sensitive and lowered in _AUDIT_SENSITIVE_KEYS:
                continue
            if lowered in _AUDIT_PRICE_KEYS and not visibility.price_visible:
                masked[key] = None
                continue
            if lowered in _AUDIT_COST_KEYS and not visibility.cost_visible:
                masked[key] = None
                continue
            masked[key] = _audit_mask_value(
                item, visibility, redact_sensitive=redact_sensitive
            )
        return masked
    if isinstance(value, list):
        return [
            _audit_mask_value(item, visibility, redact_sensitive=redact_sensitive)
            for item in value
        ]
    return value


def _audit_format_value(key: str, value: Any) -> str:
    if value is None:
        return "—"
    if key in {"unit_price_minor", "cost_price_minor", "received_cost_price_minor",
               "stock_value_minor", "valuation_minor"} and isinstance(
        value, (int, float)
    ):
        return f"₹{float(value) / 100:.2f}"
    if key == "gst_rate_bp" and isinstance(value, (int, float)):
        percent = float(value) / 100.0
        return f"{percent:g}%"
    if key == "active" and isinstance(value, bool):
        return "active" if value else "inactive"
    if key == "chargeable" and isinstance(value, bool):
        return "chargeable" if value else "non-chargeable"
    if isinstance(value, (dict, list)):
        rendered = json.dumps(value, default=str, sort_keys=True)
        return rendered if len(rendered) <= 120 else rendered[:117] + "…"
    return str(value)


def _audit_diff_parts(
    before: dict[str, Any], after: dict[str, Any]
) -> list[str]:
    keys = sorted(
        key
        for key in set(before) | set(after)
        if key not in {"id", "price_visible", "cost_visible"}
        and before.get(key) != after.get(key)
    )
    parts: list[str] = []
    for key in keys:
        label = _AUDIT_FIELD_LABELS.get(key, key.replace("_", " "))
        parts.append(
            f"{label} {_audit_format_value(key, before.get(key))} → "
            f"{_audit_format_value(key, after.get(key))}"
        )
    return parts


def _audit_movement_phrase(payload: dict[str, Any]) -> str:
    code = payload.get("material_code") or payload.get("material_name") or "material"
    quantity = payload.get("quantity")
    unit = payload.get("unit") or ""
    txn_type = str(payload.get("transaction_type") or "movement").replace("_", " ")
    location = payload.get("stock_location") or payload.get("location") or "unassigned"
    qty = abs(float(quantity)) if isinstance(quantity, (int, float)) else quantity
    ticket = payload.get("ticket_code")
    ticket_text = f" on ticket {ticket}" if ticket else ""
    return (
        f"{txn_type} {qty} {unit} of {code} at {location}{ticket_text}"
    ).strip()


def _audit_summary(
    action: str,
    before: dict[str, Any],
    after: dict[str, Any],
    *,
    visibility: PricingVisibility,
    context: dict[str, Any] | None = None,
) -> str:
    """Generate a role-masked, human-readable summary at read time."""

    changes = _audit_diff_parts(before, after)
    merged = {**(context or {}), **before, **after}
    if action == "material.created":
        code = after.get("code") or "Material"
        name = after.get("name")
        return f"Material {code} created" + (f": {name}" if name else "")
    if action == "material.updated":
        if before and after and before.get("active") != after.get("active"):
            verb = "deactivated" if after.get("active") is False else "reactivated"
            tail = f" · {'; '.join(changes)}" if changes else ""
            return f"Material {verb}{tail}"
        return "Material updated" + (f": {'; '.join(changes)}" if changes else "")
    if action == "material.image_updated":
        operation = after.get("operation") or "updated"
        return "Material image removed" if operation == "delete" else "Material image uploaded"
    if action == "material.location_minimum_changed":
        location = after.get("location_code") or before.get("location_code") or "location"
        value = after.get("minimum_level")
        if value is None:
            return f"Minimum level cleared for {location}"
        return f"Minimum level for {location} set to {_audit_format_value('minimum_level', value)}"
    if action == "inventory.proposed":
        return f"Movement proposed: {_audit_movement_phrase(merged)}"
    if action == "inventory.opening":
        return f"Opening stock recorded: {_audit_movement_phrase(merged)}"
    if action == "inventory.received":
        supplier = merged.get("supplier_name") or "supplier"
        reference = merged.get("grn_reference") or merged.get("invoice_reference")
        ref_text = f" ({reference})" if reference else ""
        return f"Supplier receipt recorded: {supplier}{ref_text} — {_audit_movement_phrase(merged)}"
    if action == "inventory.approved":
        base = f"Movement approved: {_audit_movement_phrase(merged)}"
        comment = after.get("comment") or merged.get("comment")
        return base + (f" · note: {comment}" if comment else "")
    if action == "inventory.rejected":
        base = f"Movement rejected: {_audit_movement_phrase(merged)}"
        reason = after.get("comment") or before.get("reason") or merged.get("reason")
        return base + (f" · reason: {reason}" if reason else "")
    if action == "inventory.approved_with_override":
        base = (
            "Movement approved with negative-stock override: "
            f"{_audit_movement_phrase(merged)}"
        )
        projected = after.get("projected_before")
        reason = after.get("override_reason")
        extras: list[str] = []
        if projected is not None:
            extras.append(f"projected on hand {projected}")
        if reason:
            extras.append(f"reason: {reason}")
        return base + (f" · {'; '.join(extras)}" if extras else "")
    if action == "inventory.pending_no_approver":
        return "No other approver available — assign another inventory approver"
    if action == "inventory.notification_skipped_no_phone":
        return "Notification skipped: recipient has no phone number"
    if action == "inventory_balance.missing":
        ledger = after.get("ledger_on_hand")
        return f"Balance row missing during approval check (ledger on hand {ledger})"
    if action == "inventory.projection_repaired":
        corrected = after.get("corrected_balances") or before.get("drift_count")
        reason = after.get("reason") or merged.get("reason")
        scope_payload = after.get("scope") or before.get("scope") or {}
        scope_parts = []
        if scope_payload.get("material_id"):
            scope_parts.append(f"material {scope_payload['material_id']}")
        if scope_payload.get("location_id"):
            scope_parts.append(f"location {scope_payload['location_id']}")
        scope_text = f" ({', '.join(scope_parts)})" if scope_parts else " (all scopes)"
        count = corrected if isinstance(corrected, int) else 0
        base = (
            "Projection repaired — ledger unchanged; "
            f"{count} balance{'s' if count == 1 else ''} corrected{scope_text}"
        )
        return base + (f" · reason: {reason}" if reason else "")
    if action.startswith("inventory_hold."):
        payload = after or before
        code = payload.get("material_code") or "material"
        qty = payload.get("quantity")
        unit = payload.get("unit") or ""
        location = payload.get("location_code") or "location"
        if action.endswith(".created"):
            return f"Hold created: {code} {qty} {unit} at {location}".strip()
        if action.endswith(".released"):
            reason = payload.get("release_reason")
            return f"Hold released at {location}" + (f": {reason}" if reason else "")
        if action.endswith(".expired"):
            return f"Hold expired at {location}"
    if action.startswith("transfer."):
        payload = after or before
        code = payload.get("code") or "Transfer"
        source = payload.get("source_location_code") or "source"
        destination = payload.get("destination_location_code") or "destination"
        if action.endswith(".dispatched"):
            return f"Transfer {code} dispatched: {source} → {destination}"
        if action.endswith(".received"):
            return f"Transfer {code} received at {destination}"
        if action.endswith(".cancelled"):
            reason = payload.get("cancel_reason")
            return f"Transfer {code} cancelled" + (f": {reason}" if reason else "")
    if action.startswith("inventory_count."):
        payload = after or before
        code = payload.get("code") or "Cycle count"
        if action == "inventory_count.started":
            location = payload.get("location_code") or "location"
            scope_payload = payload.get("scope") or {}
            scope_type = scope_payload.get("type") or "all"
            scope_detail = (
                f"category {scope_payload.get('category')}"
                if scope_type == "category" and scope_payload.get("category")
                else f"{len(scope_payload.get('material_ids') or [])} materials"
                if scope_type == "materials"
                else "all materials"
            )
            blind = "blind" if payload.get("blind_count") else "expected visible"
            return f"Cycle count {code} started at {location}: {scope_detail}, {blind}"
        if action == "inventory_count.variance_proposed":
            material = payload.get("material_code") or payload.get("material_id") or "material"
            condition = payload.get("condition") or "condition"
            variance = payload.get("variance_quantity")
            return (
                f"Cycle count {code} variance proposed: {material} ({condition}) "
                f"{variance} · transaction {payload.get('transaction_id') or '—'}"
            )
        if action == "inventory_count.submitted":
            return (
                f"Cycle count {code} submitted: {payload.get('counted_line_count', 0)} counted, "
                f"{payload.get('variance_count', 0)} variance adjustments"
            )
        if action == "inventory_count.closed":
            return f"Cycle count {code} closed"
        if action == "inventory_count.admin_closed":
            reason = payload.get("reason")
            return f"Cycle count {code} administratively closed" + (
                f": {reason}" if reason else ""
            )
        if action == "inventory_count.cancelled":
            reason = payload.get("reason")
            return f"Cycle count {code} cancelled" + (f": {reason}" if reason else "")
        return f"Cycle count {code} {action.split('.', 1)[-1].replace('_', ' ')}"
    if action == "stock_location.created":
        return f"Stock location {after.get('code') or 'location'} created ({after.get('kind') or 'location'})"
    if action == "stock_location.updated":
        if before and after and before.get("active") != after.get("active"):
            verb = "deactivated" if after.get("active") is False else "reactivated"
            return f"Stock location {after.get('code') or ''} {verb}".strip()
        return "Stock location updated" + (f": {'; '.join(changes)}" if changes else "")
    if action.startswith("import."):
        payload = after or before
        dataset = payload.get("dataset") or "import"
        if action == "import.validated":
            return (
                f"Import validated: {dataset} ({payload.get('filename') or 'file'}) — "
                f"{payload.get('row_count', 0)} rows, {payload.get('error_count', 0)} errors"
            )
        if action == "import.completed":
            return (
                f"Import completed: {dataset} — {payload.get('create_count', 0)} created, "
                f"{payload.get('update_count', 0)} updated, {payload.get('skip_count', 0)} skipped"
            )
        if action == "import.failed":
            message = payload.get("error_message") or "see batch"
            return f"Import failed: {dataset} — {message}"
        return f"Import {action.split('.', 1)[-1].replace('_', ' ')}: {dataset}"
    humanized = action.replace(".", " ").replace("_", " ").strip()
    humanized = humanized[:1].upper() + humanized[1:] if humanized else "Audit event"
    return humanized + (f": {'; '.join(changes)}" if changes else "")


def _audit_phone_filter_candidates(value: str) -> set[str]:
    raw = value.strip()
    digits = re.sub(r"\D", "", raw)
    candidates = {raw}
    if len(digits) == 10 and digits[0] != "0":
        candidates.add(f"+91{digits}")
    elif len(digits) == 12 and digits.startswith("91"):
        candidates.add(f"+{digits}")
    elif digits:
        candidates.add(f"+{digits}")
    return candidates


def _audit_actor_roles(
    db: Session, user_ids: set[uuid.UUID]
) -> dict[uuid.UUID, list[str]]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(UserRole.user_id, Role.code)
        .join(Role, Role.id == UserRole.role_id)
        .where(UserRole.user_id.in_(user_ids))
        .order_by(UserRole.user_id, Role.code)
    ).all()
    result: dict[uuid.UUID, list[str]] = {user_id: [] for user_id in user_ids}
    for user_id, code in rows:
        result.setdefault(user_id, []).append(code)
    return result


def serialize_audit_event(
    row: AuditLog,
    *,
    visibility: PricingVisibility,
    actor: User | None,
    actor_roles: list[str],
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Serialize an audit row with MW-05 masking and a safe summary."""

    redact_sensitive = RoleCode.SYSTEM_ADMIN.value not in visibility.roles
    before_raw = row.before if isinstance(row.before, dict) else None
    after_raw = row.after if isinstance(row.after, dict) else None
    before = (
        _audit_mask_value(
            before_raw, visibility, redact_sensitive=redact_sensitive
        )
        if before_raw is not None
        else None
    )
    after = (
        _audit_mask_value(
            after_raw, visibility, redact_sensitive=redact_sensitive
        )
        if after_raw is not None
        else None
    )
    summary = _audit_summary(
        row.action,
        before or {},
        after or {},
        visibility=visibility,
        context=context,
    )
    reason = _audit_event_reason(after, before)
    return {
        "id": row.id,
        "created_at": row.created_at,
        "entity": row.entity,
        "entity_id": row.entity_id,
        "action": row.action,
        "actor_user_id": row.actor_user_id,
        "actor_name": actor.name if actor is not None else None,
        "actor_phone_masked": _audit_mask_phone(actor.phone if actor else None),
        "actor_roles": list(actor_roles),
        "before": before,
        "after": after,
        "request_id": row.request_id,
        "summary": summary,
        "reason": reason,
        "price_visible": visibility.price_visible,
        "cost_visible": visibility.cost_visible,
    }


# MDA-306/DB-24: payload keys that carry the human reason/note for an event.
_AUDIT_REASON_KEYS = (
    "reason",
    "override_reason",
    "release_reason",
    "cancel_reason",
    "rejection_reason",
    "exception_reason",
    "decision_comment",
    "comment",
)


def _audit_event_reason(
    after: dict[str, Any] | None,
    before: dict[str, Any] | None,
) -> str | None:
    """Extract the first non-blank reason/note from masked payloads."""

    for payload in (after, before):
        if not isinstance(payload, dict):
            continue
        for key in _AUDIT_REASON_KEYS:
            value = payload.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
    return None


def _audit_scope_entities(
    visibility: PricingVisibility, *, global_scope: bool
) -> frozenset[str] | None:
    """Return allowed entity set for non-system-admin readers, else None."""

    if RoleCode.SYSTEM_ADMIN.value in visibility.roles:
        return None
    return AUDIT_MDA_ENTITIES if global_scope else AUDIT_INVENTORY_ENTITIES


def _audit_actor_term_predicate(db: Session, term: str | None):
    """Match actor by user UUID, phone (normalised candidates) or name."""

    cleaned = (term or "").strip()
    if not cleaned:
        return None
    try:
        parsed = uuid.UUID(cleaned)
    except ValueError:
        parsed = None
    if parsed is not None:
        return AuditLog.actor_user_id == parsed
    phones = _audit_phone_filter_candidates(cleaned)
    matched_users = select(User.id).where(
        or_(
            User.phone.in_(tuple(phones)),
            func.lower(func.coalesce(User.name, "")).contains(
                cleaned.casefold(), autoescape=True
            ),
        )
    )
    return AuditLog.actor_user_id.in_(matched_users)


def _build_audit_query(
    db: Session,
    *,
    visibility: PricingVisibility,
    global_scope: bool,
    entity: str | None,
    entity_id: uuid.UUID | None,
    action: str | None,
    actor: str | None,
    actor_user_id: uuid.UUID | None,
    actor_phone: str | None,
    reason: str | None = None,
    date_from: datetime | None,
    date_to: datetime | None,
    cursor: str | None,
    include_related: bool,
):
    is_system_admin = RoleCode.SYSTEM_ADMIN.value in visibility.roles
    allowed_entities = _audit_scope_entities(visibility, global_scope=global_scope)
    entity_clean = (entity or "").strip() or None
    if (
        entity_clean is not None
        and allowed_entities is not None
        and entity_clean not in allowed_entities
    ):
        raise forbidden("Audit history for this entity is not available for your role.")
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
    stmt = select(AuditLog)
    if include_related and entity_clean == "material" and entity_id is not None:
        txn_ids = select(InventoryTransaction.id).where(
            InventoryTransaction.material_id == entity_id
        )
        hold_ids = select(InventoryHold.id).where(
            InventoryHold.material_id == entity_id
        )
        transfer_ids = (
            select(StockTransferLine.transfer_id)
            .where(StockTransferLine.material_id == entity_id)
        )
        stmt = stmt.where(
            or_(
                and_(
                    AuditLog.entity == "material",
                    AuditLog.entity_id == entity_id,
                ),
                and_(
                    AuditLog.entity == "inventory_transaction",
                    AuditLog.entity_id.in_(txn_ids),
                ),
                and_(
                    AuditLog.entity == "inventory_hold",
                    AuditLog.entity_id.in_(hold_ids),
                ),
                and_(
                    AuditLog.entity == "stock_transfer",
                    AuditLog.entity_id.in_(transfer_ids),
                ),
                and_(
                    AuditLog.entity == "inventory_balance",
                    AuditLog.entity_id == entity_id,
                ),
            )
        )
    else:
        if entity_clean is not None:
            stmt = stmt.where(AuditLog.entity == entity_clean)
        if entity_id is not None:
            stmt = stmt.where(AuditLog.entity_id == entity_id)
    if allowed_entities is not None:
        stmt = stmt.where(AuditLog.entity.in_(tuple(allowed_entities)))
    action_clean = (action or "").strip()
    if action_clean:
        if action_clean.endswith("*"):
            prefix = action_clean[:-1]
            if prefix:
                stmt = stmt.where(
                    AuditLog.action.startswith(prefix, autoescape=True)
                )
        else:
            stmt = stmt.where(
                or_(
                    AuditLog.action == action_clean,
                    AuditLog.action.startswith(
                        f"{action_clean}.", autoescape=True
                    ),
                )
            )
    if actor_user_id is not None:
        stmt = stmt.where(AuditLog.actor_user_id == actor_user_id)
    if actor_phone:
        candidates = _audit_phone_filter_candidates(actor_phone)
        phone_users = select(User.id).where(User.phone.in_(tuple(candidates)))
        stmt = stmt.where(AuditLog.actor_user_id.in_(phone_users))
    actor_predicate = _audit_actor_term_predicate(db, actor)
    if actor_predicate is not None:
        stmt = stmt.where(actor_predicate)
    reason_clean = (reason or "").strip()
    if reason_clean:
        # MDA-306/DB-24: case-insensitive substring match against the reason/
        # note text recorded in the before/after payloads (SQL wildcards
        # escaped). Casting to text keeps SQLite and PostgreSQL aligned.
        reason_term = reason_clean.casefold()
        stmt = stmt.where(
            or_(
                func.lower(
                    func.coalesce(cast(AuditLog.before, Text), "")
                ).contains(reason_term, autoescape=True),
                func.lower(
                    func.coalesce(cast(AuditLog.after, Text), "")
                ).contains(reason_term, autoescape=True),
            )
        )
    if date_from is not None:
        stmt = stmt.where(AuditLog.created_at >= _hold_aware(date_from))
    if date_to is not None:
        stmt = stmt.where(AuditLog.created_at <= _hold_aware(date_to))
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                AuditLog.created_at < created_at,
                and_(
                    AuditLog.created_at == created_at,
                    AuditLog.id < row_id,
                ),
            )
        )
    return stmt.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())


def _serialize_audit_rows(
    db: Session,
    rows: list[AuditLog],
    *,
    visibility: PricingVisibility,
) -> list[dict[str, Any]]:
    actor_ids = {
        row.actor_user_id for row in rows if row.actor_user_id is not None
    }
    users = {
        user.id: user
        for user in (
            db.scalars(select(User).where(User.id.in_(tuple(actor_ids)))).all()
            if actor_ids
            else []
        )
    }
    roles_by_user = _audit_actor_roles(db, actor_ids)
    txn_ids = {
        row.entity_id for row in rows if row.entity == "inventory_transaction"
    }
    transactions = (
        {
            txn.id: txn
            for txn in db.scalars(
                select(InventoryTransaction).where(
                    InventoryTransaction.id.in_(tuple(txn_ids))
                )
            ).all()
        }
        if txn_ids
        else {}
    )
    material_ids = {txn.material_id for txn in transactions.values()}
    materials = (
        {
            material.id: material
            for material in db.scalars(
                select(Material).where(Material.id.in_(tuple(material_ids)))
            ).all()
        }
        if material_ids
        else {}
    )
    contexts: dict[uuid.UUID, dict[str, Any]] = {}
    for txn_id, txn in transactions.items():
        material = materials.get(txn.material_id)
        contexts[txn_id] = {
            "material_code": material.code if material is not None else None,
            "material_name": material.name if material is not None else None,
            "unit": txn.unit,
            "transaction_type": txn.transaction_type.value,
            "quantity": float(txn.quantity),
            "stock_location": _location_code(txn, material),
        }
    return [
        serialize_audit_event(
            row,
            visibility=visibility,
            actor=users.get(row.actor_user_id) if row.actor_user_id else None,
            actor_roles=roles_by_user.get(row.actor_user_id, [])
            if row.actor_user_id
            else [],
            context=contexts.get(row.entity_id)
            if row.entity == "inventory_transaction"
            else None,
        )
        for row in rows
    ]


def list_audit_events(
    db: Session,
    *,
    actor: User,
    entity: str | None = None,
    entity_id: uuid.UUID | None = None,
    action: str | None = None,
    actor_filter: str | None = None,
    actor_user_id: uuid.UUID | None = None,
    actor_phone: str | None = None,
    reason: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    cursor: str | None = None,
    limit: int = 50,
    include_related: bool = False,
    global_scope: bool = False,
) -> dict[str, Any]:
    """MW-11/MW-14: role-gated, masked, cursor-paginated audit history."""

    visibility = pricing_visibility(db, actor)
    stmt = _build_audit_query(
        db,
        visibility=visibility,
        global_scope=global_scope,
        entity=entity,
        entity_id=entity_id,
        action=action,
        actor=actor_filter,
        actor_user_id=actor_user_id,
        actor_phone=actor_phone,
        reason=reason,
        date_from=date_from,
        date_to=date_to,
        cursor=cursor,
        include_related=include_related,
    )
    limit = max(1, min(int(limit), 200))
    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id)
        if has_more and page
        else None
    )
    items = _serialize_audit_rows(db, page, visibility=visibility)
    return {"items": items, "next_cursor": next_cursor}


def _audit_csv_cell(value: Any) -> str:
    """Strip control chars and neutralise spreadsheet formula injection."""

    text = "" if value is None else str(value)
    cleaned = "".join(
        ch for ch in text if ord(ch) >= 32 and ord(ch) != 127
    )
    stripped = text.lstrip()
    if (
        text[:1] in {"=", "+", "-", "@", "\t", "\r", "\n"}
        or stripped[:1] in {"=", "+", "-", "@"}
    ):
        cleaned = "'" + cleaned
    return cleaned


def audit_events_to_csv(items: list[dict[str, Any]]) -> str:
    """MW-14/DEC-07: quote-all CSV with formula-injection escaping."""

    buffer = io.StringIO()
    writer = csv.writer(
        buffer, quoting=csv.QUOTE_ALL, lineterminator="\r\n"
    )
    writer.writerow([_audit_csv_cell(column) for column in AUDIT_EXPORT_COLUMNS])
    for item in items:
        created = item.get("created_at")
        if isinstance(created, datetime):
            aware = _hold_aware(created).astimezone(timezone.utc)
            time_iso = aware.isoformat().replace("+00:00", "Z")
        else:
            time_iso = "" if created is None else str(created)
        before_value = item.get("before")
        after_value = item.get("after")
        row = {
            "time_iso": time_iso,
            "actor_name": item.get("actor_name") or "",
            "actor_role": ";".join(item.get("actor_roles") or []),
            "action": item.get("action") or "",
            "entity": item.get("entity") or "",
            "entity_id": str(item.get("entity_id") or ""),
            "summary": item.get("summary") or "",
            "reason": item.get("reason") or "",
            "request_id": item.get("request_id") or "",
            "before_masked": json.dumps(
                before_value, ensure_ascii=False, sort_keys=True, default=str
            )
            if before_value is not None
            else "null",
            "after_masked": json.dumps(
                after_value, ensure_ascii=False, sort_keys=True, default=str
            )
            if after_value is not None
            else "null",
        }
        writer.writerow(
            [_audit_csv_cell(row[column]) for column in AUDIT_EXPORT_COLUMNS]
        )
    return buffer.getvalue()


def export_audit_events(
    db: Session,
    *,
    actor: User,
    entity: str | None = None,
    entity_id: uuid.UUID | None = None,
    action: str | None = None,
    actor_filter: str | None = None,
    actor_user_id: uuid.UUID | None = None,
    actor_phone: str | None = None,
    reason: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    request_id: str | None = None,
) -> tuple[str, int]:
    """MW-14: bounded, masked CSV export of the filtered global audit set."""

    visibility = pricing_visibility(db, actor)
    stmt = _build_audit_query(
        db,
        visibility=visibility,
        global_scope=True,
        entity=entity,
        entity_id=entity_id,
        action=action,
        actor=actor_filter,
        actor_user_id=actor_user_id,
        actor_phone=actor_phone,
        reason=reason,
        date_from=date_from,
        date_to=date_to,
        cursor=None,
        include_related=False,
    )
    rows = db.scalars(stmt.limit(AUDIT_EXPORT_ROW_LIMIT + 1)).all()
    if len(rows) > AUDIT_EXPORT_ROW_LIMIT:
        raise AppError(
            422,
            "AUDIT_EXPORT_TOO_LARGE",
            (
                f"More than {AUDIT_EXPORT_ROW_LIMIT} audit events match these "
                "filters. Narrow the date range or add filters before exporting."
            ),
            title="Audit export too large",
            allowed_actions=["narrow_date_range", "add_filters"],
        )
    items = _serialize_audit_rows(db, rows, visibility=visibility)
    filters_snapshot = {
        "entity": (entity or "").strip() or None,
        "entity_id": str(entity_id) if entity_id else None,
        "action": (action or "").strip() or None,
        "actor": (actor_filter or "").strip() or None,
        "actor_user_id": str(actor_user_id) if actor_user_id else None,
        "actor_phone": _audit_mask_phone(actor_phone) if actor_phone else None,
        "reason": (reason or "").strip() or None,
        "date_from": _hold_aware(date_from).isoformat() if date_from else None,
        "date_to": _hold_aware(date_to).isoformat() if date_to else None,
    }
    audit.record(
        db,
        entity="audit_log",
        entity_id=uuid.uuid4(),
        action="audit.exported",
        actor_user_id=actor.id,
        after={
            "filters": filters_snapshot,
            "row_count": len(items),
            "row_limit": AUDIT_EXPORT_ROW_LIMIT,
            "format": "csv",
        },
        request_id=request_id,
    )
    db.commit()
    return audit_events_to_csv(items), len(items)


# --- MW-20 / DEC-01: cycle counts (sessions, count lines, variance) --------

COUNT_STATUSES = frozenset(
    {
        "draft",
        "in_progress",
        "submitted",
        "closed",
        "closed_with_rejections",
        "cancelled",
    }
)
COUNT_CONDITIONS = ("new", "used")


def _count_code() -> str:
    now = datetime.now(timezone.utc)
    return f"CNT-{now.year}-{uuid.uuid4().hex[:8].upper()}"


def _scope_from_session(session: StockCountSession) -> dict[str, Any]:
    raw_ids = session.scope_material_ids or []
    material_ids: list[uuid.UUID] = []
    for value in raw_ids:
        parsed = value if isinstance(value, uuid.UUID) else None
        if parsed is None:
            try:
                parsed = uuid.UUID(str(value))
            except (TypeError, ValueError):
                parsed = None
        if parsed is not None:
            material_ids.append(parsed)
    return {
        "type": session.scope_type,
        "category": session.scope_category,
        "material_ids": material_ids,
    }


def _load_count_session(
    db: Session, count_id: uuid.UUID, *, for_update: bool = False
) -> StockCountSession:
    stmt = select(StockCountSession).where(StockCountSession.id == count_id)
    if for_update:
        stmt = stmt.with_for_update()
    session = db.scalar(stmt)
    if session is None:
        raise not_found("Stock count session")
    return session


def _approved_condition_totals(
    db: Session,
    location_id: uuid.UUID,
    material_ids: set[uuid.UUID] | None = None,
) -> dict[tuple[uuid.UUID, str], Decimal]:
    """Signed approved ledger quantity per (material, condition) at location.

    This is the condition-level physical expectation used for count snapshots;
    summing the two conditions equals the total on-hand ledger balance.
    """

    stmt = select(InventoryTransaction).where(
        InventoryTransaction.status == InventoryTxnStatus.APPROVED
    )
    if material_ids is not None:
        if not material_ids:
            return {}
        stmt = stmt.where(InventoryTransaction.material_id.in_(tuple(material_ids)))
    rows = db.scalars(stmt).all()
    needed = {row.material_id for row in rows}
    materials = (
        {
            material.id: material
            for material in db.scalars(
                select(Material).where(Material.id.in_(tuple(needed)))
            ).all()
        }
        if needed
        else {}
    )
    totals: dict[tuple[uuid.UUID, str], Decimal] = {}
    for row in rows:
        material = materials.get(row.material_id)
        if _resolved_location_id(row, material) != location_id:
            continue
        signed = _signed(row)
        condition = (
            row.condition
            if row.condition in COUNT_CONDITIONS
            else ("new" if signed > 0 else "used")
        )
        key = (row.material_id, condition)
        totals[key] = totals.get(key, ZERO) + signed
    return totals


def _count_scope_materials(
    db: Session,
    *,
    location: StockLocation,
    scope: dict[str, Any],
    expected_totals: dict[tuple[uuid.UUID, str], Decimal],
) -> list[Material]:
    scope_type = scope["type"]
    category = scope.get("category")
    selected_ids = list(scope.get("material_ids") or [])
    if scope_type == "materials":
        if not selected_ids:
            raise validation_error(
                "Choose at least one material for a material-scoped count.",
                fields=[
                    {
                        "field": "material_ids",
                        "message": "Select at least one active material.",
                    }
                ],
            )
        rows = db.scalars(
            select(Material).where(Material.id.in_(tuple(selected_ids)))
        ).all()
        by_id = {row.id: row for row in rows}
        invalid = [
            str(material_id)
            for material_id in selected_ids
            if material_id not in by_id or not by_id[material_id].active
        ]
        if invalid:
            raise validation_error(
                "Only active materials can be counted.",
                fields=[
                    {
                        "field": "material_ids",
                        "message": "Choose active materials from the master.",
                    }
                ],
            )
        return sorted(
            (by_id[material_id] for material_id in selected_ids),
            key=lambda material: (material.code, str(material.id)),
        )
    material_map: dict[uuid.UUID, Material] = {}
    default_rows = db.scalars(
        select(Material).where(
            Material.active.is_(True),
            Material.default_location_id == location.id,
        )
    ).all()
    for material in default_rows:
        material_map[material.id] = material
    balance_rows = db.scalars(
        select(Material)
        .join(InventoryBalance, InventoryBalance.material_id == Material.id)
        .where(
            InventoryBalance.location_id == location.id,
            Material.active.is_(True),
        )
    ).all()
    for material in balance_rows:
        material_map[material.id] = material
    expected_material_ids = {key[0] for key in expected_totals}
    if expected_material_ids:
        for material in db.scalars(
            select(Material).where(
                Material.id.in_(tuple(expected_material_ids)),
                Material.active.is_(True),
            )
        ).all():
            material_map[material.id] = material
    materials = list(material_map.values())
    if scope_type == "category":
        category_clean = (category or "").strip().casefold()
        materials = [
            material
            for material in materials
            if (material.category or "").strip().casefold() == category_clean
        ]
    return sorted(materials, key=lambda material: (material.code, str(material.id)))


def _count_lines_for_session(
    db: Session, session_id: uuid.UUID
) -> list[StockCountLine]:
    return list(
        db.scalars(
            select(StockCountLine)
            .where(StockCountLine.session_id == session_id)
            .order_by(StockCountLine.line_no, StockCountLine.id)
        ).all()
    )


def _other_approver_available(db: Session, actor_id: uuid.UUID) -> bool:
    """MDA-241: whether another active approver can decide this count's
    adjustments if the acting user submits."""

    return bool(
        _approval_notification_recipients(
            db, exclude_ids={actor_id}, override_required=False
        )
    )


def serialize_count_session(
    db: Session,
    session: StockCountSession,
    *,
    include_lines: bool = True,
    actor_id: uuid.UUID | None = None,
    other_approver_available: bool | None = None,
    prefetch: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Serialize a count session.

    ``prefetch`` (MDA-246) lets list queries supply batched locations, users,
    linked adjustments and per-session lines so N rows do not trigger N
    repeated per-row queries; single-session callers leave it unset.
    """

    pre = prefetch or {}
    if "locations" in pre:
        location = pre["locations"].get(session.location_id)
    else:
        location = db.get(StockLocation, session.location_id)
    if include_lines:
        if "lines_by_session" in pre:
            lines = pre["lines_by_session"].get(session.id, [])
        else:
            lines = _count_lines_for_session(db, session.id)
    else:
        lines = []
    if "lines_by_session" in pre:
        all_lines = pre["lines_by_session"].get(session.id, [])
    else:
        all_lines = lines if include_lines else _count_lines_for_session(db, session.id)
    material_ids = {line.material_id for line in lines}
    materials = (
        {
            material.id: material
            for material in db.scalars(
                select(Material).where(Material.id.in_(tuple(material_ids)))
            ).all()
        }
        if material_ids
        else {}
    )
    user_ids = {
        value
        for value in (
            session.created_by,
            session.submitted_by,
            session.closed_by,
            session.admin_closed_by,
            session.cancelled_by,
            *(line.last_counted_by for line in lines),
        )
        if value is not None
    }
    if "users" in pre:
        users = pre["users"]
    else:
        users = (
            {
                user.id: user
                for user in db.scalars(select(User).where(User.id.in_(tuple(user_ids)))).all()
            }
            if user_ids
            else {}
        )
    adjustment_ids = {
        line.adjustment_transaction_id
        for line in lines
        if line.adjustment_transaction_id is not None
    }
    adjustments = (
        {
            row.id: row
            for row in db.scalars(
                select(InventoryTransaction).where(
                    InventoryTransaction.id.in_(tuple(adjustment_ids))
                )
            ).all()
        }
        if adjustment_ids
        else {}
    )
    if "adjustments_by_session" in pre:
        linked_adjustments = pre["adjustments_by_session"].get(session.id, [])
    else:
        linked_adjustments = list(
            db.scalars(
                select(InventoryTransaction).where(
                    InventoryTransaction.count_session_id == session.id
                )
            ).all()
        )
    reveal_expected = (not session.blind_count) or session.status in {
        "submitted",
        "closed",
        "closed_with_rejections",
    }
    lines_out: list[dict[str, Any]] = []
    counted_lines = 0
    matches = 0
    variances = 0
    for line in lines:
        counted = line.counted_quantity is not None
        counted_value = float(line.counted_quantity) if counted else None
        expected_value = (
            float(line.expected_quantity or 0) if reveal_expected else None
        )
        variance_value: float | None = None
        if not counted:
            status = "not_counted"
        elif not reveal_expected:
            status = "counted"
        else:
            stored_variance = line.variance_quantity
            if stored_variance is None:
                variance_decimal = _qty_3(
                    Decimal(line.counted_quantity or 0)
                    - Decimal(line.expected_quantity or 0)
                )
            else:
                variance_decimal = _qty_3(stored_variance)
            variance_value = float(variance_decimal)
            status = "match" if variance_decimal == 0 else "variance"
        if counted:
            counted_lines += 1
            if reveal_expected:
                if status == "match":
                    matches += 1
                elif status == "variance":
                    variances += 1
        material = materials.get(line.material_id)
        adjustment = (
            adjustments.get(line.adjustment_transaction_id)
            if line.adjustment_transaction_id is not None
            else None
        )
        counted_by = (
            users.get(line.last_counted_by)
            if line.last_counted_by is not None
            else None
        )
        lines_out.append(
            {
                "id": line.id,
                "session_id": line.session_id,
                "line_no": line.line_no,
                "material_id": line.material_id,
                "material_code": material.code if material is not None else None,
                "material_name": material.name if material is not None else None,
                "material_barcode": (
                    material.barcode if material is not None else None
                ),
                "material_part_number": (
                    material.part_number if material is not None else None
                ),
                "condition": line.condition,
                "unit": line.unit,
                "counted": counted,
                "expected_quantity": expected_value,
                "expected_on_hand": expected_value,
                "counted_quantity": counted_value,
                "variance_quantity": variance_value,
                "status": status,
                "adjustment_transaction_id": line.adjustment_transaction_id,
                "adjustment_status": (
                    adjustment.status.value if adjustment is not None else None
                ),
                "last_counted_by": line.last_counted_by,
                "last_counted_by_name": (
                    counted_by.name if counted_by is not None else None
                ),
                "last_counted_at": (
                    _hold_aware(line.last_counted_at)
                    if line.last_counted_at is not None
                    else None
                ),
            }
        )
    pending_adjustments = sum(
        1
        for row in linked_adjustments
        if row.status == InventoryTxnStatus.PROPOSED
    )
    approved_adjustments = sum(
        1
        for row in linked_adjustments
        if row.status == InventoryTxnStatus.APPROVED
    )
    rejected_adjustments = sum(
        1
        for row in linked_adjustments
        if row.status == InventoryTxnStatus.REJECTED
    )
    if not include_lines:
        # List rows still show progress counts without loading line payloads.
        counted_lines = sum(
            1 for line in all_lines if line.counted_quantity is not None
        )
        if reveal_expected:
            matches = sum(
                1
                for line in all_lines
                if line.counted_quantity is not None
                and _qty_3(
                    Decimal(line.counted_quantity)
                    - Decimal(line.expected_quantity or 0)
                )
                == 0
            )
            variances = sum(
                1
                for line in all_lines
                if line.counted_quantity is not None
                and _qty_3(
                    Decimal(line.counted_quantity)
                    - Decimal(line.expected_quantity or 0)
                )
                != 0
            )
        # no adjustment counts need line loop; linked_adjustments already loaded
    def _name(user_id: uuid.UUID | None) -> str | None:
        if user_id is None:
            return None
        user = users.get(user_id)
        return user.name if user is not None else None

    return {
        "id": session.id,
        "code": session.code,
        "location_id": session.location_id,
        "location_code": location.code if location is not None else None,
        "location_name": location.name if location is not None else None,
        "scope": _scope_from_session(session),
        "blind_count": bool(session.blind_count),
        "status": session.status,
        "note": session.note,
        "created_by": session.created_by,
        "created_by_name": _name(session.created_by),
        "created_at": session.created_at,
        "started_at": (
            _hold_aware(session.started_at)
            if session.started_at is not None
            else None
        ),
        "snapshot_at": (
            _hold_aware(session.snapshot_at)
            if session.snapshot_at is not None
            else None
        ),
        "submitted_by": session.submitted_by,
        "submitted_by_name": _name(session.submitted_by),
        "submitted_at": (
            _hold_aware(session.submitted_at)
            if session.submitted_at is not None
            else None
        ),
        "closed_by": session.closed_by,
        "closed_by_name": _name(session.closed_by),
        "closed_at": (
            _hold_aware(session.closed_at)
            if session.closed_at is not None
            else None
        ),
        "admin_closed_by": session.admin_closed_by,
        "admin_closed_by_name": _name(session.admin_closed_by),
        "admin_closed_at": (
            _hold_aware(session.admin_closed_at)
            if session.admin_closed_at is not None
            else None
        ),
        "admin_close_reason": session.admin_close_reason,
        "cancelled_by": session.cancelled_by,
        "cancelled_by_name": _name(session.cancelled_by),
        "cancelled_at": (
            _hold_aware(session.cancelled_at)
            if session.cancelled_at is not None
            else None
        ),
        "cancel_reason": session.cancel_reason,
        "previous_count_id": session.previous_count_id,
        "other_approver_available": (
            other_approver_available
            if other_approver_available is not None
            else _other_approver_available(db, actor_id or session.created_by)
        ),
        "line_count": len(lines_out) if include_lines else len(all_lines),
        "counted_line_count": counted_lines,
        "match_count": matches,
        "variance_count": variances,
        "adjustment_count": len(linked_adjustments),
        "pending_adjustment_count": pending_adjustments,
        "approved_adjustment_count": approved_adjustments,
        "rejected_adjustment_count": rejected_adjustments,
        "lines": lines_out,
    }


def _same_count_scope(
    expected: dict[str, Any], requested: dict[str, Any]
) -> bool:
    def _key(scope: dict[str, Any]) -> tuple[Any, ...]:
        scope_type = scope.get("type") or "all"
        category = (
            str(scope.get("category") or "").strip() or None
            if scope_type == "category"
            else None
        )
        material_ids = (
            tuple(sorted(str(value) for value in scope.get("material_ids", [])))
            if scope_type == "materials"
            else ()
        )
        return (scope_type, category, material_ids)

    return _key(expected) == _key(requested)


def _resolve_count_setup(
    db: Session, payload: StockCountCreate
) -> tuple[
    StockCountSession | None,
    StockLocation,
    dict[str, Any],
    bool,
]:
    """Resolve and validate location/scope/blind for create and preview.

    MDA-207/MDA-236: linked recounts are locked to the previous count's
    location, scope and blind setting, rejecting crafted overrides.
    """

    locked_error = conflict(
        "RECOUNT_LOCKED",
        "A recount is locked to the location, scope and blind setting of the previous count.",
        allowed_actions=["view_previous_count", "start_new_count"],
    )
    previous: StockCountSession | None = None
    if payload.previous_count_id is not None:
        previous = _load_count_session(db, payload.previous_count_id)
    if (
        previous is not None
        and payload.location_id is not None
        and payload.location_id != previous.location_id
    ):
        raise locked_error
    location_id = payload.location_id or (
        previous.location_id if previous is not None else None
    )
    if location_id is None:
        raise validation_error(
            "Choose a location or a previous count to recount.",
            fields=[
                {
                    "field": "location_id",
                    "message": "Choose an active stock location.",
                }
            ],
        )
    location = _active_stock_location(db, location_id)
    provided_fields = payload.provided_fields
    scope_fields_set = {"scope", "category", "material_ids"} & provided_fields
    scope_obj = payload.scope
    # Pydantic normalized scope to StockCountScopeIn at validation time.
    if hasattr(scope_obj, "type"):
        requested_scope = {
            "type": scope_obj.type,
            "category": scope_obj.category,
            "material_ids": [str(value) for value in scope_obj.material_ids],
        }
    else:
        requested_scope = {"type": "all", "category": None, "material_ids": []}
    if previous is not None:
        scope = _scope_from_session(previous)
        if scope_fields_set and not _same_count_scope(scope, requested_scope):
            raise locked_error
    else:
        scope = requested_scope
    blind_count = payload.blind_count
    if previous is not None:
        blind_count = bool(previous.blind_count)
        if (
            "blind_count" in provided_fields
            and bool(payload.blind_count) != blind_count
        ):
            raise locked_error
    return previous, location, scope, blind_count


def preview_count_scope(db: Session, payload: StockCountCreate) -> dict[str, Any]:
    """MDA-206/MDA-226: compute the setup preview without creating a session."""

    _previous, location, scope, _blind_count = _resolve_count_setup(db, payload)
    material_ids = [
        value if isinstance(value, uuid.UUID) else uuid.UUID(str(value))
        for value in (scope.get("material_ids") or [])
    ]
    normalized_scope = {
        "type": scope["type"],
        "category": scope.get("category"),
        "material_ids": material_ids,
    }
    expected_totals = _approved_condition_totals(db, location.id)
    materials = _count_scope_materials(
        db,
        location=location,
        scope=normalized_scope,
        expected_totals=expected_totals,
    )
    return {
        "location_id": location.id,
        "location_code": location.code,
        "location_name": location.name,
        "scope": normalized_scope,
        "material_count": len(materials),
        "line_count": len(materials) * len(COUNT_CONDITIONS),
    }


def create_count_session(
    db: Session,
    payload: StockCountCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> StockCountSession:
    previous, location, scope, blind_count = _resolve_count_setup(db, payload)
    if not blind_count and not (
        pricing_visibility(db, actor).roles & BLIND_COUNT_OFF_ROLE_CODES
    ):
        raise AppError(
            403,
            "BLIND_COUNT_FORBIDDEN",
            "Only a system administrator can turn off blind count. Keep blind "
            "count on or ask a system administrator to create a non-blind count.",
            title="Blind count required",
            fields=[
                {
                    "field": "blind_count",
                    "message": (
                        "Only a system administrator can turn off blind count."
                    ),
                }
            ],
            allowed_actions=["use_blind_count", "ask_administrator"],
        )
    session = StockCountSession(
        code=_count_code(),
        location_id=location.id,
        scope_type=scope["type"],
        scope_category=scope.get("category"),
        scope_material_ids=[str(value) for value in scope.get("material_ids", [])],
        blind_count=bool(blind_count),
        status="draft",
        note=payload.note,
        created_by=actor.id,
        previous_count_id=previous.id if previous is not None else None,
    )
    db.add(session)
    db.flush()
    if payload.start:
        return _start_count_session(
            db,
            session,
            actor=actor,
            request_id=request_id,
            commit=True,
        )
    db.commit()
    db.refresh(session)
    return session


def _start_count_session(
    db: Session,
    session: StockCountSession,
    *,
    actor: User,
    request_id: str | None = None,
    commit: bool = True,
) -> StockCountSession:
    location = _active_stock_location(db, session.location_id)
    scope = _scope_from_session(session)
    expected_totals = _approved_condition_totals(db, location.id)
    materials = _count_scope_materials(
        db,
        location=location,
        scope=scope,
        expected_totals=expected_totals,
    )
    now = datetime.now(timezone.utc)
    existing = _count_lines_for_session(db, session.id)
    if not existing:
        line_no = 0
        for material in materials:
            for condition in COUNT_CONDITIONS:
                line_no += 1
                db.add(
                    StockCountLine(
                        session_id=session.id,
                        line_no=line_no,
                        material_id=material.id,
                        condition=condition,
                        unit=material.unit,
                        expected_quantity=_qty_3(
                            expected_totals.get((material.id, condition), ZERO)
                        ),
                    )
                )
        db.flush()
    session.status = "in_progress"
    session.started_at = now
    session.snapshot_at = now
    audit.record(
        db,
        entity="stock_count_session",
        entity_id=session.id,
        action="inventory_count.started",
        actor_user_id=actor.id,
        after={
            "code": session.code,
            "location_id": str(location.id),
            "location_code": location.code,
            "scope": {
                "type": session.scope_type,
                "category": session.scope_category,
                "material_ids": session.scope_material_ids,
            },
            "blind_count": bool(session.blind_count),
            "snapshot_at": now.isoformat(),
            "line_count": len(materials) * len(COUNT_CONDITIONS)
            if not existing
            else len(existing),
            "material_count": len(materials),
        },
        request_id=request_id,
    )
    if commit:
        db.commit()
        db.refresh(session)
    else:
        db.flush()
    return session


def start_count_session(
    db: Session,
    count_id: uuid.UUID,
    *,
    actor: User,
    request_id: str | None = None,
) -> StockCountSession:
    session = _load_count_session(db, count_id, for_update=True)
    if session.status == "in_progress":
        return session
    if session.status != "draft":
        raise conflict(
            "COUNT_NOT_DRAFT",
            f"Count {session.code} is {session.status} and cannot be started.",
            allowed_actions=["view_count"],
        )
    return _start_count_session(
        db, session, actor=actor, request_id=request_id, commit=True
    )


def update_count_line(
    db: Session,
    count_id: uuid.UUID,
    line_id: uuid.UUID,
    payload: StockCountLineUpdate,
    *,
    actor: User,
) -> StockCountSession:
    session = _load_count_session(db, count_id, for_update=True)
    if session.status != "in_progress":
        raise conflict(
            "COUNT_NOT_IN_PROGRESS",
            f"Count {session.code} is {session.status}; lines can only be updated while counting.",
            allowed_actions=["view_count"],
        )
    line = db.scalar(
        select(StockCountLine)
        .where(
            StockCountLine.id == line_id,
            StockCountLine.session_id == session.id,
        )
        .with_for_update()
    )
    if line is None:
        raise not_found("Stock count line")
    fields_set = payload.model_fields_set
    if not fields_set:
        raise validation_error(
            "Provide a counted quantity (0 is allowed) or mark the line uncounted.",
            fields=[
                {
                    "field": "counted_quantity",
                    "message": "Enter a counted quantity or Counted zero.",
                }
            ],
        )
    now = datetime.now(timezone.utc)
    if "counted" in fields_set and payload.counted is False:
        if "counted_quantity" in fields_set and payload.counted_quantity is not None:
            raise validation_error(
                "A line cannot be both counted and uncounted.",
                fields=[
                    {
                        "field": "counted",
                        "message": "Clear the quantity or leave counted unset.",
                    }
                ],
            )
        line.counted_quantity = None
        line.variance_quantity = None
        line.last_counted_by = None
        line.last_counted_at = None
    elif "counted_quantity" in fields_set:
        if payload.counted_quantity is None:
            line.counted_quantity = None
            line.variance_quantity = None
            line.last_counted_by = None
            line.last_counted_at = None
        else:
            line.counted_quantity = _qty_3(payload.counted_quantity)
            line.variance_quantity = None
            line.last_counted_by = actor.id
            line.last_counted_at = now
    elif "counted" in fields_set and payload.counted is True:
        if line.counted_quantity is None:
            raise validation_error(
                "Enter a counted quantity (use 0 or Counted zero when none found).",
                fields=[
                    {
                        "field": "counted_quantity",
                        "message": "Enter a counted quantity or Counted zero.",
                    }
                ],
            )
        line.last_counted_by = actor.id
        line.last_counted_at = now
    else:
        raise validation_error(
            "Provide a counted quantity (0 is allowed) or mark the line uncounted.",
            fields=[
                {
                    "field": "counted_quantity",
                    "message": "Enter a counted quantity or Counted zero.",
                }
            ],
        )
    db.commit()
    db.refresh(session)
    return session


def preview_count_refresh(
    db: Session,
    count_id: uuid.UUID,
) -> dict[str, Any]:
    """MDA-222: non-mutating preview of lines a snapshot refresh will affect.

    Used by the sheet's manual refresh confirmation and stale-recovery cards so
    the user sees how many counted lines will be cleared before confirming.
    """

    session = _load_count_session(db, count_id)
    if session.status != "in_progress":
        raise conflict(
            "COUNT_NOT_IN_PROGRESS",
            f"Count {session.code} is {session.status}; only an in-progress count can refresh its snapshot.",
            allowed_actions=["view_count"],
        )
    lines = _count_lines_for_session(db, session.id)
    stale_lines, movements = _stale_count_details(db, session, lines)
    return _stale_payload(session, stale_lines, movements)


def refresh_count_session(
    db: Session,
    count_id: uuid.UUID,
    *,
    actor: User,
) -> tuple[StockCountSession, list[uuid.UUID]]:
    session = _load_count_session(db, count_id, for_update=True)
    if session.status != "in_progress":
        raise conflict(
            "COUNT_NOT_IN_PROGRESS",
            f"Count {session.code} is {session.status}; only an in-progress count can refresh its snapshot.",
            allowed_actions=["view_count"],
        )
    lines = _count_lines_for_session(db, session.id)
    material_ids = {line.material_id for line in lines}
    expected_totals = _approved_condition_totals(
        db, session.location_id, material_ids=material_ids
    )
    cleared_counted_ids: list[uuid.UUID] = []
    for line in lines:
        current = _qty_3(
            expected_totals.get((line.material_id, line.condition), ZERO)
        )
        if _qty_3(line.expected_quantity or 0) != current:
            if line.counted_quantity is not None:
                cleared_counted_ids.append(line.id)
            line.expected_quantity = current
            line.counted_quantity = None
            line.variance_quantity = None
            line.last_counted_by = None
            line.last_counted_at = None
    session.snapshot_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(session)
    return session, cleared_counted_ids


def _stale_payload(
    session: StockCountSession,
    stale_lines: list[dict[str, Any]],
    movements: list[dict[str, Any]],
) -> dict[str, Any]:
    snapshot_at = (
        _hold_aware(session.snapshot_at)
        if session.snapshot_at is not None
        else None
    )
    cleared_ids = [
        entry["line_id"] for entry in stale_lines if entry.get("counted")
    ]
    return {
        "snapshot_at": snapshot_at.isoformat() if snapshot_at is not None else None,
        "stale_lines": stale_lines,
        "movements": movements[:20],
        "cleared_counted_line_count": len(cleared_ids),
        "cleared_counted_line_ids": cleared_ids,
    }


def _stale_count_details(
    db: Session,
    session: StockCountSession,
    lines: list[StockCountLine],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    material_ids = {line.material_id for line in lines}
    expected_totals = _approved_condition_totals(
        db, session.location_id, material_ids=material_ids
    )
    materials = {
        material.id: material
        for material in db.scalars(
            select(Material).where(Material.id.in_(tuple(material_ids)))
        ).all()
    } if material_ids else {}
    stale_lines: list[dict[str, Any]] = []
    for line in lines:
        current = _qty_3(
            expected_totals.get((line.material_id, line.condition), ZERO)
        )
        snapshot = _qty_3(line.expected_quantity or 0)
        if current != snapshot:
            material = materials.get(line.material_id)
            stale_lines.append(
                {
                    "line_id": str(line.id),
                    "material_id": str(line.material_id),
                    "material_code": (
                        material.code if material is not None else None
                    ),
                    "material_name": (
                        material.name if material is not None else None
                    ),
                    "condition": line.condition,
                    "unit": line.unit,
                    "snapshot_expected": float(snapshot),
                    "current_expected": float(current),
                    "counted": line.counted_quantity is not None,
                    "counted_quantity": (
                        float(line.counted_quantity)
                        if line.counted_quantity is not None
                        else None
                    ),
                }
            )
    snapshot_at = (
        _hold_aware(session.snapshot_at)
        if session.snapshot_at is not None
        else None
    )
    movements: list[dict[str, Any]] = []
    if snapshot_at is not None and material_ids:
        approved_rows = db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.status == InventoryTxnStatus.APPROVED,
                InventoryTransaction.material_id.in_(tuple(material_ids)),
            )
        ).all()
        for row in approved_rows:
            material = materials.get(row.material_id)
            if _resolved_location_id(row, material) != session.location_id:
                continue
            event_time = row.approved_at or row.created_at
            if event_time is None or _hold_aware(event_time) < snapshot_at:
                continue
            movements.append(
                {
                    "id": str(row.id),
                    "material_id": str(row.material_id),
                    "material_code": (
                        material.code if material is not None else None
                    ),
                    "material_name": (
                        material.name if material is not None else None
                    ),
                    "transaction_type": row.transaction_type.value,
                    "condition": row.condition,
                    "quantity": float(_signed(row)),
                    "approved_at": (
                        _hold_aware(row.approved_at).isoformat()
                        if row.approved_at is not None
                        else None
                    ),
                    "created_at": (
                        _hold_aware(row.created_at).isoformat()
                        if row.created_at is not None
                        else None
                    ),
                }
            )
    movements.sort(key=lambda item: (item["approved_at"] or item["created_at"] or ""))
    return stale_lines, movements


def submit_count_session(
    db: Session,
    count_id: uuid.UUID,
    *,
    actor: User,
    request_id: str | None = None,
) -> StockCountSession:
    session = _load_count_session(db, count_id, for_update=True)
    if session.status != "in_progress":
        raise conflict(
            "COUNT_NOT_IN_PROGRESS",
            f"Count {session.code} is {session.status} and cannot be submitted.",
            allowed_actions=["view_count"],
        )
    location = db.get(StockLocation, session.location_id)
    if location is None:
        raise not_found("Stock location")
    if not location.active:
        raise conflict(
            "LOCATION_INACTIVE",
            f"The stock location {location.code} is inactive.",
            allowed_actions=["activate_location", "view_count"],
        )
    lines = list(
        db.scalars(
            select(StockCountLine)
            .where(StockCountLine.session_id == session.id)
            .order_by(StockCountLine.line_no, StockCountLine.id)
            .with_for_update()
        ).all()
    )
    counted_lines = [line for line in lines if line.counted_quantity is not None]
    if not counted_lines:
        raise AppError(
            422,
            "NO_COUNTED_LINES",
            "Count at least one line before submitting (enter 0 for a counted-zero line).",
            title="Nothing counted yet",
            fields=[
                {
                    "field": "lines",
                    "message": "Enter a counted quantity or Counted zero for at least one line.",
                }
            ],
            allowed_actions=["count_line"],
        )
    stale_lines, movements = _stale_count_details(db, session, lines)
    if stale_lines:
        fields: list[dict[str, str]] = []
        for entry in stale_lines:
            fields.append(
                {
                    "field": "stale_lines",
                    "message": (
                        f"{entry['material_code'] or entry['material_id']} "
                        f"({entry['condition']}): snapshot expected "
                        f"{entry['snapshot_expected']:g}, current expected "
                        f"{entry['current_expected']:g}."
                    ),
                }
            )
        for movement in movements[:20]:
            fields.append(
                {
                    "field": "movements",
                    "message": (
                        f"{movement['id']} {movement['transaction_type']} "
                        f"{movement['material_code'] or movement['material_id']} "
                        f"{movement['condition']} {movement['quantity']:g}."
                    ),
                }
            )
        raise AppError(
            409,
            "COUNT_STOCK_CHANGED",
            "Stock changed at this location since the count snapshot. Refresh the affected lines and re-count them before submitting.",
            title="Count stock changed",
            fields=fields,
            allowed_actions=["refresh_count"],
            extra={"stale": _stale_payload(session, stale_lines, movements)},
        )
    material_ids = sorted({line.material_id for line in lines}, key=str)
    materials = {
        material.id: material
        for material in db.scalars(
            select(Material)
            .where(Material.id.in_(tuple(material_ids)))
            .order_by(Material.id)
            .with_for_update()
        ).all()
    } if material_ids else {}
    now = datetime.now(timezone.utc)
    adjustments_created = 0
    matches = 0
    uncounted = len(lines) - len(counted_lines)
    for line in lines:
        if line.counted_quantity is None:
            line.variance_quantity = None
            continue
        expected = Decimal(line.expected_quantity or 0)
        counted = Decimal(line.counted_quantity)
        variance = _qty_3(counted - expected)
        line.variance_quantity = variance
        if variance == 0:
            matches += 1
            continue
        material = materials.get(line.material_id)
        if material is None:
            raise not_found("Material")
        if not material.active:
            raise conflict(
                "MATERIAL_INACTIVE",
                f"Material {material.code} is inactive and cannot be adjusted.",
                allowed_actions=["reactivate_material", "view_count"],
            )
        signed = variance
        direction = "increase" if variance > 0 else "decrease"
        reason = f"Cycle count {session.code} variance"
        state = stock_state_at_location(db, material, location, for_update=True)
        override_required = (state["on_hand"] + signed) < 0
        row = InventoryTransaction(
            material_id=material.id,
            ticket_id=None,
            centre_id=None,
            transaction_type=InventoryTxnType.ADJUSTMENT,
            condition=line.condition,
            quantity=signed,
            unit=material.unit,
            reason=reason,
            part_serial=None,
            evidence_attachment_id=None,
            status=InventoryTxnStatus.PROPOSED,
            submitted_by=actor.id,
            approved_by=None,
            approved_at=None,
            location_id=location.id,
            received_cost_price_minor=None,
            override_required=override_required,
            count_session_id=session.id,
            count_line_id=line.id,
        )
        db.add(row)
        db.flush()
        line.adjustment_transaction_id = row.id
        _apply_balance_delta(
            db,
            material_id=material.id,
            location_id=location.id,
            proposed=signed,
            occurred_at=now,
        )
        after_state = stock_state_at_location(db, material, location)
        _notify_proposal_created(
            db,
            row,
            material=material,
            ticket=None,
            location_label=location.code,
            actor=actor,
            request_id=request_id,
        )
        audit.record(
            db,
            entity="inventory_transaction",
            entity_id=row.id,
            action="inventory.proposed",
            actor_user_id=actor.id,
            before=_audit_stock_state(state),
            after={
                **serialize_transaction(db, row),
                "direction": direction,
                "stock_after_proposal": _audit_stock_state(after_state),
                "projected_on_hand": float(state["on_hand"] + signed),
            },
            request_id=request_id,
        )
        audit.record(
            db,
            entity="stock_count_session",
            entity_id=session.id,
            action="inventory_count.variance_proposed",
            actor_user_id=actor.id,
            after={
                "code": session.code,
                "line_id": str(line.id),
                "material_id": str(material.id),
                "material_code": material.code,
                "condition": line.condition,
                "expected_quantity": float(expected),
                "counted_quantity": float(counted),
                "variance_quantity": float(variance),
                "direction": direction,
                "transaction_id": str(row.id),
                "reason": reason,
            },
            request_id=request_id,
        )
        adjustments_created += 1
    session.submitted_by = actor.id
    session.submitted_at = now
    if adjustments_created:
        session.status = "submitted"
    else:
        session.status = "closed"
        session.closed_by = actor.id
        session.closed_at = now
    audit.record(
        db,
        entity="stock_count_session",
        entity_id=session.id,
        action="inventory_count.submitted",
        actor_user_id=actor.id,
        after={
            "code": session.code,
            "status": session.status,
            "line_count": len(lines),
            "counted_line_count": len(counted_lines),
            "uncounted_line_count": uncounted,
            "match_count": matches,
            "variance_count": adjustments_created,
            "adjustment_ids": [
                str(line.adjustment_transaction_id)
                for line in lines
                if line.adjustment_transaction_id is not None
            ],
            "submitted_at": now.isoformat(),
        },
        request_id=request_id,
    )
    if adjustments_created == 0:
        audit.record(
            db,
            entity="stock_count_session",
            entity_id=session.id,
            action="inventory_count.closed",
            actor_user_id=actor.id,
            after={
                "code": session.code,
                "status": session.status,
                "approved_count": 0,
                "rejected_count": 0,
                "closed_at": now.isoformat(),
            },
            request_id=request_id,
        )
    db.commit()
    db.refresh(session)
    return session


def cancel_count_session(
    db: Session,
    count_id: uuid.UUID,
    payload: StockCountCancel,
    *,
    actor: User,
    request_id: str | None = None,
) -> StockCountSession:
    session = _load_count_session(db, count_id, for_update=True)
    if session.status not in {"draft", "in_progress"}:
        raise conflict(
            "COUNT_NOT_CANCELLABLE",
            f"Count {session.code} is {session.status} and cannot be cancelled.",
            allowed_actions=["view_count"],
        )
    reason = (payload.reason or "").strip()
    if len(reason) < 1 or len(reason) > 500:
        raise validation_error(
            "Add a cancellation reason.",
            fields=[
                {
                    "field": "reason",
                    "message": "Add a reason of up to 500 characters.",
                }
            ],
        )
    now = datetime.now(timezone.utc)
    session.status = "cancelled"
    session.cancelled_by = actor.id
    session.cancelled_at = now
    session.cancel_reason = reason
    audit.record(
        db,
        entity="stock_count_session",
        entity_id=session.id,
        action="inventory_count.cancelled",
        actor_user_id=actor.id,
        after={
            "code": session.code,
            "status": "cancelled",
            "reason": reason,
            "cancelled_at": now.isoformat(),
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(session)
    return session


def admin_close_count_session(
    db: Session,
    count_id: uuid.UUID,
    payload: StockCountAdminClose,
    *,
    actor: User,
    request_id: str | None = None,
) -> StockCountSession:
    """G06/MDA-250: audited administrator recovery for a stuck submitted count.

    This is a non-approval recovery: every still-proposed variance adjustment
    is rejected with the mandatory audit note (four-eyes approval remains
    required for any stock change), the proposed reservations are released,
    and the session moves to ``closed_with_rejections``. Already-approved
    adjustments stay posted and immutable; the recovery reason is preserved on
    the session and in the audit trail.
    """

    session = _load_count_session(db, count_id, for_update=True)
    if session.status != "submitted":
        raise conflict(
            "COUNT_NOT_SUBMITTED",
            (
                f"Count {session.code} is {session.status}; only a submitted "
                "count awaiting approval can be closed by an administrator."
            ),
            allowed_actions=["view_count"],
        )
    reason = (payload.reason or "").strip()
    if len(reason) < 10 or len(reason) > 500:
        raise validation_error(
            "Add an administrative close reason (10–500 characters).",
            fields=[
                {
                    "field": "reason",
                    "message": (
                        "Add a reason of 10–500 characters for closing this "
                        "count."
                    ),
                }
            ],
        )
    pending = list(
        db.scalars(
            select(InventoryTransaction)
            .where(
                InventoryTransaction.count_session_id == session.id,
                InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
            )
            .order_by(
                InventoryTransaction.created_at.asc(),
                InventoryTransaction.id.asc(),
            )
        ).all()
    )
    if not pending:
        raise conflict(
            "COUNT_NO_PENDING_ADJUSTMENTS",
            (
                f"Count {session.code} has no pending adjustments to close. "
                "Reload the count to see its current status."
            ),
            allowed_actions=["view_count", "refresh_count"],
        )
    now = datetime.now(timezone.utc)
    rejected_ids: list[str] = []
    for row in pending:
        decide_transaction(
            db,
            row,
            decision="reject",
            comment=reason,
            reviewer=actor,
            request_id=request_id,
            commit=False,
        )
        rejected_ids.append(str(row.id))
    # _sync_count_session_after_decision closes the session after the last
    # pending row is rejected. Keep a defensive fallback if that hook did not
    # run (for example a malformed historical session).
    if session.status == "submitted":
        session.status = "closed_with_rejections"
        session.closed_by = actor.id
        session.closed_at = now
    session.admin_closed_by = actor.id
    session.admin_closed_at = now
    session.admin_close_reason = reason
    audit.record(
        db,
        entity="stock_count_session",
        entity_id=session.id,
        action="inventory_count.admin_closed",
        actor_user_id=actor.id,
        before={
            "code": session.code,
            "status": "submitted",
            "pending_adjustment_count": len(pending),
        },
        after={
            "code": session.code,
            "status": session.status,
            "reason": reason,
            "rejected_adjustment_ids": rejected_ids,
            "rejected_count": len(rejected_ids),
            "stock_changed": False,
            "admin_closed_at": now.isoformat(),
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(session)
    return session


def get_count_session(
    db: Session, count_id: uuid.UUID
) -> StockCountSession:
    return _load_count_session(db, count_id)


def list_count_sessions(
    db: Session,
    *,
    status: str | None = None,
    location_id: uuid.UUID | None = None,
    q: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    cursor: str | None = None,
    limit: int = 50,
    actor_id: uuid.UUID | None = None,
) -> tuple[list[dict[str, Any]], str | None]:
    if status and status not in COUNT_STATUSES:
        raise validation_error(
            "Unknown count status.",
            fields=[
                {
                    "field": "status",
                    "message": "Use a valid count session status.",
                }
            ],
        )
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
    safe_limit = max(1, min(int(limit), 200))
    stmt = select(StockCountSession)
    if status:
        stmt = stmt.where(StockCountSession.status == status)
    if location_id is not None:
        stmt = stmt.where(StockCountSession.location_id == location_id)
    if q:
        term = " ".join(q.split()).strip().casefold()
        if term:
            stmt = stmt.where(
                func.lower(StockCountSession.code).contains(
                    term, autoescape=True
                )
            )
    if date_from is not None:
        stmt = stmt.where(
            StockCountSession.created_at >= _hold_aware(date_from)
        )
    if date_to is not None:
        stmt = stmt.where(
            StockCountSession.created_at <= _hold_aware(date_to)
        )
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                StockCountSession.created_at < created_at,
                and_(
                    StockCountSession.created_at == created_at,
                    StockCountSession.id < row_id,
                ),
            )
        )
    rows = db.scalars(
        stmt.order_by(
            StockCountSession.created_at.desc(),
            StockCountSession.id.desc(),
        ).limit(safe_limit + 1)
    ).all()
    has_more = len(rows) > safe_limit
    page = rows[:safe_limit]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id)
        if has_more and page
        else None
    )
    approver_available: bool | None = None
    if actor_id is not None:
        approver_available = _other_approver_available(db, actor_id)
    if not page:
        return [], next_cursor
    session_ids = [session.id for session in page]
    location_ids = {session.location_id for session in page}
    actor_ids = {
        value
        for session in page
        for value in (
            session.created_by,
            session.submitted_by,
            session.closed_by,
            session.admin_closed_by,
            session.cancelled_by,
        )
        if value is not None
    }
    locations = (
        {
            row.id: row
            for row in db.scalars(
                select(StockLocation).where(
                    StockLocation.id.in_(tuple(location_ids))
                )
            ).all()
        }
        if location_ids
        else {}
    )
    users = (
        {
            row.id: row
            for row in db.scalars(
                select(User).where(User.id.in_(tuple(actor_ids)))
            ).all()
        }
        if actor_ids
        else {}
    )
    adjustments_by_session: dict[uuid.UUID, list[InventoryTransaction]] = {}
    for row in db.scalars(
        select(InventoryTransaction).where(
            InventoryTransaction.count_session_id.in_(tuple(session_ids))
        )
    ).all():
        adjustments_by_session.setdefault(row.count_session_id, []).append(row)
    lines_by_session: dict[uuid.UUID, list[StockCountLine]] = {}
    for line in db.scalars(
        select(StockCountLine)
        .where(StockCountLine.session_id.in_(tuple(session_ids)))
        .order_by(
            StockCountLine.session_id,
            StockCountLine.line_no,
            StockCountLine.id,
        )
    ).all():
        lines_by_session.setdefault(line.session_id, []).append(line)
    prefetch = {
        "locations": locations,
        "users": users,
        "adjustments_by_session": adjustments_by_session,
        "lines_by_session": lines_by_session,
    }
    items = [
        serialize_count_session(
            db,
            session,
            include_lines=False,
            actor_id=actor_id,
            other_approver_available=approver_available,
            prefetch=prefetch,
        )
        for session in page
    ]
    return items, next_cursor


def _sync_count_session_after_decision(
    db: Session,
    row: InventoryTransaction,
    *,
    reviewer: User,
    request_id: str | None = None,
) -> None:
    if getattr(row, "count_session_id", None) is None:
        return
    session = db.scalar(
        select(StockCountSession)
        .where(StockCountSession.id == row.count_session_id)
        .with_for_update()
    )
    if session is None or session.status != "submitted":
        return
    linked = list(
        db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.count_session_id == session.id
            )
        ).all()
    )
    if any(item.status == InventoryTxnStatus.PROPOSED for item in linked):
        return
    approved_count = sum(
        1 for item in linked if item.status == InventoryTxnStatus.APPROVED
    )
    rejected_count = sum(
        1 for item in linked if item.status == InventoryTxnStatus.REJECTED
    )
    now = datetime.now(timezone.utc)
    session.status = (
        "closed_with_rejections" if rejected_count else "closed"
    )
    session.closed_by = reviewer.id
    session.closed_at = now
    audit.record(
        db,
        entity="stock_count_session",
        entity_id=session.id,
        action="inventory_count.closed",
        actor_user_id=reviewer.id,
        after={
            "code": session.code,
            "status": session.status,
            "adjustment_count": len(linked),
            "approved_count": approved_count,
            "rejected_count": rejected_count,
            "closed_at": now.isoformat(),
        },
        request_id=request_id,
    )
