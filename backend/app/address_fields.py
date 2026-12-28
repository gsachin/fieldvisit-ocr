"""T7/WEB-01: one canonical Post Office value over the legacy field pair.

Addresses historically carry ``post_office`` and ``post_office_name``. Writes
go to ``post_office`` (legacy clients sending only ``post_office_name`` are
normalised into it) and reads prefer ``post_office`` with a fallback to
``post_office_name``. Both API fields remain accepted for older app versions.
"""
from __future__ import annotations


def normalize_pin(value: object) -> str | None:
    """Trim a PIN value; blank/None becomes None."""
    if isinstance(value, str):
        cleaned = value.strip()
        return cleaned or None
    return None


def pin_validation_error(value: object, *, required: bool = False) -> str | None:
    """Specific Indian PIN code structure error, or None when valid/blank.

    A PIN code is exactly six numeric digits and cannot start with 0
    (India Post PIN zones are 1-9).
    """
    pin = normalize_pin(value)
    if pin is None:
        return "PIN code is required." if required else None
    if any(not ("0" <= char <= "9") for char in pin):
        return "PIN code must contain only digits (0-9)."
    if len(pin) != 6:
        return f"PIN code must be exactly 6 digits (currently {len(pin)})."
    if pin.startswith("0"):
        return "PIN code must start with a digit from 1 to 9."
    return None


def post_office_value(post_office: object, post_office_name: object) -> str | None:
    """Return the canonical post office name, preferring post_office."""
    if isinstance(post_office, str) and post_office.strip():
        return post_office
    if isinstance(post_office_name, str) and post_office_name.strip():
        return post_office_name
    return None


def normalize_address_values(values: dict[str, object]) -> dict[str, object]:
    """Copy a legacy post_office_name into an empty post_office.

    Used for reads (fallback display) and writes (old clients that still send
    only post_office_name). Other keys, including post_office_name, are kept.
    """
    normalized = dict(values)
    canonical = post_office_value(
        normalized.get("post_office"), normalized.get("post_office_name")
    )
    current = normalized.get("post_office")
    if canonical is not None and not (
        isinstance(current, str) and current.strip()
    ):
        normalized["post_office"] = canonical
    return normalized
