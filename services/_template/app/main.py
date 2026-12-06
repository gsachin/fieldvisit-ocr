from __future__ import annotations

import hmac
import logging
import time
import uuid
from contextlib import asynccontextmanager
from typing import Any

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import Settings
from app.db import Base, build_engine, build_session_factory
from app.outbox import OutboxEvent, dispatch, enqueue

logger = logging.getLogger(__name__)
PUBLIC_PATHS = {"/health", "/ready"}
SERVICE_ONLY_PATHS = {"/internal/outbox/dispatch"}


class ExampleRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)


class ExampleResponse(BaseModel):
    id: uuid.UUID
    status: str


class Metrics:
    def __init__(self) -> None:
        self.requests = 0
        self.errors = 0

    def observe(self, status_code: int) -> None:
        self.requests += 1
        if status_code >= 500:
            self.errors += 1

    def render(self) -> str:
        return (
            "# HELP template_requests_total Total HTTP requests.\n"
            "# TYPE template_requests_total counter\n"
            f"template_requests_total {self.requests}\n"
            "# HELP template_request_errors_total Total 5xx responses.\n"
            "# TYPE template_request_errors_total counter\n"
            f"template_request_errors_total {self.errors}\n"
        )


def _settings(request: Request) -> Settings:
    return request.app.state.settings


def _bearer_user(request: Request) -> str | None:
    header = request.headers.get("Authorization", "")
    if not header.lower().startswith("bearer "):
        return None
    token = header.split(" ", 1)[1].strip()
    try:
        claims = jwt.decode(
            token,
            _settings(request).jwt_secret,
            algorithms=["HS256"],
            issuer=_settings(request).jwt_issuer,
        )
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid bearer token") from None
    return str(claims.get("sub", "user"))


def require_auth(request: Request) -> str:
    settings = _settings(request)
    supplied = request.headers.get("X-Service-Key", "")
    if supplied and hmac.compare_digest(supplied, settings.service_api_key):
        return "service"
    subject = _bearer_user(request)
    if subject:
        return subject
    raise HTTPException(status_code=401, detail="A service key or bearer token is required")


def require_service(request: Request) -> str:
    settings = _settings(request)
    supplied = request.headers.get("X-Service-Key", "")
    if supplied and hmac.compare_digest(supplied, settings.service_api_key):
        return "service"
    raise HTTPException(status_code=403, detail="This endpoint requires the service credential")


def _get_db(request: Request) -> Session:
    factory = request.app.state.session_factory
    db = factory()
    try:
        yield db
    finally:
        db.close()


def create_app(settings: Settings | None = None, engine=None) -> FastAPI:
    settings = settings or Settings()
    engine = engine or build_engine(settings.database_url)
    session_factory = build_session_factory(engine)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        Base.metadata.create_all(engine)
        yield

    app = FastAPI(title=settings.service_name, version=settings.version, lifespan=lifespan)
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = session_factory
    app.state.metrics = Metrics()
    app.state.published: list[tuple[str, dict[str, Any]]] = []

    @app.middleware("http")
    async def context(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        started = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Service"] = settings.service_name
        app.state.metrics.observe(response.status_code)
        logger.info(
            "request.completed method=%s path=%s status=%s duration_ms=%s request_id=%s",
            request.method,
            request.url.path,
            response.status_code,
            int((time.perf_counter() - started) * 1000),
            request_id,
        )
        return response

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": settings.service_name, "version": settings.version}

    @app.get("/ready")
    async def ready(request: Request) -> dict[str, str]:
        try:
            with request.app.state.session_factory() as db:
                db.execute(text("SELECT 1"))
        except Exception:
            raise HTTPException(status_code=503, detail="database unavailable") from None
        return {"status": "ready"}

    @app.get("/metrics", include_in_schema=False)
    async def metrics() -> Response:
        return Response(app.state.metrics.render(), media_type="text/plain; version=0.0.4")

    @app.post("/v1/example", response_model=ExampleResponse, status_code=status.HTTP_201_CREATED)
    async def create_example(
        payload: ExampleRequest,
        request: Request,
        db: Session = Depends(_get_db),
        _actor: str = Depends(require_auth),
        idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ) -> ExampleResponse:
        existing = None
        if idempotency_key:
            existing = (
                db.query(OutboxEvent)
                .filter(OutboxEvent.payload["idempotency_key"].as_string() == idempotency_key)
                .first()
            )
        if existing is not None:
            return ExampleResponse(id=existing.id, status=existing.status)
        event = enqueue(
            db,
            "example.created",
            {"message": payload.message, "idempotency_key": idempotency_key},
        )
        return ExampleResponse(id=event.id, status=event.status)

    @app.get("/v1/example/{event_id}", response_model=ExampleResponse)
    async def get_example(
        event_id: uuid.UUID,
        db: Session = Depends(_get_db),
        _actor: str = Depends(require_auth),
    ) -> ExampleResponse:
        event = db.get(OutboxEvent, event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="example not found")
        return ExampleResponse(id=event.id, status=event.status)

    @app.post("/internal/outbox/dispatch")
    async def dispatch_outbox(
        request: Request,
        db: Session = Depends(_get_db),
        _actor: str = Depends(require_service),
    ) -> dict[str, int]:
        def publish(event_type: str, payload: dict[str, Any]) -> None:
            request.app.state.published.append((event_type, payload))
            logger.info("outbox.published type=%s", event_type)

        sent = dispatch(db, publish, limit=settings.outbox_batch_size)
        return {"sent": sent}

    def install_openapi() -> None:
        original = app.openapi

        def openapi() -> dict[str, Any]:
            if app.openapi_schema:
                return app.openapi_schema
            schema = original()
            components = schema.setdefault("components", {})
            components["securitySchemes"] = {
                "bearerAuth": {
                    "type": "http",
                    "scheme": "bearer",
                    "bearerFormat": "JWT",
                    "description": "User/service JWT.",
                },
                "serviceKey": {
                    "type": "apiKey",
                    "in": "header",
                    "name": "X-Service-Key",
                    "description": "Service credential; mTLS/workload identity in production.",
                },
            }
            schema["security"] = [{"bearerAuth": []}, {"serviceKey": []}]
            for path, operations in schema.get("paths", {}).items():
                for method, operation in operations.items():
                    if not isinstance(operation, dict):
                        continue
                    if path in PUBLIC_PATHS:
                        operation["security"] = []
                    elif path in SERVICE_ONLY_PATHS:
                        operation["security"] = [{"serviceKey": []}]
            app.openapi_schema = schema
            return schema

        app.openapi = openapi

    install_openapi()
    return app


app = create_app()
