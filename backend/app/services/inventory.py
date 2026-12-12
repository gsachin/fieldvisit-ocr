from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, not_found, validation_error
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
    InventoryHold,
    InventoryTransaction,
    Material,
    PartsRelease,
    StockLocation,
    Ticket,
    TicketEvent,
    User,
)
from app.db.models.enums import (
    AttachmentKind,
    InventoryTxnStatus,
    InventoryTxnType,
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


def serialize_material(row: Material) -> dict[str, Any]:
    default_code = (
        row.default_location.code
        if row.default_location is not None
        else row.default_stock_location
    )
    return {
        "id": row.id,
        "code": row.code,
        "name": row.name,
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
        "serialised": row.serialised,
    }


def list_materials(
    db: Session,
    *,
    q: str | None,
    limit: int,
    include_inactive: bool = False,
) -> list[dict[str, Any]]:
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
    rows = db.scalars(
        stmt.order_by(Material.name, Material.code).limit(limit)
    ).all()
    return [serialize_material(row) for row in rows]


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
        unit=payload.unit.strip(),
        active=payload.active,
        # R-04: the FK is authoritative; do not write the legacy string.
        default_stock_location=None,
        default_location_id=(
            default_location.id if default_location is not None else None
        ),
        category=_clean(payload.category),
        unit_price_minor=payload.unit_price_minor,
        hsn_sac=(payload.hsn_sac or "").strip() or None,
        gst_rate_bp=payload.gst_rate_bp,
        part_number=(payload.part_number or "").strip() or None,
        barcode=barcode,
        serialised=payload.serialised,
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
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
    if "part_number" in fields:
        row.part_number = _clean(payload.part_number)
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

    if "default_location_id" in fields or "default_stock_location" in fields:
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
        # R-04: the FK is authoritative; the legacy string stays NULL.
        row.default_stock_location = None

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise conflict(
            "BARCODE_DUPLICATE",
            "Another material already uses this barcode.",
            allowed_actions=["search_materials", "request_master_data"],
        ) from None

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


def material_with_availability(
    db: Session,
    material: Material,
    *,
    include_pricing: bool,
    location_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    data = serialize_material(material)
    if not include_pricing:
        data["unit_price_minor"] = None
        data["gst_rate_bp"] = None
    data["price_visible"] = include_pricing
    projection = availability(
        db,
        material_id=material.id,
        part=None,
        category=None,
        location_id=location_id,
        view=None,
        limit=200,
    )
    data["availability"] = projection["items"]
    data["availability_stale"] = projection["stale"]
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

    row = InventoryTransaction(
        material_id=material.id,
        ticket_id=ticket.id,
        centre_id=ticket.centre_id,
        transaction_type=payload.transaction_type,
        quantity=signed_quantity,
        unit=unit,
        reason=payload.reason,
        part_serial=part_serial,
        evidence_attachment_id=payload.evidence_attachment_id,
        status=InventoryTxnStatus.PROPOSED,
        submitted_by=actor.id,
        # R-04: the FK is authoritative; the legacy string stays NULL.
        stock_location=None,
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
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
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
    return row.stock_location or (
        material.default_stock_location if material is not None else None
    )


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
    if decision == "approve" and material is not None:
        location = _effective_location(row, material)
        projected = _on_hand(db, material, location) + _signed(row)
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


def _signed(row: InventoryTransaction) -> Decimal:
    return -row.quantity if row.transaction_type in NEGATIVE_TYPES else row.quantity


def balances(
    db: Session,
    *,
    material_id: uuid.UUID | None,
    stock_location: str | None,
) -> list[dict[str, Any]]:
    stmt = select(InventoryTransaction).where(
        InventoryTransaction.status.in_(
            [InventoryTxnStatus.APPROVED, InventoryTxnStatus.PROPOSED]
        )
    )
    if material_id is not None:
        stmt = stmt.where(InventoryTransaction.material_id == material_id)
    if stock_location:
        stmt = stmt.where(InventoryTransaction.stock_location == stock_location.strip())
    rows = db.scalars(stmt).all()

    totals: dict[tuple[uuid.UUID, str], dict[str, Any]] = {}
    for row in rows:
        material = db.get(Material, row.material_id)
        if material is None:
            continue
        location = _effective_location(row, material)
        key = (material.id, location)
        entry = totals.setdefault(
            key,
            {
                "material": material,
                "stock_location": location,
                "on_hand": Decimal("0"),
                "proposed": Decimal("0"),
                "last_activity_at": row.created_at,
            },
        )
        if row.status == InventoryTxnStatus.APPROVED:
            entry["on_hand"] += _signed(row)
        else:
            entry["proposed"] += _signed(row)
        if row.created_at > entry["last_activity_at"]:
            entry["last_activity_at"] = row.created_at

    items = [
        {
            "material_id": entry["material"].id,
            "material_code": entry["material"].code,
            "material_name": entry["material"].name,
            "unit": entry["material"].unit,
            "stock_location": entry["stock_location"],
            "on_hand": float(entry["on_hand"]),
            "proposed": float(entry["proposed"]),
            "last_activity_at": entry["last_activity_at"],
        }
        for entry in totals.values()
    ]
    items.sort(key=lambda item: (item["material_code"], item["stock_location"]))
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
        select(InventoryHold).where(InventoryHold.status == "active")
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
    if expires_at is not None:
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



def availability(
    db: Session,
    *,
    material_id: uuid.UUID | None,
    part: str | None,
    category: str | None,
    location_id: uuid.UUID | None,
    view: str | None,
    limit: int = 200,
) -> dict[str, Any]:
    """Derived availability projection (US-002 / TRD-03).

    on_hand and the new/used buckets come from approved ledger rows only;
    pending outgoing proposals reduce ``available`` but never drive it below
    zero. The projection is recomputed from the append-only ledger on every
    call (TAC-2) and therefore never reports ``stale``.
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

    location_filter: StockLocation | None = None
    if location_id is not None:
        location_filter = db.get(StockLocation, location_id)
        if location_filter is None:
            raise validation_error(
                "Unknown stock location.",
                fields=[
                    {
                        "field": "location_id",
                        "message": "Choose a location from the master.",
                    }
                ],
            )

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
    locations = {
        location.id: location
        for location in db.scalars(select(StockLocation)).all()
    }
    locations_by_code = {
        location.code.casefold(): location for location in locations.values()
    }

    # Active, unexpired holds keyed by material + location.
    hold_totals: dict[tuple[uuid.UUID, uuid.UUID], Decimal] = {}
    for hold in db.scalars(
        select(InventoryHold).where(InventoryHold.status == "active")
    ).all():
        if hold.expires_at is not None and _hold_aware(hold.expires_at) <= datetime.now(timezone.utc):
            continue
        key = (hold.material_id, hold.location_id)
        hold_totals[key] = hold_totals.get(key, Decimal("0")) + hold.quantity

    part_term = (part or "").strip().casefold()
    category_term = (category or "").strip().casefold()

    totals: dict[tuple[uuid.UUID, str], dict[str, Any]] = {}
    for row in rows:
        material = materials.get(row.material_id)
        if material is None:
            continue
        if part_term:
            haystack = " ".join(
                filter(
                    None,
                    [material.code, material.part_number, material.barcode],
                )
            ).casefold()
            if part_term not in haystack:
                continue
        if category_term and (material.category or "").casefold() != category_term:
            continue

        if row.location_id is not None and row.location_id in locations:
            code = locations[row.location_id].code
        elif material.default_location_id in locations:
            code = locations[material.default_location_id].code
        else:
            code = row.stock_location or material.default_stock_location or "Unassigned"

        if (
            location_filter is not None
            and code.casefold() != location_filter.code.casefold()
        ):
            continue

        key = (material.id, code.casefold())
        entry = totals.setdefault(
            key,
            {
                "material": material,
                "location_code": code,
                "on_hand": Decimal("0"),
                "proposed_signed": Decimal("0"),
                "new_quantity": Decimal("0"),
                "used_quantity": Decimal("0"),
                "last_activity_at": row.created_at,
            },
        )
        signed = _signed(row)
        if row.status == InventoryTxnStatus.APPROVED:
            entry["on_hand"] += signed
            if signed > 0:
                entry["new_quantity"] += signed
            else:
                entry["used_quantity"] += -signed
        else:
            entry["proposed_signed"] += signed
        if entry["last_activity_at"] is None or row.created_at > entry["last_activity_at"]:
            entry["last_activity_at"] = row.created_at

    items: list[dict[str, Any]] = []
    for entry in totals.values():
        new_quantity = entry["new_quantity"]
        used_quantity = entry["used_quantity"]
        if view == "new_for_replacement" and new_quantity <= 0:
            continue
        if view == "used_collected" and used_quantity <= 0:
            continue

        master = locations_by_code.get(entry["location_code"].casefold())
        proposed = max(Decimal("0"), -entry["proposed_signed"])
        held = hold_totals.get(
            (entry["material"].id, master.id if master is not None else None),
            Decimal("0"),
        )
        available = max(Decimal("0"), entry["on_hand"] - proposed - held)
        material = entry["material"]
        items.append(
            {
                "material_id": material.id,
                "material_code": material.code,
                "material_name": material.name,
                "part_number": material.part_number,
                "category": material.category,
                "unit": material.unit,
                "location_id": master.id if master is not None else None,
                "location_code": master.code if master is not None else entry["location_code"],
                "location_name": master.name if master is not None else entry["location_code"],
                "location_kind": master.kind if master is not None else None,
                "location_active": master.active if master is not None else None,
                "on_hand": float(entry["on_hand"]),
                "proposed": float(proposed),
                "held": float(held),
                "available": float(available),
                "new_quantity": float(new_quantity),
                "used_collected_quantity": float(used_quantity),
                "last_activity_at": entry["last_activity_at"],
            }
        )

    items.sort(key=lambda item: (item["material_code"], item["location_code"]))
    return {"items": items[:limit], "view": view, "stale": False}
