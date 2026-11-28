#!/usr/bin/env python3
"""Validate the P0-03 event contract registry and CloudEvents schemas.

The check compares the registry with the committed event catalogue, validates
the 22 event families and 23 concrete type names, enforces the ordering-key
and PII rules, and verifies every generated schema file.

Run from the repository root:

    backend/.venv/bin/python scripts/check_event_contract_registry.py
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))

from decision_log import DEFAULT_LOG, status_map  # noqa: E402
from event_contract_registry import (  # noqa: E402
    DEFAULT_CATALOGUE,
    DEFAULT_REGISTRY,
    ROOT,
    load_catalogue,
    load_json,
    sha256_file,
    validate,
)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--registry", type=Path, default=DEFAULT_REGISTRY)
    parser.add_argument("--catalogue", type=Path, default=DEFAULT_CATALOGUE)
    parser.add_argument("--decision-log", type=Path, default=DEFAULT_LOG)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    registry = load_json(args.registry)
    rows = load_catalogue(args.catalogue)
    errors = validate(
        registry,
        rows,
        sha256_file(args.catalogue),
        args.root,
        decision_status=status_map(load_json(args.decision_log)),
    )

    events = registry.get("events", {})
    type_count = sum(
        len(entry.get("types", []))
        for entry in events.values()
        if isinstance(entry, dict)
    )
    draft = sum(
        1 for entry in events.values() if isinstance(entry, dict) and entry.get("status") == "draft"
    )
    blocked = sum(
        1 for entry in events.values() if isinstance(entry, dict) and entry.get("status") == "blocked"
    )
    frozen = sum(
        1
        for entry in events.values()
        if isinstance(entry, dict) and entry.get("freeze_state") == "frozen"
    )
    summary = {
        "families": len(events),
        "frozen_families": frozen,
        "concrete_types": type_count,
        "draft": draft,
        "blocked": blocked,
        "catalogue_rows": len(rows),
        "errors": errors,
        "passed": not errors,
    }

    if args.json:
        import json

        print(json.dumps(summary, indent=2))
    elif errors:
        print("Event contract registry FAILED")
        for error in errors:
            print(f"  - {error}")
        return 1
    else:
        print(
            "Event contract registry PASSED: "
            f"{len(events)} families ({frozen} frozen), {type_count} concrete types, "
            f"{draft} draft, {blocked} blocked, {len(rows)} catalogue rows"
        )
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
