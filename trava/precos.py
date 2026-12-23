"""Black-Scholes com o sorriso de volatilidade simplificado usado em todo o projeto.

Tudo é expresso como fração do preço da ação na montagem (S0 = 1). Dividendos não
entram na fórmula porque na B3 o strike é ajustado pelo provento em dinheiro: a
opção acompanha o retorno total da ação.
"""

import numpy as np
from scipy.special import ndtr

PREGOES_ANO = 252
INCLINACAO = 0.6  # quanto a vol relativa sobe por unidade de ln(S/K)
VOL_REL_MIN, VOL_REL_MAX = 0.7, 1.5


def vol_strike(vol_atm, k):
    """Vol implícita do strike: puts fora do dinheiro mais caras, calls mais baratas."""
    return vol_atm * np.clip(1 + INCLINACAO * np.log(1 / k), VOL_REL_MIN, VOL_REL_MAX)


def preco(tipo, k, vol_atm, juro, pregoes):
    """Prêmio justo de uma opção europeia, com S0 = 1 e juro anual composto."""
    t = pregoes / PREGOES_ANO
    s = vol_strike(vol_atm, k) * np.sqrt(t)
    vp = (1 + juro) ** -t
    d1 = np.log(1 / (k * vp)) / s + s / 2
    d2 = d1 - s
    if tipo == "call":
        return ndtr(d1) - k * vp * ndtr(d2)
    return k * vp * ndtr(-d2) - ndtr(-d1)
