"""MW-11: audit read API schemas (role-masked history)."""
from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field


class AuditEventOut(BaseModel):
    id: UUID
    created_at: datetime
    entity: str
    entity_id: UUID
    action: str
    actor_user_id: UUID | None = None
    actor_name: str | None = None
    actor_phone_masked: str | None = None
    actor_roles: list[str] = Field(default_factory=list)
    before: dict[str, Any] | None = None
    after: dict[str, Any] | None = None
    request_id: str | None = None
    summary: str
    price_visible: bool = False
    cost_visible: bool = False


class AuditEventList(BaseModel):
    items: list[AuditEventOut] = Field(default_factory=list)
    next_cursor: str | None = None
