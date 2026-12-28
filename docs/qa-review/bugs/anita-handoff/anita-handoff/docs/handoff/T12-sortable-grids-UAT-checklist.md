# T12 — Sortable grids (WEB-02): UAT checklist for a person

Run against a local or staging build of `integrate/T12` (or the merged `manual-qa-fix` once
approved). Use the seeded dev accounts in `docs/runbooks/runbook-dashboard-centres.md` §2.
No real/production data is required or used.

| # | Step | Expected | Pass/Fail |
|---|---|---|---|
| 1 | Sign in as `master_data_admin`, open **Centres** | Table shows; every data-column header (**Centre**, **District**, **Phones**, **Version**, **Approved**) is a button with an uppercase label and a sort indicator | [ ] |
| 2 | Check the first column's `aria-sort` | Starts as `none` | [ ] |
| 3 | Click **Centre** | URL shows `sort=name_asc`; `aria-sort="ascending"`; **Sort by** select shows **Centre ascending**; rows A→Z on page 1 **and** page 2 (no row repeated or dropped) | [ ] |
| 4 | Click **Centre** again | `sort=name_desc`; `aria-sort="descending"`; Z→A across pages | [ ] |
| 5 | Sort by **District** (and **Phones**) | Rows with an empty district/phone sort **last** in both directions; order correct on page 2 | [ ] |
| 6 | Apply a search filter, then click a header | Filter stays applied; pagination restarts at page 1 (no stale-cursor error); a column not in the select's preset list shows **Column sort** | [ ] |
| 7 | Visit `/centres?sort=bogus` | Validation message for `sort`; no crash, no blank page | [ ] |
| 8 | Inspect a header in dev tools | DOM text is mixed case; uppercase comes from `text-transform` CSS only | [ ] |
| 9 | Sign in as `inventory_user` and repeat step 3 | Sorting works the same for a non-approver role | [ ] |
| 10 | Sign out, send `GET /v1/centres?sort=name_asc` with no session (e.g. curl) | HTTP 401 `UNAUTHORIZED` — sorting never bypasses authentication | [ ] |
| 11 | Resize to 375 px | Directory still stacks with no horizontal page overflow (T11 behaviour unchanged) | [ ] |

- Tester: __________  Date: __________  Build/commit: __________
- Result: [ ] PASS  [ ] FAIL — Defect ID: ________
