"""G09/MDA-096: record the existing centre a duplicate request resolves to.

Revision ID: 0041
Revises: 0040

Adds nullable ``duplicate_of_centre_id`` to ``centre_change_requests`` for
requests resolved via Link to this centre / Reject as duplicate. Existing rows
stay null; no data is rewritten.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0041"
down_revision: Union[str, None] = "0040"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("centre_change_requests", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("duplicate_of_centre_id", sa.Uuid(), nullable=True)
        )
        batch_op.create_index(
            "ix_centre_change_requests_duplicate_of_centre_id",
            ["duplicate_of_centre_id"],
            unique=False,
        )
        batch_op.create_foreign_key(
            "fk_centre_change_requests_duplicate_of_centre_id",
            "centres",
            ["duplicate_of_centre_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("centre_change_requests", schema=None) as batch_op:
        batch_op.drop_constraint(
            "fk_centre_change_requests_duplicate_of_centre_id",
            type_="foreignkey",
        )
        batch_op.drop_index("ix_centre_change_requests_duplicate_of_centre_id")
        batch_op.drop_column("duplicate_of_centre_id")
