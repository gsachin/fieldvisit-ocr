---
title: "AV/CDR Evidence Pipeline"
subtitle: "Anita Field Service Platform — quarantine-ready scanning, image re-encode and PDF sanitise"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Antivirus and content disarm pipeline for uploaded evidence"
keywords: "AV, CDR, malware, evidence, quarantine, PDF, image, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-29-AVCDR |
| Document version | 1.0 |
| Status | **Spike implemented and integrated — production scanner/backfill pending** |
| Date | 26 November 2026 |
| Owner | DOC / Security |
| Scope | Upload validation, malware scan, image re-encode, PDF sanitise and audit |
| Artifacts | `backend/app/security/evidence.py`, `backend/tests/test_evidence_pipeline.py`, upload endpoints |
| Related | [Threat Model](27_Threat_Model_v1.0.md), [DPIA](28_DPIA_and_DPDP_Assessment_v1.0.md), [Control Book](06_Production_Readiness_Control_Book_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Evidence pipeline, ClamAV client, image/PDF CDR and tests |

---

# 1. Outcome

P0-16 is implemented as an **integrated evidence pipeline**:

```text
upload -> MIME/size check -> malware scan -> CDR -> clean hash -> storage -> audit
                              │                │
                              │                └─ image re-encode/EXIF strip
                              │                   PDF rebuild/active-content strip
                              └─ infected: 422 ATTACHMENT_INFECTED
                                 scanner unavailable: 503 (fail closed)
```

| Control | Implementation |
|---|---|
| Malware scan | `SignatureScanner` for dev/test; `ClamAVScanner` INSTREAM client for production |
| Fail closed | `av_required=True`; production without `CLAMAV_HOST` refuses to start |
| Image CDR | Format match, pixel limit, decode/re-encode, EXIF/GPS strip |
| PDF CDR | Rebuild pages, remove OpenAction/AA/JavaScript/Launch/EmbeddedFiles/AcroForm and page annotations |
| Storage | Only the clean bytes are stored; clean SHA-256 is the attachment hash |
| Audit | Original/stored SHA-256, AV verdict/engine, CDR flag |
| Rejection | Infected/unsupported/invalid/unsafe upload returns a problem+JSON error |

**Verification:** 7 evidence tests and **127 backend tests pass**. OpenAPI/consumer contract checks pass.

---

# 2. Configuration

| Variable | Default | Purpose |
|---|---|---|
| `CLAMAV_HOST` | unset | ClamAV daemon host; required in production |
| `CLAMAV_PORT` | `3310` | ClamAV INSTREAM port |
| `AV_REQUIRED` | `true` | Fail closed when scanning is unavailable |
| `CDR_MAX_PIXELS` | `40000000` | Decompression-bomb guard |

- Development without `CLAMAV_HOST` uses the **signature scanner** and logs a warning. This is not a production antivirus engine.
- Production with `environment=production` and no `CLAMAV_HOST` raises at startup when `AV_REQUIRED=true`.
- The ClamAV client sends the file over a local socket; the scanner never executes the file.

---

# 3. Pipeline behaviour

## 3.1 Image

1. Check the declared MIME is JPEG/PNG/WebP.
2. Decode with Pillow; reject a format mismatch.
3. Reject images above `CDR_MAX_PIXELS`.
4. Re-encode the pixels:
   - JPEG → RGB JPEG, quality 90;
   - PNG → RGB/RGBA PNG, optimize;
   - WebP → RGB/RGBA WebP, quality 90.
5. Store the re-encoded bytes. EXIF/GPS and trailing data are not carried forward.

## 3.2 PDF

1. Parse with pypdf; reject encrypted PDFs.
2. Rebuild page-by-page into a new PDF.
3. Remove root active content: `/OpenAction`, `/AA`, `/JavaScript`, `/Launch`, `/EmbeddedFiles`, `/AcroForm`.
4. Remove page `/Annots`.
5. Store the rebuilt PDF.

This is a **baseline CDR**, not a full commercial CDR engine. Production should use a dedicated CDR service or a hardened sandbox for high-risk documents.

## 3.3 Audit

The attachment audit row records:

- `original_sha256` — the uploaded bytes;
- `stored_sha256` — the clean bytes;
- `av_verdict` — clean/infected/error/not_scanned;
- `av_engine` — signature-dev/clamav;
- `cdr_applied` — whether the content changed.

No file content, customer data or signature is written to logs.

---

# 4. Tests

| Test | Result |
|---|---|
| EICAR signature detection | PASS |
| JPEG EXIF/GPS strip and re-encode | PASS |
| PDF page rebuild | PASS |
| Pipeline rejects EICAR | PASS |
| Pipeline cleans a valid image | PASS |
| Pipeline rejects invalid image | PASS |
| Upload endpoint returns 422 for EICAR | PASS |
| Full backend suite | **127 passed** |

Existing image tests now use generated valid images rather than byte stubs; the served content is the disarmed image, not the original bytes.

---

# 5. What is deliberately not done

- **Existing attachments** are not scanned or status-tagged. A one-time scan/quarantine backfill and `scan_status` column are required before pilot.
- **Original evidence retention:** the spike stores only the clean copy. A production evidence vault should retain the original in quarantine for legal/dispute purposes, with strict access and retention.
- **Full CDR:** PDF form/annotation removal is baseline; a dedicated CDR engine is recommended for office/PDF complexity.
- **ClamAV integration test:** the client is not tested against a running daemon in CI; the dev signature scanner covers the pipeline path.
- **Quarantine UI:** no dashboard view for infected/rejected files yet.
- **Async scanning:** scanning is synchronous on upload; large evidence may need a queue/worker and `pending_scan` status.

These are R1.1 DOC/R2 items, not hidden parts of the spike.

---

# 6. Verification

```bash
cd backend
.venv/bin/python -m pytest tests/test_evidence_pipeline.py -q
.venv/bin/python -m pytest -q
```

```text
7 passed
127 passed
```

```bash
python3 scripts/check_architecture_boundaries.py --strict-modules
backend/.venv/bin/python scripts/check_openapi_contract.py --strict
backend/.venv/bin/python scripts/check_consumer_contracts.py
```

```text
Architecture boundary check PASSED
OpenAPI contract PASSED
Consumer contracts PASSED
```

---

# 7. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-16 AV/CDR pipeline design and spike | **Done** | Pipeline, tests, endpoint integration and audit fields |

P0-16 is complete as a spike. Existing-attachment backfill, original quarantine retention and a production scanner are named follow-ups.
