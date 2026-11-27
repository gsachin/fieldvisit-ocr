"""Tests for the SLO baseline and Prometheus rule checker."""

from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "slo_baseline", ROOT / "scripts" / "check_slo_baseline.py"
)
assert SPEC and SPEC.loader
slo = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = slo
SPEC.loader.exec_module(slo)


def manifest() -> dict:
    return json.loads((ROOT / "architecture" / "slo_baseline.json").read_text(encoding="utf-8"))


def rules() -> dict:
    return slo.load_rules(ROOT / "deploy" / "observability" / "prometheus-rules.yaml")


def test_repository_baseline_passes() -> None:
    assert slo.validate(ROOT) == []


def test_missing_service_is_reported() -> None:
    data = manifest()
    del data["services"]["MST"]

    errors = slo.validate_manifest(data)

    assert any("services must be exactly the 12 deployables" in error for error in errors)


def test_wrong_target_is_reported() -> None:
    data = manifest()
    data["services"]["IAM"]["slis"][0]["target"] = 0.995

    errors = slo.validate_manifest(data)

    assert any("target must be 0.999" in error for error in errors)


def test_duplicate_sli_is_reported() -> None:
    data = manifest()
    data["services"]["IAM"]["slis"].append(copy.deepcopy(data["services"]["IAM"]["slis"][0]))

    errors = slo.validate_manifest(data)

    assert any("duplicate or missing SLI id" in error for error in errors)


def test_missing_alert_is_reported() -> None:
    data = rules()
    data["groups"][1]["rules"] = [
        rule for rule in data["groups"][1]["rules"] if rule.get("alert") != "AnitaaSloNoData"
    ]

    errors = slo.validate_rules(data)

    assert any("missing alert AnitaaSloNoData" in error for error in errors)


def test_missing_runbook_is_reported() -> None:
    data = manifest()
    data["services"]["IAM"]["runbook"] = "iam.md"

    errors = slo.validate_manifest(data)

    assert any("runbook must be a docs/runbooks" in error for error in errors)


def test_dashboard_missing_expression_is_reported() -> None:
    path = ROOT / "deploy" / "observability" / "grafana-dashboard.json"
    dashboard = json.loads(path.read_text(encoding="utf-8"))
    for panel in dashboard["panels"]:
        panel["targets"] = [
            target
            for target in panel.get("targets", [])
            if target.get("expr") != "anita:sli_freshness:max"
        ]

    errors = slo.validate_dashboard(dashboard)

    assert any("missing expression anita:sli_freshness:max" in error for error in errors)


def test_prometheus_rule_drift_is_reported() -> None:
    rules = slo.load_rules(ROOT / "deploy" / "observability" / "prometheus-rules.yaml")
    wrapper = yaml.safe_load(
        (ROOT / "deploy" / "observability" / "prometheus-rule.yaml").read_text(encoding="utf-8")
    )
    wrapper["spec"]["groups"] = []

    errors = slo.validate_prometheus_rule(wrapper, rules)

    assert any("drifted from prometheus-rules.yaml" in error for error in errors)


def test_alertmanager_missing_ticket_route_is_reported() -> None:
    config = yaml.safe_load(
        (ROOT / "deploy" / "observability" / "alertmanager-config.yaml").read_text(encoding="utf-8")
    )
    config["route"]["routes"] = [
        route
        for route in config["route"]["routes"]
        if 'severity="ticket"' not in str(route.get("matchers", []))
    ]

    errors = slo.validate_alertmanager(config)

    assert any("missing ticket route" in error for error in errors)
