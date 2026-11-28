#!/usr/bin/env python3
"""Validate the Gate 0 re-entry pack.

The pack may report NOT READY; it must not claim readiness while a criterion
is partial or open, and every met criterion must have real evidence.

Run from the repository root:

    backend/.venv/bin/python scripts/check_gate0_reentry.py
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))

from gate0_reentry import (  # noqa: E402
    DEFAULT_API_REGISTRY,
    DEFAULT_DECISION_LOG,
    DEFAULT_EVENT_REGISTRY,
    DEFAULT_MANIFEST,
    DEFAULT_SCORECARD,
    ROOT,
    validate,
)
from api_contract_registry import load_json  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--scorecard", type=Path, default=DEFAULT_SCORECARD)
    parser.add_argument("--decision-log", type=Path, default=DEFAULT_DECISION_LOG)
    parser.add_argument("--api-registry", type=Path, default=DEFAULT_API_REGISTRY)
    parser.add_argument("--event-registry", type=Path, default=DEFAULT_EVENT_REGISTRY)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    manifest = load_json(args.manifest)
    scorecard = load_json(args.scorecard)
    errors = validate(
        manifest,
        scorecard,
        load_json(args.decision_log),
        load_json(args.api_registry),
        load_json(args.event_registry),
        args.root,
    )
    criteria = manifest.get("criteria", [])
    counts = {
        status: sum(
            1 for item in criteria if isinstance(item, dict) and item.get("status") == status
        )
        for status in ("met", "partial", "open")
    }
    score = sum(
        float(area.get("score", 0))
        for area in scorecard.get("areas", {}).values()
        if isinstance(area, dict)
    )
    summary = {
        "reentry_ready": manifest.get("reentry_ready"),
        "decision": manifest.get("decision"),
        "criteria": counts,
        "scorecard_percent": score,
        "errors": errors,
        "passed": not errors,
    }
    if args.json:
        import json

        print(json.dumps(summary, indent=2))
    elif errors:
        print("Gate 0 re-entry pack FAILED")
        for error in errors:
            print(f"  - {error}")
        return 1
    else:
        state = "READY" if manifest.get("reentry_ready") else "NOT READY"
        print(
            f"Gate 0 re-entry {state}: "
            f"{counts['met']} met, {counts['partial']} partial, {counts['open']} open; "
            f"decision {manifest.get('decision')}; "
            f"point-in-time scorecard {score:.0f}%"
        )
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
