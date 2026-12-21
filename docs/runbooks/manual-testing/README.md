# Manual Testing Runbook

This folder contains the manual test runbook for the material-management and
functional-backlog changes on branch `feat/windows-db-bootstrap` (migrations
0023–0026, admin/IAM, reports/exports, notifications, dashboard and Android
updates).

## Contents

| File | Purpose |
|---|---|
| [`Manual_Test_Runbook.md`](Manual_Test_Runbook.md) | Detailed step-by-step manual test cases for every changed feature, with API/UI steps, expected results, DB checks and a sign-off checklist. |

## How to use

1. Start the local stack with `dev_setup_seed.ps1 -Yes -SkipAndroid` (or run
   `dev_setup_seed.ps1 -Yes` for Android too).
2. Open a PowerShell window at the repository root and run the **Helper
   functions** block at the top of the runbook once per session.
3. Work through the test sections in order; each test has an ID (`ENV-01`,
   `MAT-02`, …) and a pass/fail checkbox in the final checklist.
4. Use a unique suffix per test run (for example `MT-20261219-01`) for codes,
   barcodes, message IDs and idempotency keys so reruns do not collide.
5. Record evidence (HTTP status, response snippet, SQL output, screenshot or
   backend log line) against the test ID.

See [`../inventory.md`](../inventory.md) and the other service runbooks for
operational incident procedures; this folder is for functional manual testing.
