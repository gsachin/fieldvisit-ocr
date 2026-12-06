> **Lens:** BA + TPO + PO · **Decided by:** TPO (feasibility), PO (scope gaps) · **Inputs:** BRD v2.2 (FR-001…FR-068, NFR-01…NFR-13, IN-01…IN-11), live code map, contract/event registries, user-provided ERPNext module list · **Engagement:** Brownfield · **Uses:** BRD-01 … BRD-13 (defined in `01-brd.md`) · **Defines:** GAP-01 … GAP-15, CV-01 … CV-08

# Coverage & Gap Analysis — ERPNext Module Fit (scoped feasibility)

## 1. Method

Each ERPNext module named in the user's brief was mapped to (a) the BRD requirement group it could serve and (b) the Anita capability that exists or is already planned. Coverage is classified as:

- **Covered** — Anita already implements the need.
- **Planned** — the need is specified and the module/contract is already in the roadmap.
- **Partial** — some pieces exist, but material gaps remain.
- **Not applicable** — no BRD requirement and no operational need.
- **Semantics mismatch** — the ERPNext feature addresses a different business problem.

The analysis deliberately tests the pasted ERPNext advice ("core set is Stock, Buying, Selling, Accounting, Quality, Maintenance, Support plus India Compliance") against the actual BRD. Where they disagree, the BRD wins and the conflict is logged as `CV-xx`.

## 2. Requirement groups (study-local aliases for the existing BRD)

The project BRD uses `FR-xx` identifiers, not `BRD-xx`. For this scoped study, the 13 requirement groups below are aliased as `BRD-01`…`BRD-13` so coverage can be stated without inventing new requirements. Each alias maps to existing BRD requirement IDs.

| ID | Requirement group | Existing BRD IDs |
|---|---|---|
| BRD-01 | Access, users and roles | FR-002, FR-037–FR-039 |
| BRD-02 | Centre and address master | FR-001, FR-003–FR-012, FR-040–FR-041 |
| BRD-03 | Equipment and installed base | FR-013–FR-016 |
| BRD-04 | Tickets, identifiers and service workflow | FR-017–FR-022, FR-042–FR-047, FR-049 |
| BRD-05 | Visit execution and observations | FR-048 |
| BRD-06 | Materials and inventory | FR-023–FR-025, FR-050–FR-054 |
| BRD-07 | Quotation, customer PO and billing | FR-055–FR-061 |
| BRD-08 | Completion, verification and service report | FR-027–FR-028, FR-062–FR-064 |
| BRD-09 | Feedback and equipment history | FR-026, FR-029 |
| BRD-10 | Dashboard, reports and audit viewer | FR-030, FR-035, FR-065 |
| BRD-11 | Website catalogue | FR-031–FR-032 |
| BRD-12 | Administration and configuration | FR-036, FR-068 |
| BRD-13 | Platform, audit, notifications and offline | FR-033–FR-034, FR-066–FR-067 |

## 3. Requirement Coverage Matrix

| BRD | Requirement group | Anita today | Best ERPNext candidate | Coverage verdict | Gap / decision |
|---|---|---|---|---|---|
| BRD-01 | Access, users, roles | JWT + service key; users/roles/teams; 6 seeded roles | HRMS / Frappe users | **Covered** | No ERPNext adoption; HR/payroll remains external |
| BRD-02 | Centre and address master | Centre/address master, change requests, duplicate matching, CRM-ID fields planned | CRM | **Partial** | Keep `MST`; CRM IDs are identifiers, not a CRM product (`GAP-01` not applicable; see CV-04) |
| BRD-03 | Equipment and installed base | Equipment register with serial, warranty, install date; CRM ID/contract/SW fields planned | Assets | **Partial** | Extend equipment fields; depreciation is finance (`GAP-09` adjacent) |
| BRD-04 | Tickets, identifiers, service | Full lifecycle, approval, events, assignment/reassignment planned | Support / Maintenance | **Covered / partial** | Keep `TKT`; add PMS/AMC schedules (`GAP-09`) |
| BRD-05 | Visit execution and observations | JSON checklist on service types; observations not structured | Quality (wrong semantics) | **Partial** | Build structured checklists in `TKT`/`CMP`; do not use ERPNext Quality (CV-03) |
| BRD-06 | Materials and inventory | Materials, per-ticket ledger, derived balances; no price/GST/HSN/barcode/locations/serials | Stock | **Partial** | Extend `INV` (`GAP-01`…`GAP-04`, `GAP-10`) |
| BRD-07 | Quotation, customer PO, billing | `COM` contract planned; no models; billing optional | Selling / Accounting / India Compliance | **Planned / conditional** | Build `COM`; finance integration only if D-06 (`GAP-05`…`GAP-08`, `GAP-13`, `GAP-14`) |
| BRD-08 | Completion, verification, service report | Verification service, completion gate; service report absent | Quality / Support | **Partial** | Build `CMP` service report (`GAP-08`) |
| BRD-09 | Feedback and equipment history | Feedback fields on tickets; equipment history service | CRM / Support | **Covered** | Keep `TKT`/`CMP`; no ERPNext |
| BRD-10 | Dashboard, reports, audit viewer | Operational dashboard; reports/exports/audit viewer planned | Insights (separate app) | **Partial** | Extend `RPT`; do not adopt a BI suite for R2 |
| BRD-11 | Website catalogue | Not built; `RPT` planned | Website/Portal (ERPNext) | **Planned** | Keep catalogue sync in `RPT`; ERPNext portal does not fit the marketing site (R3) |
| BRD-12 | Administration and configuration | Partial approval rules, ticket types, masters; no CRUD for rules | Frappe config | **Partial** | Build config APIs in `MST`/`TKT`; no ERPNext |
| BRD-13 | Platform, audit, notifications, offline | Audit/idempotency implemented; notification dispatcher missing; offline queue not wired | Frappe scheduler/workers | **Partial** | Build outbox/notification foundation (`GAP-12`, `GAP-15`); offline stays Android |

## 4. ERPNext module view

| ERPNext module | BRD groups it could touch | Coverage verdict | Decision |
|---|---|---|---|
| Stock | BRD-06 | Partial | Extend `INV`; ERPNext adds valuation/batches/warehouses the BRD does not require |
| Buying | None — BRD-07 is a **customer** PO | Not applicable | Do not adopt (CV-01) |
| Selling | BRD-07 | Planned, partial fit | Build `COM`; ERPNext order-to-delivery is over-scoped |
| Accounting | BRD-07 (FR-061 only, optional) | Not applicable now | External finance integration only if D-06 |
| Quality | BRD-05, BRD-08 | Semantics mismatch | Field checklists in `TKT`/`CMP`; not goods inspection (CV-03) |
| Maintenance | BRD-04 | Partial | PMS/AMC schedules in `TKT`; no second visit engine (CV-05) |
| Support | BRD-04, BRD-09 | Covered | Keep `TKT` |
| CRM | BRD-02 | Partial | Keep `MST`; no pipeline (CV-04) |
| Projects | None | Not applicable | Do not adopt |
| HRMS | BRD-01 (users/teams only) | Not applicable | Do not adopt |
| India Compliance | BRD-07 (GST; e-invoice only if billing) | Partial, conditional | GST in `COM`; GSP/India Compliance if D-06 (CV-06) |
| Assets | BRD-03 | Partial | Extend equipment; no depreciation |
| Manufacturing / Subcontracting / POS | None | Not applicable | Do not adopt |
| Website / Portal | BRD-11 | Not applicable | Keep controlled catalogue sync in `RPT`; no customer portal or e-commerce |

## 5. Actor Coverage

| Actor | Need | Covered by | ERPNext fit | Residual gap |
|---|---|---|---|---|
| Field engineer | Offline capture, materials, quotation at site | Android + `TKT`/`INV`/`COM` | None (server-only ERP) | Offline queue (R1.1), quote/barcode screens |
| Reporting manager | Approve tickets, quotations, discounts | `TKT` approval + `COM` workflow | Partial | Quotation/PO approval rules (`GAP-07`) |
| Inventory / stores | Part master, availability, movements, negative-stock control | `INV` | Partial | Commercial fields, locations, serials, holds (`GAP-01`…`GAP-04`) |
| Master-data admin | Centres, equipment, models, CRM IDs, imports | `MST` | Partial | CRM IDs, import/dry-run (`GAP-11`) |
| Finance / commercial | GST rates, HSN/SAC, pricing, invoices | `COM`; external finance if D-06 | Strong for accounting, weak for field quotation | GSTIN/HSN, finance integration (`GAP-14`, `GAP-13`) |
| Customer / hospital | Quotation, service report, verification code | `COM`, `CMP`, notification delivery | None | Delivery channel (`GAP-15`) |
| Anita IT / delivery | Operate, upgrade, integrate | Existing stack + `MOD-06` | Strong if a single ERP is mandated | Outbox/identity/ops if Option B |

## 6. Contradiction Detection

| ID | Contradiction | Evidence | Resolution |
|---|---|---|---|
| CV-01 | The pasted ERPNext overview names Buying, Selling and Accounting as "your core set"; the BRD has **no supplier procurement**, **no accounting**, and limits Selling to site quotations and customer PO | BRD §4.2 (ERP/CRM/inventory integration out of scope until SoR confirmed), §7.7–7.8, IN-09 | Treat the overview as a generic ERP pitch, not Anita's scope. Build the R1.2 slice only |
| CV-02 | "Modules are standard apps" is read as "modules are independently deployable"; in ERPNext, Stock/Selling/Accounting are module folders inside one Frappe app sharing one MariaDB, Redis and worker pool | User-provided architecture; ERPNext v16 docs | A single ERPNext module cannot be extracted as a standalone service; "replay" means reimplement |
| CV-03 | ERPNext **Quality** means incoming/outgoing goods inspection; Anita's quality requirement is field-service checklists and customer-verified completion | BRD FR-027/028/048; ERPNext docs | Semantics mismatch; build field checklists in `TKT`/`CMP` |
| CV-04 | ERPNext **CRM** means leads/opportunities/campaigns; Anita's "CRM ID" is an imported customer/centre identifier, not a CRM product | BRD §5.5; repo-wide search found no CRM integration | Keep `MST`; do not introduce a CRM product |
| CV-05 | ERPNext **Maintenance** schedules asset visits; Anita already executes visits as tickets with approval, materials and verification | BRD §6.4, §7.5; `tickets` table | Adding ERPNext Maintenance would create two execution systems |
| CV-06 | ERPNext **India Compliance** targets GST invoicing/e-invoice/e-way bill; Anita needs GST **quotation** maths and templates now, e-invoice only if billing is funded | BRD FR-055–FR-061; India Compliance v16 docs | GST in `COM` now; GSP/India Compliance conditional on D-06 |
| CV-07 | "Custom apps leave core untouched, so upgrades stay clean" is true only at the source-tree level; custom DocTypes, Client/Server Scripts, hooks and print formats are still upgrade surface | User-provided architecture; ERPNext v16 release notes | If ERPNext is adopted, budget upgrade regression testing every release |
| CV-08 | ERPNext v16 requires Python 3.14, Node 24 and MariaDB 11.8; Anita runs Python/FastAPI, PostgreSQL 16 and Next.js | ERPNext v16 release notes; `deploy/local/docker-compose.dev.yml` | A hybrid adds a second runtime and a second skill set, not a library |

## 7. Gap List

| ID | Gap | Requirement | Current evidence | Decision | Owner lens |
|---|---|---|---|---|---|
| GAP-01 | Part master lacks sale price, GST rate, HSN/SAC, category, image, barcode, minimum level | FR-051 | `backend/app/db/models/inventory.py` — `materials` has code/name/unit/default location only | Extend `INV` schema + validation | TPO |
| GAP-02 | No stock-location master; location is a free/default string | FR-025, FR-051 | `materials.default_location`; transaction `stock_location` string | Add location reference data; keep per-engineer locations | TPO |
| GAP-03 | Balances are derived on every read, not materialised; no explicit availability view for "new for replacement" vs "used/collected" | FR-050, FR-054 | `backend/app/services/inventory.py` derived balances | Start derived; materialise only if measured latency demands | TPO |
| GAP-04 | Material transactions lack part serial number and commercial links; negative-stock override is not a recorded authorisation | FR-024, FR-025 | `inventory_transactions` table | Add columns + audit | TPO |
| GAP-05 | No quotation, quotation lines, GST calculation, numbering, status machine, PDF or delivery log | FR-055, FR-056, FR-058, FR-059 | `COM` contract exists; no models/services | Build `COM` in R1.2 | BA/TPO |
| GAP-06 | No customer PO capture, PO lines, document evidence or PO-linked parts release | FR-057 | None | Build `COM` PO slice | BA/TPO |
| GAP-07 | No configurable approval workflow for quotations/POs; `approval_rules` has no CRUD API | FR-060 | `backend/app/db/models/control.py:32` | Add workflow config + decisions | TPO |
| GAP-08 | No service report record or PDF | FR-063 | `CMP` planned; no `service_reports` table | Add `CMP` service-report slice in R1.1/R1.2 | BA/TPO |
| GAP-09 | No PMS/AMC schedule that creates preventive tickets | FR-042–FR-047 | Only seeded `amc` service type | Add schedule entity + scheduler job | TPO |
| GAP-10 | No barcode/QR lookup | FR-053 | None | Add `/v1/materials/by-barcode/{code}` + Android scanner | TPO |
| GAP-11 | No controlled bulk import for prices, GST, HSN, opening stock | FR-068 | Import templates and dry-run exist as documents only | Build import batch + dry-run API | TPO |
| GAP-12 | No event publisher and no outbox dispatcher; notification outbox never advances to sent | NFR-03, FR-033 | `backend/app/services/notifications.py`; event contracts are `draft`/`blocked` | Build generic outbox dispatcher before any external integration | Architect |
| GAP-13 | No finance/accounting integration | IN-09, OQ-08 | Explicitly "not planned" in BRD | Conditional on D-06; integrate, don't build | PO/Architect |
| GAP-14 | No GSTIN/PAN capture, place-of-supply logic or e-invoice readiness | FR-057, FR-058, FR-061 | None | Add to `COM`; GSP integration only if billing | BA/TPO |
| GAP-15 | Verification code exists but no delivery channel or acknowledgement | FR-027, FR-067 | `backend/app/services/verification.py`; notifications stubbed | Build notification delivery in R1.1/R2 | TPO |

## 8. Discovery Challenge (self-invalidation attempt)

| Question | Answer | Effect on recommendation |
|---|---|---|
| What if Anita already runs ERPNext for finance? | The hybrid becomes materially cheaper: reuse the existing site, users, chart of accounts and GST setup | Add conditional branch B; still do not move field-service masters or tickets into ERPNext |
| What if D-06 funds billing with e-invoicing? | Finance integration becomes mandatory in R3 | Recommendation already includes a finance adapter; choose ERPNext Accounts vs Tally/Zoho on existing estate, not on module breadth |
| What if volume grows 10×? | 20,000 tickets/month is still modest; PostgreSQL and two backend replicas have headroom | Volume is not a reason to adopt ERPNext; it is a reason to materialise balances and add indexes |
| What if statutory stock valuation or multi-warehouse is required? | Neither is in BRD v2.2; it would be a new requirement | Revisit ERPNext Stock only if finance requires moving-average/FIFO valuation or bonded warehouses |
| What if the team has no Frappe skill? | Hybrid needs Frappe/MariaDB/bench operations and upgrade discipline | Strengthens Option C; hybrid effort/risk rises |
| What if offline capture is mandatory? | Already is (NFR-03, FR-066); ERPNext is server-side and cannot serve the field client offline | Android must always talk to Anita, never directly to ERPNext |
| What if the contract freeze forbids new commercial events? | The events `quotation.issued`, `quotation.approved`, `po.received`, `parts.released` already exist and are frozen pending D-03 | Use them; do not invent a parallel ERPNext event vocabulary |

## 9. Iteration Log

| Iteration | What changed | Result |
|---|---|---|
| 1 | Mapped 14 ERPNext modules against BRD groups and live schema; found 15 gaps and 8 contradictions | The ERPNext overlap is narrower than the pasted advice; re-scoped the study to R1.2 + conditional finance |
| 2 | Cross-checked contracts/events, ADRs, deployment and Android reality; added gaps for outbox, identity, upgrade surface, offline queue | Verdicts unchanged; added integration-foundation prerequisites (`GAP-12`) and hybrid-only impacts |
| 3 | Tested the recommendation against existing-ERPNext, billing-funded, 10× volume and multi-warehouse scenarios | Recommendation holds with explicit decision triggers; no new blocking gap |

## 10. MVP Scope Coverage

| MVP item | Traceability | Where covered | Evidence |
|---|---|---|---|
| Module fit against BRD and live code | BRD-01…BRD-13 | §3, §4 | Requirement and module matrices |
| Options: replatform, hybrid, standalone, finance integration | BRD-06, BRD-07 | `06-erpnext-feasibility-impact.md` §6 | Options A–D with scoring |
| Required changes and impact analysis | BRD-06, BRD-07, BRD-13 | `06-erpnext-feasibility-impact.md` §8, §9 | Impact matrix + CHG register |
| Risks and effort bands | BRD-07, BRD-13 | `06-erpnext-feasibility-impact.md` §8.11, §10 | Effort table + RISK register |
| Decision triggers for revisiting ERPNext | BRD-07 | `06-erpnext-feasibility-impact.md` §1, §11 | Trigger table + phases |
| R1.2 `INV` part-master and availability slice | BRD-06 | §7 GAP-01…GAP-04, GAP-10 | Gap decisions + `06` §9 |
| R1.2 `COM` quotation, GST, customer PO and release slice | BRD-07 | §7 GAP-05…GAP-07, GAP-14 | Gap decisions + `06` §9 |
| `CMP` service report and close-job | BRD-08 | §7 GAP-08 | Gap decision + `06` §9 |
| `MOD-06` outbox/dispatcher foundation | BRD-13 | §7 GAP-12; `05-modularization.md` | Gap decision + module boundary |
| Contract, dashboard and Android changes | BRD-07, BRD-13 | `06-erpnext-feasibility-impact.md` §8.2, §8.7, §8.8 | Impact analysis |

## 11. Freeze Decision

**STATUS: COMPLETE** — scoped feasibility.

Freeze conditions met:
- Every named ERPNext module has a verdict (§4).
- Every BRD requirement group has a coverage row (§3).
- Every gap carries a decision or an explicit trigger (§7).
- Every contradiction has evidence and a resolution (§6).
- The Discovery Challenge was answered (§8).
- The remaining unknowns (`OQ-08`, `D-06`, existing finance stack, multi-warehouse need) are decision inputs with named owners in `06-erpnext-feasibility-impact.md` §10.2, not analysis gaps.

## 12. Gate check for this scoped engagement

| Gate | Result | Evidence |
|---|---|---|
| G1 Context understood | PASS | Stage 0 block in `00-product-intent.md` |
| G2 Requirements discovered | PASS (reused) | BRD v2.2 is the requirements baseline; 68 FRs, 13 NFRs; groups aliased in §2 |
| G3 Use cases discovered | N/A | Existing BRD/HLD; this is a decision study, not a new product plan |
| G4 Data/state analysis | PASS (scoped) | Module coverage + data mapping in `06-erpnext-feasibility-impact.md` §8 |
| G5 Coverage | PASS | Every requirement group and ERPNext module has a verdict |
| G6 Gaps resolved/accepted | PASS | 15 gaps carry a decision; conditional gaps name the trigger |
| G7 Architecture traceable | PASS | Recommended and hybrid architectures in §7; impact in §8 |
| G8/G9 Stories/tests | N/A | No implementation plan produced |
| G10 Final validation | PASS (scoped) | Structural validator run; full-plan checks not applicable |

## Appendix A — Requirement group mapping

The canonical definitions live in `01-brd.md`. This study maps them to the existing BRD FRs: BRD-01 → FR-002/037–039; BRD-02 → FR-001/003–012/040–041; BRD-03 → FR-013–016; BRD-04 → FR-017–022/042–047/049; BRD-05 → FR-048; BRD-06 → FR-023–025/050–054; BRD-07 → FR-055–061; BRD-08 → FR-027–028/062–064; BRD-09 → FR-026/029; BRD-10 → FR-030/035/065; BRD-11 → FR-031–032; BRD-12 → FR-036/068; BRD-13 → FR-033–034/066–067.
