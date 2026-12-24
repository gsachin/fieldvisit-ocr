from __future__ import annotations

import argparse
import getpass
import os
import sys
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from sqlalchemy import delete, inspect, or_, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.config import Settings
from app.db.models import Role, ServiceType, User, UserRole, UserStatus
from app.db.models.enums import (
    AddressVerification,
    ApprovalState,
    ChangeRequestKind,
    ChangeRequestStatus,
    InventoryTxnStatus,
    InventoryTxnType,
    RoleCode,
    TicketStatus,
)
from app.db.models.inventory import InventoryTransaction, Material, StockLocation
from app.db.models.master import (
    Address,
    Centre,
    CentreChangeRequest,
    Equipment,
    EquipmentModel,
)
from app.db.models.service import Ticket, TicketEvent
from app.db.session import (
    build_engine,
    build_session_factory,
    create_schema,
    seed_reference_data,
)
from app.services import auth as auth_service
from app.services import commercial as commercial_service
from app.services import identity
from app.services import inventory as inventory_service
from app.services import notifications as notifications_service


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

        # Identity registration grants field_visitor by default. CLI accounts
        # are used for role-scoped setup/UAT ("one account per role"), so set
        # the exact requested roles and remove any implicit/extra role links.
        # Without this, `create-user --role inventory_user` produced a
        # dual-role (field_visitor + inventory_user) account that could not
        # prove single-role boundaries (IU-011).
        requested_roles = list(dict.fromkeys(args.role))
        for role in requested_roles:
            auth_service.ensure_role(db, user, role)
        requested_set = set(requested_roles)
        links = db.execute(
            select(UserRole, Role.code)
            .join(Role, Role.id == UserRole.role_id)
            .where(UserRole.user_id == user.id)
        ).all()
        for link, code in links:
            if code not in requested_set:
                db.delete(link)
        db.commit()
        print(f"Roles: {', '.join(requested_roles)}")

    engine.dispose()
    return 0


def _break_glass_admin(args: argparse.Namespace) -> int:
    """Create/disable the ADR-003 break-glass emergency administrator.

    The account is flagged is_break_glass with the system_admin role; it can
    password-login in oidc mode only while BREAK_GLASS_ENABLED=true. The
    password is prompted (or taken from --password for scripted ops) and is
    never printed. --disable revokes the flag and clears the password.
    """
    from app.db.models import UserStatus
    from app.services import audit

    settings = Settings()
    engine = build_engine(settings)
    try:
        if settings.auto_create_tables:
            create_schema(engine)
        factory = build_session_factory(engine)
        with factory() as db:
            seed_reference_data(db)
            phone = identity.normalize_phone(args.phone)
            user = identity.get_user_by_phone(db, phone)
            if user is None:
                user = identity.register(
                    db,
                    phone=args.phone,
                    name=args.name,
                    employee_code=None,
                    auto_activate=True,
                    request_id="break-glass",
                )
            if args.disable:
                user.is_break_glass = False
                user.password_hash = None
                db.flush()
                audit.record(
                    db, entity="user", entity_id=user.id, action="user.break_glass_disabled",
                    actor_user_id=user.id, after={"phone": user.phone},
                )
                db.commit()
                print(f"Break-glass disabled for {user.phone}.")
                return 0

            password = args.password or getpass.getpass("Break-glass password: ")
            if len(password) < auth_service.MIN_PASSWORD_LENGTH:
                print(
                    f"Password must be at least {auth_service.MIN_PASSWORD_LENGTH} characters.",
                    file=sys.stderr,
                )
                return 2
            auth_service.set_password(db, user, password)
            user.is_break_glass = True
            user.status = UserStatus.ACTIVE
            db.flush()
            auth_service.ensure_role(db, user, RoleCode.SYSTEM_ADMIN.value)
            audit.record(
                db, entity="user", entity_id=user.id, action="user.break_glass_enabled",
                actor_user_id=user.id, after={"phone": user.phone},
            )
            db.commit()
            print(
                f"Break-glass administrator ready for {user.phone} "
                "(logins still require BREAK_GLASS_ENABLED=true)."
            )
            return 0
    finally:
        engine.dispose()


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
    """Ensure the schema exists and is up to date.

    Returns True when the schema was created from scratch. With
    ``AUTO_CREATE_TABLES=true`` (tests/scripts) tables are created directly.
    With ``AUTO_CREATE_TABLES=false`` (containers/production-style) Alembic
    ``upgrade head`` runs even when the schema already exists, so an existing
    database is upgraded before the ORM queries the new columns. Previously
    only a missing schema was migrated, which left stale databases crashing
    the backend on startup.
    """

    has_schema = inspect(engine).has_table("users")
    if settings.auto_create_tables:
        create_schema(engine)
        if not has_schema:
            print("Created database schema.")
        return not has_schema

    _apply_migrations(settings)
    if has_schema:
        print("Applied pending Alembic migrations to the existing database.")
    else:
        print("Applied Alembic migrations to the new database.")
    return not has_schema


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


def _demo_uuid(key: str) -> uuid.UUID:
    return uuid.uuid5(uuid.NAMESPACE_URL, f"anita.demo/{key}")


def _delete_demo_rows(db: Session) -> None:
    """Delete only the rows created by seed-demo, in FK-safe order."""

    centre_codes = ["CTR-DEMO-001", "CTR-DEMO-002", "CTR-DEMO-003"]
    ticket_codes = ["TKT-DEMO-0001", "TKT-DEMO-0002", "TKT-DEMO-0003"]
    material_codes = ["MAT-DEMO-001", "MAT-DEMO-002", "MAT-DEMO-003"]
    model_codes = ["MDL-DEMO-001", "MDL-DEMO-002"]
    serials = ["SN-DEMO-1001", "SN-DEMO-1002"]
    change_ids = [_demo_uuid("change-create"), _demo_uuid("change-update")]
    address_ids = [_demo_uuid("address-1"), _demo_uuid("address-2"), _demo_uuid("address-3")]

    ticket_ids = list(db.scalars(select(Ticket.id).where(Ticket.code.in_(ticket_codes))).all())
    material_ids = list(
        db.scalars(select(Material.id).where(Material.code.in_(material_codes))).all()
    )
    db.execute(
        delete(InventoryTransaction).where(
            or_(
                InventoryTransaction.ticket_id.in_(ticket_ids),
                InventoryTransaction.material_id.in_(material_ids),
            )
        )
    )
    db.execute(delete(TicketEvent).where(TicketEvent.ticket_id.in_(ticket_ids)))
    db.execute(delete(Ticket).where(Ticket.id.in_(ticket_ids)))
    db.execute(delete(Equipment).where(Equipment.serial_number.in_(serials)))
    db.execute(delete(CentreChangeRequest).where(CentreChangeRequest.id.in_(change_ids)))
    db.execute(delete(Centre).where(Centre.centre_code.in_(centre_codes)))
    db.execute(delete(Address).where(Address.id.in_(address_ids)))
    db.execute(delete(Material).where(Material.code.in_(material_codes)))
    db.execute(delete(EquipmentModel).where(EquipmentModel.product_code.in_(model_codes)))
    db.commit()


def _seed_demo(args: argparse.Namespace) -> int:
    """Create deterministic local-development data.

    The dataset is idempotent: rows are keyed by fixed UUID or demo code, so a
    rerun fills missing rows without duplicating them. ``--reset`` deletes only
    the demo rows first.
    """

    settings = Settings()
    engine = build_engine(settings)
    try:
        _ensure_schema(settings, engine)
        factory = build_session_factory(engine)
        with factory() as db:
            seed_reference_data(db)
            admin = None
            seed_phone = (settings.seed_admin_phone or "").strip()
            if seed_phone:
                admin = identity.get_user_by_phone(db, identity.normalize_phone(seed_phone))
            if admin is None:
                admin = db.scalar(
                    select(User)
                    .join(UserRole, UserRole.user_id == User.id)
                    .join(Role, Role.id == UserRole.role_id)
                    .where(
                        Role.code == RoleCode.SYSTEM_ADMIN.value,
                        User.status == UserStatus.ACTIVE,
                    )
                    .limit(1)
                )
            if admin is None:
                print(
                    "No active system_admin user. Run `python -m app.cli init-db` first.",
                    file=sys.stderr,
                )
                return 2

            if args.reset:
                _delete_demo_rows(db)
                print("Deleted existing demo rows.")

            now = datetime.now(timezone.utc)
            services = {
                row.code: row for row in db.scalars(select(ServiceType)).all()
            }
            missing_types = sorted({"amc", "preventive", "breakdown"} - set(services))
            if missing_types:
                print(f"Missing service types: {missing_types}", file=sys.stderr)
                return 2

            addresses = [
                Address(
                    id=_demo_uuid("address-1"),
                    line1="14 Sunrise Road",
                    line2="Near Metro Station",
                    locality="Andheri East",
                    district="Mumbai Suburban",
                    state="Maharashtra",
                    pin="400069",
                    verification_status=AddressVerification.CONFIRMED,
                ),
                Address(
                    id=_demo_uuid("address-2"),
                    line1="88 Green Park",
                    line2="Opposite Bus Depot",
                    locality="Kothrud",
                    district="Pune",
                    state="Maharashtra",
                    pin="411038",
                    verification_status=AddressVerification.CONFIRMED,
                ),
                Address(
                    id=_demo_uuid("address-3"),
                    line1="5 City Care Lane",
                    locality="College Road",
                    district="Nashik",
                    state="Maharashtra",
                    pin="422005",
                    verification_status=AddressVerification.UNVERIFIED,
                ),
            ]
            for address in addresses:
                if db.get(Address, address.id) is None:
                    db.add(address)
            db.flush()

            for centre in [
                Centre(
                    id=_demo_uuid("centre-1"),
                    centre_code="CTR-DEMO-001",
                    centre_name="Sunrise Multispeciality Clinic",
                    owner_name="Dr. A. Rao",
                    contact_name="Front desk",
                    phones=["+919812345678"],
                    address_id=_demo_uuid("address-1"),
                    services=["amc", "breakdown", "preventive"],
                    working_hours="9:00-18:00",
                    approved_by=admin.id,
                    approved_at=now,
                ),
                Centre(
                    id=_demo_uuid("centre-2"),
                    centre_code="CTR-DEMO-002",
                    centre_name="Green Valley Diagnostics",
                    owner_name="Dr. S. Kulkarni",
                    contact_name="Lab manager",
                    phones=["+919876543210"],
                    address_id=_demo_uuid("address-2"),
                    services=["amc", "preventive"],
                    working_hours="8:00-20:00",
                    approved_by=admin.id,
                    approved_at=now,
                ),
                Centre(
                    id=_demo_uuid("centre-3"),
                    centre_code="CTR-DEMO-003",
                    centre_name="CityCare Hospital",
                    owner_name="Dr. P. Deshmukh",
                    contact_name="Biomedical desk",
                    phones=["+919700000001"],
                    address_id=_demo_uuid("address-3"),
                    services=["breakdown", "other"],
                    working_hours="24x7",
                    approved_by=admin.id,
                    approved_at=now,
                ),
            ]:
                if db.scalar(select(Centre).where(Centre.centre_code == centre.centre_code)) is None:
                    db.add(centre)
            db.flush()

            models = [
                EquipmentModel(
                    id=_demo_uuid("model-1"),
                    product_code="MDL-DEMO-001",
                    name="Anita XRay 500",
                    brand="Anita Medical",
                    family="Imaging",
                    public_description="Demo X-ray system.",
                ),
                EquipmentModel(
                    id=_demo_uuid("model-2"),
                    product_code="MDL-DEMO-002",
                    name="Anita Ultrasound U7",
                    brand="Anita Medical",
                    family="Imaging",
                    public_description="Demo ultrasound system.",
                ),
            ]
            for model in models:
                if db.scalar(
                    select(EquipmentModel).where(
                        EquipmentModel.product_code == model.product_code
                    )
                ) is None:
                    db.add(model)
            db.flush()

            equipment_rows = [
                Equipment(
                    id=_demo_uuid("equipment-1"),
                    centre_id=_demo_uuid("centre-1"),
                    make="Anita Medical",
                    model_id=_demo_uuid("model-1"),
                    model_text="Anita XRay 500",
                    serial_number="SN-DEMO-1001",
                    asset_ref="AST-DEMO-001",
                    status="active",
                ),
                Equipment(
                    id=_demo_uuid("equipment-2"),
                    centre_id=_demo_uuid("centre-2"),
                    make="Anita Medical",
                    model_id=_demo_uuid("model-2"),
                    model_text="Anita Ultrasound U7",
                    serial_number="SN-DEMO-1002",
                    asset_ref="AST-DEMO-002",
                    status="active",
                ),
            ]
            for equipment in equipment_rows:
                if db.scalar(
                    select(Equipment).where(
                        Equipment.serial_number == equipment.serial_number
                    )
                ) is None:
                    db.add(equipment)
            db.flush()

            tickets = [
                Ticket(
                    id=_demo_uuid("ticket-1"),
                    code="TKT-DEMO-0001",
                    centre_id=_demo_uuid("centre-1"),
                    equipment_id=_demo_uuid("equipment-1"),
                    visitor_user_id=admin.id,
                    service_type_id=services["breakdown"].id,
                    status=TicketStatus.PENDING_APPROVAL,
                    approval_state=ApprovalState.PENDING,
                    manager_user_id=admin.id,
                    summary="X-ray tube fails during exposure; centre reports intermittent error.",
                    submitted_at=now,
                ),
                Ticket(
                    id=_demo_uuid("ticket-2"),
                    code="TKT-DEMO-0002",
                    centre_id=_demo_uuid("centre-2"),
                    equipment_id=_demo_uuid("equipment-2"),
                    visitor_user_id=admin.id,
                    service_type_id=services["preventive"].id,
                    status=TicketStatus.IN_PROGRESS,
                    approval_state=ApprovalState.APPROVED,
                    manager_user_id=admin.id,
                    summary="Annual preventive service and probe check.",
                    submitted_at=now,
                    approved_at=now,
                    started_at=now,
                ),
                Ticket(
                    id=_demo_uuid("ticket-3"),
                    code="TKT-DEMO-0003",
                    centre_id=_demo_uuid("centre-1"),
                    equipment_id=_demo_uuid("equipment-1"),
                    visitor_user_id=admin.id,
                    service_type_id=services["amc"].id,
                    status=TicketStatus.COMPLETED,
                    approval_state=ApprovalState.APPROVED,
                    manager_user_id=admin.id,
                    summary="AMC calibration visit.",
                    completion_notes="Calibration completed; tube alignment checked.",
                    feedback_rating=5,
                    feedback_text="Quick and clear service.",
                    submitted_at=now,
                    approved_at=now,
                    started_at=now,
                    completed_at=now,
                ),
            ]
            for ticket in tickets:
                if db.scalar(select(Ticket).where(Ticket.code == ticket.code)) is None:
                    db.add(ticket)
            db.flush()

            events = [
                ("ticket-1", "ticket.created", None, "pending_approval", "Created from demo seed."),
                ("ticket-2", "ticket.created", None, "pending_approval", "Created from demo seed."),
                ("ticket-2", "ticket.approved", "pending_approval", "approved", "Approved for the visit."),
                ("ticket-2", "ticket.started", "approved", "in_progress", "Engineer started the visit."),
                ("ticket-3", "ticket.created", None, "pending_approval", "Created from demo seed."),
                ("ticket-3", "ticket.approved", "pending_approval", "approved", "Approved for the visit."),
                ("ticket-3", "ticket.started", "approved", "in_progress", "Engineer started the visit."),
                ("ticket-3", "ticket.completed", "in_progress", "completed", "Completion recorded."),
            ]
            for index, (ticket_key, event_type, from_status, to_status, comment) in enumerate(
                events, start=1
            ):
                event_id = _demo_uuid(f"event-{index}")
                if db.get(TicketEvent, event_id) is None:
                    db.add(
                        TicketEvent(
                            id=event_id,
                            ticket_id=_demo_uuid(ticket_key),
                            event_type=event_type,
                            from_status=from_status,
                            to_status=to_status,
                            actor_user_id=admin.id,
                            comment=comment,
                            created_at=now,
                        )
                    )
            db.flush()

            central_store = db.scalar(
                select(StockLocation).where(StockLocation.code == "CENTRAL-STORE")
            )
            if central_store is None:
                central_store = StockLocation(
                    id=_demo_uuid("location-central"),
                    code="CENTRAL-STORE",
                    name="Central store",
                    kind="stores",
                    active=True,
                )
                db.add(central_store)
                db.flush()

            materials = [
                Material(
                    id=_demo_uuid("material-1"),
                    code="MAT-DEMO-001",
                    name="X-ray tube fuse 5A",
                    unit="pcs",
                    default_location_id=central_store.id,
                ),
                Material(
                    id=_demo_uuid("material-2"),
                    code="MAT-DEMO-002",
                    name="Ultrasound probe gel",
                    unit="bottle",
                    default_location_id=central_store.id,
                ),
                Material(
                    id=_demo_uuid("material-3"),
                    code="MAT-DEMO-003",
                    name="Cooling fan assembly",
                    unit="pcs",
                    default_location_id=central_store.id,
                ),
            ]
            for material in materials:
                if db.scalar(select(Material).where(Material.code == material.code)) is None:
                    db.add(material)
            db.flush()

            transactions = [
                InventoryTransaction(
                    id=_demo_uuid("txn-1"),
                    material_id=_demo_uuid("material-1"),
                    transaction_type=InventoryTxnType.RETURNED,
                    condition="new",
                    quantity=Decimal("10"),
                    unit="pcs",
                    status=InventoryTxnStatus.APPROVED,
                    submitted_by=admin.id,
                    approved_by=admin.id,
                    approved_at=now,
                    location_id=central_store.id,
                    reason="Opening demo stock.",
                ),
                InventoryTransaction(
                    id=_demo_uuid("txn-2"),
                    material_id=_demo_uuid("material-1"),
                    ticket_id=_demo_uuid("ticket-2"),
                    transaction_type=InventoryTxnType.USED,
                    condition="used",
                    quantity=Decimal("2"),
                    unit="pcs",
                    status=InventoryTxnStatus.PROPOSED,
                    submitted_by=admin.id,
                    location_id=central_store.id,
                    reason="Two fuses used during preventive service.",
                ),
                InventoryTransaction(
                    id=_demo_uuid("txn-3"),
                    material_id=_demo_uuid("material-2"),
                    transaction_type=InventoryTxnType.RETURNED,
                    condition="new",
                    quantity=Decimal("5"),
                    unit="bottle",
                    status=InventoryTxnStatus.APPROVED,
                    submitted_by=admin.id,
                    approved_by=admin.id,
                    approved_at=now,
                    location_id=central_store.id,
                    reason="Opening demo stock.",
                ),
                InventoryTransaction(
                    id=_demo_uuid("txn-4"),
                    material_id=_demo_uuid("material-2"),
                    ticket_id=_demo_uuid("ticket-3"),
                    transaction_type=InventoryTxnType.USED,
                    condition="used",
                    quantity=Decimal("1"),
                    unit="bottle",
                    status=InventoryTxnStatus.APPROVED,
                    submitted_by=admin.id,
                    approved_by=admin.id,
                    approved_at=now,
                    location_id=central_store.id,
                    reason="Probe gel used during calibration.",
                ),
                InventoryTransaction(
                    id=_demo_uuid("txn-5"),
                    material_id=_demo_uuid("material-3"),
                    ticket_id=_demo_uuid("ticket-2"),
                    transaction_type=InventoryTxnType.DAMAGED,
                    condition="used",
                    quantity=Decimal("1"),
                    unit="pcs",
                    status=InventoryTxnStatus.REJECTED,
                    submitted_by=admin.id,
                    approved_by=admin.id,
                    approved_at=now,
                    location_id=central_store.id,
                    reason="Damaged fan assembly; rejected in demo.",
                ),
            ]
            for transaction in transactions:
                if db.get(InventoryTransaction, transaction.id) is None:
                    db.add(transaction)

            change_requests = [
                CentreChangeRequest(
                    id=_demo_uuid("change-create"),
                    kind=ChangeRequestKind.CREATE,
                    proposed_values={
                        "centre": {
                            "centre_name": "Lakeview Polyclinic",
                            "centre_code": None,
                            "owner_name": "Dr. N. Shah",
                            "contact_name": "Reception",
                            "phones": ["+919812345678"],
                            "services": ["amc", "preventive"],
                            "working_hours": "9:00-18:00",
                        },
                        "address": {
                            "line1": "12 Lake Road",
                            "line2": "Near Bus Depot",
                            "locality": "Andheri East",
                            "district": "Mumbai Suburban",
                            "state": "Maharashtra",
                            "pin": "400069",
                            "verification_status": "unverified",
                        },
                        "location": {"latitude": 19.1136, "longitude": 72.8697},
                    },
                    reason="New centre captured during a demo field visit.",
                    requester_user_id=admin.id,
                    status=ChangeRequestStatus.PENDING,
                ),
                CentreChangeRequest(
                    id=_demo_uuid("change-update"),
                    centre_id=_demo_uuid("centre-1"),
                    kind=ChangeRequestKind.UPDATE,
                    previous_values={
                        "centre": {"working_hours": "9:00-18:00"},
                        "address": {"line1": "14 Sunrise Road", "district": "Mumbai Suburban"},
                    },
                    proposed_values={"changes": {"working_hours": "8:00-20:00"}},
                    reason="Centre requested extended working hours.",
                    requester_user_id=admin.id,
                    status=ChangeRequestStatus.PENDING,
                ),
            ]
            for request in change_requests:
                if db.get(CentreChangeRequest, request.id) is None:
                    db.add(request)

            db.commit()
            # F-03 follow-up: the demo writes ledger rows directly, so the
            # materialised balance projection has to be rebuilt after seeding.
            inventory_service.recompute_balances(db)
            print(
                "Demo data ready: "
                f"{len(addresses)} addresses, 3 centres, 2 equipment, 3 tickets, "
                "3 materials, 5 inventory transactions, 2 pending change requests."
            )
        return 0
    finally:
        engine.dispose()


def _dispatch_notifications(args: argparse.Namespace) -> int:
    """Send due customer verification-code rows via the configured provider.

    D-04 Phase 0: with VERIFICATION_DELIVERY_CHANNEL=log this renders the
    fake-provider message to stdout for local/staging; the SMS provider
    lands in Phase 1 (PD-11).
    """
    settings = Settings()
    engine = build_engine(settings)
    try:
        if settings.auto_create_tables:
            create_schema(engine)
        try:
            provider = notifications_service.build_notification_provider(
                settings, echo=True
            )
        except RuntimeError as exc:
            print(str(exc), file=sys.stderr)
            return 2
        if provider is None:
            print("VERIFICATION_DELIVERY_CHANNEL=none; nothing to dispatch.")
            return 0
        factory = build_session_factory(engine)
        with factory() as db:
            sent = notifications_service.dispatch_pending(
                db, provider, settings, limit=args.limit
            )
        print(f"Dispatched {sent} notification(s).")
        return 0
    finally:
        engine.dispose()


def _dispatch_commercial_events(args: argparse.Namespace) -> int:
    """Publish pending commercial outbox events (MOD-04 Slice C).

    Publication is gated by COMMERCIAL_EVENTS_ENABLED: rows are recorded
    transactionally at the state change, but the four COM families stay
    blocked on D-03 evidence, so this is a no-op until operations enable it.
    """
    settings = Settings()
    engine = build_engine(settings)
    try:
        if settings.auto_create_tables:
            create_schema(engine)
        if not settings.commercial_events_enabled:
            print("COMMERCIAL_EVENTS_ENABLED=false; commercial events stay queued.")
            return 0
        factory = build_session_factory(engine)
        with factory() as db:
            sent = commercial_service.dispatch_pending_commercial_events(
                db, settings=settings, limit=args.limit
            )
        print(f"Published {sent} commercial event(s).")
        return 0
    finally:
        engine.dispose()


def _commercial_outbox_report(args: argparse.Namespace) -> int:
    """Visibility over pending commercial outbox facts (MOD-07 Phase 0).

    Read-only: counts by event type/status and the oldest pending row's
    age, so operations can see finance-earmarked facts accumulate while
    publication stays D-03 gated. Publishes nothing.
    """
    settings = Settings()
    engine = build_engine(settings)
    try:
        if settings.auto_create_tables:
            create_schema(engine)
        factory = build_session_factory(engine)
        with factory() as db:
            report = commercial_service.commercial_outbox_report(db, settings=settings)
        enabled = "true" if report["events_enabled"] else "false"
        print(f"Commercial outbox report (events_enabled={enabled})")
        print(
            f"pending={report['pending_total']} "
            f"published={report['published_total']} "
            f"failed={report['failed_total']}"
        )
        oldest = report["oldest_pending_at"]
        if oldest is not None:
            print(
                f"oldest_pending={oldest.isoformat()} "
                f"age_seconds={report['oldest_pending_age_seconds']}"
            )
        else:
            print("oldest_pending=none")
        for entry in report["types"]:
            line = (
                f"{entry['event_type']} pending={entry['pending']} "
                f"published={entry['published']} failed={entry['failed']}"
            )
            if entry["oldest_pending_at"] is not None:
                line += f" oldest_pending={entry['oldest_pending_at'].isoformat()}"
            print(line)
        return 0
    finally:
        engine.dispose()


def _rebuild_inventory_balances(args: argparse.Namespace) -> int:
    """Rebuild the materialised availability projection from the ledger.

    ``--check`` recomputes in memory and compares instead of writing, so it can
    run in CI or on a production copy as the drift guard after any manual data
    fix. Exit 1 means the projection is out of sync (then rerun without
    ``--check`` against a writable database).
    """
    settings = Settings()
    engine = build_engine(settings)
    try:
        if settings.auto_create_tables:
            create_schema(engine)
        factory = build_session_factory(engine)
        material_id = uuid.UUID(args.material_id) if args.material_id else None
        with factory() as db:
            if args.check:
                status = inventory_service.projection_status(
                    db, material_id=material_id
                )
                if status["drift_count"]:
                    print(
                        f"inventory balances STALE: {status['drift_count']} drift item(s)",
                        file=sys.stderr,
                    )
                    for entry in status["items"][:20]:
                        print(
                            "  material={material_id} location={location_id} "
                            "balance_on_hand={balance_on_hand} "
                            "ledger_on_hand={ledger_on_hand} "
                            "difference={difference}".format(**entry),
                            file=sys.stderr,
                        )
                    return 1
                print("inventory balances match the ledger")
                return 0
            written = inventory_service.recompute_balances(
                db, material_id=material_id
            )
            print(f"inventory balances rebuilt: {written} row(s)")
            return 0
    finally:
        engine.dispose()


def _inventory_approval_reminders(args: argparse.Namespace) -> int:
    """MW-10: enqueue due approval reminders/escalations for proposed moves."""
    settings = Settings()
    engine = build_engine(settings)
    try:
        if settings.auto_create_tables:
            create_schema(engine)
        factory = build_session_factory(engine)
        now = None
        if getattr(args, "now", None):
            now = datetime.fromisoformat(args.now)
            if now.tzinfo is None:
                now = now.replace(tzinfo=timezone.utc)
        with factory() as db:
            result = inventory_service.process_inventory_approval_reminders(
                db, now=now, settings=settings
            )
        print(
            "Inventory approval reminders: "
            f"{result['reminders_enqueued']} reminder(s), "
            f"{result['escalations_enqueued']} escalation(s)."
        )
        return 0
    finally:
        engine.dispose()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Anita field service administration")
    subparsers = parser.add_subparsers(dest="command", required=True)

    create = subparsers.add_parser(
        "create-user",
        help="Create or update a dashboard user with a password and exact roles.",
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

    seed = subparsers.add_parser(
        "seed-demo",
        help="Create idempotent demo centres, equipment, tickets, materials and queues.",
    )
    seed.add_argument(
        "--reset",
        action="store_true",
        help="Delete the demo rows before recreating them (demo rows only).",
    )
    seed.set_defaults(func=_seed_demo)

    dispatch = subparsers.add_parser(
        "dispatch-notifications",
        help="Send due customer verification-code notifications (D-04).",
    )
    dispatch.add_argument(
        "--limit",
        type=int,
        default=100,
        help="Maximum pending rows to process in this run.",
    )
    dispatch.set_defaults(func=_dispatch_notifications)

    reminders = subparsers.add_parser(
        "inventory-approval-reminders",
        help="Enqueue due approval reminders/escalations for proposed inventory movements (MW-10).",
    )
    reminders.add_argument(
        "--now",
        default=None,
        help="Optional ISO-8601 clock override for backfills/tests.",
    )
    reminders.set_defaults(func=_inventory_approval_reminders)

    dispatch_events = subparsers.add_parser(
        "dispatch-commercial-events",
        help="Publish recorded commercial outbox events (MOD-04; D-03 gated).",
    )
    dispatch_events.add_argument(
        "--limit",
        type=int,
        default=100,
        help="Maximum pending events to publish in this run.",
    )
    dispatch_events.set_defaults(func=_dispatch_commercial_events)

    outbox_report = subparsers.add_parser(
        "commercial-outbox-report",
        help="Report commercial outbox counts and pending age (MOD-07 Phase 0).",
    )
    outbox_report.set_defaults(func=_commercial_outbox_report)

    balances = subparsers.add_parser(
        "rebuild-inventory-balances",
        help="Rebuild or verify the materialised availability projection (F-03).",
    )
    balances.add_argument(
        "--material-id",
        default=None,
        help="Limit the rebuild/check to one material UUID.",
    )
    balances.add_argument(
        "--check",
        action="store_true",
        help="Compare with a from-ledger recompute; exit 1 on drift, write nothing.",
    )
    balances.set_defaults(func=_rebuild_inventory_balances)

    break_glass = subparsers.add_parser(
        "break-glass-admin",
        help="Create/disable the ADR-003 break-glass emergency administrator.",
    )
    break_glass.add_argument("--phone", required=True, help="E.164 phone, e.g. +919876543210")
    break_glass.add_argument("--name", default="Break-glass administrator")
    break_glass.add_argument(
        "--password",
        default=None,
        help="Password (prompted when omitted; never echoed).",
    )
    break_glass.add_argument(
        "--disable",
        action="store_true",
        help="Revoke break-glass flag and clear the password.",
    )
    break_glass.set_defaults(func=_break_glass_admin)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
