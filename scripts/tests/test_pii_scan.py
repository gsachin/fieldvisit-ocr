"""Tests for the PII/credential scanner."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("pii_scan", ROOT / "scripts" / "check_pii.py")
assert SPEC and SPEC.loader
pii = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = pii
SPEC.loader.exec_module(pii)


def test_real_looking_phone_is_flagged(tmp_path: Path) -> None:
    path = tmp_path / "note.md"
    path.write_text("Call +91 91234 56789 for the site contact.\n")
    findings = pii.scan_file(path, path.read_text())
    assert any(item[0] == "phone" for item in findings)


def test_example_email_is_allowed(tmp_path: Path) -> None:
    path = tmp_path / "note.md"
    path.write_text("Contact test@example.com.\n")
    findings = pii.scan_file(path, path.read_text())
    assert findings == []


def test_sha256_digest_is_not_a_phone(tmp_path: Path) -> None:
    path = tmp_path / "contract.yaml"
    path.write_text(
        "x-anita-source-sha256: "
        "e4a3847ecdc81729a7997f0d7892391749a1d612885d39b5413a2aa6b2468866\n"
    )
    assert pii.scan_file(path, path.read_text()) == []


def test_private_key_is_flagged(tmp_path: Path) -> None:
    path = tmp_path / "key.pem"
    path.write_text("-----BEGIN " + "PRIVATE KEY-----\nsecret\n")
    findings = pii.scan_file(path, path.read_text())
    assert any(item[0] == "private-key" for item in findings)


def test_jwt_is_flagged(tmp_path: Path) -> None:
    path = tmp_path / "token.txt"
    path.write_text(
        "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0."
        "abcdefghijklmnopqrstuvwxyz\n"
    )
    findings = pii.scan_file(path, path.read_text())
    assert any(item[0] == "jwt" for item in findings)
