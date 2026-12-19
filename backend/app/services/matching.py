from __future__ import annotations

import math
import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Centre, CentreStatus
from app.api_schemas.centres import MatchRequest
from app.services.identity import normalize_phone

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_LEGAL_SUFFIXES = {"pvt", "ltd", "llp", "private", "limited", "inc", "and"}
_GENERIC_WORDS = {
    "centre",
    "center",
    "clinic",
    "diagnostics",
    "diagnostic",
    "hospital",
    "medical",
    "healthcare",
    "health",
}


def _all_tokens(value: str | None) -> list[str]:
    return _TOKEN_RE.findall((value or "").casefold())


def _display_tokens(value: str | None) -> list[str]:
    return [token for token in _all_tokens(value) if token not in _LEGAL_SUFFIXES]


def _compare_tokens(value: str | None) -> list[str]:
    tokens = [token for token in _all_tokens(value) if token not in _LEGAL_SUFFIXES]
    filtered = [token for token in tokens if token not in _GENERIC_WORDS]
    return filtered or tokens


def _normalized_name(value: str | None) -> str:
    return " ".join(_display_tokens(value))


def _jaccard(left: list[str], right: list[str]) -> float:
    if not left or not right:
        return 0.0
    a, b = set(left), set(right)
    return len(a & b) / len(a | b)


def _phone_digits(value: str) -> str:
    try:
        normalized = normalize_phone(value)
    except ValueError:
        normalized = re.sub(r"\D", "", value or "")
    digits = re.sub(r"\D", "", normalized)
    return digits[-10:] if len(digits) >= 10 else digits


def _candidate_phones(centre: Centre) -> list[str]:
    return [str(value) for value in (centre.phones or [])]


def _distance_metres(
    lat1: float | None,
    lon1: float | None,
    lat2: float | None,
    lon2: float | None,
) -> float | None:
    if None in (lat1, lon1, lat2, lon2):
        return None
    radius = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(a))


def _address_text(centre: Centre) -> str:
    address = centre.address
    if address is None:
        return ""
    parts = [
        address.line1,
        address.line2,
        address.locality,
        address.district,
        address.state,
        address.pin,
    ]
    return ", ".join(part for part in parts if part)


def _code_key(value: str | None) -> str | None:
    """Trim/collapse whitespace and casefold a centre code for comparison."""
    cleaned = " ".join((value or "").split()).strip().casefold()
    return cleaned or None


def _score_centre(centre: Centre, request: MatchRequest) -> tuple[float, list[str], dict[str, float]]:
    reasons: list[str] = []

    request_code = _code_key(request.centre_code)
    exact_code = bool(request_code) and request_code == _code_key(centre.centre_code)
    if exact_code:
        reasons.append("exact centre code")

    request_name_tokens = _compare_tokens(request.centre_name)
    centre_name_tokens = _compare_tokens(centre.centre_name)
    exact_name = bool(request.centre_name) and _normalized_name(
        request.centre_name
    ) == _normalized_name(centre.centre_name)
    name_overlap = _jaccard(request_name_tokens, centre_name_tokens)
    name_score = 1.0 if exact_name else name_overlap
    if exact_name:
        reasons.append("exact name")
    elif name_overlap >= 0.5:
        reasons.append(f"name token overlap {name_overlap:.2f}")

    request_phones = {_phone_digits(phone) for phone in request.phones if _phone_digits(phone)}
    centre_phones = {_phone_digits(phone) for phone in _candidate_phones(centre)}
    exact_phone = bool(request_phones & centre_phones)
    phone_score = 1.0 if exact_phone else 0.0
    if exact_phone:
        reasons.append("exact phone")

    exact_pin = bool(request.pin) and bool(centre.address and centre.address.pin) and (
        request.pin == centre.address.pin
    )
    pin_score = 1.0 if exact_pin else 0.0
    if exact_pin:
        reasons.append("same PIN")

    address_overlap = _jaccard(
        _all_tokens(request.address_text),
        _all_tokens(_address_text(centre)),
    )
    if address_overlap >= 0.4:
        reasons.append(f"address token overlap {address_overlap:.2f}")

    distance = _distance_metres(
        request.latitude,
        request.longitude,
        float(centre.latitude) if centre.latitude is not None else None,
        float(centre.longitude) if centre.longitude is not None else None,
    )
    if distance is not None and distance <= 250:
        distance_score = 1.0 if distance <= 50 else 0.5
        reasons.append(f"distance {int(distance)} m")
    else:
        distance_score = 0.0

    score = (
        0.40 * name_score
        + 0.30 * phone_score
        + 0.15 * pin_score
        + 0.10 * address_overlap
        + 0.05 * distance_score
    )

    if exact_phone:
        score = max(score, 0.70)
    if exact_code:
        score = max(score, 0.95)
    if exact_name and exact_pin:
        score = max(score, 0.75)
    if distance is not None and distance <= 50 and name_overlap >= 0.5:
        score = max(score, 0.65)
    if exact_phone and exact_name:
        score = max(score, 0.90)

    return min(score, 1.0), reasons, {
        "name": name_score,
        "phone": phone_score,
        "pin": pin_score,
        "address": address_overlap,
        "distance": distance_score,
    }


def find_candidates(
    db: Session,
    request: MatchRequest,
    *,
    threshold: float,
    limit: int,
) -> list[dict[str, Any]]:
    centres = db.scalars(
        select(Centre).where(Centre.status == CentreStatus.ACTIVE)
    ).all()

    scored: list[tuple[float, Centre, list[str]]] = []
    for centre in centres:
        score, reasons, _signals = _score_centre(centre, request)
        if score >= threshold:
            scored.append((score, centre, reasons))

    scored.sort(key=lambda item: item[0], reverse=True)
    results: list[dict[str, Any]] = []
    for score, centre, reasons in scored[:limit]:
        results.append(
            {
                "centre_id": centre.id,
                "centre_name": centre.centre_name,
                "centre_code": centre.centre_code,
                "phones": _candidate_phones(centre),
                "address": _address_text(centre),
                "score": round(score, 3),
                "reasons": reasons,
            }
        )
    return results
