# Commercial Incident Runbook

## Overview
Owner: Finance / Backend. Covers quotation, PO and release operations.

## First actions
Stop approvals/releases if price, discount or release authority is uncertain.

## Diagnostics
Check quote success, PDF generation, approval state, GST snapshots and duplicate releases.
For quotation issue failures reporting "The office has not set the company GST state. Ask your administrator.", check the Company tax profile under Administration -> Configuration; if no profile row exists, check the COMPANY_STATE_CODE and COMPANY_GSTIN environment values. Seller state precedence is saved profile, then COMPANY_STATE_CODE, then the state from COMPANY_GSTIN. Saving a valid profile recalculates draft quotations only; issued and accepted quotations keep stored totals, and a draft without a seller state shows "GST not calculated". Never record real GSTIN or company details in tickets, logs or git.

## Recovery
Restore approved commercial records and regenerate documents from the signed snapshot.
To clear the seller-state error, have a system admin save the company tax profile (Administration -> Configuration -> Company tax profile) or configure COMPANY_STATE_CODE / COMPANY_GSTIN for the deployment and restart; then reopen the draft. There is no delete endpoint for the profile: to return to the environment fallback, an operator must remove the company_tax_profile row with a backup first.

## Rollback or replay
Rollback the deployment or import. Replay a commercial event only with an unchanged idempotency key and approver.
Migration rollback for the company tax profile: `alembic downgrade 0047` drops `company_tax_profile` (profile data is lost; take a backup first and run only on a disposable or backed-up target); `alembic upgrade head` re-creates the empty table. Running the downgrade does not change quotation statuses or stored totals.

## Escalation
Escalate financial mismatch or unauthorized approval to finance and security.

## Communications
Use approved finance/business channels and status page only for broad service impact.

## Evidence
Capture quote/PO ID, approver ID, version, signed snapshot hash and request ID.
