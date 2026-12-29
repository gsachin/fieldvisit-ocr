"""G12 commercial P1 batch: register expiry/PO filters, rationale persistence,
inbox review payload and approval-participant document access."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db.models import ApprovalDecision, AuditLog, Quotation
from tests.conftest import ADMIN_PHONE
from tests.step5_support import in_progress_ticket
from tests.t14_lifecycle_support import (
    accounts_headers,
    issue_full_chain,
    preparer_headers,
    send_for_acceptance,
    verify_stock,
)
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _configure_seller,
    _create_material,
    _create_quote,
    _lines,
    _set_centre_tax,
)
from tests.test_commercial_slice_c import (
    _admin_headers,
    _draft_quote,
    _issue,
    _make_rule,
    _user_headers,
)

MANAGER_PHONE = "+919700000777"
MDA_PHONE = "+919700000778"


def _setup_tax(client, approved_centre):
    _configure_seller(client)
    _set_centre_tax(
        client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra"
    )


def _po_payload(quote_id: str, number: str, rate_paise: int = 10000) -> dict:
    return {
        "quotation_id": quote_id,
        "po_number": number,
        "gstin": MH_GSTIN,
        "lines": [
            {
                "description": "CT filter",
                "hsn_sac": "8481",
                "quantity": 1,
                "rate_paise": rate_paise,
                "gst_rate_bp": 1800,
            }
        ],
    }


def test_register_po_none_latest_po_and_expiry_refresh(
    client, headers, approved_centre, mobile_headers
):
    _setup_tax(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="p1-reg"
    )
    material = _create_material(
        client, headers, code="P1-REG-MAT", price=10000, key="p1-reg-mat"
    )
    created = _create_quote(
        client, preparer_headers(), ticket["id"], _lines(material["id"]), "p1-reg-q",
        valid_until=(datetime.now(timezone.utc).date() + timedelta(days=5)).isoformat(),
        customer_gstin=MH_GSTIN,
    )
    assert created.status_code == 201, created.text
    quote_id = created.json()["id"]
    # T14: formal issuance (allocates the number) runs the full chain.
    issued = issue_full_chain(client, quote_id, key="p1-reg")
    assert issued["status"] == "issued"
    accepted = client.post(
        f"/v1/quotations/{quote_id}/accept",
        headers={**mobile_headers, "Idempotency-Key": "p1-reg-accept"},
    )
    assert accepted.status_code == 200, accepted.text

    # Before any PO: po_status=none includes the quote.
    none_filter = client.get(
        "/v1/commercial/register",
        params={"centre_id": approved_centre["id"], "po_status": "none"},
        headers=mobile_headers,
    )
    assert none_filter.status_code == 200, none_filter.text
    assert [item["id"] for item in none_filter.json()["items"]] == [quote_id]

    # Two POs: older approved, newer draft. Filter must follow the displayed latest PO.
    po1 = client.post(
        "/v1/purchase-orders",
        json=_po_payload(quote_id, "P1-REG-PO-1"),
        headers={**mobile_headers, "Idempotency-Key": "p1-reg-po1"},
    )
    assert po1.status_code == 201, po1.text
    admin_headers = _admin_headers(headers)
    approved = client.post(
        f"/v1/purchase-orders/{po1.json()['id']}/approve",
        json={"exception_reason": "Agreed difference."},
        headers={**admin_headers, "Idempotency-Key": "p1-reg-po1-approve"},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    po2 = client.post(
        "/v1/purchase-orders",
        json=_po_payload(quote_id, "P1-REG-PO-2"),
        headers={**mobile_headers, "Idempotency-Key": "p1-reg-po2"},
    )
    assert po2.status_code == 201, po2.text
    assert po2.json()["status"] == "draft"

    latest_approved = client.get(
        "/v1/commercial/register",
        params={"centre_id": approved_centre["id"], "po_status": "approved"},
        headers=mobile_headers,
    )
    assert latest_approved.status_code == 200, latest_approved.text
    assert latest_approved.json()["items"] == []
    latest_draft = client.get(
        "/v1/commercial/register",
        params={"centre_id": approved_centre["id"], "po_status": "draft"},
        headers=mobile_headers,
    )
    assert [item["id"] for item in latest_draft.json()["items"]] == [quote_id]
    assert latest_draft.json()["items"][0]["po_number"] == "P1-REG-PO-2"
    none_after = client.get(
        "/v1/commercial/register",
        params={"centre_id": approved_centre["id"], "po_status": "none"},
        headers=mobile_headers,
    )
    assert none_after.json()["items"] == []

    # Lazy expiry is materialized before list/summary filtering.
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Quotation, __import__("uuid").UUID(quote_id))
        row.valid_until = datetime.now(timezone.utc).date() - timedelta(days=1)
        db.commit()

    still_issued = client.get(
        "/v1/commercial/register",
        params={"centre_id": approved_centre["id"], "status": "issued"},
        headers=mobile_headers,
    )
    assert still_issued.status_code == 200, still_issued.text
    assert still_issued.json()["items"] == []
    expired = client.get(
        "/v1/commercial/register",
        params={"centre_id": approved_centre["id"], "status": "expired"},
        headers=mobile_headers,
    )
    assert [item["id"] for item in expired.json()["items"]] == [quote_id]
    summary = client.get(
        "/v1/commercial/register/summary",
        params={"centre_id": approved_centre["id"]},
        headers=mobile_headers,
    )
    assert summary.status_code == 200, summary.text
    assert summary.json()["accepted_count"] == 0
    assert summary.json()["expiring_7d_count"] == 0
    with factory() as db:
        assert db.scalar(
            select(AuditLog.id).where(AuditLog.action == "quotation.expired")
        ) is not None


def test_quotation_reject_persists_reason_and_approval_reject_requires_reason(
    client, headers, approved_centre, mobile_headers, register_user
):
    _setup_tax(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="p1-rej"
    )
    material = _create_material(
        client, headers, code="P1-REJ-MAT", price=10000, key="p1-rej-mat"
    )
    created = _create_quote(
        client, preparer_headers(), ticket["id"], _lines(material["id"]), "p1-rej-q"
    )
    quote_id = created.json()["id"]
    issued = issue_full_chain(client, quote_id, key="p1-rej")
    assert issued["status"] == "issued"
    rejected = client.post(
        f"/v1/quotations/{quote_id}/reject",
        json={"reason": "Customer chose another supplier."},
        headers={**mobile_headers, "Idempotency-Key": "p1-rej-reject"},
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["rejection_reason"] == "Customer chose another supplier."
    fetched = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert fetched.json()["rejection_reason"] == "Customer chose another supplier."
    factory = client.app.state.session_factory
    with factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "quotation.rejected",
                AuditLog.entity_id == __import__("uuid").UUID(quote_id),
            )
        )
        assert audit.after["rejection_reason"] == "Customer chose another supplier."

    # Approval step rejection: blank reason is rejected server-side.
    # T14/Q2: quotation approval steps target accounts only.
    acc_headers = accounts_headers(client)
    _make_rule(client, headers, role="accounts", sequence=1, key="p1-rej-rule")
    _, _, approval_quote = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="p1-appr"
    )
    pending = _issue(client, approval_quote, mobile_headers, "p1-appr-issue")
    assert pending.status_code == 200 and pending.json()["status"] == "pending_approval"
    chain = client.get(
        f"/v1/quotations/{approval_quote}/approvals", headers=mobile_headers
    ).json()["items"]
    decision_id = chain[0]["id"]
    blank = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "rejected", "reason": "   "},
        headers={**acc_headers, "Idempotency-Key": "p1-appr-blank"},
    )
    assert blank.status_code == 422, blank.text
    assert blank.json()["code"] == "VALIDATION_FAILED"
    assert blank.json()["fields"][0]["field"] == "reason"
    rejected_step = client.post(
        f"/v1/approval-decisions/{decision_id}/decision",
        json={"decision": "rejected", "reason": "Discount exceeds policy."},
        headers={**acc_headers, "Idempotency-Key": "p1-appr-rej"},
    )
    assert rejected_step.status_code == 200, rejected_step.text
    assert rejected_step.json()["reason"] == "Discount exceeds policy."


def test_inbox_review_payload_recently_decided_and_mda_approver_read(
    client, headers, approved_centre, mobile_headers, register_user
):
    _setup_tax(client, approved_centre)
    _, manager_headers = _user_headers(
        client, register_user, MANAGER_PHONE, "Mgr", "p1-inbox-mgr", ["reporting_manager"]
    )
    _, mda_headers = _user_headers(
        client, register_user, MDA_PHONE, "MDA", "p1-inbox-mda", ["master_data_admin"]
    )
    # T14/Q2: quotation rules are created for accounts; the chain below then
    # simulates a pre-T14 in-flight submission whose decision rows keep their
    # legacy snapshotted roles (§9 — they complete under those roles).
    _make_rule(client, headers, role="accounts", sequence=1, key="p1-inbox-r1")
    _make_rule(
        client, headers, role="accounts", sequence=2, key="p1-inbox-r2",
        threshold_type="total_paise_gte", threshold_value=1,
    )
    _make_rule(
        client, headers, scope="purchase_order", role="reporting_manager",
        sequence=1, key="p1-inbox-por",
    )
    quote_ticket, material, quote_id = _draft_quote(
        client, headers, approved_centre, mobile_headers, key="p1-inbox"
    )
    issued = _issue(client, quote_id, mobile_headers, "p1-inbox-issue")
    assert issued.json()["status"] == "pending_approval"
    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.scalars(
            select(ApprovalDecision).where(
                ApprovalDecision.entity_id == uuid.UUID(quote_id)
            )
        ).all()
        assert len(rows) == 2
        by_seq = {row.sequence_no: row for row in rows}
        by_seq[1].approver_role = "reporting_manager"
        by_seq[2].approver_role = "master_data_admin"
        db.commit()
    inbox = client.get("/v1/commercial/approval-inbox", headers=manager_headers)
    assert inbox.status_code == 200, inbox.text
    body = inbox.json()
    assert body["actionable_count"] == 1
    assert len(body["items"]) == 1
    item = body["items"][0]
    assert item["quotation_id"] == quote_id
    assert item["po_id"] is None
    assert item["exception_reason"] is None
    assert body["recently_decided"] == []

    approved = client.post(
        f"/v1/approval-decisions/{item['id']}/decision",
        json={"decision": "approved", "reason": "Margin checked."},
        headers={**manager_headers, "Idempotency-Key": "p1-inbox-approve"},
    )
    assert approved.status_code == 200, approved.text
    # MDA approver can read the document and chain assigned to their step.
    mda_quote = client.get(f"/v1/quotations/{quote_id}", headers=mda_headers)
    assert mda_quote.status_code == 200, mda_quote.text
    assert mda_quote.json()["created_by_name"]
    assert mda_quote.json()["engineer_name"]
    mda_chain = client.get(
        f"/v1/quotations/{quote_id}/approvals", headers=mda_headers
    )
    assert mda_chain.status_code == 200, mda_chain.text
    mda_inbox = client.get("/v1/commercial/approval-inbox", headers=mda_headers)
    assert mda_inbox.status_code == 200, mda_inbox.text
    assert mda_inbox.json()["actionable_count"] == 1
    mda_item = mda_inbox.json()["items"][0]
    assert mda_item["approver_role"] == "master_data_admin"
    mda_decided = client.post(
        f"/v1/approval-decisions/{mda_item['id']}/decision",
        json={"decision": "approved"},
        headers={**mda_headers, "Idempotency-Key": "p1-inbox-mda-approve"},
    )
    assert mda_decided.status_code == 200, mda_decided.text
    final_quote = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    # T14/§3 row 2 + §9: the completed in-flight chain lands in
    # commercial_approved, never straight in issued.
    assert final_quote.json()["status"] == "commercial_approved"
    assert final_quote.json()["number"] is None
    # Remaining T14 gates: inventory verification then send-for-acceptance,
    # which formally issues the quotation and allocates its number.
    verify_stock(client, quote_id, "p1-inbox-verify")
    issued_final = send_for_acceptance(client, quote_id, "p1-inbox-send")
    assert issued_final["status"] == "issued"
    assert issued_final["number"].startswith("QTN-")

    recent = client.get("/v1/commercial/approval-inbox", headers=manager_headers)
    recently = recent.json()["recently_decided"]
    assert len(recently) == 1
    assert recently[0]["status"] == "approved"
    assert recently[0]["reason"] == "Margin checked."
    assert recently[0]["quotation_id"] == quote_id

    # PO exception reason is returned in the approval inbox payload.
    po = client.post(
        "/v1/purchase-orders",
        json=_po_payload(quote_id, "P1-INBOX-PO"),
        headers={**mobile_headers, "Idempotency-Key": "p1-inbox-po"},
    )
    assert po.status_code == 201, po.text
    po_id = po.json()["id"]
    admin_headers = _admin_headers(headers)
    submitted = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={"exception_reason": "Customer PO rounded amount."},
        headers={**admin_headers, "Idempotency-Key": "p1-inbox-po-submit"},
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["status"] == "pending_approval"
    po_inbox = client.get("/v1/commercial/approval-inbox", headers=manager_headers).json()
    po_item = next(i for i in po_inbox["items"] if i["entity_type"] == "purchase_order")
    assert po_item["po_id"] == po_id
    assert po_item["quotation_id"] == quote_id
    assert po_item["exception_reason"] == "Customer PO rounded amount."
    assert po_item["po_mismatch_paise"] != 0


def test_finance_export_preview_is_audited_distinctly(
    client, headers, approved_centre, mobile_headers
):
    from tests.test_finance_export import _finance_ready

    _finance_ready(client, headers, approved_centre, mobile_headers, key="p1-ext")
    export_headers = _admin_headers(headers)
    preview = client.get(
        "/v1/commercial/finance-export",
        params={"format": "json", "preview": "true"},
        headers=export_headers,
    )
    assert preview.status_code == 200, preview.text
    download = client.get(
        "/v1/commercial/finance-export",
        params={"format": "json"},
        headers=export_headers,
    )
    assert download.status_code == 200, download.text
    factory = client.app.state.session_factory
    with factory() as db:
        actions = [
            row.action
            for row in db.scalars(
                select(AuditLog).where(
                    AuditLog.entity == "commercial_finance_export"
                )
            ).all()
        ]
    assert "finance_export_previewed" in actions
    assert "finance_exported" in actions
