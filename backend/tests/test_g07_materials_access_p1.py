"""MDA-143: materials beyond the first 200 rows stay reachable.

The materials admin list, detail and edit pages used to fetch
``/v1/materials?limit=200`` and search the response by ID, so a material
outside the first page showed "Material not found.".

Covers:

* ``GET /v1/materials`` keyset cursor paging reaches material 201+ without
  overlap or gaps and reports the filtered ``total_count``;
* ``GET /v1/materials/{material_id}`` reads one material directly;
* the direct read keeps the MW-05 pricing/cost masking rule and returns
  ``404 NOT_FOUND`` for an unknown ID.
"""

from __future__ import annotations

import uuid

from app.db.models import Material
from tests.conftest import ADMIN_PHONE, FIELD_PHONE, SERVICE_KEY


def _service_headers(phone: str) -> dict[str, str]:
    return {"X-Service-Key": SERVICE_KEY, "X-Actor-Phone": phone}


def _seed_materials(client, count: int) -> list[tuple[str, str, str]]:
    factory = client.app.state.session_factory
    with factory() as db:
        rows = [
            Material(
                code=f"MDA143-{index:03d}",
                name=f"MDA143 part {index:03d}",
                unit="pcs",
            )
            for index in range(1, count + 1)
        ]
        db.add_all(rows)
        db.commit()
        for row in rows:
            db.refresh(row)
        return [(str(row.id), row.code, row.name) for row in rows]


def _create_priced_material(client, headers, *, code: str) -> dict:
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": f"{code} priced part",
            "unit": "pcs",
            "chargeable": True,
            "unit_price_minor": 12345,
            "cost_price_minor": 8000,
            "gst_rate_bp": 1800,
            "hsn_sac": "8481",
        },
        headers={**headers, "Idempotency-Key": f"mda143-{code}"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_materials_cursor_paging_and_direct_read_reach_material_201(
    client, headers, approved_centre
):
    seeded = _seed_materials(client, 205)
    beyond_200 = seeded[-1]

    first = client.get(
        "/v1/materials",
        params={"limit": 200, "include_inactive": "true"},
        headers=headers,
    )
    assert first.status_code == 200, first.text
    first_body = first.json()
    assert len(first_body["items"]) == 200
    assert first_body["next_cursor"]
    assert first_body["total_count"] == 205

    second = client.get(
        "/v1/materials",
        params={
            "limit": 200,
            "include_inactive": "true",
            "cursor": first_body["next_cursor"],
        },
        headers=headers,
    )
    assert second.status_code == 200, second.text
    second_body = second.json()
    assert second_body["next_cursor"] is None
    assert second_body["total_count"] == 205
    assert len(second_body["items"]) == 5

    first_ids = [item["id"] for item in first_body["items"]]
    second_ids = [item["id"] for item in second_body["items"]]
    assert set(first_ids).isdisjoint(second_ids)
    assert set(first_ids + second_ids) == {material_id for material_id, _, _ in seeded}
    assert beyond_200[0] in second_ids

    # The 201st+ material opens by direct ID read instead of scanning the list.
    direct = client.get(f"/v1/materials/{beyond_200[0]}", headers=headers)
    assert direct.status_code == 200, direct.text
    direct_body = direct.json()
    assert direct_body["id"] == beyond_200[0]
    assert direct_body["code"] == beyond_200[1]
    assert direct_body["name"] == beyond_200[2]
    assert direct_body["price_visible"] is True
    assert direct_body["cost_visible"] is True

    # Search still reaches material 205 and reports its own filtered total.
    searched = client.get(
        "/v1/materials",
        params={"q": "MDA143 part 205", "include_inactive": "true"},
        headers=headers,
    )
    assert searched.status_code == 200, searched.text
    searched_body = searched.json()
    assert searched_body["total_count"] == 1
    assert [item["id"] for item in searched_body["items"]] == [beyond_200[0]]


def test_material_direct_read_masks_pricing_and_returns_404(
    client, headers, approved_centre, register_user, grant_role
):
    inventory_phone = "+919700000143"
    register_user(phone=inventory_phone, name="Inventory User", key="mda143-inv")
    grant_role(inventory_phone, "inventory_user")

    material = _create_priced_material(client, headers, code="MDA143-PRICED")
    material_id = material["id"]

    # Admin (master-data/system admin via the shared actor) sees price + cost.
    admin_read = client.get(f"/v1/materials/{material_id}", headers=headers)
    assert admin_read.status_code == 200, admin_read.text
    admin_body = admin_read.json()
    assert admin_body["price_visible"] is True
    assert admin_body["cost_visible"] is True
    assert admin_body["unit_price_minor"] == 12345
    assert admin_body["gst_rate_bp"] == 1800
    assert admin_body["cost_price_minor"] == 8000

    # Inventory user sees sale price/GST but cost/valuation stays masked.
    inventory_read = client.get(
        f"/v1/materials/{material_id}", headers=_service_headers(inventory_phone)
    )
    assert inventory_read.status_code == 200, inventory_read.text
    inventory_body = inventory_read.json()
    assert inventory_body["price_visible"] is True
    assert inventory_body["cost_visible"] is False
    assert inventory_body["unit_price_minor"] == 12345
    assert inventory_body["cost_price_minor"] is None
    assert inventory_body["stock_value_minor"] is None

    # Field visitor sees neither sale price nor cost.
    field_read = client.get(
        f"/v1/materials/{material_id}", headers=_service_headers(FIELD_PHONE)
    )
    assert field_read.status_code == 200, field_read.text
    field_body = field_read.json()
    assert field_body["price_visible"] is False
    assert field_body["cost_visible"] is False
    assert field_body["unit_price_minor"] is None
    assert field_body["gst_rate_bp"] is None
    assert field_body["cost_price_minor"] is None

    # Unknown ID is a clean 404; no raw storage keys are exposed.
    missing = client.get(f"/v1/materials/{uuid.uuid4()}", headers=headers)
    assert missing.status_code == 404, missing.text
    assert missing.json()["code"] == "NOT_FOUND"
    assert "image_storage_key" not in admin_body
