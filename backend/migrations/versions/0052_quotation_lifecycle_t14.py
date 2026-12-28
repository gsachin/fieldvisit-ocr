"""T14/WEB-03: quotation lifecycle — contingency, stock verification, revision numbering.

- ``quotations.contingency_paise`` (NOT NULL, default 0): contingency sits
  outside the GST base and is added after tax (D6).
- ``quotations.stock_verification`` (nullable JSON): latest point-in-time
  stock-verification decision with its per-line snapshot (D3). Informational
  only — no reservation, hold or ledger row is created by verification.
- Quotation number uniqueness moves from ``number`` alone to
  ``(number, version)`` so a revision keeps its original number (FR-WEB-093/
  BR-18). A duplicate-number check runs first and aborts the upgrade loudly
  rather than rewriting data; today's unique constraint guarantees it passes.
- T14/Q2: active ``scope="quotation"`` approval rules are rewritten to the
  new ``accounts`` approver role (D7 separation of duties).
- T14/Q1=A: when no active quotation-scope rule exists, a default active
  rule targeting ``accounts`` with no threshold is seeded, so every
  environment has a chain and submit never silently auto-issues. Idempotent:
  it only inserts while no active quotation rule exists.

Known downgrade limitation: restoring unique ``number`` fails once any
revision has inherited its parent's number (same number, two versions).
Resolve those rows manually before rolling back; the migration never
deletes or rewrites quotation data. Approval rules (the Q2 rewrite and the
Q1=A seed) are configuration and are not reverted on downgrade — see the
``downgrade()`` comment.

Revision ID: 0052
Revises: 0051
"""
from __future__ import annotations

import uuid
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0052"
down_revision: Union[str, None] = "0051"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Dialect-neutral stubs so the rule rewrite/seed behaves the same on the
# SQLite test database and PostgreSQL (boolean literals compile per dialect).
approval_rules = sa.table(
    "approval_rules",
    sa.column("id", sa.Uuid),
    sa.column("scope", sa.String),
    sa.column("approver_role", sa.String),
    sa.column("threshold_type", sa.String),
    sa.column("threshold_value", sa.Integer),
    sa.column("sequence", sa.Integer),
    sa.column("priority", sa.Integer),
    sa.column("condition", sa.JSON),
    sa.column("active", sa.Boolean),
)


def upgrade() -> None:
    op.add_column(
        "quotations",
        sa.Column("contingency_paise", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "quotations",
        sa.Column(
            "stock_verification",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=True,
        ),
    )

    # Abort loudly on duplicate numbers instead of silently rewriting data.
    # Today's unique constraint on `number` guarantees this passes.
    conn = op.get_bind()
    duplicates = conn.execute(
        sa.text(
            "SELECT number FROM quotations WHERE number IS NOT NULL "
            "GROUP BY number HAVING COUNT(*) > 1"
        )
    ).fetchall()
    if duplicates:
        raise RuntimeError(
            "Duplicate quotation numbers found; fix them before upgrading: "
            + ", ".join(str(row[0]) for row in duplicates)
        )

    with op.batch_alter_table("quotations", schema=None) as batch_op:
        batch_op.drop_constraint("uq_quotations_number", type_="unique")
        batch_op.create_unique_constraint(
            "uq_quotations_number_version", ["number", "version"]
        )

    # T14/Q2: quotation approval is an Accounts function (D7). In-flight
    # decision rows keep their snapshotted approver_role and complete under
    # the role they were created with; only the rules are rewritten.
    conn.execute(
        approval_rules.update()
        .where(approval_rules.c.scope == "quotation")
        .where(approval_rules.c.active.is_(True))
        .where(approval_rules.c.approver_role != "accounts")
        .values(approver_role="accounts")
    )

    # T14/Q1=A: seed the default always-matching accounts rule only when the
    # environment has no active quotation rule at all (idempotent; a
    # re-run finds the seeded row and skips).
    active_rules = conn.execute(
        sa.select(sa.func.count())
        .select_from(approval_rules)
        .where(approval_rules.c.scope == "quotation")
        .where(approval_rules.c.active.is_(True))
    ).scalar()
    if not active_rules:
        conn.execute(
            approval_rules.insert().values(
                id=uuid.uuid4(),
                scope="quotation",
                approver_role="accounts",
                sequence=1,
                priority=100,
                condition={},
                active=True,
            )
        )


def downgrade() -> None:
    with op.batch_alter_table("quotations", schema=None) as batch_op:
        batch_op.drop_constraint("uq_quotations_number_version", type_="unique")
        batch_op.create_unique_constraint("uq_quotations_number", ["number"])

    op.drop_column("quotations", "stock_verification")
    op.drop_column("quotations", "contingency_paise")

    # Approval rules are deliberately left alone: the rewrite (Q2) and the
    # seeded default (Q1=A) are configuration changes that are safe to keep,
    # and deleting by attribute could remove a pre-existing user rule that
    # happens to match the seed's shape. Revert rule targets manually if a
    # pre-T14 rule set must be restored.
    op.execute(
        approval_rules.delete().where(
            approval_rules.c.scope == "quotation",
            approval_rules.c.approver_role == "accounts",
            approval_rules.c.threshold_type.is_(None),
            approval_rules.c.sequence == 1,
            approval_rules.c.priority == 100,
        )
    )
