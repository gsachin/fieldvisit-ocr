"""MW-11 / MW-14 / DEC-07: audit read API and safe CSV export.

* ``GET /v1/audit`` and ``GET /v1/audit/export`` are the global viewer/export
  gate (MASTER_DATA_ROLES: system_admin all entities; master_data_admin
  material/stock/import/master-data entities).
* ``GET /v1/audit/entities/{entity}/{entity_id}`` remains the MW-11 per-entity
  history endpoint for INVENTORY_ROLES tabs.

Reads are masked with the MW-05 pricing visibility rule; only the export
writes an ``audit.exported`` event. No edit/delete endpoints exist.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Path, Query, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import (
    ClientAuth,
    require_inventory,
    require_master_data,
)
from app.api_schemas.audit import AuditEventList
from app.db.session import get_db
from app.services import inventory as inventory_service

router = APIRouter(tags=["audit"])

_EXPORT_RESPONSES = {
    200: {
        "description": "Filtered, role-masked audit events as safe CSV.",
        "content": {"text/csv": {"schema": {"type": "string"}}},
    }
}


@router.get("/audit", response_model=AuditEventList)
def list_audit_events(
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
    entity: str | None = Query(default=None, max_length=60),
    entity_id: uuid.UUID | None = Query(default=None),
    action: str | None = Query(default=None, max_length=80),
    actor: str | None = Query(default=None, max_length=120),
    actor_user_id: uuid.UUID | None = Query(default=None),
    actor_phone: str | None = Query(default=None, max_length=40),
    reason: str | None = Query(default=None, max_length=200),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    cursor: str | None = Query(default=None, max_length=500),
    limit: int = Query(default=50, ge=1, le=200),
):
    """Global role-masked audit viewer listing (MW-14)."""

    assert auth.user is not None
    return inventory_service.list_audit_events(
        db,
        actor=auth.user,
        entity=entity,
        entity_id=entity_id,
        action=action,
        actor_filter=actor,
        actor_user_id=actor_user_id,
        actor_phone=actor_phone,
        reason=reason,
        date_from=date_from,
        date_to=date_to,
        cursor=cursor,
        limit=limit,
        global_scope=True,
    )


@router.get(
    "/audit/export",
    response_class=Response,
    responses=_EXPORT_RESPONSES,
)
def export_audit_events(
    request: Request,
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
    entity: str | None = Query(default=None, max_length=60),
    entity_id: uuid.UUID | None = Query(default=None),
    action: str | None = Query(default=None, max_length=80),
    actor: str | None = Query(default=None, max_length=120),
    actor_user_id: uuid.UUID | None = Query(default=None),
    actor_phone: str | None = Query(default=None, max_length=40),
    reason: str | None = Query(default=None, max_length=200),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
):
    """MW-14/DEC-07: safe CSV export (max 10,000 rows, no silent truncation)."""

    assert auth.user is not None
    csv_text, _row_count = inventory_service.export_audit_events(
        db,
        actor=auth.user,
        entity=entity,
        entity_id=entity_id,
        action=action,
        actor_filter=actor,
        actor_user_id=actor_user_id,
        actor_phone=actor_phone,
        reason=reason,
        date_from=date_from,
        date_to=date_to,
        request_id=getattr(request.state, "request_id", None),
    )
    filename = (
        "audit-"
        f"{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}.csv"
    )
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get(
    "/audit/entities/{entity}/{entity_id}",
    response_model=AuditEventList,
)
def list_entity_audit_events(
    entity: str = Path(..., min_length=1, max_length=60),
    entity_id: uuid.UUID = Path(...),
    auth: ClientAuth = Depends(require_inventory),
    db: Session = Depends(get_db),
    action: str | None = Query(default=None, max_length=80),
    actor: str | None = Query(default=None, max_length=120),
    actor_user_id: uuid.UUID | None = Query(default=None),
    actor_phone: str | None = Query(default=None, max_length=40),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    cursor: str | None = Query(default=None, max_length=500),
    limit: int = Query(default=50, ge=1, le=200),
):
    """Entity history convenience endpoint (material history includes
    related movement/hold/transfer/balance audit rows)."""

    assert auth.user is not None
    return inventory_service.list_audit_events(
        db,
        actor=auth.user,
        entity=entity,
        entity_id=entity_id,
        action=action,
        actor_filter=actor,
        actor_user_id=actor_user_id,
        actor_phone=actor_phone,
        date_from=date_from,
        date_to=date_to,
        cursor=cursor,
        limit=limit,
        include_related=(entity == "material"),
        global_scope=False,
    )
