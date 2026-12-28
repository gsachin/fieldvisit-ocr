"""T15/WEB-03: deduct stock once at material issue (parts release).

- ``inventory_transactions.stock_prepaid`` (NOT NULL, default false): marks
  ``used``/``replaced`` consumption rows whose stock was already deducted by
  the linked release's ``issued`` movement. Their raw quantity still counts as
  consumption against the release; stock calculations treat the row as zero.
- ``parts_releases.stock_posted_at`` (nullable): set in the same transaction
  as the ``issued`` ledger row. NULL marks pre-T15 (legacy) approved releases,
  blocked rows and reversal rows; no historical rows are backfilled.
- Adds the ``issued`` and ``issue_reversed`` values to the
  ``inventory_txn_type`` check constraint.
- Partial unique indexes enforce one non-serialised ``issued`` row per release
  and one ``issued`` row per (release, serial). Existing rows are untouched.

Downgrade is guarded while any ``issued``/``issue_reversed`` ledger rows or
posted release markers exist (they cannot be represented by the old enum or
columns). No data is rewritten in either direction.

Revision ID: 0053
Revises: 0052
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0053"
down_revision: Union[str, None] = "0052"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OLD_VALUES = (
    "('used', 'damaged', 'returned', 'replaced', 'adjustment', 'opening', "
    "'received', 'transfer_out', 'transfer_in')"
)
_NEW_VALUES = (
    "('used', 'damaged', 'returned', 'replaced', 'adjustment', 'opening', "
    "'received', 'transfer_out', 'transfer_in', 'issued', 'issue_reversed')"
)


def upgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint("inventory_txn_type", type_="check")
        batch_op.create_check_constraint(
            "inventory_txn_type", f"transaction_type IN {_NEW_VALUES}"
        )
        batch_op.add_column(
            sa.Column(
                "stock_prepaid",
                sa.Boolean(),
                nullable=False,
                server_default="0",
            )
        )
    op.add_column(
        "parts_releases",
        sa.Column("stock_posted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ux_inventory_issued_release_nonserial",
        "inventory_transactions",
        ["parts_release_id"],
        unique=True,
        sqlite_where=sa.text(
            "transaction_type = 'issued' AND parts_release_id IS NOT NULL "
            "AND part_serial IS NULL"
        ),
        postgresql_where=sa.text(
            "transaction_type = 'issued' AND parts_release_id IS NOT NULL "
            "AND part_serial IS NULL"
        ),
    )
    op.create_index(
        "ux_inventory_issued_release_serial",
        "inventory_transactions",
        ["parts_release_id", "part_serial"],
        unique=True,
        sqlite_where=sa.text(
            "transaction_type = 'issued' AND parts_release_id IS NOT NULL "
            "AND part_serial IS NOT NULL"
        ),
        postgresql_where=sa.text(
            "transaction_type = 'issued' AND parts_release_id IS NOT NULL "
            "AND part_serial IS NOT NULL"
        ),
    )


def downgrade() -> None:
    bind = op.get_bind()
    issue_rows = int(
        bind.execute(
            sa.text(
                "SELECT count(*) FROM inventory_transactions "
                "WHERE transaction_type IN ('issued', 'issue_reversed')"
            )
        ).scalar_one()
    )
    posted_releases = int(
        bind.execute(
            sa.text(
                "SELECT count(*) FROM parts_releases "
                "WHERE stock_posted_at IS NOT NULL"
            )
        ).scalar_one()
    )
    if issue_rows or posted_releases:
        raise RuntimeError(
            "Cannot downgrade below 0053 while T15 release-stock rows exist: "
            f"{issue_rows} issued/reversed transaction(s), "
            f"{posted_releases} posted release(s). Reverse affected releases/"
            "movements with audit before downgrading."
        )
    op.drop_index(
        "ux_inventory_issued_release_serial", table_name="inventory_transactions"
    )
    op.drop_index(
        "ux_inventory_issued_release_nonserial", table_name="inventory_transactions"
    )
    op.drop_column("parts_releases", "stock_posted_at")
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_column("stock_prepaid")
        batch_op.drop_constraint("inventory_txn_type", type_="check")
        batch_op.create_check_constraint(
            "inventory_txn_type", f"transaction_type IN {_OLD_VALUES}"
        )
