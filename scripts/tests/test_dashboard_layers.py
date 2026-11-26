"""Tests for dashboard layer rules."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "architecture_boundaries_dashboard",
    ROOT / "scripts" / "check_architecture_boundaries.py",
)
assert SPEC and SPEC.loader
boundaries = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = boundaries
SPEC.loader.exec_module(boundaries)


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def rules() -> dict:
    return {"baseline": [], "layer_rules": [
        {"source_prefix": "app/", "except_prefixes": ["app/api/"], "forbidden_prefixes": ["infrastructure/"]},
        {"source_prefix": "domain/", "forbidden_prefixes": ["app/", "components/"], "forbidden_external_prefixes": ["react", "next"]},
        {"source_prefix": "features/", "forbidden_prefixes": ["app/", "infrastructure/"]},
    ]}


def test_app_route_cannot_import_infrastructure(tmp_path: Path) -> None:
    write(tmp_path / "app" / "page.tsx", 'import { apiGet } from "@/infrastructure/api";\n')
    violations, _, _ = boundaries.dashboard_check(tmp_path, rules())
    assert any("app/page.tsx" in item for item in violations)


def test_app_api_route_may_import_infrastructure(tmp_path: Path) -> None:
    write(tmp_path / "app" / "api" / "route.ts", 'import { apiGet } from "@/infrastructure/api";\n')
    violations, _, _ = boundaries.dashboard_check(tmp_path, rules())
    assert violations == []


def test_domain_cannot_import_react(tmp_path: Path) -> None:
    write(tmp_path / "domain" / "types.ts", 'import type { ReactNode } from "react";\n')
    violations, _, _ = boundaries.dashboard_check(tmp_path, rules())
    assert any("domain/types.ts" in item for item in violations)
