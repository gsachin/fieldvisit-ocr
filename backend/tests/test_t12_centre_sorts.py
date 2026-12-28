"""T12/WEB-02: centre directory sortable columns with keyset cursors.

Covers every new allow-listed sort in both directions across multiple pages,
including equal keys and empty/null values placed last, plus invalid sort and
cursor validation.
"""

from __future__ import annotations

import base64
import uuid
from datetime import datetime, timedelta, timezone

from app.db.models import Address, Centre
from app.db.models.enums import CentreStatus
from tests.conftest import ADMIN_PHONE


def _register_admin(register_user, grant_role) -> None:
    register_user(phone=ADMIN_PHONE, name="T12 Admin", key="t12-reg-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")


def _seed(client) -> dict[str, dict]:
    base = datetime(2026, 12, 1, 9, 0, tzinfo=timezone.utc)
    rows = [
        ("Alpha Centre", "Pune", ["+919800000001", "+919800000099"], 2, 3, 5),
        ("Bravo Centre", None, [], 1, 1, 4),
        ("Charlie Centre", "pune", ["+919800000001", "+919800000098"], 2, 2, 1),
        ("Delta Centre", "", ["+919800000002"], 3, 4, 2),
        ("Echo Centre", "Mumbai", ["+919800000003"], 1, 5, 3),
        ("Foxtrot Centre", " Pune ", [], 2, 6, 6),
    ]
    out: dict[str, dict] = {}
    factory = client.app.state.session_factory
    with factory() as db:
        for index, (name, district, phones, version, approved_offset, updated_offset) in enumerate(rows):
            address = Address(
                line1=f"{index + 1} Sort Road",
                district=district,
                state="Maharashtra",
                pin="411001",
            )
            db.add(address)
            db.flush()
            approved_at = base + timedelta(days=approved_offset)
            updated_at = base + timedelta(days=updated_offset)
            centre_id = uuid.uuid4()
            db.add(
                Centre(
                    id=centre_id,
                    centre_name=name,
                    phones=phones,
                    services=[],
                    address_id=address.id,
                    status=CentreStatus.ACTIVE,
                    version=version,
                    approved_at=approved_at,
                    created_at=base + timedelta(days=index + 1),
                    updated_at=updated_at,
                )
            )
            out[name] = {
                "id": centre_id,
                "name": name,
                "district": district,
                "phones": phones,
                "version": version,
                "approved_at": approved_at,
                "created_at": base + timedelta(days=index + 1),
                "updated_at": updated_at,
            }
        db.commit()
    return out


def _fetch_all(client, headers, sort: str, *, limit: int = 2) -> list[str]:
    names: list[str] = []
    cursor: str | None = None
    pages = 0
    while True:
        params: dict[str, object] = {
            "status": "active",
            "sort": sort,
            "limit": limit,
        }
        if cursor:
            params["cursor"] = cursor
        response = client.get("/v1/centres", params=params, headers=headers)
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["total_count"] == 6
        names.extend(item["centre_name"] for item in body["items"])
        pages += 1
        cursor = body["next_cursor"]
        if not cursor:
            break
        assert pages < 10, f"cursor loop for {sort}"
    assert len(names) == len(set(names)) == 6, (sort, names)
    return names


def _expected(rows: dict[str, dict], key_fn, descending: bool) -> list[str]:
    present: list[tuple] = []
    missing: list[uuid.UUID] = []
    for name, row in rows.items():
        key = key_fn(row)
        if key is None:
            missing.append(row["id"])
        else:
            present.append((key, row["id"], name))
    present.sort(key=lambda item: (item[0], item[1]), reverse=descending)
    missing.sort(reverse=descending)
    missing_names = {row["id"]: name for name, row in rows.items()}
    return [item[2] for item in present] + [
        missing_names[item_id] for item_id in missing
    ]


def _district_key(row: dict) -> str | None:
    value = row["district"]
    if value is None:
        return None
    normalized = value.strip().lower()
    return normalized or None


def _phones_key(row: dict) -> str | None:
    phones = row["phones"]
    if not phones:
        return None
    normalized = str(phones[0]).strip().lower()
    return normalized or None


def test_every_centre_data_column_sorts_both_directions_across_pages(
    client, headers, register_user, grant_role
):
    _register_admin(register_user, grant_role)
    rows = _seed(client)

    cases = [
        ("name_asc", lambda row: row["name"].lower(), False, "name"),
        ("name_desc", lambda row: row["name"].lower(), True, "name"),
        ("newest", lambda row: row["created_at"], True, "created"),
        ("oldest", lambda row: row["created_at"], False, "created"),
        ("district_asc", _district_key, False, "district"),
        ("district_desc", _district_key, True, "district"),
        ("phones_asc", _phones_key, False, "phones"),
        ("phones_desc", _phones_key, True, "phones"),
        ("version_asc", lambda row: row["version"], False, "version"),
        ("version_desc", lambda row: row["version"], True, "version"),
        ("approved_asc", lambda row: row["approved_at"], False, "approved"),
        ("approved_desc", lambda row: row["approved_at"], True, "approved"),
        ("updated_asc", lambda row: row["updated_at"], False, "updated"),
        ("updated", lambda row: row["updated_at"], True, "updated"),
    ]
    for sort, key_fn, descending, _label in cases:
        expected = _expected(rows, key_fn, descending)
        actual = _fetch_all(client, headers, sort, limit=2)
        assert actual == expected, (sort, actual, expected)
        # Single-row pages exercise every equal-key/null boundary as well.
        assert _fetch_all(client, headers, sort, limit=1) == expected, sort


def test_centre_sort_filters_and_validation(client, headers, register_user, grant_role):
    _register_admin(register_user, grant_role)
    _seed(client)

    filtered = client.get(
        "/v1/centres",
        params={
            "status": "active",
            "q": "Centre",
            "district": "Pune",
            "sort": "district_desc",
            "limit": 1,
        },
        headers=headers,
    )
    assert filtered.status_code == 200, filtered.text
    body = filtered.json()
    assert body["total_count"] == 3
    assert len(body["items"]) == 1
    assert body["next_cursor"] is not None

    for bad_sort in ("bogus", "district_sideways", "updated_desc"):
        response = client.get(
            "/v1/centres", params={"sort": bad_sort}, headers=headers
        )
        assert response.status_code == 422, (bad_sort, response.text)
        assert response.json()["code"] == "VALIDATION_FAILED"
        assert response.json()["fields"][0]["field"] == "sort"

    for sort in ("district_asc", "phones_desc", "approved_asc", "version_asc"):
        bad_cursor = client.get(
            "/v1/centres",
            params={"sort": sort, "cursor": "not-a-cursor"},
            headers=headers,
        )
        assert bad_cursor.status_code == 422, (sort, bad_cursor.text)
        assert bad_cursor.json()["fields"][0]["field"] == "cursor"

    invalid_version_cursor = base64.urlsafe_b64encode(
        f"not-an-int|{uuid.uuid4()}".encode("utf-8")
    ).decode("ascii")
    bad_int = client.get(
        "/v1/centres",
        params={"sort": "version_asc", "cursor": invalid_version_cursor},
        headers=headers,
    )
    assert bad_int.status_code == 422, bad_int.text
    assert bad_int.json()["fields"][0]["field"] == "cursor"
