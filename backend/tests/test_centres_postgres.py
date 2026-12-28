"""RM-018 / RM-019 / RM-021: change-request decision locking on PostgreSQL.

SQLite ignores ``FOR UPDATE`` and accepts the former unrestricted lock, so the
main suite could not catch RM-018 (PostgreSQL ``FeatureNotSupported`` for
``FOR UPDATE`` on the nullable side of the ``LEFT OUTER JOIN`` produced by
``CentreChangeRequest.centre`` being ``lazy="joined"``).

The SQL-compile regression test always runs. The PostgreSQL integration tests
run when ``TEST_POSTGRES_DATABASE_URL`` points at a disposable PostgreSQL
database (each test creates and drops its own schema; existing data is not
touched). Without the variable they are skipped with that reason.
"""

from __future__ import annotations

import os
import threading
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.dialects import postgresql
from sqlalchemy.engine import make_url

from app.api.errors import AppError
from app.config import Settings
from app.db.models import (
    Address,
    AuditLog,
    Centre,
    CentreChangeRequest,
    CentreCodeCounter,
    NotificationOutbox,
    Role,
    User,
    UserRole,
)
from app.db.models.enums import ChangeRequestKind, ChangeRequestStatus
from app.main import create_app
from app.services import centres as centre_service
from tests.conftest import ADMIN_PHONE, FIELD_PHONE, SERVICE_KEY, FakeCentreLLM

PG_URL = os.environ.get("TEST_POSTGRES_DATABASE_URL", "").strip()
requires_postgres = pytest.mark.skipif(
    not PG_URL,
    reason=(
        "Set TEST_POSTGRES_DATABASE_URL to a disposable PostgreSQL database "
        "(e.g. postgresql+psycopg://user:pass@localhost:5432/anita_test) to "
        "run the PostgreSQL locking tests (RM-019)."
    ),
)

PROPOSED_NEW_CENTRE = {
    "centre": {
        "centre_name": "Shree Diagnostics",
        "owner_name": "Dr. A. Kulkarni",
        "contact_name": None,
        "phones": ["+919876543210"],
        "services": ["CT scan", "X-ray"],
        "working_hours": "9 AM to 8 PM",
        "centre_code": None,
        "gstin": None,
        "pan": None,
    },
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
    "location": {"latitude": 18.5204, "longitude": 73.8567},
}


def test_locked_change_request_stmt_is_scoped_on_postgresql() -> None:
    """The lock must target only centre_change_requests (RM-018 regression)."""

    stmt = centre_service.locked_change_request_stmt(uuid.uuid4())
    sql = str(stmt.compile(dialect=postgresql.dialect()))
    assert "FOR UPDATE" in sql
    assert "LEFT OUTER JOIN" not in sql.upper()
    assert " JOIN " not in sql.upper()
    assert "centre_change_requests" in sql


@pytest.fixture
def pg_client(tmp_path):
    if not PG_URL:
        pytest.skip("TEST_POSTGRES_DATABASE_URL is not set.")
    parsed = make_url(PG_URL)
    if not parsed.drivername.startswith("postgresql"):
        pytest.fail("TEST_POSTGRES_DATABASE_URL must be a PostgreSQL URL.")
    schema = f"centre_lock_test_{uuid.uuid4().hex[:12]}"
    admin_engine = create_engine(PG_URL, future=True, isolation_level="AUTOCOMMIT")
    with admin_engine.connect() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    engine = create_engine(
        PG_URL,
        future=True,
        connect_args={"options": f"-csearch_path={schema}"},
    )
    settings = Settings(
        database_url=PG_URL,
        auto_create_tables=True,
        service_api_key=SERVICE_KEY,
        require_service_auth=True,
        auto_activate_registration=True,
        warmup_on_start=False,
        data_dir=str(tmp_path),
        attachment_dir=str(tmp_path / "attachments"),
        rate_limit_per_minute=1000,
        verification_max_attempts=5,
        verification_rate_limit_per_ticket=5,
    )
    app = create_app(settings=settings, llm=FakeCentreLLM(), engine=engine)
    try:
        with TestClient(app) as client:
            yield client
    finally:
        engine.dispose()
        with admin_engine.connect() as connection:
            connection.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        admin_engine.dispose()


def _register(client: TestClient, phone: str, name: str, key: str) -> str:
    response = client.post(
        "/v1/users/register",
        json={"phone": phone, "name": name},
        headers={"X-Service-Key": SERVICE_KEY, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    return str(body.get("id") or body.get("user", {}).get("id"))


def _grant(client: TestClient, user_id: str, role_code: str) -> None:
    with client.app.state.session_factory() as db:
        role = db.scalar(select(Role).where(Role.code == role_code))
        assert role is not None
        db.add(UserRole(user_id=uuid.UUID(user_id), role_id=role.id))
        db.commit()


def _pending_request(client: TestClient, requester_id: str) -> str:
    with client.app.state.session_factory() as db:
        request = CentreChangeRequest(
            kind=ChangeRequestKind.CREATE,
            proposed_values=dict(PROPOSED_NEW_CENTRE),
            requester_user_id=uuid.UUID(requester_id),
            status=ChangeRequestStatus.PENDING,
        )
        db.add(request)
        db.commit()
        db.refresh(request)
        return str(request.id)


def _decide(client: TestClient, request_id: str, body: dict, key: str):
    return client.post(
        f"/v1/change-requests/{request_id}/decision",
        json=body,
        headers={"X-Service-Key": SERVICE_KEY, "Idempotency-Key": key},
    )


def _seed_users(client: TestClient) -> tuple[str, str]:
    requester_id = _register(client, FIELD_PHONE, "Rahul Sharma", "pg-reg-field")
    reviewer_id = _register(client, ADMIN_PHONE, "Meera Joshi", "pg-reg-reviewer")
    _grant(client, reviewer_id, "reporting_manager")
    return requester_id, reviewer_id


def _counts(client: TestClient) -> dict[str, int]:
    with client.app.state.session_factory() as db:
        return {
            "centres": len(db.scalars(select(Centre)).all()),
            "addresses": len(db.scalars(select(Address)).all()),
            "centre_created_audits": len(
                db.scalars(
                    select(AuditLog).where(AuditLog.action == "centre.created")
                ).all()
            ),
            "approved_audits": len(
                db.scalars(
                    select(AuditLog).where(
                        AuditLog.action == "change_request.approved"
                    )
                ).all()
            ),
            "approved_notifications": len(
                db.scalars(
                    select(NotificationOutbox).where(
                        NotificationOutbox.template_key
                        == "centre_proposal_approved"
                    )
                ).all()
            ),
        }


@requires_postgres
def test_approve_new_centre_request_on_postgresql_creates_records_once(
    pg_client,
) -> None:
    client = pg_client
    requester_id, reviewer_id = _seed_users(client)
    request_id = _pending_request(client, requester_id)
    body = {
        "decision": "approve",
        "comment": "Verified.",
        "reviewer_phone": ADMIN_PHONE,
    }

    response = _decide(client, request_id, body, key="pg-approve-1")
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["request"]["status"] == "approved"
    centre_id = payload["centre_id"]
    assert centre_id is not None

    assert _counts(client) == {
        "centres": 1,
        "addresses": 1,
        "centre_created_audits": 1,
        "approved_audits": 1,
        "approved_notifications": 1,
    }
    with client.app.state.session_factory() as db:
        centre = db.scalar(select(Centre))
        assert centre is not None
        assert str(centre.id) == centre_id
        assert centre.version == 1
        assert str(centre.approved_by) == reviewer_id
        assert centre.address.verification_status.value == "confirmed"
        request = db.get(CentreChangeRequest, uuid.UUID(request_id))
        assert request is not None
        assert request.status == ChangeRequestStatus.APPROVED
        assert str(request.centre_id) == centre_id
        notification = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "centre_proposal_approved"
            )
        )
        assert notification is not None
        assert notification.payload["request_id"] == request_id
        assert notification.payload["centre_id"] == centre_id

    # Same Idempotency-Key + same body replays the stored response without
    # creating a second centre, audit row or notification.
    replay = _decide(client, request_id, body, key="pg-approve-1")
    assert replay.status_code == 200, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"
    assert replay.json()["centre_id"] == centre_id
    assert _counts(client) == {
        "centres": 1,
        "addresses": 1,
        "centre_created_audits": 1,
        "approved_audits": 1,
        "approved_notifications": 1,
    }

    # A fresh key sees the committed non-pending row and returns 409.
    again = _decide(client, request_id, body, key="pg-approve-2")
    assert again.status_code == 409, again.text
    assert again.json()["code"] == "INVALID_STATE_TRANSITION"

    # A blank return note is rejected before any state change.
    second_id = _pending_request(client, requester_id)
    blank_return = _decide(
        client,
        second_id,
        {"decision": "return", "comment": "  ", "reviewer_phone": ADMIN_PHONE},
        key="pg-return-blank",
    )
    assert blank_return.status_code == 422, blank_return.text
    with client.app.state.session_factory() as db:
        still_pending = db.get(CentreChangeRequest, uuid.UUID(second_id))
        assert still_pending is not None
        assert still_pending.status == ChangeRequestStatus.PENDING


@requires_postgres
def test_return_and_reject_new_centre_requests_on_postgresql(pg_client) -> None:
    client = pg_client
    requester_id, _ = _seed_users(client)

    returned_id = _pending_request(client, requester_id)
    returned = _decide(
        client,
        returned_id,
        {
            "decision": "return",
            "comment": "Fix the district spelling.",
            "reviewer_phone": ADMIN_PHONE,
        },
        key="pg-return-1",
    )
    assert returned.status_code == 200, returned.text
    assert returned.json()["request"]["status"] == "returned"
    assert returned.json()["centre_id"] is None

    rejected_id = _pending_request(client, requester_id)
    rejected = _decide(
        client,
        rejected_id,
        {"decision": "reject", "comment": "Duplicate.", "reviewer_phone": ADMIN_PHONE},
        key="pg-reject-1",
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["request"]["status"] == "rejected"
    assert rejected.json()["centre_id"] is None

    counts = _counts(client)
    assert counts["centres"] == 0
    assert counts["addresses"] == 0
    with client.app.state.session_factory() as db:
        templates = {
            row.template_key
            for row in db.scalars(select(NotificationOutbox)).all()
        }
    assert "centre_proposal_returned" in templates
    assert "centre_proposal_rejected" in templates
    assert "centre_proposal_approved" not in templates


@requires_postgres
def test_concurrent_decisions_on_postgresql_yield_one_success_one_conflict(
    pg_client,
) -> None:
    client = pg_client
    requester_id, reviewer_id = _seed_users(client)
    request_id = _pending_request(client, requester_id)
    factory = client.app.state.session_factory
    mandatory_fields = client.app.state.settings.mandatory_centre_field_set
    barrier = threading.Barrier(2)
    results: list[tuple] = []
    lock = threading.Lock()

    def worker() -> None:
        try:
            with factory() as db:
                request = db.get(CentreChangeRequest, uuid.UUID(request_id))
                reviewer = db.get(User, uuid.UUID(reviewer_id))
                assert request is not None and reviewer is not None
                barrier.wait(timeout=10)
                try:
                    decided, centre_id = centre_service.decide(
                        db,
                        request,
                        decision="approve",
                        comment="Concurrent approval.",
                        reviewer=reviewer,
                        mandatory_fields=mandatory_fields,
                        request_id="pg-concurrent",
                    )
                    outcome = ("ok", str(centre_id), decided.status.value)
                except AppError as exc:
                    db.rollback()
                    outcome = ("error", exc.status_code, exc.code)
        except Exception as exc:  # pragma: no cover - diagnostic only
            outcome = ("exception", type(exc).__name__, str(exc))
        with lock:
            results.append(outcome)

    threads = [threading.Thread(target=worker) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)
    assert not any(thread.is_alive() for thread in threads), "decide deadlocked"

    successes = [row for row in results if row[0] == "ok"]
    conflicts = [
        row
        for row in results
        if row == ("error", 409, "INVALID_STATE_TRANSITION")
    ]
    assert len(successes) == 1, results
    assert len(conflicts) == 1, results
    assert successes[0][2] == "approved"

    assert _counts(client) == {
        "centres": 1,
        "addresses": 1,
        "centre_created_audits": 1,
        "approved_audits": 1,
        "approved_notifications": 1,
    }
    with client.app.state.session_factory() as db:
        centre = db.scalar(select(Centre))
        request = db.get(CentreChangeRequest, uuid.UUID(request_id))
        assert centre is not None and request is not None
        assert request.status == ChangeRequestStatus.APPROVED
        assert request.centre_id == centre.id

def _pending_new_centre(
    client: TestClient,
    requester_id: str,
    *,
    name: str,
    phone: str,
    pin: str,
) -> str:
    proposed = {
        "centre": {
            "centre_name": name,
            "owner_name": "Dr. Test",
            "contact_name": None,
            "phones": [phone],
            "services": ["X-ray"],
            "working_hours": "9 AM to 5 PM",
            "centre_code": None,
            "gstin": None,
            "pan": None,
        },
        "address": {
            "line1": "12 MG Road",
            "line2": None,
            "locality": "Shivajinagar",
            "district": "Pune",
            "state": "Maharashtra",
            "pin": pin,
            "post_office": "Pune City",
            "post_office_name": "Pune City",
        },
        "location": {"latitude": 18.5204, "longitude": 73.8567},
    }
    with client.app.state.session_factory() as db:
        request = CentreChangeRequest(
            kind=ChangeRequestKind.CREATE,
            proposed_values=proposed,
            requester_user_id=uuid.UUID(requester_id),
            status=ChangeRequestStatus.PENDING,
        )
        db.add(request)
        db.commit()
        db.refresh(request)
        return str(request.id)


@requires_postgres
def test_concurrent_new_centre_approvals_generate_unique_codes_on_postgresql(
    pg_client,
) -> None:
    client = pg_client
    requester_id, reviewer_id = _seed_users(client)
    request_ids = [
        _pending_new_centre(
            client,
            requester_id,
            name="T8 Alpha Diagnostics",
            phone="+919700001101",
            pin="411051",
        ),
        _pending_new_centre(
            client,
            requester_id,
            name="T8 Beta Diagnostics",
            phone="+919700001102",
            pin="411052",
        ),
    ]
    factory = client.app.state.session_factory
    mandatory_fields = client.app.state.settings.mandatory_centre_field_set
    barrier = threading.Barrier(2)
    results: list[tuple] = []
    lock = threading.Lock()

    def worker(request_id: str) -> None:
        try:
            with factory() as db:
                request = db.get(CentreChangeRequest, uuid.UUID(request_id))
                reviewer = db.get(User, uuid.UUID(reviewer_id))
                assert request is not None and reviewer is not None
                barrier.wait(timeout=10)
                try:
                    decided, centre_id = centre_service.decide(
                        db,
                        request,
                        decision="approve",
                        comment="Concurrent approval.",
                        reviewer=reviewer,
                        mandatory_fields=mandatory_fields,
                        request_id=f"pg-t8-{request_id[:8]}",
                        duplicate_acknowledged=True,
                    )
                    outcome = ("ok", str(centre_id), decided.status.value)
                except AppError as exc:
                    db.rollback()
                    outcome = ("error", exc.status_code, exc.code)
        except Exception as exc:  # pragma: no cover - diagnostic only
            outcome = ("exception", type(exc).__name__, str(exc))
        with lock:
            results.append(outcome)

    threads = [threading.Thread(target=worker, args=(rid,)) for rid in request_ids]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)
    assert not any(thread.is_alive() for thread in threads), "decide deadlocked"

    successes = [row for row in results if row[0] == "ok"]
    assert len(successes) == 2, results
    assert all(row[2] == "approved" for row in successes)
    with factory() as db:
        codes = sorted(
            code for code in db.scalars(select(Centre.centre_code)).all() if code
        )
        counter = db.scalar(
            select(CentreCodeCounter).where(CentreCodeCounter.state_code == "27")
        )
        assert counter is not None
        assert counter.last_sequence == 2
    assert codes == ["AM-27-000001", "AM-27-000002"]

