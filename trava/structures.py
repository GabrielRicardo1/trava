"""The seven structures. Each one is a base (stock or cash) plus option legs.

The result is always measured against the stock value at setup, which puts different
structures on the same scale:

    result = base + option payoff - net premium carried at CDI
"""

from dataclasses import dataclass

import numpy as np

from .pricing import TRADING_DAYS, price

COST = 0.04  # half the bid-ask spread, as a fraction of each leg's premium
K_MAX = 2.0


@dataclass(frozen=True)
class Leg:
    kind: str  # call or put
    qty: int  # +1 bought, -1 sold
    k: object  # strike over S0 (number or array)


def premium(leg, vol, rate, n, cost=COST):
    """What the leg costs (positive) or brings in (negative), spread included."""
    return leg.qty * price(leg.kind, leg.k, vol, rate, n) * (1 + leg.qty * cost)


def _call_strike_for(target, vol, rate, n, cost):
    """Strike of the sold call whose premium pays `target`. Bisection between 100% and 200%."""
    a, b = np.ones_like(vol), np.full_like(vol, K_MAX)
    for _ in range(50):
        m = (a + b) / 2
        income = price("call", m, vol, rate, n) * (1 - cost)
        a, b = np.where(income > target, m, a), np.where(income > target, b, m)
    return (a + b) / 2


def build(name, vol, rate, n, cost=COST):
    """Return (base, legs) for the structure. `vol` and `rate` may be arrays."""
    vol, rate = np.atleast_1d(np.asarray(vol, float)), np.atleast_1d(np.asarray(rate, float))
    vol, rate = np.broadcast_arrays(vol, rate)

    def fixed(x):
        return np.full(vol.shape, x)

    def buy(kind, k):
        return Leg(kind, 1, fixed(k))

    if name == "acao":
        return "stock", []
    if name == "venda_coberta":
        return "stock", [Leg("call", -1, fixed(1.05))]
    if name == "put_protetora":
        return "stock", [buy("put", 0.95)]
    if name == "collar":
        put = buy("put", 0.95)
        k = _call_strike_for(premium(put, vol, rate, n, cost), vol, rate, n, cost)
        return "stock", [put, Leg("call", -1, k)]
    if name == "fence":
        put, floor = buy("put", 0.95), Leg("put", -1, fixed(0.85))
        spent = premium(put, vol, rate, n, cost) + premium(floor, vol, rate, n, cost)
        return "stock", [put, floor, Leg("call", -1, _call_strike_for(spent, vol, rate, n, cost))]
    if name == "trava_alta":
        return "cash", [buy("call", 1.0), Leg("call", -1, fixed(1.10))]
    if name == "put_vendida":
        return "cash", [Leg("put", -1, fixed(0.95))]
    if name == "capital_protegido":
        call = buy("call", 1.0)
        # budget: the period's interest, discounted to present value
        budget = 1 - (1 + rate) ** (-n / TRADING_DAYS)
        gap = premium(call, vol, rate, n, cost) - budget
        k = _call_strike_for(gap, vol, rate, n, cost)
        # rates too low: even selling the at-the-money call does not close the gap, so no setup
        k = np.where(k < 1 + 1e-6, np.nan, k)
        return "cash", [call, Leg("call", -1, k)]
    raise ValueError(f"unknown structure: {name}")


# Keys shared with the site (JSON and dictionaries), so they stay as published.
STRUCTURES = [
    "venda_coberta", "put_protetora", "collar", "fence",
    "trava_alta", "put_vendida", "capital_protegido",
]  # fmt: skip


def at_expiry(base, legs, ret, vol, rate, n, cost=COST):
    """Result at expiry, over S0, given the stock's total return over the period."""
    st = 1 + ret
    carry = (1 + rate) ** (n / TRADING_DAYS)
    total = ret if base == "stock" else carry - 1
    for leg in legs:
        intrinsic = np.maximum(st - leg.k, 0) if leg.kind == "call" else np.maximum(leg.k - st, 0)
        total = total + leg.qty * intrinsic - premium(leg, vol, rate, n, cost) * carry
    return total


def mark(base, legs, ret, vol, rate, n, elapsed, vol_now, rate_now, cost=COST):
    """Result before expiry, over S0, with the legs marked by the model.

    Setup uses `vol` and `rate` (a term of `n` sessions); the mark, `elapsed` sessions
    later, uses `vol_now` and `rate_now` for the sessions left. Each option is worth the
    model's fair premium (mid of the book), with no cost to unwind. With `elapsed == n`
    it matches `at_expiry`.
    """
    left = n - elapsed
    if left <= 0:
        return at_expiry(base, legs, ret, vol, rate, n, cost)
    st = 1 + np.asarray(ret, float)
    carry = (1 + rate) ** (elapsed / TRADING_DAYS)
    total = st - 1 if base == "stock" else carry - 1
    for leg in legs:
        # Black-Scholes is homogeneous: with the stock at st, a strike-k option is worth st * price(k / st)
        now = st * price(leg.kind, leg.k / st, vol_now, rate_now, left)
        total = total + leg.qty * now - premium(leg, vol, rate, n, cost) * carry
    return total
