"""Tests for the MW-13 route authorization matrix check."""

from __future__ import annotations

import copy
import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "route_authorization_matrix_check",
    ROOT / "scripts" / "check_route_authorization_matrix.py",
)
assert SPEC and SPEC.loader
check = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = check
SPEC.loader.exec_module(check)


def matrix() -> dict:
    return check.load_json(check.DEFAULT_MATRIX)


def snapshot() -> dict:
    return check.load_json(check.DEFAULT_SNAPSHOT)


def test_repository_matrix_passes() -> None:
    assert check.validate_repository(matrix(), snapshot()) == []


def test_unclassified_operation_fails() -> None:
    broken = copy.deepcopy(snapshot())
    broken["paths"]["/v1/brand-new"] = {"get": {}}
    errors = check.validate_matrix(matrix(), broken)
    assert any("not classified in matrix" in item for item in errors)


def test_user_route_cannot_use_service_only_auth() -> None:
    broken = copy.deepcopy(matrix())
    for route in broken["routes"]:
        if route["method"] == "GET" and route["path"] == "/v1/tickets":
            route["auth"] = "service_only"
    errors = check.validate_matrix(broken, snapshot())
    assert any("non actor-aware auth" in item for item in errors)


def test_role_route_requires_roles() -> None:
    broken = copy.deepcopy(matrix())
    for route in broken["routes"]:
        if route["method"] == "GET" and route["path"] == "/v1/users":
            route["roles"] = []
    errors = check.validate_matrix(broken, snapshot())
    assert any("require_roles needs at least one role" in item for item in errors)


def test_service_context_patterns_are_rejected(tmp_path: Path) -> None:
    api = tmp_path / "backend" / "app" / "api"
    api.mkdir(parents=True)
    (api / "sample.py").write_text(
        'def route(auth):\n    if auth.kind == "service":\n        return\n'
        "    dep = require_approver_or_service\n",
        encoding="utf-8",
    )
    errors = check.scan_forbidden_patterns(api)
    assert len(errors) == 2
    assert any("kind == \"service\"" in item for item in errors)
    assert any("require_approver_or_service" in item for item in errors)
