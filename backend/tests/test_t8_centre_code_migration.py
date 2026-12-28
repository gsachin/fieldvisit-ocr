"""T8/WEB-04: migration 0050 backfills blank centre codes and adds the index."""

from __future__ import annotations

import uuid
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

BACKEND_DIR = Path(__file__).resolve().parents[1]
KA_GSTIN = "29" + "ABCPE" + "1234F1Z7"


def _alembic_config(db_path: Path, monkeypatch) -> Config:
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    return config


def _insert_centre(
    connection,
    *,
    name: str,
    centre_code: str | None,
    state: str | None = "Maharashtra",
    gstin: str | None = None,
    pin: str = "411001",
    created_at: str = "2026-01-01 00:00:00",
) -> str:
    address_id = uuid.uuid4()
    centre_id = uuid.uuid4()
    connection.execute(
        text(
            "INSERT INTO addresses "
            "(id, line1, state, pin, source, verification_status, "
            "created_at, updated_at) "
            "VALUES (:id, '1 Migration Road', :state, :pin, 'manual', "
            "'unverified', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        ),
        {"id": address_id.hex, "state": state, "pin": pin},
    )
    connection.execute(
        text(
            "INSERT INTO centres "
            "(id, centre_name, centre_code, gstin, phones, address_id, "
            "services, status, version, approved_at, created_at, updated_at) "
            "VALUES (:id, :name, :code, :gstin, '[]', :address_id, '[]', "
            "'active', 1, :created_at, :created_at, :created_at)"
        ),
        {
            "id": centre_id.hex,
            "name": name,
            "code": centre_code,
            "gstin": gstin,
            "address_id": address_id.hex,
            "created_at": created_at,
        },
    )
    return centre_id.hex


def test_0050_backfills_blanks_keeps_existing_and_is_idempotent(
    tmp_path, monkeypatch, capsys
):
    db_path = tmp_path / "migration-0050.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0049")

    engine = create_engine(f"sqlite:///{db_path}")
    with engine.begin() as connection:
        existing_mh = _insert_centre(
            connection,
            name="Existing MH",
            centre_code="AM-27-000004",
            state="Maharashtra",
        )
        existing_ka = _insert_centre(
            connection,
            name="Existing KA lower",
            centre_code="am-29-000002",
            state="Karnataka",
        )
        existing_plain = _insert_centre(
            connection,
            name="Existing Plain",
            centre_code="CTR-DEMO-001",
            state="Maharashtra",
        )
        blank_mh = _insert_centre(
            connection,
            name="Blank MH",
            centre_code=None,
            state="Maharashtra",
            created_at="2026-01-01 00:00:01",
        )
        blank_gstin_wins = _insert_centre(
            connection,
            name="Blank KA via GSTIN",
            centre_code=None,
            state="Maharashtra",
            gstin=KA_GSTIN,
            created_at="2026-01-01 00:00:02",
        )
        blank_unknown = _insert_centre(
            connection,
            name="Blank Unknown",
            centre_code=None,
            state=None,
            created_at="2026-01-01 00:00:03",
        )
        blank_string = _insert_centre(
            connection,
            name="Blank string",
            centre_code="   ",
            state="Maharashtra",
            created_at="2026-01-01 00:00:04",
        )

    capsys.readouterr()
    command.upgrade(config, "0050")
    output = capsys.readouterr().out
    assert "T8/WEB-04 centre_code duplicates: 0" in output
    assert "assigned 4 code(s)" in output
    assert "1 used state code 00" in output

    with engine.connect() as connection:
        codes = {
            row[0]: row[1]
            for row in connection.execute(
                text("SELECT id, centre_code FROM centres")
            ).all()
        }
        counters = {
            row[0]: row[1]
            for row in connection.execute(
                text(
                    "SELECT state_code, last_sequence FROM centre_code_counters"
                )
            ).all()
        }
    assert codes[existing_mh] == "AM-27-000004"
    assert codes[existing_ka] == "am-29-000002"
    assert codes[existing_plain] == "CTR-DEMO-001"
    assert codes[blank_mh] == "AM-27-000005"
    assert codes[blank_gstin_wins] == "AM-29-000003"
    assert codes[blank_unknown] == "AM-00-000001"
    assert codes[blank_string] == "AM-27-000006"
    assert counters == {"00": 1, "27": 6, "29": 3}

    # Case-insensitive uniqueness is enforced by the new expression index.
    with engine.begin() as connection:
        with pytest.raises(IntegrityError):
            _insert_centre(
                connection,
                name="Duplicate lower",
                centre_code="am-27-000004",
                state="Maharashtra",
            )

    # Downgrade keeps data; re-upgrade assigns nothing new and preserves codes.
    command.downgrade(config, "0049")
    command.upgrade(config, "0050")
    again = capsys.readouterr().out
    assert "assigned 0 code(s)" in again
    with engine.connect() as connection:
        codes_after = {
            row[0]: row[1]
            for row in connection.execute(
                text("SELECT id, centre_code FROM centres")
            ).all()
        }
        counters_after = {
            row[0]: row[1]
            for row in connection.execute(
                text(
                    "SELECT state_code, last_sequence FROM centre_code_counters"
                )
            ).all()
        }
    assert codes_after == codes
    assert counters_after == counters


def test_0050_reports_existing_duplicate_codes_before_unique_index(
    tmp_path, monkeypatch, capsys
):
    db_path = tmp_path / "migration-0050-duplicates.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0049")
    engine = create_engine(f"sqlite:///{db_path}")
    with engine.begin() as connection:
        first = _insert_centre(
            connection,
            name="Duplicate One",
            centre_code="DUP-01",
            state="Maharashtra",
        )
        second = _insert_centre(
            connection,
            name="Duplicate Two",
            centre_code="dup-01",
            state="Maharashtra",
        )

    capsys.readouterr()
    with pytest.raises(RuntimeError, match="centre_code duplicates"):
        command.upgrade(config, "0050")
    output = capsys.readouterr().out
    assert "T8/WEB-04 centre_code duplicates: 1" in output
    assert "DUP-01" in output
    assert "dup-01" in output
    assert first in output or second in output

    with engine.connect() as connection:
        tables = {
            row[0]
            for row in connection.execute(
                text(
                    "SELECT name FROM sqlite_master WHERE type = 'table'"
                )
            ).all()
        }
        indexes = {
            row[0]
            for row in connection.execute(
                text(
                    "SELECT name FROM sqlite_master WHERE type = 'index'"
                )
            ).all()
        }
    assert "centre_code_counters" not in tables
    assert "uq_centres_centre_code_lower" not in indexes
