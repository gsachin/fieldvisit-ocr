#!/usr/bin/env python3
"""Check the backend OpenAPI contract against the committed snapshot.

The snapshot is the consumer contract. CI fails on a breaking change. An
additive change is allowed by default but requires ``--update`` in strict
mode so the snapshot is reviewed with the code.

Run from the repository root:

    backend/.venv/bin/python scripts/check_openapi_contract.py
    backend/.venv/bin/python scripts/check_openapi_contract.py --strict
    backend/.venv/bin/python scripts/check_openapi_contract.py --update

``--update`` writes ``docs/openapi.json`` from the current app.
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
DEFAULT_SNAPSHOT = ROOT / "docs" / "openapi.json"
HTTP_METHODS = {"get", "put", "post", "delete", "options", "head", "patch", "trace"}
IGNORED_KEYS = {"description", "summary", "tags", "examples", "example", "title"}


@dataclass
class Diff:
    breaking: list[str] = field(default_factory=list)
    additive: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def changed(self) -> bool:
        return bool(self.breaking or self.additive or self.warnings)


def load_current() -> dict[str, Any]:
    sys.path.insert(0, str(BACKEND))
    from app.main import create_app  # noqa: E402

    return create_app().openapi()


def load_snapshot(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise SystemExit(f"Missing OpenAPI snapshot: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def clean_schema(schema: Any) -> Any:
    if not isinstance(schema, dict):
        return schema
    return {k: v for k, v in schema.items() if k not in IGNORED_KEYS}


def schema_diff(old: Any, new: Any, path: str, out: Diff) -> None:
    if old == new:
        return
    if not isinstance(old, dict) or not isinstance(new, dict):
        out.breaking.append(f"{path}: schema changed")
        return

    if old.get("$ref") != new.get("$ref"):
        out.breaking.append(f"{path}: $ref changed")
        return
    if old.get("type") != new.get("type"):
        out.breaking.append(f"{path}: type {old.get('type')!r} -> {new.get('type')!r}")
    if old.get("format") != new.get("format"):
        out.warnings.append(f"{path}: format {old.get('format')!r} -> {new.get('format')!r}")
    if old.get("nullable") != new.get("nullable"):
        out.breaking.append(f"{path}: nullable changed")

    old_props = old.get("properties", {})
    new_props = new.get("properties", {})
    if isinstance(old_props, dict) and isinstance(new_props, dict):
        for name in sorted(set(old_props) - set(new_props)):
            out.breaking.append(f"{path}.{name}: property removed")
        for name in sorted(set(new_props) - set(old_props)):
            out.additive.append(f"{path}.{name}: property added")
            if name in new.get("required", []):
                out.breaking.append(f"{path}.{name}: new required property")
        for name in sorted(set(old_props) & set(new_props)):
            schema_diff(old_props[name], new_props[name], f"{path}.{name}", out)

    old_required = set(old.get("required", []))
    new_required = set(new.get("required", []))
    for name in sorted(new_required - old_required):
        out.breaking.append(f"{path}.{name}: became required")
    for name in sorted(old_required - new_required):
        out.additive.append(f"{path}.{name}: no longer required")

    old_enum = old.get("enum")
    new_enum = new.get("enum")
    if old_enum is not None and new_enum is not None:
        for value in old_enum:
            if value not in new_enum:
                out.breaking.append(f"{path}: enum value removed: {value!r}")
        for value in new_enum:
            if value not in old_enum:
                out.additive.append(f"{path}: enum value added: {value!r}")

    if "items" in old or "items" in new:
        schema_diff(old.get("items"), new.get("items"), f"{path}[]", out)

    for keyword in ("anyOf", "oneOf", "allOf"):
        if old.get(keyword) != new.get(keyword):
            out.breaking.append(f"{path}: {keyword} composition changed")


def parameter_map(operation: dict[str, Any]) -> dict[tuple[str, str], dict[str, Any]]:
    result = {}
    for param in operation.get("parameters", []):
        if isinstance(param, dict) and "name" in param and "in" in param:
            result[(param["name"], param["in"])] = param
    return result


def operation_diff(old: dict[str, Any], new: dict[str, Any], path: str, method: str, out: Diff) -> None:
    prefix = f"{method.upper()} {path}"
    if old.get("operationId") != new.get("operationId"):
        out.breaking.append(f"{prefix}: operationId changed")

    old_params = parameter_map(old)
    new_params = parameter_map(new)
    for key in sorted(set(old_params) - set(new_params)):
        if old_params[key].get("required"):
            out.breaking.append(f"{prefix}: required parameter removed: {key[0]}")
        else:
            out.additive.append(f"{prefix}: optional parameter removed: {key[0]}")
    for key in sorted(set(new_params) - set(old_params)):
        if new_params[key].get("required"):
            out.breaking.append(f"{prefix}: required parameter added: {key[0]}")
        else:
            out.additive.append(f"{prefix}: optional parameter added: {key[0]}")
    for key in sorted(set(old_params) & set(new_params)):
        schema_diff(old_params[key].get("schema"), new_params[key].get("schema"), f"{prefix} param {key[0]}", out)

    old_body = old.get("requestBody")
    new_body = new.get("requestBody")
    if bool(old_body) != bool(new_body):
        if new_body:
            out.breaking.append(f"{prefix}: request body added")
        else:
            out.additive.append(f"{prefix}: request body removed")
    elif old_body and new_body:
        if old_body.get("required") != new_body.get("required"):
            if new_body.get("required"):
                out.breaking.append(f"{prefix}: request body became required")
            else:
                out.additive.append(f"{prefix}: request body no longer required")
        old_schema = old_body.get("content", {}).get("application/json", {}).get("schema")
        new_schema = new_body.get("content", {}).get("application/json", {}).get("schema")
        schema_diff(old_schema, new_schema, f"{prefix} request", out)

    old_responses = old.get("responses", {})
    new_responses = new.get("responses", {})
    for code in sorted(set(old_responses) - set(new_responses)):
        out.breaking.append(f"{prefix}: response removed: {code}")
    for code in sorted(set(new_responses) - set(old_responses)):
        out.additive.append(f"{prefix}: response added: {code}")
    for code in sorted(set(old_responses) & set(new_responses)):
        old_schema = old_responses[code].get("content", {}).get("application/json", {}).get("schema")
        new_schema = new_responses[code].get("content", {}).get("application/json", {}).get("schema")
        schema_diff(old_schema, new_schema, f"{prefix} response {code}", out)


def diff_specs(old: dict[str, Any], new: dict[str, Any]) -> Diff:
    out = Diff()
    old_paths = old.get("paths", {})
    new_paths = new.get("paths", {})
    for path in sorted(set(old_paths) - set(new_paths)):
        out.breaking.append(f"path removed: {path}")
    for path in sorted(set(new_paths) - set(old_paths)):
        out.additive.append(f"path added: {path}")
    for path in sorted(set(old_paths) & set(new_paths)):
        old_ops = {k: v for k, v in old_paths[path].items() if k in HTTP_METHODS}
        new_ops = {k: v for k, v in new_paths[path].items() if k in HTTP_METHODS}
        for method in sorted(set(old_ops) - set(new_ops)):
            out.breaking.append(f"operation removed: {method.upper()} {path}")
        for method in sorted(set(new_ops) - set(old_ops)):
            out.additive.append(f"operation added: {method.upper()} {path}")
        for method in sorted(set(old_ops) & set(new_ops)):
            operation_diff(old_ops[method], new_ops[method], path, method, out)

    old_schemas = old.get("components", {}).get("schemas", {})
    new_schemas = new.get("components", {}).get("schemas", {})
    for name in sorted(set(old_schemas) - set(new_schemas)):
        out.breaking.append(f"schema removed: {name}")
    for name in sorted(set(new_schemas) - set(old_schemas)):
        out.additive.append(f"schema added: {name}")
    for name in sorted(set(old_schemas) & set(new_schemas)):
        schema_diff(old_schemas[name], new_schemas[name], f"schema {name}", out)

    old_security = old.get("components", {}).get("securitySchemes", {})
    new_security = new.get("components", {}).get("securitySchemes", {})
    for name in sorted(set(old_security) - set(new_security)):
        out.breaking.append(f"security scheme removed: {name}")
    for name in sorted(set(new_security) - set(old_security)):
        out.additive.append(f"security scheme added: {name}")
    return out


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", type=Path, default=DEFAULT_SNAPSHOT)
    parser.add_argument("--update", action="store_true")
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()

    current = load_current()
    if args.update:
        args.snapshot.write_text(
            json.dumps(current, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        print(f"Wrote OpenAPI snapshot: {args.snapshot}")
        return 0

    baseline = load_snapshot(args.snapshot)
    diff = diff_specs(baseline, current)
    print(
        f"OpenAPI: {len(current.get('paths', {}))} paths, "
        f"{sum(1 for p in current.get('paths', {}).values() for k in p if k in HTTP_METHODS)} operations, "
        f"{len(current.get('components', {}).get('schemas', {}))} schemas"
    )
    print(f"Breaking changes: {len(diff.breaking)}")
    print(f"Additive changes: {len(diff.additive)}")
    print(f"Warnings: {len(diff.warnings)}")
    for item in diff.breaking:
        print(f"  BREAKING {item}")
    for item in diff.additive:
        print(f"  additive {item}")
    for item in diff.warnings:
        print(f"  warning {item}")

    if diff.breaking:
        print("\nOpenAPI contract FAILED: breaking changes require a versioned contract")
        return 1
    if args.strict and diff.changed:
        print("\nOpenAPI snapshot is out of date; run --update and review the diff")
        return 1
    print("\nOpenAPI contract PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
