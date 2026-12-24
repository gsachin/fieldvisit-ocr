from __future__ import annotations

import uuid

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import ClientAuth, require_master_data
from app.api.errors import AppError, conflict
from app.api.uploads import read_upload_limited
from app.api_schemas.imports import ImportBatchListOut, ImportBatchOut
from app.db.session import get_db
from app.services import imports as imports_service

router = APIRouter(prefix="/imports", tags=["imports"])


def _csv_response(
    content: str, filename: str
) -> Response:
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/templates/{dataset}")
def download_import_template(
    dataset: str,
    _auth: ClientAuth = Depends(require_master_data),
):
    content, filename = imports_service.template_csv(dataset)
    return _csv_response(content, filename)


@router.post("/dry-run", response_model=ImportBatchOut)
async def dry_run_import(
    request: Request,
    dataset: str = Form(...),
    mode: str = Form(default="create_only"),
    file: UploadFile = File(...),
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    content = await read_upload_limited(
        file,
        imports_service.IMPORT_MAX_BYTES,
        code="IMPORT_FILE_TOO_LARGE",
        label="Import file",
    )
    return imports_service.dry_run_import(
        db,
        dataset=dataset,
        mode=mode,
        filename=file.filename or "",
        content=content,
        actor=auth.user,
        request_id=getattr(request.state, "request_id", None),
    )


@router.get("", response_model=ImportBatchListOut)
def list_import_batches(
    limit: int = Query(default=20, ge=1, le=100),
    _auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    items, total_count = imports_service.list_batches(db, limit=limit)
    return {"items": items, "total_count": total_count}


@router.get("/{batch_id}", response_model=ImportBatchOut)
def get_import_batch(
    batch_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    batch = imports_service.get_batch(db, batch_id)
    return imports_service.serialize_batch(db, batch)


@router.post("/{batch_id}/confirm", response_model=ImportBatchOut)
def confirm_import(
    batch_id: uuid.UUID,
    request: Request,
    background_tasks: BackgroundTasks,
    auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    batch = imports_service.get_batch(db, batch_id)
    settings = request.app.state.settings
    key = idempotency.idempotency_key(request)
    body = {
        "batch_id": str(batch.id),
        "file_sha256": batch.file_sha256,
        "mode": batch.mode,
        "dataset": batch.dataset,
    }
    replay = idempotency.get_replay(
        db,
        "imports.confirm",
        key,
        body,
        settings.idempotency_ttl_hours,
        request=request,
    )
    if replay is not None:
        current = imports_service.get_batch(db, batch_id)
        return JSONResponse(
            status_code=200,
            content=jsonable_encoder(imports_service.serialize_batch(db, current)),
            headers={"Idempotent-Replay": "true"},
        )
    if batch.error_count > 0:
        raise AppError(
            409,
            "IMPORT_HAS_ERRORS",
            "This import batch has validation errors. Fix the file and upload a "
            "new batch.",
            title="Import has validation errors",
            allowed_actions=["download_errors", "upload_new_batch"],
        )
    if batch.status == "completed":
        raise conflict(
            "IMPORT_ALREADY_APPLIED",
            "This import batch has already been applied.",
            allowed_actions=["view_batch"],
        )
    if batch.status in {"queued", "running"}:
        raise conflict(
            "IMPORT_IN_PROGRESS",
            "This import batch is already being applied.",
            allowed_actions=["view_batch"],
        )
    if batch.status == "cancelled":
        raise conflict(
            "IMPORT_CANCELLED",
            "This import batch was cancelled.",
            allowed_actions=["upload_new_batch"],
        )

    request_id = getattr(request.state, "request_id", None)
    if batch.row_count > imports_service.IMPORT_SYNC_ROW_LIMIT:
        imports_service.queue_batch(db, batch, actor=actor)
        result = imports_service.serialize_batch(db, batch)
        idempotency.save_result(
            db,
            "imports.confirm",
            key,
            body,
            202,
            result,
            settings.idempotency_ttl_hours,
        )
        db.commit()
        background_tasks.add_task(
            imports_service.run_import_apply_in_session,
            request.app.state.session_factory,
            batch.id,
            actor.id,
            request_id,
        )
        return JSONResponse(status_code=202, content=jsonable_encoder(result))

    applied = imports_service.apply_import_batch(
        db, batch, actor=actor, request_id=request_id
    )
    result = imports_service.serialize_batch(db, applied)
    idempotency.save_result(
        db,
        "imports.confirm",
        key,
        body,
        200,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.get("/{batch_id}/errors.csv")
def download_import_errors(
    batch_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    batch = imports_service.get_batch(db, batch_id)
    content = imports_service.errors_csv(db, batch)
    return _csv_response(content, f"import_{batch.id}_errors.csv")


@router.get("/{batch_id}/result.csv")
def download_import_result(
    batch_id: uuid.UUID,
    _auth: ClientAuth = Depends(require_master_data),
    db: Session = Depends(get_db),
):
    batch = imports_service.get_batch(db, batch_id)
    if batch.status != "completed":
        raise conflict(
            "IMPORT_NOT_COMPLETED",
            "The result report is available once the import batch is completed.",
            allowed_actions=["view_batch"],
        )
    content = imports_service.result_csv(db, batch)
    return _csv_response(content, f"import_{batch.id}_result.csv")
