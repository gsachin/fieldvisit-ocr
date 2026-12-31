"""Attach/replace evidence on ticket material movements (completion recovery path)."""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import TicketEvent
from tests.image_fixtures import image_bytes
from tests.step5_support import (
    add_material,
    approve_material,
    complete_ticket,
    create_material,
    in_progress_ticket,
    issue_and_verify_code,
    seed_stock,
    upload_ticket_evidence,
)


def _ready_ticket(client, headers, centre_id, mobile_headers, key: str):
    ticket = in_progress_ticket(
        client, headers, centre_id, mobile_headers, key=f"{key}-ticket"
    )
    upload_ticket_evidence(
        client,
        mobile_headers,
        ticket["id"],
        kind="completion_evidence",
        key=f"{key}-evidence",
    )
    issue_and_verify_code(client, mobile_headers, ticket["id"])
    return ticket


def _upload_jpeg(client, mobile_headers, ticket_id: str, *, kind: str, key: str):
    response = client.post(
        f"/v1/tickets/{ticket_id}/attachments",
        data={"kind": kind},
        files={"file": ("replacement.jpg", image_bytes("JPEG"), "image/jpeg")},
        headers={**mobile_headers, "Idempotency-Key": key},
    )
    assert response.status_code in (200, 201), response.text
    return response.json()


def _attach(client, headers, ticket_id: str, transaction_id: str, attachment_id: str, *, key: str):
    return client.post(
        f"/v1/tickets/{ticket_id}/materials/{transaction_id}/evidence",
        json={"evidence_attachment_id": attachment_id},
        headers={**headers, "Idempotency-Key": key},
    )


def _decide(client, headers, transaction_id: str, *, decision: str, key: str):
    response = client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json={
            "decision": decision,
            "comment": "Checked by inventory.",
            "reviewer_phone": "+919812345678",
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_attach_evidence_after_approval_unblocks_completion(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "attach-ok"
    )
    material = create_material(
        client, headers, code="ATTACH-OK-1", key="attach-ok-master"
    )
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=1, key="attach-ok-stock",
    )
    replaced = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="replaced", quantity=1, key="attach-ok-txn",
    )
    assert replaced.status_code == 201, replaced.text
    transaction_id = replaced.json()["id"]
    approve_material(client, headers, transaction_id, key="attach-ok-approve")

    blocked = complete_ticket(
        client, mobile_headers, ticket["id"], key="attach-ok-complete-1"
    )
    assert blocked.status_code == 422, blocked.text
    assert "replacement_photo" in blocked.json()["missing_fields"]

    evidence = _upload_jpeg(
        client, mobile_headers, ticket["id"], kind="material_slip",
        key="attach-ok-replacement-photo",
    )
    attached = _attach(
        client, mobile_headers, ticket["id"], transaction_id, evidence["id"],
        key="attach-ok-link",
    )
    assert attached.status_code == 200, attached.text
    assert attached.json()["evidence_attachment_id"] == evidence["id"]

    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key="attach-ok-complete-2"
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["status"] == "completed"

    factory = client.app.state.session_factory
    with factory() as db:
        events = db.scalars(
            select(TicketEvent).where(
                TicketEvent.ticket_id == uuid.UUID(ticket["id"]),
                TicketEvent.event_type == "ticket.material_evidence",
            )
        ).all()
        assert len(events) == 1
        assert events[0].payload["transaction_id"] == transaction_id
        assert events[0].payload["evidence_attachment_id"] == evidence["id"]


def test_attach_evidence_to_proposed_movement_then_approve_completes(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "attach-prop"
    )
    material = create_material(
        client, headers, code="ATTACH-PROP-1", key="attach-prop-master"
    )
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=1, key="attach-prop-stock",
    )
    replaced = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="replaced", quantity=1, key="attach-prop-txn",
    )
    assert replaced.status_code == 201, replaced.text
    transaction_id = replaced.json()["id"]
    evidence = _upload_jpeg(
        client, mobile_headers, ticket["id"], kind="other",
        key="attach-prop-replacement-photo",
    )
    attached = _attach(
        client, mobile_headers, ticket["id"], transaction_id, evidence["id"],
        key="attach-prop-link",
    )
    assert attached.status_code == 200, attached.text
    assert attached.json()["status"] == "proposed"
    assert attached.json()["evidence_attachment_id"] == evidence["id"]

    approve_material(client, headers, transaction_id, key="attach-prop-approve")
    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key="attach-prop-complete"
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["status"] == "completed"


def test_attach_evidence_replaces_existing_evidence(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "attach-replace"
    )
    material = create_material(
        client, headers, code="ATTACH-REPL-1", key="attach-repl-master"
    )
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=1, key="attach-repl-stock",
    )
    first = _upload_jpeg(
        client, mobile_headers, ticket["id"], kind="material_slip",
        key="attach-repl-ev1",
    )
    replaced = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="replaced", quantity=1,
        evidence_attachment_id=first["id"], key="attach-repl-txn",
    )
    assert replaced.status_code == 201, replaced.text
    second = _upload_jpeg(
        client, mobile_headers, ticket["id"], kind="material_slip",
        key="attach-repl-ev2",
    )
    replaced_evidence = _attach(
        client, mobile_headers, ticket["id"], replaced.json()["id"],
        second["id"], key="attach-repl-link",
    )
    assert replaced_evidence.status_code == 200, replaced_evidence.text
    assert replaced_evidence.json()["evidence_attachment_id"] == second["id"]


def test_attach_evidence_requires_ticket_owner_or_manager(
    client, headers, approved_centre, mobile_headers, register_user
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "attach-perm"
    )
    material = create_material(
        client, headers, code="ATTACH-PERM-1", key="attach-perm-master"
    )
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=1, key="attach-perm-stock",
    )
    replaced = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="replaced", quantity=1, key="attach-perm-txn",
    )
    assert replaced.status_code == 201, replaced.text
    evidence = _upload_jpeg(
        client, mobile_headers, ticket["id"], kind="material_slip",
        key="attach-perm-replacement-photo",
    )
    register_user(phone="+919700000099", name="Other User", key="attach-perm-other")
    forbidden = client.post(
        f"/v1/tickets/{ticket['id']}/materials/{replaced.json()['id']}/evidence",
        json={"evidence_attachment_id": evidence["id"]},
        headers={
            **headers,
            "X-Actor-Phone": "+919700000099",
            "Idempotency-Key": "attach-perm-link",
        },
    )
    assert forbidden.status_code == 403, forbidden.text


def test_attach_evidence_rejects_foreign_attachment(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "attach-foreign-1"
    )
    other_ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers,
        key="attach-foreign-2",
    )
    material = create_material(
        client, headers, code="ATTACH-FOREIGN-1", key="attach-foreign-master"
    )
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=1, key="attach-foreign-stock",
    )
    replaced = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="replaced", quantity=1, key="attach-foreign-txn",
    )
    assert replaced.status_code == 201, replaced.text
    foreign = _upload_jpeg(
        client, mobile_headers, other_ticket["id"], kind="material_slip",
        key="attach-foreign-evidence",
    )
    response = _attach(
        client, mobile_headers, ticket["id"], replaced.json()["id"],
        foreign["id"], key="attach-foreign-link",
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"


def test_attach_evidence_blocked_on_rejected_movement_and_closed_ticket(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "attach-closed"
    )
    material = create_material(
        client, headers, code="ATTACH-CLOSED-1", key="attach-closed-master"
    )
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=2, key="attach-closed-stock",
    )
    rejected = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="replaced", quantity=1, key="attach-closed-txn-rej",
    )
    assert rejected.status_code == 201, rejected.text
    _decide(client, headers, rejected.json()["id"], decision="reject", key="attach-closed-rej")
    evidence = _upload_jpeg(
        client, mobile_headers, ticket["id"], kind="material_slip",
        key="attach-closed-replacement-photo",
    )
    on_rejected = _attach(
        client, mobile_headers, ticket["id"], rejected.json()["id"],
        evidence["id"], key="attach-closed-link-rej",
    )
    assert on_rejected.status_code == 409, on_rejected.text

    approved = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="replaced", quantity=1,
        evidence_attachment_id=evidence["id"], key="attach-closed-txn-ok",
    )
    assert approved.status_code == 201, approved.text
    approve_material(client, headers, approved.json()["id"], key="attach-closed-approve")
    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key="attach-closed-complete"
    )
    assert completed.status_code == 200, completed.text
    late_evidence = _upload_jpeg(
        client, mobile_headers, ticket["id"], kind="material_slip",
        key="attach-closed-evidence-2",
    ) if False else evidence
    on_closed = _attach(
        client, mobile_headers, ticket["id"], approved.json()["id"],
        late_evidence["id"], key="attach-closed-link-closed",
    )
    assert on_closed.status_code == 409, on_closed.text
