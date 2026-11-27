---
title: "PII Scan and Redaction Controls"
subtitle: "Anita Field Service Platform — repository, credential and log-content guardrail"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Automated PII and credential scanning for git, CI and logs"
keywords: "PII, DPDP, secret scan, pre-commit, CI, logs, redaction, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-30-PII |
| Document version | 1.0 |
| Status | **Implemented — repository and CI guardrail active; runtime DLP remains a follow-up** |
| Date | 26 November 2026 |
| Owner | Security / DevOps |
| Scope | Tracked/staged text files, committed credentials, log-content scan mode and CI enforcement |
| Artifacts | `scripts/check_pii.py`, `scripts/tests/test_pii_scan.py`, `.pre-commit-config.yaml`, `.github/workflows/architecture.yml` |
| Related | [Threat Model](27_Threat_Model_v1.0.md), [DPIA](28_DPIA_and_DPDP_Assessment_v1.0.md), [Observability Baseline](20_Observability_Baseline_v1.0.md), [Control Book](06_Production_Readiness_Control_Book_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | PII/credential scanner, synthetic-fixture policy, pre-commit hook, CI job and repository result |

---

# 1. Outcome

P0-17 is implemented as a **repository and credential guardrail**:

```text
developer edit -> pre-commit --staged -> scan changed text files
                                       ├─ finding: block commit, mask value
                                       └─ clean: commit
CI pull request -> pii-scan --all -> all tracked text files -> fail on finding
runtime logs    -> check_pii.py --logs <dir> -> audit exported .log files
```

| Control | Implementation |
|---|---|
| Repository scan | `python3 scripts/check_pii.py --all` over `git ls-files` |
| Staged scan | `python3 scripts/check_pii.py --staged` over `git diff --cached` |
| Path scan | `python3 scripts/check_pii.py --path <dir>` for a module or documentation folder |
| Log scan | `python3 scripts/check_pii.py --logs <dir>` over `*.log` files |
| Masking | Findings print only the first two and last two characters; the full value is never echoed |
| Pre-commit | Local hook `anita-pii-scan` runs the staged scan; a finding blocks the commit |
| CI | `pii-scan` job runs the full tracked-file scan on every pull request and push; a finding fails the workflow |
| Synthetic fixtures | Phone/email patterns are skipped only in `test/` and `tests/` paths and named build artifacts; secrets are still checked everywhere |

**Verification:** the full scan reports **475 candidate files, 0 findings — PASSED**. The harness has **20 passing tests**, including 4 PII-scanner tests (real-looking phone, allowed example email, private key, JWT). `architecture.yml` parses as valid YAML.

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| Phone numbers, email addresses, PAN and GSTIN in tracked or staged text | Names, postal addresses, equipment serials or free-text customer remarks |
| JWTs, private keys and AWS access-key IDs | Passwords in a password manager or cloud secret store |
| Source, configuration, Markdown, JSON, YAML, CSV, SQL and scripts | Binary files (images, PDF, DOCX, XLSX, archives) and OCR text inside them |
| Exported `.log` files through the explicit log mode | Real-time log-stream DLP or SIEM content inspection |
| A blocking guardrail before git and in CI | A complete data-loss-prevention product or a legal compliance certificate |

The scanner is deliberately **pattern-based**. It reduces the chance of a known identifier shape entering git; it does not prove that a file contains no personal data. Human review and the annexure-redaction procedure remain mandatory.

---

# 3. Scanner design

## 3.1 Patterns

| Check | Pattern shape | Action |
|---|---|---|
| `phone` | Indian mobile shape, optional `+91`, 10 digits starting 6–9, optional space/hyphen | Block unless an approved synthetic number |
| `email` | Standard local-part `@` domain | Block unless an approved example/anita domain |
| `pan` | Five letters, four digits, one letter | Block |
| `gstin` | Two-digit state code, PAN shape, entity code, `Z`, check character | Block |
| `jwt` | Three Base64URL segments beginning `eyJ` | Block |
| `private-key` | PEM `BEGIN ... PRIVATE KEY` header | Block |
| `aws-key` | `AKIA`/`ASIA` plus 16 uppercase alphanumerics | Block |

The scanner skips binary and archive suffixes, dependency/build directories, and non-data files such as `gradlew` and `package-lock.json`. It reads UTF-8 only; an undecodable file is skipped rather than guessed at.

## 3.2 Modes

| Command | File set | Intended use |
|---|---|---|
| `--all` (default) | `git ls-files` | CI and periodic repository audit |
| `--staged` | `git diff --cached --diff-filter=ACMR` | Pre-commit hook |
| `--path <path>` | A file or recursive directory | Targeted review during a change |
| `--logs <dir>` | `*.log` under the directory | Incident or pre-support-bundle audit |

Exit code `0` means clean; exit code `1` means at least one finding. The finding line contains the path, line number, check name and masked value, which is enough to locate and remove the data without reproducing it in terminal output or CI logs.

## 3.3 Synthetic-fixture policy

Test and documentation examples are the main source of false positives. The policy is narrow:

- Phone and email checks are skipped only under a path containing `test` or `tests`, or in the named non-data build files. A test that asserts scanner behaviour passes an explicit path under `tmp_path`, so the skip does not hide a regression in the scanner itself.
- Non-test files must use one of the approved example identities: `+91 98765 43210`, `+91 98123 45678`, `+91 97000 00001`, or an address at `example.com`, `example.org`, `anitamedical.com`, `anita.local` or `invalid`.
- **No allowlist entry may be added for a real customer, engineer, centre or vendor value.** If a real value is found, remove it, rotate any exposed credential and follow the incident process; do not suppress the finding.
- Secrets (JWT, private key, AWS key) and PAN/GSTIN are never skipped by the synthetic policy. A test fixture for those must be obviously fake and still will be reported, which is intentional: test keys should not look usable.

---

# 4. Repository result

The baseline scan at this document's version:

| Measure | Result |
|---|---:|
| Candidate tracked files | 475 |
| Text files read | 475 (binary suffixes skipped before read) |
| Findings | **0** |
| Scanner tests | 4 |
| Full harness tests | **20 passed** |

The zero-finding result covers the current working tree and tracked documentation. It does **not** clear git history: earlier annexure images contained unredacted customer data before the redaction rebuild, and those commits remain in the local repository. History rewriting or a fresh-history export is a separate release decision; it is not performed by this guardrail.

The scan is repeated in CI so a future commit cannot silently reintroduce a matching value. The pre-commit hook gives the same feedback before the commit is created.

---

# 5. Log-content controls

The observability baseline (Doc 20) defines the runtime log contract. P0-17 adds the audit mode and the following content rules:

| Log type | Allowed fields | Prohibited fields |
|---|---|---|
| Request log | request ID, method, route template, status, latency, service, environment | Body, query string values, `Authorization`, `Cookie`, customer phone/email, verification code |
| Error log | stable error code, request ID, exception class, safe message | Stack-trace locals containing request data, raw provider response, PII |
| Audit event | actor ID, role, entity type, entity ID, action, outcome, timestamp | Customer name/phone/address, code value, token, attachment bytes |
| Notification | template ID, recipient reference, delivery status | Code, full phone, address, report content |
| Support bundle | request IDs and timestamps | Database rows, uploaded evidence, session cookies |

Rules for developers:

1. Log identifiers, not values. Prefer `ticket_id`, `customer_id` and `attachment_id` over names and phone numbers.
2. Never log a request or response body by default. If a body must be inspected, log a field count or a hash, not the content.
3. Verification codes, JWTs and service keys are **never** log fields, including at debug level.
4. Use the request ID to correlate; do not put the customer identity in the message to make search easier.
5. Before attaching logs to an incident or support ticket, run `python3 scripts/check_pii.py --logs <dir>` and remove or mask findings.

There are no committed `.log` files in the repository, so the repository scan and log scan are separate controls. Production logs remain in the log platform and are subject to the retention and access rules in the DPIA; the scanner is available for exported copies.

---

# 6. Enforcement

## 6.1 Pre-commit

`.pre-commit-config.yaml` defines a local system hook:

```yaml
repos:
  - repo: local
    hooks:
      - id: anita-pii-scan
        name: Anita PII and credential scan
        entry: python3 scripts/check_pii.py --staged
        language: system
        pass_filenames: false
```

The hook runs after files are staged and before the commit is written. A finding exits non-zero and the commit is rejected. `pass_filenames: false` is intentional: the scanner reads the staged set itself, so a partially staged file cannot hide an unstaged line.

The hook is a developer convenience, not the only control. It can be bypassed with `--no-verify`; CI is authoritative.

## 6.2 CI

The `pii-scan` job in `.github/workflows/architecture.yml`:

- runs on every pull request, every push to `main` and manual dispatch;
- checks out the repository and uses Python 3.12;
- runs `python3 scripts/check_pii.py --all`;
- fails the workflow on any finding.

It is independent of the backend, dashboard and contract jobs, so a PII finding is visible even when another job fails. The job requires no third-party service, token or network access beyond the checkout and Python setup.

## 6.3 Developer workflow

```bash
# one-time local setup (optional but recommended)
pre-commit install

# manual checks
python3 scripts/check_pii.py --staged
python3 scripts/check_pii.py --all
python3 scripts/check_pii.py --path backend/app
python3 scripts/check_pii.py --logs ./tmp-logs
```

---

# 7. Limitations and residual risk

| Limitation | Consequence | Mitigation |
|---|---|---|
| Pattern-based detection | Names, addresses, serials and free-text remarks are not detected | Human review; annexure redaction; data classification in the DPIA |
| Binary and OCR content skipped | A scanned letter or photo can contain PII without a text hit | Evidence pipeline, redaction procedure and access control |
| Test-directory skip for phone/email | A real number placed in a test file is not flagged | Code review; tests must use approved synthetic identities; secrets still checked |
| Verification codes and HMACs not matched | A six-digit code is too generic for a repository-wide regex | Never log codes; Doc 19/T-01 controls; NTF tests |
| Git history is not rewritten | An earlier commit can still contain data removed from the working tree | Restricted local history; release decision on history purge; rotate exposed secrets |
| No real-time log DLP | A PII value can reach the log platform before an export is scanned | Structured logging contract; code review; log-platform access and retention controls |
| False positives in documentation | Legitimate examples can block a commit | Approved example identities; fix the example, do not allowlist real data |
| Hook bypass | `git commit --no-verify` skips the local check | CI scan; branch protection; review checklist |

**Residual risk:** medium until the runtime log platform has an automated content rule and the git-history decision is recorded. The repository guardrail closes the most common accidental path (a phone, email or key committed in source or documentation); it does not close a determined insider or a binary evidence leak, which are handled by access control, the evidence pipeline and the DPIA controls.

---

# 8. Verification

| Check | Result |
|---|---|
| Repository scan | 475 files, 0 findings, exit 0 |
| Staged scan | Passes on the clean index |
| Scanner tests | 4 passed |
| Harness suite | 20 passed |
| CI YAML | Parses successfully; `pii-scan` job present |
| Pre-commit config | Local hook present; runs `--staged` with `pass_filenames: false` |
| Log mode | `--logs` scans exported `.log` files recursively |
| Contract checks | Unaffected; OpenAPI/consumer/parity checks pass |

---

# 9. Next steps

1. **P0-18** — secrets and KMS design: managed secret store, HMAC key IDs and rotation, no static production key. This closes DISC-002.
2. Add a log-platform content rule (or scheduled export scan) once the provider is selected under PD-09; this is the runtime half of the control.
3. Record the git-history decision (retain restricted local history versus fresh-history export) before any external distribution; do not rewrite history silently.
4. Add PII redaction regression tests to notification templates (NTF-04) and support-bundle generation when those paths are built.
5. Keep the synthetic identity list short and reviewed; any new allowlist entry requires Security approval and must not contain real data.
