"""MDA-284: effective report/export scope metadata and labels.

Covers the role matrix for visits and materials reports/exports: admin roles
see all, reporting managers see managed/team scopes, inventory users see own
visits plus all material transactions, and field visitors see only their own
records. Scope stays additive metadata; existing data filters are unchanged.
"""

from __future__ import annotations


def _actor_header(
    headers,
    register_user,
    grant_role,
    *,
    phone: str,
    role: str | None,
    key: str,
):
    register_user(phone=phone, name=f"MDA284 {role or 'field'}", key=key)
    if role is not None:
        grant_role(phone, role)
    return {**headers, "X-Actor-Phone": phone}


def _scope(response, expected_code: str, expected_label: str) -> None:
    assert response.status_code == 200, response.text
    assert response.json()["scope"] == {
        "code": expected_code,
        "label": expected_label,
    }


def test_mda284_report_scope_metadata_matches_effective_role(
    client, headers, approved_centre, register_user, grant_role
):
    # headers actor is admin (system_admin + master_data_admin).
    _scope(
        client.get("/v1/reports/visits", headers=headers),
        "all",
        "All centres",
    )
    _scope(
        client.get("/v1/reports/materials", headers=headers),
        "all",
        "All material transactions",
    )

    mda_headers = _actor_header(
        headers,
        register_user,
        grant_role,
        phone="+919800000501",
        role="master_data_admin",
        key="mda284-mda",
    )
    _scope(
        client.get("/v1/reports/visits", headers=mda_headers),
        "all",
        "All centres",
    )
    _scope(
        client.get("/v1/reports/materials", headers=mda_headers),
        "all",
        "All material transactions",
    )

    manager_headers = _actor_header(
        headers,
        register_user,
        grant_role,
        phone="+919800000502",
        role="reporting_manager",
        key="mda284-manager",
    )
    _scope(
        client.get("/v1/reports/visits", headers=manager_headers),
        "managed_team",
        "Your records, managed tickets and team visits",
    )
    _scope(
        client.get("/v1/reports/materials", headers=manager_headers),
        "own_team",
        "Material transactions you or your team recorded",
    )

    inventory_headers = _actor_header(
        headers,
        register_user,
        grant_role,
        phone="+919800000503",
        role="inventory_user",
        key="mda284-inventory",
    )
    _scope(
        client.get("/v1/reports/visits", headers=inventory_headers),
        "own",
        "Your records",
    )
    _scope(
        client.get("/v1/reports/materials", headers=inventory_headers),
        "all",
        "All material transactions",
    )

    field_headers = _actor_header(
        headers,
        register_user,
        grant_role,
        phone="+919800000504",
        role=None,
        key="mda284-field",
    )
    _scope(
        client.get("/v1/reports/visits", headers=field_headers),
        "own",
        "Your records",
    )
    _scope(
        client.get("/v1/reports/materials", headers=field_headers),
        "own",
        "Your records",
    )


def test_mda284_export_scope_metadata_and_headers(
    client, headers, approved_centre, register_user, grant_role
):
    admin_json = client.get(
        "/v1/exports/visits",
        params={"format": "json"},
        headers=headers,
    )
    assert admin_json.status_code == 200, admin_json.text
    assert admin_json.json()["scope"] == {
        "code": "all",
        "label": "All centres",
    }
    assert admin_json.headers["x-export-scope"] == "all"
    assert admin_json.headers["x-export-scope-label"] == "All centres"

    admin_csv = client.get("/v1/exports/materials", headers=headers)
    assert admin_csv.status_code == 200, admin_csv.text
    assert admin_csv.headers["x-export-scope"] == "all"
    assert (
        admin_csv.headers["x-export-scope-label"]
        == "All material transactions"
    )

    manager_headers = _actor_header(
        headers,
        register_user,
        grant_role,
        phone="+919800000505",
        role="reporting_manager",
        key="mda284-export-manager",
    )
    manager_materials = client.get(
        "/v1/exports/materials",
        params={"format": "json"},
        headers=manager_headers,
    )
    assert manager_materials.status_code == 200, manager_materials.text
    assert manager_materials.json()["scope"] == {
        "code": "own_team",
        "label": "Material transactions you or your team recorded",
    }
    assert manager_materials.headers["x-export-scope"] == "own_team"
    assert (
        manager_materials.headers["x-export-scope-label"]
        == "Material transactions you or your team recorded"
    )

    inventory_headers = _actor_header(
        headers,
        register_user,
        grant_role,
        phone="+919800000506",
        role="inventory_user",
        key="mda284-export-inventory",
    )
    inventory_visits = client.get(
        "/v1/exports/visits",
        headers=inventory_headers,
    )
    assert inventory_visits.status_code == 200, inventory_visits.text
    assert inventory_visits.headers["x-export-scope"] == "own"
    assert inventory_visits.headers["x-export-scope-label"] == "Your records"

    inventory_materials = client.get(
        "/v1/exports/materials",
        params={"format": "json"},
        headers=inventory_headers,
    )
    assert inventory_materials.status_code == 200, inventory_materials.text
    assert inventory_materials.json()["scope"] == {
        "code": "all",
        "label": "All material transactions",
    }
    assert inventory_materials.headers["x-export-scope"] == "all"
