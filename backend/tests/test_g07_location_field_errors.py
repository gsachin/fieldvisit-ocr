"""G07 / MDA-003: stock-location create returns structured link field errors.

The dashboard maps these `fields[]` entries inline next to the Engineer user /
Warehouse inputs, so the field names and the distinct malformed / inactive /
wrong-kind messages are a contract.
"""

from __future__ import annotations

from sqlalchemy import select

from app.db.models import User, UserStatus
from tests.conftest import ADMIN_PHONE, MOBILE_PHONE, SERVICE_KEY

ADMIN_HEADERS = {
    "X-Service-Key": SERVICE_KEY,
    "X-Actor-Phone": ADMIN_PHONE,
}


def _post(client, key: str, **overrides):
    body = {"code": f"G07-{key}", "name": key, "kind": "stores", **overrides}
    return client.post(
        "/v1/stock-locations",
        json=body,
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )


def _field_messages(response) -> dict[str, str]:
    return {
        item["field"]: item["message"] for item in response.json().get("fields", [])
    }


def test_malformed_link_ids_return_structured_field_errors(
    client, register_user, grant_role
):
    register_user(phone=ADMIN_PHONE, name="G07 Admin", key="g07-admin")
    grant_role(ADMIN_PHONE, "inventory_user")
    bad_user = _post(client, "bad-user", kind="engineer", user_id="not-a-uuid")
    assert bad_user.status_code == 422, bad_user.text
    assert bad_user.json()["code"] == "VALIDATION_FAILED"
    user_fields = _field_messages(bad_user)
    assert "user_id" in user_fields
    assert "valid UUID" in user_fields["user_id"]

    bad_warehouse = _post(
        client, "bad-store", kind="van", warehouse_location_id="abc"
    )
    assert bad_warehouse.status_code == 422, bad_warehouse.text
    store_fields = _field_messages(bad_warehouse)
    assert "warehouse_location_id" in store_fields
    assert "valid UUID" in store_fields["warehouse_location_id"]


def test_inactive_and_wrong_kind_links_return_distinct_field_errors(
    client, mobile_user, register_user, grant_role
):
    register_user(phone=ADMIN_PHONE, name="G07 Admin", key="g07-admin-2")
    grant_role(ADMIN_PHONE, "inventory_user")
    factory = client.app.state.session_factory
    with factory() as db:
        mobile = db.scalar(select(User).where(User.phone == MOBILE_PHONE))
        assert mobile is not None
        mobile_id = str(mobile.id)

    store = _post(client, "active-store", kind="stores")
    assert store.status_code == 201, store.text
    engineer = _post(
        client, "active-engineer", kind="engineer", user_id=mobile_id
    )
    assert engineer.status_code == 201, engineer.text

    wrong_kind = _post(
        client,
        "wrong-kind",
        kind="van",
        warehouse_location_id=engineer.json()["id"],
    )
    assert wrong_kind.status_code == 422, wrong_kind.text
    assert _field_messages(wrong_kind) == {
        "warehouse_location_id": "Choose an active stores location."
    }

    with factory() as db:
        mobile = db.scalar(select(User).where(User.phone == MOBILE_PHONE))
        assert mobile is not None
        mobile.status = UserStatus.SUSPENDED
        db.commit()

    inactive = _post(
        client, "inactive-user", kind="engineer", user_id=mobile_id
    )
    assert inactive.status_code == 422, inactive.text
    assert _field_messages(inactive) == {"user_id": "Choose an active user."}
