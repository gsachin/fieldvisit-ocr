"""T7/WEB-01: one canonical Post Office value over the legacy field pair.

Addresses historically carry ``post_office`` and ``post_office_name``. Writes
go to ``post_office`` (legacy clients sending only ``post_office_name`` are
normalised into it) and reads prefer ``post_office`` with a fallback to
``post_office_name``. Both API fields remain accepted for older app versions.
"""
from __future__ import annotations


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
