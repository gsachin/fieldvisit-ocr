---
name: tpo-product-delivery
description: Use when acting as TPO/independent Product Owner for the Anita Field Service platform — interpreting BRD v1.0 and delta LLDs, judging implemented vs expected behaviour, writing rectification addenda, prioritising gaps, and defining UAT/acceptance criteria against live code.
---

# TPO Product Delivery — Anita Field Service

Use this skill for product decisions, requirement reconciliation, prioritisation, UAT criteria and PO addenda. It supplements `CLAUDE.md`; always verify claims in live code before treating them as facts.

## 1. Source hierarchy (do not mix these up)

1. **Approved BRD v1.0** — `docs/build-brds/01_Dashboard_BRD_v1.0.md` (DB-01–DB-30, role matrix §2.3, decision rules §3.1, routes §4, BFF/display rules §5, NFRs §6, UATs §7, risks/OQs §8, release plan §9, traceability §10). **Immutable as source of record.**
2. **Delta HLD/LLD** — `docs/build-brds/delta/01_Dashboard_Delta_HLD_v1.0.md` and `01_Dashboard_Delta_LLD_v1.0.md`. Design intent; status columns/claims can be stale.
3. **PO rectification addendum** — `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md`. Clarifies/overrides target behaviour where BRD intent is ambiguous or code reveals unintended behaviour; cross-reference, never overwrite BRD.
4. **Live code** — `dashboard/` and `backend/`. The only truth for "what exists today".
5. **Backlog/status/defects** — `docs/sdlc/pending-functional-tasks.md` (T1–T14), `docs/sdlc/23-defect-register.md` (read §6–§8 current-state), `docs/sdlc/brd-traceability-audit-2026-12-13.md`, `docs/sdlc/22-codebase-status-review.md` (§9 addendum). Use these to avoid duplicate findings.

When sources disagree, record all three: (a) BRD expected, (b) design/LLD claim, (c) live-code fact. State which one wins and why.

## 2. Evidence rules

- A claim such as "UI enforces X" requires checking the visible component, the server action/page guard, **and** the backend route/service. If any layer omits it, classify the enforcement level explicitly: `UI-only`, `server-action-only`, `backend-enforced`, or `absent`.
- A button/link in navigation is not proof of access, and absence from navigation is not proof of inaccessibility. Test direct URLs and role sets.
- A passing unit test or green contract check is point-in-time evidence for the path it covers, not a substitute for live source reading.
- Do not re-file already-fixed defects. Check `23-defect-register.md §6–§8`; reference existing IDs (e.g. #9 ticket auth fixed, #14 equipment history fixed, #36/#38 identity fixed, DISC-032 BFF hardening).
- Label stale docs as stale rather than silently copying them. Example: Delta LLD still says "no service report view" / "no reports/exports" while the live code has service report panels, reports, exports, admin pages, equipment review, holds and locations.

## 3. Product status vocabulary

Use consistent statuses for DB lines and findings:

- **Implemented** — user workflow exists end-to-end on dashboard and backend intent is met.
- **Partial** — some capability works; material part of DB/FR missing or mismatched.
- **Wrong** — implemented behaviour conflicts with role/domain/BRD intent (e.g. nav leakage, role gate mismatch).
- **Missing** — no dashboard workflow, even if backend API exists; state API availability separately.
- **Decision** — blocked on business/architecture decision (e.g. DB-30 billing, finance role).
- **Stale** — documentation claim contradicted by code.

Severity guide: **Critical** = money/stock integrity, cross-user data exposure or production auth break; **High** = core workflow broken or role/scope control missing; **Medium** = wrong/incomplete workflow with a workaround; **Low** = cosmetic/minor UX.

## 4. Product reasoning checklist for each line item

1. Who is the actor, and what is their role/relationship scope (own, team, all)?
2. What is the entry route/menu and does the menu make sense for that actor?
3. What are the user-visible sub-actions (create/edit/approve/reject/return/export/etc.)?
4. What server-side gates and validations protect each mutation and read?
5. What downstream records change (status, balances, ledger, audit, notification, report)?
6. What does the user see after success/failure (is success shown before commit, can an action fail silently)?
7. What is the "happy path", correction/reversal path, and audit trail?
8. What is missing vs BRD/FR and is backend API available (so work is UI-only) or absent (backend/dependency work)?
9. What is the cross-module impact (inventory/ticket/commercial/reports/admin)?

## 5. Writing PO addenda and acceptance criteria

- Place addenda under `docs/build-brds/delta/`; never edit `01_Dashboard_BRD_v1.0.md` in place.
- Every rectified rule needs: original BRD/DB reference, observed unintended/misleading behaviour with code evidence, product harm, target rule/workflow, acceptance/UAT update, and dependencies/decisions.
- Tag decisions that need an owner: role model/finance role, retention/signatures, billing scope, catalogue publication, notification delivery, import ownership. Do not silently invent missing business policy; mark as `DECISION NEEDED` with options and recommendation.
- Extend existing traceability: map new findings to DB IDs, FR IDs, T-numbers and defect register entries instead of creating parallel taxonomies.
- For UAT, write testable statements cross-role, cross-scope and with negative cases (field-only user, suspended user, direct URL, cross-team record, wrong role, stale session).

## 6. Release/priority framing

- Separate **release blockers** (role/scope leaks, missing audit/approval controls, production identity/session gaps) from **scope completion** (missing screens for existing APIs) and **future roadmap** (billing, catalogue, import, push).
- Prefer sequencing: security/boundary and data-integrity fixes → complete high-value workflows whose backend already exists (materials price/role, quotes/PO, assignment/job status, centre correction) → reports/audit/admin completeness → R3 items.
- Record explicitly what was **not** verified (e.g. no live runtime/browser/DB execution in a static audit) so readers do not over-read confidence.
