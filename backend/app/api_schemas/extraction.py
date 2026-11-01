from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.db.models.enums import DocumentType


class CentreAddress(BaseModel):
    model_config = ConfigDict(extra="ignore")

    line1: str | None = None
    line2: str | None = None
    locality: str | None = None
    district: str | None = None
    state: str | None = None
    pin: str | None = None
    post_office: str | None = None
    post_office_name: str | None = None


class CentreData(BaseModel):
    model_config = ConfigDict(extra="ignore")

    centre_name: str | None = None
    owner_name: str | None = None
    contact_name: str | None = None
    phones: list[str] = Field(default_factory=list)
    services: list[str] = Field(default_factory=list)
    working_hours: str | None = None
    centre_code: str | None = None
    address: CentreAddress = Field(default_factory=CentreAddress)
    visit_date: str | None = None


class CentreExtractRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    document_type: DocumentType = DocumentType.CENTRE_CARD
    locale: str = "en-IN"


class CentreExtractMeta(BaseModel):
    model: str
    prompt_version: str
    latency_ms: int
    usage: dict[str, int] | None = None


class CentreExtractResponse(BaseModel):
    submission_id: UUID
    document_type: DocumentType
    data: CentreData
    warnings: list[str] = Field(default_factory=list)
    auto_fixes: list[str] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)
    confidence: dict[str, float | None] = Field(default_factory=dict)
    meta: CentreExtractMeta


class NameplateData(BaseModel):
    model_config = ConfigDict(extra="ignore")

    make: str | None = None
    model: str | None = None
    serial_number: str | None = None
    equipment_type: str | None = None


class NameplateExtractResponse(BaseModel):
    submission_id: UUID
    document_type: DocumentType
    data: NameplateData
    warnings: list[str] = Field(default_factory=list)
    auto_fixes: list[str] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)
    confidence: dict[str, float | None] = Field(default_factory=dict)
    meta: CentreExtractMeta
