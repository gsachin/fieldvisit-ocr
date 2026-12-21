"""MW-16/DEC-08: per-user notification inbox read/dismiss state.

Revision ID: 0039
Revises: 0038

Adds ``notification_inbox_states`` keyed by (notification_id, user_id) with
soft read_at/dismissed_at timestamps. Existing MW-10 per-recipient outbox rows
appear as unread with no fabricated historical state; legacy phone-only rows
(recipient_user_id NULL) stay out of user inboxes.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0039"
down_revision: Union[str, None] = "0038"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "notification_inbox_states",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("notification_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("dismissed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["notification_id"],
            ["notifications_outbox.id"],
            name="fk_notification_inbox_states_notification_id_notifications_outbox",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_notification_inbox_states_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_notification_inbox_states"),
        sa.UniqueConstraint(
            "notification_id",
            "user_id",
            name="uq_notification_inbox_states_notification_user",
        ),
    )
    op.create_index(
        "ix_notification_inbox_states_notification_id",
        "notification_inbox_states",
        ["notification_id"],
    )
    op.create_index(
        "ix_notification_inbox_states_user_id",
        "notification_inbox_states",
        ["user_id"],
    )
    op.create_index(
        "ix_notification_inbox_states_user_state",
        "notification_inbox_states",
        ["user_id", "read_at", "dismissed_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_notification_inbox_states_user_state",
        table_name="notification_inbox_states",
    )
    op.drop_index(
        "ix_notification_inbox_states_user_id",
        table_name="notification_inbox_states",
    )
    op.drop_index(
        "ix_notification_inbox_states_notification_id",
        table_name="notification_inbox_states",
    )
    op.drop_table("notification_inbox_states")
