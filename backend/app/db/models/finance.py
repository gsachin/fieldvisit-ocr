from __future__ import annotations

import uuid

from sqlalchemy import Index, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class ExternalRef(TimestampMixin, Base):
    """Generic bridge from an Anita entity to an external system record.

    MOD-07 Phase 0 (docs/sdlc/28): the table lands empty-but-owned so the
    Phase 1 finance connector has a mapping home. Nothing writes here yet;
    Phase 1 records invoice-request references (`requested` -> provider
    status) written by ERP-CONN. References carry provenance only — they
    are never editable financial data, and no invoice/payment entity is
    created in Anita (ADR-014: billing stays out of scope).

    ``entity_id`` is deliberately a plain UUID with no foreign key: the
    owning entity may live in any service table, and ``owner_service`` +
    ``entity_type`` say which. ``external_id`` stays nullable so a
    `requested` ref can exist before the provider assigns its id.
    """

    __tablename__ = "external_refs"
    __table_args__ = (
        UniqueConstraint(
            "provider",
            "external_id",
            name="uq_external_refs_provider_external",
        ),
        UniqueConstraint(
            "owner_service",
            "entity_type",
            "entity_id",
            "provider",
            name="uq_external_refs_owner_entity_provider",
        ),
        Index(
            "ix_external_refs_owner_entity",
            "owner_service",
            "entity_type",
            "entity_id",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    owner_service: Mapped[str] = mapped_column(String(30), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    provider: Mapped[str] = mapped_column(String(60), nullable=False)
    external_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    external_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    payload_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
