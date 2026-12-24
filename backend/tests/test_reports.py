from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select

from app.db.models import AuditLog, Ticket, User
from app.db.models.enums import ApprovalState, TicketStatus
from tests.conftest import ADMIN_PHONE
from tests.step5_support import (
    add_material,
    create_material,
    in_progress_ticket,
    service_type,
)


def _visits(client, headers, **params):
    response = client.get("/v1/reports/visits", params=params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def _materials(client, headers, **params):
    response = client.get("/v1/reports/materials", params=params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_visit_report_returns_the_ticket_and_audits(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="report-visit"
    )
    body = _visits(client, headers)
    assert body["next_cursor"] is None
    assert len(body["items"]) == 1
    row = body["items"][0]
    assert row["ticket_id"] == ticket["id"]
    assert row["ticket_code"] == ticket["code"]
    assert row["status"] == "in_progress"
    assert row["centre_name"] == "Shree Diagnostics"
    assert row["district"] == "Pune"
    assert row["service_type"] == "Business development"
    assert row["verification"] == "not_issued"

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "report.viewed")
        ).all()
    assert len(audits) == 1
    assert audits[0].after["report"] == "visits"
    assert audits[0].after["row_count"] == 1


def test_visit_report_filters_by_status_district_and_dates(
    client, headers, approved_centre, mobile_headers
):
    in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="report-filter"
    )

    assert len(_visits(client, headers, status="in_progress")["items"]) == 1
    assert _visits(client, headers, status="completed")["items"] == []
    assert len(_visits(client, headers, district="pune")["items"]) == 1
    assert _visits(client, headers, district="Mumbai")["items"] == []
    # Report date filters are UTC calendar days; use UTC today so the test
    # stays deterministic when local time is already the next day (IST).
    today_utc = datetime.now(timezone.utc).date()
    tomorrow = (today_utc + timedelta(days=1)).isoformat()
    yesterday = (today_utc - timedelta(days=1)).isoformat()
    assert _visits(client, headers, date_from=tomorrow)["items"] == []
    assert _visits(client, headers, date_to=yesterday)["items"] == []

    invalid = client.get(
        "/v1/reports/visits", params={"status": "nope"}, headers=headers
    )
    assert invalid.status_code == 422, invalid.text
    assert invalid.json()["code"] == "VALIDATION_FAILED"


def test_visit_report_is_scoped_to_the_actor(
    client, headers, approved_centre, mobile_headers
):
    own = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="report-scope"
    )
    bd = service_type(client, headers, "business_development")
    factory = client.app.state.session_factory
    with factory() as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin is not None
        db.add(
            Ticket(
                code="TKT-FOREIGN-1",
                centre_id=uuid.UUID(approved_centre["id"]),
                visitor_user_id=admin.id,
                service_type_id=uuid.UUID(bd["id"]),
                status=TicketStatus.DRAFT,
                approval_state=ApprovalState.NOT_REQUIRED,
            )
        )
        db.commit()

    scoped = _visits(client, headers, engineer_id=uuid.UUID(own["visitor_user_id"]))
    assert {row["ticket_code"] for row in scoped["items"]} == {own["code"]}

    mobile = client.get("/v1/reports/visits", headers=mobile_headers)
    assert mobile.status_code == 200, mobile.text
    codes = {row["ticket_code"] for row in mobile.json()["items"]}
    assert codes == {own["code"]}

    unrestricted = client.get("/v1/reports/visits", headers=headers)
    assert {row["ticket_code"] for row in unrestricted.json()["items"]} == {
        own["code"],
        "TKT-FOREIGN-1",
    }


def test_visit_report_paginates_with_a_cursor(
    client, headers, approved_centre, mobile_headers
):
    first = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="report-page-1"
    )
    second = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="report-page-2"
    )
    page = _visits(client, headers, limit=1)
    assert len(page["items"]) == 1
    assert page["next_cursor"]

    rest = _visits(client, headers, limit=1, cursor=page["next_cursor"])
    assert len(rest["items"]) == 1
    assert {
        page["items"][0]["ticket_id"],
        rest["items"][0]["ticket_id"],
    } == {first["id"], second["id"]}


def test_material_report_lists_and_filters(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="report-material"
    )
    material = create_material(client, headers, key="report-material-create")
    added = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="report-material-add",
    )
    assert added.status_code == 201, added.text

    body = _materials(client, headers)
    assert len(body["items"]) == 1
    row = body["items"][0]
    assert row["material_code"] == material["code"]
    assert row["ticket_code"] == ticket["code"]
    assert row["transaction_type"] == "used"
    assert row["quantity"] == 1.0
    assert row["status"] == "proposed"

    assert len(_materials(client, headers, transaction_type="used")["items"]) == 1
    assert _materials(client, headers, transaction_type="damaged")["items"] == []
    invalid = client.get(
        "/v1/reports/materials",
        params={"transaction_type": "nope"},
        headers=headers,
    )
    assert invalid.status_code == 422, invalid.text
