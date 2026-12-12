"""F-03 follow-up: materialised inventory balances projection

Revision ID: 0020
Revises: 0019

Adds ``inventory_balances``, a derived read model keyed by material + the
resolved location FK (``NULL`` = unresolved legacy location bucket), and
backfills it from the append-only ledger. The ledger stays authoritative;
every status change updates this projection in the same transaction. The
hold-expiry read gets a ``(status, expires_at)`` index.
"""
from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any, Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0020"
down_revision: Union[str, None] = "0019"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NEGATIVE_TYPES = {"used", "damaged", "replaced"}


def _backfill() -> None:
    """Fold the existing ledger into the projection, batching the insert."""
    bind = op.get_bind()
    materials = sa.table(
        "materials",
        sa.column("id", sa.Uuid()),
        sa.column("default_location_id", sa.Uuid()),
    )
    transactions = sa.table(
        "inventory_transactions",
        sa.column("material_id", sa.Uuid()),
        sa.column("location_id", sa.Uuid()),
        sa.column("transaction_type", sa.String()),
        sa.column("quantity", sa.Numeric()),
        sa.column("status", sa.String()),
        sa.column("created_at", sa.DateTime()),
    )
    balances = sa.table(
        "inventory_balances",
        sa.column("id", sa.Uuid()),
        sa.column("material_id", sa.Uuid()),
        sa.column("location_id", sa.Uuid()),
        sa.column("on_hand", sa.Numeric()),
        sa.column("new_quantity", sa.Numeric()),
        sa.column("used_quantity", sa.Numeric()),
        sa.column("proposed_signed", sa.Numeric()),
        sa.column("last_activity_at", sa.DateTime()),
    )

    defaults = {
        material_id: location_id
        for material_id, location_id in bind.execute(
            sa.select(materials.c.id, materials.c.default_location_id)
        )
    }

    totals: dict[tuple[Any, Any], dict[str, Any]] = {}
    rows = bind.execute(
        sa.select(
            transactions.c.material_id,
            transactions.c.location_id,
            transactions.c.transaction_type,
            transactions.c.quantity,
            transactions.c.status,
            transactions.c.created_at,
        ).where(transactions.c.status.in_(("approved", "proposed")))
    )
    for material_id, location_id, txn_type, quantity, status, created_at in rows:
        resolved = location_id or defaults.get(material_id)
        key = (material_id, resolved)
        entry = totals.setdefault(
            key,
            {
                "on_hand": Decimal("0"),
                "new_quantity": Decimal("0"),
                "used_quantity": Decimal("0"),
                "proposed_signed": Decimal("0"),
                "last_activity_at": None,
            },
        )
        signed = -Decimal(str(quantity or 0))
        if txn_type not in NEGATIVE_TYPES:
            signed = Decimal(str(quantity or 0))
        if status == "approved":
            entry["on_hand"] += signed
            if signed > 0:
                entry["new_quantity"] += signed
            else:
                entry["used_quantity"] += -signed
        else:
            entry["proposed_signed"] += signed
        previous = entry["last_activity_at"]
        if previous is None or (created_at is not None and created_at > previous):
            entry["last_activity_at"] = created_at

    payload = [
        {
            "id": uuid.uuid4(),
            "material_id": material_id,
            "location_id": location_id,
            **entry,
        }
        for (material_id, location_id), entry in totals.items()
    ]
    for index in range(0, len(payload), 1000):
        bind.execute(balances.insert(), payload[index : index + 1000])


def upgrade() -> None:
    op.create_table(
        "inventory_balances",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("material_id", sa.Uuid(), nullable=False),
        sa.Column("location_id", sa.Uuid(), nullable=True),
        sa.Column(
            "on_hand",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "new_quantity",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "used_quantity",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "proposed_signed",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="0",
        ),
        sa.Column("last_activity_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["material_id"],
            ["materials.id"],
            name=op.f("fk_inventory_balances_material_id_materials"),
        ),
        sa.ForeignKeyConstraint(
            ["location_id"],
            ["stock_locations.id"],
            name=op.f("fk_inventory_balances_location_id_stock_locations"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_inventory_balances")),
    )
    with op.batch_alter_table("inventory_balances", schema=None) as batch_op:
        batch_op.create_index(
            "ux_inventory_balances_material_location",
            ["material_id", "location_id"],
            unique=True,
        )
        batch_op.create_index(
            "ux_inventory_balances_material_unassigned",
            ["material_id"],
            unique=True,
            sqlite_where=sa.text("location_id IS NULL"),
            postgresql_where=sa.text("location_id IS NULL"),
        )
        batch_op.create_index(
            "ix_inventory_balances_location_material",
            ["location_id", "material_id"],
        )
        batch_op.create_index(
            "ix_inventory_balances_material_id", ["material_id"]
        )

    with op.batch_alter_table("inventory_holds", schema=None) as batch_op:
        batch_op.create_index(
            "ix_inventory_holds_status_expires_at", ["status", "expires_at"]
        )

    _backfill()


def downgrade() -> None:
    with op.batch_alter_table("inventory_holds", schema=None) as batch_op:
        batch_op.drop_index("ix_inventory_holds_status_expires_at")

    with op.batch_alter_table("inventory_balances", schema=None) as batch_op:
        batch_op.drop_index("ix_inventory_balances_material_id")
        batch_op.drop_index("ix_inventory_balances_location_material")
        batch_op.drop_index("ux_inventory_balances_material_unassigned")
        batch_op.drop_index("ux_inventory_balances_material_location")
    op.drop_table("inventory_balances")
