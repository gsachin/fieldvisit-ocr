#!/usr/bin/env python3
"""Validate the standalone service template and Istio edge spike.

Checks:
- required files exist;
- the FastAPI app exposes health/ready/metrics and OpenAPI security;
- the Helm charts lint and render when a Helm binary is available;
- rendered resources include probes, scaling, policies and SLO rules.

Run from the repository root:
    backend/.venv/Scripts/python.exe scripts/validate_service_template.py
    HELM_BIN=D:/Guruji/tools/helm-3.16.4/windows-amd64/helm.exe ...
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
SERVICE = ROOT / "services" / "_template"
TEMPLATE_CHART = ROOT / "deploy" / "helm" / "_template"
EDGE_CHART = ROOT / "deploy" / "helm" / "istio-edge"

REQUIRED = [
    SERVICE / "app" / "main.py",
    SERVICE / "app" / "outbox.py",
    SERVICE / "tests" / "test_service.py",
    SERVICE / "contracts" / "openapi.yaml",
    SERVICE / "Dockerfile",
    SERVICE / "README.md",
    SERVICE / "RUNBOOK.md",
    TEMPLATE_CHART / "Chart.yaml",
    TEMPLATE_CHART / "values.yaml",
    TEMPLATE_CHART / "templates" / "deployment.yaml",
    TEMPLATE_CHART / "templates" / "migration-job.yaml",
    TEMPLATE_CHART / "templates" / "networkpolicy.yaml",
    TEMPLATE_CHART / "templates" / "peerauthentication.yaml",
    TEMPLATE_CHART / "templates" / "authorizationpolicy.yaml",
    EDGE_CHART / "Chart.yaml",
    EDGE_CHART / "templates" / "gateway.yaml",
    EDGE_CHART / "templates" / "virtualservice.yaml",
    EDGE_CHART / "templates" / "requestauthentication.yaml",
]

REQUIRED_TEMPLATE_KINDS = {
    "Deployment",
    "Service",
    "ServiceAccount",
    "ConfigMap",
    "HorizontalPodAutoscaler",
    "PodDisruptionBudget",
    "NetworkPolicy",
    "Job",
    "ServiceMonitor",
    "PrometheusRule",
    "PeerAuthentication",
    "RequestAuthentication",
    "AuthorizationPolicy",
}
REQUIRED_EDGE_KINDS = {
    "Gateway",
    "VirtualService",
    "RequestAuthentication",
    "AuthorizationPolicy",
    "DestinationRule",
}


def fail(errors: list[str], message: str) -> None:
    errors.append(message)
    print(f"FAIL  {message}")


def main() -> int:
    errors: list[str] = []
    for path in REQUIRED:
        if path.is_file():
            print(f"PASS  exists {path.relative_to(ROOT).as_posix()}")
        else:
            fail(errors, f"missing {path.relative_to(ROOT).as_posix()}")

    sys.path.insert(0, str(SERVICE))
    try:
        from app.config import Settings  # noqa: E402
        from app.main import create_app  # noqa: E402

        app = create_app(Settings(database_url="sqlite://"))
        schema = app.openapi()
        schemes = set(schema.get("components", {}).get("securitySchemes", {}))
        if schemes == {"bearerAuth", "serviceKey"}:
            print("PASS  OpenAPI security schemes")
        else:
            fail(errors, f"OpenAPI security schemes are {sorted(schemes)}")
        for path in ("/health", "/ready"):
            if schema["paths"][path]["get"].get("security") != []:
                fail(errors, f"{path} must be public in OpenAPI")
        if schema["paths"]["/internal/outbox/dispatch"]["post"].get("security") != [{"serviceKey": []}]:
            fail(errors, "/internal/outbox/dispatch must be service-key only")
        if not errors:
            print("PASS  OpenAPI public/service-only overrides")
    except Exception as exc:  # pragma: no cover - diagnostic path
        fail(errors, f"app import/OpenAPI failed: {exc}")

    helm = os.environ.get("HELM_BIN") or shutil.which("helm")
    if not helm:
        print("SKIP  Helm checks (set HELM_BIN or install helm)")
        return 1 if errors else 0

    for chart, required_kinds in ((TEMPLATE_CHART, REQUIRED_TEMPLATE_KINDS), (EDGE_CHART, REQUIRED_EDGE_KINDS)):
        rel = chart.relative_to(ROOT).as_posix()
        lint = subprocess.run([helm, "lint", str(chart)], capture_output=True, text=True)
        if lint.returncode:
            fail(errors, f"helm lint {rel}: {lint.stderr.strip() or lint.stdout.strip()}")
            continue
        print(f"PASS  helm lint {rel}")
        rendered = subprocess.run(
            [helm, "template", "validation", str(chart), "--namespace", "anita"],
            capture_output=True,
            text=True,
        )
        if rendered.returncode:
            fail(errors, f"helm template {rel}: {rendered.stderr.strip()}")
            continue
        if "{{" in rendered.stdout:
            fail(errors, f"{rel}: rendered output contains template leftovers")
        docs = [doc for doc in yaml.safe_load_all(rendered.stdout) if isinstance(doc, dict)]
        kinds = {doc.get("kind") for doc in docs}
        missing = sorted(required_kinds - kinds)
        if missing:
            fail(errors, f"{rel}: missing rendered kinds {missing}")
        else:
            print(f"PASS  helm template {rel} ({len(docs)} resources)")

    dep = next(
        (doc for doc in yaml.safe_load_all(
            subprocess.run(
                [helm, "template", "validation", str(TEMPLATE_CHART), "--namespace", "anita"],
                capture_output=True,
                text=True,
            ).stdout
        ) if isinstance(doc, dict) and doc.get("kind") == "Deployment"),
        None,
    )
    if dep:
        container = dep["spec"]["template"]["spec"]["containers"][0]
        for probe in ("startupProbe", "livenessProbe", "readinessProbe"):
            if probe not in container:
                fail(errors, f"Deployment is missing {probe}")
        if container.get("securityContext", {}).get("readOnlyRootFilesystem") is not True:
            fail(errors, "Deployment must set readOnlyRootFilesystem=true")
        print("PASS  Deployment probes and read-only root filesystem")

    print(f"\nService-template validation: {'PASS' if not errors else 'FAIL'} ({len(errors)} errors)")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
