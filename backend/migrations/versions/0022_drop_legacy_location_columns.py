"""drop the legacy free-text location columns (R-04 contract phase)

Revision ID: 0022
Revises: 0021

US-002 / R-04: ``0015`` kept ``materials.default_stock_location`` and
``inventory_transactions.stock_location`` as display/fallback columns while the
FKs were backfilled. New writes have been FK-only since T7 phase 1. This is the
contract step: refuse to drop anything while a legacy value is unmapped or
disagrees with its FK, then remove both columns.

The API keeps the same response fields; they are derived from the FK in the
serializers, so the OpenAPI contract is unchanged.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0022"
down_revision: Union[str, None] = "0021"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_BACKFILL_MATERIALS = """
UPDATE materials
SET default_location_id = (
    SELECT l.id FROM stock_locations l
    WHERE lower(trim(l.code)) = lower(trim(materials.default_stock_location))
)
WHERE default_location_id IS NULL
  AND default_stock_location IS NOT NULL
"""

_BACKFILL_TRANSACTIONS = """
UPDATE inventory_transactions
SET location_id = (
    SELECT l.id FROM stock_locations l
    WHERE lower(trim(l.code)) = lower(trim(inventory_transactions.stock_location))
)
WHERE location_id IS NULL
  AND stock_location IS NOT NULL
"""

_GUARD_QUERIES = {
    "material_mismatch": """
        SELECT count(*) FROM materials m
        JOIN stock_locations l ON l.id = m.default_location_id
        WHERE m.default_stock_location IS NOT NULL
          AND lower(trim(m.default_stock_location)) <> lower(trim(l.code))
    """,
    "material_unmapped": """
        SELECT count(*) FROM materials
        WHERE default_stock_location IS NOT NULL
          AND default_location_id IS NULL
    """,
    "transaction_mismatch": """
        SELECT count(*) FROM inventory_transactions t
        JOIN stock_locations l ON l.id = t.location_id
        WHERE t.stock_location IS NOT NULL
          AND lower(trim(t.stock_location)) <> lower(trim(l.code))
    """,
    "transaction_unmapped": """
        SELECT count(*) FROM inventory_transactions
        WHERE stock_location IS NOT NULL
          AND location_id IS NULL
    """,
}


def _guard_and_backfill() -> None:
    bind = op.get_bind()
    # 0015 already backfilled; this is a safety net for rows written by an older
    # client between the expand and contract steps.
    bind.execute(sa.text(_BACKFILL_MATERIALS))
    bind.execute(sa.text(_BACKFILL_TRANSACTIONS))

    counts = {
        name: int(bind.execute(sa.text(query)).scalar_one())
        for name, query in _GUARD_QUERIES.items()
    }
    if any(counts.values()):
        raise RuntimeError(
            "Legacy location contract is not clean: "
            f"{counts}. Run scripts/check_legacy_locations.py --strict and "
            "correct the rows before dropping the columns."
        )


def upgrade() -> None:
    _guard_and_backfill()
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.drop_column("default_stock_location")
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_column("stock_location")


def downgrade() -> None:
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("default_stock_location", sa.String(length=120), nullable=True)
        )
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("stock_location", sa.String(length=120), nullable=True)
        )

    bind = op.get_bind()
    bind.execute(
        sa.text(
            """
            UPDATE materials
            SET default_stock_location = (
                SELECT l.code FROM stock_locations l
                WHERE l.id = materials.default_location_id
            )
            WHERE default_location_id IS NOT NULL
            """
        )
    )
    bind.execute(
        sa.text(
            """
            UPDATE inventory_transactions
            SET stock_location = (
                SELECT l.code FROM stock_locations l
                WHERE l.id = inventory_transactions.location_id
            )
            WHERE location_id IS NOT NULL
            """
        )
    )
