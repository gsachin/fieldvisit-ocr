from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

_NULLISH = {"", "null", "none", "n/a", "na", "unknown", "not available", "not visible"}
_TOKEN_RE = re.compile(r"[a-z0-9]+")

MANDATORY_FIELDS = ("make", "model", "serial_number")


@dataclass
class NameplateNormalization:
    data: dict[str, Any]
    warnings: list[str] = field(default_factory=list)
    auto_fixes: list[str] = field(default_factory=list)
    missing_fields: list[str] = field(default_factory=list)


def _clean(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        value = str(value)
    value = re.sub(r"\s+", " ", value).strip(" .:-")
    if value.casefold() in _NULLISH:
        return None
    return value or None


def _as_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [value]
    if isinstance(value, (list, tuple, set)):
        return [str(item) for item in value if item is not None]
    return [str(value)]


def _normalized(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip().casefold()


def _tokens(value: str) -> set[str]:
    return set(_TOKEN_RE.findall(value.casefold()))


def _grounded(value: str, ocr_text: str | None, threshold: float = 0.6) -> bool:
    if not ocr_text:
        return True
    if _normalized(value) in _normalized(ocr_text):
        return True
    candidate_tokens = _tokens(value)
    if not candidate_tokens:
        return False
    source_tokens = _tokens(ocr_text)
    return len(candidate_tokens & source_tokens) / len(candidate_tokens) >= threshold


def normalize_nameplate(raw: dict[str, Any], ocr_text: str | None) -> NameplateNormalization:
    if not isinstance(raw, dict):
        raise ValueError("Model output must be a JSON object.")

    warnings: list[str] = []
    fixes: list[str] = []

    def warn(message: str) -> None:
        if message not in warnings:
            warnings.append(message)

    def fix(message: str) -> None:
        if message not in fixes:
            fixes.append(message)

    for item in _as_list(raw.get("warnings")):
        text = _clean(item)
        if text:
            warn(text)

    labels = {
        "make": "Make",
        "model": "Model",
        "serial_number": "Serial number",
        "equipment_type": "Equipment type",
    }
    data: dict[str, Any] = {}
    for field_name, label in labels.items():
        value = _clean(raw.get(field_name))
        if value and not _grounded(value, ocr_text):
            # A serial or model number is operationally important, so a value
            # the OCR does not support is dropped rather than presented as fact.
            fix(f"Removed a {label.lower()} that was not clearly printed.")
            warn(f"{label} was not clearly printed; enter it manually or retake the photo.")
            value = None
        data[field_name] = value

    data["warnings"] = warnings
    missing = [name for name in MANDATORY_FIELDS if not data.get(name)]
    return NameplateNormalization(
        data=data,
        warnings=warnings,
        auto_fixes=fixes,
        missing_fields=missing,
    )
