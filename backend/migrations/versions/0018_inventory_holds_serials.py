"""US-004: serialised parts, centre-scoped serial uniqueness, inventory holds

Revision ID: 0018
Revises: 0017

- materials.serialised flags parts that require a serial on each movement.
- inventory_transactions gains part_serial and a denormalised centre_id
  (backfilled from the ticket) so a partial unique index can enforce "one used
  serial per centre" without a join. Returned/replaced rows are exempt.
- inventory_holds reserves stock with an expiry and release lifecycle.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0018"
down_revision: Union[str, None] = "0017"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "serialised",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            )
        )

    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("centre_id", sa.Uuid(), nullable=True))
        batch_op.add_column(
            sa.Column("part_serial", sa.String(length=120), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_inventory_transactions_centre_id_centres",
            "centres",
            ["centre_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(
            "ix_inventory_transactions_centre_id", ["centre_id"]
        )
        batch_op.create_index(
            "ix_inventory_transactions_part_serial", ["part_serial"]
        )

    op.execute(
        sa.text(
            "UPDATE inventory_transactions SET centre_id = ("
            "SELECT centre_id FROM tickets "
            "WHERE tickets.id = inventory_transactions.ticket_id"
            ") WHERE ticket_id IS NOT NULL"
        )
    )

    op.create_index(
        "ux_inventory_used_serial_centre",
        "inventory_transactions",
        ["centre_id", "part_serial"],
        unique=True,
        sqlite_where=sa.text(
            "transaction_type = 'used' AND part_serial IS NOT NULL "
            "AND status <> 'rejected'"
        ),
        postgresql_where=sa.text(
            "transaction_type = 'used' AND part_serial IS NOT NULL "
            "AND status <> 'rejected'"
        ),
    )

    op.create_table(
        "inventory_holds",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("material_id", sa.Uuid(), nullable=False),
        sa.Column("location_id", sa.Uuid(), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("source_type", sa.String(length=30), nullable=False, server_default="manual"),
        sa.Column("source_id", sa.String(length=80), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="active"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("release_reason", sa.Text(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.CheckConstraint("quantity > 0", name=op.f("ck_inventory_holds_quantity")),
        sa.ForeignKeyConstraint(
            ["material_id"], ["materials.id"], ondelete="CASCADE",
            name=op.f("fk_inventory_holds_material_id_materials"),
        ),
        sa.ForeignKeyConstraint(
            ["location_id"], ["stock_locations.id"],
            name=op.f("fk_inventory_holds_location_id_stock_locations"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name=op.f("fk_inventory_holds_created_by_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_inventory_holds")),
    )
    with op.batch_alter_table("inventory_holds", schema=None) as batch_op:
        batch_op.create_index("ix_inventory_holds_material_id", ["material_id"])
        batch_op.create_index("ix_inventory_holds_location_id", ["location_id"])
        batch_op.create_index("ix_inventory_holds_status", ["status"])
        batch_op.create_index("ix_inventory_holds_expires_at", ["expires_at"])
        batch_op.create_index(
            "ix_inventory_holds_material_location_status",
            ["material_id", "location_id", "status"],
        )


def downgrade() -> None:
    with op.batch_alter_table("inventory_holds", schema=None) as batch_op:
        batch_op.drop_index("ix_inventory_holds_material_location_status")
        batch_op.drop_index("ix_inventory_holds_expires_at")
        batch_op.drop_index("ix_inventory_holds_status")
        batch_op.drop_index("ix_inventory_holds_location_id")
        batch_op.drop_index("ix_inventory_holds_material_id")
    op.drop_table("inventory_holds")

    op.drop_index("ux_inventory_used_serial_centre", table_name="inventory_transactions")
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_index("ix_inventory_transactions_part_serial")
        batch_op.drop_index("ix_inventory_transactions_centre_id")
        batch_op.drop_constraint(
            "fk_inventory_transactions_centre_id_centres", type_="foreignkey"
        )
        batch_op.drop_column("part_serial")
        batch_op.drop_column("centre_id")

    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.drop_column("serialised")
