// Screen logic. Text comes from the dictionaries (i18n/*.js); JSON fields, dictionary keys,
// element ids and CSS classes keep the Portuguese names the data and the markup use.
import { build, atExpiry, bounds, greeks, backtest, premium, COST, VOL_PREMIUM, YEAR } from './engine.js';
import { GOALS, STRUCTURES, CASES, ACTIONS } from './content.js';
import { t, locale, onChange } from './i18n.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = (x, d = 0) => x.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
const brl = (x, d = 0) => (Math.round(x * 10 ** d) < 0 ? '−' : '') + 'R$\u00a0' + num(Math.abs(x), d);
const pct = (x, d = 1) => num(Math.abs(x) < 0.5 * 10 ** (-d - 2) ? 0 : x * 100, d) + '%';
const signed = (x, d = 1) => (x * 100 >= 0.5 * 10 ** -d ? '+' : '') + pct(x, d);
const points = x => signed(x).replace('%', '');
const date = d => d.toLocaleDateString(locale(), { timeZone: 'UTC' });
const dmy = d => date(new Date(d + 'T12:00:00Z'));
// separators of the active language, to read what the person types
const separators = () => { const p = new Intl.NumberFormat(locale()).formatToParts(12345.6); return { group: p.find(x => x.type === 'group').value, dec: p.find(x => x.type === 'decimal').value }; };
const load = async p => { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); };
const TERM_KEYS = { 21: '1 mês', 63: '3 meses', 126: '6 meses' }; // keys of premios.json
const term = n => t('prazos.' + n), termOf = n => t('prazosDe.' + n);
const LOT = 100;

// form element id -> field of the screen state
const FORM = { perfil: 'profile', patrimonio: 'wealth', valor: 'amount', ativo: 'ticker', objetivo: 'goal', prazo: 'term' };
const DEFAULTS = { profile: 'moderado', wealth: 300000, amount: 60000, ticker: 'PETR4', goal: 'proteger', term: 63, structure: 'collar', vol: null, price: null, shock: false, point: -0.2 };
const STORAGE = 'trava-3';
let s = { ...DEFAULTS }, quiz = { i: 0, r: [] }, studyTerm = '63';
let panel, study, cal, premiums, prices = {}, request = 0;
try { const g = JSON.parse(localStorage.getItem(STORAGE)); if (g) { s = { ...DEFAULTS, ...g.s }; quiz = g.quiz || quiz; } } catch { /* no storage */ }
const save = () => { try { localStorage.setItem(STORAGE, JSON.stringify({ s, quiz })); } catch { /* same */ } };

const asset = () => { const a = panel.ativos.find(a => a.t === s.ticker); return s.price ? { ...a, preco: s.price } : a; };
const volOf = a => (s.shock ? a.vol : a.vol_sem) * (1 + VOL_PREMIUM);
// Easter Sunday (anonymous Gregorian algorithm), at noon UTC like every date here
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day, 12);
}
// Days without a B3 session: national holidays plus Dec 24 and Dec 31
const FIXED_HOLIDAYS = [101, 421, 501, 907, 1012, 1102, 1115, 1120, 1224, 1225, 1231];
const EASTER_HOLIDAYS = [-48, -47, -2, 60]; // Carnival Monday and Tuesday, Good Friday, Corpus Christi
function noSession(d) {
  if (d.getUTCDay() === 0 || d.getUTCDay() === 6) return true;
  if (FIXED_HOLIDAYS.includes((d.getUTCMonth() + 1) * 100 + d.getUTCDate())) return true;
  const e = easter(d.getUTCFullYear());
  return EASTER_HOLIDAYS.some(k => e + k * 864e5 === +d);
}
// B3 stock options expire on the third Friday of the month, or on the previous session when there is no trading that day
function monthlyExpiry(y, month) {
  const d = new Date(Date.UTC(y, month, 1, 12));
  d.setUTCDate(15 + (12 - d.getUTCDay()) % 7);
  while (noSession(d)) d.setUTCDate(d.getUTCDate() - 1);
  return d;
}
// Monthly series still open, nearest to the target date first. The model prices n sessions; the series is the real date.
function series(n) {
  const target = Date.parse(panel.data_base + 'T12:00:00Z') + n * 365 / YEAR * 864e5, d0 = new Date(target);
  let v = [-1, 0, 1, 2].map(k => monthlyExpiry(d0.getUTCFullYear(), d0.getUTCMonth() + k)).filter(d => d > Date.now());
  if (!v.length) { const now = new Date(); v = [0, 1].map(k => monthlyExpiry(now.getUTCFullYear(), now.getUTCMonth() + k)).filter(d => d > Date.now()); }
  return v.sort((a, b) => Math.abs(a - target) - Math.abs(b - target)).slice(0, 2).map(date);
}

/* ---------- Build ---------- */

const usesCash = () => GOALS[s.goal].uses === 'cash';

function fillForm() {
  for (const id of ['perfil', 'ativo', 'objetivo', 'prazo']) $(id).value = s[FORM[id]];
  for (const id of ['patrimonio', 'valor']) { $(id).value = num(s[FORM[id]]); $(id).size = Math.max(5, $(id).value.length); }
  $('verbo').textContent = t(usesCash() ? 'frase.separou' : 'frase.tem');
  $('prep').textContent = t(usesCash() ? 'frase.pensando' : 'frase.em');
}

// Everything the screen shows about one structure, for the client described in the sentence
function compute(k, a) {
  const n = s.term, rate = panel.juro, vol = s.vol ? s.vol / 100 : volOf(a), m = build(k, vol, rate, n);
  if (!m) return null;
  const q = Math.floor(s.amount / a.preco / LOT) * LOT, base = Math.max(q, LOT) * a.preco;
  const lim = bounds(m, vol, rate, n), net = m.legs.reduce((acc, l) => acc + premium(l, vol, rate, n), 0);
  const cdi = (1 + rate) ** (n / YEAR) - 1, f = r => atExpiry(m, r, vol, rate, n);
  // In the cash structures, interest hides the premium lost. The maximum loss is the option's.
  let loss = lim.min, note;
  if (k === 'trava_alta') { loss = -net; note = t('montar.notaTrava', { perda: brl(loss * base), comCdi: signed(lim.min) }); }
  else if (k === 'capital_protegido') { loss = 0; note = t('montar.notaCapital', { cdi: brl(cdi * base) }); }
  else note = brl(loss * base) + (f(-1) < f(-0.9) - 1e-9 ? t('montar.notaZero') : '');
  return { k, m, n, rate, vol, q, base, lim, net, cdi, f, loss, note };
}

const lossText = c => (Math.abs(c.loss) < 0.0005 ? pct(0, 0) : pct(c.loss));
const gainText = c => (c.lim.max === Infinity ? t('montar.semTeto') : pct(c.lim.max));
const isZero = x => Math.abs(x) < 1e-6;

// Sample rules. What weighs is whether the trade opens a new exposure to the stock: a covered call and a
// cash-secured put carry the same risk (put-call parity), but in the covered call the client already holds the stock.
function suitability(a, c) {
  const l = [], k = c.k, risk = k === 'trava_alta' ? c.net * c.base : k === 'capital_protegido' ? 0 : s.amount, share = risk / s.wealth;
  const newExposure = c.m.base === 'cash' ? k === 'put_vendida' : usesCash();
  if (s.profile === 'conservador') l.push(['nao', t(usesCash() ? 'adequacao.conservadorCaixa' : 'adequacao.conservadorAcao')]);
  else if (s.profile === 'moderado' && newExposure && c.loss < -0.5) l.push(['nao', t('adequacao.moderadoNova') + (k === 'put_vendida' ? ' ' + t('adequacao.moderadoParidade') : '')]);
  else if (s.profile === 'moderado' && k === 'fence') l.push(['', t('adequacao.moderadoFence')]);
  else if (s.profile === 'moderado' && k === 'venda_coberta') l.push(['ok', t('adequacao.moderadoCoberta')]);
  else l.push(['ok', t('adequacao.compativel', { perfil: t('perfis.' + s.profile) })]);
  if (s.amount > s.wealth) l.push(['nao', t('adequacao.maiorQuePatrimonio')]);
  else if (share > 0.2) l.push(['nao', t('adequacao.concentracao', { fr: pct(share, 0) })]);
  if (a.volume < 100e6) l.push(['nao', t('adequacao.liquidez', { t: a.t, v: brl(a.volume / 1e6) })]);
  if (!c.q) l.push(['nao', t('adequacao.lote', { v: brl(a.preco * 100) })]);
  return l;
}

function draw() {
  const a = asset(), k0 = s.structure, txt = STRUCTURES[k0], fits = GOALS[s.goal].order, keys = Object.keys(STRUCTURES);
  const order = [...fits, ...keys.filter(k => !fits.includes(k))];
  const tabs = `<div id="abas" class="abas" role="group" aria-label="${t('montar.estrutura')}">${order.map(k => `<button type="button" data-s="${k}" class="${fits.includes(k) ? 'serve' : ''}" aria-pressed="${k === k0}">${STRUCTURES[k].nome}</button>`).join('')}</div>`;
  const c = compute(k0, a);
  if (!c) { $('mesa').innerHTML = $('pior').innerHTML = ''; $('cena').innerHTML = `${tabs}<p class="espera">${t('montar.naoFecha')}</p>`; repaint = () => {}; return; }
  const { m, n, rate, vol, q, base, lim, net, cdi } = c, g = greeks(m, vol, rate, n), cash = m.base === 'cash';
  const strike = (kind, qty) => { const l = m.legs.find(l => l.kind === kind && l.qty === qty); return l && brl(l.k * a.preco, 2); };
  const sr = series(n), ctx = { t: a.t, venc: sr[0], kCall: strike('call', -1), kPut: strike('put', 1) || strike('put', -1), kPiso: strike('put', -1) };
  const L = Math.min(0.5, Math.max(0.25, 1.6 * vol * Math.sqrt(n / YEAR)));
  s.point = Math.max(-L, Math.min(L, s.point));
  const peers = keys.filter(k => (['trava_alta', 'put_vendida', 'capital_protegido'].includes(k)) === cash).map(k => compute(k, a)).filter(Boolean);

  $('cena').innerHTML = `${tabs}
      <div class="titulo"><h2>${t('montar.titulo', { nome: txt.nome, t: esc(a.t) })}</h2><p>${txt.linha}</p></div>
      <svg class="g" id="pay" role="img" aria-label="${t('montar.rotuloGrafico')}"></svg>
      <div class="leitura"><label for="ponto" id="rot"></label><input type="range" id="ponto" min="${-L}" max="${L}" step="0.005" value="${s.point}"><div class="tres" id="tres"></div></div>`;
  $('pior').innerHTML = `<span>${t('montar.piorCaso')}</span><b class="${c.loss < -.0005 ? 'neg' : ''}">${lossText(c)}</b><span>${c.note}</span>`;
  $('mesa').innerHTML = `
  <div class="branca"><div class="largura faixa-fig">
      <dl class="fig">
        <div><dt>${t('montar.ganhoMax')}</dt><dd>${gainText(c)}<small>${lim.max === Infinity ? t('montar.acompanhaAlta') : brl(lim.max * base) + (cash ? t('montar.comCdi') : '')}</small></dd></div>
        <div><dt>${t(isZero(net) ? 'montar.premioLiquido' : net > 0 ? 'montar.premioPago' : 'montar.premioRecebido')}</dt><dd>${isZero(net) ? t('montar.zero') : pct(Math.abs(net))}<small>${isZero(net) ? t('montar.umaPagaOutra') : brl(Math.abs(net) * base)}</small></dd></div>
        <div><dt>${t('montar.cdiPeriodo')}</dt><dd>${pct(cdi)}<small>${t('montar.regua', { v: brl(cdi * base) })}</small></dd></div>
        <div><dt>${t('montar.empata')}</dt><dd>${lim.breakevens.length ? num(lim.breakevens[0] * a.preco, 2) : '–'}<small>${!lim.breakevens.length ? t('montar.naoFechaNegativo') : Math.abs(lim.breakevens[0] - 1) < .0005 ? t('montar.precoHoje') : t('montar.sobrePreco', { d: signed(lim.breakevens[0] - 1) })}</small></dd></div>
        <div><dt>${t('montar.seCair')}</dt><dd>${signed(c.f(-.2))}<small>${t('montar.soAcaoValor', { v: brl(c.f(-.2) * base), acao: brl(-.2 * base) })}</small></dd></div>
        <div><dt>${t('montar.emJogo')}</dt><dd>${pct(base / s.wealth, 0)}<small>${t('montar.doPatrimonio', { q: num(Math.max(q, LOT)), v: brl(base) })}</small></dd></div>
      </dl>
      <ul class="avisos">${suitability(a, c).map(([cls, msg]) => `<li class="${cls}">${esc(msg)}</li>`).join('')}</ul>
  </div></div>

  <div class="largura sec"><div class="cabeca"><h2>${t('montar.comparar')}</h2></div>
    <table class="lado"><thead><tr><th>${t('montar.colEstrutura')}</th><th>${t('montar.colPerda')}</th><th>${t('montar.colGanho')}</th><th>${t('montar.colPremio')}</th><th class="so-largo">${t('montar.colCair')}</th><th class="so-largo">${t('montar.colSubir')}</th></tr></thead><tbody>
    ${peers.map(p => `<tr data-s="${p.k}" class="${p.k === k0 ? 'atual' : ''}"><td><button type="button">${STRUCTURES[p.k].nome}</button></td><td class="${p.loss < -.0005 ? 'neg' : ''}">${lossText(p)}</td><td>${gainText(p)}</td><td>${isZero(p.net) ? t('montar.zero') : t(p.net > 0 ? 'montar.paga' : 'montar.recebe', { v: pct(Math.abs(p.net)) })}</td><td class="so-largo">${signed(p.f(-.2))}</td><td class="so-largo">${signed(p.f(.2))}</td></tr>`).join('')}
    </tbody></table>
    <p class="nota" style="margin-top:14px">${t(cash ? 'montar.paraCaixa' : 'montar.paraAcao')} ${t('montar.toque')}</p>
  </div>

  <div class="branca"><div class="largura sec duas meio"><div>
    <h2>${t('montar.boleta')}</h2>
    <table style="margin-top:20px"><thead><tr><th>${t('montar.colPerna')}</th><th>${t('montar.colStrike')}</th><th class="so-largo">${t('montar.colQtd')}</th><th>${t('montar.colPremio')}</th><th>${t('montar.colTotal')}</th></tr></thead><tbody>
    ${m.legs.map(l => { const u = premium(l, vol, rate, n) * a.preco; return `<tr><td>${t(l.qty > 0 ? 'montar.compra' : 'montar.venda', { tipo: l.kind })}</td><td>${num(l.k * a.preco, 2)}</td><td class="so-largo">${num(q)}</td><td>${num(Math.abs(u), 2)}</td><td>${brl(-u * q)}</td></tr>`; }).join('')}
    </tbody></table>
    <p class="nota" style="margin-top:14px">${t(cash ? 'montar.sobreRef' : 'montar.sobreCarteira', { q: num(q) })} ${t('montar.vencimento', { venc: ctx.venc, prazo: termOf(n) })}${sr.length > 1 ? ' ' + t('montar.outraSerie', { b: sr[1] }) : ''} ${t('montar.premioModelo', { custo: pct(COST, 0) })}</p>
    <div class="campos"><label>${t('montar.precoAcao')}<input id="preco" inputmode="decimal" value="${num(a.preco, 2)}"></label><label>${t('montar.volImplicita')}<input id="vol" inputmode="decimal" value="${num(vol * 100, 1)}"></label></div>
    <p class="nota">${t('montar.precoDe', { data: dmy(panel.data_base) })}${s.vol ? '' : s.shock ? t('montar.volCom') : t('montar.volSem', { v: pct(a.vol * (1 + VOL_PREMIUM), 0) })}</p>
    ${s.vol || s.price ? `<button type="button" class="texto-link" id="volta">${t('montar.voltar')}</button>` : `<button type="button" class="texto-link" id="choque">${t(s.shock ? 'montar.tirar' : 'montar.incluir')}</button>`}
    <p class="nota">${t('montar.gregas', { delta: num(g.delta * q), vega: brl(g.vega * q * a.preco), theta: brl(g.theta * q * a.preco, 2) })}</p>
  </div><div>
    <h2>${t('montar.todoMes', { t: esc(a.t) })}</h2>
    <div id="hist" style="margin-top:16px"><p class="espera">${t('montar.calculando')}</p></div>
  </div></div></div>

  <div class="noite"><div class="largura sec"><div class="cabeca"><h2>${t('montar.claro')}</h2></div>
  <div class="duas"><div>
    <div class="fala" id="fala"><p>${esc(txt.abertura(ctx))}</p><p>${esc(t('montar.abreMao', { abre: txt.abre }))}</p><p>${scenarios(c, L, a)}</p><p>${esc(txt.risco)}</p></div>
    <div class="acoes"><button type="button" class="botao" id="copiar">${t('montar.copiar')}</button></div>
  </div><div class="perguntas">
    <h3>${t('montar.pergunte')}</h3><ul>${txt.perguntas.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    <h3>“${esc(txt.objecao[0])}”</h3><p>${esc(txt.objecao[1])}</p>
    <h3>${t('montar.imposto')}</h3><p>${t('montar.impostoTexto')}</p>
  </div></div></div></div>`;

  const paint = () => { chart(c, L, a); readout(c, a); };
  paint(); repaint = paint;
  $('ponto').oninput = ev => { s.point = +ev.target.value; paint(); save(); };
  const readNum = (ev, min, max) => { const { group, dec } = separators(), v = parseFloat(ev.target.value.split(group).join('').replace(dec, '.')); return v >= min && v <= max ? v : null; };
  $('vol').onchange = ev => { s.vol = readNum(ev, 5, 250); keep(); };
  $('preco').onchange = ev => { s.price = readNum(ev, 0.5, 5000); keep(); };
  if ($('volta')) $('volta').onclick = () => { s.vol = s.price = null; keep(); };
  if ($('choque')) $('choque').onclick = () => { s.shock = !s.shock; keep(); $('choque').focus({ preventScroll: true }); };
  $('copiar').onclick = async ev => {
    const b = ev.currentTarget, speech = [...$('fala').children].map(p => p.textContent.trim()).join('\n\n');
    try { await navigator.clipboard.writeText(speech); b.textContent = t('montar.copiado'); } catch { getSelection().selectAllChildren($('fala')); b.textContent = t('montar.selecionado'); }
  };
  drawHistory(k0, a, n);
}

// Redraws without the page jumping
function keep() { const y = scrollY; $('mesa').style.minHeight = $('mesa').offsetHeight + 'px'; update(); scrollTo(0, y); $('mesa').style.minHeight = ''; }

function scenarios(c, L, a) {
  const d = Math.max(0.1, Math.round(L * 10) / 20), r = x => brl(c.f(x) * c.base);
  return t('montar.cenarios', { base: brl(c.base), t: esc(a.t), d: pct(d, 0), queda: r(-d), parada: r(0), alta: r(d) }) + (c.m.base === 'cash' ? t('montar.cenariosCdi') : '');
}

function readout(c, a) {
  const r = s.point;
  $('rot').textContent = t('montar.terminar', { t: a.t, p: brl(a.preco * (1 + r), 2), d: signed(r) });
  $('tres').innerHTML = [[t(c.m.base === 'cash' ? 'montar.estruturaCdi' : 'montar.comEstrutura'), c.f(r)], [t('montar.soAcao'), r], [t('montar.soCdi'), c.cdi]].map(([l, v]) => `<div>${l}<b class="${v < -.0005 ? 'neg' : ''}">${brl(v * c.base)}</b><span>${signed(v)}</span></div>`).join('');
}

let repaint = () => {};
function chart(c, L, a) {
  const svg = $('pay'); if (!svg) return;
  const { f, m } = c, W = svg.clientWidth || 340, H = Math.min(390, Math.max(270, W * 0.54)), ml = 44, mb = 28, mt = 14, mr = 6;
  const X = r => ml + (r + L) / (2 * L) * (W - ml - mr), Y = v => mt + (L - v) / (2 * L) * (H - mt - mb);
  const rs = [...new Set([-L, L, ...m.legs.map(l => l.k - 1).filter(r => Math.abs(r) < L), ...Array.from({ length: 81 }, (_, i) => -L + i * L / 40)])].sort((p, q) => p - q);
  const line = g => rs.map((r, i) => (i ? 'L' : 'M') + X(r).toFixed(1) + ' ' + Y(g(r)).toFixed(1)).join('');
  const area = g => line(g) + [...rs].reverse().map(r => 'L' + X(r).toFixed(1) + ' ' + Y(r).toFixed(1)).join('') + 'Z';
  const step = L > 0.35 ? 0.2 : 0.1, ticks = [];
  for (let v = -Math.floor(L / step) * step; v <= L + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  const xp = X(s.point), fits = v => W > 420 || L <= 0.2 || Math.round(v / step) % 2 === 0;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
  // the structure gets its label on the side where it is flat; the stock, above its own line
  const flat = Math.abs(f(-L) - f(-L * 0.6)) < 1e-6;
  svg.innerHTML = ticks.map(v => `<line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(${v === 0 ? '--tinta-3' : '--linha'})" stroke-width="${v === 0 ? 1 : .8}"/><text x="${ml - 7}" y="${Y(v) + 4}" text-anchor="end">${signed(v, 0)}</text>${fits(v) ? `<text x="${X(v)}" y="${H - 7}" text-anchor="middle">${num(a.preco * (1 + v), a.preco < 20 ? 1 : 0)}</text>` : ''}`).join('')
    + `<path d="${area(r => Math.max(f(r), r))}" fill="var(--petroleo)" opacity=".15"/><path d="${area(r => Math.min(f(r), r))}" fill="var(--ferrugem)" opacity=".13"/>`
    + `<path d="${line(r => r)}" fill="none" stroke="var(--cinza)" stroke-width="2" stroke-dasharray="5 4"/><path d="${line(f)}" fill="none" stroke="var(--latao)" stroke-width="3.2" stroke-linejoin="round"/>`
    + `<text class="leg" x="${flat ? ml + 6 : W - mr - 4}" y="${Y(f(flat ? -L : L)) + (flat ? -10 : 21)}" text-anchor="${flat ? 'start' : 'end'}" style="fill:var(--latao-texto)">${t('montar.legEstrutura')}</text>`
    + `<text class="leg" x="${X(L * 0.72) - 10}" y="${Y(L * 0.72)}" text-anchor="end">${t('montar.legAcao')}</text>`
    + `<line x1="${xp}" x2="${xp}" y1="${mt}" y2="${H - mb}" stroke="var(--tinta)"/><circle cx="${xp}" cy="${Y(s.point)}" r="4.5" fill="var(--cinza)"/><circle cx="${xp}" cy="${Y(f(s.point))}" r="6.5" fill="var(--latao)" stroke="var(--branco)" stroke-width="2"/>`;
  svg.onpointerdown = svg.onpointermove = ev => {
    if (ev.type === 'pointermove' && !ev.buttons) return;
    const b = svg.getBoundingClientRect(), r = ((ev.clientX - b.left) - ml) / (W - ml - mr) * 2 * L - L;
    s.point = Math.round(Math.max(-L, Math.min(L, r)) / 0.005) * 0.005; $('ponto').value = s.point; repaint();
  };
}

async function drawHistory(k, a, n) {
  const id = ++request;
  try { prices[a.t] ??= await load(`data/ativos/${a.t}.json`); } catch { if (id === request) $('hist').innerHTML = `<p>${t('montar.semHistorico')}</p>`; return; }
  if (id !== request) return;
  const d = prices[a.t], r = backtest(k, d.precos, cal.juros.slice(d.inicio), n);
  const mean = f => r.reduce((acc, x) => acc + f(x), 0) / r.length, freq = f => mean(x => (f(x) ? 1 : 0));
  const lo = -8, hi = 8, bucket = v => Math.max(lo, Math.min(hi - 1, Math.floor(v / 0.05 + 1e-9))) - lo;
  const h = [0, 0].map(() => Array(hi - lo).fill(0));
  r.forEach(x => { h[0][bucket(x.x)]++; h[1][bucket(x.ret)]++; });
  const W = $('hist').clientWidth || 320, ht = 84, max = Math.max(...h.flat()), bw = W / (hi - lo), worst = r.reduce((p, x) => (x.x < p.x ? x : p));
  const bar = (v, i, up) => { const z = v / max * ht; return `<rect x="${i * bw + 1}" y="${up ? ht + 18 - z : ht + 22}" width="${bw - 2}" height="${z}" fill="var(${up ? '--latao' : '--cinza'})"/>`; };
  $('hist').innerHTML = `<p>${t('montar.montagens', { n: num(r.length), prazo: termOf(n), ano: cal.datas[d.inicio + r[0].i].slice(0, 4), media: signed(mean(x => x.x)), acao: signed(mean(x => x.ret)) })}</p>
  <svg class="g" viewBox="0 0 ${W} ${ht * 2 + 46}" style="height:${ht * 2 + 46}px" role="img" aria-label="${t('montar.rotuloHist')}">
  ${h[0].map((v, i) => bar(v, i, true)).join('')}${h[1].map((v, i) => bar(v, i, false)).join('')}
  <line x1="0" x2="${W}" y1="${ht + 20}" y2="${ht + 20}" stroke="var(--tinta)"/><line x1="${-lo * bw}" x2="${-lo * bw}" y1="8" y2="${ht * 2 + 24}" stroke="var(--tinta)" stroke-dasharray="2 3"/>
  <text class="leg" x="0" y="14" style="fill:var(--latao-texto)">${t('montar.legEstrutura')}</text><text class="leg" x="0" y="${ht * 2 + 20}">${t('montar.legAcao')}</text>
  <text x="0" y="${ht * 2 + 42}">≤ −35%</text><text x="${-lo * bw}" y="${ht * 2 + 42}" text-anchor="middle">0%</text><text x="${W}" y="${ht * 2 + 42}" text-anchor="end">≥ +35%</text></svg>
  <div class="tres" style="margin-top:18px"><div>${t('montar.positivo')}<b>${pct(freq(x => x.x > 0.0005), 0)}</b></div><div>${t('montar.ganhouAcao')}<b>${pct(freq(x => x.x > x.ret + 1e-9), 0)}</b></div><div>${t('montar.pior')}<b class="${worst.x < -.0005 ? 'neg' : ''}">${pct(worst.x)}</b><span>${dmy(cal.datas[d.inicio + worst.i])}</span></div></div>`;
}

function update() { fillForm(); draw(); save(); }

const goalOptions = () => { $('objetivo').innerHTML = Object.entries(GOALS).map(([k, o]) => `<option value="${k}">${o.nome}</option>`).join(''); };

function wire() {
  $('ativo').innerHTML = [...panel.ativos].sort((a, b) => a.t.localeCompare(b.t)).map(a => `<option>${esc(a.t)}</option>`).join('');
  goalOptions();
  $('pedido').onsubmit = ev => ev.preventDefault();
  $('pedido').onchange = ev => {
    const field = FORM[ev.target.id];
    if (!field) return;
    let v = ev.target.value;
    if (field === 'wealth' || field === 'amount') { v = parseInt(v.replace(new RegExp(`[${separators().dec}]\\d*$`), '').replace(/\D/g, ''), 10); if (!v) v = s[field]; }
    if (field === 'term') v = +v;
    s[field] = v;
    if (field === 'goal') s.structure = GOALS[v].order[0];
    if (field === 'ticker') s.vol = s.price = null;
    update();
  };
  $('v-montar').addEventListener('click', ev => {
    const b = ev.target.closest('[data-s]'); if (!b) return;
    s.structure = b.dataset.s;
    if (b.closest('.abas')) { keep(); $('cena').querySelector('.abas [aria-pressed=true]').focus({ preventScroll: true }); }
    else { update(); $('cena').scrollIntoView({ block: 'start' }); $('cena').querySelector('.abas [aria-pressed=true]').focus({ preventScroll: true }); }
  });
}

/* ---------- Study ---------- */

// Ibovespa on Oct 26, 2026: close of 176,608 against 205,083 points (^BVSP series on Yahoo Finance). The index
// is not in the site data; BOVA11, which is, fell 14.5% that day.
const IBOV_SHOCK = 0.1388;

// an interval counts as below zero only if its upper end still reads below zero at one decimal
const below = ci => ci.ate < -0.0005;
const NAME = k => (k === 'acao' ? t('estudo.soAcao') : STRUCTURES[k].nome);
// "85% a 93%" in premios.json
const strikeBand = f => { const m = /^(\d+)% a (\d+)%$/.exec(f); return m ? t('estudo.faixa', { de: pct(m[1] / 100, 0), ate: pct(m[2] / 100, 0) }) : f; };

// Only shows up after running trava.premiums on the COTAHIST files
function againstMarket(p) {
  if (!premiums?.n) return '';
  const smile = premiums.sorriso[TERM_KEYS[studyTerm]], v = premiums.premio_vol[TERM_KEYS[studyTerm]], rows = Object.entries(smile).filter(([, x]) => x != null);
  if (v == null || !rows.length) return '';
  const max = Math.max(1.3, ...rows.map(([, x]) => x)) * 1.1;
  return `<div class="largura sec duas meio"><div><h2>${t('estudo.mercadoTitulo')}</h2>
    <p style="margin-top:18px">${t('estudo.mercadoTexto', { n: num(premiums.n), de: premiums.anos[0], ate: premiums.anos.at(-1), v: pct(Math.abs(v), 0), lado: t(v < 0 ? 'estudo.abaixo' : 'estudo.acima'), uso: VOL_PREMIUM ? signed(VOL_PREMIUM, 0) : t('estudo.semAdicional'), empate: pct(p.empate_venda_coberta, 0) })}</p>
    <p>${t('estudo.erro', { e: pct(premiums.erro_absoluto, 0) })}</p></div>
    <div class="cartao"><h3>${t('estudo.razaoTitulo')}</h3><p>${t('estudo.razaoSub')}</p><div class="barras">${rows.map(([f, x]) => `<div class="barra d"><span>${esc(strikeBand(f))}</span><div class="trilho"><i style="left:0;width:${x / max * 100}%"></i><u style="left:${100 / max}%"></u></div><span class="v">${num(x, 2)}</span></div>`).join('')}</div>
    <p class="nota" style="margin:18px 0 0">${t('estudo.razaoNota')}</p></div></div>`;
}

function drawStudy() {
  const c = study.choque, p = study.prazos[studyTerm], cc = p.estruturas.venda_coberta, st = p.estruturas.acao, co = p.estruturas.collar;
  const ks = ['acao', ...Object.keys(STRUCTURES)], worstShock = Math.min(...Object.values(c.piores)), E = 0.42;
  const sens = cc.sensibilidade, sk = Object.keys(sens).sort((a, b) => a - b), smax = Math.max(st.media, ...sk.map(k => sens[k])) * 1.1;
  const tz = term(studyTerm), ci = p.ic_venda_coberta, ciYear = p.ic_venda_coberta_ano, highVol = c.vol_mais_50.piores;
  $('v-estudo').innerHTML = `
  <div class="noite"><div class="largura sec duas meio" style="align-items:center"><div>
    <h1 class="t1">${t('estudo.choqueTitulo', { collar: pct(-c.piores.collar), fence: pct(-c.piores.fence) })}</h1>
    <p style="margin-top:22px">${t('estudo.choqueTexto', { queda: pct(IBOV_SHOCK, 2), acoes: c.acoes, data: dmy(c.montagem), venc: dmy(c.vencimento) })}</p>
    <p>${t('estudo.choqueVol', { v0: pct(c.vol_montagem, 0), v1: pct(c.vol_choque, 0), collar: pct(-highVol.collar), fence: pct(-highVol.fence) })}</p>
    <p>${t('estudo.choqueFence', { acao: pct(c.medias.acao), collar: pct(c.medias.collar) })}</p>
  </div><div class="barras">${ks.map(k => { const v = Math.min(0, c.piores[k]); return `<div class="barra ${k === 'collar' ? 'd' : k === 'fence' ? 'r' : ''}"><span>${NAME(k)}</span><div class="trilho"><i style="left:0;width:${v / worstShock * 100}%"></i></div><span class="v">${pct(v)}</span></div>`; }).join('')}</div></div></div>

  <div class="branca"><div class="largura sec"><div class="cabeca"><h2>${t('estudo.mediasTitulo')}</h2><p>${t('estudo.mediasTexto', { n: num(p.n), prazo: termOf(studyTerm), acoes: study.acoes })}</p></div>
    <div class="seg" role="group" aria-label="${t('estudo.prazo')}">${Object.keys(study.prazos).map(n => `<button type="button" data-n="${n}" aria-pressed="${n === studyTerm}">${term(n)}</button>`).join('')}</div>
    <div class="barras">${ks.map(k => { const q = p.estruturas[k], a = Math.min(E, -q.na_queda), b = Math.min(E, q.na_alta); return `<div class="dois"><span>${NAME(k)}</span><b class="neg">${pct(q.na_queda, 0)}</b><div class="trilho"><i style="right:50%;width:${a / E * 50}%;background:var(--ferrugem)"></i><i style="left:50%;width:${b / E * 50}%;background:var(--petroleo)"></i><u></u></div><b class="pos">${signed(q.na_alta, 0)}</b></div>`; }).join('')}</div>
  </div></div>

  <div class="largura sec duas meio"><div>
      <h2>${t('estudo.vendaTitulo')}</h2>
      <p style="margin-top:18px">${t('estudo.vendaTexto', { prazo: tz, v: pct(cc.venceu_acao, 0), media: pct(cc.media), acao: pct(st.media) })}</p>
      <p>${t(below(ci) ? 'estudo.vendaForaAcaso' : 'estudo.vendaAcaso', { d: points(ci.media), de: points(ci.de), ate: points(ci.ate) })}${below(ci) ? ' ' + t(below(ciYear) ? 'estudo.vendaAno' : 'estudo.vendaAnoCruza', { de: points(ciYear.de), ate: points(ciYear.ate) }) : ''}</p>
      <p>${t('estudo.vendaPremio', { empate: pct(p.empate_venda_coberta, 0) })}</p>
    </div><div class="cartao">
      <h3>${t('estudo.sensTitulo')}</h3><p>${t('estudo.sensSub', { prazo: tz })}</p>
      <div class="barras">${sk.map(k => `<div class="barra ${+k === VOL_PREMIUM ? 'd' : ''}"><span>${+k === 0 ? t('estudo.igualRealizada') : signed(+k, 0)}${+k === VOL_PREMIUM ? t('estudo.padraoSite') : ''}</span><div class="trilho"><i style="left:0;width:${sens[k] / smax * 100}%"></i><u style="left:${st.media / smax * 100}%"></u></div><span class="v">${pct(sens[k])}</span></div>`).join('')}</div>
      <p class="nota" style="margin:18px 0 0">${t('estudo.sensNota', { v: pct(st.media) })}</p>
  </div></div>
  ${againstMarket(p)}
  <div class="branca"><div class="largura sec"><div class="cabeca"><h2>${t('estudo.todasTitulo', { prazo: tz })}</h2>
      <p>${t('estudo.todasTexto', { prazo: tz, collar: pct(co.media), cdi: pct(p.cdi), de: points(p.ic_collar_cdi.de), ate: points(p.ic_collar_cdi.ate) })}</p></div>
      <div class="scroll" tabindex="0" role="region" aria-label="${t('estudo.todasRotulo', { prazo: tz })}"><table><thead><tr><th>${tz}</th><th>${t('estudo.colMedia')}</th><th>${t('estudo.colMediana')}</th><th>${t('estudo.colPositivo')}</th><th>${t('estudo.colGanhou')}</th><th>${t('estudo.colP5')}</th><th>${t('estudo.colPior')}</th><th>${t('estudo.colSharpe')}</th></tr></thead><tbody>
      ${ks.map(k => { const q = p.estruturas[k]; return `<tr><td>${NAME(k)}</td><td>${pct(q.media)}</td><td>${pct(q.mediana)}</td><td>${pct(q.positivo, 0)}</td><td>${k === 'acao' ? '–' : pct(q.venceu_acao, 0)}</td><td>${pct(q.p5)}</td><td>${pct(q.pior)}</td><td>${num(q.sharpe, 2)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="nota" style="margin-top:16px">${t('estudo.todasNota', { v: pct(p.estruturas.capital_protegido.nao_montou, 0) })}</p>
  </div></div>`;
  $('v-estudo').querySelector('.seg').onclick = ev => { const b = ev.target.closest('button'); if (b) { studyTerm = b.dataset.n; const y = scrollY; drawStudy(); scrollTo(0, y); $('v-estudo').querySelector('.seg [aria-pressed=true]').focus({ preventScroll: true }); } };
}

/* ---------- Cases ---------- */

const shuffle = (v, seed) => v.map((x, i) => [x, Math.sin((i + 1) * 78.233 + (seed + 1) * 12.9898) * 43758.5453 % 1]).sort((a, b) => a[1] - b[1]).map(x => x[0]);

function drawQuiz() {
  const { i, r } = quiz, score = x => (x?.oOk ? 1 : 0) + (x?.fOk ? 1 : 0);
  const steps = `<div class="passos" aria-hidden="true">${CASES.map((_, j) => `<i class="${r[j]?.f != null ? (score(r[j]) === 2 ? 'f' : 'm') : j === i ? 'a' : ''}"></i>`).join('')}</div>`;
  let html;
  if (i >= CASES.length) {
    const review = CASES.filter((_, j) => score(r[j]) < 2);
    html = `<h1 class="t1">${t('treino.placar', { pontos: r.reduce((acc, x) => acc + score(x), 0), total: CASES.length * 2 })}</h1>${steps}<p>${t('treino.vale')}</p>
    ${review.length ? `<h2>${t('treino.rever')}</h2><ul>${review.map(c => `<li>${esc(c.titulo)}</li>`).join('')}</ul>` : `<p>${t('treino.semErro')}</p>`}
    <div class="acoes"><button type="button" class="botao" data-a="zerar">${t('treino.recomecar')}</button></div>`;
  } else {
    const c = CASES[i], x = r[i] || {};
    const list = (v, kind, choice) => `<div class="opcoes">${shuffle(v.map((o, j) => [o, j]), i + (kind === 'f' ? 5 : 0)).map(([o, j]) => {
      const done = choice != null, mine = j === choice, cls = !done ? '' : o.ok ? 'certa' : mine ? 'errada' : '';
      const tag = !done ? '' : o.ok ? t(mine ? 'treino.suaMelhor' : 'treino.melhor') : mine ? t('treino.sua') : '';
      return `<button type="button" data-${kind}="${j}" class="${cls}" ${done ? 'disabled' : ''}>${tag ? `<span class="tag">${tag}</span>` : ''}${esc(o.texto || ACTIONS[o.id] || STRUCTURES[o.id].nome)}${done ? `<small>${esc(o.por)}</small>` : ''}</button>`;
    }).join('')}</div>`;
    html = `<p class="nota">${t('treino.caso', { i: i + 1, n: CASES.length })}</p><h1 class="t1">${esc(c.titulo)}</h1>${steps}<p class="caso"><strong>${esc(c.quem)}.</strong> ${esc(c.texto)}</p>
    <h2>${t('treino.decisao')}</h2>${list(c.opcoes, 'o', x.o)}
    ${x.o != null ? `<h2>${t('treino.explicar')}</h2>${list(c.falas, 'f', x.f)}` : ''}
    ${x.f != null ? `<div class="acoes"><button type="button" class="botao" data-a="proximo">${t(i + 1 < CASES.length ? 'treino.proximo' : 'treino.resultado')}</button><button type="button" class="botao linha" data-a="abrir">${t('treino.abrir')}</button></div>` : ''}`;
  }
  $('v-treino').innerHTML = `<div class="treino">${html}</div>`;
  save();
}

$('v-treino').onclick = ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const c = CASES[quiz.i], d = b.dataset;
  if (d.o != null) quiz.r[quiz.i] = { o: +d.o, oOk: c.opcoes[d.o].ok };
  else if (d.f != null) Object.assign(quiz.r[quiz.i], { f: +d.f, fOk: c.falas[d.f].ok });
  else if (d.a === 'proximo') { quiz.i++; scrollTo(0, 0); }
  else if (d.a === 'zerar') quiz = { i: 0, r: [] };
  else if (d.a === 'abrir') {
    const x = c.ctx, best = c.opcoes.find(o => o.ok).id;
    s = { ...s, profile: x.perfil, wealth: x.patrimonio, amount: x.valor, ticker: x.t, goal: x.objetivo, term: x.n, vol: null, price: null, structure: x.estrutura || (STRUCTURES[best] ? best : GOALS[x.objetivo].order[0]) };
    save(); location.hash = 'montar'; return;
  }
  drawQuiz();
};

/* ---------- Navigation ---------- */

// The hashes (#montar, #estudo, #treino, #metodo) are public addresses: the portfolio links to them
const VIEWS = ['montar', 'estudo', 'treino', 'metodo'];
let currentView;
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'montar';
  for (const k of VIEWS) $('v-' + k).hidden = k !== v;
  document.querySelectorAll('nav a').forEach(a => (a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (currentView && currentView !== v) scrollTo(0, 0);
  currentView = v;
  if (v === 'treino') drawQuiz();
  if (!panel) return;
  if (v === 'montar') update();
  if (v === 'estudo') drawStudy();
}

// Language switch: redraws the open view at the same scroll position; the others redraw when opened
let noData = false;
onChange(() => {
  const y = scrollY;
  if (noData) $('cena').innerHTML = `<p class="espera">${t('montar.semDados')}</p>`;
  if (panel) goalOptions();
  if (currentView === 'treino') drawQuiz();
  else if (panel && currentView === 'montar') { $('mesa').style.minHeight = $('mesa').offsetHeight + 'px'; update(); $('mesa').style.minHeight = ''; }
  else if (panel && currentView === 'estudo') drawStudy();
  scrollTo(0, y);
});

async function start() {
  if (location.hostname.endsWith('github.io')) $('codigo').hidden = false;
  addEventListener('hashchange', route);
  route();
  try {
    [panel, study, cal, premiums] = await Promise.all(['painel', 'estudo', 'calendario', 'premios'].map(f => load(`data/${f}.json`)));
  } catch {
    noData = true;
    $('cena').innerHTML = `<p class="espera">${t('montar.semDados')}</p>`;
    return;
  }
  if (!asset()) s.ticker = 'PETR4';
  if (!STRUCTURES[s.structure]) s.structure = 'collar';
  wire(); route();
  let w = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; if (currentView === 'montar') draw(); } });
}

start();
