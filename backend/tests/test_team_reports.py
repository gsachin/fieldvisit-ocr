from __future__ import annotations

from sqlalchemy import select

from app.db.models import AuditLog, Role, Team, TeamMember, User
from app.db.models.enums import UserStatus
from app.services import auth as auth_service
from app.services import reports as reports_service
from tests.conftest import (
    ADMIN_PHONE,
    DASHBOARD_PASSWORD,
    FIELD_PHONE,
    MOBILE_PHONE,
    SERVICE_KEY,
)


def _register(client, headers, phone: str, name: str, key: str) -> dict:
    response = client.post(
        "/v1/users/register",
        json={"phone": phone, "name": name},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _grant(client, phone: str, role_code: str) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        role = db.scalar(select(Role).where(Role.code == role_code))
        assert user is not None and role is not None
        from app.db.models import UserRole

        existing = db.scalar(
            select(UserRole).where(
                UserRole.user_id == user.id, UserRole.role_id == role.id
            )
        )
        if existing is None:
            db.add(UserRole(user_id=user.id, role_id=role.id))
            db.commit()


def _create_team(
    client,
    *,
    name: str,
    manager_phone: str | None = None,
    member_phones: tuple[str, ...] = (),
) -> str:
    factory = client.app.state.session_factory
    with factory() as db:
        manager = (
            db.scalar(select(User).where(User.phone == manager_phone))
            if manager_phone
            else None
        )
        team = Team(name=name, manager_user_id=manager.id if manager else None)
        db.add(team)
        db.flush()
        for phone in member_phones:
            member = db.scalar(select(User).where(User.phone == phone))
            assert member is not None
            db.add(TeamMember(team_id=team.id, user_id=member.id))
        db.commit()
        return str(team.id)


def _seed_teams(client, headers):
    _register(client, headers, ADMIN_PHONE, "Meera Admin", "team-admin")
    _register(client, headers, FIELD_PHONE, "Meera Manager", "team-mgr")
    _grant(client, FIELD_PHONE, "reporting_manager")
    _register(client, headers, MOBILE_PHONE, "Rahul Reportee", "team-rep")
    _grant(client, MOBILE_PHONE, "field_visitor")
    _create_team(
        client,
        name="North Zone",
        manager_phone=FIELD_PHONE,
        member_phones=(MOBILE_PHONE,),
    )
    _create_team(client, name="Unassigned")
    # Shared membership triggers the duplicate-membership warning.
    _create_team(
        client,
        name="Shared Team",
        manager_phone=ADMIN_PHONE,
        member_phones=(MOBILE_PHONE,),
    )


def test_teams_report_requires_an_authenticated_actor(client, headers):
    no_auth = client.get("/v1/reports/teams")
    assert no_auth.status_code == 401, no_auth.text

    service_only = client.get(
        "/v1/reports/teams", headers={"X-Service-Key": SERVICE_KEY}
    )
    assert service_only.status_code == 401, service_only.text
    assert service_only.json()["code"] == "ACTOR_REQUIRED"

    no_auth_export = client.get("/v1/exports/teams")
    assert no_auth_export.status_code == 401, no_auth_export.text
    service_only_export = client.get(
        "/v1/exports/teams", headers={"X-Service-Key": SERVICE_KEY}
    )
    assert service_only_export.status_code == 401, service_only_export.text
    assert service_only_export.json()["code"] == "ACTOR_REQUIRED"


def test_teams_report_is_available_to_any_active_user_and_returns_structured_rows(
    client, headers, login
):
    _seed_teams(client, headers)
    # Field visitor (non-report role) must still see all teams.
    response = client.get(
        "/v1/reports/teams", headers={**headers, "X-Actor-Phone": MOBILE_PHONE}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total_count"] == 3
    assert body["scope"] == {"code": "all", "label": "All teams"}
    assert body["summary"] == {
        "team_count": 3,
        "managed_count": 2,
        "unmanaged_count": 1,
        "reportee_count": 2,
        "unique_reportee_count": 1,
        "warning_count": 3,
    }

    rows = {row["team_name"]: row for row in body["items"]}
    assert set(rows) == {"North Zone", "Shared Team", "Unassigned"}
    north = rows["North Zone"]
    assert north["manager"]["name"] == "Meera Manager"
    assert north["manager"]["roles"] == ["field_visitor", "reporting_manager"]
    assert set(north["manager"]) == {"user_id", "name", "status", "roles"}
    assert north["reportees"][0]["name"] == "Rahul Reportee"
    assert north["reportees"][0]["roles"] == ["field_visitor"]
    assert north["reportees"][0]["other_team_names"] == ["Shared Team"]
    assert set(north["reportees"][0]) == {
        "user_id",
        "name",
        "status",
        "roles",
        "other_team_names",
    }
    assert north["warnings"] == ["member_in_multiple_teams"]
    assert rows["Unassigned"]["manager"] is None
    assert rows["Unassigned"]["warnings"] == ["no_manager", "no_reportees"]

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "report.viewed")
        ).all()
    assert len(audits) == 1
    assert audits[0].after["report"] == "teams"

    # A user JWT also works for a field visitor with no report role.
    with factory() as db:
        mobile = db.scalar(select(User).where(User.phone == MOBILE_PHONE))
        assert mobile is not None
        auth_service.set_password(db, mobile, DASHBOARD_PASSWORD)
    token_response = login(phone=MOBILE_PHONE)
    assert token_response.status_code == 200, token_response.text
    token = token_response.json()["access_token"]
    jwt_response = client.get(
        "/v1/reports/teams", headers={"Authorization": f"Bearer {token}"}
    )
    assert jwt_response.status_code == 200, jwt_response.text
    assert jwt_response.json()["total_count"] == 3


def test_teams_report_filters_sorts_paginates_and_rejects_invalid_inputs(
    client, headers
):
    _seed_teams(client, headers)

    filtered = client.get(
        "/v1/reports/teams",
        params={"warning": "no_manager", "sort": "team_name"},
        headers=headers,
    )
    assert filtered.status_code == 200, filtered.text
    assert [row["team_name"] for row in filtered.json()["items"]] == ["Unassigned"]

    by_role = client.get(
        "/v1/reports/teams",
        params={"manager_role": "reporting_manager"},
        headers=headers,
    )
    assert [row["team_name"] for row in by_role.json()["items"]] == ["North Zone"]

    search = client.get(
        "/v1/reports/teams",
        params={"q": "rahul"},
        headers=headers,
    )
    assert {row["team_name"] for row in search.json()["items"]} == {
        "North Zone",
        "Shared Team",
    }

    sorted_rows = client.get(
        "/v1/reports/teams",
        params={"sort": "reportee_count", "order": "desc"},
        headers=headers,
    )
    assert sorted_rows.status_code == 200, sorted_rows.text
    assert sorted_rows.json()["items"][0]["team_name"] in {"North Zone", "Shared Team"}

    first = client.get(
        "/v1/reports/teams", params={"limit": 1, "sort": "team_name"}, headers=headers
    )
    assert first.status_code == 200, first.text
    first_body = first.json()
    assert len(first_body["items"]) == 1
    assert first_body["next_cursor"] is not None
    second = client.get(
        "/v1/reports/teams",
        params={"limit": 1, "sort": "team_name", "cursor": first_body["next_cursor"]},
        headers=headers,
    )
    assert second.status_code == 200, second.text
    assert second.json()["items"][0]["team_id"] != first_body["items"][0]["team_id"]

    for params in (
        {"sort": "bogus"},
        {"order": "sideways"},
        {"warning": "bogus"},
        {"manager_role": "bogus"},
        {"reportee_status": "bogus"},
        {"cursor": "bogus"},
    ):
        invalid = client.get("/v1/reports/teams", params=params, headers=headers)
        assert invalid.status_code == 422, invalid.text
        assert invalid.json()["code"] == "VALIDATION_FAILED"


def test_teams_report_reportee_filters_and_search_apply_to_returned_reportees(
    client, headers
):
    info_phone = "+919700000009"
    _register(client, headers, ADMIN_PHONE, "Meera Admin", "mixed-admin")
    _register(client, headers, FIELD_PHONE, "Meera Manager", "mixed-mgr")
    _grant(client, FIELD_PHONE, "reporting_manager")
    _register(client, headers, MOBILE_PHONE, "Rahul Field", "mixed-field")
    _grant(client, MOBILE_PHONE, "field_visitor")
    _register(client, headers, info_phone, "Suspended Accounts", "mixed-accounts")
    _grant(client, info_phone, "accounts")
    factory = client.app.state.session_factory
    with factory() as db:
        accounts = db.scalar(select(User).where(User.phone == info_phone))
        assert accounts is not None
        accounts.status = UserStatus.SUSPENDED
        db.commit()
    _create_team(
        client,
        name="Mixed Team",
        manager_phone=FIELD_PHONE,
        member_phones=(MOBILE_PHONE, info_phone),
    )

    by_role = client.get(
        "/v1/reports/teams",
        params={"reportee_role": "accounts"},
        headers=headers,
    )
    assert by_role.status_code == 200, by_role.text
    body = by_role.json()
    assert body["total_count"] == 1
    assert body["summary"]["reportee_count"] == 1
    assert body["summary"]["unique_reportee_count"] == 1
    row = body["items"][0]
    assert row["reportee_count"] == 1
    assert [reportee["name"] for reportee in row["reportees"]] == [
        "Suspended Accounts"
    ]

    active_status = client.get(
        "/v1/reports/teams",
        params={"reportee_status": "active"},
        headers=headers,
    )
    assert active_status.status_code == 200, active_status.text
    row = active_status.json()["items"][0]
    assert row["reportee_count"] == 1
    assert [reportee["name"] for reportee in row["reportees"]] == ["Rahul Field"]

    by_status = client.get(
        "/v1/reports/teams",
        params={"reportee_status": "suspended"},
        headers=headers,
    )
    assert by_status.status_code == 200, by_status.text
    row = by_status.json()["items"][0]
    assert row["reportee_count"] == 1
    assert [reportee["name"] for reportee in row["reportees"]] == [
        "Suspended Accounts"
    ]

    # A team/manager search keeps all reportees, while a reportee search narrows
    # the reportee list to matching people.
    team_search = client.get(
        "/v1/reports/teams", params={"q": "mixed"}, headers=headers
    )
    assert team_search.status_code == 200, team_search.text
    assert team_search.json()["items"][0]["reportee_count"] == 2
    reportee_search = client.get(
        "/v1/reports/teams", params={"q": "rahul"}, headers=headers
    )
    assert reportee_search.status_code == 200, reportee_search.text
    row = reportee_search.json()["items"][0]
    assert row["reportee_count"] == 1
    assert [reportee["name"] for reportee in row["reportees"]] == ["Rahul Field"]

    combined = client.get(
        "/v1/reports/teams",
        params={"q": "mixed", "reportee_status": "active"},
        headers=headers,
    )
    assert combined.status_code == 200, combined.text
    row = combined.json()["items"][0]
    assert [reportee["name"] for reportee in row["reportees"]] == ["Rahul Field"]

    export = client.get(
        "/v1/exports/teams",
        params={"format": "json", "reportee_role": "accounts"},
        headers=headers,
    )
    assert export.status_code == 200, export.text
    export_body = export.json()
    assert export_body["row_count"] == 1
    assert [item["reportee_name"] for item in export_body["items"]] == [
        "Suspended Accounts"
    ]


def test_teams_report_sort_fields_and_orders(client, headers):
    _seed_teams(client, headers)

    team_name_desc = client.get(
        "/v1/reports/teams",
        params={"sort": "team_name", "order": "desc"},
        headers=headers,
    )
    assert team_name_desc.status_code == 200, team_name_desc.text
    assert [row["team_name"] for row in team_name_desc.json()["items"]] == [
        "Unassigned",
        "Shared Team",
        "North Zone",
    ]

    warnings_desc = client.get(
        "/v1/reports/teams",
        params={"sort": "warnings", "order": "desc"},
        headers=headers,
    )
    assert warnings_desc.status_code == 200, warnings_desc.text
    warning_rows = warnings_desc.json()["items"]
    warning_lengths = [len(row["warnings"]) for row in warning_rows]
    assert warning_lengths == sorted(warning_lengths, reverse=True)
    assert warning_lengths[0] == 2
    assert warning_rows[-1]["team_name"] == "North Zone"

    manager_asc = client.get(
        "/v1/reports/teams",
        params={"sort": "manager_name", "order": "asc"},
        headers=headers,
    )
    assert manager_asc.status_code == 200, manager_asc.text
    assert [row["team_name"] for row in manager_asc.json()["items"]] == [
        "Shared Team",
        "North Zone",
        "Unassigned",
    ]
    manager_desc = client.get(
        "/v1/reports/teams",
        params={"sort": "manager_name", "order": "desc"},
        headers=headers,
    )
    assert manager_desc.status_code == 200, manager_desc.text
    assert [row["team_name"] for row in manager_desc.json()["items"]] == [
        "Unassigned",
        "North Zone",
        "Shared Team",
    ]

    created_desc = client.get(
        "/v1/reports/teams",
        params={"sort": "created_at", "order": "desc"},
        headers=headers,
    )
    assert created_desc.status_code == 200, created_desc.text
    assert created_desc.json()["total_count"] == 3


def test_teams_report_limits_enrichment_to_the_page_and_summarises_all_matches(
    client, headers, monkeypatch
):
    _seed_teams(client, headers)
    captured: dict = {}
    original = reports_service._enrich_team_rows

    def spy(db, enriched, rows, query):
        captured["row_count"] = len(rows)
        return original(db, enriched, rows, query)

    monkeypatch.setattr(reports_service, "_enrich_team_rows", spy)
    response = client.get(
        "/v1/reports/teams",
        params={"limit": 1, "sort": "team_name"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total_count"] == 3
    assert body["summary"] == {
        "team_count": 3,
        "managed_count": 2,
        "unmanaged_count": 1,
        "reportee_count": 2,
        "unique_reportee_count": 1,
        "warning_count": 3,
    }
    assert captured["row_count"] == 1
    assert len(body["items"]) == 1


def test_teams_report_rejects_inactive_actor(client, headers):
    _register(client, headers, FIELD_PHONE, "Inactive User", "team-inactive")
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == FIELD_PHONE))
        assert user is not None
        user.status = UserStatus.SUSPENDED
        db.commit()
    response = client.get(
        "/v1/reports/teams", headers={**headers, "X-Actor-Phone": FIELD_PHONE}
    )
    assert response.status_code == 403, response.text


def test_teams_export_csv_and_json_are_flattened_audited_and_available_to_all_roles(
    client, headers
):
    _seed_teams(client, headers)
    export_headers = {**headers, "X-Actor-Phone": MOBILE_PHONE}
    csv_response = client.get("/v1/exports/teams", headers=export_headers)
    assert csv_response.status_code == 200, csv_response.text
    assert csv_response.headers["content-type"].startswith("text/csv")
    assert csv_response.headers["content-disposition"] == (
        'attachment; filename="teams.csv"'
    )
    assert csv_response.headers["cache-control"] == "private, no-store"
    assert csv_response.headers["x-content-type-options"] == "nosniff"
    assert csv_response.headers["x-export-scope"] == "all"
    assert csv_response.headers["x-export-scope-label"] == "All teams"
    lines = csv_response.text.strip().splitlines()
    assert lines[0] == (
        "team_name,manager_name,manager_roles,manager_status,"
        "reportee_name,reportee_roles,reportee_status,warnings"
    )
    assert "phone" not in lines[0]
    assert "employee_code" not in lines[0]
    assert ADMIN_PHONE not in csv_response.text
    assert FIELD_PHONE not in csv_response.text
    assert MOBILE_PHONE not in csv_response.text
    north_lines = [line for line in lines if line.startswith("North Zone")]
    assert len(north_lines) == 1
    assert "Meera Manager" in north_lines[0]
    assert "Rahul Reportee" in north_lines[0]
    assert "reporting_manager" in north_lines[0]
    assert "field_visitor" in north_lines[0]
    assert "member_in_multiple_teams" in north_lines[0]
    unassigned = [line for line in lines if line.startswith("Unassigned")]
    assert len(unassigned) == 1
    assert "no_manager" in unassigned[0]

    json_response = client.get(
        "/v1/exports/teams",
        params={"format": "json", "warning": "no_manager"},
        headers=export_headers,
    )
    assert json_response.status_code == 200, json_response.text
    assert json_response.headers["content-disposition"] == (
        'attachment; filename="teams.json"'
    )
    body = json_response.json()
    assert body["row_count"] == 1
    assert body["scope"] == {"code": "all", "label": "All teams"}
    assert body["items"][0]["team_name"] == "Unassigned"
    assert body["items"][0]["reportee_name"] is None

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "report.exported")
        ).all()
    assert len(audits) == 2
    assert {audit.after["report"] for audit in audits} == {"teams"}


def test_teams_export_caps_flattened_reportee_rows_not_teams(
    client, headers, monkeypatch
):
    rep_two_phone = "+919700000012"
    _register(client, headers, ADMIN_PHONE, "Meera Admin", "cap-admin")
    _register(client, headers, FIELD_PHONE, "Meera Manager", "cap-mgr")
    _grant(client, FIELD_PHONE, "reporting_manager")
    _register(client, headers, MOBILE_PHONE, "Rahul One", "cap-rep1")
    _register(client, headers, rep_two_phone, "Rahul Two", "cap-rep2")
    _create_team(
        client,
        name="Alpha Team",
        manager_phone=FIELD_PHONE,
        member_phones=(MOBILE_PHONE, rep_two_phone),
    )
    _create_team(client, name="Zulu Team")
    monkeypatch.setattr(reports_service, "EXPORT_ROW_LIMIT", 2)

    response = client.get(
        "/v1/exports/teams",
        params={"format": "json", "sort": "team_name"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["row_count"] == 2
    assert body["row_cap"] == 2
    assert body["truncated"] is True
    assert [item["team_name"] for item in body["items"]] == [
        "Alpha Team",
        "Alpha Team",
    ]
    assert response.headers["x-export-row-count"] == "2"
    assert response.headers["x-export-truncated"] == "true"

    csv_response = client.get(
        "/v1/exports/teams",
        params={"sort": "team_name"},
        headers=headers,
    )
    assert csv_response.status_code == 200, csv_response.text
    assert csv_response.headers["x-export-truncated"] == "true"
    lines = csv_response.text.strip().splitlines()
    assert len(lines) == 3
    assert lines[0].startswith("team_name,")
    assert "Rahul One" in lines[1]
    assert "Rahul Two" in lines[2]
