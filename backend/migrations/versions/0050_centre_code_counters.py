"""T8/WEB-04: centre_code counters, blank backfill and case-insensitive index.

Creates ``centre_code_counters(state_code PK, last_sequence)``, seeds the
counters from any existing generated-looking codes, backfills blank
``centres.centre_code`` values with ``AM-<state code>-<6 digits>`` (state from
the centre GSTIN, else the address state, else ``00``), and adds the
case-insensitive unique index on ``lower(centre_code)`` after reporting any
existing duplicates. Existing non-blank codes are never changed.

Revision ID: 0050
Revises: 0049
"""
from __future__ import annotations

import re
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

from app.finance.gst import gstin_state_code, state_code_for_name

revision: str = "0050"
down_revision: Union[str, None] = "0049"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_GENERATED_CODE_RE = re.compile(r"^AM-([0-9]{2})-([0-9]{6})$")


def _resolve_state_code(gstin: str | None, state: str | None) -> str:
    code = gstin_state_code(gstin)
    if code:
        return code
    mapped = state_code_for_name(state)
    return mapped or "00"


def _report_duplicate_codes(bind) -> None:
    rows = bind.execute(
        sa.text(
            "SELECT id, centre_code FROM centres "
            "WHERE centre_code IS NOT NULL AND TRIM(centre_code) <> ''"
        )
    ).all()
    groups: dict[str, list[tuple[object, str]]] = {}
    for row in rows:
        code = str(row[1]).strip()
        groups.setdefault(code.casefold(), []).append((row[0], code))
    duplicates = {
        key: values for key, values in groups.items() if len(values) > 1
    }
    if not duplicates:
        print(
            "T8/WEB-04 centre_code duplicates: 0 case-insensitive duplicate "
            "group(s) before adding the unique index."
        )
        return
    print(
        "T8/WEB-04 centre_code duplicates: "
        f"{len(duplicates)} case-insensitive duplicate group(s) found before "
        "adding the unique index:"
    )
    for key in sorted(duplicates):
        detail = ", ".join(
            f"centre {centre_id}={code!r}" for centre_id, code in duplicates[key]
        )
        print(f"  {key!r}: {detail}")
    raise RuntimeError(
        "T8/WEB-04 centre_code duplicates must be resolved before adding the "
        "case-insensitive unique index."
    )


def upgrade() -> None:
    bind = op.get_bind()
    _report_duplicate_codes(bind)

    op.create_table(
        "centre_code_counters",
        sa.Column("state_code", sa.String(length=2), nullable=False),
        sa.Column(
            "last_sequence",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.PrimaryKeyConstraint(
            "state_code", name=op.f("pk_centre_code_counters")
        ),
    )

    codes = [
        str(row[0]).strip()
        for row in bind.execute(
            sa.text(
                "SELECT centre_code FROM centres "
                "WHERE centre_code IS NOT NULL AND TRIM(centre_code) <> ''"
            )
        ).all()
    ]
    existing_codes = {code.casefold() for code in codes if code}
    max_by_state: dict[str, int] = {}
    for code in codes:
        match = _GENERATED_CODE_RE.match(code.upper())
        if match is None:
            continue
        state_code = match.group(1)
        sequence = int(match.group(2))
        if sequence > max_by_state.get(state_code, 0):
            max_by_state[state_code] = sequence

    blank_rows = bind.execute(
        sa.text(
            "SELECT c.id, c.gstin, a.state "
            "FROM centres c LEFT JOIN addresses a ON a.id = c.address_id "
            "WHERE c.centre_code IS NULL OR TRIM(c.centre_code) = '' "
            "ORDER BY c.created_at, c.id"
        )
    ).all()
    assigned = 0
    unknown_state = 0
    for centre_id, gstin, state in blank_rows:
        state_code = _resolve_state_code(gstin, state)
        if state_code == "00":
            unknown_state += 1
        sequence = max_by_state.get(state_code, 0)
        while True:
            sequence += 1
            candidate = f"AM-{state_code}-{sequence:06d}"
            if candidate.casefold() not in existing_codes:
                break
        max_by_state[state_code] = sequence
        existing_codes.add(candidate.casefold())
        bind.execute(
            sa.text("UPDATE centres SET centre_code = :code WHERE id = :id"),
            {"code": candidate, "id": centre_id},
        )
        assigned += 1

    for state_code, sequence in sorted(max_by_state.items()):
        bind.execute(
            sa.text(
                "INSERT INTO centre_code_counters (state_code, last_sequence) "
                "VALUES (:state_code, :last_sequence)"
            ),
            {"state_code": state_code, "last_sequence": sequence},
        )
    print(
        "T8/WEB-04 centre_code backfill: assigned "
        f"{assigned} code(s) to centres with a blank centre_code; "
        f"{unknown_state} used state code 00 (state not recorded)."
    )

    op.execute(
        "CREATE UNIQUE INDEX uq_centres_centre_code_lower "
        "ON centres (lower(centre_code)) "
        "WHERE centre_code IS NOT NULL"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS uq_centres_centre_code_lower")
    op.drop_table("centre_code_counters")
