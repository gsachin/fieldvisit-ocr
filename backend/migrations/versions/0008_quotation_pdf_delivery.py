"""add quotation PDF state, delivery events and register indexes

Revision ID: 0008
Revises: 0007

MOD-04 Slice B (docs/sdlc/25-mod04-commercial-scope.md): PDF generation
state on quotations, the append-only commercial delivery log, and the
register query indexes.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("quotations", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("pdf_status", sa.String(length=20), nullable=False, server_default="not_generated")
        )
        batch_op.add_column(sa.Column("pdf_storage_key", sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column("pdf_sha256", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("pdf_template_version", sa.String(length=40), nullable=True))
        batch_op.add_column(sa.Column("pdf_error_code", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("pdf_generated_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_index("ix_quotations_status_created", ["status", "created_at"])
        batch_op.create_index("ix_quotations_centre_created", ["centre_id", "created_at"])
        batch_op.create_index(batch_op.f("ix_quotations_pdf_status"), ["pdf_status"])

    op.create_table(
        "commercial_delivery_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("quotation_id", sa.Uuid(), nullable=False),
        sa.Column("channel", sa.String(length=20), nullable=False),
        sa.Column("recipient_masked", sa.String(length=120), nullable=True),
        sa.Column("sender_user_id", sa.Uuid(), nullable=True),
        sa.Column("provider", sa.String(length=40), nullable=True),
        sa.Column("provider_message_id", sa.String(length=120), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="sent"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["quotation_id"], ["quotations.id"],
            name=op.f("fk_commercial_delivery_events_quotation_id_quotations"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["sender_user_id"], ["users.id"],
            name=op.f("fk_commercial_delivery_events_sender_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_commercial_delivery_events")),
    )
    with op.batch_alter_table("commercial_delivery_events", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_commercial_delivery_events_quotation_id"), ["quotation_id"]
        )
        batch_op.create_index(
            batch_op.f("ix_commercial_delivery_events_status"), ["status"]
        )


def downgrade() -> None:
    op.drop_table("commercial_delivery_events")
    with op.batch_alter_table("quotations", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_quotations_pdf_status"))
        batch_op.drop_index("ix_quotations_centre_created")
        batch_op.drop_index("ix_quotations_status_created")
        batch_op.drop_column("pdf_generated_at")
        batch_op.drop_column("pdf_error_code")
        batch_op.drop_column("pdf_template_version")
        batch_op.drop_column("pdf_sha256")
        batch_op.drop_column("pdf_storage_key")
        batch_op.drop_column("pdf_status")
