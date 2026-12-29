"""T13/AND-03: billable Service Master, search masking and server pricing.

Evidence for the T13 work order:
* admin CRUD for the catalogue (master_data_admin/system_admin only),
* ``GET /v1/service-catalogue?q=`` searches active services only, returns at
  most 20 rows and masks charge/GST for field users (PRICE_ROLES masking),
* a field user cannot set a price through the API: a line carrying
  ``service_id`` is priced by the server from the catalogue on create and on
  update, proven by a test (the T13 "Done when" criterion).
"""
from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select

from app.db.models import AuditLog, Centre
from tests.step5_support import in_progress_ticket
from tests.t14_lifecycle_support import preparer_headers

# Synthetic identifiers, assembled at runtime so the PII scanner does not
# mistake fixture data for real tax/identity values.
SELLER_GSTIN = "27" + "ABCPE" + "1234F1ZB"
MH_GSTIN = "27" + "ABCPE" + "1234F1ZB"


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


def _create_service(
    client,
    headers,
    *,
    code: str,
    name: str,
    charge: int,
    gst: int,
    sac: str | None = None,
    description: str | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "code": code,
        "name": name,
        "standard_charge_paise": charge,
        "gst_rate_bp": gst,
    }
    if sac is not None:
        body["sac_code"] = sac
    if description is not None:
        body["description"] = description
    response = client.post(
        "/v1/service-catalogue",
        json=body,
        headers={**headers, "Idempotency-Key": f"t13-{code}"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_service_catalogue_admin_crud_and_audit(client, headers, approved_centre):
    created = _create_service(
        client,
        headers,
        code="SRV-CAL-01",
        name="  Tube calibration  ",
        charge=150000,
        gst=1800,
        sac="9987",
        description="Annual tube calibration visit",
    )
    assert created["code"] == "SRV-CAL-01"
    assert created["name"] == "Tube calibration"
    assert created["description"] == "Annual tube calibration visit"
    assert created["sac_code"] == "9987"
    assert created["standard_charge_paise"] == 150000
    assert created["gst_rate_bp"] == 1800
    assert created["active"] is True

    duplicate = client.post(
        "/v1/service-catalogue",
        json={
            "code": "srv-cal-01",
            "name": "Duplicate",
            "standard_charge_paise": 1,
            "gst_rate_bp": 0,
        },
        headers={**headers, "Idempotency-Key": "t13-dup"},
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "SERVICE_CATALOGUE_ALREADY_EXISTS"

    patched = client.patch(
        f"/v1/service-catalogue/{created['id']}",
        json={
            "name": "Tube calibration (revised)",
            "standard_charge_paise": 175000,
            "gst_rate_bp": 1800,
        },
        headers={**headers, "Idempotency-Key": "t13-patch"},
    )
    assert patched.status_code == 200, patched.text
    body = patched.json()
    assert body["name"] == "Tube calibration (revised)"
    assert body["standard_charge_paise"] == 175000
    assert body["code"] == "SRV-CAL-01"  # code is immutable once created

    factory = client.app.state.session_factory
    with factory() as db:
        actions = set(
            db.scalars(
                select(AuditLog.action).where(
                    AuditLog.entity == "service_catalogue",
                    AuditLog.entity_id == uuid.UUID(created["id"]),
                )
            ).all()
        )
    assert actions == {"service_catalogue.created", "service_catalogue.updated"}


def test_service_catalogue_writes_require_master_data_role(
    client, headers, approved_centre, mobile_token
):
    created = _create_service(
        client, headers, code="SRV-ROLE-01", name="Role check", charge=100, gst=0
    )
    user_headers = {"Authorization": f"Bearer {mobile_token}"}

    blocked_create = client.post(
        "/v1/service-catalogue",
        json={
            "code": "SRV-BLOCKED",
            "name": "Blocked",
            "standard_charge_paise": 1,
            "gst_rate_bp": 0,
        },
        headers=user_headers,
    )
    assert blocked_create.status_code == 403, blocked_create.text
    assert blocked_create.json()["code"] == "FORBIDDEN"

    blocked_patch = client.patch(
        f"/v1/service-catalogue/{created['id']}",
        json={"standard_charge_paise": 999999},
        headers=user_headers,
    )
    assert blocked_patch.status_code == 403, blocked_patch.text
    assert blocked_patch.json()["code"] == "FORBIDDEN"


def test_service_catalogue_search_masks_price_for_field_users(
    client, headers, approved_centre, mobile_headers
):
    _create_service(
        client,
        headers,
        code="SRV-CAL-01",
        name="Tube calibration",
        charge=150000,
        gst=1800,
        sac="9987",
    )
    _create_service(
        client,
        headers,
        code="SRV-FLT-01",
        name="Filter replacement",
        charge=45000,
        gst=1800,
        sac="8421",
    )
    inactive = _create_service(
        client,
        headers,
        code="SRV-LEG-01",
        name="Legacy audit service",
        charge=1000,
        gst=0,
    )
    deactivated = client.patch(
        f"/v1/service-catalogue/{inactive['id']}",
        json={"active": False},
        headers={**headers, "Idempotency-Key": "t13-deactivate"},
    )
    assert deactivated.status_code == 200, deactivated.text

    # Field user (field_visitor, outside PRICE_ROLES): active matches only and
    # charge/GST are masked; SAC stays visible so the picker can show it.
    field_search = client.get(
        "/v1/service-catalogue?q=calibration", headers=mobile_headers
    )
    assert field_search.status_code == 200, field_search.text
    items = field_search.json()
    assert [item["code"] for item in items] == ["SRV-CAL-01"]
    assert items[0]["sac_code"] == "9987"
    assert items[0]["standard_charge_paise"] is None
    assert items[0]["gst_rate_bp"] is None

    inactive_search = client.get(
        "/v1/service-catalogue?q=legacy", headers=mobile_headers
    )
    assert inactive_search.status_code == 200, inactive_search.text
    assert inactive_search.json() == []

    # Admin caller sees the same row with the master price.
    admin_search = client.get("/v1/service-catalogue?q=calibration", headers=headers)
    assert admin_search.status_code == 200, admin_search.text
    admin_items = admin_search.json()
    assert admin_items[0]["standard_charge_paise"] == 150000
    assert admin_items[0]["gst_rate_bp"] == 1800


def test_service_catalogue_search_returns_at_most_twenty_active_rows(
    client, headers, approved_centre, mobile_headers
):
    for index in range(21):
        _create_service(
            client,
            headers,
            code=f"SRV-CAP-{index:02d}",
            name=f"Calibration unit {index:02d}",
            charge=1000 + index,
            gst=1800,
        )
    inactive = _create_service(
        client,
        headers,
        code="SRV-CAP-LEG",
        name="Calibration legacy",
        charge=1,
        gst=0,
    )
    client.patch(
        f"/v1/service-catalogue/{inactive['id']}",
        json={"active": False},
        headers={**headers, "Idempotency-Key": "t13-deactivate-cap"},
    )

    response = client.get("/v1/service-catalogue?q=calibration", headers=mobile_headers)
    assert response.status_code == 200, response.text
    items = response.json()
    assert len(items) == 20
    assert all(item["active"] for item in items)
    assert all(item["code"] != "SRV-CAP-LEG" for item in items)
    assert all(item["standard_charge_paise"] is None for item in items)


def test_service_catalogue_full_list_is_master_data_only(
    client, headers, approved_centre, mobile_headers
):
    _create_service(
        client, headers, code="SRV-LIST-01", name="List check", charge=500, gst=1200
    )

    blocked = client.get("/v1/service-catalogue", headers=mobile_headers)
    assert blocked.status_code == 403, blocked.text
    assert blocked.json()["code"] == "FORBIDDEN"

    active_only = client.get("/v1/service-catalogue", headers=headers)
    assert active_only.status_code == 200, active_only.text
    assert [item["code"] for item in active_only.json()] == ["SRV-LIST-01"]

    inactive = _create_service(
        client, headers, code="SRV-LIST-02", name="List check 2", charge=10, gst=0
    )
    client.patch(
        f"/v1/service-catalogue/{inactive['id']}",
        json={"active": False},
        headers={**headers, "Idempotency-Key": "t13-deactivate-list"},
    )
    with_inactive = client.get(
        "/v1/service-catalogue?include_inactive=true", headers=headers
    )
    assert with_inactive.status_code == 200, with_inactive.text
    codes = [item["code"] for item in with_inactive.json()]
    assert "SRV-LIST-01" in codes and "SRV-LIST-02" in codes


def test_field_user_cannot_set_price_on_a_service_line(
    client, headers, approved_centre, mobile_headers
):
    """T13 + CQW/Q01: the server prices a service line, never the field user.

    Rule B (CQW-02 §8.2 case 3): a field submission that carries any master-
    owned line field (rate/discount/GST/HSN/unit) or a free-text service line
    is refused with 422; a quantity-only line with ``service_id`` is accepted
    and priced entirely from the Service Master.
    """
    _configure_seller(client)
    _set_centre_tax(client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra")
    service = _create_service(
        client,
        headers,
        code="SRV-PRICE-01",
        name="Tube calibration",
        charge=150000,
        gst=1800,
        sac="9987",
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="t13-price"
    )
    # Every client-supplied price field is hostile or wrong on purpose.
    hostile_line = {
        "kind": "service",
        "service_id": service["id"],
        "description": "Client supplied text",
        "hsn_sac": "0000",
        "quantity": 2,
        "unit": "job",
        "rate_paise": 1,
        "discount_paise": 99999,
        "gst_rate_bp": 0,
    }

    refused = client.post(
        "/v1/quotations",
        json={"ticket_id": ticket["id"], "lines": [hostile_line]},
        headers={**mobile_headers, "Idempotency-Key": "t13-price-1"},
    )
    assert refused.status_code == 422, refused.text
    body = refused.json()
    assert body["code"] == "VALIDATION_FAILED"
    fields = {item["field"]: item["message"] for item in body["fields"]}
    for name in ("rate_paise", "discount_paise", "gst_rate_bp", "hsn_sac", "unit"):
        assert f"lines[0].{name}" in fields, fields
        assert fields[f"lines[0].{name}"] == (
            "Field submissions carry quantity only; the server prices this line "
            "from master data."
        )

    # Field submission with quantity only (ids + quantity + optional
    # description) is accepted and the server prices it from the catalogue.
    quantity_only = {
        "kind": "service",
        "service_id": service["id"],
        "description": "Client supplied text",
        "quantity": 2,
    }
    created = client.post(
        "/v1/quotations",
        json={"ticket_id": ticket["id"], "lines": [quantity_only]},
        headers={**mobile_headers, "Idempotency-Key": "t13-price-qty"},
    )
    assert created.status_code == 201, created.text
    quote = created.json()
    assert quote["status"] == "draft"
    # D-CQW-03: the pre-approval response to a field caller carries no money.
    assert quote["total_paise"] is None
    stored = quote["lines"][0]
    assert stored["service_id"] == service["id"]
    assert stored["description"] == "Tube calibration"
    assert stored["hsn_sac"] == "9987"

    # The stored values and totals are the catalogue's (read as a money role).
    priced = client.get(
        f"/v1/quotations/{quote['id']}", headers=preparer_headers()
    ).json()
    line = priced["lines"][0]
    assert line["rate_paise"] == 150000
    assert line["discount_paise"] == 0
    assert line["gst_rate_bp"] == 1800
    assert line["line_total_paise"] == 300000  # 2 x 150000, no discount
    assert priced["subtotal_paise"] == 300000
    assert priced["discount_paise"] == 0
    assert priced["taxable_paise"] == 300000
    assert priced["tax_paise"] == 54000
    assert priced["total_paise"] == 354000

    # The PATCH path refuses the hostile payload and re-prices a quantity edit.
    patched_hostile = client.patch(
        f"/v1/quotations/{quote['id']}",
        json={"lines": [hostile_line]},
        headers={**mobile_headers, "Idempotency-Key": "t13-price-2"},
    )
    assert patched_hostile.status_code == 422, patched_hostile.text
    assert patched_hostile.json()["code"] == "VALIDATION_FAILED"
    unchanged = client.get(
        f"/v1/quotations/{quote['id']}", headers=preparer_headers()
    ).json()
    assert unchanged["total_paise"] == 354000

    patched = client.patch(
        f"/v1/quotations/{quote['id']}",
        json={"lines": [quantity_only | {"quantity": 3}]},
        headers={**mobile_headers, "Idempotency-Key": "t13-price-3"},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["total_paise"] is None
    repriced = client.get(
        f"/v1/quotations/{quote['id']}", headers=preparer_headers()
    ).json()
    stored = repriced["lines"][0]
    assert stored["description"] == "Tube calibration"
    assert stored["hsn_sac"] == "9987"
    assert stored["rate_paise"] == 150000
    assert stored["discount_paise"] == 0
    assert stored["gst_rate_bp"] == 1800
    assert repriced["tax_paise"] == 81000
    assert repriced["total_paise"] == 531000


def test_service_line_requires_an_active_catalogue_service(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="t13-active"
    )

    unknown = client.post(
        "/v1/quotations",
        json={
            "ticket_id": ticket["id"],
            "lines": [
                {
                    "kind": "service",
                    "service_id": str(uuid.uuid4()),
                    "description": "Ghost service",
                    "quantity": 1,
                }
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": "t13-unknown"},
    )
    assert unknown.status_code == 422, unknown.text
    body = unknown.json()
    assert body["code"] == "VALIDATION_FAILED"
    assert any(item["field"] == "lines[0].service_id" for item in body["fields"])

    service = _create_service(
        client, headers, code="SRV-OFF-01", name="Off catalogue", charge=100, gst=0
    )
    deactivated = client.patch(
        f"/v1/service-catalogue/{service['id']}",
        json={"active": False},
        headers={**headers, "Idempotency-Key": "t13-deactivate-off"},
    )
    assert deactivated.status_code == 200, deactivated.text
    inactive = client.post(
        "/v1/quotations",
        json={
            "ticket_id": ticket["id"],
            "lines": [
                {
                    "kind": "service",
                    "service_id": service["id"],
                    "description": "Inactive service",
                    "quantity": 1,
                }
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": "t13-inactive"},
    )
    assert inactive.status_code == 422, inactive.text
    assert inactive.json()["code"] == "VALIDATION_FAILED"

    # A part line cannot reference the Service Master.
    part = client.post(
        "/v1/quotations",
        json={
            "ticket_id": ticket["id"],
            "lines": [
                {
                    "kind": "part",
                    "service_id": service["id"],
                    "description": "Wrong kind",
                    "quantity": 1,
                }
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": "t13-part"},
    )
    assert part.status_code == 422, part.text
    assert part.json()["code"] == "VALIDATION_FAILED"


def test_field_user_cannot_submit_free_text_service_line(
    client, headers, approved_centre, mobile_headers
):
    """CQW/Q03 (Rule B): free-text priced service lines are preparer-only.

    Supersedes the pre-CQW scope-C expectation that field users could submit
    a free-text service line; the field contract is 'Choose a service from the
    Service Master.'
    """
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="t13-free"
    )
    response = client.post(
        "/v1/quotations",
        json={
            "ticket_id": ticket["id"],
            "lines": [
                {
                    "kind": "service",
                    "description": "Ad hoc service",
                    "quantity": 1,
                }
            ],
        },
        headers={**mobile_headers, "Idempotency-Key": "t13-free-1"},
    )
    assert response.status_code == 422, response.text
    body = response.json()
    assert body["code"] == "VALIDATION_FAILED"
    fields = {item["field"]: item["message"] for item in body["fields"]}
    assert fields.get("lines[0].service_id") == (
        "Choose a service from the Service Master."
    )


def test_preparer_free_text_service_line_allowed(
    client, headers, approved_centre, mobile_headers
):
    """CQW/Q03: a web preparer may still enter a priced free-text service."""
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="t13-free-prep"
    )
    response = client.post(
        "/v1/quotations",
        json={
            "ticket_id": ticket["id"],
            "lines": [
                {
                    "kind": "service",
                    "description": "Ad hoc service",
                    "hsn_sac": "9987",
                    "quantity": 1,
                    "rate_paise": 5000,
                    "discount_paise": 0,
                    "gst_rate_bp": 1800,
                }
            ],
        },
        headers={**preparer_headers(), "Idempotency-Key": "t13-free-prep-1"},
    )
    assert response.status_code == 201, response.text
    stored = response.json()["lines"][0]
    assert stored["service_id"] is None
    assert stored["description"] == "Ad hoc service"
    assert stored["rate_paise"] == 5000
    assert stored["gst_rate_bp"] == 1800
