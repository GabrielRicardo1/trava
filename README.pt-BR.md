# Trava

[English](README.md) · **Português** · [Abrir o site](https://gabrielricardo1.github.io/trava/)

[![testes e site](https://github.com/GabrielRicardo1/trava/actions/workflows/site.yml/badge.svg)](https://github.com/GabrielRicardo1/trava/actions/workflows/site.yml)

[Portfólio](https://gabrielricardo1.github.io/) · dados do [Lastro](https://github.com/GabrielRicardo1/lastro)

Bancada para estudar operações estruturadas: parte do perfil e do objetivo de um investidor, monta a operação, mostra o pior caso, testa no histórico do próprio ativo e explica tudo em português claro. O site abre em português; o seletor PT-BR | EN no topo troca o idioma, e o endereço aceita `?lang=en`.

![Tela Montar](docs/montar.png)

## O que tem

| Tela | Pergunta que responde |
|---|---|
| **Montar** | Para este investidor, com esta posição e este objetivo, qual estrutura faz sentido? Mostra resultado no vencimento, estruturas lado a lado, boleta, gregas, adequação ao perfil, histórico no ativo e uma explicação em linguagem simples. |
| **Estudo** | O que cada estrutura entrega quando a ação cai, quando sobe e na média? E em 26/10/2026, quando o Ibovespa caiu 13,88%? |
| **Casos** | Dez situações fictícias sobre adequação ao perfil: qual é a melhor decisão e como explicá-la. Em algumas, a resposta certa é não montar nada. |
| **Método** | O que é medido, o que é suposto e o que o teste não vê. |

Estruturas: venda coberta, put protetora, collar, fence, trava de alta, venda de put com caixa e capital protegido.

## O que o estudo encontrou

Uma montagem por mês em 79 ações, de 2015 a 2026, no prazo de 3 meses (9.863 montagens):

- A venda coberta ganha da ação com frequência e rende menos. Bateu a ação em 67% das vezes, mas rendeu 3,3% na média, contra 4,9% da ação. Para a diferença de -1,6 p.p., o intervalo de 95% fica abaixo de zero, mas perto dele: de -3,0 a -0,3 p.p. Sorteando anos inteiros em vez de trimestres, vai de -3,2 a -0,1 e continua abaixo. A conclusão vale dado o modelo de prêmio, cujo erro não entra no intervalo: as médias só empatariam com a vol implícita 22% acima da realizada. Só entram ações líquidas hoje, o que favorece a ação nesta comparação.
- Ajustada ao risco, a diferença continua. Dividindo a média acima do CDI pelo desvio padrão, no trimestre, a ação fica em 0,11, a venda coberta em 0,07 e o collar em -0,05.
- O collar funciona como seguro. Quando a ação caiu mais de 10%, ele perdeu 5% em vez de 21%. Na média rendeu 2,2%, contra 2,4% do CDI, sem diferença estatística (-1,0 a +0,4 p.p.).
- O fence protege só até 85% do preço. No choque de 26/10/2026, com as posições montadas em 24/09 para o vencimento de novembro (19/11; o de outubro, 16/10, veio antes da queda) e marcadas no fechamento pelo modelo, o pior fence perdia 32,9% e o pior collar, 5,7%. A marcação usa a vol realizada até aquele dia, que passou de 30% para 48% na mediana. Num choque a implícita sobe mais do que isso, e o modelo tende a subestimar as puts compradas e o custo de recomprar as opções vendidas: com a vol 50% maior, o pior collar perderia 5,2% e o pior fence, 34,7%.

Os intervalos vêm de bootstrap por blocos de trimestre, porque as janelas se sobrepõem e as ações caem juntas. Os prêmios saem de Black-Scholes, com a vol calibrada pelos prêmios negociados: em 1,14 milhão de opções do COTAHIST da B3, de 2015 a 2026, a razão entre a vol implícita no dinheiro e a realizada ficou entre 0,975 e 1,005, conforme o prazo. A primeira versão supunha 10% acima, e com ela a diferença da venda coberta cabia no acaso. O módulo `trava.premiums` refaz essa conferência, e as suposições e os vieses estão na tela Método.

## Como funciona

```
trava/pricing.py      Black-Scholes com sorriso simplificado
trava/structures.py   as sete estruturas, o resultado no vencimento e a marcação antes dele
trava/backtest.py     montagem mensal sem olhar o futuro, resumo e intervalos por blocos
trava/premiums.py     confere o modelo contra os prêmios negociados (COTAHIST)
trava/__main__.py     lê o export do Lastro e grava site/data
site/                 HTML, CSS e JavaScript, sem build e sem dependência, com os tokens do portfólio
tests/                testes do motor, do leitor do COTAHIST, da paridade entre Python e JavaScript e dos dois idiomas
```

O motor existe em Python, para o estudo, e em JavaScript (`site/js/engine.js`), para a tela responder na hora. O teste de paridade garante que os dois dão o mesmo número. O código está em inglês; os textos da tela ficam nos dicionários `site/i18n/pt-BR.js` e `site/i18n/en.js`, e os arquivos JSON de `site/data` mantêm as chaves em português.

## Rodar

```bash
python -m http.server 8000 --directory site    # http://localhost:8000
```

Refazer os dados e o estudo:

```bash
pip install -e ".[dev]"
git clone https://github.com/GabrielRicardo1/lastro ../lastro
python -m trava --lastro ../lastro
```

Conferir o modelo contra os prêmios negociados (usa os arquivos anuais da B3 que o Lastro baixa):

```bash
python -m trava.premiums --cotahist ../lastro/dados/brutos/b3
```

Testes:

```bash
pytest
python tests/make_parity.py && node --test tests/parity.test.mjs tests/i18n.test.mjs
```

## Aviso

Projeto de estudo. Clientes e casos são fictícios, e as regras de adequação são um exemplo didático. Nada aqui é recomendação de investimento.

## Licença

MIT. Veja [LICENSE](LICENSE).
