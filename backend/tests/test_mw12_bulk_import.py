"""MW-12 / DEC-06: bulk materials + opening-stock CSV import.

Covers dry-run validation (no business writes), error CSV formula escaping,
all-or-nothing atomic apply, batch idempotency, materials create_only/upsert
with MW-09 lifecycle guards, opening-stock eligibility/preview/duplicates,
failure rollback/retry, >1,000-row async status, file limits and role gates.
"""

from __future__ import annotations

import csv
import io
import time
import uuid

from sqlalchemy import func, select

from app.db.models import (
    AuditLog,
    ImportBatch,
    ImportBatchError,
    Material,
    StockLocation,
)
from app.services import inventory as inventory_service
from tests.conftest import ADMIN_PHONE, FIELD_PHONE
from tests.step5_support import seed_stock, in_progress_ticket
from tests.test_mw13_security import (
    _install_workload,
    _login_existing,
    _register_and_login,
    _service_headers,
    _workload_headers,
)

MDA_PHONE = "+919700000430"
SYSTEM_PHONE = "+919700000431"
INVENTORY_PHONE = "+919700000432"
MANAGER_PHONE = "+919700000433"

MATERIAL_HEADERS = [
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
OPENING_HEADERS = [
    "material_code",
    "location_code",
    "quantity",
    "condition",
    "reason",
    "received_cost_inr",
]


def _csv_bytes(headers: list[str], rows: list[dict[str, str] | list[str]]) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(headers)
    for row in rows:
        if isinstance(row, dict):
            writer.writerow([row.get(header, "") for header in headers])
        else:
            writer.writerow(row)
    return buffer.getvalue().encode("utf-8")


def _material_row(**overrides: str) -> dict[str, str]:
    row = {
        "code": "IMP-MAT-1",
        "name": "Import material",
        "unit": "pcs",
        "description": "",
        "category": "",
        "part_number": "",
        "barcode": "",
        "hsn_sac": "",
        "gst_rate_percent": "",
        "sale_price_inr": "0",
        "chargeable": "false",
        "cost_price_inr": "",
        "minimum_level": "",
        "default_location_code": "",
        "serialised": "false",
        "active": "true",
    }
    row.update(overrides)
    return row


def _opening_row(**overrides: str) -> dict[str, str]:
    row = {
        "material_code": "IMP-OPEN-1",
        "location_code": "IMP-LOC-A",
        "quantity": "10",
        "condition": "",
        "reason": "",
        "received_cost_inr": "",
    }
    row.update(overrides)
    return row


def _users(client, register_user):
    mda_jwt, mda_id = _register_and_login(
        client,
        register_user,
        MDA_PHONE,
        name="MW12 Master Data",
        roles=("master_data_admin",),
        key="mw12-mda",
    )
    system_jwt, system_id = _register_and_login(
        client,
        register_user,
        SYSTEM_PHONE,
        name="MW12 System",
        roles=("system_admin",),
        key="mw12-system",
    )
    inventory_jwt, inventory_id = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW12 Inventory",
        roles=("inventory_user",),
        key="mw12-inventory",
    )
    manager_jwt, manager_id = _register_and_login(
        client,
        register_user,
        MANAGER_PHONE,
        name="MW12 Manager",
        roles=("reporting_manager",),
        key="mw12-manager",
    )
    field_jwt = _login_existing(client, FIELD_PHONE)
    return {
        "mda": (mda_jwt, mda_id),
        "system": (system_jwt, system_id),
        "inventory": (inventory_jwt, inventory_id),
        "manager": (manager_jwt, manager_id),
        "field": field_jwt,
    }


def _location(client, headers, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(client, headers, code: str, *, key: str, **extra):
    body = {"code": code, "name": code, "unit": "pcs", **extra}
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _dry_run(
    client,
    headers,
    *,
    dataset: str,
    content: bytes,
    mode: str = "create_only",
    filename: str = "import.csv",
):
    return client.post(
        "/v1/imports/dry-run",
        data={"dataset": dataset, "mode": mode},
        files={"file": (filename, content, "text/csv")},
        headers=headers,
    )


def _confirm(client, headers, batch_id: str, key: str):
    return client.post(
        f"/v1/imports/{batch_id}/confirm",
        headers={**headers, "Idempotency-Key": key},
    )


def _batch(client, headers, batch_id: str):
    response = client.get(f"/v1/imports/{batch_id}", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_templates_and_role_gates(client, approved_centre, register_user) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    mda_jwt, _ = users["mda"]
    system_jwt, _ = users["system"]
    inventory_jwt, _ = users["inventory"]
    manager_jwt, _ = users["manager"]
    field_jwt = users["field"]

    for dataset, expected_header in (
        ("materials", ",".join(MATERIAL_HEADERS)),
        ("opening_stock", ",".join(OPENING_HEADERS)),
    ):
        template = client.get(
            f"/v1/imports/templates/{dataset}", headers=mda_jwt
        )
        assert template.status_code == 200, template.text
        assert "text/csv" in template.headers["content-type"]
        assert template.text.strip() == expected_header
        assert template.headers.get("Cache-Control") == "private, no-store"
        assert template.headers.get("X-Content-Type-Options") == "nosniff"
        system_template = client.get(
            f"/v1/imports/templates/{dataset}", headers=system_jwt
        )
        assert system_template.status_code == 200, system_template.text

    for headers in (inventory_jwt, manager_jwt, field_jwt):
        denied = client.get("/v1/imports/templates/materials", headers=headers)
        assert denied.status_code == 403, denied.text
        assert denied.json()["code"] == "FORBIDDEN"

    missing_actor = client.get(
        "/v1/imports/templates/materials", headers=_workload_headers()
    )
    assert missing_actor.status_code == 401, missing_actor.text
    assert missing_actor.json()["code"] == "ACTOR_REQUIRED"

    workload_ok = client.get(
        "/v1/imports/templates/materials",
        headers=_workload_headers(MDA_PHONE),
    )
    assert workload_ok.status_code == 200, workload_ok.text

    valid_csv = _csv_bytes(MATERIAL_HEADERS, [_material_row()])
    for headers in (inventory_jwt, manager_jwt, field_jwt):
        denied = _dry_run(client, headers, dataset="materials", content=valid_csv)
        assert denied.status_code == 403, denied.text
    missing_actor_dry = _dry_run(
        client,
        _workload_headers(),
        dataset="materials",
        content=valid_csv,
    )
    assert missing_actor_dry.status_code == 401, missing_actor_dry.text

    unknown_dataset = _dry_run(
        client, mda_jwt, dataset="centres", content=valid_csv
    )
    assert unknown_dataset.status_code == 422, unknown_dataset.text
    assert unknown_dataset.json()["code"] == "IMPORT_DATASET_INVALID"

    for mode in ("CREATE_ONLY", "merge", "upsert"):
        bad_mode = _dry_run(
            client,
            mda_jwt,
            dataset="opening_stock",
            mode=mode,
            content=_csv_bytes(OPENING_HEADERS, [_opening_row()]),
        )
        assert bad_mode.status_code == 422, (mode, bad_mode.text)
        assert bad_mode.json()["code"] == "IMPORT_MODE_INVALID"

    bad_material_mode = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        mode="UPSERT",
        content=valid_csv,
    )
    assert bad_material_mode.status_code == 422, bad_material_mode.text
    assert bad_material_mode.json()["code"] == "IMPORT_MODE_INVALID"


def test_materials_dry_run_confirm_atomic_replay_and_result_csv(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    mda_jwt, mda_id = users["mda"]
    system_jwt, _ = users["system"]
    location = _location(client, mda_jwt, "IMP-STORE", key="imp-store")
    rows = [
        _material_row(
            code="IMP-C1",
            name="Chargeable filter",
            gst_rate_percent="18.5",
            sale_price_inr="150.25",
            chargeable="true",
            cost_price_inr="80.50",
            minimum_level="2.5",
            default_location_code="IMP-STORE",
            hsn_sac="8481",
            part_number="PN-IMP-1",
            barcode="890 7777-0001",
        ),
        _material_row(
            code="IMP-C2",
            name="Non-chargeable part",
            description="Simple part",
            category="Accessories",
            sale_price_inr="0",
            chargeable="false",
            serialised="true",
            active="true",
        ),
        _material_row(code="IMP-C3", name="Default boolean row"),
    ]
    content = _csv_bytes(MATERIAL_HEADERS, rows)
    dry = _dry_run(client, mda_jwt, dataset="materials", content=content)
    assert dry.status_code == 200, dry.text
    batch = dry.json()
    assert batch["status"] == "validated"
    assert batch["dataset"] == "materials"
    assert batch["mode"] == "create_only"
    assert batch["row_count"] == 3
    assert batch["create_count"] == 3
    assert batch["update_count"] == 0
    assert batch["skip_count"] == 0
    assert batch["error_count"] == 0
    assert batch["errors"] == []
    assert batch["created_by"] == mda_id

    # Dry-run writes only batch/audit metadata, never business rows.
    listed = client.get(
        "/v1/materials", params={"q": "IMP-C", "include_inactive": "true"}, headers=mda_jwt
    )
    assert listed.status_code == 200, listed.text
    assert listed.json()["items"] == []
    with client.app.state.session_factory() as db:
        validated_audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "import.validated")
        ).all()
        assert len(validated_audits) == 1
        assert validated_audits[0].after["batch_id"] == batch["id"]

    confirmed = _confirm(client, mda_jwt, batch["id"], "imp-confirm-1")
    assert confirmed.status_code == 200, confirmed.text
    result = confirmed.json()
    assert result["status"] == "completed"
    assert result["create_count"] == 3
    assert len(result["result_rows"]) == 3
    assert {row["action"] for row in result["result_rows"]} == {"created"}
    assert all(row["status"] == "applied" for row in result["result_rows"])

    created = client.get(
        "/v1/materials", params={"q": "IMP-C", "include_inactive": "true"}, headers=mda_jwt
    ).json()["items"]
    by_code = {item["code"]: item for item in created}
    assert set(by_code) == {"IMP-C1", "IMP-C2", "IMP-C3"}
    c1 = by_code["IMP-C1"]
    assert c1["name"] == "Chargeable filter"
    assert c1["chargeable"] is True
    assert c1["unit_price_minor"] == 15025
    assert c1["cost_price_minor"] == 8050
    assert c1["gst_rate_bp"] == 1850
    assert c1["minimum_level"] == 2.5
    assert c1["default_location_id"] == location["id"]
    assert c1["hsn_sac"] == "8481"
    assert c1["part_number"] == "PN-IMP-1"
    assert c1["barcode"] == "89077770001"
    c2 = by_code["IMP-C2"]
    assert c2["chargeable"] is False
    assert c2["unit_price_minor"] == 0
    assert c2["description"] == "Simple part"
    assert c2["category"] == "Accessories"
    assert c2["serialised"] is True
    c3 = by_code["IMP-C3"]
    assert c3["serialised"] is False
    assert c3["active"] is True

    with client.app.state.session_factory() as db:
        created_audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "material.created")
        ).all()
        assert len(created_audits) == 3
        assert all(
            row.request_id == f"import:{batch['id']}" for row in created_audits
        )
        completed = db.scalars(
            select(AuditLog).where(AuditLog.action == "import.completed")
        ).all()
        assert len(completed) == 1
        assert completed[0].after["batch_id"] == batch["id"]
        assert completed[0].after["create_count"] == 3

    # Idempotent replay returns the same completed result and writes nothing.
    replay = _confirm(client, mda_jwt, batch["id"], "imp-confirm-1")
    assert replay.status_code == 200, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"
    assert replay.json()["status"] == "completed"
    assert replay.json()["create_count"] == 3
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(Material)
                .where(Material.code.in_(["IMP-C1", "IMP-C2", "IMP-C3"]))
            )
            == 3
        )
        assert (
            db.scalar(
                select(func.count())
                .select_from(AuditLog)
                .where(AuditLog.action == "import.completed")
            )
            == 1
        )

    # A different idempotency key cannot apply a completed batch again.
    again = _confirm(client, mda_jwt, batch["id"], "imp-confirm-2")
    assert again.status_code == 409, again.text
    assert again.json()["code"] == "IMPORT_ALREADY_APPLIED"

    result_csv = client.get(
        f"/v1/imports/{batch['id']}/result.csv", headers=system_jwt
    )
    assert result_csv.status_code == 200, result_csv.text
    assert result_csv.text.splitlines()[0] == "line,action,reference,status,message"
    assert "created" in result_csv.text
    assert "IMP-C1" in result_csv.text
    errors_csv = client.get(
        f"/v1/imports/{batch['id']}/errors.csv", headers=mda_jwt
    )
    assert errors_csv.status_code == 200
    assert errors_csv.text.strip() == "line,column,code,message"

    # Re-uploading the same materials with create_only reports duplicates.
    duplicate_batch = _dry_run(
        client, mda_jwt, dataset="materials", content=content
    ).json()
    assert duplicate_batch["error_count"] == 3
    assert duplicate_batch["create_count"] == 0
    assert {
        error["code"] for error in duplicate_batch["errors"]
    } == {"MATERIAL_ALREADY_EXISTS"}
    blocked = _confirm(
        client, mda_jwt, duplicate_batch["id"], "imp-confirm-dup"
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "IMPORT_HAS_ERRORS"


def test_validation_errors_error_csv_escaping_and_file_limits(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    mda_jwt, _ = users["mda"]
    rows = [
        _material_row(
            code="IMP-BAD-1",
            gst_rate_percent="18.001",
            sale_price_inr="100",
            chargeable="true",
        ),
        _material_row(
            code="IMP-BAD-2",
            gst_rate_percent="101",
            sale_price_inr="100",
            chargeable="true",
        ),
        _material_row(
            code="IMP-BAD-3",
            sale_price_inr="-5",
            chargeable="true",
        ),
        _material_row(
            code="IMP-BAD-4",
            sale_price_inr="0",
            chargeable="true",
        ),
        _material_row(
            code="IMP-BAD-5",
            sale_price_inr="10",
            chargeable="true",
            default_location_code="NO-SUCH-STORE",
        ),
        _material_row(
            code="IMP-BAD-6",
            name="Formula bool",
            sale_price_inr="10",
            chargeable="=cmd",
        ),
        _material_row(code="IMP-BAD-7", name="", unit=""),
        _material_row(code="IMP-BAD-8", sale_price_inr="10", chargeable="true"),
        _material_row(code="IMP-BAD-8", sale_price_inr="10", chargeable="true"),
        ["IMP-BAD-9", "short row"],
    ]
    content = _csv_bytes(MATERIAL_HEADERS, rows)
    dry = _dry_run(client, mda_jwt, dataset="materials", content=content)
    assert dry.status_code == 200, dry.text
    batch = dry.json()
    assert batch["row_count"] == 10
    assert batch["error_count"] >= 8
    codes = {error["code"] for error in batch["errors"]}
    assert {
        "IMPORT_ROW_INVALID",
        "VALIDATION_FAILED",
        "LOCATION_UNKNOWN",
        "MATERIAL_ALREADY_EXISTS",
    } <= codes
    # Valid first IMP-BAD-8 row is staged; duplicates/errors do not create.
    assert batch["create_count"] == 1

    error_csv = client.get(
        f"/v1/imports/{batch['id']}/errors.csv", headers=mda_jwt
    )
    assert error_csv.status_code == 200, error_csv.text
    assert error_csv.text.splitlines()[0] == "line,column,code,message"
    # Formula-injection prefix is neutralised with a leading apostrophe.
    assert "'=cmd is not a valid boolean" in error_csv.text

    # Invalid header is stored as a batch error, confirm disabled.
    bad_header = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        content=b"code,name,unit\nX,Y,pcs\n",
    )
    assert bad_header.status_code == 200, bad_header.text
    header_batch = bad_header.json()
    assert header_batch["error_count"] == 1
    assert header_batch["errors"][0]["code"] == "IMPORT_HEADER_INVALID"
    assert header_batch["errors"][0]["line"] == 1
    refused = _confirm(client, mda_jwt, header_batch["id"], "imp-header-key")
    assert refused.status_code == 409, refused.text
    assert refused.json()["code"] == "IMPORT_HAS_ERRORS"

    # No locations were auto-created and no materials were written.
    locations = client.get(
        "/v1/stock-locations?include_inactive=true", headers=mda_jwt
    ).json()["items"]
    assert not any(item["code"] == "NO-SUCH-STORE" for item in locations)
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(func.count()).select_from(Material).where(Material.code.like("IMP-BAD-%"))
            )
            == 0
        )

    valid_one = _csv_bytes(MATERIAL_HEADERS, [_material_row(code="IMP-LIMIT")])
    not_csv = _dry_run(
        client, mda_jwt, dataset="materials", content=valid_one, filename="import.txt"
    )
    assert not_csv.status_code == 422, not_csv.text
    assert not_csv.json()["code"] == "IMPORT_FILE_INVALID"

    empty = _dry_run(client, mda_jwt, dataset="materials", content=b"")
    assert empty.status_code == 422, empty.text
    assert empty.json()["code"] == "IMPORT_FILE_EMPTY"

    header_only = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        content=_csv_bytes(MATERIAL_HEADERS, []),
    )
    assert header_only.status_code == 422, header_only.text
    assert header_only.json()["code"] == "IMPORT_FILE_EMPTY"

    too_many = _csv_bytes(
        MATERIAL_HEADERS,
        [_material_row(code=f"IMP-MANY-{index}") for index in range(5001)],
    )
    too_many_resp = _dry_run(
        client, mda_jwt, dataset="materials", content=too_many
    )
    assert too_many_resp.status_code == 422, too_many_resp.text
    assert too_many_resp.json()["code"] == "IMPORT_TOO_MANY_ROWS"

    oversized = b"code,name,unit\n" + (b"x" * (5 * 1024 * 1024 + 10))
    oversized_resp = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        content=oversized,
    )
    assert oversized_resp.status_code == 413, oversized_resp.text
    assert oversized_resp.json()["code"] == "IMPORT_FILE_TOO_LARGE"


def test_upsert_mode_and_lifecycle_guards(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    mda_jwt, _ = users["mda"]
    system_jwt, _ = users["system"]
    location = _location(client, mda_jwt, "IMP-UP-LOC", key="imp-up-loc")
    existing = _material(
        client,
        mda_jwt,
        "IMP-UP-1",
        key="imp-up-1",
        default_location_id=location["id"],
    )
    other = _material(
        client,
        mda_jwt,
        "IMP-UP-OTHER",
        key="imp-up-other",
        barcode="89055550001",
        part_number="PN-UP-OTHER",
    )
    _ = other
    opening = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": existing["id"],
            "location_id": location["id"],
            "quantity": 5,
            "condition": "new",
            "reason": "Opening stock at go-live",
        },
        headers={**system_jwt, "Idempotency-Key": "imp-up-open"},
    )
    assert opening.status_code == 201, opening.text

    # Guard violations surface as row-level dry-run errors in upsert mode.
    guarded_rows = [
        _material_row(
            code="IMP-UP-1",
            name="Updated name",
            unit="box",
            sale_price_inr="0",
            chargeable="false",
            default_location_code="IMP-UP-LOC",
        ),
        _material_row(
            code="IMP-UP-1",
            name="Updated name",
            unit="pcs",
            serialised="true",
            sale_price_inr="0",
            chargeable="false",
            default_location_code="IMP-UP-LOC",
        ),
        _material_row(
            code="IMP-UP-1",
            name="Updated name",
            unit="pcs",
            active="false",
            sale_price_inr="0",
            chargeable="false",
            default_location_code="IMP-UP-LOC",
        ),
    ]
    for index, row in enumerate(guarded_rows):
        result = _dry_run(
            client,
            mda_jwt,
            dataset="materials",
            mode="upsert",
            content=_csv_bytes(MATERIAL_HEADERS, [row]),
        )
        assert result.status_code == 200, result.text
        codes = {error["code"] for error in result.json()["errors"]}
        expected = (
            "MATERIAL_UNIT_LOCKED"
            if index == 0
            else "MATERIAL_SERIALISED_LOCKED"
            if index == 1
            else "MATERIAL_HAS_STOCK"
        )
        assert expected in codes, (index, codes)

    duplicate_barcode = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        mode="upsert",
        content=_csv_bytes(
            MATERIAL_HEADERS,
            [
                _material_row(
                    code="IMP-UP-1",
                    name="Updated name",
                    sale_price_inr="10",
                    chargeable="true",
                    barcode="89055550001",
                    default_location_code="IMP-UP-LOC",
                )
            ],
        ),
    )
    assert duplicate_barcode.status_code == 200, duplicate_barcode.text
    assert "BARCODE_DUPLICATE" in {
        error["code"] for error in duplicate_barcode.json()["errors"]
    }

    # Valid upsert: updates existing permitted fields and creates new code.
    upsert_content = _csv_bytes(
        MATERIAL_HEADERS,
        [
            _material_row(
                code="IMP-UP-1",
                name="Updated name",
                category="Filters",
                sale_price_inr="0",
                chargeable="false",
                minimum_level="3",
                default_location_code="IMP-UP-LOC",
            ),
            _material_row(
                code="IMP-UP-2",
                name="New upsert material",
                sale_price_inr="25",
                chargeable="true",
                default_location_code="IMP-UP-LOC",
            ),
        ],
    )
    dry = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        mode="upsert",
        content=upsert_content,
    )
    assert dry.status_code == 200, dry.text
    batch = dry.json()
    assert batch["create_count"] == 1
    assert batch["update_count"] == 1
    assert batch["error_count"] == 0
    confirmed = _confirm(client, mda_jwt, batch["id"], "imp-upsert-1")
    assert confirmed.status_code == 200, confirmed.text
    actions = {row["reference"]: row["action"] for row in confirmed.json()["result_rows"]}
    assert actions == {"IMP-UP-1": "updated", "IMP-UP-2": "created"}

    fetched = client.get(
        "/v1/materials", params={"q": "IMP-UP-", "include_inactive": "true"}, headers=mda_jwt
    ).json()["items"]
    by_code = {item["code"]: item for item in fetched}
    assert by_code["IMP-UP-1"]["name"] == "Updated name"
    assert by_code["IMP-UP-1"]["category"] == "Filters"
    assert by_code["IMP-UP-1"]["unit"] == "pcs"
    assert by_code["IMP-UP-1"]["minimum_level"] == 3
    assert by_code["IMP-UP-2"]["unit_price_minor"] == 2500
    assert by_code["IMP-UP-2"]["chargeable"] is True

    # Re-upload the unchanged file as upsert -> both rows skip.
    skip_dry = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        mode="upsert",
        content=upsert_content,
    ).json()
    assert skip_dry["skip_count"] == 2
    assert skip_dry["create_count"] == 0
    assert skip_dry["update_count"] == 0
    assert skip_dry["error_count"] == 0
    skip_confirm = _confirm(client, mda_jwt, skip_dry["id"], "imp-upsert-skip")
    assert skip_confirm.status_code == 200, skip_confirm.text
    assert {row["status"] for row in skip_confirm.json()["result_rows"]} == {
        "skipped"
    }
    with client.app.state.session_factory() as db:
        updated_audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "material.updated")
        ).all()
        assert len(updated_audits) == 1


def test_opening_stock_import_eligibility_preview_and_duplicates(
    client, approved_centre, register_user, headers, mobile_headers
) -> None:
    users = _users(client, register_user)
    mda_jwt, _ = users["mda"]
    location = _location(client, mda_jwt, "IMP-LOC-A", key="imp-loc-a")
    other_location = _location(client, mda_jwt, "IMP-LOC-B", key="imp-loc-b")
    material_a = _material(
        client,
        mda_jwt,
        "IMP-OPEN-1",
        key="imp-open-1",
        default_location_id=location["id"],
    )
    material_b = _material(
        client,
        mda_jwt,
        "IMP-OPEN-2",
        key="imp-open-2",
        default_location_id=location["id"],
    )
    serialised = _material(
        client,
        mda_jwt,
        "IMP-OPEN-SER",
        key="imp-open-ser",
        serialised=True,
    )
    inactive = _material(
        client, mda_jwt, "IMP-OPEN-INACT", key="imp-open-inact"
    )
    deactivated = client.patch(
        f"/v1/materials/{inactive['id']}",
        json={"active": False},
        headers={**mda_jwt, "Idempotency-Key": "imp-open-deactivate"},
    )
    assert deactivated.status_code == 200, deactivated.text

    rows = [
        _opening_row(material_code="IMP-OPEN-1", quantity="10"),
        _opening_row(
            material_code="IMP-OPEN-2",
            quantity="5",
            condition="used",
            reason="Opening count verified on site",
            received_cost_inr="250.50",
        ),
        # Duplicate (material, location) pair in the same file.
        _opening_row(material_code="IMP-OPEN-1", quantity="2"),
    ]
    dry = _dry_run(
        client,
        mda_jwt,
        dataset="opening_stock",
        content=_csv_bytes(OPENING_HEADERS, rows),
    )
    assert dry.status_code == 200, dry.text
    batch = dry.json()
    assert batch["row_count"] == 3
    assert batch["create_count"] == 2
    assert batch["error_count"] == 1
    assert batch["errors"][0]["code"] == "IMPORT_DUPLICATE_KEY"
    assert batch["errors"][0]["line"] == 4
    preview = {row["material_code"]: row for row in batch["preview"]}
    assert len(batch["preview"]) == 2
    assert preview["IMP-OPEN-1"]["projected_on_hand"] == 10.0
    assert preview["IMP-OPEN-1"]["reason"] == "Opening stock import"
    assert preview["IMP-OPEN-2"]["projected_on_hand"] == 5.0
    assert preview["IMP-OPEN-2"]["condition"] == "used"

    # Fix the file: duplicate removed -> confirm applies both openings.
    fixed = _csv_bytes(OPENING_HEADERS, rows[:2])
    fixed_batch = _dry_run(
        client, mda_jwt, dataset="opening_stock", content=fixed
    ).json()
    assert fixed_batch["error_count"] == 0
    assert fixed_batch["create_count"] == 2
    confirmed = _confirm(client, mda_jwt, fixed_batch["id"], "imp-open-confirm-1")
    assert confirmed.status_code == 200, confirmed.text
    result = confirmed.json()
    assert result["status"] == "completed"
    assert result["create_count"] == 2
    assert {row["action"] for row in result["result_rows"]} == {"opening_posted"}

    avail_a = client.get(
        "/v1/inventory/availability",
        params={"material_id": material_a["id"], "location_id": location["id"]},
        headers=mda_jwt,
    ).json()["items"][0]
    assert avail_a["on_hand"] == 10
    avail_b = client.get(
        "/v1/inventory/availability",
        params={"material_id": material_b["id"], "location_id": location["id"]},
        headers=mda_jwt,
    ).json()["items"][0]
    assert avail_b["on_hand"] == 5
    with client.app.state.session_factory() as db:
        opening_audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "inventory.opening")
        ).all()
        assert len(opening_audits) == 2
        assert all(
            row.request_id == f"import:{fixed_batch['id']}"
            for row in opening_audits
        )
        snapshots = {
            row.after["material_code"]: row.after
            for row in opening_audits
            if row.after.get("received_cost_price_minor") is not None
        }
        assert snapshots["IMP-OPEN-2"]["received_cost_price_minor"] == 25050

    # Repeating the same opening file as a new batch is rejected per row.
    repeat = _dry_run(
        client, mda_jwt, dataset="opening_stock", content=fixed
    ).json()
    assert repeat["create_count"] == 0
    assert repeat["error_count"] == 2
    assert {
        error["code"] for error in repeat["errors"]
    } == {"OPENING_STOCK_ALREADY_POSTED"}

    # Serialised, inactive, invalid condition/quantity/reason/cost errors.
    invalid_rows = [
        _opening_row(material_code="IMP-OPEN-SER", location_code="IMP-LOC-A"),
        _opening_row(
            material_code="IMP-OPEN-INACT",
            location_code="IMP-LOC-A",
        ),
        _opening_row(
            material_code="IMP-OPEN-2",
            location_code="IMP-LOC-B",
            quantity="0",
            condition="broken",
            reason="short",
            received_cost_inr="-1",
        ),
        _opening_row(
            material_code="IMP-OPEN-2",
            location_code="IMP-LOC-B",
            quantity="1.1234",
        ),
    ]
    invalid = _dry_run(
        client,
        mda_jwt,
        dataset="opening_stock",
        content=_csv_bytes(OPENING_HEADERS, invalid_rows),
    ).json()
    invalid_codes = {error["code"] for error in invalid["errors"]}
    assert "IMPORT_ROW_INVALID" in invalid_codes
    assert "MATERIAL_INACTIVE" in invalid_codes
    assert invalid["create_count"] == 0

    # Pending transaction and prior approved non-opening movement block.
    pending_material = _material(
        client,
        mda_jwt,
        "IMP-OPEN-PEND",
        key="imp-open-pend",
        default_location_id=location["id"],
    )
    pending_proposal = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": pending_material["id"],
            "location_id": location["id"],
            "direction": "increase",
            "quantity": 1,
            "reason": "Physical count correction confirmed by store",
        },
        headers={**mda_jwt, "Idempotency-Key": "imp-open-pend-adj"},
    )
    assert pending_proposal.status_code == 201, pending_proposal.text

    prior_material = _material(
        client,
        mda_jwt,
        "IMP-OPEN-PRIOR",
        key="imp-open-prior",
        default_location_id=location["id"],
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="imp-open-tkt"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        prior_material["id"],
        quantity=3,
        key="imp-open-seed",
    )
    blocked = _dry_run(
        client,
        mda_jwt,
        dataset="opening_stock",
        content=_csv_bytes(
            OPENING_HEADERS,
            [
                _opening_row(
                    material_code="IMP-OPEN-PEND", location_code="IMP-LOC-A"
                ),
                _opening_row(
                    material_code="IMP-OPEN-PRIOR", location_code="IMP-LOC-B"
                ),
            ],
        ),
    ).json()
    assert blocked["create_count"] == 0
    assert blocked["error_count"] == 2
    assert {
        error["code"] for error in blocked["errors"]
    } == {"OPENING_STOCK_ALREADY_POSTED"}
    _ = other_location


def test_apply_failure_rolls_back_and_retries_same_batch(
    client, approved_centre, register_user, monkeypatch
) -> None:
    users = _users(client, register_user)
    mda_jwt, _ = users["mda"]
    content = _csv_bytes(
        MATERIAL_HEADERS,
        [
            _material_row(code="IMP-FAIL-1", name="First", sale_price_inr="0"),
            _material_row(code="IMP-FAIL-2", name="Second", sale_price_inr="0"),
        ],
    )
    dry = _dry_run(client, mda_jwt, dataset="materials", content=content).json()
    assert dry["error_count"] == 0

    original = inventory_service.create_material
    calls = {"count": 0}

    def failing_create(*args, **kwargs):
        calls["count"] += 1
        if calls["count"] == 2:
            raise RuntimeError("injected mid-apply failure")
        return original(*args, **kwargs)

    monkeypatch.setattr(inventory_service, "create_material", failing_create)
    failed = _confirm(client, mda_jwt, dry["id"], "imp-fail-key")
    assert failed.status_code == 409, failed.text
    assert failed.json()["code"] == "IMPORT_APPLY_FAILED"

    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(Material)
                .where(Material.code.in_(["IMP-FAIL-1", "IMP-FAIL-2"]))
            )
            == 0
        )
        batch_row = db.get(ImportBatch, uuid.UUID(dry["id"]))
        assert batch_row is not None
        assert batch_row.status == "failed"
        assert "injected mid-apply failure" in (batch_row.error_message or "")
        failed_audit = db.scalars(
            select(AuditLog).where(AuditLog.action == "import.failed")
        ).all()
        assert len(failed_audit) == 1
        assert failed_audit[0].after["batch_id"] == dry["id"]

    monkeypatch.setattr(inventory_service, "create_material", original)
    retried = _confirm(client, mda_jwt, dry["id"], "imp-fail-key")
    assert retried.status_code == 200, retried.text
    assert retried.json()["status"] == "completed"
    assert retried.json()["create_count"] == 2
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(Material)
                .where(Material.code.in_(["IMP-FAIL-1", "IMP-FAIL-2"]))
            )
            == 2
        )
        assert (
            db.scalar(
                select(func.count())
                .select_from(AuditLog)
                .where(AuditLog.action == "material.created")
            )
            == 2
        )
        assert (
            db.scalar(
                select(func.count())
                .select_from(AuditLog)
                .where(AuditLog.action == "import.completed")
            )
            == 1
        )


def test_async_import_over_1000_rows_completes_atomically(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    mda_jwt, _ = users["mda"]
    rows = [
        _material_row(code=f"IMP-ASYNC-{index:04d}", name=f"Async {index}")
        for index in range(1001)
    ]
    content = _csv_bytes(MATERIAL_HEADERS, rows)
    dry = _dry_run(client, mda_jwt, dataset="materials", content=content)
    assert dry.status_code == 200, dry.text
    batch = dry.json()
    assert batch["row_count"] == 1001
    assert batch["create_count"] == 1001
    assert batch["error_count"] == 0

    confirmed = _confirm(client, mda_jwt, batch["id"], "imp-async-key")
    assert confirmed.status_code in {200, 202}, confirmed.text
    if confirmed.status_code == 202:
        assert confirmed.json()["status"] == "queued"

    # Poll the status endpoint until the background apply reaches a terminal state.
    current = confirmed.json()
    for _ in range(100):
        current = _batch(client, mda_jwt, batch["id"])
        if current["status"] in {"completed", "failed"}:
            break
        time.sleep(0.05)
    assert current["status"] == "completed", current
    assert current["create_count"] == 1001
    assert current["error_count"] == 0
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(Material)
                .where(Material.code.like("IMP-ASYNC-%"))
            )
            == 1001
        )
        assert (
            db.scalar(
                select(func.count())
                .select_from(AuditLog)
                .where(AuditLog.action == "import.completed")
            )
            == 1
        )


def test_recent_batches_list_newest_first_and_role_gated(
    client, approved_centre, register_user
) -> None:
    """MDA-071: recent batches endpoint allows reopening without a URL."""
    _install_workload(client)
    users = _users(client, register_user)
    mda_jwt, mda_id = users["mda"]
    inventory_jwt, _ = users["inventory"]
    manager_jwt, _ = users["manager"]
    field_jwt = users["field"]

    invalid = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        filename="invalid-rows.csv",
        content=_csv_bytes(
            MATERIAL_HEADERS,
            [_material_row(code="", name="")],
        ),
    )
    assert invalid.status_code == 200, invalid.text
    invalid_batch = invalid.json()
    assert invalid_batch["error_count"] > 0

    valid = _dry_run(
        client,
        mda_jwt,
        dataset="materials",
        filename="valid-rows.csv",
        content=_csv_bytes(
            MATERIAL_HEADERS,
            [_material_row(code="IMP-RECENT-1", name="Recent import")],
        ),
    )
    assert valid.status_code == 200, valid.text
    valid_batch = valid.json()

    listing = client.get("/v1/imports?limit=10", headers=mda_jwt)
    assert listing.status_code == 200, listing.text
    body = listing.json()
    assert body["total_count"] == 2
    assert [item["id"] for item in body["items"]] == [
        valid_batch["id"],
        invalid_batch["id"],
    ]
    summary = body["items"][0]
    assert summary["filename"] == "valid-rows.csv"
    assert summary["dataset"] == "materials"
    assert summary["status"] == "validated"
    assert summary["row_count"] == 1
    assert summary["error_count"] == 0
    assert summary["created_by"] == mda_id
    assert summary["created_by_name"] == "MW12 Master Data"
    assert "errors" not in summary
    assert "preview" not in summary
    assert body["items"][1]["error_count"] > 0
    assert body["items"][1]["filename"] == "invalid-rows.csv"

    limited = client.get("/v1/imports?limit=1", headers=mda_jwt)
    assert limited.status_code == 200, limited.text
    assert len(limited.json()["items"]) == 1
    assert limited.json()["total_count"] == 2

    for headers in (inventory_jwt, manager_jwt, field_jwt):
        denied = client.get("/v1/imports", headers=headers)
        assert denied.status_code == 403, denied.text
        assert denied.json()["code"] == "FORBIDDEN"
    assert client.get("/v1/imports?limit=0", headers=mda_jwt).status_code == 422
    assert client.get("/v1/imports?limit=101", headers=mda_jwt).status_code == 422
