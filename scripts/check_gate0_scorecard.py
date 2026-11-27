#!/usr/bin/env python3
"""Validate the P0-28 Gate 0 evidence scorecard."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = ROOT / "architecture" / "gate0_scorecard.json"
EXPECTED_WEIGHTS = {
    "decisions": 15,
    "contracts": 15,
    "architecture": 15,
    "security_privacy": 20,
    "data": 10,
    "delivery": 15,
    "governance": 10,
}


def validate(data: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if data.get("version") != "1.0":
        errors.append("version must be 1.0")
    if data.get("gate") != "Gate 0":
        errors.append("gate must be Gate 0")
    areas = data.get("areas")
    if not isinstance(areas, dict) or set(areas) != set(EXPECTED_WEIGHTS):
        return ["areas must contain exactly the seven Gate 0 areas"]

    total = 0
    for name, weight in EXPECTED_WEIGHTS.items():
        area = areas[name]
        if area.get("weight") != weight:
            errors.append(f"areas.{name}.weight must be {weight}")
        score = area.get("score")
        if not isinstance(score, (int, float)) or not 0 <= score <= weight:
            errors.append(f"areas.{name}.score must be between 0 and {weight}")
        elif isinstance(score, (int, float)):
            total += score
        if not area.get("status") in {"green", "amber", "red"}:
            errors.append(f"areas.{name}.status must be green, amber or red")
        if not area.get("evidence"):
            errors.append(f"areas.{name}.evidence is required")

    critical = data.get("critical_items")
    if not isinstance(critical, list):
        errors.append("critical_items must be an array")
    else:
        open_critical = [item for item in critical if isinstance(item, dict) and item.get("status") == "open"]
        decision = data.get("decision")
        if open_critical and decision != "NO-GO":
            errors.append("open critical items require decision NO-GO")

    thresholds = data.get("thresholds", {})
    if thresholds.get("go_percent") != 90:
        errors.append("thresholds.go_percent must be 90")
    if thresholds.get("conditional_percent") != 75:
        errors.append("thresholds.conditional_percent must be 75")

    if not data.get("remediation"):
        errors.append("remediation actions are required")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--scorecard", type=Path, default=DEFAULT)
    args = parser.parse_args()
    data = json.loads(args.scorecard.read_text(encoding="utf-8"))
    errors = validate(data)
    areas = data.get("areas", {})
    total = sum(float(area.get("score", 0)) for area in areas.values())
    if args.json:
        print(json.dumps({"score_percent": total, "decision": data.get("decision"), "errors": errors, "passed": not errors}, indent=2))
    elif errors:
        print("Gate 0 scorecard FAILED")
        for error in errors:
            print(f"- {error}")
    else:
        print(f"Gate 0 scorecard: {total:.0f}% — {data.get('decision')}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
