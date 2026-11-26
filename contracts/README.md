# Contracts

The backend OpenAPI document is the producer contract. Consumers are checked against it in CI.

| Artifact | Purpose |
|---|---|
| `docs/openapi.json` | Committed OpenAPI snapshot (46 paths, 56 operations, 81 schemas) |
| `scripts/check_openapi_contract.py` | Fails on breaking changes; `--strict` fails if the snapshot is stale; `--update` rewrites it |
| `scripts/check_contract_parity.py` | Android `ApiModels.kt` fields, shapes and nullability match the OpenAPI schemas |
| `scripts/check_consumer_contracts.py` | Dashboard manifest fields exist in the OpenAPI responses |
| `contracts/consumers/*.json` | Minimum fields each consumer renders |

## Run

```bash
backend/.venv/bin/python scripts/check_openapi_contract.py --strict
backend/.venv/bin/python scripts/check_consumer_contracts.py
backend/.venv/bin/python scripts/check_contract_parity.py
```

## Change rules

1. Additive changes are allowed, but the snapshot must be updated with `--update` and reviewed in the PR.
2. A breaking change requires a versioned endpoint (`/v2`) or a compatible migration; do not update the snapshot to hide it.
3. A consumer manifest is a minimum contract, not a schema copy. Add a field only when the client renders it.
4. Do not put customer data, tokens or verification codes in a fixture or manifest.
