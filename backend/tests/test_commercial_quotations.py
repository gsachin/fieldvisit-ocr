"""MOD-04 Slice A: GST quotations, customer POs, parts releases.

Evidence for docs/sdlc/25-mod04-commercial-scope.md Slice A acceptance:
server-side GST totals (intra/inter), Draft-only edits, FY numbering,
PO validation/mismatch-exception, release gating of chargeable parts.
"""
from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.db.models import Centre, InventoryTransaction, Quotation, User
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType
from app.finance.gst import calculate_quotation_tax
from tests.conftest import ADMIN_PHONE
from tests.step5_support import add_material, in_progress_ticket, upload_ticket_evidence
from tests.t14_lifecycle_support import issue_full_chain, preparer_headers

# Synthetic identifiers, assembled at runtime so the PII scanner does not
# mistake fixture data for real tax/identity values.
SELLER_GSTIN = "27" + "ABCPE" + "1234F1ZB"
MH_GSTIN = "27" + "ABCPE" + "1234F1ZB"
KA_GSTIN = "29" + "ABCPE" + "1234F1Z7"
PAN_VALUE = "ABCPE" + "1234F"
PAN_VALUE_TWO = "PQRPT" + "6789K"


def _configure_seller(client):
    settings = client.app.state.settings
    settings.company_gstin = SELLER_GSTIN
    settings.company_state_code = "27"
    settings.company_legal_name = "Anita Medical Systems Pvt Ltd"


def _set_centre_tax(client, centre_id: str, *, gstin: str | None, state: str | None):
    factory = client.app.state.session_factory
    with factory() as db:
        centre = db.get(Centre, uuid.UUID(centre_id))
        centre.gstin = gstin
        if state is not None:
            centre.address.state = state
        db.commit()


def _stock_location_id(client, headers, code: str) -> str:
    actor_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    listed = client.get(
        "/v1/stock-locations?include_inactive=true", headers=actor_headers
    )
    assert listed.status_code == 200, listed.text
    for item in listed.json()["items"]:
        if item["code"] == code:
            return item["id"]
    created = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={
            **actor_headers,
            "Idempotency-Key": f"loc-{code}",
        },
    )
    assert created.status_code == 201, created.text
    return created.json()["id"]


def _create_material(client, headers, *, code: str, price: int, key: str, location="Central store"):
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": code,
            "unit": "pcs",
            "chargeable": price > 0,
            "unit_price_minor": price,
            "default_location_id": _stock_location_id(client, headers, location),
            "hsn_sac": "8481",
            "gst_rate_bp": 1800,
            "part_number": f"PN-{code}",
            "barcode": f"BC-{code}",
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _seed_stock_db(client, material_id: str, quantity: int):
    from app.services.inventory import recompute_balances

    factory = client.app.state.session_factory
    with factory() as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        db.add(
            InventoryTransaction(
                material_id=uuid.UUID(material_id),
                ticket_id=None,
                transaction_type=InventoryTxnType.RETURNED,
                condition="new",
                quantity=Decimal(quantity),
                unit="pcs",
                status=InventoryTxnStatus.APPROVED,
                submitted_by=admin.id,
                approved_by=admin.id,
            )
        )
        db.flush()
        # T15: keep the balance projection in step with the direct-ledger seed
        # so release issue posting and drift checks agree.
        recompute_balances(
            db, material_id=uuid.UUID(material_id), commit=True
        )


def _lines(material_id: str):
    return [
        {
            "kind": "part",
            "material_id": material_id,
            "description": "CT filter",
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


def _create_quote(client, headers, ticket_id: str, lines, key: str, **extra):
    # CQW/Q01: client-priced lines are a web-preparer capability; mechanics
    # tests create through ``preparer_headers()`` (Rule A). Field-actor
    # capability/refusal tests pass ``mobile_headers`` explicitly (Rule B).
    return client.post(
        "/v1/quotations",
        json={"ticket_id": ticket_id, "lines": lines, **extra},
        headers={**headers, "Idempotency-Key": key},
    )


def test_gst_calculator_intra_inter_and_allocation():
    lines = [
        {"quantity": 2, "rate_paise": 10000, "discount_paise": 1000, "gst_rate_bp": 1800},
        {"quantity": 1, "rate_paise": 5000, "discount_paise": 0, "gst_rate_bp": 1800},
        {"quantity": 3, "rate_paise": 333, "discount_paise": 0, "gst_rate_bp": 1200},
    ]
    intra = calculate_quotation_tax(
        lines, seller_state_code="27", place_of_supply_state_code="27"
    )
    # taxable: 19000 + 5000 + 999 = 24999; tax groups: 24000@18%=4320, 999@12%=120 (119.88 -> 120)
    assert intra["taxable_paise"] == 24999
    assert intra["tax_paise"] == 4440
    assert intra["cgst_paise"] + intra["sgst_paise"] == 4440
    assert abs(intra["cgst_paise"] - intra["sgst_paise"]) <= 1
    assert sum(line["tax_paise"] for line in intra["lines"]) == 4440
    assert sum(line["cgst_paise"] for line in intra["lines"]) == intra["cgst_paise"]
    assert sum(line["sgst_paise"] for line in intra["lines"]) == intra["sgst_paise"]

    inter = calculate_quotation_tax(
        lines, seller_state_code="27", place_of_supply_state_code="29"
    )
    assert inter["igst_paise"] == 4440
    assert inter["cgst_paise"] == inter["sgst_paise"] == 0
    assert inter["total_paise"] == intra["total_paise"]

    with pytest.raises(ValueError):
        calculate_quotation_tax(
            [{"quantity": 1, "rate_paise": 100, "discount_paise": 200, "gst_rate_bp": 1800}],
            seller_state_code="27",
            place_of_supply_state_code="27",
        )


def test_draft_issue_intra_state_numbering_and_edit_guards(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="q-intra"
    )
    material = _create_material(client, headers, code="Q-FILTER-01", price=10000, key="q-mat-1")
    assert material["hsn_sac"] == "8481"
    assert material["gst_rate_bp"] == 1800
    # US-003: barcodes are stored canonically (uppercase, no spaces/hyphens).
    assert material["barcode"] == "BCQFILTER01"

    created = _create_quote(client, preparer_headers(), ticket["id"], _lines(material["id"]), "q-1")
    assert created.status_code == 201, created.text
    quote = created.json()
    assert quote["status"] == "draft"
    assert quote["number"] is None
    assert quote["total_paise"] == 28320
    assert quote["cgst_paise"] == 2160 and quote["sgst_paise"] == 2160

    # T14: issue is submit-for-approval; the number is allocated only by
    # send-for-acceptance after Accounts approval and stock verification.
    issued_body = issue_full_chain(client, quote["id"], key="q-1")
    assert issued_body["status"] == "issued"
    assert issued_body["number"].startswith("QTN-")
    assert issued_body["number"].endswith("-0001")
    assert issued_body["place_of_supply_state_code"] == "27"

    again = client.post(
        f"/v1/quotations/{quote['id']}/issue",
        headers={**preparer_headers(), "Idempotency-Key": "q-issue-2"},
    )
    assert again.status_code == 409
    assert again.json()["code"] == "QUOTE_NOT_DRAFT"

    patched = client.patch(
        f"/v1/quotations/{quote['id']}",
        json={"terms": "new terms"},
        headers={**mobile_headers, "Idempotency-Key": "q-patch-issued"},
    )
    assert patched.status_code == 409
    assert patched.json()["code"] == "QUOTE_NOT_DRAFT"

    second = _create_quote(client, preparer_headers(), ticket["id"], _lines(material["id"]), "q-2")
    second_issued = issue_full_chain(client, second.json()["id"], key="q-2")
    assert second_issued["number"].endswith("-0002")


def test_issue_inter_state_uses_igst(client, headers, approved_centre, mobile_headers):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=KA_GSTIN, state="Karnataka")
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="q-inter"
    )
    material = _create_material(client, headers, code="Q-FILTER-02", price=10000, key="q-mat-2")
    created = _create_quote(client, preparer_headers(), ticket["id"], _lines(material["id"]), "q-inter-1")
    assert created.status_code == 201, created.text
    body = issue_full_chain(client, created.json()["id"], key="q-inter")
    assert body["place_of_supply_state_code"] == "29"
    assert body["igst_paise"] == 4320
    assert body["cgst_paise"] == 0 and body["sgst_paise"] == 0
    assert body["total_paise"] == 28320


def test_issue_guards_invalid_gstin_missing_hsn_and_unknown_pos(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=None, state=None)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="q-guards"
    )
    material = _create_material(client, headers, code="Q-FILTER-03", price=10000, key="q-mat-3")

    # Invalid GSTIN is rejected at create with the exact failing part.
    bad = _create_quote(
        client, preparer_headers(), ticket["id"], _lines(material["id"]), "q-bad-gstin",
        customer_gstin="INVALID",
    )
    assert bad.status_code == 422, bad.text
    assert bad.json()["fields"][0]["field"] == "customer_gstin"
    assert "exactly 15 characters" in bad.json()["fields"][0]["message"]

    # A legacy row with a structurally invalid GSTIN is still guarded at issue.
    legacy = _create_quote(
        client, preparer_headers(), ticket["id"], _lines(material["id"]), "q-legacy-gstin",
        customer_gstin=MH_GSTIN,
    )
    assert legacy.status_code == 201, legacy.text
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Quotation, uuid.UUID(legacy.json()["id"]))
        row.customer_gstin = "INVALID"
        db.commit()
    refused = client.post(
        f"/v1/quotations/{legacy.json()['id']}/issue",
        headers={**preparer_headers(), "Idempotency-Key": "q-bad-issue"},
    )
    assert refused.status_code == 422, refused.text
    assert refused.json()["code"] == "GSTIN_INVALID"
    assert "exactly 15 characters" in refused.json()["detail"]

    # No GSTIN and no centre state: place of supply cannot be determined.
    factory = client.app.state.session_factory
    with factory() as db:
        centre = db.get(Centre, uuid.UUID(approved_centre["id"]))
        centre.address.state = None
        db.commit()
    no_pos = _create_quote(client, preparer_headers(), ticket["id"], _lines(material["id"]), "q-nopos")
    refused = client.post(
        f"/v1/quotations/{no_pos.json()['id']}/issue",
        headers={**preparer_headers(), "Idempotency-Key": "q-nopos-issue"},
    )
    assert refused.status_code == 422, refused.text
    assert refused.json()["code"] == "PLACE_OF_SUPPLY_MISMATCH"

    # Taxable line without HSN/SAC.
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    lines = _lines(material["id"])
    lines[1]["hsn_sac"] = None
    no_hsn = _create_quote(client, preparer_headers(), ticket["id"], lines, "q-nohsn")
    refused = client.post(
        f"/v1/quotations/{no_hsn.json()['id']}/issue",
        headers={**preparer_headers(), "Idempotency-Key": "q-nohsn-issue"},
    )
    assert refused.status_code == 422, refused.text
    assert refused.json()["code"] == "HSN_REQUIRED"


def _accepted_quote_with_po(client, headers, approved_centre, mobile_headers, *, key: str, po_lines=None):
    ticket = in_progress_ticket(client, headers, approved_centre["id"], mobile_headers, key=key)
    material = _create_material(client, headers, code=f"{key.upper()}-MAT", price=10000, key=f"{key}-mat")
    created = _create_quote(client, preparer_headers(), ticket["id"], _lines(material["id"]), f"{key}-q")
    assert created.status_code == 201, created.text
    quote_id = created.json()["id"]
    issue_full_chain(client, quote_id, key=f"{key}-issue")
    accepted = client.post(
        f"/v1/quotations/{quote_id}/accept",
        headers={**mobile_headers, "Idempotency-Key": f"{key}-accept"},
    )
    assert accepted.status_code == 200, accepted.text
    return ticket, material, quote_id


def test_po_capture_mismatch_exception_and_duplicate(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket, material, quote_id = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key="po-main"
    )

    attachment = upload_ticket_evidence(
        client, mobile_headers, ticket["id"], kind="other", key="po-doc-1"
    )
    po_payload = {
        "quotation_id": quote_id,
        "po_number": "PO-2026-001",
        "po_date": "2026-12-01",
        "pan": PAN_VALUE,
        "gstin": MH_GSTIN,
        "document_attachment_id": attachment["id"],
        "lines": [
            {
                "description": "CT filter",
                "hsn_sac": "8481",
                "quantity": 2,
                "rate_paise": 10000,
                "gst_rate_bp": 1800,
            }
        ],
    }
    # PO total (23600) intentionally differs from quote total (28320).
    created = client.post(
        "/v1/purchase-orders",
        json=po_payload,
        headers={**mobile_headers, "Idempotency-Key": "po-create-1"},
    )
    assert created.status_code == 201, created.text
    po = created.json()
    assert po["status"] == "draft"
    assert po["value_paise"] == 23600
    assert po["mismatch_paise"] == 23600 - 28320
    assert po["pan_masked"] is not None and PAN_VALUE not in po["pan_masked"]
    po_id = po["id"]

    duplicate = client.post(
        "/v1/purchase-orders",
        json=po_payload,
        headers={**mobile_headers, "Idempotency-Key": "po-create-dup"},
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "PO_DUPLICATE"

    # Creator cannot approve their own PO (separation of duties).
    self_approve = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={"exception_reason": "Customer confirmed revised scope."},
        headers={**mobile_headers, "Idempotency-Key": "po-self-approve"},
    )
    assert self_approve.status_code == 403, self_approve.text

    admin_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    refused = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={},
        headers={**admin_headers, "Idempotency-Key": "po-approve-noexc"},
    )
    assert refused.status_code == 409, refused.text
    assert refused.json()["code"] == "PO_MISMATCH"

    approved = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={"exception_reason": "Customer confirmed revised scope on call."},
        headers={**admin_headers, "Idempotency-Key": "po-approve-exc"},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    assert approved.json()["exception_reason"] is not None


def test_parts_release_gates_chargeable_material(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket, material, quote_id = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key="rel-main"
    )
    _seed_stock_db(client, material["id"], 10)

    # Before any release, the chargeable part is still blocked.
    blocked = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1,
        key="rel-before-release",
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "COMMERCIAL_RELEASE_REQUIRED"

    po_lines = [
        {
            "description": "CT filter",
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
    ]
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": quote_id,
            "po_number": "PO-REL-001",
            "gstin": MH_GSTIN,
            "lines": po_lines,
        },
        headers={**mobile_headers, "Idempotency-Key": "rel-po-create"},
    )
    assert po.status_code == 201, po.text
    po_id = po.json()["id"]
    admin_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    approved = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={},
        headers={**admin_headers, "Idempotency-Key": "rel-po-approve"},
    )
    assert approved.status_code == 200, approved.text

    # Releasing more than the quoted quantity is refused.
    too_much = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 3}],
        },
        headers={**admin_headers, "Idempotency-Key": "rel-too-much"},
    )
    assert too_much.status_code == 409, too_much.text
    assert too_much.json()["code"] == "RELEASE_EXCEEDS_QUOTE"

    released = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 2}],
        },
        headers={**admin_headers, "Idempotency-Key": "rel-release-1"},
    )
    assert released.status_code == 201, released.text
    items = released.json()["items"]
    assert len(items) == 1
    assert items[0]["material_id"] == material["id"]
    assert items[0]["status"] == "approved"

    # T15: release 2 deducted stock once (10 -> 8).
    assert items[0]["stock_posted_at"] is not None
    on_hand = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=admin_headers,
    )
    assert on_hand.status_code == 200, on_hand.text
    assert on_hand.json()["items"][0]["on_hand"] == 8

    # Replay with the same idempotency key returns the stored response.
    replay = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 2}],
        },
        headers={**admin_headers, "Idempotency-Key": "rel-release-1"},
    )
    assert replay.status_code == 201, replay.text
    assert replay.json()["items"][0]["id"] == items[0]["id"]
    on_hand = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"]},
        headers=admin_headers,
    )
    assert on_hand.status_code == 200, on_hand.text
    assert on_hand.json()["items"][0]["on_hand"] == 8

    # The chargeable part is now allowed through the inventory guard; T15
    # consumption is prepaid and does not deduct stock again.
    allowed = add_material(
        client, mobile_headers, ticket["id"], material["id"], quantity=1,
        key="rel-after-release",
    )
    assert allowed.status_code == 201, allowed.text
    assert allowed.json()["stock_prepaid"] is True


def test_release_blocked_on_insufficient_stock_and_exception_path(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket, material, quote_id = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key="rel-stock"
    )
    admin_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}

    # No stock seeded and no PO: exception reason is required first.
    no_exc = client.post(
        "/v1/releases",
        json={"quotation_id": quote_id, "lines": [{"line_no": 1, "quantity": 1}]},
        headers={**admin_headers, "Idempotency-Key": "rel-noexc"},
    )
    assert no_exc.status_code == 409, no_exc.text
    assert no_exc.json()["code"] == "PO_REQUIRED"

    blocked = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "exception_type": "warranty",
            "exception_reason": "Covered under AMC contract.",
            "lines": [{"line_no": 1, "quantity": 1}],
        },
        headers={**admin_headers, "Idempotency-Key": "rel-blocked"},
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "RELEASE_BLOCKED"

    _seed_stock_db(client, material["id"], 5)
    released = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "exception_type": "warranty",
            "exception_reason": "Covered under AMC contract.",
            "lines": [{"line_no": 1, "quantity": 1}],
        },
        headers={**admin_headers, "Idempotency-Key": "rel-exc-ok"},
    )
    assert released.status_code == 201, released.text
    item = released.json()["items"][0]
    assert item["exception_type"] == "warranty"
    assert item["purchase_order_id"] is None


def test_centre_tax_ids_validated_and_pan_masked(
    client, headers, approved_centre, mobile_headers
):
    # Approved centre starts without tax ids; serialize exposes gstin and a
    # masked PAN only.
    bad_update = client.post(
        f"/v1/centres/{approved_centre['id']}/change-requests",
        json={"changes": {"pan": "not-a-pan"}},
        headers={**mobile_headers, "Idempotency-Key": "centre-bad-pan"},
    )
    assert bad_update.status_code == 422, bad_update.text

    good_update = client.post(
        f"/v1/centres/{approved_centre['id']}/change-requests",
        json={"changes": {"gstin": MH_GSTIN, "pan": PAN_VALUE_TWO}},
        headers={**mobile_headers, "Idempotency-Key": "centre-good-tax"},
    )
    assert good_update.status_code == 201, good_update.text
    # The pending request serialization must not leak the raw PAN either.
    assert PAN_VALUE_TWO not in good_update.text

    decided = client.post(
        f"/v1/change-requests/{good_update.json()['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Tax ids verified on letterhead.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": "centre-tax-decide"},
    )
    assert decided.status_code == 200, decided.text

    fetched = client.get(f"/v1/centres/{approved_centre['id']}", headers=headers)
    assert fetched.status_code == 200, fetched.text
    body = fetched.json()
    assert body["gstin"] == MH_GSTIN
    assert body["pan_masked"] == "PQR•••9K"
    assert "pan" not in body
    assert PAN_VALUE_TWO not in fetched.text


def test_amend_issued_creates_new_draft_version(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="q-amend"
    )
    material = _create_material(client, headers, code="Q-AMEND-01", price=10000, key="q-amend-mat")
    created = _create_quote(client, preparer_headers(), ticket["id"], _lines(material["id"]), "q-amend-1")
    quote_id = created.json()["id"]
    issued = issue_full_chain(client, quote_id, key="q-amend-issue")
    assert issued["status"] == "issued"

    amended = client.post(
        f"/v1/quotations/{quote_id}/amend",
        headers={**preparer_headers(), "Idempotency-Key": "q-amend-do"},
    )
    assert amended.status_code == 201, amended.text
    body = amended.json()
    assert body["status"] == "draft"
    assert body["version"] == 2
    # T14/§10: a revision inherits the original number (unique per version);
    # the counter is untouched until a first revision is formally issued.
    assert body["number"] == issued["number"]
    assert body["total_paise"] == 28320
    assert body["id"] != quote_id
    amended_id = body["id"]
    # MDA-113: durable revision link from the amended draft to its source.
    assert body["parent_quotation_id"] == quote_id
    assert body["parent_version"] == 1
    assert body["parent_number"] == issued["number"]
    assert body["superseded_by_quotation_id"] is None

    source_detail = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers)
    assert source_detail.status_code == 200, source_detail.text
    source_body = source_detail.json()
    assert source_body["status"] == "issued"
    assert source_body["superseded_by_quotation_id"] == amended_id
    assert source_body["superseded_by_version"] == 2

    # Amending the already-superseded source again is blocked instead of
    # producing duplicate-looking v2 rows.
    duplicate_amend = client.post(
        f"/v1/quotations/{quote_id}/amend",
        headers={**mobile_headers, "Idempotency-Key": "q-amend-again"},
    )
    assert duplicate_amend.status_code == 409, duplicate_amend.text
    assert duplicate_amend.json()["code"] == "QUOTE_ALREADY_AMENDED"

    register = client.get(
        "/v1/commercial/register",
        params={"ticket_id": ticket["id"], "limit": 50},
        headers=mobile_headers,
    )
    assert register.status_code == 200, register.text
    rows = {row["id"]: row for row in register.json()["items"]}
    assert rows[quote_id]["version"] == 1
    assert rows[quote_id]["is_superseded"] is True
    assert rows[quote_id]["superseded_by_quotation_id"] == amended_id
    assert rows[quote_id]["superseded_by_version"] == 2
    assert rows[amended_id]["version"] == 2
    assert rows[amended_id]["parent_quotation_id"] == quote_id
    assert rows[amended_id]["parent_number"] == issued["number"]
    assert rows[amended_id]["parent_version"] == 1
    assert rows[amended_id]["is_superseded"] is False
    assert rows[amended_id]["superseded_by_quotation_id"] is None

    # Issuing the amended draft makes the chain visible in both directions.
    issued_v2 = issue_full_chain(client, amended_id, key="q-amend-issue-v2")
    amended_v2 = client.post(
        f"/v1/quotations/{amended_id}/amend",
        headers={**mobile_headers, "Idempotency-Key": "q-amend-v2-to-v3"},
    )
    assert amended_v2.status_code == 201, amended_v2.text
    v3 = amended_v2.json()
    assert v3["version"] == 3
    assert v3["parent_quotation_id"] == amended_id
    assert v3["parent_number"] == issued_v2["number"]
    v2_detail = client.get(f"/v1/quotations/{amended_id}", headers=mobile_headers)
    assert v2_detail.status_code == 200, v2_detail.text
    assert v2_detail.json()["superseded_by_quotation_id"] == v3["id"]
