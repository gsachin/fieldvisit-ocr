"""T7/WEB-01: copy legacy post_office_name into an empty post_office.

Data-only migration. Both columns stay in place because older app versions
still send post_office_name; reads prefer post_office and fall back to
post_office_name. Rows where both values are present and differ are reported
and left untouched.

Revision ID: 0049
Revises: 0048
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0049"
down_revision: Union[str, None] = "0048"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    rows = bind.execute(
        sa.text(
            "SELECT id, post_office, post_office_name FROM addresses "
            "WHERE post_office_name IS NOT NULL AND TRIM(post_office_name) <> ''"
        )
    ).all()
    copied = 0
    conflicts: list[tuple[object, str, str]] = []
    for row in rows:
        address_id, post_office, post_office_name = row[0], row[1], row[2]
        legacy = str(post_office_name)
        if post_office is None or not str(post_office).strip():
            bind.execute(
                sa.text(
                    "UPDATE addresses SET post_office = :legacy WHERE id = :id"
                ),
                {"legacy": post_office_name, "id": address_id},
            )
            copied += 1
        elif str(post_office) != legacy:
            conflicts.append((address_id, str(post_office), legacy))
    print(
        "T7/WEB-01 post_office backfill: copied "
        f"{copied} legacy post_office_name value(s) into empty post_office."
    )
    print(
        "T7/WEB-01 post_office conflicts: "
        f"{len(conflicts)} row(s) have differing post_office and "
        "post_office_name; left unchanged."
    )
    for address_id, canonical, legacy in conflicts:
        print(
            f"  address {address_id}: post_office={canonical!r} "
            f"post_office_name={legacy!r}"
        )


def downgrade() -> None:
    # post_office_name is retained unchanged, so there is nothing to undo;
    # the copied post_office values remain the canonical read value.
    pass
