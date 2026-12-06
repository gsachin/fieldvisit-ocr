"""add MOD-04 quotations, customer POs, parts releases and tax masters

Revision ID: 0007
Revises: 0006

MOD-04 Slice A (docs/sdlc/25-mod04-commercial-scope.md): GST quotations with
FY numbering, customer PO capture, per-line parts releases, plus the
material/centre tax-master columns the GST calculator consumes.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: Union[str, None] = "0006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    ]


def upgrade() -> None:
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.add_column(sa.Column("hsn_sac", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("gst_rate_bp", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("part_number", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("barcode", sa.String(length=80), nullable=True))
    with op.batch_alter_table("centres", schema=None) as batch_op:
        batch_op.add_column(sa.Column("gstin", sa.String(length=15), nullable=True))
        batch_op.add_column(sa.Column("pan", sa.String(length=10), nullable=True))

    op.create_table(
        "quotation_number_counters",
        sa.Column("financial_year_start", sa.Integer(), nullable=False),
        sa.Column("last_sequence", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("financial_year_start", name=op.f("pk_quotation_number_counters")),
    )

    op.create_table(
        "quotations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("number", sa.String(length=30), nullable=True),
        sa.Column("ticket_id", sa.Uuid(), nullable=False),
        sa.Column("centre_id", sa.Uuid(), nullable=False),
        sa.Column("crm_id", sa.String(length=80), nullable=True),
        sa.Column("engineer_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False, server_default="INR"),
        sa.Column("subtotal_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("discount_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("taxable_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cgst_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("sgst_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("igst_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tax_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("customer_gstin", sa.String(length=15), nullable=True),
        sa.Column("place_of_supply_state_code", sa.String(length=2), nullable=True),
        sa.Column("terms", sa.Text(), nullable=True),
        sa.Column("valid_until", sa.Date(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        *_timestamps(),
        sa.ForeignKeyConstraint(
            ["ticket_id"], ["tickets.id"],
            name=op.f("fk_quotations_ticket_id_tickets"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["centre_id"], ["centres.id"],
            name=op.f("fk_quotations_centre_id_centres"),
        ),
        sa.ForeignKeyConstraint(
            ["engineer_id"], ["users.id"],
            name=op.f("fk_quotations_engineer_id_users"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name=op.f("fk_quotations_created_by_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_quotations")),
        sa.UniqueConstraint("number", name=op.f("uq_quotations_number")),
    )
    with op.batch_alter_table("quotations", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_quotations_ticket_id"), ["ticket_id"])
        batch_op.create_index(batch_op.f("ix_quotations_centre_id"), ["centre_id"])
        batch_op.create_index(batch_op.f("ix_quotations_status"), ["status"])

    op.create_table(
        "quotation_lines",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("quotation_id", sa.Uuid(), nullable=False),
        sa.Column("line_no", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("material_id", sa.Uuid(), nullable=True),
        sa.Column("description", sa.String(length=300), nullable=False),
        sa.Column("hsn_sac", sa.String(length=20), nullable=True),
        sa.Column("quantity", sa.Numeric(12, 3), nullable=False),
        sa.Column("unit", sa.String(length=20), nullable=True),
        sa.Column("rate_paise", sa.Integer(), nullable=False),
        sa.Column("discount_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("gst_rate_bp", sa.Integer(), nullable=False),
        sa.Column("line_total_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tax_paise", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.CheckConstraint("quantity > 0", name="ck_quotation_lines_quantity_positive"),
        sa.CheckConstraint("rate_paise >= 0", name="ck_quotation_lines_rate_nonnegative"),
        sa.CheckConstraint("discount_paise >= 0", name="ck_quotation_lines_discount_nonnegative"),
        sa.CheckConstraint(
            "gst_rate_bp >= 0 AND gst_rate_bp <= 10000", name="ck_quotation_lines_gst_rate"
        ),
        sa.ForeignKeyConstraint(
            ["quotation_id"], ["quotations.id"],
            name=op.f("fk_quotation_lines_quotation_id_quotations"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["material_id"], ["materials.id"],
            name=op.f("fk_quotation_lines_material_id_materials"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_quotation_lines")),
        sa.UniqueConstraint("quotation_id", "line_no", name="uq_quotation_lines_no"),
    )
    with op.batch_alter_table("quotation_lines", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_quotation_lines_quotation_id"), ["quotation_id"])

    op.create_table(
        "purchase_orders",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("quotation_id", sa.Uuid(), nullable=False),
        sa.Column("po_number", sa.String(length=80), nullable=False),
        sa.Column("po_date", sa.Date(), nullable=True),
        sa.Column("value_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("billing_address", sa.Text(), nullable=True),
        sa.Column("delivery_address", sa.Text(), nullable=True),
        sa.Column("pan", sa.String(length=10), nullable=True),
        sa.Column("gstin", sa.String(length=15), nullable=True),
        sa.Column("contact", sa.String(length=200), nullable=True),
        sa.Column("terms", sa.Text(), nullable=True),
        sa.Column("document_attachment_id", sa.Uuid(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="draft"),
        sa.Column("approved_by", sa.Uuid(), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("exception_reason", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        *_timestamps(),
        sa.ForeignKeyConstraint(
            ["quotation_id"], ["quotations.id"],
            name=op.f("fk_purchase_orders_quotation_id_quotations"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["document_attachment_id"], ["attachments.id"],
            name=op.f("fk_purchase_orders_document_attachment_id_attachments"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["approved_by"], ["users.id"],
            name=op.f("fk_purchase_orders_approved_by_users"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name=op.f("fk_purchase_orders_created_by_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_purchase_orders")),
    )
    with op.batch_alter_table("purchase_orders", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_purchase_orders_quotation_id"), ["quotation_id"])
        batch_op.create_index(batch_op.f("ix_purchase_orders_po_number"), ["po_number"])
        batch_op.create_index(batch_op.f("ix_purchase_orders_status"), ["status"])

    op.create_table(
        "purchase_order_lines",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("po_id", sa.Uuid(), nullable=False),
        sa.Column("line_no", sa.Integer(), nullable=False),
        sa.Column("description", sa.String(length=300), nullable=False),
        sa.Column("hsn_sac", sa.String(length=20), nullable=True),
        sa.Column("quantity", sa.Numeric(12, 3), nullable=False),
        sa.Column("rate_paise", sa.Integer(), nullable=False),
        sa.Column("discount_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("gst_rate_bp", sa.Integer(), nullable=False),
        sa.Column("taxable_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tax_paise", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_paise", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.CheckConstraint("quantity > 0", name="ck_po_lines_quantity_positive"),
        sa.ForeignKeyConstraint(
            ["po_id"], ["purchase_orders.id"],
            name=op.f("fk_purchase_order_lines_po_id_purchase_orders"), ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_purchase_order_lines")),
        sa.UniqueConstraint("po_id", "line_no", name="uq_po_lines_no"),
    )
    with op.batch_alter_table("purchase_order_lines", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_purchase_order_lines_po_id"), ["po_id"])

    op.create_table(
        "parts_releases",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("quotation_id", sa.Uuid(), nullable=False),
        sa.Column("purchase_order_id", sa.Uuid(), nullable=True),
        sa.Column("quotation_line_id", sa.Uuid(), nullable=False),
        sa.Column("ticket_id", sa.Uuid(), nullable=False),
        sa.Column("material_id", sa.Uuid(), nullable=False),
        sa.Column("quantity", sa.Numeric(12, 3), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="approved"),
        sa.Column("exception_type", sa.String(length=20), nullable=True),
        sa.Column("exception_reason", sa.Text(), nullable=True),
        sa.Column("released_by", sa.Uuid(), nullable=False),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        *_timestamps(),
        sa.ForeignKeyConstraint(
            ["quotation_id"], ["quotations.id"],
            name=op.f("fk_parts_releases_quotation_id_quotations"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["purchase_order_id"], ["purchase_orders.id"],
            name=op.f("fk_parts_releases_purchase_order_id_purchase_orders"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["quotation_line_id"], ["quotation_lines.id"],
            name=op.f("fk_parts_releases_quotation_line_id_quotation_lines"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["ticket_id"], ["tickets.id"],
            name=op.f("fk_parts_releases_ticket_id_tickets"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["material_id"], ["materials.id"],
            name=op.f("fk_parts_releases_material_id_materials"),
        ),
        sa.ForeignKeyConstraint(
            ["released_by"], ["users.id"],
            name=op.f("fk_parts_releases_released_by_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_parts_releases")),
    )
    with op.batch_alter_table("parts_releases", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_parts_releases_quotation_id"), ["quotation_id"])
        batch_op.create_index(batch_op.f("ix_parts_releases_ticket_id"), ["ticket_id"])
        batch_op.create_index(batch_op.f("ix_parts_releases_material_id"), ["material_id"])
        batch_op.create_index(batch_op.f("ix_parts_releases_status"), ["status"])


def downgrade() -> None:
    op.drop_table("parts_releases")
    op.drop_table("purchase_order_lines")
    op.drop_table("purchase_orders")
    op.drop_table("quotation_lines")
    op.drop_table("quotations")
    op.drop_table("quotation_number_counters")
    with op.batch_alter_table("centres", schema=None) as batch_op:
        batch_op.drop_column("pan")
        batch_op.drop_column("gstin")
    with op.batch_alter_table("materials", schema=None) as batch_op:
        batch_op.drop_column("barcode")
        batch_op.drop_column("part_number")
        batch_op.drop_column("gst_rate_bp")
        batch_op.drop_column("hsn_sac")
