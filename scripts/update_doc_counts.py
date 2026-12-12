#!/usr/bin/env python3
"""O-04: keep the documentation test/API counts in sync with the tree.

The live counts live in a marked block so nothing has to be hand-copied:

    <!-- doc-counts:begin -->
    ...generated table...
    <!-- doc-counts:end -->

Counts come from two generated sources of truth:

* test counts -- ``pytest --collect-only`` on ``backend/tests`` and
  ``scripts/tests`` (the same suites CI runs);
* API counts -- the committed OpenAPI snapshot ``docs/openapi.json``.

Run from the repository root:

    backend/.venv/Scripts/python.exe scripts/update_doc_counts.py            # print
    backend/.venv/Scripts/python.exe scripts/update_doc_counts.py --write    # regenerate blocks
    backend/.venv/Scripts/python.exe scripts/update_doc_counts.py --check    # CI: fail when stale

The register (``docs/sdlc/pending-issue-dec12.md``) is intentionally **not**
managed here: its "DO NOT TOUCH" rule only permits Status/§4/§0 edits, so its
§1 baseline stays a historical snapshot (decision Q9, Option A).
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Iterable, Mapping, Sequence

ROOT = Path(__file__).resolve().parents[1]

MARKER_BEGIN = "<!-- doc-counts:begin -->"
MARKER_END = "<!-- doc-counts:end -->"

#: Docs whose count block is generated. Keep this list in sync with the CI job.
MANAGED_DOCS: tuple[Path, ...] = (
    Path("docs/sdlc/plan-state.md"),
    Path("docs/sdlc/22-codebase-status-review.md"),
)

OPENAPI_SNAPSHOT = Path("docs/openapi.json")

#: pytest invocations -> label used in the block. Ordered as rendered.
TEST_SUITES: tuple[tuple[str, Path, Sequence[str]], ...] = (
    ("Backend tests", Path("backend"), ("tests",)),
    ("Script tests", Path("."), ("scripts/tests",)),
)

HTTP_METHODS = frozenset(
    {"get", "put", "post", "delete", "options", "head", "patch", "trace"}
)

COLLECTED_RE = re.compile(r"(\d+)\s+tests?\s+collected")
COLLECTED_NONE_RE = re.compile(r"no tests ran")


class CountBlockError(RuntimeError):
    """Raised when a managed document has a missing or duplicated block."""


def openapi_counts(spec: Mapping[str, object]) -> dict[str, int]:
    """Return the path/operation/schema counts for a parsed OpenAPI document."""
    paths = spec.get("paths") or {}
    if not isinstance(paths, Mapping):
        raise CountBlockError("OpenAPI snapshot has no 'paths' object")
    operations = 0
    for item in paths.values():
        if isinstance(item, Mapping):
            operations += sum(1 for key in item if str(key).lower() in HTTP_METHODS)
    components = spec.get("components") or {}
    schemas = components.get("schemas") if isinstance(components, Mapping) else None
    return {
        "openapi_paths": len(paths),
        "openapi_operations": operations,
        "openapi_schemas": len(schemas) if isinstance(schemas, Mapping) else 0,
    }


def parse_collected(output: str) -> int:
    """Extract the collected test count from ``pytest --collect-only -q``."""
    matches = COLLECTED_RE.findall(output)
    if matches:
        return int(matches[-1])
    if COLLECTED_NONE_RE.search(output):
        return 0
    raise CountBlockError(
        "could not read a collected-test count from pytest output:\n" + output[-2000:]
    )


def collect_test_count(
    workdir: Path, targets: Sequence[str], *, python: str | None = None
) -> int:
    """Count collected tests without executing them."""
    command = [
        python or sys.executable,
        "-m",
        "pytest",
        *targets,
        "--collect-only",
        "-q",
        "-p",
        "no:cacheprovider",
    ]
    completed = subprocess.run(
        command,
        cwd=workdir,
        capture_output=True,
        text=True,
        check=False,
    )
    output = f"{completed.stdout}\n{completed.stderr}"
    if completed.returncode != 0:
        raise CountBlockError(
            "pytest collection failed for "
            f"{' '.join(targets)} (exit {completed.returncode}):\n{output[-2000:]}"
        )
    return parse_collected(output)


def gather_counts(root: Path = ROOT, *, python: str | None = None) -> dict[str, int]:
    """Compute every count rendered into the block."""
    counts: dict[str, int] = {}
    for label, workdir, targets in TEST_SUITES:
        key = "backend_tests" if label == "Backend tests" else "script_tests"
        counts[key] = collect_test_count(root / workdir, targets, python=python)

    snapshot_path = root / OPENAPI_SNAPSHOT
    with snapshot_path.open(encoding="utf-8") as handle:
        counts.update(openapi_counts(json.load(handle)))
    return counts


def render_block(counts: Mapping[str, int]) -> str:
    """Render the canonical, deterministic block body (markers included)."""
    rows = (
        ("Backend tests", counts["backend_tests"], "`pytest backend/tests`"),
        ("Script tests", counts["script_tests"], "`pytest scripts/tests`"),
        ("OpenAPI paths", counts["openapi_paths"], "`docs/openapi.json`"),
        ("OpenAPI operations", counts["openapi_operations"], "`docs/openapi.json`"),
        ("OpenAPI schemas", counts["openapi_schemas"], "`docs/openapi.json`"),
    )
    lines = [
        MARKER_BEGIN,
        "| Metric | Live value | Source |",
        "|---|---|---|",
    ]
    lines.extend(f"| {name} | **{value}** | {source} |" for name, value, source in rows)
    lines.append("")
    lines.append(
        "_Generated by `scripts/update_doc_counts.py`; do not hand-edit._"
    )
    lines.append(MARKER_END)
    return "\n".join(lines)


def replace_block(text: str, block: str, *, name: str) -> str:
    """Swap the managed block in ``text`` for ``block`` (markers required)."""
    starts = text.count(MARKER_BEGIN)
    ends = text.count(MARKER_END)
    if starts != 1 or ends != 1:
        raise CountBlockError(
            f"{name}: expected exactly one {MARKER_BEGIN} / {MARKER_END} pair, "
            f"found {starts} start(s) and {ends} end(s)"
        )
    start = text.index(MARKER_BEGIN)
    end = text.index(MARKER_END) + len(MARKER_END)
    return text[:start] + block + text[end:]


def synchronise(
    root: Path,
    counts: Mapping[str, int],
    *,
    write: bool,
    docs: Iterable[Path] = MANAGED_DOCS,
) -> list[tuple[str, bool]]:
    """Check (and optionally rewrite) every managed document.

    Returns ``(relative path, changed)`` pairs.
    """
    block = render_block(counts)
    results: list[tuple[str, bool]] = []
    for relative in docs:
        path = root / relative
        original = path.read_text(encoding="utf-8")
        updated = replace_block(original, block, name=str(relative))
        changed = updated != original
        if changed and write:
            path.write_text(updated, encoding="utf-8", newline="")
        results.append((Path(relative).as_posix(), changed))
    return results


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--write", action="store_true", help="regenerate the marked blocks in place"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="exit non-zero when a marked block is stale (CI mode)",
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT,
        help="repository root (defaults to the script's parent)",
    )
    args = parser.parse_args(argv)

    if args.write and args.check:
        parser.error("--write and --check are mutually exclusive")

    root = args.root.resolve()
    try:
        counts = gather_counts(root)
        for name, value in counts.items():
            print(f"{name}: {value}")
        results = synchronise(root, counts, write=args.write)
    except CountBlockError as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return 2

    stale = [name for name, changed in results if changed]
    if args.write:
        for name in stale:
            print(f"updated {name}")
        if not stale:
            print("documentation counts already up to date")
        return 0

    if args.check and stale:
        for name in stale:
            print(
                f"STALE: {name} — run "
                "`python scripts/update_doc_counts.py --write` and commit the result",
                file=sys.stderr,
            )
        return 1

    print("documentation counts match the tree")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
