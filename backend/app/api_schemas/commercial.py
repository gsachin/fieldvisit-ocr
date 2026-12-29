from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class CommercialReleaseCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quotation_ref: str = Field(min_length=1, max_length=80)
    po_ref: str = Field(min_length=1, max_length=80)
    quotation_amount_minor: int = Field(gt=0, le=1_000_000_000)
    po_amount_minor: int = Field(gt=0, le=1_000_000_000)


class CommercialReleaseOut(BaseModel):
    id: UUID
    ticket_id: UUID
    quotation_ref: str
    po_ref: str
    quotation_amount_minor: int
    po_amount_minor: int
    status: str
    released_by: UUID
    released_at: datetime


# --- MOD-04 Slice A: quotations, customer POs, parts releases ---


class QuotationLineIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["service", "part"]
    material_id: UUID | None = None
    # T13/AND-03: billable Service Master link. When present the server fills
    # description/hsn_sac/rate_paise/discount_paise/gst_rate_bp from the
    # catalogue row; the client values are ignored (the server prices it).
    service_id: UUID | None = None
    # CQW/Q01: optional — the server snapshots description from master data
    # for field submissions (material name / service name) and validates it
    # non-blank after resolution for preparer free-text lines.
    description: str | None = Field(default=None, max_length=300)
    hsn_sac: str | None = Field(default=None, max_length=20)
    quantity: Decimal = Field(gt=0, le=1_000_000)
    unit: str | None = Field(default=None, max_length=20)
    # CQW/Q01 (D-CQW-01..03): money fields are optional at the schema layer.
    # The service decides per role: web preparers may send deliberate values;
    # field_visitor sending ANY money value is rejected 422 (payload lock,
    # services/commercial.py). Server pricing overwrites field values anyway.
    rate_paise: int | None = Field(default=None, ge=0, le=1_000_000_000)
    discount_paise: int | None = Field(default=None, ge=0, le=1_000_000_000)
    gst_rate_bp: int | None = Field(default=None, ge=0, le=10000)

    @model_validator(mode="after")
    def _kind_material_consistency(self):
        if self.kind == "part" and self.material_id is None:
            raise ValueError("Part lines require a material.")
        if self.kind == "service" and self.material_id is not None:
            raise ValueError("Service lines cannot reference a material.")
        if self.service_id is not None and self.kind != "service":
            raise ValueError("Only service lines can reference a service.")
        return self


class QuotationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ticket_id: UUID
    lines: list[QuotationLineIn] = Field(min_length=1, max_length=100)
    valid_until: date | None = None
    terms: str | None = Field(default=None, max_length=2000)
    # Raw snapshot captured at the site; format/state validated at issue.
    customer_gstin: str | None = Field(default=None, max_length=32)
    # T14/D6: contingency sits outside the GST base and is added after tax.
    # Accepted only from web-preparer roles; a non-zero value from any other
    # role is refused server-side (services/commercial.py).
    contingency_paise: int = Field(default=0, ge=0, le=1_000_000_000)
    # CQW/Step 5 (D-CQW-04/05): optional internal context captured by the
    # field engineer. Description is free text (<=2000, same bound as terms);
    # attachment_ids links up to 5 already-uploaded quotation_note files on
    # this ticket. Internal web roles only — never in the issued PDF.
    description: str | None = Field(default=None, max_length=2000)
    attachment_ids: list[UUID] = Field(default_factory=list, max_length=5)


class QuotationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lines: list[QuotationLineIn] | None = Field(default=None, min_length=1, max_length=100)
    valid_until: date | None = None
    terms: str | None = Field(default=None, max_length=2000)
    customer_gstin: str | None = Field(default=None, max_length=32)
    contingency_paise: int | None = Field(default=None, ge=0, le=1_000_000_000)
    # CQW/Step 5: same context fields as create; PATCH semantics via
    # model_fields_set (explicit presence), draft-only (QUOTE_NOT_DRAFT).
    description: str | None = Field(default=None, max_length=2000)
    attachment_ids: list[UUID] | None = Field(default=None, max_length=5)


class QuotationLineOut(BaseModel):
    id: UUID
    line_no: int
    kind: str
    material_id: UUID | None = None
    service_id: UUID | None = None
    description: str
    hsn_sac: str | None = None
    quantity: Decimal
    unit: str | None = None
    # CQW/Q04 (D-CQW-03): money fields are nullable so the serializer can
    # mask them for field_visitor callers while the quotation is pre-approval
    # (draft/pending_approval/commercial_approved/inventory_verified).
    # Web roles always receive real values.
    rate_paise: int | None = None
    discount_paise: int | None = None
    gst_rate_bp: int | None = None
    line_total_paise: int | None = None
    tax_paise: int | None = None


class QuotationStockVerificationLine(BaseModel):
    """T14/D3: point-in-time per-line stock snapshot (no reservation)."""

    line_no: int
    material_id: UUID | None = None
    description: str
    location: str
    requested_quantity: Decimal
    available_quantity: Decimal
    shortage_quantity: Decimal


class QuotationStockVerification(BaseModel):
    decision: str
    reason: str | None = None
    verified_by: UUID
    verified_by_name: str | None = None
    verified_at: datetime
    material_line_count: int = 0
    lines: list[QuotationStockVerificationLine] = Field(default_factory=list)


class QuotationAttachmentOut(BaseModel):
    """CQW/Step 5: metadata for a linked quotation context file.

    Metadata only — file bytes are fetched separately through
    GET /v1/attachments/{id}/content under its own access rules
    (linked files: web context roles only, D-CQW-04).
    """

    id: UUID
    filename: str | None = None
    mime: str
    size_bytes: int
    created_at: datetime


class QuotationOut(BaseModel):
    id: UUID
    number: str | None = None
    ticket_id: UUID
    centre_id: UUID
    crm_id: str | None = None
    engineer_id: UUID
    status: str
    currency: str
    # CQW/Q04 (D-CQW-03): nullable for lifecycle-aware masking — field_visitor
    # callers receive None for every money key while the quotation is
    # pre-approval; issued/accepted/rejected/expired (the readymade document)
    # and all web roles always receive real values.
    subtotal_paise: int | None = None
    discount_paise: int | None = None
    taxable_paise: int | None = None
    cgst_paise: int | None = None
    sgst_paise: int | None = None
    igst_paise: int | None = None
    tax_paise: int | None = None
    total_paise: int | None = None
    # T14/D6: outside the GST base; grand total = total_paise + contingency.
    contingency_paise: int | None = None
    customer_gstin: str | None = None
    place_of_supply_state_code: str | None = None
    terms: str | None = None
    # CQW/Step 5 (D-CQW-04): optional internal context. Returned with the
    # quotation for web roles; Android ignores it after submit by design.
    description: str | None = None
    attachments: list[QuotationAttachmentOut] = Field(default_factory=list)
    valid_until: date | None = None
    version: int
    issued_at: datetime | None = None
    pdf_status: str = "not_generated"
    pdf_template_version: str | None = None
    pdf_generated_at: datetime | None = None
    pdf_error_code: str | None = None
    rejection_reason: str | None = None
    # T14/D3: latest stock-verification snapshot (approve or return).
    stock_verification: QuotationStockVerification | None = None
    # MDA-113: visible revision chain (parent = revised from, superseded_by).
    parent_quotation_id: UUID | None = None
    parent_number: str | None = None
    parent_version: int | None = None
    superseded_by_quotation_id: UUID | None = None
    superseded_by_version: int | None = None
    created_by: UUID | None = None
    created_by_name: str | None = None
    engineer_name: str | None = None
    created_at: datetime
    updated_at: datetime
    lines: list[QuotationLineOut] = Field(default_factory=list)


class QuotationStatusRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # T14/Q7 (FR-WEB-084): customer rejection carries mandatory remarks,
    # enforced here server-side (previously dashboard-only).
    reason: str = Field(min_length=1, max_length=500)


class QuotationVerifyStockRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approve", "return"]
    reason: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _return_requires_reason(self):
        if self.decision == "return" and not (self.reason or "").strip():
            raise ValueError(
                "A reason is required when returning a quotation from stock verification."
            )
        return self


class PurchaseOrderLineIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    description: str = Field(min_length=1, max_length=300)
    hsn_sac: str | None = Field(default=None, max_length=20)
    quantity: Decimal = Field(gt=0, le=1_000_000)
    rate_paise: int = Field(ge=0, le=1_000_000_000)
    discount_paise: int = Field(default=0, ge=0, le=1_000_000_000)
    gst_rate_bp: int = Field(ge=0, le=10000)


class PurchaseOrderCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quotation_id: UUID
    po_number: str = Field(min_length=1, max_length=80)
    po_date: date | None = None
    billing_address: str | None = Field(default=None, max_length=2000)
    delivery_address: str | None = Field(default=None, max_length=2000)
    pan: str | None = Field(default=None, max_length=32)
    gstin: str | None = Field(default=None, max_length=32)
    contact: str | None = Field(default=None, max_length=200)
    terms: str | None = Field(default=None, max_length=2000)
    document_attachment_id: UUID | None = None
    lines: list[PurchaseOrderLineIn] = Field(min_length=1, max_length=100)


class PurchaseOrderUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    po_number: str | None = Field(default=None, min_length=1, max_length=80)
    po_date: date | None = None
    billing_address: str | None = Field(default=None, max_length=2000)
    delivery_address: str | None = Field(default=None, max_length=2000)
    pan: str | None = Field(default=None, max_length=32)
    gstin: str | None = Field(default=None, max_length=32)
    contact: str | None = Field(default=None, max_length=200)
    terms: str | None = Field(default=None, max_length=2000)
    document_attachment_id: UUID | None = None
    lines: list[PurchaseOrderLineIn] | None = Field(default=None, min_length=1, max_length=100)


class PurchaseOrderLineOut(BaseModel):
    id: UUID
    line_no: int
    description: str
    hsn_sac: str | None = None
    quantity: Decimal
    rate_paise: int
    discount_paise: int
    gst_rate_bp: int
    taxable_paise: int
    tax_paise: int
    total_paise: int


class PurchaseOrderOut(BaseModel):
    id: UUID
    quotation_id: UUID
    po_number: str
    po_date: date | None = None
    value_paise: int
    quotation_total_paise: int
    mismatch_paise: int
    billing_address: str | None = None
    delivery_address: str | None = None
    pan_masked: str | None = None
    gstin: str | None = None
    contact: str | None = None
    terms: str | None = None
    document_attachment_id: UUID | None = None
    status: str
    approved_by: UUID | None = None
    approved_at: datetime | None = None
    exception_reason: str | None = None
    created_by: UUID | None = None
    created_by_name: str | None = None
    created_at: datetime
    updated_at: datetime
    lines: list[PurchaseOrderLineOut] = Field(default_factory=list)


class PurchaseOrderApproveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    exception_reason: str | None = Field(default=None, max_length=500)


class ReleaseLineIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    line_no: int = Field(ge=1)
    quantity: Decimal = Field(gt=0, le=1_000_000)
    # T15: serialised materials supply one serial per issued unit.
    part_serials: list[str] | None = Field(default=None, max_length=1000)

    @field_validator("part_serials")
    @classmethod
    def _clean_serials(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        cleaned: list[str] = []
        for raw in value:
            serial = (raw or "").strip()
            if not serial:
                raise ValueError("Serial numbers cannot be blank.")
            if len(serial) > 120:
                raise ValueError("Each serial must be 120 characters or fewer.")
            cleaned.append(serial)
        return cleaned


class ReleaseCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quotation_id: UUID
    purchase_order_id: UUID | None = None
    exception_type: Literal["warranty", "amc", "goodwill", "other"] | None = None
    exception_reason: str | None = Field(default=None, max_length=500)
    lines: list[ReleaseLineIn] = Field(min_length=1, max_length=100)


class PartsReleaseOut(BaseModel):
    id: UUID
    quotation_id: UUID
    purchase_order_id: UUID | None = None
    quotation_line_id: UUID
    ticket_id: UUID
    material_id: UUID
    quantity: Decimal
    status: str
    exception_type: str | None = None
    exception_reason: str | None = None
    blocked_reason: str | None = None
    reversal_of_id: UUID | None = None
    reversal_reason: str | None = None
    released_by: UUID
    released_at: datetime
    # T15: set when the release posted its stock-out ledger movement; null for
    # pre-T15 (legacy) releases, blocked rows and reversal rows.
    stock_posted_at: datetime | None = None


class PartsReleaseList(BaseModel):
    items: list[PartsReleaseOut] = Field(default_factory=list)


# --- MOD-04 Slice B: PDF, delivery log, register ---


class QuotationPdfGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    force: bool = False


class QuotationSendRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    channel: Literal["link", "email"] = "link"


class CommercialDeliveryEventOut(BaseModel):
    id: UUID
    quotation_id: UUID
    channel: str
    recipient_masked: str | None = None
    sender_user_id: UUID | None = None
    provider: str | None = None
    provider_message_id: str | None = None
    status: str
    attempts: int
    expires_at: datetime | None = None
    created_at: datetime


class CommercialDeliveryEventList(BaseModel):
    items: list[CommercialDeliveryEventOut] = Field(default_factory=list)


class QuotationSendOut(BaseModel):
    delivery: CommercialDeliveryEventOut
    download_url: str
    expires_at: datetime | None = None


class CommercialRegisterItemOut(BaseModel):
    id: UUID
    number: str | None = None
    ticket_id: UUID
    ticket_code: str | None = None
    centre_id: UUID
    centre_name: str | None = None
    crm_id: str | None = None
    engineer_id: UUID
    status: str
    # CQW/Q04 (D-CQW-03): masked to None for field callers pre-approval.
    total_paise: int | None = None
    tax_paise: int | None = None
    # T14/D6: contingency shown as its own register line; never in tax.
    contingency_paise: int | None = None
    pdf_status: str = "not_generated"
    version: int
    # MDA-113: revision chain visible on every register row.
    parent_quotation_id: UUID | None = None
    parent_number: str | None = None
    parent_version: int | None = None
    superseded_by_quotation_id: UUID | None = None
    superseded_by_version: int | None = None
    is_superseded: bool = False
    issued_at: datetime | None = None
    valid_until: date | None = None
    created_at: datetime
    purchase_order_id: UUID | None = None
    po_number: str | None = None
    po_status: str | None = None
    po_value_paise: int | None = None
    mismatch_paise: int | None = None


class CommercialRegisterList(BaseModel):
    items: list[CommercialRegisterItemOut] = Field(default_factory=list)
    next_cursor: str | None = None


class CommercialRegisterSummaryOut(BaseModel):
    """Scoped KPI/ageing summary for the commercial register filters (G12/MDA-121).

    Counts and values cover every quotation matching the same role/filter scope
    as the register list (paging excluded). ``converted_bp`` is accepted
    quotations with an approved latest PO as basis points of accepted
    quotations (10000 = 100%; null when no accepted quotations match).
    ``expiring_7d_count`` counts issued/accepted quotations whose ``valid_until``
    falls between today and today + 7 days inclusive.
    """

    quotation_count: int = 0
    accepted_count: int = 0
    # CQW/Q04 (D-CQW-03): value aggregates are money — masked to None for
    # field callers (counts stay visible; they are not money).
    accepted_value_paise: int | None = None
    po_approved_count: int = 0
    po_approved_value_paise: int | None = None
    accepted_with_po_count: int = 0
    converted_bp: int | None = None
    mismatch_count: int = 0
    mismatch_total_paise: int | None = None
    expiring_7d_count: int = 0
    as_of_date: date


# --- MOD-04 Slice C: configurable approvals, release reversal ---

_THRESHOLD_TYPES = Literal[
    "total_paise_gte", "discount_paise_gte", "discount_bp_gte", "value_paise_gte"
]


class ApprovalRuleCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scope: Literal["quotation", "purchase_order"]
    approver_role: str = Field(min_length=1, max_length=40)
    threshold_type: _THRESHOLD_TYPES | None = None
    threshold_value: int | None = Field(default=None, ge=0)
    sequence: int = Field(default=1, ge=1, le=20)
    priority: int = Field(default=100, ge=0, le=10000)
    condition: dict = Field(default_factory=dict)
    active: bool = True


class ApprovalRuleUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approver_role: str | None = Field(default=None, min_length=1, max_length=40)
    threshold_type: _THRESHOLD_TYPES | None = None
    threshold_value: int | None = Field(default=None, ge=0)
    sequence: int | None = Field(default=None, ge=1, le=20)
    priority: int | None = Field(default=None, ge=0, le=10000)
    condition: dict | None = None
    active: bool | None = None


class ApprovalRuleOut(BaseModel):
    id: UUID
    scope: str
    approver_role: str
    threshold_type: str | None = None
    threshold_value: int | None = None
    sequence: int
    priority: int
    condition: dict = Field(default_factory=dict)
    active: bool
    created_at: datetime
    updated_at: datetime


class ApprovalDelegationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    delegate_user_id: UUID
    approver_role: str = Field(min_length=1, max_length=40)
    starts_at: datetime
    ends_at: datetime


class ApprovalDelegationOut(BaseModel):
    id: UUID
    delegator_user_id: UUID
    delegate_user_id: UUID
    approver_role: str
    starts_at: datetime
    ends_at: datetime
    created_at: datetime


class ApprovalDecisionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approved", "rejected"]
    reason: str | None = Field(default=None, max_length=500)


class ApprovalDecisionOut(BaseModel):
    id: UUID
    entity_type: str
    entity_id: UUID
    rule_id: UUID | None = None
    batch: int
    sequence_no: int
    approver_role: str
    status: str
    decided_by: UUID | None = None
    on_behalf_of: UUID | None = None
    reason: str | None = None
    decided_at: datetime | None = None
    created_at: datetime


class ApprovalChainOut(BaseModel):
    entity_type: str
    entity_id: UUID
    entity_status: str
    batch: int
    items: list[ApprovalDecisionOut] = Field(default_factory=list)


class ReleaseReverseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str | None = Field(default=None, max_length=500)


# --- MOD-07 Phase 0: finance handoff export + outbox report ---
# Read-only COM facts for manual finance entry/reconciliation. Rows carry
# stable Anita ids as the future ERP-CONN mapping keys; deliberately no
# invoice/payment fields anywhere (ADR-014).


class FinanceExportQuotationOut(BaseModel):
    quotation_id: UUID
    number: str | None = None
    ticket_id: UUID
    ticket_code: str | None = None
    centre_id: UUID
    centre_name: str | None = None
    customer_gstin: str | None = None
    centre_gstin: str | None = None
    place_of_supply_state_code: str | None = None
    status: str
    currency: str
    version: int
    subtotal_paise: int
    discount_paise: int
    taxable_paise: int
    cgst_paise: int
    sgst_paise: int
    igst_paise: int
    tax_paise: int
    total_paise: int
    issued_at: datetime | None = None
    created_at: datetime


class FinanceExportPurchaseOrderOut(BaseModel):
    po_id: UUID
    po_number: str
    quotation_id: UUID
    quotation_number: str | None = None
    ticket_id: UUID
    centre_id: UUID
    centre_name: str | None = None
    gstin: str | None = None
    status: str
    value_paise: int
    quotation_total_paise: int
    mismatch_paise: int
    po_date: date | None = None
    approved_at: datetime | None = None


class FinanceExportReleaseOut(BaseModel):
    release_id: UUID
    quotation_id: UUID
    quotation_number: str | None = None
    purchase_order_id: UUID | None = None
    po_number: str | None = None
    quotation_line_id: UUID
    ticket_id: UUID
    material_id: UUID
    material_code: str | None = None
    quantity: Decimal
    status: str
    exception_type: str | None = None
    reversal_of_id: UUID | None = None
    released_at: datetime


class FinanceExportCountsOut(BaseModel):
    quotations: int
    purchase_orders: int
    parts_releases: int


class FinanceExportOut(BaseModel):
    from_date: date | None = None
    to_date: date | None = None
    generated_at: datetime
    quotations: list[FinanceExportQuotationOut] = Field(default_factory=list)
    purchase_orders: list[FinanceExportPurchaseOrderOut] = Field(default_factory=list)
    parts_releases: list[FinanceExportReleaseOut] = Field(default_factory=list)
    counts: FinanceExportCountsOut


class CommercialOutboxTypeCountOut(BaseModel):
    event_type: str
    pending: int
    published: int
    failed: int = 0
    oldest_pending_at: datetime | None = None


class ApprovalInboxItemOut(BaseModel):
    id: UUID
    entity_type: str
    entity_id: UUID
    entity_status: str
    batch: int
    sequence_no: int
    approver_role: str
    delegated_by: str | None = None
    ticket_id: UUID | None = None
    ticket_code: str | None = None
    centre_name: str | None = None
    quotation_id: UUID | None = None
    quotation_number: str | None = None
    quotation_total_paise: int | None = None
    po_id: UUID | None = None
    po_number: str | None = None
    po_value_paise: int | None = None
    po_mismatch_paise: int | None = None
    exception_reason: str | None = None
    created_at: datetime


class ApprovalRecentlyDecidedOut(BaseModel):
    id: UUID
    entity_type: str
    entity_id: UUID
    quotation_id: UUID | None = None
    po_id: UUID | None = None
    quotation_number: str | None = None
    po_number: str | None = None
    centre_name: str | None = None
    ticket_code: str | None = None
    status: str
    reason: str | None = None
    decided_at: datetime | None = None


class ApprovalInboxList(BaseModel):
    items: list[ApprovalInboxItemOut] = Field(default_factory=list)
    next_cursor: str | None = None
    actionable_count: int = 0
    recently_decided: list[ApprovalRecentlyDecidedOut] = Field(default_factory=list)


class CommercialOutboxReportOut(BaseModel):
    generated_at: datetime
    events_enabled: bool
    pending_total: int
    published_total: int
    failed_total: int = 0
    oldest_pending_at: datetime | None = None
    oldest_pending_age_seconds: int | None = None
    types: list[CommercialOutboxTypeCountOut] = Field(default_factory=list)
