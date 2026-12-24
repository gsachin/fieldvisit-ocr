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
    StockCountSession,
    Ticket,
    User,
    VerificationCode,
)
from app.db.models.enums import (
    ApprovalState,
    InventoryTxnStatus,
    InventoryTxnType,
    RoleCode,
    TicketStatus,
    UserStatus,
)
from app.services import audit
from app.services.pagination import decode_cursor, encode_cursor

MAX_REPORT_ROWS = 500
REPORT_OPTIONS_LIMIT = 500


def _start(value: date) -> datetime:
    return datetime.combine(value, time.min, tzinfo=timezone.utc)


def _end_exclusive(value: date) -> datetime:
    return _start(value + timedelta(days=1))


def _validate_date_range(date_from: date | None, date_to: date | None) -> None:
    """G13/RM-067: a reversed range is a validation error, not an empty report."""
    if date_from is not None and date_to is not None and date_from > date_to:
        message = "From date must be on or before To date."
        raise validation_error(
            message,
            fields=[
                {"field": "date_from", "message": message},
                {"field": "date_to", "message": message},
            ],
        )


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
    include_summary: bool = True,
) -> tuple[list[dict[str, Any]], str | None, int, dict[str, int]]:
    _validate_date_range(date_from, date_to)
    if limit > row_limit:
        limit = row_limit

    conditions = []
    if not is_admin:
        scope_conditions = [Ticket.visitor_user_id == actor.id]
        if is_approver:
            scope_conditions.append(Ticket.manager_user_id == actor.id)
            if team_user_ids:
                scope_conditions.append(Ticket.visitor_user_id.in_(team_user_ids))
        conditions.append(or_(*scope_conditions))
    if date_from is not None:
        conditions.append(Ticket.created_at >= _start(date_from))
    if date_to is not None:
        conditions.append(Ticket.created_at < _end_exclusive(date_to))
    if district:
        conditions.append(
            func.lower(Address.district) == district.strip().casefold()
        )
    if centre_id is not None:
        conditions.append(Ticket.centre_id == centre_id)
    if engineer_id is not None:
        conditions.append(Ticket.visitor_user_id == engineer_id)
    if model_id is not None:
        conditions.append(Equipment.model_id == model_id)
    if service_type_id is not None:
        conditions.append(Ticket.service_type_id == service_type_id)
    if status:
        conditions.append(
            Ticket.status == _enum_value(TicketStatus, status, "status")
        )
    if approval_state:
        conditions.append(
            Ticket.approval_state
            == _enum_value(ApprovalState, approval_state, "approval_state")
        )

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
        .where(*conditions)
        .order_by(Ticket.created_at.desc(), Ticket.id.desc())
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

    total_count = 0
    status_counts: dict[str, int] = {}
    if include_summary:
        summary_stmt = (
            select(Ticket.status, func.count(Ticket.id))
            .select_from(Ticket)
            .join(Centre, Centre.id == Ticket.centre_id)
            .join(Address, Address.id == Centre.address_id)
            .outerjoin(Equipment, Equipment.id == Ticket.equipment_id)
            .where(*conditions)
            .group_by(Ticket.status)
        )
        raw_counts = {
            status_row.value: int(count)
            for status_row, count in db.execute(summary_stmt).all()
        }
        status_counts = {
            status_row.value: raw_counts[status_row.value]
            for status_row in TicketStatus
            if raw_counts.get(status_row.value, 0) > 0
        }
        total_count = sum(raw_counts.values())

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
    return items, next_cursor, total_count, status_counts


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
    include_summary: bool = True,
) -> tuple[list[dict[str, Any]], str | None, int, list[dict[str, Any]]]:
    _validate_date_range(date_from, date_to)
    if limit > row_limit:
        limit = row_limit

    conditions = []
    if not is_admin:
        scope_conditions = [InventoryTransaction.submitted_by == actor.id]
        if is_approver and team_user_ids:
            scope_conditions.append(
                InventoryTransaction.submitted_by.in_(team_user_ids)
            )
        conditions.append(or_(*scope_conditions))
    if date_from is not None:
        conditions.append(InventoryTransaction.created_at >= _start(date_from))
    if date_to is not None:
        conditions.append(
            InventoryTransaction.created_at < _end_exclusive(date_to)
        )
    if centre_id is not None:
        conditions.append(InventoryTransaction.centre_id == centre_id)
    if engineer_id is not None:
        conditions.append(InventoryTransaction.submitted_by == engineer_id)
    if material_id is not None:
        conditions.append(InventoryTransaction.material_id == material_id)
    if transaction_type:
        conditions.append(
            InventoryTransaction.transaction_type
            == _enum_value(InventoryTxnType, transaction_type, "transaction_type")
        )
    if status:
        conditions.append(
            InventoryTransaction.status
            == _enum_value(InventoryTxnStatus, status, "status")
        )

    stmt = (
        select(
            InventoryTransaction,
            Material.code,
            Material.name,
            Ticket.code,
            Centre.centre_name,
            User.name,
            StockCountSession.code,
        )
        .join(Material, Material.id == InventoryTransaction.material_id)
        .outerjoin(Ticket, Ticket.id == InventoryTransaction.ticket_id)
        .outerjoin(Centre, Centre.id == InventoryTransaction.centre_id)
        .join(User, User.id == InventoryTransaction.submitted_by)
        .outerjoin(
            StockCountSession,
            StockCountSession.id == InventoryTransaction.count_session_id,
        )
        .where(*conditions)
        .order_by(
            InventoryTransaction.created_at.desc(), InventoryTransaction.id.desc()
        )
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
            "reason": transaction.reason,
            "count_session_id": transaction.count_session_id,
            "count_code": count_code,
        }
        for (
            transaction,
            material_code,
            material_name,
            ticket_code,
            centre_name,
            engineer_name,
            count_code,
        ) in page
    ]
    next_cursor = (
        encode_cursor(page[-1][0].created_at, page[-1][0].id)
        if has_more and page
        else None
    )

    total_count = 0
    quantity_totals: list[dict[str, Any]] = []
    if include_summary:
        summary_stmt = (
            select(
                InventoryTransaction.unit,
                InventoryTransaction.transaction_type,
                func.count(InventoryTransaction.id),
                func.sum(InventoryTransaction.quantity),
            )
            .select_from(InventoryTransaction)
            .where(*conditions)
            .group_by(
                InventoryTransaction.unit,
                InventoryTransaction.transaction_type,
            )
            .order_by(
                InventoryTransaction.unit,
                InventoryTransaction.transaction_type,
            )
        )
        for unit, txn_type, count, quantity_sum in db.execute(summary_stmt).all():
            total_count += int(count)
            quantity_totals.append(
                {
                    "unit": unit,
                    "transaction_type": txn_type.value,
                    "quantity": round(float(quantity_sum or 0), 3),
                }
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
    return items, next_cursor, total_count, quantity_totals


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
    "reason",
    "count_session_id",
    "count_code",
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
) -> tuple[list[dict[str, Any]], str, bool]:
    items, next_cursor, _total, _counts = visit_report(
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
        include_summary=False,
    )
    truncated = next_cursor is not None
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
    return items, to_csv(VISIT_CSV_COLUMNS, items), truncated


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
) -> tuple[list[dict[str, Any]], str, bool]:
    items, next_cursor, _total, _totals = material_report(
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
        include_summary=False,
    )
    truncated = next_cursor is not None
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
    return items, to_csv(MATERIAL_CSV_COLUMNS, items), truncated


def filter_options(
    db: Session,
    *,
    actor: User,
    roles: set[str],
    is_admin: bool,
    is_approver: bool,
    team_user_ids: set[uuid.UUID] | None,
) -> dict[str, list[dict[str, Any]]]:
    """G13/RM-081: scoped option lists for report manager filters.

    Engineers are limited to users visible under the same report scope:
    administrators and inventory users (who can see all material movements)
    get all active users; reporting managers get themselves and their team;
    other roles get only themselves.
    """
    centre_rows = db.execute(
        select(
            Centre.id,
            Centre.centre_code,
            Centre.centre_name,
            Address.district,
        )
        .join(Address, Address.id == Centre.address_id)
        .order_by(func.lower(Centre.centre_name), Centre.id)
        .limit(REPORT_OPTIONS_LIMIT)
    ).all()

    engineer_stmt = select(User.id, User.name, User.employee_code).where(
        User.status == UserStatus.ACTIVE
    )
    show_all_engineers = is_admin or RoleCode.INVENTORY_USER.value in roles
    if not show_all_engineers:
        if is_approver:
            allowed = {actor.id} | set(team_user_ids or set())
        else:
            allowed = {actor.id}
        engineer_stmt = engineer_stmt.where(User.id.in_(allowed))
    engineer_rows = db.execute(
        engineer_stmt.order_by(func.lower(User.name), User.id).limit(
            REPORT_OPTIONS_LIMIT
        )
    ).all()

    material_rows = db.execute(
        select(
            Material.id,
            Material.code,
            Material.name,
            Material.unit,
            Material.active,
        )
        .order_by(func.lower(Material.name), Material.id)
        .limit(REPORT_OPTIONS_LIMIT)
    ).all()
    model_rows = db.execute(
        select(
            EquipmentModel.id,
            EquipmentModel.product_code,
            EquipmentModel.name,
            EquipmentModel.active,
        )
        .order_by(func.lower(EquipmentModel.name), EquipmentModel.id)
        .limit(REPORT_OPTIONS_LIMIT)
    ).all()
    service_type_rows = db.execute(
        select(
            ServiceType.id,
            ServiceType.code,
            ServiceType.label,
            ServiceType.active,
        )
        .order_by(func.lower(ServiceType.label), ServiceType.id)
        .limit(REPORT_OPTIONS_LIMIT)
    ).all()

    return {
        "centres": [
            {
                "id": row.id,
                "centre_code": row.centre_code,
                "centre_name": row.centre_name,
                "district": row.district,
            }
            for row in centre_rows
        ],
        "engineers": [
            {
                "id": row.id,
                "name": row.name,
                "employee_code": row.employee_code,
            }
            for row in engineer_rows
        ],
        "materials": [
            {
                "id": row.id,
                "code": row.code,
                "name": row.name,
                "unit": row.unit,
                "active": bool(row.active),
            }
            for row in material_rows
        ],
        "models": [
            {
                "id": row.id,
                "product_code": row.product_code,
                "name": row.name,
                "active": bool(row.active),
            }
            for row in model_rows
        ],
        "service_types": [
            {
                "id": row.id,
                "code": row.code,
                "label": row.label,
                "active": bool(row.active),
            }
            for row in service_type_rows
        ],
    }


