"""add service report PDF lifecycle and signed-copy storage

Revision ID: 0012
Revises: 0011

US-012/MOD-05 (docs/sdlc/29-us012-service-report-pdf.md): generated PDF
state on service_reports plus separately stored signed customer copy.
Existing issued reports start at pdf_status=not_generated and render
on demand from their immutable snapshots.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: Union[str, None] = "0011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("service_reports", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("pdf_status", sa.String(length=20), nullable=False, server_default="not_generated")
        )
        batch_op.add_column(sa.Column("pdf_storage_key", sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column("pdf_sha256", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("pdf_template_version", sa.String(length=40), nullable=True))
        batch_op.add_column(sa.Column("pdf_error_code", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("pdf_generated_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("signed_storage_key", sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column("signed_sha256", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("signed_uploaded_by", sa.Uuid(), nullable=True))
        batch_op.add_column(sa.Column("signed_uploaded_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_foreign_key(
            batch_op.f("fk_service_reports_signed_uploaded_by_users"),
            "users",
            ["signed_uploaded_by"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(batch_op.f("ix_service_reports_pdf_status"), ["pdf_status"])


def downgrade() -> None:
    with op.batch_alter_table("service_reports", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_service_reports_pdf_status"))
        batch_op.drop_constraint(
            batch_op.f("fk_service_reports_signed_uploaded_by_users"),
            type_="foreignkey",
        )
        batch_op.drop_column("signed_uploaded_at")
        batch_op.drop_column("signed_uploaded_by")
        batch_op.drop_column("signed_sha256")
        batch_op.drop_column("signed_storage_key")
        batch_op.drop_column("pdf_generated_at")
        batch_op.drop_column("pdf_error_code")
        batch_op.drop_column("pdf_template_version")
        batch_op.drop_column("pdf_sha256")
        batch_op.drop_column("pdf_storage_key")
        batch_op.drop_column("pdf_status")
