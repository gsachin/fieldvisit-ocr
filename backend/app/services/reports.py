"""FR-030: operational visit and material reports (RPT, R1.2 synchronous)."""
from __future__ import annotations

import csv
import io
import uuid
from datetime import date, datetime, time, timedelta, timezone
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.api.errors import validation_error
from app.db.models import (
    Address,
    Centre,
    Equipment,
    EquipmentModel,
    InventoryTransaction,
    Material,
    ServiceType,
    Ticket,
    User,
    VerificationCode,
)
from app.db.models.enums import (
    ApprovalState,
    InventoryTxnStatus,
    InventoryTxnType,
    TicketStatus,
)
from app.services import audit
from app.services.pagination import decode_cursor, encode_cursor

MAX_REPORT_ROWS = 500


def _start(value: date) -> datetime:
    return datetime.combine(value, time.min, tzinfo=timezone.utc)


def _end_exclusive(value: date) -> datetime:
    return _start(value + timedelta(days=1))


def _verification_label(row: VerificationCode | None) -> str:
    if row is None:
        return "not_issued"
    if row.verified_at is not None:
        return "verified"
    if row.result == "locked":
        return "locked"
    if row.expires_at is not None:
        expires = row.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if expires <= datetime.now(timezone.utc):
            return "expired"
    return row.result or "pending"


def _enum_value(enum_cls, value: str, field: str) -> str:
    try:
        return enum_cls(value).value
    except ValueError as exc:
        raise validation_error(
            f"Unknown {field.replace('_', ' ')}.",
            fields=[{"field": field, "message": f"Use a valid {field.replace('_', ' ')}."}],
        ) from exc


def _audit_report(
    db: Session,
    *,
    report: str,
    filters: dict[str, Any],
    row_count: int,
    actor: User | None,
    request_id: str | None,
) -> None:
    audit.record(
        db,
        entity="report",
        entity_id=uuid.uuid4(),
        action="report.viewed",
        actor_user_id=actor.id if actor is not None else None,
        after={"report": report, "filters": filters, "row_count": row_count},
        request_id=request_id,
    )
    db.commit()


def visit_report(
    db: Session,
    *,
    date_from: date | None,
    date_to: date | None,
    district: str | None,
    centre_id: uuid.UUID | None,
    engineer_id: uuid.UUID | None,
    model_id: uuid.UUID | None,
    service_type_id: uuid.UUID | None,
    status: str | None,
    approval_state: str | None,
    limit: int,
    cursor: str | None,
    actor: User | None,
    is_approver: bool,
    is_admin: bool,
    team_user_ids: set[uuid.UUID] | None,
    request_id: str | None = None,
    row_limit: int = MAX_REPORT_ROWS,
    audit_view: bool = True,
) -> tuple[list[dict[str, Any]], str | None]:
    if limit > row_limit:
        limit = row_limit
    stmt = (
        select(
            Ticket,
            Centre.centre_name,
            Address.district,
            User.name,
            ServiceType.label,
            Equipment.serial_number,
            Equipment.model_id,
            EquipmentModel.name,
            VerificationCode,
        )
        .join(Centre, Centre.id == Ticket.centre_id)
        .join(Address, Address.id == Centre.address_id)
        .join(User, User.id == Ticket.visitor_user_id)
        .join(ServiceType, ServiceType.id == Ticket.service_type_id)
        .outerjoin(Equipment, Equipment.id == Ticket.equipment_id)
        .outerjoin(EquipmentModel, EquipmentModel.id == Equipment.model_id)
        .outerjoin(VerificationCode, VerificationCode.ticket_id == Ticket.id)
        .order_by(Ticket.created_at.desc(), Ticket.id.desc())
    )

    if not is_admin:
        conditions = [Ticket.visitor_user_id == actor.id]
        if is_approver:
            conditions.append(Ticket.manager_user_id == actor.id)
            if team_user_ids:
                conditions.append(Ticket.visitor_user_id.in_(team_user_ids))
        stmt = stmt.where(or_(*conditions))
    if date_from is not None:
        stmt = stmt.where(Ticket.created_at >= _start(date_from))
    if date_to is not None:
        stmt = stmt.where(Ticket.created_at < _end_exclusive(date_to))
    if district:
        stmt = stmt.where(func.lower(Address.district) == district.strip().casefold())
    if centre_id is not None:
        stmt = stmt.where(Ticket.centre_id == centre_id)
    if engineer_id is not None:
        stmt = stmt.where(Ticket.visitor_user_id == engineer_id)
    if model_id is not None:
        stmt = stmt.where(Equipment.model_id == model_id)
    if service_type_id is not None:
        stmt = stmt.where(Ticket.service_type_id == service_type_id)
    if status:
        stmt = stmt.where(Ticket.status == _enum_value(TicketStatus, status, "status"))
    if approval_state:
        stmt = stmt.where(
            Ticket.approval_state
            == _enum_value(ApprovalState, approval_state, "approval_state")
        )
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                Ticket.created_at < created_at,
                and_(Ticket.created_at == created_at, Ticket.id < row_id),
            )
        )

    rows = db.execute(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]

    items = [
        {
            "ticket_id": ticket.id,
            "ticket_code": ticket.code,
            "status": ticket.status.value,
            "approval_state": ticket.approval_state.value,
            "centre_id": ticket.centre_id,
            "centre_name": centre_name,
            "district": row_district,
            "engineer_id": ticket.visitor_user_id,
            "engineer_name": engineer_name,
            "service_type": service_label,
            "model_id": equipment_model_id,
            "model_name": model_name,
            "equipment_serial": serial_number,
            "created_at": ticket.created_at,
            "completed_at": ticket.completed_at,
            "verification": _verification_label(verification),
        }
        for (
            ticket,
            centre_name,
            row_district,
            engineer_name,
            service_label,
            serial_number,
            equipment_model_id,
            model_name,
            verification,
        ) in page
    ]
    next_cursor = (
        encode_cursor(page[-1][0].created_at, page[-1][0].id)
        if has_more and page
        else None
    )
    if audit_view:
        _audit_report(
            db,
            report="visits",
            filters={
                "date_from": str(date_from) if date_from else None,
                "date_to": str(date_to) if date_to else None,
                "district": district,
                "centre_id": str(centre_id) if centre_id else None,
                "engineer_id": str(engineer_id) if engineer_id else None,
                "model_id": str(model_id) if model_id else None,
                "service_type_id": str(service_type_id) if service_type_id else None,
                "status": status,
                "approval_state": approval_state,
            },
            row_count=len(items),
            actor=actor,
            request_id=request_id,
        )
    return items, next_cursor


def material_report(
    db: Session,
    *,
    date_from: date | None,
    date_to: date | None,
    centre_id: uuid.UUID | None,
    engineer_id: uuid.UUID | None,
    material_id: uuid.UUID | None,
    transaction_type: str | None,
    status: str | None,
    limit: int,
    cursor: str | None,
    actor: User | None,
    is_approver: bool,
    is_admin: bool,
    team_user_ids: set[uuid.UUID] | None,
    request_id: str | None = None,
    row_limit: int = MAX_REPORT_ROWS,
    audit_view: bool = True,
) -> tuple[list[dict[str, Any]], str | None]:
    if limit > row_limit:
        limit = row_limit
    stmt = (
        select(
            InventoryTransaction,
            Material.code,
            Material.name,
            Ticket.code,
            Centre.centre_name,
            User.name,
        )
        .join(Material, Material.id == InventoryTransaction.material_id)
        .outerjoin(Ticket, Ticket.id == InventoryTransaction.ticket_id)
        .outerjoin(Centre, Centre.id == InventoryTransaction.centre_id)
        .join(User, User.id == InventoryTransaction.submitted_by)
        .order_by(
            InventoryTransaction.created_at.desc(), InventoryTransaction.id.desc()
        )
    )

    if not is_admin:
        conditions = [InventoryTransaction.submitted_by == actor.id]
        if is_approver and team_user_ids:
            conditions.append(InventoryTransaction.submitted_by.in_(team_user_ids))
        stmt = stmt.where(or_(*conditions))
    if date_from is not None:
        stmt = stmt.where(InventoryTransaction.created_at >= _start(date_from))
    if date_to is not None:
        stmt = stmt.where(InventoryTransaction.created_at < _end_exclusive(date_to))
    if centre_id is not None:
        stmt = stmt.where(InventoryTransaction.centre_id == centre_id)
    if engineer_id is not None:
        stmt = stmt.where(InventoryTransaction.submitted_by == engineer_id)
    if material_id is not None:
        stmt = stmt.where(InventoryTransaction.material_id == material_id)
    if transaction_type:
        stmt = stmt.where(
            InventoryTransaction.transaction_type
            == _enum_value(InventoryTxnType, transaction_type, "transaction_type")
        )
    if status:
        stmt = stmt.where(
            InventoryTransaction.status
            == _enum_value(InventoryTxnStatus, status, "status")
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

    rows = db.execute(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    items = [
        {
            "transaction_id": transaction.id,
            "ticket_id": transaction.ticket_id,
            "ticket_code": ticket_code,
            "material_id": transaction.material_id,
            "material_code": material_code,
            "material_name": material_name,
            "transaction_type": transaction.transaction_type.value,
            "quantity": float(transaction.quantity),
            "unit": transaction.unit,
            "status": transaction.status.value,
            "centre_id": transaction.centre_id,
            "centre_name": centre_name,
            "engineer_id": transaction.submitted_by,
            "engineer_name": engineer_name,
            "created_at": transaction.created_at,
            "approved_at": transaction.approved_at,
        }
        for (
            transaction,
            material_code,
            material_name,
            ticket_code,
            centre_name,
            engineer_name,
        ) in page
    ]
    next_cursor = (
        encode_cursor(page[-1][0].created_at, page[-1][0].id)
        if has_more and page
        else None
    )
    if audit_view:
        _audit_report(
            db,
            report="materials",
            filters={
                "date_from": str(date_from) if date_from else None,
                "date_to": str(date_to) if date_to else None,
                "centre_id": str(centre_id) if centre_id else None,
                "engineer_id": str(engineer_id) if engineer_id else None,
                "material_id": str(material_id) if material_id else None,
                "transaction_type": transaction_type,
                "status": status,
            },
            row_count=len(items),
            actor=actor,
            request_id=request_id,
        )
    return items, next_cursor


EXPORT_ROW_LIMIT = 10_000

VISIT_CSV_COLUMNS = [
    "ticket_code",
    "status",
    "approval_state",
    "centre_name",
    "district",
    "engineer_name",
    "service_type",
    "model_name",
    "equipment_serial",
    "created_at",
    "completed_at",
    "verification",
]

MATERIAL_CSV_COLUMNS = [
    "ticket_code",
    "material_code",
    "material_name",
    "transaction_type",
    "quantity",
    "unit",
    "status",
    "centre_name",
    "engineer_name",
    "created_at",
    "approved_at",
]


def _csv_value(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def to_csv(columns: list[str], rows: list[dict[str, Any]]) -> str:
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=columns, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow({column: _csv_value(row.get(column)) for column in columns})
    return buffer.getvalue()


def _audit_export(
    db: Session,
    *,
    report: str,
    filters: dict[str, Any],
    row_count: int,
    actor: User | None,
    request_id: str | None,
) -> None:
    audit.record(
        db,
        entity="report",
        entity_id=uuid.uuid4(),
        action="report.exported",
        actor_user_id=actor.id if actor is not None else None,
        after={
            "report": report,
            "filters": filters,
            "row_count": row_count,
            "row_cap": EXPORT_ROW_LIMIT,
        },
        request_id=request_id,
    )
    db.commit()


def export_visits(
    db: Session,
    *,
    date_from: date | None,
    date_to: date | None,
    district: str | None,
    centre_id: uuid.UUID | None,
    engineer_id: uuid.UUID | None,
    model_id: uuid.UUID | None,
    service_type_id: uuid.UUID | None,
    status: str | None,
    approval_state: str | None,
    actor: User | None,
    is_approver: bool,
    is_admin: bool,
    team_user_ids: set[uuid.UUID] | None,
    request_id: str | None = None,
) -> tuple[list[dict[str, Any]], str]:
    items, _next = visit_report(
        db,
        date_from=date_from,
        date_to=date_to,
        district=district,
        centre_id=centre_id,
        engineer_id=engineer_id,
        model_id=model_id,
        service_type_id=service_type_id,
        status=status,
        approval_state=approval_state,
        limit=EXPORT_ROW_LIMIT,
        cursor=None,
        actor=actor,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_user_ids,
        request_id=request_id,
        row_limit=EXPORT_ROW_LIMIT,
        audit_view=False,
    )
    _audit_export(
        db,
        report="visits",
        filters={
            "date_from": str(date_from) if date_from else None,
            "date_to": str(date_to) if date_to else None,
            "district": district,
            "centre_id": str(centre_id) if centre_id else None,
            "engineer_id": str(engineer_id) if engineer_id else None,
            "model_id": str(model_id) if model_id else None,
            "service_type_id": str(service_type_id) if service_type_id else None,
            "status": status,
            "approval_state": approval_state,
        },
        row_count=len(items),
        actor=actor,
        request_id=request_id,
    )
    return items, to_csv(VISIT_CSV_COLUMNS, items)


def export_materials(
    db: Session,
    *,
    date_from: date | None,
    date_to: date | None,
    centre_id: uuid.UUID | None,
    engineer_id: uuid.UUID | None,
    material_id: uuid.UUID | None,
    transaction_type: str | None,
    status: str | None,
    actor: User | None,
    is_approver: bool,
    is_admin: bool,
    team_user_ids: set[uuid.UUID] | None,
    request_id: str | None = None,
) -> tuple[list[dict[str, Any]], str]:
    items, _next = material_report(
        db,
        date_from=date_from,
        date_to=date_to,
        centre_id=centre_id,
        engineer_id=engineer_id,
        material_id=material_id,
        transaction_type=transaction_type,
        status=status,
        limit=EXPORT_ROW_LIMIT,
        cursor=None,
        actor=actor,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_user_ids,
        request_id=request_id,
        row_limit=EXPORT_ROW_LIMIT,
        audit_view=False,
    )
    _audit_export(
        db,
        report="materials",
        filters={
            "date_from": str(date_from) if date_from else None,
            "date_to": str(date_to) if date_to else None,
            "centre_id": str(centre_id) if centre_id else None,
            "engineer_id": str(engineer_id) if engineer_id else None,
            "material_id": str(material_id) if material_id else None,
            "transaction_type": transaction_type,
            "status": status,
        },
        row_count=len(items),
        actor=actor,
        request_id=request_id,
    )
    return items, to_csv(MATERIAL_CSV_COLUMNS, items)


