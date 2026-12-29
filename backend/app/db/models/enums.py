from __future__ import annotations

from enum import Enum


class UserStatus(str, Enum):
    PENDING_VERIFICATION = "pending_verification"
    ACTIVE = "active"
    SUSPENDED = "suspended"


class RoleCode(str, Enum):
    FIELD_VISITOR = "field_visitor"
    REPORTING_MANAGER = "reporting_manager"
    MASTER_DATA_ADMIN = "master_data_admin"
    INVENTORY_USER = "inventory_user"
    WEBSITE_ADMIN = "website_admin"
    SYSTEM_ADMIN = "system_admin"
    # T14/D7: Accounts user — commercial approval of quotations.
    ACCOUNTS = "accounts"


class SubmissionKind(str, Enum):
    CENTRE = "centre"
    EQUIPMENT = "equipment"
    MATERIAL = "material"
    FEEDBACK = "feedback"


class SubmissionStatus(str, Enum):
    RECEIVED = "received"
    EXTRACTED = "extracted"
    CORRECTED = "corrected"
    PROPOSED = "proposed"
    REJECTED = "rejected"


class DocumentType(str, Enum):
    CENTRE_CARD = "centre_card"
    NAMEPLATE = "nameplate"
    MATERIAL_SLIP = "material_slip"


class AttachmentKind(str, Enum):
    CENTRE_PHOTO = "centre_photo"
    SERIAL_PHOTO = "serial_photo"
    MATERIAL_SLIP = "material_slip"
    COMPLETION_EVIDENCE = "completion_evidence"
    OTHER = "other"
    # CQW/Step 5: internal quotation context captured by the field engineer
    # (description supporting files). Linked to a quotation via
    # Attachment.quotation_id; never customer-facing, never in the PDF.
    QUOTATION_NOTE = "quotation_note"


class ModelReviewState(str, Enum):
    NOT_REQUIRED = "not_required"
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class AddressVerification(str, Enum):
    UNVERIFIED = "unverified"
    SUGGESTED = "suggested"
    CONFIRMED = "confirmed"


class AddressSource(str, Enum):
    OCR = "ocr"
    GEOCODER = "geocoder"
    MANUAL = "manual"


class CentreStatus(str, Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"
    MERGED = "merged"


class ChangeRequestKind(str, Enum):
    CREATE = "create"
    UPDATE = "update"
    MERGE = "merge"


class ChangeRequestStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    RETURNED = "returned"


class TicketStatus(str, Enum):
    DRAFT = "draft"
    SUBMITTED = "submitted"
    PENDING_APPROVAL = "pending_approval"
    APPROVED = "approved"
    IN_PROGRESS = "in_progress"
    AWAITING_INFORMATION = "awaiting_information"
    COMPLETED = "completed"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class ApprovalState(str, Enum):
    NOT_REQUIRED = "not_required"
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    RETURNED = "returned"


# MW-02 / DEC-04: ticket billing context. Only customer_billable chargeable
# used/replaced consumption needs a customer parts release.
TICKET_BILLING_MODES = frozenset(
    {"customer_billable", "warranty", "contract", "internal"}
)
DEFAULT_TICKET_BILLING_MODE = "customer_billable"


class InventoryTxnType(str, Enum):
    USED = "used"
    DAMAGED = "damaged"
    RETURNED = "returned"
    REPLACED = "replaced"
    ADJUSTMENT = "adjustment"
    # MW-01: direct-post opening stock (never created through the ticket path).
    OPENING = "opening"
    # MW-18: direct-post supplier receipt / GRN (never created via tickets).
    RECEIVED = "received"
    # MW-19: paired transfer movements (dispatch at source, receive/cancel at
    # destination/source). UI kind is "transfer".
    TRANSFER_OUT = "transfer_out"
    TRANSFER_IN = "transfer_in"
    # T15: physical issue of released parts (stock-out once at release) and
    # restoration of unconsumed issued stock when a release is reversed.
    ISSUED = "issued"
    ISSUE_REVERSED = "issue_reversed"


class InventoryTxnStatus(str, Enum):
    PROPOSED = "proposed"
    APPROVED = "approved"
    REJECTED = "rejected"


class NotificationStatus(str, Enum):
    PENDING = "pending"
    SENT = "sent"
    FAILED = "failed"
