"""Indian-system amount-in-words for quotation PDFs (MOD-04 FR-058).

Converts integer paise to words in the lakh/crore system, e.g.
28320 paise -> "Rupees Two Hundred Eighty-Three and Paise Twenty Only".
Pure function, no dependencies; golden-tested in
tests/test_commercial_slice_b.py.
"""
from __future__ import annotations

_ONES = [
    "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight",
    "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen",
    "Sixteen", "Seventeen", "Eighteen", "Nineteen",
]
_TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]


def _below_100(number: int) -> str:
    if number < 20:
        return _ONES[number]
    tens, ones = divmod(number, 10)
    return f"{_TENS[tens]}-{_ONES[ones]}" if ones else _TENS[tens]


def _below_1000(number: int) -> str:
    hundreds, rest = divmod(number, 100)
    parts: list[str] = []
    if hundreds:
        parts.append(f"{_ONES[hundreds]} Hundred")
    if rest:
        parts.append(_below_100(rest))
    return " ".join(parts)


def _indian_words(number: int) -> str:
    """Non-negative integer -> words using thousand/lakh/crore grouping."""
    if number == 0:
        return "Zero"
    crore, remainder = divmod(number, 10_000_000)
    lakh, remainder = divmod(remainder, 100_000)
    thousand, remainder = divmod(remainder, 1_000)
    parts: list[str] = []
    if crore:
        parts.append(f"{_indian_words(crore)} Crore")
    if lakh:
        parts.append(f"{_below_100(lakh)} Lakh")
    if thousand:
        parts.append(f"{_below_100(thousand)} Thousand")
    if remainder:
        parts.append(_below_1000(remainder))
    return " ".join(parts)


def amount_in_words_paise(total_paise: int) -> str:
    """Format integer paise as invoice words, e.g. 'Rupees ... Only'.

    Negative amounts are rejected: quotation totals are never negative.
    """
    if total_paise < 0:
        raise ValueError("Amount cannot be negative.")
    rupees, paise = divmod(int(total_paise), 100)
    words = f"Rupees {_indian_words(rupees)}"
    if paise:
        words += f" and Paise {_below_100(paise)}"
    return f"{words} Only"
