"""MOD-04 Slice C: configurable approvals, release hardening, outbox events."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db.models import ApprovalDecision, AuditLog, CommercialOutboxEvent, PartsRelease
from app.services import auth as auth_service
from app.services.commercial import dispatch_pending_commercial_events
from tests.conftest import ADMIN_PHONE, DASHBOARD_PASSWORD
from tests.step5_support import add_material, in_progress_ticket
from tests.t14_lifecycle_support import (
    accounts_headers,
    accounts_user_id,
    issue_full_chain,
    preparer_headers,
)
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _accepted_quote_with_po,
    _configure_seller,
    _create_material,
    _create_quote,
    _lines,
    _seed_stock_db,
    _set_centre_tax,
)

MANAGER_PHONE = "+919700000555"
DELEGATE_PHONE = "+919700000666"
PO_APPROVER_PHONE = "+919700000777"


def _user_headers(client, register_user, phone: str, name: str, key: str, roles: list[str]):
    user = register_user(phone=phone, name=name, key=key)["user"]
    factory = client.app.state.session_factory
    with factory() as db:
        from app.db.models import User

        db_user = db.scalar(select(User).where(User.phone == phone))
        auth_service.set_password(db, db_user, DASHBOARD_PASSWORD)
        for role in roles:
            auth_service.ensure_role(db, db_user, role)
    login = client.post(
        "/v1/auth/login", json={"phone": phone, "password": DASHBOARD_PASSWORD}
    )
    assert login.status_code == 200, login.text
    return user, {"Authorization": f"Bearer {login.json()['access_token']}"}


def _admin_headers(headers):
    return {**headers, "X-Actor-Phone": ADMIN_PHONE}


def _make_rule(client, headers, *, role: str, sequence: int = 1, key: str, threshold_type=None, threshold_value=None, scope="quotation"):
    payload = {
        "scope": scope,
        "approver_role": role,
        "sequence": sequence,
        "threshold_type": threshold_type,
        "threshold_value": threshold_value,
    }
    response = client.post(
        "/v1/approval-rules",
        json=payload,
        headers={**_admin_headers(headers), "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _draft_quote(client, headers, approved_centre, mobile_headers, *, key: str):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=key
    )
    material = _create_material(
        client, headers, code=f"{key.upper()}-MAT", price=10000, key=f"{key}-mat"
    )
    # CQW/Q01 (Rule A): client-priced lines are a web-preparer capability;
    # the field user still drafts the ticket the quotation is built on.
    created = _create_quote(
        client, preparer_headers(), ticket["id"], _lines(material["id"]), f"{key}-q"
    )
    assert created.status_code == 201, created.text
    return ticket, material, created.json()["id"]


def _issue(client, quote_id, mobile_headers, key: str):
    # T14/D1: submission is a web-preparer act (reporting manager / system
    # admin); the field user that drafted the quotation never submits it.
    return client.post(
        f"/v1/quotations/{quote_id}/issue",
        headers={**preparer_headers(), "Idempotency-Key": key},
    )


def _chain(client, quote_id, mobile_headers):
    response = client.get(
        f"/v1/quotations/{quote_id}/approvals", headers=mobile_headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_approval_chain_sequential_selfapproval_and_finalize(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    _, manager_headers = _user_headers(
        client, register_user, MANAGER_PHONE, "Mgr", "slice-c-mgr", ["reporting_manager"]
    )
    # T14/Q2: quotation-scope rules target accounts only.
    _make_rule(client, headers, role="accounts", sequence=1, key="rule-seq1")
    _make_rule(
        client, headers, role="accounts", sequence=2, key="rule-seq2",
        threshold_type="total_paise_gte", threshold_value=1,
    )
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="chain"
    )

    issued = _issue(client, quote_id, mobile_headers, "chain-issue")
    assert issued.status_code == 200, issued.text
    assert issued.json()["status"] == "pending_approval"
    assert issued.json()["number"] is None

    chain = _chain(client, quote_id, mobile_headers)
    assert chain["entity_status"] == "pending_approval"
    assert chain["batch"] == 1
    assert [i["sequence_no"] for i in chain["items"]] == [1, 2]
    first_id, second_id = chain["items"][0]["id"], chain["items"][1]["id"]
    acc_headers = accounts_headers(client)

    out_of_sequence = client.post(
        f"/v1/approval-decisions/{second_id}/decision",
        json={"decision": "approved"},
        headers={**_admin_headers(headers), "Idempotency-Key": "chain-early-2"},
    )
    assert out_of_sequence.status_code == 409, out_of_sequence.text
    assert out_of_sequence.json()["code"] == "APPROVAL_OUT_OF_SEQUENCE"

    self_approve = client.post(
        f"/v1/approval-decisions/{first_id}/decision",
        json={"decision": "approved"},
        headers={**mobile_headers, "Idempotency-Key": "chain-self"},
    )
    assert self_approve.status_code == 403, self_approve.text

    step1 = client.post(
        f"/v1/approval-decisions/{first_id}/decision",
        json={"decision": "approved"},
        headers={**acc_headers, "Idempotency-Key": "chain-step1"},
    )
    assert step1.status_code == 200, step1.text
    still_pending = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert still_pending.json()["status"] == "pending_approval"

    step2 = client.post(
        f"/v1/approval-decisions/{second_id}/decision",
        json={"decision": "approved"},
        headers={**acc_headers, "Idempotency-Key": "chain-step2"},
    )
    assert step2.status_code == 200, step2.text

    # T14/§3 row 2: the chain lands in commercial_approved — never issued.
    final = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert final.json()["status"] == "commercial_approved"
    assert final.json()["number"] is None

    decided_again = client.post(
        f"/v1/approval-decisions/{first_id}/decision",
        json={"decision": "approved"},
        headers={**acc_headers, "Idempotency-Key": "chain-again"},
    )
    assert decided_again.status_code == 409, decided_again.text
    assert decided_again.json()["code"] == "APPROVAL_ALREADY_DECIDED"


def test_approval_rejection_returns_to_draft_and_reissue_new_batch(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    _, manager_headers = _user_headers(
        client, register_user, MANAGER_PHONE, "Mgr", "slice-c-rej-mgr", ["reporting_manager"]
    )
    _make_rule(client, headers, role="accounts", sequence=1, key="rule-rej")
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="rej"
    )
    acc_headers = accounts_headers(client)

    assert _issue(client, quote_id, mobile_headers, "rej-issue-1").json()["status"] == "pending_approval"
    decision_id = _chain(client, quote_id, mobile_headers)["items"][0]["id"]
    rejected = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "rejected", "reason": "Discount too high."},
        headers={**acc_headers, "Idempotency-Key": "rej-decide"},
    )
    assert rejected.status_code == 200, rejected.text
    after = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert after.json()["status"] == "draft"

    assert _issue(client, quote_id, mobile_headers, "rej-issue-2").json()["status"] == "pending_approval"
    chain2 = _chain(client, quote_id, mobile_headers)
    assert chain2["batch"] == 2
    approved = client.post(
        f"/v1/approval-decisions/{chain2['items'][0]['id']}/decision",
        json={"decision": "approved"},
        headers={**acc_headers, "Idempotency-Key": "rej-decide-2"},
    )
    assert approved.status_code == 200, approved.text
    final = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert final.json()["status"] == "commercial_approved"


def test_delegation_allows_delegate_decision_recorded_on_behalf(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    delegate, delegate_headers = _user_headers(
        client, register_user, DELEGATE_PHONE, "Del", "slice-c-del-user", []
    )
    # T14/Q2: only accounts may be delegated for a quotation-scope step.
    _make_rule(client, headers, role="accounts", sequence=1, key="rule-del")
    acc_headers = accounts_headers(client)
    delegator_id = accounts_user_id(client)

    now = datetime.now(timezone.utc)
    created = client.post(
        "/v1/approval-delegations",
        json={
            "delegate_user_id": delegate["id"],
            "approver_role": "accounts",
            "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(days=1)).isoformat(),
        },
        headers={**acc_headers, "Idempotency-Key": "del-create"},
    )
    assert created.status_code == 201, created.text

    # The engineer holds no such role and cannot delegate it.
    engineer_delegation = client.post(
        "/v1/approval-delegations",
        json={
            "delegate_user_id": delegate["id"],
            "approver_role": "accounts",
            "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(days=1)).isoformat(),
        },
        headers={**mobile_headers, "Idempotency-Key": "del-create-eng"},
    )
    assert engineer_delegation.status_code == 403, engineer_delegation.text

    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="del"
    )
    assert _issue(client, quote_id, mobile_headers, "del-issue").json()["status"] == "pending_approval"
    decision_id = _chain(client, quote_id, mobile_headers)["items"][0]["id"]
    decided = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "approved"},
        headers={**delegate_headers, "Idempotency-Key": "del-decide"},
    )
    assert decided.status_code == 200, decided.text
    body = decided.json()
    assert body["decided_by"] == delegate["id"]
    assert body["on_behalf_of"] == delegator_id


def test_rule_admin_guards_and_threshold_matching(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")

    forbidden_create = client.post(
        "/v1/approval-rules",
        json={"scope": "quotation", "approver_role": "reporting_manager"},
        headers={**mobile_headers, "Idempotency-Key": "rule-forbidden"},
    )
    assert forbidden_create.status_code == 403, forbidden_create.text

    bad_role = client.post(
        "/v1/approval-rules",
        json={"scope": "quotation", "approver_role": "superuser"},
        headers={**_admin_headers(headers), "Idempotency-Key": "rule-badrole"},
    )
    assert bad_role.status_code == 422, bad_role.text

    rule = _make_rule(
        client, headers, role="accounts", sequence=1, key="rule-disc",
        threshold_type="discount_bp_gte", threshold_value=10000,
    )
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="disc"
    )
    # T14/Q1=A: a 4% discount misses the 100% threshold, so no rule matches
    # and submission is refused with a configuration error — never auto-issued.
    direct = _issue(client, quote_id, mobile_headers, "disc-issue-direct")
    assert direct.status_code == 422, direct.text
    assert direct.json()["code"] == "APPROVAL_NOT_CONFIGURED"

    patched = client.patch(
        f"/v1/approval-rules/{rule['id']}",
        json={"threshold_value": 100},
        headers={**_admin_headers(headers), "Idempotency-Key": "rule-disc-patch"},
    )
    assert patched.status_code == 200, patched.text

    _, _, quote2_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="disc2"
    )
    pending = _issue(client, quote2_id, mobile_headers, "disc-issue-pending")
    assert pending.json()["status"] == "pending_approval"


def test_po_approval_chain_pending_then_approved(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket, material, quote_id = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key="po-chain"
    )
    # CQW/Q01 (Rule A): the quotation is prepared by the admin (quote creator),
    # so the approval-chain test uses a distinct master_data_admin approver —
    # the separation-of-duties rule keeps the preparer out of their own PO.
    _, po_approver_headers = _user_headers(
        client, register_user, PO_APPROVER_PHONE, "PO Approver",
        "po-chain-approver", ["master_data_admin", "system_admin"],
    )
    _make_rule(
        client, headers, role="master_data_admin", sequence=1, key="rule-po",
        scope="purchase_order",
    )
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": quote_id,
            "po_number": "PO-CHAIN-001",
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
        headers={**mobile_headers, "Idempotency-Key": "po-chain-create"},
    )
    assert po.status_code == 201, po.text
    po_id = po.json()["id"]

    requested = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={},
        headers={**po_approver_headers, "Idempotency-Key": "po-chain-approve-req"},
    )
    assert requested.status_code == 200, requested.text
    assert requested.json()["status"] == "pending_approval"

    chain = client.get(
        f"/v1/purchase-orders/{po_id}/approvals", headers=mobile_headers
    )
    assert chain.status_code == 200, chain.text
    decision_id = chain.json()["items"][0]["id"]
    decided = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "approved"},
        headers={**po_approver_headers, "Idempotency-Key": "po-chain-decide"},
    )
    assert decided.status_code == 200, decided.text
    final = client.get(f"/v1/purchase-orders/{po_id}", headers=mobile_headers)
    assert final.json()["status"] == "approved"


def test_release_blocked_record_reversal_and_txn_linkage(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket, material, quote_id = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key="rel-c"
    )
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": quote_id,
            "po_number": "PO-REL-C-001",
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
        headers={**mobile_headers, "Idempotency-Key": "rel-c-po"},
    )
    assert po.status_code == 201, po.text
    po_id = po.json()["id"]
    approved_po = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={},
        headers={**_admin_headers(headers), "Idempotency-Key": "rel-c-po-approve"},
    )
    assert approved_po.status_code == 200, approved_po.text

    blocked = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 1}],
        },
        headers={**_admin_headers(headers), "Idempotency-Key": "rel-c-blocked"},
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "RELEASE_BLOCKED"

    factory = client.app.state.session_factory
    with factory() as db:
        blocked_rows = list(
            db.scalars(
                select(PartsRelease).where(PartsRelease.status == "blocked")
            ).all()
        )
        assert len(blocked_rows) == 1
        assert "Insufficient stock" in blocked_rows[0].blocked_reason

    _seed_stock_db(client, material["id"], 10)
    released = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 2}],
        },
        headers={**_admin_headers(headers), "Idempotency-Key": "rel-c-release"},
    )
    assert released.status_code == 201, released.text
    release_id = released.json()["items"][0]["id"]

    # T15: release 2 deducted stock (10 -> 8) in the release transaction.
    availability = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=_admin_headers(headers),
    )
    assert availability.status_code == 200, availability.text
    assert availability.json()["items"][0]["on_hand"] == 8

    txn = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1,
        key="rel-c-txn",
    )
    assert txn.status_code == 201, txn.text
    assert txn.json()["parts_release_id"] == release_id
    assert txn.json()["stock_prepaid"] is True

    # A proposed consumption blocks reversal and moves no stock.
    blocked_reverse = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**_admin_headers(headers), "Idempotency-Key": "rel-c-reverse-blocked"},
    )
    assert blocked_reverse.status_code == 409, blocked_reverse.text
    assert blocked_reverse.json()["code"] == "RELEASE_HAS_PENDING_MOVEMENTS"

    # Withdraw the proposal, then reversal restores the unconsumed quantity 2.
    rejected = client.post(
        f"/v1/inventory/transactions/{txn.json()['id']}/decision",
        json={
            "decision": "reject",
            "comment": "Engineer withdrew the usage entry.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**_admin_headers(headers), "Idempotency-Key": "rel-c-txn-reject"},
    )
    assert rejected.status_code == 200, rejected.text

    reversed_resp = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "Customer cancelled the part."},
        headers={**_admin_headers(headers), "Idempotency-Key": "rel-c-reverse"},
    )
    assert reversed_resp.status_code == 200, reversed_resp.text
    assert reversed_resp.json()["status"] == "reversed"
    assert reversed_resp.json()["reversal_of_id"] == release_id
    assert reversed_resp.json()["stock_posted_at"] is None
    availability = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=_admin_headers(headers),
    )
    assert availability.status_code == 200, availability.text
    assert availability.json()["items"][0]["on_hand"] == 10

    # Net released quantity is back to zero: the guard blocks again.
    blocked_again = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1,
        key="rel-c-txn-blocked",
    )
    assert blocked_again.status_code == 409, blocked_again.text
    assert blocked_again.json()["code"] == "COMMERCIAL_RELEASE_REQUIRED"

    reversed_again = client.post(
        f"/v1/releases/{release_id}/reverse",
        json={"reason": "again"},
        headers={**_admin_headers(headers), "Idempotency-Key": "rel-c-reverse-2"},
    )
    assert reversed_again.status_code == 409, reversed_again.text
    assert reversed_again.json()["code"] == "RELEASE_ALREADY_REVERSED"

    # The reversed quantity can be re-released and deducts stock once again.
    rereleased = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 2}],
        },
        headers={**_admin_headers(headers), "Idempotency-Key": "rel-c-rerelease"},
    )
    assert rereleased.status_code == 201, rereleased.text
    availability = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=_admin_headers(headers),
    )
    assert availability.status_code == 200, availability.text
    assert availability.json()["items"][0]["on_hand"] == 8


def test_commercial_outbox_recorded_and_gated_dispatch(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    factory = client.app.state.session_factory
    settings = client.app.state.settings
    with factory() as db:
        assert (
            db.scalar(
                select(CommercialOutboxEvent).where(
                    CommercialOutboxEvent.event_type == "quotation.issued"
                )
            )
            is None
        )

    ticket2, material2, quote2_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="evt2"
    )
    # T14: the outbox event fires at formal issuance (send-for-acceptance).
    issued = issue_full_chain(client, quote2_id, key="evt2")
    assert issued["status"] == "issued"

    with factory() as db:
        event = db.scalar(
            select(CommercialOutboxEvent).where(
                CommercialOutboxEvent.event_type == "quotation.issued",
                CommercialOutboxEvent.ordering_key == quote2_id,
            )
        )
        assert event is not None
        assert event.status == "pending"
        data = event.payload["data"]
        assert set(data) == {
            "quotation_id", "ticket_id", "total_minor", "currency", "issued_by", "occurred_at"
        }
        assert data["total_minor"] == 28320
        assert dispatch_pending_commercial_events(db, settings=settings) == 0

        settings.commercial_events_enabled = True
        assert dispatch_pending_commercial_events(db, settings=settings) >= 1
        db.refresh(event)
        assert event.status == "published"
        assert event.published_at is not None


def test_multi_step_rejection_cancels_sibling_steps_and_hides_from_inbox(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    _, manager_headers = _user_headers(
        client, register_user, MANAGER_PHONE, "Mgr", "slice-c-multi-mgr", ["reporting_manager"]
    )
    _make_rule(client, headers, role="accounts", sequence=1, key="multi-rule-1")
    _make_rule(
        client,
        headers,
        role="accounts",
        sequence=2,
        key="multi-rule-2",
        threshold_type="total_paise_gte",
        threshold_value=1,
    )
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="multi"
    )
    acc_headers = accounts_headers(client)

    issued = _issue(client, quote_id, mobile_headers, "multi-issue-1")
    assert issued.status_code == 200, issued.text
    assert issued.json()["status"] == "pending_approval"
    chain = _chain(client, quote_id, mobile_headers)
    first_id, second_id = chain["items"][0]["id"], chain["items"][1]["id"]

    inbox_accounts = client.get("/v1/commercial/approval-inbox", headers=acc_headers)
    assert inbox_accounts.status_code == 200, inbox_accounts.text
    assert [item["id"] for item in inbox_accounts.json()["items"]] == [first_id]
    inbox_admin = client.get(
        "/v1/commercial/approval-inbox", headers=_admin_headers(headers)
    )
    assert inbox_admin.status_code == 200, inbox_admin.text
    # T14/D7: system_admin does not inherit quotation approval.
    assert [item["id"] for item in inbox_admin.json()["items"]] == []

    rejected = client.post(
        f"/v1/approval-decisions/{first_id}/decision",
        json={"decision": "rejected", "reason": "Discount too high."},
        headers={**acc_headers, "Idempotency-Key": "multi-reject-1"},
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"

    after = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert after.json()["status"] == "draft"
    chain_after = _chain(client, quote_id, mobile_headers)
    assert chain_after["entity_status"] == "draft"
    statuses = {item["id"]: item["status"] for item in chain_after["items"]}
    assert statuses == {first_id: "rejected", second_id: "cancelled"}
    cancelled_item = next(i for i in chain_after["items"] if i["id"] == second_id)
    assert "rejected at step 1" in (cancelled_item["reason"] or "")

    # Neither the remaining sibling nor any stale row is actionable.
    inbox_accounts = client.get("/v1/commercial/approval-inbox", headers=acc_headers)
    assert [item["id"] for item in inbox_accounts.json()["items"]] == []
    inbox_admin = client.get(
        "/v1/commercial/approval-inbox", headers=_admin_headers(headers)
    )
    assert [item["id"] for item in inbox_admin.json()["items"]] == []
    orphan = client.post(
        f"/v1/approval-decisions/{second_id}/decision",
        json={"decision": "approved"},
        headers={**_admin_headers(headers), "Idempotency-Key": "multi-orphan-approve"},
    )
    assert orphan.status_code == 409, orphan.text
    assert orphan.json()["code"] == "APPROVAL_ALREADY_DECIDED"
    still_draft = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert still_draft.json()["status"] == "draft"

    factory = client.app.state.session_factory
    with factory() as db:
        cancelled_row = db.get(ApprovalDecision, uuid.UUID(second_id))
        assert cancelled_row is not None
        assert cancelled_row.status == "cancelled"
        cancel_audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "approval.cancelled",
                AuditLog.entity_id == uuid.UUID(second_id),
            )
        )
        assert cancel_audit is not None

    # Re-submission opens batch 2; only its fresh pending steps are actionable.
    reissued = _issue(client, quote_id, mobile_headers, "multi-issue-2")
    assert reissued.status_code == 200, reissued.text
    assert reissued.json()["status"] == "pending_approval"
    chain2 = _chain(client, quote_id, mobile_headers)
    assert chain2["batch"] == 2
    assert [i["status"] for i in chain2["items"]] == ["pending", "pending"]
    assert {i["id"] for i in chain2["items"]}.isdisjoint({first_id, second_id})

    inbox_accounts = client.get("/v1/commercial/approval-inbox", headers=acc_headers)
    assert [item["id"] for item in inbox_accounts.json()["items"]] == [
        chain2["items"][0]["id"]
    ]
    inbox_admin = client.get(
        "/v1/commercial/approval-inbox", headers=_admin_headers(headers)
    )
    assert [item["id"] for item in inbox_admin.json()["items"]] == []

    step1 = client.post(
        f"/v1/approval-decisions/{chain2['items'][0]['id']}/decision",
        json={"decision": "approved"},
        headers={**acc_headers, "Idempotency-Key": "multi-b2-step1"},
    )
    assert step1.status_code == 200, step1.text
    inbox_accounts = client.get("/v1/commercial/approval-inbox", headers=acc_headers)
    assert [item["id"] for item in inbox_accounts.json()["items"]] == [
        chain2["items"][1]["id"]
    ]
    step2 = client.post(
        f"/v1/approval-decisions/{chain2['items'][1]['id']}/decision",
        json={"decision": "approved"},
        headers={**acc_headers, "Idempotency-Key": "multi-b2-step2"},
    )
    assert step2.status_code == 200, step2.text
    final = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert final.json()["status"] == "commercial_approved"


def test_reissue_cancels_leftover_pending_rows_from_previous_batch(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    # T14/Q2: quotation rules and their decisions target accounts only.
    acc_headers = accounts_headers(client)
    _make_rule(client, headers, role="accounts", sequence=1, key="stale-rule-1")
    _make_rule(
        client,
        headers,
        role="accounts",
        sequence=2,
        key="stale-rule-2",
        threshold_type="total_paise_gte",
        threshold_value=1,
    )
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="stale"
    )
    assert _issue(client, quote_id, mobile_headers, "stale-issue-1").status_code == 200
    chain = _chain(client, quote_id, mobile_headers)
    first_id, second_id = chain["items"][0]["id"], chain["items"][1]["id"]
    rejected = client.post(
        f"/v1/approval-decisions/{first_id}/decision",
        json={"decision": "rejected", "reason": "Not acceptable."},
        headers={**acc_headers, "Idempotency-Key": "stale-reject"},
    )
    assert rejected.status_code == 200, rejected.text

    # Simulate a legacy stale pending row left behind by the pre-fix flow.
    factory = client.app.state.session_factory
    with factory() as db:
        stale = db.get(ApprovalDecision, uuid.UUID(second_id))
        assert stale is not None
        stale.status = "pending"
        stale.reason = None
        stale.decided_at = None
        db.commit()

    reissued = _issue(client, quote_id, mobile_headers, "stale-issue-2")
    assert reissued.status_code == 200, reissued.text
    assert reissued.json()["status"] == "pending_approval"

    with factory() as db:
        stale = db.get(ApprovalDecision, uuid.UUID(second_id))
        assert stale is not None
        assert stale.status == "cancelled"
        assert "superseded" in (stale.reason or "")
    inbox_accounts = client.get(
        "/v1/commercial/approval-inbox", headers=acc_headers
    )
    assert all(item["id"] != second_id for item in inbox_accounts.json()["items"])
    orphan = client.post(
        f"/v1/approval-decisions/{second_id}/decision",
        json={"decision": "approved"},
        headers={**acc_headers, "Idempotency-Key": "stale-orphan"},
    )
    assert orphan.status_code == 409, orphan.text
    assert orphan.json()["code"] == "APPROVAL_ALREADY_DECIDED"
