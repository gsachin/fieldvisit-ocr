> **Lens:** PO + Finance + Architect · **Decided by:** PO/Finance (business decisions), Architect (technical options) · **Inputs:** `10-delivery-plan.md`, `06-erpnext-feasibility-impact.md` §7.3, BRD v2.2 OQ-08/D-06/OQ-21, `08-microservices-dry-run-report.md` · **Status:** OQ-08 **SIGNED 2026-12-13 — Option A** · D-06 **SIGNED 2026-11-27 — Option A (no billing)** · OQ-ERP-01 **ANSWERED 2026-12-13 — ERPNext** · **Date:** 2026-12-13 (D-06 reconciliation 2026-12-12)

# M0 Decision Pack — OQ-08, D-06, OQ-ERP-01

**OQ-08 and OQ-ERP-01 are recorded as signed/answered on 2026-12-13; D-06 was already signed on 2026-11-27.** D-06 is stored in `architecture/decision_log.json`; the two study-local OQs are recorded in this pack because the decision log's `business_decisions` list is fixed to D-01…D-08.

## 1. OQ-08 — System of record for product, material, inventory and contracts

**Question:** which system is authoritative for each data domain, and which direction does data flow?

### Option A — Anita operational SoR + external finance SoR (recommended)

| Data domain | Operational SoR | Financial SoR | Sync | Conflict rule |
|---|---|---|---|---|
| Centres/customers | Anita `MST` | Mirror only if finance requires | Anita → external | Anita wins |
| Equipment/installed base | Anita `MST` | Optional asset mirror | Anita → external | Anita wins |
| Materials/parts | Anita `INV` | Item mirror if ERP adopted | Anita → external | Anita wins item identity |
| Sale price/discount | Anita `COM` | — | Anita → external | Anita wins; finance approves thresholds |
| GST rate/HSN/tax rules | Anita stores effective values | Finance/tax statutory | External → Anita for rates | Finance wins tax rates |
| Operational stock ledger | Anita `INV` | — | Anita → external as reference | Anita wins quantities |
| Financial stock valuation | — | External (if ERP) | External only | Never dual-write |
| Quotations/customer POs | Anita `COM` | Mirror/reference | Anita → external | Anita wins |
| Invoices/payments/GL | Reference only | External | External → Anita status | External wins |
| Tickets/service reports | Anita `TKT`/`CMP` | — | Not exported | Anita wins |

**Rationale:** preserves the field-service differentiators and the frozen contracts; keeps one owner per domain; makes the ERPNext/accounting choice reversible.
**Risks:** finance may want item/customer ownership; requires reconciliation for tax rates.

### Option B — External ERP is SoR for stock, pricing and finance
Anita becomes an operational front end; ERPNext/Tally/Zoho owns item master, stock valuation, price lists and invoices.
**Why not default:** two execution systems, dual stock ledger, API idempotency and reconciliation burden; ERPNext cannot serve offline Android; contradicts BRD §4.2 until OQ-08 is signed.
**When it wins:** Anita already runs ERPNext and finance insists on a single ERP.

### Option C — Keep all local; defer external integration
Anita owns everything; no external SoR.
**Why not default:** billing/GL/e-invoice cannot be met locally without building accounting; only valid if D-06 keeps billing out of scope.

**Decision:** **SIGNED 2026-12-13 — Option A** (Anita operational SoR; external finance SoR) · **Owner:** PO + Finance · **Evidence:** `chat-attestation-2026-12-13-mm`

## 2. D-06 — Billing and catalogue funding

**Question:** is billing in scope, and if so, build or integrate?

> **SIGNED 2026-11-27 — Option A for billing: catalogue funded only; billing remains out of committed scope (ADR-014).**
> Decision log: `D-06`, decided by *Anita business owner*, signature ref `chat-attestation-2026-11-27-r2`.
> Conditions: the catalogue uses an approved projection and a headless/static site with no operational data exposed; catalogue budget and business owner are named; billing stays out of committed scope with no invoice/payment fields in COM.
> The options below are retained as the supporting analysis; they are **not** an open decision.

### Options

| Option | Scope | Verdict |
|---|---|---|
| **A — No billing** | FR-061 out; R3 = catalogue only | Valid if finance is served elsewhere; lowest cost |
| **B — Build billing in Anita** | Tax invoices, payments, credit notes, outstanding | **Not recommended** — builds a GL and statutory risk; ADR-014 excludes it |
| **C — External finance integration** | Anita sends invoice requests; finance returns invoice/payment/e-invoice status | **Recommended if billing is funded** |
| **D — ERPNext full back-office** | ERPNext owns finance/stock; Anita front end | Only on a corporate ERP mandate; not the default |

### If C is chosen, select the finance target
- Existing Tally/Zoho/other → integrate it first (lowest change).
- Anita already runs ERPNext → ERPNext Accounts + India Compliance (v16 line, lockstep upgrades).
- No finance system → select by GL needs, e-invoice volume, data residency and TCO; do not select on ERPNext module breadth.

### Required scope if billing is in
- Invoice request/response, payment status, credit note, outstanding balance.
- GSTIN, HSN/SAC, place of supply, e-invoice IRN (if applicable), GSP sandbox.
- 8-year retention, audit, reconciliation.
- `ERP-CONN` owns credentials/mapping; no other service calls finance.

**Decision:** **SIGNED: A — no billing (catalogue funded only), 2026-11-27** · **Finance target:** not required while billing is out of scope · **Owner:** Business owner + Finance · **Signed by:** Anita business owner (`chat-attestation-2026-11-27-r2`)

## 3. OQ-ERP-01 — Existing ERP/finance estate questionnaire

Return to the plan owner by **2026-12-11**. Do not paste credentials or secret values.

| # | Question | Answer |
|---|---|---|
| 1 | Which finance/ERP product and version is in use? | **ERPNext** (version to be confirmed by Anita IT/Finance) |
| 2 | Which modules are live (GL, invoicing, stock, purchase, HR)? | Not captured in the 2026-12-13 attestation — ERP-CONN follow-up |
| 3 | Is there a documented REST API, webhooks or only UI/DB access? | Not captured — ERP-CONN follow-up |
| 4 | How is authentication done (SSO/OIDC, API keys, VPN)? | Not captured — ERP-CONN follow-up |
| 5 | Is a sandbox/test company available? | Not captured — ERP-CONN follow-up |
| 6 | Where is it hosted (region, vendor, on-prem)? | Not captured — ERP-CONN follow-up |
| 7 | Who owns the contract/renewal, and when does it expire? | Not captured — ERP-CONN follow-up |
| 8 | Is e-invoicing/GSP live? Which provider? | Not captured — ERP-CONN follow-up |
| 9 | What are the current integration points (bank, CRM, website, payroll)? | Not captured — ERP-CONN follow-up |
| 10 | What is the annual cost and the change-request process? | Not captured — ERP-CONN follow-up |

**ANSWERED 2026-12-13 — ERPNext.** The product answer gates the target choice; the remaining answers are ERP-CONN inputs, not exceptions to the decision. Evidence: `chat-attestation-2026-12-13-mm`.
**Owner:** Anita IT/Finance · **Due:** 2026-12-11

## 4. Decision record (signed 2026-12-13)

| ID | Decision | Option chosen | Owner | Date | Evidence |
|---|---|---|---|---|---|
| OQ-08 | System of record | **A — Anita operational SoR; external finance SoR** | PO + Finance | **2026-12-13** | Option A matrix in §1; `chat-attestation-2026-12-13-mm` |
| D-06 | Billing/catalogue funding | **A — catalogue funded only; billing out of scope** | Business owner + Finance | **2026-11-27** | `architecture/decision_log.json` D-06; `chat-attestation-2026-11-27-r2` |
| OQ-ERP-01 | Finance estate | **ERPNext** (version/modules to be confirmed) | Anita IT/Finance | **2026-12-13** | Questionnaire answer #1; `chat-attestation-2026-12-13-mm` |

## 5. Sign-off

| Role | Name | Signature | Date |
|---|---|---|---|
| Business owner / PO | Delegated attestation | `chat-attestation-2026-12-13-mm` | 2026-12-13 |
| Finance lead | Delegated attestation | `chat-attestation-2026-12-13-mm` | 2026-12-13 |
| Anita IT lead | Delegated attestation | `chat-attestation-2026-12-13-mm` | 2026-12-13 |
| Architect (technical feasibility) | — | Option A review stands | 2026-12-13 |

**D-06 is already signed (2026-11-27)** and is not awaiting this table. OQ-08 and OQ-ERP-01 are recorded as signed/answered on 2026-12-13 from the delegated chat attestation; named signatories may be added by the owners without changing the decision.

**After signature:** the M0 pack is recorded here. OQ-08/OQ-ERP-01 are study-local questions and are **not** added to the 8-entry `business_decisions` list in `architecture/decision_log.json` (the validator permits only D-01…D-08). Update `plan-state.md` and the R1.2/R3 scope as needed. If OQ-08 had not been signed by 2026-12-18, the 2027-01-04 start would be re-baselined per `10-delivery-plan.md` §2; that no longer applies.
