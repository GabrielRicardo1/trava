// Both languages have the same keys and no visible text was left outside the dictionaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pt from '../site/i18n/pt-BR.js';
import en from '../site/i18n/en.js';
import { STRUCTURES, CASES, ACTIONS, GOALS } from '../site/js/content.js';
import { setLanguage, t } from '../site/js/i18n.js';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const app = read('../site/js/app.js'), html = read('../site/index.html');

// { a: { b: 'x' }, c: ['y'] } -> { 'a.b': 'x', 'c.0': 'y' }
const flatten = (o, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const c = prefix + k;
    if (v && typeof v === 'object') flatten(v, c + '.', out); else out[c] = v;
  }
  return out;
};
const P = flatten(pt), E = flatten(en);
const placeholders = s => (s.match(/\{\w+\}/g) || []).sort();
const tags = s => (s.match(/<\/?[a-z]+/g) || []).sort();

test('same keys in both languages', () => {
  const only = (a, b) => Object.keys(a).filter(k => !(k in b));
  assert.deepEqual(only(P, E), [], 'missing in en.js');
  assert.deepEqual(only(E, P), [], 'extra in en.js');
});

test('no empty text and the same placeholders and tags', () => {
  for (const [k, v] of Object.entries(P)) {
    for (const [lang, s] of [['pt-BR', v], ['en', E[k]]]) {
      assert.equal(typeof s, 'string', `${lang} ${k}`);
      assert.ok(s.trim(), `${lang} ${k} empty`);
    }
    assert.deepEqual(placeholders(E[k]), placeholders(v), `placeholders of ${k}`);
    assert.deepEqual(tags(E[k]), tags(v), `tags of ${k}`);
  }
});

test('no dashes or marketing words in the English text', () => {
  for (const [k, s] of Object.entries(E)) {
    assert.ok(!/[\u2013\u2014]/.test(s), `dash in ${k}`);
    assert.ok(!/\b(seamless|robust|leverage|unlock|delve|cutting-edge)\b/i.test(s), `banned word in ${k}`);
  }
  for (const [k, s] of Object.entries(P)) assert.ok(!/[\u2013\u2014]/.test(s), `dash in ${k}`);
});

test('structures and cases have text in both languages', () => {
  assert.deepEqual(Object.keys(pt.estruturas), Object.keys(STRUCTURES));
  assert.deepEqual(Object.keys(pt.objetivos), Object.keys(GOALS));
  assert.deepEqual(Object.keys(pt.acoes), Object.keys(ACTIONS));
  assert.equal(pt.casos.length, CASES.length);
  for (const lang of ['en', 'pt-BR']) {
    setLanguage(lang);
    CASES.forEach((c, i) => {
      assert.equal(pt.casos[i].opcoes.length, c.opcoes.length, `case ${i + 1}`);
      assert.equal(pt.casos[i].falas.length, c.falas.length, `case ${i + 1}`);
      for (const s of [c.titulo, c.quem, c.texto, ...c.opcoes.map(o => o.por), ...c.falas.flatMap(f => [f.texto, f.por])]) assert.ok(s?.trim(), `${lang} case ${i + 1}`);
      for (const o of c.opcoes) assert.ok(ACTIONS[o.id] || STRUCTURES[o.id], o.id);
    });
    for (const s of Object.values(STRUCTURES)) assert.ok(!/\{\w+\}/.test(s.abertura({ t: 'PETR4', kCall: '1', kPut: '2', kPiso: '3', venc: '4' })));
  }
  setLanguage('en');
  assert.equal(STRUCTURES.collar.abertura({ t: 'PETR4', kCall: 'b', kPut: 'a', venc: 'c' }).slice(0, 9), 'Until c, ');
  assert.equal(t('topo.montar'), 'Build');
  setLanguage('pt-BR');
  assert.equal(t('topo.montar'), 'Montar');
});

test('every key used by the page exists', () => {
  const roots = Object.keys(pt).join('|');
  const used = [
    ...[...app.matchAll(new RegExp(`'((?:${roots})\\.[\\w.]*\\w)'`, 'g'))].map(m => m[1]),
    ...[...html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)].map(m => m[1]),
    ...[...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap(m => m[1].split(';').map(p => p.split(':')[1].trim())),
  ];
  assert.ok(used.length > 150, `only ${used.length} keys found`);
  for (const k of used) assert.equal(typeof P[k], 'string', `missing key: ${k}`);
  for (const n of [21, 63, 126]) assert.ok(P[`prazos.${n}`] && P[`prazosDe.${n}`]);
});

// ---- fixed text outside the dictionaries ----

// Literals of a JS file: quoted strings and templates (with ${...} replaced by \0). Skips comments and regexes.
function literals(src) {
  const out = [];
  let i = 0, prev = '';
  const template = () => {
    let s = '';
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') { s += src.slice(i, i + 2); i += 2; } else if (c === '`') { i++; break; } else if (c === '$' && src[i + 1] === '{') { i += 2; s += '\0'; code(true); } else { s += c; i++; }
    }
    out.push(s);
  };
  const code = untilClose => {
    let depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (untilClose && c === '}' && depth === 0) { i++; return; }
      if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) i = src.length; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
      if (c === "'" || c === '"') {
        let j = i + 1, s = '';
        while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++]; }
        out.push(s); i = j + 1; prev = 'x'; continue;
      }
      if (c === '`') { i++; template(); prev = 'x'; continue; }
      if (c === '/' && (!prev || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev))) {
        let j = i + 1, inClass = false;
        while (j < src.length && (src[j] !== '/' || inClass)) { if (src[j] === '\\') j++; else if (src[j] === '[') inClass = true; else if (src[j] === ']') inClass = false; j++; }
        i = j + 1; while (/[a-z]/.test(src[i])) i++; prev = 'x'; continue;
      }
      if (c === '{') depth++; else if (c === '}') depth--;
      if (!/\s/.test(c)) prev = c;
      i++;
    }
  };
  code(false);
  return out;
}

const DATA_KEYS = new Set(['1 mês', '3 meses', '6 meses']); // keys of premios.json, never shown on screen
const words = /[A-Za-zÀ-ÿ]{2,}/;
// unmarked text: a phrase (two words), an accent or a capitalized word; identifiers and selectors pass
const looksLikeText = s => /[A-Za-zÀ-ÿ]{2,}\s+[A-Za-zÀ-ÿ]{2,}/.test(s) || /[À-ÿ]/.test(s) || /^[A-ZÀ-Ý][a-zà-ÿ]+\b/.test(s);
const ATTRIBUTES = /\b(aria-label|title|alt|placeholder)="([^"]*)"/g;

test('app.js has no visible text outside the dictionaries', () => {
  const found = [];
  for (const s of literals(app)) {
    if (DATA_KEYS.has(s)) continue;
    if (s.includes('<')) {
      for (const [, attr, v] of s.matchAll(ATTRIBUTES)) if (words.test(v.replace(/\0/g, ''))) found.push(`${attr}="${v}"`);
      const text = s.replace(/<[^>]*>/g, ' ').replace(/\0/g, ' ');
      if (words.test(text)) found.push(text.trim());
    } else if (looksLikeText(s.replace(/\0/g, ' '))) found.push(s);
  }
  assert.deepEqual(found, []);
});

test('index.html has no visible text outside the dictionaries', () => {
  const FIXED = new Set(['Trava', 'PT-BR', 'EN', 'R$', 'LinkedIn', 'Gabriel Couto Ricardo · Balneário Camboriú, SC', 'Português (Brasil)', 'English', 'PETR4']);
  const VOID = new Set(['meta', 'link', 'input', 'br', 'img', 'hr', 'source']);
  const stack = [], found = [];
  const covered = () => stack.some(x => x.covered);
  for (const [tok] of html.matchAll(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>|[^<]+/g)) {
    if (tok.startsWith('<!') || tok.startsWith('<script') || tok.startsWith('<style')) continue;
    if (tok.startsWith('</')) {
      const name = tok.slice(2, -1).trim();
      while (stack.length && stack.pop().name !== name);
    } else if (tok.startsWith('<')) {
      const name = tok.match(/^<([a-z0-9]+)/i)[1].toLowerCase();
      const translated = (tok.match(/data-i18n-attr="([^"]+)"/)?.[1] || '').split(';').map(p => p.split(':')[0].trim());
      if (name !== 'meta') for (const [, attr, v] of tok.matchAll(ATTRIBUTES)) if (words.test(v) && !translated.includes(attr) && !FIXED.has(v)) found.push(`${attr}="${v}"`);
      if (!VOID.has(name) && !tok.endsWith('/>')) stack.push({ name, covered: /data-i18n(-html)?="/.test(tok) });
    } else {
      const s = tok.replace(/\s+/g, ' ').trim();
      if (words.test(s) && !covered() && !FIXED.has(s)) found.push(s);
    }
  }
  assert.deepEqual(found, []);
});

test('?lang= is read before the first paint and leaves the canonical alone', () => {
  const head = html.slice(0, html.indexOf('</head>'));
  const inline = head.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.match(inline, /URLSearchParams\(location\.search\)\.get\("lang"\)/);
  assert.match(inline, /localStorage\.setItem\("lang"/);
  assert.ok(!/canonical/.test(inline));
  assert.ok(head.indexOf('<script>') < head.indexOf('<link rel="stylesheet"'), 'runs before the stylesheet');
  assert.match(head, /<link rel="canonical" href="https:\/\/gabrielricardo1\.github\.io\/trava\/">/);
});
