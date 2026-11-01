from __future__ import annotations

import argparse
import getpass
import sys

from app.config import Settings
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

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
