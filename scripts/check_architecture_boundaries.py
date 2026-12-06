#!/usr/bin/env python3
"""Enforce the Phase 0 architecture boundaries.

This is a ratchet, not a big-bang refactor. It enforces the rules that are
already true and records the known monolith/legacy exceptions in
``architecture/boundaries.json``. A new forbidden edge fails the check.

Run from the repository root:

    python3 scripts/check_architecture_boundaries.py
    python3 scripts/check_architecture_boundaries.py --scope backend
    python3 scripts/check_architecture_boundaries.py --print-baseline
    python3 scripts/check_architecture_boundaries.py --strict-modules

``--strict-modules`` makes the Android single-module warning a failure. It is
for the later migration gate, not for Phase 0.
"""

from __future__ import annotations

import argparse
import ast
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

ROOT = Path(__file__).resolve().parents[1]
CONFIG_PATH = ROOT / "architecture" / "boundaries.json"


@dataclass(frozen=True)
class Edge:
    source: str
    target: str
    source_file: str


def in_package(module: str, prefix: str) -> bool:
    return module == prefix or module.startswith(prefix + ".")


def load_config() -> dict:
    if not CONFIG_PATH.is_file():
        raise SystemExit(f"Missing architecture config: {CONFIG_PATH}")
    return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))


def module_name(root: Path, path: Path) -> str:
    rel = path.relative_to(root).with_suffix("")
    parts = list(rel.parts)
    if parts and parts[-1] == "__init__":
        parts.pop()
    base = ".".join(parts)
    return f"app.{base}" if root.name == "app" and base else base


def resolve_relative(source: str, level: int, module: str | None) -> str:
    if level == 0:
        return module or ""
    parts = source.split(".")
    base = parts[:-level] if level <= len(parts) else []
    if module:
        base += module.split(".")
    return ".".join(base)


def imported_targets(source: str, tree: ast.AST, known: set[str]) -> set[str]:
    targets: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom):
            base = resolve_relative(source, node.level, node.module)
            if not base.startswith("app"):
                continue
            targets.add(base)
            for alias in node.names:
                if alias.name == "*":
                    continue
                candidate = f"{base}.{alias.name}"
                if candidate in known:
                    targets.add(candidate)
        elif isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name.startswith("app"):
                    targets.add(alias.name)
    return targets


def backend_edges(root: Path) -> tuple[list[Edge], int, str]:
    files = sorted(root.rglob("*.py"))
    known = {module_name(root, path) for path in files}
    edges: list[Edge] = []
    for path in files:
        source = module_name(root, path)
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except SyntaxError as exc:
            raise SystemExit(f"Cannot parse {path}: {exc}") from exc
        try:
            display_path = str(path.relative_to(ROOT))
        except ValueError:
            display_path = str(path)
        for target in sorted(imported_targets(source, tree, known)):
            edges.append(Edge(source, target, display_path))
    return edges, len(files), ""


def service_name(module: str) -> str | None:
    if module.startswith("app.services."):
        parts = module.split(".")
        return parts[2] if len(parts) > 2 else None
    return None


def backend_violations(edges: Iterable[Edge], cfg: dict) -> tuple[list[Edge], list[Edge], list[str]]:
    baseline = {tuple(item) for item in cfg.get("baseline", [])}
    allowed_pairs = {tuple(item) for item in cfg.get("allowed_service_edges", [])}
    new: list[Edge] = []
    baselined: list[Edge] = []
    for edge in edges:
        reason = None
        for rule in cfg.get("forbidden_edges", []):
            if in_package(edge.source, rule["source_prefix"]) and any(
                in_package(edge.target, prefix) for prefix in rule["target_prefixes"]
            ):
                reason = rule.get("reason", "forbidden layer edge")
                break
        source_service = service_name(edge.source)
        target_service = service_name(edge.target)
        if (
            reason is None
            and source_service
            and target_service
            and source_service != target_service
            and (source_service, target_service) not in allowed_pairs
        ):
            reason = "service-to-service edge not in the allowed graph"
        if reason is None:
            continue
        if (edge.source, edge.target) in baseline:
            baselined.append(edge)
        else:
            new.append(edge)

    cycles = service_cycles(edges, allowed_pairs)
    return new, baselined, cycles


def service_cycles(edges: Iterable[Edge], allowed_pairs: set[tuple[str, str]]) -> list[str]:
    graph: dict[str, set[str]] = {}
    for edge in edges:
        a = service_name(edge.source)
        b = service_name(edge.target)
        if a and b and a != b:
            graph.setdefault(a, set()).add(b)
    visiting: set[str] = set()
    visited: set[str] = set()
    stack: list[str] = []
    found: list[str] = []

    def visit(node: str) -> None:
        if node in visiting:
            if node in stack:
                found.append(" -> ".join(stack[stack.index(node) :] + [node]))
            return
        if node in visited:
            return
        visiting.add(node)
        stack.append(node)
        for nxt in sorted(graph.get(node, ())):
            visit(nxt)
        stack.pop()
        visiting.remove(node)
        visited.add(node)

    for node in sorted(graph):
        visit(node)
    return found


ANDROID_IMPORT = re.compile(r"^import\s+([\w.]+)", re.MULTILINE)
KOTLIN_PACKAGE = re.compile(r"^package\s+([\w.]+)", re.MULTILINE)


def android_module_violations(module_root: Path, rules: dict[str, list[str]]) -> tuple[list[str], int]:
    violations: list[str] = []
    build_files = [
        path for path in sorted(module_root.glob("**/build.gradle.kts"))
        if path.parent != module_root
    ]
    for path in build_files:
        rel = path.parent.relative_to(module_root)
        module = ":" + ":".join(rel.parts)
        allowed = rules.get(module)
        if allowed is None and module.startswith(":feature:"):
            allowed = rules.get("feature:*")
        if allowed is None:
            violations.append(f"{module}: no module rule in architecture/boundaries.json")
            continue
        allowed_set = set(allowed)
        for dependency in re.findall(r'project\("(:[^"]+)"\)', path.read_text(encoding="utf-8")):
            if dependency not in allowed_set:
                violations.append(
                    f"{module} -> {dependency}: module dependency not allowed"
                )
    return violations, len(build_files)


def android_check(root: Path, cfg: dict, strict_modules: bool) -> tuple[list[str], list[str], list[str], int, int]:
    files = sorted(root.rglob("*.kt"))
    allowed_pairs = {tuple(item) for item in cfg.get("allowed_cross_feature_edges", [])}
    forbidden_importers = set(cfg.get("forbidden_ui_importers", []))
    violations: list[str] = []
    warnings: list[str] = []
    allowed_used: list[str] = []
    ui_prefix = "com.anitamedical.fieldvisit.ui."
    base_prefix = "com.anitamedical.fieldvisit."
    for path in files:
        text = path.read_text(encoding="utf-8")
        package_match = KOTLIN_PACKAGE.search(text)
        if not package_match:
            continue
        package = package_match.group(1)
        rel = str(path.relative_to(ROOT))
        for target in ANDROID_IMPORT.findall(text):
            if not target.startswith(base_prefix):
                continue
            if target.startswith(ui_prefix) and package not in (
                "com.anitamedical.fieldvisit",
                "com.anitamedical.fieldvisit.ui",
            ):
                # A non-UI package must not reach into UI.
                if any(package.startswith(f"{base_prefix}{layer}") for layer in forbidden_importers):
                    violations.append(f"{rel}: {package} -> {target} (non-UI layer importing UI)")
                continue
            if not package.startswith(ui_prefix) or not target.startswith(ui_prefix):
                continue
            source_feature = package[len(ui_prefix) :].split(".")[0]
            target_feature = target[len(ui_prefix) :].split(".")[0]
            if source_feature == target_feature or target_feature in ("components", "theme"):
                continue
            if (source_feature, target_feature) in allowed_pairs:
                allowed_used.append(f"{source_feature}->{target_feature}")
                continue
            violations.append(
                f"{rel}: ui.{source_feature} -> ui.{target_feature} (cross-feature import)"
            )

    module_violations, module_count = android_module_violations(
        ROOT / "android", cfg.get("module_rules", {})
    )
    violations.extend(module_violations)

    settings = ROOT / "android" / "settings.gradle.kts"
    expected = set(cfg.get("expected_modules", []))
    present = set()
    if settings.is_file():
        present = set(re.findall(r'include\("([^"]+)"\)', settings.read_text(encoding="utf-8")))
    missing = sorted(expected - present)
    if missing:
        message = (
            "Android module extraction pending; package checks are enforced but these "
            f"modules do not exist yet: {', '.join(missing)}"
        )
        if strict_modules:
            violations.append(message)
        else:
            warnings.append(message)
    return violations, warnings, sorted(set(allowed_used)), len(files), module_count


DASHBOARD_IMPORT = re.compile(r"""from\s+['"](@/[^'"]+)['"]""")
DASHBOARD_DOMAIN_EXTERNAL = re.compile(r"""from\s+['"](react|next)(?:/[^'"]*)?['"]""")


def dashboard_zone(rel: str) -> str:
    return rel.split("/")[0] if "/" in rel else rel


def in_dir(path: str, prefix: str) -> bool:
    clean = prefix.rstrip("/")
    return path == clean or path.startswith(clean + "/")


def dashboard_check(root: Path, cfg: dict) -> tuple[list[str], list[str], int]:
    files = sorted(
        p for p in list(root.rglob("*.ts")) + list(root.rglob("*.tsx"))
        if "node_modules" not in p.parts and ".next" not in p.parts
    )
    baseline = {tuple(item) for item in cfg.get("baseline", [])}
    violations: list[str] = []
    baselined: list[str] = []
    for path in files:
        # POSIX separators on every platform: the zone/rule logic below is
        # written in terms of "app/...", and str(Path) yields backslashes
        # on Windows, which silently disabled every dashboard layer rule.
        rel = path.relative_to(root).as_posix()
        zone = dashboard_zone(rel)
        text = path.read_text(encoding="utf-8")
        is_client = '"use client"' in text[:250]
        if zone == "domain" and DASHBOARD_DOMAIN_EXTERNAL.search(text):
            violations.append(f"{rel}: domain imports React/Next")
        for target in DASHBOARD_IMPORT.findall(text):
            imported = target[2:]
            target_zone = dashboard_zone(imported)
            reason = None
            for rule in cfg.get("layer_rules", []):
                if (
                    in_dir(rel, rule["source_prefix"])
                    and not any(in_dir(rel, ex) for ex in rule.get("except_prefixes", []))
                    and any(in_dir(imported, prefix) for prefix in rule.get("forbidden_prefixes", []))
                ):
                    reason = f"layer rule: {rule['source_prefix']} must not import {imported}"
                    break
            if reason is None and zone == "components" and target_zone == "app":
                reason = "component importing an app action/page"
            elif reason is None and zone == "lib" and target_zone in ("app", "components"):
                reason = "lib importing an app/component"
            elif reason is None and zone == "app" and rel.startswith("app/(app)/") and imported.startswith("app/(app)/"):
                source_feature = rel.split("/")[2]
                target_feature = imported.split("/")[2]
                if source_feature != target_feature:
                    reason = "dashboard feature-to-feature import"
            elif reason is None and zone == "features" and imported.startswith("features/"):
                source_feature = rel.split("/")[1]
                target_feature = imported.split("/")[1]
                if source_feature != target_feature:
                    reason = "dashboard feature-to-feature import"
            if reason is None and is_client and imported.startswith(("lib/api", "lib/auth")):
                reason = "client component importing a server-only module"
            if reason is None and zone == "components" and imported.startswith(("lib/api", "lib/auth")):
                reason = "shared component importing a server-only module"
            if reason is None:
                continue
            key = (rel, imported)
            if key in baseline:
                baselined.append(f"{rel} -> {imported}")
            else:
                violations.append(f"{rel} -> {imported} ({reason})")
    return violations, baselined, len(files)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scope", choices=["all", "backend", "android", "dashboard"], default="all")
    parser.add_argument("--print-baseline", action="store_true")
    parser.add_argument("--strict-modules", action="store_true")
    args = parser.parse_args()

    cfg = load_config()
    failures = 0

    if args.scope in ("all", "backend"):
        edges, count, _ = backend_edges(ROOT / "backend" / "app")
        new, baselined, cycles = backend_violations(edges, cfg["backend"])
        if args.print_baseline:
            for edge in sorted(new, key=lambda e: (e.source, e.target)):
                print(f'    ["{edge.source}", "{edge.target}"],')
            return 0
        print(f"Backend: {count} modules, {len(new)} new violations, {len(baselined)} baseline exceptions")
        for edge in new:
            print(f"  FAIL {edge.source} -> {edge.target} ({edge.source_file})")
        for cycle in cycles:
            print(f"  FAIL service cycle: {cycle}")
        failures += len(new) + len(cycles)

    if args.scope in ("all", "android"):
        violations, warnings, allowed, count, module_count = android_check(
            ROOT / "android" / "app" / "src" / "main" / "java", cfg["android"], args.strict_modules
        )
        print(
            f"Android: {count} Kotlin files, {module_count} Gradle modules, "
            f"{len(violations)} new violations"
        )
        for warning in warnings:
            print(f"  WARN {warning}")
        for violation in violations:
            print(f"  FAIL {violation}")
        if allowed:
            print(f"  Allowed cross-feature edges in use: {', '.join(allowed)}")
        failures += len(violations)

    if args.scope in ("all", "dashboard"):
        violations, baselined, count = dashboard_check(ROOT / "dashboard", cfg["dashboard"])
        print(f"Dashboard: {count} TypeScript files, {len(violations)} new violations, {len(baselined)} baseline exceptions")
        for violation in violations:
            print(f"  FAIL {violation}")
        failures += len(violations)

    if failures:
        print(f"\nArchitecture boundary check FAILED ({failures} new violations)")
        return 1
    print("\nArchitecture boundary check PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
