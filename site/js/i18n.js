// Page language: PT-BR by default, EN only by explicit choice, stored in localStorage "lang".
// ?lang=en or ?lang=pt in the address also picks the language (the inline script in index.html
// stores it before the first paint). In the HTML: data-i18n="key" (text), data-i18n-html="key"
// (with markup) and data-i18n-attr="attribute:key; other:key" (attributes).
import pt from '../i18n/pt-BR.js';
import en from '../i18n/en.js';

export const DICTIONARIES = { 'pt-BR': pt, en };
const LOCALES = { 'pt-BR': 'pt-BR', en: 'en-US' };
const QUERY = { en: 'en', pt: 'pt-BR', 'pt-br': 'pt-BR' };
const DEFAULT = 'pt-BR';
const KEY = 'lang';
const hasDoc = typeof document !== 'undefined';
const listeners = [];

const valid = v => Object.hasOwn(LOCALES, v);
function readChoice() {
  if (!hasDoc) return DEFAULT;
  try {
    const q = QUERY[(new URLSearchParams(location.search).get(KEY) || '').toLowerCase()];
    if (q) return q;
  } catch { /* no URL API: fall through to storage */ }
  try { const v = localStorage.getItem(KEY); return valid(v) ? v : DEFAULT; } catch { return DEFAULT; }
}
let current = readChoice();

export const language = () => current;
export const locale = () => LOCALES[current];
export const texts = () => DICTIONARIES[current];

const lookup = (d, key) => key.split('.').reduce((n, k) => (n == null ? n : n[k]), d);
// {name} takes vars.name; placeholders without a value stay as they are
export const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s);

export function t(key, vars) {
  let s = lookup(DICTIONARIES[current], key);
  if (typeof s !== 'string') s = lookup(pt, key);
  return typeof s === 'string' ? fill(s, vars) : key;
}

export function apply(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-attr]').forEach(el => {
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':').map(s => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  });
  if (root !== document) return;
  document.documentElement.lang = current;
  document.title = t('meta.titulo');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.descricao'));
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === current)));
}

export function setLanguage(next) {
  if (!valid(next) || next === current) return;
  current = next;
  if (hasDoc) {
    try { localStorage.setItem(KEY, next); } catch { /* private mode: lasts until reload */ }
    apply();
  }
  listeners.forEach(fn => fn(next));
}

export const onChange = fn => { listeners.push(fn); };

if (hasDoc) {
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-lang]');
    if (b) setLanguage(b.dataset.lang);
  });
  apply();
  document.documentElement.classList.remove('i18n-pendente');
}
