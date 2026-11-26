"""Tests for the consumer-manifest checker."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "consumer_contracts", ROOT / "scripts" / "check_consumer_contracts.py"
)
assert SPEC and SPEC.loader
consumer = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = consumer
SPEC.loader.exec_module(consumer)


def spec() -> dict:
    return {
        "paths": {
            "/v1/items": {
                "get": {
                    "responses": {
                        "200": {
                            "content": {
                                "application/json": {
                                    "schema": {"$ref": "#/components/schemas/ItemList"}
                                }
                            }
                        }
                    }
                }
            }
        },
        "components": {
            "schemas": {
                "ItemList": {
                    "type": "object",
                    "properties": {
                        "items": {
                            "type": "array",
                            "items": {"$ref": "#/components/schemas/Item"},
                        },
                        "next_cursor": {"type": ["string", "null"]},
                    },
                },
                "Item": {
                    "type": "object",
                    "properties": {"id": {"type": "string"}, "name": {"type": "string"}},
                },
            }
        },
    }


def manifest(fields: list[str]) -> dict:
    return {
        "consumer": "test",
        "operations": [
            {
                "method": "GET",
                "path": "/v1/items",
                "required_fields": ["items"],
                "item_fields": fields,
            }
        ],
    }


def test_consumer_fields_pass() -> None:
    assert consumer.check_manifest(spec(), manifest(["id", "name"])) == []


def test_missing_item_field_fails() -> None:
    failures = consumer.check_manifest(spec(), manifest(["id", "missing"]))
    assert any("missing" in failure for failure in failures)
