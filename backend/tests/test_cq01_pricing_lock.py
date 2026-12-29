"""CQW-02 §8.2: field payload lock (Q01/Q03) and server pricing.

Authoritative contract is HLD §4.2 / LLD §3.2:
- a field_visitor submission carries ids + quantity (+ optional description and
  context) only; ANY master-owned line field (rate/discount/GST/HSN/unit) or a
  free-text service line is refused 422;
- customer_gstin / terms are preparer statements -> 403;
- a quantity-only line is priced by the server from the Material/Service Master;
- a web preparer keeps deliberate pricing adjustments (kept, not overwritten).

LLD §8.2 case 1 ("field + hostile money -> 201, master values used") is a
stale prediction recorded in evidence/T2.md; the 422 assertion below encodes
the authoritative HLD rule.
"""
from __future__ import annotations

import uuid

from tests.conftest import ADMIN_PHONE
from tests.step5_support import in_progress_ticket
from tests.t14_lifecycle_support import preparer_headers
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _configure_seller,
    _create_material,
    _set_centre_tax,
)

QUANTITY_ONLY_MESSAGE = (
    "Field submissions carry quantity only; the server prices this line "
    "from master data."
)
MONEY_FIELDS = ("rate_paise", "discount_paise", "gst_rate_bp", "hsn_sac", "unit")


def _setup(client, approved_centre):
    _configure_seller(client)
    _set_centre_tax(
        client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra"
    )


def _field_line(material_id: str, quantity: float = 2) -> dict:
    return {"kind": "part", "material_id": material_id, "quantity": quantity}


def _hostile_part_line(material_id: str) -> dict:
    return {
        "kind": "part",
        "material_id": material_id,
        "description": "Client supplied text",
        "hsn_sac": "0000",
        "quantity": 2,
        "unit": "job",
        "rate_paise": 1,
        "discount_paise": 99999,
        "gst_rate_bp": 0,
    }


def _create_quote(client, headers, ticket_id: str, lines, key: str, **extra):
    return client.post(
        "/v1/quotations",
        json={"ticket_id": ticket_id, "lines": lines, **extra},
        headers={**headers, "Idempotency-Key": key},
    )


def _assert_quantity_only_errors(response, *, index: int = 0, expected=None):
    assert response.status_code == 422, response.text
    body = response.json()
    assert body["code"] == "VALIDATION_FAILED"
    fields = {item["field"]: item["message"] for item in body["fields"]}
    for name in expected or MONEY_FIELDS:
        key = f"lines[{index}].{name}"
        assert key in fields, fields
        assert fields[key] == QUANTITY_ONLY_MESSAGE
    return fields


def test_field_hostile_part_line_is_refused_422_and_no_quote_created(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 1/3 (HLD §4.2): hostile money fields are refused, not ignored."""
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-hostile"
    )
    material = _create_material(
        client, headers, code="CQ01-HOSTILE-MAT", price=10000, key="cq01-hostile-mat"
    )

    refused = _create_quote(
        client,
        mobile_headers,
        ticket["id"],
        [_hostile_part_line(material["id"])],
        "cq01-hostile-q",
    )
    _assert_quantity_only_errors(refused)

    # Nothing was persisted for the refused submission.
    register = client.get(
        f"/v1/commercial/register?ticket_id={ticket['id']}",
        headers=preparer_headers(),
    )
    assert register.status_code == 200, register.text
    assert register.json()["items"] == []


def test_field_quantity_only_part_line_is_priced_from_material_master(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 2: the legal field payload is ids + quantity."""
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-qty"
    )
    material = _create_material(
        client, headers, code="CQ01-QTY-MAT", price=10000, key="cq01-qty-mat"
    )

    created = _create_quote(
        client, mobile_headers, ticket["id"], [_field_line(material["id"])], "cq01-qty-q"
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["status"] == "draft"
    # Field response is money-masked pre-approval (D-CQW-03) but the line
    # identity/quantity/description are present.
    assert body["total_paise"] is None
    line = body["lines"][0]
    assert float(line["quantity"]) == 2.0
    assert line["description"] == "CQ01-QTY-MAT"
    assert line["hsn_sac"] == "8481"
    assert line["unit"] == "pcs"
    for key in ("rate_paise", "discount_paise", "gst_rate_bp", "line_total_paise", "tax_paise"):
        assert line[key] is None, key

    # The server stored and totalled the Material Master values.
    priced = client.get(
        f"/v1/quotations/{body['id']}", headers=preparer_headers()
    )
    assert priced.status_code == 200, priced.text
    stored = priced.json()
    sline = stored["lines"][0]
    assert sline["rate_paise"] == 10000
    assert sline["discount_paise"] == 0
    assert sline["gst_rate_bp"] == 1800
    assert sline["unit"] == "pcs"
    assert sline["hsn_sac"] == "8481"
    assert sline["description"] == "CQ01-QTY-MAT"
    assert sline["line_total_paise"] == 20000
    assert sline["tax_paise"] == 3600
    assert stored["subtotal_paise"] == 20000
    assert stored["taxable_paise"] == 20000
    assert stored["tax_paise"] == 3600
    assert stored["total_paise"] == 23600


def test_field_money_fields_are_refused_on_every_line(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-fields"
    )
    material = _create_material(
        client, headers, code="CQ01-FIELDS-MAT", price=10000, key="cq01-fields-mat"
    )
    # Each master-owned field alone is enough to refuse the submission.
    base = _field_line(material["id"])
    for name, value in (
        ("rate_paise", 1),
        ("discount_paise", 0),
        ("gst_rate_bp", 0),
        ("hsn_sac", "0000"),
        ("unit", "job"),
    ):
        refused = _create_quote(
            client,
            mobile_headers,
            ticket["id"],
            [base | {name: value}],
            f"cq01-fields-{name}",
        )
        fields = _assert_quantity_only_errors(refused, expected=(name,))
        assert set(fields) == {f"lines[0].{name}"}, fields


def test_field_cannot_set_terms_or_customer_gstin(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 4: preparer-only headers are 403, even with invalid values."""
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-terms"
    )
    material = _create_material(
        client, headers, code="CQ01-TERMS-MAT", price=10000, key="cq01-terms-mat"
    )
    line = _field_line(material["id"])

    for extra in (
        {"terms": "Net 30"},
        {"customer_gstin": MH_GSTIN},
        # Invalid GSTIN is still refused as 403 (the guard runs before validation).
        {"customer_gstin": "INVALID"},
    ):
        refused = _create_quote(
            client, mobile_headers, ticket["id"], [line], f"cq01-terms-{list(extra)[0]}", **extra
        )
        assert refused.status_code == 403, refused.text
        assert refused.json()["code"] == "FORBIDDEN"

    # Header refusal (403) wins over collected line errors (422) on the same create.
    both = _create_quote(
        client,
        mobile_headers,
        ticket["id"],
        [_hostile_part_line(material["id"])],
        "cq01-terms-both",
        terms="Net 30",
    )
    assert both.status_code == 403, both.text
    assert both.json()["code"] == "FORBIDDEN"


def test_field_may_set_valid_until(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 5 / D-CQW-01: valid_until is deliberately not preparer-only."""
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-valid"
    )
    material = _create_material(
        client, headers, code="CQ01-VALID-MAT", price=10000, key="cq01-valid-mat"
    )
    created = _create_quote(
        client,
        mobile_headers,
        ticket["id"],
        [_field_line(material["id"])],
        "cq01-valid-q",
        valid_until="2026-12-31",
    )
    assert created.status_code == 201, created.text
    assert created.json()["valid_until"] == "2026-12-31"

    patched = client.patch(
        f"/v1/quotations/{created.json()['id']}",
        json={"valid_until": "2027-01-15"},
        headers={**mobile_headers, "Idempotency-Key": "cq01-valid-patch"},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["valid_until"] == "2027-01-15"


def test_preparer_adjusted_part_line_keeps_client_values(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 6: the web-preparer adjustment path is preserved."""
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-adj"
    )
    material = _create_material(
        client, headers, code="CQ01-ADJ-MAT", price=10000, key="cq01-adj-mat"
    )
    adjusted = {
        "kind": "part",
        "material_id": material["id"],
        "description": "Adjusted filter",
        "hsn_sac": "8481",
        "quantity": 2,
        "unit": "pcs",
        "rate_paise": 8000,
        "discount_paise": 500,
        "gst_rate_bp": 1200,
    }
    created = _create_quote(
        client, preparer_headers(), ticket["id"], [adjusted], "cq01-adj-q"
    )
    assert created.status_code == 201, created.text
    body = created.json()
    line = body["lines"][0]
    assert line["description"] == "Adjusted filter"
    assert line["rate_paise"] == 8000
    assert line["discount_paise"] == 500
    assert line["gst_rate_bp"] == 1200
    assert line["line_total_paise"] == 15500  # 2*8000 - 500
    assert line["tax_paise"] == 1860  # 12% of 15500
    assert body["total_paise"] == 17360


def test_preparer_free_text_service_line_is_allowed(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 7: free-text priced service lines stay preparer-only."""
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-free"
    )
    free_text = {
        "kind": "service",
        "description": "Ad hoc calibration",
        "hsn_sac": "9987",
        "quantity": 1,
        "unit": "job",
        "rate_paise": 5000,
        "discount_paise": 0,
        "gst_rate_bp": 1800,
    }
    created = _create_quote(
        client, preparer_headers(), ticket["id"], [free_text], "cq01-free-q"
    )
    assert created.status_code == 201, created.text
    line = created.json()["lines"][0]
    assert line["service_id"] is None
    assert line["description"] == "Ad hoc calibration"
    assert line["rate_paise"] == 5000
    assert created.json()["total_paise"] == 5900


def test_field_null_material_tax_fields_snapshot_as_none_and_zero(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 8 / D-CQW-02: NULL master HSN stays None, NULL GST becomes 0."""
    from app.db.models import Material

    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-null"
    )
    material = _create_material(
        client, headers, code="CQ01-NULL-MAT", price=5000, key="cq01-null-mat"
    )
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Material, uuid.UUID(material["id"]))
        row.hsn_sac = None
        row.gst_rate_bp = None
        db.commit()

    created = _create_quote(
        client, mobile_headers, ticket["id"], [_field_line(material["id"], 1)], "cq01-null-q"
    )
    assert created.status_code == 201, created.text
    priced = client.get(
        f"/v1/quotations/{created.json()['id']}", headers=preparer_headers()
    )
    assert priced.status_code == 200, priced.text
    body = priced.json()
    line = body["lines"][0]
    assert line["hsn_sac"] is None
    assert line["gst_rate_bp"] == 0
    assert line["rate_paise"] == 5000
    assert line["tax_paise"] == 0
    assert body["tax_paise"] == 0
    assert body["total_paise"] == 5000


def test_field_inactive_material_is_refused(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 9: the active-material rule is preserved."""
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-inactive"
    )
    material = _create_material(
        client, headers, code="CQ01-INACTIVE-MAT", price=10000, key="cq01-inactive-mat"
    )
    deactivated = client.patch(
        f"/v1/materials/{material['id']}",
        json={"active": False},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "cq01-inactive-patch",
        },
    )
    assert deactivated.status_code == 200, deactivated.text

    refused = _create_quote(
        client,
        mobile_headers,
        ticket["id"],
        [_field_line(material["id"])],
        "cq01-inactive-q",
    )
    assert refused.status_code == 422, refused.text
    body = refused.json()
    assert body["code"] == "VALIDATION_FAILED"
    fields = {item["field"]: item["message"] for item in body["fields"]}
    assert "lines[0].material_id" in fields, fields


def test_patch_mirrors_the_field_and_preparer_matrix(
    client, headers, approved_centre, mobile_headers
):
    """§8.2 case 10: update path mirrors create cases 1-7."""
    _setup(client, approved_centre)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq01-patch"
    )
    material = _create_material(
        client, headers, code="CQ01-PATCH-MAT", price=10000, key="cq01-patch-mat"
    )
    created = _create_quote(
        client, mobile_headers, ticket["id"], [_field_line(material["id"], 1)], "cq01-patch-q"
    )
    assert created.status_code == 201, created.text
    quote_id = created.json()["id"]

    def _field_patch(payload, suffix):
        return client.patch(
            f"/v1/quotations/{quote_id}",
            json=payload,
            headers={**mobile_headers, "Idempotency-Key": f"cq01-patch-{suffix}"},
        )

    def _preparer_patch(payload, suffix):
        return client.patch(
            f"/v1/quotations/{quote_id}",
            json=payload,
            headers={**preparer_headers(), "Idempotency-Key": f"cq01-patch-prep-{suffix}"},
        )

    # Field hostile money line -> 422, nothing changed.
    refused = _field_patch({"lines": [_hostile_part_line(material["id"])]}, "hostile")
    _assert_quantity_only_errors(refused)
    unchanged = client.get(
        f"/v1/quotations/{quote_id}", headers=preparer_headers()
    ).json()
    assert unchanged["total_paise"] == 11800  # 1 x 10000 + 18%

    # Field free-text service line -> 422.
    free_refused = _field_patch(
        {
            "lines": [
                {
                    "kind": "service",
                    "description": "Ad hoc",
                    "quantity": 1,
                }
            ]
        },
        "free",
    )
    assert free_refused.status_code == 422, free_refused.text
    fields = {item["field"]: item["message"] for item in free_refused.json()["fields"]}
    assert fields.get("lines[0].service_id") == "Choose a service from the Service Master."

    # Field terms / customer_gstin (including explicit clear) -> 403.
    for suffix, payload in (
        ("terms", {"terms": "Net 15"}),
        ("terms-clear", {"terms": None}),
        ("gstin", {"customer_gstin": MH_GSTIN}),
    ):
        forbidden = _field_patch(payload, suffix)
        assert forbidden.status_code == 403, (suffix, forbidden.text)
        assert forbidden.json()["code"] == "FORBIDDEN"

    # Field quantity-only edit -> 200, re-priced from the master.
    qty_edit = _field_patch(
        {"lines": [_field_line(material["id"], 2)]}, "qty"
    )
    assert qty_edit.status_code == 200, qty_edit.text
    assert qty_edit.json()["total_paise"] is None
    repriced = client.get(
        f"/v1/quotations/{quote_id}", headers=preparer_headers()
    ).json()
    assert repriced["lines"][0]["rate_paise"] == 10000
    assert repriced["lines"][0]["discount_paise"] == 0
    assert repriced["total_paise"] == 23600

    # Preparer adjustment on PATCH keeps deliberate values.
    adjusted = _preparer_patch(
        {
            "lines": [
                {
                    "kind": "part",
                    "material_id": material["id"],
                    "description": "Adjusted on update",
                    "quantity": 2,
                    "rate_paise": 8000,
                    "discount_paise": 500,
                    "gst_rate_bp": 1200,
                }
            ]
        },
        "adjusted",
    )
    assert adjusted.status_code == 200, adjusted.text
    body = adjusted.json()
    assert body["lines"][0]["rate_paise"] == 8000
    assert body["lines"][0]["discount_paise"] == 500
    assert body["lines"][0]["gst_rate_bp"] == 1200
    assert body["lines"][0]["description"] == "Adjusted on update"
    assert body["total_paise"] == 17360

    # Preparer free-text service on PATCH is allowed.
    free_ok = _preparer_patch(
        {
            "lines": [
                {
                    "kind": "service",
                    "description": "Ad hoc on update",
                    "hsn_sac": "9987",
                    "quantity": 1,
                    "unit": "job",
                    "rate_paise": 5000,
                    "discount_paise": 0,
                    "gst_rate_bp": 1800,
                }
            ]
        },
        "free-ok",
    )
    assert free_ok.status_code == 200, free_ok.text
    assert free_ok.json()["lines"][0]["description"] == "Ad hoc on update"
    assert free_ok.json()["lines"][0]["rate_paise"] == 5000
    assert free_ok.json()["total_paise"] == 5900


def test_web_preparer_who_also_holds_field_visitor_keeps_preparer_freedom(
    client, headers, approved_centre, register_user
):
    """_is_field_actor: registration seeds field_visitor; adding a web-preparer
    role must not lock the preparer path (HLD §4.2 'web preparers unaffected')."""
    from tests.test_commercial_slice_c import _user_headers

    _setup(client, approved_centre)
    _, rm_headers = _user_headers(
        client,
        register_user,
        "+919700000951",
        "RM With Field Role",
        "cq01-rm-field",
        ["reporting_manager"],
    )
    # The reporting manager owns (visits) the ticket, so update scope passes.
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], rm_headers, key="cq01-rm-field"
    )
    material = _create_material(
        client, headers, code="CQ01-RM-MAT", price=10000, key="cq01-rm-mat"
    )
    created = _create_quote(
        client,
        rm_headers,
        ticket["id"],
        [
            {
                "kind": "part",
                "material_id": material["id"],
                "description": "RM adjusted",
                "quantity": 1,
                "rate_paise": 7000,
                "discount_paise": 0,
                "gst_rate_bp": 1800,
            }
        ],
        "cq01-rm-q",
    )
    assert created.status_code == 201, created.text
    assert created.json()["lines"][0]["rate_paise"] == 7000
    assert created.json()["total_paise"] == 8260
