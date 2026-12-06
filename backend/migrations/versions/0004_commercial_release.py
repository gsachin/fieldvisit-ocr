"""add material price and commercial release gate

Revision ID: 0004
Revises: 0003
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "unit_price_minor",
                sa.Integer(),
                nullable=False,
                server_default="0",
            )
        )

    op.create_table(
        "commercial_releases",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ticket_id", sa.Uuid(), nullable=False),
        sa.Column("quotation_ref", sa.String(length=80), nullable=False),
        sa.Column("po_ref", sa.String(length=80), nullable=False),
        sa.Column("quotation_amount_minor", sa.Integer(), nullable=False),
        sa.Column("po_amount_minor", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("released_by", sa.Uuid(), nullable=False),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["ticket_id"],
            ["tickets.id"],
            name=op.f("fk_commercial_releases_ticket_id_tickets"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["released_by"],
            ["users.id"],
            name=op.f("fk_commercial_releases_released_by_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_commercial_releases")),
    )
    with op.batch_alter_table("commercial_releases", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_commercial_releases_ticket_id"),
            ["ticket_id"],
            unique=True,
        )


def downgrade() -> None:
    with op.batch_alter_table("commercial_releases", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_commercial_releases_ticket_id"))
    op.drop_table("commercial_releases")
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.drop_column("unit_price_minor")
