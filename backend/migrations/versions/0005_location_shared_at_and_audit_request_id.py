"""store ticket location shared_at and widen audit request_id

Revision ID: 0005
Revises: 0004

Defects #24 (ticket location shared_at was accepted but never stored) and
#25 (valid 128-char request IDs overflowed audit_log.request_id String(64)).
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("tickets", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "location_shared_at", sa.DateTime(timezone=True), nullable=True
            )
        )
    with op.batch_alter_table("audit_log", schema=None) as batch_op:
        batch_op.alter_column(
            "request_id",
            existing_type=sa.String(length=64),
            type_=sa.String(length=128),
            existing_nullable=True,
        )
    # Defect #32: signed adjustment quantities (decrease) must pass the check.
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint("ck_inventory_quantity_positive", type_="check")
        batch_op.create_check_constraint(
            "ck_inventory_quantity_positive",
            "quantity <> 0 AND (quantity > 0 OR transaction_type = 'adjustment')",
        )


def downgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint("ck_inventory_quantity_positive", type_="check")
        batch_op.create_check_constraint(
            "ck_inventory_quantity_positive", "quantity > 0"
        )
    with op.batch_alter_table("audit_log", schema=None) as batch_op:
        batch_op.alter_column(
            "request_id",
            existing_type=sa.String(length=128),
            type_=sa.String(length=64),
            existing_nullable=True,
        )
    with op.batch_alter_table("tickets", schema=None) as batch_op:
        batch_op.drop_column("location_shared_at")
