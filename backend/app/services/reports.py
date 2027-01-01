"""FR-030: operational visit and material reports (RPT, R1.2 synchronous)."""
from __future__ import annotations

import base64
import csv
import io
import uuid
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, NamedTuple

from sqlalchemy import and_, case, exists, func, literal, or_, select
from sqlalchemy.orm import Session, aliased

from app.api.errors import validation_error
from app.db.models import (
    Address,
    Centre,
    Equipment,
    EquipmentModel,
    InventoryTransaction,
    Material,
    Role,
    ServiceType,
    StockCountSession,
    Team,
    TeamMember,
    Ticket,
    User,
    UserRole,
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


TEAM_WARNING_CODES = (
    "no_manager",
    "inactive_manager",
    "manager_lacks_reporting_manager_role",
    "no_reportees",
    "member_in_multiple_teams",
)
TEAM_SORT_FIELDS = (
    "team_name",
    "manager_name",
    "reportee_count",
    "created_at",
    "warnings",
)
TEAM_CSV_COLUMNS = [
    "team_name",
    "manager_name",
    "manager_roles",
    "manager_status",
    "reportee_name",
    "reportee_roles",
    "reportee_status",
    "warnings",
]


def _team_cursor(offset: int) -> str:
    return base64.urlsafe_b64encode(f"offset|{offset}".encode("utf-8")).decode(
        "ascii"
    )


def _decode_team_cursor(cursor: str) -> int:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8")
        prefix, offset_text = raw.split("|", 1)
        offset = int(offset_text)
        if prefix != "offset" or offset < 0:
            raise ValueError
        return offset
    except (ValueError, UnicodeDecodeError) as exc:
        raise validation_error(
            "Cursor is not valid.",
            fields=[
                {
                    "field": "cursor",
                    "message": "Use the next_cursor value from the previous page.",
                }
            ],
        ) from exc


def _validate_team_role(value: str | None, field: str) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    known = {role.value for role in RoleCode}
    if cleaned not in known:
        raise validation_error(
            "Unknown role filter.",
            fields=[
                {
                    "field": field,
                    "message": f"Use a valid role code for {field}.",
                }
            ],
        )
    return cleaned


def _validate_team_sort(sort: str | None, order: str | None) -> tuple[str, str]:
    resolved_sort = (sort or "team_name").strip() or "team_name"
    resolved_order = (order or "asc").strip().lower() or "asc"
    if resolved_sort not in TEAM_SORT_FIELDS:
        raise validation_error(
            "Unknown team report sort.",
            fields=[
                {
                    "field": "sort",
                    "message": "Use team_name, manager_name, reportee_count, created_at or warnings.",
                }
            ],
        )
    if resolved_order not in {"asc", "desc"}:
        raise validation_error(
            "Unknown team report sort order.",
            fields=[
                {
                    "field": "order",
                    "message": "Use asc or desc.",
                }
            ],
        )
    return resolved_sort, resolved_order


TEAM_ROLE_CHUNK_SIZE = 500


def _team_roles_by_user(
    db: Session, user_ids: set[uuid.UUID]
) -> dict[uuid.UUID, list[str]]:
    """Fetch role codes in bounded chunks so large exports stay safe."""
    mapping: dict[uuid.UUID, list[str]] = {user_id: [] for user_id in user_ids}
    if not user_ids:
        return mapping
    ordered_ids = list(user_ids)
    for start in range(0, len(ordered_ids), TEAM_ROLE_CHUNK_SIZE):
        chunk = ordered_ids[start : start + TEAM_ROLE_CHUNK_SIZE]
        rows = db.execute(
            select(UserRole.user_id, Role.code)
            .join(Role, Role.id == UserRole.role_id)
            .where(UserRole.user_id.in_(chunk))
            .order_by(Role.code)
        ).all()
        for user_id, code in rows:
            mapping.setdefault(user_id, []).append(code)
    return mapping


class _TeamQuery(NamedTuple):
    sort: str
    order: str
    manager_role: str | None
    reportee_role: str | None
    reportee_status: UserStatus | None
    managed: bool | None
    has_reportees: bool | None
    warning: str | None
    search: str | None


def _validate_team_query(
    *,
    q: str | None,
    manager_role: str | None,
    reportee_role: str | None,
    reportee_status: str | None,
    managed: bool | None,
    has_reportees: bool | None,
    warning: str | None,
    sort: str | None,
    order: str | None,
) -> _TeamQuery:
    resolved_sort, resolved_order = _validate_team_sort(sort, order)
    role_filter = _validate_team_role(manager_role, "manager_role")
    reportee_role_filter = _validate_team_role(reportee_role, "reportee_role")
    status_filter = None
    if reportee_status and reportee_status.strip():
        status_filter = _enum_value(
            UserStatus, reportee_status.strip(), "reportee_status"
        )
    warning_filter = (warning or "").strip() or None
    if warning_filter is not None and warning_filter not in TEAM_WARNING_CODES:
        raise validation_error(
            "Unknown team report warning filter.",
            fields=[
                {
                    "field": "warning",
                    "message": "Use a valid warning code.",
                }
            ],
        )
    search = (q or "").strip().casefold() or None
    return _TeamQuery(
        sort=resolved_sort,
        order=resolved_order,
        manager_role=role_filter,
        reportee_role=reportee_role_filter,
        reportee_status=status_filter,
        managed=managed,
        has_reportees=has_reportees,
        warning=warning_filter,
        search=search,
    )


def _user_status_text(status: Any) -> str:
    if status is None:
        return ""
    return status.value if hasattr(status, "value") else str(status)


def _team_reportee_membership_condition(team_source: Any, member_alias: Any) -> Any:
    return and_(
        member_alias.team_id == team_source.c.team_id,
        or_(
            team_source.c.manager_user_id.is_(None),
            member_alias.user_id != team_source.c.manager_user_id,
        ),
    )


def _team_reportee_user_conditions(
    team_source: Any, user_alias: Any, query: _TeamQuery
) -> list[Any]:
    conditions: list[Any] = []
    if query.search is not None:
        conditions.append(
            or_(
                team_source.c.team_matches_search == 1,
                func.lower(user_alias.name).contains(
                    query.search, autoescape=True
                ),
            )
        )
    if query.reportee_role is not None:
        conditions.append(
            exists(
                select(literal(1))
                .select_from(UserRole)
                .join(Role, Role.id == UserRole.role_id)
                .where(
                    UserRole.user_id == user_alias.id,
                    Role.code == query.reportee_role,
                )
            )
        )
    if query.reportee_status is not None:
        conditions.append(user_alias.status == query.reportee_status)
    return conditions


def _team_base_subquery(query: _TeamQuery) -> Any:
    """Per-team metrics computed in SQL, including warnings over full membership."""
    manager = aliased(User)
    full_member = aliased(TeamMember)
    full_user = aliased(User)
    multi_outer = aliased(TeamMember)
    multi_inner = aliased(TeamMember)
    multi_user = aliased(User)

    full_reportee_count = (
        select(func.count(full_member.user_id))
        .select_from(full_member)
        .join(full_user, full_user.id == full_member.user_id)
        .where(
            full_member.team_id == Team.id,
            or_(
                Team.manager_user_id.is_(None),
                full_member.user_id != Team.manager_user_id,
            ),
        )
        .correlate(Team)
        .scalar_subquery()
    )
    membership_count = (
        select(func.count(multi_inner.team_id))
        .select_from(multi_inner)
        .where(multi_inner.user_id == multi_outer.user_id)
        .correlate(multi_outer)
        .scalar_subquery()
    )
    has_multi_reportee = (
        select(literal(1))
        .select_from(multi_outer)
        .join(multi_user, multi_user.id == multi_outer.user_id)
        .where(
            multi_outer.team_id == Team.id,
            or_(
                Team.manager_user_id.is_(None),
                multi_outer.user_id != Team.manager_user_id,
            ),
            membership_count > 1,
        )
        .correlate(Team)
        .exists()
    )
    manager_has_reporting_role = (
        select(literal(1))
        .select_from(UserRole)
        .join(Role, Role.id == UserRole.role_id)
        .where(
            UserRole.user_id == Team.manager_user_id,
            Role.code == RoleCode.REPORTING_MANAGER.value,
        )
        .correlate(Team)
        .exists()
    )
    if query.search is not None:
        search_condition = or_(
            func.lower(Team.name).contains(query.search, autoescape=True),
            func.lower(func.coalesce(manager.name, literal(""))).contains(
                query.search, autoescape=True
            ),
        )
        team_matches_search = case((search_condition, 1), else_=0)
    else:
        team_matches_search = literal(1)

    return (
        select(
            Team.id.label("team_id"),
            Team.name.label("team_name"),
            Team.created_at.label("created_at"),
            Team.manager_user_id.label("manager_user_id"),
            manager.name.label("manager_name"),
            manager.status.label("manager_status"),
            case((manager.id.is_not(None), 1), else_=0).label("has_manager"),
            case(
                (
                    and_(
                        manager.id.is_not(None),
                        manager.status == UserStatus.ACTIVE,
                    ),
                    1,
                ),
                else_=0,
            ).label("manager_is_active"),
            case((manager_has_reporting_role, 1), else_=0).label(
                "manager_has_reporting_manager_role"
            ),
            full_reportee_count.label("full_reportee_count"),
            case((has_multi_reportee, 1), else_=0).label("has_multi_reportee"),
            team_matches_search.label("team_matches_search"),
        )
        .select_from(Team)
        .outerjoin(manager, manager.id == Team.manager_user_id)
        .subquery()
    )


def _team_enriched_subquery(query: _TeamQuery) -> Any:
    base = _team_base_subquery(query)
    visible_member = aliased(TeamMember)
    visible_user = aliased(User)
    visible_count = (
        select(func.count(visible_member.user_id))
        .select_from(visible_member)
        .join(
            visible_user,
            and_(
                visible_user.id == visible_member.user_id,
                *_team_reportee_user_conditions(base, visible_user, query),
            ),
        )
        .where(_team_reportee_membership_condition(base, visible_member))
        .correlate(base)
        .scalar_subquery()
    )
    no_manager_flag = case((base.c.has_manager == 0, 1), else_=0)
    inactive_manager_flag = case(
        (
            and_(
                base.c.has_manager == 1,
                base.c.manager_is_active == 0,
            ),
            1,
        ),
        else_=0,
    )
    lacks_role_flag = case(
        (
            and_(
                base.c.has_manager == 1,
                base.c.manager_has_reporting_manager_role == 0,
            ),
            1,
        ),
        else_=0,
    )
    no_reportees_flag = case((base.c.full_reportee_count == 0, 1), else_=0)
    multi_flag = base.c.has_multi_reportee
    warning_count = (
        no_manager_flag
        + inactive_manager_flag
        + lacks_role_flag
        + no_reportees_flag
        + multi_flag
    )
    return (
        select(
            base.c.team_id,
            base.c.team_name,
            base.c.created_at,
            base.c.manager_user_id,
            base.c.manager_name,
            base.c.manager_status,
            base.c.has_manager,
            base.c.manager_is_active,
            base.c.manager_has_reporting_manager_role,
            base.c.full_reportee_count,
            base.c.has_multi_reportee,
            base.c.team_matches_search,
            visible_count.label("visible_count"),
            no_manager_flag.label("no_manager_flag"),
            inactive_manager_flag.label("inactive_manager_flag"),
            lacks_role_flag.label("lacks_role_flag"),
            no_reportees_flag.label("no_reportees_flag"),
            multi_flag.label("multi_flag"),
            warning_count.label("warning_count"),
        ).subquery()
    )


def _team_conditions(enriched: Any, query: _TeamQuery) -> list[Any]:
    conditions: list[Any] = []
    if query.manager_role is not None:
        conditions.append(enriched.c.has_manager == 1)
        conditions.append(
            exists(
                select(literal(1))
                .select_from(UserRole)
                .join(Role, Role.id == UserRole.role_id)
                .where(
                    UserRole.user_id == enriched.c.manager_user_id,
                    Role.code == query.manager_role,
                )
                .correlate(enriched)
            )
        )
    if query.managed is not None:
        conditions.append(enriched.c.has_manager == (1 if query.managed else 0))
    if query.has_reportees is not None:
        if query.has_reportees:
            conditions.append(enriched.c.full_reportee_count > 0)
        else:
            conditions.append(enriched.c.full_reportee_count == 0)
    if query.warning is not None:
        flag_by_warning = {
            "no_manager": enriched.c.no_manager_flag,
            "inactive_manager": enriched.c.inactive_manager_flag,
            "manager_lacks_reporting_manager_role": enriched.c.lacks_role_flag,
            "no_reportees": enriched.c.no_reportees_flag,
            "member_in_multiple_teams": enriched.c.multi_flag,
        }
        conditions.append(flag_by_warning[query.warning] == 1)
    needs_visible_reportee = (
        query.reportee_role is not None or query.reportee_status is not None
    )
    if needs_visible_reportee:
        conditions.append(enriched.c.visible_count > 0)
    elif query.search is not None:
        conditions.append(
            or_(
                enriched.c.team_matches_search == 1,
                enriched.c.visible_count > 0,
            )
        )
    return conditions


def _team_order_by(enriched: Any, query: _TeamQuery) -> list[Any]:
    reverse = query.order == "desc"

    def directed(expression: Any) -> Any:
        return expression.desc() if reverse else expression.asc()

    if query.sort == "team_name":
        return [
            directed(func.lower(enriched.c.team_name)),
            directed(enriched.c.team_id),
        ]
    if query.sort == "manager_name":
        return [
            directed(
                func.coalesce(
                    func.lower(enriched.c.manager_name), literal("~")
                )
            ),
            directed(enriched.c.team_id),
        ]
    if query.sort == "reportee_count":
        return [
            directed(enriched.c.visible_count),
            directed(enriched.c.team_id),
        ]
    if query.sort == "created_at":
        if reverse:
            return [
                case(
                    (enriched.c.created_at.is_(None), 1), else_=0
                ).asc(),
                enriched.c.created_at.desc(),
                enriched.c.team_id.desc(),
            ]
        return [
            case(
                (enriched.c.created_at.is_(None), 0), else_=1
            ).asc(),
            enriched.c.created_at.asc(),
            enriched.c.team_id.asc(),
        ]
    return [
        directed(enriched.c.warning_count),
        directed(enriched.c.team_id),
    ]


def _team_warnings(row: Any) -> list[str]:
    warning_flags = (
        ("no_manager", "no_manager_flag"),
        ("inactive_manager", "inactive_manager_flag"),
        ("manager_lacks_reporting_manager_role", "lacks_role_flag"),
        ("no_reportees", "no_reportees_flag"),
        ("member_in_multiple_teams", "multi_flag"),
    )
    return [code for code, flag in warning_flags if row[flag]]


def _team_memberships_by_user(
    db: Session, user_ids: set[uuid.UUID]
) -> dict[uuid.UUID, list[tuple[uuid.UUID, str]]]:
    mapping: dict[uuid.UUID, list[tuple[uuid.UUID, str]]] = {
        user_id: [] for user_id in user_ids
    }
    if not user_ids:
        return mapping
    ordered_ids = list(user_ids)
    for start in range(0, len(ordered_ids), TEAM_ROLE_CHUNK_SIZE):
        chunk = ordered_ids[start : start + TEAM_ROLE_CHUNK_SIZE]
        rows = db.execute(
            select(TeamMember.user_id, TeamMember.team_id, Team.name)
            .join(Team, Team.id == TeamMember.team_id)
            .where(TeamMember.user_id.in_(chunk))
        ).all()
        for user_id, team_id, team_name in rows:
            mapping.setdefault(user_id, []).append((team_id, team_name))
    return mapping


def _enrich_team_rows(
    db: Session,
    enriched: Any,
    rows: list[Any],
    query: _TeamQuery,
) -> list[dict[str, Any]]:
    if not rows:
        return []
    team_ids = [row["team_id"] for row in rows]
    manager_ids = {
        row["manager_user_id"]
        for row in rows
        if row["has_manager"] == 1 and row["manager_user_id"] is not None
    }
    reportee_member = aliased(TeamMember)
    reportee_user = aliased(User)
    reportee_rows = db.execute(
        select(
            enriched.c.team_id,
            reportee_user.id.label("user_id"),
            reportee_user.name.label("name"),
            reportee_user.status.label("status"),
        )
        .select_from(enriched)
        .join(
            reportee_member,
            _team_reportee_membership_condition(enriched, reportee_member),
        )
        .join(
            reportee_user,
            and_(
                reportee_user.id == reportee_member.user_id,
                *_team_reportee_user_conditions(enriched, reportee_user, query),
            ),
        )
        .where(enriched.c.team_id.in_(team_ids))
        .order_by(
            enriched.c.team_id,
            func.lower(reportee_user.name),
            reportee_user.id,
        )
    ).all()
    reportees_by_team: dict[uuid.UUID, list[Any]] = {
        team_id: [] for team_id in team_ids
    }
    for row in reportee_rows:
        reportees_by_team.setdefault(row.team_id, []).append(row)
    reportee_ids = {row.user_id for row in reportee_rows}
    roles_by_user = _team_roles_by_user(db, manager_ids | reportee_ids)
    memberships = _team_memberships_by_user(db, reportee_ids)

    items: list[dict[str, Any]] = []
    for row in rows:
        team_id = row["team_id"]
        manager = None
        if row["has_manager"] == 1 and row["manager_user_id"] is not None:
            manager = {
                "user_id": row["manager_user_id"],
                "name": row["manager_name"],
                "status": _user_status_text(row["manager_status"]),
                "roles": roles_by_user.get(row["manager_user_id"], []),
            }
        reportees = []
        for reportee in reportees_by_team.get(team_id, []):
            other_team_names = sorted(
                name
                for other_team_id, name in memberships.get(
                    reportee.user_id, []
                )
                if other_team_id != team_id
            )
            reportees.append(
                {
                    "user_id": reportee.user_id,
                    "name": reportee.name,
                    "status": _user_status_text(reportee.status),
                    "roles": roles_by_user.get(reportee.user_id, []),
                    "other_team_names": other_team_names,
                }
            )
        items.append(
            {
                "team_id": team_id,
                "team_name": row["team_name"],
                "created_at": row["created_at"],
                "manager": manager,
                "reportees": reportees,
                "reportee_count": len(reportees),
                "warnings": _team_warnings(row),
            }
        )
    return items


def _team_summary(
    db: Session,
    enriched: Any,
    conditions: list[Any],
    query: _TeamQuery,
) -> dict[str, int]:
    row = db.execute(
        select(
            func.count(enriched.c.team_id),
            func.coalesce(
                func.sum(case((enriched.c.has_manager == 1, 1), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(case((enriched.c.has_manager == 0, 1), else_=0)),
                0,
            ),
            func.coalesce(func.sum(enriched.c.visible_count), 0),
            func.coalesce(
                func.sum(case((enriched.c.warning_count > 0, 1), else_=0)),
                0,
            ),
        ).where(*conditions)
    ).one()
    team_count = int(row[0] or 0)
    unique_reportee_count = 0
    if team_count:
        filtered = (
            select(
                enriched.c.team_id,
                enriched.c.manager_user_id,
                enriched.c.team_matches_search,
            )
            .where(*conditions)
            .subquery()
        )
        unique_member = aliased(TeamMember)
        unique_user = aliased(User)
        unique_reportee_count = int(
            db.scalar(
                select(func.count(func.distinct(unique_user.id)))
                .select_from(filtered)
                .join(
                    unique_member,
                    _team_reportee_membership_condition(filtered, unique_member),
                )
                .join(
                    unique_user,
                    and_(
                        unique_user.id == unique_member.user_id,
                        *_team_reportee_user_conditions(
                            filtered, unique_user, query
                        ),
                    ),
                )
            )
            or 0
        )
    return {
        "team_count": team_count,
        "managed_count": int(row[1] or 0),
        "unmanaged_count": int(row[2] or 0),
        "reportee_count": int(row[3] or 0),
        "unique_reportee_count": unique_reportee_count,
        "warning_count": int(row[4] or 0),
    }


def team_report(
    db: Session,
    *,
    q: str | None,
    manager_role: str | None,
    reportee_role: str | None,
    reportee_status: str | None,
    managed: bool | None,
    has_reportees: bool | None,
    warning: str | None,
    sort: str | None,
    order: str | None,
    limit: int,
    cursor: str | None,
    actor: User,
    request_id: str | None = None,
    row_limit: int = MAX_REPORT_ROWS,
    audit_view: bool = True,
) -> tuple[list[dict[str, Any]], str | None, int, dict[str, int]]:
    if limit > row_limit:
        limit = row_limit
    query = _validate_team_query(
        q=q,
        manager_role=manager_role,
        reportee_role=reportee_role,
        reportee_status=reportee_status,
        managed=managed,
        has_reportees=has_reportees,
        warning=warning,
        sort=sort,
        order=order,
    )
    enriched = _team_enriched_subquery(query)
    conditions = _team_conditions(enriched, query)
    total_count = int(
        db.scalar(
            select(func.count(enriched.c.team_id)).where(*conditions)
        )
        or 0
    )
    offset = _decode_team_cursor(cursor) if cursor else 0
    page_rows = db.execute(
        select(enriched)
        .where(*conditions)
        .order_by(*_team_order_by(enriched, query))
        .offset(offset)
        .limit(limit + 1)
    ).mappings().all()
    has_more = len(page_rows) > limit
    page_rows = list(page_rows[:limit])
    page = _enrich_team_rows(db, enriched, page_rows, query)
    next_cursor = (
        _team_cursor(offset + limit) if has_more else None
    )
    summary = _team_summary(db, enriched, conditions, query)
    if audit_view:
        _audit_report(
            db,
            report="teams",
            filters={
                "q": (q or "").strip() or None,
                "manager_role": manager_role,
                "reportee_role": reportee_role,
                "reportee_status": reportee_status,
                "managed": managed,
                "has_reportees": has_reportees,
                "warning": warning,
                "sort": sort or "team_name",
                "order": order or "asc",
            },
            row_count=len(page),
            actor=actor,
            request_id=request_id,
        )
    return page, next_cursor, total_count, summary


def export_teams(
    db: Session,
    *,
    q: str | None,
    manager_role: str | None,
    reportee_role: str | None,
    reportee_status: str | None,
    managed: bool | None,
    has_reportees: bool | None,
    warning: str | None,
    sort: str | None,
    order: str | None,
    actor: User,
    request_id: str | None = None,
) -> tuple[list[dict[str, Any]], str, bool]:
    query = _validate_team_query(
        q=q,
        manager_role=manager_role,
        reportee_role=reportee_role,
        reportee_status=reportee_status,
        managed=managed,
        has_reportees=has_reportees,
        warning=warning,
        sort=sort,
        order=order,
    )
    enriched = _team_enriched_subquery(query)
    conditions = _team_conditions(enriched, query)
    filtered_teams = select(enriched).where(*conditions).subquery()
    reportee_member = aliased(TeamMember)
    reportee_user = aliased(User)
    visible_reportees = (
        select(
            filtered_teams.c.team_id.label("team_id"),
            reportee_user.id.label("reportee_user_id"),
            reportee_user.name.label("reportee_name"),
            reportee_user.status.label("reportee_status"),
        )
        .select_from(filtered_teams)
        .join(
            reportee_member,
            _team_reportee_membership_condition(
                filtered_teams, reportee_member
            ),
        )
        .join(
            reportee_user,
            and_(
                reportee_user.id == reportee_member.user_id,
                *_team_reportee_user_conditions(
                    filtered_teams, reportee_user, query
                ),
            ),
        )
        .subquery()
    )
    rows = db.execute(
        select(
            filtered_teams.c.team_id,
            filtered_teams.c.team_name,
            filtered_teams.c.manager_user_id,
            filtered_teams.c.manager_name,
            filtered_teams.c.manager_status,
            filtered_teams.c.has_manager,
            filtered_teams.c.no_manager_flag,
            filtered_teams.c.inactive_manager_flag,
            filtered_teams.c.lacks_role_flag,
            filtered_teams.c.no_reportees_flag,
            filtered_teams.c.multi_flag,
            visible_reportees.c.reportee_user_id,
            visible_reportees.c.reportee_name,
            visible_reportees.c.reportee_status,
        )
        .select_from(filtered_teams)
        .outerjoin(
            visible_reportees,
            visible_reportees.c.team_id == filtered_teams.c.team_id,
        )
        .order_by(
            *_team_order_by(filtered_teams, query),
            func.lower(visible_reportees.c.reportee_name).asc(),
            visible_reportees.c.reportee_user_id.asc(),
        )
        .limit(EXPORT_ROW_LIMIT + 1)
    ).mappings().all()
    truncated = len(rows) > EXPORT_ROW_LIMIT
    rows = list(rows[:EXPORT_ROW_LIMIT])
    manager_ids = {
        row["manager_user_id"]
        for row in rows
        if row["has_manager"] == 1 and row["manager_user_id"] is not None
    }
    reportee_ids = {
        row["reportee_user_id"]
        for row in rows
        if row["reportee_user_id"] is not None
    }
    roles_by_user = _team_roles_by_user(db, manager_ids | reportee_ids)
    items: list[dict[str, Any]] = []
    for row in rows:
        warnings = _team_warnings(row)
        has_manager = row["has_manager"] == 1
        base = {
            "team_name": row["team_name"],
            "manager_name": row["manager_name"] if has_manager else None,
            "manager_roles": (
                "; ".join(roles_by_user.get(row["manager_user_id"], []))
                if has_manager
                else None
            ),
            "manager_status": (
                _user_status_text(row["manager_status"])
                if has_manager
                else None
            ),
            "warnings": "; ".join(warnings) or None,
        }
        reportee_id = row["reportee_user_id"]
        if reportee_id is None:
            items.append(
                {
                    **base,
                    "reportee_name": None,
                    "reportee_roles": None,
                    "reportee_status": None,
                }
            )
            continue
        items.append(
            {
                **base,
                "reportee_name": row["reportee_name"],
                "reportee_roles": "; ".join(
                    roles_by_user.get(reportee_id, [])
                ),
                "reportee_status": _user_status_text(row["reportee_status"]),
            }
        )
    _audit_export(
        db,
        report="teams",
        filters={
            "q": (q or "").strip() or None,
            "manager_role": manager_role,
            "reportee_role": reportee_role,
            "reportee_status": reportee_status,
            "managed": managed,
            "has_reportees": has_reportees,
            "warning": warning,
            "sort": sort or "team_name",
            "order": order or "asc",
        },
        row_count=len(items),
        actor=actor,
        request_id=request_id,
    )
    return items, to_csv(TEAM_CSV_COLUMNS, items), truncated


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


