#!/usr/bin/env python3
"""Validate the P0-02 API contract registry and per-service contracts.

The check enforces that every operation in ``docs/openapi.json`` is assigned
to exactly one service, platform or legacy bucket; that each service contract
matches its registry entry; and that no contract claims to be frozen without
the blocking decisions signed.

Run from the repository root:

    backend/.venv/bin/python scripts/check_api_contract_registry.py
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))

from api_contract_registry import (  # noqa: E402
    DEFAULT_REGISTRY,
    DEFAULT_SNAPSHOT,
    ROOT,
    load_json,
    sha256_file,
    snapshot_operations,
    validate,
)
from decision_log import DEFAULT_LOG, status_map  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--registry", type=Path, default=DEFAULT_REGISTRY)
    parser.add_argument("--snapshot", type=Path, default=DEFAULT_SNAPSHOT)
    parser.add_argument("--decision-log", type=Path, default=DEFAULT_LOG)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    registry = load_json(args.registry)
    snapshot = load_json(args.snapshot)
    decision_log = load_json(args.decision_log)
    errors = validate(
        registry,
        snapshot,
        args.root,
        snapshot_sha=sha256_file(args.snapshot),
        decision_status=status_map(decision_log),
    )

    services = registry.get("services", {})
    implemented = sum(
        len(service.get("implemented_operations", []))
        for service in services.values()
        if isinstance(service, dict)
    )
    platform = len(registry.get("platform_operations", []))
    legacy = len(registry.get("legacy_operations", []))
    frozen = sum(
        1
        for service in services.values()
        if isinstance(service, dict) and service.get("freeze_state") == "frozen"
    )
    summary = {
        "services": len(services),
        "frozen_services": frozen,
        "snapshot_operations": len(snapshot_operations(snapshot)),
        "implemented_operations": implemented,
        "platform_operations": platform,
        "legacy_operations": legacy,
        "errors": errors,
        "passed": not errors,
    }

    if args.json:
        import json

        print(json.dumps(summary, indent=2))
    elif errors:
        print("API contract registry FAILED")
        for error in errors:
            print(f"  - {error}")
        return 1
    else:
        print(
            "API contract registry PASSED: "
            f"{len(services)} services ({frozen} frozen), {implemented} implemented operations, "
            f"{platform} platform, {legacy} legacy, "
            f"{len(snapshot_operations(snapshot))} total"
        )
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
