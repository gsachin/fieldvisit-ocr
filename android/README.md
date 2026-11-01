# Anita Field Visit (Android)

Native Kotlin/Compose field client for the Anita v1 API. The PDF BRD is the source of truth.

```
Sign in → Home → Capture (CameraX + ML Kit) → submission + photo upload
       → centre extraction → review → duplicate check → proposal → My proposals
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
- Legacy visit/card screens remain in the source but are not in navigation.

## Architecture

```
app/src/main/java/com/anitamedical/fieldvisit/
  data/FieldApi.kt             v1 Retrofit endpoints
  data/FieldModels.kt          submission, extraction, proposal, match models
  data/FieldRepository.kt      login, submission, upload, extract, propose
  data/SettingsRepository.kt   endpoint, JWT, profile
  ui/auth/                     login screen and view model
  ui/home/FieldHomeScreen.kt   field home
  ui/centre/                   centre form, review screen, draft/view model
  ui/proposals/                my proposals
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
- The app does not yet show equipment/ticket work (backend steps 4–6).

## Verify

```bash
./gradlew :app:testDebugUnitTest   # 14 tests
./gradlew :app:assembleDebug
```

Emulator flow verified on 1 November 2026 against the local API: sign in,
camera capture, extraction fallback, centre review, proposal submission and
My proposals. The dashboard approved the submitted proposal; approved-status
visibility after refresh is covered by the backend mobile-auth test.
