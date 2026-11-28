"""Shared model for the Gate 0 re-entry pack.

The pack records five re-entry criteria, the evidence for each, the open
conditions and the recommended decision. It must not claim readiness while a
criterion is partial or open.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from decision_log import compute_summary

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "architecture" / "gate0_reentry.json"
DEFAULT_SCORECARD = ROOT / "architecture" / "gate0_scorecard.json"
DEFAULT_DECISION_LOG = ROOT / "architecture" / "decision_log.json"
DEFAULT_API_REGISTRY = ROOT / "architecture" / "api_contract_registry.json"
DEFAULT_EVENT_REGISTRY = ROOT / "architecture" / "event_contract_registry.json"

EXPECTED_CRITERIA = [f"RE-{number:02d}" for number in range(1, 6)]
CRITERIA_STATUSES = {"met", "partial", "open"}
CONDITION_STATUSES = {"open", "met"}
DECISIONS = {"NO-GO", "CONDITIONAL-GO", "GO"}


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _expect_string(errors: list[str], value: Any, label: str) -> None:
    if not isinstance(value, str) or not value.strip():
        errors.append(f"{label} is required")


def _evidence_errors(
    errors: list[str],
    manifest: dict[str, Any],
    root: Path,
) -> None:
    for criterion in manifest.get("criteria", []):
        evidence = criterion.get("evidence")
        if not isinstance(evidence, list):
            continue
        for relative in evidence:
            if not isinstance(relative, str) or not relative:
                errors.append(f"{criterion.get('id', '?')}: evidence entry is empty")
                continue
            if not (root / relative).is_file():
                errors.append(f"{criterion.get('id', '?')}: evidence does not exist: {relative}")
    for condition in manifest.get("conditions", []):
        evidence = condition.get("evidence")
        if not isinstance(evidence, list):
            continue
        for relative in evidence:
            if not isinstance(relative, str) or not relative:
                errors.append(f"{condition.get('id', '?')}: condition evidence entry is empty")
                continue
            if not (root / relative).is_file():
                errors.append(
                    f"{condition.get('id', '?')}: condition evidence does not exist: {relative}"
                )


def validate(
    manifest: dict[str, Any],
    scorecard: dict[str, Any],
    decision_log: dict[str, Any],
    api_registry: dict[str, Any],
    event_registry: dict[str, Any],
    root: Path = ROOT,
) -> list[str]:
    errors: list[str] = []
    if manifest.get("version") != "1.0":
        errors.append("version must be 1.0")
    if manifest.get("gate") != "Gate 0 re-entry":
        errors.append("gate must be Gate 0 re-entry")
    _expect_string(errors, manifest.get("prepared_date"), "prepared_date")

    criteria = manifest.get("criteria")
    if not isinstance(criteria, list):
        return errors + ["criteria must be a list"]
    ids = [item.get("id") for item in criteria if isinstance(item, dict)]
    if ids != EXPECTED_CRITERIA:
        errors.append(f"criteria must be exactly {EXPECTED_CRITERIA} in order")

    decision_summary = compute_summary(
        decision_log.get("production_decisions", []),
        decision_log.get("business_decisions", []),
    )
    api_frozen = all(
        service.get("freeze_state") == "frozen"
        for service in api_registry.get("services", {}).values()
        if isinstance(service, dict)
    )
    event_frozen = all(
        entry.get("freeze_state") == "frozen"
        for entry in event_registry.get("events", {}).values()
        if isinstance(entry, dict)
    )
    scorecard_percent = sum(
        float(area.get("score", 0))
        for area in scorecard.get("areas", {}).values()
        if isinstance(area, dict)
    )

    for criterion in criteria:
        if not isinstance(criterion, dict):
            errors.append("criteria entries must be objects")
            continue
        cid = criterion.get("id", "?")
        _expect_string(errors, criterion.get("text"), f"{cid}.text")
        _expect_string(errors, criterion.get("owner"), f"{cid}.owner")
        status = criterion.get("status")
        if status not in CRITERIA_STATUSES:
            errors.append(f"{cid}.status must be one of {sorted(CRITERIA_STATUSES)}")
            continue
        evidence = criterion.get("evidence")
        if not isinstance(evidence, list):
            errors.append(f"{cid}.evidence must be a list")
            evidence = []
        blockers = criterion.get("blockers")
        if not isinstance(blockers, list):
            errors.append(f"{cid}.blockers must be a list")
            blockers = []

        if status == "met":
            if not evidence:
                errors.append(f"{cid}: a met criterion requires evidence")
            if blockers:
                errors.append(f"{cid}: a met criterion cannot have open blockers")
        else:
            if not blockers:
                errors.append(f"{cid}: a {status} criterion requires blockers")
            if not criterion.get("next_action"):
                errors.append(f"{cid}: a {status} criterion requires next_action")

        if cid == "RE-01" and status == "met":
            if not (
                decision_summary["p0_01_complete"]
                and decision_summary["gate0_decision_blockers_signed"]
            ):
                errors.append("RE-01: decision log does not show P0-01 and Gate 0 blockers signed")
        if cid == "RE-02":
            if status == "met" and not (api_frozen and event_frozen):
                errors.append("RE-02: contracts are not all frozen but criterion is met")
            if status == "partial" and api_frozen and event_frozen:
                errors.append("RE-02: all contracts are frozen but criterion is partial")
        if cid == "RE-04" and status == "met":
            staging = manifest.get("reentry_evidence", {}).get("staging_deploy")
            restore = manifest.get("reentry_evidence", {}).get("managed_restore")
            if not staging or not restore:
                errors.append("RE-04: staging_deploy and managed_restore evidence are required")
        if cid == "RE-05" and status == "met":
            if scorecard_percent < 90:
                errors.append("RE-05: scorecard percent is below 90")
            if not manifest.get("reentry_evidence", {}).get("scorecard"):
                errors.append("RE-05: a re-entry scorecard reference is required")

    all_met = all(
        isinstance(item, dict) and item.get("status") == "met" for item in criteria
    )
    ready = manifest.get("reentry_ready")
    if not isinstance(ready, bool):
        errors.append("reentry_ready must be a boolean")
    elif ready != all_met:
        errors.append("reentry_ready must match the criterion statuses")
    decision = manifest.get("decision")
    if decision not in DECISIONS:
        errors.append(f"decision must be one of {sorted(DECISIONS)}")
    elif not all_met and decision != "NO-GO":
        errors.append("decision must be NO-GO while a criterion is not met")
    elif all_met and decision not in {"GO", "CONDITIONAL-GO"}:
        errors.append("decision must be GO or CONDITIONAL-GO when all criteria are met")

    conditions = manifest.get("conditions")
    if not isinstance(conditions, list):
        errors.append("conditions must be a list")
    else:
        condition_ids: set[str] = set()
        for condition in conditions:
            if not isinstance(condition, dict):
                errors.append("conditions entries must be objects")
                continue
            condition_id = condition.get("id")
            if not isinstance(condition_id, str) or not condition_id:
                errors.append("condition id is required")
                continue
            if condition_id in condition_ids:
                errors.append(f"condition {condition_id} is duplicated")
            condition_ids.add(condition_id)
            _expect_string(errors, condition.get("text"), f"{condition_id}.text")
            _expect_string(errors, condition.get("owner"), f"{condition_id}.owner")
            status = condition.get("status")
            if status not in CONDITION_STATUSES:
                errors.append(f"{condition_id}.status must be one of {sorted(CONDITION_STATUSES)}")
            evidence = condition.get("evidence")
            if not isinstance(evidence, list):
                errors.append(f"{condition_id}.evidence must be a list")
            elif status == "met" and not evidence:
                errors.append(f"{condition_id}: a met condition requires evidence")

    reentry_evidence = manifest.get("reentry_evidence")
    if not isinstance(reentry_evidence, dict):
        errors.append("reentry_evidence must be an object")
    else:
        for field in ("staging_deploy", "managed_restore", "scorecard"):
            value = reentry_evidence.get(field)
            if value is not None and not isinstance(value, str):
                errors.append(f"reentry_evidence.{field} must be a string or null")
        score = reentry_evidence.get("score_percent")
        if score is not None and not isinstance(score, (int, float)):
            errors.append("reentry_evidence.score_percent must be a number or null")

    _evidence_errors(errors, manifest, root)
    return errors
