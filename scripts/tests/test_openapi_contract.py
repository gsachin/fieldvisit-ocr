"""Tests for the OpenAPI contract diff.

Run from the repository root:

    backend/.venv/bin/pytest scripts/tests -q
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "openapi_contract", ROOT / "scripts" / "check_openapi_contract.py"
)
assert SPEC and SPEC.loader
contract = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = contract
SPEC.loader.exec_module(contract)


def base_spec() -> dict:
    return {
        "openapi": "3.1.0",
        "paths": {
            "/v1/items": {
                "get": {
                    "operationId": "list_items",
                    "responses": {
                        "200": {
                            "content": {
                                "application/json": {
                                    "schema": {
                                        "type": "object",
                                        "required": ["id"],
                                        "properties": {"id": {"type": "string"}},
                                    }
                                }
                            }
                        }
                    },
                }
            }
        },
        "components": {"schemas": {}},
    }


def test_no_change_passes() -> None:
    diff = contract.diff_specs(base_spec(), base_spec())
    assert not diff.breaking
    assert not diff.additive


def test_removed_path_is_breaking() -> None:
    new = base_spec()
    new["paths"] = {}
    diff = contract.diff_specs(base_spec(), new)
    assert any("path removed" in item for item in diff.breaking)


def test_added_optional_property_is_additive() -> None:
    new = base_spec()
    schema = new["paths"]["/v1/items"]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    schema["properties"]["name"] = {"type": "string"}
    diff = contract.diff_specs(base_spec(), new)
    assert not diff.breaking
    assert any("property added" in item for item in diff.additive)


def test_added_required_property_is_breaking() -> None:
    new = base_spec()
    schema = new["paths"]["/v1/items"]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    schema["properties"]["name"] = {"type": "string"}
    schema["required"].append("name")
    diff = contract.diff_specs(base_spec(), new)
    assert any("new required property" in item for item in diff.breaking)


def test_type_change_is_breaking() -> None:
    new = base_spec()
    schema = new["paths"]["/v1/items"]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    schema["properties"]["id"] = {"type": "integer"}
    diff = contract.diff_specs(base_spec(), new)
    assert any("type" in item and "string" in item for item in diff.breaking)


def test_removed_enum_value_is_breaking() -> None:
    old = base_spec()
    old["components"]["schemas"]["Status"] = {"type": "string", "enum": ["a", "b"]}
    new = base_spec()
    new["components"]["schemas"]["Status"] = {"type": "string", "enum": ["a"]}
    diff = contract.diff_specs(old, new)
    assert any("enum value removed" in item for item in diff.breaking)
