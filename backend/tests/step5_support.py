from __future__ import annotations

from typing import Any

from tests.conftest import ADMIN_PHONE, SERVICE_KEY
from tests.image_fixtures import image_bytes


def service_type(client, headers, code: str) -> dict[str, Any]:
    response = client.get("/v1/service-types", headers=headers)
    assert response.status_code == 200, response.text
    return next(item for item in response.json() if item["code"] == code)


def create_ticket(
    client,
    auth_headers,
    centre_id: str,
    service_type_id: str,
    *,
    key: str,
    equipment_id: str | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "centre_id": centre_id,
        "service_type_id": service_type_id,
        "summary": "Step 5 visit",
    }
    if equipment_id is not None:
        body["equipment_id"] = equipment_id
    response = client.post(
        "/v1/tickets",
        json=body,
        headers={**auth_headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def approve_ticket(
    client,
    headers,
    ticket_id: str,
    *,
    key: str = "step5-approve",
) -> dict[str, Any]:
    response = client.post(
        f"/v1/tickets/{ticket_id}/decision",
        json={"decision": "approve", "reviewer_phone": ADMIN_PHONE},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def start_ticket(client, mobile_headers, ticket_id: str, *, key: str) -> dict[str, Any]:
    response = client.patch(
        f"/v1/tickets/{ticket_id}/status",
        json={"status": "in_progress"},
        headers={**mobile_headers, "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def in_progress_ticket(
    client,
    headers,
    centre_id: str,
    mobile_headers,
    *,
    key: str,
) -> dict[str, Any]:
    bd = service_type(client, headers, "business_development")
    ticket = create_ticket(
        client,
        mobile_headers,
        centre_id,
        bd["id"],
        key=f"{key}-ticket",
    )
    return start_ticket(
        client,
        mobile_headers,
        ticket["id"],
        key=f"{key}-start",
    )


def create_material(
    client,
    headers,
    *,
    code: str = "FILTER-CT-01",
    name: str = "CT filter",
    unit: str = "pcs",
    unit_price_minor: int = 0,
    key: str = "step5-material",
) -> dict[str, Any]:
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": name,
            "unit": unit,
            # MW-04: chargeable and price are an explicit consistent pair.
            "chargeable": unit_price_minor > 0,
            "unit_price_minor": unit_price_minor,
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": key,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def add_material(
    client,
    mobile_headers,
    ticket_id: str,
    material_id: str,
    *,
    transaction_type: str = "used",
    quantity: float = 1,
    key: str,
    evidence_attachment_id: str | None = None,
    condition: str | None = None,
    location_id: str | None = None,
    direction: str | None = None,
):
    body: dict[str, Any] = {
        "material_id": material_id,
        "transaction_type": transaction_type,
        "quantity": quantity,
        "reason": "Used during the visit",
    }
    if direction is not None:
        body["direction"] = direction
    if evidence_attachment_id is not None:
        body["evidence_attachment_id"] = evidence_attachment_id
    if condition is not None:
        body["condition"] = condition
    if location_id is not None:
        body["location_id"] = location_id
    return client.post(
        f"/v1/tickets/{ticket_id}/materials",
        json=body,
        headers={**mobile_headers, "Idempotency-Key": key},
    )


def approve_material(client, headers, transaction_id: str, *, key: str) -> dict[str, Any]:
    response = client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json={
            "decision": "approve",
            "comment": "Stock movement checked.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def seed_stock(
    client,
    headers,
    mobile_headers,
    ticket_id: str,
    material_id: str,
    *,
    quantity: float = 1,
    key: str,
) -> dict[str, Any]:
    """Record and approve an opening receipt so later issues can be tested."""

    proposed = add_material(
        client,
        mobile_headers,
        ticket_id,
        material_id,
        transaction_type="returned",
        quantity=quantity,
        key=f"{key}-stock-in",
    )
    assert proposed.status_code == 201, proposed.text
    approve_material(
        client,
        headers,
        proposed.json()["id"],
        key=f"{key}-stock-in-approve",
    )
    return proposed.json()


def upload_ticket_evidence(
    client,
    mobile_headers,
    ticket_id: str,
    *,
    kind: str,
    key: str,
) -> dict[str, Any]:
    response = client.post(
        f"/v1/tickets/{ticket_id}/attachments",
        data={"kind": kind},
        files={
            "file": (
                f"{kind}.png",
                image_bytes("PNG"),
                "image/png",
            )
        },
        headers={**mobile_headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def issue_and_verify_code(
    client,
    mobile_headers,
    ticket_id: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    issued = client.post(
        f"/v1/tickets/{ticket_id}/verification",
        headers={
            "X-Service-Key": SERVICE_KEY,
            "X-Actor-Phone": ADMIN_PHONE,
        },
    )
    assert issued.status_code == 200, issued.text
    issue_body = issued.json()
    verified = client.post(
        f"/v1/tickets/{ticket_id}/verify-code",
        json={"code": issue_body["code"]},
        headers=mobile_headers,
    )
    assert verified.status_code == 200, verified.text
    return issue_body, verified.json()


def complete_ticket(
    client,
    mobile_headers,
    ticket_id: str,
    *,
    notes: str = "Replaced the filter and checked the scanner.",
    key: str,
):
    return client.post(
        f"/v1/tickets/{ticket_id}/complete",
        json={"completion_notes": notes},
        headers={**mobile_headers, "Idempotency-Key": key},
    )
