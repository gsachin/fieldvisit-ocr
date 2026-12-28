"""R-02 release gate — commercial outbox payloads match the frozen schemas.

Publication stays D-03 gated, but the rows written while it is off must already
be schema-valid: when the gate opens, no consumer should see a malformed event.
The validator here covers the JSON-Schema subset the event contracts use
(object/array/type/required/additionalProperties/const/enum).
"""

from __future__ import annotations

import ast
import json
from pathlib import Path
from typing import Any

from sqlalchemy import select

from app.db.models import CommercialOutboxEvent
from tests.t14_lifecycle_support import issue_full_chain
from tests.test_commercial_slice_c import (
    _accepted_quote_with_po,
    _admin_headers,
    _configure_seller,
    _draft_quote,
    _seed_stock_db,
    _set_centre_tax,
)
from tests.test_commercial_quotations import MH_GSTIN

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent
SCHEMA_DIR = ROOT / "contracts" / "events"
REGISTRY_PATH = ROOT / "architecture" / "event_contract_registry.json"

COMMERCIAL_TYPES = {
    "quotation.issued",
    "quotation.approved",
    "po.received",
    "parts.released",
}


def _producer_event_types() -> set[str]:
    source = (BACKEND / "app" / "services" / "commercial.py").read_text("utf-8")
    tree = ast.parse(source)
    types: set[str] = set()
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        if getattr(node.func, "id", None) != "_record_event":
            continue
        literal = None
        for keyword in node.keywords:
            if keyword.arg == "event_type":
                literal = keyword.value
        if literal is None and len(node.args) >= 2:
            literal = node.args[1]
        if isinstance(literal, ast.Constant) and isinstance(literal.value, str):
            types.add(literal.value)
    return types


def _schema(event_type: str) -> dict[str, Any]:
    path = SCHEMA_DIR / f"{event_type}.schema.json"
    assert path.exists(), f"missing schema for {event_type}"
    return json.loads(path.read_text("utf-8"))


def _validate(value: Any, schema: dict[str, Any], path: str = "$") -> list[str]:
    errors: list[str] = []
    expected = schema.get("type")
    if "const" in schema and value != schema["const"]:
        errors.append(f"{path}: expected const {schema['const']!r}")
    if "enum" in schema and value not in schema["enum"]:
        errors.append(f"{path}: {value!r} not in {schema['enum']}")
    if expected == "object":
        if not isinstance(value, dict):
            return [f"{path}: expected object, got {type(value).__name__}"]
        props = schema.get("properties", {})
        for name in schema.get("required", []):
            if name not in value:
                errors.append(f"{path}: missing required {name}")
        if schema.get("additionalProperties") is False:
            for name in set(value) - set(props):
                errors.append(f"{path}: unexpected property {name}")
        for name, sub in props.items():
            if name in value:
                errors.extend(_validate(value[name], sub, f"{path}.{name}"))
    elif expected == "array":
        if not isinstance(value, list):
            return [f"{path}: expected array"]
        items = schema.get("items")
        if isinstance(items, dict):
            for index, item in enumerate(value):
                errors.extend(_validate(item, items, f"{path}[{index}]"))
    elif expected == "string":
        if not isinstance(value, str):
            errors.append(f"{path}: expected string")
    elif expected == "integer":
        if not isinstance(value, int) or isinstance(value, bool):
            errors.append(f"{path}: expected integer")
    elif expected == "number":
        if not isinstance(value, (int, float)) or isinstance(value, bool):
            errors.append(f"{path}: expected number")
    elif expected == "boolean":
        if not isinstance(value, bool):
            errors.append(f"{path}: expected boolean")
    elif expected == "null":
        if value is not None:
            errors.append(f"{path}: expected null")
    return errors


def test_every_commercial_producer_event_is_registered():
    produced = _producer_event_types()
    assert produced == COMMERCIAL_TYPES, produced

    registry = json.loads(REGISTRY_PATH.read_text("utf-8"))
    families = registry.get("families") or registry.get("events") or {}
    for event_type in produced:
        entry = families.get(event_type)
        assert entry is not None, f"{event_type} missing from the registry"
        assert entry.get("producer") == "COM"
        schema_file = entry.get("schema_file")
        assert schema_file and (ROOT / schema_file).exists(), schema_file


def test_actual_payloads_validate_against_frozen_schemas(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")

    # quotation.issued + quotation.approved (accept emits the approved event)
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="r02-quote"
    )
    # T14: quotation.issued is emitted at send-for-acceptance (formal issue).
    issued = issue_full_chain(client, quote_id, key="r02")
    assert issued["status"] == "issued"
    accepted = client.post(
        f"/v1/quotations/{quote_id}/accept",
        headers={**mobile_headers, "Idempotency-Key": "r02-accept"},
    )
    assert accepted.status_code == 200, accepted.text

    # parts.released: accepted quote + approved PO + stock, then release.
    ticket, material, accepted_quote = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key="r02-accepted"
    )
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": accepted_quote,
            "po_number": "PO-R02-001",
            "gstin": MH_GSTIN,
            "lines": [
                {
                    "description": "CT filter",
                    "hsn_sac": "8481",
                    "quantity": 2,
                    "rate_paise": 10000,
                    "discount_paise": 1000,
                    "gst_rate_bp": 1800,
                },
                {
                    "description": "Installation service",
                    "hsn_sac": "9987",
                    "quantity": 1,
                    "rate_paise": 5000,
                    "gst_rate_bp": 1800,
                },
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": "r02-po"},
    )
    assert po.status_code == 201, po.text
    po_id = po.json()["id"]
    approved_po = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={},
        headers={**_admin_headers(headers), "Idempotency-Key": "r02-po-approve"},
    )
    assert approved_po.status_code == 200, approved_po.text
    _seed_stock_db(client, material["id"], 10)
    released = client.post(
        "/v1/releases",
        json={
            "quotation_id": accepted_quote,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 2}],
        },
        headers={**_admin_headers(headers), "Idempotency-Key": "r02-release"},
    )
    assert released.status_code == 201, released.text

    with client.app.state.session_factory() as db:
        rows = db.scalars(
            select(CommercialOutboxEvent).where(
                CommercialOutboxEvent.event_type.in_(COMMERCIAL_TYPES)
            )
        ).all()
        assert rows, "expected commercial outbox rows"
        seen = {row.event_type for row in rows}
        assert seen == COMMERCIAL_TYPES, seen

        for row in rows:
            schema = _schema(row.event_type)
            data_schema = schema["properties"]["data"]
            errors = _validate(row.payload["data"], data_schema)
            assert not errors, f"{row.event_type}: {errors}"
            assert row.payload["type"] == row.event_type
            assert row.status in {"pending", "published"}
