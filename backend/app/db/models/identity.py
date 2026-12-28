from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, UniqueConstraint, Uuid, text
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin
from app.db.models.enums import RoleCode, UserStatus


def _enum(enum_cls, name: str, length: int) -> SAEnum:
    return SAEnum(
        enum_cls,
        native_enum=False,
        length=length,
        create_constraint=True,
        name=name,
        values_callable=lambda cls: [item.value for item in cls],
    )


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        Index(
            "uq_users_external_subject",
            "external_provider",
            "external_subject",
            unique=True,
            sqlite_where=text("external_subject IS NOT NULL"),
            postgresql_where=text("external_subject IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    phone: Mapped[str] = mapped_column(String(20), unique=True, nullable=False, index=True)
    # ADR-003 Phase 0 identity linking: IdP (provider, subject) bound to this
    # local user. Both NULL until linked; partial-unique keeps unlinked
    # in-house users (and multi-provider history) unambiguous.
    external_provider: Mapped[str | None] = mapped_column(String(60), nullable=True)
    external_subject: Mapped[str | None] = mapped_column(String(255), nullable=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str | None] = mapped_column(String(320), unique=True, nullable=True)
    employee_code: Mapped[str | None] = mapped_column(String(50), unique=True, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # ADR-003 break-glass: only accounts flagged here may password-login in
    # oidc mode, and only while BREAK_GLASS_ENABLED is configured.
    is_break_glass: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    status: Mapped[UserStatus] = mapped_column(
        _enum(UserStatus, "user_status", 24),
        default=UserStatus.PENDING_VERIFICATION,
        nullable=False,
        index=True,
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    label: Mapped[str] = mapped_column(String(100), nullable=False)

    @classmethod
    def seed_rows(cls) -> list[dict[str, str]]:
        return [
            {"code": RoleCode.FIELD_VISITOR.value, "label": "Field visitor / service engineer"},
            {"code": RoleCode.REPORTING_MANAGER.value, "label": "Reporting manager"},
            {"code": RoleCode.MASTER_DATA_ADMIN.value, "label": "Master-data administrator"},
            {"code": RoleCode.INVENTORY_USER.value, "label": "Inventory / store user"},
            {"code": RoleCode.WEBSITE_ADMIN.value, "label": "Website / content administrator"},
            {"code": RoleCode.SYSTEM_ADMIN.value, "label": "System administrator"},
            # T14/D7: Accounts approves quotations; seeded at runtime like the rest.
            {"code": RoleCode.ACCOUNTS.value, "label": "Accounts user"},
        ]


class UserRole(Base):
    __tablename__ = "user_roles"
    __table_args__ = (UniqueConstraint("user_id", "role_id", name="uq_user_roles_user_role"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("roles.id", ondelete="CASCADE"), nullable=False, index=True
    )


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    manager_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )


class TeamMember(Base):
    __tablename__ = "team_members"

    team_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
