"""add verification HMAC key ID

Revision ID: 0002
Revises: 0001
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "verification_codes",
        sa.Column("hmac_key_id", sa.String(length=64), nullable=True),
    )
    op.execute(
        sa.text(
            "UPDATE verification_codes SET hmac_key_id = 'dev-hmac-v1' "
            "WHERE hmac_key_id IS NULL"
        )
    )
    with op.batch_alter_table("verification_codes") as batch_op:
        batch_op.alter_column("hmac_key_id", existing_type=sa.String(length=64), nullable=False)


def downgrade() -> None:
    with op.batch_alter_table("verification_codes") as batch_op:
        batch_op.drop_column("hmac_key_id")
