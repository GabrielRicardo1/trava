import { montar, resultado, limites, gregas, testar, premio, CUSTO, PREMIO_VOL, ANO } from './motor.js';
import { OBJETIVOS, ESTRUTURAS, CASOS, ACOES } from './conteudo.js';
import { t, locale, aoMudar } from './i18n.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = (x, d = 0) => x.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
const reais = (x, d = 0) => (Math.round(x * 10 ** d) < 0 ? '−' : '') + 'R$\u00a0' + num(Math.abs(x), d);
const pct = (x, d = 1) => num(Math.abs(x) < 0.5 * 10 ** (-d - 2) ? 0 : x * 100, d) + '%';
const sinal = (x, d = 1) => (x * 100 >= 0.5 * 10 ** -d ? '+' : '') + pct(x, d);
const pontos = x => sinal(x).replace('%', '');
const data = d => d.toLocaleDateString(locale(), { timeZone: 'UTC' });
const dmy = d => data(new Date(d + 'T12:00:00Z'));
// separadores do idioma ativo, para ler o que a pessoa digita
const separadores = () => { const p = new Intl.NumberFormat(locale()).formatToParts(12345.6); return { mil: p.find(x => x.type === 'group').value, dec: p.find(x => x.type === 'decimal').value }; };
const ler = async p => { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); };
const MESES = { 21: '1 mês', 63: '3 meses', 126: '6 meses' }; // chaves de premios.json
const prazo = n => t('prazos.' + n), prazoDe = n => t('prazosDe.' + n);
const lotePreco = 100;

const padrao = { perfil: 'moderado', patrimonio: 300000, valor: 60000, ativo: 'PETR4', objetivo: 'proteger', prazo: 63, estrutura: 'collar', vol: null, preco: null, choque: false, ponto: -0.2 };
const CHAVE = 'trava-2';
let e = { ...padrao }, treino = { i: 0, r: [] }, prazoEstudo = '63';
let painel, estudo, cal, premios, precos = {}, pedidoAtual = 0;
try { const g = JSON.parse(localStorage.getItem(CHAVE)); if (g) { e = { ...padrao, ...g.e }; treino = g.treino || treino; } } catch { /* sem armazenamento */ }
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify({ e, treino })); } catch { /* idem */ } };

const ativo = () => { const a = painel.ativos.find(a => a.t === e.ativo); return e.preco ? { ...a, preco: e.preco } : a; };
const volDe = a => (e.choque ? a.vol : a.vol_sem) * (1 + PREMIO_VOL);
// vencimentos mensais (terceira sexta-feira) logo antes e logo depois da data-alvo
function series(n) {
  const alvo = Date.parse(painel.data_base + 'T12:00:00Z') + n * 365 / ANO * 864e5, d0 = new Date(alvo);
  const s = [-1, 0, 1].map(k => { const d = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + k, 1, 12)); d.setUTCDate(15 + (12 - d.getUTCDay()) % 7); return d; });
  return [s.filter(d => d <= alvo).at(-1), s.find(d => d > alvo)].filter(d => d && d > Date.now()).map(data);
}
const vencimento = n => data(new Date(Date.parse(painel.data_base + 'T12:00:00Z') + n * 365 / ANO * 864e5));

/* ---------- Montar ---------- */

const usaCaixa = () => OBJETIVOS[e.objetivo].usa === 'caixa';

function preencher() {
  for (const k of ['perfil', 'ativo', 'objetivo', 'prazo']) $(k).value = e[k];
  for (const k of ['patrimonio', 'valor']) { $(k).value = num(e[k]); $(k).size = Math.max(5, $(k).value.length); }
  $('verbo').textContent = t(usaCaixa() ? 'frase.separou' : 'frase.tem');
  $('prep').textContent = t(usaCaixa() ? 'frase.pensando' : 'frase.em');
}

// Tudo que a tela mostra sobre uma estrutura, para o cliente descrito na frase
function calcular(s, a) {
  const n = e.prazo, juro = painel.juro, vol = e.vol ? e.vol / 100 : volDe(a), m = montar(s, vol, juro, n);
  if (!m) return null;
  const q = Math.floor(e.valor / a.preco / lotePreco) * lotePreco, base = Math.max(q, lotePreco) * a.preco;
  const lim = limites(m, vol, juro, n), liq = m.pernas.reduce((t, p) => t + premio(p, vol, juro, n), 0);
  const cdi = (1 + juro) ** (n / ANO) - 1, f = r => resultado(m, r, vol, juro, n);
  // Nas estruturas com caixa, os juros escondem o prêmio perdido. A perda máxima é a da opção.
  let perda = lim.min, nota;
  if (s === 'trava_alta') { perda = -liq; nota = t('montar.notaTrava', { perda: reais(perda * base), comCdi: sinal(lim.min) }); }
  else if (s === 'capital_protegido') { perda = 0; nota = t('montar.notaCapital', { cdi: reais(cdi * base) }); }
  else nota = reais(perda * base) + (f(-1) < f(-0.9) - 1e-9 ? t('montar.notaZero') : '');
  return { s, m, n, juro, vol, q, base, lim, liq, cdi, f, perda, nota };
}

const txtPerda = c => (Math.abs(c.perda) < 0.0005 ? pct(0, 0) : pct(c.perda));
const txtGanho = c => (c.lim.max === Infinity ? t('montar.semTeto') : pct(c.lim.max));
const zero = x => Math.abs(x) < 1e-6;

function adequacao(a, c) {
  const l = [], s = c.s, risco = s === 'trava_alta' ? c.liq * c.base : s === 'capital_protegido' ? 0 : e.valor, fr = risco / e.patrimonio;
  if (e.perfil === 'conservador') l.push(['nao', t(usaCaixa() ? 'adequacao.conservadorCaixa' : 'adequacao.conservadorAcao')]);
  else if (e.perfil === 'moderado' && s === 'put_vendida') l.push(['nao', t('adequacao.moderadoPut')]);
  else if (e.perfil === 'moderado' && s === 'fence') l.push(['', t('adequacao.moderadoFence')]);
  else l.push(['ok', t('adequacao.compativel', { perfil: t('perfis.' + e.perfil) })]);
  if (e.valor > e.patrimonio) l.push(['nao', t('adequacao.maiorQuePatrimonio')]);
  else if (fr > 0.2) l.push(['nao', t('adequacao.concentracao', { fr: pct(fr, 0) })]);
  if (a.volume < 100e6) l.push(['nao', t('adequacao.liquidez', { t: a.t, v: reais(a.volume / 1e6) })]);
  if (!c.q) l.push(['nao', t('adequacao.lote', { v: reais(a.preco * 100) })]);
  return l;
}

function desenhar() {
  const a = ativo(), s = e.estrutura, txt = ESTRUTURAS[s], serve = OBJETIVOS[e.objetivo].ordem, chaves = Object.keys(ESTRUTURAS);
  const ordem = [...serve, ...chaves.filter(k => !serve.includes(k))];
  const abas = `<div id="abas" class="abas" role="group" aria-label="${t('montar.estrutura')}">${ordem.map(k => `<button type="button" data-s="${k}" class="${serve.includes(k) ? 'serve' : ''}" aria-pressed="${k === s}">${ESTRUTURAS[k].nome}</button>`).join('')}</div>`;
  const c = calcular(s, a);
  if (!c) { $('mesa').innerHTML = $('pior').innerHTML = ''; $('cena').innerHTML = `${abas}<p class="espera">${t('montar.naoFecha')}</p>`; redesenha = () => {}; return; }
  const { m, n, juro, vol, q, base, lim, liq, cdi } = c, g = gregas(m, vol, juro, n), cx = m.base === 'caixa';
  const k = (tipo, qtd) => { const p = m.pernas.find(p => p.tipo === tipo && p.qtd === qtd); return p && reais(p.k * a.preco, 2); };
  const ctx = { t: a.t, venc: vencimento(n), kCall: k('call', -1), kPut: k('put', 1) || k('put', -1), kPiso: k('put', -1) };
  const L = Math.min(0.5, Math.max(0.25, 1.6 * vol * Math.sqrt(n / ANO))), sr = series(n);
  e.ponto = Math.max(-L, Math.min(L, e.ponto));
  const pares = chaves.filter(k => (['trava_alta', 'put_vendida', 'capital_protegido'].includes(k)) === cx).map(k => calcular(k, a)).filter(Boolean);

  $('cena').innerHTML = `${abas}
      <div class="titulo"><h2>${t('montar.titulo', { nome: txt.nome, t: esc(a.t) })}</h2><p>${txt.linha}</p></div>
      <svg class="g" id="pay" role="img" aria-label="${t('montar.rotuloGrafico')}"></svg>
      <div class="leitura"><label for="ponto" id="rot"></label><input type="range" id="ponto" min="${-L}" max="${L}" step="0.005" value="${e.ponto}"><div class="tres" id="tres"></div></div>`;
  $('pior').innerHTML = `<span>${t('montar.piorCaso')}</span><b class="${c.perda < -.0005 ? 'neg' : ''}">${txtPerda(c)}</b><span>${c.nota}</span>`;
  $('mesa').innerHTML = `
  <div class="branca"><div class="largura faixa-fig">
      <dl class="fig">
        <div><dt>${t('montar.ganhoMax')}</dt><dd>${txtGanho(c)}<small>${lim.max === Infinity ? t('montar.acompanhaAlta') : reais(lim.max * base) + (cx ? t('montar.comCdi') : '')}</small></dd></div>
        <div><dt>${t(zero(liq) ? 'montar.premioLiquido' : liq > 0 ? 'montar.premioPago' : 'montar.premioRecebido')}</dt><dd>${zero(liq) ? t('montar.zero') : pct(Math.abs(liq))}<small>${zero(liq) ? t('montar.umaPagaOutra') : reais(Math.abs(liq) * base)}</small></dd></div>
        <div><dt>${t('montar.cdiPeriodo')}</dt><dd>${pct(cdi)}<small>${t('montar.regua', { v: reais(cdi * base) })}</small></dd></div>
        <div><dt>${t('montar.empata')}</dt><dd>${lim.empates.length ? num(lim.empates[0] * a.preco, 2) : '–'}<small>${!lim.empates.length ? t('montar.naoFechaNegativo') : Math.abs(lim.empates[0] - 1) < .0005 ? t('montar.precoHoje') : t('montar.sobrePreco', { d: sinal(lim.empates[0] - 1) })}</small></dd></div>
        <div><dt>${t('montar.seCair')}</dt><dd>${sinal(c.f(-.2))}<small>${t('montar.soAcaoValor', { v: reais(c.f(-.2) * base), acao: reais(-.2 * base) })}</small></dd></div>
        <div><dt>${t('montar.emJogo')}</dt><dd>${pct(base / e.patrimonio, 0)}<small>${t('montar.doPatrimonio', { q: num(Math.max(q, lotePreco)), v: reais(base) })}</small></dd></div>
      </dl>
      <ul class="avisos">${adequacao(a, c).map(([k, t]) => `<li class="${k}">${esc(t)}</li>`).join('')}</ul>
  </div></div>

  <div class="largura sec"><div class="cabeca"><h2>${t('montar.comparar')}</h2></div>
    <table class="lado"><thead><tr><th>${t('montar.colEstrutura')}</th><th>${t('montar.colPerda')}</th><th>${t('montar.colGanho')}</th><th>${t('montar.colPremio')}</th><th class="so-largo">${t('montar.colCair')}</th><th class="so-largo">${t('montar.colSubir')}</th></tr></thead><tbody>
    ${pares.map(p => `<tr data-s="${p.s}" class="${p.s === s ? 'atual' : ''}"><td><button type="button">${ESTRUTURAS[p.s].nome}</button></td><td class="${p.perda < -.0005 ? 'neg' : ''}">${txtPerda(p)}</td><td>${txtGanho(p)}</td><td>${zero(p.liq) ? t('montar.zero') : t(p.liq > 0 ? 'montar.paga' : 'montar.recebe', { v: pct(Math.abs(p.liq)) })}</td><td class="so-largo">${sinal(p.f(-.2))}</td><td class="so-largo">${sinal(p.f(.2))}</td></tr>`).join('')}
    </tbody></table>
    <p class="nota" style="margin-top:14px">${t(cx ? 'montar.paraCaixa' : 'montar.paraAcao')} ${t('montar.toque')}</p>
  </div>

  <div class="branca"><div class="largura sec duas meio"><div>
    <h2>${t('montar.boleta')}</h2>
    <table style="margin-top:20px"><thead><tr><th>${t('montar.colPerna')}</th><th>${t('montar.colStrike')}</th><th class="so-largo">${t('montar.colQtd')}</th><th>${t('montar.colPremio')}</th><th>${t('montar.colTotal')}</th></tr></thead><tbody>
    ${m.pernas.map(p => { const u = premio(p, vol, juro, n) * a.preco; return `<tr><td>${t(p.qtd > 0 ? 'montar.compra' : 'montar.venda', { tipo: p.tipo })}</td><td>${num(p.k * a.preco, 2)}</td><td class="so-largo">${num(q)}</td><td>${num(Math.abs(u), 2)}</td><td>${reais(-u * q)}</td></tr>`; }).join('')}
    </tbody></table>
    <p class="nota" style="margin-top:14px">${t(cx ? 'montar.sobreRef' : 'montar.sobreCarteira', { q: num(q) })} ${t('montar.vencimento', { venc: ctx.venc })} ${t('montar.premioModelo', { custo: pct(CUSTO, 0) })} ${sr.length > 1 ? t('montar.series', { a: sr[0], b: sr[1] }) : t('montar.serie', { a: sr[0] })}</p>
    <div class="campos"><label>${t('montar.precoAcao')}<input id="preco" inputmode="decimal" value="${num(a.preco, 2)}"></label><label>${t('montar.volImplicita')}<input id="vol" inputmode="decimal" value="${num(vol * 100, 1)}"></label></div>
    <p class="nota">${t('montar.precoDe', { data: dmy(painel.data_base) })}${e.vol ? '' : e.choque ? t('montar.volCom') : t('montar.volSem', { v: pct(a.vol * (1 + PREMIO_VOL), 0) })}</p>
    ${e.vol || e.preco ? `<button type="button" class="texto-link" id="volta">${t('montar.voltar')}</button>` : `<button type="button" class="texto-link" id="choque">${t(e.choque ? 'montar.tirar' : 'montar.incluir')}</button>`}
    <p class="nota">${t('montar.gregas', { delta: num(g.delta * q), vega: reais(g.vega * q * a.preco), theta: reais(g.theta * q * a.preco, 2) })}</p>
  </div><div>
    <h2>${t('montar.todoMes', { t: esc(a.t) })}</h2>
    <div id="hist" style="margin-top:16px"><p class="espera">${t('montar.calculando')}</p></div>
  </div></div></div>

  <div class="noite"><div class="largura sec"><div class="cabeca"><h2>${t('montar.claro')}</h2></div>
  <div class="duas"><div>
    <div class="fala" id="fala"><p>${esc(txt.abertura(ctx))}</p><p>${esc(t('montar.abreMao', { abre: txt.abre }))}</p><p>${cenarios(c, L, a)}</p><p>${esc(txt.risco)}</p></div>
    <div class="acoes"><button type="button" class="botao" id="copiar">${t('montar.copiar')}</button></div>
  </div><div class="perguntas">
    <h3>${t('montar.pergunte')}</h3><ul>${txt.perguntas.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    <h3>“${esc(txt.objecao[0])}”</h3><p>${esc(txt.objecao[1])}</p>
    <h3>${t('montar.imposto')}</h3><p>${t('montar.impostoTexto')}</p>
  </div></div></div></div>`;

  const pinta = () => { grafico(c, L, a); leitura(c, a); };
  pinta(); redesenha = pinta;
  $('ponto').oninput = ev => { e.ponto = +ev.target.value; pinta(); guardar(); };
  const lerNum = (ev, min, max) => { const { mil, dec } = separadores(), v = parseFloat(ev.target.value.split(mil).join('').replace(dec, '.')); return v >= min && v <= max ? v : null; };
  $('vol').onchange = ev => { e.vol = lerNum(ev, 5, 250); manter(); };
  $('preco').onchange = ev => { e.preco = lerNum(ev, 0.5, 5000); manter(); };
  if ($('volta')) $('volta').onclick = () => { e.vol = e.preco = null; manter(); };
  if ($('choque')) $('choque').onclick = () => { e.choque = !e.choque; manter(); $('choque').focus({ preventScroll: true }); };
  $('copiar').onclick = async ev => {
    const b = ev.currentTarget, t2 = [...$('fala').children].map(p => p.textContent.trim()).join('\n\n');
    try { await navigator.clipboard.writeText(t2); b.textContent = t('montar.copiado'); } catch { getSelection().selectAllChildren($('fala')); b.textContent = t('montar.selecionado'); }
  };
  historico(s, a, n);
}

// Redesenha sem a página pular do lugar
function manter() { const y = scrollY; $('mesa').style.minHeight = $('mesa').offsetHeight + 'px'; atualizar(); scrollTo(0, y); $('mesa').style.minHeight = ''; }

function cenarios(c, L, a) {
  const d = Math.max(0.1, Math.round(L * 10) / 20), r = x => reais(c.f(x) * c.base);
  return t('montar.cenarios', { base: reais(c.base), t: esc(a.t), d: pct(d, 0), queda: r(-d), parada: r(0), alta: r(d) }) + (c.m.base === 'caixa' ? t('montar.cenariosCdi') : '');
}

function leitura(c, a) {
  const r = e.ponto;
  $('rot').textContent = t('montar.terminar', { t: a.t, p: reais(a.preco * (1 + r), 2), d: sinal(r) });
  $('tres').innerHTML = [[t(c.m.base === 'caixa' ? 'montar.estruturaCdi' : 'montar.comEstrutura'), c.f(r)], [t('montar.soAcao'), r], [t('montar.soCdi'), c.cdi]].map(([l, v]) => `<div>${l}<b class="${v < -.0005 ? 'neg' : ''}">${reais(v * c.base)}</b><span>${sinal(v)}</span></div>`).join('');
}

let redesenha = () => {};
function grafico(c, L, a) {
  const svg = $('pay'); if (!svg) return;
  const { f, m } = c, W = svg.clientWidth || 340, H = Math.min(390, Math.max(270, W * 0.54)), me = 44, mb = 28, mt = 14, md = 6;
  const X = r => me + (r + L) / (2 * L) * (W - me - md), Y = v => mt + (L - v) / (2 * L) * (H - mt - mb);
  const rs = [...new Set([-L, L, ...m.pernas.map(p => p.k - 1).filter(r => Math.abs(r) < L), ...Array.from({ length: 81 }, (_, i) => -L + i * L / 40)])].sort((p, q) => p - q);
  const lin = g => rs.map((r, i) => (i ? 'L' : 'M') + X(r).toFixed(1) + ' ' + Y(g(r)).toFixed(1)).join('');
  const area = g => lin(g) + [...rs].reverse().map(r => 'L' + X(r).toFixed(1) + ' ' + Y(r).toFixed(1)).join('') + 'Z';
  const passo = L > 0.35 ? 0.2 : 0.1, marcas = [];
  for (let v = -Math.floor(L / passo) * passo; v <= L + 1e-9; v += passo) marcas.push(Math.round(v * 100) / 100);
  const xe = X(e.ponto), cabe = v => W > 420 || L <= 0.2 || Math.round(v / passo) % 2 === 0;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
  // a estrutura ganha rótulo no lado em que é plana; a ação, acima da própria linha
  const plana = Math.abs(f(-L) - f(-L * 0.6)) < 1e-6;
  svg.innerHTML = marcas.map(v => `<line x1="${me}" x2="${W - md}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(${v === 0 ? '--tinta-3' : '--linha'})" stroke-width="${v === 0 ? 1 : .8}"/><text x="${me - 7}" y="${Y(v) + 4}" text-anchor="end">${sinal(v, 0)}</text>${cabe(v) ? `<text x="${X(v)}" y="${H - 7}" text-anchor="middle">${num(a.preco * (1 + v), a.preco < 20 ? 1 : 0)}</text>` : ''}`).join('')
    + `<path d="${area(r => Math.max(f(r), r))}" fill="var(--petroleo)" opacity=".15"/><path d="${area(r => Math.min(f(r), r))}" fill="var(--ferrugem)" opacity=".13"/>`
    + `<path d="${lin(r => r)}" fill="none" stroke="var(--cinza)" stroke-width="2" stroke-dasharray="5 4"/><path d="${lin(f)}" fill="none" stroke="var(--latao)" stroke-width="3.2" stroke-linejoin="round"/>`
    + `<text class="leg" x="${plana ? me + 6 : W - md - 4}" y="${Y(f(plana ? -L : L)) + (plana ? -10 : 21)}" text-anchor="${plana ? 'start' : 'end'}" style="fill:var(--latao-texto)">${t('montar.legEstrutura')}</text>`
    + `<text class="leg" x="${X(L * 0.72) - 10}" y="${Y(L * 0.72)}" text-anchor="end">${t('montar.legAcao')}</text>`
    + `<line x1="${xe}" x2="${xe}" y1="${mt}" y2="${H - mb}" stroke="var(--tinta)"/><circle cx="${xe}" cy="${Y(e.ponto)}" r="4.5" fill="var(--cinza)"/><circle cx="${xe}" cy="${Y(f(e.ponto))}" r="6.5" fill="var(--latao)" stroke="var(--branco)" stroke-width="2"/>`;
  svg.onpointerdown = svg.onpointermove = ev => {
    if (ev.type === 'pointermove' && !ev.buttons) return;
    const b = svg.getBoundingClientRect(), r = ((ev.clientX - b.left) - me) / (W - me - md) * 2 * L - L;
    e.ponto = Math.round(Math.max(-L, Math.min(L, r)) / 0.005) * 0.005; $('ponto').value = e.ponto; redesenha();
  };
}

async function historico(s, a, n) {
  const id = ++pedidoAtual;
  try { precos[a.t] ??= await ler(`dados/ativos/${a.t}.json`); } catch { if (id === pedidoAtual) $('hist').innerHTML = `<p>${t('montar.semHistorico')}</p>`; return; }
  if (id !== pedidoAtual) return;
  const d = precos[a.t], r = testar(s, d.precos, cal.juros.slice(d.inicio), n);
  const med = f => r.reduce((t, x) => t + f(x), 0) / r.length, freq = f => med(x => (f(x) ? 1 : 0));
  const lo = -8, hi = 8, faixa = v => Math.max(lo, Math.min(hi - 1, Math.floor(v / 0.05 + 1e-9))) - lo;
  const h = [0, 0].map(() => Array(hi - lo).fill(0));
  r.forEach(x => { h[0][faixa(x.x)]++; h[1][faixa(x.ret)]++; });
  const W = $('hist').clientWidth || 320, alt = 84, max = Math.max(...h.flat()), bw = W / (hi - lo), pior = r.reduce((p, x) => (x.x < p.x ? x : p));
  const barra = (v, i, cima) => { const t = v / max * alt; return `<rect x="${i * bw + 1}" y="${cima ? alt + 18 - t : alt + 22}" width="${bw - 2}" height="${t}" fill="var(${cima ? '--latao' : '--cinza'})"/>`; };
  $('hist').innerHTML = `<p>${t('montar.montagens', { n: num(r.length), prazo: prazoDe(n), ano: cal.datas[d.inicio + r[0].i].slice(0, 4), media: sinal(med(x => x.x)), acao: sinal(med(x => x.ret)) })}</p>
  <svg class="g" viewBox="0 0 ${W} ${alt * 2 + 46}" style="height:${alt * 2 + 46}px" role="img" aria-label="${t('montar.rotuloHist')}">
  ${h[0].map((v, i) => barra(v, i, true)).join('')}${h[1].map((v, i) => barra(v, i, false)).join('')}
  <line x1="0" x2="${W}" y1="${alt + 20}" y2="${alt + 20}" stroke="var(--tinta)"/><line x1="${-lo * bw}" x2="${-lo * bw}" y1="8" y2="${alt * 2 + 24}" stroke="var(--tinta)" stroke-dasharray="2 3"/>
  <text class="leg" x="0" y="14" style="fill:var(--latao-texto)">${t('montar.legEstrutura')}</text><text class="leg" x="0" y="${alt * 2 + 20}">${t('montar.legAcao')}</text>
  <text x="0" y="${alt * 2 + 42}">≤ −35%</text><text x="${-lo * bw}" y="${alt * 2 + 42}" text-anchor="middle">0%</text><text x="${W}" y="${alt * 2 + 42}" text-anchor="end">≥ +35%</text></svg>
  <div class="tres" style="margin-top:18px"><div>${t('montar.positivo')}<b>${pct(freq(x => x.x > 0.0005), 0)}</b></div><div>${t('montar.ganhouAcao')}<b>${pct(freq(x => x.x > x.ret + 1e-9), 0)}</b></div><div>${t('montar.pior')}<b class="${pior.x < -.0005 ? 'neg' : ''}">${pct(pior.x)}</b><span>${dmy(cal.datas[d.inicio + pior.i])}</span></div></div>`;
}

function atualizar() { preencher(); desenhar(); guardar(); }

const opcoesObjetivo = () => { $('objetivo').innerHTML = Object.entries(OBJETIVOS).map(([k, o]) => `<option value="${k}">${o.nome}</option>`).join(''); };

function ligar() {
  $('ativo').innerHTML = [...painel.ativos].sort((a, b) => a.t.localeCompare(b.t)).map(a => `<option>${esc(a.t)}</option>`).join('');
  opcoesObjetivo();
  $('pedido').onsubmit = ev => ev.preventDefault();
  $('pedido').onchange = ev => {
    const k = ev.target.id;
    let v = ev.target.value;
    if (k === 'patrimonio' || k === 'valor') { v = parseInt(v.replace(new RegExp(`[${separadores().dec}]\\d*$`), '').replace(/\D/g, ''), 10); if (!v) v = e[k]; }
    if (k === 'prazo') v = +v;
    e[k] = v;
    if (k === 'objetivo') e.estrutura = OBJETIVOS[v].ordem[0];
    if (k === 'ativo') e.vol = e.preco = null;
    atualizar();
  };
  $('v-montar').addEventListener('click', ev => {
    const b = ev.target.closest('[data-s]'); if (!b) return;
    e.estrutura = b.dataset.s;
    if (b.closest('.abas')) { manter(); $('cena').querySelector('.abas [aria-pressed=true]').focus({ preventScroll: true }); }
    else { atualizar(); $('cena').scrollIntoView({ block: 'start' }); $('cena').querySelector('.abas [aria-pressed=true]').focus({ preventScroll: true }); }
  });
}

/* ---------- Estudo ---------- */

const NOME = k => (k === 'acao' ? t('estudo.soAcao') : ESTRUTURAS[k].nome);
// "85% a 93%" em premios.json
const faixaStrike = f => { const m = /^(\d+)% a (\d+)%$/.exec(f); return m ? t('estudo.faixa', { de: pct(m[1] / 100, 0), ate: pct(m[2] / 100, 0) }) : f; };

// Só aparece depois de rodar trava.premios sobre os arquivos COTAHIST
function contraMercado(p) {
  if (!premios?.n) return '';
  const s = premios.sorriso[MESES[prazoEstudo]], v = premios.premio_vol[MESES[prazoEstudo]], linhas = Object.entries(s).filter(([, x]) => x != null);
  if (v == null || !linhas.length) return '';
  const max = Math.max(1.3, ...linhas.map(([, x]) => x)) * 1.1;
  return `<div class="largura sec duas meio"><div><h2>${t('estudo.mercadoTitulo')}</h2>
    <p style="margin-top:18px">${t('estudo.mercadoTexto', { n: num(premios.n), de: premios.anos[0], ate: premios.anos.at(-1), v: pct(Math.abs(v), 0), lado: t(v < 0 ? 'estudo.abaixo' : 'estudo.acima'), uso: PREMIO_VOL ? sinal(PREMIO_VOL, 0) : t('estudo.semAdicional'), empate: pct(p.empate_venda_coberta, 0) })}</p>
    <p>${t('estudo.erro', { e: pct(premios.erro_absoluto, 0) })}</p></div>
    <div class="cartao"><h3>${t('estudo.razaoTitulo')}</h3><p>${t('estudo.razaoSub')}</p><div class="barras">${linhas.map(([f, x]) => `<div class="barra d"><span>${esc(faixaStrike(f))}</span><div class="trilho"><i style="left:0;width:${x / max * 100}%"></i><u style="left:${100 / max}%"></u></div><span class="v">${num(x, 2)}</span></div>`).join('')}</div>
    <p class="nota" style="margin:18px 0 0">${t('estudo.razaoNota')}</p></div></div>`;
}

function desenharEstudo() {
  const c = estudo.choque, p = estudo.prazos[prazoEstudo], P3 = estudo.prazos[63].estruturas, vc = p.estruturas.venda_coberta, ac = p.estruturas.acao, co = p.estruturas.collar;
  const ks = ['acao', ...Object.keys(ESTRUTURAS)], piorC = Math.min(...Object.values(c.piores)), E = 0.42;
  const s = vc.sensibilidade, sk = Object.keys(s).sort((a, b) => a - b), smax = Math.max(ac.media, ...sk.map(k => s[k])) * 1.1;
  const pz = prazo(prazoEstudo), ic = p.ic_venda_coberta;
  $('v-estudo').innerHTML = `
  <div class="noite"><div class="largura sec duas meio" style="align-items:center"><div>
    <h1>${t('estudo.choqueTitulo', { collar: pct(-c.piores.collar, 0), fence: pct(-c.piores.fence, 0) })}</h1>
    <p style="margin-top:22px">${t('estudo.choqueTexto', { queda: pct(0.1388, 2), acoes: c.acoes, data: dmy(c.montagem) })}</p>
    <p>${t('estudo.choqueFence', { acao: pct(c.medias.acao), collar: pct(c.medias.collar) })}</p>
  </div><div class="barras">${ks.map(k => { const v = Math.min(0, c.piores[k]); return `<div class="barra ${k === 'collar' ? 'd' : k === 'fence' ? 'r' : ''}"><span>${NOME(k)}</span><div class="trilho"><i style="left:0;width:${v / piorC * 100}%"></i></div><span class="v">${pct(v)}</span></div>`; }).join('')}</div></div></div>

  <div class="branca"><div class="largura sec"><div class="cabeca"><h2>${t('estudo.mediasTitulo')}</h2><p>${t('estudo.mediasTexto', { n: num(p.n), prazo: prazoDe(prazoEstudo), acoes: estudo.acoes })}</p></div>
    <div class="seg" role="group" aria-label="${t('estudo.prazo')}">${Object.keys(estudo.prazos).map(n => `<button type="button" data-n="${n}" aria-pressed="${n === prazoEstudo}">${prazo(n)}</button>`).join('')}</div>
    <div class="barras">${ks.map(k => { const q = p.estruturas[k], a = Math.min(E, -q.na_queda), b = Math.min(E, q.na_alta); return `<div class="dois"><span>${NOME(k)}</span><b class="neg">${pct(q.na_queda, 0)}</b><div class="trilho"><i style="right:50%;width:${a / E * 50}%;background:var(--ferrugem)"></i><i style="left:50%;width:${b / E * 50}%;background:var(--petroleo)"></i><u></u></div><b class="pos">${sinal(q.na_alta, 0)}</b></div>`; }).join('')}</div>
  </div></div>

  <div class="largura sec duas meio"><div>
      <h2>${t('estudo.vendaTitulo')}</h2>
      <p style="margin-top:18px">${t('estudo.vendaTexto', { prazo: pz, v: pct(vc.venceu_acao, 0), media: pct(vc.media), acao: pct(ac.media) })}</p>
      <p>${t(ic.ate < 0 ? 'estudo.vendaForaAcaso' : 'estudo.vendaAcaso', { d: pontos(ic.media), de: pontos(ic.de), ate: pontos(ic.ate) })}</p>
      <p>${t('estudo.vendaPremio', { empate: pct(p.empate_venda_coberta, 0) })}</p>
    </div><div class="cartao">
      <h3>${t('estudo.sensTitulo')}</h3><p>${t('estudo.sensSub', { prazo: pz })}</p>
      <div class="barras">${sk.map(k => `<div class="barra ${+k === PREMIO_VOL ? 'd' : ''}"><span>${+k === 0 ? t('estudo.igualRealizada') : sinal(+k, 0)}${+k === PREMIO_VOL ? t('estudo.padraoSite') : ''}</span><div class="trilho"><i style="left:0;width:${s[k] / smax * 100}%"></i><u style="left:${ac.media / smax * 100}%"></u></div><span class="v">${pct(s[k])}</span></div>`).join('')}</div>
      <p class="nota" style="margin:18px 0 0">${t('estudo.sensNota', { v: pct(ac.media) })}</p>
  </div></div>
  ${contraMercado(p)}
  <div class="branca"><div class="largura sec"><div class="cabeca"><h2>${t('estudo.todasTitulo', { prazo: pz })}</h2>
      <p>${t('estudo.todasTexto', { prazo: pz, collar: pct(co.media), cdi: pct(p.cdi), de: pontos(p.ic_collar_cdi.de), ate: pontos(p.ic_collar_cdi.ate) })}</p></div>
      <div class="scroll"><table><thead><tr><th>${pz}</th><th>${t('estudo.colMedia')}</th><th>${t('estudo.colMediana')}</th><th>${t('estudo.colPositivo')}</th><th>${t('estudo.colGanhou')}</th><th>${t('estudo.colP5')}</th><th>${t('estudo.colPior')}</th></tr></thead><tbody>
      ${ks.map(k => { const q = p.estruturas[k]; return `<tr><td>${NOME(k)}</td><td>${pct(q.media)}</td><td>${pct(q.mediana)}</td><td>${pct(q.positivo, 0)}</td><td>${k === 'acao' ? '–' : pct(q.venceu_acao, 0)}</td><td>${pct(q.p5)}</td><td>${pct(q.pior)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="nota" style="margin-top:16px">${t('estudo.todasNota', { v: pct(p.estruturas.capital_protegido.nao_montou, 0) })}</p>
  </div></div>`;
  $('v-estudo').querySelector('.seg').onclick = ev => { const b = ev.target.closest('button'); if (b) { prazoEstudo = b.dataset.n; const y = scrollY; desenharEstudo(); scrollTo(0, y); $('v-estudo').querySelector('.seg [aria-pressed=true]').focus({ preventScroll: true }); } };
}

/* ---------- Treino ---------- */

const embaralhar = (v, s) => v.map((x, i) => [x, Math.sin((i + 1) * 78.233 + (s + 1) * 12.9898) * 43758.5453 % 1]).sort((a, b) => a[1] - b[1]).map(x => x[0]);

function desenharTreino() {
  const { i, r } = treino, pontosDe = x => (x?.oOk ? 1 : 0) + (x?.fOk ? 1 : 0);
  const passos = `<div class="passos" aria-hidden="true">${CASOS.map((_, j) => `<i class="${r[j]?.f != null ? (pontosDe(r[j]) === 2 ? 'f' : 'm') : j === i ? 'a' : ''}"></i>`).join('')}</div>`;
  let html;
  if (i >= CASOS.length) {
    const rever = CASOS.filter((_, j) => pontosDe(r[j]) < 2);
    html = `<h1>${t('treino.placar', { pontos: r.reduce((t, x) => t + pontosDe(x), 0), total: CASOS.length * 2 })}</h1>${passos}<p>${t('treino.vale')}</p>
    ${rever.length ? `<h2>${t('treino.rever')}</h2><ul>${rever.map(c => `<li>${esc(c.titulo)}</li>`).join('')}</ul>` : `<p>${t('treino.semErro')}</p>`}
    <div class="acoes"><button type="button" class="botao" data-a="zerar">${t('treino.recomecar')}</button></div>`;
  } else {
    const c = CASOS[i], x = r[i] || {};
    const lista = (v, tipo, escolha) => `<div class="opcoes">${embaralhar(v.map((o, j) => [o, j]), i + (tipo === 'f' ? 5 : 0)).map(([o, j]) => {
      const fim = escolha != null, sua = j === escolha, cl = !fim ? '' : o.ok ? 'certa' : sua ? 'errada' : '';
      const tag = !fim ? '' : o.ok ? t(sua ? 'treino.suaMelhor' : 'treino.melhor') : sua ? t('treino.sua') : '';
      return `<button type="button" data-${tipo}="${j}" class="${cl}" ${fim ? 'disabled' : ''}>${tag ? `<span class="tag">${tag}</span>` : ''}${esc(o.texto || ACOES[o.id] || ESTRUTURAS[o.id].nome)}${fim ? `<small>${esc(o.por)}</small>` : ''}</button>`;
    }).join('')}</div>`;
    html = `<p class="nota">${t('treino.caso', { i: i + 1, n: CASOS.length })}</p><h1>${esc(c.titulo)}</h1>${passos}<p class="caso"><strong>${esc(c.quem)}.</strong> ${esc(c.texto)}</p>
    <h2>${t('treino.decisao')}</h2>${lista(c.opcoes, 'o', x.o)}
    ${x.o != null ? `<h2>${t('treino.explicar')}</h2>${lista(c.falas, 'f', x.f)}` : ''}
    ${x.f != null ? `<div class="acoes"><button type="button" class="botao" data-a="proximo">${t(i + 1 < CASOS.length ? 'treino.proximo' : 'treino.resultado')}</button><button type="button" class="botao linha" data-a="abrir">${t('treino.abrir')}</button></div>` : ''}`;
  }
  $('v-treino').innerHTML = `<div class="treino">${html}</div>`;
  guardar();
}

$('v-treino').onclick = ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const c = CASOS[treino.i], d = b.dataset;
  if (d.o != null) treino.r[treino.i] = { o: +d.o, oOk: c.opcoes[d.o].ok };
  else if (d.f != null) Object.assign(treino.r[treino.i], { f: +d.f, fOk: c.falas[d.f].ok });
  else if (d.a === 'proximo') { treino.i++; scrollTo(0, 0); }
  else if (d.a === 'zerar') treino = { i: 0, r: [] };
  else if (d.a === 'abrir') {
    const x = c.ctx, certa = c.opcoes.find(o => o.ok).id;
    e = { ...e, perfil: x.perfil, patrimonio: x.patrimonio, valor: x.valor, ativo: x.t, objetivo: x.objetivo, prazo: x.n, vol: null, preco: null, estrutura: x.estrutura || (ESTRUTURAS[certa] ? certa : OBJETIVOS[x.objetivo].ordem[0]) };
    guardar(); location.hash = 'montar'; return;
  }
  desenharTreino();
};

/* ---------- Navegação ---------- */

const TELAS = ['montar', 'estudo', 'treino', 'metodo'];
let telaAtual;
function rota() {
  const t = TELAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'montar';
  for (const k of TELAS) $('v-' + k).hidden = k !== t;
  document.querySelectorAll('nav a').forEach(a => (a.hash === '#' + t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (telaAtual && telaAtual !== t) scrollTo(0, 0);
  telaAtual = t;
  if (t === 'treino') desenharTreino();
  if (!painel) return;
  if (t === 'montar') atualizar();
  if (t === 'estudo') desenharEstudo();
}

// Troca de idioma: refaz a tela aberta no mesmo ponto da página; as outras se refazem ao abrir
let semDados = false;
aoMudar(() => {
  const y = scrollY;
  if (semDados) $('cena').innerHTML = `<p class="espera">${t('montar.semDados')}</p>`;
  if (painel) opcoesObjetivo();
  if (telaAtual === 'treino') desenharTreino();
  else if (painel && telaAtual === 'montar') { $('mesa').style.minHeight = $('mesa').offsetHeight + 'px'; atualizar(); $('mesa').style.minHeight = ''; }
  else if (painel && telaAtual === 'estudo') desenharEstudo();
  scrollTo(0, y);
});

async function iniciar() {
  if (location.hostname.endsWith('github.io')) $('codigo').hidden = false;
  addEventListener('hashchange', rota);
  rota();
  try {
    [painel, estudo, cal, premios] = await Promise.all(['painel', 'estudo', 'calendario', 'premios'].map(f => ler(`dados/${f}.json`)));
  } catch {
    semDados = true;
    $('cena').innerHTML = `<p class="espera">${t('montar.semDados')}</p>`;
    return;
  }
  if (!ativo()) e.ativo = 'PETR4';
  if (!ESTRUTURAS[e.estrutura]) e.estrutura = 'collar';
  ligar(); rota();
  let w = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; if (telaAtual === 'montar') desenhar(); } });
}

iniciar();
