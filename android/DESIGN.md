# Anita Field Visit — Product and UI Design Brief

Status: v0.1 · 31 October 2026 · for product-owner and UI-designer review
Platform: Android 8.0+ (minSdk 26), target API 36
Companion: `README.md` (build and configuration), `../docs/anita-android-feasibility.html`

## 1. Product brief

A sales representative visits a customer, photographs a visiting card or
document, reviews the extracted customer details, attaches their location, and
saves the visit. The app must work when the network does not.

**The one job:** turn a customer visit into a complete, trustworthy record in
under a minute, without losing the visit if the network fails.

**Success looks like:**

- A clean card needs no typing beyond confirming the extracted fields.
- A visit is never lost because extraction, geocoding, or sync failed.
- A manager can trust that every saved visit has a customer, a time, and a
  location or a recorded reason why location was skipped.
- A rep can explain what the app does with the photo and location.

**Non-goals for v1:**

- Continuous background location tracking.
- A full CRM inside the app.
- On-device LLM extraction on every phone.
- iOS.
- Automatic approval of model output without human review.

## 2. Users and jobs

| Persona | Context | Job to be done | What they need from the UI |
|---|---|---|---|
| **Field sales rep** | At a customer site, one hand, possibly poor network, under time pressure | Capture the visit and move on | Large camera controls, obvious next step, forgiving forms, offline save |
| **Sales manager** | Reviews team activity later | Know what happened and whether the record is complete | Clear status, warnings, location proof, exportable records |
| **Operations / admin** | Supports the field team and the endpoint | Keep the app pointed at a working API and understand failures | Editable Cloudflare URL, connection test, model/prompt metadata |
| **Customer** | Has their card photographed | Understand why and what is stored | Plain-language permission and data-use copy |

### Jobs to be done

1. “When I meet a customer, I want to capture their details once so I do not
   have to re-enter them later.”
2. “When the card is hard to read, I want to correct the fields rather than
   lose the visit.”
3. “When I am offline, I want to save the visit and know it will sync later.”
4. “When I attach my location, I want to know it is only captured now, not
   tracked in the background.”
5. “When the tunnel URL changes, I want to fix the app without waiting for a
   new build.”

## 3. Experience principles

1. **One visit, one flow.** Capture → Review → Save. No parallel modes that
   confuse the next step.
2. **Never lose a visit.** Local save is the first success state; sync is a
   background promise.
3. **Review is the safety boundary.** The model proposes; the rep confirms.
   Never auto-save extraction output in v1.
4. **Quietly professional.** Clinical green, generous spacing, restrained
   ornament. The customer record is the hero, not the AI.
5. **Explain before asking.** Camera and location permissions get a short,
   specific rationale before the system prompt.
6. **Show state, not mystery.** Every waiting, failed, or pending item has a
   visible state and a next action.

## 4. End-to-end flow

```
Sign in / device ready
        │
        ▼
Home ──► Capture ──► OCR ──► Extract ──► Review ──► Save ──► Sync
          │           │        │            │          │        │
          │           │        └─ offline ──┘          │        └─ retry queue
          │           └─ no text ──► manual entry       └─ saved locally
          └─ camera denied ──► manual entry
                                      │
                                      └─ location denied ──► address-only map
```

Screen map:

- `Home` → `Capture` → `Review` → `Home`
- `Home` → `Visit detail`
- `Home` → `Settings`
- Any flow → `Capture` permission / manual entry

## 5. Information architecture

| Screen | Primary question | Primary action |
|---|---|---|
| Home | What needs my attention? | New visit |
| Capture | Can I get a clean image? | Shutter |
| Review | Are these details correct? | Save visit |
| Settings | Is the app connected to the right API? | Save changes |
| Visit detail | What did we record? | Open map / back |

## 6. Design tokens

### Color

The palette is a clinical paper green, deep pine, and a restrained amber for
warnings. Status is always expressed with text as well as color.

| Role | Light | Dark |
|---|---|---|
| Canvas | `#F6F8F4` | `#0B1211` |
| Surface | `#FFFFFF` | `#111C1A` |
| Surface variant | `#EDF2EE` | `#172522` |
| Ink | `#10231F` | `#E7EEEA` |
| Muted text | `#5C6B66` | `#9BACA6` |
| Primary (pine) | `#0B4F45` | `#7AD9BF` |
| Primary container | `#D9EEE8` | `#12312B` |
| Accent (teal) | `#0F766E` | `#8AD8C7` |
| Border | `#DCE4DF` | `#2A3A36` |
| Success | `#15803D` | `#6FD3B1` |
| Warning | `#B45309` | `#E0A35B` |
| Danger | `#B3261E` | `#F2B8B5` |

Use `MaterialTheme.colorScheme` for standard roles and `LocalAnitaColors` for
success/warning containers. Do not introduce one-off hex values in screens.

### Typography

Manrope, bundled with the app (OFL). Weight is applied through variable-font
settings, not synthetic bold.

| Role | Size / line | Weight | Use |
|---|---|---|---|
| Display | 32 / 37 | SemiBold | Hero numbers, large empty-state moments |
| Headline | 26 / 32 | SemiBold | Screen titles and hero copy |
| Title | 20 / 26 | SemiBold | Card and section titles |
| Body | 16 / 24 | Regular | Primary reading |
| Body small | 12 / 18 | Regular | Helper and metadata |
| Label | 14 / 18 | SemiBold | Buttons and field labels |
| Overline | 11 / 14 | SemiBold, 1sp tracking | Section labels, uppercase |

### Spacing and shape

- Spacing scale: 4, 8, 12, 16, 20, 24, 32 dp.
- Screen gutter: 20 dp.
- Card radius: 20 dp. Input radius: 14 dp. Button radius: 14 dp. Pills: full.
- Cards use a 1 dp border and no shadow. Only the sticky save bar uses 12 dp
  elevation to separate it from scrolling content.
- Minimum touch target: 48 × 48 dp.

### Iconography

Material Symbols/Filled, 24 dp, 2 dp optical weight. Icons always pair with a
label on primary actions. The brand mark is a pine square with “AM” in white.

## 7. Component library

| Component | Role | Rules |
|---|---|---|
| `BrandMark` | Identity | 34 dp square, pine background, white monogram |
| `AnitaTopBar` | Screen title | Optional back; subtitle for context; settings action on Home |
| `StatusPill` | State | Text + dot; tone neutral/success/warning/danger/info; never color alone |
| `AnitaCard` | Grouping | Surface, 1 dp border, 20 dp radius, 18 dp padding |
| `PrimaryButton` | Main action | Full width, 52 dp high, pine fill |
| `SecondaryButton` | Alternate action | Full width, 50 dp, outline |
| `MetricTile` | Home summary | Label, large value, one-line hint |
| `WarningBanner` | Review/sync warning | Amber container, warning icon, short copy |
| `StepIndicator` | Visit progress | Capture / Review / Save; current and completed states |
| `EmptyState` | First-run / no records | Icon, title, one sentence, one action |
| `VisitListItem` | Recent visit | Initials, customer, subtitle, time, sync pill |
| `AnitaTextField` | Form field | 14 dp radius, clear label, optional supporting text |

## 8. Screen specifications

### 8.1 Home

**Purpose:** orient the rep, show what is pending, start a visit.

**Hierarchy**

1. Brand mark + “Anita Medical / Field visits” + settings icon.
2. Greeting and “Ready for the next conversation?”.
3. Hero card: “A clean card. A complete record.” + Start a visit.
4. Two metric tiles: Visits today, Pending sync.
5. Pending-sync banner when count > 0.
6. Recent visits list.
7. Extended FAB: New visit.

**States**

- **First run:** empty state inside a card, “No visits yet”, Start a visit.
- **Populated:** list of visits, newest first.
- **Pending sync:** amber banner, count, explanation that work can continue.
- **Offline:** the pending banner is the only change; the app remains usable.

**Copy rules:** “visit” not “record”; “pending sync” not “queue”; never imply
the visit is lost.

### 8.2 Capture

**Purpose:** get a clean image with one hand.

**Layout**

- Full-bleed camera preview, dark top and bottom scrims.
- Top: back, “Capture visiting card”, “The image stays on this device until
  sync”, Torch.
- Center: card frame at 86% width, 1.586 aspect ratio, 1 dp white border.
- Bottom: guidance card, shutter (78 dp ring), Gallery.
- Processing overlay: Reading the card → Extracting customer details → Ready to
  review.

**States**

- **Permission not granted:** rationale screen with Allow camera, Enter details
  manually, Open app settings, Not now.
- **Camera error:** inline error banner with retry.
- **No text found:** review opens with a warning and empty fields.
- **Extraction offline/failed:** review opens with a warning and empty fields;
  the OCR text is still available.
- **Processing:** block the shutter; show the current stage; do not show a fake
  percentage.

**Copy rules:** “Place the card inside the frame. Avoid glare and keep all four
corners visible.” Never claim the image is uploaded; it is not, until sync.

### 8.3 Review

**Purpose:** confirm or correct the record before saving.

**Hierarchy**

1. Step indicator (Capture complete, Review current, Save next).
2. Image thumbnail + “Card captured” + OCR confidence + Review pill.
3. Warnings, if any (maximum three, each short, only items needing a decision).
4. Verification notes printed on the card, if any (for example “Aadhaar Card
   verified”), with a success pill.
5. Automatic clean-up notes, if any: non-alarming list of corrections the
   backend already applied.
6. Contacts: name, designation, phone, mobile, email, fax, website, address,
   services; add/remove contact.
7. Offices: label, channels, address, services; add/remove office.
8. Company card: company, city, state, locality/area, country.
9. Contact and office address lookup: Locate customer address.
10. Employee location: Use my location; captured coordinates/accuracy; map or
    coordinates fallback.
11. Model and prompt metadata in small text.
12. Sticky bottom bar: Save visit; Discard this draft.

**Validation**

- Phone: allow spaces, `+`, hyphens; warn if fewer than 7 or more than 15 digits.
- Phone vs mobile: the backend classifies clear Indian mobile and landline
  patterns; the correction appears in automatic clean-up, not as a warning.
- Email: malformed values are removed and reported as an automatic fix. The rep
  can still add a valid email manually.
- Locality: the backend separates a locality from a role (for example, “Ghar Kaam
  Maushi in Bavdhan”) and exposes it as its own editable field.
- Address: no format enforcement; offer geocoding and show the matched result.
- Duplicate phone/email: show a warning in a future increment; do not block the
  rep in v1.

**States**

- **Saving:** button shows a spinner; fields remain visible; disable repeat taps.
- **Save error:** snackbar with the server message; the draft stays.
- **Location denied:** inline explanation; Save remains available.
- **Address not found:** inline error; manual pin/map link remains.
- **No extraction:** fields empty, warning banner, manual entry is the path.

### 8.4 Settings

**Purpose:** keep the app pointed at a working extraction API and explain data
handling.

**Hierarchy**

1. Extraction API card: status pill, API base URL, API token, host warning,
   Test connection, Save changes, Reset to build default.
2. Test result: connected model/prompt/structured mode, or the exact failure.
3. Data handling card: image locality, on-demand location, provider keys,
   sync behavior.
4. About card: app version, contract version, OCR engine.

**Rules**

- URL must be HTTPS in release; no path or query.
- Test connection calls `GET /health`; it does not save.
- Save persists the URL and token and updates the live network interceptor.
- Reset returns to the build default and clears the token.
- The token field is masked.
- The screen is visible to all users in the pilot. In production, gate it
  behind an admin PIN or remote configuration.

### 8.5 Visit detail

**Purpose:** inspect a saved visit, then edit the record or delete it.

**Hierarchy**

1. Customer name, designation, sync pill.
2. Captured image, if present.
3. Warnings.
4. Verification notes.
5. Contact and address fields, locality.
6. Employee location + Open in Google Maps.
7. Original OCR text, collapsed by default.
8. Model and prompt version.
9. Top-bar actions: Edit visit, Delete visit.

**States:** synced, pending, failed sync; deleting; missing image; missing
location. Delete opens a confirmation dialog and explains that the synced copy
is removed too.

### 8.6 Edit visit

**Purpose:** correct a saved record or remove any line item without recapturing
the card.

**Hierarchy**

1. Top bar: Edit visit, back.
2. Saved image thumbnail + “Editing saved visit” + sync note.
3. Existing warnings, if any.
4. Verification notes, read-only.
5. Company and location fields, including locality.
6. Contacts with the same channel editors as Review; each contact can be
   removed.
7. Offices with labeled addresses; each office can be removed.
8. Sticky bottom bar: Save changes; Cancel.

**Line-item behavior**

- Every channel row (phone, mobile, email, fax, website, address, service) has
  its own remove control, including when it is the last row.
- Removing a contact or office removes its channels from the record on save.
- Saving replaces the record under the same visit id, clears the old review
  warnings, and queues the updated payload for sync.
- The edit screen never changes the captured image, OCR text, or location
  metadata.

**States:** loading, visit missing, saving, save error, synced after save.

## 9. States and edge cases

| State | Where | UI treatment |
|---|---|---|
| No camera permission | Capture | Rationale card; manual entry; settings shortcut |
| Camera capture error | Capture | Inline error banner; retry |
| OCR empty | Capture → Review | Warning; empty fields; manual entry |
| Extraction offline | Capture → Review | Warning; OCR retained; queue is not automatic for extraction in v1 |
| Location denied | Review | Explanatory text; save without GPS |
| Location timeout | Review | Error text; retry or save without GPS |
| Address not found | Review | Error text; manual coordinates/map link |
| Save failure | Review | Snackbar; draft retained |
| Edit save failure | Edit | Snackbar; edited values retained |
| Delete confirmed | Detail | Confirm dialog; local record removed immediately; remote delete queued |
| Delete while offline | Detail | Local record removed; WorkManager retries the remote delete |
| Sync failure | Home/detail | Pending pill; retry on next network |
| API URL missing | Settings | Warning; Test disabled? (currently test returns a clear error) |
| Wrong token | Settings | 401 message; token field focused |
| Tunnel URL changed | Settings | Paste new URL, test, save |

## 10. Accessibility

- Text contrast meets WCAG AA (4.5:1 for body, 3:1 for large text).
- Status is never conveyed by color alone; every pill has a text label.
- Touch targets are at least 48 × 48 dp.
- Every icon-only control has a content description.
- Form fields have persistent labels; errors are text, not color-only.
- Support system font scaling up to 200%; rows wrap rather than clip.
- TalkBack order follows visual order: image → warnings → contact → company →
  address → location → save.
- Camera guidance is also visible as text, not only as a frame.
- Respect `prefers-reduced-motion`; use short crossfades, no decorative loops.
- Dark theme uses the same semantic tokens; never invert images or use pure
  black text on a dark surface.

## 11. Copy deck

| Context | Copy |
|---|---|
| App name | Anita Field Visit |
| Home greeting | Good morning / Good afternoon / Good evening / Working late |
| Home headline | Ready for the next conversation? |
| Hero | A clean card. A complete record. |
| Hero body | Photograph the card, review the extracted fields, and attach your location in one visit. |
| Primary CTA | Start a visit / New visit |
| Capture title | Capture visiting card |
| Capture guidance | Place the card inside the frame |
| Capture helper | Avoid glare and keep all four corners visible. |
| Processing | Reading the card / Extracting customer details / Ready to review |
| Review title | Review details |
| Review subtitle | Step 2 of 3 · Confirm before saving |
| Save | Save visit |
| Discard | Discard this draft |
| Location CTA | Use my location |
| Location body | Attach where the visit happened. Location is captured only when you tap the button, never in the background. |
| Location denied | Location permission was denied. You can still save the visit without GPS. |
| Address CTA | Locate customer address |
| Settings title | Settings |
| Settings subtitle | Connection, model, and device |
| Connection body | The app sends OCR text to this endpoint. Paste the current Cloudflare tunnel URL whenever it changes. |
| Test | Test connection |
| Save settings | Save changes |
| Reset | Reset to build default |
| Data handling | The captured image stays on this device until the visit is synced. Location is captured only when you tap “Use my location”. Provider keys are held by the API, never in this app. |
| Empty state | No visits yet |
| Empty body | Capture a visiting card and the customer details will be ready to review. |
| Pending banner | N visits saved locally and waiting to sync. You can keep working offline. |

Tone: calm, specific, active. Avoid “AI magic”, “intelligent”, “seamless”, and
“just”. Say what happened and what happens next.

## 12. Motion

- Screen transitions: 180–220 ms fade/slide.
- Processing: one indeterminate progress indicator; stage text changes; no fake
  percentages.
- Status changes: crossfade the pill; do not bounce.
- Save: short confirmation; navigate home after the local write succeeds.
- Respect reduced motion; remove non-essential transitions.

## 13. PO and designer handoff checklist

**Design**

- [ ] Figma frames for Home, Capture, Review, Settings, Visit detail at 360×800
      and 412×915.
- [ ] Light and dark variants for every frame.
- [ ] States: first run, populated, pending sync, offline, camera denied, OCR
      empty, extraction failed, location denied, address not found, saving, save
      error, sync failed.
- [ ] Components published with variants for tone, disabled, loading, and error.
- [ ] Tokens exported: color, type, spacing, radius, elevation.
- [ ] Copy reviewed against the deck in section 11.
- [ ] Accessibility annotations: reading order, content descriptions, focus.
- [ ] Camera frame and permission rationale reviewed on a real phone.

**Product**

- [ ] Sign-off on employee identity and sign-in method.
- [ ] Sign-off on image upload, retention, and deletion policy.
- [ ] Decision: manager dashboard in the app or on the web.
- [ ] Decision: embedded map provider and API key ownership.
- [ ] Decision: quick tunnel for pilot vs named tunnel for production.
- [ ] Decision: token storage (Keystore/EncryptedSharedPreferences vs Firebase
      Auth).
- [ ] Decision: on-device extraction phase and device floor.
- [ ] Pilot group, region, and success metrics agreed.

## 14. Open decisions

1. **Identity:** phone OTP, Google Workspace SSO, or a device enrollment code.
2. **Images:** upload originals, compressed only, or keep on device and sync
   text only. The current scaffold syncs the visit JSON, not the image.
3. **Dashboard:** the backend exposes `GET /v1/visits`; a web dashboard is the
   next product increment.
4. **Maps:** Google Maps key per environment, or an alternative provider.
5. **Endpoint governance:** who can change the Cloudflare URL in production, and
   how the change is distributed (Settings vs remote config vs QR).
6. **Offline extraction:** whether a local model is required for sites with no
   connectivity, and which devices qualify.
