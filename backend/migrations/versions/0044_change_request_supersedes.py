"""MDA-103: link a resubmitted change request to the returned one it replaces.

Revision ID: 0044
Revises: 0043
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0044"
down_revision: Union[str, None] = "0043"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("centre_change_requests", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("supersedes_request_id", sa.Uuid(), nullable=True)
        )
        batch_op.create_index(
            "ix_centre_change_requests_supersedes_request_id",
            ["supersedes_request_id"],
            unique=False,
        )
        batch_op.create_foreign_key(
            "fk_centre_change_requests_supersedes_request_id",
            "centre_change_requests",
            ["supersedes_request_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("centre_change_requests", schema=None) as batch_op:
        batch_op.drop_constraint(
            "fk_centre_change_requests_supersedes_request_id",
            type_="foreignkey",
        )
        batch_op.drop_index("ix_centre_change_requests_supersedes_request_id")
        batch_op.drop_column("supersedes_request_id")
