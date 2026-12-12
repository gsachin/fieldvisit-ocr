"""R-03: verified primary centre contact and code-scoped outbox rows

Revision ID: 0021
Revises: 0020

- centres cache the one verified primary contact (normalised phone + who/when).
- centre_contact_verifications holds the append-only OTP attempts (HMAC only,
  one pending row per centre).
- notifications_outbox gains ``code_scope``/``code_reference`` so a code row
  can be a centre-contact verification instead of a ticket verification; the
  ciphertext is bound to that reference as associated data.

Existing centres start unverified (no backfill): the pilot uses the audited
delivery override until a contact is verified. Everything is additive.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0021"
down_revision: Union[str, None] = "0020"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("centres", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("primary_contact_phone", sa.String(length=20), nullable=True)
        )
        batch_op.add_column(
            sa.Column(
                "primary_contact_verified_at",
                sa.DateTime(timezone=True),
                nullable=True,
            )
        )
        batch_op.add_column(
            sa.Column("primary_contact_verified_by", sa.Uuid(), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_centres_primary_contact_verified_by_users",
            "users",
            ["primary_contact_verified_by"],
            ["id"],
            ondelete="SET NULL",
        )

    with op.batch_alter_table("notifications_outbox", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "code_scope",
                sa.String(length=30),
                nullable=False,
                server_default="ticket_verification",
            )
        )
        batch_op.add_column(
            sa.Column("code_reference", sa.String(length=120), nullable=True)
        )

    op.create_table(
        "centre_contact_verifications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("centre_id", sa.Uuid(), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=False),
        sa.Column("code_hash", sa.String(length=255), nullable=False),
        sa.Column(
            "hmac_key_id", sa.String(length=64), nullable=False,
            server_default="dev-hmac-v1",
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_attempts", sa.Integer(), nullable=False, server_default="5"),
        sa.Column(
            "status", sa.String(length=20), nullable=False, server_default="pending"
        ),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("verified_by", sa.Uuid(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("request_id", sa.String(length=100), nullable=True),
        sa.Column(
            "delivery_status", sa.String(length=20), nullable=False,
            server_default="queued",
        ),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["centre_id"], ["centres.id"], ondelete="CASCADE",
            name=op.f("fk_centre_contact_verifications_centre_id_centres"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name=op.f("fk_centre_contact_verifications_created_by_users"),
        ),
        sa.ForeignKeyConstraint(
            ["verified_by"], ["users.id"], ondelete="SET NULL",
            name=op.f("fk_centre_contact_verifications_verified_by_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_centre_contact_verifications")),
    )
    with op.batch_alter_table(
        "centre_contact_verifications", schema=None
    ) as batch_op:
        batch_op.create_index(
            "ix_centre_contact_verifications_centre_id", ["centre_id"]
        )
        batch_op.create_index(
            "ix_centre_contact_verifications_status", ["status"]
        )
        batch_op.create_index(
            "ix_centre_contact_verifications_centre_status",
            ["centre_id", "status"],
        )
        batch_op.create_index(
            "ux_centre_contact_verifications_pending",
            ["centre_id"],
            unique=True,
            sqlite_where=sa.text("status = 'pending'"),
            postgresql_where=sa.text("status = 'pending'"),
        )


def downgrade() -> None:
    with op.batch_alter_table(
        "centre_contact_verifications", schema=None
    ) as batch_op:
        batch_op.drop_index("ux_centre_contact_verifications_pending")
        batch_op.drop_index("ix_centre_contact_verifications_centre_status")
        batch_op.drop_index("ix_centre_contact_verifications_status")
        batch_op.drop_index("ix_centre_contact_verifications_centre_id")
    op.drop_table("centre_contact_verifications")

    with op.batch_alter_table("notifications_outbox", schema=None) as batch_op:
        batch_op.drop_column("code_reference")
        batch_op.drop_column("code_scope")

    with op.batch_alter_table("centres", schema=None) as batch_op:
        batch_op.drop_constraint(
            "fk_centres_primary_contact_verified_by_users", type_="foreignkey"
        )
        batch_op.drop_column("primary_contact_verified_by")
        batch_op.drop_column("primary_contact_verified_at")
        batch_op.drop_column("primary_contact_phone")
