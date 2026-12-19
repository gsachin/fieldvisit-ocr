from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import AuditLog, Ticket, User
from app.db.models.enums import ApprovalState, TicketStatus
from app.services import reports
from tests.conftest import ADMIN_PHONE
from tests.step5_support import (
    add_material,
    create_material,
    in_progress_ticket,
    service_type,
)


def test_visit_export_downloads_csv_and_audits(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="export-visit"
    )
    response = client.get("/v1/exports/visits", headers=headers)
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    assert response.headers["content-disposition"] == (
        'attachment; filename="visits-all-all.csv"'
    )
    lines = response.text.strip().splitlines()
    assert lines[0].startswith("ticket_code,status")
    assert ticket["code"] in response.text

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "report.exported")
        ).all()
    assert len(audits) == 1
    assert audits[0].after["report"] == "visits"
    assert audits[0].after["row_count"] == 1
    assert audits[0].after["row_cap"] == 10_000


def test_visit_export_applies_filters(client, headers, approved_centre, mobile_headers):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="export-filter"
    )
    matching = client.get(
        "/v1/exports/visits",
        params={"status": "in_progress"},
        headers=headers,
    )
    assert ticket["code"] in matching.text

    empty = client.get(
        "/v1/exports/visits",
        params={"status": "completed"},
        headers=headers,
    )
    assert empty.status_code == 200
    assert ticket["code"] not in empty.text
    assert len(empty.text.strip().splitlines()) == 1  # header only

    invalid = client.get(
        "/v1/exports/visits", params={"status": "nope"}, headers=headers
    )
    assert invalid.status_code == 422, invalid.text


def test_export_is_scoped_to_the_actor(
    client, headers, approved_centre, mobile_headers
):
    own = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="export-scope"
    )
    bd = service_type(client, headers, "business_development")
    factory = client.app.state.session_factory
    with factory() as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin is not None
        db.add(
            Ticket(
                code="TKT-FOREIGN-EXPORT",
                centre_id=uuid.UUID(approved_centre["id"]),
                visitor_user_id=admin.id,
                service_type_id=uuid.UUID(bd["id"]),
                status=TicketStatus.DRAFT,
                approval_state=ApprovalState.NOT_REQUIRED,
            )
        )
        db.commit()

    scoped = client.get("/v1/exports/visits", headers=mobile_headers)
    assert scoped.status_code == 200, scoped.text
    assert own["code"] in scoped.text
    assert "TKT-FOREIGN-EXPORT" not in scoped.text

    full = client.get("/v1/exports/visits", headers=headers)
    assert "TKT-FOREIGN-EXPORT" in full.text


def test_export_json_preview(client, headers, approved_centre, mobile_headers):
    in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="export-json"
    )
    response = client.get(
        "/v1/exports/visits", params={"format": "json"}, headers=headers
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["row_count"] == 1
    assert body["row_cap"] == 10_000
    assert body["items"][0]["status"] == "in_progress"


def test_export_honours_the_row_cap(
    client, headers, approved_centre, mobile_headers, monkeypatch
):
    in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="export-cap-1"
    )
    in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="export-cap-2"
    )
    monkeypatch.setattr(reports, "EXPORT_ROW_LIMIT", 1)

    body = client.get(
        "/v1/exports/visits", params={"format": "json"}, headers=headers
    ).json()
    assert body["row_cap"] == 1
    assert len(body["items"]) == 1

    csv_response = client.get("/v1/exports/visits", headers=headers)
    assert len(csv_response.text.strip().splitlines()) == 2  # header + one row


def test_material_export_lists_rows(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="export-material"
    )
    material = create_material(client, headers, key="export-material-create")
    added = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="export-material-add",
    )
    assert added.status_code == 201, added.text

    response = client.get("/v1/exports/materials", headers=headers)
    assert response.status_code == 200, response.text
    assert response.headers["content-disposition"] == (
        'attachment; filename="materials-all-all.csv"'
    )
    lines = response.text.strip().splitlines()
    assert lines[0].startswith("ticket_code,material_code")
    assert material["code"] in response.text
