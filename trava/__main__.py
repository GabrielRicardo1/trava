"""Builds the site data from Lastro's public export.

python -m trava --lastro ../lastro

The JSON written here keeps Portuguese file names and keys: it is the contract read by the site.
"""

import argparse
import json
from pathlib import Path

import numpy as np

from .backtest import VOL_PREMIUM, block_interval, breakeven_premium, realized_vol, run, summarize, windows
from .structures import STRUCTURES, build, mark

DATA = Path(__file__).resolve().parents[1] / "site" / "data"
ETFS = {"BOVA11", "SMAL11"}
TERMS = [21, 63, 126]
SHOCK = "2026-10-26"  # first session after the presidential runoff: Ibovespa down 13.88%
# On B3, stock options expire on the third Friday of the month, or on the previous session when
# there is no trading that day. October's expiry (Oct 16) came before the shock; November's fell on
# Nov 19, because Nov 20 is a holiday. The position is set up after September's expiry (Sep 18) and
# marked on Oct 26.
SHOCK_SETUP, SHOCK_EXPIRY = "2026-09-24", "2026-11-19"


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def rows(table):
    return [dict(zip(table["colunas"], x, strict=True)) for x in table["dados"]]


def write(name, obj):
    target = DATA / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def align(quotes, position, total):
    """Adjusted series on the common calendar; a session with no trade repeats the previous price."""
    series = np.full(total, np.nan)
    for q in quotes:
        series[position[q["data"]]] = q["ajustado"]
    valid = np.flatnonzero(~np.isnan(series))
    start, end = valid[0], valid[-1]
    cut = series[start : end + 1]
    last = np.maximum.accumulate(np.where(np.isnan(cut), 0, np.arange(len(cut))))
    return int(start), cut[last]


def shock(series, rates, position, calendar):
    """Structures set up on Sep 24 for the November expiry and marked at the shock's close.

    The mark uses the model itself, with realized vol up to the Oct 26 close (the day's drop
    included) and the CDI in force. In a shock implied vol jumps well above that, so bought
    options tend to be worth more than the model says. `vol_mais_50` redoes the mark with vol
    50% higher to show the size of that effect; `no_vencimento` holds everything to Nov 19.
    """
    setup, day, expiry = position[SHOCK_SETUP], position[SHOCK], position[SHOCK_EXPIRY]
    n, elapsed = expiry - setup, day - setup
    ret = np.array([s[day - o] / s[setup - o] - 1 for o, s in series.values()])
    ret_expiry = np.array([s[expiry - o] / s[setup - o] - 1 for o, s in series.values()])
    one_day = np.array([s[day - o] / s[day - 1 - o] - 1 for o, s in series.values()])
    vol = np.array([realized_vol(s, setup - o) for o, s in series.values()])
    vol_now = np.array([realized_vol(s, day - o) for o, s in series.values()])
    rate, rate_now = np.full(len(ret), rates[setup]), np.full(len(ret), rates[day])

    def marked(vn):
        means, worst = {"acao": float(ret.mean())}, {"acao": float(ret.min())}
        for name in STRUCTURES:
            v = vol * (1 + VOL_PREMIUM)
            base, legs = build(name, v, rate, n)
            x = mark(base, legs, ret, v, rate, n, elapsed, vn * (1 + VOL_PREMIUM), rate_now)
            means[name], worst[name] = float(np.nanmean(x)), float(np.nanmin(x))
        return means, worst

    means, worst = marked(vol_now)
    high_means, high_worst = marked(vol_now * 1.5)
    exp_means, exp_worst = {"acao": float(ret_expiry.mean())}, {"acao": float(ret_expiry.min())}
    for name in STRUCTURES:
        x = run(name, ret_expiry, vol, rate, n)
        exp_means[name], exp_worst[name] = float(np.nanmean(x)), float(np.nanmin(x))
    return {
        "dia": SHOCK, "montagem": calendar[setup], "vencimento": calendar[expiry], "acoes": len(ret),
        "pregoes": n, "pregoes_ate_choque": elapsed,
        "vol_montagem": float(np.median(vol)), "vol_choque": float(np.median(vol_now)),
        "queda_media_no_dia": float(one_day.mean()), "medias": means, "piores": worst,
        "vol_mais_50": {"medias": high_means, "piores": high_worst},
        "no_vencimento": {"medias": exp_means, "piores": exp_worst},
    }  # fmt: skip


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--lastro", required=True, help="folder of the lastro repository clone")
    base = Path(ap.parse_args().lastro) / "web" / "public" / "data"

    indices = rows(read(base / "mercado/benchmarks.json"))
    calendar = [x["data"] for x in indices]
    position = {d: i for i, d in enumerate(calendar)}
    # the day's rate: CDI compounded over the previous 21 sessions, annualized (no look-ahead)
    cdi = np.array([x["CDI"] for x in indices])
    rates = np.round((cdi[21:] / cdi[:-21]) ** (252 / 21) - 1, 5)
    rates = np.concatenate([np.full(21, rates[0]), rates])

    panel, series, blocks = [], {}, {n: [] for n in TERMS}
    for a in rows(read(base / "mercado/painel.json")):
        if a["classe"] != "acao" and a["ticker"] not in ETFS:
            continue
        raw = read(base / f"ativos/{a['ticker']}.json")["cotacoes"]
        names = list(raw["colunas"])
        names[5] = "ajustado"
        quotes = rows({"colunas": names, "dados": raw["dados"]})
        start, prices = align(quotes, position, len(calendar))
        if start + len(prices) != len(calendar) or len(prices) < 252 + max(TERMS) + 21:
            print(f"skipped: {a['ticker']} (no trade on the base date or short history)")
            continue
        prices = np.array([float(f"{p:.6g}") for p in prices])
        write(f"ativos/{a['ticker']}.json", {"inicio": start, "precos": prices.tolist()})
        panel.append({
            "t": a["ticker"], "nome": a["nome"], "setor": a["setor"] or "ETF",
            "preco": a["fechamento"], "vol": round(realized_vol(prices, len(prices) - 1), 6),
            "vol_sem": round(realized_vol(prices, len(prices) - 1, position[SHOCK] - start), 6),
            "volume": round(a["volume_medio_21d"]), "r12": a["retorno_12m"],
        })  # fmt: skip
        if a["classe"] == "acao":
            series[a["ticker"]] = (start, prices)
            for n in TERMS:
                idx, ret, vol, rate = windows(prices, rates[start:], n)
                blocks[n].append((idx + start, ret, vol, rate))

    study = {"acoes": sum(p["setor"] != "ETF" for p in panel), "prazos": {}}
    study["choque"] = shock(series, rates, position, calendar)
    for n, b in blocks.items():
        idx, ret, vol, rate = (np.concatenate(c) for c in zip(*b, strict=True))
        risk_free = (1 + rate) ** (n / 252) - 1
        out = {"acao": summarize(ret, ret, risk_free)}
        for name in STRUCTURES:
            x = run(name, ret, vol, rate, n)
            _, legs = build(name, vol * (1 + VOL_PREMIUM), rate, n)
            out[name] = summarize(x, ret, risk_free) | {
                "teto_mediano": float(np.nanmedian(legs[-1].k)) if legs[-1].kind == "call" else None,
                "sensibilidade": {
                    str(p): float(np.nanmean(run(name, ret, vol, rate, n, p))) for p in (-0.1, 0, 0.1, 0.2, 0.3)
                },
            }
        covered_gap = run("venda_coberta", ret, vol, rate, n) - ret
        study["prazos"][n] = {
            "de": calendar[idx.min()], "ate": calendar[idx.max()], "n": len(ret),
            "cdi": float(risk_free.mean()), "quedas": float((ret < -0.10).mean()), "altas": float((ret > 0.10).mean()),
            "estruturas": out,
            "ic_venda_coberta": block_interval(covered_gap, idx, n),
            "ic_venda_coberta_ano": block_interval(covered_gap, idx, n, block=252),
            "ic_collar_cdi": block_interval(run("collar", ret, vol, rate, n) - risk_free, idx, n),
            "empate_venda_coberta": breakeven_premium("venda_coberta", ret, vol, rate, n),
        }  # fmt: skip

    write("estudo.json", study)
    write("painel.json", {"data_base": calendar[-1], "juro": float(rates[-1]), "ativos": panel})
    write("calendario.json", {"datas": calendar, "juros": rates.tolist()})
    print(f"{len(panel)} assets, base date {calendar[-1]}")


if __name__ == "__main__":
    main()
