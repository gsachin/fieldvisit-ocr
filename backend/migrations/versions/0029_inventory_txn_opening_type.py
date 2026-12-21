"""MW-01.1: add the ``opening`` inventory transaction type.

Revision ID: 0029
Revises: 0028

Opening stock is a direct-post ledger type recorded once per material/location
before any other stock movement. Existing rows are unchanged. Downgrade is
guarded: an opening row cannot be represented by the older enum constraint.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0029"
down_revision: Union[str, None] = "0028"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OLD_VALUES = "('used', 'damaged', 'returned', 'replaced', 'adjustment')"
_NEW_VALUES = "('used', 'damaged', 'returned', 'replaced', 'adjustment', 'opening')"


def upgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint("inventory_txn_type", type_="check")
        batch_op.create_check_constraint(
            "inventory_txn_type", f"transaction_type IN {_NEW_VALUES}"
        )


def downgrade() -> None:
    bind = op.get_bind()
    opening_rows = int(
        bind.execute(
            sa.text(
                "SELECT count(*) FROM inventory_transactions "
                "WHERE transaction_type = 'opening'"
            )
        ).scalar_one()
    )
    if opening_rows:
        raise RuntimeError(
            "Cannot downgrade below 0029 while opening stock rows exist: "
            f"{opening_rows} opening transaction(s). Reverse them with an "
            "adjustment before downgrading."
        )
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint("inventory_txn_type", type_="check")
        batch_op.create_check_constraint(
            "inventory_txn_type", f"transaction_type IN {_OLD_VALUES}"
        )
