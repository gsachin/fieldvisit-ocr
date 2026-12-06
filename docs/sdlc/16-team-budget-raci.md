> **Lens:** PO + TPO · **Decided by:** Business owner (budget/team), PO (scope), TPO (capacity) · **Inputs:** `10-delivery-plan.md` §7–§8, `09-microservices-architecture.md` §12–§14, `12-work-breakdown.csv`, `13-m0-decision-pack.md` · **Status:** PROPOSED — approval required by **2026-12-18** · **Date:** 2026-12-05

# Team, Budget and RACI — IA-11 Approval Pack

**This is an approval pack, not an approved plan.** No names, budget or RACI below are signed. The business owner fills the named owners and signs §8; until then, the 2027-01-04 start is not committed.

## 1. Proposed team model

| Role | FTE | Phase | Responsibility | Named owner |
|---|---:|---|---|---|
| Business owner / PO | 0.5 | All | Scope, priority, M0 decisions, acceptance | __________ |
| BA | 0.5 | M0–R1.2 | Requirements, module docs, UAT scenarios | __________ |
| TPO / delivery lead | 1.0 | All | Plan, gates, dependencies, estimates, status | __________ |
| Architect | 0.5 | All | ADRs, boundaries, contracts, extraction | __________ |
| Backend lead — Squad A | 1.0 | R1.2→extraction | MST/TKT/INV/COM/CMP delivery | __________ |
| Backend engineers — Squad A | 2.0 | R1.2→extraction | Service code, migrations, tests | __________ |
| Backend engineers — Squad B | 2.0 | Platform→extraction | Platform, intake, DOC/NTF/AUD/SUB/RPT | __________ |
| Android engineer | 1.0 | R1.2 | Quote/barcode/availability/PO/offline | __________ |
| Dashboard engineer | 1.0 | R1.2 | Register, inventory, admin views | __________ |
| Platform/SRE | 1.0 | Platform→extraction | Gateway, mesh, Kafka, Redis, S3, observability, on-call | __________ |
| QA engineer | 1.0 | All | Test strategy, golden/offline/load, release gates | __________ |
| Security/legal | 0.2 | All | Threat/DPIA, secrets, GPL, webhook/IdP review | __________ |
| Finance SME | 0.2 | M0/R1.2 | GST, HSN/SAC, templates, reconciliation | __________ |
| **Total** | **10.4** | | | |

**Squad split**

| Squad | Services / scope | Primary |
|---|---|---|
| **Squad A — field service** | MST, TKT, INV, COM, CMP; R1.2 | Backend lead A |
| **Squad B — platform & intake** | GW, RT, IAM, DOC, NTF, AUD, SUB, RPT, ERP-CONN | Backend lead B / Platform |
| Shared | PO, BA, TPO, Architect, QA, Security, Finance | TPO |

## 2. Capacity by phase

| Phase | Dates | FTE | Focus |
|---|---|---:|---|
| M0/M1 decisions | 2026-12-07 → 12-22 | 4–6 | OQ-08/D-06, Gate 0, ADRs, contracts, module docs, backlog, team/budget |
| R1.2 build | 2027-01-04 → 04-30 | 6–7 | Squad A + Android/dashboard/QA; platform in parallel |
| Platform foundation | 2027-01-04 → 03-26 | 4–5 | Squad B + SRE + Architect; service template, gateway, Kafka, S3, observability |
| Leaf extraction | 2027-04-01 → 05-28 | 5–6 | AUD/DOC/NTF; Squad B + SRE |
| Identity/intake | 2027-06-01 → 07-30 | 5–6 | IAM/SUB/MST; both squads |
| Core extraction | 2027-08-02 → 10-29 | 6–8 | TKT/INV/COM/CMP; both squads |
| Read/external | 2027-11-01 → 12-31 | 4–6 | RPT/ERP-CONN; Squad B + finance |

**Holiday capacity:** 2026-12-24 → 2027-01-01 is a change freeze; no delivery commitment. Indian public holidays are excluded from sprint capacity.

## 3. Budget — effort and run-rate

### 3.1 Person-weeks (derived)

| Track | Low | High | Basis |
|---|---:|---:|---|
| R1.2 (`INV`/`COM`/`CMP` + clients) | 20 | 30 | `10-delivery-plan.md` §8; 89 dev-days backlog + QA/design |
| Platform foundation | 10 weeks | 14 weeks | 1 SRE + 0.5 architect + backend support |
| Service extraction | 28 | 56 | 2–4 person-weeks × 14 services |
| ERP/finance connector (conditional) | 8 | 12 | D-06 only |
| Contingency | 15% | 20% | Gate 0, vendor, data quality |

**Pricing:** person-week cost = person-week effort × the blended day rate approved by Finance. The rate is intentionally not invented here; fill it at sign-off. This prevents a misleading total.

### 3.2 Cloud run-rate (Assumed — validate with AWS Pricing Calculator)

| Item | Monthly range (USD) | Assumption |
|---|---:|---|
| EKS control plane + nodes | 700–1,600 | 2–3 node groups, staging + prod |
| Aurora PostgreSQL | 400–1,200 | 2 clusters/schemas, Multi-AZ in prod |
| MSK Serverless + Glue Schema Registry | 200–800 | low event volume, 2k tickets/month |
| ElastiCache Redis | 100–400 | cache/rate limit/realtime presence |
| S3 + CloudWatch + X-Ray + Managed Prom/Grafana | 300–1,000 | evidence, logs, traces, dashboards |
| WAF/ALB/NAT/data transfer | 300–900 | edge + private subnets |
| **Total (staging + prod)** | **2,000–6,000** | exclude support, GSP, ERP licence |

**One-time/vendor:** GSP/e-invoice, ERPNext/Tally support if selected, security review/pen test, legal GPL/DPDP review, device fleet. These are TBD and must be quoted before M1; do not hide them in contingency.

## 4. RACI

| Activity | PO | Finance | Service Ops | Anita IT | Architect | TPO | Backend leads | Platform/SRE | QA | Security |
|---|---|---|---|---|---|---|---|---|---|---|
| OQ-08 SoR matrix | A | R | C | C | R | C | I | I | I | C |
| D-06 billing | A | R | C | C | C | C | I | I | I | C |
| Gate 0 | C | I | I | C | C | A | I | R | C | C |
| Platform ADRs | C | I | I | C | A/R | C | C | R | I | C |
| R1.2 scope/backlog | A | C | R | I | C | R | C | I | C | I |
| INV/COM/CMP delivery | A | C | C | I | C | R | R | C | R | C |
| Platform foundation | I | I | I | C | A | C | C | R | C | C |
| Service extraction | C | I | C | C | A | R | R | R | C | C |
| ERP connector | A | R | C | R | A | C | C | C | C | C |
| Pilot/UAT | A | C | R | C | I | C | C | C | R | C |
| Security/DPDP/GPL | I | I | I | C | C | C | C | C | C | A/R |

R = responsible, A = accountable, C = consulted, I = informed.

## 5. Service ownership and on-call

| Service(s) | Owner squad | On-call |
|---|---|---|
| GW, RT, Kafka, Redis, observability | Squad B / Platform | Platform primary; Architect secondary |
| IAM, DOC, NTF, AUD, SUB | Squad B | Squad B primary; Security secondary for IAM |
| MST, TKT, INV, COM, CMP | Squad A | Squad A primary; TPO secondary |
| RPT | Squad B | Squad B primary |
| ERP-CONN (conditional) | Squad B + Finance | Squad B primary; Finance SME secondary |

**Rule:** no service is extracted without a named owner, runbook, SLO and rollback. On-call rotation is published before the first extraction; platform on-call is never split with R1.2 delivery.

## 6. Funding gate and fallback

- **M1 (2026-12-22):** business owner approves team, person-week budget, cloud run-rate and vendor quotes.
- **If not approved:** R1.2 continues on the modular monolith with the smaller team; service extraction is deferred. Do not half-fund microservices — a partially funded programme produces a distributed monolith.
- **If approved:** Squad B starts 2027-01-04; Squad A starts R1.2 Sprint 0 the same day.

## 7. Assumptions and risks

| Item | Classification | Notes |
|---|---|---|
| 10.4 FTE available from 2027-01-04 | Assumed | Confirm at sign-off; hiring/contractor lead time is not included |
| Cloud range $2,000–6,000/month | Assumed | Validate with AWS Pricing Calculator and actual load |
| Blended day rate | Unknown | Finance fills at sign-off |
| Gate 0 closes by 2026-12-22 | Unknown | If not, production is blocked; sandbox continues |
| Vendor quotes by 2026-12-18 | Assumed | GSP/ERP/security review |
| Key-person risk | Medium | Architect/Platform are single points; cross-train and document |
| Holiday capacity | Known | 2026-12-24 → 2027-01-01 freeze |

## 8. Approval

| Approval | Name | Signature | Date |
|---|---|---|---|
| Business owner / budget | | | |
| PO / scope | | | |
| Finance (rate, cloud, vendor) | | | |
| TPO / delivery capacity | | | |
| Architect / technical feasibility | | | |
| Anita IT / environments | | | |

**Approval means:** team and budget are committed, the RACI is accepted, and the M1 funding gate is passed. It does not approve the ADRs or the M0 business decisions (separate packs).
