"""MDA-013: one active engineer kit per user (partial unique index).

Revision ID: 0043
Revises: 0042

Adds a partial unique index on ``stock_locations(user_id)`` where
``kind = 'engineer' AND active``. Inactive historical kits and stores/van
locations are unaffected. The migration fails with a clear message if
existing data contains duplicate active kits for the same user.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0043"
down_revision: Union[str, None] = "0042"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    duplicates = bind.execute(
        sa.text(
            "SELECT user_id, COUNT(*) AS total FROM stock_locations "
            "WHERE kind = 'engineer' AND active AND user_id IS NOT NULL "
            "GROUP BY user_id HAVING COUNT(*) > 1"
        )
    ).fetchall()
    if duplicates:
        users = ", ".join(str(row[0]) for row in duplicates)
        raise RuntimeError(
            "Cannot add unique active engineer kit index: duplicate active "
            f"engineer locations exist for user(s) {users}. Deactivate the "
            "extra kit locations first."
        )
    op.create_index(
        "ux_stock_locations_active_engineer_user",
        "stock_locations",
        ["user_id"],
        unique=True,
        sqlite_where=sa.text(
            "kind = 'engineer' AND active = 1 AND user_id IS NOT NULL"
        ),
        postgresql_where=sa.text(
            "kind = 'engineer' AND active AND user_id IS NOT NULL"
        ),
    )


def downgrade() -> None:
    op.drop_index(
        "ux_stock_locations_active_engineer_user",
        table_name="stock_locations",
    )
