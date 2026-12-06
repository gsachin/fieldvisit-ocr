"""Generic HTTP SMS gateway adapter (D-04 Phase 1 scaffolding).

Gateway contract (vendor-neutral; PD-11 chooses the actual provider/shim):
  POST {SMS_PROVIDER_URL}
  Authorization: Bearer {SMS_PROVIDER_API_KEY}   (omitted when no key set)
  Content-Type: application/json
  {
    "to": "+91...",
    "sender": "ANITAMEDICA",                 (optional sender/DLT id)
    "template_key": "verification_code_customer",
    "message": "rendered text with the code inlined",
    "variables": {"code": "...", "ticket_code": "...", "expires_at": "..."}
  }
Response: any 2xx; JSON body is scanned for a message id under
id/message_id/provider_id/sms_id, else a local id is generated. Non-2xx
raises (the dispatcher converts it to a bounded PROVIDER_ERROR retry);
response bodies are never included in exceptions or logs.

Template registry is deliberately tiny and explicit: unknown template keys
raise instead of sending unreviewed text. DLT/template registration with
the chosen provider remains an operational (PD-11) step.
"""
from __future__ import annotations

import json
import urllib.request
import uuid
from typing import Any, Callable

Transport = Callable[[str, dict[str, str], bytes], tuple[int, bytes]]

MESSAGE_TEMPLATES: dict[str, str] = {
    "verification_code_customer": (
        "Your Anita Medical service verification code is {code}. "
        "Valid until {expires_at}. Please share this code only with the "
        "service engineer visiting your centre{share_suffix}."
    ),
}


class HttpSmsNotificationProvider:
    name = "sms_http"
    supported_templates = set(MESSAGE_TEMPLATES)

    def __init__(
        self,
        base_url: str,
        *,
        api_key: str | None = None,
        sender_id: str = "",
        timeout_seconds: int = 10,
        transport: Transport | None = None,
    ) -> None:
        if not base_url or not base_url.strip():
            raise RuntimeError("SMS_PROVIDER_URL is not configured.")
        self.base_url = base_url.strip()
        self.api_key = (api_key or "").strip()
        self.sender_id = (sender_id or "").strip()
        self.timeout_seconds = timeout_seconds
        if transport is None:
            def transport(url: str, headers: dict[str, str], body: bytes) -> tuple[int, bytes]:
                request = urllib.request.Request(url, data=body, headers=headers, method="POST")
                try:
                    with urllib.request.urlopen(request, timeout=self.timeout_seconds) as response:  # noqa: S310
                        return response.status, response.read()
                except urllib.error.HTTPError as exc:
                    return exc.code, exc.read()

        self._transport = transport

    def render_message(self, template_key: str, payload: dict[str, Any], code: str) -> str:
        template = MESSAGE_TEMPLATES.get(template_key)
        if template is None:
            raise ValueError(f"No SMS template registered for '{template_key}'.")
        return template.format_map(
            {
                "code": code,
                "ticket_code": payload.get("ticket_code") or "",
                "expires_at": payload.get("expires_at") or "",
                "share_suffix": f" for ticket {payload['ticket_code']}" if payload.get("ticket_code") else "",
            }
        )

    def send(
        self,
        *,
        phone: str,
        template_key: str,
        payload: dict[str, Any],
        code: str,
    ) -> str:
        message = self.render_message(template_key, payload, code)
        body_object: dict[str, Any] = {
            "to": phone,
            "template_key": template_key,
            "message": message,
            "variables": {
                "code": code,
                "ticket_code": payload.get("ticket_code"),
                "expires_at": payload.get("expires_at"),
            },
        }
        if self.sender_id:
            body_object["sender"] = self.sender_id
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        status, response_body = self._transport(
            self.base_url, headers, json.dumps(body_object).encode("utf-8")
        )
        if status < 200 or status >= 300:
            raise RuntimeError(f"SMS provider HTTP {status}")
        try:
            parsed = json.loads(response_body.decode("utf-8")) if response_body else {}
        except (ValueError, UnicodeDecodeError):
            parsed = {}
        if isinstance(parsed, dict):
            for key in ("id", "message_id", "provider_id", "sms_id"):
                value = parsed.get(key)
                if isinstance(value, str) and value:
                    return value
                if isinstance(value, int):
                    return str(value)
        return f"sms-{uuid.uuid4()}"
