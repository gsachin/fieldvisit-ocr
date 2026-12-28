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
from fastapi.exceptions import RequestValidationError, ResponseValidationError
from fastapi.responses import JSONResponse, PlainTextResponse
from opentelemetry.propagate import extract as extract_trace_context
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.errors import AppError, problem_response
from app.api.idempotency import abandon_claim_for_request
from app.api.v1 import client_router as v1_client_router
from app.api.v1 import public_router as v1_public_router
from app.auth import require_token
from app.config import Settings, is_production_environment
from app.security.secrets import probe_managed_secrets
from app.db.session import (
    build_engine,
    build_session_factory,
    create_schema,
    seed_reference_data,
)
from app.integrations.geocoding.factory import build_geocoder
from app.integrations.ocr.factory import build_ocr_provider
from app.integrations.storage import build_storage
from app.llm import LLMClient, ModelOutputError, UpstreamError, UpstreamTimeout
from app.observability import (
    Metrics,
    configure_logging,
    trace_id_from_header,
    valid_request_id,
)
from app.rate_limit import RateLimiter, SyncRateLimiter
from app.security.evidence import build_evidence_pipeline
from app.security.user_oidc import build_user_oidc_verifier
from app.security.workload import build_workload_identity
from app.services import notifications as notification_service
from app.telemetry import configure_telemetry, shutdown_telemetry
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

configure_logging(
    level=os.getenv("LOG_LEVEL", "INFO"),
    json_logs=os.getenv("LOG_FORMAT", "text").lower() == "json",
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
        app.state.storage = build_storage(settings)
    if app.state.ocr is None:
        app.state.ocr = build_ocr_provider(settings)
    if app.state.geocoder is None:
        app.state.geocoder = build_geocoder(settings)

    if settings.auto_create_tables:
        create_schema(app.state.engine)
    with app.state.session_factory() as session:
        seed_reference_data(session)

    if settings.secrets_provider == "managed":
        # Fail fast on an unreachable/misconfigured secret bundle instead of
        # discovering it at the first customer verification (cleanup ex-#27).
        try:
            probe_managed_secrets(settings)
        except Exception:
            logger.exception("Managed secret probe failed; refusing to start")
            raise

    app.state.semaphore = asyncio.Semaphore(settings.max_concurrent)
    app.state.rate_limiter = RateLimiter(settings.rate_limit_per_minute)
    app.state.login_limiter = RateLimiter(settings.login_rate_limit_per_minute)
    app.state.verification_ticket_limiter = SyncRateLimiter(
        settings.verification_rate_limit_per_ticket,
        settings.verification_rate_limit_window_minutes * 60,
    )
    app.state.verification_ip_limiter = SyncRateLimiter(
        settings.verification_ip_limit_per_hour,
        3600,
    )
    app.state.verification_actor_limiter = SyncRateLimiter(
        settings.verification_actor_limit_per_hour,
        3600,
    )
    app.state.contact_verification_limiter = SyncRateLimiter(
        settings.contact_verification_rate_limit_per_centre,
        settings.contact_verification_rate_limit_window_minutes * 60,
    )
    configure_telemetry(app, settings)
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
        shutdown_telemetry(getattr(app.state, "tracer_provider", None))
        await app.state.llm.aclose()
        app.state.store.close()
        if owned_engine:
            app.state.engine.dispose()


OPENAPI_PUBLIC_PATHS = {"/health", "/ready", "/v1/auth/login"}
OPENAPI_BEARER_ONLY_PATHS = {
    "/v1/auth/me",
    "/v1/config",
    "/v1/extract",
    "/v1/visits",
    "/v1/visits/{visit_id}",
}
OPENAPI_HTTP_METHODS = {"get", "post", "put", "patch", "delete", "options", "head", "trace"}


def _install_openapi_security(app: FastAPI) -> None:
    """Document the current auth model in the generated OpenAPI snapshot.

    Client routes accept a user JWT or the dashboard service key. Login and
    liveness are public; the legacy extraction/visit endpoints accept only the
    bearer token. The gateway/OIDC scopes are defined in ADR-015 and replace the
    service-key scheme when the gateway lands.
    """

    original_openapi = app.openapi

    def openapi() -> dict:
        if app.openapi_schema:
            return app.openapi_schema
        schema = original_openapi()
        components = schema.setdefault("components", {})
        components["securitySchemes"] = {
            "bearerAuth": {
                "type": "http",
                "scheme": "bearer",
                "bearerFormat": "JWT",
                "description": (
                    "User session JWT issued by /v1/auth/login, or the legacy "
                    "pilot token for /v1/extract and /v1/visits."
                ),
            },
            "serviceKey": {
                "type": "apiKey",
                "in": "header",
                "name": "X-Service-Key",
                "description": (
                    "Dashboard BFF service credential. Local/pilot only; "
                    "ADR-004 requires workload identity in production."
                ),
            },
        }
        schema["security"] = [{"bearerAuth": []}, {"serviceKey": []}]
        schema["x-anita-security-notes"] = {
            "model": "role-based access; roles are resolved from the user record",
            "roles": [
                "field_visitor",
                "reporting_manager",
                "master_data_admin",
                "inventory_user",
                "website_admin",
                "system_admin",
                "accounts",
            ],
            "target": (
                "OIDC authorization code + PKCE for dashboard, JWT bearer for "
                "Android, OAuth2 client credentials/mTLS for services; scopes "
                "are defined in ADR-015."
            ),
        }
        for path, operations in schema.get("paths", {}).items():
            if not isinstance(operations, dict):
                continue
            for method, operation in operations.items():
                if method.lower() not in OPENAPI_HTTP_METHODS or not isinstance(operation, dict):
                    continue
                if path in OPENAPI_PUBLIC_PATHS:
                    operation["security"] = []
                elif path in OPENAPI_BEARER_ONLY_PATHS:
                    operation["security"] = [{"bearerAuth": []}]
        app.openapi_schema = schema
        return schema

    app.openapi = openapi


def create_app(
    settings: Settings | None = None,
    llm: LLMClient | None = None,
    store: VisitStore | None = None,
    engine=None,
    session_factory=None,
) -> FastAPI:
    settings = settings or Settings()
    # Defect #23 (GW-02): API docs and the OpenAPI document are not public in
    # production; they remain available in development/test for tooling.
    _is_production = is_production_environment(settings.environment)
    app = FastAPI(
        title=settings.app_name,
        version=settings.version,
        lifespan=lifespan,
        docs_url=None if _is_production else "/docs",
        redoc_url=None if _is_production else "/redoc",
        openapi_url=None if _is_production else "/openapi.json",
    )
    app.state.settings = settings
    app.state.llm = llm
    app.state.store = store
    app.state.engine = engine
    app.state.session_factory = session_factory
    app.state.storage = None
    app.state.ocr = None
    app.state.geocoder = None
    app.state.metrics = Metrics()
    app.state.evidence_pipeline = build_evidence_pipeline(settings)
    app.state.workload_identity = build_workload_identity(settings)
    app.state.user_oidc = build_user_oidc_verifier(settings)

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = valid_request_id(request.headers.get("X-Request-ID")) or str(uuid.uuid4())
        trace_id = trace_id_from_header(request.headers.get("traceparent"))
        request.state.request_id = request_id
        request.state.trace_id = trace_id
        if not settings.legacy_routes_enabled and (
            request.url.path == "/v1/config"
            or request.url.path == "/v1/extract"
            or request.url.path.startswith("/v1/visits")
        ):
            return problem_response(
                request,
                AppError(404, "NOT_FOUND", "Not found.", title="Not found"),
            )
        started = time.perf_counter()
        status_code = 500
        is_metrics = request.url.path == "/metrics"
        if not is_metrics:
            request.app.state.metrics.increment_inflight()
        try:
            tracer = None if is_metrics else getattr(request.app.state, "tracer", None)
            if tracer is None:
                response = await call_next(request)
            else:
                with tracer.start_as_current_span(
                    "http.request",
                    context=extract_trace_context(request.headers),
                ) as span:
                    span.set_attribute("http.request.method", request.method)
                    span.set_attribute("url.path", request.url.path)
                    response = await call_next(request)
                    route = request.scope.get("route")
                    route_path = getattr(route, "path", None)
                    if route_path:
                        span.set_attribute("http.route", route_path)
                    span.set_attribute("http.response.status_code", response.status_code)
            status_code = response.status_code
            response.headers["X-Request-ID"] = request_id
            if trace_id:
                response.headers["X-Trace-ID"] = trace_id
            return response
        finally:
            elapsed_seconds = time.perf_counter() - started
            elapsed_ms = int(elapsed_seconds * 1000)
            route = request.scope.get("route")
            path = getattr(route, "path", None)
            if not path:
                path = "unmatched" if status_code == 404 else request.url.path
            if not is_metrics:
                request.app.state.metrics.observe(
                    method=request.method,
                    path=path,
                    status_code=status_code,
                    duration_seconds=elapsed_seconds,
                    sli_path=request.url.path,
                )
            logger.info(
                "request.completed method=%s path=%s status=%s duration_ms=%s request_id=%s trace_id=%s",
                request.method,
                path,
                status_code,
                elapsed_ms,
                request_id,
                trace_id,
                extra={
                    "event": "request.completed",
                    "request_id": request_id,
                    "trace_id": trace_id,
                    "method": request.method,
                    "path": path,
                    "status": status_code,
                    "duration_ms": elapsed_ms,
                },
            )

    @app.exception_handler(UpstreamTimeout)
    async def timeout_handler(request: Request, exc: UpstreamTimeout):
        abandon_claim_for_request(request)
        return problem_response(
            request,
            AppError(
                504,
                "MODEL_TIMEOUT",
                "The model server timed out.",
                title="Model timeout",
                allowed_actions=["retry"],
            ),
        )

    @app.exception_handler(UpstreamError)
    async def upstream_handler(request: Request, exc: UpstreamError):
        abandon_claim_for_request(request)
        return problem_response(
            request,
            AppError(
                502,
                "MODEL_UNAVAILABLE",
                str(exc),
                title="Model unavailable",
                allowed_actions=["retry"],
            ),
        )

    @app.exception_handler(ModelOutputError)
    async def output_handler(request: Request, exc: ModelOutputError):
        abandon_claim_for_request(request)
        return problem_response(
            request,
            AppError(
                502,
                "MODEL_OUTPUT_INVALID",
                str(exc),
                title="Model output invalid",
                allowed_actions=["retry", "enter_details_manually"],
            ),
        )

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError):
        abandon_claim_for_request(request)
        return problem_response(request, exc)

    @app.exception_handler(ResponseValidationError)
    async def response_validation_handler(request: Request, exc: ResponseValidationError):
        # Server bug (response shape), never a client 422: log with traceback
        # server-side, return the standard problem contract without details.
        logger.exception(
            "Response validation failed for %s %s", request.method, request.url.path
        )
        abandon_claim_for_request(request)
        return problem_response(
            request,
            AppError(
                500,
                "INTERNAL_ERROR",
                "The server produced an invalid response.",
                title="Internal server error",
            ),
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        logger.exception(
            "Unhandled exception for %s %s", request.method, request.url.path
        )
        abandon_claim_for_request(request)
        return problem_response(
            request,
            AppError(
                500,
                "INTERNAL_ERROR",
                "An internal error occurred.",
                title="Internal server error",
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def request_validation_handler(
        request: Request, exc: RequestValidationError
    ):
        fields = []
        for error in exc.errors():
            location = [
                str(part)
                for part in error.get("loc", [])
                if part not in {"body", "query", "path", "header", "cookie"}
            ]
            fields.append(
                {
                    "field": ".".join(location) or "request",
                    "message": str(error.get("msg", "Invalid value.")),
                }
            )
        return problem_response(
            request,
            AppError(
                422,
                "VALIDATION_FAILED",
                "One or more fields are invalid.",
                title="Validation failed",
                fields=fields,
                allowed_actions=["correct_fields"],
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        request: Request, exc: StarletteHTTPException
    ):
        titles = {
            400: "Bad request",
            401: "Unauthorized",
            403: "Forbidden",
            404: "Not found",
            405: "Method not allowed",
            409: "Conflict",
            413: "Payload too large",
            429: "Too many requests",
        }
        codes = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            405: "METHOD_NOT_ALLOWED",
            409: "CONFLICT",
            413: "PAYLOAD_TOO_LARGE",
            429: "RATE_LIMITED",
        }
        detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
        abandon_claim_for_request(request)
        return problem_response(
            request,
            AppError(
                exc.status_code,
                codes.get(exc.status_code, f"HTTP_{exc.status_code}"),
                detail,
                title=titles.get(exc.status_code, "Request failed"),
                headers=dict(exc.headers or {}),
            ),
        )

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

    @app.get("/metrics", include_in_schema=False)
    async def metrics(request: Request):
        try:
            with request.app.state.session_factory() as db:
                age = notification_service.outbox_age_seconds(db)
            request.app.state.metrics.set_sli_freshness("NTF", "outbox_age", age)
        except Exception:
            logger.debug("notification freshness unavailable", exc_info=True)
        return PlainTextResponse(
            request.app.state.metrics.render(),
            media_type="text/plain; version=0.0.4",
        )

    # Cleanup (ex-#37): do not even mount the legacy pilot surface when
    # disabled - the request middleware 404 is only the second layer.
    if settings.legacy_routes_enabled:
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
    _install_openapi_security(app)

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
