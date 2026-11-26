"""Tests for the architecture boundary checker.

Run from the repository root:

    backend/.venv/bin/pytest scripts/tests -q
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "architecture_boundaries", ROOT / "scripts" / "check_architecture_boundaries.py"
)
assert SPEC and SPEC.loader
boundaries = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = boundaries
SPEC.loader.exec_module(boundaries)


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def test_backend_forbidden_edge_is_detected(tmp_path: Path) -> None:
    app = tmp_path / "app"
    write(app / "api" / "errors.py", "class AppError(Exception):\n    pass\n")
    write(app / "services" / "a.py", "from app.api.errors import AppError\n")
    cfg = {
        "forbidden_edges": [
            {"source_prefix": "app.services", "target_prefixes": ["app.api"]}
        ],
        "allowed_service_edges": [],
        "baseline": [],
    }
    edges, _, _ = boundaries.backend_edges(app)
    new, baselined, cycles = boundaries.backend_violations(edges, cfg)
    assert not cycles
    assert not baselined
    assert any((e.source, e.target) == ("app.services.a", "app.api.errors") for e in new)


def test_backend_baseline_allows_known_edge(tmp_path: Path) -> None:
    app = tmp_path / "app"
    write(app / "api" / "errors.py", "class AppError(Exception):\n    pass\n")
    write(app / "services" / "a.py", "from app.api.errors import AppError\n")
    cfg = {
        "forbidden_edges": [
            {"source_prefix": "app.services", "target_prefixes": ["app.api"]}
        ],
        "allowed_service_edges": [],
        "baseline": [["app.services.a", "app.api.errors"]],
    }
    edges, _, _ = boundaries.backend_edges(app)
    new, baselined, _ = boundaries.backend_violations(edges, cfg)
    assert not new
    assert len(baselined) == 1


def test_dashboard_component_to_app_is_detected(tmp_path: Path) -> None:
    write(
        tmp_path / "components" / "X.tsx",
        'import { x } from "@/app/(app)/tickets/[id]/actions";\n',
    )
    cfg = {"baseline": []}
    violations, baselined, _ = boundaries.dashboard_check(tmp_path, cfg)
    assert not baselined
    assert any("components/X.tsx" in v for v in violations)
