#!/usr/bin/env python3
"""Generate or check the per-service OpenAPI contracts for P0-02.

The committed backend snapshot in ``docs/openapi.json`` is the source of truth.
Each service contract is a deterministic subset of that snapshot, selected by
``architecture/api_contract_registry.json``. No endpoint is invented here.

Run from the repository root:

    backend/.venv/bin/python scripts/generate_service_openapi.py --check
    backend/.venv/bin/python scripts/generate_service_openapi.py --write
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
    render_all,
)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="fail if contracts are stale")
    parser.add_argument("--write", action="store_true", help="write the service contracts")
    parser.add_argument("--registry", type=Path, default=DEFAULT_REGISTRY)
    parser.add_argument("--snapshot", type=Path, default=DEFAULT_SNAPSHOT)
    args = parser.parse_args()
    if args.check and args.write:
        parser.error("choose --check or --write, not both")
    write = args.write

    registry = load_json(args.registry)
    snapshot = load_json(args.snapshot)
    try:
        rendered = render_all(registry, snapshot)
    except (KeyError, ValueError) as exc:
        print(f"FAIL cannot render service contracts: {exc}")
        return 1

    failures: list[str] = []
    for relative, text in sorted(rendered.items()):
        path = ROOT / relative
        if write:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
        elif not path.is_file():
            failures.append(f"missing {relative}")
        elif path.read_text(encoding="utf-8") != text:
            failures.append(f"stale {relative}")

    if failures:
        print("Service OpenAPI contracts are stale:")
        for failure in failures:
            print(f"  - {failure}")
        print("Run: backend/.venv/bin/python scripts/generate_service_openapi.py --write")
        return 1

    if write:
        print(f"Wrote {len(rendered)} service OpenAPI contracts")
    else:
        print(f"Service OpenAPI contracts are current ({len(rendered)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
