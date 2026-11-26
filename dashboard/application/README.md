# Application layer

Use cases and orchestration live here. Server actions in `app/features` are thin adapters: auth/role check → schema validation → use case → infrastructure → revalidate.

The current actions still call `infrastructure/api` directly; migrating them is a P0-11 follow-up.
