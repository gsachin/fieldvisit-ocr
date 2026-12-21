"""MW-08 / DEC-03: minimum-level alerts with per-location thresholds.

Covers:

* effective minimum (location override > material global > none);
* strict status boundaries (no minimum, available <= 0, available < min,
  available == min, minimum 0);
* reorder quantity and pending incoming separately from available;
* per-location overrides API/list/audit/validation/inactive history;
* stock_status filter + stock-summary counts consistent with availability;
* balance projection optional threshold fields;
* migration 0035.
"""

from __future__ import annotations

import uuid

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select

from app.db.models import AuditLog, MaterialLocationMinimum
from tests.conftest import ADMIN_PHONE
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

INV_A_PHONE = "+919700000480"
INV_B_PHONE = "+919700000481"
RM_PHONE = "+919700000482"
BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]


def _users(client, register_user):
    users = {}
    for key, phone, roles in (
        ("inv_a", INV_A_PHONE, ("inventory_user",)),
        ("inv_b", INV_B_PHONE, ("inventory_user",)),
        ("rm", RM_PHONE, ("reporting_manager",)),
    ):
        headers, user_id = _register_and_login(
            client, register_user, phone, name=f"MW08 {key}", roles=roles, key=f"mw08-{key}"
        )
        users[key] = (headers, user_id)
    return users


def _location(
    client,
    headers,
    code: str,
    *,
    key: str,
    kind: str = "stores",
    warehouse_location_id: str | None = None,
):
    body: dict[str, object] = {"code": code, "name": code, "kind": kind}
    if warehouse_location_id:
        body["warehouse_location_id"] = warehouse_location_id
    response = client.post(
        "/v1/stock-locations",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    headers,
    code: str,
    *,
    location_id: str | None = None,
    minimum_level: float | None = None,
    key: str,
):
    body: dict[str, object] = {"code": code, "name": code, "unit": "pcs"}
    if location_id:
        body["default_location_id"] = location_id
    if minimum_level is not None:
        body["minimum_level"] = minimum_level
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _opening(
    client,
    headers,
    material_id: str,
    location_id: str,
    quantity: float,
    *,
    key: str,
):
    response = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": quantity,
            "condition": "new",
            "reason": "Opening stock at go-live",
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _availability(client, headers, **params) -> list[dict]:
    response = client.get("/v1/inventory/availability", params=params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["items"]


def _row(client, headers, material_id: str, location_id: str) -> dict:
    rows = _availability(
        client,
        headers,
        material_id=material_id,
        location_id=location_id,
        include_inactive="true",
    )
    assert rows, (material_id, location_id)
    return rows[0]


def _set_override(client, headers, material_id: str, location_id: str, value):
    return client.put(
        f"/v1/materials/{material_id}/location-minimums/{location_id}",
        json={"minimum_level": value},
        headers=headers,
    )


def test_global_minimum_boundaries_reorder_pending_incoming_and_holds(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    location = _location(client, headers, "MW08-CENTRAL", key="mw08-central")
    material = _material(
        client,
        headers,
        "MW08-GLOBAL",
        location_id=location["id"],
        minimum_level=5,
        key="mw08-global-mat",
    )

    # Validation step 1: zero stock, min 5 -> out_of_stock, reorder 5.
    zero = _row(client, headers, material["id"], location["id"])
    assert zero["stock_status"] == "out_of_stock"
    assert zero["effective_minimum"] == 5.0
    assert zero["minimum_level"] == 5.0
    assert zero["minimum_source"] == "material"
    assert zero["reorder_quantity"] == 5.0
    assert zero["incoming_pending"] == 0.0

    summary = client.get("/v1/inventory/stock-summary", headers=headers)
    assert summary.status_code == 200, summary.text
    body = summary.json()
    assert body["out_of_stock"] >= 1
    assert body["low_stock"] == body["below_minimum"] + body["out_of_stock"]
    assert body["reorder_total"] >= 5.0

    # Validation step 2: available == minimum (5) is in_stock (strict <).
    _opening(client, inv_a, material["id"], location["id"], 5, key="mw08-open-5")
    at_min = _row(client, headers, material["id"], location["id"])
    assert at_min["available"] == 5.0
    assert at_min["stock_status"] == "in_stock"
    assert at_min["reorder_quantity"] == 0.0

    # Validation step 3: hold 1 -> available 4 < 5 -> below_minimum, reorder 1.
    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
            "source_type": "manual",
        },
        headers={**inv_a, "Idempotency-Key": "mw08-hold"},
    )
    assert hold.status_code == 201, hold.text
    below = _row(client, headers, material["id"], location["id"])
    assert below["available"] == 4.0
    assert below["stock_status"] == "below_minimum"
    assert below["reorder_quantity"] == 1.0

    # Validation step 6: pending incoming (proposed increase) is shown
    # separately and does NOT increase available/status until approved.
    proposed = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "direction": "increase",
            "quantity": 1,
            "reason": "Replenishment receipt awaiting approval",
        },
        headers={**inv_a, "Idempotency-Key": "mw08-pending-inc"},
    )
    assert proposed.status_code == 201, proposed.text
    pending = _row(client, headers, material["id"], location["id"])
    assert pending["available"] == 4.0
    assert pending["incoming_pending"] == 1.0
    assert pending["stock_status"] == "below_minimum"
    assert pending["reorder_quantity"] == 1.0
    approved = client.post(
        f"/v1/inventory/transactions/{proposed.json()['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Counted the new stock.",
            "reviewer_phone": INV_B_PHONE,
        },
        headers={**inv_b, "Idempotency-Key": "mw08-pending-inc-ok"},
    )
    assert approved.status_code == 200, approved.text
    after = _row(client, headers, material["id"], location["id"])
    assert after["on_hand"] == 6.0
    assert after["incoming_pending"] == 0.0
    assert after["available"] == 5.0
    assert after["stock_status"] == "in_stock"
    assert after["reorder_quantity"] == 0.0

    # Pending outgoing already reduces available and affects status.
    outgoing = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "direction": "decrease",
            "quantity": 2,
            "reason": "Physical count correction confirmed by store",
        },
        headers={**inv_a, "Idempotency-Key": "mw08-pending-out"},
    )
    assert outgoing.status_code == 201, outgoing.text
    out_row = _row(client, headers, material["id"], location["id"])
    assert out_row["proposed"] == 2.0
    assert out_row["available"] == 3.0
    assert out_row["stock_status"] == "below_minimum"
    assert out_row["reorder_quantity"] == 2.0


def test_per_location_overrides_effective_minimum_and_no_minimum_rules(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    central = _location(client, headers, "MW08-STORE", key="mw08-store")
    van_a = _location(
        client,
        headers,
        "MW08-VAN-A",
        key="mw08-van-a",
        kind="van",
        warehouse_location_id=central["id"],
    )
    van_b = _location(
        client,
        headers,
        "MW08-VAN-B",
        key="mw08-van-b",
        kind="van",
        warehouse_location_id=central["id"],
    )
    material = _material(
        client,
        headers,
        "MW08-OVERRIDE",
        location_id=van_b["id"],
        minimum_level=5,
        key="mw08-override-mat",
    )

    set_override = _set_override(
        client, inv_a, material["id"], van_a["id"], 2
    )
    assert set_override.status_code == 200, set_override.text
    assert set_override.json()["minimum_level"] == 2.0
    assert set_override.json()["location_code"] == "MW08-VAN-A"

    listed = client.get(
        f"/v1/materials/{material['id']}/location-minimums", headers=inv_a
    )
    assert listed.status_code == 200, listed.text
    assert [(item["location_code"], item["minimum_level"]) for item in listed.json()["items"]] == [
        ("MW08-VAN-A", 2.0)
    ]

    # Validation step 4: empty van A uses location min 2; empty van B falls
    # back to global min 5; both are visible and flagged independently.
    rows = _availability(
        client,
        headers,
        material_id=material["id"],
        include_inactive="true",
    )
    by_loc = {row["location_code"]: row for row in rows}
    assert by_loc["MW08-VAN-A"]["stock_status"] == "out_of_stock"
    assert by_loc["MW08-VAN-A"]["effective_minimum"] == 2.0
    assert by_loc["MW08-VAN-A"]["minimum_level"] == 2.0
    assert by_loc["MW08-VAN-A"]["minimum_source"] == "location"
    assert by_loc["MW08-VAN-A"]["reorder_quantity"] == 2.0
    assert by_loc["MW08-VAN-B"]["stock_status"] == "out_of_stock"
    assert by_loc["MW08-VAN-B"]["effective_minimum"] == 5.0
    assert by_loc["MW08-VAN-B"]["minimum_source"] == "material"
    assert by_loc["MW08-VAN-B"]["reorder_quantity"] == 5.0

    # Validation step 5: no threshold (null) -> no_minimum_set, excluded from
    # low-stock filter/count; min 0 at zero -> out_of_stock with reorder 0.
    no_min = _material(
        client, headers, "MW08-NOMIN", location_id=central["id"], key="mw08-nomin"
    )
    no_min_row = _row(client, headers, no_min["id"], central["id"])
    assert no_min_row["effective_minimum"] is None
    assert no_min_row["minimum_level"] is None
    assert no_min_row["minimum_source"] == "none"
    assert no_min_row["stock_status"] == "no_minimum_set"
    assert no_min_row["reorder_quantity"] == 0.0
    no_min_low = _availability(
        client,
        headers,
        material_id=no_min["id"],
        stock_status="low",
    )
    assert no_min_low == []

    zero_min = _material(
        client,
        headers,
        "MW08-ZEROMIN",
        location_id=central["id"],
        minimum_level=0,
        key="mw08-zeromin",
    )
    zero_min_row = _row(client, headers, zero_min["id"], central["id"])
    assert zero_min_row["effective_minimum"] == 0.0
    assert zero_min_row["stock_status"] == "out_of_stock"
    assert zero_min_row["reorder_quantity"] == 0.0
    _opening(client, inv_a, zero_min["id"], central["id"], 1, key="mw08-zeromin-open")
    in_stock = _row(client, headers, zero_min["id"], central["id"])
    assert in_stock["stock_status"] == "in_stock"

    # Clearing an override returns to the global fallback; audit records the
    # before/after threshold change.
    clear = _set_override(client, inv_a, material["id"], van_a["id"], None)
    assert clear.status_code == 200, clear.text
    assert clear.json()["minimum_level"] is None
    # A cleared override has no row until stock exists (no global zero sweep
    # beyond default locations); once stocked, the global minimum applies.
    assert _availability(
        client,
        headers,
        material_id=material["id"],
        location_id=van_a["id"],
        include_inactive="true",
    ) == []
    _opening(client, inv_a, material["id"], van_a["id"], 1, key="mw08-van-a-open")
    fallback = _row(client, headers, material["id"], van_a["id"])
    assert fallback["minimum_source"] == "material"
    assert fallback["minimum_level"] == 5.0
    assert fallback["effective_minimum"] == 5.0
    assert fallback["stock_status"] == "below_minimum"
    assert fallback["reorder_quantity"] == 4.0
    with client.app.state.session_factory() as db:
        audits = db.scalars(
            select(AuditLog).where(
                AuditLog.action == "material.location_minimum_changed",
                AuditLog.entity_id == uuid.UUID(material["id"]),
            )
        ).all()
        assert len(audits) == 2
        assert audits[0].before["minimum_level"] is None
        assert audits[0].after["minimum_level"] == 2.0
        assert audits[1].before["minimum_level"] == 2.0
        assert audits[1].after["minimum_level"] is None
        assert (
            db.scalar(
                select(MaterialLocationMinimum).where(
                    MaterialLocationMinimum.material_id
                    == uuid.UUID(material["id"])
                )
            )
            is None
        )


def test_override_validation_roles_and_inactive_location_history(
    client, headers, approved_centre, register_user, mobile_headers
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    rm = users["rm"][0]
    central = _location(client, headers, "MW08-VAL-SRC", key="mw08-val-src")
    van = _location(
        client,
        headers,
        "MW08-VAL-VAN",
        key="mw08-val-van",
        kind="van",
        warehouse_location_id=central["id"],
    )
    material = _material(
        client,
        headers,
        "MW08-VAL-MAT",
        location_id=central["id"],
        minimum_level=5,
        key="mw08-val-mat",
    )

    negative = _set_override(client, inv_a, material["id"], van["id"], -1)
    assert negative.status_code == 422, negative.text

    missing = client.put(
        f"/v1/materials/{material['id']}/location-minimums/{uuid.uuid4()}",
        json={"minimum_level": 2},
        headers=inv_a,
    )
    assert missing.status_code == 422, missing.text

    unknown_material = _set_override(client, inv_a, str(uuid.uuid4()), van["id"], 2)
    assert unknown_material.status_code == 404, unknown_material.text

    for label, auth in (
        ("field", mobile_headers),
        ("reporting_manager", rm),
    ):
        denied = _set_override(client, auth, material["id"], van["id"], 2)
        assert denied.status_code == 403, (label, denied.text)
        denied_get = client.get(
            f"/v1/materials/{material['id']}/location-minimums", headers=auth
        )
        assert denied_get.status_code == 403, (label, denied_get.text)

    no_actor = client.put(
        f"/v1/materials/{material['id']}/location-minimums/{van['id']}",
        json={"minimum_level": 2},
        headers=_workload_headers(),
    )
    assert no_actor.status_code == 401, no_actor.text

    workload_ok = client.put(
        f"/v1/materials/{material['id']}/location-minimums/{van['id']}",
        json={"minimum_level": 2},
        headers=_workload_headers(INV_A_PHONE),
    )
    assert workload_ok.status_code == 200, workload_ok.text

    # Deactivate the van (no stock/transit): threshold is retained for history
    # but excluded from active evaluation (falls back to material global).
    off = client.patch(
        f"/v1/stock-locations/{van['id']}",
        json={"active": False},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "mw08-deactivate-van",
        },
    )
    assert off.status_code == 200, off.text
    active = _row(client, headers, material["id"], central["id"])
    assert active["minimum_source"] == "material"
    assert active["minimum_level"] == 5.0
    listed = client.get(
        f"/v1/materials/{material['id']}/location-minimums", headers=inv_a
    )
    assert listed.status_code == 200, listed.text
    assert listed.json()["items"][0]["location_active"] is False
    assert listed.json()["items"][0]["minimum_level"] == 2.0

    # Setting a new override on an inactive location is rejected; clearing
    # the retained override remains allowed.
    inactive_set = _set_override(client, inv_a, material["id"], van["id"], 3)
    assert inactive_set.status_code == 422, inactive_set.text
    assert inactive_set.json()["code"] == "LOCATION_INACTIVE"
    inactive_clear = _set_override(client, inv_a, material["id"], van["id"], None)
    assert inactive_clear.status_code == 200, inactive_clear.text


def test_stock_status_filter_summary_and_balances_fields(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    central = _location(client, headers, "MW08-FILT-STORE", key="mw08-filt-store")
    out_material = _material(
        client,
        headers,
        "MW08-FILT-OUT",
        location_id=central["id"],
        minimum_level=5,
        key="mw08-filt-out",
    )
    below_material = _material(
        client,
        headers,
        "MW08-FILT-BELOW",
        location_id=central["id"],
        minimum_level=5,
        key="mw08-filt-below",
    )
    ok_material = _material(
        client,
        headers,
        "MW08-FILT-OK",
        location_id=central["id"],
        minimum_level=2,
        key="mw08-filt-ok",
    )
    none_material = _material(
        client,
        headers,
        "MW08-FILT-NONE",
        location_id=central["id"],
        key="mw08-filt-none",
    )
    _opening(client, inv_a, below_material["id"], central["id"], 3, key="mw08-filt-open-below")
    _opening(client, inv_a, ok_material["id"], central["id"], 2, key="mw08-filt-open-ok")

    def statuses(params: dict) -> set[str]:
        rows = _availability(client, headers, **params)
        return {row["material_code"] for row in rows}

    assert statuses({"stock_status": "out_of_stock"}) >= {"MW08-FILT-OUT"}
    assert "MW08-FILT-BELOW" not in statuses({"stock_status": "out_of_stock"})
    assert statuses({"stock_status": "below_minimum"}) == {"MW08-FILT-BELOW"}
    assert "MW08-FILT-OK" in statuses({"stock_status": "in_stock"})
    assert "MW08-FILT-NONE" in statuses({"stock_status": "no_minimum_set"})
    low = statuses({"stock_status": "low"})
    assert {"MW08-FILT-OUT", "MW08-FILT-BELOW"} <= low
    assert "MW08-FILT-OK" not in low

    invalid = client.get(
        "/v1/inventory/availability",
        params={"stock_status": "unknown"},
        headers=headers,
    )
    assert invalid.status_code == 422, invalid.text

    summary = client.get("/v1/inventory/stock-summary", headers=headers)
    assert summary.status_code == 200, summary.text
    summary_body = summary.json()
    rows = _availability(client, headers, limit="500")
    by_status: dict[str, int] = {
        "below_minimum": 0,
        "out_of_stock": 0,
        "in_stock": 0,
        "no_minimum_set": 0,
    }
    for row in rows:
        by_status[row["stock_status"]] += 1
    for key, count in by_status.items():
        assert summary_body[key] == count, (key, summary_body, by_status)
    assert summary_body["low_stock"] == (
        by_status["below_minimum"] + by_status["out_of_stock"]
    )
    assert abs(
        summary_body["reorder_total"]
        - sum(row["reorder_quantity"] for row in rows)
    ) < 0.001

    filtered_summary = client.get(
        "/v1/inventory/stock-summary",
        params={"material_id": out_material["id"]},
        headers=headers,
    )
    assert filtered_summary.status_code == 200, filtered_summary.text
    assert filtered_summary.json()["out_of_stock"] == 1
    assert filtered_summary.json()["reorder_total"] == 5.0

    balances = client.get(
        "/v1/inventory/balances",
        params={"material_id": below_material["id"], "include_zero": "true"},
        headers=headers,
    )
    assert balances.status_code == 200, balances.text
    balance_row = balances.json()["items"][0]
    assert balance_row["minimum_level"] == 5.0
    assert balance_row["minimum_source"] == "material"
    assert balance_row["stock_status"] == "below_minimum"
    assert balance_row["reorder_quantity"] == 2.0


def test_migration_0035_location_minimums_table(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "migration-0035.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0034")
    engine = create_engine(url)
    try:
        assert "material_location_minimums" not in inspect(engine).get_table_names()
        command.upgrade(config, "head")
        inspector = inspect(engine)
        assert "material_location_minimums" in inspector.get_table_names()
        columns = {
            c["name"]: c
            for c in inspector.get_columns("material_location_minimums")
        }
        assert {"material_id", "location_id", "minimum_level"} <= set(columns)
        assert columns["minimum_level"]["nullable"] is False
        checks = " ".join(
            str(item.get("sqltext", ""))
            for item in inspector.get_check_constraints(
                "material_location_minimums"
            )
        )
        assert "minimum_level >= 0" in checks
        uniques = inspector.get_unique_constraints(
            "material_location_minimums"
        )
        assert any(
            set(unique["column_names"]) == {"material_id", "location_id"}
            for unique in uniques
        )
        command.downgrade(config, "0034")
        assert "material_location_minimums" not in inspect(engine).get_table_names()
    finally:
        engine.dispose()


def test_threshold_change_recomputes_status_and_audits_global_minimum(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    central = _location(client, headers, "MW08-CHG-STORE", key="mw08-chg-store")
    material = _material(
        client,
        headers,
        "MW08-CHG-MAT",
        location_id=central["id"],
        minimum_level=5,
        key="mw08-chg-mat",
    )
    _opening(client, inv_a, material["id"], central["id"], 4, key="mw08-chg-open")
    before = _row(client, headers, material["id"], central["id"])
    assert before["stock_status"] == "below_minimum"
    assert before["reorder_quantity"] == 1.0

    reduced = client.patch(
        f"/v1/materials/{material['id']}",
        json={"minimum_level": 3},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "mw08-chg-min-3",
        },
    )
    assert reduced.status_code == 200, reduced.text
    assert reduced.json()["minimum_level"] == 3.0
    after = _row(client, headers, material["id"], central["id"])
    assert after["stock_status"] == "in_stock"
    assert after["effective_minimum"] == 3.0
    assert after["minimum_source"] == "material"
    assert after["reorder_quantity"] == 0.0

    increased = client.patch(
        f"/v1/materials/{material['id']}",
        json={"minimum_level": 6},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "mw08-chg-min-6",
        },
    )
    assert increased.status_code == 200, increased.text
    again = _row(client, headers, material["id"], central["id"])
    assert again["stock_status"] == "below_minimum"
    assert again["reorder_quantity"] == 2.0

    with client.app.state.session_factory() as db:
        audits = db.scalars(
            select(AuditLog)
            .where(
                AuditLog.action == "material.updated",
                AuditLog.entity_id == uuid.UUID(material["id"]),
            )
            .order_by(AuditLog.created_at)
        ).all()
        assert len(audits) == 2
        assert audits[0].before["minimum_level"] == 5.0
        assert audits[0].after["minimum_level"] == 3.0
        assert audits[1].before["minimum_level"] == 3.0
        assert audits[1].after["minimum_level"] == 6.0
