"""MW-16 / DEC-08: per-user notification inbox + admin delivery monitor."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field


class NotificationEntityLinkOut(BaseModel):
    entity: Literal["transaction", "ticket", "material"]
    entity_id: UUID
    href: str
    label: str


class NotificationInboxItemOut(BaseModel):
    id: UUID
    template_key: str
    event: str | None = None
    created_at: datetime
    read_at: datetime | None = None
    dismissed_at: datetime | None = None
    unread: bool = True
    title: str
    summary: str
    payload: dict[str, Any] = Field(default_factory=dict)
    entity_links: list[NotificationEntityLinkOut] = Field(default_factory=list)
    transaction_id: UUID | None = None
    ticket_id: UUID | None = None
    material_id: UUID | None = None
    current_status: str | None = None


class NotificationInboxList(BaseModel):
    items: list[NotificationInboxItemOut] = Field(default_factory=list)
    next_cursor: str | None = None
    unread_count: int = 0


class NotificationUnreadCountOut(BaseModel):
    unread_count: int = 0
    count: int = 0


class NotificationReadAllOut(BaseModel):
    marked_read: int = 0
    updated: int = 0
    unread_count: int = 0


class NotificationOutboxItemOut(BaseModel):
    id: UUID
    template_key: str
    event: str | None = None
    status: str
    attempts: int = 0
    next_attempt_at: datetime | None = None
    channel: str | None = None
    provider: str | None = None
    last_error_code: str | None = None
    created_at: datetime
    sent_at: datetime | None = None
    recipient_user_id: UUID | None = None
    recipient_name: str | None = None
    recipient_phone_masked: str | None = None


class NotificationOutboxList(BaseModel):
    items: list[NotificationOutboxItemOut] = Field(default_factory=list)
    next_cursor: str | None = None
