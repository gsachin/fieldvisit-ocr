# Anita Field Visit (Android)

Native Kotlin/Compose app for the field-visit workflow:

```
Camera → on-device OCR → extraction API → human review → GPS / address → local save → sync
```

The API base URL is not hardcoded. A Settings screen lets the operator paste the
current Cloudflare tunnel URL, test it, and save it without rebuilding the app.

## Build

Requirements: JDK 17, Android SDK 36, and the Gradle wrapper included here.

```bash
cd android
./gradlew :app:assembleDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`.

Install on a connected device:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## Configure the API endpoint

Two ways:

1. **In the app (recommended for the pilot).** Open **Settings → Extraction API**,
   paste the URL printed by `cloudflared tunnel --url http://127.0.0.1:8010`,
   paste the bearer token, tap **Test connection**, then **Save changes**.
2. **Build default.** Pass a Gradle property:

```bash
./gradlew :app:assembleDebug \
  -PANITA_API_URL=https://example.trycloudflare.com
```

The URL must be HTTPS (debug builds also allow `http://localhost`,
`http://127.0.0.1`, and `http://10.0.2.2` for emulator testing). Do not include a
path or query; the interceptor rewrites only scheme, host, and port.

The token is stored in DataStore for the pilot. Before production, move it to
Android Keystore/EncryptedSharedPreferences and replace the static pilot token
with Firebase ID-token verification.

## Optional map key

The embedded map uses Google Maps Compose. Add a key at build time:

```bash
./gradlew :app:assembleDebug -PMAPS_API_KEY=your_google_maps_key
```

Without a key, the review screen shows a coordinates card and an **Open in
Google Maps** button instead of the embedded map. The rest of the app works.

## What is implemented

- **Home:** visit metrics, pending-sync count, recent visits, empty state.
- **Capture:** CameraX preview, card frame, torch, gallery import, ML Kit OCR
  (Latin + Devanagari), processing stages, permission rationale.
- **Review:** editable customer fields, actionable warnings, an automatic
  clean-up list, verification notes printed on the card (for example Aadhaar
  verified), locality, address lookup, on-demand GPS, map preview or coordinates
  fallback, save.
- **Settings:** editable API URL and token, connection test against `/health`,
  save/reset, model and prompt metadata, data-handling notes.
- **Persistence:** Room stores visits locally. WorkManager queues a sync to
  `POST /v1/visits` when a network is available. Editing reuses the same upsert;
  deleting removes the local record and queues `DELETE /v1/visits/{id}`.
- **Edit:** opens a saved visit in the shared contact/office editors. Any field
  or individual channel row can be changed or removed, then saved back to the
  same visit id and re-synced.
- **Visit detail:** read-only record, locality and verification notes, sync
  state, OCR text, map link, edit and delete actions.

## Architecture

```
app/src/main/java/com/anitamedical/fieldvisit/
  MainActivity.kt              navigation host and activity-scoped draft
  AppContainer.kt              manual dependency wiring
  data/                        Retrofit API, dynamic endpoint interceptor,
                               settings DataStore, extraction + visit repositories
  db/                          Room entity, DAO, database, sync states
  ocr/                         ML Kit Latin + Devanagari recognizers
  location/                    FusedLocationProvider + Android Geocoder
  sync/                        WorkManager visit upload
  ui/
    theme/                     Manrope typography, clinical green palette
    components/                brand mark, cards, pills, buttons, fields, steps
    home/ capture/ review/     the visit flow
    settings/                  editable Cloudflare endpoint
    detail/                    saved visit view
```

The network layer uses a fixed placeholder Retrofit base URL. An OkHttp
interceptor rewrites each request to the URL held by `EndpointProvider` and adds
the bearer token. Changing the endpoint does not require rebuilding Retrofit.

## Offline behavior

- OCR, review, GPS, and save work offline.
- If extraction fails or the API is unreachable, the review form opens empty
  with a warning so the rep can enter details manually.
- The visit is saved to Room and queued for sync.
- Pending and failed sync states are visible on the home screen.
- Images remain in the app cache/local path; the current backend sync stores the
  visit JSON, not the image. Image upload is the next backend increment.

## Known limitations / next increments

- Employee identity is a placeholder (`Field team`); no sign-in yet.
- The API token is a pilot bearer token, not Firebase/SSO.
- Embedded map requires a Google Maps key.
- Address lookup uses Android `Geocoder`, which depends on the device/network.
- OCR covers Latin and Devanagari; other Indian scripts need PaddleOCR or a
  cloud vision fallback.
- No manager dashboard in the app; the backend exposes `GET /v1/visits` for a web
  dashboard.
- No image upload, retention, or deletion workflow yet.

## Design

See [`DESIGN.md`](DESIGN.md) for the product brief, personas, screen specs,
tokens, states, accessibility, copy deck, and the PO/designer handoff checklist.

## Troubleshooting

| Symptom | Check |
|---|---|
| “API URL is not configured” | Settings → paste the tunnel URL and save |
| Test connection fails | Is the backend running on `127.0.0.1:8010`? Is the tunnel healthy? Is the token correct? |
| 401 from the API | Token in Settings must match `API_TOKENS` in `backend/.env` |
| Camera screen is blank | Grant camera permission; emulator camera may need configuration |
| OCR returns little text | Retake with less glare, all four card corners visible |
| Map card shows coordinates only | Build with `-PMAPS_API_KEY=...` |
| Sync stays pending | Backend must expose `POST /v1/visits`; check `adb logcat` and WorkManager status |
