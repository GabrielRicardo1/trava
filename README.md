# Trava

**English** · [Português](README.pt-BR.md) · [Live site](https://gabrielricardo1.github.io/trava/)

[![tests and site](https://github.com/GabrielRicardo1/trava/actions/workflows/site.yml/badge.svg)](https://github.com/GabrielRicardo1/trava/actions/workflows/site.yml)

[Portfolio](https://gabrielricardo1.github.io/) · data from [Lastro](https://github.com/GabrielRicardo1/lastro)

A workbench for studying structured option trades on Brazilian stocks. It starts from an investor's risk profile and goal, sets up the trade, shows the worst case, backtests it on the stock's own history and explains it in plain language. The site opens in Portuguese; the PT-BR | EN toggle in the header switches the language, and the address also accepts `?lang=en`.

![Build screen](docs/montar.png)

## What is in it

| Screen | What it answers |
|---|---|
| **Build** | For this investor, with this position and this goal, which structure makes sense? Shows the payoff at expiry, structures side by side, the order ticket, greeks, suitability, the backtest on the stock and a plain-language explanation. |
| **Study** | What does each structure deliver when the stock falls, when it rises and on average? And on Oct 26, 2026, when the Ibovespa fell 13.88%? |
| **Cases** | Ten fictitious suitability situations: what the best decision is and how to explain it. In some of them, the right answer is to set up nothing. |
| **Methodology** | What is measured, what is assumed and what the backtest does not see. |

Structures: covered call, protective put, collar, put-spread collar (fence), bull call spread, cash-secured put and principal-protected structure.

## What the study found

One setup a month on 79 stocks, from 2015 to 2026, with a 3-month term (9,863 setups):

- The covered call beats the stock often and returns less. It beat the stock 67% of the time, but returned 3.3% on average, against 4.9% for the stock. For the -1.6 percentage point gap, the 95% interval sits below zero, but close to it: from -3.0 to -0.3 p.p. Resampling whole years instead of quarters, it runs from -3.2 to -0.1 and stays below. The conclusion holds given the premium model, whose error is not part of the interval: the averages would only match with implied vol 22% above realized. Only stocks that are liquid today are included, which favors the stock in this comparison.
- Adjusted for risk, the gap remains. Dividing the mean return over CDI by its standard deviation, per quarter, the stock scores 0.11, the covered call 0.07 and the collar -0.05.
- The collar works as insurance. When the stock fell more than 10%, it lost 5% instead of 21%. On average it returned 2.2%, against 2.4% for CDI, with no statistical difference (-1.0 to +0.4 p.p.).
- The fence only protects down to 85% of the price. In the Oct 26, 2026 shock, with positions set up on Sep 24 for the November expiry (Nov 19; October's, on Oct 16, came before the drop) and marked at the close with the model, the worst fence was down 32.9% and the worst collar 5.7%. The mark uses realized vol up to that day, which went from 30% to 48% at the median. In a shock implied vol rises further than that, so the model tends to understate the puts bought and the cost of buying back the options sold: with vol 50% higher, the worst collar would be down 5.2% and the worst fence 34.7%.

The intervals come from a block bootstrap over quarters, because the windows overlap and stocks fall together. Premiums come from Black-Scholes, with vol calibrated to traded premiums: across 1.14 million options in B3's COTAHIST files, from 2015 to 2026, the ratio of at-the-money implied vol to realized vol ranged from 0.975 to 1.005, depending on the term. The first version assumed implied vol 10% above realized, and under that assumption the covered call gap could have been chance. The `trava.premiums` module reruns this check, and the assumptions and biases are on the Methodology screen.

## How it works

```
trava/pricing.py      Black-Scholes with a simplified smile
trava/structures.py   the seven structures, the result at expiry and the mark before it
trava/backtest.py     monthly setups with no look-ahead, summary and block intervals
trava/premiums.py     checks the model against traded premiums (COTAHIST)
trava/__main__.py     reads Lastro's export and writes site/data
site/                 HTML, CSS and JavaScript, no build step and no dependencies, with the portfolio's design tokens
tests/                tests for the engine, the COTAHIST reader, Python and JavaScript parity and both languages
```

The engine exists in Python, for the study, and in JavaScript (`site/js/engine.js`), so the screen responds instantly. The parity test makes sure both return the same number. The code is in English; the on-screen text lives in the dictionaries `site/i18n/pt-BR.js` and `site/i18n/en.js`, and the JSON files in `site/data` keep their Portuguese keys.

## Running it

```bash
python -m http.server 8000 --directory site    # http://localhost:8000
```

Rebuilding the data and the study:

```bash
pip install -e ".[dev]"
git clone https://github.com/GabrielRicardo1/lastro ../lastro
python -m trava --lastro ../lastro
```

Checking the model against traded premiums (uses the yearly B3 files that Lastro downloads):

```bash
python -m trava.premiums --cotahist ../lastro/dados/brutos/b3
```

Tests:

```bash
pytest
python tests/make_parity.py && node --test tests/parity.test.mjs tests/i18n.test.mjs
```

## Disclaimer

A study project. Clients and cases are fictitious, and the suitability rules are a teaching example. Nothing here is investment advice.

## License

MIT. See [LICENSE](LICENSE).
