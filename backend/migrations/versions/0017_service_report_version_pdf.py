"""retain the rendered PDF metadata per service-report version

Revision ID: 0017
Revises: 0016

R-01/MOD-05: an amendment resets the current report's PDF fields and
regenerates against the new snapshot, so the artifact the customer received
was previously lost. These nullable columns capture the storage key, hash,
template version and generation time of the superseded version. Storage is
content-addressed, so the bytes remain; records are retained for the 5-year
period (NFR-10) with no automatic purge.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0017"
down_revision: Union[str, None] = "0016"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("service_report_versions", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("pdf_storage_key", sa.String(length=500), nullable=True)
        )
        batch_op.add_column(
            sa.Column("pdf_sha256", sa.String(length=64), nullable=True)
        )
        batch_op.add_column(
            sa.Column("pdf_template_version", sa.String(length=40), nullable=True)
        )
        batch_op.add_column(
            sa.Column("pdf_generated_at", sa.DateTime(timezone=True), nullable=True)
        )


def downgrade() -> None:
    with op.batch_alter_table("service_report_versions", schema=None) as batch_op:
        batch_op.drop_column("pdf_generated_at")
        batch_op.drop_column("pdf_template_version")
        batch_op.drop_column("pdf_sha256")
        batch_op.drop_column("pdf_storage_key")
