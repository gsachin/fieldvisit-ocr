# Regression Runbook — Android · Centre Capture and Proposal

| Item | Value |
|---|---|
| Runbook ID | `RB-AND-CENTRE` |
| Platform | Anita Field Visit Android app |
| Module | Capture centre photo/OCR, manual entry, review form, duplicate check, location, submit proposal, My proposals |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | FR-010–FR-020 centre capture/proposal, UAT-01…07 |
| Related runbooks | `runbook-android-access.md`, `runbook-dashboard-centres.md` |

## 1. What you are testing

Field engineers capture a new centre by photographing a signboard/letterhead/form (on-device OCR
+ server extraction) **or** by entering details manually when extraction is unavailable. The
review screen lets them correct fields, clean-up warnings, optional location and duplicate
matches before submitting a proposal. The proposal goes to the dashboard **Centre approvals**
queue as **Pending**. **My proposals** shows the submitted requests and reviewer notes.

> **Important for local regression:** Automatic photo extraction calls the configured extraction
> service (LLM). If the local stack has no extraction service, type the details manually using
> **Enter details manually** (Path A below) — that is a supported flow and does not need an LLM.
> Photo-OCR success (Path B) is conditional on the test lead confirming extraction is available.

## 2. Before you start

### Account

| Role | Account | Password |
|---|---|---|
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` |

Sign in following `runbook-android-access.md` (server URL `http://10.0.2.2:18010` on emulator, or
`http://127.0.0.1:18010` with `adb reverse` on a device).

### Test data

- Run `seed-demo --reset` before the run (see `runbook-index.md` §2.1). Demo centres include
  **Sunrise Multispeciality Clinic**, **Green Valley Diagnostics**, **CityCare Hospital** — use
  them to test duplicate matches.
- Use a new synthetic centre name for a new-centre proposal, for example
  **Regression Polyclinic**. If you already submitted it in an earlier run, use
  **Regression Polyclinic 2** (or reset demo data).
- Optional signboard image for the photo path: a clear synthetic image with text like
  `REGRESSION POLYCLINIC, 42 Regression Road, Mumbai Suburban, 400001, +919812345678`.

### How to reach manual entry

1. On the home screen tap **Capture a centre**.
2. If the camera permission dialog appears, tap **Not now** / deny once.
3. On the **Camera access is needed** screen, tap **Enter details manually**.
   (If camera permission was already granted earlier, remove it in Android Settings → Apps →
   Anita Field Visit → Permissions → Camera → Don't allow, then reopen **Capture a centre**.)
4. Wait for **Preparing the form** to finish; the **Review centre** screen opens with subtitle
   **Manual entry** and a **Manual** badge.

---

## 3. Test cases

### RT-AND-CEN-01 — Capture screen and manual entry fallback (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Signed in; camera permission denied/unavailable as in §2.
- **Steps:**
  1. From the home screen tap **Capture a centre** (button on the **NEW CENTRE** card).
  2. Confirm the **Camera access is needed** screen shows **Allow camera** and
     **Enter details manually** buttons.
  3. Tap **Enter details manually**.
  4. Wait for the **Preparing the form** state.
- **Expected result:** The **Review centre** screen opens with title **Review centre**, subtitle
  **Manual entry**, badge **Manual**, empty fields and a bottom bar with **Submit for approval**
  and **Discard this draft**. No server error blocks the manual path.
- **Evidence:** Screenshot of the Review centre (Manual entry) screen.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CEN-02 — Mandatory field validation on review (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On **Review centre** in manual mode.
- **Steps:**
  1. Scroll the review screen; confirm the **Still needed** card lists **Centre name**,
     **Phone number**, **Address line 1**, **PIN**, **District**.
  2. Tap **Submit for approval** with all fields empty.
  3. Confirm a snackbar appears with the specific required-field messages:
     **Centre name is required. At least one phone number is required. Address line 1 is
     required. PIN code is required. District is required.**
  4. Enter **Centre name** `Regression Polyclinic`, **Phone** `+919812345678`, **PIN** `4000`
     (4 digits), and **Address line 1** `42 Regression Road`; leave **District** empty.
  5. Tap **Submit for approval**. Confirm the snackbar reports **PIN code must be exactly 6
     digits (currently 4). District is required.** and no proposal is submitted.
- **Expected result:** Required fields (centre name, at least one phone, address line 1, 6-digit
  numeric PIN, district) block submission with the snackbar message; partial data is kept.
- **Evidence:** Snackbar screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CEN-03 — Complete and submit a new-centre proposal (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On **Review centre** (manual or extracted).
- **Steps:**
  1. In **Centre**, fill:
     - **Centre name** `Regression Polyclinic`
     - **Owner** `Dr. R. Test`
     - **Contact person** `Reception`
     - **Phone** `+919812345678`
     - Optional: tap **Add phone** to add a second phone row and enter `+919700000001`;
       confirm the label changes to **Phone 1** / **Phone 2**; tap the ✕ icon
       (**Remove phone**) on the second row to remove it.
     - **Service** `amc`; tap **Add service**, enter `preventive`, then remove it with the ✕ icon.
     - **Working hours** `9:00-18:00`
     - **Centre code** (optional) leave blank
  2. In **Address**, fill:
     - **Address line 1** `42 Regression Road`
     - **Address line 2** `Near Test Junction`
     - **Locality / area** `Andheri East`
     - **District** `Mumbai Suburban`
     - **State** `Maharashtra`
     - **PIN** `400001`
     - **Post office** `Andheri` (optional)
  3. Confirm the **Still needed** card is gone (or empty).
  4. In **Possible duplicates**, tap **Check for duplicates**.
  5. Confirm either candidate rows appear with a percentage score and reasons/code, or
     **No close matches yet.** is shown. Record what appears.
  6. In **Location**, tap **Use my location**; allow location permission if prompted. Confirm
     either a **Location captured** pill with coordinates and a **Refresh location** button, or an
     explanatory error if the emulator has no location fix (acceptable; record it).
  7. Tap **Submit for approval**.
  8. Wait for the **Submitted for approval** screen; confirm title, subtitle
     **The master-data team will review it**, **Request** section with a status pill, the centre
     name **Regression Polyclinic**, text `Request <id>`, and **Back to home** button.
  9. Tap **Back to home**; confirm the home screen opens.
  10. On home, tap **My proposals**. Confirm the **My proposals** screen lists **New centre**,
      **Regression Polyclinic**, date/time, status **Pending** (and any decision comment).
- **Expected result:** The proposal is created once, shows **Pending** in My proposals, and lands
  in the dashboard **Centre approvals** pending queue for review (verify in
  `runbook-dashboard-centres.md`).
- **Evidence:** Review screen filled; Submitted for approval screen with Request ID; My proposals.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CEN-04 — Duplicate check against an existing approved centre (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On **Review centre** (new manual draft).
- **Steps:**
  1. Enter **Centre name** `Sunrise Multispeciality Clinic`,
     **Phone** `+919812345678`, **Address line 1** `14 Sunrise Road`,
     **District** `Mumbai Suburban`, **PIN** `400069`.
  2. Tap **Check for duplicates**.
  3. Confirm the **Possible duplicates** card shows one or more candidates, including
     **Sunrise Multispeciality Clinic** with a percentage score and `Code: CTR-DEMO-001`
     (or matching code/reasons).
  4. Tap **Discard this draft** (bottom bar) and confirm you return to the previous screen/
     home without submitting.
- **Expected result:** Duplicate matching finds the existing demo centre with a visible score
  and code; discarding does not create a proposal (check **My proposals** unchanged).
- **Evidence:** Duplicate candidates screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CEN-05 — Photo/Gallery capture path and extraction fallback (P1, conditional)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Camera permission granted. Test lead has confirmed whether the extraction
  service (LLM) is available. Use a synthetic signboard image (see §2).
- **Steps:**
  1. From home tap **Capture a centre**.
  2. On the camera screen confirm title **Capture centre**, subtitle
     **Signboard, letterhead or service form**, frame labels **CENTRE PHOTO**,
     **Place the signboard inside the frame**, **Avoid glare and keep the centre name readable.**,
     **Gallery** button, torch button **Torch**/**Torch off**, and round shutter button at bottom
     centre.
  3. Tap **Gallery** and choose your synthetic signboard image (or tap the shutter to take a
     photo of a sign on screen/paper).
  4. Confirm the processing overlay shows stages including **Reading the card, extracting fields,
     and preparing the review form.** (stage label may update).
  5. **If extraction succeeds:** the **Review centre** screen opens with subtitle
     **Extracted from the photo** and badge **Extracted**; fields are pre-filled, warnings and
     **Automatic clean-up** may appear. Correct any wrong field and continue as in RT-AND-CEN-03
     (use a unique centre name such as `Regression Extracted Centre`).
  6. **If extraction fails/is unavailable:** confirm the review screen opens in manual mode with
     the message **Automatic extraction failed. Enter the details manually.** (or equivalent
     warning) and the mandatory fields can be filled manually; mark the OCR-success portion
     `NOTED` if extraction is not configured, but the fallback must work.
- **Expected result:** Camera/Gallery capture starts processing and always ends in a usable
  review screen (extracted or manual fallback); no crash or stuck spinner.
- **Evidence:** Camera screen; review screen (extracted or fallback message).
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED [ ] NOTED — Defect ID: ________

### RT-AND-CEN-06 — Reviewer decision reflected in My proposals (P1)

- **Role:** `field_visitor` (Field Visitor Dev) + dashboard reviewer
- **Precondition:** A **Pending** proposal exists in **My proposals** (from RT-AND-CEN-03 with
  **Regression Polyclinic**).
- **Steps:**
  1. On the dashboard (see `runbook-dashboard-centres.md`), have a reviewer (Master Data Admin
     Dev / Reporting Manager Dev) **Return for correction** the proposal with note
     `Please confirm the centre phone number.` (do not approve it).
  2. Return to the Android app (signed in as Field Visitor Dev), open **My proposals**, tap
     **Refresh**.
  3. Confirm the proposal card shows status **Returned** and displays the reviewer note
     `Please confirm the centre phone number.`
  4. Optional: repeat with a second proposal that the reviewer **approves**; confirm the Android
     card shows **Approved** and the centre appears in dashboard Centres.
- **Expected result:** Proposal status and reviewer decision comment are visible in My proposals
  after refresh; statuses match the dashboard decision.
- **Evidence:** My proposals showing Returned + comment.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CEN-07 — Back/Discard behaviour and draft safety (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Steps:**
  1. From home start **Capture a centre → Enter details manually**; on **Review centre** enter
     Centre name `Discard Test` and a phone.
  2. Tap **Discard this draft** (or the back arrow in the top bar).
  3. Confirm you leave the review screen and are back on the home/capture screen; no
     **Discard Test** proposal appears in **My proposals**.
  4. Start a new manual capture and confirm the form is empty (no stale data from the discarded
     draft).
- **Expected result:** Discarding/back leaves the flow and clears the draft; no accidental
  proposal is created; a new capture starts clean.
- **Evidence:** My proposals list without Discard Test.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- The v1 centre flow needs connectivity for submission and extraction; the old offline queue is
  not wired to the v1 flow.
- **Automatic photo extraction** requires the backend extraction/LLM service. Without it, the
  app falls back to manual review; use **Enter details manually**.
- OCR covers Latin and Devanagari scripts; other scripts need a server fallback.
- The **Location** card resolves the geo-location from the entered PIN code (6 digits, first
  digit 1-9) when a valid PIN is present; **Use PIN code location** retries the lookup.
  GSTIN/PAN/PIN errors are shown with the exact failing part (length, format, state code,
  PAN holder type, checksum, digits).
- Location is captured only when the user taps **Use my location**. On an emulator without a
  simulated location fix, **Could not get a location fix. Move near a window and try again.** is
  expected — do not file as a defect if location is listed as optional in your test plan.
- There is no dashboard UI to edit or create centre change requests or verify contacts; all
  centre capture is in Android.
- Status labels come from the server (`pending`, `approved`, `returned`, `rejected`); the app
  capitalises the first letter.

## 5. Sign-off

| Tester | Device/emulator | Date | Build | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
