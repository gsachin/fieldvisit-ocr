"""MW-18: supplier receipts / GRN (received movement type + reference fields).

Revision ID: 0033
Revises: 0032

Adds the ``received`` inventory transaction type and supplier/GRN/invoice
columns on ``inventory_transactions``. ``received_cost_price_minor`` already
exists from MW-04 (0028). Existing rows keep NULL references. Downgrade is
guarded while received rows exist (the old enum constraint cannot represent
them).
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0033"
down_revision: Union[str, None] = "0032"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OLD_VALUES = (
    "('used', 'damaged', 'returned', 'replaced', 'adjustment', 'opening')"
)
_NEW_VALUES = (
    "('used', 'damaged', 'returned', 'replaced', 'adjustment', 'opening', "
    "'received')"
)


def upgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint("inventory_txn_type", type_="check")
        batch_op.create_check_constraint(
            "inventory_txn_type", f"transaction_type IN {_NEW_VALUES}"
        )
        batch_op.add_column(sa.Column("supplier_name", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("grn_reference", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("invoice_reference", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("invoice_date", sa.Date(), nullable=True))
        batch_op.add_column(sa.Column("grn_line_no", sa.String(length=40), nullable=True))
        batch_op.create_index(
            "ix_inventory_txn_supplier_grn",
            ["supplier_name", "grn_reference"],
        )
        batch_op.create_index(
            "ix_inventory_txn_material_created",
            ["material_id", "created_at"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    received_rows = int(
        bind.execute(
            sa.text(
                "SELECT count(*) FROM inventory_transactions "
                "WHERE transaction_type = 'received'"
            )
        ).scalar_one()
    )
    if received_rows:
        raise RuntimeError(
            "Cannot downgrade below 0033 while supplier receipt rows exist: "
            f"{received_rows} received transaction(s)."
        )
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_index("ix_inventory_txn_material_created")
        batch_op.drop_index("ix_inventory_txn_supplier_grn")
        batch_op.drop_column("grn_line_no")
        batch_op.drop_column("invoice_date")
        batch_op.drop_column("invoice_reference")
        batch_op.drop_column("grn_reference")
        batch_op.drop_column("supplier_name")
        batch_op.drop_constraint("inventory_txn_type", type_="check")
        batch_op.create_check_constraint(
            "inventory_txn_type", f"transaction_type IN {_OLD_VALUES}"
        )
