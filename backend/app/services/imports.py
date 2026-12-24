"""MW-12 / DEC-06: bulk materials + opening-stock CSV import.

Dry-run validates every row and stores only import batch metadata/rows/errors.
Confirm applies a zero-error batch atomically in one transaction using the
existing inventory services with ``commit=False`` (material create/update and
opening-stock direct-post), so lifecycle and opening guards are reused and a
failure rolls back every business row.
"""

from __future__ import annotations

import csv
import hashlib
import io
import uuid
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.errors import AppError
from app.api_schemas.inventory import (
    MaterialCreate,
    MaterialUpdate,
    OpeningStockCreate,
)
from app.db.models import (
    ImportBatch,
    ImportBatchError,
    ImportBatchRow,
    InventoryTransaction,
    Material,
    StockLocation,
    User,
)
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType
from app.services import audit
from app.services import inventory as inventory_service

IMPORT_MAX_BYTES = 5 * 1024 * 1024
IMPORT_MAX_ROWS = 5000
IMPORT_SYNC_ROW_LIMIT = 1000
DEFAULT_OPENING_REASON = "Opening stock import"

MATERIALS_DATASET = "materials"
OPENING_DATASET = "opening_stock"
DATASETS = {MATERIALS_DATASET, OPENING_DATASET}
MATERIAL_MODES = {"create_only", "upsert"}

MATERIALS_COLUMNS = [
    "code",
    "name",
    "unit",
    "description",
    "category",
    "part_number",
    "barcode",
    "hsn_sac",
    "gst_rate_percent",
    "sale_price_inr",
    "chargeable",
    "cost_price_inr",
    "minimum_level",
    "default_location_code",
    "serialised",
    "active",
]
OPENING_COLUMNS = [
    "material_code",
    "location_code",
    "quantity",
    "condition",
    "reason",
    "received_cost_inr",
]

TEMPLATE_FILES = {
    MATERIALS_DATASET: ("materials_template.csv", MATERIALS_COLUMNS),
    OPENING_DATASET: ("opening_stock_template.csv", OPENING_COLUMNS),
}


def _issue(
    line: int,
    column: str,
    code: str,
    message: str,
    value: str | None = None,
) -> dict[str, Any]:
    return {
        "line": line,
        "column": column,
        "code": code,
        "message": message,
        "value": value,
    }


def _parse_decimal(
    raw: str,
    *,
    column: str,
    line: int,
    max_scale: int | None = None,
    ge: str | None = None,
    le: str | None = None,
) -> tuple[Decimal | None, dict[str, Any] | None]:
    try:
        value = Decimal(raw)
    except InvalidOperation:
        return None, _issue(
            line, column, "IMPORT_ROW_INVALID", f"{raw} is not a valid number.", raw
        )
    if not value.is_finite():
        return None, _issue(
            line, column, "IMPORT_ROW_INVALID", f"{raw} is not a finite number.", raw
        )
    exponent = value.as_tuple().exponent
    scale = -exponent if exponent < 0 else 0
    if max_scale is not None and scale > max_scale:
        return None, _issue(
            line,
            column,
            "IMPORT_ROW_INVALID",
            f"{raw} has more than {max_scale} decimal places.",
            raw,
        )
    if ge is not None and value < Decimal(ge):
        return None, _issue(
            line,
            column,
            "IMPORT_ROW_INVALID",
            f"{raw} must be at least {ge}.",
            raw,
        )
    if le is not None and value > Decimal(le):
        return None, _issue(
            line,
            column,
            "IMPORT_ROW_INVALID",
            f"{raw} must be at most {le}.",
            raw,
        )
    return value, None


def _parse_bool(
    raw: str,
    *,
    column: str,
    line: int,
    default: bool | None,
) -> tuple[bool | None, dict[str, Any] | None]:
    if raw == "":
        if default is not None:
            return default, None
        return None, _issue(
            line, column, "IMPORT_ROW_INVALID", f"{column} is required (true or false)."
        )
    lowered = raw.lower()
    if lowered == "true":
        return True, None
    if lowered == "false":
        return False, None
    return None, _issue(
        line,
        column,
        "IMPORT_ROW_INVALID",
        f"{raw} is not a valid boolean (use true or false).",
        raw,
    )


def _money_to_minor(
    raw: str,
    *,
    column: str,
    line: int,
    required: bool,
    max_minor: int | None = None,
) -> tuple[int | None, dict[str, Any] | None]:
    if raw == "":
        if required:
            return None, _issue(
                line, column, "IMPORT_ROW_INVALID", f"{column} is required.", raw
            )
        return None, None
    value, error = _parse_decimal(
        raw, column=column, line=line, max_scale=2, ge="0"
    )
    if error is not None or value is None:
        return None, error
    minor = int(value * 100)
    if max_minor is not None and minor > max_minor:
        return None, _issue(
            line,
            column,
            "IMPORT_ROW_INVALID",
            f"{raw} exceeds the maximum allowed value.",
            raw,
        )
    return minor, None


def _gst_to_bp(
    raw: str, *, line: int
) -> tuple[int | None, dict[str, Any] | None]:
    if raw == "":
        return None, None
    value, error = _parse_decimal(
        raw, column="gst_rate_percent", line=line, max_scale=2, ge="0", le="100"
    )
    if error is not None or value is None:
        return None, error
    return int(value * 100), None


def _minimum_level(
    raw: str, *, line: int
) -> tuple[float | None, dict[str, Any] | None]:
    if raw == "":
        return None, None
    value, error = _parse_decimal(
        raw, column="minimum_level", line=line, max_scale=3, ge="0"
    )
    if error is not None or value is None:
        return None, error
    return float(value), None


def _opening_quantity(
    raw: str, *, line: int
) -> tuple[Decimal | None, dict[str, Any] | None]:
    if raw == "":
        return None, _issue(
            line, "quantity", "IMPORT_ROW_INVALID", "quantity is required.", raw
        )
    value, error = _parse_decimal(
        raw, column="quantity", line=line, max_scale=3, ge="0"
    )
    if error is not None or value is None:
        return None, error
    if value <= 0:
        return None, _issue(
            line,
            "quantity",
            "IMPORT_ROW_INVALID",
            "quantity must be greater than 0.",
            raw,
        )
    if value > Decimal("1000000"):
        return None, _issue(
            line,
            "quantity",
            "IMPORT_ROW_INVALID",
            "quantity must be at most 1,000,000.",
            raw,
        )
    return value, None


def _parse_csv_rows(
    filename: str, content: bytes
) -> tuple[list[str], list[tuple[int, list[str]]]]:
    if len(content) > IMPORT_MAX_BYTES:
        raise AppError(
            413,
            "IMPORT_FILE_TOO_LARGE",
            f"Import file exceeds the {IMPORT_MAX_BYTES} byte limit.",
            title="Import file too large",
        )
    if not filename.lower().endswith(".csv"):
        raise AppError(
            422,
            "IMPORT_FILE_INVALID",
            "Upload a .csv file (UTF-8, comma-separated).",
            title="Invalid import file",
        )
    if not content or not content.strip():
        raise AppError(
            422,
            "IMPORT_FILE_EMPTY",
            "The CSV file is empty.",
            title="Empty import file",
        )
    if b"\x00" in content:
        raise AppError(
            422,
            "IMPORT_FILE_INVALID",
            "The file is not a valid UTF-8 CSV.",
            title="Invalid import file",
        )
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise AppError(
            422,
            "IMPORT_FILE_INVALID",
            "The file is not valid UTF-8.",
            title="Invalid import file",
        ) from exc
    reader = csv.reader(io.StringIO(text))
    try:
        header = next(reader)
    except StopIteration as exc:
        raise AppError(
            422,
            "IMPORT_FILE_EMPTY",
            "The CSV file is empty.",
            title="Empty import file",
        ) from exc
    rows: list[tuple[int, list[str]]] = []
    while True:
        start_line = reader.line_num + 1
        try:
            row = next(reader)
        except StopIteration:
            break
        if not row or all(cell.strip() == "" for cell in row):
            continue
        rows.append((start_line, row))
    if len(rows) > IMPORT_MAX_ROWS:
        raise AppError(
            422,
            "IMPORT_TOO_MANY_ROWS",
            f"The file has {len(rows)} data rows; the maximum is {IMPORT_MAX_ROWS}.",
            title="Too many import rows",
        )
    return header, rows


def template_csv(dataset: str) -> tuple[str, str]:
    if dataset not in TEMPLATE_FILES:
        raise AppError(
            404,
            "IMPORT_DATASET_NOT_FOUND",
            "Use materials or opening_stock for the template.",
            title="Import dataset not found",
        )
    filename, columns = TEMPLATE_FILES[dataset]
    return _render_csv(columns, []), filename


def _render_csv(header: list[str], rows: list[list[Any]]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow([_csv_safe(cell) for cell in header])
    for row in rows:
        writer.writerow([_csv_safe(cell) for cell in row])
    return buffer.getvalue()


def _csv_safe(value: Any) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in {"=", "+", "-", "@", "\t", "\r"}:
        return "'" + text
    return text


def _validate_dataset_mode(dataset: str, mode: str) -> tuple[str, str]:
    if dataset not in DATASETS:
        raise AppError(
            422,
            "IMPORT_DATASET_INVALID",
            "Unknown import dataset. Use materials or opening_stock.",
            title="Unknown import dataset",
        )
    normalized_mode = mode.strip() if mode is not None else ""
    if dataset == MATERIALS_DATASET:
        if normalized_mode == "":
            normalized_mode = "create_only"
        if normalized_mode not in MATERIAL_MODES:
            raise AppError(
                422,
                "IMPORT_MODE_INVALID",
                "Unknown material import mode. Use create_only or upsert.",
                title="Unknown import mode",
            )
        return dataset, normalized_mode
    if normalized_mode == "":
        normalized_mode = "create_only"
    if normalized_mode != "create_only":
        raise AppError(
            422,
            "IMPORT_MODE_INVALID",
            "Opening stock imports only support create_only (no upsert).",
            title="Unknown import mode",
        )
    return dataset, normalized_mode


def _header_error(
    db: Session,
    *,
    dataset: str,
    mode: str,
    filename: str,
    file_sha256: str,
    header: list[str],
    expected: list[str],
    actor: User,
    request_id: str | None,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    batch = ImportBatch(
        dataset=dataset,
        mode=mode,
        filename=filename,
        file_sha256=file_sha256,
        status="validated",
        row_count=0,
        create_count=0,
        update_count=0,
        skip_count=0,
        error_count=1,
        preview=None,
        created_by=actor.id,
        validated_at=now,
    )
    db.add(batch)
    db.flush()
    db.add(
        ImportBatchError(
            batch_id=batch.id,
            line=1,
            column="header",
            code="IMPORT_HEADER_INVALID",
            message=f"Header must be exactly: {','.join(expected)}",
            value=",".join(header)[:500],
        )
    )
    audit.record(
        db,
        entity="import_batch",
        entity_id=batch.id,
        action="import.validated",
        actor_user_id=actor.id,
        after={
            "batch_id": str(batch.id),
            "dataset": dataset,
            "mode": mode,
            "filename": filename,
            "file_sha256": file_sha256,
            "row_count": 0,
            "error_count": 1,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(batch)
    return serialize_batch(db, batch)


def _material_current_values(material: Material) -> dict[str, Any]:
    return {
        "name": material.name,
        "description": material.description,
        "unit": material.unit,
        "category": material.category,
        "chargeable": bool(material.chargeable),
        "unit_price_minor": int(material.unit_price_minor or 0),
        "cost_price_minor": material.cost_price_minor,
        "hsn_sac": material.hsn_sac,
        "gst_rate_bp": material.gst_rate_bp,
        "part_number": material.part_number,
        "barcode": material.barcode,
        "minimum_level": (
            Decimal(str(material.minimum_level))
            if material.minimum_level is not None
            else None
        ),
        "default_location_id": (
            str(material.default_location_id)
            if material.default_location_id is not None
            else None
        ),
        "serialised": bool(material.serialised),
        "active": bool(material.active),
    }


def _normalized_values(fields: dict[str, Any]) -> dict[str, Any]:
    values = dict(fields)
    if values.get("minimum_level") is not None:
        values["minimum_level"] = Decimal(str(values["minimum_level"]))
    return values


def _validate_material_row(
    db: Session,
    row: dict[str, str],
    line: int,
    *,
    mode: str,
    materials_by_code: dict[str, Material],
    by_barcode: dict[str, Material],
    by_part_number: dict[str, Material],
    locations_by_code: dict[str, StockLocation],
    seen_codes: dict[str, int],
    seen_barcodes: dict[str, int],
    seen_parts: dict[str, int],
) -> tuple[list[dict[str, Any]], str | None, dict[str, Any] | None]:
    issues: list[dict[str, Any]] = []

    def cell(name: str) -> str:
        return (row.get(name) or "").strip()

    code = cell("code")
    name = cell("name")
    unit = cell("unit")
    description = cell("description")
    category = cell("category")
    part_number_raw = cell("part_number")
    barcode_raw = cell("barcode")
    hsn_sac = cell("hsn_sac")
    existing: Material | None = None

    if not code:
        issues.append(
            _issue(line, "code", "IMPORT_ROW_INVALID", "code is required.")
        )
    elif len(code) > 80:
        issues.append(
            _issue(
                line,
                "code",
                "IMPORT_ROW_INVALID",
                "code must be 80 characters or fewer.",
                code,
            )
        )
    else:
        code_key = code.casefold()
        if code_key in seen_codes:
            issues.append(
                _issue(
                    line,
                    "code",
                    "MATERIAL_ALREADY_EXISTS",
                    f"Code {code} appears more than once in this file "
                    f"(first at line {seen_codes[code_key]}).",
                    code,
                )
            )
        else:
            seen_codes[code_key] = line
        existing = materials_by_code.get(code_key)
        if existing is not None and mode == "create_only":
            issues.append(
                _issue(
                    line,
                    "code",
                    "MATERIAL_ALREADY_EXISTS",
                    f"Code {code} is already used by {existing.name} ({existing.code}).",
                    code,
                )
            )

    if not name:
        issues.append(
            _issue(line, "name", "IMPORT_ROW_INVALID", "name is required.")
        )
    elif len(name) > 200:
        issues.append(
            _issue(
                line,
                "name",
                "IMPORT_ROW_INVALID",
                "name must be 200 characters or fewer.",
                name,
            )
        )
    if not unit:
        issues.append(
            _issue(line, "unit", "IMPORT_ROW_INVALID", "unit is required.")
        )
    elif len(unit) > 20:
        issues.append(
            _issue(
                line,
                "unit",
                "IMPORT_ROW_INVALID",
                "unit must be 20 characters or fewer.",
                unit,
            )
        )
    if len(description) > 2000:
        issues.append(
            _issue(
                line,
                "description",
                "IMPORT_ROW_INVALID",
                "description must be 2000 characters or fewer.",
            )
        )
    if len(category) > 80:
        issues.append(
            _issue(
                line,
                "category",
                "IMPORT_ROW_INVALID",
                "category must be 80 characters or fewer.",
                category,
            )
        )
    if len(hsn_sac) > 20:
        issues.append(
            _issue(
                line,
                "hsn_sac",
                "IMPORT_ROW_INVALID",
                "hsn_sac must be 20 characters or fewer.",
                hsn_sac,
            )
        )

    part_number = part_number_raw or None
    if part_number is not None:
        if len(part_number) > 80:
            issues.append(
                _issue(
                    line,
                    "part_number",
                    "IMPORT_ROW_INVALID",
                    "part_number must be 80 characters or fewer.",
                    part_number,
                )
            )
        else:
            if part_number in seen_parts:
                issues.append(
                    _issue(
                        line,
                        "part_number",
                        "PART_NUMBER_DUPLICATE",
                        f"Part number {part_number} appears more than once in "
                        f"this file (first at line {seen_parts[part_number]}).",
                        part_number,
                    )
                )
            else:
                seen_parts[part_number] = line
            duplicate_part = by_part_number.get(part_number)
            if duplicate_part is not None and (
                existing is None or duplicate_part.id != existing.id
            ):
                issues.append(
                    _issue(
                        line,
                        "part_number",
                        "PART_NUMBER_DUPLICATE",
                        f"Part number {part_number} is already used by "
                        f"{duplicate_part.name} ({duplicate_part.code}).",
                        part_number,
                    )
                )

    barcode = inventory_service.normalize_barcode(barcode_raw)
    if barcode is not None:
        if len(barcode) > 80:
            issues.append(
                _issue(
                    line,
                    "barcode",
                    "IMPORT_ROW_INVALID",
                    "barcode must be 80 characters or fewer.",
                    barcode_raw,
                )
            )
        else:
            if barcode in seen_barcodes:
                issues.append(
                    _issue(
                        line,
                        "barcode",
                        "BARCODE_DUPLICATE",
                        f"Barcode {barcode} appears more than once in this "
                        f"file (first at line {seen_barcodes[barcode]}).",
                        barcode,
                    )
                )
            else:
                seen_barcodes[barcode] = line
            duplicate_barcode = by_barcode.get(barcode)
            if duplicate_barcode is not None and (
                existing is None or duplicate_barcode.id != existing.id
            ):
                issues.append(
                    _issue(
                        line,
                        "barcode",
                        "BARCODE_DUPLICATE",
                        f"This barcode is already assigned to "
                        f"{duplicate_barcode.name} ({duplicate_barcode.code}).",
                        barcode,
                    )
                )

    gst_bp, gst_error = _gst_to_bp(cell("gst_rate_percent"), line=line)
    if gst_error is not None:
        issues.append(gst_error)

    sale_minor, sale_error = _money_to_minor(
        cell("sale_price_inr"),
        column="sale_price_inr",
        line=line,
        required=True,
        max_minor=100_000_000,
    )
    if sale_error is not None:
        issues.append(sale_error)

    chargeable, chargeable_error = _parse_bool(
        cell("chargeable"), column="chargeable", line=line, default=None
    )
    if chargeable_error is not None:
        issues.append(chargeable_error)

    if (
        chargeable is not None
        and sale_minor is not None
        and chargeable_error is None
        and sale_error is None
    ):
        if chargeable and sale_minor <= 0:
            issues.append(
                _issue(
                    line,
                    "sale_price_inr",
                    "VALIDATION_FAILED",
                    "Chargeable parts need a sale price above ₹0.",
                    cell("sale_price_inr"),
                )
            )
        if not chargeable and sale_minor != 0:
            issues.append(
                _issue(
                    line,
                    "sale_price_inr",
                    "VALIDATION_FAILED",
                    "Sale price must be ₹0 for a non-chargeable part.",
                    cell("sale_price_inr"),
                )
            )

    cost_minor, cost_error = _money_to_minor(
        cell("cost_price_inr"),
        column="cost_price_inr",
        line=line,
        required=False,
    )
    if cost_error is not None:
        issues.append(cost_error)

    minimum_level, minimum_error = _minimum_level(
        cell("minimum_level"), line=line
    )
    if minimum_error is not None:
        issues.append(minimum_error)

    default_location_id: str | None = None
    location_code = cell("default_location_code")
    if location_code:
        location = locations_by_code.get(location_code)
        if location is None:
            issues.append(
                _issue(
                    line,
                    "default_location_code",
                    "LOCATION_UNKNOWN",
                    f"Location code '{location_code}' was not found. Use an "
                    "existing stock location code; free-text locations are "
                    "not accepted.",
                    location_code,
                )
            )
        elif not location.active:
            issues.append(
                _issue(
                    line,
                    "default_location_code",
                    "LOCATION_INACTIVE",
                    f"Location {location_code} is inactive. Choose an active "
                    "location or reactivate it.",
                    location_code,
                )
            )
        else:
            default_location_id = str(location.id)

    serialised, serialised_error = _parse_bool(
        cell("serialised"), column="serialised", line=line, default=False
    )
    if serialised_error is not None:
        issues.append(serialised_error)
    active, active_error = _parse_bool(
        cell("active"), column="active", line=line, default=True
    )
    if active_error is not None:
        issues.append(active_error)

    if existing is not None and mode == "upsert":
        if (
            unit
            and unit != existing.unit
            and inventory_service.material_unit_locked(db, existing.id)
        ):
            issues.append(
                _issue(
                    line,
                    "unit",
                    "MATERIAL_UNIT_LOCKED",
                    "Unit cannot change because stock or ledger history exists "
                    "for this material. Create a new material if the unit is "
                    "different.",
                    unit,
                )
            )
        if (
            serialised is not None
            and serialised != existing.serialised
            and inventory_service.material_serialisation_locked(db, existing.id)
        ):
            issues.append(
                _issue(
                    line,
                    "serialised",
                    "MATERIAL_SERIALISED_LOCKED",
                    "Serial tracking cannot change while stock, holds or pending "
                    "movements exist.",
                    cell("serialised"),
                )
            )
        if active is not None and active != existing.active:
            try:
                inventory_service.check_material_activation_change(
                    db, existing, target_active=active
                )
            except AppError as exc:
                issues.append(
                    _issue(
                        line,
                        "active",
                        exc.code,
                        exc.detail,
                        cell("active"),
                    )
                )

    if issues:
        return issues, None, None

    assert chargeable is not None
    assert sale_minor is not None
    assert serialised is not None
    assert active is not None
    fields: dict[str, Any] = {
        "name": name,
        "description": description or None,
        "unit": unit,
        "category": category or None,
        "chargeable": chargeable,
        "unit_price_minor": sale_minor,
        "cost_price_minor": cost_minor,
        "hsn_sac": hsn_sac or None,
        "gst_rate_bp": gst_bp,
        "part_number": part_number,
        "barcode": barcode,
        "minimum_level": minimum_level,
        "default_location_id": default_location_id,
        "serialised": serialised,
        "active": active,
    }
    if existing is not None and mode == "upsert":
        # MaterialUpdate forbids null for gst_rate_bp; a blank CSV cell keeps
        # the stored GST rate (and is compared against the effective value).
        compare_fields = dict(fields)
        if compare_fields["gst_rate_bp"] is None:
            compare_fields["gst_rate_bp"] = existing.gst_rate_bp
        if _normalized_values(compare_fields) == _material_current_values(existing):
            return (
                [],
                "skip",
                {
                    "material_id": str(existing.id),
                    "code": existing.code,
                    "reference": existing.code,
                    "message": "No changes",
                },
            )
        update_fields = dict(fields)
        if update_fields["gst_rate_bp"] is None:
            update_fields.pop("gst_rate_bp")
        return (
            [],
            "update",
            {
                "material_id": str(existing.id),
                "code": existing.code,
                "reference": existing.code,
                "fields": update_fields,
            },
        )
    create_fields = {"code": code, **fields}
    return (
        [],
        "create",
        {"code": code, "reference": code, "fields": create_fields},
    )


def _approved_transactions_for(
    db: Session, material_id: uuid.UUID, cache: dict[uuid.UUID, list[InventoryTransaction]]
) -> list[InventoryTransaction]:
    if material_id not in cache:
        cache[material_id] = list(
            db.scalars(
                select(InventoryTransaction).where(
                    InventoryTransaction.material_id == material_id,
                    InventoryTransaction.status == InventoryTxnStatus.APPROVED,
                )
            ).all()
        )
    return cache[material_id]


def _proposed_for(
    db: Session, material_id: uuid.UUID, cache: dict[uuid.UUID, bool]
) -> bool:
    if material_id not in cache:
        cache[material_id] = (
            db.scalar(
                select(InventoryTransaction.id)
                .where(
                    InventoryTransaction.material_id == material_id,
                    InventoryTransaction.status == InventoryTxnStatus.PROPOSED,
                )
                .limit(1)
            )
            is not None
        )
    return cache[material_id]


def _validate_opening_row(
    db: Session,
    row: dict[str, str],
    line: int,
    *,
    materials_by_code: dict[str, Material],
    locations_by_code: dict[str, StockLocation],
    seen_pairs: dict[tuple[uuid.UUID, uuid.UUID], int],
    approved_cache: dict[uuid.UUID, list[InventoryTransaction]],
    proposed_cache: dict[uuid.UUID, bool],
) -> tuple[list[dict[str, Any]], str | None, dict[str, Any] | None, dict[str, Any] | None]:
    issues: list[dict[str, Any]] = []

    def cell(name: str) -> str:
        return (row.get(name) or "").strip()

    material_code = cell("material_code")
    location_code = cell("location_code")
    material: Material | None = None
    if not material_code:
        issues.append(
            _issue(
                line,
                "material_code",
                "IMPORT_ROW_INVALID",
                "material_code is required.",
            )
        )
    else:
        material = materials_by_code.get(material_code.casefold())
        if material is None:
            issues.append(
                _issue(
                    line,
                    "material_code",
                    "MATERIAL_NOT_FOUND",
                    f"Material code '{material_code}' was not found.",
                    material_code,
                )
            )
        elif not material.active:
            issues.append(
                _issue(
                    line,
                    "material_code",
                    "MATERIAL_INACTIVE",
                    f"Material {material.code} is inactive. Reactivate it before "
                    "importing opening stock.",
                    material_code,
                )
            )

    location: StockLocation | None = None
    if not location_code:
        issues.append(
            _issue(
                line,
                "location_code",
                "IMPORT_ROW_INVALID",
                "location_code is required.",
            )
        )
    else:
        location = locations_by_code.get(location_code)
        if location is None:
            issues.append(
                _issue(
                    line,
                    "location_code",
                    "LOCATION_UNKNOWN",
                    f"Location code '{location_code}' was not found. Use an "
                    "existing stock location code; free-text locations are "
                    "not accepted.",
                    location_code,
                )
            )
        elif not location.active:
            issues.append(
                _issue(
                    line,
                    "location_code",
                    "LOCATION_INACTIVE",
                    f"Location {location_code} is inactive. Choose an active "
                    "location or reactivate it.",
                    location_code,
                )
            )

    if material is not None and location is not None:
        key = (material.id, location.id)
        if key in seen_pairs:
            issues.append(
                _issue(
                    line,
                    "location_code",
                    "IMPORT_DUPLICATE_KEY",
                    f"Duplicate material_code '{material.code}' and "
                    f"location_code '{location.code}' in this file "
                    f"(first at line {seen_pairs[key]}).",
                    location_code,
                )
            )
        else:
            seen_pairs[key] = line
        if material.serialised:
            issues.append(
                _issue(
                    line,
                    "material_code",
                    "IMPORT_ROW_INVALID",
                    f"Material {material.code} is serialised and needs a part "
                    "serial; record its opening stock individually.",
                    material_code,
                )
            )
        if _proposed_for(db, material.id, proposed_cache):
            issues.append(
                _issue(
                    line,
                    "material_code",
                    "OPENING_STOCK_ALREADY_POSTED",
                    f"Material {material.code} has a pending movement. Decide it "
                    "before importing opening stock.",
                    material_code,
                )
            )
        approved = _approved_transactions_for(db, material.id, approved_cache)
        non_opening_anywhere = [
            txn
            for txn in approved
            if txn.transaction_type != InventoryTxnType.OPENING
        ]
        if non_opening_anywhere:
            issues.append(
                _issue(
                    line,
                    "material_code",
                    "OPENING_STOCK_ALREADY_POSTED",
                    f"Material {material.code} already has an approved stock "
                    "movement. Record an adjustment or supplier receipt instead.",
                    material_code,
                )
            )
        else:
            at_location = [
                txn
                for txn in approved
                if (
                    txn.location_id
                    if txn.location_id is not None
                    else material.default_location_id
                )
                == location.id
            ]
            if at_location:
                issues.append(
                    _issue(
                        line,
                        "location_code",
                        "OPENING_STOCK_ALREADY_POSTED",
                        f"Opening stock has already been posted for "
                        f"{material.code} at {location.code}.",
                        location_code,
                    )
                )

    quantity, quantity_error = _opening_quantity(cell("quantity"), line=line)
    if quantity_error is not None:
        issues.append(quantity_error)

    condition_raw = cell("condition") or "new"
    if condition_raw not in ("new", "used"):
        issues.append(
            _issue(
                line,
                "condition",
                "IMPORT_ROW_INVALID",
                f"{condition_raw} is not a valid condition (use new or used).",
                condition_raw,
            )
        )

    reason = cell("reason")
    if not reason:
        reason = DEFAULT_OPENING_REASON
    elif len(reason) < 10 or len(reason) > 500:
        issues.append(
            _issue(
                line,
                "reason",
                "IMPORT_ROW_INVALID",
                "reason must be 10–500 characters.",
                reason,
            )
        )

    received_cost_minor, cost_error = _money_to_minor(
        cell("received_cost_inr"),
        column="received_cost_inr",
        line=line,
        required=False,
    )
    if cost_error is not None:
        issues.append(cost_error)

    if issues:
        return issues, None, None, None

    assert material is not None and location is not None
    assert quantity is not None
    assert received_cost_minor is None or isinstance(received_cost_minor, int)
    fields = {
        "material_id": str(material.id),
        "location_id": str(location.id),
        "quantity": float(quantity),
        "condition": condition_raw,
        "reason": reason,
    }
    if received_cost_minor is not None:
        fields["received_cost_price_minor"] = received_cost_minor
    payload = {
        "reference": f"{material.code} @ {location.code}",
        "material_code": material.code,
        "location_code": location.code,
        "fields": fields,
    }
    current_on_hand = inventory_service.stock_state_at_location(
        db, material, location
    )["on_hand"]
    preview = {
        "line": line,
        "material_code": material.code,
        "material_name": material.name,
        "location_code": location.code,
        "quantity": float(quantity),
        "unit": material.unit,
        "current_on_hand": float(current_on_hand),
        "projected_on_hand": float(current_on_hand + quantity),
        "condition": condition_raw,
        "reason": reason,
    }
    return [], "opening", payload, preview


def dry_run_import(
    db: Session,
    *,
    dataset: str,
    mode: str,
    filename: str,
    content: bytes,
    actor: User,
    request_id: str | None = None,
) -> dict[str, Any]:
    dataset, mode = _validate_dataset_mode(dataset, mode)
    expected = MATERIALS_COLUMNS if dataset == MATERIALS_DATASET else OPENING_COLUMNS
    header, rows = _parse_csv_rows(filename, content)
    file_sha256 = hashlib.sha256(content).hexdigest()
    if header != expected:
        return _header_error(
            db,
            dataset=dataset,
            mode=mode,
            filename=filename or "upload.csv",
            file_sha256=file_sha256,
            header=header,
            expected=expected,
            actor=actor,
            request_id=request_id,
        )
    if len(rows) == 0:
        raise AppError(
            422,
            "IMPORT_FILE_EMPTY",
            "The CSV file has a header but no data rows.",
            title="Empty import file",
        )

    locations_by_code = {
        location.code: location
        for location in db.scalars(select(StockLocation)).all()
    }
    all_materials = db.scalars(select(Material)).all()
    materials_by_code = {item.code.casefold(): item for item in all_materials}
    by_barcode = {
        item.barcode: item for item in all_materials if item.barcode is not None
    }
    by_part_number = {
        item.part_number: item
        for item in all_materials
        if item.part_number is not None
    }

    seen_codes: dict[str, int] = {}
    seen_barcodes: dict[str, int] = {}
    seen_parts: dict[str, int] = {}
    seen_pairs: dict[tuple[uuid.UUID, uuid.UUID], int] = {}
    approved_cache: dict[uuid.UUID, list[InventoryTransaction]] = {}
    proposed_cache: dict[uuid.UUID, bool] = {}

    errors: list[dict[str, Any]] = []
    staged: list[tuple[int, str, dict[str, Any]]] = []
    preview: list[dict[str, Any]] = []
    error_lines: set[int] = set()
    create_count = update_count = skip_count = 0

    for line, cells in rows:
        if len(cells) != len(expected):
            issues = [
                _issue(
                    line,
                    "row",
                    "IMPORT_ROW_INVALID",
                    f"Expected {len(expected)} columns, found {len(cells)}.",
                    ",".join(cells)[:200],
                )
            ]
            errors.extend(issues)
            error_lines.add(line)
            continue
        row = {
            column: (cells[index].strip() if index < len(cells) else "")
            for index, column in enumerate(expected)
        }
        if dataset == MATERIALS_DATASET:
            issues, action, payload = _validate_material_row(
                db,
                row,
                line,
                mode=mode,
                materials_by_code=materials_by_code,
                by_barcode=by_barcode,
                by_part_number=by_part_number,
                locations_by_code=locations_by_code,
                seen_codes=seen_codes,
                seen_barcodes=seen_barcodes,
                seen_parts=seen_parts,
            )
            preview_row = None
        else:
            issues, action, payload, preview_row = _validate_opening_row(
                db,
                row,
                line,
                materials_by_code=materials_by_code,
                locations_by_code=locations_by_code,
                seen_pairs=seen_pairs,
                approved_cache=approved_cache,
                proposed_cache=proposed_cache,
            )
        if issues:
            errors.extend(issues)
            error_lines.add(line)
            continue
        assert action is not None and payload is not None
        staged.append((line, action, payload))
        if action == "create" or action == "opening":
            create_count += 1
        elif action == "update":
            update_count += 1
        elif action == "skip":
            skip_count += 1
        if preview_row is not None:
            preview.append(preview_row)

    now = datetime.now(timezone.utc)
    batch = ImportBatch(
        dataset=dataset,
        mode=mode,
        filename=filename or "upload.csv",
        file_sha256=file_sha256,
        status="validated",
        row_count=len(rows),
        create_count=create_count,
        update_count=update_count,
        skip_count=skip_count,
        error_count=len(error_lines),
        preview=preview or None,
        created_by=actor.id,
        validated_at=now,
    )
    db.add(batch)
    db.flush()
    for line, action, payload in staged:
        db.add(
            ImportBatchRow(
                batch_id=batch.id,
                line=line,
                action=action,
                payload=payload,
            )
        )
    for error in errors:
        db.add(
            ImportBatchError(
                batch_id=batch.id,
                line=error["line"],
                column=error["column"],
                code=error["code"],
                message=error["message"],
                value=error["value"],
            )
        )
    audit.record(
        db,
        entity="import_batch",
        entity_id=batch.id,
        action="import.validated",
        actor_user_id=actor.id,
        after={
            "batch_id": str(batch.id),
            "dataset": dataset,
            "mode": mode,
            "filename": batch.filename,
            "file_sha256": file_sha256,
            "row_count": batch.row_count,
            "create_count": batch.create_count,
            "update_count": batch.update_count,
            "skip_count": batch.skip_count,
            "error_count": batch.error_count,
        },
        request_id=request_id,
    )
    db.commit()
    db.refresh(batch)
    return serialize_batch(db, batch)


def list_batches(db: Session, *, limit: int = 20) -> tuple[list[dict[str, Any]], int]:
    """MDA-071: recent import batches, newest first, for batch recovery."""
    safe_limit = max(1, min(int(limit), 100))
    total = int(db.scalar(select(func.count(ImportBatch.id))) or 0)
    rows = db.scalars(
        select(ImportBatch)
        .order_by(ImportBatch.created_at.desc(), ImportBatch.id.desc())
        .limit(safe_limit)
    ).all()
    creator_ids = {row.created_by for row in rows}
    creators: dict[uuid.UUID, str] = {}
    if creator_ids:
        creators = {
            user.id: user.name
            for user in db.scalars(
                select(User).where(User.id.in_(creator_ids))
            ).all()
        }
    items = [
        {
            "id": row.id,
            "dataset": row.dataset,
            "mode": row.mode,
            "filename": row.filename,
            "status": row.status,
            "row_count": row.row_count,
            "create_count": row.create_count,
            "update_count": row.update_count,
            "skip_count": row.skip_count,
            "error_count": row.error_count,
            "created_by": row.created_by,
            "created_by_name": creators.get(row.created_by),
            "created_at": row.created_at,
            "validated_at": row.validated_at,
            "completed_at": row.completed_at,
            "error_message": row.error_message,
        }
        for row in rows
    ]
    return items, total


def get_batch(db: Session, batch_id: uuid.UUID) -> ImportBatch:
    batch = db.get(ImportBatch, batch_id)
    if batch is None:
        raise AppError(
            404,
            "IMPORT_NOT_FOUND",
            "Import batch was not found.",
            title="Import not found",
        )
    return batch


def serialize_batch(db: Session, batch: ImportBatch) -> dict[str, Any]:
    creator = db.get(User, batch.created_by)
    applier = db.get(User, batch.applied_by) if batch.applied_by else None
    error_rows = db.scalars(
        select(ImportBatchError)
        .where(ImportBatchError.batch_id == batch.id)
        .order_by(ImportBatchError.line.asc(), ImportBatchError.created_at.asc())
    ).all()
    staged_rows = db.scalars(
        select(ImportBatchRow)
        .where(ImportBatchRow.batch_id == batch.id)
        .order_by(ImportBatchRow.line.asc())
    ).all()
    result_rows = [
        {
            "line": row.line,
            "action": row.result_status or row.action,
            "reference": str((row.payload or {}).get("reference") or ""),
            "status": "applied" if row.result_status not in (None, "skipped") else "skipped",
            "message": row.result_message,
            "entity_id": row.entity_id,
        }
        for row in staged_rows
        if row.result_status is not None
    ]
    return {
        "id": batch.id,
        "dataset": batch.dataset,
        "mode": batch.mode,
        "filename": batch.filename,
        "file_sha256": batch.file_sha256,
        "status": batch.status,
        "row_count": batch.row_count,
        "create_count": batch.create_count,
        "update_count": batch.update_count,
        "skip_count": batch.skip_count,
        "error_count": batch.error_count,
        "created_by": batch.created_by,
        "created_by_name": creator.name if creator is not None else None,
        "applied_by": batch.applied_by,
        "applied_by_name": applier.name if applier is not None else None,
        "created_at": batch.created_at,
        "validated_at": batch.validated_at,
        "started_at": batch.started_at,
        "completed_at": batch.completed_at,
        "error_message": batch.error_message,
        "errors": [
            {
                "line": error.line,
                "column": error.column,
                "code": error.code,
                "message": error.message,
                "value": error.value,
            }
            for error in error_rows
        ],
        "preview": list(batch.preview or []),
        "result_rows": result_rows,
    }


def _batch_audit_summary(batch: ImportBatch) -> dict[str, Any]:
    return {
        "batch_id": str(batch.id),
        "dataset": batch.dataset,
        "mode": batch.mode,
        "filename": batch.filename,
        "file_sha256": batch.file_sha256,
        "status": batch.status,
        "row_count": batch.row_count,
        "create_count": batch.create_count,
        "update_count": batch.update_count,
        "skip_count": batch.skip_count,
        "error_count": batch.error_count,
    }


def queue_batch(db: Session, batch: ImportBatch, *, actor: User) -> ImportBatch:
    batch.status = "queued"
    batch.started_at = None
    batch.completed_at = None
    batch.error_message = None
    batch.applied_by = actor.id
    db.commit()
    db.refresh(batch)
    return batch


def apply_import_batch(
    db: Session,
    batch: ImportBatch,
    *,
    actor: User,
    request_id: str | None = None,
    raise_on_error: bool = True,
) -> ImportBatch:
    """Apply every staged row in one transaction (all-or-nothing)."""

    batch_id = batch.id
    actor_id = actor.id
    batch.status = "running"
    batch.started_at = datetime.now(timezone.utc)
    batch.completed_at = None
    batch.error_message = None
    batch.applied_by = actor.id
    db.flush()
    try:
        rows = db.scalars(
            select(ImportBatchRow)
            .where(ImportBatchRow.batch_id == batch.id)
            .order_by(ImportBatchRow.line.asc())
        ).all()
        row_request_id = f"import:{batch_id}"
        for row in rows:
            payload = row.payload or {}
            if row.action == "skip":
                row.result_status = "skipped"
                row.result_message = payload.get("message", "No changes")
                continue
            if row.action == "create":
                material = inventory_service.create_material(
                    db,
                    MaterialCreate.model_validate(payload["fields"]),
                    actor=actor,
                    request_id=row_request_id,
                    commit=False,
                )
                row.result_status = "created"
                row.result_message = f"Created material {material.code}"
                row.entity_id = str(material.id)
            elif row.action == "update":
                material = inventory_service.update_material(
                    db,
                    uuid.UUID(payload["material_id"]),
                    MaterialUpdate.model_validate(payload["fields"]),
                    actor=actor,
                    request_id=row_request_id,
                    commit=False,
                )
                row.result_status = "updated"
                row.result_message = f"Updated material {material.code}"
                row.entity_id = str(material.id)
            elif row.action == "opening":
                transaction = inventory_service.create_opening_stock(
                    db,
                    OpeningStockCreate.model_validate(payload["fields"]),
                    actor=actor,
                    request_id=row_request_id,
                    commit=False,
                )
                quantity = payload["fields"]["quantity"]
                row.result_status = "opening_posted"
                row.result_message = (
                    f"Opening posted: {quantity} at "
                    f"{payload.get('location_code', 'location')}"
                )
                row.entity_id = str(transaction.id)
            else:
                raise ValueError(f"Unknown import row action {row.action!r}")
            db.flush()
        batch.status = "completed"
        batch.completed_at = datetime.now(timezone.utc)
        audit.record(
            db,
            entity="import_batch",
            entity_id=batch.id,
            action="import.completed",
            actor_user_id=actor.id,
            after=_batch_audit_summary(batch),
            request_id=request_id,
        )
        db.commit()
        db.refresh(batch)
        return batch
    except Exception as exc:  # noqa: BLE001 - whole-batch rollback path
        db.rollback()
        failed = db.get(ImportBatch, batch_id)
        if failed is not None:
            failed.status = "failed"
            failed.error_message = f"{type(exc).__name__}: {exc}"[:2000]
            failed.completed_at = datetime.now(timezone.utc)
            failed.applied_by = actor.id
            audit.record(
                db,
                entity="import_batch",
                entity_id=failed.id,
                action="import.failed",
                actor_user_id=actor_id,
                after={
                    **_batch_audit_summary(failed),
                    "error": failed.error_message,
                },
                request_id=request_id,
            )
            db.commit()
        if not raise_on_error:
            return failed  # type: ignore[return-value]
        detail = getattr(exc, "detail", None) or f"Import failed and was rolled back: {exc}"
        raise AppError(
            409,
            "IMPORT_APPLY_FAILED",
            str(detail),
            title="Import apply failed",
            allowed_actions=["retry_import", "upload_new_batch"],
        ) from None


def run_import_apply_in_session(
    session_factory,
    batch_id: uuid.UUID,
    actor_id: uuid.UUID,
    request_id: str | None = None,
) -> None:
    """Background worker for >1,000-row batches; applies in one transaction."""

    with session_factory() as db:
        batch = db.get(ImportBatch, batch_id)
        actor = db.get(User, actor_id)
        if batch is None or actor is None or batch.status != "queued":
            return
        apply_import_batch(
            db,
            batch,
            actor=actor,
            request_id=request_id,
            raise_on_error=False,
        )


def errors_csv(db: Session, batch: ImportBatch) -> str:
    errors = db.scalars(
        select(ImportBatchError)
        .where(ImportBatchError.batch_id == batch.id)
        .order_by(ImportBatchError.line.asc(), ImportBatchError.created_at.asc())
    ).all()
    return _render_csv(
        ["line", "column", "code", "message"],
        [
            [error.line, error.column, error.code, error.message]
            for error in errors
        ],
    )


def result_csv(db: Session, batch: ImportBatch) -> str:
    rows = db.scalars(
        select(ImportBatchRow)
        .where(ImportBatchRow.batch_id == batch.id)
        .order_by(ImportBatchRow.line.asc())
    ).all()
    return _render_csv(
        ["line", "action", "reference", "status", "message"],
        [
            [
                row.line,
                row.result_status or row.action,
                str((row.payload or {}).get("reference") or ""),
                "applied" if row.result_status not in (None, "skipped") else "skipped",
                row.result_message or "",
            ]
            for row in rows
            if row.result_status is not None
        ],
    )
