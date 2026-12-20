# MW-17 — Mandatory reject/withdraw reasons for material decisions

**Type:** Defect · **Severity:** Medium · **Platform:** Backend decision schema/service + Dashboard decision form · **Wave:** 2  
**Decisions:** DEC-09 · **Depends on:** DEC-09 (closed) · **Blocks:** MW-07 audit/rejection UX; decision audit quality  
**Screen blueprint:** S6 (master spec §6) · **Journeys:** J3 (master spec §5)  
**Applies:** UX-03, UX-08 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Split from MW-07. `MaterialTxnDecision.comment` is optional for both approve and reject (`comment: str | None = Field(default=None, max_length=2000)`), backend accepts rejection with no reason, and dashboard `MaterialDecisionForm` does not require a reason. Submitters receive a rejected notification without knowing why; audit/ticket events have empty rationale. This issue enforces a **mandatory reject/withdraw reason (10–500 chars) server-side and UI** for all material decisions, while keeping approve notes optional. Separation of duties (self-approval block) remains in `MW-07`.

## Platform

Backend: `backend/app/api_schemas/inventory.py` (`MaterialTxnDecision`), `backend/app/services/inventory.py` (`decide_transaction`), `backend/app/api/v1/inventory.py` (`decide_inventory_transaction`), error codes, tickets notifications/events. Dashboard: `components/MaterialDecisionForm.tsx`, `app/(app)/inventory/[id]/page.tsx` + actions.

## Existing implementation of workflow

- `MaterialTxnDecision`: `decision: approve|reject`, `comment: str | None ≤2000`, `reviewer_phone`, `allow_negative`, `override_reason: str | None ≤500` (validator only requires override_reason when `allow_negative=true`); no min length/required-on-reject check.
- `decide_transaction` stores `comment` on row/audit/ticket event; does not validate reject comment; `material_rejected` notification queued to submitter without reason (template only status; no reason detail).
- Dashboard `MaterialDecisionForm`: comment textarea optional; reject submit does not validate; server action passes comment; errors show generic message.
- Other dashboards (ticket rejects) have client/action checks only, but this issue is scoped to **material movement decisions** (including withdraw/self-reject from `MW-07`).

## Expected workflow (resolved — DEC-09)

1. **Server validation:**
   - `decision == "reject"`: `comment` trimmed length 10–500 required → otherwise `422 REJECT_REASON_REQUIRED` (or 409? use 422 validation with field `{field:"comment", message:"Add a reason for rejecting (10–500 characters)..."}`); whitespace-only rejected; >500 rejected with clear message (schema max 500 for reject; approve note max 2000).
   - `decision == "approve"`: `comment` optional; if provided trimmed ≤2000 (no min); empty string normalized null.
   - Self-reject/withdraw (`MW-07`): same mandatory reason 10–500; if withdrawal action separate, treated as reject decision with same validation/audit.
   - `override_reason` rules remain MW-07 (required 10–500 when negative override used).
   - Validation applies regardless of caller identity (`user`/`service` resolved actor) and is enforced in schema/service so all clients get same rule.
2. **Persistence/audit/event:** store trimmed reason on transaction/decision (comment), ticket event `ticket.material_rejected` comment, audit `inventory.rejected` `comment`/`reason` field, and rejected notification payload/summary includes reason (subject to template length/PII; plain text) so submitter knows why; approve notification optional note not necessarily sent.
3. **UI (`S6`):**
   - Approve form: optional note textarea label “Approval note (optional)” max 2000.
   - Reject/withdraw form: required textarea label “Reason for rejection (required, 10–500 characters)” with presets (“Wrong quantity”, “Wrong material”, “Duplicate entry”, “No stock/opening missing”, “Other”) that fill text; live character counter 0/500 min hint; inline error if blank/<10/>500; submit disabled until valid? Allow submit to show error for accessibility, disable while pending only.
   - Error `REJECT_REASON_REQUIRED` mapped to field banner + focus textarea; preserve text on error; confirmation optional for reject? No destructive approval; keep clear.
   - Accessibility: `aria-describedby` hint/counter, error announced `role="alert"`.
4. **Notification copy:** `material_rejected` includes reason (e.g. “Your material request MAT-… was rejected: Wrong quantity”); ensure no secrets; length trimmed; existing outbox dispatch handles.
5. **Tests:** schema/service/API/UI tests for blank/whitespace/short/long/valid reject, optional approve, service actor path, notification includes reason, audit comment; regression for existing approve/reject flows and idempotent replay (same key returns same result; validation before idempotency? validate schema first).

## Missing / deviated items

- Reject comment optional in backend schema/service; no min/max 10–500 enforcement; no unit validation test.
- Dashboard form/action does not require or validate reason; no presets/counter/field error.
- Rejection notification/audit reason absent/empty; submitter rationale missing.
- Prior MW-07 bundled reject reason; separated here; self-approval/SOD remains MW-07.

## Validation steps

1. Reject with blank comment → UI inline error, no request; API returns `422 REJECT_REASON_REQUIRED` field `comment`; transaction remains proposed.
2. Reject with whitespace-only / 9 chars → error; 10 chars valid → succeeds; 500 chars valid; 501 chars → field error (max 500) with clear message.
3. Reject with valid reason → status rejected, audit `inventory.rejected` includes comment/reason, ticket event comment, notification queued to submitter includes reason text; submitter sees it; double-submit idempotent.
4. Approve with blank note → succeeds; approve note ≤2000 succeeds; >2000 rejected by schema/UI; note stored/audit.
5. Self-reject/withdraw (MW-07): reason required same rules; UI/API; audit/notification as rejection/withdrawal.
6. Service/workload identity with resolved actor: same validation; no bypass.
7. Existing idempotency replay with same key returns same decision/result; concurrent second reject/approve gets already-decided.
8. Notification template render/length check: reason safely escaped/sent; no reason for approve required; outbox payload minimal.
9. Accessibility/keyboard: required field announced, error summary focused, counter updates, presets keyboard accessible.

## Measurable acceptance & usability test

- No material rejection can be recorded without a 10–500 char reason from UI or API; submitter always sees a reason.
- Usability: 4/5 approvers reject with reason in ≤30s; error comprehension for blank/short reason ≥4/5.
- Automated tests for boundary lengths, audit/event/notification payload, approve optional, idempotent replay.

## Migration / rollout

- Historical rejected rows with empty comments remain unchanged/readable (show “No reason recorded (legacy)” in history); no retroactive mutation.
- Tighten `MaterialTxnDecision` schema (`comment` max 500 on reject; approve max 2000) and validators; update OpenAPI/dashboard types/form/actions.
- Deploy Wave 2 with MW-07; notify clients (Android/admin) of validation error code.

## Traceability

DB-14; FR-024/025; AUD-07/AUD-08; MP-07/WF-07; DEC-09.
