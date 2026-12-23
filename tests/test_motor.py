import json
from pathlib import Path

import numpy as np
import pytest

from trava.estruturas import ESTRUTURAS, montar, premio, resultado
from trava.historico import intervalo, janelas, vol_realizada
from trava.historico import testar as rodar
from trava.precos import preco

VOL, JURO, N = 0.35, 0.1365, 63
DADOS = Path(__file__).resolve().parents[1] / "site" / "dados"


def curva(nome, st, vol=VOL, juro=JURO, n=N):
    base, pernas = montar(nome, vol, juro, n)
    return resultado(base, pernas, np.asarray(st, float) - 1, vol, juro, n)


def test_preco_de_referencia_hull():
    # Hull, Options, Futures and Other Derivatives: S=42, K=40, r=10% contínuo, vol=20%, T=0,5
    k = 40 / 42
    vol_sem_sorriso = 0.2 / (1 + 0.6 * np.log(1 / k))
    juro = np.exp(0.10) - 1
    assert 42 * preco("call", k, vol_sem_sorriso, juro, 126) == pytest.approx(4.76, abs=0.005)
    assert 42 * preco("put", k, vol_sem_sorriso, juro, 126) == pytest.approx(0.81, abs=0.005)


@pytest.mark.parametrize("k", [0.8, 0.95, 1.0, 1.2])
def test_paridade_put_call(k):
    vp = (1 + JURO) ** (-N / 252)
    assert preco("call", k, VOL, JURO, N) - preco("put", k, VOL, JURO, N) == pytest.approx(1 - k * vp)


@pytest.mark.parametrize("nome", ["collar", "fence"])
def test_custo_zero(nome):
    _, pernas = montar(nome, VOL, JURO, N)
    assert sum(premio(p, VOL, JURO, N) for p in pernas) == pytest.approx(0, abs=1e-9)


def test_collar_tem_piso_e_teto():
    x = curva("collar", np.linspace(0, 3, 301))
    assert x.min() == pytest.approx(-0.05, abs=1e-9)
    assert x.max() == pytest.approx(montar("collar", VOL, JURO, N)[1][1].k[0] - 1, abs=1e-9)


def test_fence_volta_a_perder_abaixo_do_piso():
    assert curva("fence", 0.85)[0] == pytest.approx(-0.05, abs=1e-9)
    assert curva("fence", 0.60)[0] == pytest.approx(-0.30, abs=1e-9)


def test_capital_protegido_nao_perde():
    assert curva("capital_protegido", np.linspace(0, 3, 301)).min() == pytest.approx(0, abs=1e-9)


def test_capital_protegido_nao_monta_com_juro_baixo():
    assert np.isnan(curva("capital_protegido", 1.0, juro=0.02)[0])


def test_historico_nao_olha_o_futuro():
    rng = np.random.default_rng(7)
    p = np.exp(np.cumsum(rng.normal(0, 0.02, 600)))
    alterado = p.copy()
    alterado[401:] *= 3
    assert vol_realizada(p, 400) == vol_realizada(alterado, 400)


def test_vetor_igual_a_escalar():
    vols, juros = np.array([0.2, 0.5]), np.array([0.05, 0.14])
    for nome in ESTRUTURAS:
        junto = rodar(nome, np.array([-0.2, 0.2]), vols, juros, N)
        for i, r in enumerate((-0.2, 0.2)):
            so = rodar(nome, np.array([r]), vols[i : i + 1], juros[i : i + 1], N)
            np.testing.assert_allclose(junto[i], so[0])


def test_estudo_publicado_bate_com_os_dados():
    """Recalcula o número principal do estudo a partir das séries publicadas no site."""
    painel = json.loads((DADOS / "painel.json").read_text())["ativos"]
    juros = np.array(json.loads((DADOS / "calendario.json").read_text())["juros"])
    x, r = [], []
    for a in painel:
        if a["setor"] == "ETF":
            continue
        d = json.loads((DADOS / f"ativos/{a['t']}.json").read_text())
        _, ret, vol, juro = janelas(d["precos"], juros[d["inicio"] :], 63)
        x.append(rodar("venda_coberta", ret, vol, juro, 63))
        r.append(ret)
    x, r = np.concatenate(x), np.concatenate(r)
    pub = json.loads((DADOS / "estudo.json").read_text())["prazos"]["63"]["estruturas"]
    assert x.mean() == pytest.approx(pub["venda_coberta"]["media"])
    assert r.mean() == pytest.approx(pub["acao"]["media"])


def test_intervalo_respeita_a_dependencia():
    """Repetir a mesma observação em 50 ações não pode estreitar o intervalo."""
    rng = np.random.default_rng(3)
    x, idx = rng.normal(0.01, 0.1, 40), np.arange(40) * 63
    um, muitos = intervalo(x, idx, 63), intervalo(np.repeat(x, 50), np.repeat(idx, 50), 63)
    assert um["de"] == pytest.approx(muitos["de"]) and um["ate"] == pytest.approx(muitos["ate"])
    assert um["de"] < um["media"] < um["ate"]


def test_vol_sem_choque_ignora_so_aquele_dia():
    rng = np.random.default_rng(5)
    r = rng.normal(0, 0.02, 300)
    r[280] = -0.5
    p = np.exp(np.concatenate([[0], np.cumsum(r)]))
    assert vol_realizada(p, 300) > 0.6
    assert 0.25 < vol_realizada(p, 300, sem=281) < 0.40
