"""Writes to JSON the Python engine results that the JavaScript test checks."""

import json
from pathlib import Path

import numpy as np

from trava.backtest import run, windows
from trava.structures import STRUCTURES, at_expiry, build

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "site" / "data"

points = []
for name in STRUCTURES:
    for vol in (0.18, 0.35, 0.8):
        for rate in (0.02, 0.1365):
            for n in (21, 63, 126):
                base, legs = build(name, vol, rate, n)
                for ret in (-0.5, -0.08, 0.0, 0.07, 0.6):
                    x = float(np.ravel(at_expiry(base, legs, ret, vol, rate, n))[0])
                    points.append([name, vol, rate, n, ret, None if np.isnan(x) else x])

rates = np.array(json.loads((DATA / "calendario.json").read_text())["juros"])
history = []
for t in ("PETR4", "MGLU3", "BOVA11"):
    d = json.loads((DATA / f"ativos/{t}.json").read_text())
    for name in STRUCTURES:
        _, ret, vol, rate = windows(d["precos"], rates[d["inicio"] :], 63)
        x = run(name, ret, vol, rate, 63)
        history.append([t, name, int((~np.isnan(x)).sum()), float(np.nanmean(x)), float(np.nanmin(x))])

(ROOT / "tests" / "parity.json").write_text(json.dumps({"points": points, "history": history}))
