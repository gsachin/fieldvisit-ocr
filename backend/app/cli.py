from __future__ import annotations

import argparse
import getpass
import os
import sys
from pathlib import Path

from sqlalchemy import inspect, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.config import Settings
from app.db.models import Role, ServiceType, UserStatus
from app.db.models.enums import RoleCode
from app.db.session import (
    build_engine,
    build_session_factory,
    create_schema,
    seed_reference_data,
)
from app.services import auth as auth_service
from app.services import identity


def _create_user(args: argparse.Namespace) -> int:
    settings = Settings()
    engine = build_engine(settings)
    if settings.auto_create_tables:
        create_schema(engine)
    factory = build_session_factory(engine)

    with factory() as db:
        seed_reference_data(db)
        user = identity.get_user_by_phone(db, identity.normalize_phone(args.phone))
        if user is None:
            user = identity.register(
                db,
                phone=args.phone,
                name=args.name,
                employee_code=None,
                auto_activate=True,
                request_id="cli",
            )
            print(f"Created user {user.id} ({user.phone}).")
        else:
            print(f"Using existing user {user.id} ({user.phone}).")

        password = args.password
        if password is None:
            password = getpass.getpass("Password: ")
            confirm = getpass.getpass("Confirm password: ")
            if password != confirm:
                print("Passwords do not match.", file=sys.stderr)
                return 2

        try:
            auth_service.set_password(db, user, password)
        except ValueError as exc:
            print(str(exc), file=sys.stderr)
            return 2

        for role in args.role:
            auth_service.ensure_role(db, user, role)
        print(f"Roles: {', '.join(args.role)}")

    engine.dispose()
    return 0


def _apply_migrations(settings: Settings) -> None:
    """Apply Alembic migrations, used when AUTO_CREATE_TABLES is disabled."""

    from alembic import command
    from alembic.config import Config

    backend_dir = Path(__file__).resolve().parent.parent
    config = Config(str(backend_dir / "alembic.ini"))
    config.set_main_option("script_location", str(backend_dir / "migrations"))
    config.set_main_option("prepend_sys_path", str(backend_dir))
    config.set_main_option("sqlalchemy.url", settings.database_url)

    # migrations/env.py prefers DATABASE_URL over the Settings value.
    previous = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = settings.database_url
    try:
        command.upgrade(config, "head")
    finally:
        if previous is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = previous


def _ensure_schema(settings: Settings, engine: Engine) -> bool:
    """Create the schema when missing. Returns True when it was created."""

    has_schema = inspect(engine).has_table("users")
    if settings.auto_create_tables:
        create_schema(engine)
        if not has_schema:
            print("Created database schema.")
        return not has_schema

    if has_schema:
        print("AUTO_CREATE_TABLES=false; existing schema left unchanged.")
        return False

    _apply_migrations(settings)
    print("Applied Alembic migrations to the new database.")
    return True


def _seed_admin(session: Session, settings: Settings, args: argparse.Namespace) -> int:
    """Create the optional first-run administrator from .env or flags."""

    phone = (args.admin_phone or settings.seed_admin_phone or "").strip()
    if not phone:
        return 0

    roles = args.admin_role or [
        item.strip() for item in settings.seed_admin_roles.split(",") if item.strip()
    ]
    if not roles:
        roles = [RoleCode.SYSTEM_ADMIN.value]

    unknown = sorted(set(roles) - {role.value for role in RoleCode})
    if unknown:
        print(f"Unknown admin role(s): {', '.join(unknown)}", file=sys.stderr)
        return 2

    try:
        normalized = identity.normalize_phone(phone)
    except ValueError as exc:
        print(f"Invalid admin phone: {exc}", file=sys.stderr)
        return 2

    existing = identity.get_user_by_phone(session, normalized)
    if existing is not None:
        if existing.status != UserStatus.ACTIVE:
            existing.status = UserStatus.ACTIVE
            session.commit()
        for role in roles:
            auth_service.ensure_role(session, existing, role)
        print(f"Admin user {existing.phone} already exists; password left unchanged.")
        return 0

    name = (args.admin_name or settings.seed_admin_name or "Administrator").strip()
    password = args.admin_password or settings.seed_admin_password
    if not password:
        if not sys.stdin.isatty():
            print(
                "SEED_ADMIN_PHONE is set but no password was provided. "
                "Set SEED_ADMIN_PASSWORD or pass --admin-password.",
                file=sys.stderr,
            )
            return 2
        password = getpass.getpass(f"Password for {normalized}: ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            print("Passwords do not match.", file=sys.stderr)
            return 2

    if len(password) < auth_service.MIN_PASSWORD_LENGTH:
        print(
            f"Password must be at least {auth_service.MIN_PASSWORD_LENGTH} characters.",
            file=sys.stderr,
        )
        return 2

    user = identity.register(
        session,
        phone=normalized,
        name=name,
        employee_code=None,
        auto_activate=True,
        request_id="init-db",
    )
    auth_service.set_password(session, user, password)
    for role in roles:
        auth_service.ensure_role(session, user, role)
    print(f"Created admin user {user.phone} ({user.name}) with roles: {', '.join(roles)}.")
    return 0


def _init_db(args: argparse.Namespace) -> int:
    """Create the configured database if needed and seed reference data.

    Safe to run on every start: table creation is check-first and the seed
    inserts only rows whose codes are missing.
    """

    settings = Settings()
    engine = build_engine(settings)
    try:
        _ensure_schema(settings, engine)
        factory = build_session_factory(engine)
        with factory() as session:
            seed_reference_data(session)
            role_count = len(session.scalars(select(Role.code)).all())
            type_count = len(session.scalars(select(ServiceType.code)).all())
            print(f"Seed data ready: {role_count} roles, {type_count} service types.")
            result = _seed_admin(session, settings, args)
            if result != 0:
                return result
        print(f"Database ready: {settings.database_url}")
        return 0
    finally:
        engine.dispose()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Anita field service administration")
    subparsers = parser.add_subparsers(dest="command", required=True)

    create = subparsers.add_parser(
        "create-user",
        help="Create or update a dashboard user with a password and roles.",
    )
    create.add_argument("--phone", required=True, help="E.164 phone, e.g. +919876543210")
    create.add_argument("--name", required=True)
    create.add_argument(
        "--role",
        action="append",
        required=True,
        choices=[role.value for role in RoleCode],
        help="Repeat for multiple roles.",
    )
    create.add_argument(
        "--password",
        default=None,
        help="Use the interactive prompt instead of passing a secret on the command line.",
    )
    create.set_defaults(func=_create_user)

    init_db = subparsers.add_parser(
        "init-db",
        help="Create the database if missing and seed roles and service types.",
    )
    init_db.add_argument(
        "--admin-phone",
        default=None,
        help="Optional initial admin phone; defaults to SEED_ADMIN_PHONE.",
    )
    init_db.add_argument(
        "--admin-name",
        default=None,
        help="Optional initial admin name; defaults to SEED_ADMIN_NAME.",
    )
    init_db.add_argument(
        "--admin-password",
        default=None,
        help="Optional initial admin password; prefer SEED_ADMIN_PASSWORD in .env.",
    )
    init_db.add_argument(
        "--admin-role",
        action="append",
        default=None,
        choices=[role.value for role in RoleCode],
        help="Repeat for multiple roles; defaults to SEED_ADMIN_ROLES.",
    )
    init_db.set_defaults(func=_init_db)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
