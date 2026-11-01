from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

SCHEMA_VERSION = "3.1"

CHANNEL_FIELDS = ["phones", "mobiles", "emails", "fax", "websites", "addresses", "supported_services"]

CONTACT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": ["name", "designation", *CHANNEL_FIELDS],
    "properties": {
        "name": {"type": ["string", "null"]},
        "designation": {"type": ["string", "null"]},
        "phones": {"type": "array", "items": {"type": "string"}},
        "mobiles": {"type": "array", "items": {"type": "string"}},
        "emails": {"type": "array", "items": {"type": "string"}},
        "fax": {"type": "array", "items": {"type": "string"}},
        "websites": {"type": "array", "items": {"type": "string"}},
        "addresses": {"type": "array", "items": {"type": "string"}},
        "supported_services": {"type": "array", "items": {"type": "string"}},
    },
}

OFFICE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": ["label", *CHANNEL_FIELDS],
    "properties": {
        "label": {"type": ["string", "null"]},
        "phones": {"type": "array", "items": {"type": "string"}},
        "mobiles": {"type": "array", "items": {"type": "string"}},
        "emails": {"type": "array", "items": {"type": "string"}},
        "fax": {"type": "array", "items": {"type": "string"}},
        "websites": {"type": "array", "items": {"type": "string"}},
        "addresses": {"type": "array", "items": {"type": "string"}},
        "supported_services": {"type": "array", "items": {"type": "string"}},
    },
}

REQUIRED_FIELDS = ["company", "contacts", "offices", "city", "state", "country", "warnings"]

CUSTOMER_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": REQUIRED_FIELDS,
    "properties": {
        "company": {"type": ["string", "null"]},
        "contacts": {"type": "array", "items": CONTACT_SCHEMA},
        "offices": {"type": "array", "items": OFFICE_SCHEMA},
        "city": {"type": ["string", "null"]},
        "state": {"type": ["string", "null"]},
        "country": {"type": ["string", "null"]},
        "warnings": {"type": "array", "items": {"type": "string"}},
    },
}


class ContactData(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = None
    designation: str | None = None
    phones: list[str] = Field(default_factory=list)
    mobiles: list[str] = Field(default_factory=list)
    emails: list[str] = Field(default_factory=list)
    fax: list[str] = Field(default_factory=list)
    websites: list[str] = Field(default_factory=list)
    addresses: list[str] = Field(default_factory=list)
    supported_services: list[str] = Field(default_factory=list)


class OfficeData(BaseModel):
    model_config = ConfigDict(extra="ignore")

    label: str | None = None
    phones: list[str] = Field(default_factory=list)
    mobiles: list[str] = Field(default_factory=list)
    emails: list[str] = Field(default_factory=list)
    fax: list[str] = Field(default_factory=list)
    websites: list[str] = Field(default_factory=list)
    addresses: list[str] = Field(default_factory=list)
    supported_services: list[str] = Field(default_factory=list)


class CustomerData(BaseModel):
    model_config = ConfigDict(extra="ignore")

    company: str | None = None
    contacts: list[ContactData] = Field(default_factory=list)
    offices: list[OfficeData] = Field(default_factory=list)

    # Flat, de-duplicated views for list screens, filtering, and older clients.
    phone_numbers: list[str] = Field(default_factory=list)
    mobile_numbers: list[str] = Field(default_factory=list)
    fax_numbers: list[str] = Field(default_factory=list)
    emails: list[str] = Field(default_factory=list)
    addresses: list[str] = Field(default_factory=list)
    websites: list[str] = Field(default_factory=list)
    supported_services: list[str] = Field(default_factory=list)

    locality: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    verification: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)

    # Corrections the backend made automatically. These are informational;
    # `warnings` holds only items that genuinely need a human to confirm.
    auto_fixes: list[str] = Field(default_factory=list)

    # Backward-compatible primary fields.
    name: str | None = None
    designation: str | None = None
    phone_number: str | None = None
    email: str | None = None
    address: str | None = None

    @model_validator(mode="after")
    def fill_primary_fields(self) -> "CustomerData":
        if self.name is None:
            self.name = next(
                (contact.name for contact in self.contacts if contact.name), None
            )
        if self.designation is None:
            self.designation = next(
                (contact.designation for contact in self.contacts if contact.designation),
                None,
            )
        if self.phone_number is None and self.phone_numbers:
            self.phone_number = self.phone_numbers[0]
        if self.phone_number is None and self.mobile_numbers:
            self.phone_number = self.mobile_numbers[0]
        if self.email is None and self.emails:
            self.email = self.emails[0]
        if self.address is None and self.addresses:
            self.address = self.addresses[0]
        return self


class ExtractRequest(BaseModel):
    ocr_text: str = Field(min_length=1)
    locale: str = "en-IN"
    schema_version: str = SCHEMA_VERSION
    request_id: str | None = None


class ExtractMeta(BaseModel):
    model: str
    prompt_version: str
    latency_ms: int
    usage: dict[str, int] | None = None


class ExtractResponse(BaseModel):
    request_id: str
    data: CustomerData
    meta: ExtractMeta


class VisitPayload(BaseModel):
    """The visit record the Android app queues locally and syncs here."""

    model_config = ConfigDict(extra="allow")

    id: str = Field(min_length=8)
    employee_id: str | None = None
    employee_name: str | None = None
    company: str | None = None
    contacts: list[ContactData] = Field(default_factory=list)
    offices: list[OfficeData] = Field(default_factory=list)
    name: str | None = None
    designation: str | None = None
    phone_number: str | None = None
    email: str | None = None
    address: str | None = None
    phone_numbers: list[str] = Field(default_factory=list)
    mobile_numbers: list[str] = Field(default_factory=list)
    fax_numbers: list[str] = Field(default_factory=list)
    emails: list[str] = Field(default_factory=list)
    addresses: list[str] = Field(default_factory=list)
    websites: list[str] = Field(default_factory=list)
    supported_services: list[str] = Field(default_factory=list)
    locality: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    verification: list[str] = Field(default_factory=list)
    auto_fixes: list[str] = Field(default_factory=list)
    raw_ocr: str | None = None
    ocr_confidence: float | None = None
    mobile_lat: float | None = None
    mobile_lon: float | None = None
    mobile_accuracy: float | None = None
    address_lat: float | None = None
    address_lon: float | None = None
    matched_address: str | None = None
    captured_at: str | None = None
    submitted_at: str | None = None
    model_name: str | None = None
    prompt_version: str | None = None
    warnings: list[str] = Field(default_factory=list)


class VisitStored(BaseModel):
    id: str
    stored_at: str


class VisitList(BaseModel):
    items: list[dict[str, Any]]
    count: int


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    model: str
    prompt_version: str
    structured_mode: str


class ReadyResponse(BaseModel):
    status: str
    model: str
    upstream: str | None = None


class ConfigResponse(BaseModel):
    schema_version: str
    max_input_chars: int
    model: str
    prompt_version: str
    structured_mode: str
