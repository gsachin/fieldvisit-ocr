"""R-05: link stock locations to an engineer user and a warehouse location

Revision ID: 0019
Revises: 0018

Engineer kits require a user; vans require a stores row as their warehouse.
Both links are nullable at the database level so historical rows survive; the
API validates the combination on create/update.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0019"
down_revision: Union[str, None] = "0018"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("stock_locations", schema=None) as batch_op:
        batch_op.add_column(sa.Column("user_id", sa.Uuid(), nullable=True))
        batch_op.add_column(
            sa.Column("warehouse_location_id", sa.Uuid(), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_stock_locations_user_id_users",
            "users",
            ["user_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_foreign_key(
            "fk_stock_locations_warehouse_location_id_stock_locations",
            "stock_locations",
            ["warehouse_location_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_stock_locations_user_id", ["user_id"])
        batch_op.create_index(
            "ix_stock_locations_warehouse_location_id", ["warehouse_location_id"]
        )


def downgrade() -> None:
    with op.batch_alter_table("stock_locations", schema=None) as batch_op:
        batch_op.drop_index("ix_stock_locations_warehouse_location_id")
        batch_op.drop_index("ix_stock_locations_user_id")
        batch_op.drop_constraint(
            "fk_stock_locations_warehouse_location_id_stock_locations",
            type_="foreignkey",
        )
        batch_op.drop_constraint(
            "fk_stock_locations_user_id_users", type_="foreignkey"
        )
        batch_op.drop_column("warehouse_location_id")
        batch_op.drop_column("user_id")
