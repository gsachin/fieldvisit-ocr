#!/usr/bin/env python3
"""Check the release pipeline for the required P0-24 gates.

The pipeline must build both images, generate SBOMs, scan, sign, deploy through
four protected environments and support rollback. Actions must be pinned; static
cloud credentials are forbidden.

Run from the repository root:

    python3 scripts/check_release_pipeline.py
    python3 scripts/check_release_pipeline.py --json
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
WORKFLOWS = ROOT / ".github" / "workflows"
ACTIONS = ROOT / ".github" / "actions"
CHART = ROOT / "deploy" / "helm" / "anita-platform"
ENVIRONMENTS = ("dev", "test", "staging", "prod")
PINNED_ACTION = re.compile(r"^[^@\s]+@(v\d+(?:\.\d+)*|\d+\.\d+\.\d+|[0-9a-f]{40})$")
FORBIDDEN_CREDENTIALS = (
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "aws-access-key-id",
    "aws-secret-access-key",
)


def load_yaml(path: Path) -> dict[str, Any]:
    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


def trigger_block(workflow: dict[str, Any]) -> Any:
    # PyYAML resolves the bare key "on" to True under YAML 1.1.
    return workflow.get("on", workflow.get(True, {}))


def iter_steps(workflow: dict[str, Any]):
    for job in workflow.get("jobs", {}).values():
        if not isinstance(job, dict):
            continue
        for step in job.get("steps", []) or []:
            if isinstance(step, dict):
                yield step


def composite_steps(action: dict[str, Any]):
    runs = action.get("runs", {})
    for step in runs.get("steps", []) or []:
        if isinstance(step, dict):
            yield step


def unpinned_actions(steps) -> list[str]:
    problems: list[str] = []
    for step in steps:
        uses = step.get("uses")
        if not isinstance(uses, str) or uses.startswith("./"):
            continue
        if uses.startswith("docker://"):
            continue
        if not PINNED_ACTION.match(uses):
            problems.append(uses)
    return problems


def uses_list(steps) -> list[str]:
    return [
        step["uses"]
        for step in steps
        if isinstance(step.get("uses"), str)
    ]


def run_text(workflow: dict[str, Any]) -> str:
    return "\n".join(
        str(step.get("run", "")) for step in iter_steps(workflow)
    )


def validate_release(workflow: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    triggers = trigger_block(workflow)
    if not isinstance(triggers, dict):
        errors.append("release: expected workflow_run and workflow_dispatch triggers")
    else:
        if "workflow_run" not in triggers:
            errors.append("release: missing workflow_run trigger")
        if "workflow_dispatch" not in triggers:
            errors.append("release: missing workflow_dispatch trigger")
    permissions = workflow.get("permissions", {})
    for key in ("contents", "packages", "id-token"):
        if permissions.get(key) != ("read" if key == "contents" else "write"):
            errors.append(f"release: permission {key} is not set correctly")
    if "concurrency" not in workflow:
        errors.append("release: concurrency is required")

    jobs = workflow.get("jobs", {})
    if "guard" not in jobs:
        errors.append("release: guard job is required")
    for component in ("backend", "dashboard"):
        job = jobs.get(f"{component}-image", {})
        if job.get("uses") != "./.github/workflows/image.yml":
            errors.append(f"release: {component}-image must call image.yml")

    for environment in ENVIRONMENTS:
        job = jobs.get(f"deploy-{environment}")
        if not isinstance(job, dict):
            errors.append(f"release: deploy-{environment} is missing")
            continue
        if job.get("environment") != environment:
            errors.append(f"release: deploy-{environment} must use the {environment} environment")
        if "DEPLOY_ENABLED" not in str(job.get("if", "")):
            errors.append(f"release: deploy-{environment} must be gated by DEPLOY_ENABLED")
        if "./.github/actions/deploy" not in uses_list(iter_steps({"jobs": {f"deploy-{environment}": job}})):
            errors.append(f"release: deploy-{environment} must use the deploy action")

    prod = jobs.get("deploy-prod", {})
    if "deploy-staging" not in str(prod.get("needs", "")):
        errors.append("release: production must depend on staging")
    errors.extend(f"release: unpinned action {action}" for action in unpinned_actions(iter_steps(workflow)))
    return errors


def validate_image(workflow: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    triggers = trigger_block(workflow)
    if not isinstance(triggers, dict) or "workflow_call" not in triggers:
        errors.append("image: expected workflow_call trigger")
    permissions = workflow.get("permissions", {})
    for key in ("packages", "id-token"):
        if permissions.get(key) != "write":
            errors.append(f"image: permission {key} must be write")
    steps = list(iter_steps(workflow))
    uses = uses_list(steps)
    required_actions = {
        "docker/login-action": "GHCR login",
        "docker/setup-buildx-action": "Buildx",
        "docker/build-push-action": "image build and push",
        "anchore/sbom-action": "SBOM",
        "aquasecurity/trivy-action": "vulnerability scan",
        "sigstore/cosign-installer": "cosign installer",
    }
    for prefix, label in required_actions.items():
        if not any(action.startswith(prefix + "@") for action in uses):
            errors.append(f"image: missing {label} ({prefix})")
    if "cosign sign" not in run_text(workflow):
        errors.append("image: missing cosign sign")
    for field in ("component", "context", "dockerfile", "ref"):
        inputs = triggers.get("workflow_call", {}).get("inputs", {}) if isinstance(triggers, dict) else {}
        if field not in inputs:
            errors.append(f"image: missing workflow_call input {field}")
    errors.extend(f"image: unpinned action {action}" for action in unpinned_actions(steps))
    return errors


def validate_rollback(workflow: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    triggers = trigger_block(workflow)
    if not isinstance(triggers, dict) or "workflow_dispatch" not in triggers:
        errors.append("rollback: expected workflow_dispatch trigger")
    permissions = workflow.get("permissions", {})
    if permissions.get("id-token") != "write":
        errors.append("rollback: id-token permission must be write")
    jobs = workflow.get("jobs", {})
    for environment in ENVIRONMENTS:
        job = jobs.get(f"rollback-{environment}")
        if not isinstance(job, dict):
            errors.append(f"rollback: rollback-{environment} is missing")
            continue
        if job.get("environment") != environment:
            errors.append(f"rollback: rollback-{environment} must use the {environment} environment")
        if "./.github/actions/rollback" not in uses_list(iter_steps({"jobs": {f"rollback-{environment}": job}})):
            errors.append(f"rollback: rollback-{environment} must use the rollback action")
    inputs = triggers.get("workflow_dispatch", {}).get("inputs", {}) if isinstance(triggers, dict) else {}
    for field in ("environment", "revision", "reason"):
        if field not in inputs:
            errors.append(f"rollback: missing input {field}")
    errors.extend(f"rollback: unpinned action {action}" for action in unpinned_actions(iter_steps(workflow)))
    return errors


def validate_architecture(workflow: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    jobs = workflow.get("jobs", {})
    android = jobs.get("android")
    if not isinstance(android, dict):
        errors.append("architecture: android job is missing")
    else:
        text = "\n".join(str(step.get("run", "")) for step in android.get("steps", []))
        if "testDebugUnitTest" not in text or "assembleDebug" not in text:
            errors.append("architecture: android job must run unit tests and assemble")
    infrastructure = jobs.get("infrastructure")
    if not isinstance(infrastructure, dict):
        errors.append("architecture: infrastructure job is missing")
    else:
        text = "\n".join(str(step.get("run", "")) for step in infrastructure.get("steps", []))
        if "helm lint" not in text:
            errors.append("architecture: infrastructure job must lint the Helm chart")
    contract = jobs.get("contract-parity")
    if not isinstance(contract, dict):
        errors.append("architecture: contract-parity job is missing")
    else:
        text = "\n".join(str(step.get("run", "")) for step in contract.get("steps", []))
        if "check_release_pipeline.py" not in text:
            errors.append("architecture: contract-parity must run the release pipeline check")
    return errors


def validate_files(root: Path) -> list[str]:
    errors: list[str] = []
    for path in (root / "backend" / "Dockerfile", root / "dashboard" / "Dockerfile"):
        if not path.is_file():
            errors.append(f"missing Dockerfile: {path.relative_to(root)}")
        elif "USER 10001" not in path.read_text(encoding="utf-8"):
            errors.append(f"{path.relative_to(root)} must run as a non-root user")
    for path in (
        root / "backend" / ".dockerignore",
        root / "dashboard" / ".dockerignore",
        root / ".github" / "actions" / "deploy" / "action.yml",
        root / ".github" / "actions" / "rollback" / "action.yml",
    ):
        if not path.is_file():
            errors.append(f"missing file: {path.relative_to(root)}")
    chart_root = root / "deploy" / "helm" / "anita-platform"
    for path in (chart_root / "Chart.yaml", chart_root / "values.yaml"):
        if not path.is_file():
            errors.append(f"missing chart file: {path.relative_to(root)}")
    if not any((chart_root / "templates").glob("*.yaml")):
        errors.append("chart templates are missing")
    migration_hook = False
    for path in (chart_root / "templates").glob("*.yaml"):
        if "helm.sh/hook: pre-install,pre-upgrade" in path.read_text(encoding="utf-8"):
            migration_hook = True
    if not migration_hook:
        errors.append("chart: migration pre-install/pre-upgrade hook is missing")
    rollback = root / ".github" / "actions" / "rollback" / "action.yml"
    if rollback.is_file() and "helm rollback" not in rollback.read_text(encoding="utf-8"):
        errors.append("rollback action must run helm rollback")
    return errors


def validate(root: Path) -> list[str]:
    errors: list[str] = []
    release = load_yaml(root / ".github" / "workflows" / "release.yml")
    image = load_yaml(root / ".github" / "workflows" / "image.yml")
    rollback = load_yaml(root / ".github" / "workflows" / "rollback.yml")
    architecture = load_yaml(root / ".github" / "workflows" / "architecture.yml")
    errors.extend(validate_release(release))
    errors.extend(validate_image(image))
    errors.extend(validate_rollback(rollback))
    errors.extend(validate_architecture(architecture))
    errors.extend(validate_files(root))

    for path in (root / ".github" / "workflows").glob("*.yml"):
        text = path.read_text(encoding="utf-8")
        for credential in FORBIDDEN_CREDENTIALS:
            if credential in text:
                errors.append(f"{path.relative_to(root)}: static cloud credential {credential} is forbidden")
    for path in (root / ".github" / "actions").glob("*/action.yml"):
        action = load_yaml(path)
        for action_name in unpinned_actions(composite_steps(action)):
            errors.append(f"{path.relative_to(root)}: unpinned action {action_name}")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    errors = validate(args.root)
    if args.json:
        print(json.dumps({"errors": errors, "passed": not errors}, indent=2, sort_keys=True))
        return 1 if errors else 0

    release = load_yaml(args.root / ".github" / "workflows" / "release.yml")
    image = load_yaml(args.root / ".github" / "workflows" / "image.yml")
    deploy_jobs = sum(
        1 for name in release.get("jobs", {}) if name.startswith("deploy-")
    )
    print(
        f"Release pipeline: 3 workflows, {deploy_jobs} deploy environments, "
        f"{len(image.get('jobs', {}))} image workflow job"
    )
    print("Gates: build, SBOM, scan, sign, migration hook, deploy, rollback")
    for error in errors:
        print(f"  ERROR {error}")
    if errors:
        print("Release pipeline check FAILED")
        return 1
    print("Release pipeline check PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
