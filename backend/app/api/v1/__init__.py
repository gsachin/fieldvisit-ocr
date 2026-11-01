from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import require_service
from app.api.v1 import (
    addresses,
    auth,
    change_requests,
    centres,
    identity,
    submissions,
)

router = APIRouter(prefix="/v1", dependencies=[Depends(require_service)])
router.include_router(auth.router)
router.include_router(identity.router)
router.include_router(submissions.router)
router.include_router(submissions.attachments_router)
router.include_router(addresses.router)
router.include_router(centres.router)
router.include_router(change_requests.router)
