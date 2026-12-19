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


class InventoryTxnType(str, Enum):
    USED = "used"
    DAMAGED = "damaged"
    RETURNED = "returned"
    REPLACED = "replaced"
    ADJUSTMENT = "adjustment"


class InventoryTxnStatus(str, Enum):
    PROPOSED = "proposed"
    APPROVED = "approved"
    REJECTED = "rejected"


class NotificationStatus(str, Enum):
    PENDING = "pending"
    SENT = "sent"
    FAILED = "failed"
