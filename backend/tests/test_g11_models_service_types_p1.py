"""G11 models/service-types P1: inactive+published rule, description limit and usage counts."""
from __future__ import annotations

from tests.conftest import ADMIN_PHONE
from tests.step5_support import create_ticket


def _model_body(**overrides):
    body = {
        "product_code": "G11-P1-MODEL",
        "name": "G11 P1 model",
        "brand": "Anita",
    }
    body.update(overrides)
    return body


def test_inactive_model_cannot_be_published(client, headers, approved_centre):
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    create = client.post(
        "/v1/models",
        json=_model_body(active=False, website_published=True),
        headers=admin,
    )
    assert create.status_code == 422, create.text
    assert create.json()["code"] == "VALIDATION_FAILED"
    assert create.json()["fields"][0]["field"] == "website_published"
    assert "inactive" in create.json()["fields"][0]["message"].lower()
    assert "unpublish_model" in create.json()["allowed_actions"]

    published = client.post(
        "/v1/models",
        json=_model_body(active=True, website_published=True),
        headers=admin,
    )
    assert published.status_code == 201, published.text

    deactivate = client.patch(
        f"/v1/models/{published.json()['id']}",
        json={"active": False},
        headers=admin,
    )
    assert deactivate.status_code == 422, deactivate.text
    assert deactivate.json()["code"] == "VALIDATION_FAILED"
    assert deactivate.json()["fields"][0]["field"] == "website_published"

    unpublish_and_deactivate = client.patch(
        f"/v1/models/{published.json()['id']}",
        json={"active": False, "website_published": False},
        headers=admin,
    )
    assert unpublish_and_deactivate.status_code == 200, unpublish_and_deactivate.text
    body = unpublish_and_deactivate.json()
    assert body["active"] is False
    assert body["website_published"] is False


def test_model_public_description_has_2000_character_limit(
    client, headers, approved_centre
):
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    too_long = client.post(
        "/v1/models",
        json=_model_body(public_description="x" * 2001),
        headers=admin,
    )
    assert too_long.status_code == 422, too_long.text
    assert too_long.json()["code"] == "VALIDATION_FAILED"

    allowed = client.post(
        "/v1/models",
        json=_model_body(public_description="x" * 2000),
        headers=admin,
    )
    assert allowed.status_code == 201, allowed.text

    patch_too_long = client.patch(
        f"/v1/models/{allowed.json()['id']}",
        json={"public_description": "y" * 2001},
        headers=admin,
    )
    assert patch_too_long.status_code == 422, patch_too_long.text


def test_service_type_list_reports_ticket_usage_count(
    client, headers, approved_centre, mobile_headers
):
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    used = client.post(
        "/v1/service-types",
        json={
            "code": "g11_used_visit",
            "label": "Used visit",
            "requires_approval": False,
            "checklist": [],
        },
        headers=admin,
    )
    assert used.status_code == 201, used.text
    unused = client.post(
        "/v1/service-types",
        json={
            "code": "g11_unused_visit",
            "label": "Unused visit",
            "requires_approval": False,
            "checklist": [],
        },
        headers=admin,
    )
    assert unused.status_code == 201, unused.text

    ticket = create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        used.json()["id"],
        key="g11-usage-ticket",
    )
    assert ticket["service_type_id"] == used.json()["id"]

    listing = client.get(
        "/v1/service-types",
        params={"include_inactive": "true"},
        headers=admin,
    )
    assert listing.status_code == 200, listing.text
    counts = {item["code"]: item["ticket_count"] for item in listing.json()}
    assert counts["g11_used_visit"] == 1
    assert counts["g11_unused_visit"] == 0
    assert counts["amc"] >= 0
