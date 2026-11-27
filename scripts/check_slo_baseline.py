#!/usr/bin/env python3
"""Check the SLO baseline and Prometheus alert rules.

The reviewed policy is ``architecture/slo_baseline.json``. This script verifies
service coverage, targets, error budgets, burn-rate windows, runbook/dashboard
ownership and the Prometheus rules that implement the alerts.

Run from the repository root:

    python3 scripts/check_slo_baseline.py
    python3 scripts/check_slo_baseline.py --json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "architecture" / "slo_baseline.json"
DEFAULT_RULES = ROOT / "deploy" / "observability" / "prometheus-rules.yaml"
EXPECTED_SERVICES = {
    "IAM": {"tier": 1, "slis": {"login_success": 0.999}},
    "GW": {"tier": 1, "slis": {"edge_availability": 0.999}},
    "SUB": {"tier": 1, "slis": {"submit_success": 0.995, "extraction_success": 0.98}},
    "DOC": {"tier": 1, "slis": {"upload_success": 0.995}},
    "MST": {"tier": 1, "slis": {"read_success": 0.995}},
    "TKT": {"tier": 1, "slis": {"request_success": 0.995}},
    "INV": {"tier": 1, "slis": {"movement_success": 0.995}},
    "COM": {"tier": 2, "slis": {"quote_success": 0.995}},
    "CMP": {"tier": 1, "slis": {"completion_success": 0.995}},
    "NTF": {"tier": 1, "slis": {"delivery_success": 0.99}},
    "RPT": {"tier": 2, "slis": {"report_success": 0.99}},
    "AUD": {"tier": 1, "slis": {"audit_success": 0.999}},
}
EXPECTED_BURN = {
    ("1h", 14.4, "page"),
    ("6h", 6.0, "page"),
    ("3d", 1.0, "ticket"),
}
REQUIRED_RECORDINGS = {
    "anita:sli_error_ratio:rate1h",
    "anita:sli_error_ratio:rate6h",
    "anita:sli_error_ratio:rate3d",
    "anita:sli_error_budget:ratio",
    "anita:sli_burn_rate:rate1h",
    "anita:sli_burn_rate:rate6h",
    "anita:sli_burn_rate:rate3d",
    "anita:sli_latency_p95:rate5m",
    "anita:sli_freshness:max",
}
REQUIRED_ALERTS = {
    "AnitaaSloPageFastBurn",
    "AnitaaSloPageSlowBurn",
    "AnitaaSloTicketBurn",
    "AnitaaSloLatencyP95",
    "AnitaaSloFreshness",
    "AnitaaSloNoData",
    "AnitaaSloTargetMissing",
}
ALLOWED_METRICS = {
    "anita_sli_requests_total",
    "anita_sli_duration_seconds_bucket",
    "anita_sli_freshness_seconds",
    "anita_slo_target_ratio",
    "anita_slo_latency_target_seconds",
    "anita_slo_freshness_target_seconds",
}
ALLOWED_LABELS = {"service", "sli", "le", "result"}
REQUIRED_DASHBOARD_EXPRESSIONS = {
    "anita:sli_burn_rate:rate1h",
    "anita:sli_latency_p95:rate5m",
    "anita:sli_freshness:max",
    "anita_slo_target_ratio",
    "anita_sli_requests_total",
}
METRIC_RE = re.compile(r"\banita_(?:sli|slo)_[a-z_]+")
LABEL_GROUP_RE = re.compile(r"\b(?:by|on)\s*\(([^)]*)\)")


def load_manifest(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def load_rules(path: Path) -> dict[str, Any]:
    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


def budget_minutes(target: float, window_days: int) -> float:
    return round((1.0 - target) * window_days * 24 * 60, 1)


def validate_manifest(manifest: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if manifest.get("version") != "1.0":
        errors.append("manifest: version must be 1.0")
    window = manifest.get("window_days")
    if window != 28:
        errors.append("manifest: window_days must be 28")
    if manifest.get("timezone") != "UTC":
        errors.append("manifest: timezone must be UTC")

    burn_alerts = manifest.get("burn_rate_alerts", [])
    actual_burn = {
        (item.get("window"), float(item.get("multiplier", 0)), item.get("severity"))
        for item in burn_alerts
        if isinstance(item, dict)
    }
    if actual_burn != EXPECTED_BURN:
        errors.append("manifest: burn-rate alerts must be 1h/14.4x/page, 6h/6x/page, 3d/1x/ticket")
    for item in burn_alerts:
        if not item.get("for"):
            errors.append("manifest: every burn-rate alert needs a 'for' duration")

    measurement = manifest.get("measurement", {})
    for key in (
        "request_counter",
        "duration_histogram",
        "freshness_gauge",
        "target_ratio_gauge",
        "latency_target_gauge",
        "freshness_target_gauge",
    ):
        if not measurement.get(key):
            errors.append(f"manifest: measurement.{key} is required")
    labels = set(measurement.get("allowed_labels", []))
    if labels != ALLOWED_LABELS:
        errors.append("manifest: measurement.allowed_labels must be service, sli, result and le")

    policy = manifest.get("error_budget_policy", {})
    if policy.get("freeze_non_critical_releases_when_exhausted") is not True:
        errors.append("manifest: exhausted budgets must freeze non-critical releases")
    if not policy.get("exception_approver"):
        errors.append("manifest: error budget exception approver is required")

    services = manifest.get("services")
    if not isinstance(services, dict):
        return errors + ["manifest: services must be an object"]
    if set(services) != set(EXPECTED_SERVICES):
        errors.append("manifest: services must be exactly the 12 deployables")
        return errors

    for name, expected in EXPECTED_SERVICES.items():
        service = services.get(name, {})
        where = f"services.{name}"
        if not service.get("name"):
            errors.append(f"{where}: name is required")
        if service.get("tier") != expected["tier"]:
            errors.append(f"{where}: tier must be {expected['tier']}")
        if not service.get("owner"):
            errors.append(f"{where}: owner is required")
        if not str(service.get("dashboard", "")).startswith("anita-"):
            errors.append(f"{where}: dashboard must start with anita-")
        runbook = str(service.get("runbook", ""))
        if not runbook.startswith("docs/runbooks/") or not runbook.endswith(".md"):
            errors.append(f"{where}: runbook must be a docs/runbooks/*.md path")

        slis = service.get("slis", [])
        if not isinstance(slis, list) or not slis:
            errors.append(f"{where}: at least one SLI is required")
            continue
        ids: set[str] = set()
        found: dict[str, float] = {}
        for sli in slis:
            sli_id = sli.get("id")
            if not sli_id or sli_id in ids:
                errors.append(f"{where}: duplicate or missing SLI id {sli_id!r}")
                continue
            ids.add(sli_id)
            if sli.get("type") != "success":
                errors.append(f"{where}.{sli_id}: type must be success")
            target = sli.get("target")
            if not isinstance(target, (int, float)) or not 0 < target < 1:
                errors.append(f"{where}.{sli_id}: target must be between 0 and 1")
            else:
                found[sli_id] = float(target)
            if not sli.get("metric"):
                errors.append(f"{where}.{sli_id}: metric label is required")
            if not sli.get("description"):
                errors.append(f"{where}.{sli_id}: description is required")
        for sli_id, target in expected["slis"].items():
            if sli_id not in found:
                errors.append(f"{where}: missing required SLI {sli_id}")
            elif found[sli_id] != target:
                errors.append(f"{where}.{sli_id}: target must be {target}")

        objective_ids: set[str] = set()
        latency = service.get("latency_objectives", [])
        freshness = service.get("freshness_objectives", [])
        if not latency and not freshness:
            errors.append(f"{where}: at least one latency or freshness objective is required")
        for objective in latency:
            objective_id = objective.get("id")
            if not objective_id or objective_id in objective_ids:
                errors.append(f"{where}: duplicate or missing latency objective id {objective_id!r}")
                continue
            objective_ids.add(objective_id)
            if not isinstance(objective.get("p95_ms"), (int, float)) or objective["p95_ms"] <= 0:
                errors.append(f"{where}.{objective_id}: p95_ms must be positive")
        for objective in freshness:
            objective_id = objective.get("id")
            if not objective_id or objective_id in objective_ids:
                errors.append(f"{where}: duplicate or missing freshness objective id {objective_id!r}")
                continue
            objective_ids.add(objective_id)
            if not isinstance(objective.get("max_seconds"), (int, float)) or objective["max_seconds"] <= 0:
                errors.append(f"{where}.{objective_id}: max_seconds must be positive")
        if ids & objective_ids:
            errors.append(f"{where}: SLI and objective ids must be unique")

    return errors


def validate_rules(rules: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    groups = rules.get("groups")
    if not isinstance(groups, list):
        return ["rules: groups must be an array"]
    recordings: dict[str, str] = {}
    alerts: dict[str, dict[str, Any]] = {}
    expressions: list[str] = []
    for group in groups:
        if not isinstance(group, dict):
            errors.append("rules: every group must be an object")
            continue
        for rule in group.get("rules", []) or []:
            if not isinstance(rule, dict):
                continue
            expression = str(rule.get("expr", ""))
            expressions.append(expression)
            if "record" in rule:
                recordings[rule["record"]] = expression
            if "alert" in rule:
                alerts[rule["alert"]] = rule

    missing_recordings = REQUIRED_RECORDINGS - set(recordings)
    missing_alerts = REQUIRED_ALERTS - set(alerts)
    for name in sorted(missing_recordings):
        errors.append(f"rules: missing recording rule {name}")
    for name in sorted(missing_alerts):
        errors.append(f"rules: missing alert {name}")

    for name, rule in alerts.items():
        if not str(rule.get("expr", "")).strip():
            errors.append(f"rules: alert {name} has an empty expression")
        if not rule.get("for"):
            errors.append(f"rules: alert {name} needs a 'for' duration")
        labels = rule.get("labels", {})
        if labels.get("severity") not in {"page", "ticket"}:
            errors.append(f"rules: alert {name} severity must be page or ticket")
        annotations = rule.get("annotations", {})
        for key in ("summary", "description", "runbook_url"):
            if not annotations.get(key):
                errors.append(f"rules: alert {name} is missing annotation {key}")

    combined = "\n".join(expressions)
    used_metrics = set(METRIC_RE.findall(combined))
    for metric in sorted(used_metrics - ALLOWED_METRICS):
        errors.append(f"rules: metric {metric} is not in the SLI contract")
    for match in LABEL_GROUP_RE.finditer(combined):
        labels = {label.strip() for label in match.group(1).split(",") if label.strip()}
        if not labels <= ALLOWED_LABELS:
            errors.append(f"rules: labels {sorted(labels - ALLOWED_LABELS)} are not allowed")
    for pattern, label in (
        ("[1h]", "1h burn window"),
        ("[6h]", "6h burn window"),
        ("[3d]", "3d burn window"),
        ("> 14.4", "14.4x threshold"),
        ("> 6", "6x threshold"),
        ("> 1", "1x threshold"),
    ):
        if pattern not in combined:
            errors.append(f"rules: missing {label}")
    return errors


def validate_dashboard(dashboard: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if not dashboard.get("title"):
        errors.append("dashboard: title is required")
    panels = dashboard.get("panels")
    if not isinstance(panels, list) or not panels:
        return errors + ["dashboard: at least one panel is required"]
    expressions = [
        str(target.get("expr", ""))
        for panel in panels
        if isinstance(panel, dict)
        for target in panel.get("targets", [])
        if isinstance(target, dict)
    ]
    combined = "\n".join(expressions)
    for required in sorted(REQUIRED_DASHBOARD_EXPRESSIONS):
        if required not in combined:
            errors.append(f"dashboard: missing expression {required}")
    templating = dashboard.get("templating", {}).get("list", [])
    if not any(item.get("type") == "datasource" for item in templating):
        errors.append("dashboard: Prometheus datasource variable is required")
    return errors


def validate_alertmanager(config: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    receivers = {
        receiver.get("name")
        for receiver in config.get("receivers", [])
        if isinstance(receiver, dict)
    }
    for name in ("on-call", "service-queue"):
        if name not in receivers:
            errors.append(f"alertmanager: missing receiver {name}")
    route = config.get("route", {})
    if route.get("receiver") not in receivers:
        errors.append("alertmanager: default route receiver is not defined")
    routes = route.get("routes", [])
    route_text = str(routes)
    if 'severity="page"' not in route_text:
        errors.append("alertmanager: missing page route")
    if 'severity="ticket"' not in route_text:
        errors.append("alertmanager: missing ticket route")
    if not config.get("inhibit_rules"):
        errors.append("alertmanager: page-to-ticket inhibition is required")
    return errors


def validate_prometheus_rule(wrapper: dict[str, Any], rules: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if wrapper.get("apiVersion") != "monitoring.coreos.com/v1":
        errors.append("prometheus-rule: apiVersion must be monitoring.coreos.com/v1")
    if wrapper.get("kind") != "PrometheusRule":
        errors.append("prometheus-rule: kind must be PrometheusRule")
    if wrapper.get("spec", {}).get("groups") != rules.get("groups"):
        errors.append("prometheus-rule: spec.groups drifted from prometheus-rules.yaml")
    return errors


def validate_files(root: Path, rules: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    observability = root / "deploy" / "observability"
    for filename in (
        "prometheus-rules.yaml",
        "prometheus-rule.yaml",
        "grafana-dashboard.json",
        "grafana-dashboard.yaml",
        "alertmanager-config.yaml",
        "README.md",
    ):
        if not (observability / filename).is_file():
            errors.append(f"missing deploy/observability/{filename}")
    if not (root / "backend" / "app" / "slo.py").is_file():
        errors.append("missing backend/app/slo.py")
    if not (root / "backend" / "app" / "telemetry.py").is_file():
        errors.append("missing backend/app/telemetry.py")

    dashboard_path = observability / "grafana-dashboard.json"
    dashboard: dict[str, Any] | None = None
    if dashboard_path.is_file():
        try:
            dashboard = json.loads(dashboard_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"dashboard: invalid JSON: {exc}")
        else:
            errors.extend(validate_dashboard(dashboard))
    dashboard_config = observability / "grafana-dashboard.yaml"
    if dashboard_config.is_file() and dashboard is not None:
        config = yaml.safe_load(dashboard_config.read_text(encoding="utf-8")) or {}
        embedded = config.get("data", {}).get("anita-slo.json")
        try:
            embedded_dashboard = json.loads(embedded or "")
        except json.JSONDecodeError:
            errors.append("grafana-dashboard.yaml: embedded JSON is invalid")
        else:
            if embedded_dashboard != dashboard:
                errors.append("grafana-dashboard.yaml drifted from grafana-dashboard.json")

    alertmanager_path = observability / "alertmanager-config.yaml"
    if alertmanager_path.is_file():
        errors.extend(
            validate_alertmanager(
                yaml.safe_load(alertmanager_path.read_text(encoding="utf-8")) or {}
            )
        )
    rule_path = observability / "prometheus-rule.yaml"
    if rule_path.is_file():
        errors.extend(
            validate_prometheus_rule(
                yaml.safe_load(rule_path.read_text(encoding="utf-8")) or {},
                rules,
            )
        )

    architecture_path = root / ".github" / "workflows" / "architecture.yml"
    if architecture_path.is_file():
        text = architecture_path.read_text(encoding="utf-8")
        if "check_slo_baseline.py" not in text:
            errors.append("architecture: contract-parity must run the SLO baseline check")
        if "promtool" not in text or "check rules" not in text:
            errors.append("architecture: infrastructure must validate Prometheus rules")
        if "amtool" not in text or "check-config" not in text:
            errors.append("architecture: infrastructure must validate Alertmanager config")
    return errors


def validate(root: Path) -> list[str]:
    manifest = load_manifest(root / "architecture" / "slo_baseline.json")
    rules = load_rules(root / "deploy" / "observability" / "prometheus-rules.yaml")
    return (
        validate_manifest(manifest)
        + validate_rules(rules)
        + validate_files(root, rules)
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    manifest = load_manifest(args.root / "architecture" / "slo_baseline.json")
    rules = load_rules(args.root / "deploy" / "observability" / "prometheus-rules.yaml")
    errors = validate(args.root)
    services = manifest.get("services", {})
    sli_count = sum(len(service.get("slis", [])) for service in services.values())
    objective_count = sum(
        len(service.get("latency_objectives", [])) + len(service.get("freshness_objectives", []))
        for service in services.values()
    )
    budgets = sorted(
        {
            target: budget_minutes(target, manifest.get("window_days", 28))
            for service in services.values()
            for sli in service.get("slis", [])
            for target in [sli.get("target")]
            if isinstance(target, (int, float))
        }.items()
    )

    if args.json:
        print(
            json.dumps(
                {
                    "services": len(services),
                    "slis": sli_count,
                    "objectives": objective_count,
                    "budgets": {str(target): minutes for target, minutes in budgets},
                    "errors": errors,
                    "passed": not errors,
                },
                indent=2,
                sort_keys=True,
            )
        )
        return 1 if errors else 0

    alert_count = sum(
        1 for group in rules.get("groups", []) for rule in group.get("rules", []) if "alert" in rule
    )
    recording_count = sum(
        1 for group in rules.get("groups", []) for rule in group.get("rules", []) if "record" in rule
    )
    print(
        f"SLO baseline: {len(services)} services, {sli_count} SLOs, "
        f"{objective_count} objectives, {recording_count} recordings, {alert_count} alerts"
    )
    print(
        "Budgets (28 days): "
        + ", ".join(f"{target:.3%}={minutes}min" for target, minutes in budgets)
    )
    for error in errors:
        print(f"  ERROR {error}")
    if errors:
        print("SLO baseline check FAILED")
        return 1
    print("SLO baseline check PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
