"""Teste histórico: monta cada estrutura uma vez por mês e leva até o vencimento.

Só usa o que se sabia no dia: a vol vem dos retornos até a montagem e o juro é o CDI
vigente. O prêmio é de modelo, com a vol calibrada pelos prêmios negociados do COTAHIST.
"""

import numpy as np

from .estruturas import CUSTO, montar, resultado
from .precos import PREGOES_ANO

PASSO = 21
JANELA_LONGA, JANELA_CURTA = 252, 63
# adicional da vol implícita sobre a realizada. Calibrado no COTAHIST (trava.premios): de 2015 a 2026,
# a implícita no dinheiro ficou entre 2,5% abaixo e 0,5% acima da realizada, conforme o prazo
PREMIO_VOL = 0.0


def vol_realizada(precos, i, sem=None):
    """Média da vol de 3 e de 12 meses, com retornos até o pregão i.

    `sem` retira da conta o retorno de um pregão: serve para um choque isolado, que o
    mercado não projeta para os meses seguintes.
    """
    r = np.diff(np.log(precos[i - JANELA_LONGA : i + 1]))
    if sem is not None and 0 <= (j := sem - (i - JANELA_LONGA) - 1) < len(r):
        r[j] = np.nan
    return (np.nanstd(r, ddof=1) + np.nanstd(r[-JANELA_CURTA:], ddof=1)) / 2 * np.sqrt(PREGOES_ANO)


def janelas(precos, juros, n):
    """Índice de montagem, retorno até o vencimento, vol e juro de cada janela.

    `precos` é a série ajustada por proventos e `juros` a taxa anual do mesmo pregão.
    """
    precos = np.asarray(precos, float)
    idx = np.arange(JANELA_LONGA, len(precos) - n, PASSO)
    ret = precos[idx + n] / precos[idx] - 1
    vol = np.array([vol_realizada(precos, i) for i in idx])
    return idx, ret, vol, np.asarray(juros, float)[idx]


def testar(nome, ret, vol, juro, n, premio_vol=PREMIO_VOL, custo=CUSTO):
    v = vol * (1 + premio_vol)
    base, pernas = montar(nome, v, juro, n, custo)
    return resultado(base, pernas, ret, v, juro, n, custo)


def premio_de_empate(nome, ret, vol, juro, n):
    """Quanto a implícita precisa superar a realizada para a média empatar com a da ação."""
    a, b = -0.3, 1.0
    for _ in range(40):
        m = (a + b) / 2
        a, b = (m, b) if testar(nome, ret, vol, juro, n, m).mean() < ret.mean() else (a, m)
    return (a + b) / 2


def intervalo(dif, idx, n, sorteios=5000, semente=42):
    """Média de `dif` e intervalo de 95%, sorteando blocos de calendário inteiros.

    As ações caem juntas e as janelas se sobrepõem, então a unidade sorteada é o período
    (pelo menos um trimestre) com todas as ações dentro dele, e não a montagem isolada.
    """
    ok = ~np.isnan(dif)
    _, bloco = np.unique(idx[ok] // max(n, 63), return_inverse=True)
    soma, conta = np.bincount(bloco, dif[ok]), np.bincount(bloco)
    s = np.random.default_rng(semente).integers(0, len(soma), (sorteios, len(soma)))
    medias = soma[s].sum(1) / conta[s].sum(1)
    a, b = np.quantile(medias, [0.025, 0.975])
    return {"media": float(dif[ok].mean()), "de": float(a), "ate": float(b), "blocos": len(soma)}


def resumo(x, ret):
    """Estatísticas de uma distribuição de resultados, contra a ação no mesmo período.

    Janelas em que a estrutura não monta (NaN) saem da conta e aparecem em `nao_montou`.
    """
    total = len(x)
    ok = ~np.isnan(x)
    x, ret = x[ok], ret[ok]
    queda, alta = ret < -0.10, ret > 0.10
    return {
        "n": int(len(x)),
        "nao_montou": float(1 - len(x) / total),
        "media": float(x.mean()),
        "mediana": float(np.median(x)),
        # tolerância: no capital protegido o "zero" sai como ±1e-16 e mudava de máquina para máquina
        "positivo": float((x > 1e-9).mean()),
        "venceu_acao": float((x > ret + 1e-12).mean()),
        "p5": float(np.quantile(x, 0.05)),
        "pior": float(x.min()),
        "na_queda": float(x[queda].mean()),
        "na_alta": float(x[alta].mean()),
    }
