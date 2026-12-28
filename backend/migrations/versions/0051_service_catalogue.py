"""T13/AND-03: billable Service Master and quotation service_id link.

Creates ``service_catalogue`` (code, name, description, SAC/HSN, standard
charge in paise, GST basis points, active flag) and adds the nullable
``quotation_lines.service_id`` FK to it. Existing lines keep their snapshots
and are untouched.

Revision ID: 0051
Revises: 0050
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0051"
down_revision: Union[str, None] = "0050"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "service_catalogue",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("sac_code", sa.String(length=20), nullable=True),
        sa.Column("standard_charge_paise", sa.Integer(), nullable=False),
        sa.Column("gst_rate_bp", sa.Integer(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "gst_rate_bp >= 0 AND gst_rate_bp <= 10000",
            name=op.f("ck_service_catalogue_gst_rate"),
        ),
        sa.CheckConstraint(
            "standard_charge_paise >= 0",
            name=op.f("ck_service_catalogue_charge_nonnegative"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_service_catalogue")),
    )
    with op.batch_alter_table("service_catalogue", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_service_catalogue_code"), ["code"], unique=True
        )

    with op.batch_alter_table("quotation_lines", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("service_id", sa.Uuid(), nullable=True)
        )
        batch_op.create_foreign_key(
            batch_op.f("fk_quotation_lines_service_id_service_catalogue"),
            "service_catalogue",
            ["service_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("quotation_lines", schema=None) as batch_op:
        batch_op.drop_constraint(
            batch_op.f("fk_quotation_lines_service_id_service_catalogue"),
            type_="foreignkey",
        )
        batch_op.drop_column("service_id")

    with op.batch_alter_table("service_catalogue", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_service_catalogue_code"))

    op.drop_table("service_catalogue")
