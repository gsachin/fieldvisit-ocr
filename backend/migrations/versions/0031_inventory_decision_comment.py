"""MW-17: persist material decision approval note / reject reason.

Revision ID: 0031
Revises: 0030

Adds nullable ``inventory_transactions.decision_comment``. Historical decided
rows keep NULL and are presented as legacy ("No reason recorded (legacy)").
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0031"
down_revision: Union[str, None] = "0030"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("decision_comment", sa.Text(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_column("decision_comment")
