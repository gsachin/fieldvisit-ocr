"""MW-19: stock transfers (paired transfer_out/transfer_in movements).

Revision ID: 0034
Revises: 0033

Adds the ``transfer_out``/``transfer_in`` ledger enum values, the
``stock_transfers`` / ``stock_transfer_lines`` tables, and nullable transfer
links on ``inventory_transactions``. Existing rows are untouched. Downgrade is
guarded while any transfer rows exist.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0034"
down_revision: Union[str, None] = "0033"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OLD_VALUES = (
    "('used', 'damaged', 'returned', 'replaced', 'adjustment', 'opening', "
    "'received')"
)
_NEW_VALUES = (
    "('used', 'damaged', 'returned', 'replaced', 'adjustment', 'opening', "
    "'received', 'transfer_out', 'transfer_in')"
)


def upgrade() -> None:
    op.create_table(
        "stock_transfers",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("source_location_id", sa.Uuid(), nullable=False),
        sa.Column("destination_location_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="dispatched"),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("cancel_reason", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("dispatched_by", sa.Uuid(), nullable=False),
        sa.Column("dispatched_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("received_by", sa.Uuid(), nullable=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_by", sa.Uuid(), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["source_location_id"], ["stock_locations.id"]),
        sa.ForeignKeyConstraint(["destination_location_id"], ["stock_locations.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["dispatched_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["received_by"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["cancelled_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
    )
    op.create_index("ix_stock_transfers_code", "stock_transfers", ["code"])
    op.create_index("ix_stock_transfers_source_location_id", "stock_transfers", ["source_location_id"])
    op.create_index("ix_stock_transfers_destination_location_id", "stock_transfers", ["destination_location_id"])
    op.create_index("ix_stock_transfers_status", "stock_transfers", ["status"])
    op.create_index("ix_stock_transfers_status_created", "stock_transfers", ["status", "created_at"])
    op.create_index(
        "ix_stock_transfers_source_destination",
        "stock_transfers",
        ["source_location_id", "destination_location_id"],
    )

    op.create_table(
        "stock_transfer_lines",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("transfer_id", sa.Uuid(), nullable=False),
        sa.Column("line_no", sa.Integer(), nullable=False),
        sa.Column("material_id", sa.Uuid(), nullable=False),
        sa.Column("quantity", sa.Numeric(12, 3), nullable=False),
        sa.Column("unit", sa.String(length=20), nullable=False),
        sa.Column("condition", sa.String(length=10), nullable=False),
        sa.Column("part_serials", sa.JSON(), nullable=False),
        sa.Column("in_transit_quantity", sa.Numeric(12, 3), nullable=False, server_default="0"),
        sa.Column("out_transaction_id", sa.Uuid(), nullable=True),
        sa.Column("in_transaction_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_stock_transfer_lines_quantity"),
        sa.CheckConstraint("in_transit_quantity >= 0", name="ck_stock_transfer_lines_in_transit_non_negative"),
        sa.CheckConstraint("condition IN ('new', 'used')", name="ck_stock_transfer_lines_condition"),
        sa.ForeignKeyConstraint(["transfer_id"], ["stock_transfers.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["material_id"], ["materials.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_stock_transfer_lines_transfer_id", "stock_transfer_lines", ["transfer_id"])
    op.create_index("ix_stock_transfer_lines_material_id", "stock_transfer_lines", ["material_id"])
    op.create_index("ix_stock_transfer_lines_transfer_line", "stock_transfer_lines", ["transfer_id", "line_no"])

    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint("inventory_txn_type", type_="check")
        batch_op.create_check_constraint(
            "inventory_txn_type", f"transaction_type IN {_NEW_VALUES}"
        )
        batch_op.drop_constraint("ck_inventory_quantity_positive", type_="check")
        batch_op.create_check_constraint(
            "ck_inventory_quantity_positive",
            "quantity <> 0 AND (quantity > 0 OR transaction_type IN ('adjustment', 'transfer_out'))",
        )
        batch_op.add_column(sa.Column("transfer_group_id", sa.Uuid(), nullable=True))
        batch_op.add_column(sa.Column("transfer_line_id", sa.Uuid(), nullable=True))
        batch_op.create_foreign_key(
            "fk_inventory_transactions_transfer_group_id",
            "stock_transfers",
            ["transfer_group_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_foreign_key(
            "fk_inventory_transactions_transfer_line_id",
            "stock_transfer_lines",
            ["transfer_line_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(
            "ix_inventory_transactions_transfer_group_id",
            ["transfer_group_id"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    transfer_rows = int(
        bind.execute(sa.text("SELECT count(*) FROM stock_transfers")).scalar_one()
    )
    if transfer_rows:
        raise RuntimeError(
            "Cannot downgrade below 0034 while stock transfer rows exist: "
            f"{transfer_rows} transfer(s)."
        )
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_index("ix_inventory_transactions_transfer_group_id")
        batch_op.drop_constraint(
            "fk_inventory_transactions_transfer_line_id", type_="foreignkey"
        )
        batch_op.drop_constraint(
            "fk_inventory_transactions_transfer_group_id", type_="foreignkey"
        )
        batch_op.drop_column("transfer_line_id")
        batch_op.drop_column("transfer_group_id")
        batch_op.drop_constraint("inventory_txn_type", type_="check")
        batch_op.create_check_constraint(
            "inventory_txn_type", f"transaction_type IN {_OLD_VALUES}"
        )
        batch_op.drop_constraint("ck_inventory_quantity_positive", type_="check")
        batch_op.create_check_constraint(
            "ck_inventory_quantity_positive",
            "quantity <> 0 AND (quantity > 0 OR transaction_type = 'adjustment')",
        )
    op.drop_index("ix_stock_transfer_lines_transfer_line", table_name="stock_transfer_lines")
    op.drop_index("ix_stock_transfer_lines_material_id", table_name="stock_transfer_lines")
    op.drop_index("ix_stock_transfer_lines_transfer_id", table_name="stock_transfer_lines")
    op.drop_table("stock_transfer_lines")
    for name in (
        "ix_stock_transfers_source_destination",
        "ix_stock_transfers_status_created",
        "ix_stock_transfers_status",
        "ix_stock_transfers_destination_location_id",
        "ix_stock_transfers_source_location_id",
        "ix_stock_transfers_code",
    ):
        op.drop_index(name, table_name="stock_transfers")
    op.drop_table("stock_transfers")
