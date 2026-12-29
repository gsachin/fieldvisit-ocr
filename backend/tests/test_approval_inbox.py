"""MOD-04 Slice C follow-on: approval inbox (sequence-ready queue).

The inbox mirrors decide_approval's gates exactly: only sequence-ready
steps, only steps for the caller's roles or active delegations, and
never the caller's own quotation/PO.
"""
from __future__ import annotations

import uuid
from datetime import timedelta

from app.db.models import ApprovalDelegation
from app.services.commercial import _now
from tests.conftest import ADMIN_PHONE
from tests.t14_lifecycle_support import accounts_headers, accounts_user_id
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _accepted_quote_with_po,
    _configure_seller,
    _set_centre_tax,
)
from tests.test_commercial_slice_c import (
    _draft_quote,
    _issue,
    _make_rule,
    _user_headers,
)

MANAGER_PHONE = "+919700000555"
DELEGATE_PHONE = "+919700000666"


def _admin_headers(headers):
    return {**headers, "X-Actor-Phone": ADMIN_PHONE}


def _inbox(client, headers, **params):
    query = "&".join(f"{key}={value}" for key, value in params.items())
    path = "/v1/commercial/approval-inbox" + (f"?{query}" if query else "")
    response = client.get(path, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def _chain_items(client, quote_id, mobile_headers):
    response = client.get(
        f"/v1/quotations/{quote_id}/approvals", headers=mobile_headers
    )
    assert response.status_code == 200, response.text
    return response.json()["items"]


def _decide(client, decision_id, headers, key):
    response = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "approved"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_inbox_sequence_ready_role_and_creator_filters(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    _, manager_headers = _user_headers(
        client, register_user, MANAGER_PHONE, "Mgr", "inbox-mgr", ["reporting_manager"]
    )
    # T14/Q2 + §5: quotation-scope rules target the accounts role only.
    _make_rule(client, headers, role="accounts", sequence=1, key="inbox-rule-1")
    _make_rule(
        client, headers, role="accounts", sequence=2, key="inbox-rule-2",
        threshold_type="total_paise_gte", threshold_value=1,
    )
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="inbox-chain"
    )
    issued = _issue(client, quote_id, mobile_headers, "inbox-issue")
    assert issued.json()["status"] == "pending_approval"
    seq1, seq2 = _chain_items(client, quote_id, mobile_headers)
    acc_headers = accounts_headers(client)

    # Accounts (seq1 role, not creator): only the sequence-ready step.
    accounts_inbox = _inbox(client, acc_headers)
    assert [item["id"] for item in accounts_inbox["items"]] == [seq1["id"]]
    item = accounts_inbox["items"][0]
    assert item["entity_type"] == "quotation"
    assert item["entity_id"] == quote_id
    assert item["entity_status"] == "pending_approval"
    assert item["sequence_no"] == 1
    assert item["approver_role"] == "accounts"
    assert item["delegated_by"] is None
    assert item["quotation_total_paise"] == 28320
    assert item["ticket_code"]
    assert item["centre_name"]

    # T14/D7: a reporting manager is no longer a quotation approver.
    assert _inbox(client, manager_headers)["items"] == []
    # Admin/system_admin does not inherit commercial approval.
    assert _inbox(client, _admin_headers(headers))["items"] == []
    # The engineer/creator sees nothing.
    assert _inbox(client, mobile_headers)["items"] == []
    # A service-key/workload caller with no actor header fails closed.
    no_actor = client.get(
        "/v1/commercial/approval-inbox",
        headers={k: v for k, v in headers.items() if k != "X-Actor-Phone"},
    )
    assert no_actor.status_code == 401, no_actor.text
    assert no_actor.json()["code"] == "ACTOR_REQUIRED"
    # With the admin actor header the inbox is role-scoped like a user JWT.
    assert _inbox(client, headers)["items"] == []

    _decide(client, seq1["id"], acc_headers, "inbox-decide-1")
    seq2_inbox = _inbox(client, acc_headers)
    assert [entry["id"] for entry in seq2_inbox["items"]] == [seq2["id"]]
    assert _inbox(client, _admin_headers(headers))["items"] == []

    _decide(client, seq2["id"], acc_headers, "inbox-decide-2")
    final = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    # T14/§3 row 2: the final approval lands in commercial_approved, not issued.
    assert final.json()["status"] == "commercial_approved"
    assert _inbox(client, headers)["items"] == []
    assert _inbox(client, acc_headers)["items"] == []


def test_inbox_delegation_and_pagination(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    # T14/Q2: quotation approval (and its delegation) targets accounts only.
    acc_headers = accounts_headers(client)
    delegator_id = accounts_user_id(client)
    delegate, delegate_headers = _user_headers(
        client, register_user, DELEGATE_PHONE, "Del", "inbox-del-user", []
    )
    _make_rule(client, headers, role="accounts", sequence=1, key="inbox-del-rule")

    factory = client.app.state.session_factory
    moment = _now()
    with factory() as db:
        db.add(
            ApprovalDelegation(
                delegator_user_id=uuid.UUID(delegator_id),
                delegate_user_id=uuid.UUID(delegate["id"]),
                approver_role="accounts",
                starts_at=moment - timedelta(days=1),
                ends_at=moment + timedelta(days=1),
                created_by=uuid.UUID(delegator_id),
            )
        )
        db.commit()

    quote_ids = []
    for key in ("inbox-del-a", "inbox-del-b"):
        _, _, quote_id = _draft_quote(
            client, headers, approved_centre, mobile_headers, key=key
        )
        issued = _issue(client, quote_id, mobile_headers, f"{key}-issue")
        assert issued.json()["status"] == "pending_approval"
        quote_ids.append(quote_id)

    # The delegate holds no role but sees both steps via delegation.
    first_page = _inbox(client, delegate_headers, limit=1)
    assert len(first_page["items"]) == 1
    assert first_page["items"][0]["delegated_by"] == "Accounts User"
    assert first_page["next_cursor"]

    second_page = _inbox(client, delegate_headers, limit=1, cursor=first_page["next_cursor"])
    assert len(second_page["items"]) == 1
    assert second_page["next_cursor"] is None
    seen = {first_page["items"][0]["entity_id"], second_page["items"][0]["entity_id"]}
    assert seen == set(quote_ids)

    # The delegator (role holder, not creator) sees the same steps directly.
    delegator_inbox = _inbox(client, acc_headers)
    assert {item["entity_id"] for item in delegator_inbox["items"]} == set(quote_ids)
    assert all(item["delegated_by"] is None for item in delegator_inbox["items"])


def test_inbox_excludes_own_documents_even_with_role(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    # T14/Q2: the accounts approver also holds field_visitor and creates the
    # quotation, so the creator exclusion applies to the actual approver role.
    _, creator_headers = _user_headers(
        client, register_user, MANAGER_PHONE, "Mgr", "inbox-own-mgr",
        ["accounts", "field_visitor"],
    )
    _make_rule(client, headers, role="accounts", sequence=1, key="inbox-own-rule")
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, creator_headers, key="inbox-own"
    )
    issued = _issue(client, quote_id, mobile_headers, "inbox-own-issue")
    assert issued.json()["status"] == "pending_approval"

    # Creator exclusion: the engineer/creator matches the role but cannot see
    # their own quotation step.
    assert _inbox(client, creator_headers)["items"] == []
    # Another accounts user (not the creator) sees the step.
    accounts_inbox = _inbox(client, accounts_headers(client))
    assert [item["entity_id"] for item in accounts_inbox["items"]] == [quote_id]


def test_inbox_includes_purchase_order_steps(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    _, _, quote_id = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key="inbox-po"
    )
    # CQW/Q01 (Rule A): the admin prepares the quotation, so the PO approval
    # step is seen by a distinct master_data_admin approver (same separation
    # of duties as production).
    _, po_approver_headers = _user_headers(
        client, register_user, "+919700000778", "PO Inbox Approver",
        "inbox-po-approver", ["master_data_admin", "system_admin"],
    )
    _make_rule(
        client, headers, role="master_data_admin", sequence=1, key="inbox-po-rule",
        scope="purchase_order",
    )
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": quote_id,
            "po_number": "PO-INBOX-001",
            "gstin": MH_GSTIN,
            "lines": [
                {
                    "description": "CT filter", "hsn_sac": "8481", "quantity": 2,
                    "rate_paise": 10000, "discount_paise": 1000, "gst_rate_bp": 1800,
                },
                {
                    "description": "Installation service", "hsn_sac": "9987",
                    "quantity": 1, "rate_paise": 5000, "gst_rate_bp": 1800,
                },
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": "inbox-po-create"},
    )
    assert po.status_code == 201, po.text
    po_id = po.json()["id"]

    requested = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={},
        headers={**po_approver_headers, "Idempotency-Key": "inbox-po-approve-req"},
    )
    assert requested.status_code == 200, requested.text
    assert requested.json()["status"] == "pending_approval"

    admin_inbox = _inbox(client, po_approver_headers)
    assert len(admin_inbox["items"]) == 1
    item = admin_inbox["items"][0]
    assert item["entity_type"] == "purchase_order"
    assert item["entity_id"] == po_id
    assert item["entity_status"] == "pending_approval"
    assert item["po_number"] == "PO-INBOX-001"
    assert item["po_value_paise"] == 28320
    assert item["po_mismatch_paise"] == 0
    assert item["quotation_total_paise"] == 28320
    assert item["quotation_number"]
    assert item["ticket_code"]

    # The PO creator (engineer) never sees their own step.
    assert _inbox(client, mobile_headers)["items"] == []
