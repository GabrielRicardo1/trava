"""COTAHIST reader tested with hand-built lines, in the official 245-position layout."""

import numpy as np
import pytest

from trava.backtest import VOL_PREMIUM, realized_vol
from trava.premiums import compare, implied, parse, summarize
from trava.pricing import price, strike_vol

ISIN = "BRPETRACNPR6"


def line(market, ticker, close, date="20260105", bdi="02", trades=100, strike=0.0, expiry="00000000"):
    x = [" "] * 245

    def put_at(start, text):
        x[start - 1 : start - 1 + len(text)] = text

    put_at(1, "01" + date + bdi + ticker.ljust(12) + market)
    put_at(109, f"{round(close * 100):013d}")
    put_at(148, f"{trades:05d}")
    put_at(189, f"{round(strike * 100):013d}")
    put_at(203, expiry)
    put_at(211, "0000001")
    put_at(231, ISIN)
    return "".join(x) + "\n"


def test_reads_by_position():
    spot, options = parse(
        [
            line("010", "PETR4", 41.83),
            line("070", "PETRC44", 1.27, bdi="78", strike=44.10, expiry="20260320"),
            line("080", "PETRO38", 0.90, bdi="82", strike=38.00, expiry="20260320", trades=3),
            line("010", "XXXX3", 10.0),
        ],
        {"PETR4"},
    )
    assert spot == {("20260105", ISIN): ("PETR4", 41.83)}
    assert options == [("20260105", ISIN, "call", 44.10, "20260320", 1.27)]


@pytest.mark.parametrize("kind,k", [("call", 1.05), ("put", 0.9)])
def test_implied_recovers_the_vol(kind, k):
    p = price(kind, k, 0.35, 0.13, 50)
    assert implied(kind, k, p, 0.13, 50) == pytest.approx(strike_vol(0.35, k), abs=1e-6)


def test_model_equal_to_market_gives_zero_error():
    rng = np.random.default_rng(1)
    prices = 40 * np.exp(np.cumsum(rng.normal(0, 0.02, 400)))
    dates = [str(d) for d in np.arange("2025-01-01", "2026-12-31", dtype="datetime64[D]") if np.is_busday(d)][:400]
    position, rates = {d: i for i, d in enumerate(dates)}, [0.13] * 400
    spot, options = {}, []
    for i in range(260, 340):
        d = dates[i].replace("-", "")
        s0 = prices[i]
        spot[d, ISIN] = ("PETR4", s0)
        p = price("call", 1.0, realized_vol(prices, i) * (1 + VOL_PREMIUM), 0.13, 50) * s0
        options.append((d, ISIN, "call", s0, dates[i + 50].replace("-", ""), p))
    x = compare(spot, options, {"PETR4": (0, prices)}, rates, position)
    r = summarize(x)
    assert r["n"] == 80
    assert r["premio_vol"]["3 meses"] == pytest.approx(VOL_PREMIUM, abs=1e-3)
    assert r["erro_absoluto"] == pytest.approx(0, abs=1e-6)
