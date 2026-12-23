"""MDA-263 / MDA-269: centre master role alignment (website_admin denied).

BRD v1.0 §2.3 Centre master matrix: reporting_manager read, master_data_admin
yes, inventory_user read, system_admin yes, website_admin NO (catalogue
publication only). The Android field app (field_visitor) and other permitted
roles keep centre reads. Website admin is denied on the read routes:
GET /v1/centres, GET /v1/centres/{id}, POST /v1/centres/match and
GET /v1/centres/{id}/contact-verification.
"""

from __future__ import annotations

from sqlalchemy import delete, select

from app.db.models import Role, User, UserRole
from tests.conftest import ADMIN_PHONE, FIELD_PHONE

WEBSITE_PHONE = "+919700000901"
INVENTORY_PHONE = "+919700000902"
MANAGER_PHONE = "+919700000903"


def _as(headers: dict[str, str], phone: str) -> dict[str, str]:
    return {**headers, "X-Actor-Phone": phone}


def _set_only_role(client, phone: str, role_code: str) -> None:
    """Registration grants field_visitor by default; keep only the target
    role so a website-admin-only account is exercised (no dual role)."""

    with client.app.state.session_factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        role = db.scalar(select(Role).where(Role.code == role_code))
        assert user is not None and role is not None
        db.execute(delete(UserRole).where(UserRole.user_id == user.id))
        db.add(UserRole(user_id=user.id, role_id=role.id))
        db.commit()


def test_website_admin_is_denied_centre_master_reads(
    client, headers, approved_centre, register_user
):
    register_user(phone=WEBSITE_PHONE, name="Web Admin", key="centre-role-web")
    _set_only_role(client, WEBSITE_PHONE, "website_admin")
    website = _as(headers, WEBSITE_PHONE)

    listed = client.get("/v1/centres", headers=website)
    assert listed.status_code == 403, listed.text
    assert listed.json()["code"] == "FORBIDDEN"

    detail = client.get(f"/v1/centres/{approved_centre['id']}", headers=website)
    assert detail.status_code == 403, detail.text
    assert detail.json()["code"] == "FORBIDDEN"

    matched = client.post(
        "/v1/centres/match",
        json={"centre_name": approved_centre["centre_name"]},
        headers=website,
    )
    assert matched.status_code == 403, matched.text

    verification = client.get(
        f"/v1/centres/{approved_centre['id']}/contact-verification",
        headers=website,
    )
    assert verification.status_code == 403, verification.text


def test_permitted_roles_keep_centre_master_reads(
    client, headers, approved_centre, register_user, grant_role
):
    register_user(phone=INVENTORY_PHONE, name="Inv User", key="centre-role-inv")
    grant_role(INVENTORY_PHONE, "inventory_user")
    register_user(phone=MANAGER_PHONE, name="Manager", key="centre-role-mgr")
    grant_role(MANAGER_PHONE, "reporting_manager")

    for phone in (
        FIELD_PHONE,  # Android field app role (field_visitor)
        INVENTORY_PHONE,
        MANAGER_PHONE,
        ADMIN_PHONE,  # master_data_admin + system_admin
    ):
        actor = _as(headers, phone)
        listed = client.get("/v1/centres", headers=actor)
        assert listed.status_code == 200, (phone, listed.text)
        detail = client.get(
            f"/v1/centres/{approved_centre['id']}", headers=actor
        )
        assert detail.status_code == 200, (phone, detail.text)
        matched = client.post(
            "/v1/centres/match",
            json={"centre_name": approved_centre["centre_name"]},
            headers=actor,
        )
        assert matched.status_code == 200, (phone, matched.text)


def test_centre_proposal_and_change_request_write_roles_follow_matrix(
    client,
    headers,
    approved_centre,
    register_user,
    make_submission,
    extract_submission,
):
    """RM-058: master-data/admin + field app may write; read-only and website
    roles are forbidden before any payload validation (403, not 422)."""
    for phone, role, key in (
        (WEBSITE_PHONE, "website_admin", "rm058-web"),
        (INVENTORY_PHONE, "inventory_user", "rm058-inv"),
        (MANAGER_PHONE, "reporting_manager", "rm058-mgr"),
    ):
        register_user(phone=phone, name=f"Role {role}", key=key)
        _set_only_role(client, phone, role)
        actor = _as(headers, phone)
        change = client.post(
            f"/v1/centres/{approved_centre['id']}/change-requests",
            json={
                "requested_by_phone": phone,
                "changes": {"centre_name": "Should not be created"},
                "reason": "Forbidden role probe.",
            },
            headers={**actor, "Idempotency-Key": f"{key}-cr"},
        )
        assert change.status_code == 403, (role, change.text)
        assert change.json()["code"] == "FORBIDDEN"

    submission = make_submission(message_id="wamid-rm058", key="rm058-sub")
    extract_submission(submission["id"], key="rm058-extract")
    centre_body = {
        "centre_name": "Forbidden Diagnostics",
        "owner_name": "Dr. No",
        "phones": ["+919876543210"],
        "services": ["X-ray"],
        "working_hours": "9 AM to 5 PM",
        "centre_code": None,
    }
    address_body = {
        "line1": "1 Forbidden Road",
        "line2": None,
        "locality": "Shivajinagar",
        "district": "Pune",
        "state": "Maharashtra",
        "pin": "411001",
        "post_office": "Pune City",
        "post_office_name": "Pune City",
    }
    for phone, key in (
        (WEBSITE_PHONE, "rm058-web-p"),
        (INVENTORY_PHONE, "rm058-inv-p"),
        (MANAGER_PHONE, "rm058-mgr-p"),
    ):
        actor = _as(headers, phone)
        proposal = client.post(
            "/v1/centres/proposals",
            json={
                "submission_id": submission["id"],
                "requested_by_phone": phone,
                "centre": centre_body,
                "address": address_body,
            },
            headers={**actor, "Idempotency-Key": key},
        )
        assert proposal.status_code == 403, (phone, proposal.text)
        assert proposal.json()["code"] == "FORBIDDEN"

    # Master-data admin (dashboard correction flow) is permitted.
    admin_actor = _as(headers, ADMIN_PHONE)
    admin_change = client.post(
        f"/v1/centres/{approved_centre['id']}/change-requests",
        json={
            "requested_by_phone": ADMIN_PHONE,
            "changes": {"centre_name": "Master Data Rename"},
            "reason": "Verified correction.",
        },
        headers={**admin_actor, "Idempotency-Key": "rm058-admin-cr"},
    )
    assert admin_change.status_code == 201, admin_change.text
