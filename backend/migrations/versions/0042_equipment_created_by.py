"""G10/MDA-292: record who created equipment for review queue context.

Revision ID: 0042
Revises: 0041

Adds nullable ``created_by`` to ``equipment`` (FK users.id, SET NULL) and
backfills existing rows from the earliest ``equipment.created`` audit row when
available. Rows without a matching audit entry stay null.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0042"
down_revision: Union[str, None] = "0041"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("equipment", schema=None) as batch_op:
        batch_op.add_column(sa.Column("created_by", sa.Uuid(), nullable=True))
        batch_op.create_index(
            "ix_equipment_created_by",
            ["created_by"],
            unique=False,
        )
        batch_op.create_foreign_key(
            "fk_equipment_created_by_users",
            "users",
            ["created_by"],
            ["id"],
            ondelete="SET NULL",
        )
    op.execute(
        """
        UPDATE equipment
        SET created_by = (
            SELECT audit_log.actor_user_id
            FROM audit_log
            WHERE audit_log.entity = 'equipment'
              AND audit_log.entity_id = equipment.id
              AND audit_log.action = 'equipment.created'
              AND audit_log.actor_user_id IS NOT NULL
            ORDER BY audit_log.created_at ASC
            LIMIT 1
        )
        WHERE created_by IS NULL
        """
    )


def downgrade() -> None:
    with op.batch_alter_table("equipment", schema=None) as batch_op:
        batch_op.drop_constraint(
            "fk_equipment_created_by_users",
            type_="foreignkey",
        )
        batch_op.drop_index("ix_equipment_created_by")
        batch_op.drop_column("created_by")
