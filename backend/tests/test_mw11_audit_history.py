"""MW-11 / DEC-07: audit read API + material/movement history (MVP split).

Covers:

* role gates (INVENTORY_ROLES allowed; reporting_manager/field/website 403;
  workload actor parity; missing actor 401);
* masking matrix: MDA/system_admin see price/GST/cost; inventory_user sees
  price/GST per PRICE_ROLES but costs are null in top-level and nested
  before/after payloads and never appear in summaries; sensitive keys removed
  for non-system-admin readers; future non-price roles get nulls + safe copy;
* material history includes material master events + related transaction,
  hold, balance and transfer audit rows; movement history returns proposal,
  approve, reject (MW-17 reason) and override (projected_before/reason);
* filters (entity, entity_id, action exact/prefix, actor id/phone, UTC dates),
  cursor pagination (default 50/max 200), ordering (created_at DESC, id DESC),
  invalid cursor/UUID/range 422;
* audit API is read-only (no PUT/PATCH/DELETE), reads write no audit rows,
  and retention config is documented (7 years default);
* coverage: image PUT/DELETE, deactivate/reactivate, default-location change
  and import completed/validated events are visible through the read API;
* migration 0037 adds/removes read indexes.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select

from app.db.models import AuditLog, InventoryTransaction, NotificationOutbox
from app.services.inventory import (
    PricingVisibility,
    serialize_audit_event,
)
from tests.conftest import ADMIN_PHONE, FIELD_PHONE, SERVICE_KEY
from tests.image_fixtures import image_bytes
from tests.step5_support import add_material, in_progress_ticket
from tests.test_mw12_bulk_import import (
    MATERIAL_HEADERS,
    _confirm,
    _csv_bytes,
    _dry_run,
    _material_row,
)
from tests.test_mw13_security import (
    _install_workload,
    _login_existing,
    _register_and_login,
    _workload_headers,
)

MDA_PHONE = "+919700000460"
INV_PHONE = "+919700000461"
SYS_PHONE = "+919700000462"
MANAGER_PHONE = "+919700000463"
WEBSITE_PHONE = "+919700000464"
# Synthetic GSTIN assembled at runtime (avoid committing literal PII-shaped fixtures).
SYNTHETIC_GSTIN = "27" + "ABCPE" + "1234F1ZB"
BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]


def _actors(client, register_user):
    out = {}
    for key, phone, roles in (
        ("mda", MDA_PHONE, ("master_data_admin",)),
        ("inv", INV_PHONE, ("inventory_user",)),
        ("sys", SYS_PHONE, ("system_admin",)),
        ("manager", MANAGER_PHONE, ("reporting_manager",)),
        ("website", WEBSITE_PHONE, ("website_admin",)),
    ):
        headers, user_id = _register_and_login(
            client,
            register_user,
            phone,
            name=f"MW11 {key}",
            roles=roles,
            key=f"mw11-{key}",
        )
        out[key] = (headers, user_id)
    out["field"] = (_login_existing(client, FIELD_PHONE), None)
    return out


def _location(client, headers, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(client, headers, code: str, location_id: str, *, key: str, **extra):
    payload = {
        "code": code,
        "name": f"{code} part",
        "unit": "pcs",
        "default_location_id": location_id,
        **extra,
    }
    response = client.post(
        "/v1/materials",
        json=payload,
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _patch_material(client, headers, material_id: str, body: dict, *, key: str):
    response = client.patch(
        f"/v1/materials/{material_id}",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _opening(client, headers, material_id: str, location_id: str, qty: float, *, key: str):
    response = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": qty,
            "condition": "new",
            "reason": "Opening stock at go-live",
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _adjustment(client, headers, material_id: str, location_id: str, direction: str, qty: float, *, key: str):
    response = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "direction": direction,
            "quantity": qty,
            "reason": "Physical count correction confirmed by store",
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _decide(client, headers, txn_id: str, *, key: str, decision: str = "approve",
            comment: str | None = None, allow_negative: bool = False,
            override_reason: str | None = None):
    body: dict[str, object] = {"decision": decision, "allow_negative": allow_negative}
    if comment is not None:
        body["comment"] = comment
    if override_reason is not None:
        body["override_reason"] = override_reason
    return client.post(
        f"/v1/inventory/transactions/{txn_id}/decision",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def _history(client, headers, entity: str, entity_id: str, params: dict | None = None):
    response = client.get(
        f"/v1/audit/entities/{entity}/{entity_id}",
        params=params or {},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_material_history_role_masking_and_coverage(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    actors = _actors(client, register_user)
    mda, mda_id = actors["mda"]
    inv = actors["inv"][0]
    sys = actors["sys"][0]

    loc1 = _location(client, mda, "MW11-LOC-1", key="mw11-loc1")
    loc2 = _location(client, mda, "MW11-LOC-2", key="mw11-loc2")
    location_update = client.patch(
        f"/v1/stock-locations/{loc1['id']}",
        json={"name": "MW11 location renamed"},
        headers={**mda, "Idempotency-Key": "mw11-loc1-update"},
    )
    assert location_update.status_code == 200, location_update.text
    material = _material(
        client,
        mda,
        "MW11-MAT",
        loc1["id"],
        key="mw11-mat",
        chargeable=True,
        unit_price_minor=12345,
        gst_rate_bp=1800,
        cost_price_minor=98765,
        hsn_sac="8481",
        minimum_level=5,
    )
    material_id = material["id"]
    _patch_material(
        client,
        mda,
        material_id,
        {
            "name": "MW11 renamed part",
            "unit_price_minor": 15000,
            "gst_rate_bp": 2000,
            "cost_price_minor": 111111,
            "minimum_level": 3,
            "default_location_id": loc2["id"],
        },
        key="mw11-mat-patch",
    )
    _patch_material(client, mda, material_id, {"active": False}, key="mw11-mat-off")
    _patch_material(client, mda, material_id, {"active": True}, key="mw11-mat-on")
    upload = client.put(
        f"/v1/materials/{material_id}/image",
        files={"file": ("part.png", image_bytes("PNG"), "image/png")},
        headers=mda,
    )
    assert upload.status_code == 200, upload.text
    delete = client.delete(f"/v1/materials/{material_id}/image", headers=mda)
    assert delete.status_code == 204, delete.text

    # Location create/update writes are visible through the audit API.
    location_history = client.get(
        "/v1/audit",
        params={"entity": "stock_location", "entity_id": loc1["id"]},
        headers=mda,
    )
    assert location_history.status_code == 200, location_history.text
    loc_actions = [item["action"] for item in location_history.json()["items"]]
    assert loc_actions == ["stock_location.updated", "stock_location.created"]
    assert "renamed" in location_history.json()["items"][0]["summary"]

    # Movement + supplier receipt coverage on the same material.
    _opening(client, inv, material_id, loc2["id"], 5, key="mw11-open")
    received = client.post(
        "/v1/inventory/receipts",
        json={
            "material_id": material_id,
            "location_id": loc2["id"],
            "quantity": 2,
            "condition": "new",
            "supplier_name": "MW11 Supplier",
            "grn_reference": "MW11-GRN-1",
            "received_cost_price_minor": 55555,
        },
        headers={**sys, "Idempotency-Key": "mw11-recv"},
    )
    assert received.status_code == 201, received.text
    proposal = _adjustment(
        client, inv, material_id, loc2["id"], "decrease", 1, key="mw11-adj"
    )
    approved = _decide(
        client, sys, proposal["id"], key="mw11-adj-ok", comment="Checked against shelf."
    )
    assert approved.status_code == 200, approved.text

    # MDA history: full values including price/GST/cost + summaries.
    mda_history = _history(client, mda, "material", material_id, {"limit": 100})
    items = mda_history["items"]
    actions = {item["action"] for item in items}
    assert {
        "material.created",
        "material.updated",
        "material.image_updated",
        "inventory.opening",
        "inventory.received",
        "inventory.proposed",
        "inventory.approved",
    } <= actions
    assert all(item["entity"] in {"material", "inventory_transaction"} for item in items)
    updated = next(
        item
        for item in items
        if item["action"] == "material.updated"
        and item.get("after", {}).get("unit_price_minor") == 15000
        and item.get("before", {}).get("unit_price_minor") == 12345
    )
    assert updated["before"]["unit_price_minor"] == 12345
    assert updated["before"]["gst_rate_bp"] == 1800
    assert updated["before"]["cost_price_minor"] == 98765
    assert updated["after"]["unit_price_minor"] == 15000
    assert updated["after"]["gst_rate_bp"] == 2000
    assert updated["after"]["cost_price_minor"] == 111111
    assert updated["after"]["chargeable"] is True
    assert updated["after"]["minimum_level"] == 3.0
    assert updated["after"]["default_location_id"] == loc2["id"]
    assert updated["price_visible"] is True
    assert updated["cost_visible"] is True
    assert updated["actor_name"] == "MW11 mda"
    assert "master_data_admin" in updated["actor_roles"]
    assert updated["actor_phone_masked"] == "***460"
    assert updated["request_id"]
    assert "sale price" in updated["summary"]
    assert "₹150.00" in updated["summary"]
    assert "material.updated" not in updated["summary"]

    deactivated = next(
        item
        for item in items
        if item["action"] == "material.updated"
        and item.get("after", {}).get("active") is False
    )
    assert "deactivated" in deactivated["summary"]
    reactivated = next(
        item
        for item in items
        if item["action"] == "material.updated"
        and item.get("before", {}).get("active") is False
    )
    assert "reactivated" in reactivated["summary"]
    image_events = [item for item in items if item["action"] == "material.image_updated"]
    assert any(item["after"]["operation"] == "upload" for item in image_events)
    assert any(item["after"]["operation"] == "delete" for item in image_events)
    assert any("uploaded" in item["summary"] for item in image_events)
    assert any("removed" in item["summary"] for item in image_events)

    # Inventory user: price/GST visible, cost/valuation masked in both master
    # snapshots and nested transaction snapshots; summary never leaks cost.
    inv_history = _history(client, inv, "material", material_id, {"limit": 100})
    inv_items = inv_history["items"]
    assert len(inv_items) == len(items)
    inv_updated = next(
        item
        for item in inv_items
        if item["action"] == "material.updated"
        and item.get("after", {}).get("unit_price_minor") == 15000
        and item.get("before", {}).get("unit_price_minor") == 12345
    )
    assert inv_updated["price_visible"] is True
    assert inv_updated["cost_visible"] is False
    assert inv_updated["after"]["unit_price_minor"] == 15000
    assert inv_updated["after"]["gst_rate_bp"] == 2000
    assert inv_updated["after"]["cost_price_minor"] is None
    assert inv_updated["before"]["cost_price_minor"] is None
    assert "111111" not in str(inv_updated)
    assert "98765" not in str(inv_updated)
    received_event = next(
        item for item in inv_items if item["action"] == "inventory.received"
    )
    assert received_event["after"]["received_cost_price_minor"] is None
    assert received_event["cost_visible"] is False
    assert "55555" not in str(received_event)
    assert "555.55" not in received_event["summary"]
    assert "Supplier receipt recorded" in received_event["summary"]
    assert "MW11-GRN-1" in received_event["summary"]
    inv_summary_dump = " ".join(item["summary"] for item in inv_items)
    assert "1111.11" not in inv_summary_dump
    assert "987.65" not in inv_summary_dump
    assert "₹150.00" in inv_summary_dump

    # Workload actor parity: same masking as the same user's JWT.
    workload_inv = client.get(
        f"/v1/audit/entities/material/{material_id}",
        params={"limit": 100},
        headers=_workload_headers(INV_PHONE),
    )
    assert workload_inv.status_code == 200, workload_inv.text
    assert workload_inv.json() == inv_history
    workload_mda = client.get(
        f"/v1/audit/entities/material/{material_id}",
        params={"limit": 100},
        headers=_workload_headers(MDA_PHONE),
    )
    assert workload_mda.status_code == 200, workload_mda.text
    assert workload_mda.json() == mda_history

    # Movement audit history shows proposal/decision actors, note and status.
    movement_history = _history(
        client, inv, "inventory_transaction", proposal["id"], {"limit": 50}
    )
    movement_actions = [item["action"] for item in movement_history["items"]]
    assert movement_actions == ["inventory.approved", "inventory.proposed"]
    approved_event = movement_history["items"][0]
    assert approved_event["before"]["status"] == "proposed"
    assert approved_event["after"]["status"] == "approved"
    assert approved_event["after"]["comment"] == "Checked against shelf."
    assert approved_event["actor_name"] == "MW11 sys"
    assert "Movement approved" in approved_event["summary"]
    assert "MW11-MAT" in approved_event["summary"]
    assert movement_history["items"][1]["actor_name"] == "MW11 inv"
    assert "Movement proposed" in movement_history["items"][1]["summary"]

    # Role negatives and workload fail-closed.
    for headers in (
        actors["manager"][0],
        actors["website"][0],
        actors["field"][0],
    ):
        denied = client.get(
            f"/v1/audit/entities/material/{material_id}", headers=headers
        )
        assert denied.status_code == 403, denied.text
        assert denied.json()["code"] == "FORBIDDEN"
        denied_all = client.get("/v1/audit", headers=headers)
        assert denied_all.status_code == 403, denied_all.text
    missing = client.get(
        f"/v1/audit/entities/material/{material_id}", headers=_workload_headers()
    )
    assert missing.status_code == 401, missing.text
    assert missing.json()["code"] == "ACTOR_REQUIRED"

    # Non-admin entity policy; system_admin can read all entities.
    assert client.get("/v1/audit", params={"entity": "user"}, headers=mda).status_code == 403
    assert client.get("/v1/audit", params={"entity": "user"}, headers=sys).status_code == 200


def test_sensitive_keys_and_future_price_masking() -> None:
    now = datetime.now(timezone.utc)
    row = AuditLog(
        id=uuid.uuid4(),
        entity="material",
        entity_id=uuid.uuid4(),
        action="material.updated",
        actor_user_id=None,
        before={"unit_price_minor": 1000, "cost_price_minor": 5000, "phone": "+919700000001"},
        after={
            "unit_price_minor": 2000,
            "cost_price_minor": 9000,
            "phone": "+919700000462",
            "gstin": SYNTHETIC_GSTIN,
            "nested": {"received_cost_price_minor": 7000, "unit_price_minor": 3000},
        },
        created_at=now,
    )
    inv_visibility = PricingVisibility(
        price_visible=True, cost_visible=False, roles=frozenset({"inventory_user"})
    )
    serialized = serialize_audit_event(
        row,
        visibility=inv_visibility,
        actor=None,
        actor_roles=["inventory_user"],
    )
    assert serialized["before"]["unit_price_minor"] == 1000
    assert serialized["before"]["cost_price_minor"] is None
    assert serialized["after"]["unit_price_minor"] == 2000
    assert serialized["after"]["cost_price_minor"] is None
    assert serialized["after"]["nested"]["received_cost_price_minor"] is None
    assert serialized["after"]["nested"]["unit_price_minor"] == 3000
    assert "phone" not in serialized["before"]
    assert "phone" not in serialized["after"]
    assert "gstin" not in serialized["after"]
    assert "9000" not in serialized["summary"]
    assert "5000" not in serialized["summary"]
    assert serialized["price_visible"] is True
    assert serialized["cost_visible"] is False

    # Future/no-price role: price + GST + cost masked everywhere/summary safe.
    no_price = PricingVisibility(price_visible=False, cost_visible=False, roles=frozenset())
    masked = serialize_audit_event(
        row, visibility=no_price, actor=None, actor_roles=[]
    )
    assert masked["after"]["unit_price_minor"] is None
    assert masked["after"]["nested"]["unit_price_minor"] is None
    assert "2000" not in masked["summary"]
    assert "20.00" not in masked["summary"]
    assert masked["price_visible"] is False

    # System admin keeps sensitive values and costs.
    admin_visibility = PricingVisibility(
        price_visible=True, cost_visible=True, roles=frozenset({"system_admin"})
    )
    full = serialize_audit_event(
        row,
        visibility=admin_visibility,
        actor=None,
        actor_roles=["system_admin"],
    )
    assert full["after"]["cost_price_minor"] == 9000
    assert full["after"]["phone"] == "+919700000462"
    assert full["after"]["gstin"] == SYNTHETIC_GSTIN


def test_movement_reject_override_and_related_material_history(
    client, approved_centre, register_user
) -> None:
    actors = _actors(client, register_user)
    inv = actors["inv"][0]
    sys = actors["sys"][0]
    loc = _location(client, inv, "MW11-MOVE-LOC", key="mw11-move-loc")
    material = _material(client, inv, "MW11-MOVE-MAT", loc["id"], key="mw11-move-mat")
    material_id = material["id"]
    _opening(client, inv, material_id, loc["id"], 5, key="mw11-move-open")
    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material_id,
            "location_id": loc["id"],
            "quantity": 1,
            "source_type": "manual",
        },
        headers={**sys, "Idempotency-Key": "mw11-move-hold"},
    )
    assert hold.status_code == 201, hold.text

    leftover = _adjustment(
        client, inv, material_id, loc["id"], "increase", 1, key="mw11-move-rej"
    )
    rejected = _decide(
        client,
        sys,
        leftover["id"],
        key="mw11-move-rej-ok",
        decision="reject",
        comment="Wrong quantity counted in field",
    )
    assert rejected.status_code == 200, rejected.text
    reject_history = _history(client, inv, "inventory_transaction", leftover["id"])
    reject_event = next(
        item for item in reject_history["items"] if item["action"] == "inventory.rejected"
    )
    assert reject_event["before"]["status"] == "proposed"
    assert reject_event["after"]["status"] == "rejected"
    assert reject_event["after"]["comment"] == "Wrong quantity counted in field"
    assert "Wrong quantity counted in field" in reject_event["summary"]
    assert "rejected" in reject_event["summary"].lower()

    overdraw = _adjustment(
        client, inv, material_id, loc["id"], "decrease", 20, key="mw11-move-ovr"
    )
    override = _decide(
        client,
        sys,
        overdraw["id"],
        key="mw11-move-ovr-ok",
        allow_negative=True,
        override_reason="Emergency repair confirmed by manager",
    )
    assert override.status_code == 200, override.text
    override_history = _history(client, inv, "inventory_transaction", overdraw["id"])
    override_event = next(
        item
        for item in override_history["items"]
        if item["action"] == "inventory.approved_with_override"
    )
    assert override_event["after"]["status"] == "approved"
    assert override_event["after"]["override_reason"] == (
        "Emergency repair confirmed by manager"
    )
    assert override_event["after"]["projected_before"] == -15.0
    assert "negative-stock override" in override_event["summary"]
    assert "Emergency repair confirmed by manager" in override_event["summary"]
    assert "-15.0" in override_event["summary"]

    material_history = _history(client, inv, "material", material_id, {"limit": 100})
    related_txn_ids = {
        item["entity_id"]
        for item in material_history["items"]
        if item["entity"] == "inventory_transaction"
    }
    assert {leftover["id"], overdraw["id"]} <= related_txn_ids
    assert any(
        item["entity"] == "inventory_hold" and item["action"] == "inventory_hold.created"
        for item in material_history["items"]
    )
    # Generic /audit entity/entity_id returns the exact entity only (material
    # history related rows are the convenience endpoint/material history).
    exact = client.get(
        "/v1/audit",
        params={"entity": "material", "entity_id": material_id, "limit": 100},
        headers=sys,
    )
    assert exact.status_code == 200, exact.text
    assert all(item["entity"] == "material" for item in exact.json()["items"])
    # MW-14: the global listing/export is MASTER_DATA_ROLES only; inventory_user
    # keeps operational entity history via the MW-11 convenience endpoint.
    assert client.get("/v1/audit", headers=inv).status_code == 403


def test_audit_filters_pagination_ordering_immutability_and_no_recursion(
    client, approved_centre, register_user
) -> None:
    actors = _actors(client, register_user)
    mda, mda_id = actors["mda"]
    sys = actors["sys"][0]
    entity_id = uuid.uuid4()
    base = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    factory = client.app.state.session_factory
    with factory() as db:
        for index in range(70):
            created_at = base + timedelta(minutes=index // 2)
            is_material = index < 65
            db.add(
                AuditLog(
                    id=uuid.uuid4(),
                    entity="material" if is_material else "stock_location",
                    entity_id=entity_id if is_material else uuid.uuid4(),
                    action=(
                        "material.created"
                        if index == 0
                        else "material.updated"
                        if index % 2
                        else "material.image_updated"
                    ),
                    actor_user_id=uuid.UUID(mda_id) if index % 2 else None,
                    request_id=f"req-{index:03d}",
                    before={"name": f"old-{index}"},
                    after={"name": f"new-{index}"},
                    created_at=created_at,
                )
            )
        db.commit()
        before_count = len(db.scalars(select(AuditLog)).all())

    first = client.get(
        "/v1/audit",
        params={"entity": "material", "entity_id": str(entity_id)},
        headers=mda,
    )
    assert first.status_code == 200, first.text
    page1 = first.json()
    assert len(page1["items"]) == 50
    assert page1["next_cursor"]
    keys = [(item["created_at"], item["id"]) for item in page1["items"]]
    assert keys == sorted(keys, reverse=True)
    second = client.get(
        "/v1/audit",
        params={
            "entity": "material",
            "entity_id": str(entity_id),
            "limit": 50,
            "cursor": page1["next_cursor"],
        },
        headers=mda,
    )
    assert second.status_code == 200, second.text
    page2 = second.json()
    assert page2["next_cursor"] is None
    all_items = page1["items"] + page2["items"]
    assert len(all_items) == 65
    assert len({item["id"] for item in all_items}) == len(all_items)

    # Default limit 50 already checked; max 200 accepted; >200 rejected.
    maxed = client.get("/v1/audit", params={"limit": 200}, headers=mda)
    assert maxed.status_code == 200, maxed.text
    too_big = client.get("/v1/audit", params={"limit": 201}, headers=mda)
    assert too_big.status_code == 422, too_big.text

    # Invalid cursor / UUID / range.
    bad_cursor = client.get("/v1/audit", params={"cursor": "not-a-cursor"}, headers=mda)
    assert bad_cursor.status_code == 422, bad_cursor.text
    assert bad_cursor.json()["fields"][0]["field"] == "cursor"
    bad_uuid = client.get("/v1/audit", params={"entity_id": "not-a-uuid"}, headers=mda)
    assert bad_uuid.status_code == 422, bad_uuid.text
    inverted = client.get(
        "/v1/audit",
        params={"date_from": "2026-12-10T00:00:00Z", "date_to": "2026-12-01T00:00:00Z"},
        headers=mda,
    )
    assert inverted.status_code == 422, inverted.text
    assert inverted.json()["fields"][0]["field"] == "date_from"

    # Action prefix/exact and actor/date filters.
    exact_action = client.get(
        "/v1/audit",
        params={"entity": "material", "action": "material.updated"},
        headers=mda,
    )
    assert exact_action.status_code == 200, exact_action.text
    assert exact_action.json()["items"]
    assert all(
        item["action"] == "material.updated" for item in exact_action.json()["items"]
    )
    prefix_action = client.get(
        "/v1/audit",
        params={"entity": "material", "action": "material", "limit": 200},
        headers=mda,
    )
    assert prefix_action.status_code == 200, prefix_action.text
    assert {
        item["action"] for item in prefix_action.json()["items"]
    } == {"material.created", "material.updated", "material.image_updated"}
    wildcard = client.get(
        "/v1/audit",
        params={"entity": "material", "action": "material.image*"},
        headers=mda,
    )
    assert wildcard.status_code == 200, wildcard.text
    assert all(item["action"] == "material.image_updated" for item in wildcard.json()["items"])

    by_actor = client.get(
        "/v1/audit",
        params={"entity": "material", "actor_user_id": mda_id, "limit": 200},
        headers=mda,
    )
    assert by_actor.status_code == 200, by_actor.text
    assert by_actor.json()["items"]
    assert all(item["actor_user_id"] == mda_id for item in by_actor.json()["items"])
    by_phone = client.get(
        "/v1/audit",
        params={"entity": "material", "actor_phone": MDA_PHONE, "limit": 200},
        headers=mda,
    )
    assert by_phone.status_code == 200, by_phone.text
    assert {item["id"] for item in by_phone.json()["items"]} == {
        item["id"] for item in by_actor.json()["items"]
    }
    by_date = client.get(
        "/v1/audit",
        params={
            "entity": "material",
            "date_from": "2026-12-01T10:10:00Z",
            "date_to": "2026-12-01T10:12:00Z",
            "limit": 200,
        },
        headers=mda,
    )
    assert by_date.status_code == 200, by_date.text
    assert by_date.json()["items"]

    # System admin sees all entities while MDA is limited to inventory entities.
    system_all = client.get("/v1/audit", params={"limit": 200}, headers=sys)
    assert system_all.status_code == 200, system_all.text
    assert {item["entity"] for item in system_all.json()["items"]} >= {
        "material",
        "stock_location",
    }
    mda_all = client.get("/v1/audit", params={"limit": 200}, headers=mda)
    assert mda_all.status_code == 200, mda_all.text
    assert {item["entity"] for item in mda_all.json()["items"]} <= {
        "material",
        "inventory_transaction",
        "inventory_balance",
        "inventory_hold",
        "stock_location",
        "stock_transfer",
        "import_batch",
        "centre",
    }

    # Read-only API and no audit recursion (reads write no rows).
    for method in ("put", "patch", "delete", "post"):
        response = getattr(client, method)("/v1/audit", headers=mda)
        assert response.status_code == 405, (method, response.status_code)
    client.get("/v1/audit", headers=mda)
    _history(client, mda, "material", str(entity_id))
    with factory() as db:
        after_count = len(db.scalars(select(AuditLog)).all())
    assert after_count == before_count
    assert client.app.state.settings.audit_retention_years == 7


def test_import_events_visible_in_audit_history(
    client, approved_centre, register_user
) -> None:
    actors = _actors(client, register_user)
    mda = actors["mda"][0]
    content = _csv_bytes(
        MATERIAL_HEADERS,
        [_material_row(code="MW11-IMPORTED", name="MW11 Imported")],
    )
    dry = _dry_run(client, mda, dataset="materials", content=content)
    assert dry.status_code == 200, dry.text
    batch_id = dry.json()["id"]
    confirmed = _confirm(client, mda, batch_id, key="mw11-import-confirm")
    assert confirmed.status_code == 200, confirmed.text
    response = client.get(
        "/v1/audit",
        params={"entity": "import_batch", "entity_id": batch_id, "limit": 50},
        headers=mda,
    )
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    actions = {item["action"] for item in items}
    assert {"import.validated", "import.completed"} <= actions
    completed = next(item for item in items if item["action"] == "import.completed")
    assert "Import completed" in completed["summary"]
    assert "materials" in completed["summary"]

    # Row-level material.created audit carries the import request_id and shows
    # in material history.
    materials = client.get(
        "/v1/materials", params={"q": "MW11-IMPORTED"}, headers=mda
    )
    assert materials.status_code == 200, materials.text
    material = materials.json()["items"][0]
    history = _history(client, mda, "material", material["id"])
    created = next(
        item for item in history["items"] if item["action"] == "material.created"
    )
    assert created["request_id"] == f"import:{batch_id}"


def test_migration_0037_audit_read_indexes(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "migration-0037.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0036")
    engine = create_engine(url)
    try:
        before = {idx["name"] for idx in inspect(engine).get_indexes("audit_log")}
        assert "ix_audit_log_entity_entity_created" not in before
        command.upgrade(config, "head")
        after = {idx["name"] for idx in inspect(engine).get_indexes("audit_log")}
        assert {
            "ix_audit_log_entity_entity_created",
            "ix_audit_log_action",
            "ix_audit_log_actor_user_id",
        } <= after
        command.downgrade(config, "0036")
        downgraded = {idx["name"] for idx in inspect(engine).get_indexes("audit_log")}
        assert "ix_audit_log_entity_entity_created" not in downgraded
        assert "ix_audit_log_action" not in downgraded
        assert "ix_audit_log_actor_user_id" not in downgraded
    finally:
        engine.dispose()
