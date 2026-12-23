"""Leitor do COTAHIST testado com linhas montadas à mão, no layout oficial de 245 posições."""

import numpy as np
import pytest

from trava.historico import PREMIO_VOL, vol_realizada
from trava.precos import preco, vol_strike
from trava.premios import comparar, implicita, ler, resumir

ISIN = "BRPETRACNPR6"


def linha(mercado, ticker, fechamento, data="20260105", bdi="02", negocios=100, strike=0.0, venc="00000000"):
    x = [" "] * 245

    def poe(inicio, texto):
        x[inicio - 1 : inicio - 1 + len(texto)] = texto

    poe(1, "01" + data + bdi + ticker.ljust(12) + mercado)
    poe(109, f"{round(fechamento * 100):013d}")
    poe(148, f"{negocios:05d}")
    poe(189, f"{round(strike * 100):013d}")
    poe(203, venc)
    poe(211, "0000001")
    poe(231, ISIN)
    return "".join(x) + "\n"


def test_leitura_por_posicao():
    vista, opcoes = ler(
        [
            linha("010", "PETR4", 41.83),
            linha("070", "PETRC44", 1.27, bdi="78", strike=44.10, venc="20260320"),
            linha("080", "PETRO38", 0.90, bdi="82", strike=38.00, venc="20260320", negocios=3),
            linha("010", "XXXX3", 10.0),
        ],
        {"PETR4"},
    )
    assert vista == {("20260105", ISIN): ("PETR4", 41.83)}
    assert opcoes == [("20260105", ISIN, "call", 44.10, "20260320", 1.27)]


@pytest.mark.parametrize("tipo,k", [("call", 1.05), ("put", 0.9)])
def test_implicita_recupera_a_vol(tipo, k):
    p = preco(tipo, k, 0.35, 0.13, 50)
    assert implicita(tipo, k, p, 0.13, 50) == pytest.approx(vol_strike(0.35, k), abs=1e-6)


def test_modelo_igual_ao_mercado_da_erro_zero():
    rng = np.random.default_rng(1)
    precos = 40 * np.exp(np.cumsum(rng.normal(0, 0.02, 400)))
    datas = [str(d) for d in np.arange("2025-01-01", "2026-12-31", dtype="datetime64[D]") if np.is_busday(d)][:400]
    posicao, juros = {d: i for i, d in enumerate(datas)}, [0.13] * 400
    vista, opcoes = {}, []
    for i in range(260, 340):
        d = datas[i].replace("-", "")
        s0 = precos[i]
        vista[d, ISIN] = ("PETR4", s0)
        p = preco("call", 1.0, vol_realizada(precos, i) * (1 + PREMIO_VOL), 0.13, 50) * s0
        opcoes.append((d, ISIN, "call", s0, datas[i + 50].replace("-", ""), p))
    x = comparar(vista, opcoes, {"PETR4": (0, precos)}, juros, posicao)
    r = resumir(x)
    assert r["n"] == 80
    assert r["premio_vol"]["3 meses"] == pytest.approx(PREMIO_VOL, abs=1e-3)
    assert r["erro_absoluto"] == pytest.approx(0, abs=1e-6)
