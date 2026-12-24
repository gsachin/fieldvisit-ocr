"""G07 / MDA-144: material duplicate conflicts identify the field and record."""

from __future__ import annotations

from tests.conftest import ADMIN_PHONE, SERVICE_KEY

ADMIN_HEADERS = {
    "X-Service-Key": SERVICE_KEY,
    "X-Actor-Phone": ADMIN_PHONE,
}


def _actor(client, register_user, grant_role, key: str) -> None:
    register_user(phone=ADMIN_PHONE, name="G07 Material Admin", key=key)
    grant_role(ADMIN_PHONE, "inventory_user")


def _create(client, key: str, **overrides):
    body = {
        "code": f"G07-{key}",
        "name": f"Part {key}",
        "unit": "pcs",
        **overrides,
    }
    return client.post(
        "/v1/materials",
        json=body,
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )


def _fields(response) -> dict[str, str]:
    return {
        item["field"]: item["message"] for item in response.json().get("fields", [])
    }


def test_create_duplicate_conflicts_include_field_and_existing_material(
    client, register_user, grant_role
):
    _actor(client, register_user, grant_role, "g07-dup-admin-1")
    first = _create(
        client,
        "first",
        code="G07-FIRST",
        barcode="G07-BC-1",
        part_number="G07-PN-1",
    )
    assert first.status_code == 201, first.text
    first_row = first.json()

    duplicate_code = _create(client, "code", code="g07-first")
    assert duplicate_code.status_code == 409, duplicate_code.text
    body = duplicate_code.json()
    assert body["code"] == "MATERIAL_ALREADY_EXISTS"
    assert "G07-FIRST" in body["detail"]
    fields = _fields(duplicate_code)
    assert "G07-FIRST" in fields["code"]
    assert fields["existing_material_id"] == first_row["id"]
    assert fields["existing_material_code"] == "G07-FIRST"

    duplicate_barcode = _create(
        client, "barcode", code="G07-BC-DUP", barcode="g07bc1"
    )
    assert duplicate_barcode.status_code == 409, duplicate_barcode.text
    assert duplicate_barcode.json()["code"] == "BARCODE_DUPLICATE"
    bc_fields = _fields(duplicate_barcode)
    assert "G07-FIRST" in bc_fields["barcode"]
    assert bc_fields["existing_material_id"] == first_row["id"]
    assert bc_fields["existing_material_code"] == "G07-FIRST"

    duplicate_part = _create(
        client, "part", code="G07-PN-DUP", part_number="  G07-PN-1  "
    )
    assert duplicate_part.status_code == 409, duplicate_part.text
    assert duplicate_part.json()["code"] == "PART_NUMBER_DUPLICATE"
    pn_fields = _fields(duplicate_part)
    assert "G07-FIRST" in pn_fields["part_number"]
    assert pn_fields["existing_material_id"] == first_row["id"]
    assert pn_fields["existing_material_code"] == "G07-FIRST"


def test_update_duplicate_conflicts_include_field_and_existing_material(
    client, register_user, grant_role
):
    _actor(client, register_user, grant_role, "g07-dup-admin-2")
    first = _create(
        client,
        "first",
        code="G07-U-FIRST",
        barcode="G07-UBC1",
        part_number="G07-UPN1",
    )
    assert first.status_code == 201, first.text
    first_row = first.json()
    second = _create(client, "second", code="G07-U-SECOND")
    assert second.status_code == 201, second.text
    second_id = second.json()["id"]

    patch_barcode = client.patch(
        f"/v1/materials/{second_id}",
        json={"barcode": "G07-UBC1"},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "g07-dup-patch-bc"},
    )
    assert patch_barcode.status_code == 409, patch_barcode.text
    assert patch_barcode.json()["code"] == "BARCODE_DUPLICATE"
    bc_fields = _fields(patch_barcode)
    assert "G07-U-FIRST" in bc_fields["barcode"]
    assert bc_fields["existing_material_id"] == first_row["id"]
    assert bc_fields["existing_material_code"] == "G07-U-FIRST"

    patch_part = client.patch(
        f"/v1/materials/{second_id}",
        json={"part_number": "G07-UPN1"},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "g07-dup-patch-pn"},
    )
    assert patch_part.status_code == 409, patch_part.text
    assert patch_part.json()["code"] == "PART_NUMBER_DUPLICATE"
    pn_fields = _fields(patch_part)
    assert "G07-U-FIRST" in pn_fields["part_number"]
    assert pn_fields["existing_material_id"] == first_row["id"]
    assert pn_fields["existing_material_code"] == "G07-U-FIRST"
