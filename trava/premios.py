"""Confere o prêmio do modelo contra o negociado, com os arquivos COTAHIST da B3.

    python -m trava.premios --cotahist ../lastro/dados/brutos/b3

Lê as opções de compra e venda sobre as ações do site, calcula a vol implícita do último
negócio e compara com a vol que o modelo teria usado naquele dia. Grava dados/premios.json,
que a tela Estudo mostra quando existe.
"""

import argparse
import io
import json
import zipfile
from pathlib import Path

import numpy as np

from .historico import JANELA_LONGA, PREMIO_VOL, vol_realizada
from .precos import INCLINACAO, preco, vol_strike

DADOS = Path(__file__).resolve().parents[1] / "site" / "dados"
VISTA, CALL, PUT = "010", "070", "080"
LOTE_PADRAO = {"02", "14"}
MIN_NEGOCIOS = 20
PRAZOS = {"1 mês": (10, 31), "3 meses": (42, 84), "6 meses": (100, 150)}
FAIXAS = {"85% a 93%": (0.85, 0.93), "93% a 98%": (0.93, 0.98), "98% a 102%": (0.98, 1.02),
          "102% a 107%": (1.02, 1.07), "107% a 115%": (1.07, 1.15)}  # fmt: skip


def linhas_do_ano(caminho):
    """Percorre o arquivo linha a linha: um ano inteiro não precisa caber na memória."""
    with zipfile.ZipFile(caminho) as z, z.open(z.namelist()[0]) as f:
        yield from io.TextIOWrapper(f, encoding="latin-1")


def ler(linhas, tickers):
    """Fechamento à vista por (data, ISIN) e opções com negócio suficiente."""
    vista, opcoes = {}, []
    for x in linhas:
        if x[:2] != "01":
            continue
        mercado = x[24:27]
        if mercado not in (VISTA, CALL, PUT):
            continue
        fator = int(x[210:217]) or 1
        fechamento = int(x[108:121]) / 100 / fator
        data, isin = x[2:10], x[230:242]
        if mercado == VISTA:
            if x[10:12] in LOTE_PADRAO and x[12:24].strip() in tickers:
                vista[data, isin] = (x[12:24].strip(), fechamento)
        elif int(x[147:152]) >= MIN_NEGOCIOS:
            strike = int(x[188:201]) / 100 / fator
            opcoes.append((data, isin, "call" if mercado == CALL else "put", strike, x[202:210], fechamento))
    return vista, opcoes


def implicita(tipo, k, premio, juro, n):
    """Vol do strike que reproduz o prêmio. NaN quando não há solução entre 3% e 300%."""

    def f(v):
        # `preco` recebe a vol no dinheiro; divide pelo sorriso para usar a vol do strike direto
        return preco(tipo, k, v / (vol_strike(1.0, k)), juro, n) - premio

    a, b = 0.03, 3.0
    if f(a) > 0 or f(b) < 0:
        return np.nan
    for _ in range(50):
        m = (a + b) / 2
        a, b = (a, m) if f(m) > 0 else (m, b)
    return (a + b) / 2


def iso(d):
    return f"{d[:4]}-{d[4:6]}-{d[6:]}"


def pregoes_ate(inicio, fim, posicao):
    if fim in posicao:
        return posicao[fim] - posicao[inicio]
    return round(int(np.busday_count(inicio, fim)) * 252 / 261)


def comparar(vista, opcoes, series, juros, posicao):
    """Uma linha por opção fora do dinheiro: ano, prazo, strike relativo, razão das vols e prêmios."""
    fora, cache = [], {}
    for data, isin, tipo, strike, venc, premio in opcoes:
        achado = vista.get((data, isin))
        dia = iso(data)
        if not achado or dia not in posicao or strike <= 0:
            continue
        ticker, s0 = achado
        k = strike / s0
        if not 0.85 <= k <= 1.15 or (tipo == "call" and k < 0.98) or (tipo == "put" and k > 1.02):
            continue
        n = pregoes_ate(dia, iso(venc), posicao)
        if not 10 <= n <= 150:
            continue
        inicio, precos = series[ticker]
        i = posicao[dia] - inicio
        if i < JANELA_LONGA:
            continue
        rv = cache.setdefault((ticker, i), vol_realizada(precos, i))
        juro = juros[posicao[dia]]
        iv = implicita(tipo, k, premio / s0, juro, n)
        if np.isnan(iv):
            continue
        modelo = preco(tipo, k, rv * (1 + PREMIO_VOL), juro, n) * s0
        fora.append((int(data[:4]), n, k, iv / rv, modelo / premio - 1))
    return np.array(fora, float).reshape(-1, 5)


def resumir(x):
    ano, n, k, razao, erro = x.T
    noprazo = {p: (n >= a) & (n <= b) for p, (a, b) in PRAZOS.items()}
    dinheiro = (k >= 0.98) & (k <= 1.02)

    def med(m, v):
        return round(float(np.median(v[m])), 4) if m.sum() >= 30 else None

    return {
        "n": len(x),
        "anos": [int(ano.min()), int(ano.max())],
        "sorriso": {p: {f: med(m & (k >= a) & (k < b), razao) for f, (a, b) in FAIXAS.items()}
                    for p, m in noprazo.items()},
        "premio_vol": {p: med(m & dinheiro, razao - 1) for p, m in noprazo.items()},
        "premio_vol_ano": {int(a): med((ano == a) & dinheiro, razao - 1) for a in np.unique(ano)},
        "erro_mediano": med(np.ones(len(x), bool), erro),
        "erro_absoluto": med(np.ones(len(x), bool), np.abs(erro)),
        "modelo": {"premio_vol": PREMIO_VOL, "inclinacao": INCLINACAO},
    }  # fmt: skip


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cotahist", required=True, help="pasta com os arquivos COTAHIST_A<ano>.ZIP")
    ap.add_argument("--desde", type=int, default=2015)
    a = ap.parse_args()

    cal = json.loads((DADOS / "calendario.json").read_text())
    posicao = {d: i for i, d in enumerate(cal["datas"])}
    series = {}
    for arq in (DADOS / "ativos").glob("*.json"):
        d = json.loads(arq.read_text())
        series[arq.stem] = (d["inicio"], np.array(d["precos"]))

    partes = []
    for arq in sorted(Path(a.cotahist).glob("COTAHIST_A*.ZIP")):
        if int(arq.stem[-4:]) < a.desde:
            continue
        partes.append(comparar(*ler(linhas_do_ano(arq), series), series, cal["juros"], posicao))
        print(arq.name, len(partes[-1]), "opções comparadas", flush=True)
    x = np.concatenate(partes) if partes else np.empty((0, 5))
    if len(x) < 30:
        raise SystemExit("Poucas opções encontradas: confira a pasta e o layout antes de publicar.")
    r = resumir(x)
    (DADOS / "premios.json").write_text(json.dumps(r, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(r, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
