# Anita Field Visit — Backend + Android

> **Status (1 November 2026).** The Android app is retired. The backend now contains the
> v1 field-service API for the WhatsApp-led BRD. Design documents:
> [`docs/hld.md`](docs/hld.md), [`docs/lld.md`](docs/lld.md),
> [`docs/brd-traceability.md`](docs/brd-traceability.md). The Android material below is
> kept as a historical reference.

Two projects for the Anita Medical Systems field-visit workflow:

```
Android app (Kotlin/Compose)
  CameraX → ML Kit OCR → review → GPS/geocode → Room → WorkManager
        │ HTTPS (editable Cloudflare URL)
        ▼
Extraction API (FastAPI)
  auth · prompt · JSON schema · validation · rate limit · SQLite visits
        │ OpenAI-compatible /v1
        ▼
Local LLM (Ollama, llama.cpp, vLLM, LM Studio, MLX, or hosted)
```

## Projects

| Path | What it is | Status |
|---|---|---|
| [`backend/`](backend/) | FastAPI extraction and visit-sync service | 20 tests pass; verified with local Ollama `llama3.2:3b` |
| [`android/`](android/) | Native Kotlin/Compose field app | Debug APK 0.6.0 builds (57 MB); 10 unit tests pass; full flow verified on an emulator |
| [`docs/`](docs/) | Feasibility study and architecture report | `anita-android-feasibility.html` |
| `anitamedical_v1.py` | Original Colab/Streamlit prototype | Reference only |

## Verified on the emulator

The Android debug build was exercised against the backend on the host:

- Settings accepted an editable endpoint (`http://10.0.2.2:8010`), the token,
  and the connection test returned the model and prompt metadata.
- A sample visiting card was imported from the gallery. ML Kit OCR returned 87%
  confidence and the API populated name, phone, designation, and address.
- The visit saved to Room and synced to `POST /v1/visits`; Home showed it as
  **Synced**, and the detail screen displayed the card image and record.

Screens inspected at 1080 × 2400: Home, Settings, Capture, Review, and Visit
detail. The design brief and handoff checklist are in
[`android/DESIGN.md`](android/DESIGN.md).

## Backend quick start

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # set LLM_BASE_URL, LLM_MODEL, API_TOKENS
pytest -q
uvicorn app.main:app --host 127.0.0.1 --port 8010
```

Expose it for the phone:

```bash
cloudflared tunnel --url http://127.0.0.1:8010
```

Copy the printed `https://…trycloudflare.com` URL into the Android Settings
screen. For production, use a named tunnel with a stable hostname; see
`backend/README.md`.

## Android quick start

```bash
cd android
./gradlew :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

In the app: **Settings → Extraction API** → paste the tunnel URL and the bearer
token from `backend/.env` → **Test connection** → **Save changes**.

Optional embedded map:

```bash
./gradlew :app:assembleDebug -PMAPS_API_KEY=your_google_maps_key
```

## What works end to end

- CameraX capture and gallery import.
- On-device ML Kit OCR (Latin and Devanagari).
- Extraction API with schema validation, one repair retry, auth, rate limits,
  timeouts, and no OCR text in logs.
- Review form with warnings and automatic clean-up notes, address lookup, and
  on-demand GPS.
- Locality and verification notes extracted separately from the role and address.
- Local Room save; WorkManager sync to `POST /v1/visits`.
- Saved visits can be edited as a whole; individual contacts, offices, phones,
  emails, addresses, services, and other channel rows can be removed.
- Deleting a visit removes it from Room and queues an idempotent
  `DELETE /v1/visits/{id}` for the synced server copy.
- Editable Cloudflare endpoint in Settings, with connection test and reset.
- Visit history and detail view.

## Contract parity

The backend OpenAPI document is the source of truth. The Android wire models
mirror it in `ApiModels.kt`. Run the parity check after any schema change:

```bash
backend/.venv/bin/python scripts/check_contract_parity.py
```

The check compares every field name, JSON shape, and nullability across
`CustomerData`, contacts, offices, visits, and the request/response envelopes.
It also runs as `backend/tests/test_contract_parity.py`, so `pytest` fails if
the two projects drift. See [`docs/api-contract.md`](docs/api-contract.md).

## Key constraints

- The API token is a pilot bearer token. Replace it with Firebase ID-token
  verification before a wider rollout.
- Images stay local; the current sync sends the visit JSON, not the image.
- Embedded maps need a Google Maps key; otherwise the app shows coordinates and
  an “Open in Google Maps” button.
- ML Kit OCR covers Latin and Devanagari. Other Indian scripts need PaddleOCR or
  a cloud vision fallback.
- Start Ollama/llama.cpp/vLLM/MLX, or point `LLM_BASE_URL` at a hosted
  OpenAI-compatible endpoint. The pilot `.env` uses Ollama and
  `llama3.2:3b`.

## Design and product

- [`android/DESIGN.md`](android/DESIGN.md) — personas, principles, tokens, screen
  specs, states, accessibility, copy deck, PO/designer handoff checklist.
- [`docs/anita-android-feasibility.html`](docs/anita-android-feasibility.html) —
  feasibility study, four architecture options, costs, risks, and validation
  plan.

## Next increments

1. Wire the actual local model and run the 300–500 card proof of value.
2. Replace the pilot token with employee identity and Firebase verification.
3. Add image upload, retention, and deletion workflows.
4. Build the manager web dashboard from `GET /v1/visits`.
5. Add the on-device extraction fallback if the proof of value justifies it.
