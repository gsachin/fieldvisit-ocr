"""FR-015: unknown-model review state for equipment

Revision ID: 0024
Revises: 0023

Equipment created from a free-text model is flagged for a master-data review.
The four columns are additive; existing rows with a model id stay
``not_required`` and rows with only model text are backfilled to ``pending``.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0024"
down_revision: Union[str, None] = "0023"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("equipment", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "model_review_state",
                sa.String(length=20),
                nullable=False,
                server_default="not_required",
            )
        )
        batch_op.add_column(sa.Column("model_review_note", sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column("model_reviewed_by", sa.Uuid(), nullable=True))
        batch_op.add_column(
            sa.Column("model_reviewed_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.create_index(
            "ix_equipment_model_review_state", ["model_review_state"], unique=False
        )
        batch_op.create_foreign_key(
            "fk_equipment_model_reviewed_by_users",
            "users",
            ["model_reviewed_by"],
            ["id"],
            ondelete="SET NULL",
        )

    op.execute(
        "UPDATE equipment SET model_review_state = 'pending' "
        "WHERE model_id IS NULL AND model_text IS NOT NULL "
        "AND TRIM(model_text) <> ''"
    )

    with op.batch_alter_table("equipment", schema=None) as batch_op:
        batch_op.alter_column("model_review_state", server_default=None)


def downgrade() -> None:
    with op.batch_alter_table("equipment", schema=None) as batch_op:
        batch_op.drop_constraint("fk_equipment_model_reviewed_by_users", type_="foreignkey")
        batch_op.drop_index("ix_equipment_model_review_state")
        batch_op.drop_column("model_reviewed_at")
        batch_op.drop_column("model_reviewed_by")
        batch_op.drop_column("model_review_note")
        batch_op.drop_column("model_review_state")
