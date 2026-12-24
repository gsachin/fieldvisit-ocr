from __future__ import annotations

import pytest
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import Session

from app.cli import main
from app.db.models import Role, ServiceType, User, UserStatus, UserRole
from app.db.models.enums import RoleCode
from app.services import auth as auth_service

SERVICE_TYPE_CODES = {
    "amc",
    "preventive",
    "ad_hoc",
    "breakdown",
    "business_development",
    "other",
}


@pytest.fixture
def cli_env(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    db_path = tmp_path / "data" / "anita.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("AUTO_CREATE_TABLES", "true")
    for name in (
        "SEED_ADMIN_PHONE",
        "SEED_ADMIN_NAME",
        "SEED_ADMIN_PASSWORD",
        "SEED_ADMIN_ROLES",
    ):
        monkeypatch.delenv(name, raising=False)
    return db_path


def _read(db_path):
    engine = create_engine(f"sqlite:///{db_path}")
    try:
        with Session(engine) as session:
            roles = set(session.scalars(select(Role.code)).all())
            service_types = set(session.scalars(select(ServiceType.code)).all())
            users = session.scalars(select(User)).all()
            user_roles = set(
                session.execute(
                    select(User.phone, Role.code)
                    .join(UserRole, UserRole.user_id == User.id)
                    .join(Role, Role.id == UserRole.role_id)
                ).all()
            )
        return roles, service_types, users, user_roles
    finally:
        engine.dispose()


def test_break_glass_admin_create_and_disable(cli_env):
    assert main(["init-db"]) == 0
    assert main([
        "break-glass-admin",
        "--phone", "+919800000001",
        "--password", "break-glass-password-1",
    ]) == 0

    _, _, users, user_roles = _read(cli_env)
    bg = next(u for u in users if u.phone == "+919800000001")
    assert bg.is_break_glass
    assert bg.password_hash
    assert ("+919800000001", "system_admin") in user_roles

    assert main(["break-glass-admin", "--phone", "+919800000001", "--disable"]) == 0
    _, _, users, _ = _read(cli_env)
    bg = next(u for u in users if u.phone == "+919800000001")
    assert not bg.is_break_glass
    assert bg.password_hash is None


def test_init_db_creates_database_and_seeds_reference_data(cli_env):
    assert main(["init-db"]) == 0

    assert cli_env.exists()
    roles, service_types, users, _ = _read(cli_env)
    assert roles == {role.value for role in RoleCode}
    assert service_types == SERVICE_TYPE_CODES
    assert users == []


def test_init_db_is_idempotent(cli_env):
    assert main(["init-db"]) == 0
    first = _read(cli_env)

    assert main(["init-db"]) == 0
    second = _read(cli_env)

    assert first[0] == second[0]
    assert first[1] == second[1]
    assert len(second[2]) == 0


def test_init_db_applies_migrations_when_auto_create_is_disabled(
    cli_env, monkeypatch
):
    monkeypatch.setenv("AUTO_CREATE_TABLES", "false")

    assert main(["init-db"]) == 0

    engine = create_engine(f"sqlite:///{cli_env}")
    try:
        inspector = inspect(engine)
        assert inspector.has_table("alembic_version")
        assert inspector.has_table("users")
    finally:
        engine.dispose()
    roles, service_types, users, _ = _read(cli_env)
    assert roles == {role.value for role in RoleCode}
    assert service_types == SERVICE_TYPE_CODES
    assert users == []


def test_init_db_upgrades_an_existing_stale_schema(cli_env, monkeypatch):
    """A database left at an older Alembic revision is upgraded on init-db.

    Reproduces the dev-stack failure where the container's ``init-db`` ran
    against an existing schema missing newer columns (e.g. users.external_provider)
    and crashed before applying migrations.
    """
    from pathlib import Path

    from alembic import command
    from alembic.config import Config

    monkeypatch.setenv("AUTO_CREATE_TABLES", "false")
    monkeypatch.setenv("SEED_ADMIN_PHONE", "+919876543210")
    monkeypatch.setenv("SEED_ADMIN_PASSWORD", "strong-password-123")

    cli_env.parent.mkdir(parents=True, exist_ok=True)
    backend_dir = Path(__file__).resolve().parents[1]
    config = Config(str(backend_dir / "alembic.ini"))
    config.set_main_option("script_location", str(backend_dir / "migrations"))
    config.set_main_option("prepend_sys_path", str(backend_dir))
    config.set_main_option("sqlalchemy.url", f"sqlite:///{cli_env}")
    command.upgrade(config, "0002")

    assert main(["init-db"]) == 0

    engine = create_engine(f"sqlite:///{cli_env}")
    try:
        inspector = inspect(engine)
        assert "external_provider" in {
            column["name"] for column in inspector.get_columns("users")
        }
        assert inspector.has_table("alembic_version")
    finally:
        engine.dispose()
    _, _, users, _ = _read(cli_env)
    assert any(user.phone == "+919876543210" for user in users)


def test_init_db_creates_seed_admin_from_environment(cli_env, monkeypatch):
    monkeypatch.setenv("SEED_ADMIN_PHONE", "9876543210")
    monkeypatch.setenv("SEED_ADMIN_NAME", "Ops Admin")
    monkeypatch.setenv("SEED_ADMIN_PASSWORD", "strong-password-123")
    monkeypatch.setenv("SEED_ADMIN_ROLES", "system_admin,master_data_admin")

    assert main(["init-db"]) == 0

    _, _, users, user_roles = _read(cli_env)
    assert len(users) == 1
    user = users[0]
    assert user.phone == "+919876543210"
    assert user.name == "Ops Admin"
    assert user.status == UserStatus.ACTIVE
    assert auth_service.verify_password("strong-password-123", user.password_hash)
    assert {
        ("+919876543210", "system_admin"),
        ("+919876543210", "master_data_admin"),
    } <= user_roles


def test_init_db_does_not_reset_an_existing_admin_password(cli_env, monkeypatch):
    monkeypatch.setenv("SEED_ADMIN_PHONE", "+919876543210")
    monkeypatch.setenv("SEED_ADMIN_PASSWORD", "first-password-123")
    assert main(["init-db"]) == 0

    monkeypatch.setenv("SEED_ADMIN_PASSWORD", "second-password-123")
    assert main(["init-db"]) == 0

    _, _, users, _ = _read(cli_env)
    assert len(users) == 1
    assert auth_service.verify_password("first-password-123", users[0].password_hash)
    assert not auth_service.verify_password("second-password-123", users[0].password_hash)


def test_commercial_outbox_report_cli(cli_env, capsys):
    assert main(["init-db"]) == 0

    from app.db.models import CommercialOutboxEvent

    engine = create_engine(f"sqlite:///{cli_env}")
    try:
        with Session(engine) as session:
            session.add(
                CommercialOutboxEvent(
                    event_type="quotation.issued",
                    ordering_key="quote-1",
                    payload={"type": "quotation.issued", "data": {}},
                    status="pending",
                )
            )
            session.add(
                CommercialOutboxEvent(
                    event_type="quotation.issued",
                    ordering_key="quote-2",
                    payload={"type": "quotation.issued", "data": {}},
                    status="published",
                )
            )
            session.commit()
    finally:
        engine.dispose()

    assert main(["commercial-outbox-report"]) == 0
    out = capsys.readouterr().out
    assert "events_enabled=false" in out
    assert "pending=1" in out
    assert "published=1" in out
    assert "quotation.issued pending=1 published=1" in out
    assert "oldest_pending=" in out


def test_init_db_rejects_a_short_admin_password_without_creating_the_user(cli_env):
    result = main(
        [
            "init-db",
            "--admin-phone",
            "+919876543210",
            "--admin-password",
            "short",
        ]
    )

    assert result == 2
    _, _, users, _ = _read(cli_env)
    assert users == []

def test_create_user_sets_exact_requested_roles(cli_env):
    """IU-011: CLI role accounts are exactly the requested roles.

    Registration grants field_visitor implicitly; create-user must not leave
    an inventory_user-only (or other single-role) UAT account dual-role.
    """
    phone = "+447700900004"

    assert (
        main(
            [
                "create-user",
                "--phone",
                phone,
                "--name",
                "Inventory User Dev",
                "--role",
                "inventory_user",
                "--password",
                "strong-password-123",
            ]
        )
        == 0
    )
    _, _, _, user_roles = _read(cli_env)
    assert {code for user_phone, code in user_roles if user_phone == phone} == {
        "inventory_user"
    }

    # An existing dual-role account is normalized when create-user is rerun.
    assert (
        main(
            [
                "create-user",
                "--phone",
                phone,
                "--name",
                "Inventory User Dev",
                "--role",
                "field_visitor",
                "--role",
                "inventory_user",
                "--password",
                "strong-password-123",
            ]
        )
        == 0
    )
    _, _, _, user_roles = _read(cli_env)
    assert {code for user_phone, code in user_roles if user_phone == phone} == {
        "field_visitor",
        "inventory_user",
    }

    assert (
        main(
            [
                "create-user",
                "--phone",
                phone,
                "--name",
                "Inventory User Dev",
                "--role",
                "inventory_user",
                "--password",
                "strong-password-123",
            ]
        )
        == 0
    )
    _, _, _, user_roles = _read(cli_env)
    assert {code for user_phone, code in user_roles if user_phone == phone} == {
        "inventory_user"
    }
