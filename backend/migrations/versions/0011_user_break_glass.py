"""add users.is_break_glass for ADR-003 break-glass admins

Revision ID: 0011
Revises: 0010

Phase 2 cutover support (docs/sdlc/27-user-oidc-scope.md): flagged accounts
are the only password-login path remaining in oidc mode, gated additionally
by BREAK_GLASS_ENABLED.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0011"
down_revision: Union[str, None] = "0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "is_break_glass",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            )
        )


def downgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("is_break_glass")
