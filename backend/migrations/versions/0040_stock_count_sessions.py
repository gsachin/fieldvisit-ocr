"""MW-20/DEC-01: cycle count sessions, lines and variance adjustment links.

Revision ID: 0040
Revises: 0039

Adds ``stock_count_sessions`` / ``stock_count_lines`` and nullable
``count_session_id`` / ``count_line_id`` links on ``inventory_transactions``.
No existing rows are rewritten.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0040"
down_revision: Union[str, None] = "0039"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "stock_count_sessions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("location_id", sa.Uuid(), nullable=False),
        sa.Column("scope_type", sa.String(length=20), nullable=False),
        sa.Column("scope_category", sa.String(length=80), nullable=True),
        sa.Column("scope_material_ids", sa.JSON(), nullable=False),
        sa.Column(
            "blind_count",
            sa.Boolean(),
            server_default="1",
            nullable=False,
        ),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("snapshot_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submitted_by", sa.Uuid(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_by", sa.Uuid(), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_by", sa.Uuid(), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancel_reason", sa.Text(), nullable=True),
        sa.Column("previous_count_id", sa.Uuid(), nullable=True),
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
        sa.ForeignKeyConstraint(
            ["location_id"],
            ["stock_locations.id"],
            name="fk_stock_count_sessions_location_id_stock_locations",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            name="fk_stock_count_sessions_created_by_users",
        ),
        sa.ForeignKeyConstraint(
            ["submitted_by"],
            ["users.id"],
            name="fk_stock_count_sessions_submitted_by_users",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["closed_by"],
            ["users.id"],
            name="fk_stock_count_sessions_closed_by_users",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["cancelled_by"],
            ["users.id"],
            name="fk_stock_count_sessions_cancelled_by_users",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["previous_count_id"],
            ["stock_count_sessions.id"],
            name="fk_stock_count_sessions_previous_count_id_stock_count_sessions",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_stock_count_sessions"),
    )
    op.create_index(
        "ix_stock_count_sessions_code",
        "stock_count_sessions",
        ["code"],
        unique=True,
    )
    op.create_index(
        "ix_stock_count_sessions_location_id",
        "stock_count_sessions",
        ["location_id"],
    )
    op.create_index(
        "ix_stock_count_sessions_status",
        "stock_count_sessions",
        ["status"],
    )
    op.create_index(
        "ix_stock_count_sessions_status_created",
        "stock_count_sessions",
        ["status", "created_at"],
    )
    op.create_index(
        "ix_stock_count_sessions_location_created",
        "stock_count_sessions",
        ["location_id", "created_at"],
    )

    op.create_table(
        "stock_count_lines",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("line_no", sa.Integer(), nullable=False),
        sa.Column("material_id", sa.Uuid(), nullable=False),
        sa.Column("condition", sa.String(length=10), nullable=False),
        sa.Column("unit", sa.String(length=20), nullable=False),
        sa.Column(
            "expected_quantity",
            sa.Numeric(12, 3),
            server_default="0",
            nullable=False,
        ),
        sa.Column("counted_quantity", sa.Numeric(12, 3), nullable=True),
        sa.Column("variance_quantity", sa.Numeric(12, 3), nullable=True),
        sa.Column("adjustment_transaction_id", sa.Uuid(), nullable=True),
        sa.Column("last_counted_by", sa.Uuid(), nullable=True),
        sa.Column(
            "last_counted_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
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
            "condition IN ('new', 'used')",
            name="ck_stock_count_lines_condition",
        ),
        sa.CheckConstraint(
            "counted_quantity IS NULL OR counted_quantity >= 0",
            name="ck_stock_count_lines_counted_non_negative",
        ),
        sa.ForeignKeyConstraint(
            ["session_id"],
            ["stock_count_sessions.id"],
            name="fk_stock_count_lines_session_id_stock_count_sessions",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["material_id"],
            ["materials.id"],
            name="fk_stock_count_lines_material_id_materials",
        ),
        sa.ForeignKeyConstraint(
            ["last_counted_by"],
            ["users.id"],
            name="fk_stock_count_lines_last_counted_by_users",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_stock_count_lines"),
        sa.UniqueConstraint(
            "session_id",
            "material_id",
            "condition",
            name="uq_stock_count_lines_session_material_condition",
        ),
    )
    op.create_index(
        "ix_stock_count_lines_session_id",
        "stock_count_lines",
        ["session_id"],
    )
    op.create_index(
        "ix_stock_count_lines_material_id",
        "stock_count_lines",
        ["material_id"],
    )
    op.create_index(
        "ix_stock_count_lines_adjustment_transaction_id",
        "stock_count_lines",
        ["adjustment_transaction_id"],
    )
    op.create_index(
        "ix_stock_count_lines_session_line",
        "stock_count_lines",
        ["session_id", "line_no"],
    )

    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("count_session_id", sa.Uuid(), nullable=True))
        batch_op.add_column(sa.Column("count_line_id", sa.Uuid(), nullable=True))
        batch_op.create_foreign_key(
            "fk_inventory_transactions_count_session_id_stock_count_sessions",
            "stock_count_sessions",
            ["count_session_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_foreign_key(
            "fk_inventory_transactions_count_line_id_stock_count_lines",
            "stock_count_lines",
            ["count_line_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(
            "ix_inventory_transactions_count_session_id", ["count_session_id"]
        )


def downgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_index("ix_inventory_transactions_count_session_id")
        batch_op.drop_constraint(
            "fk_inventory_transactions_count_line_id_stock_count_lines",
            type_="foreignkey",
        )
        batch_op.drop_constraint(
            "fk_inventory_transactions_count_session_id_stock_count_sessions",
            type_="foreignkey",
        )
        batch_op.drop_column("count_line_id")
        batch_op.drop_column("count_session_id")
    op.drop_index(
        "ix_stock_count_lines_session_line", table_name="stock_count_lines"
    )
    op.drop_index(
        "ix_stock_count_lines_adjustment_transaction_id",
        table_name="stock_count_lines",
    )
    op.drop_index(
        "ix_stock_count_lines_material_id", table_name="stock_count_lines"
    )
    op.drop_index(
        "ix_stock_count_lines_session_id", table_name="stock_count_lines"
    )
    op.drop_table("stock_count_lines")
    op.drop_index(
        "ix_stock_count_sessions_location_created",
        table_name="stock_count_sessions",
    )
    op.drop_index(
        "ix_stock_count_sessions_status_created",
        table_name="stock_count_sessions",
    )
    op.drop_index(
        "ix_stock_count_sessions_status", table_name="stock_count_sessions"
    )
    op.drop_index(
        "ix_stock_count_sessions_location_id",
        table_name="stock_count_sessions",
    )
    op.drop_index(
        "ix_stock_count_sessions_code", table_name="stock_count_sessions"
    )
    op.drop_table("stock_count_sessions")
