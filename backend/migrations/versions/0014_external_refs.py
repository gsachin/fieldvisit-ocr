"""add external_refs mapping table

Revision ID: 0014
Revises: 0013

MOD-07 Phase 0 (docs/sdlc/28): generic, empty-but-owned bridge from Anita
entities to external finance-system records. No writers yet (Phase 1
ERP-CONN), and no invoice/payment entities — ADR-014 keeps billing out
of Anita; this table only ever holds references with provenance.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0014"
down_revision: Union[str, None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "external_refs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_service", sa.String(length=30), nullable=False),
        sa.Column("entity_type", sa.String(length=40), nullable=False),
        sa.Column("entity_id", sa.Uuid(), nullable=False),
        sa.Column("provider", sa.String(length=60), nullable=False),
        sa.Column("external_id", sa.String(length=120), nullable=True),
        sa.Column("external_status", sa.String(length=30), nullable=True),
        sa.Column("payload_hash", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_external_refs")),
        sa.UniqueConstraint(
            "provider", "external_id", name="uq_external_refs_provider_external"
        ),
        sa.UniqueConstraint(
            "owner_service",
            "entity_type",
            "entity_id",
            "provider",
            name="uq_external_refs_owner_entity_provider",
        ),
    )
    with op.batch_alter_table("external_refs", schema=None) as batch_op:
        batch_op.create_index(
            "ix_external_refs_owner_entity",
            ["owner_service", "entity_type", "entity_id"],
        )


def downgrade() -> None:
    op.drop_table("external_refs")
