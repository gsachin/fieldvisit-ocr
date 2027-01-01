from __future__ import annotations

import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import ClientAuth, require_actor
from app.api.v1.reports import (
    material_scope_info,
    report_scope,
    visit_scope_info,
)
from app.db.models.enums import RoleCode
from app.db.session import get_db
from app.services import reports

router = APIRouter(prefix="/exports", tags=["reports"])

_EXPORT_RESPONSES = {
    200: {
        "description": "CSV download or a JSON preview of the same rows.",
        "content": {
            "text/csv": {"schema": {"type": "string"}},
            "application/json": {"schema": {"type": "object"}},
        },
    }
}


def _filename(
    kind: str,
    date_from: date | None,
    date_to: date | None,
    extension: str = "csv",
) -> str:
    start = date_from.isoformat() if date_from else "all"
    end = date_to.isoformat() if date_to else "all"
    return f"{kind}-{start}-{end}.{extension}"


def _undated_filename(kind: str, extension: str = "csv") -> str:
    """Teams has no date filter, so its download filename has no date segment."""
    return f"{kind}.{extension}"


def _export_headers(
    row_count: int, truncated: bool, scope: dict[str, str] | None = None
) -> dict[str, str]:
    """RM-084: expose cap/truncation metadata on both CSV and JSON exports."""
    headers = {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Export-Row-Count": str(row_count),
        "X-Export-Row-Cap": str(reports.EXPORT_ROW_LIMIT),
        "X-Export-Truncated": "true" if truncated else "false",
    }
    if scope is not None:
        # MDA-284: effective actor scope travels with the exported rows.
        headers["X-Export-Scope"] = scope["code"]
        headers["X-Export-Scope-Label"] = scope["label"]
    return headers


@router.get("/visits", response_class=Response, responses=_EXPORT_RESPONSES)
def export_visits(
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
    format: Literal["csv", "json"] = Query(default="csv"),
):
    actor, _roles, is_admin, is_approver, team_user_ids = report_scope(auth, db)
    items, csv_text, truncated = reports.export_visits(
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
        actor=actor,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_user_ids,
        request_id=getattr(request.state, "request_id", None),
    )
    scope = visit_scope_info(is_admin=is_admin, is_approver=is_approver)
    secure_headers = _export_headers(len(items), truncated, scope)
    if format == "json":
        return JSONResponse(
            jsonable_encoder(
                {
                    "items": items,
                    "row_count": len(items),
                    "row_cap": reports.EXPORT_ROW_LIMIT,
                    "truncated": truncated,
                    "scope": scope,
                }
            ),
            headers={
                "Content-Disposition": (
                    f'attachment; filename="'
                    f'{_filename("visits", date_from, date_to, "json")}"'
                ),
                **secure_headers,
            },
        )
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{_filename("visits", date_from, date_to)}"',
            **secure_headers,
        },
    )


@router.get("/teams", response_class=Response, responses=_EXPORT_RESPONSES)
def export_teams(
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
    format: Literal["csv", "json"] = Query(default="csv"),
):
    """Teams export: flattened one row per reportee, authenticated users only."""

    actor = auth.user
    assert actor is not None
    items, csv_text, truncated = reports.export_teams(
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
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    scope = {"code": "all", "label": "All teams"}
    secure_headers = _export_headers(len(items), truncated, scope)
    if format == "json":
        return JSONResponse(
            jsonable_encoder(
                {
                    "items": items,
                    "row_count": len(items),
                    "row_cap": reports.EXPORT_ROW_LIMIT,
                    "truncated": truncated,
                    "scope": scope,
                }
            ),
            headers={
                "Content-Disposition": (
                    f'attachment; filename="{_undated_filename("teams", "json")}"'
                ),
                **secure_headers,
            },
        )
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{_undated_filename("teams")}"',
            **secure_headers,
        },
    )


@router.get("/materials", response_class=Response, responses=_EXPORT_RESPONSES)
def export_materials(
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
    format: Literal["csv", "json"] = Query(default="csv"),
):
    """Materials export using the same actor scope as the Materials report.

    G06/MDA-251 scope policy: ``reporting_manager`` exports only material
    transactions submitted by self or team members; inventory-wide supplier
    receipts, transfers and cycle-count adjustments submitted by other
    inventory users are excluded. Admin/inventory roles export all rows.
    """

    actor, roles, is_admin, is_approver, team_user_ids = report_scope(auth, db)
    can_see_all = is_admin or RoleCode.INVENTORY_USER.value in roles
    items, csv_text, truncated = reports.export_materials(
        db,
        date_from=date_from,
        date_to=date_to,
        centre_id=centre_id,
        engineer_id=engineer_id,
        material_id=material_id,
        transaction_type=transaction_type,
        status=status,
        actor=actor,
        is_approver=is_approver,
        is_admin=can_see_all,
        team_user_ids=team_user_ids,
        request_id=getattr(request.state, "request_id", None),
    )
    scope = material_scope_info(
        can_see_all=can_see_all, is_approver=is_approver
    )
    secure_headers = _export_headers(len(items), truncated, scope)
    if format == "json":
        return JSONResponse(
            jsonable_encoder(
                {
                    "items": items,
                    "row_count": len(items),
                    "row_cap": reports.EXPORT_ROW_LIMIT,
                    "truncated": truncated,
                    "scope": scope,
                }
            ),
            headers={
                "Content-Disposition": (
                    f'attachment; filename="'
                    f'{_filename("materials", date_from, date_to, "json")}"'
                ),
                **secure_headers,
            },
        )
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{_filename("materials", date_from, date_to)}"',
            **secure_headers,
        },
    )
