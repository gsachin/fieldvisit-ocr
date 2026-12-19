"""DG-MM-01: stock condition (new|used) and condition-based buckets

Revision ID: 0026
Revises: 0025

The ledger previously split the projection by the sign of the approved
quantity (positive -> new, negative -> used). FR-050 needs the actual stock
condition. This migration:

* adds ``inventory_transactions.condition`` (new|used);
* backfills legacy rows by type/sign so the old totals are preserved:
  used/damaged/replaced -> used, negative adjustment -> used,
  returned/positive adjustment -> new;
* recomputes ``inventory_balances.new_quantity`` as net new-condition stock and
  ``used_quantity`` as the gross used/collected flow.

Downgrade restores the old sign-based buckets before dropping the column.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0026"
down_revision: Union[str, None] = "0025"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_BACKFILL_CONDITION = """
UPDATE inventory_transactions
SET condition = CASE
    WHEN transaction_type IN ('used', 'damaged', 'replaced') THEN 'used'
    WHEN quantity < 0 THEN 'used'
    ELSE 'new'
END
"""

_SIGNED_QUANTITY = (
    "CASE WHEN t.transaction_type IN ('used', 'damaged', 'replaced') "
    "THEN -t.quantity ELSE t.quantity END"
)

_LOCATION_MATCH = """
    (
        (t.location_id IS NOT NULL AND t.location_id = inventory_balances.location_id)
        OR (
            t.location_id IS NULL
            AND m.default_location_id IS NOT NULL
            AND m.default_location_id = inventory_balances.location_id
        )
        OR (
            t.location_id IS NULL
            AND m.default_location_id IS NULL
            AND inventory_balances.location_id IS NULL
        )
    )
"""


def _rebuild_balances(*, condition_buckets: bool) -> None:
    if condition_buckets:
        new_value = (
            f"COALESCE((SELECT SUM({_SIGNED_QUANTITY}) "
            "FROM inventory_transactions t "
            "JOIN materials m ON m.id = t.material_id "
            "WHERE t.status = 'approved' AND t.condition = 'new' "
            "AND t.material_id = inventory_balances.material_id "
            f"AND {_LOCATION_MATCH}), 0)"
        )
        used_value = (
            f"COALESCE((SELECT SUM(ABS({_SIGNED_QUANTITY})) "
            "FROM inventory_transactions t "
            "JOIN materials m ON m.id = t.material_id "
            "WHERE t.status = 'approved' AND t.condition = 'used' "
            "AND t.material_id = inventory_balances.material_id "
            f"AND {_LOCATION_MATCH}), 0)"
        )
    else:
        new_value = (
            f"COALESCE((SELECT SUM(CASE WHEN ({_SIGNED_QUANTITY}) > 0 "
            f"THEN ({_SIGNED_QUANTITY}) ELSE 0 END) "
            "FROM inventory_transactions t "
            "JOIN materials m ON m.id = t.material_id "
            "WHERE t.status = 'approved' "
            "AND t.material_id = inventory_balances.material_id "
            f"AND {_LOCATION_MATCH}), 0)"
        )
        used_value = (
            f"COALESCE((SELECT SUM(CASE WHEN ({_SIGNED_QUANTITY}) < 0 "
            f"THEN -({_SIGNED_QUANTITY}) ELSE 0 END) "
            "FROM inventory_transactions t "
            "JOIN materials m ON m.id = t.material_id "
            "WHERE t.status = 'approved' "
            "AND t.material_id = inventory_balances.material_id "
            f"AND {_LOCATION_MATCH}), 0)"
        )
    op.execute(f"UPDATE inventory_balances SET new_quantity = {new_value}")
    op.execute(f"UPDATE inventory_balances SET used_quantity = {used_value}")


def upgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("condition", sa.String(length=10), nullable=True))

    op.execute(sa.text(_BACKFILL_CONDITION))

    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.alter_column(
            "condition",
            existing_type=sa.String(length=10),
            nullable=False,
        )
        batch_op.create_check_constraint(
            "ck_inventory_txn_condition", "condition IN ('new', 'used')"
        )

    _rebuild_balances(condition_buckets=True)


def downgrade() -> None:
    _rebuild_balances(condition_buckets=False)
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint("ck_inventory_txn_condition", type_="check")
        batch_op.drop_column("condition")
