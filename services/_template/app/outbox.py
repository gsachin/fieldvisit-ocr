from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Callable

from sqlalchemy import JSON, DateTime, Integer, String, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.db import Base

Publisher = Callable[[str, dict[str, Any]], None]


class OutboxEvent(Base):
    __tablename__ = "outbox_events"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    event_type: Mapped[str] = mapped_column(String(120), index=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


def enqueue(db: Session, event_type: str, payload: dict[str, Any]) -> OutboxEvent:
    event = OutboxEvent(event_type=event_type, payload=payload, status="pending")
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def dispatch(db: Session, publisher: Publisher, limit: int = 100) -> int:
    """Publish pending events exactly once per row.

    The template uses a simple row-level state transition. A production service
    adds a lease/`FOR UPDATE SKIP LOCKED` and a retry/DLQ policy.
    """

    rows = db.scalars(
        select(OutboxEvent)
        .where(OutboxEvent.status == "pending")
        .order_by(OutboxEvent.created_at)
        .limit(limit)
    ).all()
    sent = 0
    for row in rows:
        try:
            publisher(row.event_type, row.payload)
        except Exception:
            row.attempts += 1
            db.commit()
            continue
        row.status = "sent"
        row.sent_at = datetime.now(timezone.utc)
        row.attempts += 1
        db.commit()
        sent += 1
    return sent
