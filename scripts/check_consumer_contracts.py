#!/usr/bin/env python3
"""Check consumer manifests against the committed OpenAPI snapshot.

A consumer manifest lists the response fields a client actually renders. The
check fails if the producer removes or renames a field the consumer needs.

Run from the repository root:

    backend/.venv/bin/python scripts/check_consumer_contracts.py
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SPEC = ROOT / "docs" / "openapi.json"
DEFAULT_CONSUMERS = ROOT / "contracts" / "consumers"


def resolve_ref(spec: dict[str, Any], schema: dict[str, Any]) -> dict[str, Any]:
    ref = schema.get("$ref")
    if not ref:
        return schema
    if not ref.startswith("#/"):
        raise ValueError(f"Unsupported $ref: {ref}")
    node: Any = spec
    for part in ref[2:].split("/"):
        node = node[part]
    return node


def schema_for_response(spec: dict[str, Any], operation: dict[str, Any]) -> dict[str, Any] | None:
    responses = operation.get("responses", {})
    for code in sorted(responses):
        if code.startswith("2"):
            schema = (
                responses[code]
                .get("content", {})
                .get("application/json", {})
                .get("schema")
            )
            if schema:
                return resolve_ref(spec, schema)
    return None


def check_manifest(spec: dict[str, Any], manifest: dict[str, Any]) -> list[str]:
    failures: list[str] = []
    for item in manifest.get("operations", []):
        method = item["method"].lower()
        path = item["path"]
        path_item = spec.get("paths", {}).get(path)
        if not path_item:
            failures.append(f"{manifest['consumer']}: path missing: {path}")
            continue
        operation = path_item.get(method)
        if not operation:
            failures.append(f"{manifest['consumer']}: operation missing: {method.upper()} {path}")
            continue
        schema = schema_for_response(spec, operation)
        if not schema:
            failures.append(f"{manifest['consumer']}: no JSON success response: {method.upper()} {path}")
            continue
        properties = schema.get("properties", {})
        for field in item.get("required_fields", []):
            if field not in properties:
                failures.append(
                    f"{manifest['consumer']}: {method.upper()} {path} missing field {field!r}"
                )
        item_fields = item.get("item_fields", [])
        if item_fields:
            items = properties.get("items", {})
            item_schema = items.get("items", {})
            if not item_schema:
                failures.append(f"{manifest['consumer']}: {method.upper()} {path} has no array items")
                continue
            item_schema = resolve_ref(spec, item_schema)
            item_properties = item_schema.get("properties", {})
            for field in item_fields:
                if field not in item_properties:
                    failures.append(
                        f"{manifest['consumer']}: {method.upper()} {path} item missing field {field!r}"
                    )
    return failures


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--spec", type=Path, default=DEFAULT_SPEC)
    parser.add_argument("--consumers", type=Path, default=DEFAULT_CONSUMERS)
    args = parser.parse_args()

    spec = json.loads(args.spec.read_text(encoding="utf-8"))
    manifests = sorted(args.consumers.glob("*.json"))
    if not manifests:
        print(f"FAIL no consumer manifests in {args.consumers}")
        return 1

    failures: list[str] = []
    for path in manifests:
        manifest = json.loads(path.read_text(encoding="utf-8"))
        current = check_manifest(spec, manifest)
        failures.extend(current)
        print(f"{manifest['consumer']}: {len(manifest.get('operations', []))} operations, {len(current)} failures")

    if failures:
        print("\nConsumer contract failures:")
        for failure in failures:
            print(f"  - {failure}")
        return 1
    print("\nConsumer contracts PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
