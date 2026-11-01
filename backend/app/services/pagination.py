from __future__ import annotations

import base64
import uuid
from datetime import datetime

from app.api.errors import validation_error


def encode_cursor(created_at: datetime, row_id: uuid.UUID) -> str:
    return base64.urlsafe_b64encode(
        f"{created_at.isoformat()}|{row_id}".encode("utf-8")
    ).decode("ascii")


def decode_cursor(cursor: str) -> tuple[datetime, uuid.UUID]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8")
        created_at, row_id = raw.rsplit("|", 1)
        return datetime.fromisoformat(created_at), uuid.UUID(row_id)
    except (ValueError, UnicodeDecodeError) as exc:
        raise validation_error(
            "Cursor is not valid.",
            fields=[
                {
                    "field": "cursor",
                    "message": "Use the next_cursor value from the previous page.",
                }
            ],
        ) from exc
