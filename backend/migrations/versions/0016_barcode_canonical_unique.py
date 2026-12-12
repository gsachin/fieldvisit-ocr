"""canonicalise material barcodes and add the partial unique index

Revision ID: 0016
Revises: 0015

US-003 / TRD-04: barcodes are stored canonical (uppercase, no spaces or
hyphens) and unique when present. Existing values are canonicalised in place;
if two rows collide after normalisation the earliest row keeps the barcode and
later rows are cleared (they must be re-scanned by master data). Parts without
a barcode are untouched.
"""
from __future__ import annotations

import re
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0016"
down_revision: Union[str, None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_STRIP = re.compile(r"[\s-]+")


def _canonical(value: str) -> str:
    return _STRIP.sub("", value).strip().upper()


def _canonicalise_existing() -> None:
    bind = op.get_bind()
    materials = sa.table(
        "materials",
        sa.column("id", sa.Uuid()),
        sa.column("barcode", sa.String()),
        sa.column("created_at", sa.DateTime()),
    )
    rows = bind.execute(
        sa.select(materials.c.id, materials.c.barcode, materials.c.created_at)
        .where(materials.c.barcode.is_not(None))
        .order_by(materials.c.created_at, materials.c.id)
    ).all()
    seen: set[str] = set()
    for row_id, barcode, _created in rows:
        canonical = _canonical(barcode or "")
        if not canonical or canonical in seen:
            bind.execute(
                materials.update().where(materials.c.id == row_id).values(barcode=None)
            )
            continue
        seen.add(canonical)
        if canonical != barcode:
            bind.execute(
                materials.update().where(materials.c.id == row_id).values(barcode=canonical)
            )


def upgrade() -> None:
    _canonicalise_existing()
    op.create_index(
        "ix_materials_barcode_canonical",
        "materials",
        ["barcode"],
        unique=True,
        sqlite_where=sa.text("barcode IS NOT NULL"),
        postgresql_where=sa.text("barcode IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_materials_barcode_canonical", table_name="materials")
