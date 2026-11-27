from __future__ import annotations

from app.observability import redact_secret_text


def test_redacts_authorization_bearer_and_named_secrets():
    message = (
        "Authorization: Bearer abc.def.ghi token=not-for-logs "
        "JWT_SECRET=top-secret HMAC secret=hmac-value"
    )
    redacted = redact_secret_text(message)
    assert "abc.def.ghi" not in redacted
    assert "top-secret" not in redacted
    assert "hmac-value" not in redacted
    assert "[REDACTED]" in redacted
