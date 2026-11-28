#!/usr/bin/env python3
"""Generate or check the P0-03 CloudEvents JSON Schemas.

The registry in ``architecture/event_contract_registry.json`` is the source of
truth. Schema files are deterministic and CI fails when they drift.

Run from the repository root:

    backend/.venv/bin/python scripts/generate_event_schemas.py --check
    backend/.venv/bin/python scripts/generate_event_schemas.py --write
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))

from event_contract_registry import (  # noqa: E402
    DEFAULT_REGISTRY,
    ROOT,
    load_json,
    render_all,
)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="fail if schemas are stale")
    parser.add_argument("--write", action="store_true", help="write the event schemas")
    parser.add_argument("--registry", type=Path, default=DEFAULT_REGISTRY)
    args = parser.parse_args()
    if args.check and args.write:
        parser.error("choose --check or --write, not both")
    write = args.write

    registry = load_json(args.registry)
    try:
        rendered = render_all(registry)
    except (KeyError, ValueError) as exc:
        print(f"FAIL cannot render event schemas: {exc}")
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
        print("Event schemas are stale:")
        for failure in failures:
            print(f"  - {failure}")
        print("Run: backend/.venv/bin/python scripts/generate_event_schemas.py --write")
        return 1

    if write:
        print(f"Wrote {len(rendered)} event schema files")
    else:
        print(f"Event schemas are current ({len(rendered)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
