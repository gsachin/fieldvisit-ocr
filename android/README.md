# Anita Field Visit (Android)

Native Kotlin/Compose field client for the Anita v1 API. The PDF BRD is the source of truth.

```
Sign in → Home → Capture (CameraX + ML Kit) → submission + photo upload
       → centre extraction → review → duplicate check → proposal → My proposals

Home → Service visit → approved centre → equipment or nameplate capture
       → review + model lookup → save equipment → service ticket
       → manager approval → ticket history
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
  ui/service/                  centre search, centre service, tickets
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
- Equipment and tickets (step 4) are implemented. Materials, owner-code
  verification, completion and feedback (step 5) and reports/catalogue
  (step 6) are not.

## Verify

```bash
./gradlew :app:testDebugUnitTest   # 24 tests
./gradlew :app:assembleDebug
```

Emulator flow verified on 1 November 2026 against the local API for the
centre flow (sign in, camera capture, extraction fallback, centre review,
proposal submission, My proposals) and for entry into the service-visit flow
(approved-centre search, centre equipment screen). Nameplate capture, ticket
creation and approval are covered by Android unit tests, API contract tests
and the backend suite; a full device walkthrough is the next verification pass.
