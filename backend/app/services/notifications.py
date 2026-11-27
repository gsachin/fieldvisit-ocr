from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import NotificationOutbox
from app.db.models.enums import NotificationStatus


def outbox_age_seconds(db: Session) -> float:
    """Age of the oldest pending outbox row, used by the NTF freshness SLO."""
    oldest = db.scalar(
        select(NotificationOutbox.created_at)
        .where(NotificationOutbox.status == NotificationStatus.PENDING)
        .order_by(NotificationOutbox.created_at)
        .limit(1)
    )
    if oldest is None:
        return 0.0
    if oldest.tzinfo is None:
        oldest = oldest.replace(tzinfo=timezone.utc)
    return max(0.0, (datetime.now(timezone.utc) - oldest).total_seconds())


def enqueue(
    db: Session,
    *,
    phone: str,
    template_key: str,
    payload: dict[str, Any],
) -> NotificationOutbox:
    row = NotificationOutbox(phone=phone, template_key=template_key, payload=payload)
    db.add(row)
    return row
