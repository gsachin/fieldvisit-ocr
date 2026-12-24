# QA Bug Review - Continuation Handoff

**Prepared:** 2026-12-23 (updated after WA-011 / 564 completed bugs - review complete)  
**Last updated:** 2026-12-25 after remediation Batch 84 (MDA-251)  
**Repository:** `gsachin/fieldvisit-ocr`  
**Branch:** `manual-qa-fix`  
**HEAD at last check:** `1674ebeb736502764e5cd056528e3f7a9a85fcbb` (`fixes`; includes Batches 27–84 on top of `5ebec94`)  
**Review checkpoint (historical, complete):** ALL 564 completed bugs (IU-001–IU-134, IR-001–IR-009, MDA-001–MDA-325, RM-001–RM-085, WA-001–WA-011); checkpoints through 560 plus final 564 validated; random citation rechecks done at 50/100/150/200/250/300/350/400/450/500/550 completed bugs; no next ID - review complete. Independent second-pass completed 2026-12-23 (139 unique IDs; 139/139 overall AGREE; 2 claim-level corrections MDA-220 C2/MDA-234 C2 -> Not a bug; 251 records appended; JSONL 865 lines; workbook resynced 0 mismatches; original A:Q 0 diffs; see review_progress.md final section and docs/qa-review/second_pass/README.md).  
**Remediation checkpoint:** Batches 1–84 implemented; latest Batch 84 (MDA-251) committed in `1674ebe`; tracker 522 rows — see the current remediation section immediately below.

This file is the handoff for a new session. Read it together with
[`review_progress.md`](./review_progress.md), [`open-items.md`](./open-items.md),
and the latest-per-bug records in [`review_results.jsonl`](./review_results.jsonl).
The synced review workbook copy is
[`QA_564_bug_TODO_review.dev-review.xlsx`](./QA_564_bug_TODO_review.dev-review.xlsx).

## Current remediation handoff (updated 2026-12-25 after Batch 84)

**This is the active handoff state. The review-phase record below is retained as historical context.** Review is complete (564/564 + independent second pass). Active work is implementation remediation tracked by `remediation-status.csv`, with detailed history in `remediation-progress.md` and operating instructions in `agent-handoff-prompt.md`.

- **Latest completed:** Batch 84 — `MDA-251` (Option B: kept reporting-manager own+team material report/export scope; documented exclusion of inventory-wide receipts, transfers and count adjustments from other inventory users in API OpenAPI descriptions, route matrix, Reports page scope note/empty-state help; regression tests). OpenAPI 143 paths / 173 operations / 227 schemas; source sha `3e628b02d8590a427fdf917b798c20c8efb1a9587c29165411125cf71f37134a`.
- **Recent milestones:** Batch 83 — `MDA-250` (system-admin administrative close for stuck submitted counts + blind-off restricted to `system_admin`; migration `0047`; commit `5ebec94`); Batch 82 — `IU-007` (global 2-approver coverage check, setup guard, orphan recovery, coverage panel and escalation/assignment links; commit `3a85340`); Batch 78 — `MDA-247` (cycle-count `reason`/`count_session_id`/`count_code` trace fields in material reports/exports and Reports UI); Batches 27–81 committed in `5401e43`. Full per-batch evidence is in `remediation-progress.md`.
- **Git state:** branch `manual-qa-fix` at `1674ebeb736502764e5cd056528e3f7a9a85fcbb` (`fixes`, synced with `origin/manual-qa-fix`). Batch 84 was committed by the user in `1674ebe`. Changes from this handoff-document update are uncommitted unless committed later; preserve any uncommitted changes and do not reset/stash/overwrite.
- **Source-of-truth guardrails:** do not edit `review_results.jsonl`, historical QA workbooks/xlsx, or `docs/build-brds/01_Dashboard_BRD_v1.0.md`. Do not edit `remediation-status.md` (stale) unless fully reconciled; use `remediation-status.csv` (522 rows, 11 columns, UTF-8, CRLF).

### Tracker status (522 rows)

| Status | Count |
|---|---:|
| Fixed | 287 |
| Fixed by shared root | 48 |
| Partly fixed | 72 |
| Closed — not a bug | 26 |
| Decision gate — P0 | 5 |
| Decision needed — parked | 61 |
| Implemented — PG run pending | 2 |
| Open — P1 backlog | 0 |
| Open — P2 backlog | 3 |
| Open — P3 backlog | 0 |
| Open — verification backlog | 18 |

Summary: **Completed 361** (Fixed 287 + Fixed by shared root 48 + Closed 26); **Partly fixed 72**; **Decision/blocked 69** (parked 61 + Open P2 3 + Decision gate P0 5); **Verification pending 20** (verification backlog 18 + PG pending 2). No Open P1 or actionable P2/P3 rows remain.

### Remaining work / next task

- **Next in CSV order:** `MDA-284` (row 428, P2, G13 — asymmetric invisible scope). Decision-gated; remaining prongs: `inventory_user` default Reports tab/empty-state handling, `master_data_admin` read-only ticket drill-down explanation, and full scope metadata/labels. The reporting-manager material scope itself is now documented by Batch 84/MDA-251. Do not start without explicit user direction.
- **Open P2 (3, decision-gated):** `MDA-284` (G13 scope/default-tab policy), `MDA-290` (G14 DB-29 notification health metric definitions), `RM-046` (G12 approval rules/delegations/chain UI + DEC-01 role decision).
- **Decision gate — P0 (5):** `MDA-184`, `MDA-221`, `MDA-302`, `RM-039`, `RM-048`.
- **Open verification backlog (18, manual/account/device dependent):** `IR-006`, `IR-009`, `MDA-015`, `MDA-136`, `MDA-138`–`MDA-142`, `MDA-171`, `MDA-201`, `MDA-262`, `MDA-270`–`MDA-273`, `RM-016`, `IU-009`.
- **Implemented — PostgreSQL run pending (2):** `RM-019`, `RM-021`.
- **Other queues:** `Decision needed — parked` 61 rows (includes the 3 P2 rows plus older decisions), `Partly fixed` 72 rows retain documented pending prongs/manual verification. Do not fabricate manual results; do not request/accept passwords in chat.

### Current verification baseline (after Batch 84)

- **Backend:** 630 collected; latest full run **627 passed, 3 skipped** in 498.30s (SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- **Dashboard:** **833 passed, 1 pre-existing failure** (`app/(app)/admin/models/actions.test.ts` only); `npm run typecheck`, `npm run lint`, `npm run build` pass.
- **Scripts:** `pytest scripts/tests` **169 passed, 1 pre-existing failure** (`test_api_contract_registry.py::test_partition_covers_every_snapshot_operation_once` hardcodes `163` while snapshot has 173 operations).
- **Contracts:** OpenAPI strict 143/173/227 (sha above); registry 12 services (166 implemented + 3 platform + 4 legacy = 173); route matrix 174 routes / 173 OpenAPI operations; 12 service contracts current; doc counts 630 backend / 170 script / 227 schemas.
- **Baselines:** architecture boundaries unchanged (2 pre-existing dashboard violations); PII scan unchanged (7 pre-existing backend GSTIN test literals).
- **Limitations:** no authenticated browser session and no PostgreSQL runtime in this environment; manual verification rows stay pending. Next sequential batch number is **85**.
- **Companion doc:** `agent-handoff-prompt.md` contains the detailed per-batch prompt, contract refresh workflow and stop condition for the next remediation task.

## 1. Current state and next starting point

- **Historical review-phase note:** this section describes the completed review phase (564/564 IDs; independent second pass complete). Active work is now implementation remediation; use the “Current remediation handoff” section above, `remediation-status.csv`, `remediation-progress.md` and `agent-handoff-prompt.md`. The review-only restrictions recorded below are retained for history and no longer apply to remediation work.
- Completed in row order: 564 IDs — IU-001 through IU-134, then IR-001 through IR-009, then MDA-001 through MDA-325, then RM-001 through RM-085, then WA-001 through WA-011 (the workbook moves directly from IU-134 to IR-001 with no IU-135, then to MDA-001 after IR-009, then RM-001 after MDA-325, then WA-001 after RM-085). The latest record for each is in
  `review_results.jsonl`; older records are intentionally retained. **Latest
  record for a bug ID wins.**
- On resuming earlier, the JSONL/workbook already contained IU-051–IU-057 while
  this handoff/progress said IU-050; those records were verified. This batch then
  reviewed IU-058, IU-059, IU-060 (completing the 60-bug checkpoint) and
  continued IU-061–IU-065, syncing each row and updating progress/open-items.
  IU-066 (row 67), IU-067 (row 68), IU-068 (row 69), IU-069 (row 70), IU-070
  (row 71), IU-071 (row 72), IU-072 (row 73), IU-073 (row 74), IU-074 (row 75),
  IU-075 (row 76), IU-076 (row 77), IU-077 (row 78), IU-078 (row 79), IU-079
  (row 80) and IU-080 (row 81) were then reviewed alone, appended, parsed back
  and synced; the 80-bug checkpoint was verified on a fresh reopen. IU-081
  (row 82), IU-082 (row 83), IU-083 (row 84), IU-084 (row 85) and IU-085
  (row 86), IU-086 (row 87), IU-087 (row 88), IU-088 (row 89) and IU-089
  (row 90), IU-090 (row 91) and IU-091 (row 92) were then reviewed, appended,
  parsed back and synced. IU-092 (row 93) was then reviewed, appended, parsed
  back and synced. IU-093 (row 94) and IU-094 (row 95) were then reviewed,
  appended, parsed back and synced. IU-095 (row 96) was then reviewed,
  appended, parsed back and synced. IU-096 (row 97) was then reviewed,
  appended, parsed back and synced. IU-097 (row 98) was then reviewed,
  appended, parsed back and synced. IU-098 (row 99) was then reviewed,
  appended, parsed back and synced. IU-099 (row 100) and IU-100 (row 101) were
  then reviewed, appended, parsed back and synced; the 100-bug checkpoint
  (fresh reopen of workbook vs latest-per-ID JSONL) and the 50-bug random
  five-citation recheck (seed 100) were completed. IU-099 line citations
  found offset during the recheck were corrected by appending a corrected IU-099
  record and resyncing its workbook row. IU-101 (row 102) was then reviewed,
  appended, parsed back and synced. IU-102 (row 103) was then reviewed,
  appended, parsed back and synced. IU-103 (row 104) was then reviewed,
  appended, parsed back and synced. In the next continuation, IU-104 (row 105)
  through IU-120 (row 121) were reviewed one at a time, appended, parsed back
  and synced; the 120-bug checkpoint passed on fresh reopen. A further
  continuation then reviewed IU-121 (row 122) through IU-134 (row 135), IR-001
  (row 136) through IR-009 (row 144), and MDA-001 (row 145) through MDA-007
  (row 151) one at a time, appended, parsed back and synced. The 150-bug
  checkpoint passed on fresh reopen. A further continuation reviewed MDA-008
  (row 152) through MDA-017 (row 161) and then MDA-018 (row 162) through
  MDA-037 (row 181) and then MDA-038 (row 182) through MDA-057 (row 201) one
  at a time, appended, parsed back and synced; 160-, 180- and 200-bug
  checkpoints passed on fresh reopen (200 rows, 2200 Dev cells, 0 mismatches,
  no cells beyond row 201, original A:Q unchanged; JSONL 233 lines, 200 unique
  IDs, 0 parse errors; counts sum 200; at 200: Confirmed 127, Partly confirmed
  33, Decision needed 23, Not a bug 17). Random five-citation recheck seed 200
  (IU-012, IU-053, MDA-046, MDA-039, IU-008) matched 5/5 live files/lines.
  Corrections appended for IU-120/MDA-036 (`/audit` page exists gated
  AUDIT_ROLES) and MDA-038 (existing partial model hints). A further continuation
  reviewed MDA-058 (row 202) through MDA-077 (row 221) one at a time, appended,
  parsed back and synced; 220-bug checkpoint passed on fresh reopen (220 rows,
  2420 Dev cells, 0 mismatches, no cells beyond row 221, original A:Q unchanged;
  JSONL 253 lines, 220 unique IDs, 0 parse errors; counts sum 220; at 220:
  Confirmed 146, Partly confirmed 34, Decision needed 23, Not a bug 17).
  A further continuation reviewed MDA-078 (row 222) through MDA-097 (row 241)
  one at a time, appended, parsed back and synced; the 240-bug checkpoint
  passed on fresh reopen (240 rows, 2640 Dev cells, 0 mismatches, no cells
  beyond row 241, original A:Q unchanged; JSONL 273 lines, 240 unique IDs, 0
  parse errors; counts sum 240; at 240: Confirmed 165, Partly confirmed 34,
  Decision needed 24, Not a bug 17).
  A further continuation reviewed MDA-098 (row 242) through MDA-117 (row 261)
  one at a time, appended, parsed back and synced; the 260-bug checkpoint
  passed on fresh reopen (260 rows, 2860 Dev cells, 0 mismatches, no cells
  beyond row 261, original A:Q unchanged; JSONL 297 lines, 260 unique IDs, 0
  parse errors; counts sum 260; at 260: Confirmed 185, Partly confirmed 34,
  Decision needed 24, Not a bug 17). Random citation recheck seed 250 (IU-100,
  IU-103, MDA-096, IU-041, MDA-001) matched 4/5 initially; IU-100's
  cycle-counts page citation was stale (195-208 → 209-218) and a corrected IU-100
  record was appended and row 101 resynced (5/5 after correction). Corrections
  appended for MDA-091/MDA-098 (contact-verification backend tests exist in
  test_centre_contact_verification.py) and MDA-117 (CJK typo removed).
  A further continuation reviewed MDA-118 (row 262) through MDA-137 (row 281)
  one at a time, appended, parsed back and synced; the 280-bug checkpoint
  passed on fresh reopen (280 rows, 3080 Dev cells, 0 mismatches, no cells
  beyond row 281, original A:Q unchanged; JSONL 317 lines, 280 unique IDs, 0
  parse errors; counts sum 280; at 280: Confirmed 196, Partly confirmed 36,
  Decision needed 31, Not a bug 17).
  A further continuation reviewed MDA-138 (row 282) through MDA-157 (row 301)
  one at a time, appended, parsed back and synced; the 300-bug checkpoint
  passed on fresh reopen (300 rows, 3300 Dev cells, 0 mismatches, no cells
  beyond row 301, original A:Q unchanged; JSONL 340 lines, 300 unique IDs, 0
  parse errors; counts sum 300; at 300: Confirmed 214, Partly confirmed 38,
  Decision needed 31, Not a bug 17). Random citation recheck seed 300
  (MDA-040, MDA-034, IU-001, MDA-109, MDA-035) matched 2/5 as written; stale
  line citations corrected by appending full records and resyncing rows:
  IU-001 evidence `296-298`→`292-294` (Record stock movement link), MDA-034 C2
  `(:306-307)`→`(:310-311)` (row.active assignment), MDA-035 C1
  `(:306-309)`→`(:310-313)` (active/website_published assignments); after
  correction 5/5 citations match live files/lines.
  A further continuation reviewed MDA-158 (row 302) through MDA-177 (row 321)
  one at a time, appended, parsed back and synced; the 320-bug checkpoint
  passed on fresh reopen (320 rows, 3520 Dev cells, 0 mismatches, no cells
  beyond row 321, original A:Q unchanged; JSONL 360 lines, 320 unique IDs, 0
  parse errors; counts sum 320; at 320: Confirmed 226, Partly confirmed 39,
  Decision needed 38, Not a bug 17).
  A further continuation reviewed MDA-178 (row 322) through MDA-197 (row 341)
  one at a time, appended, parsed back and synced; the 340-bug checkpoint
  passed on fresh reopen (340 rows, 3740 Dev cells, 0 mismatches, no cells
  beyond row 341, original A:Q unchanged; JSONL 381 lines, 340 unique IDs, 0
  parse errors; counts sum 340; at 340: Confirmed 238, Partly confirmed 41,
  Decision needed 44, Not a bug 17). One intermediate malformed MDA-190 line
  (missing text fields) was retained append-only and superseded by an appended
  full MDA-190 record; latest-per-ID is valid and row 334 resynced.
  This continuation then reviewed MDA-198 (row 342) through MDA-217 (row 361)
  one at a time, appended, parsed back and synced; the 360-bug checkpoint
  passed on fresh reopen (360 rows, 3960 Dev cells, 0 mismatches, no cells
  beyond row 361, original A:Q unchanged (9605 cells, 0 diffs); JSONL 404
  lines, 360 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 360; at 360:
  Confirmed 255, Partly confirmed 41, Decision needed 47, Not a bug 17).
  Random citation recheck seed 350 (MDA-043, IU-093, MDA-063, MDA-201,
  MDA-018) matched 3/5 as written; stale citations corrected by appended full
  MDA-043 (C3 `services/masters.py:306-309` -> `:310-313`, row 187) and
  IU-093 (C1/evidence `transfers/[id]/page.tsx:37-38` -> `:35-36`, row 94)
  records and resynced rows; 5/5 after correction. One appended MDA-212
  correction fixed an internal citation (`:8452-8459` -> `:8449`) and row
  356 was resynced.
  This continuation then reviewed MDA-218 (row 362) through MDA-237 (row 381)
  one at a time, appended, parsed back and synced; the 380-bug checkpoint
  passed on fresh reopen (380 rows, 4180 Dev cells, 0 mismatches, no cells
  beyond row 381, original A:Q unchanged (9605 cells, 0 diffs); JSONL 427
  lines, 380 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 380; at 380:
  Confirmed 272, Partly confirmed 44, Decision needed 47, Not a bug 17).
  Correction records appended and rows resynced for MDA-212 (:8452-8459 ->
  :8449 citation), MDA-220 (:546? -> :545 line), MDA-228 (prose typo) and
  MDA-236 (prose typo). DOCX media/rId27.png was extracted to a temp file and
  read to recover the MDA-231 copy table.
  This continuation then reviewed MDA-238 (row 382) through MDA-257 (row 401)
  one at a time, appended, parsed back and synced; the 400-bug checkpoint
  passed on fresh reopen (400 rows, 4400 Dev cells, 0 mismatches, no cells
  beyond row 401, original A:Q unchanged (9605 cells, 0 diffs); JSONL 447
  lines, 400 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 400; at 400:
  Confirmed 285, Partly confirmed 49, Decision needed 49, Not a bug 17).
  Random citation recheck seed 400 (MDA-015, MDA-145, IU-130, IU-048,
  MDA-147) matched 5/5 principal citations as written; no corrections needed.
  No correction records were needed in the MDA-238–MDA-257 batch.
  This continuation then reviewed MDA-258 (row 402) through MDA-277 (row 421)
  one at a time, appended, parsed back and synced; the 420-bug checkpoint
  passed on fresh reopen (420 rows, 4620 Dev cells, 0 mismatches, no cells
  beyond row 421, original A:Q unchanged (9605 cells, 0 diffs); JSONL 467
  lines, 420 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 420; at 420:
  Confirmed 299, Partly confirmed 52, Decision needed 49, Not a bug 20).
  No correction records were needed in the MDA-258–MDA-277 batch.
  This continuation then reviewed MDA-278 (row 422) through MDA-297 (row 441)
  one at a time, appended, parsed back and synced; the 440-bug checkpoint
  passed on fresh reopen (440 rows, 4840 Dev cells, 0 mismatches, no cells
  beyond row 441, original A:Q unchanged (9605 cells, 0 diffs); JSONL 487
  lines, 440 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 440; at 440:
  Confirmed 313, Partly confirmed 56, Decision needed 51, Not a bug 20).
  No correction records were needed in the MDA-278–MDA-297 batch.
  This continuation then reviewed MDA-298 (row 442) through MDA-317 (row 461)
  one at a time, appended, parsed back and synced; the 460-bug checkpoint
  passed on fresh reopen (460 rows, 5060 Dev cells, 0 mismatches, no cells
  beyond row 461, original A:Q unchanged (9605 cells, 0 diffs); JSONL 507
  lines, 460 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 460; at 460:
  Confirmed 327, Partly confirmed 60, Decision needed 51, Not a bug 22).
  No correction records were needed in the MDA-298–MDA-317 batch.
  Random five-citation recheck seed 450 (IU-050, MDA-110, MDA-299, MDA-287,
  MDA-182): 5/5 principal citations matched live files/lines as written; no
  corrections needed. Next random citation recheck at 500 completed bugs.
  This continuation then reviewed MDA-318 (row 462) through RM-012 (row 481)
  one at a time, appended, parsed back and synced; the 480-bug checkpoint
  passed on fresh reopen (480 rows, 5280 Dev cells, 0 mismatches, no cells
  beyond row 481, original A:Q unchanged (9605 cells, 0 diffs); JSONL 528
  lines, 480 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 480; at 480:
  Confirmed 344, Partly confirmed 62, Decision needed 52, Not a bug 22).
  One correction record was appended (RM-010 related_ids cleanup); no other
  corrections needed in this batch.
  This continuation then reviewed RM-013 (row 482) through RM-032 (row 501)
  one at a time, appended, parsed back and synced; the 500-bug checkpoint
  passed on fresh reopen (500 rows, 5500 Dev cells, 0 mismatches, no cells
  beyond row 501, original A:Q unchanged (9605 cells, 0 diffs); JSONL 550
  lines, 500 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 500; at 500:
  Confirmed 359, Partly confirmed 64, Decision needed 53, Not a bug 24).
  Corrections appended: RM-010 related_ids cleanup, RM-023 related_ids cleanup,
  and MDA-266 line citation fix from 500-bug random citation recheck seed 500.
  Random seed 500 sample MDA-266, MDA-094, RM-019, MDA-127, MDA-154: 4/5
  principal citations matched; MDA-266 fetch lines corrected to
  centres/page.tsx:25-28. Next random citation recheck at 550 completed bugs.
- 520-bug checkpoint (fresh reopen at RM-052): 520 rows (rows 2–521), 5720 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 521, original `A:Q` 9605 cells 0 diffs; JSONL 570 lines, 520 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 520 (Confirmed 371, Partly confirmed 66, Decision needed 58, Not a bug 25). Next random citation recheck at 550 completed bugs.
- 540-bug checkpoint (fresh reopen at RM-072): 540 rows (rows 2–541), 5940 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 541, original `A:Q` 9605 cells 0 diffs; JSONL 590 lines, 540 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 540 (Confirmed 390, Partly confirmed 67, Decision needed 58, Not a bug 25). Next random citation recheck at 550 completed bugs.
- 560-bug checkpoint (fresh reopen at WA-007): 560 rows (rows 2–561), 6160 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 561, original `A:Q` 9605 cells 0 diffs; JSONL 610 lines, 560 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 560 (Confirmed 406, Partly confirmed 67, Decision needed 62, Not a bug 25). Random five-citation recheck seed 550 (RM-016, RM-015, MDA-068, MDA-237, IU-040): 5/5 principal citations matched as written; no corrections needed.
- FINAL 564-bug validation (fresh reopen at WA-011): 564 rows (rows 2–565), 6204 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 565, no cells beyond column 28, original `A:Q` 9605 cells 0 diffs; JSONL 614 lines, 564 unique IDs matching original workbook IDs, 0 parse errors, counts sum 564 (Confirmed 409, Partly confirmed 67, Decision needed 62, Not a bug 26); claim verdicts 2612 total. Independent second pass completed 2026-12-23; post-merge final validation (JSONL 865 lines, 564 unique IDs, 0 parse errors; workbook 564 rows, 6204 Dev cells, 0 mismatches; original A:Q 9605 cells 0 diffs; 139/139 second-pass overall AGREE; 2 claim-level corrections MDA-220 C2/MDA-234 C2 -> Not a bug).
  This continuation then reviewed RM-033 (row 502) through RM-052 (row 521)
  one at a time, appended, parsed back and synced; the 520-bug checkpoint
  passed on fresh reopen (520 rows, 5720 Dev cells, 0 mismatches, no cells
  beyond row 521, original A:Q unchanged (9605 cells, 0 diffs); JSONL 570
  lines, 520 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 520; at 520:
  Confirmed 371, Partly confirmed 66, Decision needed 58, Not a bug 25).
  No correction records were needed in the RM-033–RM-052 batch.
  This continuation then reviewed RM-053 (row 522) through RM-072 (row 541)
  one at a time, appended, parsed back and synced; the 540-bug checkpoint
  passed on fresh reopen (540 rows, 5940 Dev cells, 0 mismatches, no cells
  beyond row 541, original A:Q unchanged (9605 cells, 0 diffs); JSONL 590
  lines, 540 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 540; at 540:
  Confirmed 390, Partly confirmed 67, Decision needed 58, Not a bug 25).
  No correction records were needed in the RM-053–RM-072 batch.
  This continuation then reviewed RM-073 (row 542) through WA-007 (row 561)
  one at a time, appended, parsed back and synced; the 560-bug checkpoint
  passed on fresh reopen (560 rows, 6160 Dev cells, 0 mismatches, no cells
  beyond row 561, original A:Q unchanged (9605 cells, 0 diffs); JSONL 610
  lines, 560 unique IDs, 0 parse errors on latest-per-ID records (line 373 is
  the known superseded partial MDA-190 line); counts sum 560; at 560:
  Confirmed 406, Partly confirmed 67, Decision needed 62, Not a bug 25).
  No correction records were needed in this batch. Random five-citation
  recheck seed 550 (RM-016, RM-015, MDA-068, MDA-237, IU-040): 5/5 principal
  citations matched live files/lines as written; no corrections needed.
  This continuation then reviewed WA-008 (row 562) through WA-011 (row 565)
  one at a time, appended, parsed back and synced; final 564-bug validation
  passed on fresh reopen (564 rows, 6204 Dev cells, 0 mismatches, no cells
  beyond row 565, no cells beyond column 28, original A:Q unchanged (9605
  cells, 0 diffs); JSONL 614 lines, 564 unique IDs matching original IDs, 0
  parse errors, counts sum 564; at 564: Confirmed 409, Partly confirmed 67,
  Decision needed 62, Not a bug 26; claim verdicts Confirmed 2038, Partly 42,
  Not a bug 395, Decision needed 98, Blocked 28, False positive 5, Already
  fixed 2, As designed 4). No corrections needed in WA-008–WA-011. Subsequent second-pass merge (2026-12-23): 251 records appended, JSONL 865 lines; final claim verdicts Confirmed 2036, Partly 42, Not a bug 397, Decision needed 98, Blocked 28, False positive 5, Already fixed 2, As designed 4; workbook resynced 0 mismatches; original A:Q 0 diffs.
- **Review complete (first and independent second pass): there is no next ID.** All 564 IDs have
  latest-per-ID JSONL records, workbook Dev rows and final validation. Remaining
  work is non-review follow-up only: PO/security decisions/open items tracked in
  `open-items.md`. Both first pass (564/564) and independent second pass
  (139 unique IDs, 2026-12-23) are complete.
- Do not assume the verdict from a related bug, title, matching TODO, or earlier
  findings. Recheck the live code and evidence for that ID.
- The review task is **complete (first pass and independent second pass)**: 564 of 564 bugs are reviewed, appended, validated and synced. The independent second pass completed 2026-12-23 over 139 unique IDs (74 P0 + 9 special extra + 56 random 10%) with 139/139 overall AGREE and 2 claim-level corrections (MDA-220 C2, MDA-234 C2 -> Not a bug); protocol item 11 satisfied (see docs/qa-review/second_pass/README.md).
- **Implementation resumed 2026-12-24 (review-only scope lifted by user):** Wave 1A / Batch 1 remediation (RM-018, RM-019, RM-021, IU-040, IU-048 backend prong, MDA-299, RM-044, RM-029, MDA-263, MDA-269) is implemented in the working tree (uncommitted). Evidence, files/tests and environment-limited items (PostgreSQL runtime skipped locally without `TEST_POSTGRES_DATABASE_URL`) are recorded in [`remediation-progress.md`](./remediation-progress.md).
- **Batch 2 / Wave 1C (2026-12-24):** MDA-211, MDA-220, MDA-234 cycle-count silent edit loss fixed with a per-line save queue (option b), per-line saved/unsaved/failed-retry states and submit guard; first dashboard component tests added (`components/CycleCountSheet.test.ts`, jsdom with mocked actions). Details and test evidence in [`remediation-progress.md`](./remediation-progress.md) §6.
- **Batch 3 / Wave 2 G05 receipts (2026-12-24):** IU-055, IU-059, MDA-151, MDA-182 (selected-location preview + as-of), MDA-150, MDA-181 (material >200 by cursor paging + hints), MDA-152, MDA-183 (draft preserved on Choose another material), MDA-153 (autofocus/Enter-next/Ctrl+Enter/44px/single column), MDA-149, MDA-180 (picker 4-col and receipts 7-col grids with data labels + mobile labels) fixed in the working tree. Details in [`remediation-progress.md`](./remediation-progress.md) §7.
- **Batch 4 / Wave 2 G04 transfers (2026-12-24):** IU-015, IU-023, IU-041, MDA-192 (condition-aware selected-location preview, typed Short by N, disabled dispatch, as-of), IU-035 (condition buckets, expanded per-line dispatch summary), IU-028 (dedicated list/Lines grids, data labels + mobile labels, per-unit totals; 390px shell overflow still Blocked) fixed in the working tree. Details in [`remediation-progress.md`](./remediation-progress.md) §8.
- **Batch 5 / Wave 2 G09 centre queue (2026-12-24):** MDA-073..078, MDA-090, MDA-096, MDA-097, MDA-098, MDA-099, MDA-100 fixed: scoped tab counts + cursor pager, returnTo context + named outcome banner, useActionState DecisionForm with preserved note/inline errors/confirmations/stable idempotency, required reject note + requester inbox notifications, server readiness pre-flight (Approve disabled on red), duplicate link/reject/acknowledgement + migration 0041, centre correction + contact verification UI, previous-requests/version/history panels. Contracts regenerated and registry sha fixed. Details in [`remediation-progress.md`](./remediation-progress.md) §9.
- **Batch 6 / Wave 2 G06 cycle counts (2026-12-24):** MDA-210, MDA-217, MDA-232 (scanner-first autofocus loop, sticky responsive toolbar, Enter returns to scan, wedge burst redirect from quantity, multi-match disambiguation), MDA-218 (condition heading badge), MDA-219 (Counted zero/Not counted microcopy + aria-describedby + counted-value status pill), MDA-222 (snapshot timestamp + manual refresh preview/confirmation, structured stale cards/movements links/Jump to line, Recount needed after refresh, backend stale extra + refresh-preview route), MDA-233 (blind list hides match count until submit) fixed in the working tree. MDA-221 remains Decision needed. Details in [`remediation-progress.md`](./remediation-progress.md) §11.
- **Batch 7 / Wave 2 G10 equipment model review (2026-12-24):** MDA-016 (nameplate thumbnail/link + No nameplate photo state + equipment-only attachment access), MDA-017 (validated q/cursor returnTo, cursor pager, #review-queue redirect, named outcome banner with model label), MDA-018 (useActionState form with inline field errors, preserved values, stable idempotency key, client link/reject validation), MDA-019 (outcome labels/consequences, Reject confirmation, picker disabled outside Link), MDA-292 (asset/install/warranty/model/centre link/created-by/absolute saved time/review context; backend EquipmentOut additive centre_name/created_by/created_by_name/model_reviewed_by_name + migration 0042) fixed in the working tree. Details in [`remediation-progress.md`](./remediation-progress.md) §12.
- **Batch 8 / Wave 2 G12 commercial workspace (2026-12-24):** MDA-119 (quotation detail route `/commercial/quotations/[id]` with lines, GST split/totals, PDF proxy, delivery history, linked PO, approval chains, releases; role-safe secondary ticket link), MDA-120 (compact GET filter bar with q/status/PO status/centre/engineer/date/value, URL state, applied chips + Clear, persisted pagination; backend register `q` search), MDA-121 (scoped `/commercial/register/summary` KPI/ageing endpoint + five-card KPI row and accurate subtitle), MDA-122 (status-aware identifiers, version badge, filtered vs truly empty states with Clear CTA) fixed in the working tree. Details in [`remediation-progress.md`](./remediation-progress.md) §13.
- **Batch 9 / Wave 2 G11 models and service types (2026-12-24):** MDA-037 (Create model panel + review deep-link prefill + POST /v1/models master-data role gate), MDA-038 (verified inline consequence copy), MDA-039 (useActionState inline named Saved/errors preserving values), MDA-040 (URL-driven search + All/Active/Inactive/Published tabs, backend active/website_published filters, 200-cap warning), MDA-041 (deactivation confirmation with usage count), MDA-053 (named inline saved state + focus), MDA-054 (inline errors/value retention, pending disable, optional create idempotency replay), MDA-055 (checklist row editor with limits/errors/preview), MDA-056 (backend-matching helper copy, code suggestion/preview/pattern check), MDA-057 (deactivation confirm + dirty/beforeunload + independent panels preserving unsaved edits) fixed in the working tree. Details in [`remediation-progress.md`](./remediation-progress.md) §14.
- **Batch 10 / Wave 2 G07 inventory landing (2026-12-24):** IU-003 fixed: per-fetch failure tracking for pending rows/summary, stock availability, low-stock summary, unassigned balances, ledger and separate location/centre filter-option lookups; explicit error/retry banners; failed sections suppress false empty states and stock-entry actions (including header Record stock movement CTA), with partial rows staying visible. Details in [`remediation-progress.md`](./remediation-progress.md) §15.
- **Batch 11 / P1 security-integrity batch (2026-12-24):** MDA-013 (duplicate active engineer kit guard + partial unique index migration 0043), MDA-300 (equipment-linked nameplate attachment access restricted to permitted roles/ownership, website_admin/inventory_user denied), RM-058 (centre proposal/change-request write gates + dashboard correction gate), MDA-207 (recount bad-previous block, locked setup form and backend RECOUNT_LOCKED), MDA-239 (cycle-count History audit panel, scope/creator/timestamps/counted-by), MDA-240 (adjustment→count link, pending count filter + backend count_session_id filter), MDA-241 (other_approver_available pre-submit/result warning) fixed; MDA-111 and MDA-259 closed as shared-root fixed (Batches 8/5 + verification/role alignment); MDA-248 partly fixed; IU-007/RM-072/RM-047 remain policy-decision backlog. Details in [`remediation-progress.md`](./remediation-progress.md) §16.
- **Batch 12 / G06 cycle-count lifecycle batch (2026-12-24):** IU-101/IU-106 (explicit location, review-before-start confirmation, no default location/category, backend preview), MDA-206/MDA-226 (pre-flight material/line count via POST /v1/inventory/counts/preview, setup copy, chips/select-all/clear/Enter exact barcode, no-locations CTA, picker error/retry, disabled reasons/aria), MDA-237/IU-108 (cursor-paged active material loading beyond 200), MDA-223/MDA-242/MDA-203 (count-code/date filters, validated location filter, locations error notice, filtered-empty CTAs, glossary/legend, adjustments cell, sticky column), MDA-224/MDA-212 (uncounted lines, non-blind variance summary, blind wording, aria links), MDA-225/MDA-214/MDA-245 (auto-close vs approved close copy, timeline, Refresh status), MDA-230 (Keep count open + reason reset), MDA-231 (five copy changes), plus shared-root closes MDA-236/IU-105/IU-109/MDA-215/MDA-216; MDA-235/MDA-248 partly fixed; decisions MDA-221/MDA-249/MDA-252/IU-103 untouched. Details in [`remediation-progress.md`](./remediation-progress.md) §17.
- **Batch 13 / G06 cycle-count save and validation batch (2026-12-24):** MDA-227/MDA-244 (strict counted-quantity parsing client + max 3 decimals backend, no silent rounding), MDA-243 (required Idempotency-Key on POST /v1/inventory/counts with replay/conflict/missing-key handling + stable form key in dashboard), MDA-246 partly fixed (batched list serialization eliminating N+1, query-count test; partial-save response/performance target remains decision-gated). Details in [`remediation-progress.md`](./remediation-progress.md) §18.
- **Batch 14 / G06 cycle-count scan layout & accessibility batch (2026-12-24):** IU-107 (New/Used lines grouped under one material wrapper with group header/line count), MDA-228 (44px touch targets for count qty input, scoped .btn controls and material options), MDA-229 (per-line polite live region for saving/saved/error/status announcements and cancel textarea aria-describedby/id linkage). Details in [`remediation-progress.md`](./remediation-progress.md) §19.
- **Batch 15 / G09 queue P1 batch (2026-12-24):** MDA-079 (decision facts/evidence/received/decided-by/note snippets/submission summary), MDA-080 (oldest-first pending default + order param + >48h cue/tooltip/pager labels), MDA-081/MDA-102 (backend q search + age_hours/evidence/submission summary; dashboard filters/search/chips/order/48h), MDA-082/RM-003 (status-specific subtitles/empty states), MDA-103/MDA-085 (supersedes_request_id migration 0044 + returned-loop labels/links/return note), MDA-092/MDA-101/MDA-084 (pending approvals nav badge + counts/pager verification), MDA-095/RM-008 (returned loop and duplicate resolution verified/closed), RM-001/RM-009 (Update: Name (CODE), district/centre link/tax labels/update match copy), RM-004 (evidence-first narrow CSS/sticky actions/Approve confirm/required hints), RM-005/RM-020 (ApiError request id/allowed actions, field errors, recovery link, note preserved, safe pending copy, 2000 cap), RM-012 (global IST formatDateTime + UTC tooltip), RM-010/MDA-093 (filters/sort/freshness/counts), MDA-094/MDA-086 fixed by shared root (Batch 5); MDA-088/RM-014/MDA-106 partly fixed; RM-011 remains partly fixed. Details in [`remediation-progress.md`](./remediation-progress.md) §20.
- **Batch 16 / G12 commercial P1 batch (2026-12-24):** MDA-107 (read-only register label + quotation workspace actions), MDA-114/MDA-115 (MDA redirected from register to approval inbox; approval-participant document read; gate/scope aligned), MDA-123 (issued/accepted/expired/PDF tones, PO pills), MDA-124 (single formatInrFromPaise, Total/GST, right-aligned money), MDA-125 (direction-aware PO higher/lower mismatch), MDA-126 (visible PDF failed/pending + retry/download), MDA-127 (ARIA table rows, 44px links/focus), MDA-128 (responsive PO cell, quote number typography), MDA-129 (CommercialNav Register | Approval inbox (count) | Finance export + Quotation wording), RM-023 (labels, no-PO filter, chips, validation), RM-026 (row targets detail, role-safe ticket link), RM-027 (quotation/PO review sheet with lines/GST/terms/requester/PDF/mismatch/exception/document), RM-028 (server reject reason required, inline errors/request ref/note preserved/pending confirmations), RM-033 (chain stepper, outcome banner, recently decided), RM-034 (audience/scope banner, preview summary, all-dates confirm, admin-only outbox), RM-040 (issue/accept/reject/amend/PDF generate-retry/send actions), RM-041 (PO capture/edit/approve with mismatch exception, release/reverse), RM-042 (expiry refresh on register, latest-PO filter, no-PO filter, centre-code search), RM-045 (approval reject reason required, quotation rejection_reason migration 0045 persisted, PO exception_reason in inbox); RM-047 partly fixed (preview audited distinctly, outbox UI admin-only; DEC-01 scope remains). Details in [`remediation-progress.md`](./remediation-progress.md) §21.
- **Batch 17 / G13 reports P1 batch (2026-12-24):** IU-122 (compact filter bar/presets/chips/clear all/empty params dropped/exports attached/per-tab schema/inline errors/searchable pickers/district selector), IU-124/MDA-279/RM-068/RM-083 (semantic responsive tables with labelled mobile cards, sticky first column, scroll region/hint, 44px targets, shell nav wrap, Recorded by attribution, role-gated ticket links), MDA-277 (per-tab sanitised state, inline validation, no raw backend strings), MDA-281 (distinct validation/no-data/period/filtered empty states with Widen dates/Clear all actions; meta hidden on errors), RM-065/RM-075 (tab links carry only dates; sanitised filter set drives API/exports; invalid filters disable exports), RM-067/RM-076 (backend 422 From>To field errors + inline UI message/Clear dates), RM-078 (backend 7 tests + dashboard 30 tests incl proxy header forwarding), RM-079 (total_count header, scope statement, active chips, page/range/total pager), RM-081 (scoped /v1/reports/options + searchable centre/engineer/model/service-type/material/approval-state filters), RM-082 (visit status_counts + material unit/type quantity_totals; never add unlike units), RM-084 (cursor-trail Previous/Next paging, export note, X-Export-Truncated/Row-Cap/Row-Count headers + JSON truncated forwarded by BFF); RM-072 partly fixed (options route role-gated/scoped + role-matrix tests; existing report/export reads remain actor-scoped pending RM-077). Details in [`remediation-progress.md`](./remediation-progress.md) §22.
- **Batch 18 / G10 equipment-review P1 batch (2026-12-24):** MDA-020/MDA-295 (EquipmentList total_count/state_counts/order + cursor-trail Previous/Next paging, truthful tab counts/backlog under search, Clear search, centre fallback), MDA-021 (Pending/Approved/Rejected/All tabs with counts; reviewed outcome/reviewer/note/history and no form for non-pending; re-open intentionally unsupported by one-way guard), MDA-022 (master–detail queue + single form; searchable brand-grouped combobox with make prefilter/Show all brands, single-match preselect; models load once with degradation), MDA-023 (backend oldest/newest order + direction-aware cursor; pending oldest-first default; >48h stale badge/highlight; equipment nav badge), MDA-026 (new /equipment/[id] history page linked from detail, role-gated ticket/attachment links), MDA-027 (search context/Clear search/empty action, URL deep links tab/order/trail/equipment, returnTo context preserved, banner focus, stable idempotency key), MDA-293 (three explained radio decisions, no default, disabled submit until choice, model picker only for Link, reject reason required), MDA-296 (HMAC-signed reviewed_token built from API response replaces spoofable URL banner params; friendly load errors; context-preserving redirect), MDA-303 (Batch 9 gate alignment 1996dfe; reporting_manager 403 and MDA create/update regression tests); MDA-301 partly fixed (history UI added; master_data_admin ticket_count 0 remains policy decision). Details in [`remediation-progress.md`](./remediation-progress.md) §23.
- **Batch 19 / G04 stock-transfers P1 batch (2026-12-24):** IU-012/IU-013/IU-018 verified dedicated grids/mobile data labels/shell wrap/per-unit totals with page tests; IU-021 cancelled Lines now show Out + unambiguous Return to source (runbook RT-DASH-STK-06 updated, no generic In); IU-036 noValidate/no native constraints, stable line-index error remap on remove, scan/server error clearing; IU-038 pending-aware confirm dialog stays open/disabled until resolution, double-click guarded, idempotency key stable; IU-042 backend fields and allowed_actions mapped to inline errors and working resolution links/focus actions across wizard/cancel/detail/search; IU-044 silent Add-line first-material path removed, error remap/scan clear/stale server error fixes with unit tests; IU-050 sticky tablet action bar, focusable error summary, pending dialog, mapped server fields/actions, errors cleared on edit; MDA-191 new-transfer page loads locations only and wizard uses server-backed material search (`/v1/materials?q=`) + per-material availability lookup so any active material beyond 200 rows is selectable with loading/error/retry preview. Frontend-only batch (no backend/contract changes); last full backend suite remains Batch 18 586 passed/3 skipped. Details in [`remediation-progress.md`](./remediation-progress.md) §24.
- **Batches 20–84 (2026-12-24 → 2026-12-25):** subsequent remediation waves are recorded in [`remediation-progress.md`](./remediation-progress.md) and summarized operationally in [`agent-handoff-prompt.md`](./agent-handoff-prompt.md). Key commits: `5401e43` (Batches 27–81), `3a85340` (Batch 82 — IU-007), `5ebec94` (Batch 83 — MDA-250), `1674ebe` (Batch 84 — MDA-251). Latest highlights: Batch 82 added global 2-approver coverage guard/recovery and escalation links; Batch 83 added system-admin close-with-audit-note recovery for stuck cycle counts plus system-admin-only blind-off policy (migration 0047); Batch 84 documented the reporting-manager material report/export scope (option B: own+team rows; inventory-wide receipts/transfers/other inventory-user count adjustments excluded) with scope and trace-field regression tests.

## 2. Inputs and review artifacts

Required source inputs:

- QA source of truth: [`../Enriched_QA_Regression_Backlog_v2.docx`](../Enriched_QA_Regression_Backlog_v2.docx)
- Original workbook (preserve; do not edit):
  [`../QA_564_bug_TODO_review.xlsx`](../QA_564_bug_TODO_review.xlsx)
- Review workbook copy:
  [`QA_564_bug_TODO_review.dev-review.xlsx`](./QA_564_bug_TODO_review.dev-review.xlsx)
- TODOs:
  [`../qa-reg-todos.md`](../qa-reg-todos.md) and
  [`../qa-reg-todos-WIP-status.md`](../qa-reg-todos-WIP-status.md)
- Append-only review records: [`review_results.jsonl`](./review_results.jsonl)
- Progress/setup log: [`review_progress.md`](./review_progress.md)
- Consolidated final report (protocol item 12): [`final-report.md`](./final-report.md)
- Prioritized remediation plan: [`remediation-plan.md`](./remediation-plan.md)
- Account/data/decision/document blockers:
  [`open-items.md`](./open-items.md)

The standalone `dev_agent_bug_review_prompt.md` was not found in the repository.
The complete review procedure was supplied in the conversation. The essential
instructions are restated below so a new session can continue without relying
on unavailable chat history.

Note on tools: the backend `.venv` does not contain `python-docx`/`openpyxl`.
The system Python at `C:/Users/ADMIN/AppData/Local/Python/bin/python3` has
`python-docx 1.2.0` and `openpyxl 3.1.5` and was used for DOCX/workbook reads
and workbook sync. When printing extracted text to stdout on Windows, the
default cp1252 console fails on characters such as `→`; use
`sys.stdout.reconfigure(encoding='utf-8', errors='replace')` or avoid printing
non-cp1252 characters. The previous session's backup
`QA_564_bug_TODO_review.backup.xlsx` remains in the session folder
(`C:/Users/ADMIN/.copilot/session-state/57e01cac-76aa-4961-9d96-9d03ce618c0f/files/qa-564-review/`);
do not move or overwrite it.

Preflight established 564 unique workbook bug IDs and 564 unique DOCX headings;
the ID sets matched exactly. The DOCX contained three embedded pictures mapped
to MDA-013, MDA-231 and RM-016; they were inspected. `word/comments.xml` had no
comments and tracked insert/delete/move tags counted zero.

## 3. Results through 564 completed bugs (all IDs: IU-001–IU-134, IR-001–IR-009, MDA-001–MDA-325, RM-001–RM-085, WA-001–WA-011)

Latest overall verdict counts for all 564 completed IDs:

| Verdict | Count | IDs |
|---|---:|---|
| Confirmed | 409 | IU-003, IU-012, IU-015, IU-019, IU-020, IU-022, IU-023, IU-024, IU-026, IU-027, IU-029, IU-031, IU-038, IU-039, IU-040, IU-041, IU-042, IU-043, IU-044, IU-046, IU-047, IU-048, IU-049, IU-050, IU-051, IU-054, IU-055, IU-057, IU-058, IU-059, IU-060, IU-061, IU-063, IU-066, IU-067, IU-069, IU-070, IU-071, IU-072, IU-073, IU-078, IU-080, IU-081, IU-082, IU-086, IU-087, IU-089, IU-090, IU-091, IU-092, IU-094, IU-099, IU-100, IU-101, IU-102, IU-104, IU-105, IU-106, IU-107, IU-108, IU-109, IU-111, IU-112, IU-113, IU-115, IU-116, IU-118, IU-119, IU-120, IU-121, IU-122, IU-123, IU-124, IU-125, IU-126, IU-129, IU-130, IU-131, IU-132, IU-134, IR-006, IR-009, MDA-001, MDA-002, MDA-003, MDA-004, MDA-005, MDA-006, MDA-007, MDA-008, MDA-012, MDA-013, MDA-014, MDA-016, MDA-017, MDA-018, MDA-019, MDA-020, MDA-021, MDA-022, MDA-023, MDA-024, MDA-026, MDA-027, MDA-028, MDA-030, MDA-031, MDA-032, MDA-033, MDA-034, MDA-036, MDA-037, MDA-038, MDA-039, MDA-040, MDA-041, MDA-042, MDA-043, MDA-044, MDA-045, MDA-046, MDA-052, MDA-053, MDA-054, MDA-055, MDA-056, MDA-057, MDA-058, MDA-059, MDA-060, MDA-061, MDA-062, MDA-063, MDA-064, MDA-065, MDA-066, MDA-067, MDA-068, MDA-069, MDA-071, MDA-072, MDA-073, MDA-074, MDA-075, MDA-076, MDA-077, MDA-078, MDA-079, MDA-080, MDA-081, MDA-082, MDA-083, MDA-084, MDA-085, MDA-086, MDA-087, MDA-088, MDA-090, MDA-091, MDA-092, MDA-093, MDA-094, MDA-095, MDA-096, MDA-097, MDA-098, MDA-099, MDA-100, MDA-101, MDA-102, MDA-103, MDA-104, MDA-105, MDA-106, MDA-107, MDA-108, MDA-109, MDA-110, MDA-111, MDA-112, MDA-113, MDA-114, MDA-115, MDA-116, MDA-117, MDA-119, MDA-120, MDA-121, MDA-122, MDA-123, MDA-124, MDA-125, MDA-126, MDA-128, MDA-129, MDA-133, MDA-138, MDA-139, MDA-140, MDA-142, MDA-143, MDA-145, MDA-146, MDA-147, MDA-148, MDA-149, MDA-150, MDA-151, MDA-152, MDA-153, MDA-154, MDA-155, MDA-156, MDA-157, MDA-158, MDA-159, MDA-160, MDA-161, MDA-162, MDA-164, MDA-165, MDA-166, MDA-170, MDA-171, MDA-174, MDA-177, MDA-179, MDA-180, MDA-181, MDA-182, MDA-183, MDA-185, MDA-186, MDA-187, MDA-190, MDA-191, MDA-192, MDA-193, MDA-201, MDA-202, MDA-203, MDA-204, MDA-205, MDA-206, MDA-207, MDA-208, MDA-209, MDA-210, MDA-211, MDA-212, MDA-213, MDA-214, MDA-215, MDA-216, MDA-217, MDA-218, MDA-219, MDA-220, MDA-222, MDA-223, MDA-224, MDA-225, MDA-226, MDA-227, MDA-229, MDA-230, MDA-231, MDA-232, MDA-233, MDA-234, MDA-236, MDA-237, MDA-238, MDA-239, MDA-240, MDA-241, MDA-242, MDA-243, MDA-244, MDA-245, MDA-247, MDA-253, MDA-254, MDA-256, MDA-257, MDA-258, MDA-259, MDA-263, MDA-265, MDA-266, MDA-267, MDA-268, MDA-269, MDA-271, MDA-272, MDA-273, MDA-274, MDA-276, MDA-277, MDA-278, MDA-280, MDA-281, MDA-282, MDA-285, MDA-287, MDA-288, MDA-291, MDA-292, MDA-293, MDA-294, MDA-295, MDA-296, MDA-297, MDA-299, MDA-300, MDA-303, MDA-306, MDA-307, MDA-309, MDA-310, MDA-311, MDA-312, MDA-313, MDA-314, MDA-315, MDA-316, MDA-317, MDA-318, MDA-319, MDA-320, MDA-321, MDA-323, MDA-324, MDA-325, RM-001, RM-002, RM-003, RM-004, RM-005, RM-006, RM-008, RM-009, RM-010, RM-012, RM-014, RM-018, RM-019, RM-020, RM-022, RM-023, RM-024, RM-025, RM-026, RM-027, RM-028, RM-029, RM-030, RM-031, RM-032, RM-033, RM-034, RM-039, RM-040, RM-041, RM-042, RM-044, RM-045, RM-048, RM-050, RM-051, RM-052, RM-053, RM-054, RM-055, RM-056, RM-057, RM-058, RM-059, RM-060, RM-061, RM-062, RM-063, RM-064, RM-065, RM-066, RM-067, RM-068, RM-069, RM-070, RM-071, RM-074, RM-075, RM-076, RM-078, RM-079, RM-081, RM-082, RM-083, RM-084, WA-001, WA-002, WA-003, WA-004, WA-005, WA-006, WA-007, WA-008, WA-009, WA-010 |
| Partly confirmed | 67 | IU-001, IU-002, IU-005, IU-006, IU-007, IU-009, IU-011, IU-013, IU-014, IU-016, IU-017, IU-018, IU-021, IU-028, IU-030, IU-032, IU-033, IU-034, IU-035, IU-036, IU-037, IU-052, IU-053, IU-056, IU-068, IU-079, IU-083, IU-084, IU-085, IU-088, IU-110, IU-114, MDA-015, MDA-070, MDA-127, MDA-136, MDA-141, MDA-144, MDA-163, MDA-178, MDA-189, MDA-221, MDA-228, MDA-235, MDA-246, MDA-248, MDA-250, MDA-251, MDA-255, MDA-261, MDA-262, MDA-270, MDA-279, MDA-283, MDA-284, MDA-290, MDA-298, MDA-301, MDA-302, MDA-308, MDA-322, RM-011, RM-016, RM-021, RM-046, RM-047, RM-072 |
| Decision needed | 62 | IU-004, IU-008, IU-010, IU-025, IU-045, IU-062, IU-065, IU-074, IU-075, IU-076, IU-077, IU-093, IU-095, IU-096, IU-103, IU-117, IU-127, IU-128, IU-133, IR-002, MDA-009, MDA-025, MDA-035, MDA-089, MDA-118, MDA-130, MDA-131, MDA-132, MDA-134, MDA-135, MDA-137, MDA-167, MDA-168, MDA-169, MDA-172, MDA-173, MDA-175, MDA-176, MDA-184, MDA-188, MDA-194, MDA-195, MDA-196, MDA-197, MDA-198, MDA-199, MDA-200, MDA-249, MDA-252, MDA-286, MDA-289, RM-007, RM-013, RM-035, RM-036, RM-038, RM-043, RM-049, RM-073, RM-077, RM-080, RM-085 |
| Not a bug | 26 | IU-064, IU-097, IU-098, IR-001, IR-003, IR-004, IR-005, IR-007, IR-008, MDA-010, MDA-011, MDA-029, MDA-047, MDA-048, MDA-049, MDA-050, MDA-051, MDA-260, MDA-264, MDA-275, MDA-304, MDA-305, RM-015, RM-017, RM-037, WA-011 |
| Other overall verdicts | 0 | - |

Important claim-level results and limitations:

- Claim-level false positives: IU-004/C4 (an existing Clear control disproves
  only the narrow no-clear-all claim) and IU-010/C1 (the in-page low-stock card
  is actionable for users already on the page). No new false-positive claims
  were recorded in IU-023–IU-050. None of these bugs is an overall False positive.
- `As designed` claims: IU-008/C1, IU-008/C3, IU-009/C3 and IU-011/C3. Their
  records cite the applicable role policy/code; IU-008 also remains a PO
  decision because other product material conflicts on field ownership.
- `Already fixed`: IU-007/C2 cites fix commit
  `9bb5b8ea4a6949b92b0342e6e4b02c86321d18d8`.
- Blocked claims: IU-001/C2, IU-002/C3, IU-005/C2, IU-006/C4, IU-011/C1,
  IU-013/C1, IU-014/C3, IU-016/C1, IU-018/C3, **IU-025/C5** (QA `van-01`
  seed kind not present in repo seed; QA environment data unavailable),
  **IU-028/C3** (390px shell overflow measurement needs authenticated browser),
  **IU-034/C3,C5** (QA catalog ordering/first material and meaning/behavior of
  QA sample `104` require the QA dataset), **IU-036/C2** (Chromium native bubble
  reproduction), **IU-037/C1,C3** (390px shell overflow and long-name select
  truncation rendering), **IU-035/C4** (QA-104 50 new + 2 used fixture), plus
  browser-dependent visual/keyboard claims in IU-038–IU-050.
- Decision-dependent claims: IU-001/C3,C6; IU-004/C1-C3; IU-006/C5;
  IU-007/C4; IU-008/C5; IU-009/C2; IU-010/C2-C3; IU-021/C4; **IU-025/C1,C2**
  (transfer scoping and draft-state policy, d-iu-025); **IU-030/C4** (cancelled
  compensating link label, same decision as IU-021); **IU-032/C4** (scoping/
  no-draft decision documentation); **IU-045/C2,C3,C4** (destination/owner
  scoping, draft state and condition-transfer policy, d-iu-045).
- IU-025 overall is `Decision needed` (source `[D]` item): C1/C2 Decision
  needed, C3/C4 Confirmed, C5 Blocked, C6 Not a bug. The claim-level
  Decision needed/Blocked status is explicit and must not be hidden.
- The JSONL records contain the full claim wording, individual verdicts,
  evidence with repository-relative path:line and code excerpts, disproof
  attempts, earlier-feedback assessment, task coverage, corrected feedback,
  related IDs, confidence and open questions. Consult them rather than
  recreating or paraphrasing evidence from memory.
- Coverage is not uniformly complete. Many IDs are `Partial`; check the
  per-bug `task_coverage` field. Open coverage concerns across the reviewed
  range include the precise UI metric/viewport acceptance, failure-mode
  enumeration, filter semantics, shortcut and approver policy, low-stock alert
  decision, isolated role testing, browser validation/accessibility, dispatch
  mixed-unit totals, IU-021 cancellation display, component/e2e test ownership
  and seed fixture ownership (IU-027/IU-032), read-only copy and Received tone,
  and transfer S9 detail/filters-paging crosswalks.

Core findings through IU-022 (retained from the prior handoff):

- IU-013: headers are hidden on mobile without replacement labels; exact
  reported horizontal overflow is not reproduced without browser evidence.
- IU-014: transfer wizard uses exact ID/code/barcode matching and Add line
  selects `materials[0]`; the QA fixture/catalog ordering is unavailable.
- IU-015: preview clamps the projected quantity at zero and lacks shortfall and
  as-of context; backend blocks an over-available dispatch. Targeted SQLite
  test passed.
- IU-016: required source/destination fields allow native browser validation;
  inline blank-reason and server-error handling have separate confirmed gaps.
  Chromium/session-based validation remains blocked.
- IU-017: detail shows separate actor/time metadata, not a chronological
  timeline; cancellation copy/status tone issues are confirmed. An entity audit
  API exists; it is distinct from the global `/audit` page.
- IU-018: list/detail total quantities without grouping by unit; dispatch
  summary omits quantity/unit. Exact mixed-unit QA fixture is blocked.
- IU-019: dashboard transfer list exposes status/cursor only; invalid status is
  silently dropped and URL error text is displayed. Backend has additional
  source/destination/material filters.
- IU-020: backend supports status/source/destination/material filters; date,
  code and actor filters are absent.
- IU-021: runbook says cancelled transfer detail has Out/no In; backend creates
  a compensating source `transfer_in` and UI labels it generically. PO decision
  required; do not remove the backend ledger/audit record.
- IU-022: backend creates a ledger transaction per serial but exposes only the
  first transaction ID per line, so not every serial transaction is linkable
  from detail.

New findings in IU-023–IU-050:

- IU-023 (Confirmed): `TransferWizard.tsx:434-448` renders the preview only
  when `srcRow || dstRow`, and with a source row prints
  `Math.max(0, ...)` after-dispatch stock instead of a shortfall; both-rows-
  missing hides the whole preview. No unit/component test covers insufficient-
  stock or both-rows-missing (`dashboard/lib/transfers.test.ts` has 5 helper
  tests; no TransferWizard tests). Backend `TRANSFER_SOURCE_INSUFFICIENT`
  guard remains (inventory.py:3357-3378). Shared fix with IU-015; IU-023 adds
  the unit-test acceptance.
- IU-024 (Confirmed): transfer detail (`transfers/[id]/page.tsx:124-201`) shows
  key-value actor/time fields but no chronological timeline, and has no
  AuditHistory panel/link even though AuditHistory exists on material/movement
  detail and stock_transfer audit events are written. Strict subset/duplicate
  of IU-017 C1/C2; keep separate ID and close with the same fix.
- IU-025 (Decision needed): no destination/owner scoping — `require_transfer`
  plus `receive_stock_transfer`/`cancel_stock_transfer` check only status/reason
  (actor used for attribution/audit); no draft state — model status is
  dispatched/received/cancelled and create immediately posts `transfer_out`;
  read-only list/new pages still show `Move stock...` subtitles; default
  `seed-demo` creates only CENTRAL-STORE (kind stores) and 3 non-serialised
  materials (no van/engineer/serialised fixtures; specific `van-01` is absent
  from repo seed and remains Blocked). PO decision d-iu-025 required for
  scoping and draft policy.
- IU-026 (Confirmed): `?error=` text rendered verbatim; `?dispatched=1` etc.
  show success banners regardless of transfer status; invalid UUID URL shows
  raw `One or more fields are invalid.` (backend main.py:417-445 mapped through
  ApiError without a 422 friendly branch); `new/page.tsx` Promise.all catch
  sets only `locationsError`, never `materialsError`; materials/availability
  fetched at `/v1/materials?limit=200` and `/v1/inventory/availability?limit=500`
  with no cursor/search (backend endpoints already support `q`/`part` +
  cursor). Overlaps IU-014/IU-043 caps.
- IU-027 (Confirmed): only pure helper tests in `dashboard/lib/transfers.test.ts`
  (5 tests passed). `vitest.config.ts` is node env with includes limited to
  domain/application/infrastructure/lib *.test.ts (no component tests);
  Playwright `tests/e2e` contains only `login-a11y.spec.ts`. Grid, preview,
  validation, Add-line and robustness behaviors are unguarded. Backend MW-19
  tests are solid: `tests/test_mw19_stock_transfers.py` has 8 tests and all
  passed (SQLite, 15.02s).
- IU-028 (Partly confirmed): 7-header/cell list and 6-header/cell Lines both
  use the shared five-track `.ledger-row` grid (globals.css:1572-1579);
  at `max-width: 760px` headers hide with no row labels (:1825-1838); preview
  never always-shows/clamps; list/detail sum raw mixed-unit quantities
  (list totalQty/inTransit; detail labels `units`). Shell overflow at 390px
  stays Blocked (no authenticated browser). Recommendation umbrella for
  IU-012/013/015/018.
- IU-029 (Confirmed): wizard lacks lifecycle strip, 3-step indicator/required
  markers, Source-first focus (scan input has `autoFocus`), searchable material
  picker (Add line = `materials[0]`, scanner exact), searchable location
  pickers with owner/warehouse (native selects; kind shown; destination shows
  generic `linked warehouse` only), noValidate/aria-describedby/consistent
  server field-error association, dispatch confirm-dialog pending state
  (receive dialog via ConfirmActionForm has it), sticky tablet actions (only
  `.sidebar` is sticky). Recommendation umbrella for IU-014/016/028.
- IU-030 (Partly confirmed): detail lacks timeline, AuditHistory, serial-level
  ledger links (only singular first Out/In IDs linked), state-specific copy
  (generic non-dispatched message at page.tsx:319-329) and friendly 404/back
  link (invalid UUID branch shows back link but raw message; valid-UUID 404
  uses Next default notFound with no custom not-found page). Actor/time and
  cancellation reason already present; no receipt-reason field exists.
  Cancelled compensating link label (`In`) is Decision needed (IU-021).
  S9 recommendation umbrella.
- IU-031 (Confirmed): dashboard wires only status/cursor though backend
  accepts source/destination/material; date filter and transfer-code search
  absent in backend API/service and UI; invalid status silently normalized with
  no `Unknown status`; errors not code-mapped (loadError raw `err.message`,
  `?error=` verbatim); no total count (response has items+next_cursor only),
  no Previous page, no page-size selector (limit fixed 50). Recommendation
  umbrella for IU-019/IU-020.
- IU-032 (Partly confirmed): read-only new/list pages show `New stock transfer`/
  `Move stock...` heading/subtitle; StatusPill has no `received` tone (falls to
  neutral; approved green is `.pill-approved`); default seed lacks van/engineer/
  serialised fixtures; scoping/no-draft decisions undocumented (Decision needed,
  d-iu-025); no Playwright/component coverage for wizard/list/detail/mobile/a11y.
  P3 recommendation umbrella.
- IU-033 (Partly confirmed): new/page.tsx wraps the whole wizard in a
  `Transfer lines` Panel; no step indicator; required markers are incomplete
  (only native `required` on source/destination and the Reason label text; no
  visible markers; line material/qty unmarked); jargon sentence `Transfers never
  need a customer release.` appears under the reason field; `immediate` stock
  removal is stated in the page subtitle and dispatch summary, but dispatch
  irreversibility and receive/cancel mechanics are not explained before dispatch
  or in the confirm dialog (dialog lists route/lines/reason only); read-only
  `master_data_admin` still sees `New stock transfer / Move stock between...`.
  Overlaps IU-025/IU-027/IU-029/IU-032; no browser/keyboard UAT.
- IU-034 (Partly confirmed): scan box has `autoFocus` and comes after Source/
  Destination in the DOM, so initial focus is scan and forward Tab skips those
  fields; Add line silently adds `materials[0]` (no chooser); scanner matches
  only exact id, case-insensitive exact code, or normalized exact barcode, with
  no partial/name/part-number search or searchable picker. Backend list orders
  materials name asc, so among the three demo materials MAT-DEMO-003 (`Cooling
  fan assembly`) sorts first, corroborating the report for a demo-only catalog,
  but QA catalog ordering/first item (C3) and QA sample `104` runtime failure
  (C5) remain Blocked without the QA dataset. Shared root cause with IU-014; add
  tests/validation per IU-027.

New findings in IU-035–IU-050:

- IU-035 (Partly confirmed, P0): preview clamps 100 vs 52 to 0 without warning;
  both-rows-missing hides preview; condition ignored (uses total `available`);
  no as-of context; Dispatch summary shows only line count. Backend source
  check uses total available only (`requested_by_material` ignores condition,
  inventory.py:3346-3378) and `_apply_balance_delta` has no bucket floor
  (:4021-4077), so used overdraw is NOT blocked by UI or backend. QA-104
  fixture (50 new + 2 used) Blocked.
- IU-036 (Partly confirmed, P1): no noValidate + native required/minLength on
  source/destination and 1–9 char reason (native bubble reproduction Blocked);
  blank reason reaches inline validation; Remove line leaves errors keyed by
  old indices; scanError persists after Add line; server `state.error` is
  top-banner only and never cleared on edit; backend `allowed_actions` ignored.
- IU-037 (Partly confirmed, P2): 640px at 390px shell overflow Blocked; Material
  select `code · name` in min-160px grid track with no full-name/tooltip (exact
  truncation Blocked); Remove line is a full `.btn.btn-danger` grid child
  without compact CSS; no scoped `.decision-form`/`.transfer-lines` CSS;
  duplicate `All transfers` meta link plus breadcrumb Transfers link.
- IU-038 (Confirmed, P1): dialog summary/Cancel focus/Escape good; Confirm
  dispatch lacks pending/disabled state and handleSubmit closes dialog before
  the action resolves; backend claim-first idempotency + per-mount hidden
  Idempotency-Key prevent duplicate transfer creation (replay test).
- IU-039 (Confirmed, P2): labels/ids good (scan aria-label only); no
  aria-describedby to errors/hints; repeated `Remove line` accessible names;
  preview `<p>` not aria-live; no validation error summary; no wizard a11y
  test.
- IU-040 (Confirmed, P0): confirmed condition-bucket corruption — total-only
  source check plus directional used decrement (`signed_condition=True`, no
  floor) lets Used 30 with 2 used pass and leave `used_quantity` −28 (also
  exposed as `used_collected_quantity`); no DB constraint, no data-fix
  migration, no test covers bucket overdraw; `balance_drift` would not flag a
  consistent negative. Needs read-only data audit + PostgreSQL concurrency
  verification later.
- IU-041 (Confirmed, P0): P0 umbrella/duplicate of IU-015/023/035 preview
  hiding shortage/missing rows; no blocking state in UI; shared fix.
- IU-042 (Confirmed, P1): server `fields[]` discarded by dispatch action
  (top-level banner only); backend `allowed_actions` not parsed/rendered
  anywhere in dashboard (ApiError/transferErrorMapping drop it); no working
  resolution links; receive/cancel actions message-only.
- IU-043 (Confirmed, P2): eager fixed caps materials limit 200 / availability
  limit 500 with no cursor/search; full MaterialMaster (pricing/cost field
  shape) and Availability objects serialized to client props; Promise.all
  catch sets only locationsError then false `No active materials` warning;
  restricted master_data_admin still triggers all fetches; cap pattern repeats
  G05/G06/G07.
- IU-044 (Confirmed, P1): consolidates wizard state bugs — index-keyed errors
  not remapped on Remove line; scanError persists after Add line; silent
  first-material Add line; stale state.error after edits; no unit/component
  tests for each.
- IU-045 (Decision needed, D): role gates aligned (positive); open decisions
  d-iu-045 — destination/owner scoping, draft state, condition-transfer
  policy; default seed lacks van/engineer kinds & serialised material
  (confirmed); acceptance decisions documented/enforced not met.
- IU-046 (Confirmed, P2): dialog confirm not pending-aware (IU-038);
  `StockTransferCreate.reason` schema min_length=1 vs service 10–500 after
  strip (cancel schema matches cancel rule); test only checks HTTP 422 for
  `""`/`short`/501; per-mount idempotency key stable (keep).
- IU-047 (Confirmed, P2): helper-only dashboard tests, no component/e2e;
  backend lacks used-when-only-new/bucket-overdraw test (used test seeds used
  stock first; code allows overdraw) — test gap.
- IU-048 (Confirmed, P0): recommendation umbrella for stock math & preview —
  always-render preview missing row=0 absent; UI block absent and backend
  total-only; New/Used bucket figures absent; condition-specific enforcement
  with conflict+resolution links absent; per-line summary with units/
  conditions/per-unit totals absent; acceptance `Condition tests pass` unmet.
- IU-049 (Confirmed, P2): recommendation umbrella duplicate of IU-029 plus
  IU-036/IU-044 stale state and IU-037 compact line layout/full name/small
  Remove; all elements absent.
- IU-050 (Confirmed, P1): recommendation umbrella action/error feedback —
  pending dialog kept open, sticky tablet bar, error summary/scroll, server
  fields/allowed_actions inline mapping/links all absent; error clearing only
  partial (client field errors clear; state.error/scanError/line removal stale).

New findings in IU-051–IU-103 (G05 receipts through IU-078; IU-079–IU-097 G04 transfers; IU-098–IU-103 G06 cycle counts; full bullets in
`review_progress.md`):

- IU-051 (Confirmed, P1): transfer wizard scale/roles (`new/page.tsx` caps and
  materialsError; no URL prefill/shortcuts); C7 acceptance.
- IU-052 (Partly confirmed): seed lacks van/engineer/serialised fixtures; C2
  Decision needed (d-iu-045/d-iu-025); role-parity check absent; tests missing.
- IU-053 (Partly confirmed): receipts entry/search separation, exact-match
  auto-select, ambiguous picker, recorded-list search; C2/C6 positive.
- IU-054 (Confirmed): guided receipt form copy/steps/grouping/jargon; C8 acceptance.
- IU-055 (Confirmed, P0): receipt preview falls back to another location's stock
  row (SupplierReceiptForm.tsx:97-114); no as-of timestamp; `Location with no
  row shows 0 to qty` unmet.
- IU-056 (Partly confirmed): receipts list/picker 5-track grid, aria-hidden
  headers, mobile headers hidden, no 44px targets, no sticky bar; C4 Blocked
  (390/860px overflow); C7 acceptance.
- IU-057 (Confirmed): receipts list truthful filters/dates/counts gaps
  (page.tsx:76-87,186-227,444-450,452-509,511-529,580-595); timezone not
  declared; static active-only 200 material filter; C7 acceptance.
- IU-058 (Confirmed, P2): rapid entry/trust — add_another drops grn_line_no;
  detail `Record another receipt` has no supplier/GRN/location params; both
  pending buttons show `Saving…`; backend field errors not inline; arbitrary
  `?error=` rendered; saved/saved_id banner shows `Receipt recorded` without
  receipt type check; C7 acceptance.
- IU-059 (Confirmed, P0): same wrong-location preview as IU-055 and no
  regression test added (vitest node-env lib-only; no component/e2e);
  `Regression test added` unmet; C3 acceptance. Shared root cause with IU-055.
- IU-060 (Confirmed, P2): add_another drops grn_line_no; backend duplicate key
  includes grn_line_no (inventory.py:2727-2784) so distinct lines pass but
  same/blank lines collide 409; multi-line same-material GRN error-prone; C4.
- IU-061 (Confirmed, P2): `GET /v1/inventory/receipts` omits location_id (route
  passes None; service supports it), no GRN/invoice search, no total count;
  UI fixed 50/page; no Location filter/reference search/total/page-size; C5.
  Overlaps IU-057 UI side.
- IU-062 (Decision needed, D, d-iu-062): COST_ROLES includes master_data_admin
  but RECEIPT_ROLES excludes it; only system_admin can record and enter cost;
  MW-18 validation step 6 and `Only master-data or system admins...` copy
  imply otherwise; C1-C3 Confirmed, C4 Decision needed, C5 acceptance.
- IU-063 (Confirmed, P3): URL trust = IU-058 C4-C6 (raw `?error=`, unverified
  saved_id banner, backend fields not inline); coverage `Partly / unclear` on
  g05-build-integrity — confirm task ownership; C4 acceptance.
- IU-064 (Not a bug, V): role gates verified good (inventory_user/system_admin
  allowed; master_data_admin read-only callout; reporting_manager/field_visitor/
  website_admin /no-access + 403; cost hidden from inventory_user with
  explanation). Targeted tests passed: backend MW-18 5 passed in 7.20s;
  dashboard access 25 + guards 56 = 81 passed. Gaps: website_admin API denial
  not explicit in tests; no component/e2e for rendered redirect/callout/cost
  explanation; manual browser keyboard check blocked.
- IU-065 (Decision needed, D, d-iu-065): facts confirmed — inventory_user sees
  receipts across all locations (no location/owner scope); received-cost
  capture effectively system_admin-only. Open PO decisions: all-location vs
  assigned/home scope (no user-location assignment model); keep receipt cost
  system_admin-only vs allow COST_ROLES/master_data_admin vs separate path
  (overlaps d-iu-062). Acceptance `Answers recorded` unmet.
- IU-066 (Confirmed, P3): receipt page tests — backend MW-18 5 API/DB tests
  (earlier run 5 passed, SQLite); dashboard only pure validation/error-mapping
  unit tests (4 tests in `lib/supplier-receipts.test.ts`), vitest node-env
  lib/domain/infrastructure/application only, no component tests, Playwright
  only login-a11y; grid (IU-056), preview (IU-055/059) and line-no (IU-058/060)
  defects unguarded; C1/C5 Not a bug, C2-C4 Confirmed; `g05-validate` task
  description absent (coverage unproven).
- IU-067 (Confirmed, P2): search-first material picker — initial page renders
  up to 50 catalogue rows (page.tsx:263) before `Recorded supplier receipts`
  (:444); no short scan/search empty state and no labelled browse control;
  `History visible without scrolling past catalogue` unmet; C1-C3 Confirmed,
  C4 acceptance Not a bug; QA opening-stock sample names not in repo; task
  `g05-build-form` coverage `Covered` in workbook but description absent.
- IU-068 (Partly confirmed, P3): receipt location options show `code · name`
  only (SupplierReceiptForm.tsx:235), omitting `kind`; TransferWizard (:224,253)
  and locations admin show kind. QA duplicate Central Store row not in repo
  seed (one canonical row cli.py:623-632), but free-text creation plus casefold
  code uniqueness permits distinct `Central store` vs `CENTRAL-STORE`; data
  check Blocked; C1 Confirmed, C2 Partly confirmed, C3 Blocked, C4 Not a bug.
- IU-069 (Confirmed, P2): required references not unmistakable — supplier
  label lacks visible required marker (only HTML `required` attr); GRN/invoice
  fields lack adjacent rule; hint at :370-373 sits below GRN line-no input;
  invoice labelled `(optional)` while GRN unmarked; GRN aria-describedby links
  hint only when no error, invoice has none; validation rule itself correct
  (client :76-91, server inventory.py:2803-2819); C1/C5 Not a bug, C2-C4
  Confirmed; `g05-build-form` task description absent.
- IU-070 (Confirmed, P2): irreversible posting not explained — backend receipt
  is created RECEIVED + APPROVED immediately; UI only says Direct-post/post
  immediately/never needs customer release, not that posted receipts cannot
  be edited/deleted; no adjustment-correction link in form/page or received
  success banner (adjustment path exists at `/inventory/new?kind=adjustment_*`
  and is linked from materials pages); C1/C4 Not a bug, C2-C3 Confirmed;
  `g05-build-form` task description absent.
- IU-071 (Confirmed, P1): mobile receipt list labels — `.ledger-head` hidden
  at <=760px and rows switched to 1fr auto (`globals.css:1825-1851`); receipt
  rows (`receipts/page.tsx:541-577`) are seven bare spans with no data-label,
  aria-label or pseudo labels, so mobile values are unlabelled; C1-C2
  Confirmed, C3 acceptance Not a bug; shared root cause/fix with IU-056 C2/C3;
  `g05-build-history` task description absent; 390px rendering not measured.
- IU-072 (Confirmed, P3): history for reconciliation — list API/type/detail
  already have invoice_date and submitted_by_name, but receipts list rows
  (receipts/page.tsx:541-577) render neither; GRN line already shown (:554-556)
  and View link present (:570-576); C1/C3 Confirmed, C2/C4/C5 Not a bug;
  UI-only, no migration; `g05-build-history` task description absent.
- IU-073 (Confirmed, P2): duplicate serial recovery link missing — backend
  serial conflict queries id but conflict() drops it and has no fields arg
  (inventory.py:2902-2917; errors.py:79-86); receiptErrorMapping hardcodes
  existingReceiptId null (supplier-receipts.ts:177-184); form link gated on
  existingReceiptId; no serial lookup UI; GRN duplicate link works. C1-C3
  Confirmed, C4 acceptance Not a bug; `g05-build-form` task description absent.
- IU-074 (Decision needed, D, d-iu-074): purchase-order matching — receipt
  schema (api_schemas/inventory.py:395-407), model (:364-374), service/routes/
  tests/UI have no PO/order-line or discrepancy handling; commercial PO
  endpoints exist separately (api/v1/commercial.py:347-412) with no receipt
  link; QA/LLD say enhancement unless accepted scope and decision required;
  C1/C2 Confirmed, C3 Decision needed, C4 acceptance Not a bug; no recorded
  decision.
- IU-075 (Decision needed, D, d-iu-075): receipt evidence attachment —
  receipt form/schema/action/service have no invoice/packing-slip upload;
  receipt creation sets evidence_attachment_id=None (services/inventory.py:2936)
  though generic txn column exists for ticket material evidence; MW-18 spec :32
  says optional evidence attachment not in MVP (post-MVP); TRD decision
  required/LLD blocked; C1/C2 Confirmed, C3 Decision needed, C4 Not a bug.
- IU-076 (Decision needed, D, d-iu-076): used/refurbished receipts — receipt
  schema condition Literal["new"] (api_schemas/inventory.py:400), service
  rejects non-new (`Use new; record used stock via an adjustment.`
  services/inventory.py:2826-2835), form/lib always send new and UI never
  states new-only/adjustment path; adjustment StockMovementForm allows
  New/Used condition (:415-431); MW-18 :28 MVP new-only; C1/C2 Confirmed,
  C3 Decision needed, C4 Not a bug.
- IU-077 (Decision needed, D, d-iu-077): serialised/multi-line entry — single
  part_serial field and one serial input (SupplierReceiptForm.tsx:376-397); no
  lines array/bulk serial scanner; repeated entry via Save & add another;
  MW-18 :32/:60 MVP single serial per line/row, no bulk UI; caveat neither
  client nor service enforces quantity == 1 for serialised receipts; C1/C2
  Confirmed, C3 Decision needed, C4 Not a bug.
- IU-078 (Confirmed, P2): visible correction path — posted movements immutable;
  corrections use a new adjustment (runbooks); no correction link before Save
  (same as IU-070) or on received detail (only Record another receipt/View
  inventory/View material; adjustment links only in proposed/negative-stock
  branches; movementHref only opening|adjustment_increase); `/inventory/new`
  supports adjustment_increase/decrease prefill for INVENTORY_ROLES; C1 Not a
  bug, C2-C3 Confirmed, C4 Not a bug; `g05-build-history` task description
  absent.
- IU-079 (Partly confirmed, P2, G04): transfers cancelled view — generic
  subtitle mentions cancelled back to source but no dedicated explanation/
  cancel reason in list; status select/Clear/`N shown` exist (no total count)
  partly refuting no-context/counts; EmptyState has no CTA (Clear link above);
  7 cells in 5-track `.ledger-row` grid; mobile hides `.ledger-head` with
  unlabelled spans; C1/C2 Partly confirmed, C3-C5 Confirmed, C6 Not a bug.
- IU-080 (Confirmed, P2, G04): cancelled header/lifecycle strip — fixed
  `Stock transfers` heading not filter-aware; generic subtitle omits cancelled
  specifics; recommended copy verified accurate against cancel/receive guards
  and compensating source return; no Dispatched→Received→Cancelled lifecycle
  strip with active highlight; C1-C3 Confirmed, C4 Not a bug.
- IU-081 (Confirmed, P2, G04): status tabs/chips/validation/filters — lone
  select no tabs/counts/aria-current; Clear + `N shown` only, no chips/summary/
  total, created_at desc not cancelled-first; unknown status silently
  normalized to "" (backend validation bypassed), no inline error/Show all;
  API supports source/destination/material but UI omits; API lacks date/actor/
  code/sort; C1-C4 Confirmed, C5 Not a bug.
- IU-082 (Confirmed, P2, G04): three distinct empty states — EmptyState accepts
  title/body only (EmptyState.tsx:1-14); one generic transfers empty branch
  (`No transfers match this status`/`No stock transfers yet`) with no actions;
  API lacks total/per-status counts to distinguish no-transfers vs
  none-cancelled vs filters-exclude; header New transfer/form Clear exist
  outside empty state; C1-C4 Confirmed, C5 Not a bug.
- IU-083 (Partly confirmed, P2, G04): cancelled row columns — code link/route/
  combined cancelled date+by exist; lines shows mixed-unit total (totalQty sum),
  cancel_reason and ledger Out+Returned links missing despite API fields,
  in-transit renders 0 not —, non-clickable View transfer sublabel, div ledger/
  aria-hidden heads/no mobile labels; 390px/640px overflow measurement Blocked;
  C1 Partly confirmed, C7 Blocked, other defect claims Confirmed, C8 acceptance.
- IU-084 (Partly confirmed, P2, G04): cancelled detail closure — generic
  inaccurate copy; `In` ledger link vs runbook RT-DASH-STK-06 only-Out
  (Decision needed, overlaps IU-021/IU-030); no timeline/AuditHistory; no
  role actions/prefilled dispatch/back link/accurate master_data_admin note;
  404 default Next page, 422 raw error not friendly Transfer not found;
  `?cancelled=1` banner ungated on status; C1/C3-C6 Confirmed, C2 Decision
  needed, C7 acceptance Not a bug.
- IU-085 (Partly confirmed, P2, G04): cancelled view accessibility — no
  aria-live result count, no focus moved to heading/summary after filter,
  EmptyState lacks role=status, controls under 44px, cancelled has text but no
  icon and rejected red tone (C5 Partly), select lacks key={status}; C1-C4/C6
  Confirmed, C5 Partly confirmed, C7 Not a bug.
- IU-086 (Confirmed, P2, G04): narrow filtering capability — UI sends only
  status/limit=50/cursor (no source/destination/material forwarding); backend
  supports those three; both lack date/search/actor/sort/total/per-status
  counts; UI only Next page (no Previous/First/page-size); list test only
  status+material_id; C1/C3-C5 Confirmed, C2 positive Not a bug, C6 acceptance.
- IU-087 (Confirmed, P2, G04): cancelled ordering — list_transfers orders by
  created_at desc/id desc for all statuses (services/inventory.py:3522-3524),
  cursor uses created_at/id, page always claims `newest first`, no sort or
  cancelled_at default; old transfer cancelled today sorts deep; C1-C3
  Confirmed, C4 acceptance Not a bug.
- IU-088 (Partly confirmed, P2, G04): cancelled ledger semantics — detail shows
  Out·In where In is compensating source return (runbook only Out) — Decision
  needed same contract as IU-021/IU-084; serialised lines create per-serial
  out/in/return rows but store only row[0] id and detail renders only two links,
  hiding remaining return trail; C1 Confirmed, C2 Decision needed, C3 Confirmed,
  C4 acceptance Not a bug.
- IU-089 (Confirmed, P2, G04): audit for inventory_user — backend records
  stock_transfer dispatched/received/cancelled audit rows; transfer detail has
  no AuditHistory/timeline; /audit UI is admin-only but backend per-entity
  audit endpoint requires inventory and allows stock_transfer (masked), no
  transfer UI panel; C1 positive Not a bug, C2-C4 Confirmed, C5 acceptance;
  role confirmation flagged in workbook comment.
- IU-090 (Confirmed, P3, G04): URL/error trust — invalid status swallowed,
  raw ?error= reflected, ?cancelled=1 banner unchecked, invalid cursor →
  bare ledger header + raw `Cursor is not valid.`, invalid UUID → raw 422
  message under Transfer unavailable, valid 404 → Next generic 404 no back
  link; C1-C6 Confirmed, C7 acceptance Not a bug.
- IU-091 (Confirmed, P3, G04): list N+1 — list_transfers calls serialize_transfer
  per row (services/inventory.py:3559-3560), which does 2 location lookups,
  up to 4 user lookups, per-row lines query and per-line material lookups
  (:3084-3120); list returns full lines payloads via StockTransferOut; no
  batch loading/query-count tests; C1-C3 Confirmed, C4 Not a bug.
- IU-092 (Confirmed, P3, G04): seed/runbook/test gap — seed-demo creates only
  CENTRAL-STORE kind stores and 0 transfers (no van-01; QA env van-01 kind
  stores not in repo); runbook manual REG-VAN-01 Kind Van setup; no dashboard
  cancelled-view tests; backend list test only status=dispatched+material_id,
  no cancelled ordering/pagination/cursor tests; C1 Partly confirmed, C2/C3
  Confirmed, C4 acceptance.
- IU-093 (Decision needed, D, d-iu-093): global visibility/cancel authority —
  role-only gates (inventory roles read, inventory_user/system_admin act),
  no actor/location/destination/owner/four-eyes scoping in list/detail/cancel,
  only role tests; DEC-01/MW-19 context but global authority not explicitly
  documented; C1 Confirmed, C2 Decision needed, C3 acceptance Not a bug.
- IU-094 (Confirmed, P2, G04): read-only copy for master_data_admin —
  master_data_admin read via INVENTORY_ROLES not TRANSFER_ROLES; list
  subtitle action-oriented (`Move stock...`) with read-only callout below;
  cancelled detail shows generic `This transfer is cancelled. Corrections
  after receipt...` panel for all non-dispatched roles incl. read-only;
  C1-C3 Confirmed, C4 Not a bug.
- IU-095 (Decision needed, D, d-iu-095): oversight access for reporting_manager
  — excluded from INVENTORY_ROLES (backend 403, dashboard /no-access); six
  RoleCode roles only, no auditor/finance role; TRD decision required/LLD
  blocked, confirm/no posting rights; C1/C2 Confirmed, C3 Decision needed, C4
  Not a bug.
- IU-096 (Decision needed, D, d-iu-096): cancellation metadata exposure —
  StockTransferOut/serialize_transfer return cancel_reason, cancelled_by/
  name/at to all inventory roles incl. read-only master_data_admin (mda list/
  detail 200); detail shows Cancelled by/reason; master_data_admin also has
  audit access incl. stock_transfer cancel payload; C1 Confirmed, C2 Decision
  needed, C3 Not a bug.
- IU-097 (Not a bug, V, G04): dual-role union access verified — dashboard
  hasRole/rolesAllow and backend ensure_roles intersection allow
  field_visitor+inventory_user via inventory_user; pure field_visitor denied
  by route matrix/guards/backend gates; targeted tests passed (backend MW-19
  role test 1 passed; dashboard access 25 + guards 56 = 81 passed). Repo
  DEV_SETUP seeds one account per role vs QA dual-role roster unverified; no
  dedicated union/pure-field GET transfer test.
- IU-098 (Not a bug, V, G06): cycle-count core/self-approval verified —
  count routes require inventory, inventory_user lifecycle tests pass,
  submit creates proposed adjustments and approve blocks submitter with
  SELF_APPROVAL_FORBIDDEN; targeted backend tests 2 passed in 3.28s; explicit
  field_visitor MW-20 role assertion missing.
- IU-099 (Confirmed, P1, G06): cycle-count mobile overflow — at <=860px
  `.nav` is a non-wrapping flex row (:1415-1418) and inventory_user has 8
  links whose sum exceeds 390px content width (~350px) and fits ~784px at
  820px, matching reported 639px at 390; `.audit-table-wrap` contains the
  900px table scroll; exact pixel width unmeasured; C1/C2 Confirmed, C3 Not
  a bug; matching TODO g01-build-shell, shared shell fix. (Line numbers for
  `.sidebar` 1404-1412 / `.nav` 1419-1422 corrected by appended record during
  IU-100 random citation recheck.)
- IU-100 (Confirmed, P1, G06): blind count shows 0 match — list page renders
  `Hidden (blind)` for blind draft/in-progress but unconditionally renders
  `{item.match_count} match` subline (cycle-counts/page.tsx:195-208); backend
  reveal_expected false while blind/in-progress keeps matches 0
  (services/inventory.py:7738-7775,7921), so UI shows 0 match; C1/C2 Confirmed,
  C3 Not a bug; TODO g06-build-lifecycle.
- IU-101 (Confirmed, P1, G06): new count preselects location — form
  initializes `locationId` to `previous?.location_id ?? locations[0]?.id ?? ""`
  (CycleCountCreateForm.tsx:33-35), so new counts start with first active
  location (CENTRAL-STORE in demo ordering) selected; can start without
  explicit choice; action validates blank only when no previousId; C1/C2
  Confirmed, C3 Not a bug.
- IU-102 (Confirmed, P2, G06): New/Used cards and sticky actions — backend
  creates line per material × condition (COUNT_CONDITIONS new/used); sheet
  maps each line to separate `.count-line-card` with repeated material title;
  condition plain meta text/no badge/grouping; progress/actions in non-sticky
  `.count-sheet-toolbar`; C1-C3 Confirmed, C4 Not a bug.
- IU-103 (Decision needed, D, d-iu-103): count location scoping — all count
  routes require_inventory (inventory_user/mda/system); optional location
  filter on list; no user-location/ownership restriction on detail/create/
  start/update/submit/cancel; dashboard requires INVENTORY_ROLES/all locations;
  MW-20 :36 role matrix grants access without location scope; C1 Confirmed,
  C2 Decision needed, C3 Not a bug.
New findings in IU-104–IU-120 (G06 cycle counts IU-104–IU-109; G08 centres IU-110–IU-120; full bullets in `review_progress.md`):

- IU-104 (Confirmed, P1): duplicate of IU-099 mobile shell overflow (`.nav` non-wrap flex row :1419-1422 inside wrapping `.sidebar` :1404-1412); exact 390/820px unmeasured. `g01-build-shell`.
- IU-105 (Confirmed, P1): blind list still shows `0 match` (same root cause as IU-100); reveal copy exists (`CycleCountSheet.tsx:792-795`) but blind hints :312-314/:351-352. `g06-build-lifecycle`.
- IU-106 (Confirmed, P1): explicit location required + pre-start location/scope review missing (duplicate/extends IU-101); `CycleCountCreateForm.tsx:33-35` defaults `locations[0]`, submit :264-288; actions.ts:57-95. `g06-build-lifecycle`.
- IU-107 (Confirmed, P2): duplicate/umbrella of IU-102 — per-condition cards, non-sticky toolbar; `CycleCountSheet.tsx:345-405,434-541`; `globals.css:2391-2403` (only `.sidebar` sticky :82-85). `g06-build-scan`.
- IU-108 (Confirmed, P2): count list lacks code/date filters (`api/v1/inventory.py:1246-1261`); new count fetches `/v1/materials?limit=200` (`cycle-counts/new/page.tsx:42-46`), client-side picker search (`CycleCountCreateForm.tsx:59-73`), material 201 unselectable. `g06-build-lifecycle`.
- IU-109 (Confirmed, P2): result report lacks counter/time columns (`CycleCountSheet.tsx:668-752`) though API returns `last_counted_by/name/at` (`api_schemas/inventory.py:834-836`, services :7782-7819/:8142-8167, types :1048-1050). `g06-build-lifecycle`.
- IU-110 (Partly confirmed, P2): centre search placeholder/label nuance; no Clear search action; district/PIN backend-supported (`api/v1/centres.py:94-118`, services :384-389) but UI q-only; q name-only (:381-382). `g08-build-directory`.
- IU-111 (Confirmed, P2): `centres/page.tsx:25-26` limit=100 and ignores `next_cursor`; meta `{items.length} active` :41-45; error leaves 0 active with error; CentreList has no total. `g08-build-directory`.
- IU-112 (Confirmed, P1): no cursor/next_cursor/Next/Previous UI though backend returns cursor (`services/centres.py:369-403`). `g08-build-directory`.
- IU-113 (Confirmed, P2): `<div className="table-head" aria-hidden="true">` (`centres/page.tsx:87`) with link rows of spans; `.table` overflow-x auto min-width 760 (`globals.css:533-566`), no mobile labels. `g08-build-directory`.
- IU-114 (Partly confirmed, P3): plain phone text (`centres/[id]/page.tsx:128-132`, no `tel:`), coordinates :155-161 no map link, raw `verification_status` :97-100, raw services :104-113 (fixtures readable); C4 Partly. `g08-build-directory`.
- IU-115 (Confirmed, P2): no guidance / visible `Suggest a correction` route though backend change-request API exists (`centres.py:135`); verification POSTs approver-only (`:195-260`), no verification controls in dashboard; C1 Confirmed, C2/C3 Not a bug. `g08-build-workflow`.
- IU-116 (Confirmed, P1): missing requester correction form, requester status/history and centre version history; approver `/queue` gated APPROVER_ROLES (:32) and `/queue/[id]` already renders proposed-vs-current diff (`updateRows` :90-115) so blanket no-diff claim is False positive; already AUD-15/DB-07; overlap G08/G09 ownership Partly; backend tests 2 passed 0.53s. `g08-build-workflow`.
- IU-117 (Decision needed, P2): creation route has no role gate beyond active actor (`centres.py:55,135`; `services/centres.py:442`); decision route enforces APPROVER_ROLES (`change_requests.py:92-115`); dashboard INTERNAL_ROLES includes inventory_user/website_admin (`domain/access.ts:65-70`), tests use FIELD_PHONE; submitter policy `d-iu-117` undecided; no matching TODO (`Missing task`).
- IU-118 (Confirmed, P2): verification POSTs `require_approver` (:203,232), GET `require_actor` (:256); no dashboard verification controls, raw `verification_status` display (`centres/[id]/page.tsx:99`); C1/C3 Confirmed, C2/C4 Not a bug positive. `g08-build-workflow`.
- IU-119 (Confirmed, P2): umbrella duplicate of IU-110/111/112 (q-only, limit=100/ignored cursor, `items.length active`). `g08-build-directory`.
- IU-120 (Confirmed, P2): no change/version history UI/contract; detail shows only `v{version}` (:58-61) and Approved (:145-164); CentreOut only version+approved_at; no history table/endpoint; audit events/APIs exist (`audit.py:39,124`) and `/audit` page exists gated AUDIT_ROLES with entity/action filters, but it is not linked from centre detail. `g08-build-workflow`.

New findings in IU-121–IU-134, IR-001–IR-009, MDA-001–MDA-007 (full bullets in `review_progress.md`):

- IU-121 (Confirmed, P2): reports first screen for inventory_user — defaults Visits tab, own-visit vs all-material scope asymmetry unstated, generic empty banner, no Open Materials CTA. C1-C3 Confirmed, C4 Not a bug.
- IU-122 (Confirmed, P1): report filters carry-over/validation — stacked fields/no Clear/presets/chips; status/district/transaction_type leak across tabs causing raw `Unknown status.`; reversed dates empty success; malformed generic error/blank input; backend filters unsurfaced; district exact free text. C1-C6 Confirmed, C7 Not a bug.
- IU-123 (Confirmed, P2): summary/export clarity — current-page count only, no totals/scope/period; export scope/cap unstated; JSON preview downloads (proxy fallback attachment, no dated filename); CSV no truncation marker/JSON no truncated flag; columns differ; exports enabled on invalid query. C1-C4 Confirmed, C5 Not a bug.
- IU-124 (Confirmed, P1): report table layout/mobile — fixed px grids/min-width 760/no fluid priority, no mobile labels/cards, no scroll cue/sticky column; shell `.nav` non-wrap shared with G01; pixel widths unmeasured. C1-C3 Confirmed, C4 Not a bug.
- IU-125 (Confirmed, P2): labels/time — Engineer is submitted_by, bare dashes on stock movements, lowercase status options/plain verification, Adjustment increase filter includes decreases, server-UTC unlabeled time. C1-C5 Confirmed, C6 Not a bug.
- IU-126 (Confirmed, P2): drill-down/paging/a11y — no links; gates inventory/material INVENTORY_ROLES, centre INTERNAL_ROLES, ticket TICKET_APPROVER_ROLES; forward-only Next, no sort/page size/help; div table/tabs aria-current/no aria-live; global focus-visible exists; sidebar lists all roles (`Field visitor · Inventory`). C1-C5 Confirmed, C6 Not a bug.
- IU-127 (Decision needed, P2): backend reports/exports require_actor only; field/website 200 own-scope; dashboard gates REPORT_VIEW_ROLES; stale global-scope claim corrected; field-app exception vs require_roles policy decision; no matching TODO. C1/C2 Confirmed, C3 Decision needed, C4 Not a bug.
- IU-128 (Decision needed, P2): invisible scope asymmetry — materials all/visits own, default Visits, no scope metadata in backend responses; product decision whether pure inventory users need Visits. C1-C3 Confirmed, C4 Decision needed, C5 Not a bug.
- IU-129 (Confirmed, P2): unreachable backend filters — UI 4 filters/tab vs backend centre/engineer/material/approval_state/model/service_type/limit; district exact free text; Materials lacks district/location backend too; URL limit ignored; screen/export links share filters (positive). C1-C4 Confirmed, C5 Not a bug.
- IU-130 (Confirmed, P2): export truncation/validation — cap hidden, no CSV marker/no JSON truncated flag, no JSON filename, columns differ, invalid carried filters 422 only on click, reversed dates 200 header-only; cursor ignored as intended. C1-C5 Confirmed, C6/C7 Not a bug.
- IU-131 (Confirmed, P2): role-aware drill-down — rows no links; inventory_user can open movement/material/centre; tickets denied to inventory_user and master_data_admin; duplicate IU-126. C1-C3 Confirmed, C4 Not a bug.
- IU-132 (Confirmed, P3): date/time semantics — UTC filter boundaries vs BRD IST display (BRD:84,232), formatDateTime no timezone/label, reversed/malformed handling gaps, no timezone boundary tests. C1-C5 Confirmed, C6 Not a bug.
- IU-133 (Decision needed, P2): no totals/forward-only Next/only visits+materials CSV/JSON/no PDF/Excel/no Finance role; BRD DB-23 R2 families and Finance role to confirm; scope must be agreed. C1-C3 Confirmed, C4 Decision needed, C5 Not a bug.
- IU-134 (Confirmed, P3): backend 11 report/export tests solid; dashboard only static `/reports` guard matrices, no page/component/e2e tests; backend gaps on reversed/timezone/truncation/filename/website_admin. C1 Not a bug positive, C2/C3 Confirmed, C4 Not a bug.
- IR-001 (Not a bug, V): receipt role split verified (inventory_user/system_admin direct post; mda read-only/403; field/rm 403; cost hidden/explained). 3 targeted MW-18 tests passed 2.93s.
- IR-002 (Decision needed, D): inventory_user cannot capture received cost; d-ir-002 decision whether intended handoff or approved workflow; overlaps d-iu-062/d-iu-065. C1 Confirmed, C2 Decision needed, C3 Not a bug.
- IR-003 (Not a bug, V): inventory page gate INVENTORY_ROLES and backend require_roles DB-role check verified (2 targeted tests passed 1.47s); shared field-app require_actor read routes noted.
- IR-004 (Not a bug, V): stock workflows/role-specific controls verified; SELF_APPROVAL_FORBIDDEN on submitter approve, own reject/withdraw allowed; MW-01 governance test passed 1.73s.
- IR-005 (Not a bug, V): transfer role gates verified; mda read-only/restricted + POST 403; others /no-access + 403; MW-19 role test passed 1.66s. (Appended correction fixed task_coverage typo.)
- IR-006 (Confirmed, V): wizard core behaviours verified in code (C1-C7 Not a bug); acceptance `Tests pass and guard these behaviours` unmet — no component/e2e tests, only helper tests (C8 Confirmed).
- IR-007 (Not a bug, V): receive/cancel dialogs, compensating return, idempotent replay/audit verified; full MW-19 suite 8 passed 12.38s (SQLite).
- IR-008 (Not a bug, V): restated transfer role gates; INVENTORY_ROLES/TRANSFER_ROLES constants and behaviour agree; duplicate IR-005.
- IR-009 (Confirmed, V): restated wizard/validation behaviours and 9/10/500/501 boundary logic verified (C1-C6 Not a bug); exact reason boundary tests missing per LLD (C7 Confirmed).
- MDA-001 (Confirmed, P1): locations require manual UUIDs for Engineer user/Warehouse links; table shows raw UUIDs/no own ID; no locations task.
- MDA-002 (Confirmed, P1): required link fields statically labelled `(optional)` despite backend kind rules (Engineer active user; Van active Stores warehouse); no Kind-dependent indicators.
- MDA-003 (Confirmed, P2): location create errors page-banner only; backend `fields[]` discarded; no field highlight/focus/value preserve.
- MDA-004 (Confirmed, P2): location create values lost on failure (error-only redirect, uncontrolled inputs).
- MDA-005 (Confirmed, P2): link fields lack per-Kind helper/guidance; Warehouse location ID expects UUID so ND-STORE code fails generic 422.
- MDA-006 (Confirmed, P2): table shows raw user/warehouse UUIDs; StockLocationOut lacks name/code fields; own ID not shown.
- MDA-007 (Confirmed, P1): no dashboard edit for location code/links (toggle active only); backend PATCH supports name/kind/links/active not code; stock/pending deactivation guards exist.

New findings in MDA-008–MDA-017:

- MDA-008 (Confirmed, P2): locations no search/active filter (loads inactive together), no deactivation confirmation/advance warning; backend 409 message shown only post-attempt via banner, no resolution links.
- MDA-009 (Decision needed, V): Stores rule verified (no user link; optional active-Stores parent not self); parent-Stores policy needs decision; no explicit Stores-parent test.
- MDA-010 (Not a bug, V): Van requires active Stores UUID not code; inactive/non-Stores/missing rejected by code; add inactive/code-string tests.
- MDA-011 (Not a bug, V): Engineer requires active user UUID; Stores/Van user links rejected; add inactive/unknown-user tests.
- MDA-012 (Confirmed, P2): umbrella conditional selectors/errors/value preservation/names/edit/search/deactivation warning all absent.
- MDA-013 (Confirmed, P1): duplicate active Engineer kits per user allowed (no service check/DB constraint); `engineer_location_id` `.limit(1)`; P1 data-integrity fix + data audit.
- MDA-014 (Confirmed, P1): movement page silently ignores inactive/unknown URL location_id, generic placeholder/hint only; kind not cause.
- MDA-015 (Partly confirmed, V): developer grid-improvement claim not in diff; responsive CSS exists from 9bb5b8e, but compact labels absent and unassigned rows (8 spans) misaligned under 9-col header; typecheck/lint clean.
- MDA-016 (Confirmed, P0): review card lacks nameplate photo/no-photo state despite backend field/access; nameplate test passed 0.43s.
- MDA-017 (Confirmed, P0): review action bare redirect loses q/cursor/filter, returns queue top, generic banner no item name, no returnTo/Undo.

New findings in MDA-018–MDA-037:

- MDA-018 (Confirmed, P0): errors wipe review form; no useActionState/inline errors/client link-model validation.
- MDA-019 (Confirmed, P0): generic decision labels, reject note not required anywhere, no Reject confirmation, picker never disabled; reject-note policy shared G09/G12.
- MDA-020 (Confirmed, P1): queue hard-coded limit 100 ignoring next_cursor; `N pending` mislabels current page; item 101 unreachable.
- MDA-021 (Confirmed, P1): reviewed items unfindable (pending only, no tabs/history/reopen), though backend filter and re-review allowed; no reviewer_name.
- MDA-022 (Confirmed, P1): native model select per card ×200 models (20k options), no combobox/grouping/prefilter/master-detail.
- MDA-023 (Confirmed, P1): fixed newest-first; no >48h staleness cue; no Model review nav badge.
- MDA-024 (Confirmed, P1): no create-model UI on review/admin despite POST /v1/models; role gate mismatch (require_approver vs master-data); overlaps MDA-037.
- MDA-025 (Decision needed, P1): no grouping/bulk link or prior-different-model warning; bulk linking new scope to confirm.
- MDA-026 (Confirmed, P1): equipment history/attachment endpoints unsurfaced; centre not linked; asset_ref/install/warranty not shown.
- MDA-027 (Confirmed, P1): search polish/focus/idempotency key/deep links absent; pending button state present.
- MDA-028 (Confirmed, V): brand-fill blank make verified; UI helper text absent.
- MDA-029 (Not a bug, V): product code picker display + case-insensitive uniqueness (test passed 0.33s).
- MDA-030 (Confirmed, P1): no admin model create UI despite POST /v1/models; duplicate of MDA-024/MDA-037.
- MDA-031 (Confirmed, P2): no model search/filter UI; hardcoded limit 200 no pagination/cap notice.
- MDA-032 (Confirmed, P2): model save/error bare redirect loses place; generic unnamed banner.
- MDA-033 (Confirmed, P3): up to 200 open full edit forms, no scannable list.
- MDA-034 (Confirmed, P2): no model deactivation confirmation/impact warning; no backend guard.
- MDA-035 (Decision needed, P3): inactive+published allowed and counted as published; rule decision missing G11 task.
- MDA-036 (Confirmed, P3): model.updated audit exists; no history link on admin models.
- MDA-037 (Confirmed, P0): Create model recommendation missing on admin/review; role gate/test gap; duplicate of MDA-024/MDA-030.

New findings in MDA-038–MDA-057:

- MDA-038 (Confirmed, P0): inline consequence copy absent in full (only partial product-code/description hints exist); Brand bullet blank-Make-only nuance; corrected record appended.
- MDA-039 (Confirmed, P0): model per-model named feedback/anchor/useActionState/inline errors/value preserve missing.
- MDA-040 (Confirmed, P0): model search/filter/pagination/URL-driven state missing (umbrella MDA-031).
- MDA-041 (Confirmed, P0): model deactivation not ConfirmActionForm; no usage count/Cancel-leaves-active (extends MDA-034).
- MDA-042 (Confirmed, P1): models table+single editor missing; 200 full forms (dup MDA-033).
- MDA-043 (Confirmed, P1): disabled product-code input, no Published pill, no warn/prevent Inactive+Published.
- MDA-044 (Confirmed, P1): inline field errors + description counter missing; immutability hint present.
- MDA-045 (Confirmed, P1): no Model review pending-count cross-link; no audit link filtered model.updated (dashboard /audit page exists gated AUDIT_ROLES); equipment link deferred DB-09.
- MDA-046 (Confirmed, P1): title/subtitle and import note inaccurate/missing (template docs-only; /admin/import materials/opening_stock only).
- MDA-047–MDA-051 (Not a bug, V): service-types gates, include_inactive count, create form, edit panels/immutable code, generic banners baseline verified.
- MDA-052 (Confirmed, V): hidden rules verified true; UI not communicating; per-rule tests missing; approval-override wording decision.
- MDA-053 (Confirmed, P0): service-types generic `?updated=1` banner/no name/anchor/focus; lands top.
- MDA-054 (Confirmed, P0): service-types errors wipe typed input; no inline errors/pending/idempotency key; double-click duplicate conflict.
- MDA-055 (Confirmed, P0): plain checklist textarea, no row editor/counter/preview/limits before submit.
- MDA-056 (Confirmed, P0): service-types helper copy mismatches backend; no code prefill/preview/pattern check.
- MDA-057 (Confirmed, P0): no service-types deactivation confirm/dirty/beforeunload; multi-panel forms wipe other unsaved edits.

New findings in MDA-058–MDA-077:

- MDA-058–MDA-065 (G11 service types): summary list/expand missing; header K/L counts + client filter tabs missing; Code disabled input/no tag+copy; no usage count or history link; stale query banners unnamed/no focus; a11y marks/describedby/auto-grow/counters missing; /audit cross-link missing (approval-rules UI absent so deferred); empty state missing. All Confirmed except noted partials.
- MDA-066–MDA-072 (G07 import): workflow order/prerequisites not explicit; no field guide; materials batch no row preview + upsert clearing warning not prominent; flat errors/no How-to-fix/error-CSV note; confirm summary materials counts+warning adjacent present but opening-stock quantities-by-location missing (Partly confirmed); no recent-batches list/API; narrow import tables 820/980/760 min-widths no cards/cue.
- MDA-073–MDA-077 (G09 queue): header items.length as `N pending` (limit 100) no tab counts/backend counts; next_cursor ignored no pager/101st unreachable; detail/breadcrumb/decide redirects lose status/cursor/scroll (no returnTo); generic unnamed decision banner (centre_id returned but discarded, no Open centre/Back to pending); decision note wiped on errors, no useActionState/confirm for Reject/Return, return note required but reject optional.

New findings in MDA-078–MDA-097:

- MDA-078 (Confirmed, P0): Approve has no readiness preflight (mandatory fields, tax IDs, duplicate code, stale version appear only after submit); no warning that approving contact change revokes verification; duplicate matches are informational side panel only.
- MDA-079–MDA-085 (Confirmed; MDA-085 P1): queue rows lack changed-field chips/reason/evidence count, decided-by/age/comment; no sort param/aging (>48h) emphasis; only status filter forwarded (kind/centre/requester unsupported, no q/chips/Clear); single generic empty state on all tabs; no 'Next pending'/queue position; no pending-count nav badge; Returned rows lack awaiting-resubmission/new-proposal state/links. MDA-085 also confirms ProposalOut has no resubmission relation field.
- MDA-086 (Confirmed, P2): `decideAction` generates `crypto.randomUUID()` at invocation time (actions.ts:37) with no hidden per-form key; retries submit a new Idempotency-Key, so backend replay misses and the second call hits 409 INVALID_STATE_TRANSITION ('This request has already been decided.') instead of replaying.
- MDA-087 (Confirmed, P2): decide enqueues centre_proposal_<status> to requester phone (backend outbox tested) but success banner/detail Decision panel never show 'Requester notified' or masked phone; no 'View request audit' link (/audit supports change_request only for system_admin); detail Request panel already shows full requester phone.
- MDA-088 (Confirmed, P2): status filters are role-less div aria-label 'Filter by status' (not nav 'Change request status'); ages plain text (no `<time dateTime title>`); banners have live roles but no focus move after decision; row-link focus-visible already satisfied by global rule (claim Not a bug).
- MDA-089 (Decision needed, P1): duplicate handling display-only vs BRD DB-05 link/reject-as-duplicate; MERGE rejected UNSUPPORTED_REQUEST_KIND; duplicate_candidate_id stored but not surfaced; audit doc DB-05 row stale; TRD 'Covered by implementation case' unnamed so scope unresolved.
- MDA-090 (Confirmed, P0): Approve blind to duplicates/readiness (same root as MDA-078); create branch no duplicate gate, post-submit failures MANDATORY_FIELDS_MISSING/tax/CENTRE_CODE_EXISTS/STALE_CHANGE_REQUEST; no pre-flight.
- MDA-091 (Confirmed, P1): /centres/[id] read-only; no UI to raise change request or run contact verification despite backend endpoints; queue only fed by Android.
- MDA-092 (Confirmed, P1): queue limit=100 ignores next_cursor, header items.length, no per-status counts, no approver nav badge; no silent truncation unmet.
- MDA-093 (Confirmed, P2): backend supports kind/centre_id/requester_phone/cursor, UI only status; no q search; fixed newest-first sort no aging; ProposalOut lacks LLD §6.10 age_hours and submission summary.
- MDA-094 (Confirmed, P2): no prior-request/version history panel while deciding; backend centre_id filter + centre.version/centre_version exist; no dedicated version-history endpoint; centre page also omits version.
- MDA-095 (Confirmed, P1): G7 bundle verified — reject note optional/only Return requires; returned resubmission linkage absent; centre decision notification enqueued without recipient_user_id so never in requester /notifications inbox; approve discards centre_id/no centre link/next pending; per-invocation randomUUID breaks replay.
- MDA-096 (Confirmed, P0): duplicate resolution unimplemented — no flagged duplicate_candidate_id display, no Link-to-centre/Reject-as-duplicate actions or duplicate_of_centre_id schema/migration/OpenAPI, MERGE rejected, no threshold 0.85 block/acknowledgement audit, no tests.
- MDA-097 (Confirmed, P0): no readiness pre-check endpoint/checklist on detail; Approve always enabled; no green/amber/red statuses/disabled-on-red; no tests.

New findings in MDA-098–MDA-117:

- MDA-098 (Confirmed, P0): centre detail still read-only — no Propose correction form/UI action (POST exists) and no contact-verification panel; queue can only be fed by Android; double-build ownership risk with IU-116; backend contact verification has 7 tests (correction appended).
- MDA-099 (Confirmed, P0): no 'Previous requests for this centre' panel, no centre.version/last approved change, no version-history link on queue detail despite GET /v1/change-requests?centre_id and CentreOut.version/approved_at.
- MDA-100 (Confirmed, P0): G7 bundle — reject note optional (only Return enforced); centre_proposal_* enqueue lacks recipient_user_id and curated BUILT_IN_APPROVAL_TITLES entries so decisions never appear in requester /notifications inbox; action discards centre_id; per-invocation randomUUID breaks replay.
- MDA-101 (Confirmed, P1): queue next_cursor not wired (no Load older/Newer/cursor URL), no status counts (ChangeRequestList items+next_cursor only; no /counts route), no approver nav badge.
- MDA-102 (Confirmed, P1): backend lacks q filter/order=oldest|newest (fixed created_at desc); UI forwards only status; ProposalOut lacks LLD §6.10 age_hours/submission summary; ageing export conditional not explicit in FR-020 (claim Not a bug).
- MDA-103 (Confirmed, P1): returned-loop tracking absent — Returned tab no awaiting/new-proposal state, pair link or inline return note; no supersedes_request_id in model/create/API/Android.
- MDA-104 (Confirmed, P2): no per-request audit link on queue detail; /audit change_request filtering works only for system_admin (AUDIT_MDA_ENTITIES excludes it; reporting_manager no /audit); no 'Requester notified (masked phone)' in decision summary; audit event names themselves correct (claim Not a bug).
- MDA-105 (Confirmed, P2): decision summary omits related/superseded requests, centre.version after approval and R-03 verification-revocation side effect; backend side effects/audit correct (claim Not a bug), DecisionResponse lacks version/flag.
- MDA-106 (Confirmed, P2): queue polish missing — no position ('3 of 12'), no Approve & next pending, no focus management, single generic empty state across tabs.
- MDA-107 (Confirmed, P1): /commercial register read-only (GET register/approvals/export only) while subtitle promises quotations/PO/conversion; backend full routes; AUD-11/MB-11/MP-09/WF-10/WF-11; DEC-01 role decision.
- MDA-108 (Confirmed, P2): register UI forwards only status/po_status/limit=50/cursor; backend accepts ticket_id/centre_id/engineer_id/crm_id/from_date/to_date/min_value/max_value; no search/q, centre/engineer/date/value filters or Clear; BRD DB-19 R1.2 Planned.
- MDA-109 (Confirmed, P2): subtitle claims conversion but no conversion rate/stage values/totals/mismatch summary/ageing; CommercialRegisterList has items+next_cursor only; no aggregates endpoint (DB-19, LLD §4.5).
- MDA-110 (Confirmed, P2): ageing only relativeAge(created_at); issued_at/valid_until/version/po_value_paise returned unused; no expiry countdown/overdue/expiring flag; register list doesn't call _refresh_expiry so expired status can be stale.
- MDA-111 (Confirmed, P1): pending_approval set by service (quotation :1130, PO :1622) but excluded from backend filter sets (422) and UI chips; TODO None/Missing task.
- MDA-112 (Confirmed, P2): `number ?? 'Draft'` mislabels pending_approval and amended draft versions; version not shown; StatusPill shows Pending Approval in status column but identifier says Draft.
- MDA-113 (Confirmed, P2): amend creates new Quotation version+1; source stays issued/expired; no parent/superseded field in model/QuotationOut/register (audit payload only); register shows no version/revised-from/superseded marker.
- MDA-114 (Confirmed, P1): /commercial gate APPROVER_ROLES includes master_data_admin; row link to /tickets/{id} gated TICKET_APPROVER_ROLES excludes MDA → clicking row lands /no-access (AUD-04/MB-04/DEC-03/WF-03).
- MDA-115 (Confirmed, P1): register backend scope uses TICKET_APPROVER_ROLES for is_approver and self-visitor fallback, so master_data_admin (page allowed) sees effectively empty register; gate and scope disagree.
- MDA-116 (Confirmed, P2): header meta shows items.length (limit 50) + raw status only; no total/'Showing x–y', PO filter omitted, no loaded-after-success state; bottom Next page only; schema no total.
- MDA-117 (Confirmed, P3): forward-only cursor paging (Next page only), no Back/First page/cursor history, no page-size selector (hardcoded 50; backend allows 500).

New findings in MDA-118–MDA-137:

- MDA-118 (Decision needed, P3): register fixed created_at desc order, no sort or filtered CSV (exports visits/materials only); linked gaps confirmed — approve reject reason enforced only in dashboard action/UI not backend schema/service; no approval-rules/delegations UI despite routes; no quotation/PO approval-chain history UI; approval inbox rows link to /tickets dead-end for master_data_admin; finance export gated APPROVER_ROLES with no finance role (DEC-01). Required outcome 'Scope agreed' unresolved.
- MDA-119 (Confirmed, P0): register rows link to /tickets/{ticket_id} (dead-end for MDA); no commercial detail page composing quotation/lines/GST split/totals/PDF/deliveries/PO/approval chain/releases; backend routes ready.
- MDA-120 (Confirmed, P0): filter UI still two status chip strips; no compact filter bar with search/centre/engineer/date/value/applied chips/Clear; pagination preserves only status/po_status; backend lacks free-text q.
- MDA-121 (Confirmed, P0): no conversion & ageing KPI row; subtitle claims conversion/POs not shown; CommercialRegisterList items+next_cursor only, no aggregate endpoint; 'Matches subtitle' unmet.
- MDA-122 (Confirmed, P0): 'Draft' label for pending-approval/amended quotes, no version badge, one generic 'No quotations match' empty state with no Clear CTA or filtered-vs-empty distinction.
- MDA-123 (Confirmed, P1): StatusPill tones lack issued/accepted/expired (all neutral; no pill-info CSS); PO status shown as plain text not pill.
- MDA-124 (Confirmed, P1): ambiguous 'incl. tax' wording on register and finance-export summary; amounts left-aligned (no right align/tabular); three formatters (local page formatPaise, lib/finance-export formatPaise, lib/format formatInrFromPaise).
- MDA-125 (Confirmed, P1): mismatch rendered as Δ ₹abs hiding sign (register/approvals); no 'PO higher/lower by'; tolerance commercial_po_tolerance_minor not exposed in register/ApprovalInboxItem schemas, no above-tolerance highlight; backend signed mismatch tested.
- MDA-126 (Confirmed, P1): PDF status muted queue-sub only, failed/pending not flagged, no retry/download action or PDF proxy/detail page (backend PDF routes exist).
- MDA-127 (Partly confirmed, P1): commercial row header aria-hidden and Link rows unlabelled/no table semantics; focus-visible already satisfied globally (claim Not a bug); 44px touch target lacks explicit rule/measurement (claim Partly confirmed).
- MDA-128 (Confirmed, P1): mobile PO cell reuses .queue-age (no overflow) right-aligned auto grid col; quote number uses 10px mono .ticket-code with ellipsis; no manual clipping check.
- MDA-129 (Confirmed, P1): no shared Register | Approval inbox | Finance export sub-nav/tabs with active state; inbox link has no count; terminology mixes 'Quotes'/'Quotations'.
- MDA-130 (Decision needed, P2): optional efficiency ideas absent (saved/default filters, sort, density 50 vs 100, keyboard nav, register CSV export); claims Not a bug as optional, 'Only if approved' product decision pending.
- MDA-131 (Decision needed [D]): reporting_manager commercial baseline verified (open page, register own+manager+team visitors, row links work, inbox approvals role/delegation non-own); gaps: no workspace UI, read team scope exceeds write ensure_can_update (tickets.py:251-262), no filters/conversion/chain; decide read/write team policy d-mda-131.
- MDA-132 (Decision needed [D]): master_data_admin can open page+finance export but register effectively empty (TICKET_APPROVER_ROLES scope), row links /no-access; can POST/PATCH rules via require_approval_admin (MASTER_DATA_ROLES) and decide steps only if rule names MDA, but PO approve/quotation/release routes forbid via require_ticket_approver; no rules UI; decide DEC-01/DEC-03 remove vs read-only scope d-mda-132.
- MDA-133 (Confirmed, P2): system_admin global register scope and row links work; self-approval blocks preserved with tests (claims Not a bug); still missing workspace/filters/KPIs, rules/delegations admin, chain history and finance-export audit visibility (finance export audit entity commercial_finance_export recorded, only reachable via generic /audit).
- MDA-134 (Decision needed, P2): inventory_user excluded from /commercial and nav; no price exposure currently (cost masked; finance export approver-gated) — acceptance holds; inventory movement/release rows lack quote/PO/release context (detail panel only derived release status/parts_release_id prefix); decide surface references vs DEC-01 access.
- MDA-135 (Decision needed, P2): field_visitor excluded from /commercial and /tickets/[id] dashboard (TICKET_APPROVER_ROLES); backend own-ticket quotation/PDF read permitted via require_actor + ensure_can_view, other tickets 403 tested; no read-only Commercial panel on ticket page (new scope; decide dashboard panel vs Android).
- MDA-136 (Partly confirmed, P2/V): website_admin dashboard excluded and write/export APIs 403; read-list APIs (register/approval-inbox/approval-rules/approval-delegations) use require_actor returning 200 empty/scoped rather than literal 403; no website_admin commercial regression tests.
- MDA-137 (Decision needed [D]): no finance role in RoleCode (6 roles); finance export/outbox and approval decisions both under APPROVER_ROLES (no separation of duties); finance export audit event commercial_finance_export/finance_exported recorded, visible only via /audit AUDIT_ROLES; decide DEC-01/d-mda-137 finance role vs overload.

New findings in MDA-138–MDA-157:

- MDA-138 (Confirmed, V): inventory_user Materials capability verified (view/create/edit stock fields/manage actions; pricing read-only; cost hidden; API enforces with tests); validation gap only — no MaterialForm component/e2e regression test.
- MDA-139 (Confirmed, V): master_data_admin commercial/cost fields verified editable with API tests; same component/e2e test gap.
- MDA-140 (Confirmed, V): system_admin same materials capabilities + system-level access verified; same component/e2e gap.
- MDA-141 (Partly confirmed, V): reporting_manager no Materials master page and writes 403 verified; price/GST visible in material read APIs (PRICE_ROLES) not reports (no price/GST columns), cost hidden — LLD 'only in reports' wording inaccurate; component/e2e gap.
- MDA-142 (Confirmed, V): field_visitor/website_admin no Materials master page, writes 403, read masking no price/GST/cost verified; component/e2e + website_admin path test gap.
- MDA-143 (Confirmed, P1): materials list/detail/edit all fetch `/v1/materials?limit=200` and search by ID; material 201+ unreachable ('Material not found.'); backend cursor exists but no GET /materials/{id}; no >200/UI tests.
- MDA-144 (Partly confirmed, P2): create errors redirect to list losing values; update errors reload saved values; server errors banner-only no field/focus; duplicate messages name code/barcode/part number category but no conflicting value/material link (claim Partly); no tests.
- MDA-145 (Confirmed, P2): create success only 'Material created.' banner with no next-step panel/View material/Add another/Record opening stock; detail page opening-stock CTA already role-gated (claim Not a bug).
- MDA-146 (Confirmed, P2): search hint 'code or name' omits barcode/part number; no scanner guidance; stock filter only (no category/active filter); scanner input works functionally via canonical barcode search (claim Not a bug); no UI tests.
- MDA-147 (Confirmed, P3): MaterialForm image input shows format hint/replace text only; no current image preview or replacement preview; removal only on detail page; no tests.
- MDA-148 (Confirmed, P2): usability not established — no authenticated/mobile/keyboard/scanner/screen-reader persona results or automated persona/e2e tests recorded; review environment lacks QA accounts; no fabricated results.
- MDA-149 (Confirmed, P0): receipts table (7 cells) and picker (4 cells) reuse 5-column `.ledger` grid → wrap/misalignment/squeezed Receive button; <760px header hidden, 2-col unlabelled rows, no data-label anywhere (stock-ledger comparison inaccurate); no tests.
- MDA-150 (Confirmed, P0): receipts catalog `/v1/materials?limit=200`; search finds beyond-200 material then selection reload looks ID up only in catalog → 'not active or could not be found'; filter dropdown and initial picker slice (50) silently truncate; no GET by ID; no tests.
- MDA-151 (Confirmed, P0): SupplierReceiptForm stock preview falls back to default_location or availability[0] when selected location has no row, showing wrong location's on-hand/available/projected; no absent-row branch; no UI tests.
- MDA-152 (Confirmed, P0): typed supplier/GRN/invoice/date/location React state lost on 'Choose another material' (chooseAnotherHref built only from URL params); picker hint falsely promises preservation (only after Save & add another redirect sets query); no tests.
- MDA-153 (Confirmed, P0): receipts form autoFocus on Quantity (scanner misfocus); Enter submits Save receipt not next field; no Ctrl/Cmd+Enter; `.btn` ~41px <44px; inline auto-fit grid multi-column at 768px; `.receipt-form` has no CSS rule; no tests/manual evidence.
- MDA-154 (Confirmed, P3): only last saved receipt banner exists; no session line counter ('N receipts recorded for supplier/GRN today') or per supplier+GRN summary (S10); no tests.
- MDA-155 (Confirmed, P2): barcode auto-select only runs when text search returned zero candidates (skips when text also matched); only Receive button clickable, not whole picker row; no wrong auto-select guard for single match; no tests.
- MDA-156 (Confirmed, P3): supplier/GRN inputs have no datalist suggestions and no pre-save duplicate hint; duplicate feedback only post-409 error state with existingReceiptId link; no tests.
- MDA-157 (Confirmed, P2): receipts 'No active materials' EmptyState has no link to /inventory/materials/new; no-active-locations shows only disabled placeholder select with no link to /inventory/locations; EmptyState has no action prop; no tests.

New findings in MDA-158–MDA-177:

- MDA-158 (Confirmed, P2): receipt copy retains jargon ('post directly/immediately as received movements and never need a customer release', 'Direct-post · received movement') in subtitle/aside/form hint; plain 'Posts to stock immediately — no approval or sales order needed.' not present.
- MDA-159 (Confirmed, P2): locations/catalog load failures show only top banners; form still renders with unusable required select; submit not disabled on load failure and no inline retry; native required is only incidental guard.
- MDA-160 (Confirmed, P2): receipts list filters only Supplier/Material/From/To; no GRN/invoice search or location filter; route hardcodes location_id=None though list_transactions accepts it; no grn/invoice filter in route/service.
- MDA-161 (Confirmed, P1): receipt date filters send UTC T00:00:00Z–T23:59:59Z while table shows en-IN local times and labels omit UTC; backend uses inclusive <= date_to so 23:59:59.001–.999 excluded; no inline From≤To (server validates 422).
- MDA-162 (Confirmed, P3): receipts pager only forward cursor 'Next page' with current-page 'N receipts shown'; no Previous/First/total; filter_* dropped by draftParams/materialHref/chooseAnotherHref and add_another redirect.
- MDA-163 (Partly confirmed, P2): inventory detail uses approval wording for direct-posted receipts ('Approved', 'Stock is updated from this approved movement.', 'Decided by' self) and always shows Material slip panel ('No material slip was attached.'); Inventory decision panel not hidden for received/opening; receipt references only in ?received=1 banner/details panel, not header (Partly).
- MDA-164 (Confirmed, P2): no correction/void path for mis-posted receipts; no Record correction action; movementHref excludes adjustment_decrease; /inventory/new lacks reason prefill; only adjustment workflow with second approver exists.
- MDA-165 (Confirmed, P3): API returns received_cost_price_minor to COST_ROLES (masked for others) but receipts list never renders cost column/page total/valuation link; hidden-from-others guardrail holds (Not a bug claim); no UI tests.
- MDA-166 (Confirmed, P2): master_data_admin receipts page shows generic read-only callout ('Only inventory users or system admins can record...'); no role-aware review/cost explanation, next step or cost-entry role detail.
- MDA-167 (Decision needed [D]): master_data_admin is COST_ROLES but RECEIPT_ROLES excludes it (POST receipts 403; page canRecord false), so cost role cannot record received cost; role matrix row 106 vs MW-18 validation step 6 contradiction; decide d-mda-167; coordinate IR-002/d-iu-062/d-iu-065.
- MDA-168 (Decision needed [D]): Option A allow master_data_admin to post receipts not implemented/decided; current gates exclude (Not bug claim); needs role/test/doc updates if approved.
- MDA-169 (Decision needed [D]): Option B keep read-only + cost review view (cost column, missing-cost indicator for null snapshot, material edit link) not implemented/decided; alternative to A.
- MDA-170 (Confirmed, P3): receipts list hides cost from MDA/cost roles though API returns it; detail shows Received cost to COST_ROLES only (masked otherwise; Not bug claim); overlaps MDA-165/MDA-169.
- MDA-171 (Confirmed, P2/V): RM denied receipts page/nav/API correctly (page INVENTORY_ROLES; nav roles INVENTORY_ROLES; API require_inventory/require_receipt 403 tested test_mw18:547-573); gap's INTERNAL_ROLES rationale inaccurate (includes RM); component/e2e regression cover missing.
- MDA-172 (Decision needed, P2): Materials report includes received type but MaterialReportRow/table/CSV lack supplier/GRN/invoice/line/location fields; non-admin scope own/team submitter excludes inventory-posted receipts so RMs may see none; RM scope policy decision open; TODO None/Missing task.
- MDA-173 (Decision needed, P1): inventory_user receipts role roll-up — all linked defects still open (MDA-150/151/152/160/164/172); her receipts store received_cost_price_micro null (cost_snapshot None for non-COST role) and valuation falls back to current standard cost; decide whether historical cost snapshot required; 'All linked cases pass' unmet.
- MDA-174 (Confirmed, P2): system_admin can post + enter/view cost (only role with RECEIPT_ROLES+COST_ROLES); shared receipts defects remain, no void/override beyond adjustment, no cost column/CSV export, no bulk receipt import (imports only materials/opening_stock).
- MDA-175 (Decision needed [D]): master_data_admin receipts role summary — reads list/detail+cost(detail), cannot post/enter cost, list hides cost, read-only notice lacks role context; resolve RECEIPT_ROLES vs MW-18 policy and Option A/B; acceptance 'Decision applied' unmet.
- MDA-176 (Decision needed, P2): reporting_manager receipts role summary — no receipts page, Materials report only; receipt rows own/team-scoped omitting refs, no drill-through to receipt detail (non-linked rows; /inventory/[id] excludes RM); extend report/CSV fields and define RM scope or document exclusion; TODO None/Missing task.
- MDA-177 (Confirmed, P1): receipts page trusts query state — ?error=<text> rendered verbatim as error banner; ?saved=1&saved_id=<any uuid> fetches any transaction and shows 'Receipt recorded' without received-type check (fetch failure shows 'Supplier receipt recorded.'); spoofed state not ignored.

New findings in MDA-178–MDA-197:

- MDA-178 (Partly confirmed, P2): receipt form a11y — aria-describedby missing on invoice ref/date/GRN line no/note/cost (aria-invalid present on ref/date/cost but absent on line no/note); GRN describedby points to hint inside GRN-line-no field; picker/receipts tables div grids with aria-hidden headers; server field errors render without focus; no a11y tests/manual evidence.
- MDA-179 (Confirmed, P2): backend MW-18 coverage strong (role denials incl. MDA post 403, RM/field list 403, cost snapshot/role masking, inventory_user null cost); dashboard only validator/error-mapping unit tests + static access/guard tests, no component/E2E for receipts layout/keyboard/role rendering; 'Added' unmet.
- MDA-180 (Confirmed, P0): priority-list duplicate of MDA-149 responsive tables (7/4 cells vs 5-col ledger; no data-labels/dedicated grids; mobile header hidden).
- MDA-181 (Confirmed, P0): priority-list duplicate of MDA-150 material-by-ID selection/truncation counts (catalog limit 200, slice 50).
- MDA-182 (Confirmed, P0): priority-list duplicate of MDA-151 selected-location-only preview (fallback default/availability[0]).
- MDA-183 (Confirmed, P0): priority-list duplicate of MDA-152 draft persistence on choose-another (URL params only; hint overpromises).
- MDA-184 (Decision needed, P0 policy): priority-list master_data_admin receipt-posting policy vs MW-18 step 6 contradiction (RECEIPT_ROLES access.ts:36/deps.py:38-43 excludes MDA; MW-18 doc :61 says MDA/system_admin enters cost; master spec :106 says MDA no) — PO answer required d-mda-167/175/184, no code until answered.
- MDA-185 (Confirmed, P1): priority-list scanner/keyboard bundle (Enter→next field, autofocus strategy, sticky actions, 44px controls, single-column tablet, session line count) all absent; duplicates MDA-153/MDA-154/MDA-178.
- MDA-186 (Confirmed, P1): priority-list bundle duplicate of MDA-160/161/162 (GRN/invoice search + location filter + Previous/First pager + UTC/end-of-day date fix all absent).
- MDA-187 (Confirmed, P1): priority-list bundle duplicate of MDA-163/164 (receipt-specific detail wording/panels + Record correction prefill absent).
- MDA-188 (Decision needed, P1): priority-list duplicate of MDA-172 (receipt refs in Materials report/export + RM visibility decision; TODO None/Missing task).
- MDA-189 (Partly confirmed, P2): priority-list P2 bundle — cost column/total, CSV export, supplier/GRN suggestions + duplicate pre-hint, plain microcopy, empty-state CTAs, ?saved=/?error= validation all absent; aria fixes partial; split bundle across linked findings.
- MDA-190 (Confirmed, P2): transfer list only exposes status although backend supports source/destination/material filters; no quick filters, Needs receiving view or overdue indicator; Dispatched/in transit label exists but not prominent/default; Dest tasks findable unmet.
- MDA-191 (Confirmed, P1): transfers/new loads 200 materials + 500 availability rows; TransferWizard scan/select search only loaded arrays; no server-backed search/lookup by barcode/code/name/part number; valid material beyond first page unselectable.
- MDA-192 (Confirmed, P0): TransferWizard clamps projected source availability at 0 via Math.max, no 'Short by N' blocking state, dispatch not disabled on shortage (only pending); server TRANSFER_SOURCE_INSUFFICIENT remains authoritative; duplicate root of IU-015/023/035/041.
- MDA-193 (Confirmed, P2): dispatch summary/confirm dialog shows source/dest codes, material/qty/unit/condition, reason and explicit in-transit copy, but omits serials, source availability before/after, destination on-hand after receipt and totals; 'All shown' unmet.
- MDA-194 (Decision needed [D]): receipt all-or-nothing (receive endpoint all lines, no per-line checks/serial scan); cancel returns full quantity to source; no shortage/damage/mismatch flow; policy d-mda-194 open.
- MDA-195 (Decision needed, P3): no destination notification on dispatch, verify-receipt deep link or overdue reminders/escalation; MW-19 audit §5 defers optional transfer notifications; decision recorded/confirmed or build scope needed (TODO None).
- MDA-196 (Decision needed [D]): master_data_admin can view transfers (INVENTORY_ROLES) but cannot initiate/receive/cancel (TRANSFER_ROLES excludes; UI canTransfer false; require_transfer 403); decide read-only vs stock-posting role vs request-only workflow d-mda-196.
- MDA-197 (Decision needed, P1): inventory_user transfers role roll-up — linked MDA-191 lookup cap, MDA-192 shortage clamping, MDA-194 receipt verification/discrepancy decision all unresolved; 'Linked cases pass' unmet.

New findings in MDA-198–MDA-217:

- MDA-198 (Decision needed, P2): system_admin transfers full actions verified; no destination notifications/overdue visibility; depends on MDA-195/MDA-190 decisions; TODO None/Partly unclear.
- MDA-199 (Decision needed [D]): field_visitor cannot view/confirm engineer kit transfer; no dispatch/cancel rights holds; decide location-scoped confirm-receipt workflow with serial verification `d-mda-199`.
- MDA-200 (Decision needed [D]): reporting_manager has no transfer visibility; no posting rights holds; decide read-only transfer report/dashboard oversight `d-mda-200`.
- MDA-201 (Confirmed, P2): website_admin transfer denial verified (pages/API roles exclude; 403); no website_admin test in test_mw19 (covers field/RM/MDA only); static path/guard tests only, no component/e2e regression.
- MDA-202 (Confirmed, P3): cycle-counts list subtitle uses 'second-person approval', 'blind', 'variance adjustments' unexplained on list page; no glossary/help.
- MDA-203 (Confirmed, P2): single EmptyState 'No cycle counts yet' shown even when filters match nothing; EmptyState has no button/CTA; Clear only in filter form.
- MDA-204 (Confirmed, P1 duplicate IU-100): cycle-counts list Variances cell (page.tsx:209-218) shows 'Hidden (blind)' then unconditional `{item.match_count} match` (backend returns 0 while reveal_expected false); hide match subline.
- MDA-205 (Confirmed, P3): cycle-counts Adjustments cell (:219-226) unconditionally renders '0 total · 0 pending · 0 approved · 0 rejected' for draft/in-progress; hide/show after submit only.
- MDA-206 (Confirmed, P2): new cycle count form shows checkboxes up to 200 but no pre-flight line count/summary (backend creates 2 lines/material new+used, inventory.py:8017-8031); required 'Count shown'.
- MDA-207 (Confirmed, P1): new/page.tsx bad ?previous= shows error banner but still renders CycleCountCreateForm with previous=null (Start creates unlinked count); valid recount keeps location/scope/blind editable and title 'New cycle count' instead of 'Recount of CNT-...'; required bad previous id blocks form.
- MDA-208 (Confirmed, P2): CycleCountSheet cards for every material twice (new/used) with identical headings (:447-449); condition only in muted meta span (:456) and input aria-label (:524); counted label generic (:490-492); 'Cannot confuse rows' unmet.
- MDA-209 (Confirmed, P2): 'Counted zero' (:533-541) and 'Not counted' (:542-557) buttons have no adjacent helper text/tooltip on consequences; uncounted exclusion stated only in conditional hint :414-416 and submit dialog :784-790; counted zero creates negative variance adjustment; no component/e2e test.
- MDA-210 (Confirmed, P0): scanner loop broken — no auto-focus on load (#count-scan-input :368-378), Enter moves focus to next qty input (:140-167), next scan typed into qty input -> parse error (lib/cycle-counts.ts:149-168) or silently saved short numeric code; toolbar not sticky (globals.css:2391-2402; only .sidebar sticky :83); no component/e2e tests; MW-20 req 2/6 val 1/11.
- MDA-211 (Confirmed, P0): save state missing — persistLine drops edits silently when savingLineId !== null/busy (:105-106) and callers ignore false (:162-166, :512-519, :533-557); only global savedAt (:381-391, stale on failure); per-line only transient 'Saving...' (:558-562); no failed/unsaved state; submit can proceed with dropped line excluded; no UI tests.
- MDA-212 (Confirmed, P2): submit dialog (:770-817) copy good but lacks approver-availability warning (computed only post-submit no_approver_available inventory.py:4918-4957 via :8449), skipped-lines list and non-blind variance summary; no dashboard tests.
- MDA-213 (Confirmed, P2): stale-stock COUNT_STOCK_CHANGED details raw strings 'MAT-001 (new): snapshot expected 5, current expected 4.' and '<uuid> <type> <code> <condition> <qty>.' (inventory.py:8346-8377, movements[:20]); rendered as plain <li> (:272-294) with no line highlight/anchor; no movement links/timestamps; refresh has no confirmation and clears counted_quantity on stale lines (:8201-8210) with generic after-notice (:225-226).
- MDA-214 (Confirmed, P3): submitted result link hardcoded /inventory#pending-approvals (CycleCountSheet.tsx:588-593) not filtered by count (inventory page supports no count param :72-87; panel :385); no refresh/polling so other-tab decisions don't update; zero-variance auto-close (:8497-8502) only shows generic 'Count closed...' (:596-600).
- MDA-215 (Confirmed, P3): closed result summary (:616-665) omits started_at/snapshot_at, created_by_name (header shows created_at only [id]/page.tsx:67), scope, previous_count link and per-line counted-by/time despite API returning them (inventory.py:7814-7819,7879-7918); blind mode partly shown via header subtitle ([id]/page.tsx:54).
- MDA-216 (Confirmed, P2): no count audit/history panel on detail page/component; backend writes inventory_count.started/submitted/variance_proposed/closed/cancelled (inventory.py:8043,8477,8507,8531,8582,8699) tested in test_mw20:373-376,575-577,899; movement detail has History panel ([id]/page.tsx:129-142,607-665); /audit restricted to AUDIT_ROLES and entity lists omit stock_count_session.
- MDA-217 (Confirmed, P0): UX fix 1 scanner-first loop — no autofocus, Enter returns focus to next qty not scan bar (no Scan mode), toolbar static (QA cited globals.css:2450-2480 stale; actual .count-sheet-toolbar :2391-2402), non-exact multi-match silently targets matches[0] and clears search (handleScan :169-198; helper lib/cycle-counts.ts:132-147); 40-line scanner-only fails; duplicate root MDA-210.

New findings in MDA-218–MDA-237:

- MDA-218 (Confirmed, P0, duplicate root MDA-208/IU-102): count card titles still code · name only; condition only muted meta/aria-label; unit already on input label; duplicate New/Used cards; 'Distinct at a glance' unmet; no tests.
- MDA-219 (Confirmed, P0, duplicate root MDA-209): Counted zero/Not counted lack inline microcopy/tooltips; pill reflects state class only with no counted value; no tests.
- MDA-220 (Confirmed, P0, duplicate root MDA-211): silent drop of other-line edits during save; Enter+focus move duplicate blur PATCH against stale line; failure keeps old pill no Retry; no race tests.
- MDA-221 (Partly confirmed, P0, Decision needed model): no setup preview/line count; start:true makes draft panel unreachable and Draft filter mismatched; recount title/lock/bad previous gaps; draft vs immediate model decision needed.
- MDA-222 (Confirmed, P0, duplicate root MDA-213): no snapshot time/manual refresh confirmation; stale error raw banner text with no cards/anchors/links/N; no after-refresh Recount needed highlight.
- MDA-223 (Confirmed, P1, duplicates MDA-203/204/205/IU-100): list empty states, blind 0 match, adjustments zeros, no legend, no code/date search (backend only status/location/cursor), no location validation, silent locations error, mobile table scrolls.
- MDA-224 (Confirmed, P1, duplicate root MDA-212): submit dialog lacks uncounted list, non-blind variance summary, approver pre-check, partial blind wording, missing aria-describedby.
- MDA-225 (Confirmed, P1, consolidates MDA-214/215/216): closed outcome copy lumps auto-close/all-approved; no timeline/metadata/refresh/audit panel; pending link generic; QA audit API premise corrected (entity endpoint 403 for non-system-admin inventory roles; stock_count_session not in AUDIT_INVENTORY_ENTITIES); per-line adjustment links exist.
- MDA-226 (Confirmed, P1): setup scope option unexplained; no material/line count; picker lacks chips/remove/select-all/Clear/Enter exact toggle; load error shows 'No active materials match'; no no-locations CTA/disabled reason; MVP/second-person jargon remains.
- MDA-227 (Confirmed, P2): parseCountedInput Number() accepts 1e3/0x10/1.23456, rejects 1,000; backend silently rounds to 3 decimals; parseStockQuantity rejects 0/blank so reuse must be adapted.
- MDA-228 (Partly confirmed, P2; wrap Blocked): .btn ~41px, .count-qty-input 40px >820px (44px only <=820px); QA CSS lines :2547-2556/:2585-2594 stale; 360px wrap needs browser.
- MDA-229 (Confirmed, P2): no per-line live announcement on status pill; per-line Saving role=status exists (QA 'only global' slightly off); cancel textarea lacks aria-describedby; progress aria-live verified.
- MDA-230 (Confirmed, P2): cancel dialog button still 'Keep counting'; cancelReason not cleared on close; dismissible from draft.
- MDA-231 (Confirmed, P2): five-string copy table (DOCX screenshot rId27.png) 0/5 applied; all current strings still in live code.
- MDA-232 (Confirmed, P0, duplicate MDA-210/MDA-217): B-1 scanner loop; globals.css:2450 stale.
- MDA-233 (Confirmed, P0, duplicate MDA-204/IU-100): B-2 blind list shows 'Hidden (blind) 0 match'; backend suppresses matches; no tests.
- MDA-234 (Confirmed, P0, duplicate MDA-211/MDA-220): B-3 silent save loss + duplicate blur PATCH; no race test.
- MDA-235 (Partly confirmed, P1, duplicate MDA-221, Decision needed): B-4 draft unreachable (start:true; draft panel/filter; backend draft branch); no preview; coverage Partly/unclear.
- MDA-236 (Confirmed, P1): B-5 detached recount: editable location/scope/blind, 'New cycle count', failed previous shows fresh form; backend payload location overrides previous; scope/blind overridable; no rejection test.
- MDA-237 (Confirmed, P1, same class as MDA-191/MDA-226): B-6 200-material cap in setup (single limit=200 fetch); backend q/cursor/by-barcode unused; 201st unselectable.

New findings in MDA-238–MDA-257:

- MDA-238 (Confirmed, P1, family MDA-213/222): B-7 stale stock recovery — stale checked only at submit; raw details; refresh clears counted quantities without confirmation/naming; snapshot time absent; 'Confirm before clearing' unmet.
- MDA-239 (Confirmed, P1, duplicates MDA-215/216/225): B-8 no audit/actor info — lifecycle events written but no History UI; created_by_name/started_at/snapshot_at/scope/last_counted_by_name/at returned unused.
- MDA-240 (Confirmed, P1): B-9 one-way traceability — adjustment detail lacks count_session_id/count_code link (API returns them, dashboard type/page omit); pending approvals cannot filter by count; callout generic.
- MDA-241 (Confirmed, P1, duplicate MDA-224/MDA-212): B-10 no other-approver pre-check at submit; no_approver_available only post-submit.
- MDA-242 (Confirmed, P1, duplicate MDA-223): B-11 list filter defects — empty state with filters, unvalidated location_id -> raw 422, silent locations failure, no code/date search.
- MDA-243 (Confirmed, P2): B-12 non-idempotent count creation — POST counts lacks idempotency key/replay; dashboard sends none; other transitions status-guarded; coverage Partly/unclear owner.
- MDA-244 (Confirmed, P2, duplicate MDA-227): B-13 client Number() accepts exponent/hex/extra decimals; backend rounds 3 dp; no tests.
- MDA-245 (Confirmed, P2, overlaps MDA-214/225/230): B-14 stale result view; zero-variance auto-close unexplained; cancel reason retained on reopen.
- MDA-246 (Partly confirmed, P2; measurement Blocked; Decision needed target): B-15 PATCH line returns full session; list per-session queries; full re-render per save; no measurement/perf tests; measurable target/response shape undecided.
- MDA-247 (Confirmed, P2, TODO None/Missing task): B-16 reports cannot trace count adjustments — MaterialReportRow/CSV lack reason/count_session_id/count_code; RM scope own/team excludes inventory-user rows.
- MDA-248 (Partly confirmed, P1, Decision needed blind policy): inventory_user role summary — lifecycle/approval parity confirmed; blind-off allowed for any INVENTORY_ROLES vs MW-20 inventory-lead policy; linked P0 gaps.
- MDA-249 (Decision needed, P2/D d-mda-249): master_data_admin role summary — parity confirmed; no cost/valuation columns though COST_ROLES; decide optional valuation vs document parity.
- MDA-250 (Partly confirmed, P2, Decision needed): system_admin stuck counts — no admin recovery/reassign/close; self-approval forbidden incl admin (submitter reject/withdraw workaround only); no blind policy config (/admin/config read-only); decide recovery + blind policy.
- MDA-251 (Partly confirmed, P2, TODO None/Missing task, Decision needed): reporting_manager counts — no count access; report trace fields absent; RM scope hides inventory-user rows; decide extend + visibility vs document inventory-only.
- MDA-252 (Decision needed, P2/D d-mda-252): field_visitor self-count — no count access; cannot count own engineer kit/van; engineer self-count scope decision; test comment says field denied but no field user/test registered.
- MDA-253 (Confirmed, P2): G08 directory workflow text — 'Approved centres' title/subtitle only; no correction submission UI; suggested correction copy currently inaccurate per LLD.
- MDA-254 (Confirmed, P2): G08 filters/clear/paging — backend supports q(name)/district/pin/status/cursor; UI only q + status=active&limit=100, no Clear, no paging; phone/code search backend unsupported.
- MDA-255 (Partly confirmed, P1; measurement Blocked): G08 narrow layout — non-wrapping mobile .nav and 760px min-width centre grid cause side-scroll risk; no cards/collapsible nav; needs authenticated browser measurement; TODO g01-build-shell Partly/unclear.
- MDA-256 (Confirmed, P1): G08 centre detail next steps — no Request correction / View change history / Verify contact actions or pending current-vs-proposed, though APIs exist; 'Gated correctly' unmet.
- MDA-257 (Confirmed, P1): G08 verification labels — Address shows generic 'Verification' raw status; contact verification API not shown separately; 'Both correct' unmet.

New findings in MDA-258–MDA-277:

- MDA-258 (Confirmed, P3): centres empty states not actionable (no Clear filters/propose/queue links; no direct-edit suggestion; backend POST proposals unused).
- MDA-259 (Confirmed, P1): master_data_admin centres — read/queue verified; no correction form, contact-verification UI, request status/history on centre pages despite backend APIs; acceptance 'Works and tracked' unmet.
- MDA-260 (Not a bug, P3 verify-only): reporting_manager read-only centres verified; Approvals nav link and read-only detail; no edit UI; test debt.
- MDA-261 (Partly confirmed, P2; Decision needed): system_admin centres — view/approve verified; correction/verification workflow missing; admin oversight scope undecided.
- MDA-262 (Partly confirmed, V): inventory_user read-only centres — reads verified; write denial partial: verification/decision 403 but POST proposals/change-requests unguarded (IU-117) allow creation; acceptance 403 fails.
- MDA-263 (Confirmed, P0): Website Admin mismatch — INTERNAL_ROLES includes website_admin on centres nav/pages; BRD matrix Website No; backend GET require_actor and unguarded create routes; access.test home '/centres'; TODO None/Missing task, no security task.
- MDA-264 (Not a bug, V): field_visitor centres — dashboard blocked; Android lookup/propose supported and tested (FieldApi, CentreFormTest:36-60, ApiContractTest:154); no Android correction submit but Android BRD doesn't require; baseline 77 tests.
- MDA-265 (Confirmed, P1): priority-list restatement of AUD-15/WF-15 (MP-12, MB-14) — correction/contact-verification UI missing; backend APIs unused; LLD 'AUD-15; do not re-file'; coverage Partly/unclear G08/G09.
- MDA-266 (Confirmed, P2): centres list limit=100 ignores cursor/next_cursor; '{items.length} active' mislabelled; backend cursor exists.
- MDA-267 (Confirmed, P2): centres always status=active; no status filter for inactive/merged though backend supports; role policy unresolved.
- MDA-268 (Confirmed, P2): no centre change history on detail; change-requests API approver vs own-only; centre audit entity endpoint denies non-system-admin (allowlist lacks centre); role-gated history missing.
- MDA-269 (Confirmed, P0 duplicate MDA-263): Website Admin conflict restated; BRD decision exists, no build; TODO None/Missing task.
- MDA-270 (Partly confirmed, V; measurement Blocked): 375px no horizontal scroll fails statically (non-wrapping mobile nav; centre grid min-width 760 inner scroll); runtime measurement Blocked.
- MDA-271 (Confirmed, V): search/filter/page acceptance fails — q works; no Clear-search, no status/district/PIN filters, no paging.
- MDA-272 (Confirmed, V): MDA correction status acceptance fails — no dashboard submit/status UI; queue status/review works for approvers.
- MDA-273 (Confirmed, V): verification distinct acceptance fails — generic Verification label/raw address status; contact verification not shown (dup MDA-257).
- MDA-274 (Confirmed, V): Website Admin denial or matrix change fails — not denied; matrix unchanged (BRD No); no denial role test.
- MDA-275 (Not a bug, V): Field Visitor blocked + Android tested passes (dup MDA-264).
- MDA-276 (Confirmed, P2): reports filter bar — vertical .field stack (decision-form class has no CSS); no date presets, Clear all filters or active chips.
- MDA-277 (Confirmed, P1): reports per-tab state — queryString carries all filters across tabs (only dates should); no per-tab validation -> raw backend validation banner; no inline field errors/Clear filter.

New findings in MDA-278–MDA-297:

- MDA-278 (Confirmed, P2): reports page state — '{count} rows' only (no Showing/date-range/scope); export cap 10,000 not stated/warned; date basis in subtitle but no timezone label (Intl no timeZone).
- MDA-279 (Partly confirmed, P1; 390px Blocked): reports tables fixed px grids (1200/1110px), no fluid/minmax/mobile stacked data-labels, div/span no semantic table/ARIA headers, ticket codes plain text no role-gated links; inner overflow; runtime 390px unmeasured (shell nav risk).
- MDA-280 (Confirmed, P2): labels inconsistent — raw lowercase status filters vs Title Case pills; filter adjustment labelled 'Adjustment increase' (qty 1) while table splits by sign and CSV raw 'adjustment'; 'Engineer' not 'Recorded by'; ticketless '—' not 'Stock movement'/'Opening stock'; verification plain text not StatusPill; 'JSON preview' downloads no dated filename/no preview.
- MDA-281 (Confirmed, P1): empty/error states — no From<=To validation; single 'No rows match these filters.' regardless of filters/no-data; no Clear filters/Widen dates; header shows '0 rows' on error.
- MDA-282 (Confirmed, P2): navigation aids — only Next page (no Previous/page-size/sort); no totals strip; approval_state/completed_at/approved_at absent with no export-superset note; no per-tab orientation.
- MDA-283 (Partly confirmed, P2; Decision needed): reports filters — UI exposes only dates/district/status (visits) and dates/transaction_type/status (materials); centre_id/engineer_id/model_id/service_type_id/approval_state/material_id unsupported in UI though backend/export have them; district exact-match ('Mumbai' misses 'Mumbai Suburban'); materials has no district filter anywhere; decision contains-match vs list.
- MDA-284 (Partly confirmed, P2; Decision needed): asymmetric invisible scope — inventory_user all materials + own visits only; RM own+managed+team visits, own+team-submitted materials; master_data_admin all visits but TICKET_APPROVER_ROLES excludes /tickets/[id] and no ticket links/explanation; no scope label; manager material scope/default tab decision.
- MDA-285 (Confirmed, P2, overlaps IU-130): export truncation/filename/superset — 10,000 cap silent (no truncated flag/marker); JSON no Content-Disposition filename; CSV superset columns undocumented; tests assert row_cap/count only.
- MDA-286 (Decision needed, P2/D d-mda-286): missing report families/finance role — only Visits/Materials CSV/JSON, no totals, no ticket/quotation/PO/service-report/engineer reports, no PDF/Excel, RoleCode no finance; continue AUD-13/WF-13/MB-12; PO decision open.
- MDA-287 (Confirmed, P2): date semantics — UTC day boundaries vs BRD IST display; Intl server-local no label; reversed dates empty success; only created_at filterable; no boundary tests.
- MDA-288 (Confirmed, P2): no dashboard reports tests — backend tests exist; dashboard only login-a11y e2e; regressions unguarded; Playwright reports coverage absent.
- MDA-289 (Decision needed, [D] d-mda-289): field visitor /notifications conflict — AUTHENTICATED_ROLES allows field_visitor (home /notifications) vs BRD no dashboard access vs MW-16 all authenticated inbox; inbox user-scoped.
- MDA-290 (Partly confirmed, P2; Decision needed measures): DB-29 partial — delivery monitor filters/retry for system_admin exist; no backlog/age summaries, approval ageing or integration-health indicators; metrics need definitions.
- MDA-291 (Confirmed, P2): dismiss unrecoverable — dismissed excluded from Unread/All (include_dismissed never sent by UI); soft dismissed_at set never deleted but no restore endpoint/undo/archive tab.
- MDA-292 (Confirmed, P0): equipment review card lacks evidence — only model_text/Make/Serial/Centre/Saved relative age; nameplate_attachment_id returned and ticket thumbnail pattern exists but photo hidden while note asks about nameplate; asset_ref/install/warranty/model details unused; centre plain text fallback UUID; created_by absent from EquipmentOut; created_at only relative age.
- MDA-293 (Confirmed, P1): ambiguous approve — single select defaultValue 'link', unexplained labels (approve_text leaves unlinked), picker always visible, reject reason optional, fixed 'Record review' button; 'Cannot submit without choice.' unmet.
- MDA-294 (Confirmed, P2, overlaps MDA-022): model picker native select up to 200 models (single limit=200 fetch, next_cursor ignored/silent truncation), no search/brand/family context, no Create model and link / model-create UI.
- MDA-295 (Confirmed, P1): review queue untruthful counts/paging — limit=100 no cursor/pager, header page length as 'N pending' ('0 pending' on no-match search), no Clear search, centre UUID fallback for inactive/>200 centres (active-only limit 200 fetch).
- MDA-296 (Confirmed, P1, overlaps MDA-017): spoofable feedback — URL ?reviewed= fabricates success, ?error reflected verbatim; banners generic without serial/model; no inline errors; redirects drop q/filters.
- MDA-297 (Confirmed, P2, overlaps AUD-16): review history/recovery — pending-only queue; approved/rejected vanish; API fields/state filter/audit exist; no history view/reviewer name/undo/correct path; endpoint lacks pending-state guard.

- Claim-level notes IU-051–IU-103: blocked claim IU-056/C4 (shell overflow
  measurement); Decision needed claims IU-052/C2, IU-062/C4, IU-065/C3-C4;
  all-Not-a-bug overall IU-064; IU-066 C1/C5 Not a bug (positive observation,
  acceptance criterion); IU-067 C4 Not a bug (acceptance); no False
  positive/As designed/Already fixed claims
  added in this batch. IU-068 has a Blocked data-cleanup claim (C3) and Partly
  confirmed C2 (label confirmed, duplicate QA row not in repo). IU-069 C1/C5
  Not a bug (rule fact/acceptance); C2-C4 Confirmed. IU-070 C1/C4 Not a bug
  (posting fact/acceptance); C2-C3 Confirmed. IU-071 C3 Not a bug
  (acceptance); C1-C2 Confirmed. IU-075 C3 Decision needed (scope), C4 Not
  a bug (acceptance); C1-C2 Confirmed. IU-076 C3 Decision needed (scope), C4
  Not a bug (acceptance); C1-C2 Confirmed. IU-077 C3 Decision needed (scope),
  C4 Not a bug (acceptance); C1-C2 Confirmed. IU-078 C1/C4 Not a bug
  (immutability rule/acceptance); C2-C3 Confirmed. IU-079 C1/C2 Partly
  confirmed (overstated never/no context/counts), C3-C5 Confirmed, C6 Not a bug.
  IU-080 C1-C3 Confirmed, C4 Not a bug (acceptance). IU-081 C1-C4 Confirmed,
  C5 Not a bug (acceptance). IU-082 C1-C4 Confirmed, C5 Not a bug (acceptance).
  IU-083 C1 Partly confirmed, C7 Blocked (390px overflow measurement), C2-C6
  Confirmed, C8 Not a bug (acceptance). IU-084 C1/C3-C6 Confirmed, C2
  Decision needed (ledger return label contract), C7 Not a bug (acceptance).
  IU-085 C5 Partly confirmed (text exists, icon/distinct tone absent), C1-C4/C6
  Confirmed, C7 Not a bug (acceptance). IU-086 C1/C3-C5 Confirmed, C2/C6 Not
  a bug (existing capability/acceptance). IU-087 C1-C3 Confirmed, C4 Not a
  bug (acceptance). IU-088 C1/C3 Confirmed, C2 Decision needed (In/Out
  contract), C4 Not a bug (acceptance). IU-089 C1/C5 Not a bug (positive
  fact/acceptance); C2-C4 Confirmed. IU-090 C1-C6 Confirmed, C7 Not a bug
  (acceptance). IU-091 C1-C3 Confirmed, C4 Not a bug (acceptance). IU-092 C1 Partly
  confirmed, C2/C3 Confirmed, C4 Not a bug (acceptance). IU-093 C1 Confirmed,
  C2 Decision needed (scoping/authority policy), C3 Not a bug (acceptance).
  IU-094 C1-C3 Confirmed, C4 Not a bug (acceptance). IU-095 C1/C2 Confirmed,
  C3 Decision needed (oversight role policy), C4 Not a bug (acceptance).
  IU-096 C1 Confirmed, C2 Decision needed (metadata exposure policy), C3 Not
  a bug (acceptance). IU-097 all 3 claims Not a bug (verification-only).
  IU-098 all 3 claims Not a bug (verification-only). IU-099 C1-C2
  Confirmed, C3 Not a bug (acceptance). IU-100 C1/C2 Confirmed, C3 Not a bug
  (acceptance). IU-101 C1/C2 Confirmed, C3 Not a bug (acceptance). IU-102
  C1-C3 Confirmed, C4 Not a bug (acceptance). IU-103 C1 Confirmed, C2 Decision
  needed (location-scoping policy), C3 Not a bug (acceptance). IU-072 C2/C4/C5 Not a bug (already shown
  items/acceptance); C1/C3 Confirmed. IU-073 C4 Not a bug (acceptance);
  C1-C3 Confirmed. IU-074 C3 Decision needed (scope), C4 Not a bug
  (acceptance); C1-C2 Confirmed.

### MDA-298–MDA-317 tranche (latest records; 20 bugs, rows 442–461)
- Confirmed (14): MDA-299 (P0 model review no pending guard/idempotency overwrite), MDA-300 (P1 attachment guard no equipment_id branch), MDA-303 (P1 POST /v1/models approver gate vs master-data PATCH), MDA-306 (P1 audit hydration #418 risk/entity links/reason/retention), MDA-307 (P3 audit UX), MDA-309 (P1 flat 19-link nav), MDA-310 (P2 labels vs H1 7/19 mismatches), MDA-311 (P1 no overview/badges/oldest cue), MDA-312 (P2 role caption), MDA-313 (P2 sidebar footer cut off 720/768), MDA-314 (P2 brand link /queue dead-end), MDA-315 (P2 a11y skip link/contrast 2.16:1/brand/badge/list/headers), MDA-316 (P2 inventory duplicate header/one browser title/no loading-error), MDA-317 (P2 queue filters/action clarity/decision confirm).
- Partly confirmed (4): MDA-298 (P2 equipment review form CSS/placeholder/empty headings; runtime 390 Blocked), MDA-301 (P1 equipment history ticket_count master_data scope), MDA-302 (P0 GET /v1/equipment require_actor no role/data scope; Android scope decision), MDA-308 (P1 NAV-UX-01 390px shell overflow static; runtime Blocked).
- Not a bug (2): MDA-304 (P2 reference-only no equipment UI tracked AUD-16/DB-08/DB-09/WF-16/MB-16), MDA-305 (V audit role gates match policy, backend tests cover roles).
- New P0s: MDA-299, MDA-302. No correction records in batch.

### MDA-318–MDA-325 and RM-001–RM-012 tranche (latest records; 20 bugs, rows 462–481)
- Confirmed (17): MDA-318 (P1 responsive drawer/1024 queue), MDA-319 (P2 grouped menu), MDA-320 (P3 vocabulary/tests/runbook), MDA-321 (P2 overview/badges), MDA-323 (P2 sidebar/brand/skip/focus/lists/badge), MDA-324 (P2 inventory sub-nav/titles/loading-error/#418), MDA-325 (P2 Playwright suite), RM-001 (P1 update identity/duplicates copy/stale warning), RM-002 (P2 explain approvals page), RM-003 (P2 status-aware tabs/empty), RM-004 (P1 mobile evidence-first/decision safety), RM-005 (P1 decision error recovery/note preservation), RM-006 (P2 queue 390/a11y/ages/sort), RM-008 (P1 duplicates display-only DB-05), RM-009 (P1 tax/mandatory diff), RM-010 (P1 queue scale >100/cursor/filters), RM-012 (P1 UTC vs IST formatDateTime ~85 callers).
- Partly confirmed (2): MDA-322 (P3 role identity; field_visitor inbox decision d-mda-289), RM-011 (P1 reject-note accepted blank vs MP-07/BRD conflict decision).
- Decision needed (1): RM-007 (D team scope for Reporting Manager d-rm-007).
- No new P0. RM-010 correction appended (removed speculative related id).

### RM-013–RM-032 tranche (latest records; 20 bugs, rows 482–501)
- Decision needed (1): RM-013 (D self-approval dual-role d-rm-013).
- Confirmed (15): RM-014 (P2 queue test coverage), RM-018 (P0 scope row lock), RM-019 (P0 PostgreSQL integration test), RM-020 (P1 request-ID error reference), RM-022 (P2 commercial shell/scope), RM-023 (P1 commercial filters/pending_approval), RM-024 (P2 empty states), RM-025 (P2 register row facts/a11y), RM-026 (P1 rows lead nowhere/detail), RM-027 (P1 blind approval cards), RM-028 (P1 reject reason/error recovery), RM-029 (P0 finance export silently widens), RM-030 (P2 commercial mobile/a11y), RM-031 (P2 header), RM-032 (P2 register structure).
- Partly confirmed (2): RM-016 (#4/#5/#29 fixed; #19 false on PostgreSQL), RM-021 (P0 post-fix verification; static wiring confirmed, PostgreSQL verification Blocked on RM-018/019).
- Not a bug (2): RM-015 (V stale AUD-01/02 anchors for change-requests/attachments now fixed), RM-017 (V not a permission issue; APPROVER_ROLES unchanged).
- Corrections appended: RM-010/RM-023 related_ids cleanup; MDA-266 citation correction.

### RM-033–RM-052 tranche (latest records; 20 bugs, rows 502–521)
- Confirmed (12): RM-033 (P1 inbox structure umbrella), RM-034 (P1 finance export structure), RM-039 (P0 field visitor writes quotes/POs via API), RM-040 (P1 COM-FN-01 quotation workspace), RM-041 (P1 COM-FN-02 PO/delivery/release UI), RM-042 (P1 COM-FN-03 register incomplete/lazy expiry), RM-044 (P0 COM-FN-05 orphan approval steps), RM-045 (P1 COM-FN-06 rationale not persisted), RM-048 (P0 COM-FN-09 write permissions follow ticket edit), RM-050 (P2 COM-FN-11 tests/docs), RM-051 (P2 centres page self-communicating), RM-052 (P1 misleading Verification label).
- Partly confirmed (2): RM-046 (P2 COM-FN-07 rules/delegations UI; rule admin role decision), RM-047 (P1 COM-FN-08 finance export scope/audit; DEC-01).
- Decision needed (5): RM-035 (D RM commercial scope), RM-036 (D MDA commercial access), RM-038 (D inventory stock release), RM-043 (D inbox scope/read access), RM-049 (D gates vs links/audit read).
- Not a bug (1): RM-037 (V system_admin global commercial scope).
- New P0s: RM-039, RM-044, RM-048. TODO None/Missing task: RM-044, RM-045.

### RM-053–RM-072 tranche (latest records; 20 bugs, rows 522–541)
- Confirmed (19): RM-053 (P2 centre search), RM-054 (P1 centre counts/scale), RM-055 (P2 centre mobile/a11y), RM-056 (P2 centre detail completeness), RM-057 (P1 CEN-FN-01 correction loop), RM-058 (P1 CEN-FN-02 role gates), RM-059 (P1 CEN-FN-03 contact verification unusable), RM-060 (P2 CEN-FN-05 fields/history), RM-061 (P2 CEN-FN-06/07/08), RM-062 (P2 CEN-FN-09 tests), RM-063 (P3 From/To row), RM-064 (P3 District/Status row), RM-065 (P1 cross-tab filter carry-over), RM-066 (P2 results/scope clarity), RM-067 (P1 reversed date validation), RM-068 (P1 narrow width layout), RM-069 (P2 recorded by/date basis), RM-070 (P2 truthful export actions), RM-071 (P2 RM report scope verification follow-up).
- Partly confirmed (1): RM-072 (P1 report API role-policy gap; decision needed).
- No new P0. TODO None/Missing task: RM-058, RM-072.

### RM-073–RM-085 and WA-001–WA-007 tranche (latest records; 20 bugs, rows 542–561)
- Confirmed (16): RM-074 (P2 filter capability), RM-075 (P1 isolate tab filters), RM-076 (P1 validate date ranges/inline), RM-078 (P1 regression tests), RM-079 (P1 scope/counts), RM-081 (P1 manager filters), RM-082 (P1 totals by unit/status), RM-083 (P1 small screens/attribution/a11y), RM-084 (P1 paging/export note), WA-001 (P2 centres purpose/actions), WA-002 (P2 centre search/filters), WA-003 (P1 centre counts/pagination), WA-004 (P2 centre list a11y/mobile), WA-005 (P3 actionable details), WA-006 (P2 read-only verification status), WA-007 (P1 correction request workflow).
- Decision needed (4): RM-073 (D DB-23 scope), RM-077 (D direct API access policy), RM-080 (D date presets/default), RM-085 (D complete reporting scope/acceptance checks).
- No new P0. No corrections in batch. Random seed 550 recheck 5/5 matched.

### WA-008–WA-011 tranche (latest records; 4 bugs, rows 562–565 - final)
- Confirmed (3): WA-008 (P2 change-request route role check; TODO None), WA-009 (P2 name-only search/ignored cursor), WA-010 (P2 centre audit/change history).
- Not a bug (1): WA-011 (V contact verification stays approver-only; inventory_user 403 on issue/verify).
- Final first-pass counts (564): Confirmed 409, Partly confirmed 67, Decision needed 62, Not a bug 26.
- False positive claims: IU-004, IU-010, IU-116, MDA-015, RM-016; Already fixed: IU-007, MDA-218; As designed: IU-008, IU-009, IU-011; Blocked 28 claims/26 IDs; Missing tasks 29 IDs. See review_progress final validation.

## 4. Workbook sync and verification

- **Remediation phase (current):** the review workbook and `review_results.jsonl` are historical review evidence and must remain read-only. Implementation tracking uses `remediation-status.csv` (522 rows, 11 columns, UTF-8, CRLF), `remediation-progress.md` and `agent-handoff-prompt.md`. Do not resync or edit the review workbook from this phase.
- The workbook copy has 11 appended `Dev:` columns and the latest records for
  all 564 completed IDs synchronized (564 rows, 6204 `Dev:` cells).
  the 440 completed IDs synchronized (440 rows, 4840 `Dev:` cells).
- The sync writes: col 18 claims joined by newlines; col 19 verdicts formatted
  `C#: Verdict ? basis` joined by newlines (the literal ` ? ` separator matches
  existing rows); col 20 overall verdict; cols 21–28 the corresponding JSONL
  text fields unchanged.
- 150-bug checkpoint reopened and checked at MDA-007: 150 bug rows (rows 2–151), 1650 `Dev:` cells, all original
  `Bugs!A:Q` values match the untouched source workbook, no `Dev:` cells after
  row 151 are filled, and every synced Dev cell matches the latest-per-ID JSONL
  record. The 60-, 80-, 100-, 120-, 150-, 160-, 180-, 200-, 220-, 240-, 260-, 280-, 300-, 320-, 340-, 360-, 380-, 400-, 420-, 440-, 460-, 480-, 500-, 520-, 540-, 560-bug checkpoints and final 564 validation were fully re-verified;
  JSONL has 865 records (including appended corrections and second-pass merge records), 0 parse errors on any line/latest-per-ID records, 564 unique IDs matching original workbook IDs, all claim/verdict counts aligned and summing to 564 (post-second-pass claim counts: Confirmed 2036, Partly confirmed 42, Not a bug 397, Decision needed 98, Blocked 28, False positive 5, Already fixed 2, As designed 4).
- 400-bug checkpoint (fresh reopen at MDA-257): 400 rows (rows 2–401), 4400 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 401, original `A:Q` 9605 cells 0 diffs; JSONL 447 lines, 400 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 400 (Confirmed 285, Partly confirmed 49, Decision needed 49, Not a bug 17). Random five-citation recheck seed 400 (MDA-015, MDA-145, IU-130, IU-048, MDA-147): 5/5 principal citations matched live files/lines as written; no corrections needed. Next random citation recheck at 450 completed bugs.
- 420-bug checkpoint (fresh reopen at MDA-277): 420 rows (rows 2–421), 4620 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 421, original `A:Q` 9605 cells 0 diffs; JSONL 467 lines, 420 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 420 (Confirmed 299, Partly confirmed 52, Decision needed 49, Not a bug 20).
- 440-bug checkpoint (fresh reopen at MDA-297): 440 rows (rows 2–441), 4840 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 441, original `A:Q` 9605 cells 0 diffs; JSONL 487 lines, 440 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 440 (Confirmed 313, Partly confirmed 56, Decision needed 51, Not a bug 20).
- 460-bug checkpoint (fresh reopen at MDA-317): 460 rows (rows 2–461), 5060 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 461, original `A:Q` 9605 cells 0 diffs; JSONL 507 lines, 460 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 460 (Confirmed 327, Partly confirmed 60, Decision needed 51, Not a bug 22). Random five-citation recheck seed 450 (IU-050, MDA-110, MDA-299, MDA-287, MDA-182): 5/5 principal citations matched as written; no corrections needed. Next random citation recheck at 500 completed bugs.
- 480-bug checkpoint (fresh reopen at RM-012): 480 rows (rows 2–481), 5280 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 481, original `A:Q` 9605 cells 0 diffs; JSONL 528 lines, 480 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 480 (Confirmed 344, Partly confirmed 62, Decision needed 52, Not a bug 22). Next random citation recheck at 500 completed bugs.
- 500-bug checkpoint (fresh reopen at RM-032): 500 rows (rows 2–501), 5500 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 501, original `A:Q` 9605 cells 0 diffs; JSONL 550 lines, 500 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 500 (Confirmed 359, Partly confirmed 64, Decision needed 53, Not a bug 24). Random five-citation recheck seed 500 (MDA-266, MDA-094, RM-019, MDA-127, MDA-154): 4/5 principal citations matched as written; MDA-266 fetch line citation corrected to centres/page.tsx:25-28 and resynced. Next random citation recheck at 550 completed bugs.
- 520-bug checkpoint (fresh reopen at RM-052): 520 rows (rows 2–521), 5720 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 521, original `A:Q` 9605 cells 0 diffs; JSONL 570 lines, 520 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 520 (Confirmed 371, Partly confirmed 66, Decision needed 58, Not a bug 25). Next random citation recheck at 550 completed bugs.
- 540-bug checkpoint (fresh reopen at RM-072): 540 rows (rows 2–541), 5940 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 541, original `A:Q` 9605 cells 0 diffs; JSONL 590 lines, 540 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 540 (Confirmed 390, Partly confirmed 67, Decision needed 58, Not a bug 25). Next random citation recheck at 550 completed bugs.
- 560-bug checkpoint (fresh reopen at WA-007): 560 rows (rows 2–561), 6160 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 561, original `A:Q` 9605 cells 0 diffs; JSONL 610 lines, 560 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 560 (Confirmed 406, Partly confirmed 67, Decision needed 62, Not a bug 25). Random five-citation recheck seed 550 (RM-016, RM-015, MDA-068, MDA-237, IU-040): 5/5 principal citations matched as written; no corrections needed.
- FINAL 564-bug validation (fresh reopen at WA-011): 564 rows (rows 2–565), 6204 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 565, no cells beyond column 28, original `A:Q` 9605 cells 0 diffs; JSONL 614 lines, 564 unique IDs matching original workbook IDs, 0 parse errors, counts sum 564 (Confirmed 409, Partly confirmed 67, Decision needed 62, Not a bug 26); claim verdicts 2612 total. Independent second pass completed 2026-12-23; post-merge final validation (JSONL 865 lines, 564 unique IDs, 0 parse errors; workbook 564 rows, 6204 Dev cells, 0 mismatches; original A:Q 9605 cells 0 diffs; 139/139 second-pass overall AGREE; 2 claim-level corrections MDA-220 C2/MDA-234 C2 -> Not a bug).
- 380-bug checkpoint (fresh reopen at MDA-237): 380 rows (rows 2–381), 4180 `Dev:` cells, 0 mismatches vs latest-per-ID JSONL, no `Dev:` cells after row 381, original `A:Q` 9605 cells 0 diffs; JSONL 427 lines, 380 unique IDs, 0 parse errors on latest-per-ID records (line 373 known superseded partial MDA-190), counts sum 380 (Confirmed 272, Partly confirmed 44, Decision needed 47, Not a bug 17). Next random citation recheck at 400 completed bugs.
- 50-bug random citation recheck completed at IU-050 (seed 50; IDs IU-032,
  IU-018, IU-024, IU-041, IU-016): 5/5 citations matched live files/lines.
- 50-bug random citation recheck completed at IU-100 (seed 100; IDs IU-019,
  IU-059, IU-099, IU-023, IU-091): 5/5 matched live files/lines. IU-099
  citation line numbers were corrected by appending a corrected record and
  resyncing row 100. 50-bug random citation recheck at 150 completed bugs
  (seed 150; IDs IU-084, IU-103, IU-049, IU-059, IU-078): 5/5 matched live
  files/lines (transfers/[id]/page.tsx:48-65,98-116,282-330; inventory.py:1222-1240,525-531;
  cycle-counts pages; TransferWizard.tsx:56-109,125-131,191-199;
  globals.css:1109-1122,1144-1148; SupplierReceiptForm.tsx:97-114,456-477;
  receipts/page.tsx:140-160; vitest.config.ts:3-13; supplier-receipts.test.ts:25,115;
  inventory/[id]/page.tsx:49-55,73,253-285,321-347; inventory/new/page.tsx:37,156-163;
  actions.ts:191-211; StockMovementForm.tsx:60-82,415-431). Next recheck at 200 completed bugs.
- 250-bug random citation recheck completed on fresh resume (seed 250; IDs IU-100, IU-103, MDA-096, IU-041, MDA-001): 4/5 matched as written; IU-100's `cycle-counts/page.tsx:195-208` was offset (actual `Hidden (blind)`/match_count cell at 209-218), corrected by appending a full IU-100 record and resyncing row 101; live check then matched 5/5. Backend IU-100 lines (inventory.py:7738-7775,7880,7921-7922; schemas:846,867-868), IU-103, MDA-096, IU-041 and MDA-001 citations matched live files/lines. Next recheck at 300 completed bugs.
- 300-bug random citation recheck completed (seed 300; IDs MDA-040, MDA-034, IU-001, MDA-109, MDA-035): 2/5 matched as written; stale citations corrected by appended full records and resynced rows (IU-001 `296-298`→`292-294`; MDA-034 `:306-307`→`:310-311`; MDA-035 `:306-309`→`:310-313`), after which 5/5 citations match live files/lines. MDA-040 backend/page lines and MDA-109 commercial lines matched directly. Next recheck at 350 completed bugs.
- 350-bug random citation recheck completed (seed 350; IDs MDA-043, IU-093, MDA-063, MDA-201, MDA-018): 3/5 matched as written (MDA-063, MDA-201, MDA-018); stale citations corrected by appended full records and resynced rows (MDA-043 C3 `services/masters.py:306-309`→`:310-313`, row 187; IU-093 C1/evidence `transfers/[id]/page.tsx:37-38`→`:35-36`, row 94), after which 5/5 citations match live files/lines. Next recheck at 400 completed bugs.
- MDA-218–MDA-237 continuation corrections appended: MDA-212 (:8452-8459 -> :8449 citation), MDA-220 (`:546?` -> `:545`), MDA-228 (prose), MDA-236 (prose). No verdict changes; rows resynced.
- MDA-238–MDA-257 continuation: 20 bugs reviewed, appended and synced; no correction records needed. Random citation recheck seed 400 matched 5/5 as written (MDA-015, MDA-145, IU-130, IU-048, MDA-147).
- MDA-258–MDA-277 continuation: 20 bugs reviewed, appended and synced; no correction records needed.
- MDA-278–MDA-297 continuation: 20 bugs reviewed, appended and synced; no correction records needed.
- Keep the original workbook unchanged. Do not overwrite any original columns.
- Continue to synchronize the workbook only after writing/re-reading the
  associated JSONL records. Do not generate review verdicts using a bulk
  template/script; evidence and verdicts must be assessed bug-by-bug.

## 5. Environment, tests and baseline failure

- **Current remediation baseline (after Batch 84, 2026-12-25):** backend 630 collected tests; latest full run **627 passed, 3 skipped** in 498.30s (SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`). Dashboard **833 passed, 1 pre-existing failure** (`app/(app)/admin/models/actions.test.ts`); `npm run typecheck`, `npm run lint`, `npm run build` pass. Script suite `pytest scripts/tests`: **169 passed, 1 pre-existing failure** (`test_api_contract_registry.py::test_partition_covers_every_snapshot_operation_once` hardcodes `163` while snapshot has 173 operations). Contract checks all pass: OpenAPI 143 paths / 173 operations / 227 schemas (sha `3e628b02d8590a427fdf917b798c20c8efb1a9587c29165411125cf71f37134a`), registry 12 services (166 implemented + 3 platform + 4 legacy = 173), route matrix 174 routes / 173 operations, 12 service contracts current, doc counts 630 backend / 170 script / 227 schemas. Architecture boundaries unchanged (2 pre-existing dashboard violations); PII scan unchanged (7 pre-existing backend GSTIN test literals). No authenticated browser session or PostgreSQL runtime is available; manual verification rows remain pending, and `RM-019`/`RM-021` remain `Implemented — PG run pending`.

The one-time preflight suites below are historical review-phase evidence and are recorded in `review_progress.md`:

- Backend: `.\.venv\Scripts\python.exe -m pytest -q` from `backend` —
  538 passed, 7 deprecation warnings.
- Dashboard unit: `npm test` from `dashboard` — 202 passed.
- Dashboard E2E: `npm run test:e2e` from `dashboard` — 1 passed after the
  local Playwright Chromium binary was installed.
- Android: `.\gradlew.bat test` from `android` — 77 tests, no failures/errors/
  skips.
- Repository scripts: `.\backend\.venv\Scripts\python.exe -m pytest
  scripts\tests -q` from root — 169 passed, 1 failed. Failure:
  `test_repository_registry_passes` because `source.sha256` does not match
  `docs/openapi.json`. This is a baseline failure. **Do not regenerate or fix
  it as part of this review.** No direct impact was identified for IU-001–
  IU-050.

Additional targeted tests are recorded in `review_progress.md`, including exact
commands/results. New in IU-023–IU-050:

- From `dashboard`: `npm run test -- lib/transfers.test.ts` — 1 file, 5 tests
  passed (confirms helper-only coverage; no preview/component test).
- From `backend`: `.\.venv\Scripts\python.exe -m pytest -q
  tests/test_mw19_stock_transfers.py` — 8 passed, 2 warnings, 15.02s (SQLite;
  covers dispatch/receive balances, availability buckets, validation/roles/
  workload actor, cancel before receipt, serialised flow, deactivation guard,
  serialised cancel, migration 0034).
- Earlier transfer targeted tests (IU-015/IU-021/IU-022) each passed.
- G05 targeted tests (IU-064, 2026-12-23): from `backend`,
  `./.venv/Scripts/python.exe -m pytest -q tests/test_mw18_supplier_receipts.py`
  — 5 passed, 2 warnings in 7.20s (SQLite). From `dashboard`,
  `npm run test -- domain/access.test.ts infrastructure/dashboard-guards.test.ts`
  — 2 files, 81 tests passed (access 25, guards 56). These cover API role/cost
  gates and static guard mapping; they do not cover rendered redirect/callout/
  hidden-cost UI or a website_admin API denial case, and no authenticated
  browser was available for manual keyboard checks.
- Backend tests use SQLite; do not treat them as evidence for PostgreSQL
  locking or concurrency. Do not rerun broad suites unless a changed commit or
  test finding requires it.

Chromium is installed, but no authenticated manual browser session was
available. Local demo seeding is documented in `deploy/local/DEV_SETUP.md`;
the commands were not run. `seed-demo` implementation was inspected at
`backend/app/cli.py:621-660` (only CENTRAL-STORE stores location and three
non-serialised materials). No account, seed data, configuration or persistent
application data was created or changed.

## 6. Exact blockers and user-provided inputs needed

- **Current remediation blockers (after Batch 84):** remaining decision-gated Open P2 rows are `MDA-284` (reports default tab / ticket drill-down / scope metadata), `MDA-290` (notification health metric definitions) and `RM-046` (commercial approval rules/delegations UI + DEC-01 role policy); Decision gate P0 rows are `MDA-184`, `MDA-221`, `MDA-302`, `RM-039`, `RM-048`; the 18-row verification backlog needs authenticated role/browser/device sessions or product decisions (`IR-006`, `IR-009`, `MDA-015`, `MDA-136`, `MDA-138`–`MDA-142`, `MDA-171`, `MDA-201`, `MDA-262`, `MDA-270`–`MDA-273`, `RM-016`, `IU-009`); PostgreSQL runtime is pending for `RM-019`/`RM-021`. Current status is authoritative in `remediation-status.csv` and `agent-handoff-prompt.md`; do not fabricate manual results or request passwords in chat. The account/decision historically needed for the review phase is retained below for context.

Use the detailed tables in `open-items.md`. Do not request or receive passwords
in chat.

### Accounts and safe data

- Authorized `inventory_user` session for browser/UI checks, including
  IU-028 shell scrollWidth measurements at 390/768/1440px and transfer
  wizard/detail/list visual and keyboard checks (IU-029/IU-030/IU-031).
- `master_data_admin` and `system_admin` sessions where role comparison is
  needed (IU-007–IU-009).
- Separate sessions whose only roles are `inventory_user` and `field_visitor`
  for IU-011; a dual-role identity cannot prove role isolation.
- Sanitized QA fixtures as listed in `open-items.md`: reported 25-row/demo
  materials for IU-006; populated transfers for IU-012–IU-018 and IU-028/
  IU-030/IU-031; exact `MAT-DEMO-003` and meaning of sample `104` for IU-014;
  source availability 52/dispatch quantity 100 and missing availability rows
  for IU-015/IU-028; mixed units for IU-018; cancelled transfer for IU-021/
  IU-030; QA seed evidence for the reported `van-01` kind=`stores` (IU-025/C5)
  and van/engineer/serialised fixtures (IU-025/IU-032). Do not seed data
  without explicit approval.
- Approved non-production failure-injection method for IU-003.
- Target QA/deployment timezone and environment configuration for IU-005 and
  IU-057 (IST vs UTC; current receipts list uses UTC day boundaries).
- Current sanitized account-role roster or QA run evidence for IU-011.
- G05 receipts browser/data blockers (IU-053–IU-060, IU-063–IU-065, IU-067, IU-068, IU-069, IU-070, IU-071, IU-072, IU-073, IU-078):
  authenticated inventory_user browser/keyboard checks at 390/768/1440px;
  exact/ambiguous scan references; multi-location availability rows where the
  selected location has no row (IU-055/IU-059); inactive-material historical
  receipts and date-boundary/timezone (IU-057); multi-line same-material GRN
  case (IU-060); receipts across multiple locations (IU-065); a component/e2e
  harness is absent (vitest node-env lib-only; Playwright only login-a11y),
  which IU-066 confirms leaves receipt page tests unguarded; IU-067 needs
  browser scroll-position/QA opening-stock sample checks; IU-068 needs QA/dev
  stock-location rows or a sanitized seed export to identify the duplicate
  Central Store row; IU-069 needs visual/keyboard 390/768/1440px check of
  required markers and reference hint placement; IU-070 needs manual
  390/768/1440px keyboard check of the pre-Save warning/correction link;
  IU-071 needs 390px mobile card-label/visual check; IU-072 list columns
  need visual/mobile check if added; IU-073 needs serialised-material fixture
  with an already-received serial to exercise recovery; IU-078 needs browser
  check of correction links/prefill for permitted roles.
- G06 cycle-count browser checks (IU-099, IU-100, IU-101, IU-102):
  authenticated inventory_user browser at 390/768/1440px (and 820px) to measure
  cycle-count page/nav scrollWidth (QA reports 639px at 390px) and verify shell
  nav fix; check blind-count list rendering at 390px; verify new-count location
  starts unselected and start cannot proceed without explicit choice; verify
  New/Used card grouping/condition badge and sticky progress/actions on long
  counts; no component/e2e harness for cycle counts.
- G04 transfer-list/detail browser checks (IU-079–IU-094): authenticated
  inventory_user/master_data_admin browser at 390/768/1440px with populated
  transfers (and empty datasets) for 7-cell row wrapping/overflow in the 5-track
  grid, reported 640px shell width at 390px, unlabelled mobile rows, header/
  subtitle/lifecycle strip visual check, status tabs/chips/unknown-status inline
  error/filters once built, three empty states with actions, cancelled-row
  columns/ledger links/mobile cards, cancelled-detail copy/timeline/
  AuditHistory/role actions/404-422 messages, keyboard/screen-reader
  accessibility (aria-live, focus, role=status, 44px, cancelled icon/tone,
  select key), new filter/sort/pagination controls, serialised-line per-serial
  out/return links, bad-input URL/error handling, RT-DASH-STK-06 completion on
  fresh seed, and role-aware read-only copy; component/e2e harness absent.
- IU-063 task-ownership confirmation: workbook maps URL trust to
  `g05-build-integrity` with coverage `Partly / unclear`; confirm whether the
  UI-facing URL-trust fixes belong there or under
  g05-build-history/g05-build-form/g05-validate.
- IU-066 task description: `g05-validate` is listed only by name in TODO files
  (WIP status lists only `g05-verify`); confirm it owns component/page/e2e
  tests for grid, preview and line-number regressions and the test harness.
- IU-067 task description: workbook coverage status `Covered` on `g05-build-form`
  but only the task name exists in repo TODO files; confirm it owns the
  search-first empty state, labelled optional browse and history-visible layout.
- IU-068 task description: coverage `Covered` on `g05-build-form` but only task
  name in repo TODO files; confirm it owns `code · name · type` labels and
  assign duplicate dev/QA location-row cleanup (deactivate, not delete).
- IU-069 task description: coverage `Covered` on `g05-build-form` but only
  task name in repo TODO files; confirm required markers/either-or hint
  placement/aria-describedby ownership and component/e2e tests.
- IU-070 task description: coverage `Covered` on `g05-build-form` but only
  task name in repo TODO files; confirm pre-Save irreversible-posting warning
  and adjustment-correction link ownership plus manual keyboard evidence.
- IU-071 task description: coverage `Covered` on `g05-build-history` but only
  task name in repo TODO files; confirm labelled mobile receipt cards at 390px
  and component/e2e coverage; shared fix with IU-056 C2/C3.
- IU-072 task description: coverage `Covered` on `g05-build-history` but only
  task name in repo TODO files; confirm invoice-date/recorder list columns
  (UI-only) and PO/UX preference; coordinate mobile labels with IU-071.
- IU-073 task description: coverage `Covered` on `g05-build-form` but only
  task name in repo TODO files; confirm existing_receipt_id on serial conflict,
  dashboard link/lookup and API/component/e2e tests.
- IU-078 task description: coverage `Covered` on `g05-build-history` but only
  task name in repo TODO files; confirm correction links before Save/on detail
  prefilling adjustment increase/decrease and component/e2e tests; shared
  pre-Save fix with IU-070.
- IU-079 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm cancelled-view meaning/context/counts/
  empty-state action and shared transfer grid/mobile-label fixes (with
  IU-012/IU-013 and component/e2e/manual checks).
- IU-080 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm filter-aware cancelled heading/subtitle,
  lifecycle strip with active highlight, and component/e2e tests.
- IU-081 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm backend per-status counts, aria-current
  status tabs, chips/result summary, unknown-status inline error with Show all
  transfers, and route/material/date/sort filters with API/component/e2e tests.
- IU-082 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm EmptyState action support and three
  distinct empty-state messages/actions backed by API counts/unfiltered signal,
  with component/e2e tests.
- IU-083 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm cancelled-row columns (per-unit lines,
  cancel reason, ledger links, explicit View), dash for zero, semantic table/
  fluid grid + mobile cards, 390px overflow fix, and manual/component/e2e checks.
- IU-084 task description: coverage `Partly / unclear` on `g04-build-records`
  but only task name in repo TODO files; confirm cancelled-detail copy,
  timeline/AuditHistory, role actions/view-only note, friendly 404/422 with
  back link, status-gated banners, and resolve return-label contract with
  IU-021/IU-030/runbook RT-DASH-STK-06.
- IU-085 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm aria-live count, focus management,
  role=status empty state, 44px controls, cancelled icon/distinct tone, and
  select key={status} with keyboard/screen-reader evidence.
- IU-086 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm forwarding source/destination/material,
  backend date/search/actor/sort/totals/per-status counts, UI First/Previous/
  page-size, and explicit API/component/e2e tests.
- IU-087 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm cancelled_at desc default (or sort
  option) with stable cancelled_at/id cursor and ordering pagination tests;
  coordinate with IU-086 sort redesign.
- IU-088 task description: coverage `Partly / unclear` on `g04-build-records`
  but only task name in repo TODO files; confirm Out/Returned-to-source contract
  (with IU-021/IU-030/IU-084/runbook) and exposing all per-serial out/in ledger
  links with component/e2e/manual checks.
- IU-089 task description: coverage `Partly / unclear` on `g04-build-records`
  but only task name in repo TODO files; confirm inline AuditHistory scoped to
  stock_transfer/transfer id, role-policy confirmation, and API/component/e2e/
  data-check evidence.
- IU-090 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm validation/allow-list of status/error/
  cursor/UUID, status-gated banners, custom 404 with back link, friendly error
  rendering, and API/component/e2e/manual browser evidence.
- IU-091 task description: coverage `Partly / unclear` on `g04-build-records`
  but only task name in repo TODO files; confirm batched list serialization/
  slim list payload and a query-count regression test.
- IU-092 task description: coverage `Partly / unclear` on `g04-validate` but
  only task name in repo TODO files; confirm seed/runbook setup (van/engineer
  locations + sample transfers incl. cancelled) so RT-DASH-STK-06 completes
  locally, dashboard/e2e cancelled-view tests, and backend status=cancelled
  ordering/pagination/cursor tests.
- IU-094 task description: coverage `Covered` on `g04-build-records` but only
  task name in repo TODO files; confirm role-aware read-only subtitle/copy for
  master_data_admin on transfers list and cancelled detail with manual/
  component/e2e evidence.
- Regression cover for IU-098 (`g06-validate`): keep MW-20 cycle-count
  lifecycle/self-approval tests; add explicit field_visitor 403 assertion for
  count list/create; add component/e2e if UI workflow changes.
- IU-099 task description: coverage `Partly / unclear` on `g01-build-shell` but
  only task name in repo TODO files; confirm shell/mobile nav wrapping (or
  contained scroll) so there is no horizontal page scroll at 390px for all role
  link counts, with component/e2e and manual 390/768/1440px evidence.
- IU-100 task description: coverage `Covered` on `g06-build-lifecycle` but only
  task name in repo TODO files; confirm suppressing match figures for blind
  counts while draft/in-progress, showing matches after reveal on submit/close,
  and component/e2e tests.
- IU-101 task description: coverage `Covered` on `g06-build-lifecycle` but only
  task name in repo TODO files; confirm requiring explicit location selection
  on new counts (no `locations[0]` default), deciding recount prefill behavior,
  and component/e2e tests.
- IU-102 task description: coverage `Covered` on `g06-build-scan` but only
  task name in repo TODO files; confirm grouping New/Used into one card per
  material or clear condition badges, sticky progress/actions on long counts,
  and component/e2e/manual 390/768/1440px evidence.
- G08 centre browser checks (IU-110–IU-120): authenticated sessions at
  390/768/1440px plus keyboard with populated centres >100, change requests and
  verification data; no component/e2e harness for centres.
- IU-115/IU-116/IU-118/IU-120 task descriptions: `g08-build-workflow` appears
  only by name in repo TODO files (IU-116/IU-120 coverage `Partly / unclear`,
  review comment says correction workflow also built under G09 and needs one
  owner); confirm ownership/acceptance for guidance, correction form/diff/
  tracking/version history, verification labels/approver controls and change
  history.
- IU-110/IU-111/IU-112/IU-113/IU-114/IU-119 task descriptions: `g08-build-directory`
  appears only by name in repo TODO files; confirm ownership/acceptance for
  search label/Clear/district-PIN filters, page-vs-total count/error state,
  cursor pagination, semantic table/mobile labels, actionable details, and
  umbrella duplicate IU-119.
- IU-117 task/decision: no matching TODO (`Missing task`); after `d-iu-117`
  policy decision add backend role dependency + 403 tests task.
- G13 reports/exports task descriptions (IU-121–IU-134): `g13-build-results`,
  `g13-build-validation`, `g13-decisions`, `g13-validate` listed only by name;
  confirm acceptance/ownership for default tab/scope metadata/CTA, filters/
  validation/presets, summary/totals aggregate and export clarity, fluid table
  + mobile cards + shell split with G01, labels/timezone, drill-down/semantic
  table/ARIA, boundary/component/e2e tests, backend role policy and Finance
  role/report-family scope decisions (IU-127/IU-128/IU-133).
- IR-006/IR-009 G04 validation: add wizard component/e2e coverage and exact
  reason 10–500 boundary tests (9 rejected, 10/500 accepted, 501 rejected);
  existing tests only "short"/5/501/empty.
- IR-002 G05 decision `d-ir-002` (inventory_user received-cost capture) must be
  recorded; coordinate with d-iu-062/d-iu-065. No build task until decided.
- MDA-008–MDA-015 G07: extend locations task for search/filter/deactivation confirmation/reason (MDA-008), parent-store decision (MDA-009), P1 duplicate active Engineer-kit integrity task (MDA-013), inactive/unknown URL location_id reason (MDA-014), and real compact-labels/unassigned alignment fix (MDA-015).
- G10 model review tasks (MDA-016, MDA-017): `g10-build-review` named only; add nameplate photo/no-photo state and review returnTo context/position/banner/Undo policy with tests. P0 independent second-pass completed 2026-12-23 (P0 groups 1+2: 74/74 overall AGREE; wording/citation corrections only where listed in second_pass/README.md).
- MDA-001–MDA-007 G07 locations: workbook says `Missing task` for all seven;
  add a locations task covering searchable active store/user pickers, own ID/
  name/code display, Kind-dependent required indicators/guidance, inline field
  errors mapped from backend fields[], value preservation, and edit flow
  (name/kind/links, code immutability decision) with stock/pending deactivation
  guard messaging and API/component/e2e/manual checks.

### Decisions and documents

- PO decisions listed for IU-001, IU-003, IU-004, IU-006–IU-010, IU-021,
  IU-025 and IU-030: metric/placement/navigation, error-state acceptance,
  filters/chips, shortcut and data/role policy, approver coverage, commercial
  field ownership, valuation audience/placement, proactive alerts,
  cancelled-transfer ledger-link presentation, and transfer scoping/draft-state
  policy (`d-iu-025`; also whether a receipt reason is intended). IU-032/C4
  documents the scoping/no-draft decision.
- G05 decisions added in this batch: `d-iu-062` (IU-062 cost/role policy
  contradiction — add master_data_admin to RECEIPT_ROLES vs restrict receipt
  cost to system_admin and fix spec/copy vs separate cost-entry route),
  `d-iu-065` (IU-065 receipt visibility all-locations vs assigned/home scope;
  cost-capture policy, coordinate with d-iu-062), and the IU-058/IU-060
  add-another GRN-line policy (preserve same line vs auto-increment vs clear;
  blank-line false-duplicate handling), and `d-iu-074` (IU-074 PO matching
  scope: defer vs add PO/order-line selection + discrepancy handling vs lighter
  PO reference; coordinate with commercial PO module), and `d-iu-093` (IU-093
  transfer visibility/cancel authority: global role-only vs destination/owner
  scoping/four-eyes; document in DEC-01/MW-19/runbook), and `d-iu-095` (IU-095
  oversight access for reporting_manager/finance role vs no access; no posting
  rights), and `d-iu-096` (IU-096 cancellation metadata exposure to read-only
  roles vs redaction, considering master_data_admin audit access), and
  `d-iu-103` (IU-103 cycle-count location scoping: global inventory-role access
  vs location/warehouse assignment scoping; document/role matrix), and
  `d-iu-075` (IU-075
  receipt evidence attachment: keep out of MVP/defer vs add optional invoice/
  packing-slip evidence using existing attachment infrastructure), and
  `d-iu-076` (IU-076 used/refurbished receipts: new-only + UI guidance to
  adjustments vs extend receipt condition support vs separate workflow), and
  `d-iu-077` (IU-077 serialised/multi-line entry: keep repeated single-line
  entry vs multi-line GRN vs bulk serial scan; clarify quantity==1 rule).
- G08 decision added in this batch: `d-iu-117` (IU-117 who may submit centre/
  address correction requests and new-centre proposals — dashboard
  INTERNAL_ROLES only vs include field/Android users vs narrower set; approval
  stays APPROVER_ROLES-only), plus centre guidance/verification label wording
  and history visibility decisions (IU-115/IU-118/IU-120) and page-vs-total
  count decision (IU-119).
- Decisions added in this batch: `d-ir-002` (IR-002 inventory_user received-cost
  capture intended handoff vs approved workflow; coordinate d-iu-062/d-iu-065),
  G13 report/export backend role policy (IU-127), inventory_user Visits access
  and scope metadata (IU-128/IU-121), totals/pagination/report-family scope and
  Finance role (IU-133), timezone/filter semantics (IU-132/IU-125/IU-122/IU-129).
- Any updated PO decision records/addenda relevant to those IDs. Existing
  BRD, PO addendum, defect register and known decision materials were reviewed;
  no other missing reference document is currently identified. The full
  session TODO tracker descriptions are not present in the repository; only
  `docs/qa-reg-todos.md` and `docs/qa-reg-todos-WIP-status.md` summaries are
  available, so task-coverage assessments cite recorded summaries from prior
  JSONL records where needed.
- PostgreSQL is **not currently needed** to verify IU-001–IU-050 (but will be needed for IU-040/IU-048 condition-bucket fix verification). Provide a
  PostgreSQL test environment only if a later bug makes locking/concurrency
  verification necessary; SQLite cannot prove those properties.

## 7. Mandatory review protocol (historical review phase)

**Lifecycle note (2026-12-25):** the review-only protocol below governed the completed review phase (564/564 IDs; independent second pass complete). Implementation remediation is now active under the user's direction and follows [`agent-handoff-prompt.md`](./agent-handoff-prompt.md) and [`remediation-progress.md`](./remediation-progress.md); “review only / do not change application code / do not stage or commit” no longer applies to remediation work. The permanent guardrails still apply: never edit `review_results.jsonl`, historical QA workbooks/xlsx, or `docs/build-brds/01_Dashboard_BRD_v1.0.md`; do not fabricate manual results; commit/push only when the user asks.

These were the user's review requirements during the completed review phase:

1. **Review only.** Do not change application code, tests, application data,
   TODO files or configuration. Review outputs may be written under
   `docs/qa-review/`. Do not stage or commit.
2. Review one bug at a time in workbook order. Read the full DOCX entry,
   including gap, required outcome, acceptance, validation and any picture;
   then read the matching workbook row and all earlier feedback columns.
3. Split the bug into atomic claims (C1, C2, ...). Give each claim its own
   verdict. Keep descriptions/acceptance checks separate from defects,
   requests and product decisions.
4. Trace each claim through relevant UI, action, API, service, database and
   audit layers. Search for guards, intended behavior, tests, history/fixes,
   role/state/viewport differences, and contradictory requirements.
5. Evidence or no verdict. Cite only files/lines/code opened or commands/tests
   actually run. Not finding code is not proof of False positive. Use Blocked
   when access/data/environment is missing; use Decision needed when product
   direction is unresolved.
6. Test where possible. A passing test is evidence only if a named test
   exercises the claim. Use a real browser for layout/accessibility claims.
   PostgreSQL is required for locking/concurrency claims.
7. Check task coverage claim by claim; task-name matching alone is not proof.
   If a task lacks a description, say `Coverage unproven`. Check duplicate,
   shared-root-cause, conflicting-bug and dependency links without copying
   verdicts between IDs.
8. Append one JSON object line to `review_results.jsonl` per completed bug,
   including exact `bug_id`. Read it back and confirm it parses before moving
   to the next bug. Never edit/delete old result lines; latest line wins.
   If a record needs a correction, append a corrected full record (as done for
   IU-011, IU-023, IU-030 and IU-033).
9. At every 20 completed bugs and at the end, sync results into the workbook
   copy, reopen it, and compare it with latest-per-ID JSONL. Preserve original
   columns. Review complete at 564/564; final validation passed (564 rows, 6204 Dev cells, 0 mismatches, original A:Q 0 diffs, JSONL 865 lines after second-pass merge). Random citation rechecks completed through 550; independent second-pass completed 2026-12-23 (139 IDs, 139/139 overall AGREE, 2 claim-level corrections).
10. Update `review_progress.md` every 20 bugs and at session end, with commit,
    last ID, verdict counts and blockers. Keep `open-items.md` current. The
    user also requested summarizing context after each batch or IU to save
    tokens; write per-batch results to these files rather than relying on chat.
11. A fresh independent second pass is required for all P0 bugs, every
    False positive, As designed and Already fixed claim, plus a random 10% of
    the rest. COMPLETED 2026-12-23: five fresh independent reviewer passes covered
    139 unique IDs (74 P0 + 9 special extra + 56 random 10%): 139/139 overall
    verdicts AGREE; 2 claim-level corrections (MDA-220 C2, MDA-234 C2 duplicate
    Enter+blur PATCH -> Not a bug); 251 JSONL records appended and workbook
    resynced; see docs/qa-review/second_pass/README.md. P0 in the completed
    range IU-023–IU-103: IU-028, IU-035, IU-040, IU-041, IU-048, and new IU-055
    and IU-059 (both the wrong-location receipt preview; shared root cause).
    Later P0s in the completed range include MDA-210, MDA-211 and MDA-217
    (cycle-count scanner loop, silent edit drop during save, scanner-first
    UX loop; MDA-210/MDA-217 share root), MDA-218 and MDA-219 (condition
    visibility; line action microcopy/pill value), MDA-220 and MDA-234 (silent
    save loss/duplicate blur PATCH), MDA-221 and MDA-235 (setup draft/preview
    model, Decision needed), MDA-222 (stale-stock recovery), MDA-232 and
    MDA-233 (scanner loop duplicate; blind 0 match duplicate). No new P0
    items in MDA-236–MDA-257 (P1/P2 only). New P0s in MDA-258–MDA-277:
    MDA-263 and MDA-269 (same root Website Admin role mismatch on Centre
    Master vs BRD matrix; MDA-269 duplicate). New P0 in MDA-278–MDA-297:
    MDA-292 (equipment review card lacks evidence/context). New P0s in
    MDA-298–MDA-317: MDA-299 (model review missing pending-state guard/
    idempotency; duplicate/retry overwrites silently) and MDA-302 (GET
    /v1/equipment and /{id} require_actor only, no role/data scope). No new
    P0 in MDA-318–MDA-325/RM-001–RM-012. New P0s in RM-013–RM-032:
    RM-018 (scope PostgreSQL row lock so decide works/409), RM-019 (PostgreSQL
    integration test), RM-029 (finance export invalid window silently widens
    data); RM-016 records a false claim that #19 is fixed on PostgreSQL;
    RM-021 post-fix verification Partly/Blocked on RM-018/019. New P0s in
    RM-033–RM-052: RM-039 (field visitor writes quotes/POs via API through
    ticket-edit gate), RM-044 (orphan approval steps after multi-step
    rejection), RM-048 (write permissions follow ticket-edit scope not
    commercial roles). No new P0 in RM-053–RM-072; TODO None/Missing task at
    RM-058 (centre role gates) and RM-072 (report API role-policy gap). No new
    P0 in RM-073–RM-085/WA-001–WA-007; decisions added RM-073, RM-077,
    RM-080, RM-085; WA-008 TODO None/Missing task; WA-009–WA-010 Confirmed P2,
    WA-011 Not a bug verification. Review complete at 564/564; independent
    second pass completed 2026-12-23 (139/139 overall AGREE; 2 claim-level corrections).
12. Do not claim completion until all 564 IDs have valid latest records, all
    required `Dev:` cells are populated, counts sum to 564, Confirmed claims
    have evidence, and Blocked claims state what is needed. Final report must
    list false positives, wrong earlier feedback, missing tasks, decisions and
    blocked items by ID.

Allowed verdicts: Confirmed; Partly confirmed; False positive; Already fixed;
As designed; Not reproduced; Decision needed; Not a bug; Blocked.

Overall verdict aggregation: ignore Not a bug claims unless all claims are
Not a bug. If all relevant claims share a verdict, use it. If Confirmed or
Partly confirmed claims differ, use Partly confirmed. Otherwise choose the
first applicable in this order: Decision needed, Blocked, Not reproduced,
Already fixed, As designed, False positive. Do not let the overall verdict
hide a claim's Blocked or Decision needed status. (Prior records use Decision
needed overall for source `[D]` items even when some factual claims are
Confirmed; IU-025 follows that pattern and its claim verdicts remain explicit.)

## 8. Git and sensitive-data cautions

- **Current remediation state:** branch `manual-qa-fix` at `1674ebeb736502764e5cd056528e3f7a9a85fcbb` (`fixes`; includes Batch 84/MDA-251 on top of `5ebec94`, which includes Batch 83/MDA-250), synced with `origin/manual-qa-fix`. Preserve any uncommitted working-tree changes; do not reset, stash or overwrite them. Commit/push only when the user explicitly asks; never commit secrets (`.env`, credentials, etc.). Inspect `git status` before staging.
- `docs/qa-review/continuation-handoff.md` is tracked; the update adding this current remediation section is uncommitted unless the user commits it.
- **Historical review-phase note (superseded):** HEAD at the end of review was `55cb443e24a0a9b165d4cc18aa72c075e369be25`; earlier staged-addition checks and the then-untracked handoff note applied to the review phase and are obsolete now. Do not act on them; use current `git status`.
- The original workbook has one phone-like value and associated
  customer/centre name in `Bugs!H524` (RM-055). Do not reproduce it in this
  handoff, chat, logs or review results. Prior scan found no credential/private
  key value. Preserve the source workbook and avoid exposing any personal
  information.
- No application code, tests, TODOs, configuration, accounts, seed data or
  persistent application data were changed during the completed review.
- 550-bug random citation recheck (seed 550 at RM-082): RM-016, RM-015, MDA-068, MDA-237, IU-040; 5/5 principal citations matched live files/lines; no corrections needed.
