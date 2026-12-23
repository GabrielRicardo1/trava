// Idioma da página: PT-BR por padrão, EN só por escolha explícita, guardada em localStorage "lang".
// No HTML: data-i18n="chave" (texto), data-i18n-html="chave" (com marcação) e
// data-i18n-attr="atributo:chave; outro:chave" (atributos).
import pt from '../i18n/pt-BR.js';
import en from '../i18n/en.js';

export const DICIONARIOS = { 'pt-BR': pt, en };
const LOCALES = { 'pt-BR': 'pt-BR', en: 'en-US' };
const PADRAO = 'pt-BR';
const CHAVE = 'lang';
const temDoc = typeof document !== 'undefined';
const ouvintes = [];

const valido = v => Object.hasOwn(LOCALES, v);
function lerEscolha() {
  if (!temDoc) return PADRAO;
  try { const v = localStorage.getItem(CHAVE); return valido(v) ? v : PADRAO; } catch { return PADRAO; }
}
let atual = lerEscolha();

export const idioma = () => atual;
export const locale = () => LOCALES[atual];
export const textos = () => DICIONARIOS[atual];

const buscar = (d, chave) => chave.split('.').reduce((n, k) => (n == null ? n : n[k]), d);
// {nome} recebe vars.nome; o que não tiver valor fica como está
export const preencher = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s);

export function t(chave, vars) {
  let s = buscar(DICIONARIOS[atual], chave);
  if (typeof s !== 'string') s = buscar(pt, chave);
  return typeof s === 'string' ? preencher(s, vars) : chave;
}

export function aplicar(raiz = document) {
  raiz.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  raiz.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  raiz.querySelectorAll('[data-i18n-attr]').forEach(el => {
    for (const par of el.dataset.i18nAttr.split(';')) {
      const [attr, chave] = par.split(':').map(s => s.trim());
      if (attr && chave) el.setAttribute(attr, t(chave));
    }
  });
  if (raiz !== document) return;
  document.documentElement.lang = atual;
  document.title = t('meta.titulo');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.descricao'));
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === atual)));
}

export function definir(novo) {
  if (!valido(novo) || novo === atual) return;
  atual = novo;
  if (temDoc) {
    try { localStorage.setItem(CHAVE, novo); } catch { /* modo privado: vale só até recarregar */ }
    aplicar();
  }
  ouvintes.forEach(fn => fn(novo));
}

export const aoMudar = fn => { ouvintes.push(fn); };

if (temDoc) {
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-lang]');
    if (b) definir(b.dataset.lang);
  });
  aplicar();
  document.documentElement.classList.remove('i18n-pendente');
}
