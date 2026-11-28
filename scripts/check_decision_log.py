#!/usr/bin/env python3
"""Validate the P0-01 production and business decision log.

By default the check validates the log structure even while decisions are
unsigned. Use ``--require-dispositioned`` to fail unless all 14 production
ADRs have a disposition; that is the P0-01 completion check.

Run from the repository root:

    backend/.venv/bin/python scripts/check_decision_log.py
    backend/.venv/bin/python scripts/check_decision_log.py --require-dispositioned
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))

from decision_log import (  # noqa: E402
    DEFAULT_API_REGISTRY,
    DEFAULT_EVENT_REGISTRY,
    DEFAULT_LOG,
    ROOT,
    compute_summary,
    load_json,
    validate,
)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--log", type=Path, default=DEFAULT_LOG)
    parser.add_argument("--api-registry", type=Path, default=DEFAULT_API_REGISTRY)
    parser.add_argument("--event-registry", type=Path, default=DEFAULT_EVENT_REGISTRY)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--require-dispositioned", action="store_true")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    log = load_json(args.log)
    errors = validate(
        log,
        load_json(args.api_registry),
        load_json(args.event_registry),
        args.root,
        require_dispositioned=args.require_dispositioned,
    )
    summary = compute_summary(
        log.get("production_decisions", []),
        log.get("business_decisions", []),
    )

    if args.json:
        import json

        print(json.dumps({**summary, "errors": errors, "passed": not errors}, indent=2))
    elif errors:
        print("Decision log FAILED")
        for error in errors:
            print(f"  - {error}")
        return 1
    else:
        state = "OPEN" if not summary["p0_01_complete"] else "COMPLETE"
        print(
            f"Decision log {state}: "
            f"{summary['production_dispositioned']}/14 production ADRs dispositioned, "
            f"{summary['business_signed']}/8 business decisions signed; "
            f"P0-01 complete: {'yes' if summary['p0_01_complete'] else 'no'}; "
            f"Gate 0 decision blockers signed: "
            f"{'yes' if summary['gate0_decision_blockers_signed'] else 'no'}"
        )
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
