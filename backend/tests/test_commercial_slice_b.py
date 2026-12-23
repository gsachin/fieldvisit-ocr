"""MOD-04 Slice B: quotation PDF, delivery log, register (US-006/US-007)."""
from __future__ import annotations

import pytest

from app.finance.amount_words import amount_in_words_paise
from app.services import auth as auth_service
from tests.conftest import ADMIN_PHONE, DASHBOARD_PASSWORD
from tests.step5_support import in_progress_ticket
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _configure_seller,
    _create_material,
    _create_quote,
    _lines,
    _set_centre_tax,
)

OTHER_PHONE = "+919700000777"


def _other_user_headers(client, register_user, key: str):
    register_user(phone=OTHER_PHONE, name="Other Visitor", key=key)
    factory = client.app.state.session_factory
    with factory() as db:
        from sqlalchemy import select

        from app.db.models import User

        user = db.scalar(select(User).where(User.phone == OTHER_PHONE))
        auth_service.set_password(db, user, DASHBOARD_PASSWORD)
    login = client.post(
        "/v1/auth/login", json={"phone": OTHER_PHONE, "password": DASHBOARD_PASSWORD}
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _issued_quote(client, headers, approved_centre, mobile_headers, *, key: str):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=key
    )
    material = _create_material(
        client, headers, code=f"{key.upper()}-PDFMAT", price=10000, key=f"{key}-pdfmat"
    )
    created = _create_quote(
        client, mobile_headers, ticket["id"], _lines(material["id"]), f"{key}-q"
    )
    assert created.status_code == 201, created.text
    quote_id = created.json()["id"]
    issued = client.post(
        f"/v1/quotations/{quote_id}/issue",
        headers={**mobile_headers, "Idempotency-Key": f"{key}-issue"},
    )
    assert issued.status_code == 200, issued.text
    return ticket, material, quote_id, issued.json()


def test_amount_words_indian_system():
    assert amount_in_words_paise(0) == "Rupees Zero Only"
    assert amount_in_words_paise(100) == "Rupees One Only"
    assert (
        amount_in_words_paise(28320)
        == "Rupees Two Hundred Eighty-Three and Paise Twenty Only"
    )
    assert amount_in_words_paise(10_000_000) == "Rupees One Lakh Only"
    assert (
        amount_in_words_paise(123_456_789)
        == "Rupees Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven and Paise Eighty-Nine Only"
    )
    with pytest.raises(ValueError):
        amount_in_words_paise(-1)


def test_issue_generates_pdf_and_download_streams(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket, material, quote_id, issued = _issued_quote(
        client, headers, approved_centre, mobile_headers, key="pdf-main"
    )
    assert issued["pdf_status"] == "ready"
    assert issued["pdf_template_version"].startswith("quotation-v1")

    download = client.get(
        f"/v1/quotations/{quote_id}/pdf", headers=mobile_headers, follow_redirects=False
    )
    assert download.status_code == 200, download.text
    assert download.headers["content-type"].startswith("application/pdf")
    assert download.content.startswith(b"%PDF")
    assert len(download.content) > 1000

    other_headers = _other_user_headers(client, register_user, "pdf-other-user")
    forbidden = client.get(f"/v1/quotations/{quote_id}/pdf", headers=other_headers)
    assert forbidden.status_code == 403, forbidden.text


def test_pdf_failure_at_issue_leaves_pending_and_regenerate_recovers(
    client, headers, approved_centre, mobile_headers, monkeypatch
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="pdf-fail"
    )
    material = _create_material(
        client, headers, code="PDF-FAIL-MAT", price=10000, key="pdf-fail-mat"
    )
    created = _create_quote(
        client, mobile_headers, ticket["id"], _lines(material["id"]), "pdf-fail-q"
    )
    quote_id = created.json()["id"]

    def _boom(data):
        raise RuntimeError("renderer down")

    monkeypatch.setattr("app.services.commercial.render_quotation_pdf", _boom)
    issued = client.post(
        f"/v1/quotations/{quote_id}/issue",
        headers={**mobile_headers, "Idempotency-Key": "pdf-fail-issue"},
    )
    assert issued.status_code == 200, issued.text
    assert issued.json()["status"] == "issued"
    assert issued.json()["pdf_status"] == "pending"

    download = client.get(f"/v1/quotations/{quote_id}/pdf", headers=mobile_headers)
    assert download.status_code == 409, download.text
    assert download.json()["code"] == "PDF_NOT_READY"

    monkeypatch.undo()
    regenerated = client.post(
        f"/v1/quotations/{quote_id}/pdf",
        json={},
        headers={**mobile_headers, "Idempotency-Key": "pdf-fail-regen"},
    )
    assert regenerated.status_code == 200, regenerated.text
    assert regenerated.json()["pdf_status"] == "ready"

    download = client.get(f"/v1/quotations/{quote_id}/pdf", headers=mobile_headers)
    assert download.status_code == 200, download.text
    assert download.content.startswith(b"%PDF")


def test_send_link_delivery_log_and_email_pending(
    client, headers, approved_centre, mobile_headers
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    ticket, material, quote_id, issued = _issued_quote(
        client, headers, approved_centre, mobile_headers, key="send-main"
    )
    assert issued["pdf_status"] == "ready"

    email = client.post(
        f"/v1/quotations/{quote_id}/send",
        json={"channel": "email"},
        headers={**mobile_headers, "Idempotency-Key": "send-email-1"},
    )
    assert email.status_code == 409, email.text
    assert email.json()["code"] == "DELIVERY_PROVIDER_PENDING"

    first = client.post(
        f"/v1/quotations/{quote_id}/send",
        json={"channel": "link"},
        headers={**mobile_headers, "Idempotency-Key": "send-link-1"},
    )
    assert first.status_code == 200, first.text
    first_body = first.json()
    assert first_body["delivery"]["channel"] == "link"
    assert first_body["delivery"]["provider"] == "signed_link"
    assert first_body["download_url"]
    assert first_body["expires_at"] is not None

    replay = client.post(
        f"/v1/quotations/{quote_id}/send",
        json={"channel": "link"},
        headers={**mobile_headers, "Idempotency-Key": "send-link-1"},
    )
    assert replay.json()["delivery"]["id"] == first_body["delivery"]["id"]

    second = client.post(
        f"/v1/quotations/{quote_id}/send",
        json={"channel": "link"},
        headers={**mobile_headers, "Idempotency-Key": "send-link-2"},
    )
    assert second.status_code == 200, second.text
    assert second.json()["delivery"]["id"] != first_body["delivery"]["id"]

    deliveries = client.get(
        f"/v1/quotations/{quote_id}/deliveries", headers=mobile_headers
    )
    assert deliveries.status_code == 200, deliveries.text
    items = deliveries.json()["items"]
    assert len(items) == 2
    assert items[0]["id"] == second.json()["delivery"]["id"]


def test_register_filters_scope_and_pagination(
    client, headers, approved_centre, mobile_headers, register_user
):
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    _, _, quote_a, _ = _issued_quote(
        client, headers, approved_centre, mobile_headers, key="reg-a"
    )
    # A second issued quote on the same ticket (newest first in register).
    ticket_b = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="reg-b"
    )
    material_b = _create_material(
        client, headers, code="REG-B-MAT", price=10000, key="reg-b-mat"
    )
    created_b = _create_quote(
        client, mobile_headers, ticket_b["id"], _lines(material_b["id"]), "reg-b-q"
    )
    quote_b = created_b.json()["id"]
    issued_b = client.post(
        f"/v1/quotations/{quote_b}/issue",
        headers={**mobile_headers, "Idempotency-Key": "reg-b-issue"},
    )
    assert issued_b.status_code == 200, issued_b.text

    register = client.get("/v1/commercial/register?status=issued", headers=mobile_headers)
    assert register.status_code == 200, register.text
    ids = [item["id"] for item in register.json()["items"]]
    assert ids == [quote_b, quote_a]

    too_cheap = client.get(
        "/v1/commercial/register?min_value=30000", headers=mobile_headers
    )
    assert too_cheap.json()["items"] == []

    page1 = client.get(
        "/v1/commercial/register?status=issued&limit=1", headers=mobile_headers
    )
    page1_body = page1.json()
    assert len(page1_body["items"]) == 1
    assert page1_body["items"][0]["id"] == quote_b
    assert page1_body["next_cursor"]
    page2 = client.get(
        f"/v1/commercial/register?status=issued&limit=1&cursor={page1_body['next_cursor']}",
        headers=mobile_headers,
    )
    assert [i["id"] for i in page2.json()["items"]] == [quote_a]
    assert page2.json()["next_cursor"] is None

    bad_status = client.get(
        "/v1/commercial/register?status=bogus", headers=mobile_headers
    )
    assert bad_status.status_code == 422, bad_status.text

    other_headers = _other_user_headers(client, register_user, "reg-other-user")
    scoped = client.get("/v1/commercial/register", headers=other_headers)
    assert scoped.status_code == 200, scoped.text
    assert scoped.json()["items"] == []


def test_register_accepts_pending_approval_status_filters(client, mobile_headers):
    """MDA-111: statuses assigned by the service are valid register filters."""
    for param in ("status", "po_status"):
        response = client.get(
            f"/v1/commercial/register?{param}=pending_approval",
            headers=mobile_headers,
        )
        assert response.status_code == 200, response.text
        assert isinstance(response.json()["items"], list)
