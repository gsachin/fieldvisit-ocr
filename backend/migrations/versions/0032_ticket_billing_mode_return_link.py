"""MW-02: ticket billing mode and return-to-original transaction linkage.

Revision ID: 0032
Revises: 0031

Adds ``tickets.billing_mode`` (default ``customer_billable`` for existing
tickets) and nullable ``inventory_transactions.original_transaction_id`` for
returned movements referencing the original issue.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0032"
down_revision: Union[str, None] = "0031"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("tickets", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "billing_mode",
                sa.String(length=30),
                nullable=False,
                server_default="customer_billable",
            )
        )
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("original_transaction_id", sa.Uuid(), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_inventory_transactions_original_transaction_id",
            "inventory_transactions",
            ["original_transaction_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint(
            "fk_inventory_transactions_original_transaction_id",
            type_="foreignkey",
        )
        batch_op.drop_column("original_transaction_id")
    with op.batch_alter_table("tickets", schema=None) as batch_op:
        batch_op.drop_column("billing_mode")
