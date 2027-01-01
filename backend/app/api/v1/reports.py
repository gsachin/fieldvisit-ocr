from __future__ import annotations

import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api.deps import ClientAuth, require_actor, require_roles
from app.api_schemas.reports import (
    MaterialReportPage,
    ReportFilterOptions,
    TeamReportPage,
    VisitReportPage,
)
from app.db.models.enums import RoleCode
from app.db.session import get_db
from app.services import identity, reports

router = APIRouter(prefix="/reports", tags=["reports"])

_ADMIN_ROLES = {
    RoleCode.SYSTEM_ADMIN.value,
    RoleCode.MASTER_DATA_ADMIN.value,
}

# Mirrors dashboard REPORT_VIEW_ROLES. Used for the new filter-options route;
# the existing report/export read routes remain actor-scoped pending the
# RM-072/RM-077 policy decision (documented, regression-tested).
REPORT_VIEW_ROLES = {
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.MASTER_DATA_ADMIN.value,
    RoleCode.SYSTEM_ADMIN.value,
    RoleCode.INVENTORY_USER.value,
}
require_report_viewer = require_roles(
    REPORT_VIEW_ROLES,
    "This action requires a report-viewing role.",
)


def report_scope(auth: ClientAuth, db: Session):
    """Return the resolved actor and their report visibility scope.

    ``auth`` must come from ``require_actor``: service/workload callers are
    resolved to an active user before their roles/scopes are read from the DB
    (there is no implicit global service scope).
    """
    user = auth.user
    assert user is not None
    roles = set(identity.role_codes(db, user.id))
    is_approver = RoleCode.REPORTING_MANAGER.value in roles
    team_user_ids = (
        identity.team_user_ids_for_manager(db, user.id) if is_approver else set()
    )
    return user, roles, bool(roles & _ADMIN_ROLES), is_approver, team_user_ids


def visit_scope_info(*, is_admin: bool, is_approver: bool) -> dict[str, str]:
    """MDA-284: human-readable effective scope mirroring visit_report filters."""
    if is_admin:
        return {"code": "all", "label": "All centres"}
    if is_approver:
        return {
            "code": "managed_team",
            "label": "Your records, managed tickets and team visits",
        }
    return {"code": "own", "label": "Your records"}


def material_scope_info(*, can_see_all: bool, is_approver: bool) -> dict[str, str]:
    """MDA-284: effective material-report scope (MDA-251 option B policy)."""
    if can_see_all:
        return {"code": "all", "label": "All material transactions"}
    if is_approver:
        return {
            "code": "own_team",
            "label": "Material transactions you or your team recorded",
        }
    return {"code": "own", "label": "Your records"}


@router.get("/visits", response_model=VisitReportPage)
def visit_report(
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    district: str | None = Query(default=None, max_length=120),
    centre_id: uuid.UUID | None = Query(default=None),
    engineer_id: uuid.UUID | None = Query(default=None),
    model_id: uuid.UUID | None = Query(default=None),
    service_type_id: uuid.UUID | None = Query(default=None),
    status: str | None = Query(default=None, max_length=30),
    approval_state: str | None = Query(default=None, max_length=20),
    limit: int = Query(default=100, ge=1, le=500),
    cursor: str | None = Query(default=None),
):
    actor, _roles, is_admin, is_approver, team_user_ids = report_scope(auth, db)
    items, next_cursor, total_count, status_counts = reports.visit_report(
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
        limit=limit,
        cursor=cursor,
        actor=actor,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_user_ids,
        request_id=getattr(request.state, "request_id", None),
    )
    return {
        "items": items,
        "next_cursor": next_cursor,
        "total_count": total_count,
        "status_counts": status_counts,
        "scope": visit_scope_info(
            is_admin=is_admin, is_approver=is_approver
        ),
    }


@router.get("/materials", response_model=MaterialReportPage)
def material_report(
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    centre_id: uuid.UUID | None = Query(default=None),
    engineer_id: uuid.UUID | None = Query(default=None),
    material_id: uuid.UUID | None = Query(default=None),
    transaction_type: str | None = Query(default=None, max_length=20),
    status: str | None = Query(default=None, max_length=20),
    limit: int = Query(default=100, ge=1, le=500),
    cursor: str | None = Query(default=None),
):
    """Materials report with actor-scoped visibility.

    G06/MDA-251 scope policy: ``system_admin``, ``master_data_admin`` and
    ``inventory_user`` see all material transactions. ``reporting_manager``
    sees transactions submitted by self or team members; inventory-wide
    supplier receipts, transfers and cycle-count variance adjustments submitted
    by other inventory users are excluded (view them with an inventory role).
    """

    actor, roles, is_admin, is_approver, team_user_ids = report_scope(auth, db)
    can_see_all = is_admin or RoleCode.INVENTORY_USER.value in roles
    items, next_cursor, total_count, quantity_totals = reports.material_report(
        db,
        date_from=date_from,
        date_to=date_to,
        centre_id=centre_id,
        engineer_id=engineer_id,
        material_id=material_id,
        transaction_type=transaction_type,
        status=status,
        limit=limit,
        cursor=cursor,
        actor=actor,
        is_approver=is_approver,
        is_admin=can_see_all,
        team_user_ids=team_user_ids,
        request_id=getattr(request.state, "request_id", None),
    )
    return {
        "items": items,
        "next_cursor": next_cursor,
        "total_count": total_count,
        "quantity_totals": quantity_totals,
        "scope": material_scope_info(
            can_see_all=can_see_all, is_approver=is_approver
        ),
    }


@router.get("/teams", response_model=TeamReportPage)
def team_report(
    request: Request,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=200),
    manager_role: str | None = Query(default=None, max_length=40),
    reportee_role: str | None = Query(default=None, max_length=40),
    reportee_status: str | None = Query(default=None, max_length=30),
    managed: bool | None = Query(default=None),
    has_reportees: bool | None = Query(default=None),
    warning: str | None = Query(default=None, max_length=60),
    sort: str | None = Query(default=None, max_length=30),
    order: str | None = Query(default=None, max_length=4),
    limit: int = Query(default=100, ge=1, le=500),
    cursor: str | None = Query(default=None),
):
    """Teams report: every active authenticated user sees all teams."""

    actor = auth.user
    assert actor is not None
    items, next_cursor, total_count, summary = reports.team_report(
        db,
        q=q,
        manager_role=manager_role,
        reportee_role=reportee_role,
        reportee_status=reportee_status,
        managed=managed,
        has_reportees=has_reportees,
        warning=warning,
        sort=sort,
        order=order,
        limit=limit,
        cursor=cursor,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    return {
        "items": items,
        "next_cursor": next_cursor,
        "total_count": total_count,
        "summary": summary,
        "scope": {"code": "all", "label": "All teams"},
    }


@router.get("/options", response_model=ReportFilterOptions)
def report_filter_options(
    auth: ClientAuth = Depends(require_report_viewer),
    db: Session = Depends(get_db),
):
    """G13/RM-081: scoped centre/engineer/material/model/service options."""
    actor, roles, is_admin, is_approver, team_user_ids = report_scope(auth, db)
    return reports.filter_options(
        db,
        actor=actor,
        roles=roles,
        is_admin=is_admin,
        is_approver=is_approver,
        team_user_ids=team_user_ids,
    )
