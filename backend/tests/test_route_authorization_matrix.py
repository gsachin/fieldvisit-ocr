"""MW-13.4: live route surface must match the checked-in authorization matrix.

Fails when a route is added/removed without classifying it in
``architecture/route_authorization_matrix.json`` or when a route's live
dependency model drifts from the classification (e.g. a user route stops
resolving the acting user or a machine route starts accepting user JWTs).
"""

from __future__ import annotations

import inspect
import json
import re
from pathlib import Path

from app.config import Settings
from app.main import create_app

ROOT = Path(__file__).resolve().parents[2]
MATRIX_PATH = ROOT / "architecture" / "route_authorization_matrix.json"
HTTP_METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE"}


def _app():
    settings = Settings(
        database_url="sqlite://",
        auto_create_tables=False,
        warmup_on_start=False,
    )
    return create_app(settings=settings)


def _iter_routes(routes, prefix=""):
    for route in routes:
        if type(route).__name__ == "_IncludedRouter":
            yield from _iter_routes(
                route.original_router.routes,
                route.include_context.prefix or prefix,
            )
        elif hasattr(route, "path"):
            yield prefix + route.path, route


def _dependency_names(dependant) -> set[str]:
    names: set[str] = set()
    for sub in dependant.dependencies:
        call = getattr(sub, "call", None)
        if call is not None:
            names.add(getattr(call, "__name__", ""))
        names |= _dependency_names(sub)
    return names


def _live_operations() -> dict[tuple[str, str], object]:
    operations: dict[tuple[str, str], object] = {}
    for path, route in _iter_routes(_app().routes):
        if type(route).__name__ != "APIRoute":
            continue
        for method in (getattr(route, "methods", None) or set()):
            if method in HTTP_METHODS:
                operations[(method, path)] = route
    return operations


def _matrix() -> dict:
    return json.loads(MATRIX_PATH.read_text(encoding="utf-8"))


def test_matrix_covers_every_live_route_exactly_once() -> None:
    matrix = _matrix()
    matrix_ops = [(entry["method"], entry["path"]) for entry in matrix["routes"]]
    assert len(matrix_ops) == len(set(matrix_ops)), "duplicate matrix entries"
    live_ops = set(_live_operations())
    assert set(matrix_ops) == live_ops


def test_every_route_uses_the_dependency_model_declared_in_the_matrix() -> None:
    live = _live_operations()
    matrix = _matrix()
    problems: list[str] = []
    for entry in matrix["routes"]:
        key = (entry["method"], entry["path"])
        route = live.get(key)
        if route is None:
            problems.append(f"{key}: missing live route")
            continue
        names = _dependency_names(route.dependant)
        auth = entry["auth"]
        label = f"{key[0]} {key[1]} ({auth})"
        if auth == "require_actor":
            if "require_actor" not in names:
                problems.append(f"{label}: require_actor dependency missing")
        elif auth == "require_roles":
            if "require_actor" not in names or "dependency" not in names:
                problems.append(f"{label}: actor-aware role dependency missing")
        elif auth == "require_body_actor":
            source = inspect.getsource(route.endpoint)
            if "resolve_actor(" not in source:
                problems.append(f"{label}: handler does not call resolve_actor()")
            if "require_actor" in names:
                problems.append(f"{label}: body-actor route should not also use require_actor")
        elif auth == "service_only":
            if "require_service_only" not in names:
                problems.append(f"{label}: require_service_only dependency missing")
            if "require_actor" in names:
                problems.append(f"{label}: service-only route must not resolve an acting user")
        elif auth == "legacy_pilot_token":
            if "require_token" not in names:
                problems.append(f"{label}: legacy pilot token dependency missing")
        elif auth in {"public", "public_bearer"}:
            for forbidden in ("require_client", "require_actor", "require_service_only"):
                if forbidden in names:
                    problems.append(f"{label}: public route has {forbidden}")
        else:
            problems.append(f"{label}: unknown auth mode")
    assert problems == []


def test_no_service_context_bypass_patterns_in_api_handlers() -> None:
    api_root = ROOT / "backend" / "app" / "api"
    patterns = (
        re.compile(r"require_[a-z_]+_or_service"),
        re.compile(r"""kind\s*==\s*["']service["']"""),
    )
    offenders: list[str] = []
    for path in sorted(api_root.rglob("*.py")):
        text = path.read_text(encoding="utf-8")
        for pattern in patterns:
            if pattern.search(text):
                offenders.append(str(path.relative_to(ROOT)))
    assert offenders == []
