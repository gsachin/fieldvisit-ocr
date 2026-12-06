> **Lens:** TPO + SRE · **Decided by:** TPO (gate evidence), SRE (execution) · **Inputs:** `architecture/gate0_reentry.json`, `architecture/gate0_scorecard.json`, `docs/build-brds/delta/36_Infrastructure_as_Code_and_Environments_v1.0.md`, `40_Backup_and_Restore_Test_v1.0.md`, `51_Gate_0_Reentry_Pack_v1.0.md`, `10-delivery-plan.md` · **Status:** OPEN — book 2026-12-11, evidence 2026-12-18, re-score 2026-12-22 · **Date:** 2026-12-05

# Gate 0 Evidence Runbook — Staging Deploy + Managed-Cloud Restore

**This runbook does not claim Gate 0 is passed.** Gate 0 is **60% — NO-GO**; the only open re-entry criterion is staging deploy plus managed-cloud restore evidence, followed by a re-score. Do not fabricate evidence, reuse an old environment, or mark the gate GO without the artifacts below.

## 1. Current gate position

| Item | Status |
|---|---|
| Production decisions | 14/14 signed (conditional) |
| Business decisions | 8/8 signed |
| Service contracts | 12/12 frozen |
| Event families | 22/22 frozen |
| Critical open item | Staging deploy + managed-cloud restore |
| Gate decision | **NO-GO** |
| Re-entry | **NOT READY** — 3 met, 0 partial, 2 open |

## 2. Prerequisites (book by 2026-12-11)

| # | Prerequisite | Owner | Evidence |
|---|---|---|---|
| 1 | Cloud accounts, IAM roles, cost approval | Anita IT / SRE | Account IDs, role ARNs |
| 2 | Staging EKS cluster + RDS PostgreSQL + S3 + secrets | SRE | Terraform apply log |
| 3 | DNS/TLS certificate for staging host | SRE | `curl -I https://staging...` |
| 4 | Container images for backend/dashboard, signed | Platform | Image digests |
| 5 | `SERVICE_API_KEY`, `JWT_SECRET`, `HMAC_*`, DB credentials in Secrets Manager | Security | Secret ARNs (no values) |
| 6 | Synthetic seed data + smoke script | QA | Seed log, smoke output |
| 7 | Restore target instance (separate from staging) | SRE | RDS identifier |
| 8 | Named operator + reviewer | TPO | Calendar invite |

## 3. Execution steps

| # | Step | Command / method | Evidence to capture |
|---|---|---|---|
| 1 | Freeze staging and record revision | `git rev-parse HEAD`; deployment annotation | Commit SHA, image digests |
| 2 | Apply Terraform (staging) | `terraform plan` → two-person apply | Plan/apply log, resource list |
| 3 | Run DB migration | Helm pre-upgrade Job / `alembic upgrade head` | Migration log, current revision |
| 4 | Deploy backend + dashboard | `helm upgrade --install` with pinned values | Helm release revision, rollout status |
| 5 | Health/readiness | `GET /health`, `GET /ready`, `GET /metrics` | HTTP codes, metric sample |
| 6 | API smoke | Login, `/v1/auth/me`, `/v1/centres`, `/v1/tickets`, `/v1/inventory/balances` | HTTP codes, request IDs |
| 7 | Seed synthetic data | `python -m app.cli seed-demo` or import dry-run | Row counts, seed log |
| 8 | Record backup | RDS automated/manual snapshot | Snapshot ID, timestamp, size |
| 9 | Restore to target | Restore snapshot to a new RDS instance | Restore ID, completion time |
| 10 | Verify restore | Row counts, checksums, key tables, login | Comparison report |
| 11 | Measure RPO/RTO | Backup timestamp vs restore completion; data loss window | RPO/RTO numbers |
| 12 | Re-run gate checks | `python scripts/check_gate0_scorecard.py`, `check_gate0_reentry.py` | Output, updated JSON |
| 13 | Re-score Gate 0 | TPO + Architect + Security | Signed re-score record |

**Acceptance:** staging URL reachable; all smoke endpoints 200; restore row counts match within agreed tolerance; RPO ≤ 15 min; RTO ≤ 4 h; re-score **GO** or a documented NO-GO with owner/date.

## 4. Evidence checklist

- [ ] Commit SHA and image digests
- [ ] Terraform plan/apply logs
- [ ] Migration log and Alembic revision
- [ ] Helm release revision and rollout status
- [ ] `/health`, `/ready`, `/metrics` responses
- [ ] API smoke results with request IDs
- [ ] Synthetic seed/import row counts
- [ ] RDS snapshot ID and timestamp
- [ ] Restore instance ID and completion time
- [ ] Row-count/checksum comparison
- [ ] RPO/RTO measurement
- [ ] Gate check outputs and updated scorecard/re-entry JSON
- [ ] Re-score sign-off (GO/NO-GO)

## 5. Abort and rollback

| Condition | Action |
|---|---|
| Terraform plan shows unexpected destructive change | Stop; review with Architect; no apply |
| Migration fails | Roll back to prior revision; do not deploy |
| Smoke test fails | Roll back Helm release; capture logs; fix forward |
| Restore row counts diverge | Stop; do not claim RPO/RTO; investigate |
| Security/secret exposure | Rotate secret; incident runbook; do not record value |
| Time-box exceeded (2026-12-18) | Record NO-GO with remediation owner/date; re-baseline M1 |

**Rollback command:** `helm rollback <release> <revision>`; DB restore only from the verified snapshot with TPO approval.

## 6. Owners and dates

| Role | Name | Responsibility | Date |
|---|---|---|---|
| SRE operator | | Provision, deploy, backup/restore | 2026-12-11 → 12-18 |
| TPO | | Gate evidence, re-score, decision record | 2026-12-22 |
| Architect | | Architecture sign-off | 2026-12-22 |
| Security | | Secrets/DPDP check | 2026-12-22 |
| Anita IT | | Cloud accounts/access | 2026-12-11 |

**If not GO by 2026-12-22:** M1 is re-baselined; no production microservices or pilot release is committed. Sandbox work may continue.
