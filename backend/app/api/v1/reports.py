from __future__ import annotations

import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api.deps import ClientAuth, require_actor
from app.api_schemas.reports import MaterialReportPage, VisitReportPage
from app.db.models.enums import RoleCode
from app.db.session import get_db
from app.services import identity, reports

router = APIRouter(prefix="/reports", tags=["reports"])

_ADMIN_ROLES = {
    RoleCode.SYSTEM_ADMIN.value,
    RoleCode.MASTER_DATA_ADMIN.value,
}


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
    items, next_cursor = reports.visit_report(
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
    return {"items": items, "next_cursor": next_cursor}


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
    actor, roles, is_admin, is_approver, team_user_ids = report_scope(auth, db)
    can_see_all = is_admin or RoleCode.INVENTORY_USER.value in roles
    items, next_cursor = reports.material_report(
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
    return {"items": items, "next_cursor": next_cursor}
