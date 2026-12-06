"""add close-job outcomes and service report versions

Revision ID: 0013
Revises: 0012

US-013/MOD-05: explicit job outcomes (complete/incomplete/
under_observation/parts_awaited) recorded on the ticket while it stays
open, plus append-only service-report versions for manager amendments.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: Union[str, None] = "0012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("tickets", schema=None) as batch_op:
        batch_op.add_column(sa.Column("job_outcome", sa.String(length=30), nullable=True))
        batch_op.add_column(sa.Column("job_outcome_reason", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("follow_up_date", sa.Date(), nullable=True))
        batch_op.add_column(sa.Column("outcome_recorded_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("outcome_recorded_by", sa.Uuid(), nullable=True))
        batch_op.create_foreign_key(
            batch_op.f("fk_tickets_outcome_recorded_by_users"),
            "users",
            ["outcome_recorded_by"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(batch_op.f("ix_tickets_job_outcome"), ["job_outcome"])

    op.create_table(
        "service_report_versions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("report_id", sa.Uuid(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("snapshot", sa.JSON(), nullable=False),
        sa.Column("amendment_reason", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["report_id"], ["service_reports.id"],
            name=op.f("fk_service_report_versions_report_id_service_reports"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name=op.f("fk_service_report_versions_created_by_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_service_report_versions")),
        sa.UniqueConstraint("report_id", "version", name="uq_service_report_versions_number"),
    )
    with op.batch_alter_table("service_report_versions", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_service_report_versions_report_id"), ["report_id"]
        )


def downgrade() -> None:
    op.drop_table("service_report_versions")
    with op.batch_alter_table("tickets", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_tickets_job_outcome"))
        batch_op.drop_constraint(
            batch_op.f("fk_tickets_outcome_recorded_by_users"), type_="foreignkey"
        )
        batch_op.drop_column("outcome_recorded_by")
        batch_op.drop_column("outcome_recorded_at")
        batch_op.drop_column("follow_up_date")
        batch_op.drop_column("job_outcome_reason")
        batch_op.drop_column("job_outcome")
