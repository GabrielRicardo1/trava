// Pricing and setup engine. Same math as trava/pricing.py, structures.py and backtest.py;
// tests/parity.test.mjs makes sure both sides return the same number.
// Everything is a fraction of the stock price at setup (S0 = 1).

export const YEAR = 252, COST = 0.04, VOL_PREMIUM = 0;
const SKEW = 0.6, WINDOW = 252, SHORT = 63, STEP = 21;

// Cumulative normal in double precision (Hart, 1968, in West's 2005 form)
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

export const strikeVol = (vol, k) => vol * Math.min(1.5, Math.max(0.7, 1 + SKEW * Math.log(1 / k)));

function ds(k, vol, rate, n) {
  const t = n / YEAR, s = strikeVol(vol, k) * Math.sqrt(t), pv = (1 + rate) ** -t;
  const d1 = Math.log(1 / (k * pv)) / s + s / 2;
  return { t, pv, d1, d2: d1 - s };
}

export function price(kind, k, vol, rate, n) {
  const { pv, d1, d2 } = ds(k, vol, rate, n);
  return kind === 'call' ? normal(d1) - k * pv * normal(d2) : k * pv * normal(-d2) - normal(-d1);
}

export const premium = (leg, vol, rate, n, cost = COST) => leg.qty * price(leg.kind, leg.k, vol, rate, n) * (1 + leg.qty * cost);

function callStrikeFor(target, vol, rate, n, cost) {
  let a = 1, b = 2;
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    if (price('call', m, vol, rate, n) * (1 - cost) > target) a = m; else b = m;
  }
  return (a + b) / 2;
}

const leg = (kind, qty, k) => ({ kind, qty, k });

// returns { base, legs }, or null when the structure cannot be set up
export function build(name, vol, rate, n, cost = COST) {
  const pr = l => premium(l, vol, rate, n, cost), K = target => callStrikeFor(target, vol, rate, n, cost);
  switch (name) {
    case 'acao': return { base: 'stock', legs: [] };
    case 'venda_coberta': return { base: 'stock', legs: [leg('call', -1, 1.05)] };
    case 'put_protetora': return { base: 'stock', legs: [leg('put', 1, 0.95)] };
    case 'collar': {
      const put = leg('put', 1, 0.95);
      return { base: 'stock', legs: [put, leg('call', -1, K(pr(put)))] };
    }
    case 'fence': {
      const put = leg('put', 1, 0.95), floor = leg('put', -1, 0.85);
      return { base: 'stock', legs: [put, floor, leg('call', -1, K(pr(put) + pr(floor)))] };
    }
    case 'trava_alta': return { base: 'cash', legs: [leg('call', 1, 1), leg('call', -1, 1.10)] };
    case 'put_vendida': return { base: 'cash', legs: [leg('put', -1, 0.95)] };
    case 'capital_protegido': {
      const call = leg('call', 1, 1), k = K(pr(call) - (1 - (1 + rate) ** (-n / YEAR)));
      return k < 1 + 1e-6 ? null : { base: 'cash', legs: [call, leg('call', -1, k)] };
    }
  }
  throw new Error('unknown structure: ' + name);
}

export function atExpiry(m, ret, vol, rate, n, cost = COST) {
  if (!m) return NaN;
  const st = 1 + ret, carry = (1 + rate) ** (n / YEAR);
  return m.legs.reduce((t, l) => t
    + l.qty * Math.max(l.kind === 'call' ? st - l.k : l.k - st, 0)
    - premium(l, vol, rate, n, cost) * carry, m.base === 'stock' ? ret : carry - 1);
}

// Maximum, minimum and breakeven points: the payoff is linear between strikes
export function bounds(m, vol, rate, n, cost = COST) {
  const f = s => atExpiry(m, s - 1, vol, rate, n, cost);
  const nodes = [0, ...m.legs.map(l => l.k).sort((a, b) => a - b)], top = nodes.at(-1) + 1;
  const rises = f(top + 1) - f(top) > 1e-9;
  const pts = [...nodes, top], v = pts.map(f), breakevens = [];
  for (let i = 1; i < pts.length; i++) {
    if (v[i - 1] * v[i] < 0) breakevens.push(pts[i - 1] - v[i - 1] * (pts[i] - pts[i - 1]) / (v[i] - v[i - 1]));
  }
  const min = Math.min(...v);
  return { min, minAt: pts[v.findIndex(x => x <= min + 1e-9)], max: rises ? Infinity : Math.max(...v), breakevens };
}

export function greeks(m, vol, rate, n) {
  const g = { delta: m.base === 'stock' ? 1 : 0, vega: 0, theta: 0 };
  for (const l of m.legs) {
    const { t, d1 } = ds(l.k, vol, rate, n), q = l.qty;
    g.delta += q * (l.kind === 'call' ? normal(d1) : normal(d1) - 1);
    g.vega += q * Math.sqrt(t) * Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) / 100;
    g.theta += q * (price(l.kind, l.k, vol, rate, n - 1) - price(l.kind, l.k, vol, rate, n));
  }
  return g;
}

const stdev = v => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
};

export function realizedVol(prices, i) {
  const r = [];
  for (let j = i - WINDOW + 1; j <= i; j++) r.push(Math.log(prices[j] / prices[j - 1]));
  return (stdev(r) + stdev(r.slice(-SHORT))) / 2 * Math.sqrt(YEAR);
}

// One setup every 21 sessions, held to expiry
export function backtest(name, prices, rates, n, volPremium = VOL_PREMIUM) {
  const out = [];
  for (let i = WINDOW; i < prices.length - n; i += STEP) {
    const ret = prices[i + n] / prices[i] - 1, vol = realizedVol(prices, i) * (1 + volPremium);
    const x = atExpiry(build(name, vol, rates[i], n), ret, vol, rates[i], n);
    if (!Number.isNaN(x)) out.push({ i, ret, x });
  }
  return out;
}
