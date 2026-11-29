"""Deterministic, approximate in-hand salary estimate for India (new tax regime, FY2025-26 style slabs).

Assumptions (also returned to the caller): new regime, standard deduction 75,000, rebate u/s 87A when taxable income
is up to 12 lakh, 4% cess, employee PF 12% of basic (basic = 50% of fixed pay when known, else 50% of CTC), no
professional-tax variation, variable pay paid in full. This is an estimate, not tax advice.
"""

from __future__ import annotations

STANDARD_DEDUCTION = 75_000.0
REBATE_LIMIT = 1_200_000.0
CESS = 0.04
PF_RATE = 0.12
BASIC_SHARE = 0.5
# (upper bound of slab, rate)
SLABS: list[tuple[float, float]] = [
    (400_000.0, 0.0),
    (800_000.0, 0.05),
    (1_200_000.0, 0.10),
    (1_600_000.0, 0.15),
    (2_000_000.0, 0.20),
    (2_400_000.0, 0.25),
    (float("inf"), 0.30),
]
ASSUMPTIONS = [
    "New tax regime, FY2025-26 style slabs",
    "Standard deduction of 75,000; rebate u/s 87A when taxable income is up to 12,00,000",
    "4% health and education cess",
    "Employee PF at 12% of basic; basic taken as 50% of fixed pay (or of CTC if fixed pay is unknown)",
    "Professional tax and employer-side items are ignored; variable pay assumed paid in full",
]


def slab_tax(taxable: float) -> float:
    """Tax before rebate and cess for a taxable income."""
    tax, lower = 0.0, 0.0
    for upper, rate in SLABS:
        if taxable > lower:
            tax += (min(taxable, upper) - lower) * rate
        lower = upper
    return tax


def income_tax(taxable: float) -> float:
    """Tax including rebate (with marginal relief just above the rebate limit) and cess."""
    tax = 0.0 if taxable <= REBATE_LIMIT else min(slab_tax(taxable), taxable - REBATE_LIMIT)
    return tax * (1 + CESS)


def estimate_in_hand(annual_ctc: float, fixed: float | None = None) -> dict:
    """Annual and monthly take-home estimate for a given CTC (INR)."""
    basic = (fixed if fixed else annual_ctc) * BASIC_SHARE
    pf = basic * PF_RATE
    tax = income_tax(max(annual_ctc - STANDARD_DEDUCTION, 0.0))
    in_hand = annual_ctc - tax - pf
    return {
        "annual_ctc": round(annual_ctc, 2),
        "annual_tax": round(tax, 2),
        "annual_pf": round(pf, 2),
        "annual_in_hand": round(in_hand, 2),
        "monthly_in_hand": round(in_hand / 12, 2),
        "assumptions": list(ASSUMPTIONS),
    }
