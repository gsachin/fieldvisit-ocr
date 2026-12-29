# Evidence — Phase 4 Android UX pre-implementation review (rule P9)

**Task:** CQW-06 Phase 4, pre-implementation UX pass (Android)
**Date:** 29 Dec 2026
**Reviewer:** UX-expert subagent, read-only (no files modified)
**Inputs reviewed:** `03_LLD_Android_v1.0.md` §2–5, `01_HLD_v1.0.md` §4.2/§6, `android/DESIGN.md`, and live code — `CommercialForms.kt`, `QuotationFormScreen.kt`, `QuotationsScreens.kt`, `CommercialViewModel.kt`, `ServiceModels.kt`, `FieldModels.kt`, `FieldRepository.kt`, `MediaFiles.kt`, `Errors.kt`, `AnitaComponents.kt`, `CompletionScreen.kt`, `ServiceReportScreen.kt`, `MainActivity.kt`, `CommercialFormsTest.kt`, `CommercialLifecycleUiTest.kt`, `ServiceContractTest.kt`, plus backend `FIELD_MONEY_FIELDS` in `commercial.py:1002–1008`.
**Verdict:** **APPROVE WITH CHANGES** — 12 required changes (R1–R12) below. The post-implementation second UX pass must confirm each is applied or explicitly listed as a deviation in the task evidence.

---

## Required changes (gate for T4.1–T4.6)

| # | Requirement | Why | Touches |
|---|---|---|---|
| **R1** | **Remove money/master-owned fields from the field form model and payload, not just the UI.** Delete `rateRupees`, `discountRupees`, `gstPercent`, `hsnSac`, editable `unit`/`description` from `QuotationLineForm`; keep read-only `label` + `unitHint`. Make `QuotationLineIn.ratePaise/discountPaise/gstRateBp` nullable (default `null`) and `description: String? = null`; `toLine()` sends only `kind`, `materialId`/`serviceId`, `quantity` (master-owned keys null → omitted by `ApiClient` `explicitNulls = false`). `fromQuotationLine` null-safe for masked lines. | `FIELD_MONEY_FIELDS` includes `hsn_sac` and `unit`; today `fromMaterial` prefills them and `toLine` sends them for part lines → 422 from field actor. `issues()` requires only master pick + quantity. No `"18"` default anywhere. | `CommercialForms.kt`, `ServiceModels.kt:463–476`, `CommercialFormsTest.kt` |
| **R2** | **No dead blank line card; remove available on every line.** Create mode starts `lines = emptyList()` with explicit empty-state card; delete `Add free-text line`; Remove available on the last/only line (currently hidden when `lines.size == 1`). Stable per-line `localId` key for `itemsIndexed`; a11y label `Remove line N` (min 48 dp). Legacy free-text lines loaded from an old draft: warning + block save with specific copy. | Free-text removal leaves a dead card; index keys cause focus drift; pre-release drafts may hold unlinked lines the backend rejects. | `QuotationFormScreen.kt`, `CommercialForms.kt` |
| **R3** | **Picker UX is complete and query-scoped.** Show results only while query ≥2 chars and matches displayed query (clear stale results after pick/on shorter query). Add loading text, no-results copy, field-level error + Retry (not just `WarningBanner`). Result rows full-width, min 48 dp, identity only (`code · name`, `· unit` for materials) with add content description. Never show price/GST/cost. | Pickers are now the only way to add lines; current rows are undersized and stale; no empty-result message. | `QuotationFormScreen.kt`, `CommercialViewModel.kt`, `CommercialForms.kt` |
| **R4** | **Step-5 card placement, labelling and constraints.** Place after "Valid until" before error banner/submit. Do **not** label "Step 5". Label for its audience (*for the office*) and state it is internal and not printed on the customer quotation. Description multiline `AnitaTextField(singleLine = false)` with live counter + over-limit error state (`isError = true`), not silent truncation. Files: "Add files" `OpenDocument` filtered to jpeg/png/webp/pdf/docx; `N of 5 files added`; at 5 disable Add with reason; helper explains formats + 10 MB cap. | "Step 5" is implementation language; `DESIGN.md` tone is calm/specific/active; silent `take(2000)` loses pasted text. | `QuotationFormScreen.kt`, `CommercialForms.kt` |
| **R5** | **Pending-files UX: preview, states, removal, size/type rejection, retry.** Per pending file: sampled thumbnail (downsample — never decode 10 MB full-size) or type chip (`PDF`/`DOCX`); real display filename (not `evidence-<uuid>`) + formatted size + remove `IconButton` (48 dp, content description `Remove <filename>`). Per-file state text `Ready` / `Uploading…` / `Upload failed` (never colour-only). On pick reject: unreadable, unsupported type, >10 MB (exact size in message), duplicate (same name+size or sha256), 6th file — specific copy, pending set unchanged. On submit: sequential uploads with progress text `Uploading file 2 of 3…` then `Saving quotation…`, no fake percentages; disable remove/back-picker while saving. On upload failure: abort quotation POST, retain full pending set, mark failed file, reuse already-uploaded attachment ids/stable idempotency keys on retry. Removing a pending file deletes its cache copy. | LLD §3.2 local preview/remove/retry; DESIGN §3.2 never lose work, §3.6 show state; `MediaFiles.kt` currently discards the display name; helper shared with completion/signed-copy. | `MediaFiles.kt`, `FieldRepository.kt`, `QuotationFormScreen.kt`, `CommercialViewModel.kt` |
| **R6** | **Edit-draft must not silently clear existing note/files.** On edit load, prefill `description` from `QuotationOut.description` and show existing attachment metadata (`QuotationOut.attachments`) as `Attached earlier` chips (ids known, not re-uploaded). Final `attachment_ids` = existing kept ids + newly uploaded ids, ≤5 total. Removing an existing chip excludes its id (PATCH swaps set; unlinks, does not delete file). If not shown, PATCH must omit `description`/`attachment_ids` unless changed and still append to existing ids. | Today form loads lines/validUntil only; a blank save would clear/swap context captured earlier; dropping old ids when adding one file would unlink prior context. | `QuotationFormScreen.kt`, `CommercialForms.kt`, `ServiceModels.kt` |
| **R7** | **Masked-money display: hide completely, one explanatory line, status-aware title fallback.** All money DTO fields nullable (`QuotationOut`, `QuotationLineOut`, `CommercialRegisterItemOut` total/tax; add `description`/`attachments`/`QuotationAttachmentOut` for edit mode). Rendering: **list row** — omit `Total (incl. tax)` and `mismatch` when null, no placeholder; **detail summary** — omit Taxable/CGST+SGST/IGST/Tax total/Total rows entirely when money null and show one calm sentence `Pricing is hidden until the office issues this quotation.`; **detail line rows** — description + `qty unit` only (no `× ₹rate`, no `GST %`, no amount, no HSN on masked rows), hide "Line amounts exclude tax…" footnote; **grand total/contingency** — only when visible. Title fallback status-aware: `number ?: if (status == "draft") "Draft" else "Quotation"`. Delete draft note's "Taxable lines need an HSN/SAC first." | CQW-03 §4.1 says hide, not `—`/`₹0`; non-null DTOs throw on masked `null`; `PurchaseOrderLineForm.fromQuotationLine` must be null-safe too. | `ServiceModels.kt`, `QuotationsScreens.kt`, `CommercialForms.kt`, `ServiceContractTest.kt` |
| **R8** | **Replace stale copy and technical validation strings.** Remove every claim that field user/HSN/GST/price is entered or the form fills price/GST (`QuotationFormScreen.kt:135,183,243,301,337`; `QuotationsScreens.kt:415`). Replace `Enter line 1 quantity, line 1 description…` with per-issue human sentences (copy table), mark offending quantity field `isError = true` with supporting text, one banner above submit. Keep validation in one pure helper used by both screen and ViewModel. | Current copy directly contradicts the price-free model and uses technical comma-joined tokens. | `QuotationFormScreen.kt`, `QuotationsScreens.kt`, `CommercialForms.kt`, `CommercialViewModel.kt` |
| **R9** | **Friendly size/type errors + client-side pre-check.** `MAX_QUOTATION_FILE_BYTES = 10 * 1024 * 1024`; check size before/after copy (prefer `OpenableColumns.SIZE`/`AssetFileDescriptor` to avoid copying oversize files), delete rejected cache copy. Map 413 `ATTACHMENT_TOO_LARGE` in `Errors.kt` to `That file is over 10 MB. Choose a smaller file.` before generic server detail; map 415 to `That file type isn't supported. Choose a JPG, PNG, WebP, PDF or DOCX file.` | LLD §3.4 friendly pre-check; backend detail leaks raw bytes/jargon. | `MediaFiles.kt`, `FieldRepository.kt`, `Errors.kt` |
| **R10** | **Accessibility and text scaling.** All interactive rows/remove buttons ≥48 dp (`TextButton` default ~40 dp → `heightIn(min = 48.dp)` or `IconButton`); every icon-only remove has content description incl. filename/line number; thumbnails decorative (`contentDescription = null`); TalkBack order pickers → lines → valid until → note/files → error → save; file metadata wraps at 200% font scale (no fixed-width chip, filename `maxLines = 2` ellipsis, size own line); states text-labelled; reuse existing component set; no new colours; no `material-icons-extended` dependency (text type chips `PDF`/`DOCX`, core `Icons.Filled.Close`). | DESIGN §10/§6 (48 dp, 200% text scaling, status never colour-only). | `QuotationFormScreen.kt`, `AnitaComponents.kt` |
| **R11** | **State survival and retry-safe save semantics.** Keep new form state (lines, validUntil, description, pending files, existing attachment ids) in a state holder (ViewModel or `rememberSaveable` Saver) across rotation/process death. One `idempotencyKey` per pending file at pick time and one stable submission key per save attempt; reuse both on retry (already uploaded files keep returned id and are skipped). Guard double-taps (`save.saving`). Extend `QuotationSaveUiState` with progress (uploading file i/n, saving) and failure context. | LLD §3.2 retry-safe pending set; today lines use `remember`, and repository create/update generate a fresh UUID per call → timeout-then-retry can duplicate. | `CommercialViewModel.kt`, `QuotationFormScreen.kt`, `FieldRepository.kt` |
| **R12** | **Fail-closed field variant helper.** Expose pure `quotationFormVariant(rolesCsv)` returning `Field` for `field_visitor`, blank, unknown **and** every other role (Android ships only the field variant); pass `settings.roles` from `MainActivity` (pattern `rolesIncludeApprover`). | LLD §2.3 fail-closed; structural absence of money fields + tested helper prevents regressions. | `CommercialForms.kt`, `MainActivity.kt`, `QuotationFormScreen.kt` |

---

## Implementation guidance accepted

**Pure JUnit-testable helpers/model (no Compose):**
- `QuotationFormVariant` + `quotationFormVariant(rolesCsv): Field`.
- `QuotationLineForm(localId, kind, materialId, serviceId, label, unitHint, quantity, legacyFreeText?)` with `lineIssues()` + `toLine(): QuotationLineIn` (money/`hsnSac`/`unit`/`description` null). Rule: `serviceId != null` → service; `materialId != null` → part; neither → legacy/invalid.
- `QuotationForm(lines, validUntil, description, pendingFiles, existingAttachmentIds)`; structured `validationIssues()` + `validationMessages()`; `toCreateRequest(ticketId)` / `toUpdateRequest()` including `description` (trimmed, null if blank) and `attachmentIds` (existing + uploaded, ≤5); on update send merged complete set (kept existing + new).
- Constants + pure validators: `MAX_NOTE_CHARS = 2000`, `MAX_FILES = 5`, `MAX_FILE_BYTES = 10L * 1024 * 1024`; `descriptionError(raw)`; `resolveQuotationMime`; `extensionForQuotationMime`; `quotationFileError`; `addPendingFile`; `formatFileSize`; `uploadMimeType` extended for docx and unknown → `application/octet-stream` (no `image/jpeg` fallback).
- Masked display helpers: `quotationTitle(number, status)`; `quotationSummaryRows(q)`; `quotationLineMeta(line, moneyVisible)` / `quotationLineAmount(line)`; `quotationRegisterTotalRow(item)`; `pricingHiddenNotice(q)`; `quotationSaveProgressText(progress)`.

**ViewModel:** hold form state in `QuotationFormUiState` / expose pending files, description, existing attachments; extend `QuotationSaveUiState` with `progress: SaveProgress?` and `failedFileLocalId`. `saveQuotation(...)`: validate → progress Uploading → sequential uploads via `FieldRepository.uploadTicketAttachment(ticketId, path, KIND_QUOTATION_NOTE, idempotencyKey, mime, filename)` storing `uploadedAttachmentId` per file → progress Saving → create/update with stable submission key → success emits `saved` and deletes cache copies → failure retains pending set/uploaded ids and shows retry message.

**Repository:** add optional `idempotencyKey`, `mimeType`, `uploadName` params to `uploadTicketAttachment` (defaults preserve existing callers); add idempotencyKey parameter to quotation create/update; keep `copyEvidenceToCache` as thin wrapper over new `copyEvidenceFile(context, uri): CopiedEvidence?` so completion/signed-copy call sites stay unchanged.

**Navigation:** routes unchanged; pass `roles` from settings into `QuotationFormScreen`; edit mode passes existing description/attachments once through the same `initialized` gate.

---

## Copy table (exact suggested strings)

| Context | String |
|---|---|
| Form subtitle | `Prices are set by the office` |
| Part section label | `Add a part` |
| Material search label / placeholder / helper | `Search materials` / `Code or name, e.g. CT filter` / `Choose from the material master. You enter the quantity only.` |
| Service section label | `Add a service` |
| Service search placeholder / helper | `Name, code or SAC, e.g. calibration` / `Choose from the service master. You enter the quantity only.` |
| Searching | `Searching materials…` / `Searching services…` |
| No results | `No materials match “{query}”.` / `No services match “{query}”.` |
| Search failure | `Could not search materials. Check your connection and try again.` + `Try again` (mirror for services) |
| Picker result a11y | `Add {code} {name} to quotation` |
| Lines section / empty state | `Quotation lines` / `No lines yet. Add a part or service above.` |
| Line card title | `Line {n} · Part` / `Line {n} · Service` |
| Unit hint | `Unit: {unit}` |
| Quantity error | `Enter a quantity greater than 0.` |
| Remove control | visible `Remove`, a11y `Remove line {n}` |
| Legacy free-text line warning | `This line isn’t linked to the Material or Service Master. Remove it and add the item from the master.` |
| Valid until helper | `The office fills GST, place of supply and prices before issuing the quotation.` |
| Context section label | `Note and files for the office` |
| Description label / placeholder | `Note for the office (optional)` / `Anything the office should know before pricing this quotation.` |
| Description helper / counter / over-limit | `Only the office sees this note.` / `{count} / 2,000 characters` / `Shorten the note to 2,000 characters or fewer.` |
| Files button / helper / count | `Add files` / `JPG, PNG, WebP, PDF or DOCX. Up to 5 files, 10 MB each.` / `{n} of 5 files added` |
| Files at limit | `You’ve added 5 files. Remove one to add another.` |
| File chip remove a11y | `Remove {filename}` |
| File states | `Ready` / `Uploading…` / `Upload failed` / `Attached earlier` |
| Picker errors | `Could not read that file. Try another file.` · `That file type isn’t supported. Choose a JPG, PNG, WebP, PDF or DOCX file.` · `“{name}” is {size}. Each file must be 10 MB or smaller.` · `“{name}” is already added.` · `You can add up to 5 files. Remove one to add another.` |
| Validation banner | `Add at least one part or service before saving.` · `Enter a quantity for line {n}.` · `Remove line {n} and add the item from the master before saving.` · `Shorten the note to 2,000 characters or fewer.` |
| Submit buttons | `Create draft quotation` / `Save draft changes` |
| Save progress | `Uploading file {i} of {n}…` / `Saving quotation…` |
| Upload failure | `Could not upload “{name}”. Check your connection and try again. Your note and files are still here.` |
| Form footer | `Saving creates a draft. The office checks prices and stock, then issues it to the customer.` |
| Masked notice (detail summary, once) | `Pricing is hidden until the office issues this quotation.` |
| Masked list row / line row | omit money row entirely; line meta `{qty} {unit}` only — no placeholder |
| Title fallback | `number ?: if (status == "draft") "Draft" else "Quotation"` |
| Draft actions note | `Field users prepare drafts only. The web office submits the draft for Accounts approval, verifies stock and issues it to the customer.` |
| 413 / 415 errors | `That file is over 10 MB. Choose a smaller file.` / `That file type isn’t supported. Choose a JPG, PNG, WebP, PDF or DOCX file.` |

---

## Out-of-scope UX issues found (recorded to register §0.2, not fixed in Phase 4)

1. `Amend (new version)` renders on `accepted` and `rejected` quotations — BUG-Q07 (`QuotationsScreens.kt:491,538`).
2. Accept action label `Field visitor recorded customer acceptance` is awkward, irreversible and has no confirmation dialog (`:423–427`); reject card shows red validation error before interaction (`:447–455`).
3. No unsaved-changes guard on back; lines/validUntil use `remember` not `rememberSaveable` (R11 covers new fields; old fields exposed) (`QuotationFormScreen.kt:59–61`).
4. `TicketQuotationsScreen` empty state is a long paragraph; clickable card has no visible affordance/`onClickLabel` (`:121–130`, `:134`).
5. `formatPaise` divides by `100.0` as `Double` — precision/grouping risk (`QuotationsScreens.kt:65–68`).
6. PO capture form still exposes rate/discount/GST/HSN to field users (`PurchaseOrderScreens.kt:161–186`) — separate PO workflow decision, noted only.
7. Android detail never shows `contingency_paise` / grand total for issued quotations while server grand total = `total_paise + contingency` — field user may see a different total than web/PDF.
8. `AnitaTopBar` clamps title/subtitle to one line with ellipsis (`AnitaComponents.kt:107–119`) at 200% font scale globally.
9. `QuotationDetailScreen` action message is wiped by the follow-up `loadQuotation` reset (brief flash only) (`CommercialViewModel.kt:117,194–199`).
10. `loadQuotation` silently swallows approvals/register fetch failures — approval card may just disappear (`CommercialViewModel.kt:120–129`).

---

## Post-implementation second UX pass checklist

When T4.1–T4.6 are implemented a second UX subagent reviews the diff against R1–R12; verdict goes in the task evidence. Any requirement not applied must be listed as an explicit deviation. Checks: no money inputs/labels left; pure test proves field `toLine()`/JSON omits `rate_paise`/`discount_paise`/`gst_rate_bp`/`hsn_sac`/`unit` and `issues()` needs quantity + master id only; picker states/48 dp; context card copy/counter/limits/preview/progress/retry preserve state; edit draft preserves existing note/attachments; masked display shows one notice and no totals/amounts/GST unless issued; friendly 413/415 copy; rewritten `CommercialFormsTest` (rate-required + 18%-default inverted), new `QuotationFormRoleTest`, `QuotationContextTest`, `QuotationMoneyDisplayTest`, `ServiceContractTest` still green; `gradlew test` green.
