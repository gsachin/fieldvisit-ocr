"""MOD-07 Phase 0: finance handoff export, outbox report, external_refs.

Evidence for docs/sdlc/28 Phase 0 acceptance: read-only COM facts with
stable Anita ids (no invoice/payment fields — ADR-014), role-gated,
JSON + CSV renderings, outbox visibility, and the empty-but-owned
external_refs mapping table.
"""
from __future__ import annotations

import csv
import io
import uuid
from datetime import date, timedelta

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.db.models import AuditLog, CommercialOutboxEvent, ExternalRef, User
from tests.conftest import ADMIN_PHONE
from tests.step5_support import in_progress_ticket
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
from tests.test_commercial_slice_c import _user_headers

MANAGER_PHONE = "+919700000777"


def _admin_headers(headers):
    return {**headers, "X-Actor-Phone": ADMIN_PHONE}


def _finance_ready(client, headers, approved_centre, mobile_headers, *, key: str):
    """Accepted quotation + approved PO (exact value match) + one release."""
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket, material, quote_id = _accepted_quote_with_po(
        client, headers, approved_centre, mobile_headers, key=key
    )
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": quote_id,
            "po_number": f"PO-{key.upper()}-1",
            "po_date": "2026-12-01",
            "gstin": MH_GSTIN,
            "lines": [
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
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": f"{key}-po"},
    )
    assert po.status_code == 201, po.text
    assert po.json()["value_paise"] == 28320
    po_id = po.json()["id"]

    approved = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={},
        headers={**_admin_headers(headers), "Idempotency-Key": f"{key}-po-approve"},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    assert approved.json()["mismatch_paise"] == 0

    _seed_stock_db(client, material["id"], 10)
    released = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 1}],
        },
        headers={**_admin_headers(headers), "Idempotency-Key": f"{key}-release"},
    )
    assert released.status_code == 201, released.text

    quote = client.get(f"/v1/quotations/{quote_id}", headers=mobile_headers).json()
    return {
        "ticket": ticket,
        "material": material,
        "quote": quote,
        "quote_id": quote_id,
        "po_id": po_id,
        "po_number": f"PO-{key.upper()}-1",
    }


def test_finance_export_json_rows_and_audit(
    client, headers, approved_centre, mobile_headers
):
    refs = _finance_ready(
        client, headers, approved_centre, mobile_headers, key="fin-main"
    )
    # A draft quotation in the same window must not leak into the handoff.
    draft_ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="fin-draft"
    )
    from tests.t14_lifecycle_support import preparer_headers

    draft = _create_quote(
        client,
        preparer_headers(),
        draft_ticket["id"],
        _lines(refs["material"]["id"]),
        "fin-draft-q",
    )
    assert draft.json()["status"] == "draft"

    response = client.get(
        "/v1/commercial/finance-export", headers=_admin_headers(headers)
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["counts"] == {"quotations": 1, "purchase_orders": 1, "parts_releases": 1}

    quote_row = body["quotations"][0]
    assert quote_row["quotation_id"] == refs["quote_id"]
    assert quote_row["number"] == refs["quote"]["number"]
    assert quote_row["number"].startswith("QTN-")
    assert quote_row["status"] == "accepted"
    assert quote_row["centre_gstin"] == MH_GSTIN
    assert quote_row["place_of_supply_state_code"] == "27"
    assert quote_row["taxable_paise"] == 24000
    assert quote_row["cgst_paise"] == 2160
    assert quote_row["sgst_paise"] == 2160
    assert quote_row["igst_paise"] == 0
    assert quote_row["tax_paise"] == 4320
    assert quote_row["total_paise"] == 28320
    assert quote_row["centre_name"] is not None

    po_row = body["purchase_orders"][0]
    assert po_row["po_id"] == refs["po_id"]
    assert po_row["po_number"] == refs["po_number"]
    assert po_row["quotation_id"] == refs["quote_id"]
    assert po_row["quotation_number"] == refs["quote"]["number"]
    assert po_row["value_paise"] == 28320
    assert po_row["mismatch_paise"] == 0
    assert po_row["gstin"] == MH_GSTIN

    release_row = body["parts_releases"][0]
    assert release_row["quotation_id"] == refs["quote_id"]
    assert release_row["purchase_order_id"] == refs["po_id"]
    assert release_row["po_number"] == refs["po_number"]
    assert release_row["material_id"] == refs["material"]["id"]
    assert release_row["material_code"] == refs["material"]["code"]
    assert float(release_row["quantity"]) == 1
    assert release_row["status"] == "approved"

    # ADR-014 line: no invoice/payment concepts in the handoff at all.
    lowered = response.text.lower()
    assert "invoice" not in lowered
    assert "payment" not in lowered

    factory = client.app.state.session_factory
    with factory() as db:
        audit_row = db.scalar(
            select(AuditLog).where(AuditLog.action == "finance_exported")
        )
        assert audit_row is not None
        assert audit_row.entity == "commercial_finance_export"
        assert audit_row.after["format"] == "json"
        assert audit_row.after["counts"]["quotations"] == 1
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert audit_row.actor_user_id == admin.id


def test_finance_export_csv(client, headers, approved_centre, mobile_headers):
    refs = _finance_ready(
        client, headers, approved_centre, mobile_headers, key="fin-csv"
    )
    response = client.get(
        "/v1/commercial/finance-export?format=csv",
        headers=_admin_headers(headers),
    )
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    assert "finance-export-" in response.headers["content-disposition"]

    rows = list(csv.DictReader(io.StringIO(response.text)))
    assert [row["record_type"] for row in rows] == [
        "quotation",
        "purchase_order",
        "parts_release",
    ]
    quotation = rows[0]
    assert quotation["anita_id"] == refs["quote_id"]
    assert quotation["number"] == refs["quote"]["number"]
    assert quotation["centre_gstin"] == MH_GSTIN
    assert quotation["place_of_supply_state_code"] == "27"
    assert quotation["taxable_paise"] == "24000"
    assert quotation["tax_paise"] == "4320"
    assert quotation["total_paise"] == "28320"
    assert quotation["event_at"].startswith("20")

    po_row = rows[1]
    assert po_row["anita_id"] == refs["po_id"]
    assert po_row["number"] == refs["po_number"]
    assert po_row["value_paise"] == "28320"
    assert po_row["quotation_number"] == refs["quote"]["number"]

    release = rows[2]
    assert release["material_code"] == refs["material"]["code"]
    assert release["po_number"] == refs["po_number"]


def test_finance_export_window_and_validation(
    client, headers, approved_centre, mobile_headers
):
    _finance_ready(client, headers, approved_centre, mobile_headers, key="fin-win")
    admin = _admin_headers(headers)
    today = date.today()
    yesterday = today - timedelta(days=1)

    empty = client.get(
        "/v1/commercial/finance-export?from=2000-01-01&to=2000-01-31",
        headers=admin,
    )
    assert empty.status_code == 200, empty.text
    assert empty.json()["counts"] == {
        "quotations": 0,
        "purchase_orders": 0,
        "parts_releases": 0,
    }
    assert empty.json()["from_date"] == "2000-01-01"
    assert empty.json()["to_date"] == "2000-01-31"

    same_day = client.get(
        f"/v1/commercial/finance-export?from={yesterday}&to={today}",
        headers=admin,
    )
    assert same_day.json()["counts"]["quotations"] == 1

    inverted = client.get(
        f"/v1/commercial/finance-export?from={today}&to={yesterday}",
        headers=admin,
    )
    assert inverted.status_code == 422, inverted.text
    assert inverted.json()["fields"][0]["field"] == "from"

    bad_format = client.get(
        "/v1/commercial/finance-export?format=xml", headers=admin
    )
    assert bad_format.status_code == 422, bad_format.text
    assert bad_format.json()["fields"][0]["field"] == "format"


def test_finance_export_role_gate(
    client, headers, approved_centre, mobile_headers, register_user
):
    _finance_ready(client, headers, approved_centre, mobile_headers, key="fin-gate")

    as_engineer = client.get("/v1/commercial/finance-export", headers=mobile_headers)
    assert as_engineer.status_code == 403, as_engineer.text

    _, manager_headers = _user_headers(
        client,
        register_user,
        MANAGER_PHONE,
        "Finance Manager",
        "fin-mgr",
        ["reporting_manager"],
    )
    as_manager = client.get("/v1/commercial/finance-export", headers=manager_headers)
    assert as_manager.status_code == 200, as_manager.text
    assert as_manager.json()["counts"]["quotations"] == 1

    # Pure workload caller (no end-user actor): service automation path.
    as_service = client.get("/v1/commercial/finance-export", headers=headers)
    assert as_service.status_code == 200, as_service.text


def test_commercial_outbox_report_api(
    client, headers, approved_centre, mobile_headers
):
    _finance_ready(client, headers, approved_centre, mobile_headers, key="fin-outbox")

    forbidden = client.get("/v1/commercial/outbox-report", headers=mobile_headers)
    assert forbidden.status_code == 403, forbidden.text

    response = client.get(
        "/v1/commercial/outbox-report", headers=_admin_headers(headers)
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["events_enabled"] is False
    assert body["pending_total"] >= 1
    assert body["published_total"] == 0
    assert body["oldest_pending_at"] is not None
    assert body["oldest_pending_age_seconds"] >= 0
    by_type = {entry["event_type"]: entry for entry in body["types"]}
    assert by_type["quotation.issued"]["pending"] >= 1
    assert by_type["quotation.issued"]["oldest_pending_at"] is not None


def test_external_refs_constraints(client):
    factory = client.app.state.session_factory
    entity_id = uuid.uuid4()
    other_entity_id = uuid.uuid4()
    with factory() as db:
        db.add(
            ExternalRef(
                owner_service="COM",
                entity_type="quotation",
                entity_id=entity_id,
                provider="erpnext",
                external_id=None,
                external_status="requested",
            )
        )
        db.commit()

    # One mapping per (owner, entity, provider).
    with factory() as db:
        db.add(
            ExternalRef(
                owner_service="COM",
                entity_type="quotation",
                entity_id=entity_id,
                provider="erpnext",
                external_id=f"INV-{uuid.uuid4().hex[:8]}",
            )
        )
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

    # One external id per provider.
    with factory() as db:
        db.add(
            ExternalRef(
                owner_service="COM",
                entity_type="quotation",
                entity_id=other_entity_id,
                provider="erpnext",
                external_id="INV-1",
            )
        )
        db.commit()
    with factory() as db:
        db.add(
            ExternalRef(
                owner_service="COM",
                entity_type="quotation",
                entity_id=uuid.uuid4(),
                provider="erpnext",
                external_id="INV-1",
            )
        )
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

    # Pending requests (external_id NULL) for other entities/providers coexist.
    with factory() as db:
        db.add(
            ExternalRef(
                owner_service="COM",
                entity_type="quotation",
                entity_id=other_entity_id,
                provider="tally",
                external_id=None,
                external_status="requested",
            )
        )
        db.commit()


def test_outbox_report_counts_published_rows(client, headers, approved_centre, mobile_headers):
    _finance_ready(client, headers, approved_centre, mobile_headers, key="fin-pub")
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.scalar(
            select(CommercialOutboxEvent).where(
                CommercialOutboxEvent.event_type == "quotation.issued"
            )
        )
        assert row is not None
        row.status = "published"
        db.commit()

    response = client.get(
        "/v1/commercial/outbox-report", headers=_admin_headers(headers)
    )
    body = response.json()
    assert body["published_total"] >= 1
    by_type = {entry["event_type"]: entry for entry in body["types"]}
    assert by_type["quotation.issued"]["published"] >= 1
