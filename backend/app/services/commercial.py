from __future__ import annotations

import csv
import hashlib
import io
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.errors import AppError, conflict, forbidden, not_found, validation_error
from app.api_schemas.commercial import (
    ApprovalRuleCreate,
    ApprovalRuleUpdate,
    CommercialReleaseCreate,
    PurchaseOrderCreate,
    PurchaseOrderUpdate,
    QuotationCreate,
    QuotationLineIn,
    QuotationUpdate,
    ReleaseCreate,
)
from app.db.models import (
    ApprovalDecision,
    ApprovalDelegation,
    ApprovalRule,
    Attachment,
    Centre,
    COMPANY_TAX_PROFILE_ID,
    CommercialDeliveryEvent,
    CommercialOutboxEvent,
    CommercialRelease,
    CompanyTaxProfile,
    InventoryTransaction,
    Material,
    PartsRelease,
    PurchaseOrder,
    PurchaseOrderLine,
    Quotation,
    QuotationLine,
    QuotationNumberCounter,
    ServiceCatalogue,
    Ticket,
    TicketEvent,
    User,
)
from app.db.models.enums import AttachmentKind, RoleCode
from app.finance.amount_words import amount_in_words_paise
from app.finance.gst import (
    VALID_STATE_CODES,
    calculate_quotation_tax,
    gstin_state_code,
    gstin_validation_error,
    line_amounts,
    mask_pan,
    normalize_gstin,
    normalize_pan,
    pan_validation_error,
    state_code_for_name,
    state_name_for_code,
)
from app.integrations.pdf.quotation import TEMPLATE_VERSION, render_quotation_pdf
from app.integrations.storage.factory import build_storage
from app.services import audit, inventory as inventory_service
from app.services.pagination import decode_cursor, encode_cursor


def serialize_release(row: CommercialRelease) -> dict[str, Any]:
    return {
        "id": row.id,
        "ticket_id": row.ticket_id,
        "quotation_ref": row.quotation_ref,
        "po_ref": row.po_ref,
        "quotation_amount_minor": row.quotation_amount_minor,
        "po_amount_minor": row.po_amount_minor,
        "status": row.status,
        "released_by": row.released_by,
        "released_at": row.released_at,
    }


def get_release(db: Session, ticket_id: uuid.UUID) -> CommercialRelease | None:
    return db.scalar(
        select(CommercialRelease).where(CommercialRelease.ticket_id == ticket_id)
    )


def create_release(
    db: Session,
    ticket: Ticket,
    payload: CommercialReleaseCreate,
    *,
    reviewer: User,
    request_id: str | None = None,
) -> CommercialRelease:
    existing = get_release(db, ticket.id)
    if existing is not None:
        raise conflict(
            "COMMERCIAL_RELEASE_EXISTS",
            "A commercial release is already recorded for this ticket.",
            allowed_actions=["view_ticket"],
        )

    row = CommercialRelease(
        ticket_id=ticket.id,
        quotation_ref=payload.quotation_ref.strip(),
        po_ref=payload.po_ref.strip(),
        quotation_amount_minor=payload.quotation_amount_minor,
        po_amount_minor=payload.po_amount_minor,
        status="approved",
        released_by=reviewer.id,
    )
    db.add(row)
    db.flush()
    db.add(
        TicketEvent(
            ticket_id=ticket.id,
            event_type="ticket.release_recorded",
            to_status=ticket.status.value,
            actor_user_id=reviewer.id,
            payload={
                "quotation_ref": row.quotation_ref,
                "po_ref": row.po_ref,
            },
        )
    )
    audit.record(
        db,
        entity="commercial_release",
        entity_id=row.id,
        action="commercial.release_recorded",
        actor_user_id=reviewer.id,
        after={
            "ticket_id": str(ticket.id),
            "quotation_ref": row.quotation_ref,
            "po_ref": row.po_ref,
            "quotation_amount_minor": row.quotation_amount_minor,
            "po_amount_minor": row.po_amount_minor,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


# ---------------------------------------------------------------------------
# MOD-04 Slice A: quotations (US-005), customer POs (US-009), parts
# releases (US-010-lite). See docs/sdlc/25-mod04-commercial-scope.md.
# ---------------------------------------------------------------------------


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _financial_year_start(moment: datetime) -> int:
    """Indian FY starts in April: Apr 2026-Mar 2027 is FY 2026."""
    return moment.year if moment.month >= 4 else moment.year - 1


def get_company_tax_profile(db: Session) -> CompanyTaxProfile | None:
    return db.scalar(select(CompanyTaxProfile).limit(1))


def _empty_tax_profile() -> dict[str, Any]:
    return {
        "id": None,
        "legal_name": None,
        "gstin": None,
        "state_code": None,
        "address": None,
        "updated_by": None,
        "updated_at": None,
    }


def serialize_company_tax_profile(row: CompanyTaxProfile | None) -> dict[str, Any]:
    if row is None:
        return _empty_tax_profile()
    return {
        "id": row.id,
        "legal_name": row.legal_name,
        "gstin": row.gstin,
        "state_code": row.state_code,
        "address": row.address,
        "updated_by": row.updated_by,
        "updated_at": row.updated_at,
    }


def _validate_tax_profile(payload: Any) -> dict[str, Any]:
    errors: list[dict[str, str]] = []
    state_code = (payload.state_code or "").strip()
    if len(state_code) == 1 and state_code.isdigit():
        state_code = state_code.zfill(2)
    if not state_code:
        errors.append({"field": "state_code", "message": "Choose the company GST state."})
    elif state_code not in VALID_STATE_CODES:
        errors.append({"field": "state_code", "message": "Choose a valid GST state code."})

    legal_name = (payload.legal_name or "").strip() or None
    if legal_name is not None and len(legal_name) > 200:
        errors.append(
            {"field": "legal_name", "message": "Legal name must be 200 characters or fewer."}
        )

    gstin = normalize_gstin(payload.gstin)
    gstin_error = gstin_validation_error(gstin) if gstin is not None else None
    if gstin is not None and gstin_error is not None:
        errors.append({"field": "gstin", "message": gstin_error})
    elif gstin is not None and state_code in VALID_STATE_CODES and gstin[:2] != state_code:
        errors.append(
            {
                "field": "gstin",
                "message": "GSTIN state code must match the selected GST state.",
            }
        )

    address = (payload.address or "").strip() or None
    if address is not None and len(address) > 500:
        errors.append({"field": "address", "message": "Address must be 500 characters or fewer."})

    if errors:
        raise validation_error("Some tax profile fields are invalid.", fields=errors)

    return {
        "legal_name": legal_name,
        "gstin": gstin,
        "state_code": state_code,
        "address": address,
    }


def upsert_company_tax_profile(
    db: Session,
    payload: Any,
    *,
    actor: User,
    request_id: str | None = None,
) -> CompanyTaxProfile:
    values = _validate_tax_profile(payload)
    row = get_company_tax_profile(db)
    before = serialize_company_tax_profile(row)
    if row is None:
        row = CompanyTaxProfile(id=COMPANY_TAX_PROFILE_ID, **values)
        db.add(row)
    else:
        for field, value in values.items():
            setattr(row, field, value)
    row.updated_by = actor.id
    row.updated_at = _now()
    db.flush()
    _recalculate_draft_quotations(db)
    audit.record(
        db,
        entity="company_tax_profile",
        entity_id=row.id,
        action="company_tax_profile.updated",
        actor_user_id=actor.id,
        before=before,
        after=serialize_company_tax_profile(row),
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def _recalculate_draft_quotations(db: Session) -> None:
    """Recompute GST on existing drafts after the company GST state changes."""
    seller_code = _seller_state_code(db, None)
    if not seller_code:
        return
    drafts = db.scalars(select(Quotation).where(Quotation.status == "draft")).all()
    for quotation in drafts:
        centre = db.get(Centre, quotation.centre_id)
        pos_code = gstin_state_code(quotation.customer_gstin) or _centre_state_code(centre)
        if not pos_code or not quotation.lines:
            continue
        line_inputs = [
            QuotationLineIn(
                kind=line.kind,
                material_id=line.material_id,
                service_id=line.service_id,
                description=line.description,
                hsn_sac=line.hsn_sac,
                quantity=line.quantity,
                unit=line.unit,
                rate_paise=line.rate_paise,
                discount_paise=line.discount_paise,
                gst_rate_bp=line.gst_rate_bp,
            )
            for line in quotation.lines
        ]
        result = _try_calculate(
            line_inputs,
            seller_state_code=seller_code,
            place_of_supply_state_code=pos_code,
        )
        if result is None:
            continue
        _apply_totals(quotation, line_inputs, result)
        quotation.place_of_supply_state_code = pos_code
        for line, computed in zip(quotation.lines, result["lines"]):
            line.line_total_paise = computed["taxable_paise"]
            line.tax_paise = computed["tax_paise"]
    db.flush()


def _seller_state_code(db: Session | None, settings) -> str | None:
    if db is not None:
        profile = get_company_tax_profile(db)
        if profile is not None:
            code = (profile.state_code or "").strip().zfill(2)
            if code in VALID_STATE_CODES:
                return code
    code = (getattr(settings, "company_state_code", None) or "").strip()
    if code and code.zfill(2) in VALID_STATE_CODES:
        return code.zfill(2)
    return gstin_state_code(getattr(settings, "company_gstin", None))


def _centre(db: Session, ticket: Ticket) -> Centre | None:
    return db.get(Centre, ticket.centre_id)


def _centre_state_code(centre: Centre | None) -> str | None:
    if centre is None or centre.address is None:
        return None
    return state_code_for_name(centre.address.state)


def _line_tax_input(line: QuotationLineIn) -> dict[str, Any]:
    return {
        "quantity": line.quantity,
        "rate_paise": line.rate_paise,
        "discount_paise": line.discount_paise,
        "gst_rate_bp": line.gst_rate_bp,
    }


def _try_calculate(
    lines: list[QuotationLineIn],
    *,
    seller_state_code: str | None,
    place_of_supply_state_code: str | None,
) -> dict[str, Any] | None:
    """Full tax result when both state codes resolve, else None (draft
    preview with taxable-only totals). Discount>gross still fails loudly
    in the taxable-only path via line_amounts validation in callers."""
    if not seller_state_code or not place_of_supply_state_code:
        return None
    try:
        return calculate_quotation_tax(
            [_line_tax_input(line) for line in lines],
            seller_state_code=seller_state_code,
            place_of_supply_state_code=place_of_supply_state_code,
        )
    except ValueError:
        return None


def _blank(value: str | None) -> bool:
    return value is None or not value.strip()


def _resolve_service_lines(
    db: Session,
    lines: list[QuotationLineIn],
    *,
    overwrite: bool = True,
) -> list[QuotationLineIn]:
    """T13/AND-03: the server prices every line that references the Service Master.

    For a line with ``service_id`` the description, SAC/HSN, rate, discount
    and GST rate come from the catalogue row, so a field user cannot set a
    price through the API (``overwrite=True``).

    CQW note (``overwrite=False``, web preparer): deliberate adjustments are
    the product model — the preparer's rate/discount/GST/HSN are **kept**, and
    only values the client omitted are filled from the master (the picker
    prefills the rest). The master's active check still runs for both roles.

    Lines without ``service_id`` (free-text services and material lines) pass
    through unchanged; free-text lines are validated by
    :func:`_finalise_lines`.
    """
    resolved: list[QuotationLineIn] = []
    errors: list[dict[str, str]] = []
    for index, line in enumerate(lines):
        if line.service_id is None:
            resolved.append(line)
            continue
        service = db.get(ServiceCatalogue, line.service_id)
        if service is None or not service.active:
            errors.append(
                {
                    "field": f"lines[{index}].service_id",
                    "message": "Choose an active service from the Service Master.",
                }
            )
            resolved.append(line)
            continue
        if overwrite:
            resolved.append(
                line.model_copy(
                    update={
                        "description": service.name,
                        "hsn_sac": service.sac_code,
                        "rate_paise": service.standard_charge_paise,
                        "discount_paise": 0,
                        "gst_rate_bp": service.gst_rate_bp,
                    }
                )
            )
            continue
        update: dict[str, Any] = {}
        if _blank(line.description):
            update["description"] = service.name
        if line.hsn_sac is None:
            update["hsn_sac"] = service.sac_code
        if line.rate_paise is None:
            update["rate_paise"] = service.standard_charge_paise
        if line.gst_rate_bp is None:
            update["gst_rate_bp"] = service.gst_rate_bp
        if line.discount_paise is None:
            update["discount_paise"] = 0
        resolved.append(line.model_copy(update=update) if update else line)
    if errors:
        raise validation_error("Some quotation lines are invalid.", fields=errors)
    return resolved


def _resolve_material_lines(
    db: Session,
    lines: list[QuotationLineIn],
    *,
    overwrite: bool = True,
) -> list[QuotationLineIn]:
    """CQW/Q01 + D-CQW-02: server-price every part line from the Material Master.

    Snapshot is taken **as-is**: ``hsn_sac`` may be NULL (stored as ``None``,
    the issue-time GST gate catches GST>0 without HSN), ``gst_rate_bp`` NULL
    becomes 0, and a zero rate is legal for non-chargeable parts
    (``ck_materials_chargeable_price`` guarantees the price is never NULL).

    ``overwrite=False`` (web preparer) keeps deliberate adjustments and only
    fills what the client omitted; material validity is enforced either way.
    """
    resolved: list[QuotationLineIn] = []
    errors: list[dict[str, str]] = []
    for index, line in enumerate(lines):
        if line.kind != "part":
            resolved.append(line)
            continue
        material = db.get(Material, line.material_id) if line.material_id else None
        if material is None or not material.active:
            errors.append(
                {
                    "field": f"lines[{index}].material_id",
                    "message": "Choose an active material from the master.",
                }
            )
            resolved.append(line)
            continue
        if overwrite:
            resolved.append(
                line.model_copy(
                    update={
                        "description": material.name,
                        "hsn_sac": material.hsn_sac,
                        "rate_paise": material.unit_price_minor,
                        "discount_paise": 0,
                        "gst_rate_bp": material.gst_rate_bp or 0,
                        "unit": material.unit,
                    }
                )
            )
            continue
        update: dict[str, Any] = {}
        if _blank(line.description):
            update["description"] = material.name
        if line.hsn_sac is None:
            update["hsn_sac"] = material.hsn_sac
        if line.rate_paise is None:
            update["rate_paise"] = material.unit_price_minor
        if line.gst_rate_bp is None:
            update["gst_rate_bp"] = material.gst_rate_bp
        if line.unit is None:
            update["unit"] = material.unit
        if line.discount_paise is None:
            update["discount_paise"] = 0
        resolved.append(line.model_copy(update=update) if update else line)
    if errors:
        raise validation_error("Some quotation lines are invalid.", fields=errors)
    return resolved


def _finalise_lines(lines: list[QuotationLineIn]) -> list[QuotationLineIn]:
    """Post-resolution invariants, run after both resolvers.

    The schema made ``description`` and the money fields optional (T1.3), so
    something must restore the non-null guarantee before
    :func:`_validate_lines` and :func:`_replace_lines` touch them: every line
    needs a non-blank description and a rate; an absent discount or GST rate
    is 0 (D-CQW-02). Without this a preparer who omits ``rate_paise`` would
    raise ``TypeError`` inside ``line_amounts`` instead of getting a 422.
    """
    resolved: list[QuotationLineIn] = []
    errors: list[dict[str, str]] = []
    for index, line in enumerate(lines):
        update: dict[str, Any] = {}
        if line.discount_paise is None:
            update["discount_paise"] = 0
        if line.gst_rate_bp is None:
            update["gst_rate_bp"] = 0
        if _blank(line.description):
            errors.append(
                {
                    "field": f"lines[{index}].description",
                    "message": "Description is required.",
                }
            )
        if line.rate_paise is None:
            errors.append(
                {
                    "field": f"lines[{index}].rate_paise",
                    "message": "Rate is required.",
                }
            )
        resolved.append(line.model_copy(update=update) if update else line)
    if errors:
        raise validation_error("Some quotation lines are invalid.", fields=errors)
    return resolved


def _validate_quotation_context(
    db: Session,
    attachment_ids: list[uuid.UUID] | None,
    ticket_id: uuid.UUID,
    quotation_id: uuid.UUID | None = None,
) -> list[Attachment]:
    """Step 5 (CQW-02 §3.5): only this ticket's own ``quotation_note`` files,
    never one already linked elsewhere, never a duplicate.

    Returns the rows to link; the caller applies them in the same transaction.
    The ≤5 cap is enforced by the schema (``attachment_ids`` ``max_length=5``).
    """
    rows: list[Attachment] = []
    seen: set[uuid.UUID] = set()
    for aid in attachment_ids or []:
        if aid in seen:
            raise validation_error(
                "Some context files are invalid.",
                fields=[
                    {
                        "field": "attachment_ids",
                        "message": "The same file is listed twice.",
                    }
                ],
            )
        seen.add(aid)
        attachment = db.get(Attachment, aid)
        if attachment is None or attachment.ticket_id != ticket_id:
            raise validation_error(
                "Some context files are invalid.",
                fields=[
                    {
                        "field": "attachment_ids",
                        "message": "Upload the context file to this ticket first.",
                    }
                ],
            )
        if attachment.kind != AttachmentKind.QUOTATION_NOTE:
            raise validation_error(
                "Some context files are invalid.",
                fields=[
                    {
                        "field": "attachment_ids",
                        "message": "Only quotation context files can be linked.",
                    }
                ],
            )
        if attachment.quotation_id is not None and attachment.quotation_id != quotation_id:
            raise validation_error(
                "Some context files are invalid.",
                fields=[
                    {
                        "field": "attachment_ids",
                        "message": "This file is already linked to another quotation.",
                    }
                ],
            )
        rows.append(attachment)
    return rows


def _apply_quotation_context(
    db: Session,
    quotation: Quotation,
    attachments: list[Attachment],
    *,
    replace: bool = False,
) -> None:
    """Link the validated files and, on a draft edit, unlink orphans so a
    removed file returns to ticket scope (SET NULL keeps it reachable)."""
    keep = {attachment.id for attachment in attachments}
    if replace:
        current = db.scalars(
            select(Attachment).where(Attachment.quotation_id == quotation.id)
        ).all()
        for stale in current:
            if stale.id not in keep:
                stale.quotation_id = None
    for attachment in attachments:
        attachment.quotation_id = quotation.id
    if attachments:
        db.flush()


def _validate_lines(db: Session, lines: list[QuotationLineIn]) -> None:
    errors: list[dict[str, str]] = []
    for index, line in enumerate(lines):
        if line.kind == "part":
            material = db.get(Material, line.material_id) if line.material_id else None
            if material is None or not material.active:
                errors.append(
                    {
                        "field": f"lines[{index}].material_id",
                        "message": "Choose an active material from the master.",
                    }
                )
        gross, taxable = line_amounts(line.quantity, line.rate_paise, line.discount_paise)
        if taxable < 0:
            errors.append(
                {
                    "field": f"lines[{index}].discount_paise",
                    "message": "Discount cannot exceed the line amount.",
                }
            )
    if errors:
        raise validation_error("Some quotation lines are invalid.", fields=errors)


def _apply_totals(row: Quotation, lines: list[QuotationLineIn], result: dict[str, Any] | None) -> None:
    if result is None:
        gross_total = 0
        discount_total = 0
        taxable_total = 0
        for line in lines:
            gross, taxable = line_amounts(line.quantity, line.rate_paise, line.discount_paise)
            gross_total += gross
            discount_total += line.discount_paise
            taxable_total += taxable
        row.subtotal_paise = gross_total
        row.discount_paise = discount_total
        row.taxable_paise = taxable_total
        row.cgst_paise = row.sgst_paise = row.igst_paise = row.tax_paise = 0
        row.total_paise = taxable_total
        row.place_of_supply_state_code = None
        return
    row.subtotal_paise = result["subtotal_paise"]
    row.discount_paise = result["discount_paise"]
    row.taxable_paise = result["taxable_paise"]
    row.cgst_paise = result["cgst_paise"]
    row.sgst_paise = result["sgst_paise"]
    row.igst_paise = result["igst_paise"]
    row.tax_paise = result["tax_paise"]
    row.total_paise = result["total_paise"]


def _replace_lines(
    db: Session,
    quotation: Quotation,
    lines: list[QuotationLineIn],
    result: dict[str, Any] | None,
) -> None:
    for existing in list(quotation.lines):
        db.delete(existing)
    db.flush()
    for index, line in enumerate(lines, start=1):
        gross, taxable = line_amounts(line.quantity, line.rate_paise, line.discount_paise)
        tax_paise = result["lines"][index - 1]["tax_paise"] if result else 0
        db.add(
            QuotationLine(
                quotation_id=quotation.id,
                line_no=index,
                kind=line.kind,
                material_id=line.material_id,
                service_id=line.service_id,
                description=line.description.strip(),
                hsn_sac=(line.hsn_sac or "").strip() or None,
                quantity=line.quantity,
                unit=(line.unit or "").strip() or None,
                rate_paise=line.rate_paise,
                discount_paise=line.discount_paise,
                gst_rate_bp=line.gst_rate_bp,
                line_total_paise=taxable,
                tax_paise=tax_paise,
            )
        )
    db.flush()


def _money_masked(status: str, roles: set[str] | None) -> bool:
    """D-CQW-03: mask money for callers outside ``QUOTATION_MONEY_READ_ROLES``
    while the quotation is still pre-approval.

    ``roles is None`` means the caller identity was not resolved (internal /
    service context): no masking, preserving today's behaviour. Web roles
    always see real money — they need it to adjust and approve.
    """
    return (
        roles is not None
        and not (roles & QUOTATION_MONEY_READ_ROLES)
        and status in PRE_APPROVAL_STATUSES
    )


def serialize_quotation_line(
    row: QuotationLine, *, mask_money: bool = False
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "id": row.id,
        "line_no": row.line_no,
        "kind": row.kind,
        "material_id": row.material_id,
        "service_id": row.service_id,
        "description": row.description,
        "hsn_sac": row.hsn_sac,
        "quantity": float(row.quantity),
        "unit": row.unit,
        "rate_paise": row.rate_paise,
        "discount_paise": row.discount_paise,
        "gst_rate_bp": row.gst_rate_bp,
        "line_total_paise": row.line_total_paise,
        "tax_paise": row.tax_paise,
    }
    if mask_money:
        for key in MONEY_LINE_KEYS:
            payload[key] = None
    return payload


def _user_name_map(db: Session | None, user_ids: set[uuid.UUID | None]) -> dict[uuid.UUID, str]:
    ids = {item for item in user_ids if item is not None}
    if db is None or not ids:
        return {}
    return {
        user.id: user.name
        for user in db.scalars(select(User).where(User.id.in_(ids))).all()
    }


def _quotation_attachment_meta(
    db: Session | None, quotation_id: uuid.UUID
) -> list[dict[str, Any]]:
    """Step-5 context metadata for ``QuotationOut.attachments`` (D-CQW-04).

    Metadata only — bytes are fetched through ``GET /v1/attachments/{id}``
    under their own access rules. Ordered oldest-first, capped at the schema's
    5-file limit by construction.
    """
    if db is None:
        return []
    rows = db.scalars(
        select(Attachment)
        .where(Attachment.quotation_id == quotation_id)
        .order_by(Attachment.created_at, Attachment.id)
    ).all()
    return [
        {
            "id": attachment.id,
            "filename": attachment.original_filename,
            "mime": attachment.mime,
            "size_bytes": attachment.size_bytes,
            "created_at": attachment.created_at,
        }
        for attachment in rows
    ]


def serialize_quotation(
    row: Quotation,
    db: Session | None = None,
    *,
    roles: set[str] | None = None,
) -> dict[str, Any]:
    """Quotation payload with lifecycle-aware money masking (D-CQW-03) and the
    Step-5 context (description + attachment metadata, D-CQW-04).

    Metadata travels with the quotation for any caller who can view it; the
    file *bytes* are authorised separately by ``GET /v1/attachments/{id}``.
    """
    mask_money = _money_masked(row.status, roles)
    names = _user_name_map(db, {row.created_by, row.engineer_id})
    parent = (
        db.get(Quotation, row.parent_quotation_id)
        if db is not None and row.parent_quotation_id is not None
        else None
    )
    superseded_by = (
        db.scalar(
            select(Quotation)
            .where(Quotation.parent_quotation_id == row.id)
            .order_by(Quotation.created_at.desc(), Quotation.id.desc())
            .limit(1)
        )
        if db is not None
        else None
    )
    # T14/D3: attach the verifier's display name to the stored snapshot.
    verification: dict[str, Any] | None = None
    if getattr(row, "stock_verification", None):
        verification = dict(row.stock_verification)
        verifier_id = verification.get("verified_by")
        if verifier_id:
            verifier_names = _user_name_map(db, {uuid.UUID(str(verifier_id))})
            verification["verified_by_name"] = verifier_names.get(
                uuid.UUID(str(verifier_id))
            )
    payload: dict[str, Any] = {
        "id": row.id,
        "number": row.number,
        "ticket_id": row.ticket_id,
        "centre_id": row.centre_id,
        "crm_id": row.crm_id,
        "engineer_id": row.engineer_id,
        "status": row.status,
        "currency": row.currency,
        "subtotal_paise": row.subtotal_paise,
        "discount_paise": row.discount_paise,
        "taxable_paise": row.taxable_paise,
        "cgst_paise": row.cgst_paise,
        "sgst_paise": row.sgst_paise,
        "igst_paise": row.igst_paise,
        "tax_paise": row.tax_paise,
        "total_paise": row.total_paise,
        "contingency_paise": getattr(row, "contingency_paise", 0),
        "customer_gstin": row.customer_gstin,
        "place_of_supply_state_code": row.place_of_supply_state_code,
        "terms": row.terms,
        "valid_until": row.valid_until,
        "version": row.version,
        "issued_at": row.issued_at,
        "pdf_status": row.pdf_status,
        "pdf_template_version": row.pdf_template_version,
        "pdf_generated_at": row.pdf_generated_at,
        "pdf_error_code": row.pdf_error_code,
        "rejection_reason": getattr(row, "rejection_reason", None),
        "stock_verification": verification,
        "parent_quotation_id": getattr(row, "parent_quotation_id", None),
        "parent_number": parent.number if parent is not None else None,
        "parent_version": parent.version if parent is not None else None,
        "superseded_by_quotation_id": (
            superseded_by.id if superseded_by is not None else None
        ),
        "superseded_by_version": (
            superseded_by.version if superseded_by is not None else None
        ),
        "created_by": row.created_by,
        "created_by_name": names.get(row.created_by),
        "engineer_name": names.get(row.engineer_id),
        "created_at": row.created_at,
        "updated_at": row.updated_at,
        # CQW/Step 5: internal context (D-CQW-04). Android deliberately
        # ignores both fields after submit; the dashboard renders them.
        "description": getattr(row, "description", None),
        "attachments": _quotation_attachment_meta(db, row.id),
        "lines": [
            serialize_quotation_line(line, mask_money=mask_money)
            for line in row.lines
        ],
    }
    if mask_money:
        for key in MONEY_HEADER_KEYS:
            payload[key] = None
    return payload


def _refresh_expiry(
    db: Session,
    quotation: Quotation,
    *,
    actor: User | None = None,
    request_id: str | None = None,
) -> bool:
    """Lazy Draft->? no: Issued/Accepted past valid_until becomes Expired."""
    if quotation.status not in {"issued", "accepted"}:
        return False
    if quotation.valid_until is None or quotation.valid_until >= _now().date():
        return False
    before = {"status": quotation.status}
    quotation.status = "expired"
    db.flush()
    if actor is not None:
        audit.record(
            db,
            entity="quotation",
            entity_id=quotation.id,
            action="quotation.expired",
            actor_user_id=actor.id,
            before=before,
            after={"status": "expired", "number": quotation.number},
            request_id=request_id,
        )
    return True


def expire_due_quotations(
    db: Session,
    *,
    actor: User | None = None,
    request_id: str | None = None,
) -> int:
    """G12/RM-042: materialize lazy expiry before register list/summary reads."""

    today = _now().date()
    due = db.scalars(
        select(Quotation).where(
            Quotation.status.in_(["issued", "accepted"]),
            Quotation.valid_until.is_not(None),
            Quotation.valid_until < today,
        )
    ).all()
    expired = 0
    for quotation in due:
        if _refresh_expiry(db, quotation, actor=actor, request_id=request_id):
            expired += 1
    if expired:
        db.commit()
    return expired


def get_quotation(db: Session, quotation_id: uuid.UUID) -> Quotation:
    row = db.get(Quotation, quotation_id)
    if row is None:
        raise not_found("Quotation")
    return row


# T14/§4+§8 (D1/D6): draft creation and editing stay open to field visitors,
# but contingency is a web-preparer field only.
WEB_PREPARER_ROLES = {
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.SYSTEM_ADMIN.value,
}

# --- CQW (Q01/Q03/Q04, decisions D-CQW-01…04) -----------------------------
# Roles that may READ unmasked quotation money. field_visitor and
# website_admin are excluded by construction (D-CQW-03).
QUOTATION_MONEY_READ_ROLES = {
    role.value for role in RoleCode
} - {
    RoleCode.FIELD_VISITOR.value,
    RoleCode.WEBSITE_ADMIN.value,
}

# Roles allowed to read linked quotation context files/bytes (D-CQW-04).
QUOTATION_CONTEXT_READ_ROLES = {
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.SYSTEM_ADMIN.value,
    RoleCode.ACCOUNTS.value,
}

# Statuses in which the quotation is still being prepared/approved. Money is
# hidden from field callers until the document is readymade (issued, accepted,
# rejected or expired).
PRE_APPROVAL_STATUSES = {
    "draft",
    "pending_approval",
    "commercial_approved",
    "inventory_verified",
}

# Money keys masked per line / per quotation header (CQW-02 §3.6).
MONEY_LINE_KEYS = (
    "rate_paise",
    "discount_paise",
    "gst_rate_bp",
    "line_total_paise",
    "tax_paise",
)
MONEY_HEADER_KEYS = (
    "subtotal_paise",
    "discount_paise",
    "taxable_paise",
    "cgst_paise",
    "sgst_paise",
    "igst_paise",
    "tax_paise",
    "total_paise",
    "contingency_paise",
)

# Master-owned line fields a field_visitor may never send (Q01): the server
# prices these from the Material/Service Master.
FIELD_MONEY_FIELDS = (
    "rate_paise",
    "discount_paise",
    "gst_rate_bp",
    "hsn_sac",
    "unit",
)

# Money keys on a register row (CQW-02 §3.6 register path).
REGISTER_MONEY_KEYS = (
    "total_paise",
    "tax_paise",
    "contingency_paise",
    "po_value_paise",
    "mismatch_paise",
)

# Money aggregates in the register KPI summary; counts and rates are not
# money and stay visible.
SUMMARY_MONEY_KEYS = (
    "accepted_value_paise",
    "po_approved_value_paise",
    "mismatch_total_paise",
)

# Headers only a web preparer may state (D-CQW-01): GSTIN and terms are
# commercial statements. valid_until is deliberately NOT here.
_PREPARER_ONLY_HEADERS = (
    ("customer_gstin", "the customer GSTIN"),
    ("terms", "terms"),
)


def _is_field_actor(actor_roles: set[str] | None) -> bool:
    """True for field-class callers: holds ``field_visitor`` and is **not**
    also a web preparer (reporting manager / system admin).

    Registration seeds ``field_visitor`` by default, and a user later granted a
    web-preparer role may keep that default role. Per HLD §4.2/§5 only the web
    preparer roles (``WEB_PREPARER_ROLES``) keep unchanged freedom ("web
    preparers unaffected"). Other roles that can read money
    (``accounts``/``inventory_user``/``master_data_admin``) are not quotation
    preparers and remain field-locked by design. ``_guard_contingency`` uses
    the same ``WEB_PREPARER_ROLES`` intersection.
    """
    if not actor_roles or not (actor_roles & {RoleCode.FIELD_VISITOR.value}):
        return False
    return not (actor_roles & WEB_PREPARER_ROLES)


def _guard_contingency(
    contingency_paise: int | None,
    actor_roles: set[str] | None,
    *,
    explicit: bool = False,
) -> None:
    # On create an omitted/zero contingency is harmless for any caller; on
    # update any explicit value (including zero) is guarded so a field user
    # cannot clear a preparer's contingency either.
    if not explicit and not contingency_paise:
        return
    if actor_roles is None or not (actor_roles & WEB_PREPARER_ROLES):
        raise forbidden(
            "Only web preparers (reporting manager or system admin) "
            "can set a contingency amount."
        )


def _guard_field_payload(
    payload: QuotationCreate | QuotationUpdate,
    actor_roles: set[str] | None,
    *,
    explicit_fields: set[str] | None = None,
) -> None:
    """Q01/D-CQW-01: a field submission carries ids + quantity (+ optional
    description and context files). Money, HSN/SAC and unit are master-owned;
    the customer GSTIN and terms are preparer statements.

    Line problems are collected and reported together as 422 field errors;
    the preparer-only headers are refused with 403, matching the contingency
    guard's behaviour. ``valid_until`` is deliberately untouched (D-CQW-01).

    ``explicit_fields`` is ``payload.model_fields_set`` on update, so an
    explicitly *cleared* header is refused too — the same ``explicit=True``
    reasoning used by :func:`_guard_contingency`.
    """
    if not _is_field_actor(actor_roles):
        return
    errors: list[dict[str, str]] = []
    for index, line in enumerate(payload.lines or []):
        for name in FIELD_MONEY_FIELDS:
            if getattr(line, name) is not None:
                errors.append(
                    {
                        "field": f"lines[{index}].{name}",
                        "message": (
                            "Field submissions carry quantity only; the server "
                            "prices this line from master data."
                        ),
                    }
                )
        if line.kind == "service" and line.service_id is None:
            # Q03: free-text priced lines are web-preparer-only. A part line
            # with no material is left to _resolve_material_lines/_validate_lines,
            # which report the same field and wording.
            errors.append(
                {
                    "field": f"lines[{index}].service_id",
                    "message": "Choose a service from the Service Master.",
                }
            )
    # LLD §3.2 order: the preparer-only header refusal (403) is raised before
    # the collected line errors (422), so a header attempt is never masked by
    # money errors reported alongside it.
    for name, label in _PREPARER_ONLY_HEADERS:
        present = name in (explicit_fields or set()) or bool(
            str(getattr(payload, name, None) or "").strip()
        )
        if present:
            raise forbidden(
                "Only web preparers (reporting manager or system admin) "
                f"can set {label}."
            )
    if errors:
        raise validation_error("Some quotation lines are invalid.", fields=errors)


def create_quotation(
    db: Session,
    ticket: Ticket,
    payload: QuotationCreate,
    *,
    actor: User,
    settings,
    actor_roles: set[str] | None = None,
    request_id: str | None = None,
) -> Quotation:
    _guard_contingency(payload.contingency_paise, actor_roles)
    # CQW/Q01 (D-CQW-01): field submissions are ids + quantity only, plus the
    # optional Step-5 context. Refused before any pricing or GSTIN work.
    _guard_field_payload(payload, actor_roles)
    field_locked = _is_field_actor(actor_roles)
    # T13/AND-03: server-price any line that references the Service Master
    # before validation and tax calculation.
    lines = _resolve_service_lines(db, payload.lines, overwrite=field_locked)
    lines = _resolve_material_lines(db, lines, overwrite=field_locked)
    lines = _finalise_lines(lines)
    _validate_lines(db, lines)
    # Step 5 (D-CQW-04/05): validate the context files before creating rows.
    context = _validate_quotation_context(db, payload.attachment_ids, ticket.id)
    centre = _centre(db, ticket)
    explicit_gstin = normalize_gstin(payload.customer_gstin)
    if explicit_gstin is not None:
        gstin_message = gstin_validation_error(explicit_gstin)
        if gstin_message:
            raise validation_error(
                "The customer GSTIN is invalid.",
                fields=[{"field": "customer_gstin", "message": gstin_message}],
            )
    customer_gstin = explicit_gstin or (centre.gstin if centre else None)
    seller_code = _seller_state_code(db, settings)
    pos_code = gstin_state_code(customer_gstin) or _centre_state_code(centre)
    result = _try_calculate(
        lines,
        seller_state_code=seller_code,
        place_of_supply_state_code=pos_code,
    )
    row = Quotation(
        ticket_id=ticket.id,
        centre_id=ticket.centre_id,
        crm_id=centre.centre_code if centre else None,
        engineer_id=ticket.visitor_user_id or actor.id,
        status="draft",
        currency="INR",
        customer_gstin=customer_gstin,
        terms=(payload.terms or "").strip() or None,
        # CQW/Step 5 (D-CQW-04): internal context, never in the issued PDF.
        description=(payload.description or "").strip() or None,
        valid_until=payload.valid_until,
        contingency_paise=payload.contingency_paise or 0,
        version=1,
        created_by=actor.id,
    )
    _apply_totals(row, lines, result)
    if result is not None:
        row.place_of_supply_state_code = pos_code
    db.add(row)
    db.flush()
    _replace_lines(db, row, lines, result)
    _apply_quotation_context(db, row, context)
    audit.record(
        db,
        entity="quotation",
        entity_id=row.id,
        action="quotation.created",
        actor_user_id=actor.id,
        after={
            "ticket_id": str(ticket.id),
            "status": row.status,
            "total_paise": row.total_paise,
            "version": row.version,
            # Context is audited as counts, not as free text (PII/doc-scan).
            "context_files": len(context),
            "has_description": row.description is not None,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def update_quotation(
    db: Session,
    quotation: Quotation,
    payload: QuotationUpdate,
    *,
    actor: User,
    settings,
    actor_roles: set[str] | None = None,
    request_id: str | None = None,
) -> Quotation:
    if quotation.status != "draft":
        raise conflict(
            "QUOTE_NOT_DRAFT",
            "Only a Draft quotation can be edited. Amend an issued quotation instead.",
            allowed_actions=["amend_quotation", "view_quotation"],
        )
    centre = db.get(Centre, quotation.centre_id)
    fields = payload.model_fields_set
    # CQW/Q01 (D-CQW-01): refuse master-owned fields before applying any of
    # them. An explicitly cleared header counts as an attempt (explicit set).
    _guard_field_payload(payload, actor_roles, explicit_fields=fields)
    before = {"status": quotation.status, "total_paise": quotation.total_paise, "version": quotation.version}
    if "contingency_paise" in fields and payload.contingency_paise is not None:
        _guard_contingency(payload.contingency_paise, actor_roles, explicit=True)
        quotation.contingency_paise = payload.contingency_paise
    if "customer_gstin" in fields:
        explicit_gstin = normalize_gstin(payload.customer_gstin)
        if explicit_gstin is not None:
            gstin_message = gstin_validation_error(explicit_gstin)
            if gstin_message:
                raise validation_error(
                    "The customer GSTIN is invalid.",
                    fields=[{"field": "customer_gstin", "message": gstin_message}],
                )
        quotation.customer_gstin = explicit_gstin or (
            centre.gstin if centre else None
        )
    if "valid_until" in fields:
        quotation.valid_until = payload.valid_until
    if "terms" in fields:
        quotation.terms = (payload.terms or "").strip() or None
    if "description" in fields:
        # Step 5 (D-CQW-04): an explicit null/blank clears the internal note.
        quotation.description = (payload.description or "").strip() or None
    if "attachment_ids" in fields:
        # Step 5: swap the context set. Files dropped from the payload lose
        # their link and fall back to ticket scope (FK is SET NULL).
        context = _validate_quotation_context(
            db, payload.attachment_ids, quotation.ticket_id, quotation.id
        )
        _apply_quotation_context(db, quotation, context, replace=True)
    if payload.lines is not None:
        # T13/AND-03: server-price any line that references the Service Master
        # before validation and tax calculation.
        field_locked = _is_field_actor(actor_roles)
        lines = _resolve_service_lines(db, payload.lines, overwrite=field_locked)
        lines = _resolve_material_lines(db, lines, overwrite=field_locked)
        lines = _finalise_lines(lines)
        _validate_lines(db, lines)
        seller_code = _seller_state_code(db, settings)
        pos_code = gstin_state_code(quotation.customer_gstin) or _centre_state_code(centre)
        result = _try_calculate(
            lines,
            seller_state_code=seller_code,
            place_of_supply_state_code=pos_code,
        )
        _apply_totals(quotation, lines, result)
        if result is not None:
            quotation.place_of_supply_state_code = pos_code
        _replace_lines(db, quotation, lines, result)
    audit.record(
        db,
        entity="quotation",
        entity_id=quotation.id,
        action="quotation.updated",
        actor_user_id=actor.id,
        before=before,
        after={"status": quotation.status, "total_paise": quotation.total_paise, "version": quotation.version},
        request_id=request_id,
    )
    db.commit()
    db.refresh(quotation)
    return quotation


def _allocate_number(db: Session, moment: datetime) -> str:
    fy_start = _financial_year_start(moment)
    counter = db.scalar(
        select(QuotationNumberCounter)
        .where(QuotationNumberCounter.financial_year_start == fy_start)
        .with_for_update()
    )
    if counter is None:
        counter = QuotationNumberCounter(financial_year_start=fy_start, last_sequence=0)
        db.add(counter)
        db.flush()
        counter = db.scalar(
            select(QuotationNumberCounter)
            .where(QuotationNumberCounter.financial_year_start == fy_start)
            .with_for_update()
        )
    counter.last_sequence += 1
    db.flush()
    return f"QTN-{fy_start}-{counter.last_sequence:04d}"


# --- MOD-04 Slice C: configurable approvals (TRD-15) + outbox events ------


def _iso_z(moment: datetime) -> str:
    return moment.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _record_event(db: Session, event_type: str, ordering_key: str, data: dict[str, Any]) -> None:
    db.add(
        CommercialOutboxEvent(
            event_type=event_type,
            ordering_key=ordering_key,
            payload={"type": event_type, "data": data},
            status="pending",
        )
    )


def _emit_quotation_issued(db: Session, quotation: Quotation, actor_id) -> None:
    _record_event(
        db,
        "quotation.issued",
        str(quotation.id),
        {
            "quotation_id": str(quotation.id),
            "ticket_id": str(quotation.ticket_id),
            "total_minor": quotation.total_paise,
            "currency": "INR",
            "issued_by": str(actor_id),
            "occurred_at": _iso_z(_now()),
        },
    )


def dispatch_pending_commercial_events(db: Session, *, settings, limit: int = 100) -> int:
    """Publish pending outbox rows (monolith publish boundary).

    Returns 0 while ``commercial_events_enabled`` is false: rows are always
    recorded transactionally, but the four families stay blocked on D-03
    evidence, so publication is an explicit operational decision.
    """
    if not getattr(settings, "commercial_events_enabled", False):
        return 0
    rows = db.scalars(
        select(CommercialOutboxEvent)
        .where(CommercialOutboxEvent.status == "pending")
        .order_by(CommercialOutboxEvent.created_at)
        .limit(limit)
        .with_for_update(skip_locked=True)
    ).all()
    moment = _now()
    for row in rows:
        row.status = "published"
        row.published_at = moment
        row.attempts += 1
    db.commit()
    return len(rows)


def serialize_approval_rule(row: ApprovalRule) -> dict[str, Any]:
    return {
        "id": row.id,
        "scope": row.scope,
        "approver_role": row.approver_role,
        "threshold_type": row.threshold_type,
        "threshold_value": row.threshold_value,
        "sequence": row.sequence,
        "priority": row.priority,
        "condition": row.condition or {},
        "active": row.active,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def _validate_rule_role(role: str) -> None:
    if role not in {r.value for r in RoleCode}:
        raise validation_error(
            "Unknown approver role.",
            fields=[{"field": "approver_role", "message": "Use a known role code."}],
        )


def _validate_rule_scope_role(scope: str, role: str) -> None:
    """T14/Q2+§5: quotation approval is an Accounts function (D7).

    Ticket and purchase-order rules keep any known role; only ``quotation``
    rules are restricted, on create and on every update (so a legacy rule
    cannot keep or regain a non-Accounts approver).
    """
    if scope == "quotation" and role != RoleCode.ACCOUNTS.value:
        raise validation_error(
            "Quotation approval rules must target the accounts role.",
            fields=[
                {
                    "field": "approver_role",
                    "message": "Use 'accounts' for quotation-scope rules.",
                }
            ],
        )


def _validate_rule_threshold(scope: str, threshold_type: str | None, threshold_value: int | None) -> None:
    if threshold_type is not None and threshold_value is None:
        raise validation_error(
            "A threshold value is required with a threshold type.",
            fields=[{"field": "threshold_value", "message": "Set the threshold value."}],
        )
    if threshold_type is None and threshold_value is not None:
        raise validation_error(
            "A threshold type is required with a threshold value.",
            fields=[{"field": "threshold_type", "message": "Set the threshold type."}],
        )
    if threshold_type == "value_paise_gte" and scope != "purchase_order":
        raise validation_error(
            "value_paise_gte only applies to purchase orders.",
            fields=[{"field": "threshold_type", "message": "Use total_paise_gte for quotations."}],
        )
    if threshold_type in {"discount_paise_gte", "discount_bp_gte"} and scope != "quotation":
        raise validation_error(
            "Discount thresholds only apply to quotations.",
            fields=[{"field": "threshold_type", "message": "Discount thresholds require quotation scope."}],
        )


def create_approval_rule(db: Session, payload: ApprovalRuleCreate, *, actor: User, request_id: str | None = None) -> ApprovalRule:
    _validate_rule_role(payload.approver_role)
    _validate_rule_scope_role(payload.scope, payload.approver_role)
    _validate_rule_threshold(payload.scope, payload.threshold_type, payload.threshold_value)
    row = ApprovalRule(
        scope=payload.scope,
        approver_role=payload.approver_role,
        threshold_type=payload.threshold_type,
        threshold_value=payload.threshold_value,
        sequence=payload.sequence,
        priority=payload.priority,
        condition=payload.condition or {},
        active=payload.active,
    )
    db.add(row)
    db.flush()
    audit.record(
        db, entity="approval_rule", entity_id=row.id, action="approval_rule.created",
        actor_user_id=actor.id, after=serialize_approval_rule(row), request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def update_approval_rule(db: Session, rule_id: uuid.UUID, payload: ApprovalRuleUpdate, *, actor: User, request_id: str | None = None) -> ApprovalRule:
    row = db.get(ApprovalRule, rule_id)
    if row is None:
        raise not_found("Approval rule")
    before = serialize_approval_rule(row)
    fields = payload.model_fields_set
    if "approver_role" in fields and payload.approver_role:
        _validate_rule_role(payload.approver_role)
        row.approver_role = payload.approver_role
    if "threshold_type" in fields:
        row.threshold_type = payload.threshold_type
    if "threshold_value" in fields:
        row.threshold_value = payload.threshold_value
    _validate_rule_threshold(row.scope, row.threshold_type, row.threshold_value)
    _validate_rule_scope_role(row.scope, row.approver_role)
    for field in ("sequence", "priority", "condition", "active"):
        if field in fields and getattr(payload, field) is not None:
            setattr(row, field, getattr(payload, field))
    db.flush()
    audit.record(
        db, entity="approval_rule", entity_id=row.id, action="approval_rule.updated",
        actor_user_id=actor.id, before=before, after=serialize_approval_rule(row), request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def list_approval_rules(db: Session, *, scope: str | None = None, active_only: bool = False) -> list[ApprovalRule]:
    stmt = select(ApprovalRule).order_by(ApprovalRule.scope, ApprovalRule.sequence, ApprovalRule.priority, ApprovalRule.created_at)
    if scope:
        stmt = stmt.where(ApprovalRule.scope == scope)
    if active_only:
        stmt = stmt.where(ApprovalRule.active.is_(True))
    return list(db.scalars(stmt).all())


def _matched_rules(db: Session, scope: str, metrics: dict[str, int]) -> list[ApprovalRule]:
    rules = list(
        db.scalars(
            select(ApprovalRule)
            .where(ApprovalRule.scope == scope, ApprovalRule.active.is_(True))
            .order_by(ApprovalRule.sequence, ApprovalRule.priority, ApprovalRule.created_at)
        ).all()
    )
    matched: list[ApprovalRule] = []
    for rule in rules:
        if rule.threshold_type is None:
            matched.append(rule)
        elif int(metrics.get(rule.threshold_type, 0)) >= int(rule.threshold_value or 0):
            matched.append(rule)
    return matched


def _next_batch(db: Session, entity_type: str, entity_id: uuid.UUID) -> int:
    current = db.scalar(
        select(func.max(ApprovalDecision.batch)).where(
            ApprovalDecision.entity_type == entity_type,
            ApprovalDecision.entity_id == entity_id,
        )
    )
    return int(current or 0) + 1


def _create_pending_decisions(db: Session, entity_type: str, entity_id: uuid.UUID, rules: list[ApprovalRule], batch: int) -> list[ApprovalDecision]:
    rows: list[ApprovalDecision] = []
    for rule in rules:
        row = ApprovalDecision(
            entity_type=entity_type,
            entity_id=entity_id,
            rule_id=rule.id,
            batch=batch,
            sequence_no=rule.sequence,
            approver_role=rule.approver_role,
            status="pending",
        )
        db.add(row)
        rows.append(row)
    db.flush()
    return rows


def _cancel_pending_decisions(
    db: Session,
    rows: list[ApprovalDecision],
    *,
    actor_user_id: uuid.UUID | None,
    reason: str,
    request_id: str | None = None,
    exclude_id: uuid.UUID | None = None,
) -> int:
    """Cancel still-pending steps so they can never be decided (RM-044).

    Used when one step rejects the chain (sibling steps) and when a new
    submission opens a fresh batch (leftover steps from an older batch). The
    cancelled row is terminal, retains the reason and is audited.
    """

    cancelled = 0
    for item in rows:
        if item.status != "pending":
            continue
        if exclude_id is not None and item.id == exclude_id:
            continue
        item.status = "cancelled"
        item.reason = reason
        item.decided_at = _now()
        db.flush()
        audit.record(
            db,
            entity="approval_decision",
            entity_id=item.id,
            action="approval.cancelled",
            actor_user_id=actor_user_id,
            after={**serialize_approval_decision(item), "cancel_reason": reason},
            request_id=request_id,
        )
        cancelled += 1
    return cancelled


def _cancel_stale_pending_decisions(
    db: Session,
    entity_type: str,
    entity_id: uuid.UUID,
    *,
    actor_user_id: uuid.UUID | None,
    reason: str,
    request_id: str | None = None,
) -> int:
    rows = list(
        db.scalars(
            select(ApprovalDecision).where(
                ApprovalDecision.entity_type == entity_type,
                ApprovalDecision.entity_id == entity_id,
                ApprovalDecision.status == "pending",
            )
        ).all()
    )
    return _cancel_pending_decisions(
        db,
        rows,
        actor_user_id=actor_user_id,
        reason=reason,
        request_id=request_id,
    )


def serialize_approval_decision(row: ApprovalDecision) -> dict[str, Any]:
    return {
        "id": row.id,
        "entity_type": row.entity_type,
        "entity_id": row.entity_id,
        "rule_id": row.rule_id,
        "batch": row.batch,
        "sequence_no": row.sequence_no,
        "approver_role": row.approver_role,
        "status": row.status,
        "decided_by": row.decided_by,
        "on_behalf_of": row.on_behalf_of,
        "reason": row.reason,
        "decided_at": row.decided_at,
        "created_at": row.created_at,
    }


def serialize_delegation(row: ApprovalDelegation) -> dict[str, Any]:
    return {
        "id": row.id,
        "delegator_user_id": row.delegator_user_id,
        "delegate_user_id": row.delegate_user_id,
        "approver_role": row.approver_role,
        "starts_at": row.starts_at,
        "ends_at": row.ends_at,
        "created_at": row.created_at,
    }


def _lock_entity(db: Session, entity_type: str, entity_id: uuid.UUID):
    if entity_type == "quotation":
        return db.scalar(
            select(Quotation).where(Quotation.id == entity_id).with_for_update()
        ) or get_quotation(db, entity_id)
    return db.scalar(
        select(PurchaseOrder).where(PurchaseOrder.id == entity_id).with_for_update()
    ) or get_purchase_order(db, entity_id)


def get_approval_chain(db: Session, entity_type: str, entity_id: uuid.UUID) -> dict[str, Any]:
    entity = _lock_entity(db, entity_type, entity_id)
    batch = db.scalar(
        select(func.max(ApprovalDecision.batch)).where(
            ApprovalDecision.entity_type == entity_type,
            ApprovalDecision.entity_id == entity_id,
        )
    ) or 0
    items: list[ApprovalDecision] = []
    if batch:
        items = list(
            db.scalars(
                select(ApprovalDecision)
                .where(
                    ApprovalDecision.entity_type == entity_type,
                    ApprovalDecision.entity_id == entity_id,
                    ApprovalDecision.batch == int(batch),
                )
                .order_by(ApprovalDecision.sequence_no, ApprovalDecision.created_at)
            ).all()
        )
    return {
        "entity_type": entity_type,
        "entity_id": entity_id,
        "entity_status": entity.status,
        "batch": int(batch),
        "items": items,
    }


def create_delegation(
    db: Session,
    *,
    actor: User,
    delegate_user_id: uuid.UUID,
    approver_role: str,
    starts_at: datetime,
    ends_at: datetime,
    actor_roles: set[str],
    request_id: str | None = None,
) -> ApprovalDelegation:
    _validate_rule_role(approver_role)
    if approver_role not in actor_roles:
        raise forbidden("You can only delegate a role you hold.")
    if ends_at <= starts_at:
        raise validation_error(
            "Delegation end must be after its start.",
            fields=[{"field": "ends_at", "message": "End the delegation after it starts."}],
        )
    if delegate_user_id == actor.id:
        raise validation_error(
            "You cannot delegate to yourself.",
            fields=[{"field": "delegate_user_id", "message": "Choose another user as delegate."}],
        )
    delegate = db.get(User, delegate_user_id)
    if delegate is None or delegate.status.value != "active":
        raise validation_error(
            "The delegate is not an active user.",
            fields=[{"field": "delegate_user_id", "message": "Choose an active user."}],
        )
    row = ApprovalDelegation(
        delegator_user_id=actor.id,
        delegate_user_id=delegate_user_id,
        approver_role=approver_role,
        starts_at=starts_at,
        ends_at=ends_at,
        created_by=actor.id,
    )
    db.add(row)
    db.flush()
    audit.record(
        db, entity="approval_delegation", entity_id=row.id, action="approval_delegation.created",
        actor_user_id=actor.id, after=serialize_delegation(row), request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


def list_delegations(db: Session, actor: User) -> list[ApprovalDelegation]:
    from sqlalchemy import or_

    return list(
        db.scalars(
            select(ApprovalDelegation)
            .where(
                or_(
                    ApprovalDelegation.delegator_user_id == actor.id,
                    ApprovalDelegation.delegate_user_id == actor.id,
                )
            )
            .order_by(ApprovalDelegation.created_at.desc())
        ).all()
    )


def _finalize_quotation_issue(db: Session, quotation: Quotation, actor: User, request_id: str | None) -> None:
    # T14/§10: the first revision allocates a fresh number; later revisions
    # inherit the original (unique on (number, version)), so never re-allocate.
    if quotation.number is None:
        quotation.number = _allocate_number(db, _now())
    quotation.status = "issued"
    quotation.issued_at = _now()
    db.flush()
    _emit_quotation_issued(db, quotation, actor.id)
    audit.record(
        db, entity="quotation", entity_id=quotation.id, action="quotation.issued",
        actor_user_id=actor.id,
        after={
            "status": "issued",
            "number": quotation.number,
            "total_paise": quotation.total_paise,
            "tax_paise": quotation.tax_paise,
            "place_of_supply_state_code": quotation.place_of_supply_state_code,
        },
        request_id=request_id,
    )


def decide_approval(
    db: Session,
    decision_id: uuid.UUID,
    *,
    actor: User,
    actor_roles: set[str],
    decision: str,
    reason: str | None = None,
    request_id: str | None = None,
) -> ApprovalDecision:
    row = db.scalar(
        select(ApprovalDecision).where(ApprovalDecision.id == decision_id).with_for_update()
    )
    if row is None:
        raise not_found("Approval decision")
    if row.status != "pending":
        raise conflict(
            "APPROVAL_ALREADY_DECIDED",
            "This approval step has already been decided.",
            allowed_actions=["view_approvals"],
        )
    cleaned_reason = (reason or "").strip() or None
    if decision == "rejected" and not cleaned_reason:
        raise validation_error(
            "A reason is required when rejecting an approval step.",
            fields=[
                {
                    "field": "reason",
                    "message": "Explain why this approval step is rejected.",
                }
            ],
        )
    entity = _lock_entity(db, row.entity_type, row.entity_id)
    # RM-044: a pending row from a rejected/stale chain or an older batch must
    # never be actionable. Current chains only exist while the entity itself
    # is pending approval and the row belongs to the latest batch.
    latest_batch = db.scalar(
        select(func.max(ApprovalDecision.batch)).where(
            ApprovalDecision.entity_type == row.entity_type,
            ApprovalDecision.entity_id == row.entity_id,
        )
    )
    if getattr(entity, "status", None) != "pending_approval" or (
        latest_batch is not None and int(latest_batch) != int(row.batch)
    ):
        raise conflict(
            "APPROVAL_ALREADY_DECIDED",
            "This approval step is no longer active.",
            allowed_actions=["view_approvals"],
        )
    earlier_pending = db.scalar(
        select(ApprovalDecision.id).where(
            ApprovalDecision.entity_type == row.entity_type,
            ApprovalDecision.entity_id == row.entity_id,
            ApprovalDecision.batch == row.batch,
            ApprovalDecision.sequence_no < row.sequence_no,
            ApprovalDecision.status == "pending",
        )
    )
    if earlier_pending is not None:
        raise conflict(
            "APPROVAL_OUT_OF_SEQUENCE",
            "An earlier approval step in this chain is still pending.",
            allowed_actions=["view_approvals"],
        )
    if row.entity_type == "quotation":
        if actor.id in {entity.engineer_id, entity.created_by}:
            raise forbidden("The quotation creator cannot approve their own quotation.")
    else:
        quotation = get_quotation(db, entity.quotation_id)
        if actor.id in {entity.created_by, quotation.engineer_id, quotation.created_by}:
            raise forbidden("The purchase order creator cannot approve their own PO.")

    on_behalf_of = None
    if row.approver_role not in actor_roles:
        moment = _now()
        delegation = db.scalar(
            select(ApprovalDelegation)
            .where(
                ApprovalDelegation.delegate_user_id == actor.id,
                ApprovalDelegation.approver_role == row.approver_role,
                ApprovalDelegation.starts_at <= moment,
                ApprovalDelegation.ends_at > moment,
            )
            .order_by(ApprovalDelegation.ends_at.desc())
        )
        if delegation is None:
            raise forbidden(
                f"This approval step requires the '{row.approver_role}' role "
                "or an active delegation for it."
            )
        on_behalf_of = delegation.delegator_user_id

    row.status = decision
    row.decided_by = actor.id
    row.on_behalf_of = on_behalf_of
    row.decided_at = _now()
    row.reason = cleaned_reason
    db.flush()
    audit.record(
        db, entity="approval_decision", entity_id=row.id, action="approval.decided",
        actor_user_id=actor.id,
        after={**serialize_approval_decision(row), "decision": decision},
        request_id=request_id,
    )

    batch_rows = list(
        db.scalars(
            select(ApprovalDecision).where(
                ApprovalDecision.entity_type == row.entity_type,
                ApprovalDecision.entity_id == row.entity_id,
                ApprovalDecision.batch == row.batch,
            )
        ).all()
    )
    if decision == "rejected":
        cancelled_steps = _cancel_pending_decisions(
            db,
            batch_rows,
            actor_user_id=actor.id,
            reason=(
                "Cancelled: approval chain rejected at step "
                f"{row.sequence_no}."
            ),
            request_id=request_id,
            exclude_id=row.id,
        )
        entity.status = "draft"
        db.flush()
        audit.record(
            db,
            entity=row.entity_type,
            entity_id=entity.id,
            action=f"{row.entity_type}.approval_rejected",
            actor_user_id=actor.id,
            after={
                "status": "draft",
                "batch": row.batch,
                "cancelled_steps": cancelled_steps,
            },
            request_id=request_id,
        )
    elif all(item.status == "approved" for item in batch_rows):
        if row.entity_type == "quotation":
            # T14/§3: Accounts approval lands in commercial_approved; formal
            # issuance happens later via send-for-acceptance (inventory gate
            # in between). No auto-issue anywhere.
            entity.status = "commercial_approved"
            db.flush()
            audit.record(
                db,
                entity="quotation",
                entity_id=entity.id,
                action="quotation.commercial_approved",
                actor_user_id=actor.id,
                after={
                    "status": "commercial_approved",
                    "batch": row.batch,
                    "total_paise": entity.total_paise,
                },
                request_id=request_id,
            )
        else:
            entity.status = "approved"
            entity.approved_by = actor.id
            entity.approved_at = _now()
            db.flush()
            audit.record(
                db, entity="purchase_order", entity_id=entity.id, action="purchase_order.approved",
                actor_user_id=actor.id,
                after={"status": "approved", "value_paise": entity.value_paise, "batch": row.batch},
                request_id=request_id,
            )
    db.commit()
    db.refresh(row)
    return row


def issue_quotation(
    db: Session,
    quotation: Quotation,
    *,
    actor: User,
    settings,
    request_id: str | None = None,
) -> Quotation:
    locked = db.scalar(
        select(Quotation).where(Quotation.id == quotation.id).with_for_update()
    )
    if locked is not None:
        quotation = locked
    if quotation.status != "draft":
        raise conflict(
            "QUOTE_NOT_DRAFT",
            "Only a Draft quotation can be submitted for approval.",
            allowed_actions=["view_quotation"],
        )
    now = _now()
    if quotation.valid_until is not None and quotation.valid_until < now.date():
        raise conflict(
            "QUOTE_EXPIRED",
            "This quotation's validity date has passed. Amend it to a new version.",
            allowed_actions=["amend_quotation"],
        )
    centre = db.get(Centre, quotation.centre_id)
    seller_code = _seller_state_code(db, settings)
    if seller_code is None:
        raise conflict(
            "COMMERCIAL_SELLER_NOT_CONFIGURED",
            "The office has not set the company GST state. Ask your administrator.",
            allowed_actions=["contact_service_desk"],
        )
    gstin = quotation.customer_gstin
    centre_code_pos = _centre_state_code(centre)
    if gstin:
        gstin_pos = gstin_state_code(gstin)
        gstin_message = gstin_validation_error(gstin)
        if gstin_pos is None or gstin_message:
            message = gstin_message or "Enter a valid GSTIN or clear it to quote without one."
            raise AppError(
                422,
                "GSTIN_INVALID",
                f"The customer GSTIN is invalid: {message}",
                title="Invalid GSTIN",
                fields=[{"field": "customer_gstin", "message": message}],
                allowed_actions=["correct_fields"],
            )
        # Registered B2B: the GSTIN state is the place of supply (GST law);
        # intra/inter is seller-state vs this POS. The centre address state
        # is only the fallback for unregistered customers (below), so a
        # GSTIN/centre difference is the normal inter-state case, not an
        # error. (Corrects scope §4's first-draft mismatch reading.)
        pos_code = gstin_pos
    else:
        pos_code = centre_code_pos
        if pos_code is None:
            raise AppError(
                422,
                "PLACE_OF_SUPPLY_MISMATCH",
                "The centre state is missing, so the place of supply cannot be determined.",
                title="Place of supply unknown",
                fields=[{"field": "place_of_supply", "message": "Record the centre state before issuing."}],
                allowed_actions=["correct_centre_state", "contact_service_desk"],
            )

    hsn_errors = [
        {
            "field": f"lines[{line.line_no - 1}].hsn_sac",
            "message": "HSN/SAC is required on taxable lines.",
        }
        for line in quotation.lines
        if line.gst_rate_bp > 0 and not (line.hsn_sac or "").strip()
    ]
    if hsn_errors:
        raise AppError(
            422,
            "HSN_REQUIRED",
            "Every taxable line needs an HSN/SAC before the quotation can be issued.",
            title="HSN/SAC required",
            fields=hsn_errors,
            allowed_actions=["correct_fields"],
        )

    for line in quotation.lines:
        if line.kind == "part" and line.material_id:
            material = db.get(Material, line.material_id)
            if material is None or not material.active:
                raise validation_error(
                    "A quotation line references an inactive material.",
                    fields=[{"field": f"lines[{line.line_no - 1}].material_id", "message": "Choose an active material."}],
                )

    inputs = [
        {
            "quantity": line.quantity,
            "rate_paise": line.rate_paise,
            "discount_paise": line.discount_paise,
            "gst_rate_bp": line.gst_rate_bp,
        }
        for line in quotation.lines
    ]
    try:
        result = calculate_quotation_tax(
            inputs,
            seller_state_code=seller_code,
            place_of_supply_state_code=pos_code,
        )
    except ValueError as exc:
        raise validation_error(str(exc)) from None

    before = {"status": quotation.status, "total_paise": quotation.total_paise}
    quotation.place_of_supply_state_code = pos_code
    quotation.subtotal_paise = result["subtotal_paise"]
    quotation.discount_paise = result["discount_paise"]
    quotation.taxable_paise = result["taxable_paise"]
    quotation.cgst_paise = result["cgst_paise"]
    quotation.sgst_paise = result["sgst_paise"]
    quotation.igst_paise = result["igst_paise"]
    quotation.tax_paise = result["tax_paise"]
    quotation.total_paise = result["total_paise"]
    for line, computed in zip(quotation.lines, result["lines"]):
        line.line_total_paise = computed["taxable_paise"]
        line.tax_paise = computed["tax_paise"]
    db.flush()

    gross = result["subtotal_paise"]
    metrics = {
        "total_paise_gte": result["total_paise"],
        "discount_paise_gte": result["discount_paise"],
        "discount_bp_gte": (result["discount_paise"] * 10000 // gross) if gross else 0,
        "value_paise_gte": result["total_paise"],
    }
    rules = _matched_rules(db, "quotation", metrics)
    if not rules:
        # T14/Q1-A + §3: no auto-issue. Commercial approval is mandatory for
        # every quotation; a configuration gap is reported, never issued
        # silently. (The default accounts rule is seeded by migration 0052.)
        raise AppError(
            422,
            "APPROVAL_NOT_CONFIGURED",
            "No approval rule matches this quotation, so it cannot be "
            "submitted. Ask your administrator to configure quotation "
            "approval rules.",
            title="Approval not configured",
            allowed_actions=["contact_service_desk"],
        )
    _cancel_stale_pending_decisions(
        db,
        "quotation",
        quotation.id,
        actor_user_id=actor.id,
        reason="Cancelled: superseded by a new approval submission.",
        request_id=request_id,
    )
    quotation.status = "pending_approval"
    db.flush()
    batch = _next_batch(db, "quotation", quotation.id)
    _create_pending_decisions(db, "quotation", quotation.id, rules, batch)
    audit.record(
        db,
        entity="quotation",
        entity_id=quotation.id,
        action="quotation.approval_requested",
        actor_user_id=actor.id,
        before=before,
        after={
            "status": "pending_approval",
            "batch": batch,
            "steps": len(rules),
            "total_paise": quotation.total_paise,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(quotation)
    return quotation


def _transition_quotation(
    db: Session,
    quotation: Quotation,
    *,
    actor: User,
    allowed_from: set[str],
    to_status: str,
    action: str,
    expected_code: str,
    request_id: str | None = None,
    event_type: str | None = None,
    reason: str | None = None,
) -> Quotation:
    _refresh_expiry(db, quotation, actor=actor, request_id=request_id)
    if quotation.status == "expired":
        raise conflict(
            "QUOTE_EXPIRED",
            "This quotation has expired and can no longer change state.",
            allowed_actions=["amend_quotation"],
        )
    if quotation.status not in allowed_from:
        raise conflict(
            expected_code,
            f"A quotation in status '{quotation.status}' cannot move to '{to_status}'.",
            allowed_actions=["view_quotation"],
        )
    before = {"status": quotation.status}
    quotation.status = to_status
    if to_status == "rejected":
        quotation.rejection_reason = (reason or "").strip() or None
    db.flush()
    audit.record(
        db,
        entity="quotation",
        entity_id=quotation.id,
        action=action,
        actor_user_id=actor.id,
        before=before,
        after={
            "status": to_status,
            "number": quotation.number,
            **(
                {"rejection_reason": quotation.rejection_reason}
                if to_status == "rejected"
                else {}
            ),
        },
        request_id=request_id,
    )
    if event_type == "quotation.approved":
        _record_event(
            db,
            "quotation.approved",
            str(quotation.id),
            {
                "quotation_id": str(quotation.id),
                "ticket_id": str(quotation.ticket_id),
                "approved_by": str(actor.id),
                "occurred_at": _iso_z(_now()),
            },
        )
    db.commit()
    db.refresh(quotation)
    return quotation


def accept_quotation(db, quotation, *, actor, request_id=None):
    return _transition_quotation(
        db, quotation, actor=actor, allowed_from={"issued"}, to_status="accepted",
        action="quotation.accepted", expected_code="QUOTE_NOT_ISSUED", request_id=request_id,
        event_type="quotation.approved",
    )


def reject_quotation(db, quotation, *, actor, reason=None, request_id=None):
    if not (reason or "").strip():
        # T14/Q7 (FR-WEB-084): customer rejection carries mandatory remarks.
        # The request schema enforces this too; keep the rule at the domain
        # layer for direct service callers.
        raise validation_error(
            "A reason is required when rejecting a quotation.",
            fields=[
                {
                    "field": "reason",
                    "message": "Record why the customer rejected the quotation.",
                }
            ],
        )
    row = _transition_quotation(
        db, quotation, actor=actor, allowed_from={"issued"}, to_status="rejected",
        action="quotation.rejected", expected_code="QUOTE_NOT_ISSUED",
        request_id=request_id, reason=reason,
    )
    return row


def verify_stock(
    db: Session,
    quotation: Quotation,
    *,
    actor: User,
    decision: str,
    reason: str | None = None,
    request_id: str | None = None,
) -> Quotation:
    """T14/D3 + §6: point-in-time stock verification (approve or return).

    Reads current approved on-hand for every material line and records the
    per-line requested/available/shortage snapshot on the quotation, then
    moves it commercial_approved -> inventory_verified (approve) or back to
    draft (return, mandatory reason). Verification never reserves, holds or
    writes inventory ledger rows (BR-14): it is an informational gate.
    """
    if decision not in {"approve", "return"}:
        raise validation_error(
            "Unknown stock-verification decision.",
            fields=[{"field": "decision", "message": "Use approve or return."}],
        )
    locked = db.scalar(
        select(Quotation).where(Quotation.id == quotation.id).with_for_update()
    )
    if locked is not None:
        quotation = locked
    if quotation.status != "commercial_approved":
        raise conflict(
            "QUOTE_NOT_COMMERCIAL_APPROVED",
            "Stock can only be verified after Accounts approval.",
            allowed_actions=["view_quotation"],
        )
    cleaned_reason = (reason or "").strip() or None
    if decision == "return" and not cleaned_reason:
        raise validation_error(
            "A reason is required when returning a quotation from stock verification.",
            fields=[
                {"field": "reason", "message": "Explain why the quotation is returned."}
            ],
        )
    snapshot_lines: list[dict[str, Any]] = []
    for line in quotation.lines:
        if line.kind != "part" or line.material_id is None:
            continue
        material = db.get(Material, line.material_id)
        location = (
            material.default_location.code
            if material is not None and material.default_location is not None
            else "Unassigned"
        )
        on_hand = (
            _on_hand_for_release(db, material, location)
            if material is not None
            else Decimal("0")
        )
        requested = line.quantity
        shortage = requested - on_hand
        if shortage < 0:
            shortage = Decimal("0")
        snapshot_lines.append(
            {
                "line_no": line.line_no,
                "material_id": str(line.material_id),
                "description": line.description,
                "location": location,
                "requested_quantity": str(requested),
                "available_quantity": str(on_hand),
                "shortage_quantity": str(shortage),
            }
        )
    snapshot: dict[str, Any] = {
        "decision": decision,
        "reason": cleaned_reason,
        "verified_by": str(actor.id),
        "verified_at": _iso_z(_now()),
        "material_line_count": len(snapshot_lines),
        "lines": snapshot_lines,
    }
    before = {"status": quotation.status}
    quotation.stock_verification = snapshot
    if decision == "approve":
        quotation.status = "inventory_verified"
    else:
        quotation.status = "draft"
    db.flush()
    audit.record(
        db,
        entity="quotation",
        entity_id=quotation.id,
        # §6: one outcome audit action carrying the decision and snapshot.
        action="quotation.stock_verified",
        actor_user_id=actor.id,
        before=before,
        after={**snapshot, "status": quotation.status},
        request_id=request_id,
    )
    db.commit()
    db.refresh(quotation)
    return quotation


def send_for_acceptance(
    db: Session,
    quotation: Quotation,
    *,
    actor: User,
    settings,
    request_id: str | None = None,
) -> Quotation:
    """T14/§3 row 6: formal issuance of a verified quotation.

    Re-checks only state, ``valid_until`` and number availability, then runs
    the existing finalisation path (number allocation for a first revision,
    ``issued_at``, outbox event, audit). The caller generates the PDF.
    """
    locked = db.scalar(
        select(Quotation).where(Quotation.id == quotation.id).with_for_update()
    )
    if locked is not None:
        quotation = locked
    if quotation.status != "inventory_verified":
        raise conflict(
            "QUOTE_NOT_INVENTORY_VERIFIED",
            "Stock must be verified before the quotation can be issued to the customer.",
            allowed_actions=["view_quotation"],
        )
    now = _now()
    if quotation.valid_until is not None and quotation.valid_until < now.date():
        raise conflict(
            "QUOTE_EXPIRED",
            "This quotation's validity date has passed, so it cannot be issued.",
            allowed_actions=["contact_service_desk"],
        )
    _finalize_quotation_issue(db, quotation, actor, request_id)
    db.commit()
    db.refresh(quotation)
    return quotation


def amend_quotation(
    db: Session,
    source: Quotation,
    *,
    actor: User,
    settings,
    request_id: str | None = None,
) -> Quotation:
    _refresh_expiry(db, source, actor=actor, request_id=request_id)
    if source.status not in {"issued", "expired"}:
        raise conflict(
            "QUOTE_NOT_AMENDABLE",
            "Only an Issued or Expired quotation can be amended into a new version.",
            allowed_actions=["view_quotation"],
        )
    existing_revision = db.scalar(
        select(Quotation.id)
        .where(Quotation.parent_quotation_id == source.id)
        .limit(1)
    )
    if existing_revision is not None:
        raise conflict(
            "QUOTE_ALREADY_AMENDED",
            "This quotation has already been amended. Amend the latest version instead.",
            allowed_actions=["view_quotation"],
        )
    centre = db.get(Centre, source.centre_id)
    seller_code = _seller_state_code(db, settings)
    pos_code = source.place_of_supply_state_code or _centre_state_code(centre)
    line_inputs = [
        QuotationLineIn(
            kind=line.kind,
            material_id=line.material_id,
            service_id=line.service_id,
            description=line.description,
            hsn_sac=line.hsn_sac,
            quantity=line.quantity,
            unit=line.unit,
            rate_paise=line.rate_paise,
            discount_paise=line.discount_paise,
            gst_rate_bp=line.gst_rate_bp,
        )
        for line in source.lines
    ]
    result = _try_calculate(
        line_inputs, seller_state_code=seller_code, place_of_supply_state_code=pos_code
    )
    row = Quotation(
        ticket_id=source.ticket_id,
        centre_id=source.centre_id,
        crm_id=source.crm_id,
        engineer_id=source.engineer_id,
        status="draft",
        currency="INR",
        customer_gstin=source.customer_gstin,
        terms=source.terms,
        valid_until=None,
        # T14/§10: the revision keeps the original number (unique per
        # version) and carries the contingency forward; no new number is
        # ever allocated for it at send-for-acceptance.
        number=source.number,
        contingency_paise=source.contingency_paise,
        version=source.version + 1,
        parent_quotation_id=source.id,
        created_by=actor.id,
    )
    _apply_totals(row, line_inputs, result)
    if result is not None:
        row.place_of_supply_state_code = pos_code
    db.add(row)
    db.flush()
    _replace_lines(db, row, line_inputs, result)
    audit.record(
        db,
        entity="quotation",
        entity_id=row.id,
        action="quotation.amended",
        actor_user_id=actor.id,
        after={
            "source_quotation_id": str(source.id),
            "source_number": source.number,
            "parent_quotation_id": str(source.id),
            "status": "draft",
            "version": row.version,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


# --- Purchase orders -------------------------------------------------------


def serialize_po_line(row: PurchaseOrderLine) -> dict[str, Any]:
    return {
        "id": row.id,
        "line_no": row.line_no,
        "description": row.description,
        "hsn_sac": row.hsn_sac,
        "quantity": float(row.quantity),
        "rate_paise": row.rate_paise,
        "discount_paise": row.discount_paise,
        "gst_rate_bp": row.gst_rate_bp,
        "taxable_paise": row.taxable_paise,
        "tax_paise": row.tax_paise,
        "total_paise": row.total_paise,
    }


def serialize_purchase_order(
    row: PurchaseOrder, quotation: Quotation, db: Session | None = None
) -> dict[str, Any]:
    names = _user_name_map(db, {row.created_by})
    return {
        "id": row.id,
        "quotation_id": row.quotation_id,
        "po_number": row.po_number,
        "po_date": row.po_date,
        "value_paise": row.value_paise,
        "quotation_total_paise": quotation.total_paise,
        "mismatch_paise": row.value_paise - quotation.total_paise,
        "billing_address": row.billing_address,
        "delivery_address": row.delivery_address,
        "pan_masked": mask_pan(row.pan),
        "gstin": row.gstin,
        "contact": row.contact,
        "terms": row.terms,
        "document_attachment_id": row.document_attachment_id,
        "status": row.status,
        "approved_by": row.approved_by,
        "approved_at": row.approved_at,
        "exception_reason": row.exception_reason,
        "created_by": row.created_by,
        "created_by_name": names.get(row.created_by),
        "created_at": row.created_at,
        "updated_at": row.updated_at,
        "lines": [serialize_po_line(line) for line in row.lines],
    }


def _po_line_totals(lines) -> dict[str, Any]:
    # Total tax is split-invariant; dummy same-state codes keep the pure
    # calculator total authoritative without needing seller config here.
    return calculate_quotation_tax(
        [
            {
                "quantity": line.quantity,
                "rate_paise": line.rate_paise,
                "discount_paise": getattr(line, "discount_paise", 0) or 0,
                "gst_rate_bp": line.gst_rate_bp,
            }
            for line in lines
        ],
        seller_state_code="27",
        place_of_supply_state_code="27",
    )


def _validate_po_tax_ids(pan: str | None, gstin: str | None, quotation: Quotation) -> None:
    errors: list[dict[str, str]] = []
    if pan:
        pan_message = pan_validation_error(pan)
        if pan_message:
            errors.append({"field": "pan", "message": pan_message})
    if gstin:
        gstin_pos = gstin_state_code(gstin)
        gstin_message = gstin_validation_error(gstin)
        if gstin_message or gstin_pos is None:
            errors.append(
                {
                    "field": "gstin",
                    "message": gstin_message
                    or "Enter a valid 15-character GSTIN.",
                }
            )
        elif (
            quotation.place_of_supply_state_code
            and gstin_pos != quotation.place_of_supply_state_code
        ):
            errors.append(
                {"field": "gstin", "message": "GSTIN state must match the quotation's place of supply."}
            )
    if errors:
        raise validation_error("Some purchase order fields are invalid.", fields=errors)


def _assert_po_number_available(
    db: Session,
    *,
    centre_id: uuid.UUID,
    po_number: str,
    exclude_po_id: uuid.UUID | None = None,
) -> None:
    rows = db.scalars(
        select(PurchaseOrder)
        .join(Quotation, Quotation.id == PurchaseOrder.quotation_id)
        .where(Quotation.centre_id == centre_id, PurchaseOrder.po_number == po_number)
    ).all()
    if any(row.id != exclude_po_id for row in rows):
        raise conflict(
            "PO_DUPLICATE",
            "A purchase order with this number already exists for this customer.",
            allowed_actions=["view_purchase_order"],
        )


def _validate_document_attachment(db: Session, attachment_id, ticket_id) -> None:
    if attachment_id is None:
        return
    attachment = db.get(Attachment, attachment_id)
    if attachment is None or attachment.ticket_id != ticket_id:
        raise validation_error(
            "The PO document is not linked to this ticket.",
            fields=[{"field": "document_attachment_id", "message": "Upload the PO document to this ticket first."}],
        )


def _replace_po_lines(db: Session, po: PurchaseOrder, lines) -> int:
    for existing in list(po.lines):
        db.delete(existing)
    db.flush()
    result = _po_line_totals(lines)
    for index, (line, computed) in enumerate(zip(lines, result["lines"]), start=1):
        db.add(
            PurchaseOrderLine(
                po_id=po.id,
                line_no=index,
                description=line.description.strip(),
                hsn_sac=(line.hsn_sac or "").strip() or None,
                quantity=line.quantity,
                rate_paise=line.rate_paise,
                discount_paise=getattr(line, "discount_paise", 0) or 0,
                gst_rate_bp=line.gst_rate_bp,
                taxable_paise=computed["taxable_paise"],
                tax_paise=computed["tax_paise"],
                total_paise=computed["taxable_paise"] + computed["tax_paise"],
            )
        )
    db.flush()
    return result["total_paise"]


def get_purchase_order(db: Session, po_id: uuid.UUID) -> PurchaseOrder:
    row = db.get(PurchaseOrder, po_id)
    if row is None:
        raise not_found("Purchase order")
    return row


def create_purchase_order(
    db: Session,
    payload: PurchaseOrderCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> PurchaseOrder:
    quotation = get_quotation(db, payload.quotation_id)
    _refresh_expiry(db, quotation, actor=actor, request_id=request_id)
    if quotation.status == "expired":
        raise conflict(
            "QUOTE_EXPIRED",
            "A purchase order cannot be captured against an expired quotation.",
            allowed_actions=["amend_quotation"],
        )
    if quotation.status not in {"issued", "accepted"}:
        raise conflict(
            "QUOTE_NOT_ISSUED",
            "A purchase order requires an issued quotation.",
            allowed_actions=["view_quotation"],
        )
    po_number = payload.po_number.strip()
    _assert_po_number_available(db, centre_id=quotation.centre_id, po_number=po_number)
    pan = normalize_pan(payload.pan)
    gstin = normalize_gstin(payload.gstin)
    _validate_po_tax_ids(pan, gstin, quotation)
    _validate_document_attachment(db, payload.document_attachment_id, quotation.ticket_id)

    row = PurchaseOrder(
        quotation_id=quotation.id,
        po_number=po_number,
        po_date=payload.po_date,
        billing_address=(payload.billing_address or "").strip() or None,
        delivery_address=(payload.delivery_address or "").strip() or None,
        pan=pan,
        gstin=gstin,
        contact=(payload.contact or "").strip() or None,
        terms=(payload.terms or "").strip() or None,
        document_attachment_id=payload.document_attachment_id,
        status="draft",
        created_by=actor.id,
    )
    db.add(row)
    db.flush()
    row.value_paise = _replace_po_lines(db, row, payload.lines)
    audit.record(
        db,
        entity="purchase_order",
        entity_id=row.id,
        action="purchase_order.created",
        actor_user_id=actor.id,
        after={
            "quotation_id": str(quotation.id),
            "po_number": row.po_number,
            "value_paise": row.value_paise,
            "status": row.status,
        },
        request_id=request_id,
    )
    _record_event(
        db,
        "po.received",
        str(quotation.id),
        {
            "purchase_order_id": str(row.id),
            "ticket_id": str(quotation.ticket_id),
            "po_number": row.po_number,
            "received_by": str(actor.id),
            "occurred_at": _iso_z(_now()),
        },
    )
    db.commit()
    db.refresh(row)
    return row


def update_purchase_order(
    db: Session,
    po: PurchaseOrder,
    payload: PurchaseOrderUpdate,
    *,
    actor: User,
    request_id: str | None = None,
) -> PurchaseOrder:
    if po.status != "draft":
        raise conflict(
            "PO_NOT_DRAFT",
            "Only a Draft purchase order can be edited.",
            allowed_actions=["view_purchase_order"],
        )
    quotation = get_quotation(db, po.quotation_id)
    fields = payload.model_fields_set
    before = {"status": po.status, "value_paise": po.value_paise}
    if "po_number" in fields and payload.po_number is not None:
        po_number = payload.po_number.strip()
        _assert_po_number_available(
            db, centre_id=quotation.centre_id, po_number=po_number, exclude_po_id=po.id
        )
        po.po_number = po_number
    if "po_date" in fields:
        po.po_date = payload.po_date
    for field in ("billing_address", "delivery_address", "contact", "terms"):
        if field in fields:
            setattr(po, field, (getattr(payload, field) or "").strip() or None)
    if "pan" in fields:
        po.pan = normalize_pan(payload.pan)
    if "gstin" in fields:
        po.gstin = normalize_gstin(payload.gstin)
    _validate_po_tax_ids(po.pan, po.gstin, quotation)
    if "document_attachment_id" in fields:
        _validate_document_attachment(db, payload.document_attachment_id, quotation.ticket_id)
        po.document_attachment_id = payload.document_attachment_id
    if payload.lines is not None:
        po.value_paise = _replace_po_lines(db, po, payload.lines)
    audit.record(
        db,
        entity="purchase_order",
        entity_id=po.id,
        action="purchase_order.updated",
        actor_user_id=actor.id,
        before=before,
        after={"status": po.status, "value_paise": po.value_paise},
        request_id=request_id,
    )
    db.commit()
    db.refresh(po)
    return po


def approve_purchase_order(
    db: Session,
    po: PurchaseOrder,
    *,
    actor: User,
    settings,
    exception_reason: str | None = None,
    request_id: str | None = None,
) -> PurchaseOrder:
    if po.status != "draft":
        raise conflict(
            "PO_ALREADY_DECIDED",
            "This purchase order has already been decided.",
            allowed_actions=["view_purchase_order"],
        )
    if actor.id == po.created_by:
        raise forbidden("The purchase order creator cannot approve their own PO.")
    quotation = get_quotation(db, po.quotation_id)
    _refresh_expiry(db, quotation, actor=actor, request_id=request_id)
    if quotation.status == "expired":
        raise conflict(
            "QUOTE_EXPIRED",
            "The quotation has expired and its PO can no longer be approved.",
            allowed_actions=["amend_quotation"],
        )
    tolerance = int(getattr(settings, "commercial_po_tolerance_minor", 0) or 0)
    mismatch = abs(po.value_paise - quotation.total_paise)
    reason = (exception_reason or "").strip() or None
    if mismatch > tolerance and not reason:
        raise conflict(
            "PO_MISMATCH",
            "The purchase order total does not match the quotation total. "
            "Record an exception reason to approve it.",
            allowed_actions=["approve_with_exception"],
        )
    before = {"status": po.status, "value_paise": po.value_paise}
    po.exception_reason = reason
    metrics = {
        "total_paise_gte": po.value_paise,
        "discount_paise_gte": 0,
        "discount_bp_gte": 0,
        "value_paise_gte": po.value_paise,
    }
    _cancel_stale_pending_decisions(
        db,
        "purchase_order",
        po.id,
        actor_user_id=actor.id,
        reason="Cancelled: superseded by a new approval submission.",
        request_id=request_id,
    )
    rules = _matched_rules(db, "purchase_order", metrics)
    if rules:
        po.status = "pending_approval"
        db.flush()
        batch = _next_batch(db, "purchase_order", po.id)
        _create_pending_decisions(db, "purchase_order", po.id, rules, batch)
        audit.record(
            db, entity="purchase_order", entity_id=po.id, action="purchase_order.approval_requested",
            actor_user_id=actor.id, before=before,
            after={"status": "pending_approval", "batch": batch, "steps": len(rules), "value_paise": po.value_paise},
            request_id=request_id,
        )
        db.commit()
        db.refresh(po)
        return po
    po.status = "approved"
    po.approved_by = actor.id
    po.approved_at = _now()
    db.flush()
    audit.record(
        db,
        entity="purchase_order",
        entity_id=po.id,
        action="purchase_order.approved",
        actor_user_id=actor.id,
        before=before,
        after={
            "status": "approved",
            "value_paise": po.value_paise,
            "mismatch_paise": po.value_paise - quotation.total_paise,
            "exception_recorded": reason is not None,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(po)
    return po


# --- Parts releases --------------------------------------------------------


def serialize_parts_release(row: PartsRelease) -> dict[str, Any]:
    return {
        "id": row.id,
        "quotation_id": row.quotation_id,
        "purchase_order_id": row.purchase_order_id,
        "quotation_line_id": row.quotation_line_id,
        "ticket_id": row.ticket_id,
        "material_id": row.material_id,
        "quantity": float(row.quantity),
        "status": row.status,
        "exception_type": row.exception_type,
        "exception_reason": row.exception_reason,
        "blocked_reason": row.blocked_reason,
        "reversal_of_id": row.reversal_of_id,
        "reversal_reason": row.reversal_reason,
        "released_by": row.released_by,
        "released_at": row.released_at,
        "stock_posted_at": row.stock_posted_at,
    }


def list_parts_releases(
    db: Session, quotation_id: uuid.UUID
) -> list[PartsRelease]:
    """G12/MDA-119: releases linked to a quotation for the detail page."""

    return list(
        db.scalars(
            select(PartsRelease)
            .where(PartsRelease.quotation_id == quotation_id)
            .order_by(PartsRelease.released_at.desc(), PartsRelease.id.desc())
        ).all()
    )


def _effective_location_code(
    txn: InventoryTransaction, material: Material | None
) -> str:
    """R-04: FK first, material default FK second."""
    if txn.location is not None:
        return txn.location.code
    if material is not None and material.default_location is not None:
        return material.default_location.code
    return "Unassigned"


def _on_hand_for_release(
    db: Session, material: Material, stock_location: str
) -> Decimal:
    """Approved on-hand at a location via the inventory ledger sign rules.

    T15 keeps one stock-maths implementation in the inventory service (issued
    stock reduces, issue_reversed restores, prepaid consumption moves zero);
    verification and release availability share it.
    """
    return inventory_service.release_on_hand_at_location(
        db, material, stock_location
    )


def _released_net_qty(db: Session, quotation_line_id: uuid.UUID) -> Decimal:
    """Net quantity counted against a quotation line (T15 quote-cap rule).

    - active legacy release: full quantity (unchanged pre-T15 behaviour);
    - active stock-posted release: quantity minus approved unused (new) returns;
    - reversed stock-posted release: approved consumed quantity (consumed units
      remain supplied even though unconsumed stock was restored);
    - reversed legacy release: zero (existing full reversal behaviour).
    """
    rows = db.scalars(
        select(PartsRelease).where(
            PartsRelease.quotation_line_id == quotation_line_id
        )
    ).all()
    approved = [row for row in rows if row.status == "approved"]
    reversed_ids = {
        row.reversal_of_id
        for row in rows
        if row.status == "reversed" and row.reversal_of_id is not None
    }
    total = Decimal("0")
    for row in approved:
        if row.id in reversed_ids:
            if row.stock_posted_at is not None:
                totals = inventory_service.release_movement_totals(
                    db, release_id=row.id, approved_only=True
                )
                total += totals.consumed
            continue
        if row.stock_posted_at is None:
            total += row.quantity
        else:
            totals = inventory_service.release_movement_totals(
                db, release_id=row.id, approved_only=True
            )
            total += row.quantity - totals.returned_unused
    return total


def create_parts_releases(
    db: Session,
    payload: ReleaseCreate,
    *,
    actor: User,
    request_id: str | None = None,
) -> list[PartsRelease]:
    locked = db.scalar(
        select(Quotation).where(Quotation.id == payload.quotation_id).with_for_update()
    )
    quotation = locked or get_quotation(db, payload.quotation_id)
    _refresh_expiry(db, quotation, actor=actor, request_id=request_id)
    if quotation.status == "expired":
        raise conflict(
            "QUOTE_EXPIRED",
            "Parts cannot be released against an expired quotation.",
            allowed_actions=["amend_quotation"],
        )
    if quotation.status != "accepted":
        raise conflict(
            "QUOTE_NOT_ACCEPTED",
            "Parts release requires a customer-accepted quotation.",
            allowed_actions=["view_quotation"],
        )

    po: PurchaseOrder | None = None
    exception_reason = (payload.exception_reason or "").strip() or None
    if payload.purchase_order_id is not None:
        po = get_purchase_order(db, payload.purchase_order_id)
        if po.quotation_id != quotation.id:
            raise validation_error(
                "The purchase order does not belong to this quotation.",
                fields=[{"field": "purchase_order_id", "message": "Choose the PO captured against this quotation."}],
            )
        if po.status != "approved":
            raise conflict(
                "PO_NOT_APPROVED",
                "Release requires an approved purchase order.",
                allowed_actions=["view_purchase_order"],
            )
    elif not exception_reason:
        raise conflict(
            "PO_REQUIRED",
            "Release requires an approved purchase order, or a recorded warranty/AMC exception.",
            allowed_actions=["capture_purchase_order", "record_exception"],
        )

    lines_by_no = {line.line_no: line for line in quotation.lines}
    errors: list[dict[str, str]] = []
    planned: list[tuple[QuotationLine, Decimal, list[str] | None]] = []
    seen_line_nos: set[int] = set()
    for index, requested in enumerate(payload.lines):
        if requested.line_no in seen_line_nos:
            errors.append(
                {"field": f"lines[{index}].line_no", "message": "Duplicate line in this release."}
            )
            continue
        seen_line_nos.add(requested.line_no)
        qline = lines_by_no.get(requested.line_no)
        if qline is None:
            errors.append(
                {"field": f"lines[{index}].line_no", "message": "No such quotation line."}
            )
            continue
        if qline.kind != "part" or qline.material_id is None:
            errors.append(
                {"field": f"lines[{index}].line_no", "message": "Only part lines can be released."}
            )
            continue
        serials = (
            list(requested.part_serials)
            if requested.part_serials is not None
            else None
        )
        planned.append((qline, Decimal(str(requested.quantity)), serials))
    if errors:
        raise validation_error("Some release lines are invalid.", fields=errors)

    # Pass 1: cumulative quoted-quantity enforcement (net of reversals, unused
    # returns and retained consumption on reversed stock-posted releases).
    for qline, quantity, _ in planned:
        existing_qty = _released_net_qty(db, qline.id)
        if existing_qty + quantity > qline.quantity:
            raise conflict(
                "RELEASE_EXCEEDS_QUOTE",
                f"Line {qline.line_no} has only {qline.quantity - existing_qty} of {qline.quantity} left to release.",
                allowed_actions=["view_quotation"],
            )

    # T15: lock materials in sorted id order before the availability check and
    # issue posting (lock order quotation -> materials -> balances).
    material_ids = sorted({qline.material_id for qline, _, _ in planned})
    materials: dict[uuid.UUID, Material] = (
        {
            material.id: material
            for material in db.scalars(
                select(Material)
                .where(Material.id.in_(material_ids))
                .order_by(Material.id)
                .with_for_update()
            ).all()
        }
        if material_ids
        else {}
    )

    serial_errors: list[dict[str, str]] = []
    seen_serials: set[str] = set()
    for index, (qline, quantity, serials) in enumerate(planned):
        material = materials.get(qline.material_id)
        if material is None:
            continue
        if material.serialised:
            if (
                not serials
                or Decimal(str(quantity)) != Decimal(len(serials))
                or len(set(serials)) != len(serials)
            ):
                serial_errors.append(
                    {
                        "field": f"lines[{index}].part_serials",
                        "message": (
                            "List one distinct serial per unit for this "
                            "serialised part."
                        ),
                    }
                )
                continue
            for serial in serials:
                if serial in seen_serials:
                    serial_errors.append(
                        {
                            "field": f"lines[{index}].part_serials",
                            "message": "A serial cannot be released twice.",
                        }
                    )
                    break
                seen_serials.add(serial)
        elif serials:
            serial_errors.append(
                {
                    "field": f"lines[{index}].part_serials",
                    "message": (
                        "Remove serial numbers for non-serialised materials."
                    ),
                }
            )
    if serial_errors:
        raise validation_error("Some release lines are invalid.", fields=serial_errors)

    # Pass 2: availability. Insufficient lines are persisted as blocked
    # records (Slice C) and the whole request is refused atomically. T15 v1
    # issues new-condition stock, so both total on-hand and the new-condition
    # bucket must cover the quantity; serialised lines also need their serials.
    blocked_details: list[
        tuple[QuotationLine, Decimal, Material | None, str, Decimal, bool]
    ] = []
    for qline, quantity, serials in planned:
        material = materials.get(qline.material_id)
        if material is None:
            location = "Unassigned"
            available = Decimal("0")
            serial_missing = False
        else:
            location, on_hand, new_on_hand = (
                inventory_service.release_stock_position(db, material)
            )
            available = min(on_hand, new_on_hand)
            serial_missing = bool(
                material.serialised
                and serials
                and not inventory_service.release_serials_available(
                    db, material, serials
                )
            )
        if available < quantity or serial_missing:
            blocked_details.append(
                (qline, quantity, material, location, available, serial_missing)
            )
    if blocked_details:
        for qline, quantity, material, location, available, serial_missing in blocked_details:
            if serial_missing:
                reason = (
                    f"Insufficient stock at {location} for material "
                    f"{material.code if material else ''}: requested serial(s) "
                    "not available on hand."
                )
            else:
                reason = (
                    f"Insufficient stock at {location} for material "
                    f"{material.code if material else ''}: requested {quantity}, "
                    f"on hand {available}."
                )
            db.add(
                PartsRelease(
                    quotation_id=quotation.id,
                    purchase_order_id=po.id if po else None,
                    quotation_line_id=qline.id,
                    ticket_id=quotation.ticket_id,
                    material_id=qline.material_id,
                    quantity=quantity,
                    status="blocked",
                    exception_type=payload.exception_type if po is None else None,
                    exception_reason=exception_reason if po is None else None,
                    blocked_reason=reason[:300],
                    released_by=actor.id,
                )
            )
        db.commit()
        first = blocked_details[0]
        raise conflict(
            "RELEASE_BLOCKED",
            (
                f"Insufficient stock at {first[3]} for material "
                f"{first[2].code if first[2] else ''}: requested {first[1]}, "
                f"on hand {first[4]}."
            ),
            allowed_actions=["view_inventory"],
        )

    created: list[tuple[PartsRelease, list[str] | None]] = []
    for qline, quantity, serials in planned:
        row = PartsRelease(
            quotation_id=quotation.id,
            purchase_order_id=po.id if po else None,
            quotation_line_id=qline.id,
            ticket_id=quotation.ticket_id,
            material_id=qline.material_id,
            quantity=quantity,
            status="approved",
            exception_type=payload.exception_type if po is None else None,
            exception_reason=exception_reason if po is None else None,
            released_by=actor.id,
        )
        db.add(row)
        created.append((row, serials))
    db.flush()
    issued_ids: list[str] = []
    for row, serials in created:
        material = materials.get(row.material_id)
        assert material is not None
        issue_rows = inventory_service.create_release_issue(
            db,
            release=row,
            material=material,
            actor=actor,
            part_serials=serials,
            request_id=request_id,
        )
        issued_ids.extend(str(issue.id) for issue in issue_rows)
    for row, _ in created:
        data: dict[str, Any] = {
            "release_id": str(row.id),
            "ticket_id": str(row.ticket_id),
            "released_by": str(actor.id),
            "occurred_at": _iso_z(_now()),
        }
        if row.purchase_order_id is not None:
            data["purchase_order_id"] = str(row.purchase_order_id)
        _record_event(db, "parts.released", str(quotation.id), data)
    db.add(
        TicketEvent(
            ticket_id=quotation.ticket_id,
            event_type="ticket.parts_released",
            to_status=None,
            actor_user_id=actor.id,
            payload={
                "quotation_id": str(quotation.id),
                "purchase_order_id": str(po.id) if po else None,
                "release_ids": [str(r.id) for r, _ in created],
                "exception_recorded": po is None,
            },
        )
    )
    audit.record(
        db,
        entity="quotation",
        entity_id=quotation.id,
        action="commercial.parts_released",
        actor_user_id=actor.id,
        after={
            "purchase_order_id": str(po.id) if po else None,
            "release_ids": [str(r.id) for r, _ in created],
            "issue_transaction_ids": issued_ids,
            "exception_recorded": po is None,
        },
        request_id=request_id,
    )
    db.commit()
    rows = []
    for row, _ in created:
        db.refresh(row)
        rows.append(row)
    return rows


def reverse_parts_release(
    db: Session,
    release_id: uuid.UUID,
    *,
    actor: User,
    reason: str | None = None,
    request_id: str | None = None,
) -> PartsRelease:
    """Compensating reversal of an approved release (Slice C + T15).

    The original row is never mutated or deleted; a new ``reversed`` row
    points at it via ``reversal_of_id``. T15: reversing a stock-posted release
    restores unconsumed, unreturned issued stock once at the original issue
    location/condition. Proposed linked movements block reversal so a later
    approval cannot land on a reversed release; approved consumption and
    returns stay on the ledger. Legacy releases (``stock_posted_at IS NULL``)
    restore no stock and keep their pre-T15 behaviour.
    """
    original = db.scalar(
        select(PartsRelease).where(PartsRelease.id == release_id).with_for_update()
    )
    if original is None:
        raise not_found("Parts release")
    if original.status != "approved":
        raise conflict(
            "RELEASE_NOT_REVERSIBLE",
            "Only an approved release can be reversed.",
            allowed_actions=["view_quotation"],
        )
    existing_reversal = db.scalar(
        select(PartsRelease.id).where(
            PartsRelease.reversal_of_id == original.id,
            PartsRelease.status == "reversed",
        )
    )
    if existing_reversal is not None:
        raise conflict(
            "RELEASE_ALREADY_REVERSED",
            "This release has already been reversed.",
            allowed_actions=["view_quotation"],
        )
    stock_restored = Decimal("0")
    material: Material | None = None
    issue_rows: list[InventoryTransaction] = []
    if original.stock_posted_at is not None:
        material = db.scalar(
            select(Material)
            .where(Material.id == original.material_id)
            .with_for_update()
        )
        if material is None:
            raise not_found("Material")
        if inventory_service.release_has_pending_movements(
            db, release_id=original.id
        ):
            raise conflict(
                "RELEASE_HAS_PENDING_MOVEMENTS",
                (
                    "Decide or withdraw pending material movements linked to "
                    "this release before reversing it."
                ),
                allowed_actions=["view_ticket", "view_inventory"],
            )
        totals = inventory_service.release_movement_totals(
            db, release_id=original.id, approved_only=True
        )
        stock_restored = (
            Decimal(str(original.quantity))
            - totals.consumed
            - totals.returned_unused
        )
        if stock_restored < Decimal("0"):
            stock_restored = Decimal("0")
        issue_rows = inventory_service.release_issue_rows(
            db, release_id=original.id
        )
    row = PartsRelease(
        quotation_id=original.quotation_id,
        purchase_order_id=original.purchase_order_id,
        quotation_line_id=original.quotation_line_id,
        ticket_id=original.ticket_id,
        material_id=original.material_id,
        quantity=original.quantity,
        status="reversed",
        exception_type=original.exception_type,
        exception_reason=original.exception_reason,
        reversal_of_id=original.id,
        reversal_reason=(reason or "").strip() or None,
        released_by=actor.id,
    )
    db.add(row)
    db.flush()
    reversal_transaction_ids: list[str] = []
    if (
        original.stock_posted_at is not None
        and material is not None
        and stock_restored > Decimal("0")
    ):
        restored_rows = inventory_service.restore_release_stock(
            db,
            release=original,
            quantity=stock_restored,
            issued_rows=issue_rows,
            material=material,
            actor=actor,
            ticket_id=original.ticket_id,
            request_id=request_id,
        )
        reversal_transaction_ids = [str(txn.id) for txn in restored_rows]
    db.add(
        TicketEvent(
            ticket_id=original.ticket_id,
            event_type="ticket.release_reversed",
            to_status=None,
            actor_user_id=actor.id,
            payload={"release_id": str(original.id), "reversal_id": str(row.id)},
        )
    )
    audit.record(
        db, entity="parts_release", entity_id=row.id, action="commercial.release_reversed",
        actor_user_id=actor.id,
        after={
            "reversal_of_id": str(original.id),
            "quotation_id": str(original.quotation_id),
            "quantity": float(original.quantity),
            "stock_restored_quantity": float(stock_restored),
            "reversal_transaction_ids": reversal_transaction_ids,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(row)
    return row


# --- MOD-04 Slice B: quotation PDF, delivery log, register -----------------


def _build_pdf_data(db: Session, quotation: Quotation, settings) -> dict[str, Any]:
    centre = db.get(Centre, quotation.centre_id)
    ticket = db.get(Ticket, quotation.ticket_id)
    engineer = db.get(User, quotation.engineer_id)
    address_lines: list[str] = []
    if centre is not None and centre.address is not None:
        address = centre.address
        for part in (address.line1, address.line2, address.locality):
            if part:
                address_lines.append(part)
        tail = " ".join(
            p for p in (address.district, address.state, address.pin) if p
        )
        if tail:
            address_lines.append(tail)
    seller_code = _seller_state_code(db, settings)
    profile = get_company_tax_profile(db)
    seller_legal_name = (
        (profile.legal_name if profile is not None else None)
        or getattr(settings, "company_legal_name", "")
        or "Anita Medical Systems"
    )
    seller_gstin = (
        (profile.gstin if profile is not None else None)
        or getattr(settings, "company_gstin", None)
    )
    seller_address = (
        (profile.address if profile is not None else None)
        or getattr(settings, "company_address", "")
        or None
    )
    pos_name = state_name_for_code(quotation.place_of_supply_state_code)
    return {
        "seller": {
            "legal_name": seller_legal_name,
            "gstin": seller_gstin,
            "address": seller_address,
            "state_code": seller_code,
        },
        "buyer": {
            "centre_name": centre.centre_name if centre else None,
            "address_lines": address_lines,
            "gstin": quotation.customer_gstin or (centre.gstin if centre else None),
        },
        "quotation": {
            "number": quotation.number,
            "issued_at": quotation.issued_at.date().isoformat() if quotation.issued_at else None,
            "valid_until": quotation.valid_until.isoformat() if quotation.valid_until else None,
            "ticket_code": ticket.code if ticket else None,
            "crm_id": quotation.crm_id,
            "engineer_name": engineer.name if engineer else None,
            "place_of_supply": (
                f"{quotation.place_of_supply_state_code} - {pos_name}"
                if quotation.place_of_supply_state_code and pos_name
                else quotation.place_of_supply_state_code
            ),
            "terms": quotation.terms,
        },
        "lines": [serialize_quotation_line(line) for line in quotation.lines],
        "totals": {
            "subtotal_paise": quotation.subtotal_paise,
            "discount_paise": quotation.discount_paise,
            "taxable_paise": quotation.taxable_paise,
            "cgst_paise": quotation.cgst_paise,
            "sgst_paise": quotation.sgst_paise,
            "igst_paise": quotation.igst_paise,
            "tax_paise": quotation.tax_paise,
            "total_paise": quotation.total_paise,
            # T14/D6: contingency sits outside the GST base; the payable
            # grand total is total + contingency.
            "contingency_paise": quotation.contingency_paise,
            "grand_total_paise": (
                quotation.total_paise + quotation.contingency_paise
            ),
            "amount_words": amount_in_words_paise(
                quotation.total_paise + quotation.contingency_paise
            ),
        },
    }


def _generate_pdf_strict(
    db: Session,
    quotation: Quotation,
    *,
    settings,
    actor: User,
    request_id: str | None = None,
    force: bool = False,
) -> Quotation:
    _refresh_expiry(db, quotation, actor=actor, request_id=request_id)
    if quotation.status == "expired":
        raise conflict(
            "QUOTE_EXPIRED",
            "An expired quotation has no current PDF.",
            allowed_actions=["amend_quotation"],
        )
    if quotation.status not in {"issued", "accepted"}:
        raise conflict(
            "QUOTE_NOT_ISSUED",
            "A PDF can only be generated for an issued quotation.",
            allowed_actions=["issue_quotation"],
        )
    if quotation.pdf_status == "ready" and not force:
        return quotation
    try:
        content = render_quotation_pdf(_build_pdf_data(db, quotation, settings))
        sha256 = hashlib.sha256(content).hexdigest()
        storage = build_storage(settings)
        storage_key = storage.save(content, sha256, ".pdf")
    except Exception as exc:  # degradation: quote stays issued, PDF pending
        quotation.pdf_status = "pending"
        quotation.pdf_error_code = type(exc).__name__[:80]
        db.flush()
        audit.record(
            db,
            entity="quotation",
            entity_id=quotation.id,
            action="quotation.pdf_failed",
            actor_user_id=actor.id,
            after={"pdf_status": "pending", "pdf_error_code": quotation.pdf_error_code},
            request_id=request_id,
        )
        db.commit()
        db.refresh(quotation)
        raise AppError(
            502,
            "PDF_FAILED",
            "Quotation PDF generation failed; it can be regenerated.",
            title="PDF generation failed",
            allowed_actions=["regenerate_pdf"],
        ) from None
    quotation.pdf_status = "ready"
    quotation.pdf_storage_key = storage_key
    quotation.pdf_sha256 = sha256
    quotation.pdf_template_version = TEMPLATE_VERSION
    quotation.pdf_error_code = None
    quotation.pdf_generated_at = _now()
    db.flush()
    audit.record(
        db,
        entity="quotation",
        entity_id=quotation.id,
        action="quotation.pdf_generated",
        actor_user_id=actor.id,
        after={
            "pdf_status": "ready",
            "pdf_sha256": sha256,
            "pdf_template_version": TEMPLATE_VERSION,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(quotation)
    return quotation


def generate_quotation_pdf(db, quotation, *, settings, actor, request_id=None, force=False):
    return _generate_pdf_strict(
        db, quotation, settings=settings, actor=actor, request_id=request_id, force=force
    )


def try_generate_quotation_pdf(db, quotation, *, settings, actor, request_id=None) -> Quotation:
    """Best-effort generation at issue time: failure leaves pdf_status=
    pending (TRD-19 degradation) and never fails the issue itself."""
    try:
        return _generate_pdf_strict(
            db, quotation, settings=settings, actor=actor, request_id=request_id
        )
    except Exception:
        db.rollback()
        db.refresh(quotation)
        return quotation


def pdf_download(db: Session, quotation: Quotation, settings) -> tuple[str, Any]:
    """Return ("redirect", signed_url) or ("stream", bytes, filename)."""
    _refresh_expiry(db, quotation)
    if quotation.pdf_status != "ready" or not quotation.pdf_storage_key:
        raise conflict(
            "PDF_NOT_READY",
            "The quotation PDF is not ready yet. Generate it first.",
            allowed_actions=["generate_pdf"],
        )
    storage = build_storage(settings)
    expires = int(getattr(settings, "s3_presign_expires_seconds", 300) or 300)
    try:
        url = storage.signed_url(quotation.pdf_storage_key, expires_in=expires)
        return ("redirect", url)
    except Exception:
        pass
    try:
        content = storage.read(quotation.pdf_storage_key)
    except Exception:
        raise AppError(
            502,
            "PDF_FAILED",
            "The stored quotation PDF could not be read.",
            title="PDF download failed",
            allowed_actions=["regenerate_pdf"],
        ) from None
    filename = f"{quotation.number or quotation.id}.pdf"
    return ("stream", content, filename)


def serialize_delivery_event(row: CommercialDeliveryEvent) -> dict[str, Any]:
    return {
        "id": row.id,
        "quotation_id": row.quotation_id,
        "channel": row.channel,
        "recipient_masked": row.recipient_masked,
        "sender_user_id": row.sender_user_id,
        "provider": row.provider,
        "provider_message_id": row.provider_message_id,
        "status": row.status,
        "attempts": row.attempts,
        "expires_at": row.expires_at,
        "created_at": row.created_at,
    }


def send_quotation(
    db: Session,
    quotation: Quotation,
    *,
    channel: str,
    actor: User,
    settings,
    request_id: str | None = None,
) -> tuple[CommercialDeliveryEvent, str, datetime | None]:
    _refresh_expiry(db, quotation, actor=actor, request_id=request_id)
    if quotation.status == "expired":
        raise conflict(
            "QUOTE_EXPIRED",
            "An expired quotation cannot be sent.",
            allowed_actions=["amend_quotation"],
        )
    if quotation.status not in {"issued", "accepted"}:
        raise conflict(
            "QUOTE_NOT_ISSUED",
            "Only an issued quotation can be sent.",
            allowed_actions=["issue_quotation"],
        )
    if quotation.pdf_status != "ready" or not quotation.pdf_storage_key:
        raise conflict(
            "PDF_NOT_READY",
            "Generate the quotation PDF before sending it.",
            allowed_actions=["generate_pdf"],
        )
    if channel == "email":
        raise conflict(
            "DELIVERY_PROVIDER_PENDING",
            "Email delivery is not configured yet (PD-11). Send a signed link instead.",
            allowed_actions=["send_link"],
        )
    expires_seconds = int(getattr(settings, "s3_presign_expires_seconds", 300) or 300)
    expires_at = _now() + timedelta(seconds=expires_seconds)
    storage = build_storage(settings)
    try:
        download_url = storage.signed_url(
            quotation.pdf_storage_key, expires_in=expires_seconds
        )
    except Exception:
        download_url = f"/v1/quotations/{quotation.id}/pdf"
    event = CommercialDeliveryEvent(
        quotation_id=quotation.id,
        channel="link",
        recipient_masked=None,
        sender_user_id=actor.id,
        provider="signed_link",
        provider_message_id=f"link-{uuid.uuid4().hex[:16]}",
        status="sent",
        attempts=1,
        expires_at=expires_at,
    )
    db.add(event)
    db.flush()
    audit.record(
        db,
        entity="quotation",
        entity_id=quotation.id,
        action="quotation.sent",
        actor_user_id=actor.id,
        after={"channel": "link", "delivery_event_id": str(event.id), "expires_at": expires_at.isoformat()},
        request_id=request_id,
    )
    db.commit()
    db.refresh(event)
    return event, download_url, expires_at


def list_deliveries(db: Session, quotation_id: uuid.UUID) -> list[CommercialDeliveryEvent]:
    return list(
        db.scalars(
            select(CommercialDeliveryEvent)
            .where(CommercialDeliveryEvent.quotation_id == quotation_id)
            .order_by(CommercialDeliveryEvent.created_at.desc(), CommercialDeliveryEvent.id.desc())
        ).all()
    )


def _commercial_register_stmt(
    *,
    actor: User | None,
    is_approver: bool,
    is_admin: bool,
    team_user_ids: set[uuid.UUID] | None,
    ticket_id: uuid.UUID | None = None,
    centre_id: uuid.UUID | None = None,
    engineer_id: uuid.UUID | None = None,
    crm_id: str | None = None,
    q: str | None = None,
    status: str | None = None,
    po_status: str | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    min_value: int | None = None,
    max_value: int | None = None,
):
    """Shared role/filter scope for the register list and KPI summary."""

    from sqlalchemy import or_

    stmt = select(Quotation, Ticket).join(Ticket, Ticket.id == Quotation.ticket_id)
    if actor is not None and not is_admin:
        conditions = [Ticket.visitor_user_id == actor.id]
        if is_approver:
            conditions.append(Ticket.manager_user_id == actor.id)
            if team_user_ids:
                conditions.append(Ticket.visitor_user_id.in_(team_user_ids))
        stmt = stmt.where(or_(*conditions))
    if ticket_id is not None:
        stmt = stmt.where(Quotation.ticket_id == ticket_id)
    if centre_id is not None:
        stmt = stmt.where(Quotation.centre_id == centre_id)
    if engineer_id is not None:
        stmt = stmt.where(Quotation.engineer_id == engineer_id)
    if crm_id:
        stmt = stmt.where(Quotation.crm_id == crm_id)
    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Quotation.number.ilike(term),
                Quotation.crm_id.ilike(term),
                Ticket.code.ilike(term),
                select(Centre.id)
                .where(
                    Centre.id == Quotation.centre_id,
                    or_(
                        Centre.centre_name.ilike(term),
                        Centre.centre_code.ilike(term),
                    ),
                )
                .exists(),
                select(PurchaseOrder.id)
                .where(
                    PurchaseOrder.quotation_id == Quotation.id,
                    PurchaseOrder.po_number.ilike(term),
                )
                .exists(),
            )
        )
    if status:
        stmt = stmt.where(Quotation.status == status)
    if po_status:
        if po_status == "none":
            stmt = stmt.where(
                ~select(PurchaseOrder.id)
                .where(PurchaseOrder.quotation_id == Quotation.id)
                .exists()
            )
        else:
            latest_po_id = (
                select(PurchaseOrder.id)
                .where(PurchaseOrder.quotation_id == Quotation.id)
                .order_by(
                    PurchaseOrder.created_at.desc(),
                    PurchaseOrder.id.desc(),
                )
                .limit(1)
                .correlate(Quotation)
                .scalar_subquery()
            )
            stmt = stmt.where(
                select(PurchaseOrder.id)
                .where(
                    PurchaseOrder.id == latest_po_id,
                    PurchaseOrder.status == po_status,
                )
                .exists()
            )
    if from_date is not None:
        start = datetime(from_date.year, from_date.month, from_date.day, tzinfo=timezone.utc)
        stmt = stmt.where(Quotation.created_at >= start)
    if to_date is not None:
        end = datetime(to_date.year, to_date.month, to_date.day, tzinfo=timezone.utc) + timedelta(days=1)
        stmt = stmt.where(Quotation.created_at < end)
    if min_value is not None:
        stmt = stmt.where(Quotation.total_paise >= min_value)
    if max_value is not None:
        stmt = stmt.where(Quotation.total_paise <= max_value)
    return stmt


def _latest_purchase_orders(
    db: Session, quote_ids: list[uuid.UUID]
) -> dict[uuid.UUID, PurchaseOrder]:
    latest: dict[uuid.UUID, PurchaseOrder] = {}
    if not quote_ids:
        return latest
    pos = db.scalars(
        select(PurchaseOrder)
        .where(PurchaseOrder.quotation_id.in_(quote_ids))
        .order_by(PurchaseOrder.created_at.desc(), PurchaseOrder.id.desc())
    ).all()
    for po in pos:
        latest.setdefault(po.quotation_id, po)
    return latest


def summarize_commercial_register(
    db: Session,
    *,
    actor: User | None,
    roles: set[str] | None = None,
    is_approver: bool,
    is_admin: bool,
    team_user_ids: set[uuid.UUID] | None,
    ticket_id: uuid.UUID | None = None,
    centre_id: uuid.UUID | None = None,
    engineer_id: uuid.UUID | None = None,
    crm_id: str | None = None,
    q: str | None = None,
    status: str | None = None,
    po_status: str | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    min_value: int | None = None,
    max_value: int | None = None,
) -> dict[str, Any]:
    """G12/MDA-121: register KPI/ageing summary over the same filter scope."""

    stmt = _commercial_register_stmt(
        actor=actor,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_user_ids,
        ticket_id=ticket_id,
        centre_id=centre_id,
        engineer_id=engineer_id,
        crm_id=crm_id,
        q=q,
        status=status,
        po_status=po_status,
        from_date=from_date,
        to_date=to_date,
        min_value=min_value,
        max_value=max_value,
    )
    rows = db.execute(stmt).all()
    quote_ids = [row[0].id for row in rows]
    latest_po = _latest_purchase_orders(db, quote_ids)
    today = _now().date()
    expiry_limit = today + timedelta(days=7)
    accepted_count = 0
    accepted_value_paise = 0
    po_approved_count = 0
    po_approved_value_paise = 0
    accepted_with_po_count = 0
    mismatch_count = 0
    mismatch_total_paise = 0
    expiring_7d_count = 0
    for quotation_row, _ticket_row in rows:
        quote_status = quotation_row.status
        if quote_status == "accepted":
            accepted_count += 1
            accepted_value_paise += quotation_row.total_paise
        po = latest_po.get(quotation_row.id)
        if po is not None and po.status == "approved":
            po_approved_count += 1
            po_approved_value_paise += po.value_paise
            if quote_status == "accepted":
                accepted_with_po_count += 1
        if po is not None:
            mismatch = po.value_paise - quotation_row.total_paise
            if mismatch != 0:
                mismatch_count += 1
                mismatch_total_paise += abs(mismatch)
        if (
            quote_status in {"issued", "accepted"}
            and quotation_row.valid_until is not None
            and today <= quotation_row.valid_until <= expiry_limit
        ):
            expiring_7d_count += 1
    converted_bp = (
        round(accepted_with_po_count * 10000 / accepted_count)
        if accepted_count
        else None
    )
    payload: dict[str, Any] = {
        "quotation_count": len(rows),
        "accepted_count": accepted_count,
        "accepted_value_paise": accepted_value_paise,
        "po_approved_count": po_approved_count,
        "po_approved_value_paise": po_approved_value_paise,
        "accepted_with_po_count": accepted_with_po_count,
        "converted_bp": converted_bp,
        "mismatch_count": mismatch_count,
        "mismatch_total_paise": mismatch_total_paise,
        "expiring_7d_count": expiring_7d_count,
        "as_of_date": today,
    }
    # CQW/Q04 (D-CQW-03): aggregates span mixed statuses, so a caller who may
    # not read money gets every value nulled while counts and the conversion
    # rate stay (they are not money).
    if roles is not None and not (roles & QUOTATION_MONEY_READ_ROLES):
        for key in SUMMARY_MONEY_KEYS:
            payload[key] = None
    return payload


def list_commercial_register(
    db: Session,
    *,
    actor: User | None,
    roles: set[str] | None = None,
    is_approver: bool,
    is_admin: bool,
    team_user_ids: set[uuid.UUID] | None,
    ticket_id: uuid.UUID | None = None,
    centre_id: uuid.UUID | None = None,
    engineer_id: uuid.UUID | None = None,
    crm_id: str | None = None,
    q: str | None = None,
    status: str | None = None,
    po_status: str | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    min_value: int | None = None,
    max_value: int | None = None,
    limit: int = 100,
    cursor: str | None = None,
) -> tuple[list[dict[str, Any]], str | None]:
    from sqlalchemy import and_, or_

    stmt = _commercial_register_stmt(
        actor=actor,
        is_approver=is_approver,
        is_admin=is_admin,
        team_user_ids=team_user_ids,
        ticket_id=ticket_id,
        centre_id=centre_id,
        engineer_id=engineer_id,
        crm_id=crm_id,
        q=q,
        status=status,
        po_status=po_status,
        from_date=from_date,
        to_date=to_date,
        min_value=min_value,
        max_value=max_value,
    ).order_by(Quotation.created_at.desc(), Quotation.id.desc())
    if cursor:
        created_at, row_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                Quotation.created_at < created_at,
                and_(Quotation.created_at == created_at, Quotation.id < row_id),
            )
        )
    rows = db.execute(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]

    quote_ids = [row[0].id for row in page]
    latest_po: dict[uuid.UUID, PurchaseOrder] = {}
    if quote_ids:
        pos = db.scalars(
            select(PurchaseOrder)
            .where(PurchaseOrder.quotation_id.in_(quote_ids))
            .order_by(PurchaseOrder.created_at.desc(), PurchaseOrder.id.desc())
        ).all()
        for po in pos:
            latest_po.setdefault(po.quotation_id, po)
    centre_ids = {row[0].centre_id for row in page}
    centres = {
        c.id: c
        for c in db.scalars(select(Centre).where(Centre.id.in_(centre_ids))).all()
    } if centre_ids else {}
    parent_ids = {
        row[0].parent_quotation_id
        for row in page
        if row[0].parent_quotation_id is not None
    }
    parents = {
        q.id: q
        for q in db.scalars(
            select(Quotation).where(Quotation.id.in_(parent_ids))
        ).all()
    } if parent_ids else {}
    superseding: dict[uuid.UUID, Quotation] = {}
    if quote_ids:
        for child in db.scalars(
            select(Quotation)
            .where(Quotation.parent_quotation_id.in_(quote_ids))
            .order_by(Quotation.created_at.desc(), Quotation.id.desc())
        ).all():
            if child.parent_quotation_id is not None:
                superseding.setdefault(child.parent_quotation_id, child)

    items: list[dict[str, Any]] = []
    for quotation_row, ticket_row in page:
        po = latest_po.get(quotation_row.id)
        centre = centres.get(quotation_row.centre_id)
        parent = (
            parents.get(quotation_row.parent_quotation_id)
            if quotation_row.parent_quotation_id is not None
            else None
        )
        superseded_by = superseding.get(quotation_row.id)
        item: dict[str, Any] = {
            "id": quotation_row.id,
            "number": quotation_row.number,
            "ticket_id": quotation_row.ticket_id,
            "ticket_code": ticket_row.code if ticket_row else None,
            "centre_id": quotation_row.centre_id,
            "centre_name": centre.centre_name if centre else None,
            "crm_id": quotation_row.crm_id,
            "engineer_id": quotation_row.engineer_id,
            "status": quotation_row.status,
            "total_paise": quotation_row.total_paise,
            "tax_paise": quotation_row.tax_paise,
            "contingency_paise": quotation_row.contingency_paise,
            "pdf_status": quotation_row.pdf_status,
            "version": quotation_row.version,
            "parent_quotation_id": quotation_row.parent_quotation_id,
            "parent_number": parent.number if parent is not None else None,
            "parent_version": parent.version if parent is not None else None,
            "superseded_by_quotation_id": (
                superseded_by.id if superseded_by is not None else None
            ),
            "superseded_by_version": (
                superseded_by.version if superseded_by is not None else None
            ),
            "is_superseded": superseded_by is not None,
            "issued_at": quotation_row.issued_at,
            "valid_until": quotation_row.valid_until,
            "created_at": quotation_row.created_at,
            "purchase_order_id": po.id if po else None,
            "po_number": po.po_number if po else None,
            "po_status": po.status if po else None,
            "po_value_paise": po.value_paise if po else None,
            "mismatch_paise": (po.value_paise - quotation_row.total_paise) if po else None,
        }
        # CQW/Q04 (D-CQW-03): masking is decided per row from its own status,
        # so a mixed register shows real money for readymade rows only.
        if _money_masked(quotation_row.status, roles):
            for key in REGISTER_MONEY_KEYS:
                item[key] = None
        items.append(item)
    next_cursor = encode_cursor(page[-1][0].created_at, page[-1][0].id) if has_more and page else None
    return items, next_cursor


# --- MOD-07 Phase 0: finance handoff export + outbox report ---
# Read-only COM facts for manual finance entry/reconciliation (docs/sdlc/28).
# No invoice/payment fields are created anywhere (ADR-014); rows carry the
# stable Anita ids that Phase 1 ERP-CONN mapping will use as keys.

FINANCE_EXPORT_QUOTATION_STATUSES = ("issued", "accepted")
FINANCE_EXPORT_ROW_LIMIT = 10_000

FINANCE_EXPORT_CSV_COLUMNS = [
    "record_type",
    "anita_id",
    "number",
    "ticket_id",
    "ticket_code",
    "centre_id",
    "centre_name",
    "customer_gstin",
    "centre_gstin",
    "place_of_supply_state_code",
    "status",
    "currency",
    "taxable_paise",
    "cgst_paise",
    "sgst_paise",
    "igst_paise",
    "tax_paise",
    "total_paise",
    "value_paise",
    "po_number",
    "purchase_order_id",
    "quotation_id",
    "quotation_number",
    "material_id",
    "material_code",
    "quantity",
    "exception_type",
    "event_at",
]


def _finance_window(
    from_date: date | None, to_date: date | None
) -> tuple[datetime | None, datetime | None]:
    """Inclusive date window as [start, end) UTC bounds (either may be open)."""
    start = (
        datetime(from_date.year, from_date.month, from_date.day, tzinfo=timezone.utc)
        if from_date is not None
        else None
    )
    end = (
        datetime(to_date.year, to_date.month, to_date.day, tzinfo=timezone.utc)
        + timedelta(days=1)
        if to_date is not None
        else None
    )
    return start, end


def _bounded_export_rows(rows: list, label: str) -> list:
    if len(rows) > FINANCE_EXPORT_ROW_LIMIT:
        raise validation_error(
            f"The finance export exceeds {FINANCE_EXPORT_ROW_LIMIT} {label} rows.",
            fields=[
                {
                    "field": "to",
                    "message": "Narrow the date range and export again.",
                }
            ],
            allowed_actions=["narrow_export_window"],
        )
    return rows


def build_finance_export(
    db: Session,
    *,
    from_date: date | None = None,
    to_date: date | None = None,
) -> dict[str, Any]:
    """Finance-ready facts in the window: issued/accepted quotations,
    approved POs and non-blocked parts releases (approved + reversal rows;
    reversals net off via ``reversal_of_id``). Amounts stay in paise, the
    COM convention; finance converts at entry."""
    start, end = _finance_window(from_date, to_date)

    quotation_stmt = (
        select(Quotation, Ticket, Centre)
        .join(Ticket, Ticket.id == Quotation.ticket_id)
        .join(Centre, Centre.id == Quotation.centre_id)
        .where(Quotation.status.in_(FINANCE_EXPORT_QUOTATION_STATUSES))
        .order_by(Quotation.issued_at, Quotation.id)
        .limit(FINANCE_EXPORT_ROW_LIMIT + 1)
    )
    if start is not None:
        quotation_stmt = quotation_stmt.where(Quotation.issued_at >= start)
    if end is not None:
        quotation_stmt = quotation_stmt.where(Quotation.issued_at < end)
    quotations = [
        {
            "quotation_id": row.Quotation.id,
            "number": row.Quotation.number,
            "ticket_id": row.Quotation.ticket_id,
            "ticket_code": row.Ticket.code if row.Ticket else None,
            "centre_id": row.Quotation.centre_id,
            "centre_name": row.Centre.centre_name if row.Centre else None,
            "customer_gstin": row.Quotation.customer_gstin,
            "centre_gstin": row.Centre.gstin if row.Centre else None,
            "place_of_supply_state_code": row.Quotation.place_of_supply_state_code,
            "status": row.Quotation.status,
            "currency": row.Quotation.currency,
            "version": row.Quotation.version,
            "subtotal_paise": row.Quotation.subtotal_paise,
            "discount_paise": row.Quotation.discount_paise,
            "taxable_paise": row.Quotation.taxable_paise,
            "cgst_paise": row.Quotation.cgst_paise,
            "sgst_paise": row.Quotation.sgst_paise,
            "igst_paise": row.Quotation.igst_paise,
            "tax_paise": row.Quotation.tax_paise,
            "total_paise": row.Quotation.total_paise,
            "issued_at": row.Quotation.issued_at,
            "created_at": row.Quotation.created_at,
        }
        for row in db.execute(quotation_stmt).all()
    ]
    _bounded_export_rows(quotations, "quotation")

    po_stmt = (
        select(PurchaseOrder, Quotation, Centre)
        .join(Quotation, Quotation.id == PurchaseOrder.quotation_id)
        .join(Centre, Centre.id == Quotation.centre_id)
        .where(PurchaseOrder.status == "approved")
        .order_by(PurchaseOrder.approved_at, PurchaseOrder.id)
        .limit(FINANCE_EXPORT_ROW_LIMIT + 1)
    )
    if start is not None:
        po_stmt = po_stmt.where(PurchaseOrder.approved_at >= start)
    if end is not None:
        po_stmt = po_stmt.where(PurchaseOrder.approved_at < end)
    purchase_orders = [
        {
            "po_id": row.PurchaseOrder.id,
            "po_number": row.PurchaseOrder.po_number,
            "quotation_id": row.PurchaseOrder.quotation_id,
            "quotation_number": row.Quotation.number,
            "ticket_id": row.Quotation.ticket_id,
            "centre_id": row.Quotation.centre_id,
            "centre_name": row.Centre.centre_name if row.Centre else None,
            "gstin": row.PurchaseOrder.gstin,
            "status": row.PurchaseOrder.status,
            "value_paise": row.PurchaseOrder.value_paise,
            "quotation_total_paise": row.Quotation.total_paise,
            "mismatch_paise": row.PurchaseOrder.value_paise - row.Quotation.total_paise,
            "po_date": row.PurchaseOrder.po_date,
            "approved_at": row.PurchaseOrder.approved_at,
        }
        for row in db.execute(po_stmt).all()
    ]
    _bounded_export_rows(purchase_orders, "purchase order")

    release_stmt = (
        select(PartsRelease, Quotation, PurchaseOrder, Material)
        .join(Quotation, Quotation.id == PartsRelease.quotation_id)
        .outerjoin(PurchaseOrder, PurchaseOrder.id == PartsRelease.purchase_order_id)
        .join(Material, Material.id == PartsRelease.material_id)
        .where(PartsRelease.status != "blocked")
        .order_by(PartsRelease.released_at, PartsRelease.id)
        .limit(FINANCE_EXPORT_ROW_LIMIT + 1)
    )
    if start is not None:
        release_stmt = release_stmt.where(PartsRelease.released_at >= start)
    if end is not None:
        release_stmt = release_stmt.where(PartsRelease.released_at < end)
    parts_releases = [
        {
            "release_id": row.PartsRelease.id,
            "quotation_id": row.PartsRelease.quotation_id,
            "quotation_number": row.Quotation.number,
            "purchase_order_id": row.PartsRelease.purchase_order_id,
            "po_number": row.PurchaseOrder.po_number if row.PurchaseOrder else None,
            "quotation_line_id": row.PartsRelease.quotation_line_id,
            "ticket_id": row.PartsRelease.ticket_id,
            "material_id": row.PartsRelease.material_id,
            "material_code": row.Material.code if row.Material else None,
            "quantity": row.PartsRelease.quantity,
            "status": row.PartsRelease.status,
            "exception_type": row.PartsRelease.exception_type,
            "reversal_of_id": row.PartsRelease.reversal_of_id,
            "released_at": row.PartsRelease.released_at,
        }
        for row in db.execute(release_stmt).all()
    ]
    _bounded_export_rows(parts_releases, "parts release")

    return {
        "from_date": from_date,
        "to_date": to_date,
        "generated_at": _now(),
        "quotations": quotations,
        "purchase_orders": purchase_orders,
        "parts_releases": parts_releases,
        "counts": {
            "quotations": len(quotations),
            "purchase_orders": len(purchase_orders),
            "parts_releases": len(parts_releases),
        },
    }


def _csv_value(value: Any) -> Any:
    if isinstance(value, datetime):
        moment = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
        return _iso_z(moment)
    return value


def build_finance_export_csv(export: dict[str, Any]) -> str:
    """One CSV with a ``record_type`` discriminator (quotation /
    purchase_order / parts_release) and union columns; finance filters by
    type in a spreadsheet. ``event_at`` is issued_at / approved_at /
    released_at per section."""
    output = io.StringIO()
    writer = csv.DictWriter(
        output,
        fieldnames=FINANCE_EXPORT_CSV_COLUMNS,
        extrasaction="ignore",
        lineterminator="\n",
    )
    writer.writeheader()
    for row in export["quotations"]:
        writer.writerow(
            {
                **row,
                "record_type": "quotation",
                "anita_id": row["quotation_id"],
                "event_at": _csv_value(row["issued_at"]),
            }
        )
    for row in export["purchase_orders"]:
        writer.writerow(
            {
                **row,
                "record_type": "purchase_order",
                "anita_id": row["po_id"],
                "number": row["po_number"],
                "customer_gstin": row["gstin"],
                "event_at": _csv_value(row["approved_at"]),
            }
        )
    for row in export["parts_releases"]:
        writer.writerow(
            {
                **row,
                "record_type": "parts_release",
                "anita_id": row["release_id"],
                "event_at": _csv_value(row["released_at"]),
            }
        )
    return output.getvalue()


def commercial_outbox_report(
    db: Session, *, settings, now: datetime | None = None
) -> dict[str, Any]:
    """Counts by event type/status plus pending age — admin/CLI/API
    visibility over the Slice C outbox while publication stays D-03
    gated. Read-only; publishes nothing."""
    moment = now or _now()
    grouped = db.execute(
        select(
            CommercialOutboxEvent.event_type,
            CommercialOutboxEvent.status,
            func.count(),
            func.min(CommercialOutboxEvent.created_at),
        ).group_by(
            CommercialOutboxEvent.event_type, CommercialOutboxEvent.status
        )
    ).all()

    by_type: dict[str, dict[str, Any]] = {}
    pending_total = 0
    published_total = 0
    failed_total = 0
    oldest_pending_at: datetime | None = None
    for event_type, status, count, oldest in grouped:
        entry = by_type.setdefault(
            event_type,
            {
                "event_type": event_type,
                "pending": 0,
                "published": 0,
                "failed": 0,
                "oldest_pending_at": None,
            },
        )
        if status == "pending":
            entry["pending"] = int(count)
            entry["oldest_pending_at"] = oldest
            pending_total += int(count)
            if oldest is not None and (
                oldest_pending_at is None or oldest < oldest_pending_at
            ):
                oldest_pending_at = oldest
        elif status == "published":
            entry["published"] = int(count)
            published_total += int(count)
        elif status == "failed":
            entry["failed"] = int(count)
            failed_total += int(count)

    age_seconds: int | None = None
    if oldest_pending_at is not None:
        oldest = oldest_pending_at
        if oldest.tzinfo is None:
            oldest = oldest.replace(tzinfo=timezone.utc)
        age_seconds = max(0, int((moment - oldest).total_seconds()))

    return {
        "generated_at": moment,
        "events_enabled": bool(getattr(settings, "commercial_events_enabled", False)),
        "pending_total": pending_total,
        "published_total": published_total,
        "failed_total": failed_total,
        "oldest_pending_at": oldest_pending_at,
        "oldest_pending_age_seconds": age_seconds,
        "types": [by_type[name] for name in sorted(by_type)],
    }


# --- MOD-04 Slice C follow-on: approval inbox (dashboard/Android queues) ---


def list_approval_inbox(
    db: Session,
    *,
    actor: User | None,
    actor_roles: set[str],
    limit: int = 50,
    cursor: str | None = None,
) -> tuple[list[dict[str, Any]], str | None]:
    """Pending approval steps the caller can decide *right now*.

    Mirrors ``decide_approval`` exactly: only sequence-ready steps (no
    earlier pending step in the batch), only steps whose role the actor
    holds or has an active delegation for, and never the actor's own
    quotation/PO (creator exclusion). With no actor (pure workload
    caller) the role/creator filters drop away and every sequence-ready
    pending step is returned — the operations view.
    """
    from sqlalchemy import and_, exists, or_
    from sqlalchemy.orm import aliased

    PoQuotation = aliased(Quotation)
    moment = _now()

    earlier = aliased(ApprovalDecision)
    earlier_pending = exists(
        select(earlier.id)
        .where(
            earlier.entity_type == ApprovalDecision.entity_type,
            earlier.entity_id == ApprovalDecision.entity_id,
            earlier.batch == ApprovalDecision.batch,
            earlier.sequence_no < ApprovalDecision.sequence_no,
            earlier.status == "pending",
        )
        .correlate(ApprovalDecision)
    )
    # RM-044: only pending steps of the latest batch whose entity is still
    # pending_approval are actionable; cancelled/older-batch rows never show.
    latest_row = aliased(ApprovalDecision)
    latest_batch = (
        select(func.max(latest_row.batch))
        .where(
            latest_row.entity_type == ApprovalDecision.entity_type,
            latest_row.entity_id == ApprovalDecision.entity_id,
        )
        .correlate(ApprovalDecision)
        .scalar_subquery()
    )

    stmt = (
        select(ApprovalDecision, Quotation, PurchaseOrder, PoQuotation, Ticket, Centre)
        .outerjoin(
            Quotation,
            and_(
                ApprovalDecision.entity_type == "quotation",
                Quotation.id == ApprovalDecision.entity_id,
            ),
        )
        .outerjoin(
            PurchaseOrder,
            and_(
                ApprovalDecision.entity_type == "purchase_order",
                PurchaseOrder.id == ApprovalDecision.entity_id,
            ),
        )
        .outerjoin(PoQuotation, PoQuotation.id == PurchaseOrder.quotation_id)
        .outerjoin(
            Ticket,
            Ticket.id == func.coalesce(Quotation.ticket_id, PoQuotation.ticket_id),
        )
        .outerjoin(
            Centre,
            Centre.id == func.coalesce(Quotation.centre_id, PoQuotation.centre_id),
        )
        .where(ApprovalDecision.status == "pending")
        .where(ApprovalDecision.batch == latest_batch)
        .where(
            or_(
                and_(
                    ApprovalDecision.entity_type == "quotation",
                    Quotation.status == "pending_approval",
                ),
                and_(
                    ApprovalDecision.entity_type == "purchase_order",
                    PurchaseOrder.status == "pending_approval",
                ),
            )
        )
        .where(~earlier_pending)
        .order_by(ApprovalDecision.created_at.asc(), ApprovalDecision.id.asc())
    )

    if actor is not None:
        active_delegation = exists(
            select(ApprovalDelegation.id)
            .where(
                ApprovalDelegation.delegate_user_id == actor.id,
                ApprovalDelegation.approver_role == ApprovalDecision.approver_role,
                ApprovalDelegation.starts_at <= moment,
                ApprovalDelegation.ends_at > moment,
            )
            .correlate(ApprovalDecision)
        )
        eligibility = [active_delegation]
        if actor_roles:
            eligibility.append(ApprovalDecision.approver_role.in_(actor_roles))
        stmt = stmt.where(or_(*eligibility))
        own_entity = or_(
            and_(
                ApprovalDecision.entity_type == "quotation",
                or_(
                    Quotation.engineer_id == actor.id,
                    Quotation.created_by == actor.id,
                ),
            ),
            and_(
                ApprovalDecision.entity_type == "purchase_order",
                or_(
                    PurchaseOrder.created_by == actor.id,
                    PoQuotation.engineer_id == actor.id,
                    PoQuotation.created_by == actor.id,
                ),
            ),
        )
        stmt = stmt.where(~own_entity)

    actionable_count = int(
        db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
        or 0
    )
    if cursor:
        cursor_at, cursor_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                ApprovalDecision.created_at > cursor_at,
                and_(
                    ApprovalDecision.created_at == cursor_at,
                    ApprovalDecision.id > cursor_id,
                ),
            )
        )

    rows = db.execute(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page = rows[:limit]

    # Delegator display names for steps matched via delegation rather
    # than a directly held role.
    delegated_names: dict[str, str] = {}
    if actor is not None:
        needed_roles = {
            decision.approver_role
            for decision, *_ in page
            if decision.approver_role not in actor_roles
        }
        if needed_roles:
            delegations = db.scalars(
                select(ApprovalDelegation)
                .where(
                    ApprovalDelegation.delegate_user_id == actor.id,
                    ApprovalDelegation.approver_role.in_(needed_roles),
                    ApprovalDelegation.starts_at <= moment,
                    ApprovalDelegation.ends_at > moment,
                )
                .order_by(ApprovalDelegation.ends_at.desc())
            ).all()
            delegator_ids = {d.delegator_user_id for d in delegations}
            names = {
                user.id: user.name
                for user in db.scalars(select(User).where(User.id.in_(delegator_ids))).all()
            } if delegator_ids else {}
            for delegation in delegations:
                delegated_names.setdefault(
                    delegation.approver_role,
                    names.get(delegation.delegator_user_id, "Delegated"),
                )

    items: list[dict[str, Any]] = []
    for decision, quotation_row, po_row, po_quotation_row, ticket_row, centre_row in page:
        is_quotation = decision.entity_type == "quotation"
        entity = quotation_row if is_quotation else po_row
        quotation = quotation_row if is_quotation else po_quotation_row
        items.append(
            {
                "id": decision.id,
                "entity_type": decision.entity_type,
                "entity_id": decision.entity_id,
                "entity_status": entity.status if entity else "unknown",
                "batch": decision.batch,
                "sequence_no": decision.sequence_no,
                "approver_role": decision.approver_role,
                "delegated_by": delegated_names.get(decision.approver_role),
                "ticket_id": ticket_row.id if ticket_row else None,
                "ticket_code": ticket_row.code if ticket_row else None,
                "centre_name": centre_row.centre_name if centre_row else None,
                "quotation_id": quotation.id if quotation else None,
                "quotation_number": quotation.number if quotation else None,
                "quotation_total_paise": quotation.total_paise if quotation else None,
                "po_id": None if is_quotation else (entity.id if entity else None),
                "po_number": None if is_quotation else (entity.po_number if entity else None),
                "po_value_paise": None if is_quotation else (entity.value_paise if entity else None),
                "po_mismatch_paise": (
                    None
                    if is_quotation or entity is None or quotation is None
                    else entity.value_paise - quotation.total_paise
                ),
                "exception_reason": (
                    None
                    if is_quotation or entity is None
                    else getattr(entity, "exception_reason", None)
                ),
                "created_at": decision.created_at,
            }
        )
    next_cursor = (
        encode_cursor(page[-1][0].created_at, page[-1][0].id)
        if has_more and page
        else None
    )
    recently = _recently_decided(db, actor=actor)
    return items, next_cursor, actionable_count, recently


def _recently_decided(
    db: Session, *, actor: User | None, limit: int = 10
) -> list[dict[str, Any]]:
    """G12/RM-033: recent decisions by the actor for inbox context."""

    from sqlalchemy import and_
    from sqlalchemy.orm import aliased

    PoQuotation = aliased(Quotation)
    stmt = (
        select(ApprovalDecision, Quotation, PurchaseOrder, PoQuotation, Ticket, Centre)
        .outerjoin(
            Quotation,
            and_(
                ApprovalDecision.entity_type == "quotation",
                Quotation.id == ApprovalDecision.entity_id,
            ),
        )
        .outerjoin(
            PurchaseOrder,
            and_(
                ApprovalDecision.entity_type == "purchase_order",
                PurchaseOrder.id == ApprovalDecision.entity_id,
            ),
        )
        .outerjoin(PoQuotation, PoQuotation.id == PurchaseOrder.quotation_id)
        .outerjoin(
            Ticket,
            Ticket.id == func.coalesce(Quotation.ticket_id, PoQuotation.ticket_id),
        )
        .outerjoin(
            Centre,
            Centre.id == func.coalesce(Quotation.centre_id, PoQuotation.centre_id),
        )
        .where(ApprovalDecision.decided_at.is_not(None))
        .where(ApprovalDecision.status.in_(["approved", "rejected"]))
        .order_by(ApprovalDecision.decided_at.desc(), ApprovalDecision.id.desc())
        .limit(limit)
    )
    if actor is not None:
        stmt = stmt.where(ApprovalDecision.decided_by == actor.id)
    rows = db.execute(stmt).all()
    result: list[dict[str, Any]] = []
    for decision, quotation_row, po_row, po_quotation_row, ticket_row, centre_row in rows:
        is_quotation = decision.entity_type == "quotation"
        quotation = quotation_row if is_quotation else po_quotation_row
        result.append(
            {
                "id": decision.id,
                "entity_type": decision.entity_type,
                "entity_id": decision.entity_id,
                "quotation_id": quotation.id if quotation else None,
                "po_id": None if is_quotation else (po_row.id if po_row else None),
                "quotation_number": quotation.number if quotation else None,
                "po_number": None if is_quotation else (po_row.po_number if po_row else None),
                "centre_name": centre_row.centre_name if centre_row else None,
                "ticket_code": ticket_row.code if ticket_row else None,
                "status": decision.status,
                "reason": decision.reason,
                "decided_at": decision.decided_at,
            }
        )
    return result
