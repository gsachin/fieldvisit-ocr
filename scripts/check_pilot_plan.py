#!/usr/bin/env python3
"""Validate P0-30 pilot scope and Android device matrix."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = ROOT / "architecture" / "pilot_plan.json"
REQUIRED_METRIC_NAMES = {
    "tickets_completed", "service_report_compliance", "data_loss_tickets",
    "crash_free_sessions", "offline_sync_success", "p95_ticket_start_ms",
    "open_sev1_sev2_defects", "owner_code_fraud_test_pass", "pii_findings",
}


def validate(data: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if data.get("version") != "1.0":
        errors.append("version must be 1.0")
    pilot = data.get("pilot", {})
    expected = {"engineers":10,"tickets":200,"duration_days":10,"devices":5,"environment":"staging","status":"planned-not-executed","gate":"Gate A"}
    for key, value in expected.items():
        if pilot.get(key) != value:
            errors.append(f"pilot.{key} must be {value}")

    devices = data.get("device_matrix")
    if not isinstance(devices, list) or len(devices) != 5:
        errors.append("device_matrix must contain exactly 5 devices")
    else:
        ids = []
        api_levels = set()
        for device in devices:
            for field in ("id", "profile", "api_level", "ram_gb", "network", "role", "status"):
                if not device.get(field):
                    errors.append(f"device.{device.get('id', '?')}.{field} is required")
            ids.append(device.get("id"))
            if isinstance(device.get("api_level"), int):
                api_levels.add(device["api_level"])
            if device.get("status") != "to-provision":
                errors.append(f"device.{device.get('id', '?')}.status must be to-provision")
        if len(set(ids)) != 5:
            errors.append("device IDs must be unique")
        if not 26 in api_levels:
            errors.append("device matrix must include minimum API 26")

    metrics = data.get("exit_metrics")
    if not isinstance(metrics, dict) or set(metrics) != REQUIRED_METRIC_NAMES:
        errors.append("exit_metrics must contain the nine required metrics")
    else:
        for name, metric in metrics.items():
            for field in ("target", "operator", "unit"):
                if field not in metric:
                    errors.append(f"exit_metrics.{name}.{field} is required")
            if metric.get("operator") not in {"at_least", "at_most", "equal"}:
                errors.append(f"exit_metrics.{name}.operator is invalid")

    if metrics.get("tickets_completed", {}).get("target") != 200:
        errors.append("tickets_completed target must be 200")
    if metrics.get("service_report_compliance", {}).get("target") != 98.0:
        errors.append("service_report_compliance target must be 98.0")
    if metrics.get("data_loss_tickets", {}).get("target") != 0:
        errors.append("data_loss_tickets target must be 0")

    for field in ("entry_gates", "scenarios", "stop_rules"):
        if not data.get(field):
            errors.append(f"{field} is required")

    entry_gates = " ".join(str(item) for item in data.get("entry_gates", []))
    if "D-01" not in entry_gates or "D-04" not in entry_gates:
        errors.append("entry gates must include critical D-01 and D-04 decisions")
    stop_rules = " ".join(str(item) for item in data.get("stop_rules", []))
    if "data loss" not in stop_rules.lower():
        errors.append("stop rules must include data-loss stop condition")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--plan", type=Path, default=DEFAULT)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    data = json.loads(args.plan.read_text(encoding="utf-8"))
    errors = validate(data)
    if args.json:
        print(json.dumps({"engineers":data.get("pilot",{}).get("engineers"),"tickets":data.get("pilot",{}).get("tickets"),"devices":len(data.get("device_matrix",[])),"errors":errors,"passed":not errors}, indent=2))
    elif errors:
        print("Pilot plan FAILED")
        for error in errors:
            print(f"- {error}")
    else:
        print("Pilot plan PASSED: 10 engineers, 200 tickets, 5 devices, exit metrics defined")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
