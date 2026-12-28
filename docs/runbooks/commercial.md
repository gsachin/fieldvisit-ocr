# Commercial Incident Runbook

## Overview
Owner: Finance / Backend. Covers quotation, PO and release operations.

## First actions
Stop approvals/releases if price, discount or release authority is uncertain.

## Diagnostics
Check quote success, PDF generation, approval state, GST snapshots and duplicate releases.
For quotation issue failures reporting "The office has not set the company GST state. Ask your administrator.", check the Company tax profile under Administration -> Configuration; if no profile row exists, check the COMPANY_STATE_CODE and COMPANY_GSTIN environment values. Seller state precedence is saved profile, then COMPANY_STATE_CODE, then the state from COMPANY_GSTIN. Saving a valid profile recalculates draft quotations only; issued and accepted quotations keep stored totals, and a draft without a seller state shows "GST not calculated". Never record real GSTIN or company details in tickets, logs or git.

T14 quotation lifecycle (WEB-03): `draft` → submit (`POST /v1/quotations/{id}/issue`, web preparers `reporting_manager`/`system_admin`) → `pending_approval` → Accounts decision (`accounts` role or delegate) → `commercial_approved` → inventory stock verification (`POST /v1/quotations/{id}/verify-stock`, `require_inventory`, point-in-time snapshot only, no reservation) → `inventory_verified` → send-for-acceptance (`POST /v1/quotations/{id}/send-for-acceptance`, web preparers; allocates the quotation number for a first revision, stamps issued_at, emits `quotation.issued`, generates the PDF) → `issued` → `accepted`/`rejected`/`expired`. Accounts rejection and stock-verification return (mandatory reason) return the quotation to `draft`; customer rejection requires remarks. Revisions inherit the parent `number` with `version+1` (uniqueness is `(number, version)`). GST is computed on lines only; `contingency_paise` sits outside the GST base and is added after tax (grand total = total_paise + contingency_paise) and is editable only by web preparers.
- `APPROVAL_NOT_CONFIGURED` on submit means no active `scope="quotation"` approval rule matches; a system admin configures/activates a quotation rule targeting `accounts` (migration 0052 seeds a default active rule only when the environment had no active quotation rule).
- `QUOTE_NOT_COMMERCIAL_APPROVED` on verify-stock means Accounts approval is missing; `QUOTE_NOT_INVENTORY_VERIFIED` on send-for-acceptance means stock verification is missing. Submit refusals (`QUOTE_NOT_DRAFT`, `QUOTE_EXPIRED`, GST/HSN/POS checks) leave the draft unchanged.
- In-flight pre-T14 `pending_approval` rows keep their snapshotted approval roles and complete into `commercial_approved`, then still need stock verification and send-for-acceptance; existing `issued`/`accepted` rows keep status, number and totals.

## Recovery
Restore approved commercial records and regenerate documents from the signed snapshot.
To clear the seller-state error, have a system admin save the company tax profile (Administration -> Configuration -> Company tax profile) or configure COMPANY_STATE_CODE / COMPANY_GSTIN for the deployment and restart; then reopen the draft. There is no delete endpoint for the profile: to return to the environment fallback, an operator must remove the company_tax_profile row with a backup first.

## Rollback or replay
Rollback the deployment or import. Replay a commercial event only with an unchanged idempotency key and approver.
Migration rollback for the company tax profile: `alembic downgrade 0047` drops `company_tax_profile` (profile data is lost; take a backup first and run only on a disposable or backed-up target); `alembic upgrade head` re-creates the empty table. Running the downgrade does not change quotation statuses or stored totals.
Migration rollback for T14 (0052): `alembic downgrade 0051` drops `quotations.contingency_paise` and `stock_verification` and restores the single-column unique constraint on `number`. That restore fails if any amended revision already shares its parent number (same `number`, different `version`): resolve those rows manually first; the migration never deletes or rewrites quotation data. Approval-rule changes (active quotation rules rewritten to `accounts`; the seeded default rule) are configuration and are not reverted by the downgrade. Re-running `alembic upgrade head` after a clean downgrade is idempotent.

## Escalation
Escalate financial mismatch or unauthorized approval to finance and security.

## Communications
Use approved finance/business channels and status page only for broad service impact.

## Evidence
Capture quote/PO ID, approver ID, version, signed snapshot hash and request ID.
