"""MW-15 / DEC-07: projection drift status + admin-only repair.

Covers:

* honest availability ``projection_status`` (unknown before any check,
  in_sync/stale from last check within 24h TTL, scoped checks, TTL expiry);
* drift detection diff accuracy (on_hand/proposed/condition buckets), filters,
  pagination (limit/offset), missing balance rows + condition-only drift;
* system_admin-only role/workload gates on status and repair; non-admin 403,
  missing actor 401;
* repair reason 10–500, expected_drift_version precondition DRIFT_CHANGED,
  valid repair rewriting only balances (ledger unchanged), before/after diff,
  audit ``inventory.projection_repaired`` visible in MW-11 material history and
  MW-14 /audit, second repair NO_DRIFT_DETECTED, metadata in_sync;
* rollback when audit persistence fails (no partial balance update);
* migration 0038 upgrade/downgrade.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select, update

from app.db.models import (
    AuditLog,
    InventoryBalance,
    InventoryProjectionCheck,
    InventoryTransaction,
)
from app.services import audit as audit_service
from app.services import inventory as inventory_service
from tests.conftest import FIELD_PHONE
from tests.test_mw11_audit_history import (
    _actors as _mw11_actors,
    _history,
    _location,
    _material,
    _opening,
    _patch_material,
)
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

SYS_PHONE = "+919700000475"
MDA_PHONE = "+919700000476"
INV_PHONE = "+919700000477"
BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]


def _users(client, register_user):
    out = {}
    for key, phone, roles in (
        ("sys", SYS_PHONE, ("system_admin",)),
        ("mda", MDA_PHONE, ("master_data_admin",)),
        ("inv", INV_PHONE, ("inventory_user",)),
    ):
        headers, user_id = _register_and_login(
            client,
            register_user,
            phone,
            name=f"MW15 {key}",
            roles=roles,
            key=f"mw15-{key}",
        )
        out[key] = (headers, user_id)
    out["field"] = (_mw11_actors(client, register_user)["field"][0], None)
    return out


def _seed_stock(client, sys_headers, *, code: str, qty: float, key: str):
    location = _location(client, sys_headers, f"{code}-LOC", key=f"{key}-loc")
    material = _material(
        client,
        sys_headers,
        code,
        location["id"],
        key=f"{key}-mat",
        barcode=code,
    )
    _opening(client, sys_headers, material["id"], location["id"], qty, key=f"{key}-open")
    return location, material


def _plant_drift(
    client,
    material_id: str,
    *,
    on_hand: float | None = None,
    proposed_signed: float | None = None,
    new_quantity: float | None = None,
    used_quantity: float | None = None,
) -> None:
    values: dict[str, Decimal] = {}
    if on_hand is not None:
        values["on_hand"] = Decimal(str(on_hand))
    if proposed_signed is not None:
        values["proposed_signed"] = Decimal(str(proposed_signed))
    if new_quantity is not None:
        values["new_quantity"] = Decimal(str(new_quantity))
    if used_quantity is not None:
        values["used_quantity"] = Decimal(str(used_quantity))
    factory = client.app.state.session_factory
    with factory() as db:
        db.execute(
            update(InventoryBalance)
            .where(InventoryBalance.material_id == uuid.UUID(material_id))
            .values(**values)
        )
        db.commit()


def _status(client, headers, **params):
    return client.get("/v1/inventory/projection-status", params=params, headers=headers)


def _repair(client, headers, payload: dict):
    return client.post(
        "/v1/inventory/projection-repair", json=payload, headers=headers
    )


def test_projection_status_unknown_then_in_sync_and_ttl(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    sys = users["sys"][0]
    inv = users["inv"][0]
    location, material = _seed_stock(
        client, sys, code="MW15-SYNC", qty=5, key="mw15-sync"
    )

    # Availability is honest before any check: unknown, no false in_sync.
    availability = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=inv,
    )
    assert availability.status_code == 200, availability.text
    assert availability.json()["projection_status"] == "unknown"
    assert availability.json()["projection_checked_at"] is None
    detail = client.get("/v1/materials/by-barcode/MW15-SYNC", headers=inv)
    assert detail.status_code == 200, detail.text
    assert detail.json()["projection_status"] == "unknown"

    checked = _status(client, sys)
    assert checked.status_code == 200, checked.text
    body = checked.json()
    assert body["in_sync"] is True
    assert body["projection_status"] == "in_sync"
    assert body["drift_count"] == 0
    assert body["items"] == []
    assert body["checked_materials"] == 1
    assert body["checked_pairs"] == 1
    assert body["checked_at"]
    assert body["drift_version"]
    assert body["next_offset"] is None

    availability = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=inv,
    )
    assert availability.json()["projection_status"] == "in_sync"
    assert availability.json()["projection_checked_at"] is not None
    detail = client.get("/v1/materials/by-barcode/MW15-SYNC", headers=inv)
    assert detail.status_code == 200, detail.text
    assert detail.json()["projection_status"] == "in_sync"

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.scalar(
            select(InventoryProjectionCheck).where(
                InventoryProjectionCheck.scope_key == "global"
            )
        )
        assert row is not None
        assert row.in_sync is True
        assert row.drift_count == 0
        assert row.checked_materials == 1
        assert row.drift_version == body["drift_version"]

    # Older than TTL (24h): status becomes unknown again, never a false in_sync.
    with factory() as db:
        row = db.scalar(select(InventoryProjectionCheck))
        assert row is not None
        row.checked_at = datetime.now(timezone.utc) - timedelta(hours=25)
        db.commit()
    stale_ttl = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=inv,
    )
    assert stale_ttl.json()["projection_status"] == "unknown"
    assert stale_ttl.json()["projection_checked_at"] is None


def test_drift_detection_diff_shape_filters_and_pagination(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    sys = users["sys"][0]
    loc_a, mat_a = _seed_stock(client, sys, code="MW15-A", qty=4, key="mw15-a")
    loc_b, mat_b = _seed_stock(client, sys, code="MW15-B", qty=7, key="mw15-b")
    _plant_drift(
        client,
        mat_a["id"],
        on_hand=99,
        proposed_signed=-1,
        new_quantity=2,
        used_quantity=3,
    )
    checked = _status(client, sys)
    assert checked.status_code == 200, checked.text
    body = checked.json()
    assert body["in_sync"] is False
    assert body["projection_status"] == "stale"
    assert body["drift_count"] == 1
    assert body["checked_materials"] == 2
    assert body["checked_pairs"] == 2
    item = body["items"][0]
    assert item["material_id"] == mat_a["id"]
    assert item["material_code"] == "MW15-A"
    assert item["location_id"] == loc_a["id"]
    assert item["location_code"] == "MW15-A-LOC"
    assert item["balance_on_hand"] == 99.0
    assert item["ledger_on_hand"] == 4.0
    assert item["balance_proposed"] == -1.0
    assert item["ledger_proposed"] == 0.0
    assert item["balance_new_quantity"] == 2.0
    assert item["ledger_new_quantity"] == 4.0
    assert item["balance_used_quantity"] == 3.0
    assert item["ledger_used_quantity"] == 0.0
    assert item["difference"] == -95.0
    field_names = {entry["field"] for entry in item["fields"]}
    assert field_names == {
        "on_hand",
        "proposed_signed",
        "new_quantity",
        "used_quantity",
    }
    on_hand_diff = next(
        entry for entry in item["fields"] if entry["field"] == "on_hand"
    )
    assert on_hand_diff == {
        "field": "on_hand",
        "balance": 99.0,
        "ledger": 4.0,
        "difference": -95.0,
    }

    # Availability shows stale; scoped check on the clean material returns
    # in_sync for that material only and overrides the older global stale row.
    avail_a = client.get(
        "/v1/inventory/availability",
        params={"material_id": mat_a["id"]},
        headers=sys,
    )
    assert avail_a.json()["projection_status"] == "stale"
    clean_b = _status(client, sys, material_id=mat_b["id"])
    assert clean_b.status_code == 200, clean_b.text
    assert clean_b.json()["in_sync"] is True
    assert clean_b.json()["checked_materials"] == 1
    assert clean_b.json()["items"] == []
    avail_b = client.get(
        "/v1/inventory/availability",
        params={"material_id": mat_b["id"]},
        headers=sys,
    )
    assert avail_b.json()["projection_status"] == "in_sync"
    avail_a = client.get(
        "/v1/inventory/availability",
        params={"material_id": mat_a["id"]},
        headers=sys,
    )
    assert avail_a.json()["projection_status"] == "stale"

    # Location filter + material+location scope.
    by_loc = _status(client, sys, location_id=loc_b["id"])
    assert by_loc.status_code == 200, by_loc.text
    assert by_loc.json()["in_sync"] is True
    assert by_loc.json()["checked_materials"] == 1
    by_pair = _status(
        client, sys, material_id=mat_a["id"], location_id=loc_a["id"]
    )
    assert by_pair.json()["drift_count"] == 1

    # Add a second drifted pair and verify bounded pagination.
    _plant_drift(client, mat_b["id"], on_hand=50)
    page1 = _status(client, sys, limit=1, offset=0)
    assert page1.status_code == 200, page1.text
    body1 = page1.json()
    assert body1["drift_count"] == 2
    assert len(body1["items"]) == 1
    assert body1["next_offset"] == 1
    page2 = _status(client, sys, limit=1, offset=1)
    assert page2.status_code == 200, page2.text
    body2 = page2.json()
    assert len(body2["items"]) == 1
    assert body2["next_offset"] is None
    assert body2["items"][0]["material_id"] == mat_b["id"]
    assert body1["items"][0]["material_id"] == mat_a["id"]
    # A different drift state produces a different drift_version.
    assert body1["drift_version"] != body["drift_version"]


def test_projection_status_handles_missing_balance_and_bucket_only_drift(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    sys = users["sys"][0]
    location, material = _seed_stock(
        client, sys, code="MW15-MISSING", qty=5, key="mw15-missing"
    )
    factory = client.app.state.session_factory
    with factory() as db:
        # Condition bucket drift only (on_hand matches ledger).
        db.execute(
            update(InventoryBalance)
            .where(InventoryBalance.material_id == uuid.UUID(material["id"]))
            .values(new_quantity=Decimal("1"))
        )
        db.commit()
    bucket = _status(client, sys, material_id=material["id"])
    assert bucket.status_code == 200, bucket.text
    body = bucket.json()
    assert body["drift_count"] == 1
    item = body["items"][0]
    assert item["balance_on_hand"] == 5.0
    assert item["ledger_on_hand"] == 5.0
    assert item["difference"] == 0.0
    assert {entry["field"] for entry in item["fields"]} == {"new_quantity"}
    assert item["balance_new_quantity"] == 1.0
    assert item["ledger_new_quantity"] == 5.0

    # Missing projection row (ledger has approved opening, balance row deleted).
    with factory() as db:
        row = db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(material["id"])
            )
        )
        assert row is not None
        db.delete(row)
        db.commit()
    missing = _status(client, sys, material_id=material["id"])
    assert missing.status_code == 200, missing.text
    missing_item = missing.json()["items"][0]
    assert missing_item["balance_on_hand"] == 0.0
    assert missing_item["ledger_on_hand"] == 5.0
    assert missing_item["difference"] == 5.0
    assert {entry["field"] for entry in missing_item["fields"]} == {"on_hand", "new_quantity"}

    # Repair recreates the missing projection row from the ledger.
    repaired = _repair(
        client,
        sys,
        {
            "material_id": material["id"],
            "location_id": location["id"],
            "reason": "Rebuild missing projection row from immutable ledger",
            "expected_drift_version": missing.json()["drift_version"],
        },
    )
    assert repaired.status_code == 200, repaired.text
    assert repaired.json()["corrected_balances"] == 1
    after = _status(client, sys, material_id=material["id"])
    assert after.json()["in_sync"] is True


def test_repair_role_gates_reason_precondition_success_audit_and_history(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    sys, sys_id = users["sys"]
    mda = users["mda"][0]
    inv = users["inv"][0]
    field = users["field"][0]
    location, material = _seed_stock(
        client, sys, code="MW15-REPAIR", qty=4, key="mw15-repair"
    )
    _plant_drift(client, material["id"], on_hand=99)

    # Role gates: non-admin denied; workload without actor rejected.
    for headers in (mda, inv, field):
        denied = _status(client, headers)
        assert denied.status_code == 403, denied.text
        assert denied.json()["code"] == "FORBIDDEN"
        denied_repair = _repair(
            client,
            headers,
            {"reason": "Attempted repair by a non-admin role user"},
        )
        assert denied_repair.status_code == 403, denied_repair.text
    missing = _status(client, _workload_headers())
    assert missing.status_code == 401, missing.text
    assert missing.json()["code"] == "ACTOR_REQUIRED"
    missing_repair = _repair(
        client,
        _workload_headers(),
        {"reason": "Workload caller without an actor identity"},
    )
    assert missing_repair.status_code == 401, missing_repair.text
    workload_check = _status(client, _workload_headers(SYS_PHONE))
    assert workload_check.status_code == 200, workload_check.text
    assert workload_check.json()["drift_count"] == 1
    workload_inv = _status(client, _workload_headers(INV_PHONE))
    assert workload_inv.status_code == 403, workload_inv.text

    checked = _status(client, sys, material_id=material["id"]).json()
    drift_version = checked["drift_version"]
    assert checked["drift_count"] == 1

    # Reason bounds (server-side trim 10–500).
    for bad_reason in ("", "   ", "short", "x" * 501):
        bad = _repair(
            client,
            sys,
            {
                "material_id": material["id"],
                "reason": bad_reason,
                "expected_drift_version": drift_version,
            },
        )
        assert bad.status_code == 422, (bad_reason, bad.text)
        if bad_reason != "x" * 501:
            assert bad.json()["code"] == "VALIDATION_FAILED"
            assert bad.json()["fields"][0]["field"] == "reason"
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(AuditLog).where(
                    AuditLog.action == "inventory.projection_repaired"
                )
            )
            is None
        )

    # Drift changed since check: precondition fails with DRIFT_CHANGED.
    changed = _repair(
        client,
        sys,
        {
            "material_id": material["id"],
            "reason": "Repairing drifted projection after check",
            "expected_drift_version": "stale-version-from-an-earlier-check",
        },
    )
    assert changed.status_code == 409, changed.text
    assert changed.json()["code"] == "DRIFT_CHANGED"
    assert "run_projection_check" in changed.json()["allowed_actions"]
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(InventoryBalance).where(
                    InventoryBalance.material_id == uuid.UUID(material["id"])
                )
            ).on_hand
            == Decimal("99.000")
        )
        assert (
            db.scalar(
                select(AuditLog).where(
                    AuditLog.action == "inventory.projection_repaired"
                )
            )
            is None
        )

    # Snapshot ledger rows before repair to prove they are never changed.
    factory = client.app.state.session_factory
    with factory() as db:
        ledger_before = [
            (row.id, row.status.value, row.quantity, row.transaction_type.value)
            for row in db.scalars(
                select(InventoryTransaction)
                .where(
                    InventoryTransaction.material_id == uuid.UUID(material["id"])
                )
                .order_by(InventoryTransaction.id)
            ).all()
        ]
    reason = "Rebuild balances after simulated projection corruption"
    repaired = _repair(
        client,
        sys,
        {
            "material_id": material["id"],
            "reason": reason,
            "expected_drift_version": drift_version,
        },
    )
    assert repaired.status_code == 200, repaired.text
    body = repaired.json()
    assert body["repaired"] is True
    assert body["ledger_changed"] is False
    assert body["before_drift_count"] == 1
    assert body["after_drift_count"] == 0
    assert body["corrected_balances"] == 1
    assert body["recomputed_balances"] == 1
    assert body["reason"] == reason
    assert body["scope"]["material_id"] == material["id"]
    assert body["before"][0]["balance_on_hand"] == 99.0
    assert body["before"][0]["ledger_on_hand"] == 4.0
    assert body["after"] == []
    assert body["drift_version_after"]

    with factory() as db:
        balance = db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(material["id"])
            )
        )
        assert balance is not None
        assert Decimal(balance.on_hand) == Decimal("4")
        assert Decimal(balance.proposed_signed) == Decimal("0")
        assert Decimal(balance.new_quantity) == Decimal("4")
        assert Decimal(balance.used_quantity) == Decimal("0")
        ledger_after = [
            (row.id, row.status.value, row.quantity, row.transaction_type.value)
            for row in db.scalars(
                select(InventoryTransaction)
                .where(
                    InventoryTransaction.material_id == uuid.UUID(material["id"])
                )
                .order_by(InventoryTransaction.id)
            ).all()
        ]
        assert ledger_after == ledger_before
        repaired_audits = db.scalars(
            select(AuditLog).where(
                AuditLog.action == "inventory.projection_repaired",
                AuditLog.entity_id == uuid.UUID(material["id"]),
            )
        ).all()
        assert len(repaired_audits) == 1
        audit_row = repaired_audits[0]
        assert audit_row.entity == "inventory_balance"
        assert str(audit_row.actor_user_id) == sys_id
        assert audit_row.request_id
        assert audit_row.before["drift_count"] == 1
        assert audit_row.before["differences"][0]["balance_on_hand"] == 99.0
        assert audit_row.after["reason"] == reason
        assert audit_row.after["ledger_changed"] is False
        assert audit_row.after["corrected_balances"] == 1
        assert audit_row.after["scope"]["material_id"] == material["id"]
        meta = db.scalar(
            select(InventoryProjectionCheck).where(
                InventoryProjectionCheck.scope_key
                == f"material:{material['id']}"
            )
        )
        assert meta is not None
        assert meta.in_sync is True
        assert meta.drift_count == 0

    # Subsequent check and availability are in sync.
    rechecked = _status(client, sys, material_id=material["id"])
    assert rechecked.status_code == 200, rechecked.text
    assert rechecked.json()["in_sync"] is True
    assert rechecked.json()["drift_count"] == 0
    availability = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=sys,
    )
    assert availability.json()["projection_status"] == "in_sync"

    # Audit event visible in MW-11 material history and MW-14 global audit.
    history = _history(client, sys, "material", material["id"])
    repaired_history = [
        item
        for item in history["items"]
        if item["action"] == "inventory.projection_repaired"
    ]
    assert len(repaired_history) == 1
    assert repaired_history[0]["entity"] == "inventory_balance"
    assert "Projection repaired" in repaired_history[0]["summary"]
    assert "ledger unchanged" in repaired_history[0]["summary"]
    assert reason in repaired_history[0]["summary"]
    global_audit = client.get(
        "/v1/audit",
        params={"action": "inventory.projection_repaired"},
        headers=sys,
    )
    assert global_audit.status_code == 200, global_audit.text
    assert len(global_audit.json()["items"]) == 1

    # Second repair sees no drift: 409 NO_DRIFT_DETECTED, no new audit row.
    second = _repair(
        client,
        sys,
        {
            "material_id": material["id"],
            "reason": "Second repair attempt after balances are in sync",
        },
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "NO_DRIFT_DETECTED"
    assert "run_projection_check" in second.json()["allowed_actions"]
    with factory() as db:
        assert (
            len(
                db.scalars(
                    select(AuditLog).where(
                        AuditLog.action == "inventory.projection_repaired"
                    )
                ).all()
            )
            == 1
        )


def test_location_scope_repair_and_rollback_on_audit_failure(
    client, approved_centre, register_user, monkeypatch
) -> None:
    users = _users(client, register_user)
    sys = users["sys"][0]
    loc_a, mat_a = _seed_stock(client, sys, code="MW15-LA", qty=2, key="mw15-la")
    loc_b, mat_b = _seed_stock(client, sys, code="MW15-LB", qty=6, key="mw15-lb")
    _plant_drift(client, mat_a["id"], on_hand=40)
    _plant_drift(client, mat_b["id"], on_hand=60)
    checked = _status(client, sys).json()
    assert checked["drift_count"] == 2

    # Location scope repairs only the chosen location.
    loc_check = _status(client, sys, location_id=loc_a["id"]).json()
    assert loc_check["drift_count"] == 1
    repaired = _repair(
        client,
        sys,
        {
            "location_id": loc_a["id"],
            "reason": "Repair balances for one location after check",
            "expected_drift_version": loc_check["drift_version"],
        },
    )
    assert repaired.status_code == 200, repaired.text
    assert repaired.json()["corrected_balances"] == 1
    with client.app.state.session_factory() as db:
        bal_a = db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(mat_a["id"])
            )
        )
        bal_b = db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(mat_b["id"])
            )
        )
        assert Decimal(bal_a.on_hand) == Decimal("2")
        assert Decimal(bal_b.on_hand) == Decimal("60")  # untouched drift

    # Rollback when audit persistence fails: no partial balance rewrite.
    _plant_drift(client, mat_b["id"], on_hand=60)
    with_before = _status(client, sys, material_id=mat_b["id"]).json()
    assert with_before["drift_count"] == 1
    original_record = audit_service.record

    def failing_record(*args, **kwargs):
        if kwargs.get("action") == "inventory.projection_repaired":
            raise RuntimeError("audit persistence failed")
        return original_record(*args, **kwargs)

    monkeypatch.setattr(audit_service, "record", failing_record)
    with client.app.state.session_factory() as db:
        try:
            inventory_service.repair_projection(
                db,
                actor=db.get(
                    __import__("app.db.models", fromlist=["User"]).User,
                    uuid.UUID(users["sys"][1]),
                ),
                reason="Rollback test when audit write fails",
                material_id=uuid.UUID(mat_b["id"]),
                expected_drift_version=with_before["drift_version"],
            )
        except RuntimeError:
            pass
        else:
            raise AssertionError("repair should have raised on audit failure")
    monkeypatch.setattr(audit_service, "record", original_record)
    with client.app.state.session_factory() as db:
        bal_b = db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(mat_b["id"])
            )
        )
        assert Decimal(bal_b.on_hand) == Decimal("60")
        assert (
            db.scalar(
                select(AuditLog).where(
                    AuditLog.action == "inventory.projection_repaired",
                    AuditLog.entity_id == uuid.UUID(mat_b["id"]),
                )
            )
            is None
        )
        # Metadata was not marked in_sync by the failed attempt.
        meta = db.scalar(
            select(InventoryProjectionCheck).where(
                InventoryProjectionCheck.scope_key
                == f"material:{mat_b['id']}"
            )
        )
        assert meta is not None and meta.in_sync is False


def test_migration_0038_projection_checks_table(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "migration-0038.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0037")
    engine = create_engine(url)
    try:
        assert "inventory_projection_checks" not in inspect(engine).get_table_names()
        command.upgrade(config, "head")
        inspector = inspect(engine)
        assert "inventory_projection_checks" in inspector.get_table_names()
        columns = {
            col["name"]: col
            for col in inspector.get_columns("inventory_projection_checks")
        }
        assert {
            "scope_key",
            "material_id",
            "location_id",
            "checked_at",
            "in_sync",
            "drift_count",
            "checked_materials",
            "drift_version",
        } <= set(columns)
        uniques = inspector.get_unique_constraints("inventory_projection_checks")
        assert any(
            set(unique["column_names"]) == {"scope_key"} for unique in uniques
        )
        indexes = {
            index["name"]
            for index in inspector.get_indexes("inventory_projection_checks")
        }
        assert "ix_inventory_projection_checks_scope_key" in indexes
        command.downgrade(config, "0037")
        assert (
            "inventory_projection_checks"
            not in inspect(engine).get_table_names()
        )
    finally:
        engine.dispose()
