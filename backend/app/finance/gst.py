"""GST calculation and Indian tax-identifier validation (MOD-04, TRD-12).

Pure functions only: integer paise everywhere, ``Decimal`` for quantity
multiplication, gst rates in basis points (1800 = 18%). Rounding rule
(pending finance sign-off under D-03, see
docs/sdlc/25-mod04-commercial-scope.md §4): half-up at rate-group level for
the invoice tax total, allocated back to lines by largest remainder so
line taxes always sum to the invoice split.

GSTIN validation follows the GSTN structure: 15 characters made of a valid
2-digit state code, the 10-character PAN of the taxpayer, a 13th
entity/registration code (1-9 then A-Z), the default 14th character "Z",
and a 15th mod-36 check digit computed over the first 14 characters.

PAN validation follows the Income Tax Department structure: 10 characters
in the five-letter, four-digit, one-letter pattern, where the 4th character
is the holder type (A, B, C, F, G, H, J, L, P or T), characters 6-9 are
the sequential number (not 0000), and the 10th character is the check letter. The department does not publish
the check-digit algorithm, so only its alphabetic shape is verified.

Both validators return a specific, user-facing error message describing
the first failing part; callers surface those messages on the field.
"""
from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Iterable, Mapping

_GSTIN_RE = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")
_PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")

# Official Income Tax Department PAN holder-type codes (4th character).
PAN_HOLDER_TYPES: dict[str, str] = {
    "A": "Association of Persons (AOP)",
    "B": "Body of Individuals (BOI)",
    "C": "Company",
    "F": "Firm / LLP",
    "G": "Government Agency",
    "H": "Hindu Undivided Family (HUF)",
    "J": "Artificial Juridical Person",
    "L": "Local Authority",
    "P": "Individual",
    "T": "Trust",
}
PAN_HOLDER_TYPE_CODES = "ABCFGHJLPT"

# GSTIN checksum alphabet and the alternating weights from the GSTN spec.
_GSTIN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"

# Official GST state codes 01-38 (37 = Andhra Pradesh in the current GSTN
# list; 28 is the legacy united-AP code and stays valid for GSTINs issued
# under it - this table is owned by finance sign-off, D-03).
VALID_STATE_CODES = {f"{i:02d}" for i in range(1, 39)}

_STATE_NAME_TO_CODE: dict[str, str] = {
    "jammu and kashmir": "01",
    "jammu & kashmir": "01",
    "himachal pradesh": "02",
    "punjab": "03",
    "chandigarh": "04",
    "uttarakhand": "05",
    "uttaranchal": "05",
    "haryana": "06",
    "delhi": "07",
    "nct of delhi": "07",
    "rajasthan": "08",
    "uttar pradesh": "09",
    "bihar": "10",
    "sikkim": "11",
    "arunachal pradesh": "12",
    "nagaland": "13",
    "manipur": "14",
    "mizoram": "15",
    "tripura": "16",
    "meghalaya": "17",
    "assam": "18",
    "west bengal": "19",
    "jharkhand": "20",
    "odisha": "21",
    "orissa": "21",
    "chhattisgarh": "22",
    "madhya pradesh": "23",
    "gujarat": "24",
    "daman and diu": "25",
    "dadra and nagar haveli": "26",
    "dadra and nagar haveli and daman and diu": "26",
    "maharashtra": "27",
    "andhra pradesh": "37",
    "karnataka": "29",
    "goa": "30",
    "lakshadweep": "31",
    "kerala": "32",
    "tamil nadu": "33",
    "puducherry": "34",
    "pondicherry": "34",
    "andaman and nicobar islands": "35",
    "andaman & nicobar": "35",
    "telangana": "36",
    "ladakh": "38",
}


def _normalize_name(value: str) -> str:
    normalized = re.sub(r"[^a-z0-9& ]", " ", value.casefold())
    return re.sub(r"\s+", " ", normalized).strip()


# Reverse map (first name wins) for PDF display of the place of supply.
STATE_CODE_TO_NAME: dict[str, str] = {}
for _name, _code in _STATE_NAME_TO_CODE.items():
    STATE_CODE_TO_NAME.setdefault(_code, _name.title() if _name != "nct of delhi" else "Delhi")


def state_name_for_code(code: str | None) -> str | None:
    if not code:
        return None
    return STATE_CODE_TO_NAME.get(code)


def state_code_for_name(name: str | None) -> str | None:
    """Map a free-text Indian state name to its GST code, or None."""
    if not name:
        return None
    cleaned = name.strip()
    if re.fullmatch(r"[0-9]{1,2}", cleaned):
        code = cleaned.zfill(2)
        return code if code in VALID_STATE_CODES else None
    return _STATE_NAME_TO_CODE.get(_normalize_name(cleaned))


def normalize_gstin(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = re.sub(r"[^A-Za-z0-9]", "", value).upper()
    return cleaned or None


def gstin_checksum(first_fourteen: str) -> str:
    """Return the GSTN mod-36 check character for the first 14 characters."""
    total = 0
    for index, char in enumerate(first_fourteen):
        value = _GSTIN_ALPHABET.index(char)
        product = value * (1 if index % 2 == 0 else 2)
        total += product // 36 + product % 36
    return _GSTIN_ALPHABET[(36 - total % 36) % 36]


def gstin_state_code(value: str | None) -> str | None:
    """State code embedded in a format-valid GSTIN, else None."""
    normalized = normalize_gstin(value)
    if normalized is None or not _GSTIN_RE.match(normalized):
        return None
    code = normalized[:2]
    return code if code in VALID_STATE_CODES else None


def pan_validation_error(value: str | None) -> str | None:
    """Specific Income Tax PAN structure error, or None when valid/blank."""
    normalized = normalize_pan(value)
    if normalized is None:
        return None
    if len(normalized) != 10:
        return f"PAN must be exactly 10 characters (currently {len(normalized)})."
    letters = normalized[:5]
    if any(not ("A" <= char <= "Z") for char in letters):
        return "PAN characters 1-5 must be letters (A-Z)."
    if normalized[3] not in PAN_HOLDER_TYPE_CODES:
        return (
            "PAN 4th character must be a valid holder type "
            f"(A, B, C, F, G, H, J, L, P or T); got '{normalized[3]}'."
        )
    digits = normalized[5:9]
    if any(not ("0" <= char <= "9") for char in digits):
        return "PAN characters 6-9 must be digits (0-9)."
    if digits == "0000":
        return "PAN characters 6-9 cannot be 0000."
    if not ("A" <= normalized[9] <= "Z"):
        return "PAN character 10 must be a letter (A-Z)."
    return None


def gstin_validation_error(value: str | None) -> str | None:
    """Specific GSTIN structure/checksum error, or None when valid/blank."""
    normalized = normalize_gstin(value)
    if normalized is None:
        return None
    if len(normalized) != 15:
        return f"GSTIN must be exactly 15 characters (currently {len(normalized)})."
    state_code = normalized[:2]
    if not state_code.isdigit():
        return (
            "GSTIN first 2 characters must be the numeric state code "
            "(e.g., 27 for Maharashtra)."
        )
    if state_code not in VALID_STATE_CODES:
        return f"GSTIN state code '{state_code}' is not a valid GST state code."
    pan_part = normalized[2:12]
    pan_error = pan_validation_error(pan_part)
    if pan_error is not None:
        return f"GSTIN characters 3-12 are not a valid PAN: {pan_error}"
    entity_code = normalized[12]
    if not (entity_code in "123456789" or ("A" <= entity_code <= "Z")):
        return "GSTIN 13th character must be the entity/registration code (1-9 or A-Z)."
    if normalized[13] != "Z":
        return "GSTIN 14th character must be 'Z'."
    expected = gstin_checksum(normalized[:14])
    if normalized[14] != expected:
        return (
            "GSTIN check digit (15th character) is invalid; "
            f"expected '{expected}' for the first 14 characters."
        )
    return None


def is_valid_gstin(value: str | None) -> bool:
    normalized = normalize_gstin(value)
    return normalized is not None and gstin_validation_error(normalized) is None


def normalize_pan(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = re.sub(r"[^A-Za-z0-9]", "", value).upper()
    return cleaned or None


def is_valid_pan(value: str | None) -> bool:
    normalized = normalize_pan(value)
    return normalized is not None and pan_validation_error(normalized) is None


def mask_pan(pan: str | None) -> str | None:
    """Display mask for API responses; the full PAN never leaves the DB
    through quotation/centre serializers (docs §5 confidentiality rule)."""
    normalized = normalize_pan(pan)
    if normalized is None:
        return None
    if len(normalized) <= 5:
        return "•••"
    return f"{normalized[:3]}•••{normalized[-2:]}"


def _round_half_up(value: Decimal) -> int:
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def line_amounts(quantity: Any, rate_paise: int, discount_paise: int) -> tuple[int, int]:
    """(gross, taxable) paise for one line, before tax. Shared by the
    calculator and by draft quotations whose tax cannot be computed yet
    (seller/place-of-supply codes not resolvable)."""
    gross = _round_half_up(Decimal(str(quantity)) * int(rate_paise))
    return gross, gross - int(discount_paise)


def _allocate(total: int, weights: list[int]) -> list[int]:
    """Split ``total`` paise across lines by largest remainder.

    Deterministic: fractional ties break toward the earlier line. Line
    allocations always sum exactly to the group total.
    """
    base = sum(weights)
    if total == 0 or base == 0:
        return [0] * len(weights)
    shares: list[tuple[int, int, int]] = []  # (floor, remainder numerator, index)
    allocated = 0
    for index, weight in enumerate(weights):
        numerator = total * weight
        floor = numerator // base
        shares.append((floor, numerator - floor * base, index))
        allocated += floor
    result = [floor for floor, _, _ in shares]
    remainder = total - allocated
    by_remainder = sorted(shares, key=lambda s: (-s[1], s[2]))
    for _, _, index in by_remainder[:remainder]:
        result[index] += 1
    return result


def calculate_quotation_tax(
    lines: Iterable[Mapping[str, Any]],
    *,
    seller_state_code: str,
    place_of_supply_state_code: str,
) -> dict[str, Any]:
    """Compute quotation totals in paise.

    Each input line: quantity (Decimal-compatible), rate_paise (int),
    discount_paise (int), gst_rate_bp (int). Returns invoice totals plus
    per-line gross/discount/taxable/tax splits. Tax is rounded half-up per
    rate group at invoice level, then allocated to lines.
    """
    if seller_state_code not in VALID_STATE_CODES:
        raise ValueError(f"Unknown seller state code: {seller_state_code!r}")
    if place_of_supply_state_code not in VALID_STATE_CODES:
        raise ValueError(
            f"Unknown place-of-supply state code: {place_of_supply_state_code!r}"
        )
    intra_state = seller_state_code == place_of_supply_state_code

    computed: list[dict[str, Any]] = []
    for line in lines:
        quantity = Decimal(str(line["quantity"]))
        rate_paise = int(line["rate_paise"])
        discount_paise = int(line.get("discount_paise") or 0)
        gst_rate_bp = int(line["gst_rate_bp"])
        if quantity <= 0:
            raise ValueError("Line quantity must be positive.")
        if rate_paise < 0 or discount_paise < 0 or not 0 <= gst_rate_bp <= 10000:
            raise ValueError("Line rate/discount/gst_rate_bp out of range.")
        gross = _round_half_up(quantity * rate_paise)
        if discount_paise > gross:
            raise ValueError("Line discount exceeds the line gross amount.")
        computed.append(
            {
                "gross_paise": gross,
                "discount_paise": discount_paise,
                "taxable_paise": gross - discount_paise,
                "gst_rate_bp": gst_rate_bp,
                "tax_paise": 0,
                "cgst_paise": 0,
                "sgst_paise": 0,
                "igst_paise": 0,
            }
        )

    groups: dict[int, list[int]] = {}
    for index, entry in enumerate(computed):
        groups.setdefault(entry["gst_rate_bp"], []).append(index)

    total_cgst = total_sgst = total_igst = 0
    for gst_rate_bp, indexes in groups.items():
        group_base = sum(computed[i]["taxable_paise"] for i in indexes)
        if group_base == 0 or gst_rate_bp == 0:
            continue
        group_tax = _round_half_up(Decimal(group_base) * gst_rate_bp / 10000)
        weights = [computed[i]["taxable_paise"] for i in indexes]
        if intra_state:
            group_cgst = group_tax // 2
            group_sgst = group_tax - group_cgst
            cgst_shares = _allocate(group_cgst, weights)
            sgst_shares = _allocate(group_sgst, weights)
            for pos, index in enumerate(indexes):
                computed[index]["cgst_paise"] = cgst_shares[pos]
                computed[index]["sgst_paise"] = sgst_shares[pos]
                computed[index]["tax_paise"] = cgst_shares[pos] + sgst_shares[pos]
            total_cgst += group_cgst
            total_sgst += group_sgst
        else:
            tax_shares = _allocate(group_tax, weights)
            for pos, index in enumerate(indexes):
                computed[index]["igst_paise"] = tax_shares[pos]
                computed[index]["tax_paise"] = tax_shares[pos]
            total_igst += group_tax

    gross_total = sum(e["gross_paise"] for e in computed)
    discount_total = sum(e["discount_paise"] for e in computed)
    taxable_total = sum(e["taxable_paise"] for e in computed)
    tax_total = total_cgst + total_sgst + total_igst
    return {
        "subtotal_paise": gross_total,
        "discount_paise": discount_total,
        "taxable_paise": taxable_total,
        "cgst_paise": total_cgst,
        "sgst_paise": total_sgst,
        "igst_paise": total_igst,
        "tax_paise": tax_total,
        "total_paise": taxable_total + tax_total,
        "tax_type": "intra_state" if intra_state else "inter_state",
        "lines": computed,
    }
