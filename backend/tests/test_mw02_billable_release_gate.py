"""MW-02: commercial-release gate keyed on billable ticket consumption.

Covers DEC-04 / MW-02:

* only chargeable ``used``/``replaced`` movements on customer-billable
  tickets require a parts release (or legacy commercial release);
* damaged, adjustments, returns, opening stock, receipts and transfers never
  require a customer release;
* ticket ``billing_mode`` default/update/audit/role gate;
* parts release consumption net of reversals and existing consumption;
* returned movement linkage to original issue/release with no new charge;
* ``billable_to_customer`` cannot be set by the caller; billing context is
  derived from the ticket/material server-side;
* migration 0032 upgrade/downgrade.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import Session

from app.db.models import AuditLog, PartsRelease, Ticket, TicketEvent, User
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType
from tests.conftest import ADMIN_PHONE
from tests.step5_support import (
    add_material,
    approve_material,
    in_progress_ticket,
    seed_stock,
)
from tests.t14_lifecycle_support import issue_full_chain, preparer_headers
from tests.test_mw13_security import _register_and_login

BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]

SELLER_GSTIN = "27" + "ABCPE" + "1234F1ZB"
MH_GSTIN = "27" + "ABCPE" + "1234F1ZB"
MANAGER_PHONE = "+919700000456"


def _configure_seller(client) -> None:
    settings = client.app.state.settings
    settings.company_gstin = SELLER_GSTIN
    settings.company_state_code = "27"
    settings.company_legal_name = "Anita Medical Systems Pvt Ltd"


def _set_centre_tax(client, centre_id: str) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        from app.db.models import Centre

        centre = db.get(Centre, uuid.UUID(centre_id))
        assert centre is not None
        centre.gstin = MH_GSTIN
        centre.address.state = "Maharashtra"
        db.commit()


def _location_id(client, headers, code: str = "Central store") -> str:
    actor_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    listed = client.get("/v1/stock-locations?include_inactive=true", headers=actor_headers)
    assert listed.status_code == 200, listed.text
    for item in listed.json()["items"]:
        if item["code"] == code:
            return item["id"]
    created = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**actor_headers, "Idempotency-Key": f"mw02-loc-{code}"},
    )
    assert created.status_code == 201, created.text
    return created.json()["id"]


def _create_material(
    client,
    headers,
    *,
    code: str,
    price: int,
    key: str,
    location: str = "Central store",
) -> dict:
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": code,
            "unit": "pcs",
            "chargeable": price > 0,
            "unit_price_minor": price,
            "default_location_id": _location_id(client, headers, location),
            "hsn_sac": "8481",
            "gst_rate_bp": 1800,
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": key,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _set_billing_mode(client, headers, ticket_id: str, mode: str, *, key: str):
    return client.patch(
        f"/v1/tickets/{ticket_id}/billing-mode",
        json={"billing_mode": mode},
        headers={**headers, "Idempotency-Key": key},
    )


def _quote_lines(material_id: str) -> list[dict]:
    return [
        {
            "kind": "part",
            "material_id": material_id,
            "description": "Chargeable part",
            "hsn_sac": "8481",
            "quantity": 2,
            "unit": "pcs",
            "rate_paise": 10000,
            "discount_paise": 1000,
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


def _accepted_quote_with_po(client, headers, approved_centre, mobile_headers, *, key: str):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"])
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=key
    )
    material = _create_material(
        client, headers, code=f"{key.upper()}-MAT", price=10000, key=f"{key}-mat"
    )
    quote = client.post(
        "/v1/quotations",
        json={"ticket_id": ticket["id"], "lines": _quote_lines(material["id"])},
        # CQW/Q01 (Rule A): client-priced lines are a web-preparer capability.
        headers={**preparer_headers(), "Idempotency-Key": f"{key}-q"},
    )
    assert quote.status_code == 201, quote.text
    quote_id = quote.json()["id"]
    # T14: formal issuance runs the full lifecycle chain.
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
            "po_number": f"PO-{key.upper()}",
            "gstin": MH_GSTIN,
            "lines": [
                {
                    "description": "Chargeable part",
                    "hsn_sac": "8481",
                    "quantity": 2,
                    "rate_paise": 10000,
                    "discount_paise": 1000,
                    "gst_rate_bp": 1800,
                },
                {
                    "description": "Installation service",
                    "hsn_sac": "9987",
                    "quantity": 1,
                    "rate_paise": 5000,
                    "gst_rate_bp": 1800,
                },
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
    return ticket, material, quote_id, po_id, admin_headers


def _release(client, admin_headers, quote_id: str, po_id: str, quantity: float, *, key: str):
    response = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": quantity}],
        },
        headers={**admin_headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()["items"][0]


def test_non_billable_movements_never_require_customer_release(
    client, headers, approved_centre, mobile_headers
) -> None:
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw02-types"
    )
    location_id = _location_id(client, headers)
    chargeable = client.post(
        "/v1/materials",
        json={
            "code": "MW02-CHG",
            "name": "MW02 chargeable",
            "unit": "pcs",
            "chargeable": True,
            "unit_price_minor": 15000,
            "default_location_id": location_id,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "mw02-chg-mat"},
    )
    assert chargeable.status_code == 201, chargeable.text
    chargeable_id = chargeable.json()["id"]

    # Validation step 1: direct opening stock via MW-01 never needs release.
    opening = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": chargeable_id,
            "location_id": location_id,
            "quantity": 5,
            "condition": "new",
            "reason": "Opening stock at go-live",
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "mw02-open"},
    )
    assert opening.status_code == 201, opening.text
    assert opening.json()["release_required"] is False

    # Validation step 2: returned qty 2 succeeds as proposed without release,
    # then approval brings on-hand 5 -> 7.
    returned = add_material(
        client,
        mobile_headers,
        ticket["id"],
        chargeable_id,
        transaction_type="returned",
        quantity=2,
        key="mw02-returned",
    )
    assert returned.status_code == 201, returned.text
    ret_body = returned.json()
    assert ret_body["release_required"] is False
    assert ret_body["parts_release_id"] is None
    assert ret_body["ticket_billing_mode"] == "customer_billable"
    assert ret_body["material_chargeable"] is True
    approved_return = approve_material(
        client, headers, ret_body["id"], key="mw02-returned-approve"
    )
    assert approved_return["status"] == "approved"
    on_hand = client.get(
        "/v1/inventory/availability",
        params={"material_id": chargeable_id, "location_id": location_id},
        headers=headers,
    )
    assert on_hand.status_code == 200, on_hand.text
    assert on_hand.json()["items"][0]["on_hand"] == 7

    # Validation step 3: adjustments either direction need no release.
    for direction, qty, key in (
        ("increase", 1, "mw02-adj-inc"),
        ("decrease", 1, "mw02-adj-dec"),
    ):
        adjustment = add_material(
            client,
            mobile_headers,
            ticket["id"],
            chargeable_id,
            transaction_type="adjustment",
            direction=direction,
            quantity=qty,
            key=key,
        )
        assert adjustment.status_code == 201, adjustment.text
        assert adjustment.json()["release_required"] is False
        assert adjustment.json()["parts_release_id"] is None

    # Validation step 4: damaged qty 1 needs no release.
    damaged = add_material(
        client,
        mobile_headers,
        ticket["id"],
        chargeable_id,
        transaction_type="damaged",
        quantity=1,
        key="mw02-damaged",
    )
    assert damaged.status_code == 201, damaged.text
    assert damaged.json()["release_required"] is False

    # Billable consumption (used/replaced) on customer-billable ticket with
    # chargeable material is blocked with precise allowed actions.
    for txn_type, key in (("used", "mw02-used-blocked"), ("replaced", "mw02-replaced-blocked")):
        blocked = add_material(
            client,
            mobile_headers,
            ticket["id"],
            chargeable_id,
            transaction_type=txn_type,
            quantity=1,
            key=key,
        )
        assert blocked.status_code == 409, blocked.text
        assert blocked.json()["code"] == "COMMERCIAL_RELEASE_REQUIRED"
        assert blocked.json()["allowed_actions"] == [
            "record_commercial_release",
            "change_billing_mode",
        ]

    # Non-chargeable material (price 0) needs no release.
    free = client.post(
        "/v1/materials",
        json={
            "code": "MW02-NOCHARGE",
            "name": "MW02 non chargeable",
            "unit": "pcs",
            "chargeable": False,
            "unit_price_minor": 0,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "mw02-free2"},
    )
    assert free.status_code == 201, free.text
    used_free = add_material(
        client,
        mobile_headers,
        ticket["id"],
        free.json()["id"],
        transaction_type="used",
        quantity=1,
        key="mw02-used-free",
    )
    assert used_free.status_code == 201, used_free.text
    assert used_free.json()["material_chargeable"] is False
    assert used_free.json()["release_required"] is False

    # Validation step 10: caller cannot set billable_to_customer directly.
    crafted = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": chargeable_id,
            "transaction_type": "returned",
            "quantity": 1,
            "billable_to_customer": False,
        },
        headers={**mobile_headers, "Idempotency-Key": "mw02-crafted-billable"},
    )
    assert crafted.status_code == 422, crafted.text
    assert crafted.json()["code"] == "VALIDATION_FAILED"


def test_billing_mode_update_roles_audit_and_non_billable_consumption(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    manager_headers, _ = _register_and_login(
        client,
        register_user,
        MANAGER_PHONE,
        name="MW02 Manager",
        roles=("reporting_manager",),
        key="mw02-manager",
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw02-bill"
    )
    assert ticket["billing_mode"] == "customer_billable"
    material = _create_material(
        client, headers, code="MW02-BILL-MAT", price=15000, key="mw02-bill-mat"
    )

    # Field engineer cannot change billing context.
    field_denied = _set_billing_mode(
        client, mobile_headers, ticket["id"], "warranty", key="mw02-field-denied"
    )
    assert field_denied.status_code == 403, field_denied.text
    assert field_denied.json()["code"] == "FORBIDDEN"

    invalid_mode = _set_billing_mode(
        client, manager_headers, ticket["id"], "free", key="mw02-invalid-mode"
    )
    assert invalid_mode.status_code == 422, invalid_mode.text
    assert invalid_mode.json()["code"] == "VALIDATION_FAILED"

    changed = _set_billing_mode(
        client, manager_headers, ticket["id"], "warranty", key="mw02-warranty"
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["billing_mode"] == "warranty"
    assert any(
        event["event_type"] == "ticket.billing_mode_changed"
        for event in changed.json()["events"]
    )
    # Same key replay returns the stored result.
    replay = _set_billing_mode(
        client, manager_headers, ticket["id"], "warranty", key="mw02-warranty"
    )
    assert replay.status_code == 200, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(
                AuditLog.action == "ticket.billing_mode_changed",
                AuditLog.entity_id == uuid.UUID(ticket["id"]),
            )
        ).all()
        assert len(audits) == 1
        assert audits[0].before == {"billing_mode": "customer_billable"}
        assert audits[0].after == {"billing_mode": "warranty"}
        events = db.scalars(
            select(TicketEvent).where(
                TicketEvent.ticket_id == uuid.UUID(ticket["id"]),
                TicketEvent.event_type == "ticket.billing_mode_changed",
            )
        ).all()
        assert len(events) == 1
        assert events[0].payload == {"from": "customer_billable", "to": "warranty"}

    # Used consumption on warranty/contract/internal tickets needs no release.
    for mode in ("warranty", "contract", "internal"):
        if mode != "warranty":
            set_mode = _set_billing_mode(
                client, manager_headers, ticket["id"], mode, key=f"mw02-set-{mode}"
            )
            assert set_mode.status_code == 200, set_mode.text
        used = add_material(
            client,
            mobile_headers,
            ticket["id"],
            material["id"],
            transaction_type="used",
            quantity=1,
            key=f"mw02-used-{mode}",
        )
        assert used.status_code == 201, used.text
        body = used.json()
        assert body["release_required"] is False
        assert body["ticket_billing_mode"] == mode
        assert body["parts_release_id"] is None

    # Missing billing context (defensive guard) -> BILLABLE_CONTEXT_REQUIRED.
    with factory() as db:
        row = db.get(Ticket, uuid.UUID(ticket["id"]))
        assert row is not None
        row.billing_mode = ""
        db.commit()
    missing_context = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="used",
        quantity=1,
        key="mw02-blocked-context",
    )
    assert missing_context.status_code == 409, missing_context.text
    assert missing_context.json()["code"] == "BILLABLE_CONTEXT_REQUIRED"


def test_parts_release_consumption_linkage_and_return_reference(
    client, headers, approved_centre, mobile_headers
) -> None:
    ticket, material, quote_id, po_id, admin_headers = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key="mw02-rel"
    )
    # Seed stock via a returned movement (now allowed without a release).
    seed = seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=10,
        key="mw02-rel-stock",
    )
    assert seed["material_id"] == material["id"]

    # No release yet: billable used is blocked.
    blocked = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1, key="mw02-rel-blocked"
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "COMMERCIAL_RELEASE_REQUIRED"

    release = _release(client, admin_headers, quote_id, po_id, 1, key="mw02-rel-create")
    release_id = release["id"]
    assert release["stock_posted_at"] is not None

    # First used draws on the release and links it.
    used = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1, key="mw02-rel-used"
    )
    assert used.status_code == 201, used.text
    used_body = used.json()
    assert used_body["parts_release_id"] == release_id
    assert used_body["stock_prepaid"] is True
    assert used_body["release_required"] is True
    assert used_body["material_chargeable"] is True
    assert used_body["ticket_billing_mode"] == "customer_billable"

    # Release quantity 1 is now consumed: another used is blocked.
    exhausted = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1, key="mw02-rel-exhausted"
    )
    assert exhausted.status_code == 409, exhausted.text
    assert exhausted.json()["code"] == "COMMERCIAL_RELEASE_REQUIRED"

    # T15: a used/collected return of the consumed unit can reference the
    # original issue, inherits the release link and never needs a new release.
    returned = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "returned",
            "quantity": 1,
            "condition": "used",
            "reason": "Used part returned from site",
            "original_transaction_id": used_body["id"],
        },
        headers={**mobile_headers, "Idempotency-Key": "mw02-rel-return-original"},
    )
    assert returned.status_code == 201, returned.text
    ret_body = returned.json()
    assert ret_body["original_transaction_id"] == used_body["id"]
    assert ret_body["parts_release_id"] == release_id
    assert ret_body["stock_prepaid"] is False
    assert ret_body["release_required"] is False

    # Released quantity 1 is fully returned: a second direct return exceeds
    # the release quantity and is refused instead of double-counting stock.
    returned_direct = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "returned",
            "quantity": 1,
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "mw02-rel-return-release"},
    )
    assert returned_direct.status_code == 409, returned_direct.text
    assert returned_direct.json()["code"] == "RETURN_EXCEEDS_RELEASE"

    # Invalid original references are rejected per-field.
    damaged = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="damaged",
        quantity=1,
        key="mw02-rel-damaged",
    )
    assert damaged.status_code == 201, damaged.text
    bad_original = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "returned",
            "quantity": 1,
            "original_transaction_id": damaged.json()["id"],
        },
        headers={**mobile_headers, "Idempotency-Key": "mw02-rel-bad-original"},
    )
    assert bad_original.status_code == 422, bad_original.text
    assert bad_original.json()["fields"][0]["field"] == "original_transaction_id"

    bad_release = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "returned",
            "quantity": 1,
            "parts_release_id": str(uuid.uuid4()),
        },
        headers={**mobile_headers, "Idempotency-Key": "mw02-rel-bad-release"},
    )
    assert bad_release.status_code == 422, bad_release.text
    assert bad_release.json()["fields"][0]["field"] == "parts_release_id"

    # A crafted release reference on non-returned movement is rejected.
    crafted_ref = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "used",
            "quantity": 1,
            "parts_release_id": release_id,
        },
        headers={**mobile_headers, "Idempotency-Key": "mw02-rel-crafted-ref"},
    )
    assert crafted_ref.status_code == 422, crafted_ref.text

    # T15: pending linked movements block reversal; decide them first.
    pending_reverse = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**admin_headers, "Idempotency-Key": "mw02-rel-reverse-pending"},
    )
    assert pending_reverse.status_code == 409, pending_reverse.text
    assert pending_reverse.json()["code"] == "RELEASE_HAS_PENDING_MOVEMENTS"
    approve_material(client, headers, used_body["id"], key="mw02-rel-used-approve")
    approve_material(client, headers, ret_body["id"], key="mw02-rel-return-approve")

    # Consumed unit was returned used: reversal restores only unconsumed stock
    # (1 - 1 used = 0) and blocks further usage.
    reversed_resp = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**admin_headers, "Idempotency-Key": "mw02-rel-reverse"},
    )
    assert reversed_resp.status_code == 200, reversed_resp.text
    blocked_after_reverse = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1, key="mw02-rel-after-reverse"
    )
    assert blocked_after_reverse.status_code == 409, blocked_after_reverse.text
    assert blocked_after_reverse.json()["code"] == "COMMERCIAL_RELEASE_REQUIRED"


def test_legacy_commercial_release_still_allows_billable_consumption(
    client, headers, approved_centre, mobile_headers
) -> None:
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw02-legacy"
    )
    material = _create_material(
        client, headers, code="MW02-LEGACY-MAT", price=15000, key="mw02-legacy-mat"
    )
    release = client.post(
        f"/v1/tickets/{ticket['id']}/commercial-release",
        json={
            "quotation_ref": "Q-2026-001",
            "po_ref": "PO-2026-001",
            "quotation_amount_minor": 15000,
            "po_amount_minor": 15000,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "mw02-legacy-rel"},
    )
    assert release.status_code == 201, release.text
    used = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1, key="mw02-legacy-used"
    )
    assert used.status_code == 201, used.text
    assert used.json()["release_required"] is True
    assert used.json()["parts_release_id"] is None


def test_migration_0032_ticket_billing_mode_and_return_link(
    tmp_path, monkeypatch
) -> None:
    db_path = tmp_path / "migration-0032.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0031")
    engine = create_engine(url)
    try:
        ticket_cols_before = {
            c["name"] for c in inspect(engine).get_columns("tickets")
        }
        txn_cols_before = {
            c["name"]
            for c in inspect(engine).get_columns("inventory_transactions")
        }
        assert "billing_mode" not in ticket_cols_before
        assert "original_transaction_id" not in txn_cols_before

        command.upgrade(config, "head")
        ticket_cols = {
            c["name"]: c for c in inspect(engine).get_columns("tickets")
        }
        txn_cols = {
            c["name"]: c
            for c in inspect(engine).get_columns("inventory_transactions")
        }
        assert "billing_mode" in ticket_cols
        assert ticket_cols["billing_mode"]["nullable"] is False
        assert "customer_billable" in str(ticket_cols["billing_mode"]["default"])
        assert "original_transaction_id" in txn_cols
        assert txn_cols["original_transaction_id"]["nullable"] is True

        command.downgrade(config, "0031")
        assert "billing_mode" not in {
            c["name"] for c in inspect(engine).get_columns("tickets")
        }
        assert "original_transaction_id" not in {
            c["name"]
            for c in inspect(engine).get_columns("inventory_transactions")
        }
    finally:
        engine.dispose()
