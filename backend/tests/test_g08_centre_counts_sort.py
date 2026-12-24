from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.db.models import Address, Centre
from app.db.models.enums import CentreStatus


def _seed_centres(client) -> None:
    base = datetime(2026, 12, 1, 9, 0, 0, tzinfo=timezone.utc)
    factory = client.app.state.session_factory
    with factory() as db:
        rows = [
            ("Anita Diagnostics", "Mumbai", "400001", CentreStatus.ACTIVE, 1),
            ("Zenith Diagnostics", "Pune", "411001", CentreStatus.ACTIVE, 2),
            ("Old Diagnostics", "Pune", "411001", CentreStatus.INACTIVE, 3),
        ]
        for index, (name, district, pin, status, offset) in enumerate(rows, start=1):
            address = Address(
                line1=f"{index} Main Road",
                district=district,
                state="Maharashtra",
                pin=pin,
            )
            db.add(address)
            db.flush()
            created = base + timedelta(days=offset)
            db.add(
                Centre(
                    centre_name=name,
                    phones=[],
                    services=["X-ray"],
                    address_id=address.id,
                    status=status,
                    created_at=created,
                    updated_at=created,
                )
            )
        db.commit()


def test_centre_list_returns_filtered_total_and_honest_search_count(
    client, headers, approved_centre
):
    _seed_centres(client)
    response = client.get(
        "/v1/centres?status=active&limit=2", headers=headers
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total_count"] == 3
    assert len(body["items"]) == 2
    assert body["next_cursor"] is not None
    assert all("updated_at" in item for item in body["items"])

    second = client.get(
        "/v1/centres",
        params={
            "status": "active",
            "limit": 2,
            "cursor": body["next_cursor"],
        },
        headers=headers,
    )
    assert second.status_code == 200, second.text
    second_body = second.json()
    assert second_body["total_count"] == 3
    assert len(second_body["items"]) == 1
    assert second_body["next_cursor"] is None

    searched = client.get(
        "/v1/centres",
        params={"status": "active", "q": "Anita", "limit": 100},
        headers=headers,
    )
    assert searched.status_code == 200, searched.text
    searched_body = searched.json()
    assert searched_body["total_count"] == 1
    assert [item["centre_name"] for item in searched_body["items"]] == [
        "Anita Diagnostics"
    ]

    # Inactive rows are excluded from the active total and from search counts.
    inactive = client.get(
        "/v1/centres?status=inactive&q=Diagnostics&limit=100", headers=headers
    )
    assert inactive.status_code == 200, inactive.text
    assert inactive.json()["total_count"] == 1

    filtered = client.get(
        "/v1/centres?status=active&district=Mumbai&pin=400001&limit=100",
        headers=headers,
    )
    assert filtered.status_code == 200, filtered.text
    assert filtered.json()["total_count"] == 1
    assert [item["centre_name"] for item in filtered.json()["items"]] == [
        "Anita Diagnostics"
    ]


def test_centre_list_sort_options_keep_keyset_pagination_consistent(
    client, headers, approved_centre
):
    _seed_centres(client)

    asc_first = client.get(
        "/v1/centres?status=active&sort=name_asc&limit=2", headers=headers
    )
    assert asc_first.status_code == 200, asc_first.text
    asc_body = asc_first.json()
    assert [item["centre_name"] for item in asc_body["items"]] == [
        "Anita Diagnostics",
        "Shree Diagnostics",
    ]
    assert asc_body["total_count"] == 3
    asc_next = client.get(
        "/v1/centres",
        params={
            "status": "active",
            "sort": "name_asc",
            "limit": 2,
            "cursor": asc_body["next_cursor"],
        },
        headers=headers,
    )
    assert asc_next.status_code == 200, asc_next.text
    assert [item["centre_name"] for item in asc_next.json()["items"]] == [
        "Zenith Diagnostics"
    ]
    assert asc_next.json()["next_cursor"] is None

    desc = client.get(
        "/v1/centres?status=active&sort=name_desc&limit=100", headers=headers
    )
    assert desc.status_code == 200, desc.text
    assert [item["centre_name"] for item in desc.json()["items"]] == [
        "Zenith Diagnostics",
        "Shree Diagnostics",
        "Anita Diagnostics",
    ]

    oldest = client.get(
        "/v1/centres?status=active&sort=oldest&limit=100", headers=headers
    )
    assert oldest.status_code == 200, oldest.text
    assert oldest.json()["items"][0]["centre_name"] == "Anita Diagnostics"
    newest = client.get(
        "/v1/centres?status=active&sort=newest&limit=100", headers=headers
    )
    assert newest.status_code == 200, newest.text
    assert newest.json()["items"][0]["centre_name"] == "Shree Diagnostics"

    # Freshness sort follows updated_at, not creation order.
    factory = client.app.state.session_factory
    with factory() as db:
        centre = db.query(Centre).filter(Centre.centre_name == "Anita Diagnostics").one()
        centre.updated_at = datetime(2027, 1, 1, 10, 0, tzinfo=timezone.utc)
        db.commit()
    updated = client.get(
        "/v1/centres?status=active&sort=updated&limit=100", headers=headers
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["items"][0]["centre_name"] == "Anita Diagnostics"

    bad_sort = client.get(
        "/v1/centres?status=active&sort=bogus", headers=headers
    )
    assert bad_sort.status_code == 422, bad_sort.text

    bad_cursor = client.get(
        "/v1/centres?status=active&sort=name_asc&cursor=not-a-cursor",
        headers=headers,
    )
    assert bad_cursor.status_code == 422, bad_cursor.text


def test_centre_search_treats_like_wildcards_literally(
    client, headers, approved_centre
):
    _seed_centres(client)
    factory = client.app.state.session_factory
    with factory() as db:
        for name, district in (
            ("50% Diagnostics", "Mumbai_%Sub"),
            ("A_B Diagnostics", "Pune"),
        ):
            address = Address(
                line1="Literal Road",
                district=district,
                state="Maharashtra",
                pin="411001",
            )
            db.add(address)
            db.flush()
            db.add(
                Centre(
                    centre_name=name,
                    phones=[],
                    services=["X-ray"],
                    address_id=address.id,
                    status=CentreStatus.ACTIVE,
                )
            )
        db.commit()

    percent = client.get(
        "/v1/centres",
        params={"status": "active", "q": "%", "limit": 100},
        headers=headers,
    )
    assert percent.status_code == 200, percent.text
    assert [item["centre_name"] for item in percent.json()["items"]] == [
        "50% Diagnostics"
    ]

    underscore = client.get(
        "/v1/centres",
        params={"status": "active", "q": "_", "limit": 100},
        headers=headers,
    )
    assert underscore.status_code == 200, underscore.text
    assert [item["centre_name"] for item in underscore.json()["items"]] == [
        "A_B Diagnostics"
    ]

    district = client.get(
        "/v1/centres",
        params={"status": "active", "district": "%", "limit": 100},
        headers=headers,
    )
    assert district.status_code == 200, district.text
    assert [item["centre_name"] for item in district.json()["items"]] == [
        "50% Diagnostics"
    ]

    all_statuses = client.get(
        "/v1/centres",
        params={"status": "", "limit": 100},
        headers=headers,
    )
    assert all_statuses.status_code == 200, all_statuses.text
    names = {item["centre_name"] for item in all_statuses.json()["items"]}
    assert "Old Diagnostics" in names
    assert all_statuses.json()["total_count"] >= 5
