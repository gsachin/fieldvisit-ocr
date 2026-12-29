"""T15 / WEB-03: deduct stock once on material issue (parts release).

Covers the approved T15 design:
* release posts one ``issued`` stock-out ledger row and balance projection update
  in the same transaction; replaying the same Idempotency-Key deducts once;
* linked used/replaced consumption is recorded with ``stock_prepaid=True`` (raw
  quantity counts against the release, stock effect zero) so the trap of an
  ordinary used movement at issue cannot block the engineer's later usage;
* unused (new) returns restore stock once and free release/quote capacity;
  used returns add used stock once without freeing capacity; both are bounded;
* reversal restores unconsumed/unreturned issued stock once, refuses while
  linked movements are pending, and keeps consumed quantity against the quote;
* legacy releases (no ``stock_posted_at``) keep the old behaviour; migration
  0053 round-trip is guarded.
"""
from __future__ import annotations

import uuid
from decimal import Decimal
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, select, text

from app.db.models import InventoryTransaction, PartsRelease
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType
from app.services import inventory as inventory_service
from tests.conftest import ADMIN_PHONE
from tests.step5_support import add_material, approve_material, in_progress_ticket
from tests.t14_lifecycle_support import issue_full_chain, preparer_headers

BACKEND_DIR = Path(__file__).resolve().parents[1]
SELLER_GSTIN = "27" + "ABCPE" + "1234F1ZB"
MH_GSTIN = "27" + "ABCPE" + "1234F1ZB"


def _configure_seller(client) -> None:
    settings = client.app.state.settings
    settings.company_gstin = SELLER_GSTIN
    settings.company_state_code = "27"
    settings.company_legal_name = "Anita Medical Systems Pvt Ltd"


def _set_centre_tax(client, centre_id: str) -> None:
    from app.db.models import Centre

    factory = client.app.state.session_factory
    with factory() as db:
        centre = db.get(Centre, uuid.UUID(centre_id))
        assert centre is not None
        centre.gstin = MH_GSTIN
        centre.address.state = "Maharashtra"
        db.commit()


def _location(client, headers, code: str, key: str) -> dict:
    actor_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    listed = client.get(
        "/v1/stock-locations?include_inactive=true", headers=actor_headers
    )
    assert listed.status_code == 200, listed.text
    for item in listed.json()["items"]:
        if item["code"] == code:
            return item
    created = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**actor_headers, "Idempotency-Key": key},
    )
    assert created.status_code == 201, created.text
    return created.json()


def _material(
    client,
    headers,
    *,
    code: str,
    location_id: str,
    key: str,
    serialised: bool = False,
) -> dict:
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": code,
            "unit": "pcs",
            "chargeable": True,
            "unit_price_minor": 10000,
            "default_location_id": location_id,
            "hsn_sac": "8481",
            "gst_rate_bp": 1800,
            "serialised": serialised,
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _setup(
    client,
    headers,
    approved_centre,
    mobile_headers,
    *,
    key: str,
    quote_qty: int = 5,
    seed: int | None = 10,
    serialised: bool = False,
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"])
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=f"{key}-tkt"
    )
    location = _location(client, headers, f"T15-{key}-LOC", f"{key}-loc")
    material = _material(
        client,
        headers,
        code=f"T15-{key.upper()}-MAT",
        location_id=location["id"],
        key=f"{key}-mat",
        serialised=serialised,
    )
    quote_lines = [
        {
            "kind": "part",
            "material_id": material["id"],
            "description": "T15 part",
            "hsn_sac": "8481",
            "quantity": quote_qty,
            "unit": "pcs",
            "rate_paise": 10000,
            "discount_paise": 0,
            "gst_rate_bp": 1800,
        },
        {
            "kind": "service",
            "description": "Installation service",
            "hsn_sac": "9987",
            "quantity": 1,
            "unit": "job",
            "rate_paise": 5000,
            "discount_paise": 0,
            "gst_rate_bp": 1800,
        },
    ]
    quote = client.post(
        "/v1/quotations",
        json={"ticket_id": ticket["id"], "lines": quote_lines},
        # CQW/Q01 (Rule A): client-priced lines are a web-preparer capability.
        headers={**preparer_headers(), "Idempotency-Key": f"{key}-q"},
    )
    assert quote.status_code == 201, quote.text
    quote_id = quote.json()["id"]
    issued = issue_full_chain(client, quote_id, key=key)
    assert issued["status"] == "issued"
    accepted = client.post(
        f"/v1/quotations/{quote_id}/accept",
        headers={**mobile_headers, "Idempotency-Key": f"{key}-accept"},
    )
    assert accepted.status_code == 200, accepted.text
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": quote_id,
            "po_number": f"PO-T15-{key.upper()}",
            "gstin": MH_GSTIN,
            "lines": [
                {
                    "description": line["description"],
                    "hsn_sac": line["hsn_sac"],
                    "quantity": line["quantity"],
                    "rate_paise": line["rate_paise"],
                    "discount_paise": line["discount_paise"],
                    "gst_rate_bp": line["gst_rate_bp"],
                }
                for line in quote_lines
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": f"{key}-po"},
    )
    assert po.status_code == 201, po.text
    po_id = po.json()["id"]
    admin_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    approved = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={},
        headers={**admin_headers, "Idempotency-Key": f"{key}-po-approve"},
    )
    assert approved.status_code == 200, approved.text
    if seed is not None:
        opening = client.post(
            "/v1/inventory/opening-stock",
            json={
                "material_id": material["id"],
                "location_id": location["id"],
                "quantity": seed,
                "condition": "new",
                "reason": "Opening stock for T15 test",
            },
            headers={**admin_headers, "Idempotency-Key": f"{key}-open"},
        )
        assert opening.status_code == 201, opening.text
    return {
        "ticket": ticket,
        "location": location,
        "material": material,
        "quote_id": quote_id,
        "po_id": po_id,
        "headers": admin_headers,
    }


def _release(
    client,
    headers,
    quote_id: str,
    po_id: str,
    quantity: float | int,
    *,
    key: str,
    line_no: int = 1,
    part_serials: list[str] | None = None,
):
    line: dict = {"line_no": line_no, "quantity": quantity}
    if part_serials is not None:
        line["part_serials"] = part_serials
    return client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [line],
        },
        headers={**headers, "Idempotency-Key": key},
    )


def _availability(client, headers, material_id: str, location_id: str) -> dict:
    response = client.get(
        "/v1/inventory/availability",
        params={"material_id": material_id, "location_id": location_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    assert items, response.text
    return items[0]


def _reject(client, headers, txn_id: str, *, key: str) -> dict:
    response = client.post(
        f"/v1/inventory/transactions/{txn_id}/decision",
        json={
            "decision": "reject",
            "comment": "Engineer withdrew the usage entry.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _assert_drift_empty(client, material_id: str) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        drift = inventory_service.balance_drift(
            db, material_id=uuid.UUID(material_id)
        )
    assert drift == [], drift


def _ledger(client, material_id: str) -> list[InventoryTransaction]:
    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.scalars(
            select(InventoryTransaction)
            .where(InventoryTransaction.material_id == uuid.UUID(material_id))
            .order_by(InventoryTransaction.created_at, InventoryTransaction.id)
        ).all()
        for row in rows:
            db.expunge(row)
    return list(rows)


def test_issue_deducts_stock_once_and_repeat_request_is_idempotent(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-issue", quote_qty=5
    )
    material_id = ctx["material"]["id"]
    location_id = ctx["location"]["id"]

    released = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 5, key="t15-issue-1"
    )
    assert released.status_code == 201, released.text
    item = released.json()["items"][0]
    assert item["status"] == "approved"
    assert item["stock_posted_at"] is not None
    release_id = item["id"]

    row = _availability(client, ctx["headers"], material_id, location_id)
    assert row["on_hand"] == 5
    assert row["new_quantity"] == 5
    _assert_drift_empty(client, material_id)

    rows = _ledger(client, material_id)
    issued = [r for r in rows if r.transaction_type is InventoryTxnType.ISSUED]
    assert len(issued) == 1
    assert issued[0].quantity == Decimal("5")
    assert issued[0].status is InventoryTxnStatus.APPROVED
    assert issued[0].parts_release_id == uuid.UUID(release_id)
    assert issued[0].condition == "new"

    # Same Idempotency-Key replay returns the stored response, no second row.
    replay = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 5, key="t15-issue-1"
    )
    assert replay.status_code == 201, replay.text
    assert replay.json()["items"][0]["id"] == release_id
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 5
    assert len([r for r in _ledger(client, material_id) if r.transaction_type is InventoryTxnType.ISSUED]) == 1
    _assert_drift_empty(client, material_id)

    # A repeated request with a new key hits the quote cap and changes nothing.
    repeat = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 5, key="t15-issue-2"
    )
    assert repeat.status_code == 409, repeat.text
    assert repeat.json()["code"] == "RELEASE_EXCEEDS_QUOTE"
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 5
    _assert_drift_empty(client, material_id)


def test_insufficient_stock_blocks_release_without_stock_movement(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-block", quote_qty=2, seed=None
    )
    material_id = ctx["material"]["id"]

    blocked = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 1, key="t15-block-1"
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "RELEASE_BLOCKED"
    rows = _ledger(client, material_id)
    assert [r for r in rows if r.transaction_type is InventoryTxnType.ISSUED] == []
    factory = client.app.state.session_factory
    with factory() as db:
        releases = db.scalars(
            select(PartsRelease).where(
                PartsRelease.material_id == uuid.UUID(material_id)
            )
        ).all()
        assert len(releases) == 1
        assert releases[0].status == "blocked"
        assert releases[0].stock_posted_at is None
        assert "Insufficient stock" in (releases[0].blocked_reason or "")
    _assert_drift_empty(client, material_id)


def test_issue_then_use_does_not_deduct_twice_and_trap_is_closed(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-use", quote_qty=3
    )
    material_id = ctx["material"]["id"]
    location_id = ctx["location"]["id"]
    released = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 3, key="t15-use-rel"
    )
    assert released.status_code == 201, released.text
    release_id = released.json()["items"][0]["id"]

    # Issue deducted 10 -> 7; the issue row is not counted as consumption.
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 7

    used_one = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=1, key="t15-use-1"
    )
    assert used_one.status_code == 201, used_one.text
    used_one_body = used_one.json()
    assert used_one_body["parts_release_id"] == release_id
    assert used_one_body["stock_prepaid"] is True
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 7
    approved = approve_material(
        client, ctx["headers"], used_one_body["id"], key="t15-use-1-ok"
    )
    assert approved["status"] == "approved"
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 7
    _assert_drift_empty(client, material_id)

    # Remaining release capacity 2 is still available after the issue.
    used_two = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=2, key="t15-use-2"
    )
    assert used_two.status_code == 201, used_two.text
    assert used_two.json()["stock_prepaid"] is True
    approve_material(client, ctx["headers"], used_two.json()["id"], key="t15-use-2-ok")
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 7

    # The 3 released units are genuinely consumed; a fourth used is blocked.
    exhausted = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=1, key="t15-use-3"
    )
    assert exhausted.status_code == 409, exhausted.text
    assert exhausted.json()["code"] == "COMMERCIAL_RELEASE_REQUIRED"
    _assert_drift_empty(client, material_id)


def test_rejected_consumption_frees_capacity_without_stock_change(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-reject", quote_qty=1
    )
    material_id = ctx["material"]["id"]
    location_id = ctx["location"]["id"]
    released = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 1, key="t15-reject-rel"
    )
    assert released.status_code == 201, released.text
    proposal = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=1, key="t15-reject-1"
    )
    assert proposal.status_code == 201, proposal.text
    _reject(client, ctx["headers"], proposal.json()["id"], key="t15-reject-1-reject")
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 9

    retry = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=1, key="t15-reject-2"
    )
    assert retry.status_code == 201, retry.text
    assert retry.json()["stock_prepaid"] is True
    _assert_drift_empty(client, material_id)


def test_returns_restore_stock_once_and_are_bounded(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-ret", quote_qty=5
    )
    material_id = ctx["material"]["id"]
    location_id = ctx["location"]["id"]
    released = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 5, key="t15-ret-rel"
    )
    assert released.status_code == 201, released.text
    release_id = released.json()["items"][0]["id"]

    used_first = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=2, key="t15-ret-use-1"
    )
    assert used_first.status_code == 201, used_first.text
    approve_material(client, ctx["headers"], used_first.json()["id"], key="t15-ret-use-1-ok")
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 5

    # Unused return (condition new) restores stock once and frees capacity.
    returned_unused = client.post(
        f"/v1/tickets/{ctx['ticket']['id']}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": 1,
            "condition": "new",
            "reason": "Unused part returned from site",
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "t15-ret-unused"},
    )
    assert returned_unused.status_code == 201, returned_unused.text
    ret_body = returned_unused.json()
    assert ret_body["parts_release_id"] == release_id
    assert ret_body["stock_prepaid"] is False
    approve_material(client, ctx["headers"], ret_body["id"], key="t15-ret-unused-ok")
    row = _availability(client, ctx["headers"], material_id, location_id)
    assert row["on_hand"] == 6
    assert row["new_quantity"] == 6

    # A used return cannot exceed consumed quantity even while the total
    # returns are still below the released quantity (2 consumed, 1 returned
    # unused: requesting 3 used returns makes 4 total <= 5, but 3 > 2 consumed).
    too_many_used = client.post(
        f"/v1/tickets/{ctx['ticket']['id']}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": 3,
            "condition": "used",
            "reason": "Over-return used stock",
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "t15-ret-used-over-early"},
    )
    assert too_many_used.status_code == 409, too_many_used.text
    assert too_many_used.json()["code"] == "RETURN_EXCEEDS_CONSUMPTION"
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 6

    # Capacity was 5 - 2 consumed - 1 unused returned = 2.
    used_rest = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=2, key="t15-ret-use-2"
    )
    assert used_rest.status_code == 201, used_rest.text
    approve_material(client, ctx["headers"], used_rest.json()["id"], key="t15-ret-use-2-ok")
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 6
    exhausted = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=1, key="t15-ret-use-3"
    )
    assert exhausted.status_code == 409, exhausted.text

    # Used/collected return adds stock once without freeing release capacity.
    returned_used = client.post(
        f"/v1/tickets/{ctx['ticket']['id']}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": 1,
            "condition": "used",
            "reason": "Failed used part returned from site",
            "original_transaction_id": used_first.json()["id"],
        },
        headers={**mobile_headers, "Idempotency-Key": "t15-ret-used"},
    )
    assert returned_used.status_code == 201, returned_used.text
    used_ret_body = returned_used.json()
    assert used_ret_body["parts_release_id"] == release_id
    approve_material(
        client, ctx["headers"], used_ret_body["id"], key="t15-ret-used-ok"
    )
    row = _availability(client, ctx["headers"], material_id, location_id)
    assert row["on_hand"] == 7
    assert row["new_quantity"] == 6

    # Total returns cannot exceed the released quantity (2 already returned;
    # a third+fourth unit exceeds quantity 5 across both conditions).
    too_many_total = client.post(
        f"/v1/tickets/{ctx['ticket']['id']}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": 4,
            "condition": "used",
            "reason": "Over-return used stock",
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "t15-ret-used-over"},
    )
    assert too_many_total.status_code == 409, too_many_total.text
    assert too_many_total.json()["code"] == "RETURN_EXCEEDS_RELEASE"

    # Unused returns cannot exceed unconsumed quantity either.
    too_many_unused = client.post(
        f"/v1/tickets/{ctx['ticket']['id']}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": 2,
            "condition": "new",
            "reason": "Over-return unused stock",
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "t15-ret-unused-over"},
    )
    assert too_many_unused.status_code == 409, too_many_unused.text
    assert too_many_unused.json()["code"] == "RETURN_EXCEEDS_RELEASE"
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 7
    _assert_drift_empty(client, material_id)


def test_reversal_blocks_pending_and_restores_unconsumed_once(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-rev", quote_qty=5
    )
    material_id = ctx["material"]["id"]
    location_id = ctx["location"]["id"]
    released = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 5, key="t15-rev-rel"
    )
    assert released.status_code == 201, released.text
    release_id = released.json()["items"][0]["id"]
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 5

    used = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=2, key="t15-rev-use"
    )
    assert used.status_code == 201, used.text
    pending_reverse = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**ctx["headers"], "Idempotency-Key": "t15-rev-pending-use"},
    )
    assert pending_reverse.status_code == 409, pending_reverse.text
    assert pending_reverse.json()["code"] == "RELEASE_HAS_PENDING_MOVEMENTS"
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 5
    approve_material(client, ctx["headers"], used.json()["id"], key="t15-rev-use-ok")

    unused_return = client.post(
        f"/v1/tickets/{ctx['ticket']['id']}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": 1,
            "condition": "new",
            "reason": "Unused part returned before reversal",
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "t15-rev-ret"},
    )
    assert unused_return.status_code == 201, unused_return.text
    pending_return_reverse = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**ctx["headers"], "Idempotency-Key": "t15-rev-pending-ret"},
    )
    assert pending_return_reverse.status_code == 409, pending_return_reverse.text
    assert pending_return_reverse.json()["code"] == "RELEASE_HAS_PENDING_MOVEMENTS"
    approve_material(
        client, ctx["headers"], unused_return.json()["id"], key="t15-rev-ret-ok"
    )
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 6

    # restore = Q5 - consumed2 - unused_returned1 = 2; stock 6 -> 8.
    reversed_resp = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**ctx["headers"], "Idempotency-Key": "t15-rev-ok"},
    )
    assert reversed_resp.status_code == 200, reversed_resp.text
    rev_body = reversed_resp.json()
    assert rev_body["status"] == "reversed"
    assert rev_body["reversal_of_id"] == release_id
    assert rev_body["stock_posted_at"] is None
    row = _availability(client, ctx["headers"], material_id, location_id)
    assert row["on_hand"] == 8
    assert row["new_quantity"] == 8

    rows = _ledger(client, material_id)
    restored = [
        r for r in rows if r.transaction_type is InventoryTxnType.ISSUE_REVERSED
    ]
    assert len(restored) == 1
    assert restored[0].quantity == Decimal("2")
    assert restored[0].parts_release_id == uuid.UUID(release_id)

    # Replaying the reversal key returns the stored result; a new key is 409.
    replay = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**ctx["headers"], "Idempotency-Key": "t15-rev-ok"},
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["id"] == rev_body["id"]
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 8
    reversed_again = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**ctx["headers"], "Idempotency-Key": "t15-rev-again"},
    )
    assert reversed_again.status_code == 409, reversed_again.text
    assert reversed_again.json()["code"] == "RELEASE_ALREADY_REVERSED"

    # A reversed release cannot receive returns.
    return_after_reverse = client.post(
        f"/v1/tickets/{ctx['ticket']['id']}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": 1,
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "t15-rev-ret-late"},
    )
    assert return_after_reverse.status_code == 422, return_after_reverse.text

    # Consumed 2 stays against quote quantity 5: only 3 can be released again.
    too_much = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 4, key="t15-rev-quote-over"
    )
    assert too_much.status_code == 409, too_much.text
    assert too_much.json()["code"] == "RELEASE_EXCEEDS_QUOTE"
    rerelease = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 3, key="t15-rev-quote-ok"
    )
    assert rerelease.status_code == 201, rerelease.text
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 5
    _assert_drift_empty(client, material_id)


def test_full_worked_chain_counts_each_unit_once(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-full", quote_qty=5
    )
    material_id = ctx["material"]["id"]
    location_id = ctx["location"]["id"]
    released = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 5, key="t15-full-rel"
    )
    assert released.status_code == 201, released.text
    release_id = released.json()["items"][0]["id"]

    first_use = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=2, key="t15-full-use-1"
    )
    assert first_use.status_code == 201, first_use.text
    approve_material(client, ctx["headers"], first_use.json()["id"], key="t15-full-use-1-ok")
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 5

    returned = client.post(
        f"/v1/tickets/{ctx['ticket']['id']}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": 1,
            "condition": "new",
            "reason": "Unused part returned from site",
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "t15-full-ret"},
    )
    assert returned.status_code == 201, returned.text
    approve_material(client, ctx["headers"], returned.json()["id"], key="t15-full-ret-ok")
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 6

    second_use = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=2, key="t15-full-use-2"
    )
    assert second_use.status_code == 201, second_use.text
    approve_material(client, ctx["headers"], second_use.json()["id"], key="t15-full-use-2-ok")
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 6

    # Q5 - U4 - R_unused1 = 0 restored; stock remains 6 (10 - 4 consumed).
    reversed_resp = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Closing the release after service."},
        headers={**ctx["headers"], "Idempotency-Key": "t15-full-rev"},
    )
    assert reversed_resp.status_code == 200, reversed_resp.text
    row = _availability(client, ctx["headers"], material_id, location_id)
    assert row["on_hand"] == 6
    assert row["new_quantity"] == 6
    rows = _ledger(client, material_id)
    assert [r for r in rows if r.transaction_type is InventoryTxnType.ISSUE_REVERSED] == []
    prepaid = [r for r in rows if r.stock_prepaid]
    assert len(prepaid) == 2
    assert sum((r.quantity for r in prepaid), Decimal("0")) == Decimal("4")
    # Consumed 4 stays counted against quote 5: 1 unit can still be released.
    final_release = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 1, key="t15-full-final"
    )
    assert final_release.status_code == 201, final_release.text
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 5
    _assert_drift_empty(client, material_id)


def test_legacy_release_keeps_old_consumption_and_reversal_behaviour(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-legacy", quote_qty=2
    )
    material_id = ctx["material"]["id"]
    location_id = ctx["location"]["id"]
    released = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 1, key="t15-legacy-rel"
    )
    assert released.status_code == 201, released.text
    release_id = released.json()["items"][0]["id"]

    # Simulate a pre-T15 approved release: no issue row, no stock_posted_at;
    # rebuild the projection from the opening row (10) as it was before T15.
    factory = client.app.state.session_factory
    with factory() as db:
        release = db.get(PartsRelease, uuid.UUID(release_id))
        assert release is not None
        release.stock_posted_at = None
        issue_rows = db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.parts_release_id == uuid.UUID(release_id),
                InventoryTransaction.transaction_type == InventoryTxnType.ISSUED,
            )
        ).all()
        for issue in issue_rows:
            db.delete(issue)
        db.flush()
        inventory_service.recompute_balances(
            db, material_id=uuid.UUID(material_id), commit=True
        )
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 10

    used = add_material(
        client, mobile_headers, ctx["ticket"]["id"], material_id, quantity=1, key="t15-legacy-use"
    )
    assert used.status_code == 201, used.text
    assert used.json()["parts_release_id"] == release_id
    assert used.json()["stock_prepaid"] is False
    approve_material(client, ctx["headers"], used.json()["id"], key="t15-legacy-use-ok")
    # Legacy consumption still deducts once at approval.
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 9

    reversed_resp = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Legacy release reversal."},
        headers={**ctx["headers"], "Idempotency-Key": "t15-legacy-rev"},
    )
    assert reversed_resp.status_code == 200, reversed_resp.text
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 9
    rows = _ledger(client, material_id)
    assert [r for r in rows if r.transaction_type is InventoryTxnType.ISSUE_REVERSED] == []
    _assert_drift_empty(client, material_id)


def test_serialised_release_requires_and_posts_serials(
    client, headers, approved_centre, mobile_headers
):
    ctx = _setup(
        client,
        headers,
        approved_centre,
        mobile_headers,
        key="t15-serial",
        quote_qty=2,
        seed=None,
        serialised=True,
    )
    material_id = ctx["material"]["id"]
    location_id = ctx["location"]["id"]

    # Seed two serialised units through approved returned movements.
    for idx, serial in enumerate(("T15-SN-0001", "T15-SN-0002"), start=1):
        proposed = client.post(
            f"/v1/tickets/{ctx['ticket']['id']}/materials",
            json={
                "material_id": material_id,
                "transaction_type": "returned",
                "quantity": 1,
                "condition": "new",
                "part_serial": serial,
                "reason": "Serialised stock seed",
                "location_id": location_id,
            },
            headers={**mobile_headers, "Idempotency-Key": f"t15-serial-seed-{idx}"},
        )
        assert proposed.status_code == 201, proposed.text
        approve_material(
            client, ctx["headers"], proposed.json()["id"], key=f"t15-serial-seed-{idx}-ok"
        )
    assert _availability(client, ctx["headers"], material_id, location_id)["on_hand"] == 2

    missing = _release(
        client, ctx["headers"], ctx["quote_id"], ctx["po_id"], 2, key="t15-serial-missing"
    )
    assert missing.status_code == 422, missing.text
    assert missing.json()["fields"][0]["field"] == "lines[0].part_serials"

    released = _release(
        client,
        ctx["headers"],
        ctx["quote_id"],
        ctx["po_id"],
        2,
        key="t15-serial-ok",
        part_serials=["T15-SN-0001", "T15-SN-0002"],
    )
    assert released.status_code == 201, released.text
    row = _availability(client, ctx["headers"], material_id, location_id)
    assert row["on_hand"] == 0
    rows = _ledger(client, material_id)
    issued = [r for r in rows if r.transaction_type is InventoryTxnType.ISSUED]
    assert sorted(r.part_serial for r in issued) == ["T15-SN-0001", "T15-SN-0002"]
    assert all(r.quantity == Decimal("1") for r in issued)
    _assert_drift_empty(client, material_id)


def test_release_and_reversal_require_inventory_or_system_admin(
    client, headers, approved_centre, mobile_headers, register_user
):
    from tests.test_mw13_security import _register_and_login

    ctx = _setup(
        client, headers, approved_centre, mobile_headers, key="t15-role", quote_qty=1
    )
    manager_headers, _ = _register_and_login(
        client,
        register_user,
        "+919700000771",
        name="T15 Manager",
        roles=("reporting_manager",),
        key="t15-role-mgr",
    )
    mda_headers, _ = _register_and_login(
        client,
        register_user,
        "+919700000772",
        name="T15 Master Data",
        roles=("master_data_admin",),
        key="t15-role-mda",
    )
    inventory_headers, _ = _register_and_login(
        client,
        register_user,
        "+919700000773",
        name="T15 Inventory",
        roles=("inventory_user",),
        key="t15-role-inv",
    )
    quote_id, po_id = ctx["quote_id"], ctx["po_id"]
    for denied_headers, suffix in (
        (manager_headers, "mgr"),
        (mda_headers, "mda"),
    ):
        denied = _release(
            client, denied_headers, quote_id, po_id, 1, key=f"t15-role-{suffix}"
        )
        assert denied.status_code == 403, denied.text

    released = _release(
        client, inventory_headers, quote_id, po_id, 1, key="t15-role-release"
    )
    assert released.status_code == 201, released.text
    release_id = released.json()["items"][0]["id"]
    denied_reverse = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Not allowed."},
        headers={**manager_headers, "Idempotency-Key": "t15-role-reverse-denied"},
    )
    assert denied_reverse.status_code == 403, denied_reverse.text
    reversed_ok = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Inventory reversal."},
        headers={**inventory_headers, "Idempotency-Key": "t15-role-reverse-ok"},
    )
    assert reversed_ok.status_code == 200, reversed_ok.text


# --- migration 0053 -------------------------------------------------------


def _alembic_config(db_path: Path, monkeypatch) -> Config:
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    return config


def test_migration_0053_round_trip_and_downgrade_guard(tmp_path, monkeypatch):
    db_path = tmp_path / "migration-0053.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0052")
    engine = create_engine(f"sqlite:///{db_path}")
    legacy_id = uuid.uuid4()
    now = "2026-01-01 00:00:00"
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO parts_releases "
                "(id, quotation_id, quotation_line_id, ticket_id, material_id, "
                "quantity, status, released_by, released_at, created_at, updated_at) "
                "VALUES (:id, :q, :ql, :t, :m, 2, 'approved', :u, :now, :now, :now)"
            ),
            {
                "id": legacy_id.hex,
                "q": uuid.uuid4().hex,
                "ql": uuid.uuid4().hex,
                "t": uuid.uuid4().hex,
                "m": uuid.uuid4().hex,
                "u": uuid.uuid4().hex,
                "now": now,
            },
        )

    command.upgrade(config, "0053")
    with engine.connect() as connection:
        release_columns = {
            row[1]
            for row in connection.execute(text("PRAGMA table_info(parts_releases)"))
        }
        txn_columns = {
            row[1]
            for row in connection.execute(
                text("PRAGMA table_info(inventory_transactions)")
            )
        }
        assert "stock_posted_at" in release_columns
        assert "stock_prepaid" in txn_columns
        legacy_posted = connection.execute(
            text("SELECT stock_posted_at FROM parts_releases WHERE id = :id"),
            {"id": legacy_id.hex},
        ).scalar_one()
        assert legacy_posted is None
        indexes = {
            row[0]
            for row in connection.execute(
                text(
                    "SELECT name FROM sqlite_master WHERE type = 'index' "
                    "AND tbl_name = 'inventory_transactions'"
                )
            )
        }
        assert "ux_inventory_issued_release_nonserial" in indexes
        assert "ux_inventory_issued_release_serial" in indexes
        schema_sql = connection.execute(
            text(
                "SELECT sql FROM sqlite_master "
                "WHERE type = 'table' AND name = 'inventory_transactions'"
            )
        ).scalar_one()
        assert "'issued'" in schema_sql
        assert "'issue_reversed'" in schema_sql

    # Downgrade is refused while T15 rows/markers exist.
    with engine.begin() as connection:
        connection.execute(
            text(
                "UPDATE parts_releases SET stock_posted_at = :now WHERE id = :id"
            ),
            {"now": now, "id": legacy_id.hex},
        )
    with pytest.raises(RuntimeError, match="Cannot downgrade below 0053"):
        command.downgrade(config, "0052")
    with engine.begin() as connection:
        connection.execute(
            text("UPDATE parts_releases SET stock_posted_at = NULL WHERE id = :id"),
            {"id": legacy_id.hex},
        )
    command.downgrade(config, "0052")
    with engine.connect() as connection:
        assert "stock_posted_at" not in {
            row[1]
            for row in connection.execute(text("PRAGMA table_info(parts_releases)"))
        }
        assert "stock_prepaid" not in {
            row[1]
            for row in connection.execute(
                text("PRAGMA table_info(inventory_transactions)")
            )
        }
        legacy_qty = connection.execute(
            text("SELECT quantity, status FROM parts_releases WHERE id = :id"),
            {"id": legacy_id.hex},
        ).one()
        assert float(legacy_qty[0]) == 2.0
        assert legacy_qty[1] == "approved"
    command.upgrade(config, "0053")
    with engine.connect() as connection:
        assert "stock_posted_at" in {
            row[1]
            for row in connection.execute(text("PRAGMA table_info(parts_releases)"))
        }
