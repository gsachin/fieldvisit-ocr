from __future__ import annotations

import base64
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Select, String, and_, case, cast, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, lazyload

from app.api.errors import AppError, conflict, forbidden, not_found, validation_error
from app.db.models import (
    Address,
    Attachment,
    Centre,
    CentreChangeRequest,
    CentreCodeCounter,
    CentreContactVerification,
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
from app.api_schemas.centres import MatchRequest, ProposalCreate, UpdateRequestCreate
from app.finance.gst import (
    gstin_state_code,
    gstin_validation_error,
    mask_pan,
    normalize_gstin,
    normalize_pan,
    pan_validation_error,
    state_code_for_name,
)
from app import address_fields
from app.services import audit, identity, matching, notifications

ALLOWED_UPDATE_FIELDS = {
    "centre_name",
    "centre_code",
    "owner_name",
    "contact_name",
    "phones",
    "services",
    "working_hours",
    "gstin",
    "pan",
}
_STRING_LIMITS = {
    "centre_name": 200,
    "centre_code": 60,
    "owner_name": 200,
    "contact_name": 200,
    "working_hours": 200,
    "gstin": 15,
    "pan": 10,
}


def _validate_update_changes(changes: dict[str, Any]) -> None:
    errors: list[dict[str, str]] = []
    for field, value in changes.items():
        if field not in ALLOWED_UPDATE_FIELDS:
            continue
        if field in {"phones", "services"}:
            if not isinstance(value, list) or any(
                not isinstance(item, str) for item in value
            ):
                errors.append(
                    {"field": field, "message": "Use a list of text values."}
                )
                continue
            limit = 10 if field == "phones" else 100
            if len(value) > limit:
                errors.append(
                    {"field": field, "message": f"Use at most {limit} values."}
                )
            elif any(not item.strip() for item in value):
                errors.append(
                    {"field": field, "message": "Values cannot be blank."}
                )
            elif any(len(item) > 120 for item in value):
                errors.append(
                    {"field": field, "message": "Each value must be 120 characters or fewer."}
                )
            continue
        if value is not None and not isinstance(value, str):
            errors.append({"field": field, "message": "Use a text value."})
            continue
        if field == "centre_name" and isinstance(value, str) and not value.strip():
            errors.append({"field": field, "message": "Centre name cannot be blank."})
            continue
        # MOD-04: customer tax identity is validated when supplied, with a
        # specific message naming the structural part that failed. The
        # normalizers strip separators, so let the validator own the length
        # message instead of a generic "N characters or fewer" rule.
        if field in {"gstin", "pan"}:
            if isinstance(value, str) and value.strip():
                message = (
                    gstin_validation_error(value)
                    if field == "gstin"
                    else pan_validation_error(value)
                )
                if message:
                    errors.append({"field": field, "message": message})
            continue
        limit = _STRING_LIMITS.get(field, 200)
        if isinstance(value, str) and len(value.strip()) > limit:
            errors.append(
                {"field": field, "message": f"Use {limit} characters or fewer."}
            )
            continue
    if errors:
        raise validation_error("Some fields have an invalid value.", fields=errors)


def _required_missing_after_update(
    centre: Centre,
    changes: dict[str, Any],
    address_changes: dict[str, Any],
    mandatory_fields: set[str],
) -> list[str]:
    centre_values = {**_centre_values(centre), **changes}
    address_values = {**_address_values(centre.address), **address_changes}
    return _mandatory_missing(
        {"centre": centre_values, "address": address_values}, mandatory_fields
    )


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


def _encode_text_cursor(value: str, row_id: uuid.UUID) -> str:
    return base64.urlsafe_b64encode(
        f"{value}|{row_id}".encode("utf-8")
    ).decode("ascii")


def _decode_text_cursor(cursor: str) -> tuple[str, uuid.UUID]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8")
        value, row_id = raw.rsplit("|", 1)
        return value, uuid.UUID(row_id)
    except (ValueError, UnicodeDecodeError) as exc:
        raise validation_error(
            "Cursor is not valid.",
            fields=[{"field": "cursor", "message": "Use the next_cursor value from the previous page."}],
        ) from exc


def _mask_tax_ids(values: Any) -> Any:
    """Deep-copy change-request payloads with PAN masked (MOD-04 §5).

    Stored proposed values keep the raw PAN (needed to apply on approval),
    but every API serialization and audit copy goes through here so the
    full PAN never leaves via responses or audit_log.
    """
    if isinstance(values, dict):
        masked: dict[str, Any] = {}
        for key, value in values.items():
            if key == "pan":
                masked["pan_masked"] = mask_pan(value if isinstance(value, str) else None)
                masked["pan_present"] = bool(value)
            else:
                masked[key] = _mask_tax_ids(value)
        return masked
    if isinstance(values, list):
        return [_mask_tax_ids(item) for item in values]
    return values


def _normalize_request_values(values: Any) -> Any:
    """T7/WEB-01: read fallback for stored request address values."""
    if not isinstance(values, dict):
        return values
    normalized = dict(values)
    address = normalized.get("address")
    if isinstance(address, dict):
        normalized["address"] = address_fields.normalize_address_values(address)
    return normalized


def _validate_tax_ids(centre_data: dict[str, Any]) -> None:
    errors: list[dict[str, str]] = []
    gstin = centre_data.get("gstin")
    if gstin:
        message = gstin_validation_error(str(gstin))
        if message:
            errors.append({"field": "gstin", "message": message})
    pan = centre_data.get("pan")
    if pan:
        message = pan_validation_error(str(pan))
        if message:
            errors.append({"field": "pan", "message": message})
    if errors:
        raise validation_error("Some fields have an invalid value.", fields=errors)


def _validate_address_pin(
    address_data: dict[str, Any], *, field: str = "address.pin"
) -> None:
    """Reject a supplied PIN that is not 6 numeric digits starting 1-9."""
    pin = address_data.get("pin")
    if pin is None:
        return
    message = address_fields.pin_validation_error(pin)
    if message:
        raise validation_error(
            "Some address fields have an invalid value.",
            fields=[{"field": field, "message": message}],
        )


def _centre_values(centre: Centre) -> dict[str, Any]:
    return {
        "centre_name": centre.centre_name,
        "centre_code": centre.centre_code,
        "owner_name": centre.owner_name,
        "contact_name": centre.contact_name,
        "gstin": centre.gstin,
        "pan_masked": mask_pan(centre.pan),
        "pan_present": centre.pan is not None,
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
        "post_office": address_fields.post_office_value(
            address.post_office, address.post_office_name
        ),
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
        "gstin": centre.gstin,
        "pan_masked": mask_pan(centre.pan),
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
            "post_office": address_fields.post_office_value(
                address.post_office, address.post_office_name
            ),
            "post_office_name": address.post_office_name,
            "latitude": float(address.latitude) if address.latitude is not None else None,
            "longitude": float(address.longitude) if address.longitude is not None else None,
            "verification_status": address.verification_status.value,
        },
        "approved_at": centre.approved_at,
        "updated_at": centre.updated_at,
    }


def _optional_uuid(value: Any) -> uuid.UUID | None:
    if isinstance(value, uuid.UUID):
        return value
    if isinstance(value, str) and value.strip():
        try:
            return uuid.UUID(value.strip())
        except ValueError:
            return None
    return None


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def serialize_request(
    request: CentreChangeRequest,
    db: Session | None = None,
    *,
    prefetch: dict[str, Any] | None = None,
) -> dict[str, Any]:
    pre = prefetch or {}
    requester = db.get(User, request.requester_user_id) if db is not None else None
    reviewer = (
        db.get(User, request.reviewer_user_id)
        if db is not None and request.reviewer_user_id is not None
        else None
    )
    submission = None
    if request.submission_id is not None:
        if "submissions" in pre:
            submission = pre["submissions"].get(request.submission_id)
        elif db is not None:
            submission = db.get(Submission, request.submission_id)
    if "evidence_counts" in pre:
        evidence_count = int(pre["evidence_counts"].get(request.submission_id, 0))
    elif db is not None and request.submission_id is not None:
        evidence_count = int(
            db.scalar(
                select(func.count(Attachment.id)).where(
                    Attachment.submission_id == request.submission_id
                )
            )
            or 0
        )
    else:
        evidence_count = 0
    submission_summary = None
    if submission is not None:
        submission_summary = {
            "id": submission.id,
            "message_id": submission.message_id,
            "kind": submission.kind.value
            if hasattr(submission.kind, "value")
            else str(submission.kind),
            "status": submission.status.value
            if hasattr(submission.status, "value")
            else str(submission.status),
            "received_at": submission.received_at,
            "attachment_count": evidence_count,
        }
    if "superseded_by" in pre:
        superseded_by = pre["superseded_by"].get(request.id)
    elif db is not None:
        superseded_by = db.scalar(
            select(CentreChangeRequest.id)
            .where(CentreChangeRequest.supersedes_request_id == request.id)
            .order_by(
                CentreChangeRequest.created_at.desc(),
                CentreChangeRequest.id.desc(),
            )
            .limit(1)
        )
    else:
        superseded_by = None
    created_at = _as_utc(request.created_at)
    age_hours = None
    if created_at is not None:
        age_hours = round(
            max(0.0, (datetime.now(timezone.utc) - created_at).total_seconds() / 3600.0),
            2,
        )
    return {
        "id": request.id,
        "centre_id": request.centre_id,
        "kind": request.kind.value,
        "status": request.status.value,
        "previous_values": _normalize_request_values(
            _mask_tax_ids(request.previous_values)
        ),
        "proposed_values": _normalize_request_values(
            _mask_tax_ids(request.proposed_values)
        ),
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
        "duplicate_candidate_id": _optional_uuid(
            (request.proposed_values or {}).get("duplicate_candidate_id")
        ),
        "duplicate_of_centre_id": getattr(request, "duplicate_of_centre_id", None),
        "readiness": None,
        "age_hours": age_hours,
        "evidence_count": evidence_count,
        "submission_summary": submission_summary,
        "supersedes_request_id": getattr(request, "supersedes_request_id", None),
        "superseded_by_request_id": superseded_by,
    }


def _mandatory_missing(proposed: dict[str, Any], mandatory: set[str]) -> list[str]:
    centre = proposed.get("centre") or {}
    address = proposed.get("address") or {}

    checks = {
        "centre_name": bool(centre.get("centre_name")),
        "phones": bool(centre.get("phones")),
        "address.line1": bool(address.get("line1")),
        "address.pin": address_fields.pin_validation_error(address.get("pin")) is None
        and bool(address.get("pin")),
        "address.district": bool(address.get("district")),
    }
    return sorted(field for field in mandatory if not checks.get(field, False))


def _duplicate_match_request(request: CentreChangeRequest) -> MatchRequest:
    props = request.proposed_values or {}
    centre = props.get("centre") or {}
    address = props.get("address") or {}
    location = props.get("location") or {}
    address_text = " ".join(
        str(address.get(key) or "")
        for key in (
            "line1",
            "line2",
            "locality",
            "district",
            "state",
            "pin",
            "post_office",
            "post_office_name",
        )
    ).strip()
    latitude = location.get("latitude", centre.get("latitude"))
    longitude = location.get("longitude", centre.get("longitude"))
    phones = centre.get("phones") or []
    return MatchRequest(
        centre_name=(centre.get("centre_name") or None),
        centre_code=(centre.get("centre_code") or None),
        phones=[str(phone) for phone in phones if phone][:10],
        pin=(str(address.get("pin")) if address.get("pin") else None),
        address_text=address_text[:500] or None,
        latitude=float(latitude)
        if isinstance(latitude, (int, float))
        else None,
        longitude=float(longitude)
        if isinstance(longitude, (int, float))
        else None,
    )


def duplicate_candidates_for_request(
    db: Session,
    request: CentreChangeRequest,
    *,
    threshold: float | None,
    limit: int = 5,
) -> list[dict[str, Any]]:
    """G09 / MDA-090/096/097: high-score existing centres for a create request."""

    if threshold is None or request.kind != ChangeRequestKind.CREATE:
        return []
    try:
        match_request = _duplicate_match_request(request)
    except Exception:
        return []
    candidates = matching.find_candidates(
        db, match_request, threshold=threshold, limit=limit
    )
    return [
        candidate
        for candidate in candidates
        if candidate.get("centre_id") != request.centre_id
    ]


def change_request_readiness(
    db: Session,
    request: CentreChangeRequest,
    *,
    mandatory_fields: set[str],
    duplicate_threshold: float | None = None,
    duplicate_limit: int = 5,
) -> dict[str, Any]:
    """G09 / MDA-078/090/097: server-side pre-flight checks for Approve.

    Returns per-check green/amber/red results, blocker codes, duplicate
    candidates and version context. ``ready`` is false when any red blocker
    exists; duplicates are amber warnings requiring acknowledgement or a
    duplicate resolution instead of a plain Approve.
    """

    props = request.proposed_values or {}
    checks: list[dict[str, Any]] = []
    blockers: list[str] = []
    current_version: int | None = None
    expected_version: int | None = None

    def add_check(key: str, label: str, status: str, detail: str | None) -> None:
        checks.append(
            {"key": key, "label": label, "status": status, "detail": detail}
        )
        if status == "blocked":
            blockers.append(key)

    if request.kind == ChangeRequestKind.CREATE:
        missing = _mandatory_missing(props, mandatory_fields)
        pin_error = address_fields.pin_validation_error(
            (props.get("address") or {}).get("pin")
        )
        if missing or pin_error:
            detail_parts: list[str] = []
            if missing:
                detail_parts.append("Missing mandatory: " + ", ".join(missing))
            if pin_error:
                detail_parts.append(f"address.pin: {pin_error}")
            add_check(
                "mandatory_fields",
                "Mandatory fields",
                "blocked",
                "MANDATORY_FIELDS_MISSING",
            )
            blockers[-1] = "MANDATORY_FIELDS_MISSING"
            checks[-1]["detail"] = "; ".join(detail_parts)
        else:
            add_check(
                "mandatory_fields",
                "Mandatory fields",
                "ok",
                "All mandatory fields are present.",
            )

        centre_data = props.get("centre") or {}
        try:
            _validate_tax_ids(centre_data)
        except AppError as exc:
            messages = [field["message"] for field in exc.fields] or [exc.detail]
            add_check(
                "tax_ids",
                "Tax IDs",
                "blocked",
                "; ".join(messages),
            )
            blockers[-1] = "INVALID_TAX_ID"
        else:
            add_check("tax_ids", "Tax IDs", "ok", "GSTIN/PAN format is valid.")

        centre_code = _normalized_centre_code(centre_data.get("centre_code"))
        if centre_code is None:
            add_check(
                "centre_code",
                "Centre code",
                "ok",
                "Centre code will be generated on approval.",
            )
        else:
            stmt = select(Centre.id).where(
                func.lower(Centre.centre_code) == centre_code.casefold()
            )
            if db.scalar(stmt) is not None:
                add_check(
                    "centre_code",
                    "Centre code",
                    "blocked",
                    f"Centre code {centre_code} already exists.",
                )
                blockers[-1] = "CENTRE_CODE_EXISTS"
            else:
                add_check(
                    "centre_code",
                    "Centre code",
                    "ok",
                    "Centre code is available.",
                )
        add_check(
            "centre_version",
            "Centre version",
            "ok",
            "New centre — no existing version to compare.",
        )
    else:
        centre = (
            db.get(Centre, request.centre_id) if request.centre_id else None
        )
        if centre is None:
            add_check(
                "centre_version",
                "Centre version",
                "blocked",
                "The centre for this update request was not found.",
            )
            blockers[-1] = "CENTRE_NOT_FOUND"
            add_check(
                "mandatory_fields",
                "Mandatory fields",
                "ok",
                "Not evaluated — centre is missing.",
            )
            add_check("tax_ids", "Tax IDs", "ok", "Not evaluated — centre is missing.")
            add_check("centre_code", "Centre code", "ok", "Not evaluated — centre is missing.")
        else:
            changes = props.get("changes") or {}
            address_data = props.get("address")
            address_dict = address_data if isinstance(address_data, dict) else {}
            pin_error = (
                address_fields.pin_validation_error(address_dict.get("pin"))
                if "pin" in address_dict
                else None
            )
            missing = _required_missing_after_update(
                centre,
                changes,
                address_dict,
                mandatory_fields,
            )
            if missing or pin_error:
                detail_parts = []
                if missing:
                    detail_parts.append("Missing mandatory: " + ", ".join(missing))
                if pin_error:
                    detail_parts.append(f"pin: {pin_error}")
                add_check(
                    "mandatory_fields",
                    "Mandatory fields",
                    "blocked",
                    "; ".join(detail_parts),
                )
                blockers[-1] = "MANDATORY_FIELDS_MISSING"
            else:
                add_check(
                    "mandatory_fields",
                    "Mandatory fields",
                    "ok",
                    "All mandatory fields remain present after the update.",
                )
            try:
                _validate_update_changes(changes)
            except AppError as exc:
                messages = [field["message"] for field in exc.fields] or [
                    exc.detail
                ]
                add_check("tax_ids", "Tax IDs", "blocked", "; ".join(messages))
                blockers[-1] = "INVALID_TAX_ID"
            else:
                add_check(
                    "tax_ids", "Tax IDs", "ok", "Tax ID changes are valid."
                )
            effective_code = (
                _normalized_centre_code(changes.get("centre_code"))
                if "centre_code" in changes
                else _normalized_centre_code(centre.centre_code)
            )
            if effective_code is None:
                add_check(
                    "centre_code",
                    "Centre code",
                    "ok",
                    "Centre code will be generated on approval.",
                )
            else:
                stmt = select(Centre.id).where(
                    func.lower(Centre.centre_code) == effective_code.casefold(),
                    Centre.id != centre.id,
                )
                if db.scalar(stmt) is not None:
                    add_check(
                        "centre_code",
                        "Centre code",
                        "blocked",
                        f"Centre code {effective_code} already exists.",
                    )
                    blockers[-1] = "CENTRE_CODE_EXISTS"
                else:
                    add_check(
                        "centre_code",
                        "Centre code",
                        "ok",
                        "Centre code is available.",
                    )
            current_version = centre.version
            raw_expected = (request.previous_values or {}).get("centre_version")
            expected_version = (
                int(raw_expected) if raw_expected is not None else None
            )
            if (
                expected_version is not None
                and expected_version != current_version
            ):
                add_check(
                    "centre_version",
                    "Centre version",
                    "blocked",
                    f"Centre is now version {current_version}; this request was prepared for version {expected_version}.",
                )
                blockers[-1] = "STALE_CHANGE_REQUEST"
            else:
                add_check(
                    "centre_version",
                    "Centre version",
                    "ok",
                    f"Prepared for version {expected_version if expected_version is not None else current_version}; centre is at version {current_version}.",
                )

    duplicates = duplicate_candidates_for_request(
        db,
        request,
        threshold=duplicate_threshold,
        limit=duplicate_limit,
    )
    flagged_duplicate = _optional_uuid(
        props.get("duplicate_candidate_id")
    )
    if duplicates:
        add_check(
            "duplicates",
            "Possible duplicates",
            "warning",
            f"{len(duplicates)} existing centre(s) match this proposal. Link to an existing centre, reject as duplicate, or acknowledge before approving.",
        )
    elif flagged_duplicate is not None:
        add_check(
            "duplicates",
            "Possible duplicates",
            "warning",
            "The requester flagged a possible duplicate centre. Review it or acknowledge before approving.",
        )
    else:
        add_check(
            "duplicates",
            "Possible duplicates",
            "ok",
            "No existing centre matches this proposal above the threshold.",
        )

    return {
        "ready": not blockers,
        "blockers": blockers,
        "checks": checks,
        "duplicates": [
            {
                "centre_id": candidate["centre_id"],
                "centre_name": candidate["centre_name"],
                "centre_code": candidate.get("centre_code"),
                "score": float(candidate.get("score", 0.0)),
                "reasons": list(candidate.get("reasons") or []),
            }
            for candidate in duplicates
        ],
        "duplicate_candidate_id": flagged_duplicate,
        "current_centre_version": current_version,
        "expected_centre_version": expected_version,
    }


def _resolve_supersedes_request(
    db: Session,
    actor: User,
    *,
    kind: ChangeRequestKind,
    centre_id: uuid.UUID | None,
    proposed_centre_name: str | None,
    explicit_id: uuid.UUID | None,
) -> uuid.UUID | None:
    """MDA-103: explicit or inferred link to the returned request replaced."""

    if explicit_id is not None:
        previous = db.get(CentreChangeRequest, explicit_id)
        if previous is None:
            raise validation_error(
                "The returned request to replace was not found.",
                fields=[
                    {
                        "field": "supersedes_request_id",
                        "message": "Choose an existing returned request.",
                    }
                ],
            )
        if previous.status != ChangeRequestStatus.RETURNED:
            raise validation_error(
                "Only a returned request can be replaced by a resubmission.",
                fields=[
                    {
                        "field": "supersedes_request_id",
                        "message": "Choose a returned request.",
                    }
                ],
            )
        if previous.requester_user_id != actor.id:
            raise forbidden(
                "You can only resubmit your own returned request."
            )
        if previous.kind != kind:
            raise validation_error(
                "The resubmission type does not match the returned request.",
                fields=[
                    {
                        "field": "supersedes_request_id",
                        "message": "Choose a returned request of the same type.",
                    }
                ],
            )
        if (
            kind == ChangeRequestKind.UPDATE
            and centre_id is not None
            and previous.centre_id is not None
            and previous.centre_id != centre_id
        ):
            raise validation_error(
                "The resubmission must be for the same centre as the returned request.",
                fields=[
                    {
                        "field": "supersedes_request_id",
                        "message": "The returned request belongs to another centre.",
                    }
                ],
            )
        return previous.id
    stmt = (
        select(CentreChangeRequest)
        .where(
            CentreChangeRequest.requester_user_id == actor.id,
            CentreChangeRequest.kind == kind,
            CentreChangeRequest.status == ChangeRequestStatus.RETURNED,
        )
        .order_by(
            CentreChangeRequest.created_at.desc(),
            CentreChangeRequest.id.desc(),
        )
    )
    if kind == ChangeRequestKind.UPDATE:
        if centre_id is None:
            return None
        stmt = stmt.where(CentreChangeRequest.centre_id == centre_id)
        row = db.scalar(stmt.limit(1))
        return row.id if row is not None else None
    target_name = (proposed_centre_name or "").strip().casefold()
    if not target_name:
        return None
    for row in db.scalars(stmt.limit(20)).all():
        centre = (row.proposed_values or {}).get("centre") or {}
        if (
            str(centre.get("centre_name") or "").strip().casefold()
            == target_name
        ):
            return row.id
    return None


def _accept_proposed_submission_reuse(
    db: Session,
    actor: User,
    payload: ProposalCreate,
    submission_id: uuid.UUID,
) -> uuid.UUID:
    """AND-02 (T5): reuse a proposed submission only when it supersedes the
    caller's own returned create request from the same submission that has not
    already been replaced."""
    if payload.supersedes_request_id is None:
        raise conflict(
            "INVALID_STATE_TRANSITION",
            "The submission must be extracted or corrected before a proposal.",
            allowed_actions=["extract_submission"],
        )
    previous_id = _resolve_supersedes_request(
        db,
        actor,
        kind=ChangeRequestKind.CREATE,
        centre_id=None,
        proposed_centre_name=payload.centre.centre_name,
        explicit_id=payload.supersedes_request_id,
    )
    previous = db.get(CentreChangeRequest, previous_id)
    if previous is None:
        raise validation_error(
            "The returned request to replace was not found.",
            fields=[
                {
                    "field": "supersedes_request_id",
                    "message": "Choose an existing returned request.",
                }
            ],
        )
    if previous.submission_id != submission_id:
        raise validation_error(
            "The returned request was submitted from a different submission.",
            fields=[
                {
                    "field": "supersedes_request_id",
                    "message": "Choose the returned request from this submission.",
                }
            ],
        )
    existing_replacement = db.scalar(
        select(CentreChangeRequest.id)
        .where(CentreChangeRequest.supersedes_request_id == previous.id)
        .limit(1)
    )
    if existing_replacement is not None:
        raise validation_error(
            "The returned request has already been replaced.",
            fields=[
                {
                    "field": "supersedes_request_id",
                    "message": "This returned request has already been resubmitted.",
                }
            ],
        )
    return previous.id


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
    supersedes_id: uuid.UUID | None = None
    if submission.status == SubmissionStatus.PROPOSED:
        supersedes_id = _accept_proposed_submission_reuse(
            db, actor, payload, submission.id
        )
    elif submission.status not in {
        SubmissionStatus.EXTRACTED,
        SubmissionStatus.CORRECTED,
    }:
        raise conflict(
            "INVALID_STATE_TRANSITION",
            "The submission must be extracted or corrected before a proposal.",
            allowed_actions=["extract_submission"],
        )

    _validate_tax_ids(payload.centre.model_dump(mode="json"))
    _validate_address_pin(payload.address.model_dump(mode="json"))
    proposed_centre = payload.centre.model_dump(mode="json")
    proposed_centre["gstin"] = normalize_gstin(proposed_centre.get("gstin"))
    proposed_centre["pan"] = normalize_pan(proposed_centre.get("pan"))
    proposed: dict[str, Any] = {
        "centre": proposed_centre,
        "address": address_fields.normalize_address_values(
            payload.address.model_dump(mode="json")
        ),
    }
    if payload.location is not None:
        proposed["location"] = payload.location.model_dump(mode="json")
    if payload.duplicate_candidate_id is not None:
        proposed["duplicate_candidate_id"] = str(payload.duplicate_candidate_id)

    missing = _mandatory_missing(proposed, mandatory_fields)
    if missing:
        raise _mandatory_error(missing)

    if supersedes_id is None:
        supersedes_id = _resolve_supersedes_request(
            db,
            actor,
            kind=ChangeRequestKind.CREATE,
            centre_id=None,
            proposed_centre_name=proposed_centre.get("centre_name"),
            explicit_id=payload.supersedes_request_id,
        )
    request = CentreChangeRequest(
        kind=ChangeRequestKind.CREATE,
        proposed_values=proposed,
        reason=payload.reason,
        requester_user_id=actor.id,
        submission_id=submission.id,
        status=ChangeRequestStatus.PENDING,
        supersedes_request_id=supersedes_id,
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
        after={"kind": request.kind.value, "proposed_values": _mask_tax_ids(proposed)},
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


CENTRE_SORTS = (
    "newest",
    "oldest",
    "name_asc",
    "name_desc",
    "updated",
    "updated_asc",
    "district_asc",
    "district_desc",
    "phones_asc",
    "phones_desc",
    "version_asc",
    "version_desc",
    "approved_asc",
    "approved_desc",
)


def _invalid_cursor_error() -> AppError:
    return validation_error(
        "Cursor is not valid.",
        fields=[
            {
                "field": "cursor",
                "message": "Use the next_cursor value from the previous page.",
            }
        ],
    )


def _nullable_text_key(value: Any) -> str | None:
    if value is None:
        return None
    normalized = str(value).strip().lower()
    return normalized or None


def _first_phone_key(phones: Any) -> str | None:
    if not isinstance(phones, list) or not phones:
        return None
    return _nullable_text_key(phones[0])


def list_centres(
    db: Session,
    *,
    q: str | None,
    district: str | None,
    pin: str | None,
    status: str | None,
    limit: int,
    cursor: str | None,
    sort: str = "newest",
) -> tuple[list[dict[str, Any]], str | None, int]:
    """List centres with honest totals and keyset cursor pagination.

    RM-054: returns the filtered total across all pages and supports an
    allow-listed sort (each sort has its own matching keyset cursor).
    """
    if sort not in CENTRE_SORTS:
        raise validation_error(
            "Unknown centre sort.",
            fields=[
                {
                    "field": "sort",
                    "message": f"Use one of: {', '.join(CENTRE_SORTS)}.",
                }
            ],
        )

    conditions = []
    join_address = bool(
        district
        or pin
        or sort in {"district_asc", "district_desc"}
    )
    if q:
        term = q.strip().casefold()
        if term:
            conditions.append(
                func.lower(Centre.centre_name).contains(term, autoescape=True)
            )
    if status:
        conditions.append(Centre.status == status)
    if district:
        term = district.strip().casefold()
        if term:
            conditions.append(
                func.lower(Address.district).contains(term, autoescape=True)
            )
    if pin:
        conditions.append(Address.pin == pin.strip())

    count_stmt = select(func.count()).select_from(Centre)
    if join_address:
        count_stmt = count_stmt.join(Address, Centre.address_id == Address.id)
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total_count = int(db.scalar(count_stmt) or 0)

    stmt = select(Centre)
    if join_address:
        stmt = stmt.join(Address, Centre.address_id == Address.id)
    if conditions:
        stmt = stmt.where(*conditions)

    name_expr = func.lower(Centre.centre_name)
    if sort in ("newest", "oldest"):
        descending = sort == "newest"
        stmt = stmt.order_by(
            Centre.created_at.desc() if descending else Centre.created_at.asc(),
            Centre.id.desc() if descending else Centre.id.asc(),
        )
        if cursor:
            created_at, row_id = _decode_cursor(cursor)
            if descending:
                stmt = stmt.where(
                    or_(
                        Centre.created_at < created_at,
                        and_(Centre.created_at == created_at, Centre.id < row_id),
                    )
                )
            else:
                stmt = stmt.where(
                    or_(
                        Centre.created_at > created_at,
                        and_(Centre.created_at == created_at, Centre.id > row_id),
                    )
                )
        cursor_builder = (
            lambda row: _encode_cursor(row.created_at, row.id)
        )
    elif sort in ("updated", "updated_asc"):
        descending = sort == "updated"
        stmt = stmt.order_by(
            Centre.updated_at.desc()
            if descending
            else Centre.updated_at.asc(),
            Centre.id.desc() if descending else Centre.id.asc(),
        )
        if cursor:
            updated_at, row_id = _decode_cursor(cursor)
            if descending:
                stmt = stmt.where(
                    or_(
                        Centre.updated_at < updated_at,
                        and_(Centre.updated_at == updated_at, Centre.id < row_id),
                    )
                )
            else:
                stmt = stmt.where(
                    or_(
                        Centre.updated_at > updated_at,
                        and_(Centre.updated_at == updated_at, Centre.id > row_id),
                    )
                )
        cursor_builder = (
            lambda row: _encode_cursor(row.updated_at, row.id)
        )
    elif sort in ("approved_asc", "approved_desc"):
        descending = sort == "approved_desc"
        stmt = stmt.order_by(
            Centre.approved_at.desc()
            if descending
            else Centre.approved_at.asc(),
            Centre.id.desc() if descending else Centre.id.asc(),
        )
        if cursor:
            approved_at, row_id = _decode_cursor(cursor)
            if descending:
                stmt = stmt.where(
                    or_(
                        Centre.approved_at < approved_at,
                        and_(
                            Centre.approved_at == approved_at,
                            Centre.id < row_id,
                        ),
                    )
                )
            else:
                stmt = stmt.where(
                    or_(
                        Centre.approved_at > approved_at,
                        and_(
                            Centre.approved_at == approved_at,
                            Centre.id > row_id,
                        ),
                    )
                )
        cursor_builder = (
            lambda row: _encode_cursor(row.approved_at, row.id)
        )
    elif sort in ("version_asc", "version_desc"):
        descending = sort == "version_desc"
        stmt = stmt.order_by(
            Centre.version.desc() if descending else Centre.version.asc(),
            Centre.id.desc() if descending else Centre.id.asc(),
        )
        if cursor:
            raw_version, row_id = _decode_text_cursor(cursor)
            try:
                version_key = int(raw_version)
            except ValueError as exc:
                raise _invalid_cursor_error() from exc
            if descending:
                stmt = stmt.where(
                    or_(
                        Centre.version < version_key,
                        and_(
                            Centre.version == version_key,
                            Centre.id < row_id,
                        ),
                    )
                )
            else:
                stmt = stmt.where(
                    or_(
                        Centre.version > version_key,
                        and_(
                            Centre.version == version_key,
                            Centre.id > row_id,
                        ),
                    )
                )
        cursor_builder = (
            lambda row: _encode_text_cursor(str(row.version), row.id)
        )
    elif sort in ("district_asc", "district_desc", "phones_asc", "phones_desc"):
        descending = sort.endswith("_desc")
        if sort.startswith("district_"):
            key_expr = func.nullif(
                func.lower(func.trim(Address.district)), ""
            )
            key_value = lambda row: _nullable_text_key(
                row.address.district if row.address is not None else None
            )
        else:
            key_expr = func.nullif(
                func.lower(
                    func.trim(Centre.phones[0].as_string())
                ),
                "",
            )
            key_value = lambda row: _first_phone_key(row.phones)
        # Null/blank values always sort last in both directions.
        null_rank = case((key_expr.is_(None), 1), else_=0)
        stmt = stmt.order_by(
            null_rank.asc(),
            key_expr.desc() if descending else key_expr.asc(),
            Centre.id.desc() if descending else Centre.id.asc(),
        )
        if cursor:
            raw_key, row_id = _decode_text_cursor(cursor)
            cursor_key = raw_key or None
            id_cmp = (
                Centre.id < row_id if descending else Centre.id > row_id
            )
            if cursor_key is None:
                stmt = stmt.where(key_expr.is_(None), id_cmp)
            else:
                value_cmp = (
                    key_expr < cursor_key
                    if descending
                    else key_expr > cursor_key
                )
                stmt = stmt.where(
                    or_(
                        key_expr.is_(None),
                        value_cmp,
                        and_(key_expr == cursor_key, id_cmp),
                    )
                )
        cursor_builder = (
            lambda row: _encode_text_cursor(key_value(row) or "", row.id)
        )
    else:
        descending = sort == "name_desc"
        stmt = stmt.order_by(
            name_expr.desc() if descending else name_expr.asc(),
            Centre.id.desc() if descending else Centre.id.asc(),
        )
        if cursor:
            name_key, row_id = _decode_text_cursor(cursor)
            if descending:
                stmt = stmt.where(
                    or_(
                        name_expr < name_key,
                        and_(name_expr == name_key, Centre.id < row_id),
                    )
                )
            else:
                stmt = stmt.where(
                    or_(
                        name_expr > name_key,
                        and_(name_expr == name_key, Centre.id > row_id),
                    )
                )
        cursor_builder = (
            lambda row: _encode_text_cursor(row.centre_name.lower(), row.id)
        )

    rows = db.scalars(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = cursor_builder(page[-1]) if has_more and page else None
    return [serialize_centre(row) for row in page], next_cursor, total_count


def get_centre(db: Session, centre_id: uuid.UUID) -> Centre:
    centre = db.get(Centre, centre_id)
    if centre is None:
        raise not_found("Centre")
    return centre


def resolve_customer_contact_phone(
    db: Session, centre_id: uuid.UUID, *, require_verified: bool = False
) -> str | None:
    """Customer delivery phone for a centre.

    R-03: the verified primary contact wins. When ``require_verified`` is set
    (CONTACT_VERIFICATION_REQUIRED) an unverified centre resolves to None so
    the caller can block or skip delivery; otherwise the legacy "first
    reachable phone" behaviour is kept for the pilot.
    """
    centre = db.get(Centre, centre_id)
    if centre is None:
        return None
    if (
        centre.primary_contact_phone is not None
        and centre.primary_contact_verified_at is not None
    ):
        return centre.primary_contact_phone
    if require_verified:
        return None
    for raw in centre.phones or []:
        try:
            return identity.normalize_phone(str(raw))
        except ValueError:
            continue
    return None


def create_update_request(
    db: Session,
    centre: Centre,
    payload: UpdateRequestCreate,
    actor: User,
    mandatory_fields: set[str],
    request_id: str | None = None,
) -> CentreChangeRequest:
    unknown = sorted(set(payload.changes) - ALLOWED_UPDATE_FIELDS)
    if unknown:
        raise validation_error(
            "Some fields cannot be changed through a centre request.",
            fields=[{"field": field, "message": "This field is not updatable."} for field in unknown],
        )
    if not payload.changes and payload.address is None and payload.location is None:
        raise validation_error("Provide at least one change, an address or a location.")
    _validate_update_changes(payload.changes)
    # Only fields the caller actually provided participate (PATCH semantics):
    # omitted address fields keep their current values instead of being
    # merged/applied as nulls (cleanup ex-#4).
    address_changes = (
        address_fields.normalize_address_values(
            payload.address.model_dump(mode="json", exclude_unset=True)
        )
        if payload.address is not None
        else {}
    )
    _validate_address_pin(address_changes, field="pin")
    missing = _required_missing_after_update(
        centre, payload.changes, address_changes, mandatory_fields
    )
    if missing:
        raise _mandatory_error(missing)

    previous = {
        "centre": _centre_values(centre),
        "address": _address_values(centre.address),
        "centre_version": centre.version,
    }
    proposed: dict[str, Any] = {"changes": payload.changes}
    if payload.address is not None:
        proposed["address"] = address_changes
    if payload.location is not None:
        proposed["location"] = payload.location.model_dump(mode="json")

    supersedes_id = _resolve_supersedes_request(
        db,
        actor,
        kind=ChangeRequestKind.UPDATE,
        centre_id=centre.id,
        proposed_centre_name=None,
        explicit_id=payload.supersedes_request_id,
    )
    request = CentreChangeRequest(
        centre_id=centre.id,
        kind=ChangeRequestKind.UPDATE,
        previous_values=previous,
        proposed_values=proposed,
        reason=payload.reason,
        requester_user_id=actor.id,
        status=ChangeRequestStatus.PENDING,
        supersedes_request_id=supersedes_id,
    )
    db.add(request)
    db.flush()
    audit.record(
        db,
        entity="change_request",
        entity_id=request.id,
        action="change_request.created",
        actor_user_id=actor.id,
        after={"kind": request.kind.value, "proposed_values": _mask_tax_ids(proposed)},
        request_id=request_id,
    )
    db.commit()
    db.refresh(request)
    return request


def _json_text(column, *path: str):
    expression = column
    for key in path:
        expression = expression[key]
    return expression.as_string()


def _change_request_scope_filters(
    stmt,
    *,
    kind: str | None,
    centre_id: uuid.UUID | None,
    requester_phone: str | None,
    q: str | None = None,
):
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
        stmt = stmt.where(
            CentreChangeRequest.requester_user_id.in_(
                select(User.id).where(User.phone == normalized)
            )
        )
    if q:
        term = " ".join(q.split()).strip().casefold()
        if term:
            like_term = f"%{term}%"
            user_match = select(User.id).where(
                or_(
                    func.lower(func.coalesce(User.name, "")).like(like_term),
                    func.lower(func.coalesce(User.phone, "")).like(like_term),
                )
            )
            json_fields = [
                _json_text(CentreChangeRequest.proposed_values, "centre", "centre_name"),
                _json_text(CentreChangeRequest.previous_values, "centre", "centre_name"),
                _json_text(CentreChangeRequest.proposed_values, "changes", "centre_name"),
                _json_text(CentreChangeRequest.proposed_values, "centre", "centre_code"),
                _json_text(CentreChangeRequest.previous_values, "centre", "centre_code"),
                _json_text(CentreChangeRequest.proposed_values, "changes", "centre_code"),
                _json_text(CentreChangeRequest.proposed_values, "address", "district"),
                _json_text(CentreChangeRequest.previous_values, "address", "district"),
                _json_text(CentreChangeRequest.proposed_values, "address", "locality"),
                _json_text(CentreChangeRequest.previous_values, "address", "locality"),
            ]
            conditions = [
                func.lower(func.coalesce(expression, "")).like(like_term)
                for expression in json_fields
            ]
            conditions.append(
                func.lower(cast(CentreChangeRequest.id, String)).like(like_term)
            )
            conditions.append(CentreChangeRequest.requester_user_id.in_(user_match))
            stmt = stmt.where(or_(*conditions))
    return stmt


def _change_request_prefetch(
    db: Session, page: list[CentreChangeRequest]
) -> dict[str, Any]:
    """Batch submission summaries, evidence counts and resubmission links."""

    submission_ids = {
        row.submission_id for row in page if row.submission_id is not None
    }
    submissions: dict[uuid.UUID, Submission] = {}
    evidence_counts: dict[uuid.UUID, int] = {}
    if submission_ids:
        for submission in db.scalars(
            select(Submission).where(Submission.id.in_(tuple(submission_ids)))
        ).all():
            submissions[submission.id] = submission
        for submission_id, count in db.execute(
            select(Attachment.submission_id, func.count(Attachment.id))
            .where(Attachment.submission_id.in_(tuple(submission_ids)))
            .group_by(Attachment.submission_id)
        ).all():
            evidence_counts[submission_id] = int(count)
    request_ids = [row.id for row in page]
    superseded_by: dict[uuid.UUID, uuid.UUID] = {}
    if request_ids:
        rows = db.execute(
            select(
                CentreChangeRequest.supersedes_request_id,
                CentreChangeRequest.id,
            )
            .where(CentreChangeRequest.supersedes_request_id.in_(tuple(request_ids)))
            .order_by(
                CentreChangeRequest.created_at.desc(),
                CentreChangeRequest.id.desc(),
            )
        ).all()
        for previous_id, newer_id in rows:
            if previous_id is not None and previous_id not in superseded_by:
                superseded_by[previous_id] = newer_id
    return {
        "submissions": submissions,
        "evidence_counts": evidence_counts,
        "superseded_by": superseded_by,
    }


def list_change_requests(
    db: Session,
    *,
    status: str | None,
    kind: str | None,
    centre_id: uuid.UUID | None,
    requester_phone: str | None,
    q: str | None = None,
    order: str | None = None,
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
    oldest_first = order == "oldest" or (
        order is None and status == ChangeRequestStatus.PENDING.value
    )
    if oldest_first:
        stmt = select(CentreChangeRequest).order_by(
            CentreChangeRequest.created_at.asc(), CentreChangeRequest.id.asc()
        )
    else:
        stmt = select(CentreChangeRequest).order_by(
            CentreChangeRequest.created_at.desc(), CentreChangeRequest.id.desc()
        )
    if status:
        stmt = stmt.where(CentreChangeRequest.status == status)
    stmt = _change_request_scope_filters(
        stmt,
        kind=kind,
        centre_id=centre_id,
        requester_phone=requester_phone,
        q=q,
    )
    if cursor:
        created_at, row_id = _decode_cursor(cursor)
        if oldest_first:
            stmt = stmt.where(
                or_(
                    CentreChangeRequest.created_at > created_at,
                    and_(
                        CentreChangeRequest.created_at == created_at,
                        CentreChangeRequest.id > row_id,
                    ),
                )
            )
        else:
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
    prefetch = _change_request_prefetch(db, page)
    return [
        serialize_request(row, db, prefetch=prefetch) for row in page
    ], next_cursor


def count_change_requests(
    db: Session,
    *,
    kind: str | None,
    centre_id: uuid.UUID | None,
    requester_phone: str | None,
    q: str | None = None,
) -> dict[str, int]:
    """G09 / MDA-073: scoped counts per status for the queue tabs."""

    stmt = select(
        CentreChangeRequest.status, func.count(CentreChangeRequest.id)
    ).select_from(CentreChangeRequest)
    stmt = _change_request_scope_filters(
        stmt,
        kind=kind,
        centre_id=centre_id,
        requester_phone=requester_phone,
        q=q,
    )
    stmt = stmt.group_by(CentreChangeRequest.status)
    counts = {status.value: 0 for status in ChangeRequestStatus}
    for status_value, total in db.execute(stmt).all():
        key = status_value.value if hasattr(status_value, "value") else str(status_value)
        counts[key] = int(total)
    return counts


def pending_queue_context(
    db: Session, request: CentreChangeRequest
) -> dict[str, Any]:
    """G09 / MDA-083: oldest-first pending queue position and next request.

    Uses the same ordering as the default pending queue (created_at, id asc)
    so the counter and Next pending link never disagree with the list page.
    """
    empty = {
        "queue_position": None,
        "queue_total": None,
        "next_pending_request_id": None,
    }
    if request.status != ChangeRequestStatus.PENDING:
        return empty
    pending = CentreChangeRequest.status == ChangeRequestStatus.PENDING
    created_at = request.created_at
    before = db.scalar(
        select(func.count(CentreChangeRequest.id)).where(
            pending,
            or_(
                CentreChangeRequest.created_at < created_at,
                and_(
                    CentreChangeRequest.created_at == created_at,
                    CentreChangeRequest.id < request.id,
                ),
            ),
        )
    )
    total = db.scalar(
        select(func.count(CentreChangeRequest.id)).where(pending)
    )
    next_id = db.scalar(
        select(CentreChangeRequest.id)
        .where(
            pending,
            or_(
                CentreChangeRequest.created_at > created_at,
                and_(
                    CentreChangeRequest.created_at == created_at,
                    CentreChangeRequest.id > request.id,
                ),
            ),
        )
        .order_by(
            CentreChangeRequest.created_at.asc(),
            CentreChangeRequest.id.asc(),
        )
        .limit(1)
    )
    return {
        "queue_position": int(before or 0) + 1,
        "queue_total": int(total or 0),
        "next_pending_request_id": next_id,
    }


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


def _apply_update(
    centre: Centre, changes: dict[str, Any], *, db: Session | None = None,
    actor: User | None = None,
) -> None:
    phones_changed = "phones" in changes
    for field, value in changes.items():
        if field not in ALLOWED_UPDATE_FIELDS:
            continue
        if field in {"phones", "services"}:
            value = [str(item) for item in value] if isinstance(value, list) else []
        if field == "centre_code":
            value = value.strip() if isinstance(value, str) else value
            if not value:
                value = None
        if field == "gstin":
            value = normalize_gstin(value if isinstance(value, str) else None)
        if field == "pan":
            value = normalize_pan(value if isinstance(value, str) else None)
        setattr(centre, field, value)

    # R-03: a contact edit that drops the verified number revokes verification
    # and any pending code, so delivery cannot keep using a stale number.
    if phones_changed and centre.primary_contact_phone is not None:
        normalised: list[str] = []
        for raw in centre.phones or []:
            try:
                normalised.append(identity.normalize_phone(str(raw)))
            except ValueError:
                continue
        if centre.primary_contact_phone not in normalised:
            previous = centre.primary_contact_phone
            centre.primary_contact_phone = None
            centre.primary_contact_verified_at = None
            centre.primary_contact_verified_by = None
            if db is not None:
                pending = db.scalars(
                    select(CentreContactVerification).where(
                        CentreContactVerification.centre_id == centre.id,
                        CentreContactVerification.status == "pending",
                    )
                ).all()
                for row in pending:
                    row.status = "superseded"
                audit.record(
                    db,
                    entity="centre",
                    entity_id=centre.id,
                    action="centre.contact_verification_cleared",
                    actor_user_id=actor.id if actor is not None else None,
                    after={
                        "masked_phone": f"***{previous[-3:]}" if len(previous) > 3 else "***",
                        "reason": "phones_changed",
                    },
                )


def _normalized_centre_code(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    return value.strip() or None


def _centre_code_state_code(gstin: str | None, state: str | None) -> str:
    """T8/D8: two-digit state code for a generated centre code.

    Priority: valid centre GSTIN first two digits, then the address state
    mapped by state_code_for_name, else reserved ``00`` (state not recorded).
    """
    code = gstin_state_code(gstin)
    if code:
        return code
    mapped = state_code_for_name(state)
    return mapped or "00"


def _allocate_centre_code(
    db: Session,
    *,
    gstin: str | None,
    state: str | None,
) -> str:
    """T8/WEB-04: allocate AM-<state>-<6 digits> under a locked counter row.

    The counter row is created with an upsert (so two first approvals for the
    same state cannot race on insert) and then locked with SELECT ... FOR
    UPDATE in the same transaction as the centre approval.
    """
    state_code = _centre_code_state_code(gstin, state)
    bind = db.get_bind()
    dialect = bind.dialect.name if bind is not None else ""
    if dialect == "postgresql":
        from sqlalchemy.dialects.postgresql import insert as dialect_insert
    else:
        from sqlalchemy.dialects.sqlite import insert as dialect_insert
    db.execute(
        dialect_insert(CentreCodeCounter)
        .values(state_code=state_code, last_sequence=0)
        .on_conflict_do_nothing(index_elements=["state_code"])
    )
    counter = db.scalar(
        select(CentreCodeCounter)
        .where(CentreCodeCounter.state_code == state_code)
        .with_for_update()
    )
    assert counter is not None
    while True:
        counter.last_sequence += 1
        candidate = f"AM-{state_code}-{counter.last_sequence:06d}"
        existing = db.scalar(
            select(Centre.id).where(
                func.lower(Centre.centre_code) == candidate.casefold()
            )
        )
        if existing is None:
            break
    db.flush()
    return candidate


def _assert_centre_code_available(
    db: Session, code: str | None, *, exclude_centre_id: uuid.UUID | None = None
) -> None:
    """Reject a duplicate centre_code with a 409 instead of a DB 500 (#5)."""

    if code is None:
        return
    stmt = select(Centre).where(func.lower(Centre.centre_code) == code.casefold())
    if exclude_centre_id is not None:
        stmt = stmt.where(Centre.id != exclude_centre_id)
    if db.scalar(stmt) is not None:
        raise conflict(
            "CENTRE_CODE_EXISTS",
            "A centre with this centre code already exists.",
            allowed_actions=["correct_centre_code"],
        )


def locked_change_request_stmt(request_id: uuid.UUID) -> Select:
    """Row-lock one change request without locking its joined centre (RM-018).

    ``CentreChangeRequest.centre`` is ``lazy="joined"`` and nullable (new-centre
    requests have ``centre_id IS NULL``), so an unrestricted ``FOR UPDATE``
    turns into ``LEFT OUTER JOIN centres ... FOR UPDATE`` and PostgreSQL rejects
    it with ``FeatureNotSupported`` (FOR UPDATE on the nullable side of an
    outer join). Defer the relationship so the lock covers only
    ``centre_change_requests``. ``populate_existing`` refreshes an instance
    already loaded in the session (the route fetches the request before this
    lock), so a waiting caller re-reads the committed status instead of a stale
    identity-map copy.
    """

    return (
        select(CentreChangeRequest)
        .options(lazyload(CentreChangeRequest.centre))
        .where(CentreChangeRequest.id == request_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )


def decide(
    db: Session,
    request: CentreChangeRequest,
    *,
    decision: str,
    comment: str | None,
    reviewer: User,
    mandatory_fields: set[str],
    request_id: str | None = None,
    duplicate_threshold: float | None = None,
    duplicate_centre_id: uuid.UUID | None = None,
    duplicate_acknowledged: bool = False,
) -> tuple[CentreChangeRequest, uuid.UUID | None]:
    _assert_reviewer(db, reviewer)
    # Defect #19 / RM-018: lock the request row so concurrent decisions
    # serialize; the second caller re-reads PENDING only after the first
    # commits. Keep the lock scoped to the request row (no outer-join lock).
    locked = db.scalar(locked_change_request_stmt(request.id))
    if locked is not None:
        request = locked
    if request.status != ChangeRequestStatus.PENDING:
        raise conflict(
            "INVALID_STATE_TRANSITION",
            "Only a pending request can be decided.",
            allowed_actions=["view_request"],
        )
    if decision in {"return", "reject", "reject_duplicate"} and not (
        comment and comment.strip()
    ):
        if decision == "return":
            detail = "A comment is required when returning a request for correction."
            field_message = "Explain what needs correction."
        elif decision == "reject":
            detail = "A note is required when rejecting a request."
            field_message = "Explain why the request is rejected."
        else:
            detail = "A note is required when rejecting a request as a duplicate."
            field_message = "Explain which existing centre this duplicates."
        raise validation_error(
            detail,
            fields=[{"field": "comment", "message": field_message}],
        )

    center_id: uuid.UUID | None = request.centre_id
    before_snapshot: dict[str, Any] | None = None

    if decision in {"link_duplicate", "reject_duplicate"}:
        if request.kind != ChangeRequestKind.CREATE:
            raise validation_error(
                "Duplicate resolution applies only to new-centre proposals.",
                fields=[
                    {
                        "field": "decision",
                        "message": "Use approve, return or reject for update requests.",
                    }
                ],
            )
        dup_id = duplicate_centre_id or _optional_uuid(
            (request.proposed_values or {}).get("duplicate_candidate_id")
        )
        if dup_id is None:
            raise validation_error(
                "Choose the existing centre this request duplicates.",
                fields=[
                    {
                        "field": "duplicate_centre_id",
                        "message": "Choose an existing centre.",
                    }
                ],
            )
        duplicate = db.get(Centre, dup_id)
        if duplicate is None:
            raise validation_error(
                "The selected duplicate centre was not found.",
                fields=[
                    {
                        "field": "duplicate_centre_id",
                        "message": "Choose an existing centre.",
                    }
                ],
            )
        request.duplicate_of_centre_id = duplicate.id
        if decision == "link_duplicate":
            center_id = duplicate.id
            request.centre_id = duplicate.id
    elif decision == "approve":
        if request.kind == ChangeRequestKind.CREATE:
            proposed = request.proposed_values
            missing = _mandatory_missing(proposed, mandatory_fields)
            if missing:
                raise _mandatory_error(missing)
            centre_data = proposed.get("centre") or {}
            _validate_tax_ids(centre_data)
            address_data = address_fields.normalize_address_values(
                proposed.get("address") or {}
            )
            _validate_address_pin(address_data)
            location = proposed.get("location") or {}
            centre_code = _normalized_centre_code(centre_data.get("centre_code"))
            _assert_centre_code_available(db, centre_code)
            flagged_duplicate = _optional_uuid(
                proposed.get("duplicate_candidate_id")
            )
            matched_duplicates = duplicate_candidates_for_request(
                db, request, threshold=duplicate_threshold, limit=5
            )
            if not duplicate_acknowledged and (
                matched_duplicates or flagged_duplicate is not None
            ):
                raise conflict(
                    "DUPLICATE_MATCH_UNACKNOWLEDGED",
                    "Possible duplicate centre(s) were found for this proposal. "
                    "Link to an existing centre, reject as duplicate, or confirm "
                    "this is a new centre.",
                    allowed_actions=[
                        "confirm_new_centre",
                        "link_duplicate",
                        "reject_duplicate",
                    ],
                )
            if duplicate_acknowledged and (
                matched_duplicates or flagged_duplicate is not None
            ):
                audit.record(
                    db,
                    entity="change_request",
                    entity_id=request.id,
                    action="change_request.duplicate_acknowledged",
                    actor_user_id=reviewer.id,
                    after={
                        "duplicate_acknowledged": True,
                        "candidate_ids": [
                            str(candidate["centre_id"])
                            for candidate in matched_duplicates
                        ],
                        "flagged_candidate_id": str(flagged_duplicate)
                        if flagged_duplicate is not None
                        else None,
                    },
                    request_id=request_id,
                )

            if centre_code is None:
                centre_code = _allocate_centre_code(
                    db,
                    gstin=centre_data.get("gstin"),
                    state=address_data.get("state"),
                )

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
                centre_code=centre_code,
                owner_name=centre_data.get("owner_name"),
                contact_name=centre_data.get("contact_name"),
                gstin=normalize_gstin(centre_data.get("gstin")),
                pan=normalize_pan(centre_data.get("pan")),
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
            try:
                db.flush()
            except IntegrityError:
                db.rollback()
                raise conflict(
                    "CENTRE_CODE_EXISTS",
                    "A centre with this centre code already exists.",
                    allowed_actions=["correct_centre_code"],
                ) from None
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
            centre = (
                db.scalar(
                    select(Centre)
                    .where(Centre.id == request.centre_id)
                    .with_for_update()
                )
                if request.centre_id
                else None
            )
            if centre is None:
                raise not_found("Centre")
            # Defect #29: a request created against an older centre version
            # must not silently overwrite a later approved change.
            expected_version = (request.previous_values or {}).get("centre_version")
            if expected_version is not None and int(expected_version) != centre.version:
                raise conflict(
                    "STALE_CHANGE_REQUEST",
                    "This centre has changed since the request was created. Review the current version and create a new request.",
                    allowed_actions=["view_centre", "create_update_request"],
                )
            changes_preview = request.proposed_values.get("changes") or {}
            effective_code = (
                _normalized_centre_code(changes_preview.get("centre_code"))
                if "centre_code" in changes_preview
                else _normalized_centre_code(centre.centre_code)
            )
            _assert_centre_code_available(
                db, effective_code, exclude_centre_id=centre.id
            )
            before_snapshot = {
                "centre": _centre_values(centre),
                "address": _address_values(centre.address),
            }
            changes = request.proposed_values.get("changes") or {}
            _validate_update_changes(changes)
            _apply_update(centre, changes, db=db, actor=reviewer)
            address_data = request.proposed_values.get("address")
            if isinstance(address_data, dict) and address_data:
                address_data = address_fields.normalize_address_values(address_data)
                _validate_address_pin(address_data, field="pin")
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
            location = request.proposed_values.get("location")
            if isinstance(location, dict):
                latitude = location.get("latitude")
                longitude = location.get("longitude")
                if latitude is not None and longitude is not None:
                    centre.latitude = latitude
                    centre.longitude = longitude
                    if centre.address is not None:
                        centre.address.latitude = latitude
                        centre.address.longitude = longitude
            if _normalized_centre_code(centre.centre_code) is None:
                centre.centre_code = _allocate_centre_code(
                    db,
                    gstin=centre.gstin,
                    state=centre.address.state if centre.address else None,
                )
            missing = _required_missing_after_update(
                centre, {}, {}, mandatory_fields
            )
            if missing:
                raise _mandatory_error(missing)
            centre.version += 1
            centre.approved_at = datetime.now(timezone.utc)
            centre.approved_by = reviewer.id
            try:
                db.flush()
            except IntegrityError:
                db.rollback()
                raise conflict(
                    "CENTRE_CODE_EXISTS",
                    "A centre with this centre code already exists.",
                    allowed_actions=["correct_centre_code"],
                ) from None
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
        "link_duplicate": ChangeRequestStatus.APPROVED,
        "reject": ChangeRequestStatus.REJECTED,
        "reject_duplicate": ChangeRequestStatus.REJECTED,
        "return": ChangeRequestStatus.RETURNED,
    }[decision]

    request.status = status
    request.reviewer_user_id = reviewer.id
    request.decision_comment = comment
    request.decided_at = datetime.now(timezone.utc)

    duplicate_of = getattr(request, "duplicate_of_centre_id", None)
    requester = db.get(User, request.requester_user_id)
    if requester is not None:
        notifications.enqueue(
            db,
            phone=requester.phone,
            recipient_user_id=requester.id,
            recipient_phone=requester.phone,
            template_key=f"centre_proposal_{status.value}",
            event=f"centre_change_request_{status.value}",
            dedupe_key=f"centre_change_request:{request.id}:{status.value}",
            payload={
                "request_id": str(request.id),
                "centre_id": str(center_id) if center_id else None,
                "duplicate_of_centre_id": str(duplicate_of)
                if duplicate_of is not None
                else None,
                "comment": comment,
            },
        )

    resolution = (
        "duplicate_linked"
        if decision == "link_duplicate"
        else "duplicate_rejected"
        if decision == "reject_duplicate"
        else None
    )
    audit.record(
        db,
        entity="change_request",
        entity_id=request.id,
        action=f"change_request.{status.value}",
        actor_user_id=reviewer.id,
        before={"status": ChangeRequestStatus.PENDING.value},
        after={
            "status": status.value,
            "comment": comment,
            "duplicate_of_centre_id": str(duplicate_of)
            if duplicate_of is not None
            else None,
            "resolution": resolution,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(request)
    return request, center_id
