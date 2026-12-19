"""FR-013: link a nameplate photo to the equipment record

Revision ID: 0023
Revises: 0022

``attachments`` gains a nullable ``equipment_id`` so the serial/nameplate
photo captured on a submission can be attached to the equipment row created
from it. Existing attachments keep their submission/ticket links and stay
unlinked (NULL), so the change is additive and needs no backfill.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0023"
down_revision: Union[str, None] = "0022"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("attachments", schema=None) as batch_op:
        batch_op.add_column(sa.Column("equipment_id", sa.Uuid(), nullable=True))
        batch_op.create_index(
            "ix_attachments_equipment_id", ["equipment_id"], unique=False
        )
        batch_op.create_foreign_key(
            "fk_attachments_equipment_id_equipment",
            "equipment",
            ["equipment_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("attachments", schema=None) as batch_op:
        batch_op.drop_constraint(
            "fk_attachments_equipment_id_equipment", type_="foreignkey"
        )
        batch_op.drop_index("ix_attachments_equipment_id")
        batch_op.drop_column("equipment_id")
