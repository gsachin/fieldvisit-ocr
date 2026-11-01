# Anita Field Visit (Android)

Native Kotlin/Compose field client for the Anita v1 API. The PDF BRD is the source of truth.

```
Sign in → Home → Capture (CameraX + ML Kit) → submission + photo upload
       → centre extraction → review → duplicate check → proposal → My proposals

Home → Service visit → approved centre → equipment or nameplate capture
       → review + model lookup → save equipment → service ticket
       → manager approval → start visit → materials + evidence
       → owner code → completion → feedback
```

## Build

Requires JDK 17 and Android SDK 36.

```bash
cd android
./gradlew :app:assembleDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`.

Set a default server URL at build time:

```bash
./gradlew :app:assembleDebug -PANITA_API_URL=https://api.example.com
```

If it is omitted, enter the URL on the login screen. Debug builds allow
`http://10.0.2.2:8011` for the emulator; release builds require HTTPS.

## Sign in

Create a field account in the backend:

```bash
cd backend
python -m app.cli create-user \
  --phone +919812345678 \
  --name "Rahul Sharma" \
  --role field_visitor
```

Sign in with the phone number and password. The app stores the JWT and sends
`Authorization: Bearer <token>`. It never holds the service key.

## What is implemented

- Login, session restore and sign out; server URL test.
- Home with the field capture entry point.
- CameraX capture, gallery import, ML Kit OCR (Latin and Devanagari).
- Centre submission, photo upload and extraction.
- Manual fallback when extraction fails.
- Centre/address review with warnings, automatic clean-up and missing fields.
- Optional on-demand location.
- Duplicate check with scores and reasons.
- Proposal submission and a status screen.
- My proposals with statuses and reviewer notes.
- Service visit: approved-centre search, installed-equipment list.
- Nameplate capture with ML Kit OCR, nameplate extraction (`nameplate-v1`),
  manual fallback, model-master search and equipment save.
- Service ticket creation with service purpose, optional location and status.
- My tickets, ticket history and manager approve/reject/return in the app.
- Start visit, material master search, material line items with material-slip
  upload, and proposed status until inventory approval.
- Completion notes, completion-evidence upload, six-digit owner code issue and
  verification, the completion gate and post-completion feedback.
- Legacy visit/card screens remain in the source but are not in navigation.

## Architecture

```
app/src/main/java/com/anitamedical/fieldvisit/
  data/FieldApi.kt             v1 Retrofit endpoints
  data/FieldModels.kt          submission, extraction, proposal, match models
  data/ServiceModels.kt        centres, equipment, models, tickets
  data/FieldRepository.kt      login, submission, upload, extract, propose, service
  data/SettingsRepository.kt   endpoint, JWT, profile
  ui/auth/                     login screen and view model
  ui/home/FieldHomeScreen.kt   field home
  ui/centre/                   centre form, review screen, draft/view model
  ui/proposals/                my proposals
  ui/equipment/                nameplate draft, review form
  ui/service/                  centre search, centre service, tickets, feedback
  ui/inventory/                material master search and material line items
  ui/completion/               notes, evidence, owner code and completion
  ui/settings/                 server URL, connection test, sign out
  ocr/OcrService.kt            ML Kit Latin + Devanagari
  location/LocationService.kt  FusedLocation + Geocoder
  ui/components/               design system
```

The old `data/ApiClient` legacy endpoints, Room entities and visit screens are
retained for the retired card flow; the new navigation does not use them.

## Current limits

- The v1 centre flow needs connectivity for submission, extraction and proposal.
  The old Room/WorkManager queue is not yet wired to the v1 flow; an offline
  queue is the next client increment.
- Password sign-in today; OTP and push notifications are not implemented.
- ML Kit covers Latin and Devanagari; other scripts need a server fallback.
- Steps 4 and 5 are implemented. Inventory approval happens in the dashboard;
  the field app sees the proposed/approved status. Owner codes are shown once
  in the app for the owner to read back; SMS/push delivery is required before
  production. Reports/catalogue (step 6) are not implemented.

## Verify

```bash
./gradlew :app:testDebugUnitTest   # 30 tests
./gradlew :app:assembleDebug
```

Emulator flow verified on 1 November 2026 against the local API for the
centre flow, service visit, ticket creation/approval, start visit, material
proposal, completion evidence, owner-code verification, the completion gate,
material approval and feedback. Nameplate OCR with a real plate remains the
next device verification pass.
