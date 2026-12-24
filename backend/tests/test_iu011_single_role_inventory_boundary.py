"""IU-011: isolated single-role Inventory boundary evidence.

The QA account reported for the single-role inventory check held both
``field_visitor`` and ``inventory_user``. Because ``requireRole`` /
``require_roles`` accept any matching role, a dual-role session cannot prove
either the inventory_user-only allowance or the field_visitor-only denial.
This module explicitly asserts:

* the test identities carry exactly the requested role claim;
* inventory_user-only can use inventory management/ledger/mutation endpoints;
* field_visitor-only keeps the scoped read endpoints permitted by the approved
  role matrix (materials/availability/stock-locations with pricing masked) but
  is denied ledger, summary, hold, receipt, transfer, count and mutation
  endpoints;
* a dual-role account passes inventory checks because of the union of roles,
  documenting why it is not valid single-role UAT evidence.

SQLite-backed; no PostgreSQL or product-policy change is involved.
"""

from __future__ import annotations

from sqlalchemy import select

from app.db.models import Role, User, UserRole
from app.services import auth as auth_service
from tests.conftest import ADMIN_PHONE, DASHBOARD_PASSWORD
from tests.test_mw13_security import _service_headers

INVENTORY_ONLY_PHONE = "+919700000311"
FIELD_ONLY_PHONE = "+919700000312"
DUAL_ROLE_PHONE = "+919700000313"
MATERIAL_BARCODE = "IU01100001"


def _role_codes(client, phone: str) -> list[str]:
    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.execute(
            select(Role.code)
            .join(UserRole, UserRole.role_id == Role.id)
            .join(User, User.id == UserRole.user_id)
            .where(User.phone == phone)
        ).scalars().all()
    return sorted(rows)


def _register_account(
    client,
    register_user,
    *,
    phone: str,
    name: str,
    roles: tuple[str, ...],
    key: str,
    exact: bool = True,
) -> dict[str, str]:
    """Register an account and (optionally) normalize its DB role set."""

    register_user(phone=phone, name=name, key=key)
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        assert user is not None
        auth_service.set_password(db, user, DASHBOARD_PASSWORD)
        if exact:
            # Registration grants field_visitor implicitly. Remove it when the
            # requested single-role identity is not field_visitor.
            requested = set(roles)
            current = db.execute(
                select(UserRole, Role.code)
                .join(Role, Role.id == UserRole.role_id)
                .where(UserRole.user_id == user.id)
            ).all()
            for link, code in current:
                if code not in requested:
                    db.delete(link)
            db.flush()
        for role in roles:
            auth_service.ensure_role(db, user, role)
        db.commit()

    login = client.post(
        "/v1/auth/login",
        json={"phone": phone, "password": DASHBOARD_PASSWORD},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _create_priced_material(client) -> dict:
    response = client.post(
        "/v1/materials",
        json={
            "code": "IU011-BOUNDARY",
            "name": "IU011 boundary part",
            "unit": "pcs",
            "chargeable": True,
            "unit_price_minor": 12345,
            "gst_rate_bp": 1800,
            "hsn_sac": "8481",
            "barcode": MATERIAL_BARCODE,
        },
        headers={
            **_service_headers(ADMIN_PHONE),
            "Idempotency-Key": "iu011-material",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_isolated_accounts_have_exact_role_claims(
    client, approved_centre, register_user
) -> None:
    _register_account(
        client,
        register_user,
        phone=INVENTORY_ONLY_PHONE,
        name="Inventory Only",
        roles=("inventory_user",),
        key="iu011-inventory",
    )
    _register_account(
        client,
        register_user,
        phone=FIELD_ONLY_PHONE,
        name="Field Only",
        roles=("field_visitor",),
        key="iu011-field",
    )
    _register_account(
        client,
        register_user,
        phone=DUAL_ROLE_PHONE,
        name="Dual Role",
        roles=("inventory_user",),
        key="iu011-dual",
        exact=False,
    )

    assert _role_codes(client, INVENTORY_ONLY_PHONE) == ["inventory_user"]
    assert _role_codes(client, FIELD_ONLY_PHONE) == ["field_visitor"]
    assert _role_codes(client, DUAL_ROLE_PHONE) == [
        "field_visitor",
        "inventory_user",
    ]


def test_inventory_user_only_can_use_inventory_management_endpoints(
    client, approved_centre, register_user
) -> None:
    inventory_headers = _register_account(
        client,
        register_user,
        phone=INVENTORY_ONLY_PHONE,
        name="Inventory Only",
        roles=("inventory_user",),
        key="iu011-inventory",
    )
    material = _create_priced_material(client)

    allowed_reads = [
        "/v1/materials",
        f"/v1/materials/{material['id']}",
        f"/v1/materials/by-barcode/{MATERIAL_BARCODE}",
        "/v1/stock-locations",
        "/v1/inventory/availability",
        "/v1/inventory/transactions",
        "/v1/inventory/stock-summary",
        "/v1/inventory/balances",
        "/v1/inventory/holds",
        "/v1/inventory/pending-summary",
        "/v1/inventory/receipts",
        "/v1/inventory/transfers",
    ]
    for path in allowed_reads:
        response = client.get(path, headers=inventory_headers)
        assert response.status_code == 200, (path, response.text)

    listed = client.get("/v1/materials", headers=inventory_headers)
    row = next(
        item for item in listed.json()["items"] if item["id"] == material["id"]
    )
    assert row["price_visible"] is True
    assert row["cost_visible"] is False
    assert row["unit_price_minor"] == 12345

    created = client.post(
        "/v1/materials",
        json={"code": "IU011-USER-CREATE", "name": "Created by inventory", "unit": "pcs"},
        headers={
            **inventory_headers,
            "Idempotency-Key": "iu011-inventory-create",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["code"] == "IU011-USER-CREATE"

    updated = client.patch(
        f"/v1/materials/{material['id']}",
        json={"name": "IU011 renamed"},
        headers={
            **inventory_headers,
            "Idempotency-Key": "iu011-inventory-patch",
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["name"] == "IU011 renamed"


def test_field_visitor_only_has_scoped_reads_but_no_inventory_management(
    client, approved_centre, register_user
) -> None:
    field_headers = _register_account(
        client,
        register_user,
        phone=FIELD_ONLY_PHONE,
        name="Field Only",
        roles=("field_visitor",),
        key="iu011-field",
    )
    material = _create_priced_material(client)

    # Permitted by the approved matrix: scoped materials/availability/location
    # reads, with commercial pricing/cost masked for field_visitor.
    listed = client.get("/v1/materials", headers=field_headers)
    assert listed.status_code == 200, listed.text
    row = next(
        item for item in listed.json()["items"] if item["id"] == material["id"]
    )
    assert row["price_visible"] is False
    assert row["cost_visible"] is False
    assert row["unit_price_minor"] is None
    assert row["gst_rate_bp"] is None
    for path in (
        f"/v1/materials/{material['id']}",
        f"/v1/materials/by-barcode/{MATERIAL_BARCODE}",
        "/v1/stock-locations",
        "/v1/inventory/availability",
    ):
        response = client.get(path, headers=field_headers)
        assert response.status_code == 200, (path, response.text)

    # Inventory management/ledger/summary endpoints remain denied.
    denied_reads = [
        "/v1/inventory/transactions",
        "/v1/inventory/stock-summary",
        "/v1/inventory/balances",
        "/v1/inventory/holds",
        "/v1/inventory/pending-summary",
        "/v1/inventory/receipts",
        "/v1/inventory/transfers",
        "/v1/inventory/counts",
    ]
    for path in denied_reads:
        response = client.get(path, headers=field_headers)
        assert response.status_code == 403, (path, response.text)
        assert response.json()["code"] == "FORBIDDEN", (path, response.json())

    denied_create = client.post(
        "/v1/materials",
        json={"code": "IU011-FIELD-DENY", "name": "Denied", "unit": "pcs"},
        headers={**field_headers, "Idempotency-Key": "iu011-field-create"},
    )
    assert denied_create.status_code == 403, denied_create.text
    assert denied_create.json()["code"] == "FORBIDDEN"

    denied_patch = client.patch(
        f"/v1/materials/{material['id']}",
        json={"name": "Denied edit"},
        headers={**field_headers, "Idempotency-Key": "iu011-field-patch"},
    )
    assert denied_patch.status_code == 403, denied_patch.text
    assert denied_patch.json()["code"] == "FORBIDDEN"


def test_dual_role_account_passes_inventory_check_so_is_not_single_role_proof(
    client, approved_centre, register_user
) -> None:
    dual_headers = _register_account(
        client,
        register_user,
        phone=DUAL_ROLE_PHONE,
        name="Dual Role",
        roles=("inventory_user",),
        key="iu011-dual",
        exact=False,
    )
    assert _role_codes(client, DUAL_ROLE_PHONE) == [
        "field_visitor",
        "inventory_user",
    ]

    # The union passes the inventory gate because inventory_user is present;
    # a pass under this identity cannot prove the field_visitor-only denial or
    # the inventory_user-only allowance.
    balances = client.get("/v1/inventory/balances", headers=dual_headers)
    assert balances.status_code == 200, balances.text
    materials = client.get("/v1/materials", headers=dual_headers)
    assert materials.status_code == 200, materials.text
    assert materials.json()["items"] == []
