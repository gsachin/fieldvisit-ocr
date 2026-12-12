from __future__ import annotations

import os
from collections.abc import Iterator

from fastapi import Request
from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings
from app.db.base import Base
from app.db.models import Role, ServiceType


def build_engine(settings: Settings) -> Engine:
    url = settings.database_url
    connect_args: dict[str, object] = {}
    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        prefix = "sqlite:///"
        if url.startswith(prefix):
            path = url[len(prefix) :]
            if path and path != ":memory:":
                directory = os.path.dirname(os.path.abspath(path))
                if directory:
                    os.makedirs(directory, exist_ok=True)
    return create_engine(
        url,
        future=True,
        pool_pre_ping=not url.startswith("sqlite"),
        connect_args=connect_args,
        **(
            {}
            if url.startswith("sqlite")
            else {
                "pool_size": settings.db_pool_size,
                "max_overflow": settings.db_max_overflow,
            }
        ),
    )


def build_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)


def create_schema(engine: Engine) -> None:
    Base.metadata.create_all(bind=engine)


def seed_reference_data(session: Session) -> None:
    existing_roles = set(session.scalars(select(Role.code)).all())
    for row in Role.seed_rows():
        if row["code"] not in existing_roles:
            session.add(Role(**row))

    existing_types = set(session.scalars(select(ServiceType.code)).all())
    for row in ServiceType.seed_rows():
        if row["code"] not in existing_types:
            session.add(ServiceType(**row))

    session.commit()


def get_db(request: Request) -> Iterator[Session]:
    factory: sessionmaker[Session] = request.app.state.session_factory
    with factory() as session:
        yield session
