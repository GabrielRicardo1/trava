"""Grava em JSON os resultados do motor Python que o teste em JavaScript confere."""

import json
from pathlib import Path

import numpy as np

from trava.estruturas import ESTRUTURAS, montar, resultado
from trava.historico import janelas, testar

RAIZ = Path(__file__).resolve().parents[1]
DADOS = RAIZ / "site" / "dados"

pontos = []
for nome in ESTRUTURAS:
    for vol in (0.18, 0.35, 0.8):
        for juro in (0.02, 0.1365):
            for n in (21, 63, 126):
                base, pernas = montar(nome, vol, juro, n)
                for ret in (-0.5, -0.08, 0.0, 0.07, 0.6):
                    x = float(np.ravel(resultado(base, pernas, ret, vol, juro, n))[0])
                    pontos.append([nome, vol, juro, n, ret, None if np.isnan(x) else x])

juros = np.array(json.loads((DADOS / "calendario.json").read_text())["juros"])
historico = []
for t in ("PETR4", "MGLU3", "BOVA11"):
    d = json.loads((DADOS / f"ativos/{t}.json").read_text())
    for nome in ESTRUTURAS:
        _, ret, vol, juro = janelas(d["precos"], juros[d["inicio"] :], 63)
        x = testar(nome, ret, vol, juro, 63)
        historico.append([t, nome, int((~np.isnan(x)).sum()), float(np.nanmean(x)), float(np.nanmin(x))])

(RAIZ / "tests" / "paridade.json").write_text(json.dumps({"pontos": pontos, "historico": historico}))
