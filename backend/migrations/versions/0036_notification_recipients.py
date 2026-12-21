"""MW-10/DEC-08: approval notification recipients, dedupe and routing flags.

Revision ID: 0036
Revises: 0035

Extends ``notifications_outbox`` with recipient user/phone, event and unique
dedupe key (and makes legacy phone nullable), and adds submission-time
override/no-approver flags to ``inventory_transactions``. Existing outbox rows
remain legacy phone-only and dispatchable; existing transactions default to
false.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0036"
down_revision: Union[str, None] = "0035"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("notifications_outbox", schema=None) as batch_op:
        batch_op.alter_column(
            "phone", existing_type=sa.String(length=20), nullable=True
        )
        batch_op.add_column(sa.Column("event", sa.String(length=80), nullable=True))
        batch_op.add_column(
            sa.Column("recipient_user_id", sa.Uuid(), nullable=True)
        )
        batch_op.add_column(
            sa.Column("recipient_phone", sa.String(length=20), nullable=True)
        )
        batch_op.add_column(
            sa.Column("dedupe_key", sa.String(length=200), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_notifications_outbox_recipient_user_id",
            "users",
            ["recipient_user_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(
            "ix_notifications_outbox_event", ["event"]
        )
        batch_op.create_index(
            "ix_notifications_outbox_recipient_user_id",
            ["recipient_user_id"],
        )
        batch_op.create_unique_constraint(
            "uq_notifications_outbox_dedupe_key", ["dedupe_key"]
        )
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "override_required",
                sa.Boolean(),
                nullable=False,
                server_default="0",
            )
        )
        batch_op.add_column(
            sa.Column(
                "no_approver_available",
                sa.Boolean(),
                nullable=False,
                server_default="0",
            )
        )


def downgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_column("no_approver_available")
        batch_op.drop_column("override_required")
    bind = op.get_bind()
    bind.execute(
        sa.text(
            "UPDATE notifications_outbox "
            "SET phone = COALESCE(phone, recipient_phone, '') "
            "WHERE phone IS NULL"
        )
    )
    with op.batch_alter_table("notifications_outbox", schema=None) as batch_op:
        batch_op.drop_constraint(
            "uq_notifications_outbox_dedupe_key", type_="unique"
        )
        batch_op.drop_index("ix_notifications_outbox_recipient_user_id")
        batch_op.drop_index("ix_notifications_outbox_event")
        batch_op.drop_constraint(
            "fk_notifications_outbox_recipient_user_id", type_="foreignkey"
        )
        batch_op.drop_column("dedupe_key")
        batch_op.drop_column("recipient_phone")
        batch_op.drop_column("recipient_user_id")
        batch_op.drop_column("event")
        batch_op.alter_column(
            "phone", existing_type=sa.String(length=20), nullable=False
        )
