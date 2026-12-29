"""G12 commercial workspace: register search, KPI summary and quotation releases."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from tests.conftest import ADMIN_PHONE, DASHBOARD_PASSWORD
from tests.step5_support import in_progress_ticket
from tests.t14_lifecycle_support import issue_full_chain, preparer_headers
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _configure_seller,
    _create_material,
    _create_quote,
    _lines,
    _seed_stock_db,
    _set_centre_tax,
)


def test_register_q_searches_number_centre_ticket_and_po(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(
        client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="g12-search"
    )
    material = _create_material(
        client, headers, code="G12-SEARCH-MAT", price=10000, key="g12-search-mat"
    )
    created = _create_quote(
        client, preparer_headers(), ticket["id"], _lines(material["id"]), "g12-search-q"
    )
    assert created.status_code == 201, created.text
    quote_id = created.json()["id"]
    # T14: formal issuance allocates the number and PDF via the full chain.
    issued = issue_full_chain(client, quote_id, key="g12-search")
    assert issued["status"] == "issued"
    quote_number = issued["number"]
    accepted = client.post(
        f"/v1/quotations/{quote_id}/accept",
        headers={**mobile_headers, "Idempotency-Key": "g12-search-accept"},
    )
    assert accepted.status_code == 200, accepted.text
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": quote_id,
            "po_number": "PO-G12-SEARCH",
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
        headers={**mobile_headers, "Idempotency-Key": "g12-search-po"},
    )
    assert po.status_code == 201, po.text

    for term in (
        quote_number,
        approved_centre["centre_name"],
        ticket["code"],
        "PO-G12-SEARCH",
    ):
        found = client.get(
            "/v1/commercial/register", params={"q": term}, headers=mobile_headers
        )
        assert found.status_code == 200, found.text
        assert [item["id"] for item in found.json()["items"]] == [quote_id], term

    missing = client.get(
        "/v1/commercial/register", params={"q": "no-such-quote"}, headers=mobile_headers
    )
    assert missing.status_code == 200
    assert missing.json()["items"] == []


def _accepted_quote_with_valid_until(
    client, headers, approved_centre, mobile_headers, *, key: str, days: int
) -> tuple[dict, dict, str, str]:
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=key
    )
    material = _create_material(
        client, headers, code=f"{key.upper()}-MAT", price=10000, key=f"{key}-mat"
    )
    valid_until = (datetime.now(timezone.utc).date() + timedelta(days=days)).isoformat()
    created = _create_quote(
        client,
        preparer_headers(),
        ticket["id"],
        _lines(material["id"]),
        f"{key}-q",
        valid_until=valid_until,
        customer_gstin=MH_GSTIN,
    )
    assert created.status_code == 201, created.text
    quote_id = created.json()["id"]
    issued = issue_full_chain(client, quote_id, key=key)
    assert issued["status"] == "issued"
    accepted = client.post(
        f"/v1/quotations/{quote_id}/accept",
        headers={**mobile_headers, "Idempotency-Key": f"{key}-accept"},
    )
    assert accepted.status_code == 200, accepted.text
    return ticket, material, quote_id, accepted.json()["total_paise"]


def test_register_summary_kpis_are_scoped_and_reflect_po_mismatch(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(
        client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra"
    )
    ticket, material, quote_id, quote_total = _accepted_quote_with_valid_until(
        client, headers, approved_centre, mobile_headers, key="g12-sum", days=3
    )
    po = client.post(
        "/v1/purchase-orders",
        json={
            "quotation_id": quote_id,
            "po_number": "PO-G12-SUM",
            "gstin": MH_GSTIN,
            "lines": [
                {
                    "description": "CT filter",
                    "hsn_sac": "8481",
                    "quantity": 1,
                    "rate_paise": 10000,
                    "gst_rate_bp": 1800,
                }
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": "g12-sum-po"},
    )
    assert po.status_code == 201, po.text
    po_id = po.json()["id"]
    po_value = po.json()["value_paise"]
    assert po_value != quote_total
    admin_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    approved = client.post(
        f"/v1/purchase-orders/{po_id}/approve",
        json={"exception_reason": "Customer revised scope on call."},
        headers={**admin_headers, "Idempotency-Key": "g12-sum-approve"},
    )
    assert approved.status_code == 200, approved.text

    # CQW/Q04 (Rule A): KPI values are masked for field callers; the scoping
    # and mismatch arithmetic are asserted through a money-read role.
    summary = client.get(
        "/v1/commercial/register/summary",
        params={"centre_id": approved_centre["id"]},
        headers=preparer_headers(),
    )
    assert summary.status_code == 200, summary.text
    body = summary.json()
    assert body["quotation_count"] == 1
    assert body["accepted_count"] == 1
    assert body["accepted_value_paise"] == quote_total
    assert body["po_approved_count"] == 1
    assert body["po_approved_value_paise"] == po_value
    assert body["accepted_with_po_count"] == 1
    assert body["converted_bp"] == 10000
    assert body["mismatch_count"] == 1
    assert body["mismatch_total_paise"] == abs(po_value - quote_total)
    assert body["expiring_7d_count"] == 1
    assert body["as_of_date"] == datetime.now(timezone.utc).date().isoformat()

    # Quotation status filter narrows the KPI scope consistently.
    draft_summary = client.get(
        "/v1/commercial/register/summary",
        params={"centre_id": approved_centre["id"], "status": "draft"},
        headers=preparer_headers(),
    )
    assert draft_summary.status_code == 200, draft_summary.text
    assert draft_summary.json()["quotation_count"] == 0
    assert draft_summary.json()["converted_bp"] is None
    assert draft_summary.json()["accepted_value_paise"] == 0

    # Another user outside the ticket scope sees no KPIs.
    other_phone = "+919700000788"
    register_user(phone=other_phone, name="Other Viewer", key="g12-sum-other")
    from app.services import auth as auth_service
    from sqlalchemy import select

    from app.db.models import User

    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == other_phone))
        auth_service.set_password(db, user, DASHBOARD_PASSWORD)
    login = client.post(
        "/v1/auth/login", json={"phone": other_phone, "password": DASHBOARD_PASSWORD}
    )
    assert login.status_code == 200, login.text
    other_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    other_summary = client.get(
        "/v1/commercial/register/summary", headers=other_headers
    )
    assert other_summary.status_code == 200, other_summary.text
    assert other_summary.json()["quotation_count"] == 0
    assert other_summary.json()["converted_bp"] is None

    # Releases are listed for the quotation detail route.
    _seed_stock_db(client, material["id"], 10)
    released = client.post(
        "/v1/releases",
        json={
            "quotation_id": quote_id,
            "purchase_order_id": po_id,
            "lines": [{"line_no": 1, "quantity": 1}],
        },
        headers={**admin_headers, "Idempotency-Key": "g12-sum-release"},
    )
    assert released.status_code == 201, released.text
    releases = client.get(
        f"/v1/quotations/{quote_id}/releases", headers=mobile_headers
    )
    assert releases.status_code == 200, releases.text
    items = releases.json()["items"]
    assert len(items) == 1
    assert items[0]["quotation_id"] == quote_id
    assert items[0]["material_id"] == material["id"]
    assert float(items[0]["quantity"]) == 1
    assert items[0]["status"] == "approved"
    assert ticket["id"]
