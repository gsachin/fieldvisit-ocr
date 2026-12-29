"""G1 / AND-05: editable company tax profile and seller GST state precedence."""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import AuditLog, CompanyTaxProfile
from tests.conftest import ADMIN_PHONE
from tests.step5_support import in_progress_ticket
from tests.t14_lifecycle_support import issue_full_chain, preparer_headers

# Synthetic identifiers assembled at runtime (avoid real tax/identity values).
MH_GSTIN = "27" + "ABCPE" + "1234F1ZB"
KA_GSTIN = "29" + "ABCPE" + "1234F1Z7"


def _service_lines():
    return [
        {
            "kind": "service",
            "description": "Installation service",
            "hsn_sac": "9987",
            "quantity": 1,
            "unit": "job",
            "rate_paise": 10000,
            "discount_paise": 0,
            "gst_rate_bp": 1800,
        }
    ]


def _set_centre_tax(client, centre_id: str, *, gstin: str | None, state: str):
    factory = client.app.state.session_factory
    with factory() as db:
        from app.db.models import Centre

        centre = db.get(Centre, uuid.UUID(centre_id))
        centre.gstin = gstin
        centre.address.state = state
        db.commit()


def _put_profile(client, headers, **overrides):
    body = {
        "legal_name": "Anita Medical Systems Pvt Ltd",
        "gstin": MH_GSTIN,
        "state_code": "27",
        "address": "Pune, Maharashtra",
    }
    body.update(overrides)
    return client.put(
        "/v1/admin/tax-profile",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )


def _create_draft(client, headers, mobile_headers, approved_centre, key: str):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=key
    )
    response = client.post(
        "/v1/quotations",
        json={"ticket_id": ticket["id"], "lines": _service_lines()},
        # CQW/Q01 (Rule A): client-priced lines are a web-preparer capability.
        headers={**preparer_headers(), "Idempotency-Key": f"{key}-quote"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_tax_profile_crud_is_audited(client, headers, approved_centre):
    empty = client.get(
        "/v1/admin/tax-profile", headers={**headers, "X-Actor-Phone": ADMIN_PHONE}
    )
    assert empty.status_code == 200, empty.text
    assert empty.json()["state_code"] is None

    first = _put_profile(client, headers)
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["legal_name"] == "Anita Medical Systems Pvt Ltd"
    assert body["gstin"] == MH_GSTIN
    assert body["state_code"] == "27"
    assert body["updated_by"] is not None

    second = _put_profile(
        client,
        headers,
        legal_name="Anita Medical Systems Limited",
        address="Mumbai, Maharashtra",
    )
    assert second.status_code == 200, second.text
    assert second.json()["id"] == body["id"]
    assert second.json()["legal_name"] == "Anita Medical Systems Limited"

    fetched = client.get(
        "/v1/admin/tax-profile", headers={**headers, "X-Actor-Phone": ADMIN_PHONE}
    )
    assert fetched.status_code == 200, fetched.text
    assert fetched.json()["state_code"] == "27"
    assert fetched.json()["legal_name"] == "Anita Medical Systems Limited"

    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.scalars(select(CompanyTaxProfile)).all()
        assert len(rows) == 1
        audits = db.scalars(
            select(AuditLog)
            .where(AuditLog.action == "company_tax_profile.updated")
            .order_by(AuditLog.created_at)
        ).all()
        assert len(audits) == 2
        assert audits[0].before["state_code"] is None
        assert audits[0].after["state_code"] == "27"
        assert audits[1].before["legal_name"] == "Anita Medical Systems Pvt Ltd"
        assert audits[1].after["legal_name"] == "Anita Medical Systems Limited"


def test_tax_profile_rejects_non_admin(client, dashboard_user, login):
    token = login().json()["access_token"]
    denied_get = client.get(
        "/v1/admin/tax-profile", headers={"Authorization": f"Bearer {token}"}
    )
    assert denied_get.status_code == 403, denied_get.text
    assert denied_get.json()["code"] == "FORBIDDEN"
    denied_put = client.put(
        "/v1/admin/tax-profile",
        json={"state_code": "27"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert denied_put.status_code == 403, denied_put.text
    assert denied_put.json()["code"] == "FORBIDDEN"


def test_tax_profile_rejects_gstin_state_mismatch_and_invalid_input(
    client, headers, approved_centre
):
    mismatch = _put_profile(client, headers, gstin=KA_GSTIN, state_code="27")
    assert mismatch.status_code == 422, mismatch.text
    body = mismatch.json()
    assert body["code"] == "VALIDATION_FAILED"
    assert any(item["field"] == "gstin" for item in body["fields"])

    invalid_state = _put_profile(client, headers, state_code="99")
    assert invalid_state.status_code == 422, invalid_state.text
    assert any(item["field"] == "state_code" for item in invalid_state.json()["fields"])

    invalid_gstin = _put_profile(client, headers, gstin="NOT-A-GSTIN")
    assert invalid_gstin.status_code == 422, invalid_gstin.text
    assert any(item["field"] == "gstin" for item in invalid_gstin.json()["fields"])


def test_seller_state_profile_overrides_environment_cgst_sgst_and_igst(
    client, headers, approved_centre, mobile_headers
):
    settings = client.app.state.settings
    settings.company_state_code = "29"  # environment says Karnataka
    settings.company_gstin = KA_GSTIN
    settings.company_legal_name = "Environment Seller"

    # Profile says Maharashtra, centre is Maharashtra -> CGST + SGST.
    saved = _put_profile(client, headers, state_code="27", gstin=MH_GSTIN)
    assert saved.status_code == 200, saved.text
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    intra = _create_draft(client, headers, mobile_headers, approved_centre, key="t3-intra")
    assert intra["cgst_paise"] == 900
    assert intra["sgst_paise"] == 900
    assert intra["igst_paise"] == 0
    assert intra["place_of_supply_state_code"] == "27"
    assert intra["total_paise"] == 11800

    # Change only the profile to Karnataka while environment stays Maharashtra:
    # centre remains Maharashtra -> inter-state IGST.
    changed = _put_profile(client, headers, state_code="29", gstin=KA_GSTIN)
    assert changed.status_code == 200, changed.text
    settings.company_state_code = "27"
    settings.company_gstin = MH_GSTIN
    inter = _create_draft(client, headers, mobile_headers, approved_centre, key="t3-inter")
    assert inter["igst_paise"] == 1800
    assert inter["cgst_paise"] == 0
    assert inter["sgst_paise"] == 0
    assert inter["total_paise"] == 11800


def test_environment_is_used_when_no_tax_profile_exists(
    client, headers, approved_centre, mobile_headers
):
    settings = client.app.state.settings
    settings.company_state_code = "27"
    settings.company_gstin = MH_GSTIN
    settings.company_legal_name = "Environment Seller"

    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    fallback = _create_draft(
        client, headers, mobile_headers, approved_centre, key="t3-fallback"
    )
    assert fallback["cgst_paise"] == 900
    assert fallback["sgst_paise"] == 900
    assert fallback["igst_paise"] == 0

    _set_centre_tax(client, approved_centre["id"], gstin=KA_GSTIN, state="Karnataka")
    inter = _create_draft(
        client, headers, mobile_headers, approved_centre, key="t3-fallback-inter"
    )
    assert inter["igst_paise"] == 1800
    assert inter["cgst_paise"] == 0
    assert inter["sgst_paise"] == 0


def test_draft_without_seller_state_shows_no_gst_until_profile_is_set(
    client, headers, approved_centre, mobile_headers
):
    settings = client.app.state.settings
    settings.company_state_code = None
    settings.company_gstin = None
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")

    draft = _create_draft(client, headers, mobile_headers, approved_centre, key="t3-none")
    assert draft["status"] == "draft"
    assert draft["tax_paise"] == 0
    assert draft["total_paise"] == 10000
    assert draft["place_of_supply_state_code"] is None

    # T14/D1: submission is a web-preparer action (the field user drafts).
    refused = client.post(
        f"/v1/quotations/{draft['id']}/issue",
        headers={**preparer_headers(), "Idempotency-Key": "t3-none-issue"},
    )
    assert refused.status_code == 409, refused.text
    body = refused.json()
    assert body["code"] == "COMMERCIAL_SELLER_NOT_CONFIGURED"
    assert (
        body["detail"]
        == "The office has not set the company GST state. Ask your administrator."
    )

    saved = _put_profile(client, headers, state_code="27", gstin=MH_GSTIN)
    assert saved.status_code == 200, saved.text
    refreshed = client.get(
        f"/v1/quotations/{draft['id']}", headers=preparer_headers()
    )
    assert refreshed.status_code == 200, refreshed.text
    recalculated = refreshed.json()
    assert recalculated["cgst_paise"] == 900
    assert recalculated["sgst_paise"] == 900
    assert recalculated["total_paise"] == 11800
    assert recalculated["place_of_supply_state_code"] == "27"

    # T14: formal issuance runs the full chain (submit -> Accounts approve ->
    # stock verify -> send-for-acceptance).
    issued = issue_full_chain(client, draft["id"], key="t3-profile")
    assert issued["status"] == "issued"
    assert issued["cgst_paise"] == 900
    assert issued["sgst_paise"] == 900
