"""MM-B: material description, minimum level and image metadata

Revision ID: 0025
Revises: 0024

Additive master-data fields for the material-management pilot:

* ``description`` and material-level ``minimum_level`` (DG-MM-03).
* Image metadata columns (DG-MM-02): the bytes live in private object storage;
  the row keeps the storage key, MIME type, SHA-256 and update time.

D-05 makes a part number unique when present. The migration refuses to add the
partial unique index while existing rows contain duplicates, so a production
run must finish the D-05 master-data remediation first.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0025"
down_revision: Union[str, None] = "0024"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_DUPLICATE_PART_NUMBERS = """
    SELECT count(*) FROM (
        SELECT part_number FROM materials
        WHERE part_number IS NOT NULL
        GROUP BY part_number HAVING count(*) > 1
    ) AS duplicates
"""


def _guard_part_numbers() -> None:
    bind = op.get_bind()
    duplicates = int(bind.execute(sa.text(_DUPLICATE_PART_NUMBERS)).scalar_one())
    if duplicates:
        raise RuntimeError(
            "Cannot add the unique part-number index: "
            f"{duplicates} part number(s) are duplicated. Resolve them "
            "during the D-05 master-data remediation before upgrading."
        )


def upgrade() -> None:
    _guard_part_numbers()
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.add_column(sa.Column("description", sa.Text(), nullable=True))
        batch_op.add_column(
            sa.Column("minimum_level", sa.Numeric(12, 3), nullable=True)
        )
        batch_op.add_column(
            sa.Column("image_storage_key", sa.String(length=255), nullable=True)
        )
        batch_op.add_column(
            sa.Column("image_mime", sa.String(length=100), nullable=True)
        )
        batch_op.add_column(sa.Column("image_sha256", sa.CHAR(length=64), nullable=True))
        batch_op.add_column(
            sa.Column("image_updated_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.create_check_constraint(
            "ck_materials_minimum_level_non_negative",
            "minimum_level IS NULL OR minimum_level >= 0",
        )
        batch_op.create_index(
            "ix_materials_part_number_unique",
            ["part_number"],
            unique=True,
            sqlite_where=sa.text("part_number IS NOT NULL"),
            postgresql_where=sa.text("part_number IS NOT NULL"),
        )


def downgrade() -> None:
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.drop_index("ix_materials_part_number_unique")
        batch_op.drop_constraint(
            "ck_materials_minimum_level_non_negative", type_="check"
        )
        batch_op.drop_column("image_updated_at")
        batch_op.drop_column("image_sha256")
        batch_op.drop_column("image_mime")
        batch_op.drop_column("image_storage_key")
        batch_op.drop_column("minimum_level")
        batch_op.drop_column("description")
