"""add stock locations master and ledger/default location references

Revision ID: 0015
Revises: 0014

US-002 / TRD-02 (expand phase): introduce ``stock_locations`` with a
stores/van/engineer kind, add the location FK to the append-only ledger and
the default-location FK to the material master, and backfill existing
free-text locations so no historical row loses its location. The legacy
``stock_location`` / ``default_stock_location`` strings are retained
(contract phase) and always mirror the master code.
"""
from __future__ import annotations

import uuid
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0015"
down_revision: Union[str, None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _location_table():
    return sa.table(
        "stock_locations",
        sa.column("id", sa.Uuid()),
        sa.column("code", sa.String()),
        sa.column("name", sa.String()),
        sa.column("kind", sa.String()),
        sa.column("active", sa.Boolean()),
    )


def _backfill_existing_locations() -> None:
    bind = op.get_bind()
    materials = sa.table(
        "materials",
        sa.column("default_stock_location", sa.String()),
        sa.column("default_location_id", sa.Uuid()),
    )
    transactions = sa.table(
        "inventory_transactions",
        sa.column("stock_location", sa.String()),
        sa.column("location_id", sa.Uuid()),
    )

    names: set[str] = set()
    for column in (materials.c.default_stock_location, transactions.c.stock_location):
        for (raw,) in bind.execute(sa.select(column).where(column.is_not(None))).all():
            if raw and raw.strip():
                names.add(" ".join(raw.split()).strip())

    by_key: dict[str, uuid.UUID] = {}
    locations = _location_table()
    for name in sorted(names):
        key = name.casefold()
        if key in by_key:
            continue
        code = name if len(name) <= 60 else f"{name[:51]}-{uuid.uuid5(uuid.NAMESPACE_URL, key).hex[:8]}"
        location_id = uuid.uuid5(uuid.NAMESPACE_URL, f"anita:stock-location:{key}")
        bind.execute(
            locations.insert().values(
                id=location_id,
                code=code,
                name=name[:120],
                kind="stores",
                active=True,
            )
        )
        by_key[key] = location_id

    for key, location_id in by_key.items():
        bind.execute(
            materials.update()
            .where(sa.func.lower(sa.func.trim(materials.c.default_stock_location)) == key)
            .values(default_location_id=location_id)
        )
        bind.execute(
            transactions.update()
            .where(sa.func.lower(sa.func.trim(transactions.c.stock_location)) == key)
            .values(location_id=location_id)
        )


def upgrade() -> None:
    op.create_table(
        "stock_locations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=60), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False, server_default="stores"),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_stock_locations")),
    )
    with op.batch_alter_table("stock_locations", schema=None) as batch_op:
        batch_op.create_index("ix_stock_locations_code", ["code"], unique=True)

    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.add_column(sa.Column("default_location_id", sa.Uuid(), nullable=True))
        batch_op.add_column(sa.Column("category", sa.String(length=80), nullable=True))
        batch_op.create_foreign_key(
            "fk_materials_default_location_id_stock_locations",
            "stock_locations",
            ["default_location_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_materials_default_location_id", ["default_location_id"])

    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("location_id", sa.Uuid(), nullable=True))
        batch_op.create_foreign_key(
            "fk_inventory_transactions_location_id_stock_locations",
            "stock_locations",
            ["location_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_inventory_transactions_location_id", ["location_id"])

    _backfill_existing_locations()


def downgrade() -> None:
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_index("ix_inventory_transactions_location_id")
        batch_op.drop_constraint(
            "fk_inventory_transactions_location_id_stock_locations", type_="foreignkey"
        )
        batch_op.drop_column("location_id")

    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.drop_index("ix_materials_default_location_id")
        batch_op.drop_constraint(
            "fk_materials_default_location_id_stock_locations", type_="foreignkey"
        )
        batch_op.drop_column("category")
        batch_op.drop_column("default_location_id")

    with op.batch_alter_table("stock_locations", schema=None) as batch_op:
        batch_op.drop_index("ix_stock_locations_code")
    op.drop_table("stock_locations")
