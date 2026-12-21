"""MW-06 / DEC-02: commercial fields are editable only by master-data admins.

`inventory_user` maintains stock fields; any attempt to create/update
commercial fields (sale price, GST, HSN/SAC; future cost/chargeable) is
rejected with 403 ``COMMERCIAL_FIELD_FORBIDDEN`` using the resolved actor
(MW-13), never the service/workload transport.
"""

from __future__ import annotations

from sqlalchemy import select

from app.db.models import AuditLog, User
from tests.conftest import ADMIN_PHONE, FIELD_PHONE
from tests.test_mw13_security import (
    _install_workload,
    _login_existing,
    _register_and_login,
    _service_headers,
    _workload_headers,
)

INVENTORY_PHONE = "+919700000211"
WEBSITE_PHONE = "+919700000212"
MANAGER_PHONE = "+919700000213"


def _create_admin_material(client, code="MW06-MAT"):
    response = client.post(
        "/v1/materials",
        json={"code": code, "name": f"{code} part", "unit": "pcs"},
        headers={
            **_service_headers(ADMIN_PHONE),
            "Idempotency-Key": f"mw06-create-{code}",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_inventory_user_is_rejected_on_commercial_mutations(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    inventory_jwt, inventory_id = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="Inventory User",
        roles=("inventory_user",),
        key="mw06-inventory",
    )
    material = _create_admin_material(client)

    # Create with a commercial field is rejected on every transport mode.
    for mode, headers in (
        ("user_jwt", inventory_jwt),
        ("service_key_actor", _service_headers(INVENTORY_PHONE)),
        ("workload_actor", _workload_headers(INVENTORY_PHONE)),
    ):
        denied = client.post(
            "/v1/materials",
            json={
                "code": f"MW06-DENY-{mode[:4]}",
                "name": "Denied commercial create",
                "unit": "pcs",
                "unit_price_minor": 100,
            },
            headers={**headers, "Idempotency-Key": f"mw06-deny-{mode}"},
        )
        assert denied.status_code == 403, (mode, denied.text)
        payload = denied.json()
        assert payload["code"] == "COMMERCIAL_FIELD_FORBIDDEN", (mode, payload)
        assert [row["field"] for row in payload["fields"]] == [
            "unit_price_minor"
        ], (mode, payload)

    # PATCH with multiple commercial fields lists each restricted field.
    denied_patch = client.patch(
        f"/v1/materials/{material['id']}",
        json={
            "name": "Attempted commercial edit",
            "unit_price_minor": 12345,
            "gst_rate_bp": 1800,
            "hsn_sac": "8481",
        },
        headers={**inventory_jwt, "Idempotency-Key": "mw06-patch-denied"},
    )
    assert denied_patch.status_code == 403, denied_patch.text
    body = denied_patch.json()
    assert body["code"] == "COMMERCIAL_FIELD_FORBIDDEN"
    assert {row["field"] for row in body["fields"]} == {
        "unit_price_minor",
        "gst_rate_bp",
        "hsn_sac",
    }

    # Stock fields remain editable for inventory_user.
    allowed = client.patch(
        f"/v1/materials/{material['id']}",
        json={"name": "Stock rename", "minimum_level": 2, "serialised": False},
        headers={**inventory_jwt, "Idempotency-Key": "mw06-patch-stock"},
    )
    assert allowed.status_code == 200, allowed.text
    saved = allowed.json()
    assert saved["name"] == "Stock rename"
    assert saved["minimum_level"] == 2
    assert saved["unit_price_minor"] == 0
    assert saved["gst_rate_bp"] is None
    assert saved["price_visible"] is True
    assert saved["cost_visible"] is False

    # Create without commercial fields works for inventory_user.
    created = client.post(
        "/v1/materials",
        json={"code": "MW06-INV-OK", "name": "Stock only", "unit": "pcs"},
        headers={**inventory_jwt, "Idempotency-Key": "mw06-inv-create"},
    )
    assert created.status_code == 201, created.text
    assert created.json()["price_visible"] is True
    assert created.json()["cost_visible"] is False

    factory = client.app.state.session_factory
    with factory() as db:
        user = db.get(User, __import__("uuid").UUID(inventory_id))
        assert user is not None
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "material.created")
        ).all()
        assert all(row.actor_user_id is not None for row in audits)


def test_master_data_and_system_admin_can_edit_commercial_fields(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    material = _create_admin_material(client, code="MW06-ADMIN")
    admin_jwt = _login_existing(client, ADMIN_PHONE)

    patched = client.patch(
        f"/v1/materials/{material['id']}",
        json={
            "chargeable": True,
            "unit_price_minor": 12345,
            "gst_rate_bp": 1800,
            "hsn_sac": "8481",
        },
        headers={**admin_jwt, "Idempotency-Key": "mw06-admin-patch"},
    )
    assert patched.status_code == 200, patched.text
    body = patched.json()
    assert body["unit_price_minor"] == 12345
    assert body["gst_rate_bp"] == 1800
    assert body["hsn_sac"] == "8481"
    assert body["price_visible"] is True
    assert body["cost_visible"] is True

    # Workload identity resolves the admin actor and is allowed.
    created = client.post(
        "/v1/materials",
        json={
            "code": "MW06-WORKLOAD-ADMIN",
            "name": "Workload admin material",
            "unit": "pcs",
            "chargeable": True,
            "unit_price_minor": 5000,
            "gst_rate_bp": 1200,
        },
        headers={
            **_workload_headers(ADMIN_PHONE),
            "Idempotency-Key": "mw06-workload-create",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["unit_price_minor"] == 5000

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "material.updated")
        ).all()
    assert len(audits) == 1
    assert audits[0].before["unit_price_minor"] == 0
    assert audits[0].after["unit_price_minor"] == 12345
    assert audits[0].after["gst_rate_bp"] == 1800


def test_non_inventory_roles_cannot_mutate_materials(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    field_jwt = _login_existing(client, FIELD_PHONE)
    website_jwt, _ = _register_and_login(
        client, register_user, WEBSITE_PHONE, roles=("website_admin",), key="mw06-web"
    )
    manager_jwt, _ = _register_and_login(
        client,
        register_user,
        MANAGER_PHONE,
        roles=("reporting_manager",),
        key="mw06-rm",
    )
    material = _create_admin_material(client, code="MW06-NONINV")

    for label, headers in (
        ("field_visitor", field_jwt),
        ("website_admin", website_jwt),
        ("reporting_manager", manager_jwt),
    ):
        create = client.post(
            "/v1/materials",
            json={"code": f"MW06-NO-{label[:3]}", "name": "No", "unit": "pcs"},
            headers={**headers, "Idempotency-Key": f"mw06-no-{label}"},
        )
        assert create.status_code == 403, (label, create.text)
        assert create.json()["code"] == "FORBIDDEN"

        patch = client.patch(
            f"/v1/materials/{material['id']}",
            json={"name": "No"},
            headers={
                **headers,
                "Idempotency-Key": f"mw06-no-patch-{label}",
            },
        )
        assert patch.status_code == 403, (label, patch.text)
        assert patch.json()["code"] == "FORBIDDEN"

    # Missing actor under service/workload transport still fails closed.
    no_actor = client.patch(
        f"/v1/materials/{material['id']}",
        json={"name": "No actor"},
        headers={**_workload_headers(), "Idempotency-Key": "mw06-no-actor"},
    )
    assert no_actor.status_code == 401, no_actor.text
    assert no_actor.json()["code"] == "ACTOR_REQUIRED"
