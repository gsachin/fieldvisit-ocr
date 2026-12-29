"""CQW/Step 5: quotation context (description + linked files) and pricing lock support.

- ``quotations.description`` (nullable TEXT): optional field-captured internal
  context for web roles only (D-CQW-04). Never embedded in the issued PDF,
  never shown to the customer, not rendered on Android after submit.
- ``attachments.quotation_id`` (nullable FK -> quotations.id, SET NULL,
  indexed): set when a ``quotation_note`` file is linked to a quotation at
  create/update (max 5, service-enforced). SET NULL keeps the file reachable
  through ``ticket_id`` if the quotation is deleted. Mirrors the
  ``submission_id``/``ticket_id``/``equipment_id`` parent-link pattern.
- Adds the ``quotation_note`` value to the ``attachment_kind`` check
  constraint (kind used by the ticket upload route for Step-5 files).

Additive only: existing rows stay unlinked (NULL) and no backfill runs in
either direction. Downgrade drops the column/index/description and restores
the five-value kind CHECK; linked rows lose their quotation link.

Revision ID: 0054
Revises: 0053
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0054"
down_revision: Union[str, None] = "0053"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OLD_KIND_VALUES = (
    "('centre_photo', 'serial_photo', 'material_slip', "
    "'completion_evidence', 'other')"
)
_NEW_KIND_VALUES = (
    "('centre_photo', 'serial_photo', 'material_slip', "
    "'completion_evidence', 'other', 'quotation_note')"
)


def upgrade() -> None:
    op.add_column(
        "quotations",
        sa.Column("description", sa.Text(), nullable=True),
    )

    # attachments: parent link + kind CHECK swap in one batch pass (SQLite
    # recreates the table once; PostgreSQL applies the statements directly).
    with op.batch_alter_table("attachments", schema=None) as batch_op:
        batch_op.add_column(sa.Column("quotation_id", sa.Uuid(), nullable=True))
        batch_op.create_index(
            "ix_attachments_quotation_id", ["quotation_id"], unique=False
        )
        batch_op.create_foreign_key(
            "fk_attachments_quotation_id_quotations",
            "quotations",
            ["quotation_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.drop_constraint("attachment_kind", type_="check")
        batch_op.create_check_constraint(
            "attachment_kind", f"kind IN {_NEW_KIND_VALUES}"
        )


def downgrade() -> None:
    # Guard: rows already using the new kind (or carrying a quotation link)
    # cannot be represented by the old five-value CHECK. Reverse the context
    # links (reassign kind or delete the rows) with audit before downgrading.
    bind = op.get_bind()
    note_rows = int(
        bind.execute(
            sa.text(
                "SELECT count(*) FROM attachments "
                "WHERE kind = 'quotation_note'"
            )
        ).scalar_one()
    )
    if note_rows:
        raise RuntimeError(
            "Cannot downgrade below 0054 while quotation context files exist: "
            f"{note_rows} attachment(s) with kind='quotation_note'. "
            "Reassign or remove them with audit before downgrading."
        )
    with op.batch_alter_table("attachments", schema=None) as batch_op:
        batch_op.drop_constraint("attachment_kind", type_="check")
        batch_op.create_check_constraint(
            "attachment_kind", f"kind IN {_OLD_KIND_VALUES}"
        )
        batch_op.drop_constraint(
            "fk_attachments_quotation_id_quotations", type_="foreignkey"
        )
        batch_op.drop_index("ix_attachments_quotation_id")
        batch_op.drop_column("quotation_id")
    op.drop_column("quotations", "description")
