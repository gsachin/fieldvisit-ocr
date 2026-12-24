"""MW-16 / DEC-08: per-user notification inbox and admin delivery monitor.

All inbox routes resolve the acting end user via MW-13 ``require_actor`` and
scope every read/state change to ``recipient_user_id = actor.id``. Service or
workload callers without an actor fail closed with ``ACTOR_REQUIRED``.

The delivery monitor and retry are ``system_admin`` only; list responses mask
recipient phone numbers and never include outbox payloads or code ciphertext.
"""
from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api.deps import (
    ClientAuth,
    require_actor,
    require_system_admin,
)
from app.api_schemas.notifications import (
    NotificationInboxItemOut,
    NotificationInboxList,
    NotificationOutboxItemOut,
    NotificationOutboxList,
    NotificationReadAllOut,
    NotificationUnreadCountOut,
)
from app.db.session import get_db
from app.services import notifications as notifications_service

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=NotificationInboxList)
def list_notifications(
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
    status: Literal["unread", "all", "archived"] = Query(default="all"),
    cursor: str | None = Query(default=None, max_length=500),
    limit: int = Query(default=50, ge=1, le=200),
    include_dismissed: bool = Query(default=False),
):
    """List notifications addressed to the resolved actor (own rows only)."""

    assert auth.user is not None
    return notifications_service.list_inbox(
        db,
        actor=auth.user,
        status=status,
        cursor=cursor,
        limit=limit,
        include_dismissed=include_dismissed,
    )


@router.get(
    "/unread-count", response_model=NotificationUnreadCountOut
)
def get_unread_notification_count(
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """Accurate unread count for the resolved actor across all pages."""

    assert auth.user is not None
    return notifications_service.unread_notification_count(db, actor=auth.user)


@router.post("/read-all", response_model=NotificationReadAllOut)
def mark_all_notifications_read(
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """Idempotently mark every active unread notification for the actor read."""

    assert auth.user is not None
    return notifications_service.mark_all_notifications_read(db, actor=auth.user)


@router.get("/outbox", response_model=NotificationOutboxList)
def list_notification_outbox(
    _auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    template: str | None = Query(default=None, max_length=80),
    template_key: str | None = Query(default=None, max_length=80),
    date_from: str | None = Query(default=None, max_length=40),
    date_to: str | None = Query(default=None, max_length=40),
    cursor: str | None = Query(default=None, max_length=500),
    limit: int = Query(default=50, ge=1, le=200),
):
    """System-admin delivery monitor: filters, masked PII and outbox health summary."""

    return notifications_service.list_notification_outbox(
        db,
        status=status,
        template_key=template_key or template,
        date_from=date_from,
        date_to=date_to,
        cursor=cursor,
        limit=limit,
    )


@router.post(
    "/outbox/{outbox_id}/retry", response_model=NotificationOutboxItemOut
)
def retry_notification_outbox(
    outbox_id: uuid.UUID,
    request: Request,
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    """System-admin retry of a failed outbox row (audited, idempotent)."""

    assert auth.user is not None
    return notifications_service.retry_outbox_notification(
        db,
        outbox_id=outbox_id,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )


@router.post(
    "/{notification_id}/read", response_model=NotificationInboxItemOut
)
def mark_notification_read(
    notification_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """Mark one own notification read; idempotent, per-user state only."""

    assert auth.user is not None
    return notifications_service.mark_notification_read(
        db, actor=auth.user, notification_id=notification_id
    )


@router.post(
    "/{notification_id}/dismiss", response_model=NotificationInboxItemOut
)
def dismiss_notification(
    notification_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """Soft-dismiss one own notification (sets dismissed_at, never deletes)."""

    assert auth.user is not None
    return notifications_service.dismiss_notification(
        db, actor=auth.user, notification_id=notification_id
    )


@router.post(
    "/{notification_id}/restore", response_model=NotificationInboxItemOut
)
def restore_notification(
    notification_id: uuid.UUID,
    auth: ClientAuth = Depends(require_actor),
    db: Session = Depends(get_db),
):
    """Restore one own dismissed notification back into the active inbox."""

    assert auth.user is not None
    return notifications_service.restore_notification(
        db, actor=auth.user, notification_id=notification_id
    )
