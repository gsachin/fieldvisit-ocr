"""US-018 release gate — approved GST golden totals.

The expected values below are hand-computed from the GST rules (rate in basis
points, half-up rounding at the rate group, CGST/SGST split with the odd paise
going to SGST, largest-remainder line allocation) and act as the approved
snapshot. If a change fails here, the tax change must be re-approved, not the
golden updated.
"""

from __future__ import annotations

import pytest

from app.finance.gst import calculate_quotation_tax

MAHARASHTRA = "27"
KARNATAKA = "29"


def _line(quantity, rate_paise, gst_rate_bp, discount_paise=0):
    return {
        "quantity": quantity,
        "rate_paise": rate_paise,
        "discount_paise": discount_paise,
        "gst_rate_bp": gst_rate_bp,
    }


CASES = [
    (
        "intra-single-18",
        [_line(2, 10_000, 1_800)],
        MAHARASHTRA,
        MAHARASHTRA,
        {
            "subtotal_paise": 20_000,
            "discount_paise": 0,
            "taxable_paise": 20_000,
            "cgst_paise": 1_800,
            "sgst_paise": 1_800,
            "igst_paise": 0,
            "tax_paise": 3_600,
            "total_paise": 23_600,
            "tax_type": "intra_state",
        },
    ),
    (
        "inter-single-18",
        [_line(2, 10_000, 1_800)],
        MAHARASHTRA,
        KARNATAKA,
        {
            "subtotal_paise": 20_000,
            "taxable_paise": 20_000,
            "cgst_paise": 0,
            "sgst_paise": 0,
            "igst_paise": 3_600,
            "tax_paise": 3_600,
            "total_paise": 23_600,
            "tax_type": "inter_state",
        },
    ),
    (
        "intra-discount-18",
        [_line(1, 9_999, 1_800, 1_111)],
        MAHARASHTRA,
        MAHARASHTRA,
        {
            "subtotal_paise": 9_999,
            "discount_paise": 1_111,
            "taxable_paise": 8_888,
            "cgst_paise": 800,
            "sgst_paise": 800,
            "tax_paise": 1_600,
            "total_paise": 10_488,
            "tax_type": "intra_state",
        },
    ),
    (
        "zero-rate",
        [_line(3, 500, 0)],
        MAHARASHTRA,
        MAHARASHTRA,
        {
            "subtotal_paise": 1_500,
            "taxable_paise": 1_500,
            "tax_paise": 0,
            "total_paise": 1_500,
            "tax_type": "intra_state",
        },
    ),
    (
        "half-up-odd-paise",
        [_line(51, 1, 1_800)],
        MAHARASHTRA,
        MAHARASHTRA,
        {
            "subtotal_paise": 51,
            "taxable_paise": 51,
            "cgst_paise": 4,
            "sgst_paise": 5,
            "tax_paise": 9,
            "total_paise": 60,
        },
    ),
    (
        "discount-clears-line",
        [_line(1, 4_000, 1_800, 4_000)],
        MAHARASHTRA,
        MAHARASHTRA,
        {
            "subtotal_paise": 4_000,
            "discount_paise": 4_000,
            "taxable_paise": 0,
            "tax_paise": 0,
            "total_paise": 0,
        },
    ),
    (
        "inter-multi-rate",
        [_line(1, 10_000, 500), _line(1, 20_000, 1_800)],
        MAHARASHTRA,
        KARNATAKA,
        {
            "subtotal_paise": 30_000,
            "taxable_paise": 30_000,
            "igst_paise": 4_100,
            "tax_paise": 4_100,
            "total_paise": 34_100,
            "tax_type": "inter_state",
        },
    ),
]


@pytest.mark.parametrize(
    "name,lines,seller,place,expected",
    CASES,
    ids=[case[0] for case in CASES],
)
def test_gst_golden_totals(name, lines, seller, place, expected):
    result = calculate_quotation_tax(
        lines, seller_state_code=seller, place_of_supply_state_code=place
    )
    for key, value in expected.items():
        assert result[key] == value, f"{name}: {key}"


def test_gst_golden_line_allocation_largest_remainder():
    """Odd group tax is allocated by largest remainder, ties to the earlier line."""
    result = calculate_quotation_tax(
        [_line(1, 10_001, 1_800), _line(1, 1, 1_800)],
        seller_state_code=MAHARASHTRA,
        place_of_supply_state_code=MAHARASHTRA,
    )
    assert result["taxable_paise"] == 10_002
    assert result["tax_paise"] == 1_800
    assert result["cgst_paise"] == 900
    assert result["sgst_paise"] == 900
    assert [line["cgst_paise"] for line in result["lines"]] == [900, 0]
    assert [line["sgst_paise"] for line in result["lines"]] == [900, 0]
    assert [line["tax_paise"] for line in result["lines"]] == [1_800, 0]


def test_gst_golden_invariants_across_matrix():
    """Totals always reconcile to the line sums for a deterministic matrix."""
    for quantity in (0.5, 1, 2.25, 7):
        for rate in (99, 1_234, 25_000):
            for gst_rate in (0, 500, 1_200, 1_800, 2_800):
                for place in (MAHARASHTRA, KARNATAKA):
                    result = calculate_quotation_tax(
                        [_line(quantity, rate, gst_rate)],
                        seller_state_code=MAHARASHTRA,
                        place_of_supply_state_code=place,
                    )
                    assert result["taxable_paise"] == result["subtotal_paise"]
                    assert result["tax_paise"] == (
                        result["cgst_paise"]
                        + result["sgst_paise"]
                        + result["igst_paise"]
                    )
                    assert result["total_paise"] == (
                        result["taxable_paise"] + result["tax_paise"]
                    )
                    assert sum(
                        line["tax_paise"] for line in result["lines"]
                    ) == result["tax_paise"]
