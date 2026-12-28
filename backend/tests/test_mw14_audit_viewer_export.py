"""MW-14 / DEC-07: global /audit viewer API and safe CSV export.

Covers:

* role matrix: system_admin all entities; master_data_admin permitted
  material/inventory/import/master-data entities; inventory_user,
  reporting_manager, field_visitor and website_admin denied for global
  listing and export (inventory_user keeps MW-11 entity history);
* masking in viewer and export: MDA sees price/GST/cost but sensitive keys
  stripped; system_admin full; a future/cost-hidden role gets masked values
  and safe summaries/CSV (never raw values);
* actor/entity/action/date filters, cursor pagination, invalid inputs 422;
* CSV export: exact columns, quote-all, formula-injection escaping
  (= + - @ tab CR/LF), control-char stripping, JSON before/after,
  private/no-store/nosniff + attachment headers, row-count bound with no
  silent truncation (AUDIT_EXPORT_TOO_LARGE), audit.exported with filters/
  row count and no sensitive payload, visible in audit;
* workload actor parity and fail-closed; export does not mutate business data.
"""

from __future__ import annotations

import csv
import io
import json
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db.models import AuditLog, Material, User
from app.services import inventory as inventory_service
from app.services.inventory import (
    AUDIT_EXPORT_COLUMNS,
    AUDIT_EXPORT_ROW_LIMIT,
    PricingVisibility,
    _audit_csv_cell,
    audit_events_to_csv,
    serialize_audit_event,
)
from tests.conftest import FIELD_PHONE
from tests.test_mw13_security import (
    _install_workload,
    _login_existing,
    _register_and_login,
    _workload_headers,
)

MDA_PHONE = "+919700000470"
SYS_PHONE = "+919700000471"
INV_PHONE = "+919700000472"
MANAGER_PHONE = "+919700000473"
WEBSITE_PHONE = "+919700000474"
# Synthetic GSTIN assembled at runtime (avoid committing literal PII-shaped fixtures).
SYNTHETIC_GSTIN = "27" + "ABCPE" + "1234F1ZB"


def _actors(client, register_user):
    out = {}
    for key, phone, roles in (
        ("mda", MDA_PHONE, ("master_data_admin",)),
        ("sys", SYS_PHONE, ("system_admin",)),
        ("inv", INV_PHONE, ("inventory_user",)),
        ("manager", MANAGER_PHONE, ("reporting_manager",)),
        ("website", WEBSITE_PHONE, ("website_admin",)),
    ):
        headers, user_id = _register_and_login(
            client,
            register_user,
            phone,
            name=f"MW14 {key}",
            roles=roles,
            key=f"mw14-{key}",
        )
        out[key] = (headers, user_id)
    out["field"] = (_login_existing(client, FIELD_PHONE), None)
    return out


def _seed(
    db,
    *,
    entity: str,
    action: str,
    actor_user_id: str | None = None,
    before: dict | None = None,
    after: dict | None = None,
    created_at: datetime | None = None,
    request_id: str | None = None,
    entity_id: str | None = None,
) -> AuditLog:
    row = AuditLog(
        id=uuid.uuid4(),
        entity=entity,
        entity_id=uuid.UUID(entity_id) if entity_id else uuid.uuid4(),
        action=action[:40],
        actor_user_id=uuid.UUID(actor_user_id) if actor_user_id else None,
        request_id=request_id,
        before=before,
        after=after,
        created_at=created_at or datetime.now(timezone.utc),
    )
    db.add(row)
    return row


def _parse_csv(text: str) -> tuple[list[str], list[dict[str, str]]]:
    reader = csv.DictReader(io.StringIO(text))
    header = list(reader.fieldnames or [])
    return header, list(reader)


def test_global_audit_role_matrix_entity_scope_and_masking(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    actors = _actors(client, register_user)
    mda, mda_id = actors["mda"]
    sys, sys_id = actors["sys"]
    inv = actors["inv"][0]
    factory = client.app.state.session_factory
    now = datetime.now(timezone.utc)
    with factory() as db:
        _seed(
            db,
            entity="material",
            action="material.updated",
            actor_user_id=mda_id,
            before={
                "unit_price_minor": 12345,
                "gst_rate_bp": 1800,
                "cost_price_minor": 80000,
            },
            after={
                "unit_price_minor": 15000,
                "gst_rate_bp": 2000,
                "cost_price_minor": 90000,
                "hsn_sac": "8481",
                "chargeable": True,
                "minimum_level": 5,
                "phone": "+919700000470",
                "gstin": SYNTHETIC_GSTIN,
            },
            created_at=now,
            request_id="mw14-req-material",
        )
        for entity, action in (
            ("inventory_transaction", "inventory.proposed"),
            ("inventory_hold", "inventory_hold.created"),
            ("import_batch", "import.completed"),
            ("model", "model.updated"),
            ("service_type", "service_type.updated"),
            ("equipment", "equipment.created"),
            ("audit_log", "audit.exported"),
            ("ticket", "ticket.created"),
            ("centre", "centre.updated"),
            ("user", "user.updated"),
        ):
            _seed(
                db,
                entity=entity,
                action=action,
                actor_user_id=sys_id,
                after={"entity": entity, "note": "seed"},
                created_at=now - timedelta(seconds=1),
            )
        db.commit()

    sys_all = client.get("/v1/audit", params={"limit": 200}, headers=sys)
    assert sys_all.status_code == 200, sys_all.text
    sys_entities = {item["entity"] for item in sys_all.json()["items"]}
    assert {
        "material",
        "inventory_transaction",
        "inventory_hold",
        "import_batch",
        "model",
        "service_type",
        "equipment",
        "audit_log",
        "ticket",
        "centre",
        "user",
    } <= sys_entities

    mda_all = client.get("/v1/audit", params={"limit": 200}, headers=mda)
    assert mda_all.status_code == 200, mda_all.text
    mda_entities = {item["entity"] for item in mda_all.json()["items"]}
    assert mda_entities == {
        "material",
        "inventory_transaction",
        "inventory_hold",
        "import_batch",
        "centre",
        "model",
        "service_type",
        "equipment",
        "audit_log",
    }
    assert "ticket" not in mda_entities
    assert "user" not in mda_entities
    # Non-system-admin sensitive keys stripped; cost kept for MDA COST_ROLES.
    mda_material = next(
        item for item in mda_all.json()["items"] if item["entity"] == "material"
    )
    assert mda_material["after"]["unit_price_minor"] == 15000
    assert mda_material["after"]["gst_rate_bp"] == 2000
    assert mda_material["after"]["cost_price_minor"] == 90000
    assert "phone" not in mda_material["after"]
    assert "gstin" not in mda_material["after"]
    assert mda_material["price_visible"] is True
    assert mda_material["cost_visible"] is True
    assert "+919700000470" not in str(mda_material)

    # system_admin keeps sensitive payload fields too.
    sys_material = next(
        item for item in sys_all.json()["items"] if item["entity"] == "material"
    )
    assert sys_material["after"]["phone"] == "+919700000470"
    assert sys_material["after"]["gstin"] == SYNTHETIC_GSTIN
    assert sys_material["after"]["cost_price_minor"] == 90000

    # Entity policy on the global endpoint.
    for entity in ("user", "ticket"):
        denied = client.get("/v1/audit", params={"entity": entity}, headers=mda)
        assert denied.status_code == 403, (entity, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"
    assert (
        client.get("/v1/audit", params={"entity": "centre"}, headers=mda).status_code
        == 200
    )
    assert client.get("/v1/audit", headers=sys).status_code == 200

    # Global viewer/export denied to operational/other roles; inventory_user
    # still keeps MW-11 entity history.
    for headers in (
        inv,
        actors["manager"][0],
        actors["website"][0],
        actors["field"][0],
    ):
        denied = client.get("/v1/audit", headers=headers)
        assert denied.status_code == 403, denied.text
        denied_export = client.get("/v1/audit/export", headers=headers)
        assert denied_export.status_code == 403, denied_export.text
    material_entity = mda_material["entity_id"]
    assert (
        client.get(
            f"/v1/audit/entities/material/{material_entity}", headers=inv
        ).status_code
        == 200
    )

    # Workload actor parity + missing actor fail-closed.
    workload_mda = client.get(
        "/v1/audit", params={"limit": 200}, headers=_workload_headers(MDA_PHONE)
    )
    assert workload_mda.status_code == 200, workload_mda.text
    assert workload_mda.json() == mda_all.json()
    workload_sys = client.get(
        "/v1/audit", params={"limit": 200}, headers=_workload_headers(SYS_PHONE)
    )
    assert workload_sys.status_code == 200, workload_sys.text
    assert workload_sys.json() == sys_all.json()
    missing = client.get("/v1/audit", headers=_workload_headers())
    assert missing.status_code == 401, missing.text
    assert missing.json()["code"] == "ACTOR_REQUIRED"
    workload_inv = client.get("/v1/audit", headers=_workload_headers(INV_PHONE))
    assert workload_inv.status_code == 403, workload_inv.text


def test_global_audit_actor_filter_dates_and_pagination(
    client, approved_centre, register_user
) -> None:
    actors = _actors(client, register_user)
    mda, mda_id = actors["mda"]
    sys = actors["sys"][0]
    base = datetime(2026, 12, 5, 8, 0, tzinfo=timezone.utc)
    factory = client.app.state.session_factory
    with factory() as db:
        for index in range(55):
            _seed(
                db,
                entity="material" if index % 5 else "ticket",
                action="material.updated" if index % 5 else "ticket.created",
                actor_user_id=mda_id if index % 2 else None,
                after={"index": index},
                created_at=base + timedelta(minutes=index),
            )
        db.commit()

    # Actor filter by UUID, phone and case-insensitive name substring.
    for value in (mda_id, MDA_PHONE, "mw14 MDA"):
        response = client.get(
            "/v1/audit",
            params={"actor": value, "entity": "material", "limit": 200},
            headers=sys,
        )
        assert response.status_code == 200, (value, response.text)
        items = response.json()["items"]
        assert len(items) == 22
        assert all(item["actor_user_id"] == mda_id for item in items)
    # MDA actor filter also respects the MDA entity scope (ticket rows hidden).
    mda_actor = client.get(
        "/v1/audit",
        params={"actor": MDA_PHONE, "entity": "material", "limit": 200},
        headers=mda,
    )
    assert mda_actor.status_code == 200, mda_actor.text
    assert len(mda_actor.json()["items"]) == 22
    assert all(
        item["entity"] != "ticket" for item in mda_actor.json()["items"]
    )
    no_match = client.get(
        "/v1/audit", params={"actor": "nobody-matches"}, headers=mda
    )
    assert no_match.status_code == 200, no_match.text
    assert no_match.json()["items"] == []

    # System admin can filter actor name for non-MDA actor rows too.
    sys_rows = client.get(
        "/v1/audit", params={"actor": "MW14 sys", "limit": 200}, headers=sys
    )
    assert sys_rows.status_code == 200, sys_rows.text
    assert sys_rows.json()["items"]
    assert all(
        item["actor_user_id"] == actors["sys"][1]
        for item in sys_rows.json()["items"]
    )

    # Date range filters (UTC) + pagination/filter preservation.
    first = client.get(
        "/v1/audit",
        params={
            "entity": "material",
            "limit": 50,
            "date_from": "2026-12-05T08:00:00Z",
            "date_to": "2026-12-05T08:54:00Z",
        },
        headers=mda,
    )
    assert first.status_code == 200, first.text
    page1 = first.json()
    # 55 rows: 11 ticket (indices 0,5,...50), 44 material rows.
    assert len(page1["items"]) == 44
    assert page1["next_cursor"] is None
    assert all(item["entity"] == "material" for item in page1["items"])
    assert [item["created_at"] for item in page1["items"]] == sorted(
        [item["created_at"] for item in page1["items"]], reverse=True
    )

    seeded_window = {
        "date_from": "2026-12-05T07:59:00Z",
        "date_to": "2026-12-05T09:00:00Z",
    }
    paged = client.get(
        "/v1/audit",
        params={**seeded_window, "limit": 50},
        headers=sys,
    )
    assert paged.status_code == 200, paged.text
    assert len(paged.json()["items"]) == 50
    assert paged.json()["next_cursor"]
    second = client.get(
        "/v1/audit",
        params={
            **seeded_window,
            "limit": 50,
            "cursor": paged.json()["next_cursor"],
        },
        headers=sys,
    )
    assert second.status_code == 200, second.text
    assert len(second.json()["items"]) == 5
    assert second.json()["next_cursor"] is None

    for limit in (100, 200):
        ok = client.get("/v1/audit", params={"limit": limit}, headers=mda)
        assert ok.status_code == 200, ok.text
    assert client.get("/v1/audit", params={"limit": 201}, headers=mda).status_code == 422
    bad_cursor = client.get(
        "/v1/audit", params={"cursor": "bad"}, headers=mda
    )
    assert bad_cursor.status_code == 422, bad_cursor.text
    bad_uuid = client.get(
        "/v1/audit", params={"entity_id": "bad"}, headers=mda
    )
    assert bad_uuid.status_code == 422, bad_uuid.text
    inverted = client.get(
        "/v1/audit",
        params={
            "date_from": "2026-12-06T00:00:00Z",
            "date_to": "2026-12-05T00:00:00Z",
        },
        headers=mda,
    )
    assert inverted.status_code == 422, inverted.text
    assert inverted.json()["fields"][0]["field"] == "date_from"


def test_audit_export_csv_headers_formula_escaping_masking_and_audit(
    client, approved_centre, register_user
) -> None:
    actors = _actors(client, register_user)
    mda, mda_id = actors["mda"]
    sys, sys_id = actors["sys"]
    now = datetime(2026, 12, 6, 12, 0, tzinfo=timezone.utc)
    factory = client.app.state.session_factory
    material_id = uuid.uuid4()
    with factory() as db:
        _seed(
            db,
            entity="material",
            entity_id=str(material_id),
            action="material.updated",
            actor_user_id=mda_id,
            before={
                "unit_price_minor": 12345,
                "gst_rate_bp": 1800,
                "cost_price_minor": 80000,
            },
            after={
                "unit_price_minor": 15000,
                "gst_rate_bp": 2000,
                "cost_price_minor": 90000,
                "phone": "+919700000470",
                "gstin": SYNTHETIC_GSTIN,
            },
            created_at=now,
            request_id="mw14-export-material",
        )
        # Malicious cells starting with each spreadsheet formula prefix.
        for index, dangerous in enumerate(
            (
                "=cmd|' /C calc'!A0",
                "+SUM(1,2)",
                "-2+3",
                "@SUM(1,2)",
                "\t=HACK",
                "\n+CRLF",
                "material.updated\x07evil",
            )
        ):
            _seed(
                db,
                entity="material",
                entity_id=str(material_id),
                action=dangerous,
                actor_user_id=mda_id,
                after={"index": index},
                created_at=now - timedelta(seconds=index + 1),
            )
        db.commit()
        material_count_before = len(db.scalars(select(Material)).all())
        audit_count_before = len(db.scalars(select(AuditLog)).all())

    response = client.get(
        "/v1/audit/export",
        params={"entity": "material"},
        headers=mda,
    )
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    assert "charset=utf-8" in response.headers["content-type"]
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment; filename=")
    assert disposition.endswith('.csv"')
    assert response.headers["cache-control"] == "private, no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "\x07" not in response.text

    header, rows = _parse_csv(response.text)
    assert header == AUDIT_EXPORT_COLUMNS
    # 1 material.updated + 7 malicious rows.
    assert len(rows) == 8

    material_row = next(
        row for row in rows if row["request_id"] == "mw14-export-material"
    )
    assert material_row["entity"] == "material"
    assert material_row["entity_id"] == str(material_id)
    assert material_row["actor_name"] == "MW14 mda"
    assert "master_data_admin" in material_row["actor_role"]
    assert material_row["time_iso"].startswith("2026-12-06T12:00:00")
    after_json = json.loads(material_row["after_masked"])
    assert after_json["unit_price_minor"] == 15000
    assert after_json["gst_rate_bp"] == 2000
    assert after_json["cost_price_minor"] == 90000
    assert "phone" not in after_json
    assert "gstin" not in after_json
    assert "111.11" not in material_row["summary"]

    # Malicious action/summary cells are neutralised with a leading apostrophe.
    by_action = {row["action"].lstrip("'"): row for row in rows}
    for dangerous in (
        "=cmd|' /C calc'!A0",
        "+SUM(1,2)",
        "-2+3",
        "@SUM(1,2)",
        "=HACK",
        "+CRLF",
    ):
        row = by_action[dangerous]
        assert row["action"].startswith("'"), (dangerous, row["action"])
        assert row["action"].lstrip("'").lstrip().startswith(
            dangerous.lstrip("\t\n")[:1]
        )
        assert row["summary"].startswith("'"), (dangerous, row["summary"])
        assert row["action"] != dangerous
    # Control char stripped from the unknown action/summary.
    stripped_row = next(
        row for row in rows if "material.updatedevil" in row["action"]
    )
    assert "\x07" not in stripped_row["action"]

    # Export creates exactly one audit.exported event with filters/count only.
    with factory() as db:
        export_audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "audit.exported",
                AuditLog.actor_user_id == uuid.UUID(mda_id),
            )
        )
        assert export_audit is not None
        assert export_audit.entity == "audit_log"
        assert export_audit.after["row_count"] == 8
        assert export_audit.after["filters"]["entity"] == "material"
        assert "=cmd" not in json.dumps(export_audit.after)
        assert "+919700000470" not in json.dumps(export_audit.after)
        assert len(db.scalars(select(Material)).all()) == material_count_before
        assert len(db.scalars(select(AuditLog)).all()) == audit_count_before + 1

    # audit.exported is visible in the viewer (system admin and MDA).
    visible = client.get(
        "/v1/audit", params={"action": "audit.exported"}, headers=mda
    )
    assert visible.status_code == 200, visible.text
    assert any(
        item["entity"] == "audit_log" for item in visible.json()["items"]
    )

    # System admin export retains sensitive payload fields and sees all rows.
    sys_export = client.get(
        "/v1/audit/export",
        params={"action": "material.updated"},
        headers=sys,
    )
    assert sys_export.status_code == 200, sys_export.text
    _, sys_rows = _parse_csv(sys_export.text)
    sys_material = next(
        row for row in sys_rows if row["request_id"] == "mw14-export-material"
    )
    sys_after = json.loads(sys_material["after_masked"])
    assert sys_after["phone"] == "+919700000470"
    assert sys_after["gstin"] == SYNTHETIC_GSTIN
    assert sys_material["actor_name"] == "MW14 mda"


def test_audit_export_bounds_invalid_filters_and_no_write_methods(
    client, approved_centre, register_user, monkeypatch
) -> None:
    actors = _actors(client, register_user)
    mda = actors["mda"][0]
    inv = actors["inv"][0]
    assert AUDIT_EXPORT_ROW_LIMIT == 10_000
    factory = client.app.state.session_factory
    now = datetime.now(timezone.utc)
    with factory() as db:
        for index in range(6):
            _seed(
                db,
                entity="material",
                action="material.updated",
                after={"index": index},
                created_at=now - timedelta(seconds=index),
            )
        db.commit()

    # Default limit 10,000: the 6 seeded material rows export successfully.
    ok = client.get("/v1/audit/export", params={"entity": "material"}, headers=mda)
    assert ok.status_code == 200, ok.text
    _, rows = _parse_csv(ok.text)
    assert len(rows) == 6

    # Lower the cap to exercise bounded rejection without seeding 10k rows.
    monkeypatch.setattr(inventory_service, "AUDIT_EXPORT_ROW_LIMIT", 5)
    with factory() as db:
        audit_count_before = len(db.scalars(select(AuditLog)).all())
    too_many = client.get("/v1/audit/export", headers=mda)
    assert too_many.status_code == 422, too_many.text
    body = too_many.json()
    assert body["code"] == "AUDIT_EXPORT_TOO_LARGE"
    assert "Narrow the date range or add filters" in body["detail"]
    assert "narrow_date_range" in body["allowed_actions"]
    with factory() as db:
        assert len(db.scalars(select(AuditLog)).all()) == audit_count_before

    # Invalid UUID/date range and disallowed MDA entity are clear 4xx errors.
    bad_uuid = client.get(
        "/v1/audit/export", params={"entity_id": "bad"}, headers=mda
    )
    assert bad_uuid.status_code == 422, bad_uuid.text
    inverted = client.get(
        "/v1/audit/export",
        params={
            "date_from": "2026-12-06T00:00:00Z",
            "date_to": "2026-12-05T00:00:00Z",
        },
        headers=mda,
    )
    assert inverted.status_code == 422, inverted.text
    denied_entity = client.get(
        "/v1/audit/export", params={"entity": "user"}, headers=mda
    )
    assert denied_entity.status_code == 403, denied_entity.text
    assert (
        client.get("/v1/audit/export", headers=inv).status_code == 403
    )
    for method in ("put", "patch", "delete", "post"):
        assert (
            getattr(client, method)("/v1/audit/export", headers=mda).status_code
            == 405
        )


def test_audit_csv_helpers_mask_future_role_and_neutralise_cells() -> None:
    for prefix in ("=", "+", "-", "@", "\t", "\r", "\n"):
        assert _audit_csv_cell(f"{prefix}HACK").startswith("'")
    assert _audit_csv_cell("  =HACK") == "'  =HACK"
    assert "\x00" not in _audit_csv_cell("a\x00b\x07c")
    assert _audit_csv_cell("normal") == "normal"

    row = AuditLog(
        id=uuid.uuid4(),
        entity="material",
        entity_id=uuid.uuid4(),
        action="material.updated",
        actor_user_id=None,
        before={"unit_price_minor": 1000, "gst_rate_bp": 1800, "cost_price_minor": 5000},
        after={
            "unit_price_minor": 2000,
            "gst_rate_bp": 2000,
            "cost_price_minor": 9000,
            "phone": "+919700000471",
            "gstin": SYNTHETIC_GSTIN,
        },
        created_at=datetime.now(timezone.utc),
    )
    hidden = serialize_audit_event(
        row,
        visibility=PricingVisibility(False, False, frozenset()),
        actor=None,
        actor_roles=[],
    )
    csv_text = audit_events_to_csv([hidden])
    header, rows = _parse_csv(csv_text)
    assert header == AUDIT_EXPORT_COLUMNS
    parsed = rows[0]
    after_json = json.loads(parsed["after_masked"])
    assert after_json["unit_price_minor"] is None
    assert after_json["gst_rate_bp"] is None
    assert after_json["cost_price_minor"] is None
    assert "phone" not in after_json
    assert "gstin" not in after_json
    assert "2000" not in parsed["summary"]
    assert "20%" not in parsed["summary"]
    assert "9000" not in csv_text
    assert "+919700000471" not in csv_text
