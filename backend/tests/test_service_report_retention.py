"""R-01: per-version service-report PDF retention."""

from __future__ import annotations

import hashlib
import uuid

from sqlalchemy import select

from app.db.models import ServiceReport, ServiceReportVersion
from tests.conftest import ADMIN_PHONE
from tests.step5_support import (
    complete_ticket,
    in_progress_ticket,
    issue_and_verify_code,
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


def _amend(client, headers, ticket_id: str, *, notes: str, reason: str, key: str):
    return client.post(
        f"/v1/tickets/{ticket_id}/service-report/amend",
        json={"reason": reason, "completion_notes": notes},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": key,
        },
    )


def _download_pdf(client, mobile_headers, ticket_id: str) -> bytes:
    response = client.get(
        f"/v1/tickets/{ticket_id}/service-report/pdf",
        headers=mobile_headers,
        follow_redirects=False,
    )
    assert response.status_code == 200, response.text
    assert response.content.startswith(b"%PDF")
    return response.content


def _versions(client) -> list[ServiceReportVersion]:
    factory = client.app.state.session_factory
    with factory() as db:
        return list(
            db.scalars(
                select(ServiceReportVersion).order_by(ServiceReportVersion.version)
            ).all()
        )


def test_two_amendments_retain_two_version_pdfs(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(
        client, headers, approved_centre["id"], mobile_headers, "retain"
    )
    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key="retain-complete"
    )
    assert completed.status_code == 200, completed.text

    original_pdf = _download_pdf(client, mobile_headers, ticket["id"])
    original_hash = hashlib.sha256(original_pdf).hexdigest()

    first = _amend(
        client,
        headers,
        ticket["id"],
        notes="Corrected: replaced filter, tested scanner output.",
        reason="Corrected action wording after manager review.",
        key="retain-amend-1",
    )
    assert first.status_code == 200, first.text
    assert first.json()["version"] == 2
    assert first.json()["pdf_status"] == "ready"
    second_pdf = _download_pdf(client, mobile_headers, ticket["id"])
    second_hash = hashlib.sha256(second_pdf).hexdigest()
    assert second_hash != original_hash

    rows = _versions(client)
    assert [row.version for row in rows] == [1, 2]
    assert rows[0].pdf_sha256 == original_hash
    assert rows[0].pdf_storage_key
    assert rows[0].pdf_template_version
    assert rows[0].pdf_generated_at is not None

    second = _amend(
        client,
        headers,
        ticket["id"],
        notes="Corrected again: serial photo attached to the report.",
        reason="Second manager review.",
        key="retain-amend-2",
    )
    assert second.status_code == 200, second.text
    assert second.json()["version"] == 3
    assert second.json()["pdf_status"] == "ready"
    third_pdf = _download_pdf(client, mobile_headers, ticket["id"])
    third_hash = hashlib.sha256(third_pdf).hexdigest()
    assert len({original_hash, second_hash, third_hash}) == 3

    rows = _versions(client)
    assert [row.version for row in rows] == [1, 2, 3]
    assert rows[0].pdf_sha256 == original_hash
    assert rows[1].pdf_sha256 == second_hash

    storage = client.app.state.storage
    assert storage.read(rows[0].pdf_storage_key).startswith(b"%PDF")
    assert storage.read(rows[1].pdf_storage_key).startswith(b"%PDF")

    factory = client.app.state.session_factory
    with factory() as db:
        report = db.scalar(
            select(ServiceReport).where(
                ServiceReport.ticket_id == uuid.UUID(ticket["id"])
            )
        )
    assert report is not None
    assert report.version == 3
    assert report.pdf_sha256 == third_hash
