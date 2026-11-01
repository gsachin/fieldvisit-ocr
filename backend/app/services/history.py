from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Attachment, Equipment, Ticket
from app.services import inventory as inventory_service
from app.services import masters as master_service
from app.services import submissions as submission_service
from app.services import tickets as ticket_service


def equipment_history(db: Session, equipment: Equipment) -> dict[str, Any]:
    tickets = db.scalars(
        select(Ticket)
        .where(Ticket.equipment_id == equipment.id)
        .order_by(Ticket.created_at.desc(), Ticket.id.desc())
        .limit(100)
    ).all()
    items: list[dict[str, Any]] = []
    for ticket in tickets:
        attachments = db.scalars(
            select(Attachment)
            .where(Attachment.ticket_id == ticket.id)
            .order_by(Attachment.created_at.desc())
        ).all()
        items.append(
            {
                **ticket_service.serialize_ticket(db, ticket, include_events=True),
                "materials": inventory_service.list_ticket_materials(db, ticket.id),
                "attachments": [
                    submission_service.serialize_attachment(attachment)
                    for attachment in attachments
                ],
            }
        )
    return {
        "equipment": master_service.serialize_equipment(db, equipment),
        "tickets": items,
        "ticket_count": len(items),
    }
