"""Checks the model premium against traded premiums, using B3's COTAHIST files.

    python -m trava.premiums --cotahist ../lastro/dados/brutos/b3

Reads the calls and puts on the site's stocks, computes the implied vol of the last trade
and compares it with the vol the model would have used that day. Writes data/premios.json,
which the Study screen shows when it exists. File name and keys stay in Portuguese: the site reads them.
"""

import argparse
import io
import json
import zipfile
from pathlib import Path

import numpy as np

from .backtest import LONG_WINDOW, VOL_PREMIUM, realized_vol
from .pricing import SKEW, price, strike_vol

DATA = Path(__file__).resolve().parents[1] / "site" / "data"
SPOT, CALL, PUT = "010", "070", "080"
ROUND_LOT = {"02", "14"}
MIN_TRADES = 20
TERMS = {"1 mês": (10, 31), "3 meses": (42, 84), "6 meses": (100, 150)}
BANDS = {"85% a 93%": (0.85, 0.93), "93% a 98%": (0.93, 0.98), "98% a 102%": (0.98, 1.02),
         "102% a 107%": (1.02, 1.07), "107% a 115%": (1.07, 1.15)}  # fmt: skip


def year_lines(path):
    """Walks the file line by line: a whole year does not need to fit in memory."""
    with zipfile.ZipFile(path) as z, z.open(z.namelist()[0]) as f:
        yield from io.TextIOWrapper(f, encoding="latin-1")


def parse(lines, tickers):
    """Spot close by (date, ISIN) and options with enough trades."""
    spot, options = {}, []
    for x in lines:
        if x[:2] != "01":
            continue
        market = x[24:27]
        if market not in (SPOT, CALL, PUT):
            continue
        factor = int(x[210:217]) or 1
        close = int(x[108:121]) / 100 / factor
        date, isin = x[2:10], x[230:242]
        if market == SPOT:
            if x[10:12] in ROUND_LOT and x[12:24].strip() in tickers:
                spot[date, isin] = (x[12:24].strip(), close)
        elif int(x[147:152]) >= MIN_TRADES:
            strike = int(x[188:201]) / 100 / factor
            options.append((date, isin, "call" if market == CALL else "put", strike, x[202:210], close))
    return spot, options


def implied(kind, k, prem, rate, n):
    """Strike vol that reproduces the premium. NaN when there is no solution between 3% and 300%."""

    def f(v):
        # `price` takes the at-the-money vol; divide by the smile to use the strike vol directly
        return price(kind, k, v / (strike_vol(1.0, k)), rate, n) - prem

    a, b = 0.03, 3.0
    if f(a) > 0 or f(b) < 0:
        return np.nan
    for _ in range(50):
        m = (a + b) / 2
        a, b = (a, m) if f(m) > 0 else (m, b)
    return (a + b) / 2


def iso(d):
    return f"{d[:4]}-{d[4:6]}-{d[6:]}"


def sessions_until(start, end, position):
    if end in position:
        return position[end] - position[start]
    return round(int(np.busday_count(start, end)) * 252 / 261)


def compare(spot, options, series, rates, position):
    """One row per out-of-the-money option: year, term, relative strike, vol ratio and premium error."""
    rows, cache = [], {}
    for date, isin, kind, strike, expiry, prem in options:
        found = spot.get((date, isin))
        day = iso(date)
        if not found or day not in position or strike <= 0:
            continue
        ticker, s0 = found
        k = strike / s0
        if not 0.85 <= k <= 1.15 or (kind == "call" and k < 0.98) or (kind == "put" and k > 1.02):
            continue
        n = sessions_until(day, iso(expiry), position)
        if not 10 <= n <= 150:
            continue
        start, prices = series[ticker]
        i = position[day] - start
        if i < LONG_WINDOW:
            continue
        rv = cache.setdefault((ticker, i), realized_vol(prices, i))
        rate = rates[position[day]]
        iv = implied(kind, k, prem / s0, rate, n)
        if np.isnan(iv):
            continue
        model = price(kind, k, rv * (1 + VOL_PREMIUM), rate, n) * s0
        rows.append((int(date[:4]), n, k, iv / rv, model / prem - 1))
    return np.array(rows, float).reshape(-1, 5)


def summarize(x):
    year, n, k, ratio, error = x.T
    in_term = {p: (n >= a) & (n <= b) for p, (a, b) in TERMS.items()}
    atm = (k >= 0.98) & (k <= 1.02)

    def med(m, v):
        return round(float(np.median(v[m])), 4) if m.sum() >= 30 else None

    return {
        "n": len(x),
        "anos": [int(year.min()), int(year.max())],
        "sorriso": {p: {f: med(m & (k >= a) & (k < b), ratio) for f, (a, b) in BANDS.items()}
                    for p, m in in_term.items()},
        "premio_vol": {p: med(m & atm, ratio - 1) for p, m in in_term.items()},
        "premio_vol_ano": {int(a): med((year == a) & atm, ratio - 1) for a in np.unique(year)},
        "erro_mediano": med(np.ones(len(x), bool), error),
        "erro_absoluto": med(np.ones(len(x), bool), np.abs(error)),
        "modelo": {"premio_vol": VOL_PREMIUM, "inclinacao": SKEW},
    }  # fmt: skip


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cotahist", required=True, help="folder with the COTAHIST_A<year>.ZIP files")
    ap.add_argument("--since", type=int, default=2015)
    a = ap.parse_args()

    cal = json.loads((DATA / "calendario.json").read_text())
    position = {d: i for i, d in enumerate(cal["datas"])}
    series = {}
    for path in (DATA / "ativos").glob("*.json"):
        d = json.loads(path.read_text())
        series[path.stem] = (d["inicio"], np.array(d["precos"]))

    parts = []
    for path in sorted(Path(a.cotahist).glob("COTAHIST_A*.ZIP")):
        if int(path.stem[-4:]) < a.since:
            continue
        parts.append(compare(*parse(year_lines(path), series), series, cal["juros"], position))
        print(path.name, len(parts[-1]), "options compared", flush=True)
    x = np.concatenate(parts) if parts else np.empty((0, 5))
    if len(x) < 30:
        raise SystemExit("Too few options found: check the folder and the layout before publishing.")
    r = summarize(x)
    (DATA / "premios.json").write_text(json.dumps(r, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(r, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
