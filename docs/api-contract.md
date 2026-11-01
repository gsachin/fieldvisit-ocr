# API Contract

The backend's generated OpenAPI document is the source of truth:

```text
GET http://127.0.0.1:8010/openapi.json
```

The Android client mirrors that contract in
`android/app/src/main/java/com/anitamedical/fieldvisit/data/ApiModels.kt`. The
wire format is snake_case; Kotlin properties are camelCase with explicit
`@SerialName` mappings.

## Envelope

```text
POST /v1/extract
Authorization: Bearer <token>
Content-Type: application/json

{
  "ocr_text": "...",
  "locale": "en-IN",
  "schema_version": "3.1",
  "request_id": "uuid"
}
```

```text
{
  "request_id": "uuid",
  "data": CustomerData,
  "meta": {
    "model": "llama3.2:3b",
    "prompt_version": "extract-v8",
    "latency_ms": 1234,
    "usage": {"prompt_tokens": 100, "completion_tokens": 50}
  }
}
```

## CustomerData

```text
company: string | null
contacts: Contact[]
offices: Office[]
phone_numbers: string[]
mobile_numbers: string[]
fax_numbers: string[]
emails: string[]
addresses: string[]
websites: string[]
supported_services: string[]
locality: string | null
city: string | null
state: string | null
country: string | null
verification: string[]
warnings: string[]
auto_fixes: string[]

# Backward-compatible primaries derived by the backend
name: string | null
designation: string | null
phone_number: string | null
email: string | null
address: string | null
```

`warnings` is reserved for items that need a human decision. `auto_fixes`
holds corrections the backend already applied (for example, moving a mobile
number from `phones` to `mobiles`, removing a malformed email, or separating a
locality from a designation). `verification` holds grounded notes printed on
the card, such as `Aadhaar Card verified`.

## Contact

```text
name: string | null
designation: string | null
phones: string[]
mobiles: string[]
emails: string[]
fax: string[]
websites: string[]
addresses: string[]
supported_services: string[]
```

## Office

```text
label: string | null
phones: string[]
mobiles: string[]
emails: string[]
fax: string[]
websites: string[]
addresses: string[]
supported_services: string[]
```

## Visit sync

```text
POST /v1/visits
```

The visit payload includes the same `CustomerData` fields plus:

```text
id: string
employee_id: string | null
employee_name: string | null
raw_ocr: string | null
ocr_confidence: number | null
mobile_lat / mobile_lon / mobile_accuracy: number | null
address_lat / address_lon: number | null
matched_address: string | null
captured_at / submitted_at: string | null
model_name / prompt_version: string | null
```

Editing a visit uses the same `POST /v1/visits` upsert with the existing `id`.
The app updates Room, sets the record back to `pending`, and re-syncs the full
payload; removed contacts, offices, channels, or services disappear from the
server copy.

Deleting a visit:

```text
DELETE /v1/visits/{id}
```

Returns `204` whether or not the record exists, so the app can retry safely
from WorkManager.

## Contract checks

- Backend: `backend/tests/test_api.py::test_openapi_exposes_nested_contract`
  asserts the generated OpenAPI schema contains the nested models,
  `locality`, `verification`, `auto_fixes`, and `schema_version` default `3.1`.
- Backend: `backend/tests/test_contract_parity.py` runs the parity checker
  against the Android models on every test run.
- Parity checker: `scripts/check_contract_parity.py` compares every OpenAPI
  field name, JSON shape, and nullability with the Kotlin data classes in
  `ApiModels.kt`. Run it directly with:
  `backend/.venv/bin/python scripts/check_contract_parity.py`.
- Android: `ApiContractTest` decodes a backend-shaped nested response, asserts
  the new fields, and encodes a nested visit payload, asserting the wire keys.
  It also asserts the request uses schema version `3.1`.

The parity check is intentionally strict about names and nullability. If a
backend field is added, the Android model must be updated in the same change or
the check fails.
