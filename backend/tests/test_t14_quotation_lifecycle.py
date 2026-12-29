"""T14/WEB-03: quotation lifecycle state machine, roles, stock verification,
revision numbering, contingency and migration 0052.

Every allowed and refused transition in the approved design note (§3/§4) is
exercised here. The shared chain helpers in ``t14_lifecycle_support`` drive
the production path (submit -> Accounts approve -> inventory verify ->
send-for-acceptance); tests below add the negative role/state matrix,
point-in-time stock snapshots, numbering/revision inheritance, contingency
arithmetic and the migration round trip.
"""
from __future__ import annotations

import importlib.util
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.exc import IntegrityError

from app.db.models import (
    ApprovalDecision,
    ApprovalRule,
    AuditLog,
    InventoryHold,
    InventoryTransaction,
    Quotation,
    QuotationNumberCounter,
)
from app.finance.amount_words import amount_in_words_paise
from app.services import commercial as commercial_service
from tests.conftest import ADMIN_PHONE, MOBILE_PHONE
from tests.step5_support import in_progress_ticket
from tests.t14_lifecycle_support import (
    accounts_headers,
    accounts_user_id,
    approve_quotation,
    issue_full_chain,
    preparer_headers,
    send_for_acceptance,
    submit_for_approval,
    verify_stock,
)
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _configure_seller,
    _create_material,
    _create_quote,
    _lines,
    _seed_stock_db,
    _set_centre_tax,
)
from tests.test_commercial_slice_c import (
    _draft_quote,
    _make_rule,
    _user_headers,
)

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _setup(client, approved_centre) -> None:
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")


def _quotation(client, quote_id: str, headers) -> dict:
    response = client.get(f"/v1/quotations/{quote_id}", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def _act(client, action: str, quote_id: str, headers, key: str, payload=None):
    kwargs = {"headers": {**headers, "Idempotency-Key": key}}
    if payload is not None:
        kwargs["json"] = payload
    return client.post(f"/v1/quotations/{quote_id}/{action}", **kwargs)


def _seed_counters(client) -> tuple[int, int]:
    with client.app.state.session_factory() as db:
        holds = db.scalar(select(func.count()).select_from(InventoryHold))
        txns = db.scalar(select(func.count()).select_from(InventoryTransaction))
    return int(holds), int(txns)


def test_submit_without_matching_rule_is_refused_and_never_auto_issues(
    client, headers, approved_centre, mobile_headers
):
    _setup(client, approved_centre)
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-norule"
    )

    # No active quotation rule at all: configuration error, never an issue.
    refused = _act(client, "issue", quote_id, preparer_headers(), "nr-submit-1")
    assert refused.status_code == 422, refused.text
    assert refused.json()["code"] == "APPROVAL_NOT_CONFIGURED"
    after = _quotation(client, quote_id, preparer_headers())
    assert after["status"] == "draft"
    assert after["number"] is None
    assert after["total_paise"] == 28320
    with client.app.state.session_factory() as db:
        decisions = db.scalars(
            select(ApprovalDecision).where(
                ApprovalDecision.entity_id == uuid.UUID(quote_id)
            )
        ).all()
        assert decisions == []

    # A rule exists but its threshold does not match: still refused, not issued.
    _make_rule(
        client,
        headers,
        role="accounts",
        sequence=1,
        key="nr-threshold-rule",
        threshold_type="discount_bp_gte",
        threshold_value=10000,
    )
    refused = _act(client, "issue", quote_id, preparer_headers(), "nr-submit-2")
    assert refused.status_code == 422, refused.text
    assert refused.json()["code"] == "APPROVAL_NOT_CONFIGURED"
    assert _quotation(client, quote_id, mobile_headers)["status"] == "draft"

    # Deactivating the always-match rule is reported, never silently issued.
    rule = _make_rule(
        client, headers, role="accounts", sequence=1, key="nr-default-rule"
    )
    off = client.patch(
        f"/v1/approval-rules/{rule['id']}",
        json={"active": False},
        headers={**preparer_headers(), "Idempotency-Key": "nr-rule-off"},
    )
    assert off.status_code == 200, off.text
    refused = _act(client, "issue", quote_id, preparer_headers(), "nr-submit-3")
    assert refused.status_code == 422, refused.text
    assert refused.json()["code"] == "APPROVAL_NOT_CONFIGURED"
    final = _quotation(client, quote_id, mobile_headers)
    assert final["status"] == "draft"
    assert final["number"] is None


def test_state_machine_allowed_path_and_off_diagram_refusals(
    client, headers, approved_centre, mobile_headers
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="matrix-rule")
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-matrix"
    )
    acc_headers = accounts_headers(client)

    def expect(action, key, status, code, *, headers_=None, payload=None):
        response = _act(
            client, action, quote_id, headers_ or preparer_headers(), key, payload
        )
        assert response.status_code == status, (action, response.text)
        if code is not None:
            assert response.json()["code"] == code, (action, response.json())
        return response

    # draft: only submit is allowed.
    expect("accept", "mx-draft-accept", 409, "QUOTE_NOT_ISSUED", headers_=mobile_headers)
    expect("reject", "mx-draft-reject", 409, "QUOTE_NOT_ISSUED",
           headers_=mobile_headers, payload={"reason": "No."})
    expect("verify-stock", "mx-draft-verify", 409, "QUOTE_NOT_COMMERCIAL_APPROVED",
           payload={"decision": "approve"})
    expect("send-for-acceptance", "mx-draft-send", 409, "QUOTE_NOT_INVENTORY_VERIFIED")
    expect("amend", "mx-draft-amend", 409, "QUOTE_NOT_AMENDABLE", headers_=mobile_headers)

    # 1. draft -> pending_approval (submit-for-approval; no number, no issue).
    submitted = submit_for_approval(client, quote_id, "mx-submit")
    assert submitted["status"] == "pending_approval"
    assert submitted["number"] is None
    assert submitted["pdf_status"] == "not_generated"

    # pending_approval: only the Accounts decision advances it.
    expect("accept", "mx-pend-accept", 409, "QUOTE_NOT_ISSUED", headers_=mobile_headers)
    expect("reject", "mx-pend-reject", 409, "QUOTE_NOT_ISSUED",
           headers_=mobile_headers, payload={"reason": "No."})
    expect("verify-stock", "mx-pend-verify", 409, "QUOTE_NOT_COMMERCIAL_APPROVED",
           payload={"decision": "approve"})
    expect("send-for-acceptance", "mx-pend-send", 409, "QUOTE_NOT_INVENTORY_VERIFIED")
    expect("amend", "mx-pend-amend", 409, "QUOTE_NOT_AMENDABLE", headers_=mobile_headers)

    # 2. pending_approval -> commercial_approved.
    approve_quotation(client, quote_id, acc_headers, "mx-approve")
    approved = _quotation(client, quote_id, mobile_headers)
    assert approved["status"] == "commercial_approved"
    assert approved["number"] is None

    # commercial_approved: only stock verification advances it.
    expect("accept", "mx-ca-accept", 409, "QUOTE_NOT_ISSUED", headers_=mobile_headers)
    expect("reject", "mx-ca-reject", 409, "QUOTE_NOT_ISSUED",
           headers_=mobile_headers, payload={"reason": "No."})
    expect("send-for-acceptance", "mx-ca-send", 409, "QUOTE_NOT_INVENTORY_VERIFIED")
    expect("amend", "mx-ca-amend", 409, "QUOTE_NOT_AMENDABLE", headers_=mobile_headers)

    # 4. commercial_approved -> inventory_verified.
    verified = verify_stock(client, quote_id, "mx-verify")
    assert verified["status"] == "inventory_verified"
    assert verified["number"] is None
    assert verified["stock_verification"]["decision"] == "approve"

    # inventory_verified: only send-for-acceptance advances it.
    expect("accept", "mx-iv-accept", 409, "QUOTE_NOT_ISSUED", headers_=mobile_headers)
    expect("reject", "mx-iv-reject", 409, "QUOTE_NOT_ISSUED",
           headers_=mobile_headers, payload={"reason": "No."})
    expect("verify-stock", "mx-iv-verify", 409, "QUOTE_NOT_COMMERCIAL_APPROVED",
           payload={"decision": "approve"})
    expect("amend", "mx-iv-amend", 409, "QUOTE_NOT_AMENDABLE", headers_=mobile_headers)

    # 6. inventory_verified -> issued (number allocated here, PDF generated).
    issued = send_for_acceptance(client, quote_id, "mx-send")
    assert issued["status"] == "issued"
    assert issued["number"].startswith("QTN-") and issued["number"].endswith("-0001")
    assert issued["issued_at"] is not None
    assert issued["pdf_status"] == "ready"

    expect("send-for-acceptance", "mx-issued-send", 409, "QUOTE_NOT_INVENTORY_VERIFIED")
    expect("verify-stock", "mx-issued-verify", 409, "QUOTE_NOT_COMMERCIAL_APPROVED",
           payload={"decision": "approve"})

    # 7. issued -> accepted (whole quotation, first decision wins).
    accepted = expect(
        "accept", "mx-accept", 200, None, headers_=mobile_headers
    )
    assert accepted.json()["status"] == "accepted"
    expect("accept", "mx-accept-again", 409, "QUOTE_NOT_ISSUED", headers_=mobile_headers)
    expect("reject", "mx-accept-reject", 409, "QUOTE_NOT_ISSUED",
           headers_=mobile_headers, payload={"reason": "Too late."})
    expect("amend", "mx-accepted-amend", 409, "QUOTE_NOT_AMENDABLE", headers_=mobile_headers)
    expect("verify-stock", "mx-accepted-verify", 409, "QUOTE_NOT_COMMERCIAL_APPROVED",
           payload={"decision": "approve"})


def test_role_matrix_submit_approve_verify_send(
    client, headers, approved_centre, mobile_headers, register_user, grant_role
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="roles-rule")
    _, material, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-roles"
    )
    rm_user, rm_headers = _user_headers(
        client, register_user, "+919700000801", "RM Only", "t14-rm", ["reporting_manager"]
    )
    inv_user, inv_headers = _user_headers(
        client, register_user, "+919700000802", "Inv User", "t14-inv", ["inventory_user"]
    )
    mda_user, mda_headers = _user_headers(
        client, register_user, "+919700000803", "MDA", "t14-mda", ["master_data_admin"]
    )
    _, wa_headers = _user_headers(
        client, register_user, "+919700000804", "WA", "t14-wa", ["website_admin"]
    )
    acc_headers = accounts_headers(client)
    # The ticket visitor may hold reporting_manager (web preparer with ticket
    # scope); granted after the negative matrix below.
    assert rm_user["id"] and inv_user["id"] and mda_user["id"]

    # Submit: every non-preparer role is refused, including a reporting
    # manager who has the role but not ticket update scope.
    for label, hdrs in (
        ("field_visitor", mobile_headers),
        ("reporting_manager_no_scope", rm_headers),
        ("inventory_user", inv_headers),
        ("master_data_admin", mda_headers),
        ("website_admin", wa_headers),
        ("accounts", acc_headers),
    ):
        response = _act(client, "issue", quote_id, hdrs, f"roles-submit-{label}")
        assert response.status_code == 403, (label, response.text)

    grant_role(MOBILE_PHONE, "reporting_manager")
    submitted = _act(client, "issue", quote_id, mobile_headers, "roles-submit-rm")
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["status"] == "pending_approval"

    chain = client.get(
        f"/v1/quotations/{quote_id}/approvals", headers=mobile_headers
    )
    assert chain.status_code == 200, chain.text
    decision_id = chain.json()["items"][0]["id"]

    # Accounts decision: system_admin and master_data_admin do NOT inherit it.
    for label, hdrs in (
        ("field_visitor", mobile_headers),
        ("reporting_manager", rm_headers),
        ("inventory_user", inv_headers),
        ("master_data_admin", mda_headers),
        ("website_admin", wa_headers),
        ("system_admin", preparer_headers()),
    ):
        response = client.post(
            f"/v1/approval-decisions/{decision_id}/decision",
            json={"decision": "approved"},
            headers={**hdrs, "Idempotency-Key": f"roles-decide-{label}"},
        )
        assert response.status_code == 403, (label, response.text)

    decided = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "approved"},
        headers={**acc_headers, "Idempotency-Key": "roles-decide-accounts"},
    )
    assert decided.status_code == 200, decided.text
    assert _quotation(client, quote_id, mobile_headers)["status"] == "commercial_approved"
    # Accounts approver can read the document assigned to their step.
    assert client.get(
        f"/v1/quotations/{quote_id}", headers=acc_headers
    ).status_code == 200

    # Verify stock: inventory roles only (require_inventory).
    for label, hdrs in (
        ("field_visitor", mobile_headers),
        ("reporting_manager", rm_headers),
        ("accounts", acc_headers),
        ("website_admin", wa_headers),
    ):
        response = _act(
            client,
            "verify-stock",
            quote_id,
            hdrs,
            f"roles-verify-{label}",
            {"decision": "approve"},
        )
        assert response.status_code == 403, (label, response.text)
    verified = _act(
        client,
        "verify-stock",
        quote_id,
        inv_headers,
        "roles-verify-inventory",
        {"decision": "approve"},
    )
    assert verified.status_code == 200, verified.text
    assert verified.json()["status"] == "inventory_verified"

    # Send-for-acceptance: web preparers only.
    for label, hdrs in (
        ("inventory_user", inv_headers),
        ("accounts", acc_headers),
        ("master_data_admin", mda_headers),
        ("website_admin", wa_headers),
    ):
        response = _act(client, "send-for-acceptance", quote_id, hdrs, f"roles-send-{label}")
        assert response.status_code == 403, (label, response.text)
    sent = _act(
        client, "send-for-acceptance", quote_id, mobile_headers, "roles-send-rm"
    )
    assert sent.status_code == 200, sent.text
    assert sent.json()["status"] == "issued"

    # Positive verify-stock for the other require_inventory roles.
    _, _, quote_mda = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-roles-mda"
    )
    submit_for_approval(client, quote_mda, "roles-mda-submit")
    approve_quotation(client, quote_mda, acc_headers, "roles-mda-approve")
    mda_verified = _act(
        client,
        "verify-stock",
        quote_mda,
        mda_headers,
        "roles-mda-verify",
        {"decision": "approve"},
    )
    assert mda_verified.status_code == 200, mda_verified.text
    assert mda_verified.json()["status"] == "inventory_verified"

    _, _, quote_admin = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-roles-admin"
    )
    submit_for_approval(client, quote_admin, "roles-admin-submit")
    approve_quotation(client, quote_admin, acc_headers, "roles-admin-approve")
    admin_verified = _act(
        client,
        "verify-stock",
        quote_admin,
        preparer_headers(),
        "roles-admin-verify",
        {"decision": "approve"},
    )
    assert admin_verified.status_code == 200, admin_verified.text
    assert admin_verified.json()["status"] == "inventory_verified"


def test_self_approval_blocked_and_accounts_rejection_returns_to_draft(
    client, headers, approved_centre, mobile_headers, grant_role
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="self-rule")
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-self"
    )
    # The creator (ticket visitor) also holds the accounts role.
    grant_role(MOBILE_PHONE, "accounts")
    submit_for_approval(client, quote_id, "self-submit")
    chain = client.get(
        f"/v1/quotations/{quote_id}/approvals", headers=mobile_headers
    ).json()
    decision_id = chain["items"][0]["id"]

    self_approve = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "approved"},
        headers={**mobile_headers, "Idempotency-Key": "self-decide"},
    )
    assert self_approve.status_code == 403, self_approve.text
    assert "creator cannot approve" in self_approve.json()["detail"].lower()

    acc_headers = accounts_headers(client)

    # Accounts rejection requires a reason (existing rule preserved).
    blank = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "rejected", "reason": "   "},
        headers={**acc_headers, "Idempotency-Key": "self-reject-blank"},
    )
    assert blank.status_code == 422, blank.text
    assert blank.json()["fields"][0]["field"] == "reason"
    rejected = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "rejected", "reason": "Margin too low."},
        headers={**acc_headers, "Idempotency-Key": "self-reject"},
    )
    assert rejected.status_code == 200, rejected.text
    assert _quotation(client, quote_id, mobile_headers)["status"] == "draft"

    # Resubmission opens a fresh batch; Accounts approval then lands in
    # commercial_approved (never issued).
    submit_for_approval(client, quote_id, "self-submit-2")
    approve_quotation(client, quote_id, acc_headers, "self-approve-2")
    assert _quotation(client, quote_id, mobile_headers)["status"] == "commercial_approved"


def test_customer_reject_reason_is_mandatory_server_side(
    client, headers, approved_centre, mobile_headers
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="rej-rule")
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-rej"
    )
    issue_full_chain(client, quote_id, key="rej-chain")

    missing = _act(client, "reject", quote_id, mobile_headers, "rej-missing", {})
    assert missing.status_code == 422, missing.text
    empty = _act(
        client, "reject", quote_id, mobile_headers, "rej-empty", {"reason": ""}
    )
    assert empty.status_code == 422, empty.text
    blank = _act(
        client, "reject", quote_id, mobile_headers, "rej-blank", {"reason": "   "}
    )
    assert blank.status_code == 422, blank.text
    assert blank.json()["code"] == "VALIDATION_FAILED"

    rejected = _act(
        client,
        "reject",
        quote_id,
        mobile_headers,
        "rej-ok",
        {"reason": "Customer chose another supplier."},
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["rejection_reason"] == "Customer chose another supplier."

    # Once rejected the revision is decided: no further decision.
    again = _act(
        client, "reject", quote_id, mobile_headers, "rej-again", {"reason": "Again."}
    )
    assert again.status_code == 409, again.text
    accept = _act(client, "accept", quote_id, mobile_headers, "rej-accept")
    assert accept.status_code == 409, accept.text


def test_verify_stock_snapshot_shortage_return_and_no_side_effects(
    client, headers, approved_centre, mobile_headers, register_user
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="stock-rule")
    acc_headers = accounts_headers(client)
    inv_user, inv_headers = _user_headers(
        client, register_user, "+919700000805", "Stock Verifier", "t14-stock-inv",
        ["inventory_user"],
    )
    _, material, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-stock"
    )
    # Only one unit on hand for a requested quantity of two -> shortage 1.
    _seed_stock_db(client, material["id"], 1)
    holds_before, txns_before = _seed_counters(client)

    submit_for_approval(client, quote_id, "stock-submit")
    approve_quotation(client, quote_id, acc_headers, "stock-approve")
    assert _quotation(client, quote_id, mobile_headers)["stock_verification"] is None

    verified = _act(
        client,
        "verify-stock",
        quote_id,
        inv_headers,
        "stock-verify",
        {"decision": "approve"},
    )
    assert verified.status_code == 200, verified.text
    body = verified.json()
    assert body["status"] == "inventory_verified"
    snapshot = body["stock_verification"]
    assert snapshot["decision"] == "approve"
    assert snapshot["reason"] is None
    assert snapshot["verified_by"] == inv_user["id"]
    assert snapshot["verified_by_name"] == "Stock Verifier"
    assert snapshot["material_line_count"] == 1
    line = snapshot["lines"][0]
    assert line["description"] == "CT filter"
    assert line["location"] == "Central store"
    assert line["material_id"] == material["id"]
    assert Decimal(str(line["requested_quantity"])) == Decimal("2")
    assert Decimal(str(line["available_quantity"])) == Decimal("1")
    assert Decimal(str(line["shortage_quantity"])) == Decimal("1")

    # Point-in-time only: no hold, reservation or ledger row was written.
    assert _seed_counters(client) == (holds_before, txns_before)
    with client.app.state.session_factory() as db:
        audit_row = db.scalar(
            select(AuditLog).where(
                AuditLog.entity == "quotation",
                AuditLog.entity_id == uuid.UUID(quote_id),
                AuditLog.action == "quotation.stock_verified",
            )
        )
        assert audit_row is not None
        assert audit_row.after["decision"] == "approve"
        assert audit_row.after["status"] == "inventory_verified"
        assert Decimal(audit_row.after["lines"][0]["shortage_quantity"]) == Decimal("1")

    detail = _quotation(client, quote_id, mobile_headers)
    assert detail["stock_verification"]["decision"] == "approve"
    assert detail["stock_verification"]["material_line_count"] == 1

    # Return requires a mandatory reason and moves commercial_approved -> draft.
    _, _, quote_return = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-stock-ret"
    )
    submit_for_approval(client, quote_return, "ret-submit")
    approve_quotation(client, quote_return, acc_headers, "ret-approve")
    missing_reason = _act(
        client,
        "verify-stock",
        quote_return,
        inv_headers,
        "ret-verify-missing",
        {"decision": "return"},
    )
    assert missing_reason.status_code == 422, missing_reason.text
    blank_reason = _act(
        client,
        "verify-stock",
        quote_return,
        inv_headers,
        "ret-verify-blank",
        {"decision": "return", "reason": "  "},
    )
    assert blank_reason.status_code == 422, blank_reason.text
    returned = _act(
        client,
        "verify-stock",
        quote_return,
        inv_headers,
        "ret-verify",
        {"decision": "return", "reason": "Out of stock at the store."},
    )
    assert returned.status_code == 200, returned.text
    returned_body = returned.json()
    assert returned_body["status"] == "draft"
    assert returned_body["stock_verification"]["decision"] == "return"
    assert returned_body["stock_verification"]["reason"] == "Out of stock at the store."
    assert _seed_counters(client) == (holds_before, txns_before)

    # A returned quotation resubmits cleanly (new batch) and can be verified.
    submit_for_approval(client, quote_return, "ret-resubmit")
    approve_quotation(client, quote_return, acc_headers, "ret-approve-2")
    re_verified = _act(
        client,
        "verify-stock",
        quote_return,
        inv_headers,
        "ret-verify-2",
        {"decision": "approve"},
    )
    assert re_verified.status_code == 200, re_verified.text
    assert re_verified.json()["status"] == "inventory_verified"

    # Service-only quotations still traverse the gate: zero material lines.
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="stock-svc-t"
    )
    service_lines = [
        {
            "kind": "service",
            "description": "Installation service",
            "hsn_sac": "9987",
            "quantity": 1,
            "unit": "job",
            "rate_paise": 5000,
            "discount_paise": 0,
            "gst_rate_bp": 1800,
        }
    ]
    created = _create_quote(
        client, preparer_headers(), ticket["id"], service_lines, "stock-svc-q"
    )
    assert created.status_code == 201, created.text
    service_quote = created.json()["id"]
    submit_for_approval(client, service_quote, "svc-submit")
    approve_quotation(client, service_quote, acc_headers, "svc-approve")
    svc_verified = _act(
        client,
        "verify-stock",
        service_quote,
        inv_headers,
        "svc-verify",
        {"decision": "approve"},
    )
    assert svc_verified.status_code == 200, svc_verified.text
    svc_snapshot = svc_verified.json()["stock_verification"]
    assert svc_snapshot["decision"] == "approve"
    assert svc_snapshot["material_line_count"] == 0
    assert svc_snapshot["lines"] == []


def test_contingency_is_preparer_only_and_outside_gst_base(
    client, headers, approved_centre, mobile_headers
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="cont-rule")
    ticket, material, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-cont"
    )
    # Field visitor cannot set contingency on create.
    refused = _create_quote(
        client,
        mobile_headers,
        ticket["id"],
        _lines(material["id"]),
        "cont-field-create",
        contingency_paise=5000,
    )
    assert refused.status_code == 403, refused.text
    assert refused.json()["code"] == "FORBIDDEN"

    draft = _quotation(client, quote_id, preparer_headers())
    assert draft["contingency_paise"] == 0
    assert draft["total_paise"] == 28320
    assert draft["tax_paise"] == 4320

    # Field visitor cannot set or clear contingency on update either.
    for value in (5000, 0):
        response = client.patch(
            f"/v1/quotations/{quote_id}",
            json={"contingency_paise": value},
            headers={**mobile_headers, "Idempotency-Key": f"cont-field-patch-{value}"},
        )
        assert response.status_code == 403, response.text
    # CQW/D-CQW-01 (Rule B): terms are a preparer-only statement; the field
    # visitor is refused while the web preparer can still set them.
    terms = client.patch(
        f"/v1/quotations/{quote_id}",
        json={"terms": "Net 15"},
        headers={**mobile_headers, "Idempotency-Key": "cont-field-terms"},
    )
    assert terms.status_code == 403, terms.text
    assert terms.json()["code"] == "FORBIDDEN"
    assert "terms" in terms.json()["detail"]
    terms_ok = client.patch(
        f"/v1/quotations/{quote_id}",
        json={"terms": "Net 15"},
        headers={**preparer_headers(), "Idempotency-Key": "cont-prep-terms"},
    )
    assert terms_ok.status_code == 200, terms_ok.text
    assert terms_ok.json()["terms"] == "Net 15"
    assert terms_ok.json()["contingency_paise"] == 0

    # Web preparer sets contingency; tax/total are unchanged (outside GST base).
    patched = client.patch(
        f"/v1/quotations/{quote_id}",
        json={"contingency_paise": 5000},
        headers={**preparer_headers(), "Idempotency-Key": "cont-prep-patch"},
    )
    assert patched.status_code == 200, patched.text
    body = patched.json()
    assert body["contingency_paise"] == 5000
    assert body["subtotal_paise"] == 25000
    assert body["discount_paise"] == 1000
    assert body["taxable_paise"] == 24000
    assert body["tax_paise"] == 4320
    assert body["total_paise"] == 28320

    cleared = client.patch(
        f"/v1/quotations/{quote_id}",
        json={"contingency_paise": 0},
        headers={**preparer_headers(), "Idempotency-Key": "cont-prep-clear"},
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["contingency_paise"] == 0
    restored = client.patch(
        f"/v1/quotations/{quote_id}",
        json={"contingency_paise": 5000},
        headers={**preparer_headers(), "Idempotency-Key": "cont-prep-restore"},
    )
    assert restored.status_code == 200, restored.text

    # Preparer create with contingency.
    created = _create_quote(
        client,
        preparer_headers(),
        ticket["id"],
        _lines(material["id"]),
        "cont-prep-create",
        contingency_paise=2500,
    )
    assert created.status_code == 201, created.text
    assert created.json()["contingency_paise"] == 2500
    assert created.json()["total_paise"] == 28320

    # Register row carries contingency separately.
    register = client.get(
        "/v1/commercial/register",
        params={"ticket_id": ticket["id"]},
        headers=preparer_headers(),
    )
    assert register.status_code == 200, register.text
    rows = {item["id"]: item for item in register.json()["items"]}
    assert rows[quote_id]["contingency_paise"] == 5000
    assert rows[quote_id]["total_paise"] == 28320

    # PDF data: contingency line + grand total = total + contingency.
    settings = client.app.state.settings
    with client.app.state.session_factory() as db:
        row = db.get(Quotation, uuid.UUID(quote_id))
        pdf_data = commercial_service._build_pdf_data(db, row, settings)
    totals = pdf_data["totals"]
    assert totals["contingency_paise"] == 5000
    assert totals["total_paise"] == 28320
    assert totals["tax_paise"] == 4320
    assert totals["grand_total_paise"] == 33320
    assert totals["amount_words"] == amount_in_words_paise(33320)


def test_numbering_revision_inheritance_and_duplicate_constraint(
    client, headers, approved_centre, mobile_headers
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="num-rule")
    ticket, material, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-num"
    )
    patched = client.patch(
        f"/v1/quotations/{quote_id}",
        json={"contingency_paise": 700},
        headers={**preparer_headers(), "Idempotency-Key": "num-cont"},
    )
    assert patched.status_code == 200, patched.text

    draft = _quotation(client, quote_id, mobile_headers)
    assert draft["number"] is None
    issued = issue_full_chain(client, quote_id, key="num-chain")
    assert issued["status"] == "issued"
    assert issued["number"].endswith("-0001")

    with client.app.state.session_factory() as db:
        counter = db.scalar(select(QuotationNumberCounter))
        assert counter is not None and counter.last_sequence == 1

    amended = client.post(
        f"/v1/quotations/{quote_id}/amend",
        headers={**preparer_headers(), "Idempotency-Key": "num-amend-1"},
    )
    assert amended.status_code == 201, amended.text
    revised = amended.json()
    assert revised["status"] == "draft"
    assert revised["version"] == 2
    assert revised["number"] == issued["number"]
    assert revised["parent_quotation_id"] == quote_id
    assert revised["parent_number"] == issued["number"]
    assert revised["parent_version"] == 1
    assert revised["contingency_paise"] == 700
    assert revised["total_paise"] == 28320
    revised_id = revised["id"]

    # Sending a revision keeps the original number and never touches the counter.
    revised_issued = issue_full_chain(client, revised_id, key="num-chain-rev")
    assert revised_issued["status"] == "issued"
    assert revised_issued["number"] == issued["number"]
    assert revised_issued["version"] == 2
    assert revised_issued["contingency_paise"] == 700
    with client.app.state.session_factory() as db:
        counter = db.scalar(select(QuotationNumberCounter))
        assert counter is not None and counter.last_sequence == 1

    amended_again = client.post(
        f"/v1/quotations/{revised_id}/amend",
        headers={**mobile_headers, "Idempotency-Key": "num-amend-2"},
    )
    assert amended_again.status_code == 201, amended_again.text
    v3 = amended_again.json()
    assert v3["version"] == 3
    assert v3["number"] == issued["number"]
    assert v3["parent_quotation_id"] == revised_id

    # A fresh quotation still allocates the next counter sequence.
    # Reuse the ticket/material helpers on a new ticket for a second draft.
    ticket2 = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="num-t2"
    )
    material2 = _create_material(
        client, headers, code="T14-NUM2-MAT", price=10000, key="num2-mat"
    )
    second = _create_quote(
        client, preparer_headers(), ticket2["id"], _lines(material2["id"]), "num2-q"
    )
    assert second.status_code == 201, second.text
    second_issued = issue_full_chain(client, second.json()["id"], key="num-chain-2")
    assert second_issued["number"].endswith("-0002")
    with client.app.state.session_factory() as db:
        counter = db.scalar(select(QuotationNumberCounter))
        assert counter is not None and counter.last_sequence == 2

        # Duplicate (number, version) is impossible at the database level.
        source = db.get(Quotation, uuid.UUID(quote_id))
        duplicate = Quotation(
            ticket_id=source.ticket_id,
            centre_id=source.centre_id,
            engineer_id=source.engineer_id,
            status="draft",
            currency="INR",
            number=source.number,
            version=source.version,
            created_by=source.created_by,
        )
        db.add(duplicate)
        with pytest.raises(IntegrityError):
            db.flush()
        db.rollback()


def test_send_for_acceptance_rechecks_expiry_and_lazy_expiry_stays(
    client, headers, approved_centre, mobile_headers
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="exp-rule")
    acc_headers = accounts_headers(client)
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-exp"
    )
    future = (datetime.now(timezone.utc).date() + timedelta(days=5)).isoformat()
    patched = client.patch(
        f"/v1/quotations/{quote_id}",
        json={"valid_until": future},
        headers={**mobile_headers, "Idempotency-Key": "exp-valid"},
    )
    assert patched.status_code == 200, patched.text
    submit_for_approval(client, quote_id, "exp-submit")
    approve_quotation(client, quote_id, acc_headers, "exp-approve")
    verify_stock(client, quote_id, "exp-verify")

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Quotation, uuid.UUID(quote_id))
        row.valid_until = datetime.now(timezone.utc).date() - timedelta(days=1)
        db.commit()

    expired = _act(
        client, "send-for-acceptance", quote_id, preparer_headers(), "exp-send-late"
    )
    assert expired.status_code == 409, expired.text
    assert expired.json()["code"] == "QUOTE_EXPIRED"
    still = _quotation(client, quote_id, mobile_headers)
    assert still["status"] == "inventory_verified"
    assert still["number"] is None

    with factory() as db:
        row = db.get(Quotation, uuid.UUID(quote_id))
        row.valid_until = datetime.now(timezone.utc).date() + timedelta(days=5)
        db.commit()
    issued = send_for_acceptance(client, quote_id, "exp-send")
    assert issued["status"] == "issued"
    assert issued["number"].endswith("-0001")

    # Lazy expiry of issued quotations is unchanged (issued/accepted -> expired).
    with factory() as db:
        row = db.get(Quotation, uuid.UUID(quote_id))
        row.valid_until = datetime.now(timezone.utc).date() - timedelta(days=1)
        db.commit()
    expired_view = _quotation(client, quote_id, mobile_headers)
    assert expired_view["status"] == "expired"
    with factory() as db:
        assert db.scalar(
            select(AuditLog.id).where(
                AuditLog.entity == "quotation",
                AuditLog.entity_id == uuid.UUID(quote_id),
                AuditLog.action == "quotation.expired",
            )
        ) is not None

    # §3 row 10: an expired quotation amends into a new draft revision that
    # inherits the number with version+1.
    amended = client.post(
        f"/v1/quotations/{quote_id}/amend",
        headers={**mobile_headers, "Idempotency-Key": "exp-amend"},
    )
    assert amended.status_code == 201, amended.text
    revised = amended.json()
    assert revised["status"] == "draft"
    assert revised["version"] == 2
    assert revised["number"] == issued["number"]
    assert revised["parent_quotation_id"] == quote_id


def test_in_flight_snapshotted_decision_completes_into_commercial_approved(
    client, headers, approved_centre, mobile_headers, register_user
):
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="inflight-rule")
    _, _, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-inflight"
    )
    submit_for_approval(client, quote_id, "inflight-submit")
    _, mda_headers = _user_headers(
        client, register_user, "+919700000806", "Legacy MDA", "t14-inflight-mda",
        ["master_data_admin"],
    )
    factory = client.app.state.session_factory
    with factory() as db:
        decision = db.scalar(
            select(ApprovalDecision).where(
                ApprovalDecision.entity_id == uuid.UUID(quote_id)
            )
        )
        assert decision is not None and decision.approver_role == "accounts"
        # Simulate a pre-T14 in-flight step: the snapshot role stays as created.
        decision.approver_role = "master_data_admin"
        db.commit()

    # The snapshotted approver can read the quotation/chain and decide it.
    assert client.get(
        f"/v1/quotations/{quote_id}", headers=mda_headers
    ).status_code == 200
    inbox = client.get("/v1/commercial/approval-inbox", headers=mda_headers)
    assert inbox.status_code == 200, inbox.text
    items = inbox.json()["items"]
    assert [item["entity_id"] for item in items] == [quote_id]
    decided = client.post(
        f"/v1/approval-decisions/{items[0]['id']}/decision",
        json={"decision": "approved"},
        headers={**mda_headers, "Idempotency-Key": "inflight-decide"},
    )
    assert decided.status_code == 200, decided.text
    final = _quotation(client, quote_id, mobile_headers)
    assert final["status"] == "commercial_approved"
    assert final["number"] is None


# --- migration 0052 -------------------------------------------------------


def _alembic_config(db_path: Path, monkeypatch) -> Config:
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    return config


def _insert_legacy_quotation(
    connection, *, quote_id, number, status, version=1, total_paise=28320
):
    now = "2026-01-01 00:00:00"
    connection.execute(
        text(
            "INSERT INTO quotations "
            "(id, number, ticket_id, centre_id, engineer_id, status, currency, "
            "subtotal_paise, discount_paise, taxable_paise, cgst_paise, "
            "sgst_paise, igst_paise, tax_paise, total_paise, version, "
            "created_by, created_at, updated_at) "
            "VALUES (:id, :number, :ticket, :centre, :engineer, :status, 'INR', "
            "24000, 0, 24000, 2160, 2160, 0, 4320, :total, :version, "
            ":user, :now, :now)"
        ),
        {
            "id": quote_id.hex,
            "number": number,
            "ticket": uuid.uuid4().hex,
            "centre": uuid.uuid4().hex,
            "engineer": uuid.uuid4().hex,
            "status": status,
            "total": total_paise,
            "version": version,
            "user": uuid.uuid4().hex,
            "now": now,
        },
    )


def test_migration_0052_round_trip_rewrites_rules_and_keeps_rows(
    tmp_path, monkeypatch
):
    db_path = tmp_path / "migration-0052.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0051")

    engine = create_engine(f"sqlite:///{db_path}")
    rule_active = uuid.uuid4()
    rule_inactive = uuid.uuid4()
    rule_ticket = uuid.uuid4()
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO approval_rules "
                "(id, condition, approver_role, priority, active, scope, sequence, "
                "created_at, updated_at) "
                "VALUES (:id, '{}', :role, 100, :active, :scope, 1, "
                "CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            ),
            [
                {
                    "id": rule_active.hex,
                    "role": "reporting_manager",
                    "active": 1,
                    "scope": "quotation",
                },
                {
                    "id": rule_inactive.hex,
                    "role": "master_data_admin",
                    "active": 0,
                    "scope": "quotation",
                },
                {
                    "id": rule_ticket.hex,
                    "role": "reporting_manager",
                    "active": 1,
                    "scope": "ticket",
                },
            ],
        )
        # In-flight rows across every pre-T14 status (numbers unique at 0051).
        rows = {
            "draft": (None, 1),
            "pending_approval": (None, 1),
            "issued": ("QTN-2025-0001", 1),
            "accepted": ("QTN-2025-0002", 1),
            "rejected": ("QTN-2025-0003", 1),
            "expired": ("QTN-2025-0004", 1),
        }
        for status, (number, version) in rows.items():
            _insert_legacy_quotation(
                connection,
                quote_id=uuid.uuid4(),
                number=number,
                status=status,
                version=version,
                total_paise=28320 + len(status),
            )
        # A pre-existing revision-superseded row is not possible pre-T14
        # because amend never inherited numbers.

    command.upgrade(config, "0052")

    with engine.connect() as connection:
        rules = {
            row[0]: row[1]
            for row in connection.execute(
                text("SELECT id, approver_role FROM approval_rules")
            )
        }
        assert rules[rule_active.hex] == "accounts"
        assert rules[rule_inactive.hex] == "master_data_admin"
        assert rules[rule_ticket.hex] == "reporting_manager"
        # Active rule existed, so no default rule was seeded.
        count_rules = connection.execute(
            text("SELECT COUNT(*) FROM approval_rules WHERE scope = 'quotation'")
        ).scalar()
        assert count_rules == 2
        rows_by_status = {}
        for status, number, version, total, contingency, verification in connection.execute(
            text(
                "SELECT status, number, version, total_paise, "
                "contingency_paise, stock_verification FROM quotations"
            )
        ):
            rows_by_status[status] = (number, version, total, contingency, verification)
        assert set(rows_by_status) == {
            "draft", "pending_approval", "issued", "accepted", "rejected", "expired"
        }
        for number, version, total, contingency, verification in rows_by_status.values():
            assert contingency == 0
            assert verification is None
            assert version == 1
            assert total >= 28320
        assert {v[0] for v in rows_by_status.values() if v[0]} == {
            "QTN-2025-0001", "QTN-2025-0002", "QTN-2025-0003", "QTN-2025-0004"
        }

    # (number, version) may repeat by version now; the pair stays unique.
    insert_sql = text(
        "INSERT INTO quotations "
        "(id, number, ticket_id, centre_id, engineer_id, status, currency, "
        "subtotal_paise, discount_paise, taxable_paise, cgst_paise, "
        "sgst_paise, igst_paise, tax_paise, total_paise, version, "
        "created_by, created_at, updated_at, contingency_paise) "
        "VALUES (:id, :number, :t, :c, :e, 'draft', 'INR', "
        "0, 0, 0, 0, 0, 0, 0, 0, :version, :u, CURRENT_TIMESTAMP, "
        "CURRENT_TIMESTAMP, 0)"
    )

    def _row(number: str, version: int) -> dict:
        return {
            "id": uuid.uuid4().hex,
            "number": number,
            "t": uuid.uuid4().hex,
            "c": uuid.uuid4().hex,
            "e": uuid.uuid4().hex,
            "u": uuid.uuid4().hex,
            "version": version,
        }

    with engine.begin() as connection:
        connection.execute(insert_sql, _row("QTN-2025-0001", 2))
    with engine.connect() as connection:
        with pytest.raises(IntegrityError):
            connection.execute(insert_sql, _row("QTN-2025-0001", 2))
            connection.commit()
        connection.rollback()

    # Downgrade restores unique `number` ONLY when no revision shares it
    # (documented limitation): remove the synthetic revision first.
    with engine.begin() as connection:
        connection.execute(
            text(
                "DELETE FROM quotations "
                "WHERE number = 'QTN-2025-0001' AND version = 2"
            )
        )

    # Downgrade restores the single-column unique constraint and drops the
    # T14 columns; upgrading again succeeds (rows without revisions).
    command.downgrade(config, "0051")
    with engine.connect() as connection:
        columns = {
            row[1]
            for row in connection.execute(text("PRAGMA table_info(quotations)"))
        }
        assert "contingency_paise" not in columns
        assert "stock_verification" not in columns
    command.upgrade(config, "0052")
    with engine.connect() as connection:
        columns = {
            row[1]
            for row in connection.execute(text("PRAGMA table_info(quotations)"))
        }
        assert "contingency_paise" in columns
        assert "stock_verification" in columns
        # The Q2 rewrite is configuration and is not reverted on downgrade.
        role = connection.execute(
            text("SELECT approver_role FROM approval_rules WHERE id = :id"),
            {"id": rule_active.hex},
        ).scalar()
        assert role == "accounts"


def test_migration_0052_seeds_default_rule_when_unconfigured(tmp_path, monkeypatch):
    db_path = tmp_path / "migration-0052-seed.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0051")
    command.upgrade(config, "0052")
    engine = create_engine(f"sqlite:///{db_path}")
    with engine.connect() as connection:
        rows = connection.execute(
            text(
                "SELECT approver_role, threshold_type, sequence, active "
                "FROM approval_rules WHERE scope = 'quotation'"
            )
        ).fetchall()
    assert rows == [("accounts", None, 1, 1)]

    # Downgrade and re-upgrade keeps the seeded rule idempotently (no duplicate).
    command.downgrade(config, "0051")
    command.upgrade(config, "0052")
    with engine.connect() as connection:
        count = connection.execute(
            text("SELECT COUNT(*) FROM approval_rules WHERE scope = 'quotation'")
        ).scalar()
    assert count == 1


def test_migration_0052_duplicate_number_guard_aborts_loudly():
    migration_path = (
        BACKEND_DIR / "migrations" / "versions" / "0052_quotation_lifecycle_t14.py"
    )
    spec = importlib.util.spec_from_file_location("t14_migration", migration_path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE quotations (number VARCHAR(30))"))
        connection.execute(
            text(
                "INSERT INTO quotations (number) VALUES "
                "('QTN-2025-0001'), ('QTN-2025-0001'), ('QTN-2025-0002'), (NULL), (NULL)"
            )
        )
        with pytest.raises(RuntimeError, match="QTN-2025-0001"):
            module._assert_unique_numbers(connection)


def test_existing_quotation_totals_and_status_survive_lifecycle_chain(
    client, headers, approved_centre, mobile_headers
):
    """Done-when: existing rows keep status/totals; a draft's totals only
    change through explicit line edits (never through submit/approve/verify)."""
    _setup(client, approved_centre)
    _make_rule(client, headers, role="accounts", sequence=1, key="keep-rule")
    ticket, material, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="t14-keep"
    )
    draft = _quotation(client, quote_id, preparer_headers())
    assert draft["status"] == "draft"
    assert (draft["total_paise"], draft["tax_paise"]) == (28320, 4320)
    acc_headers = accounts_headers(client)

    submit_for_approval(client, quote_id, "keep-submit")
    assert _quotation(client, quote_id, preparer_headers())["total_paise"] == 28320
    approve_quotation(client, quote_id, acc_headers, "keep-approve")
    assert _quotation(client, quote_id, preparer_headers())["total_paise"] == 28320
    verify_stock(client, quote_id, "keep-verify")
    assert _quotation(client, quote_id, preparer_headers())["total_paise"] == 28320
    issued = send_for_acceptance(client, quote_id, "keep-send")
    assert issued["status"] == "issued"
    assert issued["total_paise"] == 28320
    assert issued["tax_paise"] == 4320
    assert issued["contingency_paise"] == 0
    # The material line totals are untouched across the lifecycle.
    assert sum(line["line_total_paise"] for line in issued["lines"]) == 24000
    assert sum(line["tax_paise"] for line in issued["lines"]) == 4320
