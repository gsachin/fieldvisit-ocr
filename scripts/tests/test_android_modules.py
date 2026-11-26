"""Tests for the Android Gradle module rules."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "architecture_boundaries_modules",
    ROOT / "scripts" / "check_architecture_boundaries.py",
)
assert SPEC and SPEC.loader
boundaries = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = boundaries
SPEC.loader.exec_module(boundaries)


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def test_allowed_module_dependency_passes(tmp_path: Path) -> None:
    write(tmp_path / "app" / "build.gradle.kts", 'implementation(project(":core:ui"))\n')
    rules = {":app": [":core:ui"]}
    violations, count = boundaries.android_module_violations(tmp_path, rules)
    assert count == 1
    assert violations == []


def test_feature_to_feature_dependency_fails(tmp_path: Path) -> None:
    write(
        tmp_path / "feature" / "home" / "build.gradle.kts",
        'implementation(project(":feature:ticket"))\n',
    )
    rules = {"feature:*": [":core:domain", ":core:ui"]}
    violations, _, = boundaries.android_module_violations(tmp_path, rules)
    assert any(":feature:home -> :feature:ticket" in item for item in violations)
