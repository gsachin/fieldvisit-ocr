"""Tests for the R-08 barcode remediation tool."""

from __future__ import annotations

import csv
import importlib.util
import sys
from pathlib import Path

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "barcode_remediation", ROOT / "scripts" / "barcode_remediation.py"
)
assert SPEC and SPEC.loader
remediation = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = remediation
SPEC.loader.exec_module(remediation)

from app.db.models import AuditLog, Material, User  # noqa: E402
from app.db.models.enums import UserStatus  # noqa: E402
from app.db.session import create_schema  # noqa: E402

ACTOR_PHONE = "+919800000001"


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "barcodes.db"
    engine = create_engine(f"sqlite:///{path}")
    create_schema(engine)
    with Session(engine) as db:
        db.add(
            User(phone=ACTOR_PHONE, name="Master data", status=UserStatus.ACTIVE)
        )
        db.add_all(
            [
                Material(code="M-1", name="Filter", unit="pcs", active=True),
                Material(
                    code="M-2",
                    name="Valve",
                    unit="pcs",
                    active=True,
                    barcode="VALVE1",
                ),
                Material(code="M-3", name="Retired", unit="pcs", active=False),
            ]
        )
        db.commit()
    engine.dispose()
    return path


def _url(db_path):
    return f"sqlite:///{db_path}"


def test_report_exports_only_active_missing(db_path, tmp_path, capsys):
    worksheet = tmp_path / "worksheet.csv"
    assert (
        remediation.main(
            [
                "--database-url",
                _url(db_path),
                "--report",
                "--csv",
                str(worksheet),
            ]
        )
        == 0
    )
    out = capsys.readouterr().out
    assert "materials without barcode: 1" in out

    with worksheet.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    assert [row["code"] for row in rows] == ["M-1"]
    assert rows[0]["barcode"] == ""


def test_check_fails_until_repaired(db_path, capsys):
    assert remediation.main(["--database-url", _url(db_path), "--check"]) == 1
    assert "FAIL: 1 active material" in capsys.readouterr().err

    # Documented exception passes the check.
    assert (
        remediation.main(
            ["--database-url", _url(db_path), "--check", "--allow", "M-1"]
        )
        == 0
    )
    assert "OK: every active material" in capsys.readouterr().out


def test_apply_normalises_barcode_and_audits(db_path, tmp_path, capsys):
    worksheet = tmp_path / "fill.csv"
    worksheet.write_text(
        "code,barcode\nM-1, ab-123 456\n", encoding="utf-8"
    )
    assert (
        remediation.main(
            [
                "--database-url",
                _url(db_path),
                "--apply",
                str(worksheet),
                "--actor-phone",
                ACTOR_PHONE,
            ]
        )
        == 0
    )
    assert "applied: 1" in capsys.readouterr().out

    engine = create_engine(_url(db_path))
    try:
        with Session(engine) as db:
            material = db.scalar(select(Material).where(Material.code == "M-1"))
            assert material.barcode == "AB123456"
            audit = db.scalar(
                select(AuditLog).where(
                    AuditLog.entity == "material",
                    AuditLog.action == "material.updated",
                )
            )
            assert audit is not None
            assert audit.after["barcode"] == "AB123456"
    finally:
        engine.dispose()


def test_apply_dry_run_writes_nothing(db_path, tmp_path):
    worksheet = tmp_path / "fill.csv"
    worksheet.write_text("code,barcode\nM-1,AB123456\n", encoding="utf-8")
    assert (
        remediation.main(
            [
                "--database-url",
                _url(db_path),
                "--apply",
                str(worksheet),
                "--actor-phone",
                ACTOR_PHONE,
                "--dry-run",
            ]
        )
        == 0
    )
    engine = create_engine(_url(db_path))
    try:
        with Session(engine) as db:
            material = db.scalar(select(Material).where(Material.code == "M-1"))
            assert material.barcode is None
    finally:
        engine.dispose()


def test_apply_rejects_duplicate_in_worksheet(db_path, tmp_path, capsys):
    worksheet = tmp_path / "dupes.csv"
    worksheet.write_text(
        "code,barcode\nM-1,BC-1\nM-2,BC1\n", encoding="utf-8"
    )
    assert (
        remediation.main(
            [
                "--database-url",
                _url(db_path),
                "--apply",
                str(worksheet),
                "--actor-phone",
                ACTOR_PHONE,
            ]
        )
        == 1
    )
    err = capsys.readouterr().err
    assert "appears more than once" in err

    engine = create_engine(_url(db_path))
    try:
        with Session(engine) as db:
            assert db.scalar(select(Material).where(Material.code == "M-1")).barcode is None
    finally:
        engine.dispose()


def test_apply_rejects_unknown_inactive_and_owned(db_path, tmp_path, capsys):
    worksheet = tmp_path / "bad.csv"
    worksheet.write_text(
        "code,barcode\nNOPE,BC9\nM-3,BC8\nM-1,VALVE1\n", encoding="utf-8"
    )
    assert (
        remediation.main(
            [
                "--database-url",
                _url(db_path),
                "--apply",
                str(worksheet),
                "--actor-phone",
                ACTOR_PHONE,
            ]
        )
        == 1
    )
    err = capsys.readouterr().err
    assert "no such material" in err
    assert "material is inactive" in err
    assert "already owned by M-2" in err


def test_apply_requires_actor_phone(db_path, tmp_path):
    worksheet = tmp_path / "fill.csv"
    worksheet.write_text("code,barcode\nM-1,AB123456\n", encoding="utf-8")
    with pytest.raises(SystemExit):
        remediation.main(
            ["--database-url", _url(db_path), "--apply", str(worksheet)]
        )
