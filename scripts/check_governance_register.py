#!/usr/bin/env python3
"""Validate P0-29 backlog, RACI and risk-register governance."""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = ROOT / "architecture" / "governance_register.json"
REQUIRED_RACI = {
    "Decisions and scope", "API and event contracts", "Backend boundaries",
    "Android foundations", "Dashboard foundations", "Threat model and DPIA",
    "Data migration", "Environments and CI/CD", "Gate 0",
}
REQUIRED_STATUSES = {"Retained", "Todo", "Blocked", "Done"}


def validate(data: dict[str, Any], root: Path) -> list[str]:
    errors: list[str] = []
    if data.get("version") != "1.0":
        errors.append("version must be 1.0")
    if data.get("review_cadence") != "weekly ARB":
        errors.append("review_cadence must be weekly ARB")

    backlog = data.get("backlog", {})
    source = backlog.get("source")
    if backlog.get("required_rows") != 149:
        errors.append("backlog.required_rows must be 149")
    if not source:
        errors.append("backlog.source is required")
    else:
        path = root / source
        if not path.is_file():
            errors.append(f"backlog source missing: {source}")
        else:
            with path.open(newline="", encoding="utf-8") as handle:
                rows = list(csv.DictReader(handle))
            if len(rows) != 149:
                errors.append("backlog source must contain 149 rows")
            missing_owner = [row.get("External ID") for row in rows if not row.get("Owner", "").strip()]
            if missing_owner:
                errors.append(f"backlog rows missing owners: {missing_owner[:10]}")
            statuses = {
                "Blocked" if row.get("Execution Status", "").strip().startswith("Blocked")
                else row.get("Execution Status", "").strip()
                for row in rows
            }
            unknown = statuses - REQUIRED_STATUSES
            if unknown:
                errors.append(f"backlog has unknown execution statuses: {sorted(unknown)}")

    raci = data.get("raci")
    if not isinstance(raci, dict) or set(raci) != REQUIRED_RACI:
        errors.append("raci must contain the nine required workstreams")
    else:
        for workstream, row in raci.items():
            for field in ("responsible", "accountable", "consulted", "informed"):
                if not row.get(field):
                    errors.append(f"raci.{workstream}.{field} is required")

    risks = data.get("risks")
    if not isinstance(risks, list):
        errors.append("risks must be an array")
    else:
        ids = [risk.get("id") for risk in risks if isinstance(risk, dict)]
        if len(ids) != 10:
            errors.append("risks must contain exactly 10 top risks")
        if len(set(ids)) != len(ids):
            errors.append("risk IDs must be unique")
        for risk in risks:
            if not isinstance(risk, dict):
                continue
            for field in ("id", "risk", "likelihood", "impact", "owner", "treatment", "review"):
                if not risk.get(field):
                    errors.append(f"risk.{risk.get('id', '?')}.{field} is required")
            if not isinstance(risk.get("score"), int):
                errors.append(f"risk.{risk.get('id', '?')}.score must be integer")
            if risk.get("rating") not in {"low", "medium", "high", "critical"}:
                errors.append(f"risk.{risk.get('id', '?')}.rating is invalid")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--register", type=Path)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    register_path = args.register or args.root / "architecture" / "governance_register.json"
    data = json.loads(register_path.read_text(encoding="utf-8"))
    errors = validate(data, args.root)
    if args.json:
        print(json.dumps({"backlog_rows":149,"risks":len(data.get("risks",[])),"errors":errors,"passed":not errors}, indent=2))
    elif errors:
        print("Governance register FAILED")
        for error in errors:
            print(f"- {error}")
    else:
        print("Governance register PASSED: 149 backlog rows, 9 RACI workstreams, 10 owned risks")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
