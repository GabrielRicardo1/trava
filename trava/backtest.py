"""Backtest: set up each structure once a month and hold it to expiry.

Only uses what was known on the day: vol comes from returns up to setup and the rate is
the CDI in force. The premium is a model premium, with vol calibrated to the traded
premiums in COTAHIST.

The dictionaries returned here keep Portuguese keys: they are the JSON read by the site.
"""

import numpy as np

from .pricing import TRADING_DAYS
from .structures import COST, at_expiry, build

STEP = 21
LONG_WINDOW, SHORT_WINDOW = 252, 63
# add-on of implied over realized vol. Calibrated on COTAHIST (trava.premiums): from 2015 to 2026,
# at-the-money implied over realized ran from 0.975 to 1.005, depending on the term
VOL_PREMIUM = 0.0


def realized_vol(prices, i, skip=None):
    """Average of 3-month and 12-month vol, with returns up to session i.

    `skip` drops one session's return: it is meant for an isolated shock, which the
    market does not project onto the months ahead.
    """
    r = np.diff(np.log(prices[i - LONG_WINDOW : i + 1]))
    if skip is not None and 0 <= (j := skip - (i - LONG_WINDOW) - 1) < len(r):
        r[j] = np.nan
    return (np.nanstd(r, ddof=1) + np.nanstd(r[-SHORT_WINDOW:], ddof=1)) / 2 * np.sqrt(TRADING_DAYS)


def windows(prices, rates, n):
    """Setup index, return to expiry, vol and rate for each window.

    `prices` is the series adjusted for distributions and `rates` the annual rate on the same session.
    """
    prices = np.asarray(prices, float)
    idx = np.arange(LONG_WINDOW, len(prices) - n, STEP)
    ret = prices[idx + n] / prices[idx] - 1
    vol = np.array([realized_vol(prices, i) for i in idx])
    return idx, ret, vol, np.asarray(rates, float)[idx]


def run(name, ret, vol, rate, n, vol_premium=VOL_PREMIUM, cost=COST):
    v = vol * (1 + vol_premium)
    base, legs = build(name, v, rate, n, cost)
    return at_expiry(base, legs, ret, v, rate, n, cost)


def breakeven_premium(name, ret, vol, rate, n):
    """How far implied must exceed realized vol for the average to match the stock's."""
    a, b = -0.3, 1.0
    for _ in range(40):
        m = (a + b) / 2
        a, b = (m, b) if run(name, ret, vol, rate, n, m).mean() < ret.mean() else (a, m)
    return (a + b) / 2


def block_interval(diff, idx, n, draws=5000, seed=42, block=None):
    """Mean of `diff` and a 95% interval, resampling whole calendar blocks.

    Stocks fall together and windows overlap, so the resampled unit is the period (at
    least a quarter) with every stock inside it, not the single setup. `block` changes
    the period length, in sessions (252 resamples whole years).
    """
    ok = ~np.isnan(diff)
    _, group = np.unique(idx[ok] // (block or max(n, 63)), return_inverse=True)
    total, count = np.bincount(group, diff[ok]), np.bincount(group)
    s = np.random.default_rng(seed).integers(0, len(total), (draws, len(total)))
    means = total[s].sum(1) / count[s].sum(1)
    a, b = np.quantile(means, [0.025, 0.975])
    return {"media": float(diff[ok].mean()), "de": float(a), "ate": float(b), "blocos": len(total)}


def summarize(x, ret, risk_free):
    """Statistics of a distribution of results, against the stock over the same period.

    Windows where the structure cannot be set up (NaN) are left out and reported in `nao_montou`.
    `risk_free` is each window's CDI over the same term, for the risk-adjusted return.
    """
    total = len(x)
    ok = ~np.isnan(x)
    x, ret, excess = x[ok], ret[ok], x[ok] - risk_free[ok]
    drop, rally = ret < -0.10, ret > 0.10
    return {
        "n": int(len(x)),
        "nao_montou": float(1 - len(x) / total),
        "media": float(x.mean()),
        # mean in excess of CDI divided by the standard deviation of that excess, over the term (not annualized)
        "sharpe": float(excess.mean() / excess.std(ddof=1)),
        "mediana": float(np.median(x)),
        # tolerance: in the principal-protected structure "zero" comes out as ±1e-16 and varied across machines
        "positivo": float((x > 1e-9).mean()),
        "venceu_acao": float((x > ret + 1e-12).mean()),
        "p5": float(np.quantile(x, 0.05)),
        "pior": float(x.min()),
        "na_queda": float(x[drop].mean()),
        "na_alta": float(x[rally].mean()),
    }
