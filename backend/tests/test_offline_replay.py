"""US-018 release gate — 1,000-action offline replay.

Simulates a field device replaying its queued material actions after a long
offline period: every action is submitted once and then replayed with the same
Idempotency-Key. The gate asserts exactly one movement per action (no duplicate
rows), an intact pending total, and no lost action.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select

from app.db.models import InventoryTransaction, TicketEvent
from app.db.models.enums import InventoryTxnStatus
from tests.conftest import ADMIN_PHONE, SERVICE_KEY
from tests.step5_support import add_material, in_progress_ticket

ADMIN_HEADERS = {"X-Service-Key": SERVICE_KEY, "X-Actor-Phone": ADMIN_PHONE}
ACTIONS = 1_000


def _location(client, code="OFFLINE-STORE"):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**ADMIN_HEADERS, "Idempotency-Key": f"loc-{code}"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(client, location_id, code="OFFLINE-M1"):
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": code,
            "unit": "pcs",
            "default_location_id": location_id,
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": f"mat-{code}"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_offline_replay_1000_actions(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client)
    material = _material(client, location["id"])
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="offline-ticket"
    )

    def act(index: int):
        return add_material(
            client,
            mobile_headers,
            ticket["id"],
            material["id"],
            quantity=1,
            key=f"offline-action-{index:04d}",
        )

    for index in range(ACTIONS):
        response = act(index)
        assert response.status_code == 201, response.text

    # Device reconnect: replay the whole queue with identical keys/bodies.
    for index in range(ACTIONS):
        response = act(index)
        assert response.status_code == 201, response.text
        assert response.json()["material_id"] == material["id"]

    with client.app.state.session_factory() as db:
        material_id = uuid.UUID(material["id"])
        ticket_id = uuid.UUID(ticket["id"])
        rows = db.scalar(
            select(func.count())
            .select_from(InventoryTransaction)
            .where(InventoryTransaction.material_id == material_id)
        )
        assert rows == ACTIONS, "replay must not create duplicate movements"

        proposed = db.scalar(
            select(func.sum(InventoryTransaction.quantity)).where(
                InventoryTransaction.material_id == material_id,
                InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
            )
        )
        events = db.scalar(
            select(func.count())
            .select_from(TicketEvent)
            .where(
                TicketEvent.ticket_id == ticket_id,
                TicketEvent.event_type == "ticket.material_proposed",
            )
        )
        assert int(proposed) == ACTIONS
        assert events == ACTIONS

    availability = client.get(
        "/v1/inventory/availability",
        params={"material_id": material["id"], "location_id": location["id"]},
        headers=ADMIN_HEADERS,
    )
    assert availability.status_code == 200, availability.text
    row = availability.json()["items"][0]
    assert row["on_hand"] == 0
    assert row["proposed"] == ACTIONS
    assert row["available"] == 0
