"""MDA-306/DB-24: audit reason filter, dedicated reason field and export."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db.models import AuditLog
from app.services.inventory import AUDIT_EXPORT_COLUMNS
from tests.test_mw14_audit_viewer_export import (
    _actors,
    _parse_csv,
    _seed,
)


def _seed_reason_events(client) -> dict[str, str]:
    factory = client.app.state.session_factory
    now = datetime.now(timezone.utc)
    ids: dict[str, str] = {}
    with factory() as db:
        first = _seed(
            db,
            entity="material",
            action="material.updated",
            after={"name": "Filter", "reason": "Damaged packaging on arrival"},
            created_at=now,
            request_id="mda306-after-reason",
        )
        second = _seed(
            db,
            entity="material",
            action="material.updated",
            after={"name": "Filter", "reason": "Physical count variance"},
            created_at=now - timedelta(seconds=1),
            request_id="mda306-variance",
        )
        third = _seed(
            db,
            entity="inventory_transaction",
            action="inventory.rejected",
            before={"reason": "Damaged packaging on arrival"},
            after={"status": "rejected"},
            created_at=now - timedelta(seconds=2),
            request_id="mda306-before-reason",
        )
        fourth = _seed(
            db,
            entity="material",
            action="material.updated",
            after={"name": "Filter", "note": "no reason recorded"},
            created_at=now - timedelta(seconds=3),
            request_id="mda306-no-reason",
        )
        db.commit()
        ids = {
            "after": str(first.id),
            "variance": str(second.id),
            "before": str(third.id),
            "none": str(fourth.id),
        }
    return ids


def test_audit_reason_filter_and_dedicated_reason_field(
    client, approved_centre, register_user
) -> None:
    actors = _actors(client, register_user)
    sys_headers = actors["sys"][0]
    ids = _seed_reason_events(client)

    damaged = client.get(
        "/v1/audit",
        params={"reason": "damaged", "limit": 200},
        headers=sys_headers,
    )
    assert damaged.status_code == 200, damaged.text
    damaged_items = damaged.json()["items"]
    assert {item["id"] for item in damaged_items} == {ids["after"], ids["before"]}
    for item in damaged_items:
        assert item["reason"] == "Damaged packaging on arrival"

    trimmed_case = client.get(
        "/v1/audit",
        params={"reason": "  DAMAGED  ", "limit": 200},
        headers=sys_headers,
    )
    assert trimmed_case.status_code == 200, trimmed_case.text
    assert {item["id"] for item in trimmed_case.json()["items"]} == {
        ids["after"],
        ids["before"],
    }

    variance = client.get(
        "/v1/audit",
        params={"reason": "physical count", "limit": 200},
        headers=sys_headers,
    )
    assert variance.status_code == 200, variance.text
    variance_items = variance.json()["items"]
    assert [item["id"] for item in variance_items] == [ids["variance"]]
    assert variance_items[0]["reason"] == "Physical count variance"

    none_match = client.get(
        "/v1/audit",
        params={"reason": "no-such-reason", "limit": 200},
        headers=sys_headers,
    )
    assert none_match.status_code == 200, none_match.text
    assert none_match.json()["items"] == []

    wildcard = client.get(
        "/v1/audit",
        params={"reason": "%", "limit": 200},
        headers=sys_headers,
    )
    assert wildcard.status_code == 200, wildcard.text
    assert wildcard.json()["items"] == []

    all_events = client.get(
        "/v1/audit",
        params={"limit": 200},
        headers=sys_headers,
    )
    assert all_events.status_code == 200, all_events.text
    no_reason = next(
        item for item in all_events.json()["items"] if item["id"] == ids["none"]
    )
    assert no_reason["reason"] is None


def test_audit_reason_filter_applies_to_export(
    client, approved_centre, register_user
) -> None:
    actors = _actors(client, register_user)
    sys_headers = actors["sys"][0]
    _seed_reason_events(client)

    exported = client.get(
        "/v1/audit/export",
        params={"reason": "damaged"},
        headers=sys_headers,
    )
    assert exported.status_code == 200, exported.text
    header, rows = _parse_csv(exported.text)
    assert header == AUDIT_EXPORT_COLUMNS
    assert "reason" in header
    assert {row["request_id"] for row in rows} == {
        "mda306-after-reason",
        "mda306-before-reason",
    }
    assert all(row["reason"] == "Damaged packaging on arrival" for row in rows)

    bare = client.get(
        "/v1/audit/export",
        params={"reason": "%"},
        headers=sys_headers,
    )
    assert bare.status_code == 200, bare.text
    _, bare_rows = _parse_csv(bare.text)
    assert bare_rows == []

    factory = client.app.state.session_factory
    with factory() as db:
        export_events = db.scalars(
            select(AuditLog)
            .where(AuditLog.action == "audit.exported")
            .order_by(AuditLog.created_at.asc())
        ).all()
    assert export_events
    assert export_events[0].after["filters"]["reason"] == "damaged"
    assert export_events[1].after["filters"]["reason"] == "%"
