"""MW-15/DEC-07: inventory projection drift-check metadata.

Revision ID: 0038
Revises: 0037

Creates ``inventory_projection_checks`` (one row per scope: global, material,
location or material+location) storing the last drift check time/result for
``projection_status`` on availability responses and the admin panel. No
ledger/balance rows are migrated.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0038"
down_revision: Union[str, None] = "0037"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "inventory_projection_checks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("scope_key", sa.String(length=120), nullable=False),
        sa.Column("material_id", sa.Uuid(), nullable=True),
        sa.Column("location_id", sa.Uuid(), nullable=True),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "in_sync",
            sa.Boolean(),
            nullable=False,
            server_default=sa.true(),
        ),
        sa.Column(
            "drift_count",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "checked_materials",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.Column("drift_version", sa.String(length=80), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["material_id"], ["materials.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["location_id"], ["stock_locations.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "scope_key", name="uq_inventory_projection_checks_scope_key"
        ),
    )
    op.create_index(
        "ix_inventory_projection_checks_scope_key",
        "inventory_projection_checks",
        ["scope_key"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_inventory_projection_checks_scope_key",
        table_name="inventory_projection_checks",
    )
    op.drop_table("inventory_projection_checks")
