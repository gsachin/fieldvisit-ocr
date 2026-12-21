"""MW-03: index active materials by default location for the zero-stock read model.

Revision ID: 0027
Revises: 0026
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "0027"
down_revision: Union[str, None] = "0026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "ix_materials_active_default_location",
        "materials",
        ["active", "default_location_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_materials_active_default_location", table_name="materials")
