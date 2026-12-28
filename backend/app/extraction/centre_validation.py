from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Iterable

from app.services.identity import normalize_phone

_NULLISH = {"", "null", "none", "n/a", "na", "unknown", "not available"}
_TOKEN_RE = re.compile(r"[a-z0-9]+")
_DIGITS_RE = re.compile(r"\D+")


@dataclass
class CentreNormalization:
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


def _dedupe(values: Iterable[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        key = re.sub(r"\s+", " ", value).strip().casefold()
        if key and key not in seen:
            seen.add(key)
            result.append(value)
    return result


def _normalized_text(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip().casefold()


def _tokens(value: str) -> set[str]:
    return set(_TOKEN_RE.findall(value.casefold()))


def _grounded(candidate: str | None, ocr_text: str | None, threshold: float = 0.6) -> bool:
    if not candidate:
        return True
    if not ocr_text:
        return True
    if _normalized_text(candidate) in _normalized_text(ocr_text):
        return True
    candidate_tokens = _tokens(candidate)
    if not candidate_tokens:
        return False
    source_tokens = _tokens(ocr_text)
    overlap = len(candidate_tokens & source_tokens) / len(candidate_tokens)
    return overlap >= threshold


def _digits(value: str) -> str:
    return _DIGITS_RE.sub("", value)


def _normalize_pin(value: Any, notes: "_Notes", ocr_text: str | None) -> str | None:
    cleaned = _clean(value)
    if not cleaned:
        return None
    compact = re.sub(r"[\s-]", "", cleaned)
    if not compact.isdigit():
        notes.fix("Removed a PIN that contained non-numeric characters.")
        notes.warn("PIN code must contain only digits (0-9).")
        return None
    digits = compact
    if len(digits) != 6:
        notes.fix("Removed a PIN that was not six digits.")
        notes.warn(f"PIN code must be exactly 6 digits (got {len(digits)} digits).")
        return None
    if digits.startswith("0"):
        notes.fix("Removed a PIN that started with 0.")
        notes.warn("PIN code must start with a digit from 1 to 9.")
        return None
    if ocr_text and digits not in _digits(ocr_text):
        notes.warn("PIN was not clearly printed; please confirm.")
    return digits


class _Notes:
    def __init__(self) -> None:
        self.warnings: list[str] = []
        self.auto_fixes: list[str] = []

    def warn(self, message: str) -> None:
        if message not in self.warnings:
            self.warnings.append(message)

    def fix(self, message: str) -> None:
        if message not in self.auto_fixes:
            self.auto_fixes.append(message)


def _normalize_phones(values: Iterable[str], notes: _Notes, ocr_text: str | None) -> list[str]:
    phones: list[str] = []
    seen: set[str] = set()
    for raw in values:
        for part in re.split(r"[\n,;|/]+", raw):
            text = part.strip()
            if not text:
                continue
            try:
                phone = normalize_phone(text)
            except ValueError:
                notes.fix("Removed a phone number that did not look valid.")
                continue
            key = _digits(phone)
            if key in seen:
                continue
            seen.add(key)
            phones.append(phone)
            if ocr_text and key[-10:] not in _digits(ocr_text):
                notes.warn("A phone number was not clearly printed; please confirm it.")
    return phones


def _missing_fields(data: dict[str, Any], mandatory: set[str]) -> list[str]:
    address = data.get("address") or {}

    def present(field: str) -> bool:
        if field.startswith("address."):
            return bool(address.get(field.split(".", 1)[1]))
        return bool(data.get(field))

    return [field for field in sorted(mandatory) if not present(field)]


def normalize_centre(
    raw: dict[str, Any],
    ocr_text: str | None,
    mandatory_fields: set[str] | None = None,
) -> CentreNormalization:
    if not isinstance(raw, dict):
        raise ValueError("Model output must be a JSON object.")

    notes = _Notes()
    for item in _as_list(raw.get("warnings")):
        text = _clean(item)
        if text:
            notes.warn(text)

    centre_name = _clean(raw.get("centre_name"))
    if centre_name and not _grounded(centre_name, ocr_text, threshold=0.5):
        notes.warn("Centre name was not clearly printed; please confirm it.")

    owner_name = _clean(raw.get("owner_name"))
    if owner_name and not _grounded(owner_name, ocr_text, threshold=0.6):
        notes.warn("Owner name was not clearly printed; please confirm it.")
        owner_name = None

    contact_name = _clean(raw.get("contact_name"))
    if contact_name and not _grounded(contact_name, ocr_text, threshold=0.6):
        notes.warn("Contact name was not clearly printed; please confirm it.")
        contact_name = None

    phones = _normalize_phones(_as_list(raw.get("phones")), notes, ocr_text)

    services: list[str] = []
    for raw_service in _as_list(raw.get("services")):
        service = _clean(raw_service)
        if not service:
            continue
        if _grounded(service, ocr_text, threshold=0.7):
            services.append(service)
        else:
            notes.fix("Removed a service that was not clearly printed.")
    services = _dedupe(services)

    working_hours = _clean(raw.get("working_hours"))
    if working_hours and not _grounded(working_hours, ocr_text, threshold=0.6):
        notes.warn("Working hours were not clearly printed; please confirm them.")
        working_hours = None

    centre_code = _clean(raw.get("centre_code"))
    if centre_code and not _grounded(centre_code, ocr_text, threshold=0.7):
        notes.warn("Centre code was not clearly printed; please confirm it.")
        centre_code = None

    raw_address = raw.get("address") if isinstance(raw.get("address"), dict) else {}
    address: dict[str, str | None] = {}
    for field in (
        "line1",
        "line2",
        "locality",
        "district",
        "state",
        "pin",
        "post_office",
        "post_office_name",
    ):
        value = _clean(raw_address.get(field))
        if field == "pin":
            value = _normalize_pin(value, notes, ocr_text)
        elif value and not _grounded(value, ocr_text, threshold=0.6):
            notes.warn(f"{field.replace('_', ' ').title()} was not clearly printed; please confirm it.")
        address[field] = value
    if not address.get("post_office") and address.get("post_office_name"):
        address["post_office"] = address["post_office_name"]

    visit_date = _clean(raw.get("visit_date"))

    data: dict[str, Any] = {
        "centre_name": centre_name,
        "owner_name": owner_name,
        "contact_name": contact_name,
        "phones": phones,
        "services": services,
        "working_hours": working_hours,
        "centre_code": centre_code,
        "address": address,
        "visit_date": visit_date,
    }

    mandatory = mandatory_fields or {
        "centre_name",
        "phones",
        "address.line1",
        "address.pin",
        "address.district",
    }
    return CentreNormalization(
        data=data,
        warnings=notes.warnings,
        auto_fixes=notes.auto_fixes,
        missing_fields=_missing_fields(data, mandatory),
    )
