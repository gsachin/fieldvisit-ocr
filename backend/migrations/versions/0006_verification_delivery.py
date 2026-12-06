"""add verification customer-delivery state and outbox receipt columns

Revision ID: 0006
Revises: 0005

D-04 Phase 0: codes issued in customer mode are delivered to the centre
contact (see docs/sdlc/24-d04-customer-code-delivery-scope.md). The code
itself is stored on the outbox row only as AES-GCM ciphertext
(`code_ciphertext`), purged by the dispatcher on any terminal status;
historical pending rows keep NULL receipt columns (channel "unknown" rows
from pilot templates are not backfilled or sent).
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("verification_codes", schema=None) as batch_op:
        batch_op.add_column(sa.Column("delivery_channel", sa.String(length=20), nullable=True))
        batch_op.add_column(
            sa.Column(
                "delivery_status",
                sa.String(length=20),
                nullable=False,
                server_default="not_applicable",
            )
        )
        batch_op.add_column(sa.Column("masked_recipient", sa.String(length=20), nullable=True))
        batch_op.add_column(
            sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True)
        )
    with op.batch_alter_table("notifications_outbox", schema=None) as batch_op:
        batch_op.add_column(sa.Column("channel", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("provider", sa.String(length=40), nullable=True))
        batch_op.add_column(
            sa.Column("provider_message_id", sa.String(length=120), nullable=True)
        )
        batch_op.add_column(sa.Column("code_ciphertext", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("code_key_id", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("last_error_code", sa.String(length=80), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("notifications_outbox", schema=None) as batch_op:
        batch_op.drop_column("last_error_code")
        batch_op.drop_column("code_key_id")
        batch_op.drop_column("code_ciphertext")
        batch_op.drop_column("provider_message_id")
        batch_op.drop_column("provider")
        batch_op.drop_column("channel")
    with op.batch_alter_table("verification_codes", schema=None) as batch_op:
        batch_op.drop_column("delivered_at")
        batch_op.drop_column("masked_recipient")
        batch_op.drop_column("delivery_status")
        batch_op.drop_column("delivery_channel")
