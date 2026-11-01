from __future__ import annotations

import base64
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, forbidden, not_found, validation_error
from app.db.models import (
    Address,
    Centre,
    CentreChangeRequest,
    Submission,
    SubmissionStatus,
    User,
    UserStatus,
)
from app.db.models.enums import (
    AddressSource,
    AddressVerification,
    CentreStatus,
    ChangeRequestKind,
    ChangeRequestStatus,
    RoleCode,
)
from app.api_schemas.centres import ProposalCreate, UpdateRequestCreate
from app.services import audit, identity, notifications

ALLOWED_UPDATE_FIELDS = {
    "centre_name",
    "centre_code",
    "owner_name",
    "contact_name",
    "phones",
    "services",
    "working_hours",
}
REVIEWER_ROLES = {
    RoleCode.MASTER_DATA_ADMIN.value,
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.SYSTEM_ADMIN.value,
}


def _encode_cursor(created_at: datetime, row_id: uuid.UUID) -> str:
    return base64.urlsafe_b64encode(
        f"{created_at.isoformat()}|{row_id}".encode("utf-8")
    ).decode("ascii")


def _decode_cursor(cursor: str) -> tuple[datetime, uuid.UUID]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8")
        created_at, row_id = raw.rsplit("|", 1)
        return datetime.fromisoformat(created_at), uuid.UUID(row_id)
    except (ValueError, UnicodeDecodeError) as exc:
        raise validation_error(
            "Cursor is not valid.",
            fields=[{"field": "cursor", "message": "Use the next_cursor value from the previous page."}],
        ) from exc


def _centre_values(centre: Centre) -> dict[str, Any]:
    return {
        "centre_name": centre.centre_name,
        "centre_code": centre.centre_code,
        "owner_name": centre.owner_name,
        "contact_name": centre.contact_name,
        "phones": list(centre.phones or []),
        "services": list(centre.services or []),
        "working_hours": centre.working_hours,
        "latitude": float(centre.latitude) if centre.latitude is not None else None,
        "longitude": float(centre.longitude) if centre.longitude is not None else None,
    }


def _address_values(address: Address) -> dict[str, Any]:
    return {
        "line1": address.line1,
        "line2": address.line2,
        "locality": address.locality,
        "district": address.district,
        "state": address.state,
        "pin": address.pin,
        "post_office": address.post_office,
        "post_office_name": address.post_office_name,
        "latitude": float(address.latitude) if address.latitude is not None else None,
        "longitude": float(address.longitude) if address.longitude is not None else None,
    }


def serialize_centre(centre: Centre) -> dict[str, Any]:
    address = centre.address
    return {
        "id": centre.id,
        "centre_name": centre.centre_name,
        "centre_code": centre.centre_code,
        "owner_name": centre.owner_name,
        "contact_name": centre.contact_name,
        "phones": list(centre.phones or []),
        "services": list(centre.services or []),
        "working_hours": centre.working_hours,
        "status": centre.status.value,
        "version": centre.version,
        "latitude": float(centre.latitude) if centre.latitude is not None else None,
        "longitude": float(centre.longitude) if centre.longitude is not None else None,
        "address": {
            "id": address.id,
            "line1": address.line1,
            "line2": address.line2,
            "locality": address.locality,
            "district": address.district,
            "state": address.state,
            "pin": address.pin,
            "post_office": address.post_office,
            "post_office_name": address.post_office_name,
            "latitude": float(address.latitude) if address.latitude is not None else None,
            "longitude": float(address.longitude) if address.longitude is not None else None,
            "verification_status": address.verification_status.value,
        },
        "approved_at": centre.approved_at,
    }


def serialize_request(request: CentreChangeRequest, db: Session | None = None) -> dict[str, Any]:
    requester = db.get(User, request.requester_user_id) if db is not None else None
    reviewer = (
        db.get(User, request.reviewer_user_id)
        if db is not None and request.reviewer_user_id is not None
        else None
    )
    return {
        "id": request.id,
        "centre_id": request.centre_id,
        "kind": request.kind.value,
        "status": request.status.value,
        "previous_values": request.previous_values,
        "proposed_values": request.proposed_values,
        "reason": request.reason,
        "requester_user_id": request.requester_user_id,
        "requester_name": requester.name if requester is not None else None,
        "requester_phone": requester.phone if requester is not None else None,
        "submission_id": request.submission_id,
        "reviewer_user_id": request.reviewer_user_id,
        "reviewer_name": reviewer.name if reviewer is not None else None,
        "decision_comment": request.decision_comment,
        "created_at": request.created_at,
        "decided_at": request.decided_at,
    }


def _mandatory_missing(proposed: dict[str, Any], mandatory: set[str]) -> list[str]:
    centre = proposed.get("centre") or {}
    address = proposed.get("address") or {}

    checks = {
        "centre_name": bool(centre.get("centre_name")),
        "phones": bool(centre.get("phones")),
        "address.line1": bool(address.get("line1")),
        "address.pin": bool(address.get("pin")) and len(str(address.get("pin"))) == 6,
        "address.district": bool(address.get("district")),
    }
    return sorted(field for field in mandatory if not checks.get(field, False))


def create_proposal(
    db: Session,
    payload: ProposalCreate,
    actor: User,
    mandatory_fields: set[str],
    request_id: str | None = None,
) -> CentreChangeRequest:
    submission = db.get(Submission, payload.submission_id)
    if submission is None:
        raise not_found("Submission")
    if submission.user_id != actor.id:
        raise forbidden("Only the submitting user can propose this centre.")
    if submission.status not in {SubmissionStatus.EXTRACTED, SubmissionStatus.CORRECTED}:
        raise conflict(
            "INVALID_STATE_TRANSITION",
            "The submission must be extracted or corrected before a proposal.",
            allowed_actions=["extract_submission"],
        )

    proposed: dict[str, Any] = {
        "centre": payload.centre.model_dump(mode="json"),
        "address": payload.address.model_dump(mode="json"),
    }
    if payload.location is not None:
        proposed["location"] = payload.location.model_dump(mode="json")
    if payload.duplicate_candidate_id is not None:
        proposed["duplicate_candidate_id"] = str(payload.duplicate_candidate_id)

    missing = _mandatory_missing(proposed, mandatory_fields)
    if missing:
        raise _mandatory_error(missing)

    request = CentreChangeRequest(
        kind=ChangeRequestKind.CREATE,
        proposed_values=proposed,
        reason=payload.reason,
        requester_user_id=actor.id,
        submission_id=submission.id,
        status=ChangeRequestStatus.PENDING,
    )
    db.add(request)
    submission.status = SubmissionStatus.PROPOSED
    db.flush()

    audit.record(
        db,
        entity="change_request",
        entity_id=request.id,
        action="change_request.created",
        actor_user_id=actor.id,
        after={"kind": request.kind.value, "proposed_values": proposed},
        request_id=request_id,
    )
    db.commit()
    db.refresh(request)
    return request


def _mandatory_error(missing: list[str]) -> AppError:
    return AppError(
        422,
        "MANDATORY_FIELDS_MISSING",
        "Some mandatory fields are still missing.",
        title="Mandatory fields missing",
        fields=[{"field": field, "message": "This field is required."} for field in missing],
        allowed_actions=["correct_fields"],
    )


def list_centres(
    db: Session,
    *,
    q: str | None,
    district: str | None,
    pin: str | None,
    status: str | None,
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
    stmt = select(Centre).order_by(Centre.created_at.desc(), Centre.id.desc())
    if q:
        stmt = stmt.where(Centre.centre_name.ilike(f"%{q.strip()}%"))
    if status:
        stmt = stmt.where(Centre.status == status)
    if district or pin:
        stmt = stmt.join(Address, Centre.address_id == Address.id)
        if district:
            stmt = stmt.where(Address.district.ilike(f"%{district.strip()}%"))
        if pin:
            stmt = stmt.where(Address.pin == pin.strip())
    if cursor:
        created_at, row_id = _decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                Centre.created_at < created_at,
                and_(Centre.created_at == created_at, Centre.id < row_id),
            )
        )
    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        _encode_cursor(page[-1].created_at, page[-1].id) if has_more and page else None
    )
    return [serialize_centre(row) for row in page], next_cursor


def get_centre(db: Session, centre_id: uuid.UUID) -> Centre:
    centre = db.get(Centre, centre_id)
    if centre is None:
        raise not_found("Centre")
    return centre


def create_update_request(
    db: Session,
    centre: Centre,
    payload: UpdateRequestCreate,
    actor: User,
    request_id: str | None = None,
) -> CentreChangeRequest:
    unknown = sorted(set(payload.changes) - ALLOWED_UPDATE_FIELDS)
    if unknown:
        raise validation_error(
            "Some fields cannot be changed through a centre request.",
            fields=[{"field": field, "message": "This field is not updatable."} for field in unknown],
        )
    if not payload.changes and payload.address is None:
        raise validation_error("Provide at least one change or an address.")

    previous = {
        "centre": _centre_values(centre),
        "address": _address_values(centre.address),
    }
    proposed: dict[str, Any] = {"changes": payload.changes}
    if payload.address is not None:
        proposed["address"] = payload.address.model_dump(mode="json")

    request = CentreChangeRequest(
        centre_id=centre.id,
        kind=ChangeRequestKind.UPDATE,
        previous_values=previous,
        proposed_values=proposed,
        reason=payload.reason,
        requester_user_id=actor.id,
        status=ChangeRequestStatus.PENDING,
    )
    db.add(request)
    db.flush()
    audit.record(
        db,
        entity="change_request",
        entity_id=request.id,
        action="change_request.created",
        actor_user_id=actor.id,
        after={"kind": request.kind.value, "proposed_values": proposed},
        request_id=request_id,
    )
    db.commit()
    db.refresh(request)
    return request


def list_change_requests(
    db: Session,
    *,
    status: str | None,
    kind: str | None,
    centre_id: uuid.UUID | None,
    requester_phone: str | None,
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
    stmt = select(CentreChangeRequest).order_by(
        CentreChangeRequest.created_at.desc(), CentreChangeRequest.id.desc()
    )
    if status:
        stmt = stmt.where(CentreChangeRequest.status == status)
    if kind:
        stmt = stmt.where(CentreChangeRequest.kind == kind)
    if centre_id:
        stmt = stmt.where(CentreChangeRequest.centre_id == centre_id)
    if requester_phone:
        try:
            normalized = identity.normalize_phone(requester_phone)
        except ValueError as exc:
            raise validation_error(
                "Requester phone is not valid.",
                fields=[{"field": "requester_phone", "message": str(exc)}],
            ) from exc
        stmt = stmt.join(User, CentreChangeRequest.requester_user_id == User.id).where(
            User.phone == normalized
        )
    if cursor:
        created_at, row_id = _decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                CentreChangeRequest.created_at < created_at,
                and_(
                    CentreChangeRequest.created_at == created_at,
                    CentreChangeRequest.id < row_id,
                ),
            )
        )
    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = (
        _encode_cursor(page[-1].created_at, page[-1].id) if has_more and page else None
    )
    return [serialize_request(row, db) for row in page], next_cursor


def get_change_request(db: Session, request_id: uuid.UUID) -> CentreChangeRequest:
    request = db.get(CentreChangeRequest, request_id)
    if request is None:
        raise not_found("Change request")
    return request


def _assert_reviewer(db: Session, reviewer: User) -> None:
    if reviewer.status != UserStatus.ACTIVE:
        raise forbidden("The reviewer account is not active.")
    if not (set(identity.role_codes(db, reviewer.id)) & REVIEWER_ROLES):
        raise forbidden("The reviewer does not hold an approval role.")


def _apply_update(centre: Centre, changes: dict[str, Any]) -> None:
    for field, value in changes.items():
        if field not in ALLOWED_UPDATE_FIELDS:
            continue
        if field in {"phones", "services"}:
            value = [str(item) for item in value] if isinstance(value, list) else []
        if field == "centre_code" and not value:
            value = None
        setattr(centre, field, value)


def decide(
    db: Session,
    request: CentreChangeRequest,
    *,
    decision: str,
    comment: str | None,
    reviewer: User,
    mandatory_fields: set[str],
    request_id: str | None = None,
) -> tuple[CentreChangeRequest, uuid.UUID | None]:
    _assert_reviewer(db, reviewer)
    if request.status != ChangeRequestStatus.PENDING:
        raise conflict(
            "INVALID_STATE_TRANSITION",
            "Only a pending request can be decided.",
            allowed_actions=["view_request"],
        )
    if decision == "return" and not (comment and comment.strip()):
        raise validation_error(
            "A comment is required when returning a request for correction.",
            fields=[{"field": "comment", "message": "Explain what needs correction."}],
        )

    center_id: uuid.UUID | None = request.centre_id
    before_snapshot: dict[str, Any] | None = None

    if decision == "approve":
        if request.kind == ChangeRequestKind.CREATE:
            proposed = request.proposed_values
            missing = _mandatory_missing(proposed, mandatory_fields)
            if missing:
                raise _mandatory_error(missing)
            centre_data = proposed.get("centre") or {}
            address_data = proposed.get("address") or {}
            location = proposed.get("location") or {}

            address = Address(
                line1=address_data.get("line1") or "",
                line2=address_data.get("line2"),
                locality=address_data.get("locality"),
                district=address_data.get("district"),
                state=address_data.get("state"),
                pin=address_data.get("pin"),
                post_office=address_data.get("post_office"),
                post_office_name=address_data.get("post_office_name"),
                latitude=location.get("latitude"),
                longitude=location.get("longitude"),
                source=AddressSource.MANUAL,
                verification_status=AddressVerification.CONFIRMED,
            )
            db.add(address)
            db.flush()

            centre = Centre(
                centre_name=centre_data.get("centre_name") or "",
                centre_code=centre_data.get("centre_code"),
                owner_name=centre_data.get("owner_name"),
                contact_name=centre_data.get("contact_name"),
                phones=centre_data.get("phones") or [],
                address=address,
                latitude=location.get("latitude"),
                longitude=location.get("longitude"),
                services=centre_data.get("services") or [],
                working_hours=centre_data.get("working_hours"),
                status=CentreStatus.ACTIVE,
                source_submission_id=request.submission_id,
                approved_at=datetime.now(timezone.utc),
                approved_by=reviewer.id,
            )
            db.add(centre)
            db.flush()
            center_id = centre.id
            request.centre_id = centre.id
            audit.record(
                db,
                entity="centre",
                entity_id=centre.id,
                action="centre.created",
                actor_user_id=reviewer.id,
                after=serialize_centre(centre),
                request_id=request_id,
            )
        elif request.kind == ChangeRequestKind.UPDATE:
            centre = db.get(Centre, request.centre_id) if request.centre_id else None
            if centre is None:
                raise not_found("Centre")
            before_snapshot = {
                "centre": _centre_values(centre),
                "address": _address_values(centre.address),
            }
            changes = request.proposed_values.get("changes") or {}
            _apply_update(centre, changes)
            address_data = request.proposed_values.get("address")
            if isinstance(address_data, dict):
                for field in (
                    "line1",
                    "line2",
                    "locality",
                    "district",
                    "state",
                    "pin",
                    "post_office",
                    "post_office_name",
                ):
                    if field in address_data:
                        setattr(centre.address, field, address_data.get(field))
                centre.address.verification_status = AddressVerification.CONFIRMED
            centre.version += 1
            centre.approved_at = datetime.now(timezone.utc)
            centre.approved_by = reviewer.id
            db.flush()
            audit.record(
                db,
                entity="centre",
                entity_id=centre.id,
                action="centre.updated",
                actor_user_id=reviewer.id,
                before=before_snapshot,
                after={
                    "centre": _centre_values(centre),
                    "address": _address_values(centre.address),
                },
                request_id=request_id,
            )
        else:
            raise conflict(
                "UNSUPPORTED_REQUEST_KIND",
                "Merge requests are not supported yet.",
            )

    status = {
        "approve": ChangeRequestStatus.APPROVED,
        "reject": ChangeRequestStatus.REJECTED,
        "return": ChangeRequestStatus.RETURNED,
    }[decision]

    request.status = status
    request.reviewer_user_id = reviewer.id
    request.decision_comment = comment
    request.decided_at = datetime.now(timezone.utc)

    requester = db.get(User, request.requester_user_id)
    if requester is not None:
        notifications.enqueue(
            db,
            phone=requester.phone,
            template_key=f"centre_proposal_{status.value}",
            payload={
                "request_id": str(request.id),
                "centre_id": str(center_id) if center_id else None,
                "comment": comment,
            },
        )

    audit.record(
        db,
        entity="change_request",
        entity_id=request.id,
        action=f"change_request.{status.value}",
        actor_user_id=reviewer.id,
        before={"status": ChangeRequestStatus.PENDING.value},
        after={"status": status.value, "comment": comment},
        request_id=request_id,
    )
    db.commit()
    db.refresh(request)
    return request, center_id
