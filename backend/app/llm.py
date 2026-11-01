from __future__ import annotations

import json
import logging
import re
from typing import Any

import httpx

from app.config import Settings
from app.prompt import build_messages
from app.schemas import CUSTOMER_SCHEMA, CustomerData
from app.validation import normalize_customer

logger = logging.getLogger("anita.llm")


class UpstreamError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


class UpstreamTimeout(Exception):
    pass


class ModelOutputError(Exception):
    pass


def parse_json_object(text: str) -> dict[str, Any]:
    """Find the first JSON object in a model response.

    Handles Markdown fences and short preambles, which small local models
    still produce even when asked for JSON only.
    """

    if not isinstance(text, str) or not text.strip():
        raise ValueError("Empty model response.")

    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)

    decoder = json.JSONDecoder()
    for match in re.finditer(r"\{", cleaned):
        try:
            candidate, _ = decoder.raw_decode(cleaned[match.start() :])
        except json.JSONDecodeError:
            continue
        if isinstance(candidate, dict):
            return candidate
    raise ValueError("No JSON object found in model response.")


class LLMClient:
    """OpenAI-compatible client for a local or hosted chat-completions endpoint."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        headers = {"Content-Type": "application/json"}
        if settings.llm_api_key:
            headers["Authorization"] = f"Bearer {settings.llm_api_key}"
        self._client = httpx.AsyncClient(
            base_url=settings.llm_base_url.rstrip("/") + "/",
            headers=headers,
            timeout=httpx.Timeout(settings.llm_timeout_s, connect=5.0),
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def health(self) -> tuple[bool, str]:
        """Cheap reachability check used by /ready and the app's Settings screen."""

        try:
            response = await self._client.get("models", timeout=3.0)
            if response.status_code == 404:
                return True, "reachable (no /models endpoint)"
            response.raise_for_status()
            return True, "ok"
        except httpx.TimeoutException:
            return False, "timeout"
        except httpx.HTTPError as exc:
            return False, type(exc).__name__
        except Exception as exc:  # pragma: no cover - defensive
            return False, type(exc).__name__

    async def warmup(self) -> bool:
        """Load the model before the first field request.

        A cold 3B model can take longer than the per-request timeout. This
        request is best-effort; failure is logged and the API still serves.
        """

        try:
            response = await self._client.post(
                "chat/completions",
                json={
                    "model": self.settings.llm_model,
                    "messages": [{"role": "user", "content": "Reply with OK."}],
                    "temperature": 0,
                    "max_tokens": 1,
                    "stream": False,
                },
                timeout=120.0,
            )
            response.raise_for_status()
            return True
        except Exception as exc:  # pragma: no cover - depends on runtime
            logger.warning("model warmup failed: %s", type(exc).__name__)
            return False

    async def extract(
        self, ocr_text: str, locale: str = "en-IN"
    ) -> tuple[CustomerData, dict[str, int] | None]:
        messages = build_messages(ocr_text, locale)
        raw, usage = await self.complete_json(
            messages,
            schema=CUSTOMER_SCHEMA,
            schema_name="customer_extraction",
        )
        return normalize_customer(raw, ocr_text=ocr_text), usage

    async def complete_json(
        self,
        messages: list[dict[str, str]],
        schema: dict[str, Any] | None = None,
        schema_name: str = "extraction",
    ) -> tuple[dict[str, Any], dict[str, int] | None]:
        """Return one parsed JSON object, with a single repair attempt."""

        active_schema = schema or CUSTOMER_SCHEMA
        raw, usage = await self._generate(messages, active_schema, schema_name)

        try:
            return parse_json_object(raw), usage
        except Exception as first_error:
            logger.warning(
                "model output invalid (%s); attempting one repair",
                type(first_error).__name__,
            )

        repair_messages = [
            *messages,
            {"role": "assistant", "content": raw},
            {
                "role": "user",
                "content": (
                    "Your previous response could not be used. Return exactly one "
                    "JSON object that matches the schema. No prose, no Markdown "
                    "fences, and no extra keys."
                ),
            },
        ]
        repaired, repair_usage = await self._generate(
            repair_messages, active_schema, schema_name
        )
        try:
            data = parse_json_object(repaired)
        except Exception as exc:
            raise ModelOutputError(
                "Model did not return valid structured data after one repair."
            ) from exc
        return data, _merge_usage(usage, repair_usage)

    async def _generate(
        self,
        messages: list[dict[str, str]],
        schema: dict[str, Any] | None = None,
        schema_name: str = "extraction",
    ) -> tuple[str, dict[str, int] | None]:
        if self.settings.structured_mode == "json_schema":
            modes = ["json_schema", "json_object", "none"]
        elif self.settings.structured_mode == "json_object":
            modes = ["json_object", "none"]
        else:
            modes = ["none"]

        active_schema = schema or CUSTOMER_SCHEMA
        last_error: Exception | None = None
        for mode in modes:
            try:
                response = await self._post(
                    messages, mode, active_schema, schema_name
                )
                return _extract_content(response), _extract_usage(response)
            except httpx.HTTPStatusError as exc:
                last_error = exc
                if exc.response.status_code == 400 and mode != modes[-1]:
                    logger.info(
                        "upstream rejected structured mode %s; falling back", mode
                    )
                    continue
                raise UpstreamError(
                    f"Model server returned HTTP {exc.response.status_code}: "
                    f"{exc.response.text[:300]}"
                ) from exc
        raise UpstreamError(f"Model server rejected the request: {last_error}")

    async def _post(
        self,
        messages: list[dict[str, str]],
        mode: str,
        schema: dict[str, Any] | None = None,
        schema_name: str = "extraction",
    ) -> dict[str, Any]:
        active_schema = schema or CUSTOMER_SCHEMA
        payload: dict[str, Any] = {
            "model": self.settings.llm_model,
            "messages": messages,
            "temperature": self.settings.llm_temperature,
            "max_tokens": self.settings.llm_max_tokens,
            "stream": False,
        }

        if mode == "json_schema":
            payload["response_format"] = {
                "type": "json_schema",
                "json_schema": {
                    "name": schema_name,
                    "strict": True,
                    "schema": active_schema,
                },
            }
        elif mode == "json_object":
            payload["response_format"] = {"type": "json_object"}

        if self.settings.vllm_guided_json:
            payload["guided_json"] = active_schema

        try:
            response = await self._client.post("chat/completions", json=payload)
            response.raise_for_status()
            return response.json()
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("The model server timed out.") from exc
        except httpx.HTTPStatusError:
            raise
        except httpx.HTTPError as exc:
            raise UpstreamError(f"Could not reach the model server: {type(exc).__name__}") from exc


def _extract_content(response: dict[str, Any]) -> str:
    choices = response.get("choices") or []
    if not choices:
        raise ModelOutputError("Model response has no choices.")
    message = choices[0].get("message") or {}
    content = message.get("content")
    if isinstance(content, list):
        content = "".join(
            part.get("text", "")
            for part in content
            if isinstance(part, dict) and part.get("type") in (None, "text")
        )
    if not isinstance(content, str) or not content.strip():
        raise ModelOutputError("Model returned empty content.")
    return content


def _extract_usage(response: dict[str, Any]) -> dict[str, int] | None:
    usage = response.get("usage")
    if not isinstance(usage, dict):
        return None
    kept = {
        key: value
        for key, value in usage.items()
        if key in {"prompt_tokens", "completion_tokens", "total_tokens"}
        and isinstance(value, int)
    }
    return kept or None


def _merge_usage(
    first: dict[str, int] | None, second: dict[str, int] | None
) -> dict[str, int] | None:
    if first is None:
        return second
    if second is None:
        return first
    return {key: first.get(key, 0) + second.get(key, 0) for key in first.keys() | second.keys()}
