#!/usr/bin/env python3
"""Static microservices-readiness dry run.

Reads the committed architecture registers, contracts, deployment files and
source tree, then writes a machine-readable JSON snapshot and a Markdown
summary. It does not start services or mutate data.

Run from the repository root:
    backend/.venv/Scripts/python.exe docs/sdlc/dry-run/microservices_readiness.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parent
HTTP_METHODS = {"get", "post", "put", "patch", "delete", "options", "head", "trace"}
SCAN_ROOT = ["backend/app", "dashboard/app", "dashboard/features", "android/app/src", "deploy", "infra", "contracts", "scripts"]
SCAN_SKIP = {"node_modules", ".venv", "__pycache__", ".git", "build", "dist", ".next", ".gradle", "logs", "runtime"}
SCAN_EXT = {".py", ".ts", ".tsx", ".kt", ".kts", ".yaml", ".yml"}


def load_json(rel: str) -> Any:
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


def load_yaml(rel: str) -> Any:
    path = ROOT / rel
    if not path.exists():
        return {}
    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


def scan(term: str) -> list[str]:
    hits: list[str] = []
    for base in SCAN_ROOT:
        root = ROOT / base
        if not root.exists():
            continue
        for path in root.rglob("*"):
            if path.suffix.lower() not in SCAN_EXT:
                continue
            if any(part in SCAN_SKIP for part in path.parts):
                continue
            try:
                if path.stat().st_size > 2_000_000:
                    continue
                text = path.read_text(encoding="utf-8", errors="ignore").lower()
            except OSError:
                continue
            if term in text:
                hits.append(path.relative_to(ROOT).as_posix())
    return sorted(hits)


def cycles(edges: list[list[str]]) -> list[list[str]]:
    graph: dict[str, set[str]] = {}
    for src, dst in edges:
        graph.setdefault(src, set()).add(dst)
        graph.setdefault(dst, set())
    state: dict[str, int] = {}
    stack: list[str] = []
    found: list[list[str]] = []

    def visit(node: str) -> None:
        state[node] = 1
        stack.append(node)
        for nxt in graph.get(node, set()):
            if state.get(nxt, 0) == 0:
                visit(nxt)
            elif state.get(nxt) == 1:
                start = stack.index(nxt)
                found.append(stack[start:] + [nxt])
        stack.pop()
        state[node] = 2

    for node in graph:
        if state.get(node, 0) == 0:
            visit(node)
    return found


def main() -> int:
    api = load_json("architecture/api_contract_registry.json")
    ownership = load_json("architecture/table_ownership.json")
    event_reg = load_json("architecture/event_contract_registry.json")
    bounds = load_json("architecture/boundaries.json")
    gate = load_json("architecture/gate0_scorecard.json")

    table_count: dict[str, int] = {}
    for row in ownership.get("tables", []):
        service = row.get("service") or "UNOWNED"
        table_count[service] = table_count.get(service, 0) + 1

    service_rows: list[dict[str, Any]] = []
    for code, svc in api.get("services", {}).items():
        contract_rel = svc.get("contract_file")
        spec = load_yaml(contract_rel) if contract_rel else {}
        paths = spec.get("paths") or {}
        ops = 0
        for item in paths.values():
            if isinstance(item, dict):
                ops += sum(1 for key in item if key.lower() in HTTP_METHODS)
        schemes = list(((spec.get("components") or {}).get("securitySchemes") or {}).keys())
        service_rows.append(
            {
                "code": code,
                "name": svc.get("name"),
                "phase": svc.get("phase"),
                "contract": contract_rel,
                "contract_state": svc.get("contract_state"),
                "implemented_ops": len(svc.get("implemented_operations", [])),
                "contract_paths": len(paths),
                "contract_operations": ops,
                "security_schemes": schemes,
                "global_security": bool(spec.get("security")),
                "tables": table_count.get(code, 0),
                "planned_surface": svc.get("planned_surface", []),
            }
        )

    events = event_reg.get("events", {})
    event_rows: list[dict[str, Any]] = []
    producer_counts: dict[str, int] = {}
    for name, entry in events.items():
        producer = entry.get("producer")
        producer_counts[producer] = producer_counts.get(producer, 0) + 1
        event_rows.append(
            {
                "event": name,
                "producer": producer,
                "consumers": entry.get("consumers", []),
                "status": entry.get("status"),
                "freeze_state": entry.get("freeze_state"),
                "blocking_decisions": entry.get("blocking_decisions", []),
            }
        )

    edges = bounds.get("backend", {}).get("allowed_service_edges", [])
    edge_cycles = cycles(edges)
    compose = load_yaml("deploy/local/docker-compose.dev.yml")
    compose_services = sorted((compose.get("services") or {}).keys())
    helm = load_yaml("deploy/helm/anita-platform/values.yaml")
    helm_backend = helm.get("backend", {}) or {}
    helm_dashboard = helm.get("dashboard", {}) or {}
    terraform = "\n".join(
        path.read_text(encoding="utf-8", errors="ignore")
        for path in (ROOT / "infra" / "terraform").rglob("*.tf")
    )
    tf_resources = sorted(set(re.findall(r'resource\s+"(aws_[a-z0-9_]+)"', terraform)))
    has_msk = any("msk" in item or "kafka" in item for item in tf_resources)
    has_redis = any("elasticache" in item for item in tf_resources)
    has_s3 = any(item.startswith("aws_s3_bucket") for item in tf_resources)
    has_rds = any(item == "aws_db_instance" for item in tf_resources)

    protocol_terms = {
        term: scan(term)
        for term in [
            "websocket",
            "grpc",
            "protobuf",
            "webhook",
            "kafka",
            "redis",
            "spiffe",
            "mtls",
            "workload_identity",
            "outbox",
        ]
    }

    findings: list[dict[str, Any]] = []

    def add(sev: str, area: str, statement: str, evidence: str, resolution: str) -> None:
        findings.append(
            {
                "id": f"DR-{len(findings) + 1:02d}",
                "severity": sev,
                "area": area,
                "finding": statement,
                "evidence": evidence,
                "resolution": resolution,
            }
        )

    add(
        "Blocker",
        "Deployment",
        "The runtime is one backend deployable and one PostgreSQL database; the 12 service contracts are logical, not independently deployed.",
        f"compose services={compose_services}; Helm has backend and dashboard Deployments; tables are owned in {ownership.get('version')} metadata but share one database.",
        "Extract services behind the frozen contracts (strangler); give each service its own image, Helm chart, migration job, health/readiness probes, config/secrets and database schema.",
    )
    add(
        "Blocker",
        "Gateway",
        "There is no implemented API gateway; the GW contract has no paths and ingress is disabled by default.",
        f"contracts/openapi/gw.yaml paths={len((load_yaml('contracts/openapi/gw.yaml').get('paths') or {}))}; ingress.enabled={helm.get('ingress', {}).get('enabled')}.",
        "Deploy a gateway (Kong/Envoy/NGINX/APISIX) with OIDC/JWT validation, routing, rate limits, WAF, request IDs and versioned routes.",
    )
    add(
        "Blocker",
        "Service identity",
        "Service-to-service calls have no workload identity or mTLS; the BFF uses a static service key in local mode.",
        "ADR-004 requires workload identity and no static shared key in production; the backend accepts X-Service-Key or user JWT only; no mTLS/SPIFFE configuration in deploy/.",
        "Use mTLS/SPIFFE (service mesh or SPIFFE helper) plus short-lived tokens from a token broker; remove static keys from production paths.",
    )
    add(
        "High",
        "Contract security",
        "OpenAPI contracts do not declare authentication schemes, so generated clients cannot discover the security model.",
        f"services with securitySchemes={sum(1 for row in service_rows if row['security_schemes'])}/{len(service_rows)}; global security={sum(1 for row in service_rows if row['global_security'])}/{len(service_rows)}.",
        "Add `components.securitySchemes` (OIDC/JWT for users, OAuth2 client credentials or mTLS for services) and global `security` to every contract; enforce in contract tests.",
    )
    add(
        "High",
        "Protocols",
        "There is no realtime channel (WebSocket/SSE) for ticket, notification or dashboard updates.",
        f"websocket hits={len(protocol_terms['websocket'])} in code roots.",
        "Add a realtime gateway with authenticated WebSocket/SSE, Redis or Kafka fan-out, channel authorization and backpressure.",
    )
    add(
        "High",
        "Protocols",
        "There is no RPC contract (gRPC/protobuf) for low-latency synchronous service-to-service calls.",
        f"grpc hits={len(protocol_terms['grpc'])}; protobuf hits={len(protocol_terms['protobuf'])}.",
        "Define gRPC/protobuf contracts for internal calls where REST overhead or schema rigor matters; keep REST for external clients.",
    )
    add(
        "High",
        "Protocols",
        "There is no inbound webhook receiver with signature verification for ERP/accounting, CMS or provider callbacks.",
        f"webhook hits={len(protocol_terms['webhook'])} in code roots.",
        "Add a webhook edge service: HMAC signature, timestamp/replay window, idempotency key, schema validation, DLQ and audit.",
    )
    add(
        "Blocker",
        "Events",
        "Events are specified but not emitted; there is no broker, publisher or dispatcher, and 13 families are blocked on decisions.",
        f"events={len(events)}, blocked={sum(1 for e in event_rows if e['status'] == 'blocked')}, draft={sum(1 for e in event_rows if e['status'] == 'draft')}; Kafka/MSK present={has_msk}; outbox hits={len(protocol_terms['outbox'])} (notifications table only).",
        "Stand up Kafka/MSK + schema registry (ADR-005), add a transactional outbox and dispatcher per service, idempotent consumers, DLQ and replay.",
    )
    add(
        "High",
        "Data",
        "All services share one PostgreSQL database and one Alembic migration chain; ownership is documentation, not runtime isolation.",
        f"RDS present={has_rds}; tables={len(ownership.get('tables', []))}; owned by {len(table_count)} service codes; one migration chain under backend/migrations.",
        "Adopt database/schema per service (ADR-007), per-service migration jobs and roles; remove cross-service joins; share data through contracts/events.",
    )
    add(
        "High",
        "Storage",
        "Evidence files are written to local disk, so the backend pod is stateful and cannot scale horizontally without shared storage.",
        "backend/app/integrations/storage/local.py uses a local filesystem; S3 bucket exists in Terraform but no S3 adapter is wired.",
        "Implement the S3 adapter with server-side encryption, versioning, signed URLs and lifecycle policy; keep pods stateless.",
    )
    add(
        "High",
        "Scaling",
        "Per-service scaling is not configured; HPA is disabled by default and there is a single backend deployment.",
        f"Helm backend autoscaling.enabled={helm_backend.get('autoscaling', {}).get('enabled')}; dashboard autoscaling.enabled={helm_dashboard.get('autoscaling', {}).get('enabled')}; replicas={helm_backend.get('replicaCount')}; maxReplicas={helm_backend.get('autoscaling', {}).get('maxReplicas')}.",
        "Define per-service scale units, HPA/KEDA policies, resource requests/limits, PDBs, node pools and load tests (vertical and horizontal).",
    )
    add(
        "Medium",
        "Rate limiting",
        "Rate limiting is in-process, so limits reset per replica and cannot protect a distributed service fleet.",
        f"Redis/ElastiCache present={has_redis}; redis hits={len(protocol_terms['redis'])}.",
        "Move rate limits to the gateway or a shared Redis/ElastiCache; add per-tenant and per-route quotas.",
    )
    add(
        "Medium",
        "Observability",
        "OTel hooks exist, but no collector/stack is deployed and there are no per-service RED metrics, traces or SLOs at runtime.",
        "deploy/observability contains rules and dashboards; Helm does not deploy a collector; SLO baseline is a design artifact.",
        "Deploy OTel Collector, per-service dashboards and alerts; propagate trace context through REST, gRPC, events and webhooks.",
    )
    add(
        "Blocker",
        "Gate 0",
        "Gate 0 is NO-GO, so a production microservices rollout cannot start even if the architecture is ready.",
        f"Gate decision={gate.get('decision')}; current_status={gate.get('current_status')}.",
        "Close the two open re-entry criteria (staging deploy/restore, re-score); a sandbox microservices PoC is allowed before that.",
    )
    add(
        "Medium",
        "Contracts/CI",
        "Only the dashboard has a consumer manifest; there are no per-service consumer-driven contract tests.",
        "contracts/consumers contains dashboard.json only; Android parity is checked against ApiModels.kt.",
        "Add Pact (or schema-based) consumer contracts per service and run them in the service pipelines; publish compatibility reports.",
    )
    add(
        "Medium",
        "Workflow consistency",
        "Cross-service workflows (quotation → PO → parts release → invoice) are currently in-process transactions; no saga/compensation runtime exists.",
        "Quotation/PO/release are planned in COM and INV; no saga/orchestrator code or event consumer exists.",
        "Choose choreography (events + idempotency + compensation) or a workflow orchestrator; define compensation for stock, quotation and invoice steps.",
    )

    snapshot = {
        "generated_at": "2026-12-05",
        "services": service_rows,
        "tables_by_service": table_count,
        "events": event_rows,
        "producer_counts": producer_counts,
        "allowed_service_edges": edges,
        "dependency_cycles": edge_cycles,
        "deployment": {
            "compose_services": compose_services,
            "helm_services": ["backend", "dashboard"],
            "backend_replicas": helm_backend.get("replicaCount"),
            "backend_hpa_enabled": helm_backend.get("autoscaling", {}).get("enabled"),
            "dashboard_hpa_enabled": helm_dashboard.get("autoscaling", {}).get("enabled"),
            "terraform_resources": tf_resources,
            "has_kafka": has_msk,
            "has_redis": has_redis,
            "has_s3": has_s3,
            "has_rds": has_rds,
        },
        "protocol_scan": {term: {"count": len(hits), "files": hits[:10]} for term, hits in protocol_terms.items()},
        "gate0": {
            "decision": gate.get("decision"),
            "current_status": gate.get("current_status"),
        },
        "findings": findings,
    }

    (OUT / "microservices-readiness.json").write_text(
        json.dumps(snapshot, indent=2), encoding="utf-8"
    )

    lines: list[str] = []
    lines.append("# Microservices Readiness Snapshot (automated)")
    lines.append("")
    lines.append(f"Generated 2026-12-05 from `architecture/`, `contracts/`, `deploy/`, `infra/` and source scans.")
    lines.append("")
    lines.append("## Service inventory")
    lines.append("")
    lines.append("| Service | Phase | Contract | Ops (registry / contract) | Security schemes | Tables |")
    lines.append("|---|---:|---|---:|---|---:|")
    for row in service_rows:
        schemes = ", ".join(row["security_schemes"]) or "none"
        lines.append(
            f"| {row['code']} — {row['name']} | {row['phase']} | `{row['contract']}` | "
            f"{row['implemented_ops']} / {row['contract_operations']} | {schemes} | {row['tables']} |"
        )
    lines.append("")
    lines.append("## Events by producer")
    lines.append("")
    lines.append("| Producer | Events |")
    lines.append("|---|---:|")
    for producer, count in sorted(producer_counts.items(), key=lambda item: str(item[0])):
        lines.append(f"| {producer} | {count} |")
    lines.append("")
    lines.append("## Deployment facts")
    lines.append("")
    lines.append(f"- Compose services: `{', '.join(compose_services)}`")
    lines.append(f"- Helm services: backend, dashboard; backend replicas={helm_backend.get('replicaCount')}; HPA enabled={helm_backend.get('autoscaling', {}).get('enabled')}")
    lines.append(f"- Terraform resources: {', '.join(tf_resources)}")
    lines.append(f"- Kafka/MSK={has_msk}, Redis/ElastiCache={has_redis}, S3={has_s3}, RDS={has_rds}")
    lines.append(f"- Allowed service edges: {len(edges)}; dependency cycles: {len(edge_cycles)}")
    lines.append("")
    lines.append("## Protocol scan")
    lines.append("")
    lines.append("| Term | Hits | Sample files |")
    lines.append("|---|---:|---|")
    for term, hits in protocol_terms.items():
        sample = ", ".join(f"`{item}`" for item in hits[:3]) or "—"
        lines.append(f"| `{term}` | {len(hits)} | {sample} |")
    lines.append("")
    lines.append("## Findings")
    lines.append("")
    lines.append("| ID | Severity | Area | Finding | Resolution |")
    lines.append("|---|---|---|---|---|")
    for item in findings:
        lines.append(
            f"| {item['id']} | {item['severity']} | {item['area']} | "
            f"{item['finding']} | {item['resolution']} |"
        )
    lines.append("")
    (OUT / "microservices-readiness.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUT / 'microservices-readiness.json'}")
    print(f"Wrote {OUT / 'microservices-readiness.md'}")
    print(f"Services={len(service_rows)} events={len(event_rows)} findings={len(findings)} cycles={len(edge_cycles)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
