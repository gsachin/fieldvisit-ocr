from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any


class VisitStore:
    """Small SQLite store for synced visit records.

    The Android app treats Room as the source of truth while offline; this is
    the server-side copy used by the dashboard and the sync worker.
    """

    def __init__(self, database_path: str) -> None:
        directory = os.path.dirname(os.path.abspath(database_path))
        os.makedirs(directory, exist_ok=True)
        self._lock = threading.Lock()
        self._connection = sqlite3.connect(database_path, check_same_thread=False)
        self._connection.execute("PRAGMA journal_mode=WAL")
        self._connection.execute(
            """
            CREATE TABLE IF NOT EXISTS visits (
                id TEXT PRIMARY KEY,
                employee_id TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                payload TEXT NOT NULL
            )
            """
        )
        self._connection.commit()

    def upsert(self, visit: dict[str, Any]) -> dict[str, str]:
        now = datetime.now(timezone.utc).isoformat()
        visit_id = str(visit["id"])
        employee_id = visit.get("employee_id")
        payload = json.dumps(visit, ensure_ascii=False)

        with self._lock:
            existing = self._connection.execute(
                "SELECT created_at FROM visits WHERE id = ?", (visit_id,)
            ).fetchone()
            created_at = existing[0] if existing else now
            self._connection.execute(
                """
                INSERT INTO visits (id, employee_id, created_at, updated_at, payload)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    employee_id = excluded.employee_id,
                    updated_at = excluded.updated_at,
                    payload = excluded.payload
                """,
                (visit_id, employee_id, created_at, now, payload),
            )
            self._connection.commit()

        return {"id": visit_id, "stored_at": now}

    def list(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._connection.execute(
                "SELECT payload FROM visits ORDER BY updated_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [json.loads(row[0]) for row in rows]

    def delete(self, visit_id: str) -> bool:
        with self._lock:
            cursor = self._connection.execute(
                "DELETE FROM visits WHERE id = ?", (visit_id,)
            )
            self._connection.commit()
            return cursor.rowcount > 0

    def close(self) -> None:
        with self._lock:
            self._connection.close()
