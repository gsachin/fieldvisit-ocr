from __future__ import annotations

from typing import Any, Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.pool import StaticPool

from app.config import Settings
from app.db.models import Role, User, UserRole
from app.main import create_app
from app.services import auth as auth_service

SERVICE_KEY = "test-service-key"
FIELD_PHONE = "+919876543210"
ADMIN_PHONE = "+919812345678"
MOBILE_PHONE = "+919700000001"

OCR_TEXT = """SHREE DIAGNOSTICS
Dr. A. Kulkarni
+91 98765 43210
12 MG Road, Shivajinagar, Pune, Maharashtra 411001
Services: CT scan, X-ray
9 AM to 8 PM
"""

CENTRE_PAYLOAD: dict[str, Any] = {
    "centre_name": "Shree Diagnostics",
    "owner_name": "Dr. A. Kulkarni",
    "contact_name": None,
    "phones": ["+91 98765 43210"],
    "services": ["CT scan", "X-ray"],
    "working_hours": "9 AM to 8 PM",
    "centre_code": None,
    "address": {
        "line1": "12 MG Road",
        "line2": None,
        "locality": "Shivajinagar",
        "district": "Pune",
        "state": "Maharashtra",
        "pin": "411001",
        "post_office": "Pune City",
        "post_office_name": "Pune City",
    },
    "visit_date": "2026-11-01",
    "warnings": [],
}


NAMEPLATE_TEXT = """ANITA MEDICAL SYSTEMS PVT LTD
Model: ANITA-CT-64
Serial No: AMS-2024-778812
Contrast injector
"""

NAMEPLATE_PAYLOAD: dict[str, Any] = {
    "make": "ANITA",
    "model": "ANITA-CT-64",
    "serial_number": "AMS-2024-778812",
    "equipment_type": "Contrast injector",
    "warnings": [],
}


class FakeCentreLLM:
    def __init__(
        self,
        payload: dict[str, Any] | None = None,
        nameplate_payload: dict[str, Any] | None = None,
    ) -> None:
        self.payload = payload or CENTRE_PAYLOAD
        self.nameplate_payload = nameplate_payload or NAMEPLATE_PAYLOAD

    async def complete_json(self, messages, schema=None, schema_name="extraction"):
        payload = (
            self.nameplate_payload
            if schema_name == "nameplate_extraction"
            else self.payload
        )
        return dict(payload), {"prompt_tokens": 100, "completion_tokens": 50}

    async def health(self):
        return True, "ok"

    async def warmup(self):
        return True

    async def aclose(self):
        return None


@pytest.fixture
def engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    yield engine
    engine.dispose()


@pytest.fixture
def settings(tmp_path):
    return Settings(
        database_url="sqlite://",
        auto_create_tables=True,
        service_api_key=SERVICE_KEY,
        require_service_auth=True,
        auto_activate_registration=True,
        warmup_on_start=False,
        data_dir=str(tmp_path),
        attachment_dir=str(tmp_path / "attachments"),
        rate_limit_per_minute=1000,
        # Keep tests hermetic. Settings otherwise reads a developer's .env,
        # which can set a different attempt/rate-limit policy than the tests assert.
        verification_max_attempts=5,
        verification_rate_limit_per_ticket=5,
    )


@pytest.fixture
def client(engine, settings):
    app = create_app(settings=settings, llm=FakeCentreLLM(), engine=engine)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def headers() -> dict[str, str]:
    # Service-key transport with an explicit acting user (the dashboard BFF
    # pattern). Tests that act as another user override X-Actor-Phone.
    return {"X-Service-Key": SERVICE_KEY, "X-Actor-Phone": ADMIN_PHONE}


@pytest.fixture
def register_user(client, headers) -> Callable[..., dict[str, Any]]:
    def _register(
        phone: str = FIELD_PHONE,
        name: str = "Rahul Sharma",
        key: str = "reg-1",
    ) -> dict[str, Any]:
        response = client.post(
            "/v1/users/register",
            json={"phone": phone, "name": name},
            headers={**headers, "Idempotency-Key": key},
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _register


@pytest.fixture
def grant_role(client) -> Callable[[str, str], None]:
    def _grant(phone: str, role_code: str) -> None:
        factory = client.app.state.session_factory
        with factory() as db:
            user = db.scalar(select(User).where(User.phone == phone))
            role = db.scalar(select(Role).where(Role.code == role_code))
            assert user is not None and role is not None
            db.add(UserRole(user_id=user.id, role_id=role.id))
            db.commit()

    return _grant


@pytest.fixture
def make_submission(client, headers) -> Callable[..., dict[str, Any]]:
    def _make(
        *,
        phone: str = FIELD_PHONE,
        message_id: str = "wamid-1",
        key: str = "sub-1",
        ocr_text: str | None = OCR_TEXT,
        include_location: bool = True,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "message_id": message_id,
            "sender_phone": phone,
            "kind": "centre",
            "ocr_text": ocr_text,
        }
        if include_location:
            body["location"] = {
                "latitude": 18.5204,
                "longitude": 73.8567,
                "accuracy": 12.5,
                "shared_at": "2026-11-01T09:15:00Z",
            }
        response = client.post(
            "/v1/submissions",
            json=body,
            headers={**headers, "X-Actor-Phone": phone, "Idempotency-Key": key},
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _make


@pytest.fixture
def extract_submission(client, headers) -> Callable[..., dict[str, Any]]:
    def _extract(
        submission_id: str,
        *,
        phone: str = FIELD_PHONE,
        key: str = "extract-1",
    ) -> dict[str, Any]:
        response = client.post(
            f"/v1/submissions/{submission_id}/extract",
            json={"document_type": "centre_card", "locale": "en-IN"},
            headers={
                **headers,
                "X-Actor-Phone": phone,
                "Idempotency-Key": key,
            },
        )
        assert response.status_code == 200, response.text
        return response.json()

    return _extract


@pytest.fixture
def make_proposal(client, headers) -> Callable[..., dict[str, Any]]:
    def _propose(
        submission_id: str,
        *,
        phone: str = FIELD_PHONE,
        key: str = "proposal-1",
        centre: dict[str, Any] | None = None,
        address: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        centre_body = centre or {
            "centre_name": "Shree Diagnostics",
            "owner_name": "Dr. A. Kulkarni",
            "contact_name": None,
            "phones": ["+919876543210"],
            "services": ["CT scan", "X-ray"],
            "working_hours": "9 AM to 8 PM",
            "centre_code": None,
        }
        address_body = address or {
            "line1": "12 MG Road",
            "line2": None,
            "locality": "Shivajinagar",
            "district": "Pune",
            "state": "Maharashtra",
            "pin": "411001",
            "post_office": "Pune City",
            "post_office_name": "Pune City",
        }
        response = client.post(
            "/v1/centres/proposals",
            json={
                "submission_id": submission_id,
                "requested_by_phone": phone,
                "centre": centre_body,
                "address": address_body,
                "location": {"latitude": 18.5204, "longitude": 73.8567},
            },
            headers={**headers, "X-Actor-Phone": phone, "Idempotency-Key": key},
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _propose


@pytest.fixture
def decide_request(client, headers) -> Callable[..., dict[str, Any]]:
    def _decide(
        request_id: str,
        *,
        reviewer_phone: str = ADMIN_PHONE,
        decision: str = "approve",
        comment: str | None = "Verified against the signboard photo.",
        key: str = "decision-1",
    ) -> dict[str, Any]:
        response = client.post(
            f"/v1/change-requests/{request_id}/decision",
            json={
                "decision": decision,
                "comment": comment,
                "reviewer_phone": reviewer_phone,
            },
            headers={
                **headers,
                "X-Actor-Phone": reviewer_phone,
                "Idempotency-Key": key,
            },
        )
        assert response.status_code == 200, response.text
        return response.json()

    return _decide


DASHBOARD_PASSWORD = "correct-horse-battery"


@pytest.fixture
def dashboard_user(client, register_user):
    user = register_user(phone=FIELD_PHONE, name="Meera Joshi", key="reg-dashboard")
    factory = client.app.state.session_factory
    with factory() as db:
        db_user = db.scalar(select(User).where(User.phone == FIELD_PHONE))
        assert db_user is not None
        auth_service.set_password(db, db_user, DASHBOARD_PASSWORD)
        auth_service.ensure_role(db, db_user, "master_data_admin")
    return user


@pytest.fixture
def login(client, headers):
    def _login(
        phone: str = FIELD_PHONE,
        password: str = DASHBOARD_PASSWORD,
    ):
        return client.post(
            "/v1/auth/login",
            json={"phone": phone, "password": password},
            headers=headers,
        )

    return _login


@pytest.fixture
def mobile_user(client, register_user):
    user = register_user(phone=MOBILE_PHONE, name="Field User", key="reg-mobile")
    factory = client.app.state.session_factory
    with factory() as db:
        db_user = db.scalar(select(User).where(User.phone == MOBILE_PHONE))
        assert db_user is not None
        auth_service.set_password(db, db_user, DASHBOARD_PASSWORD)
    return user


@pytest.fixture
def mobile_token(client, mobile_user):
    response = client.post(
        "/v1/auth/login",
        json={"phone": MOBILE_PHONE, "password": DASHBOARD_PASSWORD},
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


@pytest.fixture
def mobile_headers(mobile_token):
    return {"Authorization": f"Bearer {mobile_token}"}


@pytest.fixture
def approved_centre(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
    decide_request,
) -> dict[str, Any]:
    register_user(phone=FIELD_PHONE, name="Rahul Sharma", key="reg-field")
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="reg-admin")
    # The shared service-key test actor exercises the admin/BFF paths across
    # every module; system_admin carries the ticket-approval/admin overrides
    # without also adding a reporting-manager role to inbox assertions.
    for role_code in ("master_data_admin", "system_admin"):
        grant_role(ADMIN_PHONE, role_code)

    submission = make_submission()
    extract_submission(submission["id"])
    proposal = make_proposal(submission["id"])
    result = decide_request(proposal["id"])
    centre_id = result["centre_id"]

    response = client.get(
        f"/v1/centres/{centre_id}",
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 200, response.text
    return response.json()
