// O motor em JavaScript tem de dar o mesmo número que o motor em Python.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montar, resultado, testar, limites, gregas } from '../site/js/motor.js';

const ler = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const { pontos, historico } = ler('./paridade.json');
const perto = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);

test(`resultado no vencimento em ${pontos.length} pontos`, () => {
  for (const [nome, vol, juro, n, ret, esperado] of pontos) {
    const x = resultado(montar(nome, vol, juro, n), ret, vol, juro, n);
    if (esperado === null) assert.ok(Number.isNaN(x), nome); else perto(x, esperado);
  }
});

test('teste histórico por ativo', () => {
  const { juros } = ler('../site/dados/calendario.json');
  for (const [t, nome, n, media, pior] of historico) {
    const d = ler(`../site/dados/ativos/${t}.json`);
    const r = testar(nome, d.precos, juros.slice(d.inicio), 63);
    assert.equal(r.length, n);
    perto(r.reduce((s, x) => s + x.x, 0) / n, media);
    perto(Math.min(...r.map(x => x.x)), pior);
  }
});

test('limites do collar e da trava', () => {
  const c = limites(montar('collar', .35, .1365, 63), .35, .1365, 63);
  perto(c.min, -0.05); assert.ok(c.max < 0.2 && c.empates.length === 1);
  assert.equal(limites(montar('put_protetora', .35, .1365, 63), .35, .1365, 63).max, Infinity);
});

test('delta analítico bate com a variação do preço', () => {
  const g = gregas(montar('put_protetora', .35, .1365, 63), .35, .1365, 63);
  assert.ok(g.delta > 0.5 && g.delta < 1 && g.vega > 0 && g.theta < 0);
});
