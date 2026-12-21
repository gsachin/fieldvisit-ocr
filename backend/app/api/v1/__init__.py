from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import require_client
from app.api.v1 import (
    addresses,
    audit,
    auth,
    change_requests,
    centres,
    commercial,
    exports,
    iam,
    identity,
    imports,
    inventory,
    masters,
    notifications,
    reports,
    submissions,
    tickets,
)

# Login and session inspection are reachable without the service key. The app
# cannot hold a fleet-wide secret.
public_router = APIRouter(prefix="/v1")
public_router.include_router(auth.router)

# Everything else accepts a service key or an app user JWT.
client_router = APIRouter(prefix="/v1", dependencies=[Depends(require_client)])
client_router.include_router(identity.router)
client_router.include_router(submissions.router)
client_router.include_router(submissions.attachments_router)
client_router.include_router(addresses.router)
client_router.include_router(centres.router)
client_router.include_router(change_requests.router)
client_router.include_router(masters.router)
client_router.include_router(tickets.router)
client_router.include_router(commercial.router)
client_router.include_router(inventory.router)
client_router.include_router(imports.router)
client_router.include_router(iam.router)
client_router.include_router(reports.router)
client_router.include_router(exports.router)
client_router.include_router(audit.router)
client_router.include_router(notifications.router)
