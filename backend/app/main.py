from __future__ import annotations

import asyncio
import logging
import os
import time
import uuid
from contextlib import asynccontextmanager
from typing import Annotated

import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, status
from fastapi.responses import JSONResponse

from app.api.errors import AppError, problem_response
from app.api.v1 import client_router as v1_client_router
from app.api.v1 import public_router as v1_public_router
from app.auth import require_token
from app.config import Settings
from app.db.session import (
    build_engine,
    build_session_factory,
    create_schema,
    seed_reference_data,
)
from app.integrations.geocoding.factory import build_geocoder
from app.integrations.ocr.factory import build_ocr_provider
from app.integrations.storage.local import LocalStorage
from app.llm import LLMClient, ModelOutputError, UpstreamError, UpstreamTimeout
from app.rate_limit import RateLimiter
from app.schemas import (
    SCHEMA_VERSION,
    ConfigResponse,
    HealthResponse,
    ReadyResponse,
    ExtractMeta,
    ExtractRequest,
    ExtractResponse,
    VisitList,
    VisitPayload,
    VisitStored,
)
from app.storage import VisitStore

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("anita.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings: Settings = app.state.settings
    if app.state.llm is None:
        app.state.llm = LLMClient(settings)
    if app.state.store is None:
        app.state.store = VisitStore(os.path.join(settings.data_dir, "anita.db"))

    owned_engine = app.state.engine is None
    if app.state.engine is None:
        app.state.engine = build_engine(settings)
    if app.state.session_factory is None:
        app.state.session_factory = build_session_factory(app.state.engine)
    if app.state.storage is None:
        app.state.storage = LocalStorage(settings.attachment_dir)
    if app.state.ocr is None:
        app.state.ocr = build_ocr_provider(settings)
    if app.state.geocoder is None:
        app.state.geocoder = build_geocoder(settings)

    if settings.auto_create_tables:
        create_schema(app.state.engine)
    with app.state.session_factory() as session:
        seed_reference_data(session)

    app.state.semaphore = asyncio.Semaphore(settings.max_concurrent)
    app.state.rate_limiter = RateLimiter(settings.rate_limit_per_minute)
    app.state.login_limiter = RateLimiter(settings.login_rate_limit_per_minute)
    logger.info(
        "starting %s model=%s upstream=%s db=%s",
        settings.app_name,
        settings.llm_model,
        settings.llm_base_url,
        settings.database_url.split("@")[-1],
    )
    if settings.warmup_on_start:
        async def warmup_model() -> None:
            warmed = await app.state.llm.warmup()
            logger.info("model warmup %s", "complete" if warmed else "failed")

        app.state.warmup_task = asyncio.create_task(warmup_model())
    try:
        yield
    finally:
        warmup_task = getattr(app.state, "warmup_task", None)
        if warmup_task is not None:
            warmup_task.cancel()
        await app.state.llm.aclose()
        app.state.store.close()
        if owned_engine:
            app.state.engine.dispose()


def create_app(
    settings: Settings | None = None,
    llm: LLMClient | None = None,
    store: VisitStore | None = None,
    engine=None,
    session_factory=None,
) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.version,
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.llm = llm
    app.state.store = store
    app.state.engine = engine
    app.state.session_factory = session_factory
    app.state.storage = None
    app.state.ocr = None
    app.state.geocoder = None

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id
        started = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "%s %s -> %s %sms request_id=%s",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
            request_id,
        )
        return response

    @app.exception_handler(UpstreamTimeout)
    async def timeout_handler(request: Request, exc: UpstreamTimeout):
        return JSONResponse(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            content={
                "detail": "The model server timed out.",
                "request_id": getattr(request.state, "request_id", None),
            },
        )

    @app.exception_handler(UpstreamError)
    async def upstream_handler(request: Request, exc: UpstreamError):
        return JSONResponse(
            status_code=status.HTTP_502_BAD_GATEWAY,
            content={
                "detail": str(exc),
                "request_id": getattr(request.state, "request_id", None),
            },
        )

    @app.exception_handler(ModelOutputError)
    async def output_handler(request: Request, exc: ModelOutputError):
        return JSONResponse(
            status_code=status.HTTP_502_BAD_GATEWAY,
            content={
                "detail": str(exc),
                "request_id": getattr(request.state, "request_id", None),
            },
        )

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError):
        return problem_response(request, exc)

    @app.get("/health", response_model=HealthResponse)
    async def health(request: Request):
        settings: Settings = request.app.state.settings
        return HealthResponse(
            status="ok",
            service=settings.app_name,
            version=settings.version,
            model=settings.llm_model,
            prompt_version=settings.prompt_version,
            structured_mode=settings.structured_mode,
        )

    @app.get("/ready", response_model=ReadyResponse)
    async def ready(request: Request):
        settings: Settings = request.app.state.settings
        ok, detail = await request.app.state.llm.health()
        if not ok:
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content={
                    "status": "not_ready",
                    "model": settings.llm_model,
                    "upstream": detail,
                },
            )
        return ReadyResponse(
            status="ready",
            model=settings.llm_model,
            upstream=detail,
        )

    @app.get("/v1/config", response_model=ConfigResponse)
    async def config(
        request: Request,
        _: Annotated[str, Depends(require_token)],
    ):
        settings: Settings = request.app.state.settings
        return ConfigResponse(
            schema_version=SCHEMA_VERSION,
            max_input_chars=settings.max_input_chars,
            model=settings.llm_model,
            prompt_version=settings.prompt_version,
            structured_mode=settings.structured_mode,
        )

    @app.post("/v1/extract", response_model=ExtractResponse)
    async def extract(
        payload: ExtractRequest,
        request: Request,
        token_key: Annotated[str, Depends(require_token)],
    ):
        settings: Settings = request.app.state.settings
        if len(payload.ocr_text) > settings.max_input_chars:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"OCR text exceeds {settings.max_input_chars} characters.",
            )

        await request.app.state.rate_limiter.check(token_key)
        started = time.perf_counter()
        async with request.app.state.semaphore:
            data, usage = await request.app.state.llm.extract(
                payload.ocr_text, payload.locale
            )
        elapsed_ms = int((time.perf_counter() - started) * 1000)

        return ExtractResponse(
            request_id=request.state.request_id,
            data=data,
            meta=ExtractMeta(
                model=settings.llm_model,
                prompt_version=settings.prompt_version,
                latency_ms=elapsed_ms,
                usage=usage,
            ),
        )

    @app.post("/v1/visits", response_model=VisitStored)
    async def upsert_visit(
        visit: VisitPayload,
        request: Request,
        _: Annotated[str, Depends(require_token)],
    ):
        stored = request.app.state.store.upsert(visit.model_dump(mode="json"))
        return VisitStored(**stored)

    @app.get("/v1/visits", response_model=VisitList)
    async def list_visits(
        request: Request,
        _: Annotated[str, Depends(require_token)],
        limit: int = Query(default=50, ge=1, le=200),
    ):
        items = request.app.state.store.list(limit=limit)
        return VisitList(items=items, count=len(items))

    @app.delete("/v1/visits/{visit_id}", status_code=status.HTTP_204_NO_CONTENT)
    async def delete_visit(
        visit_id: str,
        request: Request,
        _: Annotated[str, Depends(require_token)],
    ):
        request.app.state.store.delete(visit_id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    app.include_router(v1_public_router)
    app.include_router(v1_client_router)

    return app


app = create_app()


if __name__ == "__main__":
    settings = Settings()
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.environment == "development",
    )
