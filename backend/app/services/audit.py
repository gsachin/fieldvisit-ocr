from __future__ import annotations

import uuid
from typing import Any

from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session

from app.db.models import AuditLog


def record(
    db: Session,
    *,
    entity: str,
    entity_id: uuid.UUID,
    action: str,
    actor_user_id: uuid.UUID | None = None,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
    request_id: str | None = None,
) -> None:
    db.add(
        AuditLog(
            entity=entity,
            entity_id=entity_id,
            action=action,
            actor_user_id=actor_user_id,
            request_id=request_id,
            before=jsonable_encoder(before) if before is not None else None,
            after=jsonable_encoder(after) if after is not None else None,
        )
    )
