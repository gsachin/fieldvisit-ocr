"""MW-05: pricing/GST/cost masking across every material-bearing response.

Covers the endpoint × role × identity-mode matrix:

* sale price/GST visible only to PRICE_ROLES and cost/valuation only to
  COST_ROLES; every other role gets nulls + ``price_visible=false`` /
  ``cost_visible=false``;
* list, barcode, create, patch and image responses follow one masking rule;
* service-key/workload callers resolve the actor (MW-13) and see the same
  result as the same user's JWT;
* transactions, availability, balances, holds, ticket lines, reports,
  exports and the commercial register do not leak material master pricing;
* audit snapshots keep the raw stored values (masking happens on read by
  MW-11/MW-14 later).
"""

from __future__ import annotations

from sqlalchemy import select

from app.db.models import AuditLog
from tests.conftest import ADMIN_PHONE, FIELD_PHONE, MOBILE_PHONE
from tests.image_fixtures import image_bytes
from tests.step5_support import in_progress_ticket, seed_stock
from tests.test_commercial_slice_c import _draft_quote
from tests.test_mw13_security import (
    _install_workload,
    _login_existing,
    _register_and_login,
    _service_headers,
    _workload_headers,
)

WEBSITE_PHONE = "+919700000111"
MANAGER_PHONE = "+919700000112"
INVENTORY_PHONE = "+919700000113"
MASTER_DATA_PHONE = "+919700000114"
SYSTEM_ADMIN_PHONE = "+919700000115"


def _priced_material(client, *, code="MW05-MAT", price=12345, gst=1800, barcode="MW050001"):
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": f"{code} part",
            "unit": "pcs",
            "chargeable": price > 0,
            "unit_price_minor": price,
            "gst_rate_bp": gst,
            "hsn_sac": "8481",
            "barcode": barcode,
        },
        headers={
            **_service_headers(ADMIN_PHONE),
            "Idempotency-Key": f"mw05-create-{code}",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _role_actors(client, register_user):
    field_jwt = _login_existing(client, FIELD_PHONE)
    actors = [
        ("field_visitor", FIELD_PHONE, field_jwt, False, False),
    ]
    for role, phone, name, key in (
        ("website_admin", WEBSITE_PHONE, "Website Admin", "mw05-website"),
        ("reporting_manager", MANAGER_PHONE, "Reporting Manager", "mw05-manager"),
        ("inventory_user", INVENTORY_PHONE, "Inventory User", "mw05-inventory"),
        ("master_data_admin", MASTER_DATA_PHONE, "Master Data", "mw05-mda"),
        ("system_admin", SYSTEM_ADMIN_PHONE, "System Admin", "mw05-sysadmin"),
    ):
        jwt_headers, _ = _register_and_login(
            client, register_user, phone, name=name, roles=(role,), key=key
        )
        price_expected = role in {
            "reporting_manager",
            "inventory_user",
            "master_data_admin",
            "system_admin",
        }
        cost_expected = role in {"master_data_admin", "system_admin"}
        actors.append((role, phone, jwt_headers, price_expected, cost_expected))
    return actors


def test_material_pricing_matrix_across_roles_and_identity_modes(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    material = _priced_material(client)
    actors = _role_actors(client, register_user)

    for role, phone, jwt_headers, price_visible, cost_visible in actors:
        modes = (
            ("user_jwt", jwt_headers),
            ("service_key_actor", _service_headers(phone)),
            ("workload_actor", _workload_headers(phone)),
        )
        list_results = []
        scan_results = []
        direct_results = []
        for mode, hdrs in modes:
            listed = client.get(
                "/v1/materials", params={"q": "MW05-MAT"}, headers=hdrs
            )
            assert listed.status_code == 200, (role, mode, listed.text)
            item = next(
                row for row in listed.json()["items"] if row["id"] == material["id"]
            )
            assert item["price_visible"] is price_visible, (role, mode, item)
            assert item["cost_visible"] is cost_visible, (role, mode, item)
            if price_visible:
                assert item["unit_price_minor"] == 12345, (role, mode)
                assert item["gst_rate_bp"] == 1800, (role, mode)
            else:
                assert item["unit_price_minor"] is None, (role, mode, item)
                assert item["gst_rate_bp"] is None, (role, mode, item)
            list_results.append((mode, item))

            scanned = client.get(
                "/v1/materials/by-barcode/MW050001", headers=hdrs
            )
            assert scanned.status_code == 200, (role, mode, scanned.text)
            scan = scanned.json()
            assert scan["price_visible"] is price_visible, (role, mode, scan)
            assert scan["cost_visible"] is cost_visible, (role, mode, scan)
            if price_visible:
                assert scan["unit_price_minor"] == 12345, (role, mode)
                assert scan["gst_rate_bp"] == 1800, (role, mode)
            else:
                assert scan["unit_price_minor"] is None, (role, mode, scan)
                assert scan["gst_rate_bp"] is None, (role, mode, scan)
            scan_results.append((mode, scan))

            # MDA-143: the direct by-ID read follows the same masking rule.
            direct = client.get(
                f"/v1/materials/{material['id']}", headers=hdrs
            )
            assert direct.status_code == 200, (role, mode, direct.text)
            direct_body = direct.json()
            assert direct_body["price_visible"] is price_visible, (
                role,
                mode,
                direct_body,
            )
            assert direct_body["cost_visible"] is cost_visible, (
                role,
                mode,
                direct_body,
            )
            if price_visible:
                assert direct_body["unit_price_minor"] == 12345, (role, mode)
                assert direct_body["gst_rate_bp"] == 1800, (role, mode)
            else:
                assert direct_body["unit_price_minor"] is None, (role, mode, direct_body)
                assert direct_body["gst_rate_bp"] is None, (role, mode, direct_body)
            direct_results.append((mode, direct_body))

        baseline_mode, baseline = list_results[0]
        for mode, item in list_results[1:]:
            assert item == baseline, (role, baseline_mode, mode)
        baseline_mode, baseline = scan_results[0]
        for mode, scan in scan_results[1:]:
            assert scan == baseline, (role, baseline_mode, mode)
        baseline_mode, baseline = direct_results[0]
        for mode, direct_body in direct_results[1:]:
            assert direct_body == baseline, (role, baseline_mode, mode)


def test_mutation_responses_follow_the_same_masking_rule(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    actors = _role_actors(client, register_user)
    by_role = {actor[0]: actor for actor in actors}

    mda_jwt = by_role["master_data_admin"][2]

    for role in ("inventory_user", "master_data_admin", "system_admin"):
        _, phone, jwt_headers, price_expected, cost_expected = by_role[role]
        suffix = role[:4]
        code = f"MW05-{suffix.upper()}"
        barcode = f"MW05{suffix.upper()}"
        commercial_fields = (
            {}
            if role == "inventory_user"
            else {
                "chargeable": True,
                "unit_price_minor": 12345,
                "gst_rate_bp": 1800,
                "hsn_sac": "8481",
            }
        )
        created = client.post(
            "/v1/materials",
            json={
                "code": code,
                "name": f"{code} part",
                "unit": "pcs",
                "barcode": barcode,
                **commercial_fields,
            },
            headers={**jwt_headers, "Idempotency-Key": f"mw05-{suffix}-create"},
        )
        assert created.status_code == 201, (role, created.text)
        body = created.json()
        assert body["price_visible"] is price_expected, (role, body)
        assert body["cost_visible"] is cost_expected, (role, body)
        material_id = body["id"]
        if role == "inventory_user":
            # Commercial fields stay untouched by inventory_user; an admin
            # sets them, then the stock-field edit response still honours the
            # masking flags.
            assert body["unit_price_minor"] == 0
            assert body["gst_rate_bp"] is None
            admin_patch = client.patch(
                f"/v1/materials/{material_id}",
                json={
                    "chargeable": True,
                    "unit_price_minor": 12345,
                    "gst_rate_bp": 1800,
                    "hsn_sac": "8481",
                },
                headers={**mda_jwt, "Idempotency-Key": "mw05-inv-admin-price"},
            )
            assert admin_patch.status_code == 200, admin_patch.text
            assert admin_patch.json()["unit_price_minor"] == 12345
        else:
            assert body["unit_price_minor"] == 12345, (role, body)
            assert body["gst_rate_bp"] == 1800, (role, body)

        patched = client.patch(
            f"/v1/materials/{material_id}",
            json={"name": f"{code} renamed"},
            headers={**jwt_headers, "Idempotency-Key": f"mw05-{suffix}-patch"},
        )
        assert patched.status_code == 200, (role, patched.text)
        patched_body = patched.json()
        assert patched_body["price_visible"] is price_expected, (role, patched_body)
        assert patched_body["cost_visible"] is cost_expected, (role, patched_body)
        assert patched_body["unit_price_minor"] == 12345, (role, patched_body)

        image = client.put(
            f"/v1/materials/{material_id}/image",
            files={"file": ("part.png", image_bytes("PNG"), "image/png")},
            headers=jwt_headers,
        )
        assert image.status_code == 200, (role, image.text)
        image_body = image.json()
        assert image_body["price_visible"] is price_expected, (role, image_body)
        assert image_body["cost_visible"] is cost_expected, (role, image_body)
        assert image_body["unit_price_minor"] == 12345, (role, image_body)

    # Roles outside INVENTORY_ROLES cannot create material.
    for role in ("field_visitor", "website_admin", "reporting_manager"):
        _, _, jwt_headers, _, _ = by_role[role]
        denied = client.post(
            "/v1/materials",
            json={
                "code": f"DENY-{role[:4]}",
                "name": "Denied",
                "unit": "pcs",
            },
            headers={**jwt_headers, "Idempotency-Key": f"mw05-deny-{role[:4]}"},
        )
        assert denied.status_code == 403, (role, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"

    # Audit snapshots keep raw stored values; read-side masking happens in
    # the future MW-11/MW-14 audit endpoints.
    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "material.updated")
        ).all()
    assert len(audits) >= 4
    for row in audits:
        assert row.after["unit_price_minor"] == 12345
        assert row.after["gst_rate_bp"] == 1800


def test_non_material_master_payloads_do_not_leak_pricing(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    _install_workload(client)
    priced = _priced_material(client)
    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="Inventory User",
        roles=("inventory_user",),
        key="mw05-leak-inv",
    )

    # Location + zero-price material for movement/hold/report flows.
    location = client.post(
        "/v1/stock-locations",
        json={"code": "MW05-LOC", "name": "MW05 Store", "kind": "stores"},
        headers={**_service_headers(ADMIN_PHONE), "Idempotency-Key": "mw05-loc"},
    )
    assert location.status_code == 201, location.text
    location_id = location.json()["id"]
    movement_material = client.post(
        "/v1/materials",
        json={
            "code": "MW05-MOVE",
            "name": "MW05 movement part",
            "unit": "pcs",
            "default_location_id": location_id,
        },
        headers={
            **_service_headers(ADMIN_PHONE),
            "Idempotency-Key": "mw05-move-material",
        },
    )
    assert movement_material.status_code == 201, movement_material.text
    movement_material_id = movement_material.json()["id"]

    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw05-t"
    )
    seeded = seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        movement_material_id,
        quantity=5,
        key="mw05-stock",
    )
    assert seeded["id"]

    added = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": movement_material_id,
            "transaction_type": "used",
            "quantity": 1,
            "reason": "Used during visit",
        },
        headers={**mobile_headers, "Idempotency-Key": "mw05-txn"},
    )
    assert added.status_code == 201, added.text
    txn_id = added.json()["id"]

    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": movement_material_id,
            "location_id": location_id,
            "quantity": 1,
            "source_type": "manual",
        },
        headers={**inventory_jwt, "Idempotency-Key": "mw05-hold"},
    )
    assert hold.status_code == 201, hold.text

    forbidden_keys = ("unit_price_minor", "gst_rate_bp", "cost_price_minor")

    # Ticket material line payload.
    ticket_materials = client.get(
        f"/v1/tickets/{ticket['id']}/materials", headers=mobile_headers
    )
    assert ticket_materials.status_code == 200, ticket_materials.text
    for item in ticket_materials.json()["items"]:
        for key in forbidden_keys:
            assert key not in item, item

    # Transaction list/detail.
    transactions = client.get(
        "/v1/inventory/transactions", headers=headers
    )
    assert transactions.status_code == 200, transactions.text
    for item in transactions.json()["items"]:
        for key in forbidden_keys:
            assert key not in item, item
    txn_detail = client.get(
        f"/v1/inventory/transactions/{txn_id}", headers=headers
    )
    assert txn_detail.status_code == 200, txn_detail.text
    for key in forbidden_keys:
        assert key not in txn_detail.json()

    # Availability / balances / holds.
    availability = client.get(
        "/v1/inventory/availability", headers=headers
    )
    assert availability.status_code == 200, availability.text
    for item in availability.json()["items"]:
        for key in forbidden_keys:
            assert key not in item, item
    balances = client.get("/v1/inventory/balances", headers=headers)
    assert balances.status_code == 200, balances.text
    for item in balances.json()["items"]:
        for key in forbidden_keys:
            assert key not in item, item
    holds = client.get("/v1/inventory/holds", headers=headers)
    assert holds.status_code == 200, holds.text
    for item in holds.json()["items"]:
        for key in forbidden_keys:
            assert key not in item, item

    # Reports and exports (JSON + CSV).
    report = client.get("/v1/reports/materials", headers=headers)
    assert report.status_code == 200, report.text
    report_items = report.json()["items"]
    assert report_items, report.text
    for item in report_items:
        for key in forbidden_keys:
            assert key not in item, item
    export_json = client.get(
        "/v1/exports/materials", params={"format": "json"}, headers=headers
    )
    assert export_json.status_code == 200, export_json.text
    for item in export_json.json()["items"]:
        for key in forbidden_keys:
            assert key not in item, item
    export_csv = client.get("/v1/exports/materials", headers=headers)
    assert export_csv.status_code == 200, export_csv.text
    header = export_csv.text.splitlines()[0]
    for key in forbidden_keys:
        assert key not in header, header

    # Priced material itself is visible to admin/inventory with values, but
    # the commercial register carries only commercial document totals.
    _draft_quote(
        client, headers, approved_centre, mobile_headers, key="mw05-quote"
    )
    register = client.get("/v1/commercial/register", headers=headers)
    assert register.status_code == 200, register.text
    for item in register.json()["items"]:
        for key in forbidden_keys:
            assert key not in item, item

    _ = (priced["id"], MOBILE_PHONE)
