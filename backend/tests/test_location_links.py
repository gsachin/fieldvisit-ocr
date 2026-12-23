"""R-05: location links and field-visitor kit visibility."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select

from app.db.models import User
from app.services import auth as auth_service
from tests.conftest import (
    ADMIN_PHONE,
    DASHBOARD_PASSWORD,
    MOBILE_PHONE,
    SERVICE_KEY,
)
from tests.step5_support import approve_material, in_progress_ticket

ADMIN_HEADERS = {
    "X-Service-Key": SERVICE_KEY,
    "X-Actor-Phone": ADMIN_PHONE,
}


def _login_headers(client, phone: str) -> dict[str, str]:
    response = client.post(
        "/v1/auth/login",
        json={"phone": phone, "password": DASHBOARD_PASSWORD},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _user_id(client, phone: str) -> str:
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        assert user is not None
        return str(user.id)


def _location(client, *, code: str, kind: str, key: str, **extra: Any):
    return client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": kind, **extra},
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )


def _stock(
    client,
    headers,
    mobile_headers,
    ticket_id: str,
    material_id: str,
    location_id: str,
    *,
    quantity: int,
    key: str,
) -> None:
    proposed = client.post(
        f"/v1/tickets/{ticket_id}/materials",
        json={
            "material_id": material_id,
            "transaction_type": "returned",
            "quantity": quantity,
            "location_id": location_id,
        },
        headers={**mobile_headers, "Idempotency-Key": key},
    )
    assert proposed.status_code == 201, proposed.text
    approve_material(
        client, headers, proposed.json()["id"], key=f"{key}-approve"
    )


def test_location_link_validation(
    client, headers, approved_centre, mobile_user
):
    engineer_id = _user_id(client, MOBILE_PHONE)

    no_user = _location(client, code="ENG-NO-USER", kind="engineer", key="eng-bad")
    assert no_user.status_code == 422, no_user.text
    assert no_user.json()["fields"][0]["field"] == "user_id"

    engineer = _location(
        client,
        code="ENG-1",
        kind="engineer",
        key="eng-1",
        user_id=engineer_id,
    )
    assert engineer.status_code == 201, engineer.text
    assert engineer.json()["user_id"] == engineer_id

    store = _location(client, code="STORE-1", kind="stores", key="store-1")
    assert store.status_code == 201, store.text

    no_store = _location(client, code="VAN-NO-STORE", kind="van", key="van-bad")
    assert no_store.status_code == 422, no_store.text
    assert no_store.json()["fields"][0]["field"] == "warehouse_location_id"

    wrong_store = _location(
        client,
        code="VAN-WRONG",
        kind="van",
        key="van-wrong",
        warehouse_location_id=engineer.json()["id"],
    )
    assert wrong_store.status_code == 422, wrong_store.text

    van = _location(
        client,
        code="VAN-1",
        kind="van",
        key="van-1",
        warehouse_location_id=store.json()["id"],
    )
    assert van.status_code == 201, van.text
    assert van.json()["warehouse_location_id"] == store.json()["id"]

    store_with_user = _location(
        client,
        code="STORE-USER",
        kind="stores",
        key="store-user",
        user_id=engineer_id,
    )
    assert store_with_user.status_code == 422, store_with_user.text

    invalid_kind_change = client.patch(
        f"/v1/stock-locations/{engineer.json()['id']}",
        json={"kind": "stores"},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "eng-to-store-bad"},
    )
    assert invalid_kind_change.status_code == 422, invalid_kind_change.text

    cleared = client.patch(
        f"/v1/stock-locations/{engineer.json()['id']}",
        json={"kind": "stores", "user_id": None},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "eng-to-store-ok"},
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["kind"] == "stores"
    assert cleared.json()["user_id"] is None


def test_field_visitor_sees_only_their_kit(
    client, headers, approved_centre, mobile_headers
):
    field_user_id = _user_id(client, MOBILE_PHONE)

    store = _location(client, code="VIS-STORE", kind="stores", key="vis-store")
    assert store.status_code == 201, store.text
    kit = _location(
        client,
        code="VIS-KIT",
        kind="engineer",
        key="vis-kit",
        user_id=field_user_id,
    )
    assert kit.status_code == 201, kit.text

    material = client.post(
        "/v1/materials",
        json={
            "code": "VIS-M1",
            "name": "Visible part",
            "unit": "pcs",
            "barcode": "VIS-BC-1",
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": "vis-material"},
    )
    assert material.status_code == 201, material.text

    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="vis-ticket"
    )
    _stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material.json()["id"],
        kit.json()["id"],
        quantity=5,
        key="vis-kit-stock",
    )
    _stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material.json()["id"],
        store.json()["id"],
        quantity=7,
        key="vis-store-stock",
    )

    kit_view = client.get(
        "/v1/inventory/availability",
        params={"material_id": material.json()["id"]},
        headers=mobile_headers,
    )
    assert kit_view.status_code == 200, kit_view.text
    items = kit_view.json()["items"]
    assert {item["location_id"] for item in items} == {kit.json()["id"]}
    assert items[0]["on_hand"] == 5

    denied = client.get(
        "/v1/inventory/availability",
        params={
            "material_id": material.json()["id"],
            "location_id": store.json()["id"],
        },
        headers=mobile_headers,
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "FORBIDDEN"

    scan = client.get("/v1/materials/by-barcode/VIS-BC-1", headers=mobile_headers)
    assert scan.status_code == 200, scan.text
    assert {item["location_id"] for item in scan.json()["availability"]} == {
        kit.json()["id"]
    }

    factory = client.app.state.session_factory
    with factory() as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin is not None
        auth_service.set_password(db, admin, DASHBOARD_PASSWORD)
    admin_headers = _login_headers(client, ADMIN_PHONE)
    all_view = client.get(
        "/v1/inventory/availability",
        params={"material_id": material.json()["id"]},
        headers=admin_headers,
    )
    assert all_view.status_code == 200, all_view.text
    assert {item["location_id"] for item in all_view.json()["items"]} == {
        kit.json()["id"],
        store.json()["id"],
    }


def test_duplicate_active_engineer_kit_is_rejected(
    client, headers, approved_centre, mobile_user
):
    """MDA-013: one active Engineer kit per user; inactive history allowed."""
    engineer_id = _user_id(client, MOBILE_PHONE)

    first = _location(
        client,
        code="ENG-DUP-1",
        kind="engineer",
        key="eng-dup-1",
        user_id=engineer_id,
    )
    assert first.status_code == 201, first.text

    second = _location(
        client,
        code="ENG-DUP-2",
        kind="engineer",
        key="eng-dup-2",
        user_id=engineer_id,
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "ENGINEER_KIT_ALREADY_EXISTS"

    # Inactive historical kits may still exist for the engineer.
    historical = _location(
        client,
        code="ENG-DUP-OLD",
        kind="engineer",
        key="eng-dup-old",
        user_id=engineer_id,
        active=False,
    )
    assert historical.status_code == 201, historical.text

    # Deactivate the active kit, then a replacement active kit is allowed.
    deactivated = client.patch(
        f"/v1/stock-locations/{first.json()['id']}",
        json={"active": False},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "eng-dup-deactivate"},
    )
    assert deactivated.status_code == 200, deactivated.text

    replacement = _location(
        client,
        code="ENG-DUP-2",
        kind="engineer",
        key="eng-dup-2b",
        user_id=engineer_id,
    )
    assert replacement.status_code == 201, replacement.text

    # Reactivating another kit (including the historical one) conflicts.
    reactivate_old = client.patch(
        f"/v1/stock-locations/{first.json()['id']}",
        json={"active": True},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "eng-dup-reactivate-old"},
    )
    assert reactivate_old.status_code == 409, reactivate_old.text
    assert reactivate_old.json()["code"] == "ENGINEER_KIT_ALREADY_EXISTS"

    reactivate_hist = client.patch(
        f"/v1/stock-locations/{historical.json()['id']}",
        json={"active": True},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "eng-dup-reactivate-hist"},
    )
    assert reactivate_hist.status_code == 409, reactivate_hist.text
    assert reactivate_hist.json()["code"] == "ENGINEER_KIT_ALREADY_EXISTS"

    # Changing another active location to link the same engineer also fails.
    store = _location(client, code="ENG-DUP-STORE", kind="stores", key="eng-dup-store")
    assert store.status_code == 201, store.text
    relink = client.patch(
        f"/v1/stock-locations/{store.json()['id']}",
        json={"kind": "engineer", "user_id": engineer_id},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "eng-dup-relink"},
    )
    assert relink.status_code == 409, relink.text
    assert relink.json()["code"] == "ENGINEER_KIT_ALREADY_EXISTS"
