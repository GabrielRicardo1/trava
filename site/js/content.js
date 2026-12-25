// Shape of each structure and of the suitability cases. Clients and situations are fictitious.
// The text lives in i18n/pt-BR.js and i18n/en.js; this file holds the order, the right answers and each case's data.
// Ids and field names (perfil, objetivo, valor...) match the form ids and dictionary keys.
import { texts, fill } from './i18n.js';

// Each key becomes a getter: the text always comes from the active language
const withText = (target, fields, read) => { for (const f of fields) Object.defineProperty(target, f, { enumerable: true, get: () => read()[f] }); return target; };

const GOAL_SHAPES = {
  proteger: { uses: 'stock', order: ['collar', 'put_protetora', 'fence'] },
  renda: { uses: 'stock', order: ['venda_coberta'] },
  comprar: { uses: 'cash', order: ['put_vendida'] },
  alta: { uses: 'cash', order: ['trava_alta', 'capital_protegido'] },
};
export const GOALS = Object.fromEntries(Object.entries(GOAL_SHAPES).map(([k, o]) => [k, withText({ ...o }, ['nome'], () => ({ nome: texts().objetivos[k] }))]));

const NAMES = ['venda_coberta', 'put_protetora', 'collar', 'fence', 'trava_alta', 'put_vendida', 'capital_protegido'];
export const STRUCTURES = Object.fromEntries(NAMES.map(k => {
  const d = () => texts().estruturas[k];
  const s = withText({}, ['nome', 'outro', 'linha', 'abre', 'risco', 'perguntas', 'objecao'], d);
  s.abertura = a => fill(d().abertura, a);
  return [k, s];
}));

// opcoes: [id, is the best]; falas: is the best
const CASE_SHAPES = [
  { ctx: { t: 'VALE3', valor: 400000, patrimonio: 900000, perfil: 'moderado', objetivo: 'proteger', n: 126 },
    opcoes: [['collar', true], ['fence', false], ['venda_coberta', false], ['put_protetora', false]], falas: [false, true, false] },
  { ctx: { t: 'ITUB4', valor: 200000, patrimonio: 1200000, perfil: 'arrojado', objetivo: 'renda', n: 63 },
    opcoes: [['venda_coberta', true], ['put_protetora', false], ['put_vendida', false], ['capital_protegido', false]], falas: [false, true, false] },
  { ctx: { t: 'BBAS3', valor: 100000, patrimonio: 800000, perfil: 'arrojado', objetivo: 'comprar', n: 63 },
    opcoes: [['put_vendida', true], ['trava_alta', false], ['collar', false], ['capital_protegido', false]], falas: [false, false, true] },
  { ctx: { t: 'PETR4', valor: 30000, patrimonio: 30000, perfil: 'moderado', objetivo: 'alta', n: 63 },
    opcoes: [['trava_alta', false], ['capital_protegido', false], ['nada', true], ['put_vendida', false]], falas: [false, true, false] },
  { ctx: { t: 'PRIO3', valor: 50000, patrimonio: 600000, perfil: 'conservador', objetivo: 'alta', n: 21 },
    opcoes: [['trava_alta', false], ['refazer_perfil', false], ['nada', true], ['capital_protegido', false]], falas: [false, true, false] },
  { ctx: { t: 'PETR4', valor: 80000, patrimonio: 700000, perfil: 'arrojado', objetivo: 'alta', n: 63 },
    opcoes: [['trava_alta', true], ['put_vendida', false], ['venda_coberta', false], ['put_protetora', false]], falas: [false, true, false] },
  { ctx: { t: 'WEGE3', valor: 250000, patrimonio: 1000000, perfil: 'moderado', objetivo: 'proteger', n: 63 },
    opcoes: [['rolar', false], ['nada', true], ['fence', false], ['put_vendida', false]], falas: [false, true, false] },
  { ctx: { t: 'WEGE3', valor: 150000, patrimonio: 1100000, perfil: 'moderado', objetivo: 'proteger', n: 63 },
    opcoes: [['put_protetora', true], ['collar', false], ['fence', false], ['venda_coberta', false]], falas: [true, false, false] },
  { ctx: { t: 'BOVA11', valor: 150000, patrimonio: 750000, perfil: 'moderado', objetivo: 'alta', n: 126 },
    opcoes: [['capital_protegido', true], ['trava_alta', false], ['put_vendida', false], ['collar', false]], falas: [false, false, true] },
  { ctx: { t: 'RENT3', valor: 180000, patrimonio: 1500000, perfil: 'arrojado', objetivo: 'proteger', n: 63, estrutura: 'fence' },
    opcoes: [['ligar', true], ['esperar', false], ['email', false], ['zerar', false]], falas: [false, true, false] },
];

export const CASES = CASE_SHAPES.map((c, i) => {
  const d = () => texts().casos[i];
  return withText({
    ctx: c.ctx,
    opcoes: c.opcoes.map(([id, ok], j) => withText({ id, ok }, ['por'], () => ({ por: d().opcoes[j] }))),
    falas: c.falas.map((ok, j) => withText({ ok }, ['texto', 'por'], () => d().falas[j])),
  }, ['titulo', 'quem', 'texto'], d);
});

const ACTION_IDS = ['nada', 'refazer_perfil', 'rolar', 'ligar', 'esperar', 'email', 'zerar'];
export const ACTIONS = withText({}, ACTION_IDS, () => texts().acoes);
