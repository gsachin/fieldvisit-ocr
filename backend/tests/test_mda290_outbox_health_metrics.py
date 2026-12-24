"""MDA-290: system-admin outbox-wide delivery health metrics.

Conservative metric definitions, grounded in existing outbox data and the
committed NTF freshness objective:

* counts of all outbox rows by status (pending/sent/failed) and total;
* oldest pending row timestamp and age in seconds (null when none pending);
* breach when oldest pending age exceeds the 60s NTF freshness SLO.

The summary is outbox-wide (independent of table filters) and exposes no
recipient phone, payload or code ciphertext. Approval ageing and broader
integration health are intentionally not inferred here.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from app.db.models import NotificationOutbox
from app.db.models.enums import NotificationStatus
from app.services import notifications as notifications_service
from tests.test_mw13_security import _register_and_login

SYS_PHONE = "+919700000601"
INV_PHONE = "+919700000602"
OTHER_PHONE = "+919700000603"


def _login(client, register_user, phone: str, role: str, key: str):
    headers, _ = _register_and_login(
        client,
        register_user,
        phone,
        name=f"MDA290 {role}",
        roles=(role,),
        key=key,
    )
    return headers


def _insert_outbox(
    client,
    *,
    status: NotificationStatus,
    created_at: datetime,
    phone: str,
) -> str:
    factory = client.app.state.session_factory
    with factory() as db:
        row = NotificationOutbox(
            phone=phone,
            recipient_phone=phone,
            template_key="material_pending_approval",
            event="material_pending_approval",
            payload={
                "transaction_id": str(uuid.uuid4()),
                "material_code": "MDA290-SECRET",
            },
            status=status,
            attempts=2 if status == NotificationStatus.FAILED else 1,
            last_error_code=(
                "PROVIDER_ERROR"
                if status == NotificationStatus.FAILED
                else None
            ),
            dedupe_key=f"mda290-{uuid.uuid4()}",
            created_at=created_at,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return str(row.id)


def test_outbox_summary_counts_oldest_age_unfiltered_and_role_gate(
    client, register_user
) -> None:
    sys_headers = _login(
        client, register_user, SYS_PHONE, "system_admin", "mda290-sys"
    )
    inv_headers = _login(
        client, register_user, INV_PHONE, "inventory_user", "mda290-inv"
    )
    now = datetime.now(timezone.utc)
    oldest_pending = now - timedelta(seconds=125)
    _insert_outbox(
        client,
        status=NotificationStatus.PENDING,
        created_at=oldest_pending,
        phone=INV_PHONE,
    )
    _insert_outbox(
        client,
        status=NotificationStatus.PENDING,
        created_at=now - timedelta(seconds=10),
        phone=INV_PHONE,
    )
    _insert_outbox(
        client,
        status=NotificationStatus.SENT,
        created_at=now - timedelta(minutes=5),
        phone=OTHER_PHONE,
    )
    _insert_outbox(
        client,
        status=NotificationStatus.FAILED,
        created_at=now - timedelta(minutes=4),
        phone=OTHER_PHONE,
    )
    _insert_outbox(
        client,
        status=NotificationStatus.FAILED,
        created_at=now - timedelta(minutes=3),
        phone=OTHER_PHONE,
    )

    denied = client.get("/v1/notifications/outbox", headers=inv_headers)
    assert denied.status_code == 403, denied.text

    listed = client.get("/v1/notifications/outbox", headers=sys_headers)
    assert listed.status_code == 200, listed.text
    body = listed.json()
    summary = body["summary"]
    assert summary["total"] == 5
    assert summary["pending"] == 2
    assert summary["sent"] == 1
    assert summary["failed"] == 2
    assert summary["freshness_slo_seconds"] == 60
    assert summary["freshness_slo_breached"] is True
    assert summary["oldest_pending_age_seconds"] >= 120
    oldest_at = datetime.fromisoformat(
        summary["oldest_pending_at"].replace("Z", "+00:00")
    )
    assert abs((oldest_at - oldest_pending).total_seconds()) < 1
    generated_at = datetime.fromisoformat(
        summary["generated_at"].replace("Z", "+00:00")
    )
    assert generated_at.tzinfo is not None
    # No raw phone, payload or dedupe secret leaks via the summary response.
    assert INV_PHONE not in listed.text
    assert OTHER_PHONE not in listed.text
    assert "MDA290-SECRET" not in listed.text
    assert "payload" not in summary

    # Table filters narrow rows only; the health summary stays outbox-wide.
    filtered = client.get(
        "/v1/notifications/outbox",
        params={"status": "sent"},
        headers=sys_headers,
    )
    assert filtered.status_code == 200, filtered.text
    filtered_body = filtered.json()
    assert [item["status"] for item in filtered_body["items"]] == ["sent"]
    filtered_summary = filtered_body["summary"]
    assert filtered_summary["total"] == 5
    assert filtered_summary["pending"] == 2
    assert filtered_summary["sent"] == 1
    assert filtered_summary["failed"] == 2
    assert (
        filtered_summary["oldest_pending_age_seconds"]
        >= summary["oldest_pending_age_seconds"]
    )

    # The existing Prometheus freshness helper sees the same oldest pending age.
    with client.app.state.session_factory() as db:
        assert abs(
            notifications_service.outbox_age_seconds(db) - 125
        ) < 10


def test_outbox_summary_empty_and_within_slo_states(
    client, register_user
) -> None:
    sys_headers = _login(
        client, register_user, SYS_PHONE, "system_admin", "mda290-empty"
    )

    empty = client.get("/v1/notifications/outbox", headers=sys_headers)
    assert empty.status_code == 200, empty.text
    summary = empty.json()["summary"]
    assert summary["total"] == 0
    assert summary["pending"] == summary["sent"] == summary["failed"] == 0
    assert summary["oldest_pending_at"] is None
    assert summary["oldest_pending_age_seconds"] is None
    assert summary["freshness_slo_breached"] is False

    now = datetime.now(timezone.utc)
    _insert_outbox(
        client,
        status=NotificationStatus.SENT,
        created_at=now - timedelta(minutes=2),
        phone=OTHER_PHONE,
    )
    _insert_outbox(
        client,
        status=NotificationStatus.FAILED,
        created_at=now - timedelta(minutes=1),
        phone=OTHER_PHONE,
    )
    no_pending = client.get("/v1/notifications/outbox", headers=sys_headers)
    assert no_pending.status_code == 200, no_pending.text
    summary = no_pending.json()["summary"]
    assert summary["total"] == 2
    assert summary["pending"] == 0
    assert summary["sent"] == 1
    assert summary["failed"] == 1
    assert summary["oldest_pending_at"] is None
    assert summary["oldest_pending_age_seconds"] is None
    assert summary["freshness_slo_breached"] is False

    _insert_outbox(
        client,
        status=NotificationStatus.PENDING,
        created_at=now - timedelta(seconds=5),
        phone=INV_PHONE,
    )
    within = client.get("/v1/notifications/outbox", headers=sys_headers)
    assert within.status_code == 200, within.text
    summary = within.json()["summary"]
    assert summary["total"] == 3
    assert summary["pending"] == 1
    assert summary["oldest_pending_at"] is not None
    age = summary["oldest_pending_age_seconds"]
    assert age is not None and 0 <= age < 60
    assert summary["freshness_slo_breached"] is False
