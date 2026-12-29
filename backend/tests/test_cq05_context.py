"""CQW-02 §8.4: quotation context files (Q05 / D-CQW-04/05).

- Field engineers upload ``quotation_note`` files on the ticket and link up
  to 5 at quotation create / draft PATCH.
- Linking rules: own ticket only, ``quotation_note`` only, no duplicates, no
  file already linked to another quotation, max 5.
- File bytes of a linked file are internal context: reporting_manager,
  system_admin and accounts only. Before linking, ticket scope applies
  (view-before-submit). Field / inventory / master-data callers get 403 after
  linking.
- PATCH swaps the set and unlinks dropped files (draft only).
"""
from __future__ import annotations

import io
import uuid

from PIL import Image

from app.db.models import Attachment
from tests.step5_support import in_progress_ticket
from tests.t14_lifecycle_support import (
    accounts_headers,
    ensure_default_rule,
    preparer_headers,
    submit_for_approval,
)
from tests.test_commercial_quotations import (
    MH_GSTIN,
    _configure_seller,
    _create_material,
    _set_centre_tax,
)
from tests.test_commercial_slice_c import _user_headers


def _png(seed: int) -> bytes:
    out = io.BytesIO()
    Image.new(
        "RGB",
        (8, 8),
        ((seed * 23 + 11) % 256, (seed * 47 + 53) % 256, (seed * 71 + 7) % 256),
    ).save(out, format="PNG")
    return out.getvalue()


def _upload(
    client,
    headers,
    ticket_id: str,
    *,
    key: str,
    seed: int = 1,
    kind: str = "quotation_note",
    content: bytes | None = None,
    filename: str | None = None,
    mime: str = "image/png",
):
    return client.post(
        f"/v1/tickets/{ticket_id}/attachments",
        data={"kind": kind},
        files={
            "file": (
                filename or f"note-{seed}.png",
                content if content is not None else _png(seed),
                mime,
            )
        },
        headers={**headers, "Idempotency-Key": key},
    )


def _uploaded_note(client, headers, ticket_id: str, *, key: str, seed: int = 1) -> dict:
    response = _upload(client, headers, ticket_id, key=key, seed=seed)
    assert response.status_code == 201, response.text
    assert response.json()["kind"] == "quotation_note"
    return response.json()


def _field_quote(client, headers, ticket_id: str, material_id: str, *, key: str, **extra):
    return client.post(
        "/v1/quotations",
        json={
            "ticket_id": ticket_id,
            "lines": [
                {"kind": "part", "material_id": material_id, "quantity": 1}
            ],
            **extra,
        },
        headers={**headers, "Idempotency-Key": key},
    )


def _setup_ticket_and_material(client, headers, approved_centre, mobile_headers, *, key: str):
    _configure_seller(client)
    _set_centre_tax(
        client, approved_centre["id"], gstin=MH_GSTIN, state="Maharashtra"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=f"{key}-ticket"
    )
    material = _create_material(
        client,
        headers,
        code=f"{key.upper()}-MAT",
        price=10000,
        key=f"{key}-mat",
    )
    return ticket, material


def test_ticket_visitor_uploads_quotation_note_and_dedupe_returns_200(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq05-upload"
    )
    content = _png(1)
    first = _upload(
        client, mobile_headers, ticket["id"], key="cq05-up-1", content=content,
        filename="visit-note.png",
    )
    assert first.status_code == 201, first.text
    body = first.json()
    assert body["kind"] == "quotation_note"
    assert body["ticket_id"] == ticket["id"]
    assert body["original_filename"] == "visit-note.png"

    duplicate = _upload(
        client, mobile_headers, ticket["id"], key="cq05-up-2", content=content,
        filename="visit-note-copy.png",
    )
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["id"] == body["id"]

    listing = client.get(
        f"/v1/tickets/{ticket['id']}/attachments", headers=mobile_headers
    )
    assert listing.status_code == 200, listing.text
    assert [item["id"] for item in listing.json()] == [body["id"]]


def test_field_links_five_files_at_create_and_sixth_is_refused(
    client, headers, approved_centre, mobile_headers
):
    ticket, material = _setup_ticket_and_material(
        client, headers, approved_centre, mobile_headers, key="cq05-link"
    )
    uploads = [
        _uploaded_note(
            client, mobile_headers, ticket["id"], key=f"cq05-link-up-{n}", seed=n
        )
        for n in range(1, 6)
    ]
    ids = [item["id"] for item in uploads]

    created = _field_quote(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="cq05-link-q",
        description="Site context: replace filter after visit.",
        attachment_ids=ids,
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["description"] == "Site context: replace filter after visit."
    assert len(body["attachments"]) == 5
    assert [item["id"] for item in body["attachments"]] == ids
    for item, uploaded in zip(body["attachments"], uploads):
        assert item["filename"] == uploaded["original_filename"]
        assert item["mime"] == uploaded["mime"]
        assert item["size_bytes"] == uploaded["size_bytes"]
        assert item["created_at"] is not None

    factory = client.app.state.session_factory
    with factory() as db:
        rows = [db.get(Attachment, uuid.UUID(aid)) for aid in ids]
        assert all(row.quotation_id == uuid.UUID(body["id"]) for row in rows)

    # 6 files exceed the schema cap (max_length=5) -> 422 before any rows.
    sixth = _uploaded_note(
        client, mobile_headers, ticket["id"], key="cq05-link-up-6", seed=6
    )
    too_many = _field_quote(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="cq05-link-q6",
        attachment_ids=ids + [sixth["id"]],
    )
    assert too_many.status_code == 422, too_many.text
    assert too_many.json()["code"] == "VALIDATION_FAILED"
    fields = {item["field"] for item in too_many.json()["fields"]}
    assert "attachment_ids" in fields, fields


def test_context_link_validation_rules(
    client, headers, approved_centre, mobile_headers
):
    ticket, material = _setup_ticket_and_material(
        client, headers, approved_centre, mobile_headers, key="cq05-rules"
    )
    other_ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="cq05-rules-2"
    )
    note = _uploaded_note(
        client, mobile_headers, ticket["id"], key="cq05-rules-up-a", seed=11
    )
    second_note = _uploaded_note(
        client, mobile_headers, ticket["id"], key="cq05-rules-up-b", seed=12
    )
    foreign = _uploaded_note(
        client, mobile_headers, other_ticket["id"], key="cq05-rules-up-foreign", seed=13
    )
    evidence = _upload(
        client,
        mobile_headers,
        ticket["id"],
        key="cq05-rules-up-evidence",
        seed=14,
        kind="completion_evidence",
        filename="completion.png",
    )
    assert evidence.status_code == 201, evidence.text

    def _create(ids, key):
        return _field_quote(
            client,
            mobile_headers,
            ticket["id"],
            material["id"],
            key=key,
            attachment_ids=ids,
        )

    def _message(response):
        assert response.status_code == 422, response.text
        assert response.json()["code"] == "VALIDATION_FAILED"
        fields = {item["field"]: item["message"] for item in response.json()["fields"]}
        return fields.get("attachment_ids")

    from_other_ticket = _create([foreign["id"]], "cq05-rules-q-foreign")
    assert _message(from_other_ticket) == "Upload the context file to this ticket first."

    wrong_kind = _create([evidence.json()["id"]], "cq05-rules-q-kind")
    assert _message(wrong_kind) == "Only quotation context files can be linked."

    duplicate = _create([note["id"], note["id"]], "cq05-rules-q-dup")
    assert _message(duplicate) == "The same file is listed twice."

    # Unknown id is treated as not-on-this-ticket.
    unknown = _create([str(uuid.uuid4())], "cq05-rules-q-unknown")
    assert _message(unknown) == "Upload the context file to this ticket first."

    # Already linked to another quotation on the same ticket.
    first = _create([note["id"]], "cq05-rules-q-first")
    assert first.status_code == 201, first.text
    assert [item["id"] for item in first.json()["attachments"]] == [note["id"]]

    already = _create([note["id"]], "cq05-rules-q-already")
    assert _message(already) == "This file is already linked to another quotation."

    # The unrelated file is still linkable to a second quotation.
    second = _create([second_note["id"]], "cq05-rules-q-second")
    assert second.status_code == 201, second.text
    assert [item["id"] for item in second.json()["attachments"]] == [second_note["id"]]


def test_context_content_access_matrix(
    client, headers, approved_centre, mobile_headers, register_user
):
    ticket, material = _setup_ticket_and_material(
        client, headers, approved_centre, mobile_headers, key="cq05-access"
    )
    note = _uploaded_note(
        client, mobile_headers, ticket["id"], key="cq05-access-up", seed=21
    )
    content_url = f"/v1/attachments/{note['id']}/content"
    meta_url = f"/v1/attachments/{note['id']}"

    # Before linking: ticket scope applies (view-before-submit) -> field 200.
    before = client.get(content_url, headers=mobile_headers)
    assert before.status_code == 200, before.text
    assert before.content

    created = _field_quote(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="cq05-access-q",
        attachment_ids=[note["id"]],
    )
    assert created.status_code == 201, created.text

    # After linking: field visitor (even the uploader/visitor) is refused.
    for url in (meta_url, content_url):
        blocked = client.get(url, headers=mobile_headers)
        assert blocked.status_code == 403, (url, blocked.text)
        assert blocked.json()["code"] == "FORBIDDEN"

    _, rm_headers = _user_headers(
        client, register_user, "+919700000931", "Ctx RM", "cq05-rm", ["reporting_manager"]
    )
    _, inv_headers = _user_headers(
        client, register_user, "+919700000932", "Ctx Inv", "cq05-inv", ["inventory_user"]
    )
    _, mda_headers = _user_headers(
        client, register_user, "+919700000933", "Ctx MDA", "cq05-mda", ["master_data_admin"]
    )
    acc_headers = accounts_headers(client)

    for label, ok_headers in (
        ("reporting_manager", rm_headers),
        ("accounts", acc_headers),
        ("system_admin", preparer_headers()),
    ):
        content = client.get(content_url, headers=ok_headers)
        assert content.status_code == 200, (label, content.text)
        assert content.content
        assert content.headers["cache-control"] == "private, no-store"
        assert content.headers["x-content-type-options"] == "nosniff"
        meta = client.get(meta_url, headers=ok_headers)
        assert meta.status_code == 200, (label, meta.text)
        assert meta.json()["id"] == note["id"]

    for label, denied_headers in (
        ("inventory_user", inv_headers),
        ("master_data_admin", mda_headers),
    ):
        denied = client.get(content_url, headers=denied_headers)
        assert denied.status_code == 403, (label, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"


def test_patch_swaps_attachment_ids_on_draft_and_refuses_non_draft(
    client, headers, approved_centre, mobile_headers
):
    ticket, material = _setup_ticket_and_material(
        client, headers, approved_centre, mobile_headers, key="cq05-patch"
    )
    note_a = _uploaded_note(
        client, mobile_headers, ticket["id"], key="cq05-patch-up-a", seed=31
    )
    note_b = _uploaded_note(
        client, mobile_headers, ticket["id"], key="cq05-patch-up-b", seed=32
    )
    created = _field_quote(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="cq05-patch-q",
        description="Initial context",
        attachment_ids=[note_a["id"]],
    )
    assert created.status_code == 201, created.text
    quote_id = created.json()["id"]
    assert [item["id"] for item in created.json()["attachments"]] == [note_a["id"]]

    def _patch(payload, key):
        return client.patch(
            f"/v1/quotations/{quote_id}",
            json=payload,
            headers={**mobile_headers, "Idempotency-Key": key},
        )

    factory = client.app.state.session_factory

    def _quotation_link(attachment_id: str):
        with factory() as db:
            row = db.get(Attachment, uuid.UUID(attachment_id))
            return str(row.quotation_id) if row.quotation_id else None

    swapped = _patch({"attachment_ids": [note_b["id"]]}, "cq05-patch-swap")
    assert swapped.status_code == 200, swapped.text
    assert [item["id"] for item in swapped.json()["attachments"]] == [note_b["id"]]
    assert _quotation_link(note_a["id"]) is None
    assert _quotation_link(note_b["id"]) == quote_id

    # Clearing the context unlinks the remaining file back to ticket scope.
    cleared = _patch({"attachment_ids": []}, "cq05-patch-clear")
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["attachments"] == []
    assert _quotation_link(note_b["id"]) is None

    # Re-linking a previously unlinked file on the same quotation works.
    relinked = _patch({"attachment_ids": [note_a["id"]]}, "cq05-patch-relink")
    assert relinked.status_code == 200, relinked.text
    assert [item["id"] for item in relinked.json()["attachments"]] == [note_a["id"]]
    assert _quotation_link(note_a["id"]) == quote_id

    # Non-draft PATCH with attachment_ids is refused with the existing guard.
    ensure_default_rule(client)
    submit_for_approval(client, quote_id, "cq05-patch-submit")
    refused = _patch({"attachment_ids": [note_b["id"]]}, "cq05-patch-nondraft")
    assert refused.status_code == 409, refused.text
    assert refused.json()["code"] == "QUOTE_NOT_DRAFT"
    assert _quotation_link(note_a["id"]) == quote_id
    assert _quotation_link(note_b["id"]) is None

    # Description on a non-draft is likewise refused by the same guard.
    refused_desc = _patch({"description": "Too late"}, "cq05-patch-nondraft-desc")
    assert refused_desc.status_code == 409, refused_desc.text
    assert refused_desc.json()["code"] == "QUOTE_NOT_DRAFT"
