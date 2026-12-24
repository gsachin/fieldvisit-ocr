"""G06/MDA-250: administrative recovery traceability for cycle counts.

Adds the administrator close actor, timestamp and mandatory audit note so a
submitted count stuck without an eligible second approver can be closed without
posting stock changes, with the reason preserved on the session.

Revision ID: 0047
Revises: 0046
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0047"
down_revision: Union[str, None] = "0046"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("stock_count_sessions", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "admin_closed_by",
                sa.Uuid(),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
                nullable=True,
            )
        )
        batch_op.add_column(
            sa.Column(
                "admin_closed_at",
                sa.DateTime(timezone=True),
                nullable=True,
            )
        )
        batch_op.add_column(
            sa.Column("admin_close_reason", sa.Text(), nullable=True)
        )


def downgrade() -> None:
    with op.batch_alter_table("stock_count_sessions", schema=None) as batch_op:
        batch_op.drop_column("admin_close_reason")
        batch_op.drop_column("admin_closed_at")
        batch_op.drop_column("admin_closed_by")
