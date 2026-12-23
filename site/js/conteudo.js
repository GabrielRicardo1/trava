// Estrutura de cada operação e dos casos de adequação. Clientes e situações são fictícios.
// Os textos ficam em i18n/pt-BR.js e i18n/en.js; aqui ficam a ordem, as respostas certas e os dados de cada caso.
import { textos, preencher } from './i18n.js';

// Cada chave vira um getter: o texto sai sempre do idioma ativo
const comTexto = (alvo, campos, ler) => { for (const c of campos) Object.defineProperty(alvo, c, { enumerable: true, get: () => ler()[c] }); return alvo; };

const OBJ = {
  proteger: { usa: 'acao', ordem: ['collar', 'put_protetora', 'fence'] },
  renda: { usa: 'acao', ordem: ['venda_coberta'] },
  comprar: { usa: 'caixa', ordem: ['put_vendida'] },
  alta: { usa: 'caixa', ordem: ['trava_alta', 'capital_protegido'] },
};
export const OBJETIVOS = Object.fromEntries(Object.entries(OBJ).map(([k, o]) => [k, comTexto({ ...o }, ['nome'], () => ({ nome: textos().objetivos[k] }))]));

const NOMES = ['venda_coberta', 'put_protetora', 'collar', 'fence', 'trava_alta', 'put_vendida', 'capital_protegido'];
export const ESTRUTURAS = Object.fromEntries(NOMES.map(k => {
  const d = () => textos().estruturas[k];
  const s = comTexto({}, ['nome', 'outro', 'linha', 'abre', 'risco', 'perguntas', 'objecao'], d);
  s.abertura = a => preencher(d().abertura, a);
  return [k, s];
}));

// opcoes: [id, é a melhor]; falas: é a melhor
const ESTRUTURA_CASOS = [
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

export const CASOS = ESTRUTURA_CASOS.map((c, i) => {
  const d = () => textos().casos[i];
  return comTexto({
    ctx: c.ctx,
    opcoes: c.opcoes.map(([id, ok], j) => comTexto({ id, ok }, ['por'], () => ({ por: d().opcoes[j] }))),
    falas: c.falas.map((ok, j) => comTexto({ ok }, ['texto', 'por'], () => d().falas[j])),
  }, ['titulo', 'quem', 'texto'], d);
});

const IDS_ACOES = ['nada', 'refazer_perfil', 'rolar', 'ligar', 'esperar', 'email', 'zerar'];
export const ACOES = comTexto({}, IDS_ACOES, () => textos().acoes);
