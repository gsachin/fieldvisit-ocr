from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.api.errors import conflict, not_found, validation_error
from app.api_schemas.inventory import MaterialCreate, MaterialTxnCreate
from app.db.models import (
    Attachment,
    CommercialRelease,
    InventoryTransaction,
    Material,
    PartsRelease,
    Ticket,
    TicketEvent,
    User,
)
from app.db.models.enums import (
    AttachmentKind,
    InventoryTxnStatus,
    InventoryTxnType,
    TicketStatus,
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


def serialize_material(row: Material) -> dict[str, Any]:
    return {
        "id": row.id,
        "code": row.code,
        "name": row.name,
        "unit": row.unit,
        "active": row.active,
        "default_stock_location": row.default_stock_location,
        "unit_price_minor": row.unit_price_minor,
        "hsn_sac": row.hsn_sac,
        "gst_rate_bp": row.gst_rate_bp,
        "part_number": row.part_number,
        "barcode": row.barcode,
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
    row = Material(
        code=code,
        name=payload.name.strip(),
        unit=payload.unit.strip(),
        active=payload.active,
        default_stock_location=(payload.default_stock_location or "").strip() or None,
        unit_price_minor=payload.unit_price_minor,
        hsn_sac=(payload.hsn_sac or "").strip() or None,
        gst_rate_bp=payload.gst_rate_bp,
        part_number=(payload.part_number or "").strip() or None,
        barcode=(payload.barcode or "").strip() or None,
    )
    db.add(row)
    db.flush()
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
        "stock_location": row.stock_location,
        "parts_release_id": row.parts_release_id,
        "created_at": row.created_at,
    }


def get_transaction(db: Session, transaction_id: uuid.UUID) -> InventoryTransaction:
    row = db.get(InventoryTransaction, transaction_id)
    if row is None:
        raise not_found("Inventory transaction")
    return row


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

    signed_quantity = Decimal(str(payload.quantity))
    if (
        payload.transaction_type is InventoryTxnType.ADJUSTMENT
        and payload.direction == "decrease"
    ):
        signed_quantity = -signed_quantity

    row = InventoryTransaction(
        material_id=material.id,
        ticket_id=ticket.id,
        transaction_type=payload.transaction_type,
        quantity=signed_quantity,
        unit=unit,
        reason=payload.reason,
        evidence_attachment_id=payload.evidence_attachment_id,
        status=InventoryTxnStatus.PROPOSED,
        submitted_by=actor.id,
        stock_location=(
            (payload.stock_location or "").strip()
            or material.default_stock_location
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
    db.flush()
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


def _effective_location(row: InventoryTransaction, material: Material | None) -> str:
    return (
        row.stock_location
        or (material.default_stock_location if material is not None else None)
        or "Unassigned"
    )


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
    if decision == "approve" and material is not None:
        location = _effective_location(row, material)
        projected = _on_hand(db, material, location) + _signed(row)
        if _signed(row) < 0 and projected < 0:
            raise conflict(
                "NEGATIVE_STOCK_BLOCKED",
                (
                    f"This movement would take {material.code} below zero at "
                    f"{location}. Record opening stock or reduce the quantity."
                ),
                allowed_actions=["record_opening_stock", "adjust_quantity"],
            )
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
        action=f"inventory.{decision}",
        actor_user_id=reviewer.id,
        before=before,
        after={"status": row.status.value, "comment": comment},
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
        location = row.stock_location or material.default_stock_location or "Unassigned"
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
