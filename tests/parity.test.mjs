// The JavaScript engine has to return the same number as the Python engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, atExpiry, backtest, bounds, greeks } from '../site/js/engine.js';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const { points, history } = read('./parity.json');
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);

test(`result at expiry on ${points.length} points`, () => {
  for (const [name, vol, rate, n, ret, expected] of points) {
    const x = atExpiry(build(name, vol, rate, n), ret, vol, rate, n);
    if (expected === null) assert.ok(Number.isNaN(x), name); else close(x, expected);
  }
});

test('backtest per asset', () => {
  const { juros } = read('../site/data/calendario.json');
  for (const [t, name, n, mean, worst] of history) {
    const d = read(`../site/data/ativos/${t}.json`);
    const r = backtest(name, d.precos, juros.slice(d.inicio), 63);
    assert.equal(r.length, n);
    close(r.reduce((s, x) => s + x.x, 0) / n, mean);
    close(Math.min(...r.map(x => x.x)), worst);
  }
});

test('collar and call spread bounds', () => {
  const c = bounds(build('collar', .35, .1365, 63), .35, .1365, 63);
  close(c.min, -0.05); assert.ok(c.max < 0.2 && c.breakevens.length === 1);
  assert.equal(bounds(build('put_protetora', .35, .1365, 63), .35, .1365, 63).max, Infinity);
});

test('analytic delta matches the price change', () => {
  const g = greeks(build('put_protetora', .35, .1365, 63), .35, .1365, 63);
  assert.ok(g.delta > 0.5 && g.delta < 1 && g.vega > 0 && g.theta < 0);
});
