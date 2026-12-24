from __future__ import annotations

import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import ClientAuth, require_actor
from app.api.v1.reports import report_scope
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


def _export_headers(row_count: int, truncated: bool) -> dict[str, str]:
    """RM-084: expose cap/truncation metadata on both CSV and JSON exports."""
    return {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Export-Row-Count": str(row_count),
        "X-Export-Row-Cap": str(reports.EXPORT_ROW_LIMIT),
        "X-Export-Truncated": "true" if truncated else "false",
    }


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
    secure_headers = _export_headers(len(items), truncated)
    if format == "json":
        return JSONResponse(
            jsonable_encoder(
                {
                    "items": items,
                    "row_count": len(items),
                    "row_cap": reports.EXPORT_ROW_LIMIT,
                    "truncated": truncated,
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
    secure_headers = _export_headers(len(items), truncated)
    if format == "json":
        return JSONResponse(
            jsonable_encoder(
                {
                    "items": items,
                    "row_count": len(items),
                    "row_cap": reports.EXPORT_ROW_LIMIT,
                    "truncated": truncated,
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
