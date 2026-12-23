"""Gera os dados do site a partir do export público do Lastro.

python -m trava --lastro ../lastro
"""

import argparse
import json
from pathlib import Path

import numpy as np

from .estruturas import ESTRUTURAS, montar
from .historico import PREMIO_VOL, intervalo, janelas, premio_de_empate, resumo, testar, vol_realizada

SITE = Path(__file__).resolve().parents[1] / "site" / "dados"
ETFS = {"BOVA11", "SMAL11"}
PRAZOS = [21, 63, 126]
CHOQUE = "2026-10-26"  # primeiro pregão após o segundo turno: Ibovespa em -13,88%


def ler(caminho):
    return json.loads(Path(caminho).read_text(encoding="utf-8"))


def linhas(tabela):
    return [dict(zip(tabela["colunas"], x, strict=True)) for x in tabela["dados"]]


def gravar(nome, obj):
    destino = SITE / nome
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def alinhar(cotacoes, posicao, total):
    """Série ajustada no calendário comum; pregão sem negócio repete o preço anterior."""
    serie = np.full(total, np.nan)
    for c in cotacoes:
        serie[posicao[c["data"]]] = c["ajustado"]
    validos = np.flatnonzero(~np.isnan(serie))
    inicio, fim = validos[0], validos[-1]
    corte = serie[inicio : fim + 1]
    ultimo = np.maximum.accumulate(np.where(np.isnan(corte), 0, np.arange(len(corte))))
    return int(inicio), corte[ultimo]


def choque(series, juros, posicao, calendario):
    """Estruturas de um mês montadas 21 pregões antes do choque e vencendo no dia dele."""
    fim = posicao[CHOQUE]
    ini = fim - 21
    ret = np.array([s[fim - o] / s[ini - o] - 1 for o, s in series.values()])
    dia = np.array([s[fim - o] / s[fim - 1 - o] - 1 for o, s in series.values()])
    vol = np.array([vol_realizada(s, ini - o) for o, s in series.values()])
    juro = np.full(len(ret), juros[ini])
    medias = {"acao": float(ret.mean())}
    piores = {"acao": float(ret.min())}
    for nome in ESTRUTURAS:
        x = testar(nome, ret, vol, juro, 21)
        medias[nome], piores[nome] = float(np.nanmean(x)), float(np.nanmin(x))
    return {
        "dia": CHOQUE, "montagem": calendario[ini], "acoes": len(ret),
        "queda_media_no_dia": float(dia.mean()), "medias": medias, "piores": piores,
    }  # fmt: skip


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--lastro", required=True, help="pasta do clone do repositório lastro")
    base = Path(ap.parse_args().lastro) / "web" / "public" / "data"

    indices = linhas(ler(base / "mercado/benchmarks.json"))
    calendario = [x["data"] for x in indices]
    posicao = {d: i for i, d in enumerate(calendario)}
    # juro do dia: CDI acumulado nos 21 pregões anteriores, anualizado (sem olhar o futuro)
    cdi = np.array([x["CDI"] for x in indices])
    juros = np.round((cdi[21:] / cdi[:-21]) ** (252 / 21) - 1, 5)
    juros = np.concatenate([np.full(21, juros[0]), juros])

    painel, series, blocos = [], {}, {n: [] for n in PRAZOS}
    for a in linhas(ler(base / "mercado/painel.json")):
        if a["classe"] != "acao" and a["ticker"] not in ETFS:
            continue
        bruto = ler(base / f"ativos/{a['ticker']}.json")["cotacoes"]
        nomes = list(bruto["colunas"])
        nomes[5] = "ajustado"
        cot = linhas({"colunas": nomes, "dados": bruto["dados"]})
        inicio, serie = alinhar(cot, posicao, len(calendario))
        if inicio + len(serie) != len(calendario) or len(serie) < 252 + max(PRAZOS) + 21:
            print(f"fora: {a['ticker']} (sem negócio na data-base ou histórico curto)")
            continue
        serie = np.array([float(f"{p:.6g}") for p in serie])
        gravar(f"ativos/{a['ticker']}.json", {"inicio": inicio, "precos": serie.tolist()})
        painel.append({
            "t": a["ticker"], "nome": a["nome"], "setor": a["setor"] or "ETF",
            "preco": a["fechamento"], "vol": round(vol_realizada(serie, len(serie) - 1), 6),
            "vol_sem": round(vol_realizada(serie, len(serie) - 1, posicao[CHOQUE] - inicio), 6),
            "volume": round(a["volume_medio_21d"]), "r12": a["retorno_12m"],
        })  # fmt: skip
        if a["classe"] == "acao":
            series[a["ticker"]] = (inicio, serie)
            for n in PRAZOS:
                idx, ret, vol, juro = janelas(serie, juros[inicio:], n)
                blocos[n].append((idx + inicio, ret, vol, juro))

    estudo = {"acoes": sum(p["setor"] != "ETF" for p in painel), "prazos": {}}
    estudo["choque"] = choque(series, juros, posicao, calendario)
    for n, b in blocos.items():
        idx, ret, vol, juro = (np.concatenate(c) for c in zip(*b, strict=True))
        saida = {"acao": resumo(ret, ret)}
        renda_fixa = (1 + juro) ** (n / 252) - 1
        for nome in ESTRUTURAS:
            x = testar(nome, ret, vol, juro, n)
            _, pernas = montar(nome, vol * (1 + PREMIO_VOL), juro, n)
            saida[nome] = resumo(x, ret) | {
                "teto_mediano": float(np.nanmedian(pernas[-1].k)) if pernas[-1].tipo == "call" else None,
                "sensibilidade": {
                    str(p): float(np.nanmean(testar(nome, ret, vol, juro, n, p))) for p in (-0.1, 0, 0.1, 0.2, 0.3)
                },
            }
        estudo["prazos"][n] = {
            "de": calendario[idx.min()], "ate": calendario[idx.max()], "n": len(ret),
            "cdi": float(renda_fixa.mean()), "quedas": float((ret < -0.10).mean()), "altas": float((ret > 0.10).mean()),
            "estruturas": saida,
            "ic_venda_coberta": intervalo(testar("venda_coberta", ret, vol, juro, n) - ret, idx, n),
            "ic_collar_cdi": intervalo(testar("collar", ret, vol, juro, n) - renda_fixa, idx, n),
            "empate_venda_coberta": premio_de_empate("venda_coberta", ret, vol, juro, n),
        }  # fmt: skip

    gravar("estudo.json", estudo)
    gravar("painel.json", {"data_base": calendario[-1], "juro": float(juros[-1]), "ativos": painel})
    gravar("calendario.json", {"datas": calendario, "juros": juros.tolist()})
    print(f"{len(painel)} ativos, data-base {calendario[-1]}")


if __name__ == "__main__":
    main()
