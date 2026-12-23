// Motor de precificação e montagem. Mesmas contas de trava/precos.py, estruturas.py e
// historico.py; tests/paridade.test.mjs garante que os dois lados dão o mesmo número.
// Tudo é fração do preço da ação na montagem (S0 = 1).

export const ANO = 252, CUSTO = 0.04, PREMIO_VOL = 0.10;
const INCLINACAO = 0.6, JANELA = 252, CURTA = 63, PASSO = 21;

// Normal acumulada em dupla precisão (Hart, 1968, na forma de West, 2005)
export function normal(x) {
  const a = Math.abs(x);
  if (a > 37) return x > 0 ? 1 : 0;
  const e = Math.exp(-a * a / 2);
  let r;
  if (a < 7.07106781186547) {
    const n = ((((((3.52624965998911e-2 * a + 0.700383064443688) * a + 6.37396220353165) * a + 33.912866078383) * a + 112.079291497871) * a + 221.213596169931) * a + 220.206867912376);
    const d = (((((((8.83883476483184e-2 * a + 1.75566716318264) * a + 16.064177579207) * a + 86.7807322029461) * a + 296.564248779674) * a + 637.333633378831) * a + 793.826512519948) * a + 440.413735824752);
    r = e * n / d;
  } else {
    r = e / (a + 1 / (a + 2 / (a + 3 / (a + 4 / (a + 0.65))))) / 2.506628274631;
  }
  return x > 0 ? 1 - r : r;
}

export const volStrike = (vol, k) => vol * Math.min(1.5, Math.max(0.7, 1 + INCLINACAO * Math.log(1 / k)));

function ds(k, vol, juro, n) {
  const t = n / ANO, s = volStrike(vol, k) * Math.sqrt(t), vp = (1 + juro) ** -t;
  const d1 = Math.log(1 / (k * vp)) / s + s / 2;
  return { t, vp, d1, d2: d1 - s };
}

export function preco(tipo, k, vol, juro, n) {
  const { vp, d1, d2 } = ds(k, vol, juro, n);
  return tipo === 'call' ? normal(d1) - k * vp * normal(d2) : k * vp * normal(-d2) - normal(-d1);
}

export const premio = (p, vol, juro, n, custo = CUSTO) => p.qtd * preco(p.tipo, p.k, vol, juro, n) * (1 + p.qtd * custo);

function strikeDaCall(alvo, vol, juro, n, custo) {
  let a = 1, b = 2;
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    if (preco('call', m, vol, juro, n) * (1 - custo) > alvo) a = m; else b = m;
  }
  return (a + b) / 2;
}

const perna = (tipo, qtd, k) => ({ tipo, qtd, k });

// devolve { base, pernas } ou null quando a estrutura não fecha
export function montar(nome, vol, juro, n, custo = CUSTO) {
  const pr = p => premio(p, vol, juro, n, custo), K = alvo => strikeDaCall(alvo, vol, juro, n, custo);
  switch (nome) {
    case 'acao': return { base: 'acao', pernas: [] };
    case 'venda_coberta': return { base: 'acao', pernas: [perna('call', -1, 1.05)] };
    case 'put_protetora': return { base: 'acao', pernas: [perna('put', 1, 0.95)] };
    case 'collar': {
      const put = perna('put', 1, 0.95);
      return { base: 'acao', pernas: [put, perna('call', -1, K(pr(put)))] };
    }
    case 'fence': {
      const put = perna('put', 1, 0.95), piso = perna('put', -1, 0.85);
      return { base: 'acao', pernas: [put, piso, perna('call', -1, K(pr(put) + pr(piso)))] };
    }
    case 'trava_alta': return { base: 'caixa', pernas: [perna('call', 1, 1), perna('call', -1, 1.10)] };
    case 'put_vendida': return { base: 'caixa', pernas: [perna('put', -1, 0.95)] };
    case 'capital_protegido': {
      const call = perna('call', 1, 1), k = K(pr(call) - (1 - (1 + juro) ** (-n / ANO)));
      return k < 1 + 1e-6 ? null : { base: 'caixa', pernas: [call, perna('call', -1, k)] };
    }
  }
  throw new Error('estrutura desconhecida: ' + nome);
}

export function resultado(m, ret, vol, juro, n, custo = CUSTO) {
  if (!m) return NaN;
  const st = 1 + ret, fator = (1 + juro) ** (n / ANO);
  return m.pernas.reduce((t, p) => t
    + p.qtd * Math.max(p.tipo === 'call' ? st - p.k : p.k - st, 0)
    - premio(p, vol, juro, n, custo) * fator, m.base === 'acao' ? ret : fator - 1);
}

// Máximos, mínimos e pontos de empate: o payoff é linear entre strikes
export function limites(m, vol, juro, n, custo = CUSTO) {
  const f = s => resultado(m, s - 1, vol, juro, n, custo);
  const nos = [0, ...m.pernas.map(p => p.k).sort((a, b) => a - b)], topo = nos.at(-1) + 1;
  const sobe = f(topo + 1) - f(topo) > 1e-9;
  const pts = [...nos, topo], v = pts.map(f), empates = [];
  for (let i = 1; i < pts.length; i++) {
    if (v[i - 1] * v[i] < 0) empates.push(pts[i - 1] - v[i - 1] * (pts[i] - pts[i - 1]) / (v[i] - v[i - 1]));
  }
  const min = Math.min(...v);
  return { min, minEm: pts[v.findIndex(x => x <= min + 1e-9)], max: sobe ? Infinity : Math.max(...v), empates };
}

export function gregas(m, vol, juro, n) {
  const g = { delta: m.base === 'acao' ? 1 : 0, vega: 0, theta: 0 };
  for (const p of m.pernas) {
    const { t, d1 } = ds(p.k, vol, juro, n), q = p.qtd;
    g.delta += q * (p.tipo === 'call' ? normal(d1) : normal(d1) - 1);
    g.vega += q * Math.sqrt(t) * Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) / 100;
    g.theta += q * (preco(p.tipo, p.k, vol, juro, n - 1) - preco(p.tipo, p.k, vol, juro, n));
  }
  return g;
}

const desvio = v => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
};

export function volRealizada(precos, i) {
  const r = [];
  for (let j = i - JANELA + 1; j <= i; j++) r.push(Math.log(precos[j] / precos[j - 1]));
  return (desvio(r) + desvio(r.slice(-CURTA))) / 2 * Math.sqrt(ANO);
}

// Uma montagem a cada 21 pregões, levada até o vencimento
export function testar(nome, precos, juros, n, premioVol = PREMIO_VOL) {
  const out = [];
  for (let i = JANELA; i < precos.length - n; i += PASSO) {
    const ret = precos[i + n] / precos[i] - 1, vol = volRealizada(precos, i) * (1 + premioVol);
    const x = resultado(montar(nome, vol, juros[i], n), ret, vol, juros[i], n);
    if (!Number.isNaN(x)) out.push({ i, ret, x });
  }
  return out;
}
