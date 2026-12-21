"""Reviewed SMS notification templates (R-06 / BR-22).

Every ``notifications.enqueue`` call must use one of these keys. Adding a new
key here is the review point for customer-facing copy; the providers advertise
``supported_templates = set(MESSAGE_TEMPLATES)`` so no enqueued row is left in
the outbox because a dispatcher cannot render it.

Real provider/DLT registration remains PD-11 operational work; these messages
are the vendor-neutral contract used by the HTTP adapter and the log provider.
"""
from __future__ import annotations

from typing import Any

VERIFICATION_CODE_TEMPLATE = "verification_code_customer"

# Only this template carries a one-time code + ciphertext. Everything else is
# rendered from the outbox payload.
VERIFICATION_TEMPLATES = {VERIFICATION_CODE_TEMPLATE}

MESSAGE_TEMPLATES: dict[str, str] = {
    "verification_code_customer": (
        "Your Anita Medical service verification code is {code}. "
        "Valid until {expires_at}. Please share this code only with the "
        "service engineer visiting your centre{share_suffix}."
    ),
    "verification_code_ready": (
        "Anita Medical: verification code for ticket {ticket_code} is ready "
        "to show to the owner. Valid until {expires_at}."
    ),
    "ticket_submitted": "Anita Medical: ticket {ticket_code} was submitted.",
    "ticket_draft": "Anita Medical: ticket {ticket_code} was created.",
    "ticket_in_progress": (
        "Anita Medical: work has started on ticket {ticket_code}."
    ),
    "ticket_pending_approval": (
        "Anita Medical: ticket {ticket_code} is waiting for manager approval."
    ),
    "ticket_approval_required": (
        "Anita Medical: ticket {ticket_code} is waiting for manager approval."
    ),
    "ticket_approved": "Anita Medical: ticket {ticket_code} was approved.",
    "ticket_awaiting_information": (
        "Anita Medical: ticket {ticket_code} needs more information before "
        "work can continue."
    ),
    "ticket_returned": (
        "Anita Medical: ticket {ticket_code} needs more information before "
        "work can continue."
    ),
    "ticket_cancelled": "Anita Medical: ticket {ticket_code} was cancelled.",
    "ticket_rejected": "Anita Medical: ticket {ticket_code} was rejected.",
    "ticket_completed": (
        "Anita Medical: ticket {ticket_code} is complete. Thank you."
    ),
    "ticket_outcome_recorded": (
        "Anita Medical: an outcome was recorded for ticket {ticket_code}."
    ),
    "material_pending_approval": (
        "Anita Medical: material {material_code} ({quantity} {unit})"
        "{ticket_context}{location_context} needs approval."
    ),
    # MW-10: routed approval notifications.
    "material_approval_reminder": (
        "Anita Medical: reminder — material {material_code} ({quantity} {unit})"
        "{ticket_context}{location_context} is still waiting for approval."
    ),
    "material_approval_escalation": (
        "Anita Medical: escalation — material {material_code} ({quantity} {unit})"
        "{ticket_context}{location_context} has been waiting for approval for "
        "more than {hours} hours."
    ),
    "material_proposal_submitted": (
        "Anita Medical: your material proposal {material_code} "
        "({quantity} {unit}){ticket_context} was submitted for approval."
    ),
    "material_approved": (
        "Anita Medical: your material request was approved."
    ),
    "material_rejected": (
        "Anita Medical: your material request was rejected: {reason}"
    ),
    # MW-07: negative-stock overrides are broadcast to inventory controllers
    # and system admins (excluding the approving actor and submitter).
    "material_negative_override": (
        "Anita Medical: negative stock approved for {material_code} "
        "({quantity} {unit}) at {location}: {reason}"
    ),
    "centre_proposal_pending": (
        "Anita Medical: your centre change request is pending review."
    ),
    "centre_proposal_approved": (
        "Anita Medical: your centre change request was approved."
    ),
    "centre_proposal_rejected": (
        "Anita Medical: your centre change request was rejected."
    ),
    "centre_proposal_returned": (
        "Anita Medical: your centre change request was returned for correction."
    ),
    "feedback_thanks": (
        "Anita Medical: thank you for your feedback about ticket {ticket_code}."
    ),
    "brochure": (
        "Anita Medical: your service brochure is available from the team."
    ),
    # R-03: centre primary-contact verification. This template carries a code
    # and is delivered only to the phone being verified.
    "centre_contact_code": (
        "Your Anita Medical contact verification code is {code}. "
        "Valid until {expires_at}. Do not share it."
    ),
    "centre_contact_verified": (
        "Anita Medical: this number is now the verified contact for your centre."
    ),
    # FR-021a: queue coverage for intake and owner-verification outcomes.
    "submission_received": (
        "Anita Medical: we received your {kind} submission and the team will "
        "review it shortly."
    ),
    "verification_failed": (
        "Anita Medical: the owner code for ticket {ticket_code} did not match. "
        "Try again or issue a new code."
    ),
}

# Templates whose payload carries a one-time code in outbox ciphertext. Ticket
# verification rows additionally have a VerificationCode record; centre contact
# rows resolve to a CentreContactVerification by `code_reference`.
CODE_TEMPLATES: set[str] = {
    VERIFICATION_CODE_TEMPLATE,
    "centre_contact_code",
}


class _SafeValues(dict[str, Any]):
    """Leave an unknown placeholder blank instead of failing a paid SMS send."""

    def __missing__(self, key: str) -> str:
        return ""


def render_template(
    template_key: str, payload: dict[str, Any] | None, code: str | None = None
) -> str:
    template = MESSAGE_TEMPLATES.get(template_key)
    if template is None:
        raise ValueError(f"No SMS template registered for '{template_key}'.")
    values = _SafeValues(
        {key: ("" if value is None else value) for key, value in (payload or {}).items()}
    )
    values["code"] = "" if code is None else code
    ticket_code = values.get("ticket_code") or ""
    values.setdefault(
        "share_suffix", f" for ticket {ticket_code}" if ticket_code else ""
    )
    values.setdefault("expires_at", "")
    return template.format_map(values)
