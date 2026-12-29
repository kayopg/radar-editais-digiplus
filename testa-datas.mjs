// Caso simulado da marca "Data alterada" (datas-alteradas.mjs), sem mexer nos arquivos.
import { marcaDatasAlteradas } from './datas-alteradas.mjs';
import { sessaoDoEdital } from './data-do-edital.mjs';
const lista = fecha => ({ colunas: ['municipio', 'uf', 'orgao', 'edital', 'encerramento', 'path'], editais: [['A', 'RS', 'o', 'e', fecha, 'x/2026/1'], ['B', 'PR', 'o', 'e', '2026-10-30T09:00', 'x/2026/2']] });
const vistas = {};
const casos = [];
let d = lista('2026-10-09T09:00'); marcaDatasAlteradas(d, vistas, '2026-10-08'); casos.push(['primeira vez, sem marca', d.editais[0][6] === '']);
d = lista('2026-10-09T09:00'); marcaDatasAlteradas(d, vistas, '2026-10-09'); casos.push(['mesma data, sem marca', d.editais[0][6] === '']);
d = lista('2026-10-21T09:00'); marcaDatasAlteradas(d, vistas, '2026-10-10'); casos.push(['mudou 09/10 -> 21/10', JSON.stringify(d.editais[0][6]) === '["2026-10-09T09:00","2026-10-10"]']);
d = lista('2026-10-21T09:00'); marcaDatasAlteradas(d, vistas, '2026-10-11'); casos.push(['a marca fica no dia seguinte', JSON.stringify(d.editais[0][6]) === '["2026-10-09T09:00","2026-10-10"]']);
d = lista('2026-10-21T14:00'); marcaDatasAlteradas(d, vistas, '2026-10-12'); casos.push(['so o horario mudou: anterior e 21/10 09:00', JSON.stringify(d.editais[0][6]) === '["2026-10-21T09:00","2026-10-12"]']);
casos.push(['o outro edital nunca mudou', d.editais[1][6] === '']);
d = { ...lista('2026-10-21T14:00'), editais: [lista('2026-10-21T14:00').editais[1]] }; marcaDatasAlteradas(d, vistas, '2026-10-13');
d = lista('2026-11-05T14:00'); marcaDatasAlteradas(d, vistas, '2026-10-20'); casos.push(['saiu da lista e voltou com data nova', JSON.stringify(d.editais[0][6]) === '["2026-10-21T14:00","2026-10-20"]']);
// a data da sessao escrita no edital: casos reais que davam a marca sem o orgao ter mudado nada (29/12/2026)
const sessao = (nome, texto, publicado, esperado) => casos.push([nome, (sessaoDoEdital(texto, publicado) || {}).data === esperado]);
sessao('Osasco/SP 164: "a partir de" e o comeco das propostas', 'Recebimento das Propostas: a partir de 28/12/2026 Abertura da Etapa de Lances: 05/01/2027, das 09h às 15h, por meio do sistema', '2026-12-28T14:33', '2027-01-05');
sessao('Bage/RS 117: o carimbo de impressao do SEI', 'os procedimentos de abertura da sessão pública e da fase de envio de lances. 22/12/2026, 07:13 SEI/UNIPAMPA - 2254373', '2026-12-28T04:03', undefined);
sessao('Botuvera/SC 66: a sessao de verdade continua valendo', 'ABERTURA DA SESSÃO: SESSÃO: 14/12/2026 - 08:30hrs IMPUGNAÇÕES E ESCLARECIMENTOS', '2026-12-15T10:09', '2026-12-14');
let erros = 0;
for (const [n, ok] of casos) { console.log((ok ? 'ok    ' : 'ERRO  ') + n); if (!ok) erros++; }
console.log(`${casos.length - erros} de ${casos.length} corretos`);
process.exit(erros ? 1 : 0);
