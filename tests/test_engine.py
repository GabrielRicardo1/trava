import json
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pytest

from trava.backtest import block_interval, realized_vol, summarize, windows
from trava.backtest import run as backtest
from trava.pricing import price
from trava.structures import COST, STRUCTURES, at_expiry, build, mark, premium

VOL, RATE, N = 0.35, 0.1365, 63
DATA = Path(__file__).resolve().parents[1] / "site" / "data"


def curve(name, st, vol=VOL, rate=RATE, n=N):
    base, legs = build(name, vol, rate, n)
    return at_expiry(base, legs, np.asarray(st, float) - 1, vol, rate, n)


def test_hull_reference_price():
    # Hull, Options, Futures and Other Derivatives: S=42, K=40, r=10% continuous, vol=20%, T=0.5
    k = 40 / 42
    vol_without_smile = 0.2 / (1 + 0.6 * np.log(1 / k))
    rate = np.exp(0.10) - 1
    assert 42 * price("call", k, vol_without_smile, rate, 126) == pytest.approx(4.76, abs=0.005)
    assert 42 * price("put", k, vol_without_smile, rate, 126) == pytest.approx(0.81, abs=0.005)


@pytest.mark.parametrize("k", [0.8, 0.95, 1.0, 1.2])
def test_put_call_parity(k):
    pv = (1 + RATE) ** (-N / 252)
    assert price("call", k, VOL, RATE, N) - price("put", k, VOL, RATE, N) == pytest.approx(1 - k * pv)


@pytest.mark.parametrize("name", ["collar", "fence"])
def test_zero_cost(name):
    _, legs = build(name, VOL, RATE, N)
    assert sum(premium(leg, VOL, RATE, N) for leg in legs) == pytest.approx(0, abs=1e-9)


def test_collar_has_floor_and_cap():
    x = curve("collar", np.linspace(0, 3, 301))
    assert x.min() == pytest.approx(-0.05, abs=1e-9)
    assert x.max() == pytest.approx(build("collar", VOL, RATE, N)[1][1].k[0] - 1, abs=1e-9)


def test_fence_loses_again_below_the_floor():
    assert curve("fence", 0.85)[0] == pytest.approx(-0.05, abs=1e-9)
    assert curve("fence", 0.60)[0] == pytest.approx(-0.30, abs=1e-9)


def test_principal_protected_does_not_lose():
    assert curve("capital_protegido", np.linspace(0, 3, 301)).min() == pytest.approx(0, abs=1e-9)


def test_principal_protected_not_built_with_low_rates():
    assert np.isnan(curve("capital_protegido", 1.0, rate=0.02)[0])


def test_backtest_does_not_look_ahead():
    rng = np.random.default_rng(7)
    p = np.exp(np.cumsum(rng.normal(0, 0.02, 600)))
    changed = p.copy()
    changed[401:] *= 3
    assert realized_vol(p, 400) == realized_vol(changed, 400)


def test_vector_matches_scalar():
    vols, rates = np.array([0.2, 0.5]), np.array([0.05, 0.14])
    for name in STRUCTURES:
        together = backtest(name, np.array([-0.2, 0.2]), vols, rates, N)
        for i, r in enumerate((-0.2, 0.2)):
            alone = backtest(name, np.array([r]), vols[i : i + 1], rates[i : i + 1], N)
            np.testing.assert_allclose(together[i], alone[0])


def test_published_study_matches_the_data():
    """Recomputes the study's headline number from the series published on the site."""
    panel = json.loads((DATA / "painel.json").read_text())["ativos"]
    rates = np.array(json.loads((DATA / "calendario.json").read_text())["juros"])
    x, r = [], []
    for a in panel:
        if a["setor"] == "ETF":
            continue
        d = json.loads((DATA / f"ativos/{a['t']}.json").read_text())
        _, ret, vol, rate = windows(d["precos"], rates[d["inicio"] :], 63)
        x.append(backtest("venda_coberta", ret, vol, rate, 63))
        r.append(ret)
    x, r = np.concatenate(x), np.concatenate(r)
    pub = json.loads((DATA / "estudo.json").read_text())["prazos"]["63"]["estruturas"]
    assert x.mean() == pytest.approx(pub["venda_coberta"]["media"])
    assert r.mean() == pytest.approx(pub["acao"]["media"])


def test_interval_respects_dependence():
    """Repeating the same observation across 50 stocks cannot narrow the interval."""
    rng = np.random.default_rng(3)
    x, idx = rng.normal(0.01, 0.1, 40), np.arange(40) * 63
    one, many = block_interval(x, idx, 63), block_interval(np.repeat(x, 50), np.repeat(idx, 50), 63)
    assert one["de"] == pytest.approx(many["de"]) and one["ate"] == pytest.approx(many["ate"])
    assert one["de"] < one["media"] < one["ate"]


def test_vol_without_shock_ignores_only_that_day():
    rng = np.random.default_rng(5)
    r = rng.normal(0, 0.02, 300)
    r[280] = -0.5
    p = np.exp(np.concatenate([[0], np.cumsum(r)]))
    assert realized_vol(p, 300) > 0.6
    assert 0.25 < realized_vol(p, 300, skip=281) < 0.40


@pytest.mark.parametrize("name", STRUCTURES)
def test_mark_at_expiry_is_the_expiry_result(name):
    base, legs = build(name, VOL, RATE, N)
    ret = np.array([-0.4, -0.1, 0.0, 0.08, 0.5])
    np.testing.assert_allclose(
        mark(base, legs, ret, VOL, RATE, N, N, 0.9, 0.05), at_expiry(base, legs, ret, VOL, RATE, N)
    )


@pytest.mark.parametrize("name", STRUCTURES)
def test_mark_at_setup_costs_only_the_spread(name):
    base, legs = build(name, VOL, RATE, N)
    spread = sum(COST * price(leg.kind, leg.k, VOL, RATE, N) for leg in legs)
    np.testing.assert_allclose(mark(base, legs, 0.0, VOL, RATE, N, 0, VOL, RATE), -spread, atol=1e-12)


def test_mark_converges_near_expiry():
    base, legs = build("collar", VOL, RATE, N)
    ret = np.array([-0.4, 0.0, 0.3])
    near = mark(base, legs, ret, VOL, RATE, N, N - 1, VOL, RATE)
    np.testing.assert_allclose(near, at_expiry(base, legs, ret, VOL, RATE, N), atol=0.01)


def test_interval_with_one_year_blocks():
    rng = np.random.default_rng(11)
    x, idx = rng.normal(0.01, 0.1, 40), np.arange(40) * 63
    quarter, year = block_interval(x, idx, 63), block_interval(x, idx, 63, block=252)
    assert (quarter["blocos"], year["blocos"]) == (40, 10)
    assert quarter["media"] == year["media"]


def test_risk_adjusted_return():
    x, cdi = np.array([0.15, -0.12, 0.08, np.nan]), np.full(4, 0.02)
    excess = np.array([0.13, -0.14, 0.06])
    assert summarize(x, x, cdi)["sharpe"] == pytest.approx(excess.mean() / excess.std(ddof=1))


def test_shock_uses_the_real_b3_expiry():
    """Third Friday of the month; with no session that day, the previous one. Expiry comes after the shock."""
    shock = json.loads((DATA / "estudo.json").read_text(encoding="utf-8"))["choque"]
    dates = json.loads((DATA / "calendario.json").read_text())["datas"]

    def expiry(year, month):
        d = date(year, month, 15) + timedelta(days=(4 - date(year, month, 15).weekday()) % 7)
        while d.isoformat() not in dates:
            d -= timedelta(days=1)
        return d.isoformat()

    assert shock["vencimento"] == expiry(2026, 11) == "2026-11-19"
    assert expiry(2026, 9) < shock["montagem"] < shock["dia"] < shock["vencimento"]
    assert expiry(2026, 10) < shock["dia"]
    assert shock["pregoes"] == dates.index(shock["vencimento"]) - dates.index(shock["montagem"])
