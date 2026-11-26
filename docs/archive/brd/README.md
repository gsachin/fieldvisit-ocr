# BRD version archive

This folder preserves every issued version of the Anita Medical Field Service BRD so the document history is visible in the repository. Archived files are **immutable**: corrections and new scope go into a new version folder, never into an existing file.

**Current baseline:** [`docs/Anita_Medical_Field_Service_BRD_v2.2.docx`](../../Anita_Medical_Field_Service_BRD_v2.2.docx) and its [Markdown source](../../Anita_Medical_Field_Service_BRD_v2.2.md). The v2.2 annexure images are in [`docs/brd-assets/`](../../brd-assets/). Build-level BRDs derived from v2.2 are in [`docs/build-brds/`](../../build-brds/README.md).

## Version lineage

```text
v1.0 WhatsApp  ──┐
                 ├──► v2.0 consolidated ──► v2.1 client update ──► v2.2 consolidated
v1.0 Android   ──┘                                      │
v1.1 PMC demo + Appendix B ─────────────────────────────┘
```

- The **WhatsApp** edition and the **Android** edition were both issued as v1.0 on 22 October 2026. The Android edition was the implementation baseline.
- The **PMC demo** copy added the 11 November 2026 Appendix B review comments to the WhatsApp edition.
- **v2.0** (26 November 2026) consolidated the two v1.0 editions, added implementation status and the roadmap.
- **v2.1** (26 November 2026) was the client update with the ItemList, ticket screens, Service Report, quotation and PO annexures and the CRM ID/Ticket ID note.
- **v2.2** (26 November 2026) integrated v2.1, resolved the identifier and job-status conflicts, restructured Appendices A–K and redacted customer data from the annexures.

## Archived versions

| Version | Date | File | Size (bytes) | Source | Status |
|---|---|---|---:|---|---|
| v1.0 WhatsApp | 22 Oct 2026 | [`v1.0/Anita_Medical_BRD_WhatsApp_2026-10-22.docx`](v1.0/Anita_Medical_BRD_WhatsApp_2026-10-22.docx) | 51,323 | `Downloads/Anita_Medical_BRD.docx` | Superseded; original WhatsApp-led functional report |
| v1.0 Android | 22 Oct 2026 | [`v1.0/Anita_Medical_BRD_Android_2026-10-22.docx`](v1.0/Anita_Medical_BRD_Android_2026-10-22.docx) | 46,744 | `docs/Anita_Medical_BRD_Android.docx` | Superseded; Android-led edition and implementation baseline |
| v1.1 PMC demo | 11 Nov 2026 | [`v1.1/Anita_Medical_PMC_Demo_BRD_2026-11-11.docx`](v1.1/Anita_Medical_PMC_Demo_BRD_2026-11-11.docx) | 58,773 | `docs/Anita_Medical_PMC_Demo_BRD.docx` | Superseded; WhatsApp edition with Appendix B demo comments |
| v2.0 | 26 Nov 2026 | [`v2.0/Anita_Medical_Field_Service_BRD_v2.0.docx`](v2.0/Anita_Medical_Field_Service_BRD_v2.0.docx) | 74,994 | `docs` (moved into archive) | Superseded; consolidated BRD |
| v2.0 source | 26 Nov 2026 | [`v2.0/Anita_Medical_Field_Service_BRD_v2.0.md`](v2.0/Anita_Medical_Field_Service_BRD_v2.0.md) | 134,892 | `docs` (moved into archive) | Markdown source of v2.0 |
| v2.1 | 26 Nov 2026 | [`v2.1/Anita_Medical_Field_Service_BRD_v2.1_redacted.docx`](v2.1/Anita_Medical_Field_Service_BRD_v2.1_redacted.docx) | 704,387 | `Downloads/Anita_Medical_Field_Service_BRD_v2.1.docx` | Superseded; **redacted archival copy** of the client update |
| v2.2 | 26 Nov 2026 | [`v2.2/Anita_Medical_Field_Service_BRD_v2.2.docx`](v2.2/Anita_Medical_Field_Service_BRD_v2.2.docx) | 663,114 | `docs/Anita_Medical_Field_Service_BRD_v2.2.docx` | **Current baseline**; redacted annexures |

The current v2.2 Markdown source is kept live at [`../../Anita_Medical_Field_Service_BRD_v2.2.md`](../../Anita_Medical_Field_Service_BRD_v2.2.md) rather than duplicated here, because its image links resolve against the live `docs/brd-assets/` folder.

## Supplementary evidence

[`v1.1/screens/`](v1.1/screens/) contains the seven reference-app screenshots supplied with the v2.1 update: ticket creation by CRM ID and by city, ticket type, survey, new installation, observation/job status, and engineer reassignment. See the [screenshot index](v1.1/screens/README.md) for the original-to-archive filename mapping and requirement references. The screenshots are also embedded in the v1.1 and v2.2 DOCX files and reproduced in Appendix H of v2.2.

These are process evidence, not a UI specification, and contain sample/demo names. They are internal reference material. Checksums are in [`SHA256SUMS`](SHA256SUMS).

## Redaction and provenance

The v2.1 and v2.2_unredacted files supplied by the client contained a completed **Service Report**, a **quotation**, a **customer purchase order** and an **equipment sticker** with customer names, addresses, telephone numbers, serial numbers, amounts, references, signatures and a customer stamp.

The committed archive contains **redacted** versions only:

- In the v2.1 archival copy, `word/media/image8.jpeg`, `image10.jpeg`, `image11.jpeg` and `image12.jpeg` were replaced with the redacted images from `docs/brd-assets/`.
- The v2.2 archival copy is the redacted v2.2 build; the unredacted build was not committed.
- Redacted regions cover the customer identity, contact details, serial numbers, commercial values, signatory details, signatures and stamp. The surrounding layout and field labels remain for requirements reference.

The unredacted source files remain outside the repository:

| File | Size (bytes) | SHA-256 |
|---|---:|---|
| `~/Downloads/Anita_Medical_Field_Service_BRD_v2.1.docx` | 1,110,488 | `1da3b52429789f52253e7ae44a207c32cca6a6041ccc77aaea9cdf4f058b071f` |
| `~/Downloads/Anita_Medical_Field_Service_BRD_v2.2_unredacted.docx` | 863,720 | `77d49c252b59134b4920d6b285bf90980ee9f4f719e87a7442cc994a0f1b1d51` |

These files contain personal and customer data. Keep them private; do not add them to git without a specific data-protection decision and a private-repository control.

## Checksums

[`SHA256SUMS`](SHA256SUMS) covers every file in this archive. Verify from this folder:

```bash
cd docs/archive/brd
shasum -a 256 -c SHA256SUMS
```

For reference, the current v2.2 working files are:

- `docs/Anita_Medical_Field_Service_BRD_v2.2.docx` — `68366dd25c919662ed6b62c6991f9304bafc39c4f8d66615eb5c050b718d93b9` (identical to the archived v2.2 copy)
- `docs/Anita_Medical_Field_Service_BRD_v2.2.md` — `5b886a8da2e90323a92aa8e4cc6bb02665549c6b7bd76cc9de016050d78bd67c`

## Handling rules

1. **Do not edit archived files.** Add a new `vX.Y/` folder for each issue.
2. **Redact before archiving.** Customer names, contacts, serial numbers, signatures and commercial values are removed from annexure images unless the repository is explicitly approved for that data.
3. **Update this README and `SHA256SUMS`** whenever a version is added.
4. **Keep the current baseline at `docs/` root** and point to it from the main `README.md`; the archive is historical.
5. **Retain the source and the docx together** where a Markdown source exists.
6. **TOC note:** the v2.1 redacted copy retains the client's field-driven table of contents; open it in Word and update fields to refresh page numbers. The v2.2 build enables field update on open.
