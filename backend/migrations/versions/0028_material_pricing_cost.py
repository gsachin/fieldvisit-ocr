"""MW-04: explicit chargeability, standard cost and received cost snapshot.

Revision ID: 0028
Revises: 0027

* adds ``materials.chargeable`` (non-null, default false) and backfills it
  from the legacy price convention (``unit_price_minor > 0`` -> chargeable);
* adds nullable ``materials.cost_price_minor`` (standard cost in paise);
* adds nullable ``inventory_transactions.received_cost_price_minor`` so
  opening-stock/receipt flows (MW-01/MW-18) can capture the cost at receipt
  for location-level stock valuation;
* enforces non-negative cost and the chargeable/price invariant at the DB.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0028"
down_revision: Union[str, None] = "0027"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_BACKFILL_CHARGEABLE = """
UPDATE materials
SET chargeable = CASE WHEN unit_price_minor > 0 THEN TRUE ELSE FALSE END
"""


def upgrade() -> None:
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.add_column(sa.Column("chargeable", sa.Boolean(), nullable=True))
        batch_op.add_column(
            sa.Column("cost_price_minor", sa.Integer(), nullable=True)
        )

    op.execute(sa.text(_BACKFILL_CHARGEABLE))

    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.alter_column(
            "chargeable",
            existing_type=sa.Boolean(),
            nullable=False,
            server_default="0",
        )
        batch_op.create_check_constraint(
            "ck_materials_cost_price_non_negative",
            "cost_price_minor IS NULL OR cost_price_minor >= 0",
        )
        batch_op.create_check_constraint(
            "ck_materials_chargeable_price",
            "(chargeable AND unit_price_minor > 0) OR "
            "(NOT chargeable AND unit_price_minor = 0)",
        )

    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("received_cost_price_minor", sa.Integer(), nullable=True)
        )
        batch_op.create_check_constraint(
            "ck_inventory_txn_received_cost_non_negative",
            "received_cost_price_minor IS NULL OR received_cost_price_minor >= 0",
        )


def downgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint(
            "ck_inventory_txn_received_cost_non_negative", type_="check"
        )
        batch_op.drop_column("received_cost_price_minor")

    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.drop_constraint("ck_materials_chargeable_price", type_="check")
        batch_op.drop_constraint(
            "ck_materials_cost_price_non_negative", type_="check"
        )
        batch_op.drop_column("cost_price_minor")
        batch_op.drop_column("chargeable")
