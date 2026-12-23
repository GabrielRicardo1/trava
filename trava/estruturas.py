"""As sete estruturas. Cada uma é uma base (ação ou caixa) mais pernas de opção.

O resultado é sempre medido sobre o valor da ação na montagem, o que permite
comparar estruturas diferentes na mesma régua:

    resultado = base + payoff das opções - prêmio líquido corrigido pelo CDI
"""

from dataclasses import dataclass

import numpy as np

from .precos import PREGOES_ANO, preco

CUSTO = 0.04  # metade do spread, como fração do prêmio de cada perna
K_MAX = 2.0


@dataclass(frozen=True)
class Perna:
    tipo: str  # call ou put
    qtd: int  # +1 comprada, -1 vendida
    k: object  # strike sobre S0 (número ou vetor)


def premio(p, vol, juro, n, custo=CUSTO):
    """Quanto a perna custa (positivo) ou rende (negativo), já com o spread."""
    return p.qtd * preco(p.tipo, p.k, vol, juro, n) * (1 + p.qtd * custo)


def _strike_da_call(alvo, vol, juro, n, custo):
    """Strike da call vendida cujo prêmio paga `alvo`. Bisseção entre 100% e 200%."""
    a, b = np.ones_like(vol), np.full_like(vol, K_MAX)
    for _ in range(50):
        m = (a + b) / 2
        rende = preco("call", m, vol, juro, n) * (1 - custo)
        a, b = np.where(rende > alvo, m, a), np.where(rende > alvo, b, m)
    return (a + b) / 2


def montar(nome, vol, juro, n, custo=CUSTO):
    """Devolve (base, pernas) da estrutura. `vol` e `juro` podem ser vetores."""
    vol, juro = np.atleast_1d(np.asarray(vol, float)), np.atleast_1d(np.asarray(juro, float))
    vol, juro = np.broadcast_arrays(vol, juro)

    def fixo(x):
        return np.full(vol.shape, x)

    def compra(tipo, k):
        return Perna(tipo, 1, fixo(k))

    if nome == "acao":
        return "acao", []
    if nome == "venda_coberta":
        return "acao", [Perna("call", -1, fixo(1.05))]
    if nome == "put_protetora":
        return "acao", [compra("put", 0.95)]
    if nome == "collar":
        put = compra("put", 0.95)
        k = _strike_da_call(premio(put, vol, juro, n, custo), vol, juro, n, custo)
        return "acao", [put, Perna("call", -1, k)]
    if nome == "fence":
        put, piso = compra("put", 0.95), Perna("put", -1, fixo(0.85))
        gasto = premio(put, vol, juro, n, custo) + premio(piso, vol, juro, n, custo)
        return "acao", [put, piso, Perna("call", -1, _strike_da_call(gasto, vol, juro, n, custo))]
    if nome == "trava_alta":
        return "caixa", [compra("call", 1.0), Perna("call", -1, fixo(1.10))]
    if nome == "put_vendida":
        return "caixa", [Perna("put", -1, fixo(0.95))]
    if nome == "capital_protegido":
        call = compra("call", 1.0)
        # orçamento: os juros do período, trazidos a valor presente
        verba = 1 - (1 + juro) ** (-n / PREGOES_ANO)
        falta = premio(call, vol, juro, n, custo) - verba
        k = _strike_da_call(falta, vol, juro, n, custo)
        # juro baixo demais: nem vendendo a call no dinheiro a conta fecha, então não monta
        k = np.where(k < 1 + 1e-6, np.nan, k)
        return "caixa", [call, Perna("call", -1, k)]
    raise ValueError(f"estrutura desconhecida: {nome}")


ESTRUTURAS = [
    "venda_coberta", "put_protetora", "collar", "fence",
    "trava_alta", "put_vendida", "capital_protegido",
]  # fmt: skip


def resultado(base, pernas, retorno, vol, juro, n, custo=CUSTO):
    """Resultado no vencimento, sobre S0, dado o retorno total da ação no período."""
    st = 1 + retorno
    fator = (1 + juro) ** (n / PREGOES_ANO)
    total = retorno if base == "acao" else fator - 1
    for p in pernas:
        intr = np.maximum(st - p.k, 0) if p.tipo == "call" else np.maximum(p.k - st, 0)
        total = total + p.qtd * intr - premio(p, vol, juro, n, custo) * fator
    return total
