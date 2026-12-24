"""MW-13 security regression suite.

Covers the security invariant across identity modes and modules:

* service/workload transport alone grants no role or record scope; an actor is
  required on every user-serving route (fail closed with ACTOR_REQUIRED);
* for the same user, a user JWT, a service-key caller and a workload caller
  see identical role- and record-scoped data;
* mutations enforce the resolved actor's DB roles (including negative-stock
  override authority) and never an implicit service context;
* binary/download routes enforce record scope and return private/no-store
  nosniff headers;
* machine-only endpoints require the service credential and an explicit
  ``service:machine`` scope on workload tokens.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy import select

from app.db.models import User, UserStatus
from app.security.workload import WorkloadIdentityVerifier
from app.services import auth as auth_service
from tests.conftest import (
    ADMIN_PHONE,
    DASHBOARD_PASSWORD,
    FIELD_PHONE,
    MOBILE_PHONE,
    SERVICE_KEY,
)
from tests.image_fixtures import image_bytes
from tests.step5_support import add_material, in_progress_ticket
from tests.test_commercial_slice_c import _draft_quote

WORKLOAD_SECRET = "managed-workload-secret-at-least-32"
OTHER_FIELD_PHONE = "+919700000222"
INVENTORY_PHONE = "+919700000444"
MASTER_ONLY_PHONE = "+919700000555"


def _install_workload(client) -> None:
    client.app.state.workload_identity = WorkloadIdentityVerifier(
        WORKLOAD_SECRET, "anita-bff", "anita-api"
    )


def _workload_headers(
    actor: str | None = None,
    *,
    actor_header: str = "X-Actor-Id",
    scope: str | None = None,
    extra: dict[str, str] | None = None,
) -> dict[str, str]:
    now = datetime.now(timezone.utc)
    claims: dict[str, object] = {
        "sub": "dashboard-bff",
        "iss": "anita-bff",
        "aud": "anita-api",
        "iat": now,
        "exp": now + timedelta(minutes=5),
    }
    if scope:
        claims["scope"] = scope
    token = jwt.encode(claims, WORKLOAD_SECRET, algorithm="HS256")
    headers = {"Authorization": f"Bearer {token}"}
    if actor:
        headers[actor_header] = actor
    if extra:
        headers.update(extra)
    return headers


def _service_headers(
    actor_phone: str | None = None, *, extra: dict[str, str] | None = None
) -> dict[str, str]:
    headers = {"X-Service-Key": SERVICE_KEY}
    if actor_phone:
        headers["X-Actor-Phone"] = actor_phone
    if extra:
        headers.update(extra)
    return headers


def _login_existing(client, phone: str) -> dict[str, str]:
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        assert user is not None, phone
        auth_service.set_password(db, user, DASHBOARD_PASSWORD)
    login = client.post(
        "/v1/auth/login",
        json={"phone": phone, "password": DASHBOARD_PASSWORD},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _register_and_login(
    client,
    register_user,
    phone: str,
    *,
    name: str = "MW13 User",
    roles: tuple[str, ...] = (),
    key: str,
) -> tuple[dict[str, str], str]:
    register_user(phone=phone, name=name, key=key)
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        assert user is not None
        auth_service.set_password(db, user, DASHBOARD_PASSWORD)
        for role in roles:
            auth_service.ensure_role(db, user, role)
        user_id = str(user.id)
    login = client.post(
        "/v1/auth/login",
        json={"phone": phone, "password": DASHBOARD_PASSWORD},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}, user_id


def _service_type(client, code: str) -> dict:
    response = client.get("/v1/service-types", headers=_service_headers(ADMIN_PHONE))
    assert response.status_code == 200, response.text
    return next(item for item in response.json() if item["code"] == code)


def test_user_routes_fail_closed_without_an_actor(client, approved_centre) -> None:
    _install_workload(client)
    missing = str(uuid.uuid4())
    paths = [
        "/v1/tickets",
        f"/v1/tickets/{missing}",
        f"/v1/tickets/{missing}/materials",
        f"/v1/tickets/{missing}/verification",
        f"/v1/tickets/{missing}/service-report",
        f"/v1/tickets/{missing}/service-report/pdf",
        f"/v1/tickets/{missing}/attachments",
        "/v1/centres",
        f"/v1/centres/{approved_centre['id']}",
        f"/v1/centres/{approved_centre['id']}/contact-verification",
        "/v1/change-requests",
        f"/v1/change-requests/{missing}",
        "/v1/reports/visits",
        "/v1/reports/materials",
        "/v1/reports/options",
        "/v1/exports/visits",
        "/v1/exports/materials",
        "/v1/commercial/register",
        "/v1/commercial/approval-inbox",
        "/v1/commercial/finance-export",
        "/v1/commercial/outbox-report",
        "/v1/approval-rules",
        "/v1/approval-delegations",
        "/v1/inventory/transactions",
        f"/v1/inventory/transactions/{missing}",
        "/v1/inventory/balances",
        "/v1/inventory/holds",
        "/v1/inventory/availability",
        "/v1/materials",
        "/v1/materials/by-barcode/ABC123",
        f"/v1/materials/{missing}/image",
        "/v1/stock-locations",
        "/v1/equipment",
        f"/v1/equipment/{missing}",
        f"/v1/equipment/{missing}/history",
        "/v1/models",
        "/v1/service-types",
        "/v1/users",
        "/v1/teams",
        "/v1/admin/config",
        f"/v1/attachments/{missing}",
        f"/v1/attachments/{missing}/content",
        f"/v1/submissions/{missing}",
        f"/v1/submissions/{missing}/attachments",
        f"/v1/quotations/{missing}",
        f"/v1/quotations/{missing}/pdf",
        f"/v1/purchase-orders/{missing}",
    ]
    actor_modes = (
        ("workload", _workload_headers()),
        ("service_key", _service_headers()),
    )
    for mode, headers in actor_modes:
        for path in paths:
            response = client.get(path, headers=headers)
            assert response.status_code == 401, (mode, path, response.text)
            assert response.json()["code"] == "ACTOR_REQUIRED", (mode, path)

    mutation_modes = (
        ("workload", _workload_headers()),
        ("service_key", _service_headers()),
    )
    for mode, headers in mutation_modes:
        material = client.post(
            "/v1/materials",
            json={"code": "NOACTOR-1", "name": "No actor", "unit": "pcs"},
            headers={**headers, "Idempotency-Key": f"noactor-{mode}"},
        )
        assert material.status_code == 401, (mode, material.text)
        assert material.json()["code"] == "ACTOR_REQUIRED"
        service_type = client.post(
            "/v1/service-types",
            json={"code": "noactor_service", "label": "No actor"},
            headers=headers,
        )
        assert service_type.status_code == 401, (mode, service_type.text)
        assert service_type.json()["code"] == "ACTOR_REQUIRED"
        user_create = client.post(
            "/v1/users",
            json={"phone": "+919700009999", "name": "No Actor"},
            headers=headers,
        )
        assert user_create.status_code == 401, (mode, user_create.text)
        assert user_create.json()["code"] == "ACTOR_REQUIRED"


def test_invalid_inactive_and_mismatched_actors_are_rejected(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)

    unknown_phone = client.get(
        "/v1/tickets", headers=_service_headers("+919700009001")
    )
    assert unknown_phone.status_code == 404, unknown_phone.text
    assert unknown_phone.json()["code"] == "ACTOR_NOT_FOUND"

    unknown_id = client.get(
        "/v1/tickets", headers=_workload_headers(str(uuid.uuid4()))
    )
    assert unknown_id.status_code == 404, unknown_id.text
    assert unknown_id.json()["code"] == "ACTOR_NOT_FOUND"

    register_user(phone=OTHER_FIELD_PHONE, name="Suspended", key="mw13-suspended")
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == OTHER_FIELD_PHONE))
        assert user is not None
        user.status = UserStatus.SUSPENDED
        db.commit()
    suspended = client.get(
        "/v1/tickets", headers=_service_headers(OTHER_FIELD_PHONE)
    )
    assert suspended.status_code == 403, suspended.text
    assert suspended.json()["code"] == "FORBIDDEN"

    mismatch = client.get(
        "/v1/tickets",
        headers={
            **_service_headers(),
            "X-Actor-Phone": FIELD_PHONE,
            "X-Actor-Id": ADMIN_PHONE,
        },
    )
    assert mismatch.status_code == 400, mismatch.text
    assert mismatch.json()["code"] == "ACTOR_MISMATCH"

    # Actor UUID and phone headers must identify the same user.
    with factory() as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin is not None
        admin_id = str(admin.id)
    uuid_mismatch = client.get(
        "/v1/tickets",
        headers={
            **_workload_headers(admin_id),
            "X-Actor-Phone": FIELD_PHONE,
        },
    )
    assert uuid_mismatch.status_code == 400, uuid_mismatch.text
    assert uuid_mismatch.json()["code"] == "ACTOR_MISMATCH"


def test_same_user_sees_identical_scope_across_identity_modes(
    client,
    headers,
    approved_centre,
    mobile_headers,
    register_user,
    make_submission,
    extract_submission,
    make_proposal,
) -> None:
    _install_workload(client)
    field_jwt = _login_existing(client, FIELD_PHONE)
    other_jwt, _ = _register_and_login(
        client, register_user, OTHER_FIELD_PHONE, key="mw13-other"
    )
    admin_jwt = _login_existing(client, ADMIN_PHONE)
    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        roles=("inventory_user",),
        key="mw13-inventory",
    )

    bd = _service_type(client, "business_development")
    ticket_field = client.post(
        "/v1/tickets",
        json={
            "centre_id": approved_centre["id"],
            "service_type_id": bd["id"],
            "summary": "MW13 field ticket",
        },
        headers={**field_jwt, "Idempotency-Key": "mw13-t-field"},
    )
    assert ticket_field.status_code == 201, ticket_field.text
    ticket_field = ticket_field.json()
    ticket_other = client.post(
        "/v1/tickets",
        json={
            "centre_id": approved_centre["id"],
            "service_type_id": bd["id"],
            "summary": "MW13 other ticket",
        },
        headers={**other_jwt, "Idempotency-Key": "mw13-t-other"},
    )
    assert ticket_other.status_code == 201, ticket_other.text
    ticket_other = ticket_other.json()

    sub_field = make_submission(
        phone=FIELD_PHONE,
        message_id="wamid-mw13-field",
        key="mw13-sub-field",
    )
    extract_submission(sub_field["id"], phone=FIELD_PHONE, key="mw13-ext-field")
    proposal_field = make_proposal(
        sub_field["id"], phone=FIELD_PHONE, key="mw13-prop-field"
    )
    sub_other = make_submission(
        phone=OTHER_FIELD_PHONE,
        message_id="wamid-mw13-other",
        key="mw13-sub-other",
    )
    extract_submission(sub_other["id"], phone=OTHER_FIELD_PHONE, key="mw13-ext-other")
    proposal_other = make_proposal(
        sub_other["id"], phone=OTHER_FIELD_PHONE, key="mw13-prop-other"
    )

    _draft_quote(
        client, headers, approved_centre, mobile_headers, key="mw13-quote"
    )

    # Create a priced material for barcode/price masking checks.
    material = client.post(
        "/v1/materials",
        json={
            "code": "MW13-MAT-1",
            "name": "MW13 material",
            "unit": "pcs",
            "barcode": "MW130001",
            "chargeable": True,
            "unit_price_minor": 12345,
            "gst_rate_bp": 1800,
        },
        headers={
            **_workload_headers(ADMIN_PHONE),
            "Idempotency-Key": "mw13-material",
        },
    )
    assert material.status_code == 201, material.text
    material_id = material.json()["id"]

    def modes_for(phone: str, jwt_headers: dict[str, str]):
        return (
            ("user_jwt", jwt_headers),
            ("service_key_actor", _service_headers(phone)),
            ("workload_actor", _workload_headers(phone)),
        )

    def assert_identical(
        path: str,
        phone: str,
        jwt_headers: dict[str, str],
        expected_status: int = 200,
        ignore_keys: tuple[str, ...] = (),
    ) -> dict:
        results = []
        for mode, hdrs in modes_for(phone, jwt_headers):
            response = client.get(path, headers=hdrs)
            assert response.status_code == expected_status, (
                mode,
                path,
                response.text,
            )
            body = response.json()
            for key in ignore_keys:
                body.pop(key, None)
            results.append((mode, body))
        baseline_mode, baseline = results[0]
        if expected_status == 200:
            for mode, body in results[1:]:
                assert body == baseline, (path, baseline_mode, mode)
        else:
            # Error envelopes carry a per-request id; compare the error code.
            for mode, body in results[1:]:
                assert body.get("code") == baseline.get("code"), (
                    path,
                    baseline_mode,
                    mode,
                )
        return baseline

    # Tickets: field user sees only own; admin sees both.
    field_tickets = assert_identical("/v1/tickets", FIELD_PHONE, field_jwt)
    field_ids = {item["id"] for item in field_tickets["items"]}
    assert ticket_field["id"] in field_ids
    assert ticket_other["id"] not in field_ids
    assert_identical(
        f"/v1/tickets/{ticket_field['id']}", FIELD_PHONE, field_jwt
    )
    assert_identical(
        f"/v1/tickets/{ticket_other['id']}",
        FIELD_PHONE,
        field_jwt,
        expected_status=403,
    )
    admin_tickets = assert_identical("/v1/tickets", ADMIN_PHONE, admin_jwt)
    admin_ids = {item["id"] for item in admin_tickets["items"]}
    assert {ticket_field["id"], ticket_other["id"]} <= admin_ids

    # Change requests: non-approver sees own only; admin sees all.
    field_crs = assert_identical("/v1/change-requests", FIELD_PHONE, field_jwt)
    field_cr_ids = {item["id"] for item in field_crs["items"]}
    assert proposal_field["id"] in field_cr_ids
    assert proposal_other["id"] not in field_cr_ids
    assert_identical(
        f"/v1/change-requests/{proposal_field['id']}", FIELD_PHONE, field_jwt
    )
    assert_identical(
        f"/v1/change-requests/{proposal_other['id']}",
        FIELD_PHONE,
        field_jwt,
        expected_status=403,
    )
    admin_crs = assert_identical("/v1/change-requests", ADMIN_PHONE, admin_jwt)
    admin_cr_ids = {item["id"] for item in admin_crs["items"]}
    assert {proposal_field["id"], proposal_other["id"]} <= admin_cr_ids

    # Centres master read.
    assert_identical("/v1/centres", FIELD_PHONE, field_jwt)

    # Reports + exports: non-admin sees own tickets only; admin sees all.
    field_report = assert_identical("/v1/reports/visits", FIELD_PHONE, field_jwt)
    report_codes = {item["ticket_code"] for item in field_report["items"]}
    assert ticket_field["code"] in report_codes
    assert ticket_other["code"] not in report_codes
    admin_report = assert_identical("/v1/reports/visits", ADMIN_PHONE, admin_jwt)
    admin_codes = {item["ticket_code"] for item in admin_report["items"]}
    assert {ticket_field["code"], ticket_other["code"]} <= admin_codes

    field_export = assert_identical(
        "/v1/exports/visits?format=json", FIELD_PHONE, field_jwt
    )
    export_codes = {item["ticket_code"] for item in field_export["items"]}
    assert ticket_field["code"] in export_codes
    assert ticket_other["code"] not in export_codes
    admin_export = assert_identical(
        "/v1/exports/visits?format=json", ADMIN_PHONE, admin_jwt
    )
    admin_export_codes = {item["ticket_code"] for item in admin_export["items"]}
    assert {ticket_field["code"], ticket_other["code"]} <= admin_export_codes

    # Commercial register: quote owner sees own row, another field user
    # sees none, admin sees the row — identically across identity modes.
    # The quote belongs to MOBILE_PHONE's ticket from _draft_quote.
    mobile_jwt = _login_existing(client, MOBILE_PHONE)
    mobile_register = assert_identical(
        "/v1/commercial/register", MOBILE_PHONE, mobile_jwt
    )
    assert len(mobile_register["items"]) == 1
    field_register = assert_identical(
        "/v1/commercial/register", FIELD_PHONE, field_jwt
    )
    assert field_register["items"] == []
    admin_register = assert_identical(
        "/v1/commercial/register", ADMIN_PHONE, admin_jwt
    )
    assert len(admin_register["items"]) == 1

    # Inventory roles: field user denied, inventory user allowed.
    for mode, hdrs in modes_for(FIELD_PHONE, field_jwt):
        denied = client.get("/v1/inventory/balances", headers=hdrs)
        assert denied.status_code == 403, (mode, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"
    assert_identical("/v1/inventory/balances", INVENTORY_PHONE, inventory_jwt)
    assert_identical("/v1/materials", FIELD_PHONE, field_jwt)

    # Barcode price/GST visibility follows the resolved actor's roles.
    field_lookup = assert_identical(
        "/v1/materials/by-barcode/MW130001", FIELD_PHONE, field_jwt
    )
    assert field_lookup["price_visible"] is False
    assert field_lookup["unit_price_minor"] is None
    inventory_lookup = assert_identical(
        "/v1/materials/by-barcode/MW130001", INVENTORY_PHONE, inventory_jwt
    )
    assert inventory_lookup["price_visible"] is True
    assert inventory_lookup["unit_price_minor"] == 12345

    # Finance export is manager/admin only; field denied in every mode.
    for mode, hdrs in modes_for(FIELD_PHONE, field_jwt):
        denied = client.get("/v1/commercial/finance-export", headers=hdrs)
        assert denied.status_code == 403, (mode, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"
    assert_identical(
        "/v1/commercial/finance-export",
        ADMIN_PHONE,
        admin_jwt,
        ignore_keys=("generated_at",),
    )
    _ = material_id


def test_mutations_enforce_resolved_actor_roles_and_override_authority(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    _install_workload(client)
    field_jwt = _login_existing(client, FIELD_PHONE)
    admin_jwt = _login_existing(client, ADMIN_PHONE)
    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="Inventory Controller",
        roles=("inventory_user",),
        key="mw13-override-inv",
    )
    _register_and_login(
        client,
        register_user,
        MASTER_ONLY_PHONE,
        name="Master Data Only",
        roles=("master_data_admin",),
        key="mw13-override-master",
    )
    _ = (field_jwt, admin_jwt)

    # Field actor cannot create or patch material through any transport.
    for headers_case in (
        _service_headers(FIELD_PHONE),
        _workload_headers(FIELD_PHONE),
    ):
        denied_create = client.post(
            "/v1/materials",
            json={"code": "MW13-DENY", "name": "Denied", "unit": "pcs"},
            headers={**headers_case, "Idempotency-Key": f"deny-{uuid.uuid4()}"},
        )
        assert denied_create.status_code == 403, denied_create.text
        assert denied_create.json()["code"] == "FORBIDDEN"

    created = client.post(
        "/v1/materials",
        json={"code": "MW13-MUT", "name": "Mutable", "unit": "pcs"},
        headers={
            **_workload_headers(ADMIN_PHONE),
            "Idempotency-Key": "mw13-mut-create",
        },
    )
    assert created.status_code == 201, created.text
    material_id = created.json()["id"]

    denied_patch = client.patch(
        f"/v1/materials/{material_id}",
        json={"name": "Denied rename"},
        headers={
            **_workload_headers(FIELD_PHONE),
            "Idempotency-Key": "mw13-mut-patch-field",
        },
    )
    assert denied_patch.status_code == 403, denied_patch.text
    assert denied_patch.json()["code"] == "FORBIDDEN"

    allowed_patch = client.patch(
        f"/v1/materials/{material_id}",
        json={"name": "Allowed rename"},
        headers={
            **_workload_headers(ADMIN_PHONE),
            "Idempotency-Key": "mw13-mut-patch-admin",
        },
    )
    assert allowed_patch.status_code == 200, allowed_patch.text
    assert allowed_patch.json()["name"] == "Allowed rename"

    # Negative-stock override: master_data_admin is an inventory role but is
    # not in OVERRIDE_ROLES; inventory_user/system_admin are. The
    # workload/service transport no longer grants override authority.
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw13-ovr"
    )
    proposed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material_id,
        quantity=1,
        key="mw13-ovr-txn",
    )
    assert proposed.status_code == 201, proposed.text
    txn_id = proposed.json()["id"]

    denied_override = client.post(
        f"/v1/inventory/transactions/{txn_id}/decision",
        json={
            "decision": "approve",
            "comment": "Negative stock override.",
            "reviewer_phone": MASTER_ONLY_PHONE,
            "allow_negative": True,
            "override_reason": "Emergency issue",
        },
        headers={
            **_workload_headers(MASTER_ONLY_PHONE),
            "Idempotency-Key": "mw13-ovr-master",
        },
    )
    assert denied_override.status_code == 403, denied_override.text
    assert denied_override.json()["code"] == "FORBIDDEN"

    # inventory_user via user JWT cannot be simulated by the admin actor;
    # use the inventory user's own JWT to confirm the positive path.
    allowed_override = client.post(
        f"/v1/inventory/transactions/{txn_id}/decision",
        json={
            "decision": "approve",
            "comment": "Negative stock override by controller.",
            "reviewer_phone": INVENTORY_PHONE,
            "allow_negative": True,
            "override_reason": "Emergency issue",
        },
        headers={**inventory_jwt, "Idempotency-Key": "mw13-ovr-inventory"},
    )
    assert allowed_override.status_code == 200, allowed_override.text
    assert allowed_override.json()["status"] == "approved"

    # Same override attempt through a workload actor resolves the same role
    # boundary (inventory user allowed only for a new proposed movement).
    proposed_two = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material_id,
        quantity=1,
        key="mw13-ovr-txn-2",
    )
    assert proposed_two.status_code == 201, proposed_two.text
    allowed_override_workload = client.post(
        f"/v1/inventory/transactions/{proposed_two.json()['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Negative stock override via workload actor.",
            "reviewer_phone": INVENTORY_PHONE,
            "allow_negative": True,
            "override_reason": "Emergency issue",
        },
        headers={
            **_workload_headers(INVENTORY_PHONE),
            "Idempotency-Key": "mw13-ovr-inventory-workload",
        },
    )
    assert allowed_override_workload.status_code == 200, (
        allowed_override_workload.text
    )


def test_download_routes_enforce_record_scope_and_headers(
    client, approved_centre, register_user, make_submission
) -> None:
    _install_workload(client)
    field_jwt = _login_existing(client, FIELD_PHONE)
    admin_jwt = _login_existing(client, ADMIN_PHONE)
    other_jwt, _ = _register_and_login(
        client, register_user, OTHER_FIELD_PHONE, key="mw13-dl-other"
    )

    submission = make_submission(
        phone=FIELD_PHONE, message_id="wamid-mw13-dl", key="mw13-dl-sub"
    )
    upload = client.post(
        f"/v1/submissions/{submission['id']}/attachments",
        data={"kind": "centre_photo"},
        files={"file": ("photo.png", image_bytes("PNG"), "image/png")},
        headers={**field_jwt, "Idempotency-Key": "mw13-dl-att"},
    )
    assert upload.status_code == 201, upload.text
    attachment_id = upload.json()["id"]

    owner = client.get(
        f"/v1/attachments/{attachment_id}/content", headers=field_jwt
    )
    assert owner.status_code == 200, owner.text
    assert owner.headers["cache-control"] == "private, no-store"
    assert owner.headers["x-content-type-options"] == "nosniff"

    workload_owner = client.get(
        f"/v1/attachments/{attachment_id}/content",
        headers=_workload_headers(FIELD_PHONE),
    )
    assert workload_owner.status_code == 200, workload_owner.text
    assert workload_owner.headers["cache-control"] == "private, no-store"
    assert workload_owner.headers["x-content-type-options"] == "nosniff"

    other_user = client.get(
        f"/v1/attachments/{attachment_id}/content", headers=other_jwt
    )
    assert other_user.status_code == 403, other_user.text
    workload_other = client.get(
        f"/v1/attachments/{attachment_id}/content",
        headers=_workload_headers(OTHER_FIELD_PHONE),
    )
    assert workload_other.status_code == 403, workload_other.text
    no_actor = client.get(
        f"/v1/attachments/{attachment_id}/content",
        headers=_workload_headers(),
    )
    assert no_actor.status_code == 401, no_actor.text
    assert no_actor.json()["code"] == "ACTOR_REQUIRED"

    # Internal roles (submission reviewer / admin) may view submission
    # evidence; a plain field user not involved may not.
    internal = client.get(
        f"/v1/attachments/{attachment_id}/content",
        headers=_workload_headers(ADMIN_PHONE),
    )
    assert internal.status_code == 200, internal.text
    _ = admin_jwt

    # Ticket service-report download enforces ticket view scope before the
    # report-missing 404: owner reaches 404, another field user gets 403.
    bd = _service_type(client, "business_development")
    ticket = client.post(
        "/v1/tickets",
        json={
            "centre_id": approved_centre["id"],
            "service_type_id": bd["id"],
            "summary": "MW13 download scope",
        },
        headers={**field_jwt, "Idempotency-Key": "mw13-dl-ticket"},
    )
    assert ticket.status_code == 201, ticket.text
    ticket_id = ticket.json()["id"]
    owner_pdf = client.get(
        f"/v1/tickets/{ticket_id}/service-report/pdf",
        headers=_workload_headers(FIELD_PHONE),
    )
    assert owner_pdf.status_code == 404, owner_pdf.text
    other_pdf = client.get(
        f"/v1/tickets/{ticket_id}/service-report/pdf",
        headers=_workload_headers(OTHER_FIELD_PHONE),
    )
    assert other_pdf.status_code == 403, other_pdf.text
    no_actor_pdf = client.get(
        f"/v1/tickets/{ticket_id}/service-report/pdf",
        headers=_workload_headers(),
    )
    assert no_actor_pdf.status_code == 401, no_actor_pdf.text
    assert no_actor_pdf.json()["code"] == "ACTOR_REQUIRED"

    # Export/report responses carry private/no-store/nosniff headers and
    # resolve their actor (admin sees global rows).
    export = client.get(
        "/v1/exports/visits?format=csv",
        headers=_workload_headers(ADMIN_PHONE),
    )
    assert export.status_code == 200, export.text
    assert export.headers["cache-control"] == "private, no-store"
    assert export.headers["x-content-type-options"] == "nosniff"


def test_machine_only_identity_routes_require_service_credential_and_scope(
    client, register_user
) -> None:
    _install_workload(client)
    register_user(phone=FIELD_PHONE, name="Field User", key="mw13-machine-field")
    field_jwt = _login_existing(client, FIELD_PHONE)

    body = {"phone": FIELD_PHONE}

    # Local service key (dev/pilot fallback) works for machine endpoints.
    local = client.post(
        "/v1/users/resolve", json=body, headers=_service_headers()
    )
    assert local.status_code == 200, local.text

    # User JWTs are never accepted on machine-only endpoints.
    as_user = client.post("/v1/users/resolve", json=body, headers=field_jwt)
    assert as_user.status_code == 403, as_user.text
    assert as_user.json()["code"] == "FORBIDDEN"

    # Workload tokens need the explicit service:machine scope claim.
    no_scope = client.post(
        "/v1/users/resolve", json=body, headers=_workload_headers()
    )
    assert no_scope.status_code == 403, no_scope.text
    assert no_scope.json()["code"] == "FORBIDDEN"

    scoped = client.post(
        "/v1/users/resolve",
        json=body,
        headers=_workload_headers(scope="service:machine"),
    )
    assert scoped.status_code == 200, scoped.text
