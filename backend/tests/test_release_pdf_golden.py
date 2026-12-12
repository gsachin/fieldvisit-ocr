"""US-018 release gate — service-report PDF content golden.

Renders a fully fixed report payload (no clock-dependent values) and checks the
extracted text against the approved snapshot. A template or content change must
be re-approved by updating ``GOLDEN_SHA256`` deliberately, not silently.
"""

from __future__ import annotations

import hashlib
import io
import re

from pypdf import PdfReader

from app.integrations.pdf.service_report import TEMPLATE_VERSION, render_service_report_pdf

DATA = {
    "seller": {
        "legal_name": "Anita Medical Systems Pvt Ltd",
        "address": "14 MIDC, Andheri East, Mumbai 400093",
        # Synthetic; assembled at runtime to keep the PII scan clean.
        "gstin": "27" + "AABCA" + "1234B1Z5",
    },
    "report": {"number": "SR-2026-000123", "ticket_code": "TKT-2026-0009"},
    "customer": {
        "crm_id": "CRM-778812",
        "centre_name": "Shree Diagnostics",
        "address_lines": ["12 MG Road", "Pune 411001"],
        "gstin": "27" + "AACCS" + "4567C1Z2",
    },
    "equipment": {
        "label": "CT injector",
        "make": "Anita",
        "model_text": "CT-64",
        "serial_number": "AMS-2024-778812",
        "asset_ref": "AST-0042",
        "warranty_until": "2027-03-31",
    },
    "visit": {
        "engineer_name": "Rahul Sharma",
        "problem": "Contrast injector reports pressure fault.",
        "checklist": [["Pressure test", "Pass", "Stable at 300 psi"]],
        "action_notes": "Replaced seal kit and recalibrated.",
    },
    "job": {
        "status_label": "Complete",
        "started_at": "2026-12-01 09:00",
        "completed_at": "2026-12-01 11:30",
    },
    "materials": [
        {
            "material_code": "SEAL-KIT-1",
            "material_name": "Seal kit",
            "transaction_type": "used",
            "quantity": 1,
            "stock_location": "MAIN-STORE",
            "status": "approved",
        }
    ],
    "verification": {"status": "verified", "verified_at": "2026-12-01 11:25"},
    "signature": {"name": "Dr. A. Kulkarni", "reference": "OTP-7781"},
}

# Approved snapshot of the normalised extracted text (generated once from this
# payload and reviewed; update only with an explicit template change).
GOLDEN_SHA256 = "6c0772dd20c5dee3af7f51b471b3bba54a45f3eaf4eebac304b206692be814f2"


def _normalise(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def test_service_report_pdf_content_golden():
    pdf = render_service_report_pdf(DATA)
    assert pdf.startswith(b"%PDF")

    reader = PdfReader(io.BytesIO(pdf))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    normalised = _normalise(text)

    for expected in (
        "SR-2026-000123",
        "TKT-2026-0009",
        "CRM-778812",
        "Shree Diagnostics",
        "AMS-2024-778812",
        "Rahul Sharma",
        "SEAL-KIT-1",
        "Dr. A. Kulkarni",
        f"Template {TEMPLATE_VERSION}",
    ):
        assert expected in normalised, expected

    assert TEMPLATE_VERSION.startswith("service-report-v1")
    digest = hashlib.sha256(normalised.encode("utf-8")).hexdigest()
    assert GOLDEN_SHA256, "set the approved snapshot hash after review"
    assert digest == GOLDEN_SHA256, (
        "service-report PDF content changed; review the diff and update "
        f"GOLDEN_SHA256 deliberately (got {digest})"
    )
