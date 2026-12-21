"""MW-08/DEC-03: per-location minimum-level overrides.

Revision ID: 0035
Revises: 0034

Creates ``material_location_minimums`` (unique material+location, minimum >= 0).
``materials.minimum_level`` remains the global fallback; existing rows are not
rewritten.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0035"
down_revision: Union[str, None] = "0034"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "material_location_minimums",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("material_id", sa.Uuid(), nullable=False),
        sa.Column("location_id", sa.Uuid(), nullable=False),
        sa.Column("minimum_level", sa.Numeric(12, 3), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "minimum_level >= 0",
            name="ck_material_location_minimums_non_negative",
        ),
        sa.ForeignKeyConstraint(["material_id"], ["materials.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["location_id"], ["stock_locations.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "material_id",
            "location_id",
            name="uq_material_location_minimums_material_location",
        ),
    )
    op.create_index(
        "ix_material_location_minimums_material_id",
        "material_location_minimums",
        ["material_id"],
    )
    op.create_index(
        "ix_material_location_minimums_location_id",
        "material_location_minimums",
        ["location_id"],
    )
    op.create_index(
        "ix_material_location_minimums_location_material",
        "material_location_minimums",
        ["location_id", "material_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_material_location_minimums_location_material",
        table_name="material_location_minimums",
    )
    op.drop_index(
        "ix_material_location_minimums_location_id",
        table_name="material_location_minimums",
    )
    op.drop_index(
        "ix_material_location_minimums_material_id",
        table_name="material_location_minimums",
    )
    op.drop_table("material_location_minimums")
