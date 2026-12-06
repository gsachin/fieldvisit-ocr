"""Shared model for the P0-03 event contract registry.

The registry is a machine-readable copy of Doc 17 §4 and the committed
``event_contract_matrix_v1.0.csv``. It is the source for the generated
CloudEvents 1.0 JSON Schemas under ``contracts/events/``.

The catalogue has 22 rows. The notification delivered/failed row expands to
two concrete CloudEvents ``type`` names that share one payload family, so the
registry has 22 families and 23 concrete type names.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REGISTRY = ROOT / "architecture" / "event_contract_registry.json"
DEFAULT_CATALOGUE = (
    ROOT / "docs/build-brds/delta/contracts/event_contract_matrix_v1.0.csv"
)
DEFAULT_SCHEMA_DIR = ROOT / "contracts" / "events"

SERVICE_IDS = {
    "IAM",
    "DOC",
    "NTF",
    "AUD",
    "GW",
    "SUB",
    "MST",
    "TKT",
    "INV",
    "COM",
    "CMP",
    "RPT",
}
ALLOWED_CONSUMERS = SERVICE_IDS | {"Dashboard", "Website"}
ALLOWED_PRODUCERS = SERVICE_IDS | {"All producers"}
STATUSES = {"draft", "blocked"}
EVENT_FREEZE_STATES = {"blocked", "frozen"}
TOP_FREEZE_STATES = {"blocked", "partial", "frozen"}

TYPE_PATTERN = re.compile(r"^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$")
SEMVER_PATTERN = re.compile(r"^\d+\.\d+\.\d+$")

CLOUDEVENTS_REQUIRED = (
    "specversion",
    "id",
    "source",
    "type",
    "time",
    "datacontenttype",
    "data",
)

PII_EXACT = {
    "phone",
    "mobile",
    "email",
    "password",
    "secret",
    "token",
    "signature",
    "verification_code",
    "contact_phone",
    "contact_email",
    "code_hash",
}
PII_SUFFIXES = ("_token", "_secret", "_password", "_signature")


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_catalogue(path: Path = DEFAULT_CATALOGUE) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def _catalogue_status(value: str) -> tuple[str, list[str]]:
    if value.strip().lower() == "draft":
        return "draft", []
    match = re.match(r"^Blocked \((?P<items>[^)]*)\)$", value.strip())
    if not match:
        raise ValueError(f"unrecognised catalogue status: {value!r}")
    blockers = [item.strip() for item in match.group("items").split(",") if item.strip()]
    return "blocked", blockers


def _catalogue_producer(value: str) -> str:
    return "All producers" if value.strip() == "All" else value.strip()


def _catalogue_consumers(value: str) -> list[str]:
    return [item.strip() for item in value.split(";") if item.strip()]


def _expect_string(errors: list[str], value: Any, label: str) -> None:
    if not isinstance(value, str) or not value.strip():
        errors.append(f"{label} is required")


def _is_pii(name: str) -> bool:
    lowered = name.lower()
    return lowered in PII_EXACT or lowered.endswith(PII_SUFFIXES)


def _scan_pii(properties: Any, path: str, errors: list[str]) -> None:
    if not isinstance(properties, dict):
        return
    for name, schema in properties.items():
        if _is_pii(name):
            errors.append(f"{path}.{name} looks like PII and is forbidden in events")
        if isinstance(schema, dict):
            if "properties" in schema:
                _scan_pii(schema["properties"], f"{path}.{name}", errors)
            items = schema.get("items")
            if isinstance(items, dict) and "properties" in items:
                _scan_pii(items["properties"], f"{path}.{name}[]", errors)


def validate_catalogue(
    registry: dict[str, Any],
    rows: list[dict[str, str]],
) -> list[str]:
    errors: list[str] = []
    events = registry.get("events")
    if not isinstance(events, dict):
        return ["events must be an object"]
    if len(rows) != 22:
        errors.append(f"catalogue must contain 22 rows, found {len(rows)}")

    by_catalogue: dict[str, str] = {}
    for family, entry in events.items():
        if not isinstance(entry, dict):
            errors.append(f"events.{family}: must be an object")
            continue
        catalogue_event = entry.get("catalogue_event")
        if not isinstance(catalogue_event, str) or not catalogue_event:
            errors.append(f"events.{family}.catalogue_event is required")
            continue
        if catalogue_event in by_catalogue:
            errors.append(
                f"catalogue event {catalogue_event!r} is mapped twice: "
                f"{by_catalogue[catalogue_event]} and {family}"
            )
        by_catalogue[catalogue_event] = family

    for row in rows:
        catalogue_event = row["Event"]
        family = by_catalogue.get(catalogue_event)
        if family is None:
            errors.append(f"catalogue event is missing from the registry: {catalogue_event}")
            continue
        entry = events[family]
        if not isinstance(entry, dict):
            continue
        try:
            status, blockers = _catalogue_status(row["Status"])
            phase = int(row["Producer Phase"])
        except ValueError as exc:
            errors.append(f"{catalogue_event}: {exc}")
            continue
        producer = _catalogue_producer(row["Producer"])
        consumers = _catalogue_consumers(row["Consumers"])
        if entry.get("producer") != producer:
            errors.append(f"{family}: producer must be {producer}")
        entry_consumers = entry.get("consumers")
        if not isinstance(entry_consumers, list):
            entry_consumers = []
        if set(entry_consumers) != set(consumers):
            errors.append(f"{family}: consumers must be {sorted(consumers)}")
        if entry.get("ordering_key") != row["Ordering Key"]:
            errors.append(f"{family}: ordering_key must be {row['Ordering Key']}")
        if entry.get("phase") != phase:
            errors.append(f"{family}: phase must be {phase}")
        if entry.get("status") != status:
            errors.append(f"{family}: status must be {status}")
        entry_blockers = entry.get("blocking_decisions")
        if not isinstance(entry_blockers, list):
            entry_blockers = []
        if set(entry_blockers) != set(blockers):
            errors.append(f"{family}: blocking_decisions must be {blockers}")

    missing = sorted(set(by_catalogue) - {row["Event"] for row in rows})
    if missing:
        errors.append(f"catalogue events are missing from the CSV: {missing}")
    return errors


def validate_registry(
    registry: dict[str, Any],
    rows: list[dict[str, str]],
    catalogue_sha: str,
    decision_status: dict[str, str] | None = None,
) -> list[str]:
    errors: list[str] = []
    if registry.get("version") != "1.0":
        errors.append("version must be 1.0")

    catalogue = registry.get("catalogue")
    if not isinstance(catalogue, dict):
        errors.append("catalogue must be an object")
    else:
        _expect_string(errors, catalogue.get("source_doc"), "catalogue.source_doc")
        expected_source_csv = DEFAULT_CATALOGUE.relative_to(ROOT).as_posix()
        if catalogue.get("source_csv") != expected_source_csv:
            errors.append(
                f"catalogue.source_csv must be {expected_source_csv}"
            )
        if catalogue.get("source_sha256") != catalogue_sha:
            errors.append("catalogue.source_sha256 does not match the event CSV")
        if catalogue.get("row_count") != len(rows):
            errors.append(f"catalogue.row_count must be {len(rows)}")
        events = registry.get("events", {})
        if catalogue.get("family_count") != len(events):
            errors.append(f"catalogue.family_count must be {len(events)}")
        concrete = sum(
            len(entry.get("types", []))
            for entry in events.values()
            if isinstance(entry, dict)
        )
        if catalogue.get("concrete_type_count") != concrete:
            errors.append(f"catalogue.concrete_type_count must be {concrete}")
        if catalogue.get("envelope") != "CloudEvents 1.0":
            errors.append("catalogue.envelope must be CloudEvents 1.0")

    policy = registry.get("policy")
    if not isinstance(policy, dict):
        errors.append("policy must be an object")
    else:
        for field in (
            "compatibility",
            "breaking_change",
            "delivery",
            "ordering",
            "pii",
            "envelope_schema",
        ):
            _expect_string(errors, policy.get(field), f"policy.{field}")
        if policy.get("compatibility") not in {"backward", "backward-transitive"}:
            errors.append("policy.compatibility must be backward or backward-transitive")
        for field in ("inbox_retention_days", "replay_days"):
            value = policy.get(field)
            if not isinstance(value, int) or value <= 0:
                errors.append(f"policy.{field} must be a positive integer")
        if policy.get("envelope_schema") != "contracts/events/_envelope.schema.json":
            errors.append(
                "policy.envelope_schema must be contracts/events/_envelope.schema.json"
            )

    freeze_state = registry.get("freeze_state")
    if freeze_state not in TOP_FREEZE_STATES:
        errors.append(f"freeze_state must be one of {sorted(TOP_FREEZE_STATES)}")
    freeze_blockers = registry.get("blocking_decisions")
    if not isinstance(freeze_blockers, list):
        errors.append("blocking_decisions must be a list")
        freeze_blockers = []
    if freeze_state in {"blocked", "partial"} and not freeze_blockers:
        errors.append(f"blocking_decisions is required while freeze_state is {freeze_state}")
    if freeze_state in {"partial", "frozen"}:
        _expect_string(errors, registry.get("frozen_at"), "frozen_at")
        _expect_string(errors, registry.get("freeze_reference"), "freeze_reference")
        if not isinstance(registry.get("freeze_conditions"), list):
            errors.append("freeze_conditions must be a list")

    events = registry.get("events")
    if not isinstance(events, dict):
        return errors + ["events must be an object"]

    type_names: dict[str, str] = {}
    if len(events) != 22:
        errors.append(f"events must contain 22 families, found {len(events)}")

    for family, entry in events.items():
        if not isinstance(entry, dict):
            errors.append(f"events.{family}: must be an object")
            continue
        if not TYPE_PATTERN.match(family):
            errors.append(f"events.{family}: family name is not a dotted event type")
        _expect_string(errors, entry.get("catalogue_event"), f"events.{family}.catalogue_event")

        types = entry.get("types")
        if not isinstance(types, list) or not types:
            errors.append(f"events.{family}.types must be a non-empty list")
            types = []
        for event_type in types:
            if not isinstance(event_type, str) or not TYPE_PATTERN.match(event_type):
                errors.append(f"events.{family}.types has invalid type {event_type!r}")
                continue
            if event_type in type_names:
                errors.append(
                    f"event type {event_type} is registered twice: "
                    f"{type_names[event_type]} and {family}"
                )
            type_names[event_type] = family

        producer = entry.get("producer")
        if producer not in ALLOWED_PRODUCERS:
            errors.append(f"events.{family}.producer is not a known service")
        consumers = entry.get("consumers")
        if not isinstance(consumers, list) or not consumers:
            errors.append(f"events.{family}.consumers must be a non-empty list")
            consumers = []
        else:
            if len(consumers) != len(set(consumers)):
                errors.append(f"events.{family}.consumers has duplicates")
            unknown = sorted(set(consumers) - ALLOWED_CONSUMERS)
            if unknown:
                errors.append(f"events.{family}.consumers has unknown entries: {unknown}")
            if producer in consumers:
                errors.append(f"events.{family}: producer cannot consume its own event")

        ordering_key = entry.get("ordering_key")
        if not isinstance(ordering_key, str) or not ordering_key:
            errors.append(f"events.{family}.ordering_key is required")
        _expect_string(errors, entry.get("schema_file"), f"events.{family}.schema_file")
        schema_file = entry.get("schema_file")
        if isinstance(schema_file, str):
            if not schema_file.startswith("contracts/events/") or not schema_file.endswith(
                ".schema.json"
            ):
                errors.append(f"events.{family}.schema_file must be under contracts/events/")
            if ".." in schema_file:
                errors.append(f"events.{family}.schema_file cannot contain ..")
        version = entry.get("schema_version")
        if not isinstance(version, str) or not SEMVER_PATTERN.match(version):
            errors.append(f"events.{family}.schema_version must be semver")

        phase = entry.get("phase")
        if not isinstance(phase, int) or not 1 <= phase <= 5:
            errors.append(f"events.{family}.phase must be 1-5")
        status = entry.get("status")
        if status not in STATUSES:
            errors.append(f"events.{family}.status must be one of {sorted(STATUSES)}")
        blockers = entry.get("blocking_decisions")
        if not isinstance(blockers, list):
            errors.append(f"events.{family}.blocking_decisions must be a list")
            blockers = []
        if status == "blocked" and not blockers:
            errors.append(f"events.{family}.blocking_decisions is required while blocked")
        if status == "draft" and blockers:
            errors.append(f"events.{family}.blocking_decisions must be empty while draft")

        event_freeze = entry.get("freeze_state")
        if event_freeze not in EVENT_FREEZE_STATES:
            errors.append(
                f"events.{family}.freeze_state must be one of {sorted(EVENT_FREEZE_STATES)}"
            )
        elif event_freeze == "frozen":
            _expect_string(errors, entry.get("frozen_at"), f"events.{family}.frozen_at")
            _expect_string(
                errors,
                entry.get("freeze_reference"),
                f"events.{family}.freeze_reference",
            )
            if not isinstance(entry.get("freeze_conditions"), list):
                errors.append(f"events.{family}.freeze_conditions must be a list")
            signed = entry.get("signed_decisions")
            if not isinstance(signed, list):
                errors.append(f"events.{family}.signed_decisions must be a list")
                signed = []
            missing = sorted(set(blockers) - set(signed))
            if missing:
                errors.append(
                    f"events.{family}: frozen event is missing signed decisions {missing}"
                )
            if decision_status is not None:
                for blocker in blockers:
                    if decision_status.get(blocker) != "signed":
                        errors.append(
                            f"events.{family}: blocker {blocker} is not signed in the decision log"
                        )
        elif event_freeze == "blocked" and not blockers:
            errors.append(
                f"events.{family}.blocking_decisions is required while event freeze_state is blocked"
            )

        data = entry.get("data")
        if not isinstance(data, dict):
            errors.append(f"events.{family}.data must be an object")
            continue
        required = data.get("required")
        properties = data.get("properties")
        if not isinstance(required, list) or not required:
            errors.append(f"events.{family}.data.required must be a non-empty list")
            required = []
        if not isinstance(properties, dict) or not properties:
            errors.append(f"events.{family}.data.properties must be a non-empty object")
            properties = {}
        missing_props = sorted(set(required) - set(properties))
        if missing_props:
            errors.append(f"events.{family}.data.required has no property: {missing_props}")
        if isinstance(ordering_key, str) and ordering_key:
            if ordering_key not in properties:
                errors.append(
                    f"events.{family}: ordering_key {ordering_key!r} is not a data property"
                )
            if ordering_key not in required:
                errors.append(
                    f"events.{family}: ordering_key {ordering_key!r} must be required"
                )
        _scan_pii(properties, f"events.{family}.data", errors)

    frozen_count = sum(
        1
        for entry in events.values()
        if isinstance(entry, dict) and entry.get("freeze_state") == "frozen"
    )
    if isinstance(catalogue, dict):
        if catalogue.get("frozen_family_count") != frozen_count:
            errors.append(f"catalogue.frozen_family_count must be {frozen_count}")
        if catalogue.get("blocked_family_count") != len(events) - frozen_count:
            errors.append(
                f"catalogue.blocked_family_count must be {len(events) - frozen_count}"
            )
    return errors


def validate_catalogue_hash(
    registry: dict[str, Any],
    catalogue_sha: str,
) -> list[str]:
    catalogue = registry.get("catalogue", {})
    if not isinstance(catalogue, dict):
        return ["catalogue must be an object"]
    if catalogue.get("source_sha256") != catalogue_sha:
        return ["catalogue.source_sha256 does not match the event CSV"]
    return []


def _data_schema(entry: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "object",
        "required": list(entry["data"]["required"]),
        "properties": entry["data"]["properties"],
        "additionalProperties": False,
    }


def _type_schema(entry: dict[str, Any]) -> dict[str, Any]:
    types = entry["types"]
    return {"const": types[0]} if len(types) == 1 else {"enum": list(types)}


def _envelope_properties() -> dict[str, Any]:
    return {
        "specversion": {"const": "1.0"},
        "id": {"type": "string", "minLength": 1},
        "source": {"type": "string", "minLength": 1},
        "type": {"type": "string", "pattern": TYPE_PATTERN.pattern},
        "time": {"type": "string", "format": "date-time"},
        "datacontenttype": {"const": "application/json"},
        "dataschema": {"type": "string", "minLength": 1},
        "subject": {"type": "string", "minLength": 1},
        "traceparent": {
            "type": "string",
            "pattern": "^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$",
        },
    }


def render_envelope_schema(registry: dict[str, Any]) -> dict[str, Any]:
    dialect = registry["policy"].get(
        "schema_dialect", "https://json-schema.org/draft/2020-12/schema"
    )
    properties = _envelope_properties()
    properties["data"] = {"type": "object"}
    return {
        "$schema": dialect,
        "$id": "https://contracts.anita.local/events/_envelope.schema.json",
        "title": "Anita CloudEvents envelope",
        "description": "CloudEvents 1.0 envelope shared by all Anita event contracts.",
        "type": "object",
        "required": list(CLOUDEVENTS_REQUIRED),
        "properties": properties,
        "additionalProperties": False,
    }


def render_event_schema(
    registry: dict[str, Any],
    family: str,
    entry: dict[str, Any],
) -> dict[str, Any]:
    dialect = registry["policy"].get(
        "schema_dialect", "https://json-schema.org/draft/2020-12/schema"
    )
    properties = _envelope_properties()
    properties["type"] = _type_schema(entry)
    properties["data"] = _data_schema(entry)
    return {
        "$schema": dialect,
        "$id": f"https://contracts.anita.local/events/{family}.schema.json",
        "title": family,
        "description": entry.get("description", f"{family} event contract."),
        "type": "object",
        "required": list(CLOUDEVENTS_REQUIRED),
        "properties": properties,
        "additionalProperties": False,
        "x-anita-event-family": family,
        "x-anita-event-types": list(entry["types"]),
        "x-anita-producer": entry["producer"],
        "x-anita-consumers": list(entry["consumers"]),
        "x-anita-phase": entry["phase"],
        "x-anita-status": entry["status"],
        "x-anita-schema-version": entry["schema_version"],
        "x-anita-freeze-state": entry.get("freeze_state"),
        "x-anita-signed-decisions": entry.get("signed_decisions", []),
        "x-anita-frozen-at": entry.get("frozen_at"),
        "x-anita-freeze-reference": entry.get("freeze_reference"),
        "x-anita-freeze-conditions": entry.get("freeze_conditions", []),
    }


def render_all(registry: dict[str, Any]) -> dict[str, str]:
    rendered: dict[str, str] = {
        "contracts/events/_envelope.schema.json": _dump(render_envelope_schema(registry))
    }
    for family, entry in registry.get("events", {}).items():
        relative = entry.get("schema_file")
        if not relative:
            raise ValueError(f"{family}: schema_file is missing")
        rendered[relative] = _dump(render_event_schema(registry, family, entry))
    return rendered


def _dump(value: dict[str, Any]) -> str:
    return json.dumps(value, indent=2, sort_keys=True) + "\n"


def validate_schema_files(
    registry: dict[str, Any],
    root: Path,
) -> list[str]:
    errors: list[str] = []
    dialect = registry["policy"].get(
        "schema_dialect", "https://json-schema.org/draft/2020-12/schema"
    )
    envelope_path = root / "contracts" / "events" / "_envelope.schema.json"
    if not envelope_path.is_file():
        errors.append("envelope schema is missing: contracts/events/_envelope.schema.json")
    else:
        try:
            envelope = json.loads(envelope_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"envelope schema is not valid JSON: {exc}")
        else:
            expected = render_envelope_schema(registry)
            if envelope != expected:
                errors.append("envelope schema is stale")
            if envelope.get("$schema") != dialect:
                errors.append("envelope schema $schema is not the configured dialect")

    referenced: set[str] = {"contracts/events/_envelope.schema.json"}
    for family, entry in registry.get("events", {}).items():
        if not isinstance(entry, dict):
            continue
        relative = entry.get("schema_file")
        if not isinstance(relative, str):
            continue
        referenced.add(relative)
        path = root / relative
        if not path.is_file():
            errors.append(f"{family}: schema file is missing: {relative}")
            continue
        try:
            spec = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"{family}: schema file is not valid JSON: {exc}")
            continue
        if spec.get("$schema") != dialect:
            errors.append(f"{family}: schema $schema is not the configured dialect")
        if spec.get("title") != family:
            errors.append(f"{family}: schema title must be {family}")
        if spec.get("x-anita-event-family") != family:
            errors.append(f"{family}: x-anita-event-family is out of date")
        if spec.get("x-anita-event-types") != entry.get("types"):
            errors.append(f"{family}: x-anita-event-types is out of date")
        if spec.get("x-anita-producer") != entry.get("producer"):
            errors.append(f"{family}: x-anita-producer is out of date")
        if spec.get("x-anita-consumers") != entry.get("consumers"):
            errors.append(f"{family}: x-anita-consumers is out of date")
        if spec.get("x-anita-phase") != entry.get("phase"):
            errors.append(f"{family}: x-anita-phase is out of date")
        if spec.get("x-anita-status") != entry.get("status"):
            errors.append(f"{family}: x-anita-status is out of date")
        if spec.get("x-anita-schema-version") != entry.get("schema_version"):
            errors.append(f"{family}: x-anita-schema-version is out of date")
        if spec.get("x-anita-freeze-state") != entry.get("freeze_state"):
            errors.append(f"{family}: x-anita-freeze-state is out of date")
        if spec.get("x-anita-signed-decisions") != entry.get("signed_decisions", []):
            errors.append(f"{family}: x-anita-signed-decisions is out of date")
        if spec.get("x-anita-frozen-at") != entry.get("frozen_at"):
            errors.append(f"{family}: x-anita-frozen-at is out of date")
        if spec.get("x-anita-freeze-reference") != entry.get("freeze_reference"):
            errors.append(f"{family}: x-anita-freeze-reference is out of date")
        if spec.get("x-anita-freeze-conditions") != entry.get("freeze_conditions", []):
            errors.append(f"{family}: x-anita-freeze-conditions is out of date")
        properties = spec.get("properties", {})
        if properties.get("type") != _type_schema(entry):
            errors.append(f"{family}: envelope type constraint is out of date")
        if properties.get("data") != _data_schema(entry):
            errors.append(f"{family}: data schema is out of date")
        if set(spec.get("required", [])) != set(CLOUDEVENTS_REQUIRED):
            errors.append(f"{family}: envelope required attributes are out of date")
        if spec.get("additionalProperties") is not False:
            errors.append(f"{family}: envelope additionalProperties must be false")

    schema_dir = root / "contracts" / "events"
    if schema_dir.is_dir():
        existing = {
            path.relative_to(root).as_posix()
            for path in schema_dir.glob("*.schema.json")
            if path.is_file()
        }
        orphaned = sorted(existing - referenced)
        if orphaned:
            errors.append(f"event schema directory has unreferenced files: {orphaned}")
    return errors


def validate(
    registry: dict[str, Any],
    rows: list[dict[str, str]],
    catalogue_sha: str,
    root: Path = ROOT,
    *,
    decision_status: dict[str, str] | None = None,
) -> list[str]:
    errors = validate_registry(
        registry,
        rows,
        catalogue_sha,
        decision_status=decision_status,
    )
    errors.extend(validate_catalogue(registry, rows))
    errors.extend(validate_schema_files(registry, root))
    return errors
