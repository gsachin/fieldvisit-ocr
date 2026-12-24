"""MW-20 / DEC-01: cycle counts, variance proposals and second-person approval.

Covers:

* session create/start lifecycle, scope selection (all/category/materials,
  inactive exclusion), line snapshot per material/condition, blind default
  hiding expected/variance until submit and blind-off showing live variance;
* autosave/resume line updates, counted-zero vs uncounted, idempotent updates;
* submit with +2/-1 variances creates proposed adjustment rows linked to the
  count session/line with count code reason; stock unchanged until approval;
* self-approval forbidden (SELF_APPROVAL_FORBIDDEN); second inventory user
  approval updates stock and closes session; rejection leaves stock unchanged
  and closes with rejections;
* zero-variance submit closes immediately with no adjustments;
* stale snapshot detection (COUNT_STOCK_CHANGED listing movements), refresh
  clearing affected counts, re-count and successful submit;
* cancel only before submit with reason, closed/submitted immutability and
  recount link to previous closed session;
* per-condition variance math (new decrease/used increase), duplicate
  material/condition safety, ledger/projection stays consistent;
* role gates + workload actor resolution (MW-13), audit lifecycle events,
  migration 0040 upgrade/downgrade.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select

from app.db.models import (
    AuditLog,
    InventoryBalance,
    InventoryTransaction,
    StockCountLine,
    StockCountSession,
)
from app.db.models.enums import InventoryTxnStatus
from app.services import inventory as inventory_service
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

INV1_PHONE = "+919700000601"
INV2_PHONE = "+919700000602"
MDA_PHONE = "+919700000603"
SYS_PHONE = "+919700000604"
WEB_PHONE = "+919700000605"
MGR_PHONE = "+919700000606"
BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]


def _users(client, register_user):
    out = {}
    for key, phone, roles in (
        ("inv1", INV1_PHONE, ("inventory_user",)),
        ("inv2", INV2_PHONE, ("inventory_user",)),
        ("mda", MDA_PHONE, ("master_data_admin",)),
        ("sys", SYS_PHONE, ("system_admin",)),
        ("website", WEB_PHONE, ("website_admin",)),
        ("manager", MGR_PHONE, ("reporting_manager",)),
    ):
        headers, user_id = _register_and_login(
            client,
            register_user,
            phone,
            name=f"MW20 {key}",
            roles=roles,
            key=f"mw20-{key}",
        )
        out[key] = (headers, user_id)
    return out


def _location(client, headers, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": f"{code} store", "kind": "stores"},
        headers={**headers, "Idempotency-Key": f"{key}-loc"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    headers,
    code: str,
    *,
    location_id: str | None = None,
    category: str | None = None,
    active: bool = True,
    key: str,
):
    body: dict[str, object] = {
        "code": code,
        "name": f"{code} part",
        "unit": "pcs",
        "active": active,
    }
    if location_id:
        body["default_location_id"] = location_id
    if category:
        body["category"] = category
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**headers, "Idempotency-Key": f"{key}-mat"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _opening(
    client,
    headers,
    material_id: str,
    location_id: str,
    qty: float,
    *,
    key: str,
    condition: str = "new",
):
    response = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": qty,
            "condition": condition,
            "reason": "Opening stock for cycle count fixture",
        },
        headers={**headers, "Idempotency-Key": f"{key}-open"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _receipt(
    client,
    headers,
    material_id: str,
    location_id: str,
    qty: float,
    *,
    key: str,
):
    response = client.post(
        "/v1/inventory/receipts",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": qty,
            "condition": "new",
            "supplier_name": "Count fixture supplier",
            "grn_reference": f"{key}-GRN",
        },
        headers={**headers, "Idempotency-Key": f"{key}-receipt"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _create_count(
    client,
    headers,
    payload: dict,
    *,
    key: str | None = None,
):
    request_headers = dict(headers)
    if key is not None or "Idempotency-Key" not in request_headers:
        request_headers["Idempotency-Key"] = key or f"mw20-count-{uuid.uuid4()}"
    return client.post(
        "/v1/inventory/counts", json=payload, headers=request_headers
    )


def _start(client, headers, count_id: str):
    return client.post(f"/v1/inventory/counts/{count_id}/start", headers=headers)


def _detail(client, headers, count_id: str):
    return client.get(f"/v1/inventory/counts/{count_id}", headers=headers)


def _patch_line(client, headers, count_id: str, line_id: str, body: dict):
    return client.patch(
        f"/v1/inventory/counts/{count_id}/lines/{line_id}",
        json=body,
        headers=headers,
    )


def _line(session: dict, code: str, condition: str) -> dict:
    return next(
        line
        for line in session["lines"]
        if line["material_code"] == code and line["condition"] == condition
    )


def _submit(client, headers, count_id: str):
    return client.post(f"/v1/inventory/counts/{count_id}/submit", headers=headers)


def _decide(
    client,
    headers,
    transaction_id: str,
    *,
    key: str,
    decision: str = "approve",
    comment: str | None = None,
):
    body: dict[str, object] = {"decision": decision}
    if comment is not None:
        body["comment"] = comment
    return client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def _balance(client, material_id: str, location_id: str) -> InventoryBalance | None:
    with client.app.state.session_factory() as db:
        return db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(material_id),
                InventoryBalance.location_id == uuid.UUID(location_id),
            )
        )


def _audit_actions(client, entity_id: str) -> list[str]:
    with client.app.state.session_factory() as db:
        rows = db.scalars(
            select(AuditLog)
            .where(AuditLog.entity_id == uuid.UUID(entity_id))
            .order_by(AuditLog.created_at, AuditLog.id)
        ).all()
        return [row.action for row in rows]


def test_blind_count_lifecycle_autosave_resume_and_zero_variance_close(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    sys = users["sys"][0]
    location = _location(client, inv1, "MW20-BLIND-LOC", key="mw20-blind")
    material_a = _material(
        client, inv1, "MW20-A", location_id=location["id"], key="mw20-a"
    )
    material_b = _material(
        client, inv1, "MW20-B", location_id=location["id"], key="mw20-b"
    )
    inactive = _material(
        client,
        inv1,
        "MW20-OLD",
        location_id=location["id"],
        active=False,
        key="mw20-old",
    )
    _opening(client, inv1, material_a["id"], location["id"], 5, key="mw20-a-open")

    created = _create_count(
        client,
        inv1,
        {"location_id": location["id"], "scope": {"type": "all"}},
    )
    assert created.status_code == 201, created.text
    session = created.json()
    assert session["status"] == "draft"
    assert session["blind_count"] is True
    assert session["code"].startswith("CNT-")
    assert session["lines"] == []
    assert session["scope"]["type"] == "all"

    started = _start(client, inv1, session["id"])
    assert started.status_code == 200, started.text
    started_body = started.json()
    assert started_body["status"] == "in_progress"
    assert started_body["line_count"] == 4  # A/B x new/used; inactive excluded
    assert {line["material_code"] for line in started_body["lines"]} == {
        "MW20-A",
        "MW20-B",
    }
    assert inactive["id"] not in {
        line["material_id"] for line in started_body["lines"]
    }
    # Blind mode never exposes expected/variance while counting.
    for line in started_body["lines"]:
        assert line["expected_quantity"] is None
        assert line["expected_on_hand"] is None
        assert line["variance_quantity"] is None
        assert line["status"] == "not_counted"
        assert line["counted"] is False
    assert started_body["variance_count"] == 0
    # MDA-233: blind in-progress sessions also suppress match_count (the API
    # returns 0 rather than leaking a real match total before submit).
    assert started_body["match_count"] == 0

    # Autosave / resume: count A new=5, A used=0, B new=0; leave B used uncounted.
    a_new = _line(started_body, "MW20-A", "new")
    a_used = _line(started_body, "MW20-A", "used")
    b_new = _line(started_body, "MW20-B", "new")
    b_used = _line(started_body, "MW20-B", "used")
    patched = _patch_line(
        client, inv1, session["id"], a_new["id"], {"counted_quantity": 5}
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["counted_line_count"] == 1
    assert patched.json()["match_count"] == 0
    assert patched.json()["variance_count"] == 0
    a_new_after = _line(patched.json(), "MW20-A", "new")
    assert a_new_after["counted"] is True
    assert a_new_after["counted_quantity"] == 5
    assert a_new_after["status"] == "counted"
    assert a_new_after["expected_quantity"] is None
    # Idempotent repeat update.
    repeat = _patch_line(
        client, inv1, session["id"], a_new["id"], {"counted_quantity": 5}
    )
    assert repeat.status_code == 200
    assert _line(repeat.json(), "MW20-A", "new")["counted_quantity"] == 5
    # Counted zero explicitly clears uncounted state.
    assert _patch_line(
        client, inv1, session["id"], a_used["id"], {"counted_quantity": 0}
    ).status_code == 200
    assert _patch_line(
        client, inv1, session["id"], b_new["id"], {"counted_quantity": 0}
    ).status_code == 200
    # Marking uncounted then counting again works.
    uncount = _patch_line(
        client, inv1, session["id"], b_new["id"], {"counted": False}
    )
    assert uncount.status_code == 200
    assert _line(uncount.json(), "MW20-B", "new")["counted"] is False
    assert _patch_line(
        client, inv1, session["id"], b_new["id"], {"counted_quantity": 0}
    ).status_code == 200
    # Resume across request.
    resumed = _detail(client, inv1, session["id"]).json()
    assert resumed["counted_line_count"] == 3
    assert _line(resumed, "MW20-A", "new")["counted_quantity"] == 5
    assert _line(resumed, "MW20-B", "used")["status"] == "not_counted"
    assert b_used["id"]

    # Zero-variance submit (uncounted B used excluded) closes immediately.
    submitted = _submit(client, inv1, session["id"])
    assert submitted.status_code == 200, submitted.text
    body = submitted.json()
    assert body["status"] == "closed"
    assert body["submitted_by"] == users["inv1"][1]
    assert body["closed_by"] == users["inv1"][1]
    assert body["submitted_at"] is not None
    assert body["closed_at"] is not None
    assert body["adjustment_count"] == 0
    assert body["variance_count"] == 0
    assert body["match_count"] == 3
    assert body["counted_line_count"] == 3
    a_new_final = _line(body, "MW20-A", "new")
    assert a_new_final["expected_quantity"] == 5
    assert a_new_final["expected_on_hand"] == 5
    assert a_new_final["counted_quantity"] == 5
    assert a_new_final["variance_quantity"] == 0
    assert a_new_final["status"] == "match"
    assert _line(body, "MW20-B", "used")["status"] == "not_counted"
    assert _line(body, "MW20-B", "used")["expected_quantity"] == 0
    # Stock unchanged; no adjustments created.
    with client.app.state.session_factory() as db:
        assert (
            db.scalars(
                select(InventoryTransaction).where(
                    InventoryTransaction.count_session_id
                    == uuid.UUID(session["id"])
                )
            ).all()
            == []
        )
    actions = _audit_actions(client, session["id"])
    assert "inventory_count.started" in actions
    assert "inventory_count.submitted" in actions
    assert "inventory_count.closed" in actions
    assert "inventory_count.variance_proposed" not in actions

    # Closed session is immutable.
    assert (
        _patch_line(
            client, inv1, session["id"], a_new["id"], {"counted_quantity": 1}
        ).status_code
        == 409
    )
    assert _submit(client, inv1, session["id"]).status_code == 409
    cancel_closed = client.post(
        f"/v1/inventory/counts/{session['id']}/cancel",
        json={"reason": "Closed count cannot be cancelled"},
        headers=inv1,
    )
    assert cancel_closed.status_code == 409

    # Blind off: expected/variance visible while counting, audited blind=false.
    # MDA-250: only a system administrator may turn blind count off.
    open_session = _create_count(
        client,
        sys,
        {
            "location_id": location["id"],
            "scope": {"type": "materials", "material_ids": [material_a["id"]]},
            "blind_count": False,
            "note": "Supervisor observed count",
        },
    )
    assert open_session.status_code == 201, open_session.text
    open_started = _start(client, sys, open_session.json()["id"])
    assert open_started.status_code == 200, open_started.text
    open_body = open_started.json()
    assert open_body["blind_count"] is False
    open_a_new = _line(open_body, "MW20-A", "new")
    assert open_a_new["expected_quantity"] == 5
    assert open_body["line_count"] == 2
    live = _patch_line(
        client, inv1, open_session.json()["id"], open_a_new["id"], {"counted_quantity": 3}
    )
    assert live.status_code == 200, live.text
    live_line = _line(live.json(), "MW20-A", "new")
    assert live_line["variance_quantity"] == -2
    assert live_line["status"] == "variance"
    with client.app.state.session_factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.entity_id == uuid.UUID(open_session.json()["id"]),
                AuditLog.action == "inventory_count.started",
            )
        )
        assert audit is not None
        assert audit.after["blind_count"] is False


def test_variance_adjustments_self_approval_close_and_recount(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    inv2 = users["inv2"][0]
    location = _location(client, inv1, "MW20-VAR-LOC", key="mw20-var")
    material_a = _material(
        client, inv1, "MW20-VA", location_id=location["id"], key="mw20-va"
    )
    material_b = _material(
        client, inv1, "MW20-VB", location_id=location["id"], key="mw20-vb"
    )
    _opening(client, inv1, material_a["id"], location["id"], 5, key="mw20-va-open")
    _opening(client, inv1, material_b["id"], location["id"], 3, key="mw20-vb-open")

    created = _create_count(
        client,
        inv1,
        {"location_id": location["id"], "start": True},
    )
    assert created.status_code == 201, created.text
    session = created.json()
    assert session["status"] == "in_progress"
    count_id = session["id"]
    # +2 on A (5 -> 7), -1 on B (3 -> 2).
    assert _patch_line(
        client,
        inv1,
        count_id,
        _line(session, "MW20-VA", "new")["id"],
        {"counted_quantity": 7},
    ).status_code == 200
    assert _patch_line(
        client,
        inv1,
        count_id,
        _line(session, "MW20-VB", "new")["id"],
        {"counted_quantity": 2},
    ).status_code == 200

    submitted = _submit(client, inv1, count_id)
    assert submitted.status_code == 200, submitted.text
    body = submitted.json()
    assert body["status"] == "submitted"
    assert body["variance_count"] == 2
    assert body["adjustment_count"] == 2
    assert body["pending_adjustment_count"] == 2
    assert body["approved_adjustment_count"] == 0
    assert body["rejected_adjustment_count"] == 0
    assert body["submitted_by"] == users["inv1"][1]
    a_line = _line(body, "MW20-VA", "new")
    b_line = _line(body, "MW20-VB", "new")
    assert a_line["variance_quantity"] == 2
    assert a_line["adjustment_status"] == "proposed"
    assert b_line["variance_quantity"] == -1
    assert a_line["adjustment_transaction_id"] != b_line["adjustment_transaction_id"]

    with client.app.state.session_factory() as db:
        txns = db.scalars(
            select(InventoryTransaction)
            .where(InventoryTransaction.count_session_id == uuid.UUID(count_id))
            .order_by(InventoryTransaction.material_id)
        ).all()
        assert len(txns) == 2
        by_material = {txn.material_id: txn for txn in txns}
        a_txn = by_material[uuid.UUID(material_a["id"])]
        b_txn = by_material[uuid.UUID(material_b["id"])]
        assert a_txn.transaction_type.value == "adjustment"
        assert a_txn.status == InventoryTxnStatus.PROPOSED
        assert a_txn.quantity == Decimal("2.000")
        assert a_txn.condition == "new"
        assert session["code"] in (a_txn.reason or "")
        assert a_txn.count_line_id == uuid.UUID(a_line["id"])
        assert b_txn.quantity == Decimal("-1.000")
        assert b_txn.count_line_id == uuid.UUID(b_line["id"])
    # Stock on_hand unchanged while proposed; proposed pending delta applied.
    bal_a = _balance(client, material_a["id"], location["id"])
    bal_b = _balance(client, material_b["id"], location["id"])
    assert bal_a is not None and Decimal(bal_a.on_hand) == Decimal("5")
    assert bal_b is not None and Decimal(bal_b.on_hand) == Decimal("3")
    assert Decimal(bal_a.proposed_signed) == Decimal("2")
    assert Decimal(bal_b.proposed_signed) == Decimal("-1")

    # Movement serialization exposes count reference.
    detail_txn = client.get(
        f"/v1/inventory/transactions/{a_txn.id}", headers=inv1
    )
    assert detail_txn.status_code == 200, detail_txn.text
    assert detail_txn.json()["count_session_id"] == count_id
    assert detail_txn.json()["count_code"] == session["code"]

    # Submitter cannot approve their own count variance.
    self_approve = _decide(
        client, inv1, str(a_txn.id), key="mw20-self", decision="approve"
    )
    assert self_approve.status_code == 409, self_approve.text
    assert self_approve.json()["code"] == "SELF_APPROVAL_FORBIDDEN"

    # Another inventory user approves A; session waits for B.
    approve_a = _decide(
        client,
        inv2,
        str(a_txn.id),
        key="mw20-approve-a",
        decision="approve",
        comment="Count variance verified",
    )
    assert approve_a.status_code == 200, approve_a.text
    mid = _detail(client, inv1, count_id).json()
    assert mid["status"] == "submitted"
    assert mid["approved_adjustment_count"] == 1
    assert mid["pending_adjustment_count"] == 1
    assert _line(mid, "MW20-VA", "new")["adjustment_status"] == "approved"
    assert _line(mid, "MW20-VB", "new")["adjustment_status"] == "proposed"
    bal_a = _balance(client, material_a["id"], location["id"])
    assert bal_a is not None and Decimal(bal_a.on_hand) == Decimal("7")
    bal_b = _balance(client, material_b["id"], location["id"])
    assert bal_b is not None and Decimal(bal_b.on_hand) == Decimal("3")

    # Rejecting B leaves stock unchanged and closes with rejections.
    reject_b = _decide(
        client,
        inv2,
        str(b_txn.id),
        key="mw20-reject-b",
        decision="reject",
        comment="Recount before writing off this shortage",
    )
    assert reject_b.status_code == 200, reject_b.text
    final = _detail(client, inv1, count_id).json()
    assert final["status"] == "closed_with_rejections"
    assert final["approved_adjustment_count"] == 1
    assert final["rejected_adjustment_count"] == 1
    assert final["pending_adjustment_count"] == 0
    assert final["closed_by"] == users["inv2"][1]
    assert final["closed_at"] is not None
    assert _line(final, "MW20-VB", "new")["adjustment_status"] == "rejected"
    assert _line(final, "MW20-VB", "new")["variance_quantity"] == -1
    bal_b = _balance(client, material_b["id"], location["id"])
    assert bal_b is not None and Decimal(bal_b.on_hand) == Decimal("3")
    assert InventoryBalance is not None
    with client.app.state.session_factory() as db:
        assert inventory_service.balance_drift(db) == []
    actions = _audit_actions(client, count_id)
    assert actions.count("inventory_count.variance_proposed") == 2
    assert "inventory_count.submitted" in actions
    assert "inventory_count.closed" in actions

    # Recount: new draft linked to previous closed session, copying scope/blind.
    recount = _create_count(
        client, inv1, {"previous_count_id": count_id}
    )
    assert recount.status_code == 201, recount.text
    recount_body = recount.json()
    assert recount_body["previous_count_id"] == count_id
    assert recount_body["location_id"] == location["id"]
    assert recount_body["scope"]["type"] == "all"
    assert recount_body["blind_count"] is True
    assert recount_body["status"] == "draft"
    # Previous closed session remains immutable and unchanged.
    previous = _detail(client, inv1, count_id).json()
    assert previous["status"] == "closed_with_rejections"
    assert previous["line_count"] == final["line_count"]


def test_stale_count_stock_changed_refresh_and_recount_line(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    location = _location(client, inv1, "MW20-STALE-LOC", key="mw20-stale")
    material_a = _material(
        client, inv1, "MW20-STALE-A", location_id=location["id"], key="mw20-sa"
    )
    material_b = _material(
        client, inv1, "MW20-STALE-B", location_id=location["id"], key="mw20-sb"
    )
    _opening(client, inv1, material_a["id"], location["id"], 5, key="mw20-sa-open")
    _opening(client, inv1, material_b["id"], location["id"], 2, key="mw20-sb-open")
    created = _create_count(
        client,
        inv1,
        {"location_id": location["id"], "start": True},
    )
    session = created.json()
    count_id = session["id"]
    assert _patch_line(
        client,
        inv1,
        count_id,
        _line(session, "MW20-STALE-A", "new")["id"],
        {"counted_quantity": 4},
    ).status_code == 200
    assert _patch_line(
        client,
        inv1,
        count_id,
        _line(session, "MW20-STALE-B", "new")["id"],
        {"counted_quantity": 2},
    ).status_code == 200

    # Stock changes after snapshot (approved supplier receipt +2 A).
    receipt = _receipt(
        client, inv1, material_a["id"], location["id"], 2, key="mw20-stale"
    )
    stale = _submit(client, inv1, count_id)
    assert stale.status_code == 409, stale.text
    stale_body = stale.json()
    assert stale_body["code"] == "COUNT_STOCK_CHANGED"
    assert "MW20-STALE-A" in str(stale_body)
    assert receipt["id"] in str(stale_body)
    assert "refresh_count" in stale_body["allowed_actions"]
    # MDA-222: structured stale details for recovery cards and refresh preview.
    stale_info = stale_body["stale"]
    assert stale_info["cleared_counted_line_count"] == 1
    stale_entry = stale_info["stale_lines"][0]
    assert stale_entry["material_code"] == "MW20-STALE-A"
    assert stale_entry["material_name"]
    assert stale_entry["condition"] == "new"
    assert stale_entry["counted"] is True
    assert stale_entry["counted_quantity"] == 4
    assert stale_entry["snapshot_expected"] == 5
    assert stale_entry["current_expected"] == 7
    assert stale_info["movements"][0]["id"] == receipt["id"]
    assert stale_info["movements"][0]["transaction_type"]
    assert stale_info["movements"][0]["material_code"] == "MW20-STALE-A"
    preview = client.get(
        f"/v1/inventory/counts/{count_id}/refresh-preview", headers=inv1
    )
    assert preview.status_code == 200, preview.text
    preview_body = preview.json()
    assert preview_body["cleared_counted_line_count"] == 1
    assert preview_body["stale_lines"][0]["line_id"] == stale_entry["line_id"]
    assert preview_body["movements"][0]["id"] == receipt["id"]
    # Preview is read-only: the counted line is still counted until refresh.
    unchanged = _detail(client, inv1, count_id).json()
    assert _line(unchanged, "MW20-STALE-A", "new")["counted_quantity"] == 4
    # No adjustments or status change from the failed submit.
    with client.app.state.session_factory() as db:
        assert (
            db.scalars(
                select(InventoryTransaction).where(
                    InventoryTransaction.count_session_id == uuid.UUID(count_id)
                )
            ).all()
            == []
        )
        session_row = db.get(StockCountSession, uuid.UUID(count_id))
        assert session_row is not None and session_row.status == "in_progress"

    # Refresh updates expected on affected line and clears its stale count;
    # unaffected counted line remains counted.
    refreshed = client.post(
        f"/v1/inventory/counts/{count_id}/refresh", headers=inv1
    )
    assert refreshed.status_code == 200, refreshed.text
    refresh_body = refreshed.json()
    a_line = _line(refresh_body, "MW20-STALE-A", "new")
    b_line = _line(refresh_body, "MW20-STALE-B", "new")
    assert a_line["counted"] is False
    assert a_line["counted_quantity"] is None
    assert b_line["counted"] is True
    assert b_line["counted_quantity"] == 2
    assert refresh_body["counted_line_count"] == 1
    assert refresh_body["cleared_counted_line_count"] == 1
    assert refresh_body["cleared_line_ids"] == [a_line["id"]]

    # Re-count A at the new expected 7 -> zero variance submit succeeds.
    assert _patch_line(
        client, inv1, count_id, a_line["id"], {"counted_quantity": 7}
    ).status_code == 200
    submitted = _submit(client, inv1, count_id)
    assert submitted.status_code == 200, submitted.text
    final = submitted.json()
    assert final["status"] == "closed"
    assert final["variance_count"] == 0
    assert _line(final, "MW20-STALE-A", "new")["expected_quantity"] == 7
    assert _line(final, "MW20-STALE-A", "new")["variance_quantity"] == 0


def test_per_condition_variance_and_projection_consistency(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    inv2 = users["inv2"][0]
    location = _location(client, inv1, "MW20-COND-LOC", key="mw20-cond")
    material = _material(
        client, inv1, "MW20-COND", location_id=location["id"], key="mw20-cond"
    )
    _opening(client, inv1, material["id"], location["id"], 5, key="mw20-cond-open")
    session = _create_count(
        client,
        inv1,
        {
            "location_id": location["id"],
            "scope": {"type": "materials", "material_ids": [material["id"]]},
            "start": True,
        },
    ).json()
    count_id = session["id"]
    new_line = _line(session, "MW20-COND", "new")
    used_line = _line(session, "MW20-COND", "used")
    assert _patch_line(
        client, inv1, count_id, new_line["id"], {"counted_quantity": 3}
    ).status_code == 200
    assert _patch_line(
        client, inv1, count_id, used_line["id"], {"counted_quantity": 2}
    ).status_code == 200
    submitted = _submit(client, inv1, count_id)
    assert submitted.status_code == 200, submitted.text
    body = submitted.json()
    assert body["variance_count"] == 2
    new_final = _line(body, "MW20-COND", "new")
    used_final = _line(body, "MW20-COND", "used")
    assert new_final["expected_quantity"] == 5
    assert new_final["variance_quantity"] == -2
    assert used_final["expected_quantity"] == 0
    assert used_final["variance_quantity"] == 2
    with client.app.state.session_factory() as db:
        txns = db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.count_session_id == uuid.UUID(count_id)
            )
        ).all()
        by_condition = {txn.condition: txn for txn in txns}
        assert by_condition["new"].quantity == Decimal("-2.000")
        assert by_condition["used"].quantity == Decimal("2.000")
        new_tx = by_condition["new"]
        used_tx = by_condition["used"]
    for tx in (new_tx, used_tx):
        decision = _decide(
            client,
            inv2,
            str(tx.id),
            key=f"mw20-cond-approve-{tx.condition}",
            decision="approve",
        )
        assert decision.status_code == 200, decision.text
    closed = _detail(client, inv1, count_id).json()
    assert closed["status"] == "closed"
    bal = _balance(client, material["id"], location["id"])
    assert bal is not None and Decimal(bal.on_hand) == Decimal("5")
    with client.app.state.session_factory() as db:
        assert inventory_service.balance_drift(db) == []
        status = inventory_service.projection_status(
            db, material_id=uuid.UUID(material["id"])
        )
        assert status["in_sync"] is True


def test_cancel_recount_category_roles_workload_and_inactive_scope(
    client, headers, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    location = _location(client, inv1, "MW20-ROLE-LOC", key="mw20-role")
    active = _material(
        client,
        inv1,
        "MW20-ROLE-A",
        location_id=location["id"],
        category="Filters",
        key="mw20-ra",
    )
    other = _material(
        client,
        inv1,
        "MW20-ROLE-B",
        location_id=location["id"],
        category="Probes",
        key="mw20-rb",
    )
    inactive = _material(
        client,
        inv1,
        "MW20-ROLE-OLD",
        location_id=location["id"],
        category="Filters",
        active=False,
        key="mw20-ro",
    )
    assert inactive["active"] is False
    _opening(client, inv1, active["id"], location["id"], 1, key="mw20-ra-open")

    # Role gates: inventory/mda/system allowed; field/website/manager denied.
    for denied in (users["website"][0], users["manager"][0]):
        assert client.get("/v1/inventory/counts", headers=denied).status_code == 403
        assert (
            _create_count(
                client, denied, {"location_id": location["id"]}
            ).status_code
            == 403
        )
    assert client.get("/v1/inventory/counts", headers=users["mda"][0]).status_code == 200
    assert client.get("/v1/inventory/counts", headers=users["sys"][0]).status_code == 200
    # Workload parity + missing actor fail closed.
    workload_list = client.get(
        "/v1/inventory/counts", headers=_workload_headers(INV1_PHONE)
    )
    assert workload_list.status_code == 200, workload_list.text
    assert client.get("/v1/inventory/counts", headers=_workload_headers()).status_code == 401
    missing = _create_count(
        client, _workload_headers(), {"location_id": location["id"]}
    )
    assert missing.status_code == 401
    assert missing.json()["code"] == "ACTOR_REQUIRED"

    # Inactive location rejected.
    with client.app.state.session_factory() as db:
        from app.db.models import StockLocation

        loc = db.get(StockLocation, uuid.UUID(location["id"]))
        assert loc is not None
        loc.active = False
        db.commit()
    inactive_loc = _create_count(
        client, inv1, {"location_id": location["id"]}
    )
    assert inactive_loc.status_code == 422
    assert inactive_loc.json()["code"] == "LOCATION_INACTIVE"
    with client.app.state.session_factory() as db:
        loc = db.get(StockLocation, uuid.UUID(location["id"]))
        assert loc is not None
        loc.active = True
        db.commit()

    # Category scope excludes inactive and other-category materials.
    category = _create_count(
        client,
        inv1,
        {
            "location_id": location["id"],
            "scope": {"type": "category", "category": "Filters"},
            "start": True,
        },
    )
    assert category.status_code == 201, category.text
    cat_lines = category.json()["lines"]
    assert {line["material_code"] for line in cat_lines} == {"MW20-ROLE-A"}
    assert all(line["condition"] in {"new", "used"} for line in cat_lines)
    # Explicit inactive material rejected.
    bad_scope = _create_count(
        client,
        inv1,
        {
            "location_id": location["id"],
            "scope": {"type": "materials", "material_ids": [inactive["id"]]},
            "start": True,
        },
    )
    assert bad_scope.status_code == 422

    # Zero-expected active material can be selected and counted for found stock.
    zero_session = _create_count(
        client,
        inv1,
        {
            "location_id": location["id"],
            "scope": {
                "type": "materials",
                "material_ids": [other["id"]],
            },
            "start": True,
        },
    ).json()
    zero_line = _line(zero_session, "MW20-ROLE-B", "new")
    assert _patch_line(
        client, inv1, zero_session["id"], zero_line["id"], {"counted_quantity": 3}
    ).status_code == 200
    submitted = _submit(client, inv1, zero_session["id"])
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["variance_count"] == 1
    assert _line(submitted.json(), "MW20-ROLE-B", "new")["variance_quantity"] == 3

    # Cancel: reason required, draft and in-progress allowed, submitted denied.
    draft = _create_count(
        client, inv1, {"location_id": location["id"]}
    ).json()
    blank = client.post(
        f"/v1/inventory/counts/{draft['id']}/cancel",
        json={"reason": "          "},
        headers=inv1,
    )
    assert blank.status_code == 422
    cancelled = client.post(
        f"/v1/inventory/counts/{draft['id']}/cancel",
        json={"reason": "Location stocktake no longer needed"},
        headers=inv1,
    )
    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["status"] == "cancelled"
    assert cancelled.json()["cancel_reason"] == "Location stocktake no longer needed"
    assert cancelled.json()["cancelled_by"] == users["inv1"][1]
    assert "inventory_count.cancelled" in _audit_actions(client, draft["id"])
    assert _start(client, inv1, draft["id"]).status_code == 409
    # Cancel an in-progress session with counted lines -> no adjustments.
    in_progress = _create_count(
        client,
        inv1,
        {
            "location_id": location["id"],
            "scope": {"type": "materials", "material_ids": [active["id"]]},
            "start": True,
        },
    ).json()
    assert _patch_line(
        client,
        inv1,
        in_progress["id"],
        _line(in_progress, "MW20-ROLE-A", "new")["id"],
        {"counted_quantity": 0},
    ).status_code == 200
    cancelled_ip = client.post(
        f"/v1/inventory/counts/{in_progress['id']}/cancel",
        json={"reason": "Stocktake stopped before completion"},
        headers=inv1,
    )
    assert cancelled_ip.status_code == 200, cancelled_ip.text
    assert cancelled_ip.json()["status"] == "cancelled"
    with client.app.state.session_factory() as db:
        assert (
            db.scalars(
                select(InventoryTransaction).where(
                    InventoryTransaction.count_session_id
                    == uuid.UUID(in_progress["id"])
                )
            ).all()
            == []
        )
    # Submitted session cannot be cancelled.
    submitted_cancel = client.post(
        f"/v1/inventory/counts/{zero_session['id']}/cancel",
        json={"reason": "Should not cancel after submission"},
        headers=inv1,
    )
    assert submitted_cancel.status_code == 409
    assert submitted_cancel.json()["code"] == "COUNT_NOT_CANCELLABLE"


def test_migration_0040_stock_count_tables(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "migration-0040.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0039")
    engine = create_engine(url)
    try:
        assert "stock_count_sessions" not in inspect(engine).get_table_names()
        assert "stock_count_lines" not in inspect(engine).get_table_names()
        command.upgrade(config, "head")
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert {"stock_count_sessions", "stock_count_lines"} <= tables
        session_cols = {
            col["name"] for col in inspector.get_columns("stock_count_sessions")
        }
        assert {
            "code",
            "location_id",
            "scope_type",
            "scope_category",
            "scope_material_ids",
            "blind_count",
            "status",
            "created_by",
            "started_at",
            "snapshot_at",
            "submitted_by",
            "submitted_at",
            "closed_by",
            "closed_at",
            "cancelled_by",
            "cancelled_at",
            "cancel_reason",
            "previous_count_id",
        } <= session_cols
        line_cols = {
            col["name"] for col in inspector.get_columns("stock_count_lines")
        }
        assert {
            "session_id",
            "line_no",
            "material_id",
            "condition",
            "unit",
            "expected_quantity",
            "counted_quantity",
            "variance_quantity",
            "adjustment_transaction_id",
            "last_counted_by",
            "last_counted_at",
        } <= line_cols
        txn_cols = {
            col["name"] for col in inspector.get_columns("inventory_transactions")
        }
        assert {"count_session_id", "count_line_id"} <= txn_cols
        uniques = inspector.get_unique_constraints("stock_count_lines")
        assert any(
            set(unique["column_names"])
            == {"session_id", "material_id", "condition"}
            for unique in uniques
        )
        command.downgrade(config, "0039")
        inspector = inspect(engine)
        assert "stock_count_sessions" not in inspector.get_table_names()
        assert "stock_count_lines" not in inspector.get_table_names()
        txn_cols = {
            col["name"] for col in inspector.get_columns("inventory_transactions")
        }
        assert "count_session_id" not in txn_cols
        assert "count_line_id" not in txn_cols
    finally:
        engine.dispose()


def test_recount_is_locked_to_previous_location_scope_and_blind(
    client, headers, register_user
) -> None:
    """MDA-207: recount cannot be repointed or re-scoped from the previous
    session via API payload."""
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    loc_a = _location(client, inv1, "MW20-REC-A", key="mw20-rec-a")
    loc_b = _location(client, inv1, "MW20-REC-B", key="mw20-rec-b")
    _material(
        client,
        inv1,
        "MW20-REC-M1",
        location_id=loc_a["id"],
        category="CatA",
        key="mw20-rec-m1",
    )
    _material(
        client,
        inv1,
        "MW20-REC-M2",
        location_id=loc_a["id"],
        category="CatB",
        key="mw20-rec-m2",
    )
    previous = _create_count(
        client,
        inv1,
        {
            "location_id": loc_a["id"],
            "scope": {"type": "category", "category": "CatA"},
            "blind_count": True,
        },
    )
    assert previous.status_code == 201, previous.text
    previous_id = previous.json()["id"]

    ok = _create_count(client, inv1, {"previous_count_id": previous_id})
    assert ok.status_code == 201, ok.text
    body = ok.json()
    assert body["previous_count_id"] == previous_id
    assert body["location_id"] == loc_a["id"]
    assert body["scope"] == {
        "type": "category",
        "category": "CatA",
        "material_ids": [],
    }
    assert body["blind_count"] is True

    bad_location = _create_count(
        client,
        inv1,
        {"previous_count_id": previous_id, "location_id": loc_b["id"]},
    )
    assert bad_location.status_code == 409, bad_location.text
    assert bad_location.json()["code"] == "RECOUNT_LOCKED"

    bad_scope = _create_count(
        client,
        inv1,
        {"previous_count_id": previous_id, "scope": {"type": "all"}},
    )
    assert bad_scope.status_code == 409, bad_scope.text
    assert bad_scope.json()["code"] == "RECOUNT_LOCKED"

    bad_blind = _create_count(
        client, inv1, {"previous_count_id": previous_id, "blind_count": False}
    )
    assert bad_blind.status_code == 409, bad_blind.text
    assert bad_blind.json()["code"] == "RECOUNT_LOCKED"

    explicit_same = _create_count(
        client,
        inv1,
        {
            "previous_count_id": previous_id,
            "location_id": loc_a["id"],
            "scope": {"type": "category", "category": "CatA"},
            "blind_count": True,
        },
    )
    assert explicit_same.status_code == 201, explicit_same.text


def test_count_other_approver_availability_precheck(client, register_user) -> None:
    """MDA-241: count payload warns before submit when the acting user is the
    only active inventory approver."""
    from tests.test_mw13_security import _register_and_login

    sole_headers, sole_id = _register_and_login(
        client,
        register_user,
        "+919700000611",
        name="Sole Inventory",
        roles=("inventory_user",),
        key="mw20-sole",
    )
    location = _location(client, sole_headers, "MW20-SOLE-LOC", key="mw20-sole-loc")
    created = _create_count(
        client, sole_headers, {"location_id": location["id"], "start": True}
    )
    assert created.status_code == 201, created.text
    session = created.json()
    assert session["other_approver_available"] is False
    detail = _detail(client, sole_headers, session["id"])
    assert detail.status_code == 200, detail.text
    assert detail.json()["other_approver_available"] is False
    listed = client.get("/v1/inventory/counts", headers=sole_headers)
    assert listed.status_code == 200, listed.text
    assert listed.json()["items"][0]["other_approver_available"] is False

    second_headers, second_id = _register_and_login(
        client,
        register_user,
        "+919700000612",
        name="Second Inventory",
        roles=("inventory_user",),
        key="mw20-second",
    )
    assert second_id != sole_id
    after = _detail(client, sole_headers, session["id"])
    assert after.json()["other_approver_available"] is True
    from_second = _detail(client, second_headers, session["id"])
    assert from_second.json()["other_approver_available"] is True


def test_count_audit_history_entity_and_pending_filter(
    client, headers, register_user
) -> None:
    """MDA-239 / MDA-240: stock_count_session audit history is readable by
    inventory roles and pending transactions can be filtered by count session."""
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    mda = users["mda"][0]
    website = users["website"][0]
    location = _location(client, inv1, "MW20-HIST-LOC", key="mw20-hist")
    material = _material(
        client, inv1, "MW20-HIST-M", location_id=location["id"], key="mw20-hist-m"
    )
    _opening(
        client, inv1, material["id"], location["id"], 5, key="mw20-hist-open"
    )
    created = _create_count(
        client, inv1, {"location_id": location["id"], "start": True}
    )
    assert created.status_code == 201, created.text
    session = created.json()
    assert session["other_approver_available"] is True
    patched = _patch_line(
        client,
        inv1,
        session["id"],
        _line(session, "MW20-HIST-M", "new")["id"],
        {"counted_quantity": 7},
    )
    assert patched.status_code == 200, patched.text
    submitted = _submit(client, inv1, session["id"])
    assert submitted.status_code == 200, submitted.text
    body = submitted.json()
    assert body["status"] == "submitted"
    assert body["other_approver_available"] is True
    adjustment_id = next(
        line["adjustment_transaction_id"]
        for line in body["lines"]
        if line["adjustment_transaction_id"] is not None
    )

    for actor in (inv1, mda):
        history = client.get(
            f"/v1/audit/entities/stock_count_session/{session['id']}",
            headers=actor,
        )
        assert history.status_code == 200, (actor, history.text)
        actions = {event["action"] for event in history.json()["items"]}
        assert {
            "inventory_count.started",
            "inventory_count.variance_proposed",
            "inventory_count.submitted",
        } <= actions
    denied = client.get(
        f"/v1/audit/entities/stock_count_session/{session['id']}",
        headers=website,
    )
    assert denied.status_code == 403, denied.text

    filtered = client.get(
        "/v1/inventory/transactions",
        params={"status": "proposed", "count_session_id": session["id"]},
        headers=inv1,
    )
    assert filtered.status_code == 200, filtered.text
    items = filtered.json()["items"]
    assert [item["id"] for item in items] == [adjustment_id]
    assert items[0]["count_code"] == session["code"]
    assert items[0]["count_session_id"] == session["id"]
    other = client.get(
        "/v1/inventory/transactions",
        params={"status": "proposed", "count_session_id": str(uuid.uuid4())},
        headers=inv1,
    )
    assert other.status_code == 200, other.text
    assert other.json()["items"] == []


def test_count_preview_scope_and_recount_lock(client, register_user) -> None:
    """MDA-206/MDA-226/IU-106: pre-flight material/line count without creating
    a session, with the same recount lock as creation."""
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    sys = users["sys"][0]
    website = users["website"][0]
    location = _location(client, inv1, "MW20-PREV-LOC", key="mw20-prev")
    other_location = _location(client, inv1, "MW20-PREV-OTHER", key="mw20-prev-other")
    _material(
        client,
        inv1,
        "MW20-PREV-A",
        location_id=location["id"],
        category="CatA",
        key="mw20-prev-a",
    )
    _material(
        client,
        inv1,
        "MW20-PREV-B",
        location_id=location["id"],
        category="CatB",
        key="mw20-prev-b",
    )
    _material(
        client,
        inv1,
        "MW20-PREV-OFF",
        location_id=location["id"],
        active=False,
        key="mw20-prev-off",
    )

    def _preview(headers, payload: dict):
        return client.post(
            "/v1/inventory/counts/preview", json=payload, headers=headers
        )

    all_scope = _preview(inv1, {"location_id": location["id"], "scope": {"type": "all"}})
    assert all_scope.status_code == 200, all_scope.text
    assert all_scope.json()["material_count"] == 2
    assert all_scope.json()["line_count"] == 4
    assert all_scope.json()["location_code"] == "MW20-PREV-LOC"

    category = _preview(
        inv1,
        {
            "location_id": location["id"],
            "scope": {"type": "category", "category": "CatA"},
        },
    )
    assert category.status_code == 200, category.text
    assert category.json()["material_count"] == 1
    assert category.json()["line_count"] == 2

    selected = _preview(
        inv1,
        {
            "location_id": location["id"],
            "scope": {
                "type": "materials",
                "material_ids": [
                    next(
                        row["id"]
                        for row in client.get("/v1/materials", headers=inv1).json()["items"]
                        if row["code"] == "MW20-PREV-B"
                    )
                ],
            },
        },
    )
    assert selected.status_code == 200, selected.text
    assert selected.json()["material_count"] == 1
    assert selected.json()["line_count"] == 2

    empty_selected = _preview(
        inv1,
        {
            "location_id": location["id"],
            "scope": {"type": "materials", "material_ids": []},
        },
    )
    assert empty_selected.status_code == 422, empty_selected.text

    denied = _preview(website, {"location_id": location["id"]})
    assert denied.status_code == 403, denied.text

    # Preview never creates a count session.
    assert _detail_list(client, inv1).json()["items"] == []

    previous = _create_count(
        client,
        sys,
        {
            "location_id": location["id"],
            "scope": {"type": "category", "category": "CatA"},
            "blind_count": False,
        },
    )
    assert previous.status_code == 201, previous.text
    previous_id = previous.json()["id"]
    recount = _preview(inv1, {"previous_count_id": previous_id})
    assert recount.status_code == 200, recount.text
    assert recount.json()["location_id"] == location["id"]
    assert recount.json()["scope"]["type"] == "category"
    assert recount.json()["scope"]["category"] == "CatA"
    assert recount.json()["material_count"] == 1
    bad_override = _preview(
        inv1,
        {"previous_count_id": previous_id, "location_id": other_location["id"]},
    )
    assert bad_override.status_code == 409, bad_override.text
    assert bad_override.json()["code"] == "RECOUNT_LOCKED"


def _detail_list(client, headers):
    return client.get("/v1/inventory/counts", headers=headers)


def test_count_list_search_and_date_filters(client, headers, register_user) -> None:
    """MDA-223/MDA-242/IU-108: count-code search and created-date filtering."""
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    location = _location(client, inv1, "MW20-LIST-LOC", key="mw20-list")
    first = _create_count(client, inv1, {"location_id": location["id"]})
    second = _create_count(client, inv1, {"location_id": location["id"]})
    assert first.status_code == 201 and second.status_code == 201
    first_code = first.json()["code"]
    second_code = second.json()["code"]

    found = client.get(
        "/v1/inventory/counts",
        params={"q": first_code.lower()},
        headers=inv1,
    )
    assert found.status_code == 200, found.text
    assert [item["code"] for item in found.json()["items"]] == [first_code]

    none = client.get(
        "/v1/inventory/counts", params={"q": "NO-SUCH-COUNT"}, headers=inv1
    )
    assert none.status_code == 200, none.text
    assert none.json()["items"] == []

    from datetime import date, timedelta

    yesterday = (date.today() - timedelta(days=1)).isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    in_window = client.get(
        "/v1/inventory/counts",
        params={
            "date_from": f"{yesterday}T00:00:00Z",
            "date_to": f"{tomorrow}T23:59:59Z",
        },
        headers=inv1,
    )
    assert in_window.status_code == 200, in_window.text
    assert {item["code"] for item in in_window.json()["items"]} == {
        first_code,
        second_code,
    }
    future = client.get(
        "/v1/inventory/counts",
        params={"date_from": f"{tomorrow}T00:00:00Z"},
        headers=inv1,
    )
    assert future.status_code == 200, future.text
    assert future.json()["items"] == []
    reversed_range = client.get(
        "/v1/inventory/counts",
        params={
            "date_from": f"{tomorrow}T00:00:00Z",
            "date_to": f"{yesterday}T00:00:00Z",
        },
        headers=inv1,
    )
    assert reversed_range.status_code == 422, reversed_range.text
    assert reversed_range.json()["code"] == "VALIDATION_FAILED"


def test_count_create_is_idempotent_per_key(client, register_user) -> None:
    """MDA-243: retries with the same Idempotency-Key replay one session."""
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    location = _location(client, inv1, "MW20-IDEM-LOC", key="mw20-idem")
    payload = {"location_id": location["id"], "start": True}

    missing = client.post(
        "/v1/inventory/counts", json=payload, headers=inv1
    )
    assert missing.status_code == 400, missing.text
    assert missing.json()["code"] == "IDEMPOTENCY_KEY_REQUIRED"

    first = _create_count(client, inv1, payload, key="count-idem-1")
    assert first.status_code == 201, first.text
    created = first.json()

    replay = _create_count(client, inv1, payload, key="count-idem-1")
    assert replay.status_code == 201, replay.text
    assert replay.headers.get("idempotent-replay") == "true"
    assert replay.json()["id"] == created["id"]
    assert replay.json()["status"] == "in_progress"

    conflict = _create_count(
        client,
        inv1,
        {**payload, "note": "Different payload for the same key"},
        key="count-idem-1",
    )
    assert conflict.status_code == 409, conflict.text
    assert conflict.json()["code"] == "IDEMPOTENCY_CONFLICT"

    listed = client.get("/v1/inventory/counts", headers=inv1)
    assert listed.status_code == 200, listed.text
    assert [item["id"] for item in listed.json()["items"]] == [created["id"]]

    other = _create_count(client, inv1, payload, key="count-idem-2")
    assert other.status_code == 201, other.text
    assert other.json()["id"] != created["id"]


def test_count_line_rejects_more_than_three_decimals(
    client, register_user
) -> None:
    """MDA-227/MDA-244: >3 decimal counted quantities are rejected, not rounded."""
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    location = _location(client, inv1, "MW20-DEC-LOC", key="mw20-dec")
    material = _material(
        client, inv1, "MW20-DEC-A", location_id=location["id"], key="mw20-dec-a"
    )
    _opening(
        client, inv1, material["id"], location["id"], 5, key="mw20-dec-open"
    )
    created = _create_count(
        client, inv1, {"location_id": location["id"], "start": True}
    )
    assert created.status_code == 201, created.text
    session = created.json()
    line = _line(session, "MW20-DEC-A", "new")

    too_precise = _patch_line(
        client,
        inv1,
        session["id"],
        line["id"],
        {"counted_quantity": 1.23456},
    )
    assert too_precise.status_code == 422, too_precise.text
    body = too_precise.json()
    assert body["code"] == "VALIDATION_FAILED"
    assert any(
        field["field"].endswith("counted_quantity")
        for field in body.get("fields", [])
    )
    unchanged = _detail(client, inv1, session["id"]).json()
    assert _line(unchanged, "MW20-DEC-A", "new")["counted_quantity"] is None

    valid = _patch_line(
        client,
        inv1,
        session["id"],
        line["id"],
        {"counted_quantity": 1.234},
    )
    assert valid.status_code == 200, valid.text
    saved = _line(valid.json(), "MW20-DEC-A", "new")
    assert saved["counted_quantity"] == 1.234
    assert saved["counted"] is True

    zero = _patch_line(
        client, inv1, session["id"], line["id"], {"counted_quantity": 0}
    )
    assert zero.status_code == 200, zero.text
    assert _line(zero.json(), "MW20-DEC-A", "new")["counted_quantity"] == 0


def test_count_list_batches_queries_across_sessions(
    client, register_user
) -> None:
    """MDA-246: list serialization stays bounded rather than N+1."""
    from sqlalchemy import event

    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    sys = users["sys"][0]
    inv1_id = uuid.UUID(users["inv1"][1])
    location = _location(client, inv1, "MW20-BATCH-LOC", key="mw20-batch")
    material = _material(
        client, inv1, "MW20-BATCH-A", location_id=location["id"], key="mw20-batch-a"
    )
    _opening(
        client, inv1, material["id"], location["id"], 5, key="mw20-batch-open"
    )
    started = _create_count(
        client,
        sys,
        {"location_id": location["id"], "start": True, "blind_count": False},
    )
    assert started.status_code == 201, started.text
    started_body = started.json()
    patched = _patch_line(
        client,
        inv1,
        started_body["id"],
        _line(started_body, "MW20-BATCH-A", "new")["id"],
        {"counted_quantity": 5},
    )
    assert patched.status_code == 200, patched.text
    for index in range(5):
        extra = _create_count(client, inv1, {"location_id": location["id"]})
        assert extra.status_code == 201, extra.text

    statements: list[str] = []

    def _capture(conn, cursor, statement, parameters, context, executemany):
        statements.append(statement)

    engine = client.app.state.engine
    event.listen(engine, "before_cursor_execute", _capture)
    try:
        with client.app.state.session_factory() as db:
            items, _cursor = inventory_service.list_count_sessions(
                db, limit=50, actor_id=inv1_id
            )
    finally:
        event.remove(engine, "before_cursor_execute", _capture)
    assert len(items) == 6
    assert len(statements) <= 8, statements
    row = next(item for item in items if str(item["id"]) == started_body["id"])
    assert row["line_count"] == 2
    assert row["counted_line_count"] == 1
    assert row["match_count"] == 1
