// Os dois idiomas têm as mesmas chaves e nenhum texto visível ficou fora dos dicionários.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pt from '../site/i18n/pt-BR.js';
import en from '../site/i18n/en.js';
import { ESTRUTURAS, CASOS, ACOES, OBJETIVOS } from '../site/js/conteudo.js';
import { definir, t } from '../site/js/i18n.js';

const ler = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const app = ler('../site/js/app.js'), html = ler('../site/index.html');

// { a: { b: 'x' }, c: ['y'] } -> { 'a.b': 'x', 'c.0': 'y' }
const achatar = (o, pre = '', fora = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const c = pre + k;
    if (v && typeof v === 'object') achatar(v, c + '.', fora); else fora[c] = v;
  }
  return fora;
};
const P = achatar(pt), E = achatar(en);
const marcas = s => (s.match(/\{\w+\}/g) || []).sort();
const tags = s => (s.match(/<\/?[a-z]+/g) || []).sort();

test('mesmas chaves nos dois idiomas', () => {
  const so = (a, b) => Object.keys(a).filter(k => !(k in b));
  assert.deepEqual(so(P, E), [], 'faltam em en.js');
  assert.deepEqual(so(E, P), [], 'sobram em en.js');
});

test('nenhum texto vazio e os mesmos marcadores e tags', () => {
  for (const [k, v] of Object.entries(P)) {
    for (const [nome, s] of [['pt-BR', v], ['en', E[k]]]) {
      assert.equal(typeof s, 'string', `${nome} ${k}`);
      assert.ok(s.trim(), `${nome} ${k} vazio`);
    }
    assert.deepEqual(marcas(E[k]), marcas(v), `marcadores de ${k}`);
    assert.deepEqual(tags(E[k]), tags(v), `tags de ${k}`);
  }
});

test('sem travessão nem palavras de propaganda no inglês', () => {
  for (const [k, s] of Object.entries(E)) {
    assert.ok(!/[\u2013\u2014]/.test(s), `travessão em ${k}`);
    assert.ok(!/\b(seamless|robust|leverage|unlock|delve|cutting-edge)\b/i.test(s), `palavra vetada em ${k}`);
  }
  for (const [k, s] of Object.entries(P)) assert.ok(!/[\u2013\u2014]/.test(s), `travessão em ${k}`);
});

test('estruturas e casos têm texto nos dois idiomas', () => {
  assert.deepEqual(Object.keys(pt.estruturas), Object.keys(ESTRUTURAS));
  assert.deepEqual(Object.keys(pt.objetivos), Object.keys(OBJETIVOS));
  assert.deepEqual(Object.keys(pt.acoes), Object.keys(ACOES));
  assert.equal(pt.casos.length, CASOS.length);
  for (const lang of ['en', 'pt-BR']) {
    definir(lang);
    CASOS.forEach((c, i) => {
      assert.equal(pt.casos[i].opcoes.length, c.opcoes.length, `caso ${i + 1}`);
      assert.equal(pt.casos[i].falas.length, c.falas.length, `caso ${i + 1}`);
      for (const s of [c.titulo, c.quem, c.texto, ...c.opcoes.map(o => o.por), ...c.falas.flatMap(f => [f.texto, f.por])]) assert.ok(s?.trim(), `${lang} caso ${i + 1}`);
      for (const o of c.opcoes) assert.ok(ACOES[o.id] || ESTRUTURAS[o.id], o.id);
    });
    for (const s of Object.values(ESTRUTURAS)) assert.ok(!/\{\w+\}/.test(s.abertura({ t: 'PETR4', kCall: '1', kPut: '2', kPiso: '3', venc: '4' })));
  }
  definir('en');
  assert.equal(ESTRUTURAS.collar.abertura({ t: 'PETR4', kCall: 'b', kPut: 'a', venc: 'c' }).slice(0, 9), 'Until c, ');
  assert.equal(t('topo.montar'), 'Build');
  definir('pt-BR');
  assert.equal(t('topo.montar'), 'Montar');
});

test('toda chave usada na página existe', () => {
  const raizes = Object.keys(pt).join('|');
  const usadas = [
    ...[...app.matchAll(new RegExp(`'((?:${raizes})\\.[\\w.]*\\w)'`, 'g'))].map(m => m[1]),
    ...[...html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)].map(m => m[1]),
    ...[...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap(m => m[1].split(';').map(p => p.split(':')[1].trim())),
  ];
  assert.ok(usadas.length > 150, `só ${usadas.length} chaves encontradas`);
  for (const k of usadas) assert.equal(typeof P[k], 'string', `chave inexistente: ${k}`);
  for (const n of [21, 63, 126]) assert.ok(P[`prazos.${n}`] && P[`prazosDe.${n}`]);
});

// ---- texto fixo fora dos dicionários ----

// Literais de um arquivo JS: strings entre aspas e templates (com ${...} trocado por \0). Pula comentários e regex.
function literais(src) {
  const fora = [];
  let i = 0, ant = '';
  const template = () => {
    let s = '';
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') { s += src.slice(i, i + 2); i += 2; } else if (c === '`') { i++; break; } else if (c === '$' && src[i + 1] === '{') { i += 2; s += '\0'; codigo(true); } else { s += c; i++; }
    }
    fora.push(s);
  };
  const codigo = ateFechar => {
    let prof = 0;
    while (i < src.length) {
      const c = src[i];
      if (ateFechar && c === '}' && prof === 0) { i++; return; }
      if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) i = src.length; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
      if (c === "'" || c === '"') {
        let j = i + 1, s = '';
        while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++]; }
        fora.push(s); i = j + 1; ant = 'x'; continue;
      }
      if (c === '`') { i++; template(); ant = 'x'; continue; }
      if (c === '/' && (!ant || /[(,=:[!&|?{};+\-*%<>~^]/.test(ant))) {
        let j = i + 1, classe = false;
        while (j < src.length && (src[j] !== '/' || classe)) { if (src[j] === '\\') j++; else if (src[j] === '[') classe = true; else if (src[j] === ']') classe = false; j++; }
        i = j + 1; while (/[a-z]/.test(src[i])) i++; ant = 'x'; continue;
      }
      if (c === '{') prof++; else if (c === '}') prof--;
      if (!/\s/.test(c)) ant = c;
      i++;
    }
  };
  codigo(false);
  return fora;
}

const DADOS = new Set(['1 mês', '3 meses', '6 meses']); // chaves de premios.json, não aparecem na tela
const palavras = /[A-Za-zÀ-ÿ]{2,}/;
// sem marcação: frase (duas palavras), acento ou palavra com maiúscula; identificadores e seletores passam
const pareceTexto = s => /[A-Za-zÀ-ÿ]{2,}\s+[A-Za-zÀ-ÿ]{2,}/.test(s) || /[À-ÿ]/.test(s) || /^[A-ZÀ-Ý][a-zà-ÿ]+\b/.test(s);
const ATRIBUTOS = /\b(aria-label|title|alt|placeholder)="([^"]*)"/g;

test('app.js não tem texto visível fora dos dicionários', () => {
  const achados = [];
  for (const s of literais(app)) {
    if (DADOS.has(s)) continue;
    if (s.includes('<')) {
      for (const [, attr, v] of s.matchAll(ATRIBUTOS)) if (palavras.test(v.replace(/\0/g, ''))) achados.push(`${attr}="${v}"`);
      const texto = s.replace(/<[^>]*>/g, ' ').replace(/\0/g, ' ');
      if (palavras.test(texto)) achados.push(texto.trim());
    } else if (pareceTexto(s.replace(/\0/g, ' '))) achados.push(s);
  }
  assert.deepEqual(achados, []);
});

test('index.html não tem texto visível fora dos dicionários', () => {
  const FIXOS = new Set(['Trava', 'PT-BR', 'EN', 'R$', 'LinkedIn', 'Gabriel Couto Ricardo · Balneário Camboriú, SC', 'Português (Brasil)', 'English']);
  const VAZIOS = new Set(['meta', 'link', 'input', 'br', 'img', 'hr', 'source']);
  const pilha = [], achados = [];
  const coberto = () => pilha.some(x => x.coberto);
  for (const [tok] of html.matchAll(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>|[^<]+/g)) {
    if (tok.startsWith('<!') || tok.startsWith('<script') || tok.startsWith('<style')) continue;
    if (tok.startsWith('</')) {
      const nome = tok.slice(2, -1).trim();
      while (pilha.length && pilha.pop().nome !== nome);
    } else if (tok.startsWith('<')) {
      const nome = tok.match(/^<([a-z0-9]+)/i)[1].toLowerCase();
      const traduzidos = (tok.match(/data-i18n-attr="([^"]+)"/)?.[1] || '').split(';').map(p => p.split(':')[0].trim());
      if (nome !== 'meta') for (const [, attr, v] of tok.matchAll(ATRIBUTOS)) if (palavras.test(v) && !traduzidos.includes(attr) && !FIXOS.has(v)) achados.push(`${attr}="${v}"`);
      if (!VAZIOS.has(nome) && !tok.endsWith('/>')) pilha.push({ nome, coberto: /data-i18n(-html)?="/.test(tok) });
    } else {
      const s = tok.replace(/\s+/g, ' ').trim();
      if (palavras.test(s) && !coberto() && !FIXOS.has(s)) achados.push(s);
    }
  }
  assert.deepEqual(achados, []);
});
