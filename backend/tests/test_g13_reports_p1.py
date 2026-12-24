from __future__ import annotations

import csv
import io
import uuid
from datetime import datetime, timezone

from sqlalchemy import select

from app.db.models import (
    InventoryTransaction,
    StockCountSession,
    StockLocation,
    Ticket,
    User,
)
from app.db.models.enums import (
    ApprovalState,
    InventoryTxnStatus,
    InventoryTxnType,
    TicketStatus,
)
from app.services import reports
from tests.conftest import ADMIN_PHONE, FIELD_PHONE
from tests.step5_support import (
    add_material,
    create_material,
    in_progress_ticket,
    service_type,
)

MANAGER_PHONE = "+919800000011"
INVENTORY_PHONE = "+919800000022"
TEAM_PHONE = "+919800000033"
WEBSITE_PHONE = "+919800000099"


def _user_id(client, headers, phone: str) -> str:
    response = client.get("/v1/users", params={"limit": 200}, headers=headers)
    assert response.status_code == 200, response.text
    return next(user["id"] for user in response.json() if user["phone"] == phone)


def _visit_report(client, headers, **params):
    response = client.get("/v1/reports/visits", params=params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def _material_report(client, headers, **params):
    response = client.get("/v1/reports/materials", params=params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_reversed_dates_are_rejected_with_field_errors(
    client, headers, approved_centre
):
    params = {"date_from": "2026-12-10", "date_to": "2026-12-01"}
    for path in (
        "/v1/reports/visits",
        "/v1/reports/materials",
        "/v1/exports/visits",
        "/v1/exports/materials",
    ):
        response = client.get(path, params=params, headers=headers)
        assert response.status_code == 422, (path, response.text)
        body = response.json()
        assert body["code"] == "VALIDATION_FAILED"
        assert {field["field"] for field in body["fields"]} == {
            "date_from",
            "date_to",
        }
        assert all(
            "on or before" in field["message"] for field in body["fields"]
        )

    same_day = {"date_from": "2026-12-10", "date_to": "2026-12-10"}
    assert (
        client.get("/v1/reports/visits", params=same_day, headers=headers).status_code
        == 200
    )
    assert (
        client.get("/v1/exports/visits", params=same_day, headers=headers).status_code
        == 200
    )


def test_visit_report_totals_status_counts_and_scoping(
    client, headers, approved_centre, mobile_headers
):
    first = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="g13-visit-1"
    )
    in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="g13-visit-2"
    )
    bd = service_type(client, headers, "business_development")
    factory = client.app.state.session_factory
    with factory() as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin is not None
        db.add(
            Ticket(
                code="TKT-G13-FOREIGN",
                centre_id=uuid.UUID(approved_centre["id"]),
                visitor_user_id=admin.id,
                service_type_id=uuid.UUID(bd["id"]),
                status=TicketStatus.DRAFT,
                approval_state=ApprovalState.NOT_REQUIRED,
            )
        )
        db.commit()

    first_page = _visit_report(client, headers, limit=1)
    assert len(first_page["items"]) == 1
    assert first_page["next_cursor"]
    assert first_page["total_count"] == 3
    assert first_page["status_counts"] == {"draft": 1, "in_progress": 2}

    second_page = _visit_report(
        client, headers, limit=1, cursor=first_page["next_cursor"]
    )
    assert second_page["total_count"] == 3
    assert second_page["status_counts"] == {"draft": 1, "in_progress": 2}

    only_completed = _visit_report(client, headers, status="completed")
    assert only_completed["items"] == []
    assert only_completed["total_count"] == 0
    assert only_completed["status_counts"] == {}

    only_in_progress = _visit_report(client, headers, status="in_progress")
    assert only_in_progress["total_count"] == 2
    assert only_in_progress["status_counts"] == {"in_progress": 2}

    mobile = _visit_report(client, mobile_headers)
    assert mobile["total_count"] == 2
    assert mobile["status_counts"] == {"in_progress": 2}
    assert {row["ticket_code"] for row in mobile["items"]} == {
        row["ticket_code"] for row in _visit_report(client, headers)["items"]
    } - {"TKT-G13-FOREIGN"}
    assert first["visitor_user_id"]


def test_material_report_totals_group_by_unit_and_never_sum_units(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="g13-mat"
    )
    pcs = create_material(
        client,
        headers,
        code="G13-PCS",
        name="G13 pcs part",
        unit="pcs",
        key="g13-mat-pcs",
    )
    box = create_material(
        client,
        headers,
        code="G13-BOX",
        name="G13 boxed part",
        unit="box",
        key="g13-mat-box",
    )
    for material_id, qty, key in (
        (pcs["id"], 1, "g13-add-pcs"),
        (box["id"], 2.5, "g13-add-box"),
    ):
        added = add_material(
            client,
            mobile_headers,
            ticket["id"],
            material_id,
            quantity=qty,
            key=key,
        )
        assert added.status_code == 201, added.text

    body = _material_report(client, headers)
    assert body["total_count"] == 2
    totals = {
        (row["unit"], row["transaction_type"]): row["quantity"]
        for row in body["quantity_totals"]
    }
    assert totals == {("pcs", "used"): 1.0, ("box", "used"): 2.5}
    assert all(row["unit"] for row in body["quantity_totals"])

    page = _material_report(client, headers, limit=1)
    assert len(page["items"]) == 1
    assert page["next_cursor"]
    assert page["total_count"] == 2
    assert page["quantity_totals"] == body["quantity_totals"]

    filtered = _material_report(
        client, headers, material_id=pcs["id"], status="proposed"
    )
    assert filtered["total_count"] == 1
    assert filtered["quantity_totals"] == [
        {"unit": "pcs", "transaction_type": "used", "quantity": 1.0}
    ]

    mobile = _material_report(client, mobile_headers)
    assert mobile["total_count"] == 2


def test_report_filter_options_are_role_gated_and_scoped(
    client,
    headers,
    approved_centre,
    register_user,
    grant_role,
):
    material = create_material(
        client,
        headers,
        code="G13-OPT",
        name="G13 option part",
        unit="pcs",
        key="g13-opt-material",
    )

    admin_options = client.get("/v1/reports/options", headers=headers)
    assert admin_options.status_code == 200, admin_options.text
    options = admin_options.json()
    assert approved_centre["id"] in {row["id"] for row in options["centres"]}
    assert material["id"] in {row["id"] for row in options["materials"]}
    assert options["service_types"]
    assert options["engineers"]

    field_headers = {**headers, "X-Actor-Phone": FIELD_PHONE}
    denied_field = client.get("/v1/reports/options", headers=field_headers)
    assert denied_field.status_code == 403, denied_field.text

    register_user(phone=WEBSITE_PHONE, name="Website Admin", key="g13-website")
    grant_role(WEBSITE_PHONE, "website_admin")
    denied_website = client.get(
        "/v1/reports/options", headers={**headers, "X-Actor-Phone": WEBSITE_PHONE}
    )
    assert denied_website.status_code == 403, denied_website.text

    register_user(phone=MANAGER_PHONE, name="Team Manager", key="g13-manager")
    grant_role(MANAGER_PHONE, "reporting_manager")
    manager_id = _user_id(client, headers, MANAGER_PHONE)
    field_id = _user_id(client, headers, FIELD_PHONE)
    admin_id = _user_id(client, headers, ADMIN_PHONE)
    team = client.post(
        "/v1/teams",
        json={"name": "G13 Pune Team", "manager_user_id": manager_id},
        headers={**headers, "Idempotency-Key": "g13-team"},
    )
    assert team.status_code == 201, team.text
    assignment = client.patch(
        f"/v1/users/{field_id}",
        json={"team_id": team.json()["id"]},
        headers=headers,
    )
    assert assignment.status_code == 200, assignment.text

    manager_options = client.get(
        "/v1/reports/options", headers={**headers, "X-Actor-Phone": MANAGER_PHONE}
    )
    assert manager_options.status_code == 200, manager_options.text
    manager_engineer_ids = {
        row["id"] for row in manager_options.json()["engineers"]
    }
    assert manager_id in manager_engineer_ids
    assert field_id in manager_engineer_ids
    assert admin_id not in manager_engineer_ids

    register_user(phone=INVENTORY_PHONE, name="Inventory User", key="g13-inventory")
    grant_role(INVENTORY_PHONE, "inventory_user")
    inventory_options = client.get(
        "/v1/reports/options",
        headers={**headers, "X-Actor-Phone": INVENTORY_PHONE},
    )
    assert inventory_options.status_code == 200, inventory_options.text
    assert admin_id in {row["id"] for row in inventory_options.json()["engineers"]}


def test_report_endpoints_allow_all_dashboard_report_roles(
    client, headers, approved_centre, register_user, grant_role
):
    register_user(phone=MANAGER_PHONE, name="Role Manager", key="g13-role-mgr")
    grant_role(MANAGER_PHONE, "reporting_manager")
    register_user(phone=INVENTORY_PHONE, name="Role Inventory", key="g13-role-inv")
    grant_role(INVENTORY_PHONE, "inventory_user")

    role_headers = [
        headers,  # master_data_admin + system_admin
        {**headers, "X-Actor-Phone": MANAGER_PHONE},
        {**headers, "X-Actor-Phone": INVENTORY_PHONE},
    ]
    for role_header in role_headers:
        for path in (
            "/v1/reports/visits",
            "/v1/reports/materials",
            "/v1/exports/visits?format=json",
            "/v1/exports/materials?format=json",
            "/v1/reports/options",
        ):
            response = client.get(path, headers=role_header)
            assert response.status_code == 200, (path, role_header, response.text)


def test_exports_expose_cap_and_truncation_metadata(
    client, headers, approved_centre, mobile_headers, monkeypatch
):
    in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="g13-cap-1"
    )
    in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="g13-cap-2"
    )

    monkeypatch.setattr(reports, "EXPORT_ROW_LIMIT", 1)
    json_export = client.get(
        "/v1/exports/visits", params={"format": "json"}, headers=headers
    )
    assert json_export.status_code == 200, json_export.text
    body = json_export.json()
    assert body["row_count"] == 1
    assert body["row_cap"] == 1
    assert body["truncated"] is True
    assert json_export.headers["x-export-truncated"] == "true"
    assert json_export.headers["x-export-row-cap"] == "1"
    assert json_export.headers["x-export-row-count"] == "1"
    assert json_export.headers["content-disposition"] == (
        'attachment; filename="visits-all-all.json"'
    )

    csv_export = client.get("/v1/exports/visits", headers=headers)
    assert csv_export.status_code == 200
    assert csv_export.headers["x-export-truncated"] == "true"
    assert csv_export.headers["x-export-row-cap"] == "1"
    assert len(csv_export.text.strip().splitlines()) == 2

    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="g13-cap-mat"
    )
    material = create_material(
        client,
        headers,
        code="G13-CAP",
        name="G13 cap part",
        unit="pcs",
        key="g13-cap-material",
    )
    added = add_material(
        client, mobile_headers, ticket["id"], material["id"], key="g13-cap-add"
    )
    assert added.status_code == 201, added.text
    mat_export = client.get(
        "/v1/exports/materials", params={"format": "json"}, headers=headers
    )
    assert mat_export.status_code == 200, mat_export.text
    assert mat_export.json()["truncated"] is False
    assert mat_export.headers["x-export-truncated"] == "false"
    assert mat_export.headers["content-disposition"] == (
        'attachment; filename="materials-all-all.json"'
    )

    monkeypatch.setattr(reports, "EXPORT_ROW_LIMIT", 10_000)
    untruncated = client.get(
        "/v1/exports/visits", params={"format": "json"}, headers=headers
    )
    assert untruncated.json()["truncated"] is False
    assert untruncated.headers["x-export-truncated"] == "false"


def test_export_filters_work_across_supported_fields(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="g13-filter"
    )
    visit = _visit_report(client, headers, status="in_progress")["items"][0]
    bd = service_type(client, headers, "business_development")
    visit_params = {
        "status": "in_progress",
        "district": "Pune",
        "centre_id": approved_centre["id"],
        "engineer_id": visit["engineer_id"],
        "service_type_id": bd["id"],
        "approval_state": visit["approval_state"],
    }
    matched = client.get(
        "/v1/exports/visits",
        params={**visit_params, "format": "json"},
        headers=headers,
    )
    assert matched.status_code == 200, matched.text
    assert ticket["code"] in {row["ticket_code"] for row in matched.json()["items"]}

    unmatched = client.get(
        "/v1/exports/visits",
        params={**visit_params, "status": "completed", "format": "json"},
        headers=headers,
    )
    assert unmatched.status_code == 200, unmatched.text
    assert unmatched.json()["items"] == []

    material = create_material(
        client,
        headers,
        code="G13-FILTER",
        name="G13 filter part",
        unit="pcs",
        key="g13-filter-material",
    )
    added = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="g13-filter-add",
    )
    assert added.status_code == 201, added.text
    txn = _material_report(client, headers)["items"][0]
    material_params = {
        "centre_id": approved_centre["id"],
        "engineer_id": txn["engineer_id"],
        "material_id": material["id"],
        "transaction_type": "used",
        "status": "proposed",
    }
    mat_matched = client.get(
        "/v1/exports/materials",
        params={**material_params, "format": "json"},
        headers=headers,
    )
    assert mat_matched.status_code == 200, mat_matched.text
    assert len(mat_matched.json()["items"]) == 1

    mat_unmatched = client.get(
        "/v1/exports/materials",
        params={**material_params, "transaction_type": "damaged", "format": "json"},
        headers=headers,
    )
    assert mat_unmatched.status_code == 200, mat_unmatched.text
    assert mat_unmatched.json()["items"] == []


def test_material_report_and_exports_include_cycle_count_trace(
    client, headers, approved_centre, mobile_headers
):
    """MDA-247: cycle-count variance rows expose reason/count session/code."""
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mda247-ticket"
    )
    material = create_material(
        client,
        headers,
        code="MDA247-TRACE",
        name="MDA-247 trace part",
        unit="pcs",
        key="mda247-material",
    )
    added = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=2,
        key="mda247-add",
    )
    assert added.status_code == 201, added.text

    factory = client.app.state.session_factory
    with factory() as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin is not None
        txn = db.scalar(
            select(InventoryTransaction).where(
                InventoryTransaction.material_id == uuid.UUID(material["id"])
            )
        )
        assert txn is not None
        suffix = uuid.uuid4().hex[:8]
        location = StockLocation(
            code=f"MDA247-LOC-{suffix}",
            name="MDA-247 trace location",
            kind="stores",
            active=True,
        )
        db.add(location)
        db.flush()
        count_code = f"CC-MDA247-{suffix}"
        count_session = StockCountSession(
            code=count_code,
            location_id=location.id,
            scope_type="all",
            blind_count=True,
            status="submitted",
            created_by=admin.id,
        )
        db.add(count_session)
        db.flush()
        tx_id = txn.id
        count_id = count_session.id
        reason = f"Cycle count {count_code} variance"
        txn.count_session_id = count_id
        txn.reason = reason
        db.commit()

    body = _material_report(client, headers, material_id=material["id"])
    row = next(item for item in body["items"] if item["transaction_id"] == str(tx_id))
    assert row["reason"] == reason
    assert row["count_session_id"] == str(count_id)
    assert row["count_code"] == count_code
    # Non-count movements are still explicit nulls, not omitted keys.
    assert {"reason", "count_session_id", "count_code"} <= set(row)

    csv_response = client.get(
        "/v1/exports/materials",
        params={"material_id": material["id"], "format": "csv"},
        headers=headers,
    )
    assert csv_response.status_code == 200, csv_response.text
    csv_rows = list(csv.DictReader(io.StringIO(csv_response.text)))
    assert len(csv_rows) == 1
    assert csv_rows[0]["reason"] == reason
    assert csv_rows[0]["count_session_id"] == str(count_id)
    assert csv_rows[0]["count_code"] == count_code
    assert "count_code" in csv_response.text.splitlines()[0].split(",")

    json_response = client.get(
        "/v1/exports/materials",
        params={"material_id": material["id"], "format": "json"},
        headers=headers,
    )
    assert json_response.status_code == 200, json_response.text
    exported = json_response.json()["items"][0]
    assert exported["reason"] == reason
    assert exported["count_session_id"] == str(count_id)
    assert exported["count_code"] == count_code


def test_report_date_filters_use_utc_calendar_day_boundaries(
    client, headers, approved_centre, mobile_headers
):
    """MDA-287: UTC-midnight boundaries are tested for visits and materials."""
    first_ticket = in_progress_ticket(
        client,
        headers,
        approved_centre["id"],
        mobile_headers,
        key="mda287-visit-1",
    )
    second_ticket = in_progress_ticket(
        client,
        headers,
        approved_centre["id"],
        mobile_headers,
        key="mda287-visit-2",
    )
    material = create_material(
        client,
        headers,
        code="MDA287-BOUND",
        name="MDA-287 boundary part",
        unit="pcs",
        key="mda287-material",
    )
    for ticket, key in (
        (first_ticket, "mda287-add-1"),
        (second_ticket, "mda287-add-2"),
    ):
        added = add_material(
            client,
            mobile_headers,
            ticket["id"],
            material["id"],
            quantity=1,
            key=key,
        )
        assert added.status_code == 201, added.text

    before_midnight = datetime(2026, 12, 1, 23, 59, 59, tzinfo=timezone.utc)
    at_midnight = datetime(2026, 12, 2, 0, 0, 0, tzinfo=timezone.utc)
    factory = client.app.state.session_factory
    with factory() as db:
        for ticket, created in (
            (first_ticket, before_midnight),
            (second_ticket, at_midnight),
        ):
            ticket_row = db.get(Ticket, uuid.UUID(ticket["id"]))
            assert ticket_row is not None
            ticket_row.created_at = created
            txn = db.scalar(
                select(InventoryTransaction).where(
                    InventoryTransaction.ticket_id == uuid.UUID(ticket["id"])
                )
            )
            assert txn is not None
            txn.created_at = created
        db.commit()

    visit_first_day = _visit_report(
        client,
        headers,
        date_from="2026-12-01",
        date_to="2026-12-01",
    )
    assert {row["ticket_code"] for row in visit_first_day["items"]} == {
        first_ticket["code"]
    }
    visit_second_day = _visit_report(
        client,
        headers,
        date_from="2026-12-02",
        date_to="2026-12-02",
    )
    assert {row["ticket_code"] for row in visit_second_day["items"]} == {
        second_ticket["code"]
    }

    material_first_day = _material_report(
        client,
        headers,
        date_from="2026-12-01",
        date_to="2026-12-01",
        material_id=material["id"],
    )
    assert {
        row["ticket_code"] for row in material_first_day["items"]
    } == {first_ticket["code"]}
    material_second_day = _material_report(
        client,
        headers,
        date_from="2026-12-02",
        date_to="2026-12-02",
        material_id=material["id"],
    )
    assert {
        row["ticket_code"] for row in material_second_day["items"]
    } == {second_ticket["code"]}

    # Exported rows use the same UTC day boundary as the on-screen report.
    exported = client.get(
        "/v1/exports/materials",
        params={
            "date_from": "2026-12-01",
            "date_to": "2026-12-01",
            "material_id": material["id"],
            "format": "json",
        },
        headers=headers,
    )
    assert exported.status_code == 200, exported.text
    assert {
        row["ticket_code"] for row in exported.json()["items"]
    } == {first_ticket["code"]}


def test_mda251_reporting_manager_material_scope_documents_inventory_only_count_rows(
    client, headers, approved_centre, register_user, grant_role
):
    """MDA-251: adopted option B keeps RM scope own+team and documents exclusions.

    Reporting managers see material transactions submitted by themselves or
    their team (including cycle-count trace fields for in-scope rows). Count
    adjustments and other inventory-wide movements submitted by inventory users
    outside the team are excluded from the report and exports; admin and
    inventory roles see all rows.
    """
    register_user(phone=MANAGER_PHONE, name="MDA251 Manager", key="mda251-mgr")
    grant_role(MANAGER_PHONE, "reporting_manager")
    register_user(
        phone=INVENTORY_PHONE,
        name="MDA251 Inventory",
        key="mda251-inv",
    )
    grant_role(INVENTORY_PHONE, "inventory_user")
    register_user(phone=TEAM_PHONE, name="MDA251 Team Member", key="mda251-team")
    manager_id = _user_id(client, headers, MANAGER_PHONE)
    inventory_id = _user_id(client, headers, INVENTORY_PHONE)
    team_member_id = _user_id(client, headers, TEAM_PHONE)

    team = client.post(
        "/v1/teams",
        json={"name": "MDA251 North Team", "manager_user_id": manager_id},
        headers={**headers, "Idempotency-Key": "mda251-team-create"},
    )
    assert team.status_code == 201, team.text
    assigned = client.patch(
        f"/v1/users/{team_member_id}",
        json={"team_id": team.json()["id"]},
        headers=headers,
    )
    assert assigned.status_code == 200, assigned.text

    material = create_material(
        client,
        headers,
        code="MDA251-MAT",
        name="MDA-251 scope part",
        unit="pcs",
        key="mda251-material",
    )
    manager_headers = {**headers, "X-Actor-Phone": MANAGER_PHONE}
    inventory_headers = {**headers, "X-Actor-Phone": INVENTORY_PHONE}

    factory = client.app.state.session_factory
    with factory() as db:
        suffix = uuid.uuid4().hex[:8]
        location = StockLocation(
            code=f"MDA251-LOC-{suffix}",
            name="MDA-251 scope location",
            kind="stores",
            active=True,
        )
        db.add(location)
        db.flush()
        team_count = StockCountSession(
            code=f"CC-MDA251-TEAM-{suffix}",
            location_id=location.id,
            scope_type="all",
            blind_count=True,
            status="submitted",
            created_by=uuid.UUID(manager_id),
        )
        inventory_count = StockCountSession(
            code=f"CC-MDA251-INV-{suffix}",
            location_id=location.id,
            scope_type="all",
            blind_count=True,
            status="submitted",
            created_by=uuid.UUID(inventory_id),
        )
        db.add_all([team_count, inventory_count])
        db.flush()

        manager_row = InventoryTransaction(
            material_id=uuid.UUID(material["id"]),
            transaction_type=InventoryTxnType.ADJUSTMENT,
            condition="new",
            quantity=1,
            unit="pcs",
            reason="Manager stock adjustment",
            status=InventoryTxnStatus.PROPOSED,
            submitted_by=uuid.UUID(manager_id),
        )
        team_row = InventoryTransaction(
            material_id=uuid.UUID(material["id"]),
            transaction_type=InventoryTxnType.ADJUSTMENT,
            condition="new",
            quantity=2,
            unit="pcs",
            reason=f"Cycle count {team_count.code} variance",
            status=InventoryTxnStatus.PROPOSED,
            submitted_by=uuid.UUID(team_member_id),
            count_session_id=team_count.id,
        )
        inventory_row = InventoryTransaction(
            material_id=uuid.UUID(material["id"]),
            transaction_type=InventoryTxnType.ADJUSTMENT,
            condition="new",
            quantity=3,
            unit="pcs",
            reason=f"Cycle count {inventory_count.code} variance",
            status=InventoryTxnStatus.PROPOSED,
            submitted_by=uuid.UUID(inventory_id),
            count_session_id=inventory_count.id,
        )
        db.add_all([manager_row, team_row, inventory_row])
        db.flush()
        manager_tx_id = manager_row.id
        team_tx_id = team_row.id
        inventory_tx_id = inventory_row.id
        team_count_id = team_count.id
        team_count_code = team_count.code
        inventory_count_id = inventory_count.id
        inventory_count_code = inventory_count.code
        db.commit()

    # RM report: own + team rows with count trace fields; inventory-wide excluded.
    report = _material_report(client, manager_headers, limit=100)
    manager_rows = {item["transaction_id"]: item for item in report["items"]}
    assert set(manager_rows) == {str(manager_tx_id), str(team_tx_id)}
    assert str(inventory_tx_id) not in manager_rows
    assert manager_rows[str(team_tx_id)]["reason"] == (
        f"Cycle count {team_count_code} variance"
    )
    assert manager_rows[str(team_tx_id)]["count_session_id"] == str(team_count_id)
    assert manager_rows[str(team_tx_id)]["count_code"] == team_count_code

    # RM exports use the same scope and include count trace columns on in-scope rows.
    manager_csv = client.get(
        "/v1/exports/materials",
        params={"format": "csv"},
        headers=manager_headers,
    )
    assert manager_csv.status_code == 200, manager_csv.text
    csv_rows = list(csv.DictReader(io.StringIO(manager_csv.text)))
    assert len(csv_rows) == 2
    assert {
        "Manager stock adjustment",
        f"Cycle count {team_count_code} variance",
    } == {row["reason"] for row in csv_rows}
    assert team_count_code in {row["count_code"] for row in csv_rows}
    assert inventory_count_code not in manager_csv.text
    assert "count_code" in manager_csv.text.splitlines()[0].split(",")

    manager_json = client.get(
        "/v1/exports/materials",
        params={"format": "json"},
        headers=manager_headers,
    )
    assert manager_json.status_code == 200, manager_json.text
    exported = manager_json.json()["items"]
    assert set(exported[0]) >= {"reason", "count_session_id", "count_code"}
    assert {step["count_session_id"] for step in exported} == {
        None,
        str(team_count_id),
    }
    assert inventory_count_code not in manager_json.text

    # Reporting managers cannot open cycle-count pages or API routes directly;
    # viewing the excluded inventory-wide count rows requires an inventory role.
    assert (
        client.get("/v1/inventory/counts", headers=manager_headers).status_code
        == 403
    )

    # Inventory and admin roles see all rows, including the non-team count row.
    for all_headers in (inventory_headers, headers):
        all_report = _material_report(client, all_headers, limit=100)
        ids = {item["transaction_id"] for item in all_report["items"]}
        assert {str(manager_tx_id), str(team_tx_id), str(inventory_tx_id)} <= ids
        inventory_item = next(
            item
            for item in all_report["items"]
            if item["transaction_id"] == str(inventory_tx_id)
        )
        assert inventory_item["count_session_id"] == str(inventory_count_id)
        assert inventory_item["count_code"] == inventory_count_code
