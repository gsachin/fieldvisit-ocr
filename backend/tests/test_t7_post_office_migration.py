"""T7/WEB-01: migration 0049 copies legacy post_office_name safely."""

from __future__ import annotations

import uuid
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _alembic_config(db_path: Path, monkeypatch) -> Config:
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    return config


def _insert_address(connection, *, post_office, post_office_name) -> str:
    address_id = uuid.uuid4()
    connection.execute(
        text(
            "INSERT INTO addresses "
            "(id, line1, post_office, post_office_name, source, "
            "verification_status, created_at, updated_at) "
            "VALUES (:id, '1 Migration Road', :post_office, "
            ":post_office_name, 'manual', 'unverified', "
            "CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        ),
        {
            "id": address_id.hex,
            "post_office": post_office,
            "post_office_name": post_office_name,
        },
    )
    return address_id.hex


def test_0049_backfills_empty_post_office_and_reports_conflicts(
    tmp_path, monkeypatch, capsys
):
    db_path = tmp_path / "migration-0049.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0048")

    engine = create_engine(f"sqlite:///{db_path}")
    with engine.begin() as connection:
        copy_null = _insert_address(
            connection, post_office=None, post_office_name="Legacy One"
        )
        copy_blank = _insert_address(
            connection, post_office="  ", post_office_name="Legacy Two"
        )
        same = _insert_address(
            connection, post_office="Same Office", post_office_name="Same Office"
        )
        conflict = _insert_address(
            connection,
            post_office="Canonical",
            post_office_name="Different Legacy",
        )
        ignored = _insert_address(
            connection, post_office=None, post_office_name=""
        )

    capsys.readouterr()
    command.upgrade(config, "0049")
    output = capsys.readouterr().out
    assert "copied 2 legacy post_office_name value(s)" in output
    assert "conflicts: 1 row(s)" in output
    assert conflict in output
    assert "Different Legacy" in output

    with engine.connect() as connection:
        rows = {
            row[0]: (row[1], row[2])
            for row in connection.execute(
                text(
                    "SELECT id, post_office, post_office_name FROM addresses"
                )
            ).all()
        }
    assert rows[copy_null][0] == "Legacy One"
    assert rows[copy_blank][0] == "Legacy Two"
    assert rows[same][0] == "Same Office"
    assert rows[conflict] == ("Canonical", "Different Legacy")
    assert rows[ignored] == (None, "")

    # Downgrade keeps data; re-upgrade is idempotent and still reports conflicts.
    command.downgrade(config, "0048")
    command.upgrade(config, "0049")
    output_again = capsys.readouterr().out
    assert "copied 0 legacy post_office_name value(s)" in output_again
    assert "conflicts: 1 row(s)" in output_again
    with engine.connect() as connection:
        values = {
            row[0]: row[1]
            for row in connection.execute(
                text("SELECT id, post_office FROM addresses")
            ).all()
        }
    assert values[conflict] == "Canonical"
    assert values[copy_null] == "Legacy One"
