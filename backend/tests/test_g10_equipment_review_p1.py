from __future__ import annotations

import uuid
from datetime import datetime, timezone

from app.db.models import Equipment
from tests.conftest import ADMIN_PHONE

MANAGER_PHONE = "+919811100001"
MDA_PHONE = "+919811100002"


def _create_model(client, headers, code: str = "G10-ORD-MODEL") -> dict:
    response = client.post(
        "/v1/models",
        json={
            "product_code": code,
            "name": "G10 review model",
            "brand": "Anita",
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _free_text_equipment(
    client, headers, centre_id: str, serial: str, key: str
) -> dict:
    response = client.post(
        "/v1/equipment",
        json={
            "centre_id": centre_id,
            "make": "Anita",
            "model_text": "ANITA UNKNOWN 500",
            "serial_number": serial,
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": key,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _catalogued_equipment(
    client, headers, centre_id: str, model_id: str, serial: str, key: str
) -> dict:
    response = client.post(
        "/v1/equipment",
        json={
            "centre_id": centre_id,
            "model_id": model_id,
            "serial_number": serial,
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": key,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _set_created_at(client, equipment_id: str, value: datetime) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Equipment, uuid.UUID(equipment_id))
        assert row is not None
        row.created_at = value
        db.commit()


def test_equipment_list_order_cursor_totals_and_state_counts(
    client, headers, approved_centre
):
    a = _free_text_equipment(
        client, headers, approved_centre["id"], "G10-A", "g10-ft-a"
    )
    b = _free_text_equipment(
        client, headers, approved_centre["id"], "G10-B", "g10-ft-b"
    )
    c = _free_text_equipment(
        client, headers, approved_centre["id"], "G10-C", "g10-ft-c"
    )
    model = _create_model(client, headers)
    d = _catalogued_equipment(
        client,
        headers,
        approved_centre["id"],
        model["id"],
        "G10-D",
        "g10-cat-d",
    )
    _set_created_at(client, a["id"], datetime(2026, 12, 1, tzinfo=timezone.utc))
    _set_created_at(client, b["id"], datetime(2026, 12, 2, tzinfo=timezone.utc))
    _set_created_at(client, c["id"], datetime(2026, 12, 3, tzinfo=timezone.utc))
    _set_created_at(client, d["id"], datetime(2026, 12, 4, tzinfo=timezone.utc))

    first = client.get(
        "/v1/equipment",
        params={"model_review_state": "pending", "order": "oldest", "limit": 2},
        headers=headers,
    )
    assert first.status_code == 200, first.text
    body = first.json()
    assert [item["id"] for item in body["items"]] == [a["id"], b["id"]]
    assert body["next_cursor"]
    assert body["total_count"] == 3
    assert body["state_counts"] == {
        "pending": 3,
        "approved": 0,
        "rejected": 0,
        "not_required": 1,
    }

    second = client.get(
        "/v1/equipment",
        params={
            "model_review_state": "pending",
            "order": "oldest",
            "limit": 2,
            "cursor": body["next_cursor"],
        },
        headers=headers,
    )
    assert second.status_code == 200, second.text
    assert [item["id"] for item in second.json()["items"]] == [c["id"]]
    assert second.json()["next_cursor"] is None
    assert second.json()["total_count"] == 3

    newest = client.get(
        "/v1/equipment",
        params={"model_review_state": "pending", "order": "newest"},
        headers=headers,
    )
    assert newest.status_code == 200, newest.text
    assert [item["id"] for item in newest.json()["items"]] == [
        c["id"],
        b["id"],
        a["id"],
    ]

    searched = client.get(
        "/v1/equipment",
        params={"model_review_state": "pending", "q": "G10-B"},
        headers=headers,
    )
    assert searched.status_code == 200, searched.text
    assert [item["id"] for item in searched.json()["items"]] == [b["id"]]
    assert searched.json()["total_count"] == 1
    # Backlog counts stay unfiltered by q so a no-match search is truthful.
    assert searched.json()["state_counts"]["pending"] == 3

    no_match = client.get(
        "/v1/equipment",
        params={"model_review_state": "pending", "q": "does-not-exist"},
        headers=headers,
    )
    assert no_match.status_code == 200, no_match.text
    assert no_match.json()["items"] == []
    assert no_match.json()["total_count"] == 0
    assert no_match.json()["state_counts"]["pending"] == 3

    all_states = client.get("/v1/equipment", headers=headers)
    assert all_states.status_code == 200, all_states.text
    assert all_states.json()["total_count"] == 4

    invalid = client.get(
        "/v1/equipment", params={"order": "sideways"}, headers=headers
    )
    assert invalid.status_code == 422, invalid.text
    assert invalid.json()["code"] == "VALIDATION_FAILED"
    assert invalid.json()["fields"][0]["field"] == "order"

    reviewed = client.post(
        f"/v1/equipment/{a['id']}/model-review",
        json={"decision": "approve_text"},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "g10-ft-a-review",
        },
    )
    assert reviewed.status_code == 200, reviewed.text
    after = client.get(
        "/v1/equipment",
        params={"model_review_state": "pending"},
        headers=headers,
    )
    assert after.status_code == 200, after.text
    assert after.json()["total_count"] == 2
    assert after.json()["state_counts"] == {
        "pending": 2,
        "approved": 1,
        "rejected": 0,
        "not_required": 1,
    }


def test_model_create_and_update_role_gates_are_aligned(
    client, headers, approved_centre, register_user, grant_role
):
    existing = _create_model(client, headers, code="G10-GATE-MODEL")

    register_user(phone=MANAGER_PHONE, name="Gate Manager", key="g10-gate-mgr")
    grant_role(MANAGER_PHONE, "reporting_manager")
    manager_headers = {**headers, "X-Actor-Phone": MANAGER_PHONE}

    manager_create = client.post(
        "/v1/models",
        json={"product_code": "G10-MGR-CREATE", "name": "Manager model"},
        headers=manager_headers,
    )
    assert manager_create.status_code == 403, manager_create.text
    assert manager_create.json()["code"] == "FORBIDDEN"
    manager_update = client.patch(
        f"/v1/models/{existing['id']}",
        json={"name": "Manager edit"},
        headers=manager_headers,
    )
    assert manager_update.status_code == 403, manager_update.text
    assert manager_update.json()["code"] == "FORBIDDEN"

    register_user(phone=MDA_PHONE, name="Gate Master Data", key="g10-gate-mda")
    grant_role(MDA_PHONE, "master_data_admin")
    mda_headers = {**headers, "X-Actor-Phone": MDA_PHONE}
    mda_create = client.post(
        "/v1/models",
        json={"product_code": "G10-MDA-CREATE", "name": "MDA model"},
        headers=mda_headers,
    )
    assert mda_create.status_code == 201, mda_create.text
    mda_update = client.patch(
        f"/v1/models/{mda_create.json()['id']}",
        json={"name": "MDA edited model"},
        headers=mda_headers,
    )
    assert mda_update.status_code == 200, mda_update.text
    assert mda_update.json()["name"] == "MDA edited model"
