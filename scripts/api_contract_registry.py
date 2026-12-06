"""Shared model for the P0-02 API contract registry.

The registry partitions the committed backend OpenAPI snapshot into the
twelve service contracts from Doc 17. It does not invent endpoints: every
operation in a service contract must exist in ``docs/openapi.json``.

Platform endpoints (health/readiness/config) and explicitly deprecated
prototype endpoints are recorded outside the service contracts so the
partition still covers every snapshot operation exactly once.
"""

from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REGISTRY = ROOT / "architecture" / "api_contract_registry.json"
DEFAULT_SNAPSHOT = ROOT / "docs" / "openapi.json"
DEFAULT_CONTRACT_DIR = ROOT / "contracts" / "openapi"

HTTP_METHODS = {"get", "put", "post", "delete", "options", "head", "patch", "trace"}
METHOD_ORDER = ["get", "post", "put", "patch", "delete", "options", "head", "trace"]

# Service -> (phase, extraction class). Nine first-cut deployables and three
# later deployables, per Doc 17.
EXPECTED_SERVICES: dict[str, tuple[int, str]] = {
    "IAM": (1, "first-cut"),
    "DOC": (1, "first-cut"),
    "NTF": (1, "first-cut"),
    "AUD": (1, "first-cut"),
    "GW": (0, "first-cut"),
    "SUB": (2, "later"),
    "MST": (2, "first-cut"),
    "TKT": (3, "first-cut"),
    "INV": (3, "first-cut"),
    "COM": (4, "later"),
    "CMP": (4, "first-cut"),
    "RPT": (5, "later"),
}

EXPECTED_PLATFORM = {"GET /health", "GET /ready", "GET /v1/config"}

# The legacy prototype visits/extract endpoints are not part of the service
# boundary. They stay in the snapshot until the Android client migrates.
EXPECTED_LEGACY = {
    "POST /v1/extract": "POST /v1/submissions/{submission_id}/extract",
    "POST /v1/visits": None,
    "GET /v1/visits": None,
    "DELETE /v1/visits/{visit_id}": None,
}

ALLOWED_CONSUMERS = {"Android", "Dashboard", "Website", "Services", "All producers"}
FREEZE_STATES = {"blocked", "frozen"}
CONTRACT_STATES = {"baseline", "frozen"}


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def parse_operation(value: str) -> tuple[str, str]:
    """Return (method, path) for a ``"METHOD /path"`` label."""
    if not isinstance(value, str) or " " not in value:
        raise ValueError(f"invalid operation label: {value!r}")
    method, path = value.split(" ", 1)
    method = method.strip().upper()
    path = path.strip()
    if method not in {item.upper() for item in HTTP_METHODS}:
        raise ValueError(f"invalid HTTP method in operation label: {value!r}")
    if not path.startswith("/") or " " in path:
        raise ValueError(f"invalid path in operation label: {value!r}")
    return method, path


def snapshot_operations(snapshot: dict[str, Any]) -> set[str]:
    operations: set[str] = set()
    for path, item in snapshot.get("paths", {}).items():
        if not isinstance(item, dict):
            continue
        for method in item:
            if method.lower() in HTTP_METHODS:
                operations.add(f"{method.upper()} {path}")
    return operations


def _operations_for(spec: dict[str, Any]) -> set[str]:
    operations: set[str] = set()
    for path, item in spec.get("paths", {}).items():
        if not isinstance(item, dict):
            continue
        for method in item:
            if method.lower() in HTTP_METHODS:
                operations.add(f"{method.upper()} {path}")
    return operations


def collect_refs(node: Any, refs: set[str]) -> None:
    if isinstance(node, dict):
        ref = node.get("$ref")
        if isinstance(ref, str) and ref.startswith("#/components/schemas/"):
            refs.add(ref.rsplit("/", 1)[-1])
        for value in node.values():
            collect_refs(value, refs)
    elif isinstance(node, list):
        for value in node:
            collect_refs(value, refs)


def render_service_spec(
    registry: dict[str, Any],
    service_id: str,
    snapshot: dict[str, Any],
) -> dict[str, Any]:
    """Build one self-contained OpenAPI document from the snapshot subset."""
    service = registry["services"][service_id]
    selected_paths: dict[str, dict[str, Any]] = {}
    for label in service.get("implemented_operations", []):
        method, path = parse_operation(label)
        selected_paths.setdefault(path, {})[method.lower()] = copy.deepcopy(
            snapshot["paths"][path][method.lower()]
        )

    paths: dict[str, dict[str, Any]] = {}
    for path in sorted(selected_paths):
        methods = sorted(
            selected_paths[path],
            key=lambda item: METHOD_ORDER.index(item) if item in METHOD_ORDER else len(METHOD_ORDER),
        )
        paths[path] = {method: selected_paths[path][method] for method in methods}

    refs: set[str] = set()
    collect_refs(paths, refs)
    available = snapshot.get("components", {}).get("schemas", {})
    schemas: dict[str, Any] = {}
    while refs:
        name = refs.pop()
        if name in schemas:
            continue
        if name not in available:
            raise ValueError(f"{service_id}: component {name!r} is missing from the snapshot")
        schemas[name] = copy.deepcopy(available[name])
        collect_refs(schemas[name], refs)

    info: dict[str, Any] = {
        "title": f"Anita {service_id} API",
        "version": service["contract_version"],
        "description": service.get(
            "description", f"{service.get('name', service_id)} service contract."
        ),
        "x-anita-service": service_id,
        "x-anita-phase": service["phase"],
        "x-anita-extraction": service["extraction"],
        "x-anita-owner": service["owner"],
        "x-anita-consumers": service["consumers"],
        "x-anita-contract-state": service["contract_state"],
        "x-anita-freeze-state": service["freeze_state"],
        "x-anita-freeze-blockers": service["blocking_decisions"],
        "x-anita-signed-decisions": service.get("signed_decisions", []),
        "x-anita-frozen-at": service.get("frozen_at"),
        "x-anita-freeze-reference": service.get("freeze_reference"),
        "x-anita-freeze-conditions": service.get("freeze_conditions", []),
        "x-anita-planned-surface": service["planned_surface"],
        "x-anita-source-sha256": registry["source"]["sha256"],
    }

    spec: dict[str, Any] = {
        "openapi": snapshot["openapi"],
        "info": info,
        "paths": paths,
    }
    components: dict[str, Any] = {}
    if schemas:
        components["schemas"] = {name: schemas[name] for name in sorted(schemas)}
    security_schemes = snapshot.get("components", {}).get("securitySchemes")
    if security_schemes:
        components["securitySchemes"] = copy.deepcopy(security_schemes)
    if components:
        spec["components"] = components
    if snapshot.get("security"):
        spec["security"] = copy.deepcopy(snapshot["security"])
    if snapshot.get("x-anita-security-notes"):
        spec["x-anita-security-notes"] = copy.deepcopy(snapshot["x-anita-security-notes"])
    return spec


def render_yaml(spec: dict[str, Any]) -> str:
    return yaml.safe_dump(
        spec,
        sort_keys=False,
        allow_unicode=True,
        default_flow_style=False,
        width=4096,
    )


def render_all(
    registry: dict[str, Any],
    snapshot: dict[str, Any],
) -> dict[str, str]:
    """Return ``{registry contract_file: rendered YAML}`` for every service."""
    rendered: dict[str, str] = {}
    for service_id, service in registry.get("services", {}).items():
        relative = service.get("contract_file")
        if not relative:
            raise ValueError(f"{service_id}: contract_file is missing")
        rendered[relative] = render_yaml(render_service_spec(registry, service_id, snapshot))
    return rendered


def _expect_string(errors: list[str], value: Any, label: str) -> None:
    if not isinstance(value, str) or not value.strip():
        errors.append(f"{label} is required")


def _validate_service(
    errors: list[str],
    service_id: str,
    service: Any,
    snapshot_ops: set[str],
    decision_status: dict[str, str] | None = None,
) -> None:
    if not isinstance(service, dict):
        errors.append(f"services.{service_id}: must be an object")
        return

    phase, extraction = EXPECTED_SERVICES[service_id]
    if service.get("phase") != phase:
        errors.append(f"services.{service_id}.phase must be {phase}")
    if service.get("extraction") != extraction:
        errors.append(f"services.{service_id}.extraction must be {extraction}")

    _expect_string(errors, service.get("name"), f"services.{service_id}.name")
    _expect_string(errors, service.get("owner"), f"services.{service_id}.owner")
    _expect_string(errors, service.get("contract_version"), f"services.{service_id}.contract_version")

    contract_file = service.get("contract_file")
    if not isinstance(contract_file, str) or not contract_file.startswith("contracts/openapi/"):
        errors.append(f"services.{service_id}.contract_file must be under contracts/openapi/")
    elif not contract_file.endswith(".yaml") or ".." in contract_file:
        errors.append(f"services.{service_id}.contract_file must be a .yaml file")

    consumers = service.get("consumers")
    if not isinstance(consumers, list) or not consumers:
        errors.append(f"services.{service_id}.consumers must be a non-empty list")
    else:
        unknown = sorted(set(consumers) - ALLOWED_CONSUMERS)
        if unknown:
            errors.append(f"services.{service_id}.consumers has unknown entries: {unknown}")

    contract_state = service.get("contract_state")
    if contract_state not in CONTRACT_STATES:
        errors.append(f"services.{service_id}.contract_state must be one of {sorted(CONTRACT_STATES)}")

    freeze_state = service.get("freeze_state")
    if freeze_state not in FREEZE_STATES:
        errors.append(f"services.{service_id}.freeze_state must be one of {sorted(FREEZE_STATES)}")

    blockers = service.get("blocking_decisions")
    if not isinstance(blockers, list):
        errors.append(f"services.{service_id}.blocking_decisions must be a list")
        blockers = []
    if freeze_state == "blocked" and not blockers:
        errors.append(f"services.{service_id}.blocking_decisions is required while blocked")
    if freeze_state == "frozen":
        signed = service.get("signed_decisions")
        if not isinstance(signed, list) or not signed:
            errors.append(f"services.{service_id}.signed_decisions is required when frozen")
        else:
            missing = sorted(set(blockers) - set(signed))
            if missing:
                errors.append(
                    f"services.{service_id}: frozen contract is missing signed decisions {missing}"
                )
        _expect_string(errors, service.get("frozen_at"), f"services.{service_id}.frozen_at")
        _expect_string(
            errors,
            service.get("freeze_reference"),
            f"services.{service_id}.freeze_reference",
        )
        conditions = service.get("freeze_conditions")
        if not isinstance(conditions, list):
            errors.append(f"services.{service_id}.freeze_conditions must be a list")
        if decision_status is not None:
            for blocker in blockers:
                if decision_status.get(blocker) != "signed":
                    errors.append(
                        f"services.{service_id}: blocker {blocker} is not signed in the decision log"
                    )
        if contract_state != "frozen":
            errors.append(f"services.{service_id}.contract_state must be frozen when freeze_state is frozen")

    planned = service.get("planned_surface")
    if not isinstance(planned, list):
        errors.append(f"services.{service_id}.planned_surface must be a list")

    operations = service.get("implemented_operations")
    if not isinstance(operations, list):
        errors.append(f"services.{service_id}.implemented_operations must be a list")
        return
    if len(operations) != len(set(operations)):
        errors.append(f"services.{service_id}.implemented_operations has duplicates")
    for label in operations:
        try:
            parse_operation(label)
        except ValueError as exc:
            errors.append(f"services.{service_id}: {exc}")
            continue
        if label not in snapshot_ops:
            errors.append(f"services.{service_id}: {label} is not in the OpenAPI snapshot")


def validate_metadata(
    registry: dict[str, Any],
    snapshot: dict[str, Any],
    *,
    snapshot_sha: str | None = None,
    decision_status: dict[str, str] | None = None,
) -> list[str]:
    """Validate registry structure, freeze state and operation partition."""
    errors: list[str] = []

    if registry.get("version") != "1.0":
        errors.append("version must be 1.0")

    source = registry.get("source")
    if not isinstance(source, dict):
        errors.append("source must be an object")
    else:
        if source.get("snapshot") != "docs/openapi.json":
            errors.append("source.snapshot must be docs/openapi.json")
        if snapshot_sha is not None and source.get("sha256") != snapshot_sha:
            errors.append("source.sha256 does not match docs/openapi.json")
        if source.get("openapi") != snapshot.get("openapi"):
            errors.append("source.openapi must match the snapshot")
        operations = snapshot_operations(snapshot)
        if source.get("operation_count") != len(operations):
            errors.append(f"source.operation_count must be {len(operations)}")
        if source.get("path_count") != len(snapshot.get("paths", {})):
            errors.append(f"source.path_count must be {len(snapshot.get('paths', {}))}")
        _expect_string(errors, source.get("baseline_date"), "source.baseline_date")

    policy = registry.get("policy")
    if not isinstance(policy, dict):
        errors.append("policy must be an object")
    else:
        for field in ("versioning", "breaking_change_policy", "freeze_gate", "freeze_owner"):
            _expect_string(errors, policy.get(field), f"policy.{field}")
        if not isinstance(policy.get("consumer_manifests"), list) or not policy.get(
            "consumer_manifests"
        ):
            errors.append("policy.consumer_manifests must be a non-empty list")

    services = registry.get("services")
    if not isinstance(services, dict):
        return errors + ["services must be an object"]
    expected = set(EXPECTED_SERVICES)
    if set(services) != expected:
        missing = sorted(expected - set(services))
        extra = sorted(set(services) - expected)
        if missing:
            errors.append(f"services is missing: {missing}")
        if extra:
            errors.append(f"services has unknown entries: {extra}")

    first_cut = [sid for sid in services if services[sid].get("extraction") == "first-cut"]
    later = [sid for sid in services if services[sid].get("extraction") == "later"]
    if len(first_cut) != 9:
        errors.append(f"services must contain 9 first-cut deployables, found {len(first_cut)}")
    if len(later) != 3:
        errors.append(f"services must contain 3 later deployables, found {len(later)}")

    snapshot_ops = snapshot_operations(snapshot)
    for service_id in sorted(services):
        if service_id in EXPECTED_SERVICES:
            _validate_service(
                errors,
                service_id,
                services[service_id],
                snapshot_ops,
                decision_status,
            )

    assigned: dict[str, str] = {}
    for service_id, service in services.items():
        if not isinstance(service, dict):
            continue
        for label in service.get("implemented_operations", []):
            if label in assigned:
                errors.append(f"{label} is assigned more than once: {assigned[label]} and {service_id}")
            else:
                assigned[label] = service_id

    platform = registry.get("platform_operations")
    if not isinstance(platform, list):
        errors.append("platform_operations must be a list")
        platform = []
    platform_set = set(platform)
    if platform_set != EXPECTED_PLATFORM:
        errors.append(f"platform_operations must be {sorted(EXPECTED_PLATFORM)}")
    for label in platform:
        if label in assigned or label in EXPECTED_LEGACY:
            errors.append(f"{label} cannot be both platform and service/legacy")
        assigned.setdefault(label, "platform")

    legacy = registry.get("legacy_operations")
    if not isinstance(legacy, list):
        errors.append("legacy_operations must be a list")
        legacy = []
    legacy_ops: set[str] = set()
    for item in legacy:
        if not isinstance(item, dict):
            errors.append("legacy_operations entries must be objects")
            continue
        label = item.get("operation")
        if label not in EXPECTED_LEGACY:
            errors.append(f"unexpected legacy operation: {label!r}")
            continue
        if label in legacy_ops:
            errors.append(f"legacy operation is duplicated: {label}")
        legacy_ops.add(label)
        if item.get("status") != "deprecated":
            errors.append(f"legacy operation {label} must have status deprecated")
        expected_successor = EXPECTED_LEGACY[label]
        successor = item.get("successor")
        if expected_successor is not None and successor != expected_successor:
            errors.append(f"legacy operation {label} must point to {expected_successor}")
        if expected_successor is None and successor is not None:
            errors.append(f"legacy operation {label} has no service successor")
        if successor is not None:
            if successor not in snapshot_ops:
                errors.append(f"legacy operation {label} successor is not in the snapshot")
            if successor in legacy_ops or successor in EXPECTED_LEGACY:
                errors.append(f"legacy operation {label} successor must be a live operation")
        if label in assigned:
            errors.append(f"{label} cannot be both legacy and service/platform")
        assigned[label] = "legacy"

    if legacy_ops != set(EXPECTED_LEGACY):
        missing = sorted(set(EXPECTED_LEGACY) - legacy_ops)
        extra = sorted(legacy_ops - set(EXPECTED_LEGACY))
        if missing:
            errors.append(f"legacy_operations is missing: {missing}")
        if extra:
            errors.append(f"legacy_operations has unexpected entries: {extra}")

    unassigned = sorted(snapshot_ops - set(assigned))
    unknown = sorted(set(assigned) - snapshot_ops)
    if unassigned:
        errors.append(f"operations are not assigned to any contract: {unassigned}")
    if unknown:
        errors.append(f"contracts reference unknown operations: {unknown}")

    return errors


def validate_contract_document(
    service_id: str,
    service: dict[str, Any],
    spec: dict[str, Any],
    source_sha: str,
) -> list[str]:
    """Validate one generated contract document against its registry entry."""
    errors: list[str] = []
    info = spec.get("info")
    if not isinstance(info, dict):
        return [f"{service_id}: contract document has no info object"]

    if info.get("x-anita-service") != service_id:
        errors.append(f"{service_id}: info.x-anita-service must be {service_id}")
    if info.get("version") != service.get("contract_version"):
        errors.append(f"{service_id}: info.version must be {service.get('contract_version')}")
    if info.get("x-anita-contract-state") != service.get("contract_state"):
        errors.append(f"{service_id}: info.x-anita-contract-state is out of date")
    if info.get("x-anita-freeze-state") != service.get("freeze_state"):
        errors.append(f"{service_id}: info.x-anita-freeze-state is out of date")
    if info.get("x-anita-freeze-blockers") != service.get("blocking_decisions"):
        errors.append(f"{service_id}: info.x-anita-freeze-blockers is out of date")
    if info.get("x-anita-signed-decisions") != service.get("signed_decisions", []):
        errors.append(f"{service_id}: info.x-anita-signed-decisions is out of date")
    if info.get("x-anita-frozen-at") != service.get("frozen_at"):
        errors.append(f"{service_id}: info.x-anita-frozen-at is out of date")
    if info.get("x-anita-freeze-reference") != service.get("freeze_reference"):
        errors.append(f"{service_id}: info.x-anita-freeze-reference is out of date")
    if info.get("x-anita-freeze-conditions") != service.get("freeze_conditions", []):
        errors.append(f"{service_id}: info.x-anita-freeze-conditions is out of date")
    if info.get("x-anita-planned-surface") != service.get("planned_surface"):
        errors.append(f"{service_id}: info.x-anita-planned-surface is out of date")
    if info.get("x-anita-consumers") != service.get("consumers"):
        errors.append(f"{service_id}: info.x-anita-consumers is out of date")
    if info.get("x-anita-source-sha256") != source_sha:
        errors.append(f"{service_id}: info.x-anita-source-sha256 is out of date")

    if not spec.get("components", {}).get("securitySchemes"):
        errors.append(f"{service_id}: contract is missing components.securitySchemes")
    if not spec.get("security"):
        errors.append(f"{service_id}: contract is missing global security")

    expected = set(service.get("implemented_operations", []))
    actual = _operations_for(spec)
    missing = sorted(expected - actual)
    extra = sorted(actual - expected)
    if missing:
        errors.append(f"{service_id}: contract is missing operations {missing}")
    if extra:
        errors.append(f"{service_id}: contract has unexpected operations {extra}")

    return errors


def validate_contract_files(
    registry: dict[str, Any],
    snapshot: dict[str, Any],
    root: Path,
) -> list[str]:
    errors: list[str] = []
    source_sha = registry.get("source", {}).get("sha256", "")
    referenced: set[str] = set()
    for service_id, service in registry.get("services", {}).items():
        relative = service.get("contract_file")
        if not isinstance(relative, str):
            continue
        referenced.add(relative)
        path = root / relative
        if not path.is_file():
            errors.append(f"{service_id}: contract file is missing: {relative}")
            continue
        try:
            spec = yaml.safe_load(path.read_text(encoding="utf-8"))
        except yaml.YAMLError as exc:
            errors.append(f"{service_id}: contract file is not valid YAML: {exc}")
            continue
        if not isinstance(spec, dict):
            errors.append(f"{service_id}: contract file must contain a YAML object")
            continue
        errors.extend(validate_contract_document(service_id, service, spec, source_sha))
        if spec.get("openapi") != snapshot.get("openapi"):
            errors.append(f"{service_id}: contract openapi version must match the snapshot")

    contract_dir = root / "contracts" / "openapi"
    if contract_dir.is_dir():
        existing = {
            path.relative_to(root).as_posix()
            for path in contract_dir.glob("*.yaml")
            if path.is_file()
        }
        orphaned = sorted(existing - referenced)
        if orphaned:
            errors.append(f"contract directory has unreferenced files: {orphaned}")
    return errors


def validate(
    registry: dict[str, Any],
    snapshot: dict[str, Any],
    root: Path = ROOT,
    *,
    snapshot_sha: str | None = None,
    decision_status: dict[str, str] | None = None,
) -> list[str]:
    errors = validate_metadata(
        registry,
        snapshot,
        snapshot_sha=snapshot_sha,
        decision_status=decision_status,
    )
    errors.extend(validate_contract_files(registry, snapshot, root))
    return errors
