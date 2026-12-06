"""add user OIDC identity linking columns

Revision ID: 0010
Revises: 0009

ADR-003 Phase 0 (docs/sdlc/27-user-oidc-scope.md): bind IdP (provider,
subject) pairs to local users. Partial unique index keeps the many
unlinked in-house accounts (external_subject NULL) out of the constraint.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: Union[str, None] = "0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("external_provider", sa.String(length=60), nullable=True))
        batch_op.add_column(sa.Column("external_subject", sa.String(length=255), nullable=True))
    op.create_index(
        "uq_users_external_subject",
        "users",
        ["external_provider", "external_subject"],
        unique=True,
        sqlite_where=sa.text("external_subject IS NOT NULL"),
        postgresql_where=sa.text("external_subject IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_users_external_subject", table_name="users")
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("external_subject")
        batch_op.drop_column("external_provider")
