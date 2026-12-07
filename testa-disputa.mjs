// Casos reais da disputa em outro dia, depois do prazo das propostas (disputaDepoisDoPrazo,
// data-do-edital.mjs). Uso: node testa-disputa.mjs
import { disputaDepoisDoPrazo } from './data-do-edital.mjs';

const CASOS = [
  // [nome, texto, prazo do PNCP, leitura das primeiras folhas, adiado?, esperado]
  ['Nova Padua/RS 25: propostas ate 21/12, disputa 28/12',
    'RECEBIMENTO DAS PROPOSTAS: DE 30/11/2026 – 16h ATÉ 21/12/2026 – 09h ABERTURA DAS PROPOSTAS: 21/12/2026 – 09h INÍCIO DA DISPUTA DE PREÇOS: 28/12/2026 – 09h SISTEMA ELETRÔNICO UTILIZADO',
    '2026-12-21T09:00', { d: '2026-12-21', h: '09:00', t: ['2026-12-21', '2026-12-28'] }, false, ['2026-12-28T09:00', 'disputa']],
  ['Tatui/SP 02: a hora vem antes da data',
    'ABERTURA E JULGAMENTO DAS PROPOSTAS: Início às 17h do dia 08/12/2026. INÍCIO DA SESSÃO DE DISPUTA DE PREÇOS: Início às 10h dia 09/12/2026. REFERÊNCIA DE TEMPO',
    '2026-12-08T17:00', { d: '2026-12-08', h: '17:00', t: ['2026-12-08', '2026-12-09'] }, false, ['2026-12-09T10:00', 'disputa']],
  ['Rio Negro/PR 86: edital retificado, PNCP com a data velha',
    'DATA DA SESSÃO PÚBLICA Dia 14/12/2026 às 08:30h (horário de Brasília) CRITÉRIO DE JULGAMENTO',
    '2026-12-09T08:30', { d: '2026-12-14', h: '08:30', t: ['2026-12-14'] }, false, ['2026-12-14T08:30', 'edital']],
  ['sem a leitura das primeiras folhas, vale o comeco do texto',
    'INÍCIO DA DISPUTA DE PREÇOS: 28 de dezembro de 2026, às 9h', '2026-12-21T09:00', null, false, ['2026-12-28T09:00', 'disputa']],
  // tem de ficar sem marca
  ['Itaqui/RS 082: a disputa de outra licitacao, na pagina do jornal',
    'Sessão dia 14/12/2026, às 08:00, horário de Brasília. Recebimento das propostas até 18/12/2026. Início da disputa: 18/12/2026 às 08h30min.',
    '2026-12-14T07:59', { d: '2026-12-14', h: '08:00', t: ['2026-12-14'] }, false, null],
  ['a disputa no mesmo dia do prazo', 'INÍCIO DA DISPUTA DE PREÇOS: 21/12/2026 às 09:00', '2026-12-21T08:59', { d: '2026-12-21', t: ['2026-12-21'] }, false, null],
  ['a disputa antes do PNCP e o adiamento, que tem a marca dele', 'INÍCIO DA DISPUTA: 10/12/2026 às 09:00', '2026-12-21T09:00', { d: '2026-12-10', t: ['2026-12-10'] }, true, null],
  ['dois dias de disputa diferentes: na duvida, nada', 'início da disputa: 23/12/2026 às 9h ... início da disputa: 28/12/2026 às 9h', '2026-12-21T09:00', null, false, null],
];
let erros = 0;
for (const [nome, texto, prazo, ed, adiado, esperado] of CASOS) {
  const r = disputaDepoisDoPrazo(texto, prazo, ed, adiado), ok = JSON.stringify(r) === JSON.stringify(esperado);
  if (!ok) erros++;
  console.log((ok ? 'ok   ' : 'ERRO ') + nome + (ok ? '' : '\n     esperado ' + JSON.stringify(esperado) + '\n     obtido   ' + JSON.stringify(r)));
}
console.log(`\n${CASOS.length - erros} de ${CASOS.length} corretos`);
process.exitCode = erros ? 1 : 0;
