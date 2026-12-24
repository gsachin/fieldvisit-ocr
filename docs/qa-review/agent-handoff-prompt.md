# Expert Handoff Prompt — Continue the 564-Bug QA Remediation Safely

## Mission

Continue implementation of the verified 564-bug remediation in the Anita Field Service repository. Work through one next task at a time, from the live QA tracker, implement code and tests, verify it, update tracking evidence, and stop after completing the selected item.

Do not improvise product policy, reclassify defects, edit historical review records, or claim completion without evidence.

## Required workspace

- Repository: `/Users/aiwork/codebase/fieldvisit-ocr`
- Branch: `manual-qa-fix`
- Working branch may contain uncommitted remediation changes. Preserve them.
- Primary tracker: `docs/qa-review/remediation-status.csv`
- Detailed status: `docs/qa-review/remediation-status.md`
- Progress: `docs/qa-review/remediation-progress.md`
- Review evidence: `docs/qa-review/review_results.jsonl`
- Project guide: `CLAUDE.md`
- Domain skill instructions:
  - `.claude/skills/dashboard-nextjs-bff/SKILL.md`
  - `.claude/skills/centre-master-data-reports/SKILL.md`
  - `.claude/skills/inventory-materials/SKILL.md`
  - `.claude/skills/commercial-mod04/SKILL.md`
  - `.claude/skills/completion-service-reports/SKILL.md`
  - `.claude/skills/audit-methodology/SKILL.md`
  - `.claude/skills/security-rbac-identity/SKILL.md`
  - `.claude/skills/tpo-product-delivery/SKILL.md`

Load only the skill(s) relevant to the selected bug. Read the local skill file before editing code in that area.

## Start procedure — mandatory

1. Run:
   - `git --no-pager status --short --branch`
   - `git --no-pager diff --stat`
   - `git --no-pager log -5 --oneline`
2. Do not discard, reset, stash, or overwrite uncommitted user changes.
3. Read `docs/qa-review/remediation-status.csv` and choose the first row whose `remediation_status` is `Open — P1 backlog` in workbook/CSV order.
4. Before implementation, inspect the matching row and latest review claims in `docs/qa-review/review_results.jsonl` for that bug ID.
5. Do not start a bug marked `Decision needed`, `Decision gate — P0`, `Open — P2 backlog`, `Open — P3 backlog`, `Open — verification backlog`, or `Closed — not a bug` unless the user explicitly instructs it.
6. Confirm that the selected bug is not already implemented in live code. Search source and tests before editing.

## Current continuation context

Recent completed uncommitted work includes:

- Batch 20: IU-112 centre cursor pagination.
- Batch 21: IU-005 ledger timezone labels and UTC titles.
- Batch 22: IU-056/IU-071 mobile receipt tables.
- Batch 23: IU-099/IU-104/MDA-308/MDA-318 responsive shell.
- Batch 24: MDA-001/MDA-002/MDA-007/MDA-014 location and movement fixes.
- Batch 25: MDA-042–MDA-065 model/service-type admin fixes.
- Batch 26: MDA-068 material import row preview.

The last selected open P1 item, based on live CSV order, should be re-confirmed from the CSV rather than assumed. At the time this prompt was written, the workbook-order next open P1 target was `MDA-143 — 200-material cap makes materials unreachable`, unless the tracker has since changed.

## Scope for the selected bug

Perform only the selected bug or its documented shared-root duplicate IDs.

Allowed shared-root handling:

- Fix duplicate IDs together only when the review evidence identifies the same implementation root.
- Add cross-references in the tracker note.
- Do not silently close a duplicate as fixed when only one of several prongs was implemented.

## Fact-grounded implementation procedure

Before editing:

1. Inspect live backend route, service, schema and model files.
2. Inspect dashboard page, action, component, type and helper files.
3. Trace both UI and backend enforcement.
4. Identify existing tests and add a failing regression test before the fix when practical.
5. Distinguish `UI-only`, `server-action-only`, `backend-enforced`, or `absent`.
6. Check role gates on page, server action, and backend route.
7. Check pagination, cursor, date, scope, idempotency and error mapping.

While editing:

- Make the smallest code change that satisfies the verified bug.
- Preserve existing uncommitted work.
- Do not edit `review_results.jsonl` or the historical QA workbook.
- Do not overwrite `01_Dashboard_BRD_v1.0.md`.
- Do not invent backend APIs or product decisions.
- Use existing components/helpers/routes instead of broad refactors.
- If a required behavior is decision-gated, stop and report the exact unresolved question.
- If authenticated-browser or PostgreSQL evidence is unavailable, mark it as unverified rather than resolved.

## Verification commands

Backend, from `backend/`:

```text
.venv/bin/python -m pytest <target-test-files> -q
.venv/bin/python -m pytest -q
```

Dashboard, from `dashboard/`:

```text
npm run typecheck
npm run lint
npm run test
npm run build
```

Run targeted tests first. Run relevant full suites after the targeted pass.

Root contract checks after backend/OpenAPI or route changes:

```text
python3 scripts/check_openapi_contract.py --strict
python3 scripts/check_api_contract_registry.py
python3 scripts/check_architecture_boundaries.py --strict-modules
python3 scripts/check_contract_parity.py
python3 scripts/check_pii.py --all
python3 scripts/update_doc_counts.py --check
```

Do not claim contract checks passed unless they were actually run after the final changes.

## Definition of done

The selected bug is complete only when:

- All confirmed claims for the selected bug are fixed or the remaining prongs are explicitly blocked.
- A regression test exists and passes where automation is possible.
- Targeted dashboard/backend tests pass.
- Relevant type/lint/build checks pass.
- No related role, scope or data-integrity regression is introduced.
- Browser/PostgreSQL/deployment limitations are stated when not run.
- The live CSV tracker is updated for the selected bug only.
- No historical review JSONL/wizard rows are edited.

## Tracker update protocol

1. Update `docs/qa-review/remediation-status.csv` after implementation.
2. Use one of:
   - `Fixed`
   - `Fixed by shared root`
   - `Partly fixed`
   - `Open — P1 backlog`
   - `Open — P2 backlog`
   - `Open — P3 backlog`
   - `Decision needed — parked`
3. Set `batch` to the next sequential batch number.
4. Leave `commit` blank unless the task was actually committed.
5. Write a concise `remediation_note` containing:
   - what changed,
   - test evidence,
   - any browser/PostgreSQL limitation.
6. Update `docs/qa-review/remediation-progress.md` or create a short append-only batch entry when appropriate.
7. Do not increment global fixed counts in `remediation-status.md` unless you have also reconciled every affected section and count. If unsure, leave it unchanged and report that follow-up is needed.

## Output expected after the task

Return a compact completion report containing:

- Selected bug ID(s).
- Live-code evidence reviewed.
- Files changed.
- Backend/UI behavior fixed.
- Tests run and exact pass/fail result.
- Any limitations or blockers.
- Exact tracker updates made.
- Suggested next bug ID.

Do not provide an oversized explanation. Do not say `done` unless the evidence is complete.

## Anti-hallucination checks

Before the final response, verify:

- The selected bug ID exists in the tracker and review JSONL.
- The implementation is actually present in live source, not only in a test or documentation claim.
- Test expectations match the code that was changed.
- The dashboard role gate matches the backend route gate.
- No query parameter or response field was claimed but silently dropped.
- Any browser-only claim remains `pending browser verification`.
- Any PostgreSQL concurrency claim remains `pending PostgreSQL verification` if SQLite was the only runtime evidence.
- Any product decision remains explicitly unresolved.

## Stop condition

Stop after completing or blocking the selected bug. Do not continue to another bug in the same run unless the user explicitly says to continue.
