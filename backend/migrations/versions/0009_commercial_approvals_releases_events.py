"""add approval workflow, release hardening and commercial outbox

Revision ID: 0009
Revises: 0008

MOD-04 Slice C (docs/sdlc/25-mod04-commercial-scope.md §3 Slice C):
configurable sequential approvals (rules extension + append-only decisions
+ time-boxed delegations), blocked/reversed release records linked to
inventory transactions, and the transactional commercial outbox.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: Union[str, None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("approval_rules", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("scope", sa.String(length=20), nullable=False, server_default="ticket")
        )
        batch_op.add_column(sa.Column("threshold_type", sa.String(length=30), nullable=True))
        batch_op.add_column(sa.Column("threshold_value", sa.Integer(), nullable=True))
        batch_op.add_column(
            sa.Column("sequence", sa.Integer(), nullable=False, server_default="1")
        )
        batch_op.create_index(batch_op.f("ix_approval_rules_scope"), ["scope"])

    with op.batch_alter_table("parts_releases", schema=None) as batch_op:
        batch_op.add_column(sa.Column("blocked_reason", sa.String(length=300), nullable=True))
        batch_op.add_column(sa.Column("reversal_of_id", sa.Uuid(), nullable=True))
        batch_op.add_column(sa.Column("reversal_reason", sa.Text(), nullable=True))
        batch_op.create_foreign_key(
            batch_op.f("fk_parts_releases_reversal_of_id_parts_releases"),
            "parts_releases",
            ["reversal_of_id"],
            ["id"],
            ondelete="SET NULL",
        )

    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("parts_release_id", sa.Uuid(), nullable=True))
        batch_op.create_foreign_key(
            batch_op.f("fk_inventory_transactions_parts_release_id_parts_releases"),
            "parts_releases",
            ["parts_release_id"],
            ["id"],
            ondelete="SET NULL",
        )

    op.create_table(
        "approval_decisions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("entity_type", sa.String(length=30), nullable=False),
        sa.Column("entity_id", sa.Uuid(), nullable=False),
        sa.Column("rule_id", sa.Uuid(), nullable=True),
        sa.Column("batch", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("sequence_no", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("approver_role", sa.String(length=40), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
        sa.Column("decided_by", sa.Uuid(), nullable=True),
        sa.Column("on_behalf_of", sa.Uuid(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("request_id", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["rule_id"], ["approval_rules.id"],
            name=op.f("fk_approval_decisions_rule_id_approval_rules"), ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["decided_by"], ["users.id"],
            name=op.f("fk_approval_decisions_decided_by_users"), ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["on_behalf_of"], ["users.id"],
            name=op.f("fk_approval_decisions_on_behalf_of_users"), ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_approval_decisions")),
        sa.UniqueConstraint(
            "entity_type", "entity_id", "rule_id", "batch",
            name="uq_approval_decisions_entity_rule_batch",
        ),
    )
    with op.batch_alter_table("approval_decisions", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_approval_decisions_entity_type"), ["entity_type"])
        batch_op.create_index(batch_op.f("ix_approval_decisions_entity_id"), ["entity_id"])
        batch_op.create_index(batch_op.f("ix_approval_decisions_status"), ["status"])

    op.create_table(
        "approval_delegations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("delegator_user_id", sa.Uuid(), nullable=False),
        sa.Column("delegate_user_id", sa.Uuid(), nullable=False),
        sa.Column("approver_role", sa.String(length=40), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["delegator_user_id"], ["users.id"],
            name=op.f("fk_approval_delegations_delegator_user_id_users"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["delegate_user_id"], ["users.id"],
            name=op.f("fk_approval_delegations_delegate_user_id_users"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name=op.f("fk_approval_delegations_created_by_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_approval_delegations")),
    )
    with op.batch_alter_table("approval_delegations", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_approval_delegations_delegator_user_id"), ["delegator_user_id"]
        )
        batch_op.create_index(
            batch_op.f("ix_approval_delegations_delegate_user_id"), ["delegate_user_id"]
        )

    op.create_table(
        "commercial_outbox_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("event_type", sa.String(length=60), nullable=False),
        sa.Column("ordering_key", sa.String(length=120), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_commercial_outbox_events")),
    )
    with op.batch_alter_table("commercial_outbox_events", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_commercial_outbox_events_event_type"), ["event_type"])
        batch_op.create_index(batch_op.f("ix_commercial_outbox_events_ordering_key"), ["ordering_key"])
        batch_op.create_index(batch_op.f("ix_commercial_outbox_events_status"), ["status"])


def downgrade() -> None:
    op.drop_table("commercial_outbox_events")
    op.drop_table("approval_delegations")
    op.drop_table("approval_decisions")
    with op.batch_alter_table("inventory_transactions", schema=None) as batch_op:
        batch_op.drop_constraint(
            batch_op.f("fk_inventory_transactions_parts_release_id_parts_releases"),
            type_="foreignkey",
        )
        batch_op.drop_column("parts_release_id")
    with op.batch_alter_table("parts_releases", schema=None) as batch_op:
        batch_op.drop_constraint(
            batch_op.f("fk_parts_releases_reversal_of_id_parts_releases"),
            type_="foreignkey",
        )
        batch_op.drop_column("reversal_reason")
        batch_op.drop_column("reversal_of_id")
        batch_op.drop_column("blocked_reason")
    with op.batch_alter_table("approval_rules", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_approval_rules_scope"))
        batch_op.drop_column("sequence")
        batch_op.drop_column("threshold_value")
        batch_op.drop_column("threshold_type")
        batch_op.drop_column("scope")
