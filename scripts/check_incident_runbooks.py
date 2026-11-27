#!/usr/bin/env python3
"""Validate the P0-27 incident-response and DR runbook baseline."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "architecture" / "incident_response.json"
REQUIRED_SEVERITIES = {"SEV1", "SEV2", "SEV3", "SEV4"}
REQUIRED_ROLES = {
    "incident_commander",
    "service_owner",
    "platform_on_call",
    "security",
    "communications",
    "business_owner",
}
REQUIRED_RUNBOOK_SECTIONS = (
    "# ",
    "## Overview",
    "## First actions",
    "## Diagnostics",
    "## Recovery",
    "## Rollback or replay",
    "## Escalation",
    "## Communications",
    "## Evidence",
)


def load_manifest(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def validate(manifest: dict[str, Any], root: Path) -> list[str]:
    errors: list[str] = []
    if manifest.get("version") != "1.0":
        errors.append("manifest: version must be 1.0")
    if manifest.get("timezone") != "UTC":
        errors.append("manifest: timezone must be UTC")

    severity = manifest.get("severity")
    if not isinstance(severity, dict) or set(severity) != REQUIRED_SEVERITIES:
        errors.append("manifest: severity must contain SEV1, SEV2, SEV3 and SEV4")
    else:
        for name in REQUIRED_SEVERITIES:
            item = severity[name]
            if not item.get("definition"):
                errors.append(f"severity.{name}: definition is required")
            if not isinstance(item.get("acknowledge_minutes"), int):
                errors.append(f"severity.{name}: acknowledge_minutes is required")

    roles = set(manifest.get("roles", []))
    if roles != REQUIRED_ROLES:
        errors.append("manifest: incident roles do not match the required RACI")

    comms = manifest.get("communication", {})
    for field in ("incident_channel", "status_page", "on_call_bridge", "cadence"):
        if not comms.get(field):
            errors.append(f"communication.{field}: is required")

    regulatory = manifest.get("regulatory", {})
    if regulatory.get("cert_in_hours") != 6:
        errors.append("regulatory.cert_in_hours must be 6")
    if not regulatory.get("dpdp_notification"):
        errors.append("regulatory.dpdp_notification is required")
    if regulatory.get("security_log_retention_days") != 180:
        errors.append("regulatory.security_log_retention_days must be 180")

    tiers = manifest.get("dr_tiers", {})
    expected = {"1": (5, 120), "2": (60, 480), "3": (15, 240)}
    if set(tiers) != set(expected):
        errors.append("manifest: DR tiers must be 1, 2 and 3")
    else:
        for name, (rpo, rto) in expected.items():
            if tiers[name].get("rpo_minutes") != rpo:
                errors.append(f"dr_tiers.{name}: rpo_minutes must be {rpo}")
            if tiers[name].get("rto_minutes") != rto:
                errors.append(f"dr_tiers.{name}: rto_minutes must be {rto}")

    runbooks = manifest.get("runbooks")
    if not isinstance(runbooks, dict):
        return errors + ["manifest: runbooks must be an object"]

    for service, relative in runbooks.items():
        path = root / relative
        if not path.is_file():
            errors.append(f"runbooks.{service}: missing {relative}")
            continue
        text = path.read_text(encoding="utf-8")
        for section in REQUIRED_RUNBOOK_SECTIONS:
            if section not in text:
                errors.append(f"runbooks.{service}: missing section {section}")

    dr_path = root / "docs/runbooks/disaster-recovery.md"
    if not dr_path.is_file():
        errors.append("missing docs/runbooks/disaster-recovery.md")
    else:
        dr_text = dr_path.read_text(encoding="utf-8")
        for section in ("# ", "## Activation", "## Tier 1 restore", "## Tier 2 restore", "## Tier 3 restore", "## Failback", "## Evidence"):
            if section not in dr_text:
                errors.append(f"disaster-recovery: missing section {section}")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    manifest_path = args.manifest or args.root / "architecture" / "incident_response.json"
    manifest = load_manifest(manifest_path)
    errors = validate(manifest, args.root)
    if args.json:
        print(json.dumps({"runbooks": len(manifest.get("runbooks", {})), "errors": errors, "passed": not errors}, indent=2))
    elif errors:
        print("Incident and DR runbook check FAILED")
        for error in errors:
            print(f"- {error}")
    else:
        print("Incident and DR runbook check PASSED")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
