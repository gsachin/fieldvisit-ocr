# QA remediation loop ledger

Branch: `manual-qa-fix`. Batches 85â€“86 committed in `d8b8d0d` before loop start.

## Phase 0 notes

- Guidance read: `CLAUDE.md`, `docs/qa-review/agent-handoff-prompt.md`, all 9 `.claude/skills/*/SKILL.md`, `android/README.md`, `backend/README.md`, `dashboard/README.md`, `contracts/README.md`, `architecture/README.md`.
- Codebase map: backend `backend/app/api/v1`, `backend/app/api_schemas`, `backend/app/services`, `backend/app/db/models`, `backend/migrations/versions`; dashboard `dashboard/app/(app)`, `dashboard/app/api`, `dashboard/components`, `dashboard/lib`, `dashboard/domain`, `dashboard/infrastructure`; android `android/app`, `android/core`, `android/feature`; checks `scripts/`.
- Baseline (working tree at `d8b8d0d` + pre-commit): dashboard full `845` tests: `844 passed`, `1 failed` (`app/(app)/admin/models/actions.test.ts` pre-existing); typecheck/lint/build pass. Scripts full `170`: `169 passed`, `1 failed` (`scripts/tests/test_api_contract_registry.py::test_partition_covers_every_snapshot_operation_once`, hardcoded 163 vs 173). Contracts: OpenAPI 143 paths / 173 operations / 229 schemas strict pass; registry, parity, route matrix, service OpenAPI and doc counts (634 backend / 170 script / 229 schemas) pass. Boundaries: 2 pre-existing dashboard violations; PII scan: 7 pre-existing backend GSTIN test literals. Android `:app:testDebugUnitTest` BUILD SUCCESSFUL. Backend full suite: `631 passed, 3 skipped` in 324.36s (SQLite; no PostgreSQL runtime, 3 PG tests skipped).

## Verification commands

- Backend targeted: `cd backend && /private/var/folders/9m/_1y_bg9s3_b8snm7_f0mft3r0000gp/T/opencode/fieldvisit-venv312/bin/python -m pytest tests/test_<target>.py -q`
- Backend full: `cd backend && /private/var/folders/9m/_1y_bg9s3_b8snm7_f0mft3r0000gp/T/opencode/fieldvisit-venv312/bin/python -m pytest tests -q`
- Dashboard: `cd dashboard && npx vitest run <targets>` / `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`
- Scripts: `cd ..` root and `/private/var/folders/9m/_1y_bg9s3_b8snm7_f0mft3r0000gp/T/opencode/fieldvisit-venv312/bin/python -m pytest scripts/tests -q`
- Root checks: `check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `check_architecture_boundaries.py --strict-modules`, `check_contract_parity.py`, `check_route_authorization_matrix.py`, `check_pii.py --all`, `generate_service_openapi.py --check`, `update_doc_counts.py --check`

## Frozen worklist (74 tasks, CSV order)

| i | issue id | workbook row | title | outcome | batch | commit | attempts |
|---|---|---|---|---|---|---|---|
| 0 | MDA-274 | 418 | Acceptance: Website Admin denial or matrix change | FIXED | 87 | none | 1 |
| 1 | MDA-001 | 145 | Locations require manual UUIDs | FIXED | 88 | 9e86a4c | 1 |
| 2 | MDA-235 | 379 | B-4 draft unreachable | DECISION | 89 | none | 1 |
| 3 | MDA-248 | 392 | Role: inventory_user cycle counts | FIXED | 90 | none | 1 |
| 4 | MDA-301 | 445 | EQ-F-03 MDA ticket_count 0 | DECISION | 91 | none | 1 |
| 5 | MDA-311 | 455 | NAV-UX-04 no overview/badges | DECISION | 92 | none | 1 |
| 6 | RM-047 | 516 | COM-FN-08 finance export scope | DECISION | 93 | none | 1 |
| 7 | RM-054 | 523 | Centre counts and scale | PARTLY | 94 | none | 1 |
| 8 | RM-072 | 541 | Report API role-policy gap | DECISION | 95 | none | 1 |
| 9 | IU-001 | 2 | Inventory first screen priority summary | PARTLY | 96 | none | 1 |
| 10 | IU-002 | 3 | Explain stock metrics | PARTLY | 97 | none | 1 |
| 11 | IU-011 | 12 | Single-role UAT not proven | PARTLY | 98 | none | 1 |
| 12 | IU-019 | 20 | List filters, counts, URL params | PARTLY | 99 | none | 1 |
| 13 | IU-020 | 21 | Functional gap: list filters | PARTLY | 100 | none | 1 |
| 14 | IU-029 | 30 | Recommendation: safe self-explaining wizard | PARTLY | 101 | bd51cc8 | 1 |
| 15 | IU-030 | 31 | Recommendation: complete detail per S9 | PARTLY | 102 | none | 1 |
| 16 | IU-031 | 32 | Recommendation: filters and paging | PARTLY | 103 | none | 1 |
| 17 | IU-049 | 50 | Recommendation: self-communicating wizard | PARTLY | 104 | none | 1 |
| 18 | IU-051 | 52 | Recommendation: scale and roles | PARTLY | 105 | none | 1 |
| 19 | IU-053 | 54 | Separate receipt entry from record search | PARTLY | 106 | d736e8b | 1 |
| 20 | IU-054 | 55 | Guided receipt form | PARTLY | 107 | 1d51b5f | 1 |
| 21 | IU-057 | 58 | Truthful filters, dates, counts | PARTLY | 108 | none | 1 |
| 22 | IU-060 | 61 | Gap: Add another drops GRN line | PARTLY | 109 | none | 1 |
| 23 | IU-061 | 62 | Gap: list capability | PARTLY | 110 | none | 1 |
| 24 | IU-079 | 80 | Cancelled view not self-communicating | PARTLY | 111 | none | 1 |
| 25 | IU-081 | 82 | Status tabs, chips, validation, filters | PARTLY | 112 | 2e2e8b8 | 1 |
| 26 | IU-082 | 83 | Three distinct empty states | PARTLY | 113 | none | 1 |
| 27 | IU-085 | 86 | Cancelled view accessibility | PARTLY | 114 | none | 1 |
| 28 | IU-086 | 87 | Narrow filtering capability | PARTLY | 115 | none | 1 |
| 29 | IU-121 | 122 | Reports first screen for Inventory User | PARTLY | 116 | none | 1 |
| 30 | IU-126 | 127 | Report drill-down, paging, a11y | PARTLY | 117 | 35f111f | 1 |
| 31 | IU-129 | 130 | Unreachable backend filters | PARTLY | 118 | none | 1 |
| 32 | IU-131 | 132 | Role-aware drill-down | PARTLY | 119 | 35f111f | 1 |
| 33 | MDA-012 | 156 | Recommendation: conditional selectors | PARTLY | 120 | none | 1 |
| 34 | MDA-088 | 232 | Queue accessibility | PARTLY | 121 | 060f00d | 1 |
| 35 | MDA-106 | 250 | Queue workflow polish | PARTLY | 122 | 57d7ac9 | 1 |
| 36 | MDA-133 | 277 | Role: system_admin commercial | PARTLY | 123 | none | 1 |
| 37 | MDA-148 | 292 | Usability not verified (static review) | PARTLY | 124 | none | 1 |
| 38 | MDA-174 | 318 | Role summary: system_admin receipts | PARTLY | 125 | none | 1 |
| 39 | MDA-179 | 323 | Receipt test coverage | PARTLY | 126 | none | 1 |
| 40 | MDA-189 | 333 | Priority list: P2 bundle | PARTLY | 127 | none | 1 |
| 41 | MDA-190 | 334 | Transfer work queue | PARTLY | 128 | none | 1 |
| 42 | MDA-246 | 390 | B-15 performance | PARTLY | 129 | none | 1 |
| 43 | MDA-261 | 405 | Role: System Admin centres | PARTLY | 130 | none | 1 |
| 44 | MDA-278 | 422 | Page state: summary, cap, timezone | PARTLY | 131 | none | 1 |
| 45 | MDA-282 | 426 | Navigation aids | PARTLY | 132 | 15fb1ef | 1 |
| 46 | MDA-283 | 427 | Gap: 4 of 11 filters | PARTLY | 133 | none | 1 |
| 47 | MDA-288 | 432 | Gap: no dashboard report tests | PARTLY | 134 | none | 1 |
| 48 | MDA-290 | 434 | DB-29 partial | PARTLY | 135 | none | 1 |
| 49 | MDA-294 | 438 | Picker | PARTLY | 136 | none | 1 |
| 50 | MDA-297 | 441 | Review history/recovery | PARTLY | 137 | none | 1 |
| 51 | MDA-298 | 442 | Layout and mobile | PARTLY | 138 | 2c8b772 | 1 |
| 52 | MDA-312 | 456 | NAV-UX-05 role caption | PARTLY | 139 | none | 1 |
| 53 | MDA-316 | 460 | NAV-UX-09 duplicate headers | PARTLY | 140 | b788d81 | 1 |
| 54 | MDA-317 | 461 | NAV-UX-10 action clarity | PARTLY | 141 | none | 1 |
| 55 | MDA-321 | 465 | Rec 4: overview and badges | PARTLY | 142 | none | 1 |
| 56 | MDA-324 | 468 | Rec 7: header polish | PARTLY | 143 | none | 1 |
| 57 | MDA-325 | 469 | Rec 8: tests | PARTLY | 144 | none | 1 |
| 58 | RM-006 | 475 | Queue responsive and a11y | PARTLY | 145 | none | 1 |
| 59 | RM-014 | 483 | Queue test coverage | PARTLY | 146 | 57d7ac9 | 1 |
| 60 | RM-022 | 491 | Commercial shell and scope | PARTLY | 147 | none | 1 |
| 61 | RM-024 | 493 | Honest empty states | PARTLY | 148 | none | 1 |
| 62 | RM-025 | 494 | Register row facts and a11y | PARTLY | 149 | none | 1 |
| 63 | RM-030 | 499 | Commercial mobile/a11y | PARTLY | 150 | none | 1 |
| 64 | RM-031 | 500 | Structure: header | PARTLY | 151 | none | 1 |
| 65 | RM-046 | 515 | COM-FN-07 rules/delegations UI | DECISION | 152 | none | 1 |
| 66 | RM-050 | 519 | COM-FN-11 tests/docs | PARTLY | 153 | none | 1 |
| 67 | RM-051 | 520 | Centres page self-communicating (RM) | PARTLY | 154 | 139743a | 1 |
| 68 | RM-053 | 522 | Centre search weaknesses | PARTLY | 155 | none | 1 |
| 69 | RM-055 | 524 | Centre mobile and a11y | PARTLY | 156 | none | 1 |
| 70 | RM-056 | 525 | Centre detail completeness | PARTLY | 157 | 322e5dd | 1 |
| 71 | RM-060 | 529 | CEN-FN-05 missing fields/history | PARTLY | 158 | none | 1 |
| 72 | RM-061 | 530 | CEN-FN-06/07/08 | PARTLY | 159 | none | 1 |
| 73 | RM-062 | 531 | CEN-FN-09 tests | PARTLY | 160 | none | 1 |
