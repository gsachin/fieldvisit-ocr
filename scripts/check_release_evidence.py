#!/usr/bin/env python3
"""F-08: release evidence gate (DPDP/DPIA, GPL/legal, PII, tests, Gate 0).

A release candidate must attach the evidence US-018 requires. This script is the
release-blocking check; it runs in the release workflow, not on every PR.

    python scripts/check_release_evidence.py
    python scripts/check_release_evidence.py --file release/evidence.yaml --json

Exit 0 = evidence complete; 1 = missing/placeholder/invalid evidence.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_FILE = ROOT / "release" / "evidence.yaml"
PLACEHOLDERS = {"", "tbd", "todo", "fixme", "pending", "n/a", "na", "none"}


def _text(value: Any) -> bool:
    if value is None:
        return False
    return str(value).strip().lower() not in PLACEHOLDERS


def validate(data: dict[str, Any]) -> list[str]:
    errors: list[str] = []

    candidate = data.get("candidate") or {}
    if not _text(candidate.get("name")):
        errors.append("candidate.name is required")
    if not _text(candidate.get("commit")):
        errors.append("candidate.commit is required")

    tests = data.get("tests") or {}
    if not _text(tests.get("report")):
        errors.append("tests.report is required (link/path to the CI run)")
    if not _text(tests.get("contract")):
        errors.append("tests.contract is required (OpenAPI strict result)")

    pii = data.get("pii") or {}
    if pii.get("high_findings") != 0:
        errors.append("pii.high_findings must be 0")
    if not _text(pii.get("report")):
        errors.append("pii.report is required")

    dpia = data.get("dpia") or {}
    if not _text(dpia.get("reference")):
        errors.append("dpia.reference is required (DPDP/DPIA pack)")
    if dpia.get("retention_reviewed") is not True:
        errors.append("dpia.retention_reviewed must be true")

    gpl = data.get("gpl") or {}
    if not _text(gpl.get("reference")):
        errors.append("gpl.reference is required (GPL/legal evidence)")
    if gpl.get("licence_checked") is not True:
        errors.append("gpl.licence_checked must be true")

    gate0 = data.get("gate0") or {}
    if gate0.get("status") not in {"go", "conditional-go"}:
        errors.append("gate0.status must be go or conditional-go")
    if not _text(gate0.get("evidence")):
        errors.append("gate0.evidence is required")

    approval = data.get("approval") or {}
    if not _text(approval.get("approver")):
        errors.append("approval.approver is required")
    if not _text(approval.get("date")):
        errors.append("approval.date is required")

    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="F-08 release evidence gate")
    parser.add_argument("--file", type=Path, default=DEFAULT_FILE)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)

    if not args.file.exists():
        message = f"release evidence file not found: {args.file}"
        if args.json:
            print(json.dumps({"ok": False, "errors": [message]}))
        else:
            print(message, file=sys.stderr)
        return 1

    try:
        data = yaml.safe_load(args.file.read_text(encoding="utf-8")) or {}
    except yaml.YAMLError as exc:
        print(f"{args.file}: invalid YAML: {exc}", file=sys.stderr)
        return 1
    if not isinstance(data, dict):
        print(f"{args.file}: expected a mapping", file=sys.stderr)
        return 1

    errors = validate(data)
    if args.json:
        print(json.dumps({"ok": not errors, "errors": errors}))
    elif errors:
        print("Release evidence is incomplete:", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        print(
            "The release is blocked until the DPDP/DPIA, GPL/legal, PII, test "
            "and Gate 0 evidence is attached.",
            file=sys.stderr,
        )
    else:
        print("Release evidence complete (DPDP/DPIA, GPL/legal, PII, tests, Gate 0).")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
