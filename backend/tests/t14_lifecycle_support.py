"""T14 quotation lifecycle helpers (backend tests).

The post-T14 chain is submit -> Accounts approve -> inventory stock
verification -> send-for-acceptance (formal issuance). These helpers drive
that chain exactly as production does after migration 0052:

- ``ensure_default_rule`` mirrors the migration's seeded default
  (active ``scope="quotation"`` rule targeting ``accounts``, no threshold).
- ``accounts_headers`` creates the Accounts approver (no existing user's
  roles change automatically — a person assigns ``accounts`` after deploy).
- ``approve_quotation`` decides every pending step of the current chain.
- ``verify_stock`` / ``send_for_acceptance`` hit the two new T14 gates.
- ``issue_full_chain`` runs the whole path and returns the issued body.

Web-preparer actions (submit, verify, send) always act as the shared
service-key admin (``system_admin``); the mobile field user never submits
or issues (D1).
"""
from __future__ import annotations

from typing import Any

from sqlalchemy import select

from app.db.models import ApprovalRule, User
from app.services import auth as auth_service
from tests.conftest import ADMIN_PHONE, DASHBOARD_PASSWORD, SERVICE_KEY

ACCOUNTS_PHONE = "+919700000888"


def accounts_user_id(client) -> str:
    """The Accounts approver's user id (created on first use)."""
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.scalar(select(User).where(User.phone == ACCOUNTS_PHONE))
    if row is None:
        accounts_headers(client)
        with factory() as db:
            row = db.scalar(select(User).where(User.phone == ACCOUNTS_PHONE))
    return str(row.id)


def service_headers(actor_phone: str = ADMIN_PHONE) -> dict[str, str]:
    """Service-key transport with an explicit acting user."""
    return {"X-Service-Key": SERVICE_KEY, "X-Actor-Phone": actor_phone}


def preparer_headers() -> dict[str, str]:
    """The shared admin acting as a web preparer (system_admin)."""
    return service_headers(ADMIN_PHONE)


def ensure_default_rule(client) -> dict[str, Any]:
    """Idempotently create the migration-0052 default quotation rule.

    Skipped when any active quotation-scope rule already exists (the
    migration seeds only into unconfigured environments, and tests that
    build their own chain must not get an extra step).
    """
    factory = client.app.state.session_factory
    with factory() as db:
        existing = db.scalar(
            select(ApprovalRule.id).where(
                ApprovalRule.scope == "quotation",
                ApprovalRule.active.is_(True),
            )
        )
        if existing is not None:
            return {"id": str(existing)}
    response = client.post(
        "/v1/approval-rules",
        json={
            "scope": "quotation",
            "approver_role": "accounts",
            "sequence": 1,
            "threshold_type": None,
            "threshold_value": None,
        },
        headers={**preparer_headers(), "Idempotency-Key": "t14-default-rule"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def accounts_headers(client) -> dict[str, str]:
    """JWT headers for a dedicated Accounts approver (created once)."""
    factory = client.app.state.session_factory
    with factory() as db:
        existing = db.scalar(select(User).where(User.phone == ACCOUNTS_PHONE))
    if existing is None:
        registered = client.post(
            "/v1/users/register",
            json={"phone": ACCOUNTS_PHONE, "name": "Accounts User"},
            headers={**preparer_headers(), "Idempotency-Key": "t14-acc-reg"},
        )
        assert registered.status_code in (201, 409), registered.text
    with factory() as db:
        db_user = db.scalar(select(User).where(User.phone == ACCOUNTS_PHONE))
        auth_service.set_password(db, db_user, DASHBOARD_PASSWORD)
        auth_service.ensure_role(db, db_user, "accounts")
    login = client.post(
        "/v1/auth/login",
        json={"phone": ACCOUNTS_PHONE, "password": DASHBOARD_PASSWORD},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def submit_for_approval(
    client, quote_id: str, key: str, *, headers: dict[str, str] | None = None
) -> dict[str, Any]:
    """POST …/issue — submit-for-approval only (never issues; T14/Q3)."""
    response = client.post(
        f"/v1/quotations/{quote_id}/issue",
        headers={**(headers or preparer_headers()), "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def approve_quotation(
    client, quote_id: str, acc_headers: dict[str, str], key: str
) -> list[dict[str, Any]]:
    """Accounts approves every still-pending step of the current chain."""
    chain = client.get(
        f"/v1/quotations/{quote_id}/approvals", headers=preparer_headers()
    )
    assert chain.status_code == 200, chain.text
    for item in chain.json()["items"]:
        if item["status"] != "pending":
            continue
        decided = client.post(
            f"/v1/approval-decisions/{item['id']}/decision",
            json={"decision": "approved"},
            headers={**acc_headers, "Idempotency-Key": f"{key}-{item['sequence_no']}"},
        )
        assert decided.status_code == 200, decided.text
    return chain.json()["items"]


def verify_stock(
    client,
    quote_id: str,
    key: str,
    *,
    decision: str = "approve",
    reason: str | None = None,
    headers: dict[str, str] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {"decision": decision}
    if reason is not None:
        payload["reason"] = reason
    response = client.post(
        f"/v1/quotations/{quote_id}/verify-stock",
        json=payload,
        headers={**(headers or preparer_headers()), "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def send_for_acceptance(
    client, quote_id: str, key: str, *, headers: dict[str, str] | None = None
) -> dict[str, Any]:
    """Formal issuance: number, issued_at, outbox event and PDF."""
    response = client.post(
        f"/v1/quotations/{quote_id}/send-for-acceptance",
        headers={**(headers or preparer_headers()), "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def issue_full_chain(client, quote_id: str, *, key: str) -> dict[str, Any]:
    """Submit -> Accounts approve -> verify stock -> send-for-acceptance.

    Ensures the default rule exists first (mirrors a migrated environment),
    then returns the issued quotation body.
    """
    ensure_default_rule(client)
    submit_for_approval(client, quote_id, f"{key}-submit")
    approve_quotation(client, quote_id, accounts_headers(client), f"{key}-approve")
    verify_stock(client, quote_id, f"{key}-verify")
    return send_for_acceptance(client, quote_id, f"{key}-send")
