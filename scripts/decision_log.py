"""Shared model for the P0-01 production and business decision log.

The log tracks the 14 production ADRs (PD-01–PD-14 / ADR-001–ADR-014) and the
8 business decisions (D-01–D-08). It does not grant a signature: an entry is
only signed when a named owner, date and signed-record reference are present.

P0-01 is complete when all 14 production ADRs are dispositioned (signed,
rejected, deferred or superseded). Gate 0 additionally needs D-01, D-02, D-04
and D-07 signed.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_LOG = ROOT / "architecture" / "decision_log.json"
DEFAULT_API_REGISTRY = ROOT / "architecture" / "api_contract_registry.json"
DEFAULT_EVENT_REGISTRY = ROOT / "architecture" / "event_contract_registry.json"

EXPECTED_PDS = {
    f"PD-{number:02d}": f"ADR-{number:03d}" for number in range(1, 15)
}
EXPECTED_DS = [f"D-{number:02d}" for number in range(1, 9)]
CRITICAL_DS = {"D-01", "D-02", "D-04", "D-07"}

STATUSES = {"proposed", "signed", "deferred", "superseded"}
SIGNED_OUTCOMES = {"accept", "reject", "condition"}


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _expect_string(errors: list[str], value: Any, label: str) -> None:
    if not isinstance(value, str) or not value.strip():
        errors.append(f"{label} is required")


def _expect_list(errors: list[str], value: Any, label: str) -> list[Any]:
    if not isinstance(value, list):
        errors.append(f"{label} must be a list")
        return []
    return value


def _signed_fields(entry: dict[str, Any], errors: list[str], label: str) -> None:
    _expect_string(errors, entry.get("decision"), f"{label}.decision")
    _expect_string(errors, entry.get("decided_by"), f"{label}.decided_by")
    _expect_string(errors, entry.get("decision_date"), f"{label}.decision_date")
    _expect_string(errors, entry.get("signature_ref"), f"{label}.signature_ref")


def _validate_state(
    entry: dict[str, Any],
    errors: list[str],
    label: str,
) -> None:
    status = entry.get("status")
    if status not in STATUSES:
        errors.append(f"{label}.status must be one of {sorted(STATUSES)}")
        return

    if status == "proposed":
        for field in ("decision", "decided_by", "decision_date", "signature_ref", "outcome"):
            if entry.get(field) is not None:
                errors.append(f"{label}.{field} must be null while proposed")
        if entry.get("decision_conditions"):
            errors.append(f"{label}.decision_conditions must be empty while proposed")
        if entry.get("deferred_until") is not None:
            errors.append(f"{label}.deferred_until must be null while proposed")
        return

    if status == "signed":
        _signed_fields(entry, errors, label)
        outcome = entry.get("outcome")
        if outcome not in SIGNED_OUTCOMES:
            errors.append(f"{label}.outcome must be one of {sorted(SIGNED_OUTCOMES)}")
        conditions = _expect_list(errors, entry.get("decision_conditions"), f"{label}.decision_conditions")
        if outcome == "condition" and not conditions:
            errors.append(f"{label}.decision_conditions is required for a conditional outcome")
        if entry.get("deferred_until") is not None:
            errors.append(f"{label}.deferred_until must be null for a signed decision")
        return

    if status == "deferred":
        _signed_fields(entry, errors, label)
        if entry.get("outcome") != "defer":
            errors.append(f"{label}.outcome must be defer for a deferred decision")
        _expect_string(errors, entry.get("deferred_until"), f"{label}.deferred_until")
        return

    if status == "superseded":
        _expect_string(errors, entry.get("superseded_by"), f"{label}.superseded_by")


def _validate_refs(
    entry: dict[str, Any],
    errors: list[str],
    label: str,
    services: set[str],
    event_names: set[str],
) -> None:
    affected_services = _expect_list(
        errors, entry.get("affected_services"), f"{label}.affected_services"
    )
    unknown_services = sorted(set(affected_services) - services)
    if unknown_services:
        errors.append(f"{label}.affected_services has unknown entries: {unknown_services}")

    affected_events = _expect_list(
        errors, entry.get("affected_events"), f"{label}.affected_events"
    )
    unknown_events = sorted(set(affected_events) - event_names)
    if unknown_events:
        errors.append(f"{label}.affected_events has unknown entries: {unknown_events}")


def status_map(log: dict[str, Any]) -> dict[str, str]:
    """Map PD IDs, ADR IDs and business decision IDs to their current state."""
    result: dict[str, str] = {}
    for entry in log.get("production_decisions", []):
        if not isinstance(entry, dict):
            continue
        for key in (entry.get("id"), entry.get("adr")):
            if isinstance(key, str) and key:
                result[key] = entry.get("status", "")
    for entry in log.get("business_decisions", []):
        if isinstance(entry, dict) and isinstance(entry.get("id"), str):
            result[entry["id"]] = entry.get("status", "")
    return result


def compute_summary(
    production: list[dict[str, Any]],
    business: list[dict[str, Any]],
) -> dict[str, Any]:
    production_dispositioned = sum(
        1 for entry in production if entry.get("status") != "proposed"
    )
    production_signed = sum(1 for entry in production if entry.get("status") == "signed")
    business_signed = sum(1 for entry in business if entry.get("status") == "signed")
    business_by_id = {entry.get("id"): entry for entry in business}
    critical_signed = all(
        business_by_id.get(decision_id, {}).get("status") == "signed"
        for decision_id in CRITICAL_DS
    )
    return {
        "production_total": len(production),
        "production_dispositioned": production_dispositioned,
        "production_signed": production_signed,
        "business_total": len(business),
        "business_signed": business_signed,
        "p0_01_complete": production_dispositioned == 14,
        "gate0_decision_blockers_signed": critical_signed,
    }


def validate(
    log: dict[str, Any],
    api_registry: dict[str, Any],
    event_registry: dict[str, Any],
    root: Path = ROOT,
    *,
    require_dispositioned: bool = False,
) -> list[str]:
    errors: list[str] = []

    if log.get("version") != "1.0":
        errors.append("version must be 1.0")

    source = log.get("source")
    if not isinstance(source, dict):
        errors.append("source must be an object")
    else:
        for field in (
            "adr_pack",
            "business_briefs",
            "technical_review",
            "security_legal_review",
            "control_book",
        ):
            value = source.get(field)
            _expect_string(errors, value, f"source.{field}")
            if isinstance(value, str) and value and not (root / value).is_file():
                errors.append(f"source.{field} does not exist: {value}")
        _expect_string(errors, source.get("opened_date"), "source.opened_date")
        if source.get("gate") != "Gate 0":
            errors.append("source.gate must be Gate 0")

    process = log.get("process")
    if not isinstance(process, dict):
        errors.append("process must be an object")
    else:
        _expect_list(errors, process.get("quorum"), "process.quorum")
        for field in ("adr_owner", "business_owner", "signature_format", "recording_rule"):
            _expect_string(errors, process.get(field), f"process.{field}")

    services = set(api_registry.get("services", {}))
    events = {
        family
        for family, entry in event_registry.get("events", {}).items()
        if isinstance(entry, dict)
    }
    for entry in event_registry.get("events", {}).values():
        if isinstance(entry, dict):
            events.update(entry.get("types", []))

    production = log.get("production_decisions")
    if not isinstance(production, list):
        errors.append("production_decisions must be a list")
        production = []
    if len(production) != 14:
        errors.append(f"production_decisions must contain 14 entries, found {len(production)}")

    seen_pds: set[str] = set()
    for entry in production:
        if not isinstance(entry, dict):
            errors.append("production_decisions entries must be objects")
            continue
        decision_id = entry.get("id")
        label = f"production_decisions.{decision_id or '?'}"
        if decision_id not in EXPECTED_PDS:
            errors.append(f"{label}: unknown production decision")
            continue
        if decision_id in seen_pds:
            errors.append(f"{label}: duplicate production decision")
        seen_pds.add(decision_id)
        if entry.get("adr") != EXPECTED_PDS[decision_id]:
            errors.append(f"{label}.adr must be {EXPECTED_PDS[decision_id]}")
        for field in ("title", "owner", "gate", "recommended_decision"):
            _expect_string(errors, entry.get(field), f"{label}.{field}")
        _expect_list(errors, entry.get("review_conditions"), f"{label}.review_conditions")
        if entry.get("legal_review") not in {"not_required", "pending_counsel", "complete"}:
            errors.append(f"{label}.legal_review has an invalid value")
        _validate_state(entry, errors, label)
        _validate_refs(entry, errors, label, services, events)

    missing_pds = sorted(set(EXPECTED_PDS) - seen_pds)
    if missing_pds:
        errors.append(f"production_decisions is missing: {missing_pds}")

    business = log.get("business_decisions")
    if not isinstance(business, list):
        errors.append("business_decisions must be a list")
        business = []
    if len(business) != 8:
        errors.append(f"business_decisions must contain 8 entries, found {len(business)}")

    seen_ds: set[str] = set()
    by_id: dict[str, dict[str, Any]] = {}
    for entry in business:
        if not isinstance(entry, dict):
            errors.append("business_decisions entries must be objects")
            continue
        decision_id = entry.get("id")
        label = f"business_decisions.{decision_id or '?'}"
        if decision_id not in EXPECTED_DS:
            errors.append(f"{label}: unknown business decision")
            continue
        if decision_id in seen_ds:
            errors.append(f"{label}: duplicate business decision")
        seen_ds.add(decision_id)
        by_id[decision_id] = entry
        for field in ("title", "owner", "needed_by", "recommended_decision"):
            _expect_string(errors, entry.get(field), f"{label}.{field}")
        _expect_list(errors, entry.get("depends_on"), f"{label}.depends_on")
        _validate_state(entry, errors, label)
        _validate_refs(entry, errors, label, services, events)

    missing_ds = sorted(set(EXPECTED_DS) - seen_ds)
    if missing_ds:
        errors.append(f"business_decisions is missing: {missing_ds}")

    for decision_id, entry in by_id.items():
        label = f"business_decisions.{decision_id}"
        for dependency in entry.get("depends_on", []):
            if dependency not in EXPECTED_DS:
                errors.append(f"{label}.depends_on has unknown decision {dependency!r}")
                continue
            if entry.get("status") == "signed" and by_id.get(dependency, {}).get("status") != "signed":
                errors.append(f"{label}: signed before dependency {dependency}")

    summary = compute_summary(production, business)
    if log.get("summary") != summary:
        errors.append("summary does not match the decision entries")
    if require_dispositioned and not summary["p0_01_complete"]:
        errors.append(
            "P0-01 is not complete: "
            f"{14 - summary['production_dispositioned']} of 14 production ADRs remain proposed"
        )

    return errors
