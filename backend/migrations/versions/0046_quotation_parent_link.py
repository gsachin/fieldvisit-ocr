"""G12/MDA-113: quotation amendment revision chain.

Adds ``parent_quotation_id`` so an amended draft points at the issued/expired
quotation it was revised from; the register renders ``Revised from`` and
``Superseded by`` links from this durable link instead of audit payloads.

Revision ID: 0046
Revises: 0045
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0046"
down_revision: Union[str, None] = "0045"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("quotations", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "parent_quotation_id",
                sa.Uuid(),
                sa.ForeignKey("quotations.id", ondelete="SET NULL"),
                nullable=True,
            )
        )
        batch_op.create_index(
            "ix_quotations_parent_quotation_id",
            ["parent_quotation_id"],
            unique=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("quotations", schema=None) as batch_op:
        batch_op.drop_index("ix_quotations_parent_quotation_id")
        batch_op.drop_column("parent_quotation_id")
