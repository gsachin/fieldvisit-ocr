from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, JSONType, TimestampMixin, utcnow
from app.db.models.enums import NotificationStatus


def _enum(enum_cls, name: str, length: int) -> SAEnum:
    return SAEnum(
        enum_cls,
        native_enum=False,
        length=length,
        create_constraint=True,
        name=name,
        values_callable=lambda cls: [item.value for item in cls],
    )


class ApprovalRule(TimestampMixin, Base):
    __tablename__ = "approval_rules"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    service_type_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("service_types.id", ondelete="CASCADE"), nullable=True
    )
    condition: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    approver_role: Mapped[str] = mapped_column(String(40), nullable=False)
    priority: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # MOD-04 Slice C workflow extension. Existing ticket/material rules keep
    # scope="ticket" with no threshold (legacy evaluation unchanged);
    # quotation/purchase_order rules form ordered chains by `sequence`.
    scope: Mapped[str] = mapped_column(String(20), nullable=False, default="ticket", index=True)
    threshold_type: Mapped[str | None] = mapped_column(String(30), nullable=True)
    threshold_value: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class ApprovalDecision(Base):
    """One step in an approval chain (MOD-04 Slice C, TRD-15).

    Rows are created pending at submission (role snapshotted from the rule),
    decided exactly once in sequence order, and immutable after decision.
    A rejected/approved chain finalizes the entity; re-submission opens a
    new ``batch`` (unique per entity+rule+batch).
    """

    __tablename__ = "approval_decisions"
    __table_args__ = (
        UniqueConstraint(
            "entity_type", "entity_id", "rule_id", "batch",
            name="uq_approval_decisions_entity_rule_batch",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    entity_type: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    entity_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False, index=True)
    rule_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("approval_rules.id", ondelete="SET NULL"), nullable=True
    )
    batch: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    sequence_no: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    approver_role: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    on_behalf_of: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    request_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class ApprovalDelegation(Base):
    """Time-boxed delegation of an approver role to another user (TRD-15).

    The delegate decides pending steps for ``approver_role`` inside the
    window; decisions record the delegate as actor and the delegator in
    ``on_behalf_of``.
    """

    __tablename__ = "approval_delegations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    delegator_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    delegate_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    approver_role: Mapped[str] = mapped_column(String(40), nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class NotificationOutbox(Base):
    __tablename__ = "notifications_outbox"
    __table_args__ = (
        UniqueConstraint("dedupe_key", name="uq_notifications_outbox_dedupe_key"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # MW-10: legacy/phone-only rows keep phone; new per-recipient rows carry
    # recipient_user_id/recipient_phone and a dedupe key. phone is nullable so
    # a user without a phone can still have a failed outbox record/audit.
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    template_key: Mapped[str] = mapped_column(String(80), nullable=False)
    # MW-10: semantic event and recipient mapping for notification routing.
    event: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    recipient_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    recipient_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    dedupe_key: Mapped[str | None] = mapped_column(String(200), nullable=True)
    payload: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    status: Mapped[NotificationStatus] = mapped_column(
        _enum(NotificationStatus, "notification_status", 20),
        default=NotificationStatus.PENDING,
        nullable=False,
        index=True,
    )
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # D-04 delivery receipt (channel/provider/dispatch outcome). The code
    # itself is never stored here in plaintext: `code_ciphertext` holds
    # AES-GCM ciphertext only, purged on any terminal status.
    channel: Mapped[str | None] = mapped_column(String(20), nullable=True)
    provider: Mapped[str | None] = mapped_column(String(40), nullable=True)
    provider_message_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    code_ciphertext: Mapped[str | None] = mapped_column(Text, nullable=True)
    code_key_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # R-03: a code-bearing row is not always a ticket verification. `scope`
    # selects the record whose expiry/state the dispatcher checks
    # (`ticket_verification` | `centre_contact`) and `reference` is the
    # associated-data/id used for AES-GCM decryption.
    code_scope: Mapped[str] = mapped_column(
        String(30), default="ticket_verification", nullable=False
    )
    code_reference: Mapped[str | None] = mapped_column(String(120), nullable=True)
    last_error_code: Mapped[str | None] = mapped_column(String(80), nullable=True)


class NotificationInboxState(TimestampMixin, Base):
    """MW-16/DEC-08: per-user inbox read/dismiss state for routed notifications.

    The immutable notification record stays in ``notifications_outbox`` (one
    per recipient); this table stores only user-owned state. Rows are created
    lazily on first read/dismiss, so legacy/outbox-only rows have no fake
    historical read state and delivery failure never erases the inbox item.
    """

    __tablename__ = "notification_inbox_states"
    __table_args__ = (
        UniqueConstraint(
            "notification_id",
            "user_id",
            name="uq_notification_inbox_states_notification_user",
        ),
        Index(
            "ix_notification_inbox_states_user_state",
            "user_id",
            "read_at",
            "dismissed_at",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    notification_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("notifications_outbox.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    read_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    dismissed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class AuditLog(Base):
    __tablename__ = "audit_log"
    __table_args__ = (
        # MW-11/DEC-07: entity history read index.
        Index(
            "ix_audit_log_entity_entity_created",
            "entity",
            "entity_id",
            "created_at",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    entity: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    entity_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    request_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    before: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    after: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )


class IdempotencyKey(Base):
    __tablename__ = "idempotency_keys"

    scope: Mapped[str] = mapped_column(String(80), primary_key=True)
    key: Mapped[str] = mapped_column(String(128), primary_key=True)
    request_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    response_status: Mapped[int] = mapped_column(Integer, nullable=False)
    response_body: Mapped[dict] = mapped_column(JSONType, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
