"""Black-Scholes with the simplified volatility smile used across the project.

Everything is a fraction of the stock price at setup (S0 = 1). Dividends stay out of the
formula because on B3 the strike is adjusted for cash distributions: the option follows
the stock's total return.
"""

import numpy as np
from scipy.special import ndtr

TRADING_DAYS = 252
SKEW = 0.6  # how much relative vol rises per unit of ln(S/K)
REL_VOL_MIN, REL_VOL_MAX = 0.7, 1.5


def strike_vol(atm_vol, k):
    """Implied vol at the strike: out-of-the-money puts dearer, calls cheaper."""
    return atm_vol * np.clip(1 + SKEW * np.log(1 / k), REL_VOL_MIN, REL_VOL_MAX)


def price(kind, k, atm_vol, rate, days):
    """Fair premium of a European option, with S0 = 1 and compound annual rate."""
    t = days / TRADING_DAYS
    s = strike_vol(atm_vol, k) * np.sqrt(t)
    pv = (1 + rate) ** -t
    d1 = np.log(1 / (k * pv)) / s + s / 2
    d2 = d1 - s
    if kind == "call":
        return ndtr(d1) - k * pv * ndtr(d2)
    return k * pv * ndtr(-d2) - ndtr(-d1)
