> **Lens:** PO + TPO + Architect · **Decided by:** PO (scope/priority), TPO (sequencing/feasibility), Architect (platform/migration) · **Inputs:** BRD v2.2, `04-coverage-gap-analysis.md`, `05-modularization.md`, `06-erpnext-feasibility-impact.md`, `08-microservices-dry-run-report.md`, `09-microservices-architecture.md`, `plan-state.md` · **Engagement:** Brownfield · **Date:** 2026-12-05

# Delivery Plan — R1.2, Microservices Foundation and Phased Extraction

## 1. Plan at a glance

| Item | Decision |
|---|---|
| **Business outcome** | Ship R1.2 inventory/commercial capability (part master, availability, quotations with GST, customer PO, parts release, service report) and stand up the microservices platform foundation without blocking revenue delivery |
| **Architecture outcome** | 14 independently deployable services (target) with REST/WebSocket/gRPC/webhook/event contracts, zero-trust security, DB-per-service, per-service scaling; current monolith is the strangler source |
| **ERPNext** | Verdict unchanged: no module replay, no replatform; `ERP-CONN` only if D-06/OQ-08 selects an external finance system |
| **First decision gate** | **M0 — 2026-12-11**: OQ-08, D-06 and OQ-ERP-01 closed or escalated |
| **Second gate** | **M1 — 2026-12-22**: Gate 0 GO, platform ADRs approved, contract security drafted, R1.2 module docs/backlog ready |
| **R1.2 pilot** | **2027-04-30** (build starts 2027-01-04; holiday freeze 2026-12-24…2027-01-01) |
| **Platform foundation** | **2027-03-26** (12 weeks from 2027-01-04) |
| **Full target architecture** | **2027-12-31**, contingency **2028-03-31** |
| **Delivery model** | Two backend squads + platform/SRE + Android + dashboard + QA; R1.2 and platform foundation run in parallel; extraction is leaf-first |
| **Hard constraint** | No production microservices cutover until Gate 0 is GO and DR-01/02/03/08/14 are closed. A sandbox PoC is allowed earlier |

**Immediate next actions are in §2 and in `11-immediate-next-actions.md`. The full work-package table is in `12-work-breakdown.csv`.**

## 2. Immediate next actions — next 5 working days (2026-12-07 → 2026-12-11)

| ID | Action | Owner | Due | Dependency | Output | Acceptance |
|---|---|---|---|---|---|---|
| IA-01 | Fix `DR-17` test environment drift | Backend lead | 2026-12-08 | none | `conftest.py` sets `verification_max_attempts=5`; `.env` aligned with `.env.example`; CI check | `pytest -q` passes with and without a local `.env`; 147 tests |
| IA-02 | Fix `DR-18` Windows path bug | Platform/Backend | 2026-12-09 | none | `.as_posix()` in `scripts/api_contract_registry.py` and `scripts/event_contract_registry.py`; Windows smoke job | Both registry checks pass on Windows and Linux |
| IA-03 | Close **OQ-08** — system of record | PO + Finance | 2026-12-11 | IA-05 | Signed §7.3 ownership matrix; decision-log entry | All 10 data domains have owner, sync direction and conflict rule |
| IA-04 | Close **D-06** — billing/catalogue funding | Business owner + Finance | 2026-12-11 | none | Decision-log entry; R1.2/R3 scope updated | Billing explicitly in or out; if in, e-invoice/GSP scope named |
| IA-05 | Inventory existing ERP/finance estate (**OQ-ERP-01**) | Anita IT/Finance | 2026-12-11 | none | Estate inventory: vendor, version, API, data residency, contract | Option B/D cost and risk re-scored from facts |
| IA-06 | Book and start Gate 0 staging/restore evidence | SRE + TPO | Book 2026-12-11; evidence 2026-12-18; re-score 2026-12-22 | cloud accounts | Staging deploy; managed-cloud restore report; updated gate scorecard | Gate 0 GO, or NO-GO with named remediation owner/date |
| IA-07 | Write platform ADRs | Architect | 2026-12-18 | IA-06 | ADRs: gateway, broker/schema registry, mesh/identity, DB-per-service, realtime, observability, deployment/CI | Signed/conditional ADRs linked in `decision_log.json` |
| IA-08 | Add security schemes to all 12 OpenAPI contracts | Architect/Backend | 2026-12-18 | IA-07 (gateway/OIDC choice) | `components.securitySchemes` + global `security` + scopes | Contract CI passes; generated clients carry auth metadata |
| IA-09 | Write `MOD-03` (Inventory), `MOD-04` (Commercial), `MOD-05` (CMP) module docs | BA/TPO | 2026-12-18 | IA-03/IA-04 | BRD/TRD halves: APIs, data, NFRs, acceptance | Trace to FR-050…FR-064 and `GAP-01`…`GAP-14` |
| IA-10 | Create R1.2 backlog with acceptance criteria | PO/TPO | 2026-12-18 | IA-09 | Epics/stories with Gherkin ACs, estimates, dependencies | Every story cites a BRD requirement; ready for Sprint 0 |
| IA-11 | Approve team, budget and RACI | Business owner | 2026-12-18 | IA-03/IA-04 | Named team, platform budget, RACI | Signed; squads allocated; on-call named |
| IA-12 | Start gateway + service-template spike | Platform | 2027-01-04 → 2027-01-15 | IA-07/IA-11 | Hello-world service: Helm, probes, mTLS, outbox, SLO, CI | Deploys standalone in dev; rollback proven |
| IA-13 | Size and request Kafka/MSK + Redis | SRE/Architect | 2026-12-18 | IA-07 | Sizing, cost, IaC plan | Budget approved; Terraform PR opened |
| IA-14 | Implement S3 storage adapter | Backend | 2027-01-15 | IA-11 | S3 adapter, signed URLs, lifecycle, tests | Evidence upload/download works; local fallback intact |
| IA-15 | Approve pilot/UAT plan | QA/PO | 2027-01-08 | IA-10 | Pilot plan, device matrix, UAT scripts | Approved; dates and owners booked |

**Escalation rule:** if IA-03, IA-04 or IA-06 is not closed by 2026-12-18, the 2027-01-04 start is re-baselined and the business owner is notified the same day. Do not start R1.2 build on an unsigned SoR/billing decision.

## 3. Scope and sequencing

### In scope

| Track | Scope | Why now |
|---|---|---|
| **R1.2 functional** | `INV` part master (price/GST/HSN/category/image/barcode/locations), availability, serials, adjustments; `COM` quotations, GST, PDF, delivery log, customer PO, parts release, register; `CMP` service report/close-job; dashboard/Android changes | Direct revenue and service-report commitments (FR-050…FR-064) |
| **Platform foundation** | Gateway, OIDC/service identity, Kafka/MSK + schema registry, Redis, S3, per-service DB pattern, service template, observability, contract security, CI/CD | Required before any production service extraction |
| **Phased extraction** | AUD/DOC/NTF → IAM/SUB/MST → TKT/INV/COM/CMP → RPT/ERP-CONN | Delivers the microservices target without a big-bang rewrite |
| **Conditional ERP/finance** | `ERP-CONN` design/build if D-06 and OQ-08 select an external finance system | Keeps ERPNext external; no module replay |

### Out of scope
- Full replatform onto ERPNext; ERPNext module extraction.
- General ledger, AP/AR, payroll, supplier procurement, sales orders/dispatch/POS.
- Rewriting the working field core (OCR intake, centre matching, tickets, verification).
- Production microservices cutover before Gate 0 GO.

### Sequencing rationale
1. **Decisions first** (OQ-08/D-06) — they change R1.2 scope and the ERP connector.
2. **Gate 0 first** — it is the standing production gate; staging/restore evidence is the only open critical item.
3. **R1.2 and platform in parallel** — R1.2 ships on the monolith/contract boundary; platform foundation does not block revenue.
4. **Leaf services first** — AUD/DOC/NTF prove the template, mTLS, events and SLOs with low coupling.
5. **Core services later** — TKT/INV/COM/CMP carry transactional risk; extract only after R1.2 stabilizes.
6. **RPT/ERP last** — consumers of stable domain events; ERP only if funded.

## 4. Workstreams

| WS | Workstream | Owner | Primary WPs | Exit |
|---|---|---|---|---|
| WS0 | Governance & decisions | PO/TPO | WP-01…WP-06 | Decisions signed; Gate 0 GO; ADRs; team/budget |
| WS1 | Platform foundation | Architect/Platform | WP-07…WP-16 | Service template, gateway, mTLS, Kafka, Redis, S3, observability, contract security, CI/CD |
| WS2 | R1.2 Inventory (`INV`) | Backend lead | WP-17…WP-20 | Part master, ledger, availability, barcode, import |
| WS3 | R1.2 Commercial (`COM`) | Backend lead | WP-21…WP-25 | Quotation→GST→PDF→customer PO→release→register |
| WS4 | R1.2 Completion (`CMP`) | Backend lead | WP-26…WP-27 | Service report, close-job, verification delivery |
| WS5 | Contracts & events | Architect | WP-28…WP-29 | Registry/snapshot/events updated; consumer tests |
| WS6 | Client surfaces | Android/Dashboard leads | WP-30…WP-31 | Dashboard pages; Android quote/barcode/availability/PO; offline queue |
| WS7 | Data & migration | TPO/BA | WP-32…WP-33 | Import dry-run; reconciliation; cutover playbook |
| WS8 | Quality, security, compliance | QA/Security | WP-34…WP-35 | GST/PDF golden tests, offline replay, DPDP/GPL review |
| WS9 | Service extraction | Architect/Platform | WP-36…WP-39 | 14 services extracted in four phases |
| WS10 | ERP/finance connector | Architect/Finance | WP-40…WP-41 | Conditional connector + reconciliation |
| WS11 | Pilot & change | PO/QA | WP-42…WP-43 | Pilot, training, cutover, hypercare |

## 5. Milestones and gates

| Milestone | Date | Exit evidence | Decision owner |
|---|---|---|---|
| **M0 — Decisions closed** | 2026-12-11 | OQ-08 matrix; D-06 decision; OQ-ERP-01 inventory; IA-01/02 merged | PO + Finance |
| **M1 — Gate 0 GO + plan ready** | 2026-12-22 | Staging deploy/restore evidence; re-scored Gate 0; ADRs; contract security; MOD-03/04/05; R1.2 backlog; team/budget/RACI | TPO + Architect |
| **M2 — Platform spike** | 2027-01-15 | Gateway + service template deploy standalone; S3 adapter; Kafka/Redis IaC approved | Architect + Platform |
| **M3 — Platform foundation + R1.2 beta** | 2027-03-26 | G1 exit; AUD PoC extracted; R1.2 feature complete and in UAT | Architect + TPO |
| **M4 — R1.2 pilot** | 2027-04-30 | G2 exit; pilot release; GST/PDF/offline tests green; service-report compliance ≥98% in pilot | PO + QA |
| **M5 — Leaf services** | 2027-05-28 | AUD/DOC/NTF extracted, reconciled, load-tested | Architect |
| **M6 — Identity/intake + R1.2 production** | 2027-07-30 | IAM/SUB/MST extracted; R1.2 production; inventory variance <3% in pilot | TPO + PO |
| **M7 — Core services** | 2027-10-29 | TKT/INV/COM/CMP extracted; quotation→PO→release→invoice saga verified | Architect |
| **M8 — Target architecture** | 2027-12-31 | RPT/ERP-CONN; all 14 deployables; Gate review; SLOs met at 2× NFR-10 | PO + Architect |
| **Contingency** | 2028-03-31 | If M5–M8 slip, re-baseline; monolith remains the fallback | PO |

## 6. Timeline

```mermaid
gantt
  title Anita delivery plan (indicative; re-baseline after M1)
  dateFormat YYYY-MM-DD
  axisFormat %b %d
  section Decisions
  OQ-08 / D-06 / OQ-ERP-01          :d1, 2026-12-07, 2026-12-11
  Gate 0 staging + restore + rescore :d2, 2026-12-07, 2026-12-22
  ADRs / contracts / module docs     :d3, 2026-12-07, 2026-12-22
  Holiday freeze                     :d4, 2026-12-24, 2027-01-01
  section R1.2
  Sprint 0 (schema/API/UI/test)      :r0, 2027-01-04, 2027-01-15
  INV + COM + CMP build              :r1, 2027-01-18, 2027-03-26
  UAT + pilot                        :r2, 2027-03-29, 2027-04-30
  Production rollout                 :r3, 2027-05-03, 2027-07-30
  section Platform
  Foundation (gateway/kafka/redis/S3):p1, 2027-01-04, 2027-03-26
  Service template + AUD PoC         :p2, 2027-03-01, 2027-03-26
  Leaf extraction AUD/DOC/NTF        :p3, 2027-04-01, 2027-05-28
  IAM/SUB/MST extraction             :p4, 2027-06-01, 2027-07-30
  TKT/INV/COM/CMP extraction         :p5, 2027-08-02, 2027-10-29
  RPT/ERP-CONN                       :p6, 2027-11-01, 2027-12-31
```

### 6.1 R1.2 sprint map (2-week sprints)

| Sprint | Dates | Backend | Android / Dashboard | QA / contracts |
|---|---|---|---|---|
| S0 | 2027-01-04 → 01-15 | Schema/API design; contract drafts | UI flows; offline queue design | Test plan; GST fixtures; contract tests |
| S1 | 01-18 → 01-29 | INV part master; COM quotation model | Material list shell; quote screen | Contract tests; migration tests |
| S2 | 02-01 → 02-12 | INV ledger/locations; GST calculation | Material detail; GST display | GST golden tests; ledger tests |
| S3 | 02-15 → 02-26 | Availability/barcode; quotation PDF/delivery | Barcode scan; PDF share | PDF snapshots; barcode tests |
| S4 | 03-01 → 03-12 | Customer PO/release; service report | PO capture; report download | PO/release E2E; report gate |
| S5 | 03-15 → 03-26 | Register/import; integration hardening | Register filters; import UI | Import dry-run; contract CI |
| S6 | 03-29 → 04-09 | UAT fixes; security findings | UAT fixes | UAT; security review |
| S7 | 04-12 → 04-23 | Performance/offline hardening | Offline replay on device | Load/offline tests |
| S8 | 04-26 → 04-30 | Pilot go/no-go | Pilot build | Pilot exit criteria |

### 6.2 Platform sprint map

| Sprint | Dates | Focus | Exit |
|---|---|---|---|
| P0 | 2027-01-04 → 01-15 | Gateway + service-template spike | Standalone hello-world service |
| P1 | 01-18 → 01-29 | OIDC, mTLS/SPIFFE, per-service DB pattern | Auth + DB isolation proven |
| P2 | 02-01 → 02-12 | Kafka/MSK, schema registry, outbox | Event replay + DLQ demo |
| P3 | 02-15 → 02-26 | Redis, S3 adapter, observability | Distributed limit + evidence storage + trace |
| P4 | 03-01 → 03-12 | CI/CD, image signing, contract security | One-command deploy/rollback; 12/12 contracts secure |
| P5 | 03-15 → 03-26 | AUD PoC extraction; G1 review | AUD extracted; G1 exit |

## 7. Team, RACI and capacity

**Assumed team (confirm at IA-11):** 1 PO (0.5 FTE), 1 BA (0.5), 1 TPO/delivery lead (1), 1 Architect (0.5), 2 backend squads × 2 developers (4), 1 Android (1), 1 dashboard (1), 1 platform/SRE (1), 1 QA (1), security/legal (0.2), finance SME (0.2).

| Activity | PO | Finance | Service Ops | Anita IT | Architect | TPO | Backend | Platform | QA | Security |
|---|---|---|---|---|---|---|---|---|---|---|
| OQ-08 SoR matrix | A | R | C | C | R | C | I | I | I | C |
| D-06 billing | A | R | C | C | C | C | I | I | I | C |
| Gate 0 | C | I | I | C | C | A | I | R | C | C |
| Platform ADRs | C | I | I | C | A/R | C | C | R | I | C |
| R1.2 scope/backlog | A | C | R | I | C | R | C | I | C | I |
| Platform build | I | I | I | C | A | C | C | R | C | C |
| Service extraction | C | I | C | C | A | R | R | R | C | C |
| ERP connector | A | R | C | R | A | C | C | C | C | C |
| Pilot/UAT | A | C | R | C | I | C | C | C | R | C |

**Capacity rule:** each squad has one on-call owner per service; no service is extracted without a named owner, runbook and rollback. Platform/SRE is not split across R1.2 delivery.

## 8. Budget and effort

| Track | Effort | Calendar | Ongoing |
|---|---|---|---|
| R1.2 (`INV` + `COM` + `CMP` + clients) | 20–30 person-weeks | 2027-01-04 → 2027-04-30 | product squad |
| Platform foundation | 10–14 weeks (1 platform/SRE + 0.5 architect + backend support) | 2027-01-04 → 2027-03-26 | 1–2 FTE platform |
| Service extraction | 2–4 person-weeks per service × 14 | 2027-04 → 2027-12 | 2–3 squads |
| ERP/finance connector (conditional) | 8–12 person-weeks + vendor | R3, after D-06 | 0.25–0.5 FTE reconciliation |
| Total target | — | **9–15 months** | **1–2 FTE platform** |

**Funding gate:** if the platform budget/team is not approved at **M1 (2026-12-22)**, fall back to the modular-monolith delivery for R1.2 and defer extraction; the target architecture remains documented. Do not half-fund a microservices programme — it produces a distributed monolith.

## 9. Critical path and dependencies

```mermaid
flowchart LR
  A["M0 Decisions<br/>OQ-08 / D-06"] --> B["M1 Gate 0 GO<br/>ADRs + contracts"]
  B --> C["Platform foundation<br/>gateway / identity / Kafka / S3"]
  B --> D["R1.2 build<br/>INV / COM / CMP"]
  C --> E["Service template + AUD PoC"]
  E --> F["Leaf extraction<br/>AUD / DOC / NTF"]
  F --> G["IAM / SUB / MST"]
  G --> H["TKT / INV / COM / CMP"]
  D --> I["R1.2 pilot"]
  I --> J["R1.2 production"]
  H --> K["RPT / ERP-CONN"]
  J --> K
```

**Dependencies that can stop the plan**
- OQ-08/D-06 unsigned → R1.2 scope and ERP connector blocked.
- Gate 0 NO-GO → production cutover blocked; sandbox only.
- Platform budget/team not approved → extraction deferred.
- Cloud accounts/staging unavailable → Gate 0 and platform blocked.
- Data extract/import quality → R1.2 pilot blocked.
- Security/DPDP/GPL sign-off → production blocked.

## 10. Risks and mitigations

| ID | Risk | Impact | Mitigation | Owner |
|---|---|---|---|---|
| R-01 | Gate 0 slips past 2027-01-15 | Production and pilot blocked | Book staging/restore now; weekly gate review; escalate to business owner | TPO/SRE |
| R-02 | OQ-08/D-06 delayed | R1.2 scope and ERP path blocked | IA-03/04; decision deadline 2026-12-11; escalate 12-18 | PO/Finance |
| R-03 | Platform funding/team not approved | Extraction stops; distributed-monolith risk | M1 funding gate; fallback to modular monolith; no half-funding | Business owner |
| R-04 | Distributed monolith | Microservices fail to deliver independence | DB-per-service, no shared tables, async-first, architecture tests | Architect |
| R-05 | Data inconsistency | Wrong stock/invoice | Outbox, idempotency, saga, reconciliation, no 2PC | Backend lead |
| R-06 | Corporate ERPNext mandate | Scope churn | Option B PoC against §7.3 matrix; no derail of R1.2 | PO/Architect |
| R-07 | Holiday capacity | Dec milestones slip | Front-load IA-01…IA-11; freeze 12-24→01-01 | TPO |
| R-08 | Vendor/procurement delay (Kafka/Redis/GSP) | Platform/R3 delay | IaC + cost approval by 12-18; managed defaults | SRE |
| R-09 | Data quality/import | Pilot failure | Dry-run, error rows, master-data owner, reconciliation | BA/TPO |
| R-10 | DPDP/GPL/security finding | Production blocked | Security review in WS8; GPL legal review; DPIA update | Security/Legal |
| R-11 | Test environment drift (`DR-17`) | False red/green | Hermetic fixture + CI check | Backend lead |
| R-12 | Windows validator bug (`DR-18`) | False failures for Windows devs | `.as_posix()` + Windows CI smoke | Platform |

## 11. Quality, security and compliance gates

| Gate | Evidence | Blocks |
|---|---|---|
| Contract CI | registry/snapshot/event/consumer/parity checks | Any API/event change |
| GST/PDF golden tests | intra/inter-state, rounding, paise, PDF snapshots | COM release |
| Inventory ledger tests | negative stock, override, serials, holds, reconciliation | INV release |
| Offline replay | 1,000-action idempotency, restart, conflict surfacing | Android release |
| Security review | OIDC/scopes, mTLS, secrets, webhook HMAC, PII scan | Platform/production |
| DPDP/DPIA | notice, consent, retention, deletion | Pilot |
| GPL/trademark | legal opinion if ERPNext distributed/embedded | ERP-CONN |
| Load/chaos | 2× NFR-10 for 1 hour; broker/DB/provider failure | Extraction gate |
| Gate 0 re-score | staging deploy + restore + re-score | Production |

## 12. Change control and reporting

- **Weekly:** delivery stand-up (TPO), platform/SRE review, risk log update.
- **Fortnightly:** PO/Finance decision review; scope changes only via change request.
- **Monthly:** steering review against milestones M0–M8; re-baseline if a gate slips >2 weeks.
- **Decision log:** every OQ/ADR/scope change recorded in `architecture/decision_log.json` or the plan's change log.
- **RAID:** risks in §10; assumptions in `00-product-intent.md`; issues raised same day; dependencies in §9.
- **Reporting:** one-page status: milestone, gate, burn-up, top 3 risks, decisions needed.

## 13. Traceability

| Plan item | Source |
|---|---|
| R1.2 `INV` | BRD FR-023–025, FR-050–054; `GAP-01`…`GAP-04`, `GAP-10`; `MOD-03` |
| R1.2 `COM` | BRD FR-055–FR-060; `GAP-05`…`GAP-07`, `GAP-14`; `MOD-04` |
| R1.2 `CMP` | BRD FR-027/028, FR-062–FR-064; `GAP-08`; `MOD-05` |
| Platform foundation | `09-microservices-architecture.md` §9–§12; `DR-01`…`DR-14` |
| Contract security | `DR-04`; `08` §4 |
| Events/outbox | `DR-08`; `GAP-12` |
| DB-per-service | `DR-09`; ADR-007 |
| S3/stateless | `DR-10` |
| Scaling | `DR-11`; NFR-10 |
| Observability | `DR-13`; NFR-13 |
| ERP connector | `06` §7.3; IN-09; OQ-08; D-06 |
| Gate 0 | `DR-14`; `architecture/gate0_reentry.json` |
| Test fixes | `DR-17`, `DR-18`; `08` §2 |

## 14. Definition of done per phase

| Phase | Done when |
|---|---|
| M0 | Decisions signed; IA-01/02 merged; no open blocker for planning |
| M1 | Gate 0 GO or documented remediation; ADRs signed; contracts secure; MOD-03/04/05 and backlog approved; team/budget/RACI signed |
| M2 | Gateway + service template deploys standalone; S3 adapter works; Kafka/Redis plan approved |
| M3 | Platform foundation G1 exit; R1.2 feature complete; UAT started |
| M4 | R1.2 pilot exit; GST/PDF/offline tests green; service-report compliance ≥98% |
| M5 | AUD/DOC/NTF extracted and reconciled; load test passes |
| M6 | IAM/SUB/MST extracted; R1.2 production; inventory variance <3% |
| M7 | TKT/INV/COM/CMP extracted; quotation→PO→release→invoice saga verified |
| M8 | All 14 deployables; SLOs at 2× load; Gate review PASS; monolith read-only/retired |

## 15. Next after this plan

1. Execute IA-01…IA-15 (see `11-immediate-next-actions.md`).
2. Produce Stage 8 module docs (`MOD-03`, `MOD-04`, `MOD-05`) and Stage 9 stories from the R1.2 backlog.
3. Re-run the validator after the module/story tree exists; the current 11 validator failures are the expected missing full-plan artifacts (`01`, `02`, `03`, `06-architecture`, `08-coverage-verification`), not plan defects.
