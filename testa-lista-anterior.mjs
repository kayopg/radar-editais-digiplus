// O edital da lista anterior que nao veio na busca (da-lista-anterior.mjs). Uso: node testa-lista-anterior.mjs
import { daListaAnterior } from './da-lista-anterior.mjs';
const colunas = ['municipio', 'uf', 'orgao', 'edital', 'encerramento', 'path', 'objeto', 'unidade', 'modalidade', 'publicacao', 'aberturaPropostas', 'esfera', 'situacao'];
const linha = (mun, path, fecha) => [mun, 'PR', 'MUNICIPIO', 'Edital nº 1/2026', fecha, path, 'Aquisição', 'Prefeitura', 'Pregão - Eletrônico', '2026-12-15T14:41', '2026-12-16T08:00', 'Municipal', 'Divulgada no PNCP'];
const dados = { colunas, editais: [
  linha('Veio na busca', '1/2026/1', '2027-01-20T08:00'),
  linha('General Carneiro', '75687681000107/2026/124', '2027-01-20T08:00'),
  linha('Vencido', '1/2026/3', '2026-12-28T08:00'),
  linha('Vencido na lista, adiado no PNCP', '1/2026/4', '2026-12-28T08:00'),
  linha('Suspenso', '1/2026/5', '2027-01-20T08:00'),
  linha('Sem resposta', '1/2026/6', '2027-01-20T08:00'),
  linha('Apagado', '1/2026/7', '2027-01-20T08:00'),
  linha('Sem resposta e vencido', '1/2026/8', '2026-12-28T08:00'),
] };
const pncp = {
  '75687681000107/2026/124': { situacaoCompraId: 1, modalidadeId: 6, dataEncerramentoProposta: '2027-01-20T08:00:00', objetoCompra: 'Registro de Preços' },
  '1/2026/3': { situacaoCompraId: 1, dataEncerramentoProposta: '2026-12-28T08:00:00' },
  '1/2026/4': { situacaoCompraId: 1, dataEncerramentoProposta: '2027-01-11T09:00:00' },
  '1/2026/5': { situacaoCompraId: 4, situacaoCompraNome: 'Suspensa', dataEncerramentoProposta: '2027-01-20T08:00:00' },
  '1/2026/7': 'nao existe',
};
const consultados = [];
const r = await daListaAnterior(dados, new Set(['1/2026/1']), async p => { consultados.push(p); return pncp[p] ?? null; }, new Date('2026-12-29T10:00'));
const nomes = r.voltam.map(o => o.municipio_nome), gc = r.voltam.find(o => o.municipio_nome === 'General Carneiro') || {};
const casos = [
  ['quem veio na busca nao e consultado de novo', !consultados.includes('1/2026/1')],
  ['aberto no PNCP volta', nomes.includes('General Carneiro')],
  ['com a chave e o prazo como os da busca', gc.numero_controle_pncp === '75687681000107-1-000124/2026' && gc.data_fim_vigencia === '2027-01-20T08:00' && gc.modalidade_licitacao_id === 6],
  ['vencido nao volta', !nomes.includes('Vencido')],
  ['adiado volta com o prazo novo', (r.voltam.find(o => /adiado/.test(o.municipio_nome)) || {}).data_fim_vigencia === '2027-01-11T09:00'],
  ['suspenso sai, com o motivo', !nomes.includes('Suspenso') && r.sairam.some(x => /Suspensa/.test(x))],
  ['sem resposta fica, e e avisado', nomes.includes('Sem resposta') && r.semResposta.length === 1],
  ['apagado do PNCP sai', !nomes.includes('Apagado') && r.sairam.length === 2],
  ['sem resposta e vencido nao volta', !nomes.includes('Sem resposta e vencido')],
  ['sem lista anterior, nada', (await daListaAnterior(null, new Set(), async () => null)).voltam.length === 0],
];
let erros = 0;
for (const [n, ok] of casos) { console.log((ok ? 'ok    ' : 'ERRO  ') + n); if (!ok) erros++; }
console.log(`${casos.length - erros} de ${casos.length} corretos`);
process.exit(erros ? 1 : 0);
