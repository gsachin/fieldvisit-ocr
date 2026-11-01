"""Import every model so SQLAlchemy metadata and Alembic autogenerate see them."""

from app.db.models.control import (
    ApprovalRule,
    AuditLog,
    IdempotencyKey,
    NotificationOutbox,
)
from app.db.models.enums import (
    AddressSource,
    AddressVerification,
    ApprovalState,
    AttachmentKind,
    CentreStatus,
    ChangeRequestKind,
    ChangeRequestStatus,
    DocumentType,
    InventoryTxnStatus,
    InventoryTxnType,
    NotificationStatus,
    RoleCode,
    SubmissionKind,
    SubmissionStatus,
    TicketStatus,
    UserStatus,
)
from app.db.models.identity import Role, Team, TeamMember, User, UserRole
from app.db.models.intake import Attachment, Submission
from app.db.models.inventory import InventoryTransaction, Material
from app.db.models.master import (
    Address,
    Centre,
    CentreChangeRequest,
    Equipment,
    EquipmentModel,
)
from app.db.models.service import ServiceType, Ticket, TicketEvent, VerificationCode

__all__ = [
    "AddressSource",
    "AddressVerification",
    "Address",
    "ApprovalState",
    "AttachmentKind",
    "CentreStatus",
    "ChangeRequestKind",
    "ChangeRequestStatus",
    "DocumentType",
    "InventoryTxnStatus",
    "InventoryTxnType",
    "NotificationStatus",
    "RoleCode",
    "SubmissionKind",
    "SubmissionStatus",
    "TicketStatus",
    "UserStatus",
    "ApprovalRule",
    "Attachment",
    "AuditLog",
    "Centre",
    "CentreChangeRequest",
    "Equipment",
    "EquipmentModel",
    "IdempotencyKey",
    "InventoryTransaction",
    "Material",
    "NotificationOutbox",
    "Role",
    "ServiceType",
    "Submission",
    "Team",
    "TeamMember",
    "Ticket",
    "TicketEvent",
    "User",
    "UserRole",
    "VerificationCode",
]
