"""Tests for the release pipeline policy checker."""

from __future__ import annotations

import copy
import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "release_pipeline", ROOT / "scripts" / "check_release_pipeline.py"
)
assert SPEC and SPEC.loader
pipeline = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = pipeline
SPEC.loader.exec_module(pipeline)


def workflow(name: str) -> dict:
    return pipeline.load_yaml(ROOT / ".github" / "workflows" / name)


def test_repository_pipeline_passes() -> None:
    assert pipeline.validate(ROOT) == []


def test_missing_production_deploy_is_reported() -> None:
    release = copy.deepcopy(workflow("release.yml"))
    del release["jobs"]["deploy-prod"]

    errors = pipeline.validate_release(release)

    assert any("deploy-prod is missing" in error for error in errors)


def test_unpinned_action_is_reported() -> None:
    image = copy.deepcopy(workflow("image.yml"))
    image["jobs"]["image"]["steps"].append(
        {"name": "Bad action", "uses": "actions/checkout@main"}
    )

    errors = pipeline.validate_image(image)

    assert any("unpinned action actions/checkout@main" in error for error in errors)


def test_image_without_signing_is_reported() -> None:
    image = copy.deepcopy(workflow("image.yml"))
    image["jobs"]["image"]["steps"] = [
        step
        for step in image["jobs"]["image"]["steps"]
        if not str(step.get("uses", "")).startswith("sigstore/")
        and "cosign sign" not in str(step.get("run", ""))
    ]

    errors = pipeline.validate_image(image)

    assert any("cosign" in error for error in errors)


def test_missing_rollback_environment_is_reported() -> None:
    rollback = copy.deepcopy(workflow("rollback.yml"))
    del rollback["jobs"]["rollback-prod"]

    errors = pipeline.validate_rollback(rollback)

    assert any("rollback-prod is missing" in error for error in errors)


def test_missing_android_job_is_reported() -> None:
    architecture = copy.deepcopy(workflow("architecture.yml"))
    del architecture["jobs"]["android"]

    errors = pipeline.validate_architecture(architecture)

    assert any("android job is missing" in error for error in errors)
