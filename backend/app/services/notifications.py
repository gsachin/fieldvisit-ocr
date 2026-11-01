from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.db.models import NotificationOutbox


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
