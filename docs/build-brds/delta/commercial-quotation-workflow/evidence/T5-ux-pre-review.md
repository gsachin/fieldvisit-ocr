# Evidence — Phase 5 UX pre-implementation review (rule P9)

**Task:** CQW-06 Phase 5, pre-implementation UX pass (dashboard)
**Date:** 29 Dec 2026
**Reviewer:** UX-expert subagent, read-only (no files touched)
**Inputs reviewed:** `00_Index_v1.0.md`, `04_LLD_Dashboard_v1.0.md`, `01_HLD_v1.0.md` §6–7, and live code — `components/QuotationForm.tsx`, `QuotationForm.test.ts`, `app/(app)/commercial/quotations/new/page.tsx`, `.../quotations/[id]/page.tsx`, `.../approvals/page.tsx`, `.../commercial/page.tsx`, `components/AttachmentGrid.tsx`, `components/ModelReviewForm.tsx`, `lib/format.ts`, `lib/commercial-register.ts`, `domain/types.ts`, `domain/access.ts`, `globals.css`
**Verdict:** **APPROVE WITH CHANGES** — 6 required changes below. The post-implementation pass must confirm each is applied.

---

## Required changes (gate for T5.2–T5.6)

| # | Requirement | Why | Touches |
|---|---|---|---|
| **R1** | Null-safe money must cover **arithmetic**, not just formatter calls | `formatInrFromPaise` already returns `—` for null (`lib/format.ts:144-150`), so `₹NaN` is impossible — but `null + null === 0` in JS, so masked money renders **`₹0.00`**: `line.line_total_paise + line.tax_paise` (`quotations/[id]/page.tsx:780`), `quotation.contingency_paise ?? 0` (`page.tsx:835`, `approvals/page.tsx:226`), `quotationGrandTotalPaise` (`lib/commercial-register.ts:27-32`), inbox value `item.quotation_total_paise ?? 0` (`approvals/page.tsx:498-500`), and local `formatGstRate` copies doing `null / 100 = 0` → **"0%"** (`page.tsx:54-57`, `approvals/page.tsx:57-60`) | detail, approvals, register, `lib/commercial-register.ts` |
| **R2** | Masked indicator = **`—`** in every cell **plus** one `banner banner-warn role="status"` in the totals block: *"Pricing is hidden until this quotation is issued."* | CQW-04 §6.1 wording says "renders nothing"; `—` is the repo convention (`lib/format.ts:145`). **LLD §6.1/§6.2 test wording must be aligned to `—`**, not to blank | detail totals panel `page.tsx:790-847` |
| **R3** | `AttachmentGrid` needs two additions or context files are mislabelled | `KIND_LABELS` has no `quotation_note`, so every file renders as **"Evidence"** (`AttachmentGrid.tsx:7,34`); add `quotation_note: "Quotation context"` and an optional `emptyText` prop (default keeps `"No evidence uploaded."`) so the panel can say *No files were attached by the field engineer.* The 3 existing call sites stay unchanged | `components/AttachmentGrid.tsx:3-13` |
| **R4** | Ship the attachments-proxy role widening for `accounts` **with** the context panel | `/api/attachments/[id]` gates on `INTERNAL_ROLES` which **excludes `accounts`** (`domain/access.ts:83-88`) while the page gate is `COMMERCIAL_ROLES` **including** accounts (`quotations/[id]/page.tsx:253`) → an accounts approver sees context chips that 403. This is T5.7/OQ-2 and is **required**, not optional | `app/api/attachments/[id]/route.ts` (gate), `domain/access.ts` |
| **R5** | Presence-conditional money conversion — blank must **omit** the key, `"0"` must send `0` | `percentToBasisPoints("")` returns **0** (`commercial-actions.ts:166`) and `handleSubmit` converts unconditionally (`QuotationForm.tsx:120-134`), so blank GST silently becomes `gst_rate_bp: 0`; `rupeesToPaise` blank → hard error at `:121-129` must become "omit when blank" (CQW-04 §2.4). Presence-check raw strings before converting | `QuotationForm.tsx`, `commercial-actions.ts:166,186-258,282-297` |
| **R6** | Material/service fetch failure gets its **own field-level error banner with Retry** on the create page | Today `materialsResult` has no `else` (`new/page.tsx:58-63`) → failed pull leaves `materialOptions = []` and the form degrades to a raw **"Material UUID"** input (`QuotationForm.tsx:341-351`) with no message; the only banner is ticket-scoped (`new/page.tsx:109-113`) and its copy must **not** be reused | `new/page.tsx`, `QuotationForm.tsx` |

---

## Implementation guidance accepted (recorded so Phase 5 follows it)

**A1 pickers**
- Search via **server actions** mirroring `searchTransferMaterialsAction` (`inventory/transfers/new/actions.ts:131-172`): `requireRole(TICKET_APPROVER_ROLES)` → validate length (≤200) → `GET /v1/materials?q=&limit=20` / `GET /v1/service-catalogue?q=` (no `limit` param) → typed `{items, error, code}` with fallback copy. Client components cannot call `apiGet` directly — this is the house pattern.
- Reuse the **existing combobox** in `ModelReviewForm.tsx:300-419` verbatim (`role="combobox"`, `aria-expanded/controls/autocomplete/activedescendant`, `ul[role=listbox]`, `onMouseDown={e => e.preventDefault()}` on options, ArrowUp/Down/Enter/Escape at `:160-182`) and the existing `.model-combobox`/`.model-listbox`/`.model-listbox-option`/`.model-listbox-empty` CSS (`globals.css:5269-5326`). **No new primitives, no new CSS beyond an ellipsis on option rows.**
- 300 ms debounce + stale-response guard using the `cancelled`-flag pattern from `CycleCountCreateForm.tsx:103-144` (no `AbortController` precedent in this repo).
- Leave the ticket `<select>` alone this release (its own fallback/banner exist).
- Service picker label `Service (optional)`, first pinned option **`Free-text line (no service master)`** setting `service_id = ""`; keep the legacy echo option with suffix `(not in current master search)` for old drafts (`QuotationForm.tsx:334-339`).
- Blank ≠ zero: `emptyQuotationLine` drops `gst: "18"` → `""` (R5).

**A2 prefill**
- Material select patches `{material_id, description, hsn_sac, unit, rate, gst}`; service select patches `{service_id, description ← name, hsn_sac ← sac_code, rate ← standard_charge_paise/100, gst ← gst_rate_bp/100}`. Write money only when `price_visible`; on a masked response **leave inputs blank** and show `Price not visible in master — enter the rate.`
- Prefill confirmation reuses the `Selected:` pattern (`ModelReviewForm.tsx:383-387`): `Selected: <strong>{label}</strong> — rate, HSN and GST filled from master. Edit them before saving.` This is the affordance that makes re-select-overwrite visible to the preparer (the "deliberate adjustment" contract). Rate/discount/GST stay fully editable.
- Quotation description textarea placed **after Terms** (`QuotationForm.tsx:259-269`), `maxLength={2000}`, `rows={3}`, `quotation-form-${id}` prefix ids, label `Internal note for reviewers (optional)`, hint `Internal context for the approval team — never printed on the customer's PDF.`

**A3 detail**
- **"Quotation context" panel placement: between the revision-chain callout (`page.tsx:683-712`) and the `canManage` actions panel (`:714`)** — after "Quotation summary" (`:551-681`), before "Quotation lines" (`:736`): summary → context → actions/lines, which keeps tab order equal to reading order and leaves the first money table where it is.
- Contents: `dl.kv.two-col` with `dt>Internal note` / `dd>{quotation.description ?? "—"}` (`.kv dd` already `overflow-wrap: anywhere`, `globals.css:1117-1121`) then `<AttachmentGrid items={quotation.attachments ?? []} />`. **Read-only** — no upload/remove on web (CQW-04 §3.1).
- No role-based hiding of money (CQW-04 §4) — `COMMERCIAL_ROLES` are never masked; the null-safety is crash-proofing only.

**A4 approvals**
- `dt>Internal note` row directly **after Terms** (`:152-155`), then `AttachmentGrid` between the `kv` block (`:156`) and the lines table (`:157`) — context sits above lines/totals/chain and above `ApprovalDecisionForm` (`:616-620`).
- Keep the existing `banner banner-warn` document-load failure path (`:590-595`); context inherits it because it lives inside `details.quotation`. Do not hide context behind the `<details>` summary (it is `<details open>`, `:106`).

**A5 register**
- **No structural change.** Money cell safety comes from fixing `quotationGrandTotalPaise` (R1); mirror the guarded PO-value style (`commercial/page.tsx:504-509`). No mask banner — the register is gated to `TICKET_APPROVER_ROLES` (`:72-78`) who are never masked, so it would be dead UI.

## States + copy

The reviewer delivered a full states matrix (empty/loading/error/permission-denied/masked/zero/long-text × 5 screens) and a calibrated copy table; both are reproduced in the task evidence for T5.2–T5.6. Key strings (precedent-backed):

| Purpose | String |
|---|---|
| Material search placeholder | `Search materials by code, name or part number` |
| Service search placeholder | `Search services by name or SAC` |
| Picker hint | `Type to search; use arrow keys and Enter to choose.` |
| No results | `No materials match “{q}”.` / `No services match “{q}”.` |
| Search failure | `Material search failed. Check your connection and try again.` + inline `Retry` |
| Masked money (cell) | `—` (never `₹0`, never blank) |
| Masked money (totals) | `Pricing is hidden until this quotation is issued.` |
| Missing context | `—` in the `dd`; `No internal note or files were added by the field engineer.` |
| Empty context grid | `No files were attached by the field engineer.` |

Accessibility: copy the `ModelReviewForm` combobox ARIA verbatim; live result count in a `span.field-hint[role=status]` under the input (`TransferWizard.tsx:597-601`); no focus stealing from banners; no new colours (`--teal-soft`, `--muted`, `.banner-warn`); keep `quotation-form-${id}` id prefixes and `htmlFor`/`id`/`aria-describedby` pairing.

## Out-of-scope UX issues found (recorded to register §0.2, not fixed now)

1. Ticket picker has the same 200-row-`<select>` + raw-UUID-fallback disease as materials (`QuotationForm.tsx:194-222`).
2. Register hides "Grand total" when contingency is **0** — truthiness checks (`commercial/page.tsx:479-488`) treat a legitimate ₹0 as absent.
3. Approvals inbox N+1 render: `Promise.all(items.map(loadReviewDetails))` = 2 requests/item for up to 50 items before first byte (`approvals/page.tsx:435-437`), all `<details open>` → very long page.
4. Duplicated local formatters drifting from `lib/format.ts` (`formatQuantity`/`formatGstRate` in both `quotations/[id]/page.tsx:46-57` and `approvals/page.tsx:49-60`) — the local `formatGstRate` is exactly what breaks under null.
5. `CommercialDetailPage.test.ts:317` asserts `₹0.00` and `:737` asserts contingency `₹50.00` — these lock current rendering and need **deliberate inversion**, not just additions.
6. PDF proxy role mismatch (page `COMMERCIAL_ROLES` vs proxy `APPROVER_ROLES`) and the attachments-proxy `accounts` gap — already T5.7/OQ-2; confirms they must ship.
7. Line rows keyed by index (`QuotationForm.tsx:295`) — latent focus hazard once prefill + mid-list removal land; prefer a stable key.

## Post-implementation pass (still to do)

When T5.2–T5.8 are implemented, a second UX subagent reviews the diff against **R1–R6** and this guidance; its verdict goes in `T5.8.md`. Any requirement not applied must be listed as an explicit deviation, not silently dropped.
