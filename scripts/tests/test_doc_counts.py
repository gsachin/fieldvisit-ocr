"""Tests for the O-04 documentation count generator."""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "update_doc_counts", ROOT / "scripts" / "update_doc_counts.py"
)
assert SPEC and SPEC.loader
counts = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = counts
SPEC.loader.exec_module(counts)

#: The shape the generator depends on from the real snapshot.
SAMPLE_COUNTS = {
    "backend_tests": 7,
    "script_tests": 3,
    "openapi_paths": 2,
    "openapi_operations": 4,
    "openapi_schemas": 5,
}


def _spec(paths):
    return {
        "openapi": "3.1.0",
        "paths": paths,
        "components": {"schemas": {"A": {}, "B": {}}},
    }


def _managed_doc(root: Path, name: str) -> Path:
    """Write a doc with an empty (stale) block, mirroring the real layout."""
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        f"# Doc\n\n{counts.MARKER_BEGIN}\n{counts.MARKER_END}\n\ntrailing prose\n",
        encoding="utf-8",
    )
    return path


def test_openapi_counts_ignores_non_method_keys():
    spec = _spec(
        {
            "/v1/alpha": {"get": {}, "post": {}, "parameters": []},
            "/v1/beta": {"patch": {}},
        }
    )
    assert counts.openapi_counts(spec) == {
        "openapi_paths": 2,
        "openapi_operations": 3,
        "openapi_schemas": 2,
    }


def test_openapi_counts_tolerates_missing_sections():
    assert counts.openapi_counts({}) == {
        "openapi_paths": 0,
        "openapi_operations": 0,
        "openapi_schemas": 0,
    }


def test_openapi_counts_reads_the_committed_snapshot():
    with (ROOT / counts.OPENAPI_SNAPSHOT).open(encoding="utf-8") as handle:
        snapshot = json.load(handle)
    live = counts.openapi_counts(snapshot)
    assert live["openapi_paths"] > 0
    assert live["openapi_operations"] >= live["openapi_paths"]
    assert live["openapi_schemas"] > 0


def test_parse_collected_reads_pytest_summary():
    assert counts.parse_collected("tests/a.py::x\ntests/b.py::y\n\n2 tests collected in 0.1s") == 2
    assert counts.parse_collected("no tests ran in 0.02s") == 0


def test_render_block_is_deterministic_and_complete():
    first = counts.render_block(SAMPLE_COUNTS)
    assert first == counts.render_block(dict(SAMPLE_COUNTS))
    for key in SAMPLE_COUNTS:
        assert first.count(f"**{SAMPLE_COUNTS[key]}**") >= 1
    assert first.startswith(counts.MARKER_BEGIN)
    assert first.endswith(counts.MARKER_END)


def test_replace_block_preserves_surrounding_text():
    original = f"intro\n{counts.MARKER_BEGIN}\nold\n{counts.MARKER_END}\noutro\n"
    updated = counts.replace_block(
        original, counts.render_block(SAMPLE_COUNTS), name="doc.md"
    )
    assert updated.startswith("intro\n" + counts.MARKER_BEGIN)
    assert updated.endswith(f"{counts.MARKER_END}\noutro\n")
    assert "old" not in updated


def test_replace_block_rejects_missing_and_duplicate_markers():
    for text in (
        "no markers here",
        f"{counts.MARKER_BEGIN}\nx\n{counts.MARKER_BEGIN}\n{counts.MARKER_END}",
        f"{counts.MARKER_BEGIN}\nx\n{counts.MARKER_END}\n{counts.MARKER_END}",
    ):
        try:
            counts.replace_block(text, "block", name="doc.md")
        except counts.CountBlockError:
            continue
        raise AssertionError(f"expected CountBlockError for {text!r}")


def test_synchronise_check_mode_detects_drift(tmp_path):
    _managed_doc(tmp_path, "docs/a.md")
    results = counts.synchronise(
        tmp_path, SAMPLE_COUNTS, write=False, docs=[Path("docs/a.md")]
    )
    assert results == [("docs/a.md", True)]
    # Nothing is written in check mode.
    assert counts.MARKER_BEGIN in (tmp_path / "docs/a.md").read_text(encoding="utf-8")


def test_synchronise_write_mode_is_idempotent(tmp_path):
    path = _managed_doc(tmp_path, "docs/a.md")
    first = counts.synchronise(
        tmp_path, SAMPLE_COUNTS, write=True, docs=[Path("docs/a.md")]
    )
    assert first == [("docs/a.md", True)]
    rendered = path.read_text(encoding="utf-8")
    assert counts.render_block(SAMPLE_COUNTS) in rendered
    second = counts.synchronise(
        tmp_path, SAMPLE_COUNTS, write=True, docs=[Path("docs/a.md")]
    )
    assert second == [("docs/a.md", False)]
    assert path.read_text(encoding="utf-8") == rendered


def test_managed_docs_all_carry_one_block():
    for relative in counts.MANAGED_DOCS:
        text = (ROOT / relative).read_text(encoding="utf-8")
        assert text.count(counts.MARKER_BEGIN) == 1, relative
        assert text.count(counts.MARKER_END) == 1, relative


def test_register_is_not_managed():
    # Decision Q9 Option A: the DO NOT TOUCH register keeps its §1 snapshot.
    assert all("pending-issue" not in str(doc) for doc in counts.MANAGED_DOCS)
