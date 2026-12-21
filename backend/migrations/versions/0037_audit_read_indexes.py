"""MW-11/DEC-07: audit read indexes.

Revision ID: 0037
Revises: 0036

Adds indexes used by the audit read API: entity+entity_id+created_at, action
and actor_user_id. No audit rows are rewritten; created_at is already indexed.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0037"
down_revision: Union[str, None] = "0036"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "ix_audit_log_entity_entity_created",
        "audit_log",
        ["entity", "entity_id", "created_at"],
    )
    op.create_index("ix_audit_log_action", "audit_log", ["action"])
    op.create_index("ix_audit_log_actor_user_id", "audit_log", ["actor_user_id"])


def downgrade() -> None:
    op.drop_index("ix_audit_log_actor_user_id", table_name="audit_log")
    op.drop_index("ix_audit_log_action", table_name="audit_log")
    op.drop_index(
        "ix_audit_log_entity_entity_created", table_name="audit_log"
    )
