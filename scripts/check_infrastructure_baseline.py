#!/usr/bin/env python3
"""Check the infrastructure baseline and environment policy.

The reviewed source is ``infra/environments.json``. This script verifies the
four environments, India-region residency, production safeguards, environment
separation, the Terraform module layout and parity between the manifest and each
environment's ``terraform.tfvars.json`` and backend example.

Run from the repository root:

    python3 scripts/check_infrastructure_baseline.py
    python3 scripts/check_infrastructure_baseline.py --json
"""

from __future__ import annotations

import argparse
import ipaddress
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "infra" / "environments.json"
REQUIRED_ENVIRONMENTS = ("dev", "test", "staging", "prod")
INDIA_REGIONS = {"ap-south-1", "ap-south-2"}
REQUIRED_TAGS = {"service", "environment", "owner", "cost_centre"}
REQUIRED_ENV_FIELDS = (
    "purpose",
    "account_alias",
    "backup_region",
    "data_classification",
    "production_data_allowed",
    "access_model",
    "static_cloud_credentials",
    "two_person_apply",
    "waf_enabled",
    "object_storage_public",
    "db_publicly_accessible",
    "iac_path",
    "modules",
    "decision_gates",
    "state_backend",
    "terraform",
)
CLOUDWATCH_RETENTION_DAYS = {
    1,
    3,
    5,
    7,
    14,
    30,
    60,
    90,
    120,
    150,
    180,
    365,
    400,
    545,
    731,
    1096,
    1827,
    2192,
    2557,
    2922,
    3288,
    3653,
}


def load_manifest(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _is_bool(value: Any) -> bool:
    return isinstance(value, bool)


def _validate_cidrs(values: Any, where: str, errors: list[str]) -> None:
    if not isinstance(values, list) or not values:
        errors.append(f"{where}: admin_cidrs must be a non-empty list")
        return
    for value in values:
        if value == "0.0.0.0/0":
            errors.append(f"{where}: admin_cidrs must not include 0.0.0.0/0")
            continue
        try:
            ipaddress.ip_network(value, strict=False)
        except ValueError:
            errors.append(f"{where}: invalid CIDR {value!r}")


def validate_manifest_data(manifest: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    allowed_regions = set(manifest.get("allowed_regions", []))
    if not allowed_regions:
        errors.append("allowed_regions must not be empty")
    if allowed_regions - INDIA_REGIONS:
        errors.append("allowed_regions must contain only India regions")
    primary = manifest.get("primary_region")
    backup = manifest.get("backup_region")
    if primary not in INDIA_REGIONS:
        errors.append("primary_region must be an India region")
    if backup not in INDIA_REGIONS:
        errors.append("backup_region must be an India region")
    required_modules = set(manifest.get("required_modules", []))
    if required_modules != {"network", "data", "platform", "observability"}:
        errors.append("required_modules must be network, data, platform and observability")
    required_gates = set(manifest.get("decision_gates", []))
    if not {"PD-02", "PD-06", "PD-07", "PD-09"} <= required_gates:
        errors.append("decision_gates must include PD-02, PD-06, PD-07 and PD-09")

    environments = manifest.get("environments")
    if not isinstance(environments, dict):
        return errors + ["environments must be an object"]
    if set(environments) != set(REQUIRED_ENVIRONMENTS):
        errors.append("environments must be exactly dev, test, staging and prod")

    networks: list[tuple[str, ipaddress.IPv4Network]] = []
    for name in REQUIRED_ENVIRONMENTS:
        env = environments.get(name)
        if not isinstance(env, dict):
            errors.append(f"{name}: environment entry is missing")
            continue
        where = f"environments.{name}"
        for field in REQUIRED_ENV_FIELDS:
            if field not in env:
                errors.append(f"{where}: {field} is required")
        terraform = env.get("terraform")
        if not isinstance(terraform, dict):
            errors.append(f"{where}: terraform must be an object")
            continue

        region = terraform.get("region")
        if region not in allowed_regions:
            errors.append(f"{where}: region {region!r} is not allowed")
        environment = terraform.get("environment")
        if environment != name:
            errors.append(f"{where}: terraform.environment must be {name!r}")
        if terraform.get("name") != f"anita-{name}":
            errors.append(f"{where}: terraform.name must be anita-{name}")

        data_class = env.get("data_classification")
        if data_class not in {"synthetic", "anonymised", "restricted"}:
            errors.append(f"{where}: invalid data_classification")
        production_data = env.get("production_data_allowed")
        if not _is_bool(production_data):
            errors.append(f"{where}: production_data_allowed must be boolean")
        elif name != "prod" and production_data:
            errors.append(f"{where}: production data is not allowed in a non-production environment")
        elif name != "prod" and data_class == "restricted":
            errors.append(f"{where}: restricted data is not allowed in a non-production environment")
        elif name == "prod" and not production_data:
            errors.append(f"{where}: production must allow production data")

        backup_region = env.get("backup_region")
        if backup_region not in INDIA_REGIONS:
            errors.append(f"{where}: backup_region must be an India region")
        if name == "prod" and backup_region == region:
            errors.append(f"{where}: production backup region must differ from the primary region")

        if env.get("access_model") != "sso_oidc":
            errors.append(f"{where}: access_model must be sso_oidc")
        if env.get("static_cloud_credentials") is not False:
            errors.append(f"{where}: static cloud credentials must be disabled")
        if env.get("object_storage_public") is not False:
            errors.append(f"{where}: object storage must be private")
        if env.get("db_publicly_accessible") is not False:
            errors.append(f"{where}: the database must be private")

        if name in {"staging", "prod"} and env.get("two_person_apply") is not True:
            errors.append(f"{where}: two-person apply is required")
        if name == "prod" and env.get("waf_enabled") is not True:
            errors.append(f"{where}: WAF is required in production")

        modules = set(env.get("modules", []))
        if modules != required_modules:
            errors.append(f"{where}: modules must be {sorted(required_modules)}")
        gates = set(env.get("decision_gates", []))
        if not required_gates <= gates:
            errors.append(f"{where}: decision gates are incomplete")
        if env.get("iac_path") != f"infra/terraform/envs/{name}":
            errors.append(f"{where}: iac_path must be infra/terraform/envs/{name}")

        tags = terraform.get("tags", {})
        if not isinstance(tags, dict) or set(tags) != REQUIRED_TAGS:
            errors.append(f"{where}: terraform.tags must contain {sorted(REQUIRED_TAGS)}")
        elif tags.get("environment") != name:
            errors.append(f"{where}: terraform.tags.environment must be {name}")

        zone_count = terraform.get("availability_zone_count")
        if not isinstance(zone_count, int) or not 2 <= zone_count <= 3:
            errors.append(f"{where}: availability_zone_count must be 2 or 3")
        if name == "prod" and zone_count != 3:
            errors.append(f"{where}: production must use three availability zones")

        if not _is_bool(terraform.get("multi_az")):
            errors.append(f"{where}: multi_az must be boolean")
        if name in {"staging", "prod"} and terraform.get("multi_az") is not True:
            errors.append(f"{where}: Multi-AZ is required")
        if not _is_bool(terraform.get("deletion_protection")):
            errors.append(f"{where}: deletion_protection must be boolean")
        if name in {"staging", "prod"} and terraform.get("deletion_protection") is not True:
            errors.append(f"{where}: deletion protection is required")
        if name == "prod" and terraform.get("skip_final_snapshot") is not False:
            errors.append(f"{where}: production must keep a final snapshot")
        if name == "prod" and terraform.get("point_in_time_recovery") is not True:
            errors.append(f"{where}: production requires point-in-time recovery")

        retention = terraform.get("backup_retention_days")
        if not isinstance(retention, int) or retention < 7:
            errors.append(f"{where}: backup retention must be at least 7 days")
        if name == "prod" and isinstance(retention, int) and retention < 35:
            errors.append(f"{where}: production backup retention must be at least 35 days")

        evidence_days = terraform.get("evidence_retention_days")
        if not isinstance(evidence_days, int) or evidence_days <= 0:
            errors.append(f"{where}: evidence retention must be positive")
        if name == "prod" and isinstance(evidence_days, int) and evidence_days < 2555:
            errors.append(f"{where}: production evidence retention must be at least 2555 days")
        if name == "prod" and terraform.get("object_lock_enabled") is not True:
            errors.append(f"{where}: production evidence requires object lock")

        allocated = terraform.get("db_allocated_storage")
        maximum = terraform.get("db_max_allocated_storage")
        if not isinstance(allocated, int) or not isinstance(maximum, int) or maximum < allocated:
            errors.append(f"{where}: db_max_allocated_storage must be >= db_allocated_storage")
        if not terraform.get("db_instance_class"):
            errors.append(f"{where}: db_instance_class is required")

        node_types = terraform.get("node_instance_types")
        minimum = terraform.get("node_min_size")
        desired = terraform.get("node_desired_size")
        maximum_nodes = terraform.get("node_max_size")
        if not isinstance(node_types, list) or not node_types:
            errors.append(f"{where}: node_instance_types must be a non-empty list")
        if not all(isinstance(value, int) for value in (minimum, desired, maximum_nodes)):
            errors.append(f"{where}: node sizes must be integers")
        elif not minimum <= desired <= maximum_nodes:
            errors.append(f"{where}: node sizes must satisfy min <= desired <= max")

        admin_cidrs = terraform.get("admin_cidrs")
        _validate_cidrs(admin_cidrs, where, errors)
        if not _is_bool(terraform.get("endpoint_public_access")):
            errors.append(f"{where}: endpoint_public_access must be boolean")

        application_logs = terraform.get("log_retention_days")
        security_logs = terraform.get("security_log_retention_days")
        if application_logs not in CLOUDWATCH_RETENTION_DAYS:
            errors.append(f"{where}: unsupported application log retention")
        if security_logs not in CLOUDWATCH_RETENTION_DAYS:
            errors.append(f"{where}: unsupported security log retention")
        if name == "prod" and isinstance(security_logs, int) and security_logs < 180:
            errors.append(f"{where}: production security logs must retain at least 180 days")

        try:
            network = ipaddress.ip_network(terraform.get("vpc_cidr", ""), strict=False)
        except ValueError:
            errors.append(f"{where}: invalid vpc_cidr")
        else:
            for other_name, other_network in networks:
                if network.overlaps(other_network):
                    errors.append(f"{where}: VPC overlaps {other_name}")
            networks.append((name, network))

        state = env.get("state_backend")
        if not isinstance(state, dict):
            errors.append(f"{where}: state_backend must be an object")
        else:
            for key in ("bucket", "key", "region", "encrypt", "dynamodb_table"):
                if state.get(key) in (None, ""):
                    errors.append(f"{where}: state_backend.{key} is required")
            if state.get("region") not in INDIA_REGIONS:
                errors.append(f"{where}: state backend must be in an India region")
            if state.get("encrypt") is not True:
                errors.append(f"{where}: state backend must be encrypted")
            if state.get("key") != f"envs/{name}/terraform.tfstate":
                errors.append(f"{where}: state key must be envs/{name}/terraform.tfstate")

    return errors


def compare_tfvars(name: str, env: dict[str, Any], tfvars: dict[str, Any]) -> list[str]:
    expected = env.get("terraform", {})
    errors: list[str] = []
    missing = set(expected) - set(tfvars)
    extra = set(tfvars) - set(expected)
    if missing:
        errors.append(f"envs/{name}/terraform.tfvars.json missing {sorted(missing)}")
    if extra:
        errors.append(f"envs/{name}/terraform.tfvars.json has unknown {sorted(extra)}")
    for key in sorted(set(expected) & set(tfvars)):
        if expected[key] != tfvars[key]:
            errors.append(f"envs/{name}/terraform.tfvars.json {key} does not match the manifest")
    return errors


def parse_backend_example(path: Path) -> dict[str, Any]:
    values: dict[str, Any] = {}
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        cleaned = value.strip().strip('"')
        if cleaned.lower() in {"true", "false"}:
            values[key.strip()] = cleaned.lower() == "true"
        else:
            values[key.strip()] = cleaned
    return values


def validate_files(manifest: dict[str, Any], root: Path) -> list[str]:
    errors: list[str] = []
    terraform_root = root / "infra" / "terraform"

    for module in ["network", "data", "platform", "observability", "stack"]:
        module_root = terraform_root / "modules" / module
        for filename in ("main.tf", "variables.tf", "outputs.tf"):
            if not (module_root / filename).is_file():
                errors.append(f"missing module file: modules/{module}/{filename}")

    if not (terraform_root / "README.md").is_file():
        errors.append("missing infra/terraform/README.md")
    for filename in ("main.tf", "variables.tf", "outputs.tf"):
        if not (terraform_root / "bootstrap" / filename).is_file():
            errors.append(f"missing bootstrap file: {filename}")

    stack_main = (terraform_root / "modules" / "stack" / "main.tf")
    if stack_main.is_file():
        text = stack_main.read_text(encoding="utf-8")
        for module in manifest.get("required_modules", []):
            if not re.search(rf'module\s+"{re.escape(module)}"', text):
                errors.append(f"modules/stack/main.tf does not call module {module!r}")

    for name in REQUIRED_ENVIRONMENTS:
        env_root = terraform_root / "envs" / name
        for filename in ("main.tf", "variables.tf", "outputs.tf", "terraform.tfvars.json", "backend.hcl.example"):
            if not (env_root / filename).is_file():
                errors.append(f"missing environment file: envs/{name}/{filename}")
        main_tf = env_root / "main.tf"
        if main_tf.is_file():
            text = main_tf.read_text(encoding="utf-8")
            if 'backend "s3"' not in text:
                errors.append(f"envs/{name}/main.tf must declare an S3 backend")
            if 'module "stack"' not in text:
                errors.append(f"envs/{name}/main.tf must call module stack")
            if "region = var.region" not in text:
                errors.append(f"envs/{name}/main.tf must set the provider region from var.region")
        tfvars_path = env_root / "terraform.tfvars.json"
        env = manifest.get("environments", {}).get(name, {})
        if tfvars_path.is_file():
            try:
                tfvars = json.loads(tfvars_path.read_text(encoding="utf-8"))
            except json.JSONDecodeError as exc:
                errors.append(f"envs/{name}/terraform.tfvars.json is invalid JSON: {exc}")
            else:
                errors.extend(compare_tfvars(name, env, tfvars))
        backend_path = env_root / "backend.hcl.example"
        if backend_path.is_file():
            backend = parse_backend_example(backend_path)
            state = env.get("state_backend", {})
            for key in ("bucket", "key", "region", "encrypt", "dynamodb_table"):
                if backend.get(key) != state.get(key):
                    errors.append(f"envs/{name}/backend.hcl.example {key} does not match the manifest")

    for path in terraform_root.rglob("*.tf"):
        text = path.read_text(encoding="utf-8")
        relative = path.relative_to(root)
        if re.search(r"publicly_accessible\s*=\s*true", text):
            errors.append(f"{relative}: database must not be publicly accessible")
        if re.search(r'acl\s*=\s*"public-read"', text):
            errors.append(f"{relative}: public bucket ACL is forbidden")
        if re.search(r"access_key\s*=\s*\"", text) or re.search(r"secret_key\s*=\s*\"", text):
            errors.append(f"{relative}: static cloud credentials are forbidden")
    return errors


def validate(manifest: dict[str, Any], root: Path) -> list[str]:
    return validate_manifest_data(manifest) + validate_files(manifest, root)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    manifest = load_manifest(args.manifest)
    errors = validate(manifest, args.root)
    environments = manifest.get("environments", {})
    summary = {
        name: {
            "region": env.get("terraform", {}).get("region"),
            "backup_region": env.get("backup_region"),
            "data": env.get("data_classification"),
            "production_data": env.get("production_data_allowed"),
            "multi_az": env.get("terraform", {}).get("multi_az"),
            "backup_days": env.get("terraform", {}).get("backup_retention_days"),
        }
        for name, env in environments.items()
        if isinstance(env, dict)
    }

    if args.json:
        print(
            json.dumps(
                {"environments": summary, "errors": errors, "passed": not errors},
                indent=2,
                sort_keys=True,
            )
        )
        return 1 if errors else 0

    print(
        f"Infrastructure baseline: {len(environments)} environments, "
        f"{len(manifest.get('required_modules', []))} modules"
    )
    print(
        f"Regions: primary {manifest.get('primary_region')} / backup {manifest.get('backup_region')}"
    )
    for name, item in summary.items():
        print(
            f"  {name}: {item['data']}, region {item['region']}, "
            f"backup {item['backup_days']}d, multi_az={item['multi_az']}"
        )
    for error in errors:
        print(f"  ERROR {error}")
    if errors:
        print("Infrastructure baseline FAILED")
        return 1
    print("Infrastructure baseline PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
