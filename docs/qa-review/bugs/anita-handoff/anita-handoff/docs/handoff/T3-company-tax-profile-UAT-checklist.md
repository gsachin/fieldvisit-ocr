# T3 — Company tax profile (AND-05): UAT checklist for real finance values

## Purpose and who runs it

- **Task:** T3 — Company tax profile (AND-05), specification `anita-bugfix.md`.
- **Runs in:** a target/staging environment after the T3 code and migration `0048` are deployed.
- **Who:** a person holding the real company legal name, GSTIN, GST state and address (finance /
  business admin) works together with a `system_admin` dashboard user and a `field_visitor` on
  Android.
- **What the agent could not do:** the agent does not know real company details and does not
  commit them. The agent verified the flow with synthetic values; this checklist is the
  person-only remaining gate.

**Do not commit real values.** Do not paste the real GSTIN, legal name or address into git,
docs, tickets, chat, screenshots stored in the repository, or test logs. Redact or mask values
in any evidence you attach. Never run the migration downgrade on a production database without
a verified backup.

## Preconditions

- Backend is at Alembic revision `0048` (`alembic_version.version_num = '0048'`) and the
  `company_tax_profile` table exists.
- Dashboard and Android builds include T3 (quotation detail shows the “GST not calculated”
  notice; `/admin/config` shows the **Company tax profile** panel).
- A `system_admin` dashboard account, a non-admin account (for example `master_data_admin`), and
  a `field_visitor` Android account are available.
- To see the **no seller state** error, start on an environment with no saved profile row and
  with `COMPANY_STATE_CODE` / `COMPANY_GSTIN` unset (a fresh staging database or a disposable
  local stack). If the profile is already saved, test the no-seller-state steps in a fresh
  environment first or record them as NOT RUN.

## A. Set the real company tax profile

1. Sign in to the dashboard as `system_admin`.
2. Open **Administration → Configuration** and confirm the **Company tax profile** panel shows
   **Legal name**, **GSTIN**, **GST state**, **Address** and **Save tax profile**.
3. Enter the real company **Legal name**, **GSTIN**, **GST state** (the state must match the
   GSTIN's first two digits) and **Address** supplied by finance. Click **Save tax profile**.
4. Confirm the green banner **Company tax profile saved.**
5. Reload the page and confirm all saved values are still shown.
6. Confirm the audit record was written. As `master_data_admin` or `system_admin`, request
   `GET /v1/audit?entity=company_tax_profile&action=company_tax_profile.updated` (or use the
   dashboard audit view) and confirm an entry exists with before/after snapshots and the acting
   system admin. Keep any exported evidence masked.
7. Confirm there is no way for a non-admin to change the profile:
   - Sign in as `master_data_admin` and open `/admin/config` → **No access**.
   - With the non-admin session, call `GET` and `PUT /v1/admin/tax-profile` directly; both must
     return `403 FORBIDDEN`.

**Result:** [ ] PASS [ ] FAIL [ ] NOT RUN

## B. Validation checks (use clearly synthetic values; do not overwrite the real profile unless
you intend to re-save it afterwards)

1. Select a GST state different from the first two digits of the entered GSTIN and click
   **Save tax profile**. Confirm the inline error
   **GSTIN state code must match the selected GST state.** and no success banner.
2. Clear **GST state** and save. Confirm **Choose the company GST state.**
3. Enter a short GSTIN and confirm **Enter a valid 15-character GSTIN.**
4. Re-enter the saved real values and save again if the form was changed.

**Result:** [ ] PASS [ ] FAIL [ ] NOT RUN

## C. No seller state → error, then recalculation after saving the profile

Do this on a fresh environment before step A, or record as NOT RUN if the profile already
existed.

1. With no profile row and no `COMPANY_STATE_CODE` / `COMPANY_GSTIN`, create a draft quotation
   from Android on an approved/in-progress ticket. Confirm the draft shows ₹0.00 tax.
2. On the dashboard open `/commercial/quotations/<id>`. Confirm status **Draft** and the notice
   **GST not calculated — the company GST state has not been set yet.**
3. Tap **Issue quotation** on the Android draft (and/or the dashboard action). Confirm the exact
   error **The office has not set the company GST state. Ask your administrator.** The quotation
   stays **Draft**.
4. As `system_admin`, save the real profile (step A).
5. Reopen the same draft on the dashboard and on Android. Confirm the notice is gone and totals
   are recalculated:
   - customer/place of supply in the company's state → **CGST + SGST** shown;
   - customer/place of supply in a different state → **IGST** shown (CGST+SGST ₹0.00).
6. Tap **Issue quotation** on the intra-state draft on Android. Confirm status **Issued**, a
   quotation number is assigned, CGST + SGST are preserved, and the backend `GET
   /v1/quotations/<id>` shows `status: issued` with the tax fields.
7. Repeat for the inter-state draft: issue from Android (and/or the dashboard **Issue
   quotation** action). Confirm **Issued**, number assigned, IGST preserved.

**Result:** [ ] PASS [ ] FAIL [ ] NOT RUN

## D. Web issue flow and stability of issued quotations

1. On the dashboard quotation detail for a draft with a resolved seller state, click **Issue
   quotation**. Confirm you return with the green banner
   **Quotation issued and number assigned.**, status **Issued** and a quotation number.
2. (Optional) Edit the company tax profile to another value and check that already **issued** or
   **accepted** quotations keep their stored totals; only **draft** quotations recalculate.

**Result:** [ ] PASS [ ] FAIL [ ] NOT RUN

## E. Operational fallback and rollback

- **Environment fallback:** if no profile row exists, the backend uses
  `COMPANY_STATE_CODE`, then the state derived from `COMPANY_GSTIN`. Both are passed through
  by `deploy/local/docker-compose.dev.yml` and the Helm backend ConfigMap with empty defaults;
  a deployment operator sets them in the target environment. A saved profile takes precedence
  over the environment.
- **Clearing the error:** save a valid profile as in step A, or have the operator set the
  environment variables and redeploy/restart. There is no delete endpoint; to return to
  environment fallback an operator must remove the `company_tax_profile` row with a backup.
- **Migration rollback (disposable/backed-up target only):** `alembic downgrade 0047` drops
  `company_tax_profile`; `alembic upgrade head` re-creates the empty table. Existing quotation
  statuses and stored totals are not changed by the downgrade.

**Result:** [ ] NOTED

## F. Sign-off

Record redacted evidence only (quotation **IDs/numbers** are fine; do not record GSTIN, legal
name or address in git).

| # | Check | Tester / role | Date | Environment / build (commit) | Result | Evidence (redacted) |
|---|---|---|---|---|---|---|
| A1 | Real company tax profile saved and persists | | | | [ ] PASS [ ] FAIL [ ] NOT RUN | |
| A2 | Audit entry `company_tax_profile.updated` present | | | | [ ] PASS [ ] FAIL [ ] NOT RUN | |
| A3 | Non-admin refused (page + API 403) | | | | [ ] PASS [ ] FAIL [ ] NOT RUN | |
| B1–B3 | Inline validation errors (state, mismatch, GSTIN format) | | | | [ ] PASS [ ] FAIL [ ] NOT RUN | |
| C1–C3 | “GST not calculated” notice and exact issue error with no seller state | | | | [ ] PASS [ ] FAIL [ ] NOT RUN | |
| C4–C5 | Saving profile recalculates drafts (CGST+SGST / IGST) | | | | [ ] PASS [ ] FAIL [ ] NOT RUN | |
| C6–C7 | Android issue: intra-state CGST+SGST and inter-state IGST | | | | [ ] PASS [ ] FAIL [ ] NOT RUN | |
| D1–D2 | Web issue flow; issued/accepted totals unchanged | | | | [ ] PASS [ ] FAIL [ ] NOT RUN | |

- **Target environment / backend URL:**
- **Dashboard build (commit):**
- **Android build (version / commit):**
- **Named finance/business owner confirming real values configured:**
- **Confirmed on (date):**
- **Notes / defects found:**
