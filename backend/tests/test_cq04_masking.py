"""CQW-02 §8.3: lifecycle-aware money masking (Q04 / D-CQW-03).

- field_visitor callers see no money while the quotation is pre-approval
  (draft / pending_approval / commercial_approved / inventory_verified);
- money is returned once the document is readymade (issued);
- web roles (reporting_manager, accounts, system_admin) always see money;
- register rows follow their own status; summary aggregates are masked for
  callers without QUOTATION_MONEY_READ_ROLES.
"""
from __future__ import annotations

import uuid

from app.db.models import Ticket
from tests.step5_support import in_progress_ticket
from tests.t14_lifecycle_support import (
    accounts_headers,
    approve_quotation,
    ensure_default_rule,
    preparer_headers,
    send_for_acceptance,
    submit_for_approval,
    verify_stock,
)
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _configure_seller,
    _create_material,
    _set_centre_tax,
)
from tests.test_commercial_slice_c import _user_headers

MONEY_HEADER_KEYS = (
    "subtotal_paise",
    "discount_paise",
    "taxable_paise",
    "cgst_paise",
    "sgst_paise",
    "igst_paise",
    "tax_paise",
    "total_paise",
    "contingency_paise",
)
MONEY_LINE_KEYS = (
    "rate_paise",
    "discount_paise",
    "gst_rate_bp",
    "line_total_paise",
    "tax_paise",
)
REGISTER_MONEY_KEYS = (
    "total_paise",
    "tax_paise",
    "contingency_paise",
    "po_value_paise",
    "mismatch_paise",
)
SUMMARY_MONEY_KEYS = (
    "accepted_value_paise",
    "po_approved_value_paise",
    "mismatch_total_paise",
)


def _setup(client, approved_centre):
    _configure_seller(client)
    _set_centre_tax(
        client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra"
    )


def _field_quote(client, headers, ticket_id: str, material_id: str, *, key: str, quantity: float = 2):
    created = client.post(
        "/v1/quotations",
        json={
            "ticket_id": ticket_id,
            "lines": [
                {"kind": "part", "material_id": material_id, "quantity": quantity}
            ],
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert created.status_code == 201, created.text
    return created.json()


def _assert_money_masked(body: dict, *, line_index: int = 0):
    for key in MONEY_HEADER_KEYS:
        assert body[key] is None, (key, body[key])
    line = body["lines"][line_index]
    for key in MONEY_LINE_KEYS:
        assert line[key] is None, (key, line[key])


def _assert_money_visible(body: dict, *, line_index: int = 0):
    assert body["subtotal_paise"] == 20000
    assert body["discount_paise"] == 0
    assert body["taxable_paise"] == 20000
    assert body["tax_paise"] == 3600
    assert body["total_paise"] == 23600
    assert body["contingency_paise"] == 0
    line = body["lines"][line_index]
    assert line["rate_paise"] == 10000
    assert line["discount_paise"] == 0
    assert line["gst_rate_bp"] == 1800
    assert line["line_total_paise"] == 20000
    assert line["tax_paise"] == 3600


def test_field_draft_is_masked_and_web_preparer_sees_money(
    client, headers, approved_centre, mobile_headers, register_user
):
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq04-draft"
    )
    material = _create_material(
        client, headers, code="CQ04-DRAFT-MAT", price=10000, key="cq04-draft-mat"
    )
    quote = _field_quote(
        client, mobile_headers, ticket["id"], material["id"], key="cq04-draft-q"
    )
    quote_id = quote["id"]
    # The create response itself is masked for the field caller.
    _assert_money_masked(quote)
    # Quantity / description / identity stay visible.
    line = quote["lines"][0]
    assert float(line["quantity"]) == 2.0
    assert line["description"] == "CQ04-DRAFT-MAT"
    assert line["hsn_sac"] == "8481"
    assert line["unit"] == "pcs"

    # Field caller GET detail: still masked, non-money data present.
    field_get = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert field_get.status_code == 200, field_get.text
    _assert_money_masked(field_get.json())
    assert float(field_get.json()["lines"][0]["quantity"]) == 2.0
    assert field_get.json()["lines"][0]["description"] == "CQ04-DRAFT-MAT"

    # A reporting_manager with ticket view scope sees the real money on draft.
    rm_user, rm_headers = _user_headers(
        client,
        register_user,
        "+919700000921",
        "Mask RM",
        "cq04-rm",
        ["reporting_manager"],
    )
    factory = client.app.state.session_factory
    with factory() as db:
        ticket_row = db.get(Ticket, uuid.UUID(ticket["id"]))
        ticket_row.manager_user_id = uuid.UUID(rm_user["id"])
        db.commit()

    rm_get = client.get(f"/v1/quotations/{quote_id}", headers=rm_headers)
    assert rm_get.status_code == 200, rm_get.text
    _assert_money_visible(rm_get.json())

    # Register row for the web role shows money while still draft.
    rm_register = client.get(
        f"/v1/commercial/register?ticket_id={ticket['id']}", headers=rm_headers
    )
    assert rm_register.status_code == 200, rm_register.text
    rm_items = rm_register.json()["items"]
    assert len(rm_items) == 1
    assert rm_items[0]["status"] == "draft"
    assert rm_items[0]["total_paise"] == 23600
    assert rm_items[0]["tax_paise"] == 3600
    assert rm_items[0]["contingency_paise"] == 0


def test_masking_follows_lifecycle_and_role(
    client, headers, approved_centre, mobile_headers
):
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq04-life"
    )
    material = _create_material(
        client, headers, code="CQ04-LIFE-MAT", price=10000, key="cq04-life-mat"
    )
    quote = _field_quote(
        client, mobile_headers, ticket["id"], material["id"], key="cq04-life-q"
    )
    quote_id = quote["id"]

    # --- draft: field register row + summary are masked ---------------------
    def _field_register():
        response = client.get(
            f"/v1/commercial/register?ticket_id={ticket['id']}",
            headers=mobile_headers,
        )
        assert response.status_code == 200, response.text
        return response.json()["items"]

    def _field_summary():
        response = client.get(
            f"/v1/commercial/register/summary?ticket_id={ticket['id']}",
            headers=mobile_headers,
        )
        assert response.status_code == 200, response.text
        return response.json()

    items = _field_register()
    assert len(items) == 1
    assert items[0]["status"] == "draft"
    for key in REGISTER_MONEY_KEYS:
        assert items[0][key] is None, (key, items[0][key])
    summary = _field_summary()
    assert summary["quotation_count"] == 1
    for key in SUMMARY_MONEY_KEYS:
        assert summary[key] is None, (key, summary[key])

    ensure_default_rule(client)

    # --- pending_approval: field masked; accounts sees real money ----------
    submit_for_approval(client, quote_id, "cq04-life-submit")
    pending = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert pending.status_code == 200, pending.text
    assert pending.json()["status"] == "pending_approval"
    _assert_money_masked(pending.json())
    assert _field_register()[0]["total_paise"] is None

    acc_headers = accounts_headers(client)
    accounts_get = client.get(f"/v1/quotations/{quote_id}", headers=acc_headers)
    assert accounts_get.status_code == 200, accounts_get.text
    assert accounts_get.json()["status"] == "pending_approval"
    _assert_money_visible(accounts_get.json())

    # --- commercial_approved: field still masked ---------------------------
    approve_quotation(client, quote_id, acc_headers, "cq04-life-approve")
    approved = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "commercial_approved"
    _assert_money_masked(approved.json())

    # --- inventory_verified: field still masked ----------------------------
    verify_stock(client, quote_id, "cq04-life-verify")
    verified = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert verified.status_code == 200, verified.text
    assert verified.json()["status"] == "inventory_verified"
    _assert_money_masked(verified.json())

    # --- issued: field now sees the readymade document's money -------------
    sent = send_for_acceptance(client, quote_id, "cq04-life-send")
    assert sent["status"] == "issued"
    issued = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert issued.status_code == 200, issued.text
    assert issued.json()["status"] == "issued"
    _assert_money_visible(issued.json())

    # Accounts always sees money.
    accounts_issued = client.get(f"/v1/quotations/{quote_id}", headers=acc_headers)
    assert accounts_issued.status_code == 200, accounts_issued.text
    _assert_money_visible(accounts_issued.json())

    # Field register row now carries real money (no PO yet).
    issued_items = _field_register()
    assert len(issued_items) == 1
    assert issued_items[0]["status"] == "issued"
    assert issued_items[0]["total_paise"] == 23600
    assert issued_items[0]["tax_paise"] == 3600
    assert issued_items[0]["contingency_paise"] == 0
    assert issued_items[0]["po_value_paise"] is None
    assert issued_items[0]["mismatch_paise"] is None
    # Summary money stays hidden for the field caller (mixed-status aggregate).
    issued_summary = _field_summary()
    assert issued_summary["quotation_count"] == 1
    for key in SUMMARY_MONEY_KEYS:
        assert issued_summary[key] is None, (key, issued_summary[key])

    # A web role's summary carries the aggregates.
    web_summary = client.get(
        f"/v1/commercial/register/summary?ticket_id={ticket['id']}",
        headers=preparer_headers(),
    )
    assert web_summary.status_code == 200, web_summary.text
    web_body = web_summary.json()
    for key in SUMMARY_MONEY_KEYS:
        assert web_body[key] is not None, key
    web_register = client.get(
        f"/v1/commercial/register?ticket_id={ticket['id']}",
        headers=preparer_headers(),
    )
    assert web_register.status_code == 200, web_register.text
    assert web_register.json()["items"][0]["total_paise"] == 23600
