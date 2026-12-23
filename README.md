# Trava

[![testes e site](https://github.com/GabrielRicardo1/trava/actions/workflows/site.yml/badge.svg)](https://github.com/GabrielRicardo1/trava/actions/workflows/site.yml)

**[Abrir o site](https://gabrielricardo1.github.io/trava/)** · [Portfólio](https://gabrielricardo1.github.io/) · dados do [Lastro](https://github.com/GabrielRicardo1/lastro)

Bancada para estudar operações estruturadas: parte do perfil e do objetivo de um investidor, monta a operação, mostra o pior caso, testa no histórico do próprio ativo e explica tudo em português claro.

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

- A venda coberta ganha da ação com frequência e rende menos. Bateu a ação em 67% das vezes, mas rendeu 3,3% na média, contra 4,9% da ação. A diferença de -1,6 p.p. não se explica pelo acaso: o intervalo de 95% vai de -3,0 a -0,3 p.p. As médias só empatariam com a vol implícita 22% acima da realizada.
- O collar funciona como seguro. Quando a ação caiu mais de 10%, ele perdeu 5% em vez de 21%. Na média rendeu 2,2%, contra 2,4% do CDI, sem diferença estatística (-1,0 a +0,4 p.p.).
- O fence protege só até 85% do preço. No choque de 26/10/2026, o pior fence perdeu 32%. O pior collar, 5%.

Os intervalos vêm de bootstrap por blocos de trimestre, porque as janelas se sobrepõem e as ações caem juntas. Os prêmios saem de Black-Scholes, com a vol calibrada pelos prêmios negociados: em 1,14 milhão de opções do COTAHIST da B3, de 2015 a 2026, a vol implícita no dinheiro ficou entre 2,5% abaixo e 0,5% acima da realizada, conforme o prazo. A primeira versão supunha 10% acima, e com ela a diferença da venda coberta cabia no acaso. O módulo `trava.premios` refaz essa conferência, e as suposições e os vieses estão na tela Método.

## Como funciona

```
trava/precos.py       Black-Scholes com sorriso simplificado
trava/estruturas.py   as sete estruturas e o resultado no vencimento
trava/historico.py    montagem mensal, sem olhar o futuro
trava/premios.py      confere o modelo contra os prêmios negociados (COTAHIST)
trava/__main__.py     lê o export do Lastro e grava site/dados
site/                 HTML, CSS e JavaScript, sem build e sem dependência, com os tokens do portfólio
tests/                testes do motor e paridade entre Python e JavaScript
```

O motor existe em Python, para o estudo, e em JavaScript, para a tela responder na hora. O teste de paridade garante que os dois dão o mesmo número.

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
python -m trava.premios --cotahist ../lastro/dados/brutos/b3
```

Testes:

```bash
pytest
python tests/gerar_paridade.py && node --test tests/paridade.test.mjs
```

## Aviso

Projeto de estudo. Clientes e casos são fictícios, e as regras de adequação são um exemplo didático. Nada aqui é recomendação de investimento.

## Licença

MIT. Veja [LICENSE](LICENSE).
