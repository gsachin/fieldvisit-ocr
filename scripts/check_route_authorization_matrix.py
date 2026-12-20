#!/usr/bin/env python3
"""Validate the MW-13 route authorization matrix.

Every operation in ``docs/openapi.json`` (plus explicitly flagged non-OpenAPI
routes such as ``/metrics``) must be classified with:

* ``audience``: ``user`` | ``service-only`` | ``public``
* ``auth``: the dependency model used to resolve/authorize the caller
* ``roles``: required role codes (empty for any-active-user routes)
* ``scope``: the record-level scope enforced in addition to roles

The check also fails if the backend reintroduces the MW-13 service-context
bypass patterns (``require_*_or_service`` dependencies or a
``kind == "service"`` auth branch inside API handlers).

Run from the repository root:

    python3 scripts/check_route_authorization_matrix.py
    python3 scripts/check_route_authorization_matrix.py --json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MATRIX = ROOT / "architecture" / "route_authorization_matrix.json"
DEFAULT_SNAPSHOT = ROOT / "docs" / "openapi.json"
BACKEND_API = ROOT / "backend" / "app" / "api"

AUDIENCES = {"user", "service-only", "public"}
AUTH_MODES = {
    "require_actor",
    "require_roles",
    "require_body_actor",
    "service_only",
    "legacy_pilot_token",
    "public",
    "public_bearer",
}
HTTP_METHODS = {"get", "post", "put", "patch", "delete"}
FORBIDDEN_PATTERNS = (
    re.compile(r"require_[a-z_]+_or_service"),
    re.compile(r"""kind\s*==\s*["']service["']"""),
    re.compile(r"""kind\s*!=\s*["']user["']"""),
)


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def snapshot_operations(snapshot: dict) -> set[tuple[str, str]]:
    operations: set[tuple[str, str]] = set()
    for path, item in (snapshot.get("paths") or {}).items():
        if not isinstance(item, dict):
            continue
        for method in item:
            if method.lower() in HTTP_METHODS:
                operations.add((method.upper(), path))
    return operations


def validate_matrix(matrix: dict, snapshot: dict) -> list[str]:
    errors: list[str] = []
    routes = matrix.get("routes")
    if not isinstance(routes, list) or not routes:
        return ["routes must be a non-empty list"]

    expected = snapshot_operations(snapshot)
    seen: set[tuple[str, str]] = set()
    for index, route in enumerate(routes):
        if not isinstance(route, dict):
            errors.append(f"routes[{index}] must be an object")
            continue
        method = str(route.get("method", "")).upper()
        path = str(route.get("path", ""))
        key = (method, path)
        label = f"{method} {path}"
        if not method or not path:
            errors.append(f"routes[{index}] is missing method/path")
            continue
        if key in seen:
            errors.append(f"duplicate matrix entry: {label}")
        seen.add(key)

        audience = route.get("audience")
        auth = route.get("auth")
        roles = route.get("roles")
        scope = route.get("scope")
        if audience not in AUDIENCES:
            errors.append(f"{label}: unknown audience {audience!r}")
        if auth not in AUTH_MODES:
            errors.append(f"{label}: unknown auth mode {auth!r}")
        if not isinstance(roles, list) or any(not isinstance(r, str) for r in roles):
            errors.append(f"{label}: roles must be a list of role codes")
            roles = []
        if not isinstance(scope, str) or not scope.strip():
            errors.append(f"{label}: scope description is required")

        if audience == "public" and auth not in {"public", "public_bearer"}:
            errors.append(f"{label}: public route has auth {auth!r}")
        if audience == "service-only" and auth not in {"service_only", "legacy_pilot_token"}:
            errors.append(f"{label}: service-only route has auth {auth!r}")
        if audience == "user" and auth not in {
            "require_actor",
            "require_roles",
            "require_body_actor",
        }:
            errors.append(f"{label}: user route has non actor-aware auth {auth!r}")
        if auth == "require_roles" and not roles:
            errors.append(f"{label}: require_roles needs at least one role")
        if auth in {"require_actor", "require_body_actor"} and roles:
            errors.append(f"{label}: roles listed for {auth} but not enforced by role dependency")
        if auth == "service_only" and roles:
            errors.append(f"{label}: service-only route must not list user roles")

        if key not in expected and not route.get("not_in_openapi"):
            errors.append(f"{label}: not in OpenAPI snapshot and not marked not_in_openapi")

    for method, path in sorted(expected - seen):
        errors.append(f"OpenAPI operation not classified in matrix: {method} {path}")
    return errors


def scan_forbidden_patterns(api_root: Path) -> list[str]:
    errors: list[str] = []
    if not api_root.is_dir():
        return [f"API directory not found: {api_root}"]
    for path in sorted(api_root.rglob("*.py")):
        text = path.read_text(encoding="utf-8")
        try:
            display = str(path.relative_to(ROOT))
        except ValueError:
            display = str(path)
        for pattern in FORBIDDEN_PATTERNS:
            for match in pattern.finditer(text):
                line = text.count("\n", 0, match.start()) + 1
                errors.append(
                    f"{display}:{line}: forbidden service-context auth pattern {match.group(0)!r}"
                )
    return errors


def validate_repository(
    matrix: dict,
    snapshot: dict,
    api_root: Path = BACKEND_API,
) -> list[str]:
    return validate_matrix(matrix, snapshot) + scan_forbidden_patterns(api_root)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--matrix", type=Path, default=DEFAULT_MATRIX)
    parser.add_argument("--snapshot", type=Path, default=DEFAULT_SNAPSHOT)
    parser.add_argument("--api-root", type=Path, default=BACKEND_API)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    matrix = load_json(args.matrix)
    snapshot = load_json(args.snapshot)
    errors = validate_repository(matrix, snapshot, args.api_root)
    routes = matrix.get("routes") or []
    audiences: dict[str, int] = {}
    for route in routes:
        if isinstance(route, dict):
            audience = str(route.get("audience"))
            audiences[audience] = audiences.get(audience, 0) + 1
    summary = {
        "routes": len(routes),
        "snapshot_operations": len(snapshot_operations(snapshot)),
        "audiences": audiences,
        "errors": errors,
        "passed": not errors,
    }
    if args.json:
        print(json.dumps(summary, indent=2, sort_keys=True))
    else:
        if errors:
            print("Route authorization matrix FAILED")
            for error in errors:
                print(f"  - {error}")
        else:
            print(
                f"Route authorization matrix PASSED: {summary['routes']} routes classified "
                f"({summary['snapshot_operations']} OpenAPI operations covered); "
                "no service-context auth bypass patterns"
            )
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
