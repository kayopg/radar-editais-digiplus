// Tira do radar o item que o TERMO DE REFERENCIA mostra ser de outro mercado,
// mesmo quando o catalogo do PNCP o descreve como produto da casa.
//
// Os vetos do varredura.mjs leem so a descricao do PNCP, e ela e generica: o
// item 2 de Bela Vista do Paraiso/PR e "Balanca Eletronica capacidade pesagem:
// 200, ... tipo: plataforma com coluna" no catalogo e "Balanca eletronica
// digital adulta com regua antropometrica" no edital. A balanca de pesar gente
// ja era veto por decisao do usuario (01/09/2026) — so nao dava para ve-la antes
// do descritivo. Na revisao item a item de 16/09/2026 foram assim: balancas
// antropometricas (Bela Vista do Paraiso/PR, Vicosa/MG) e semi-analitica (UFSM),
// refrigerador de termolabeis de laboratorio (UFSC), purificador de osmose
// reversa laboratorial (UFSC), banho-maria de laboratorio e exaustor de fumaca
// de solda (UFSM).
//
// Roda depois do descritivo-por-item.mjs. Recalcula quantidade e valor do
// edital pela mesma conta do varredura.mjs e tira o edital que fica sem item
// ou abaixo do piso.
//
// Uso: node veta-pelo-descritivo.mjs [--mostra]   (--mostra so lista, nao grava)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criaVetoItem, criaPosicaoDoTermo, OBJ_CONDICIONAL, OBJ_INSTALADOS, instalavel, amassadeiraRapida, chaleiraDeFogao, lavaLoucas, criaCotaNaUf, MO_NA_FRENTE, batedeiraPlanetariaIndustrial, ehIndustrial, ehProdutoMedico, documentoSanitario, semRoupaDePiso } from './veto-item.mjs';
import { limpaTextoPncp } from './texto-pncp.mjs';
import { marcaCotas } from './cota.mjs';
import { leVistas } from './datas-alteradas.mjs';
import { disputaDepoisDoPrazo } from './data-do-edital.mjs';
import { vendaPorLote, declaraPorItem, totaisPorLote, lotesPelosTotais, lotesPelaTabelaDeGrupo, lotesPeloRotulo, lotesPelaColunaDoLote, lotesPelaLinhaComLote, lotesPorFaixa, lotesPorSecao,
  umProdutoPorLote, loteEOItem, lotesLoteUnico, lotesPelaTabelaLoteItem, lotesPeloTextoDoItem, lotesPorFaixaDeItens, lotesPorSecaoComItem, lotesPelaLinhaLoteNome, lotesUmItemPorLote, lotesPelaTabelaLoteItemNome,
  lotesPeloCabecalhoDoGrupo, linhasDaTabelaLoteItem, linhasDoQuadroPorLote } from './lotes.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const arqDados = path.join(DIR, 'docs', 'dados.json');
const dados = JSON.parse(fs.readFileSync(arqDados, 'utf8'));
const desc = JSON.parse(fs.readFileSync(path.join(DIR, 'docs', 'descritivos.json'), 'utf8'));
const C = dados.colunas.reduce((o, n, i) => (o[n] = i, o), {});
// As colunas do topico das batedeiras (24 a 26, publicar.mjs), tambem no arquivo
// publicado antes delas; poeColuna completa a linha ate a coluna.
let colunasNovas = 0;
for (const nome of ['topico', 'batedeiras', 'loteOutros']) if (!(nome in C)) { C[nome] = dados.colunas.length; dados.colunas.push(nome); colunasNovas++; }
const poeColuna = (e, k, v) => { while (e.length < k) e.push(''); e[k] = v; };

// As listas por categoria e o piso do edital vem do proprio varredura.mjs, lidos
// do arquivo: duas copias divergiriam (mesmo recurso do audita-itens.mjs).
const fonte = fs.readFileSync(path.join(DIR, 'varredura.mjs'), 'utf8');
const lista = nome => {
  const i = fonte.indexOf('const ' + nome + ' = [');
  return eval(fonte.slice(fonte.indexOf('[', i), fonte.indexOf('];', i) + 1));
};
const PISO_EDITAL = Number((fonte.match(/const PISO_EDITAL = (\d+)/) || [])[1]) || 4000;
// e o do topico das batedeiras (30/11/2026: "para esse topico, coloque o piso de R$6000,00 por edital")
const PISO_EDITAL_BATEDEIRA = Number((fonte.match(/const PISO_EDITAL_BATEDEIRA = (\d+)/) || [])[1]) || 6000;

// Por categoria, como no varredura.mjs: "paciente" solto derrubaria item de
// outra categoria. A lista geral do varredura (VETO_ITEM) NAO entra aqui: foi
// feita para a descricao curta do catalogo, e no texto do edital "prateleira",
// "compressor" e "condensador" sao parte da geladeira e do ar-condicionado.
const VETO = {
  // e o freezer de ultrabaixa temperatura, "-50 a -86 °C" (Paranavai/PR,
  // item 24, que o catalogo chama de "Refrigerador Alimentos", 22/09/2026)
  // (e escrito com espaco, "temperatura operação: - 50 a - 86", Belo Horizonte/MG,
  // contratacao direta 439, item 7, 20/10/2026)
  RF: ['imunobiolog', 'termolab', 'hemocompon', 'vacina', '-86', '-80 °c', 'a - 86', 'a - 80', '- 86 °c', '- 80 °c', 'ultrabaix', 'ultra baix',
    // e o banco de gelo de processo (Blumenau/SC, edital 458, item 14, 15/10/2026)
    'banco de gelo', 'pasteuriz',
    // e o de laboratorio, que o PNCP chama so de "FREEZER": "FREEZER LABORATORIAL, COM
    // CAPACIDADE MINIMA DE 270 LITROS ... PRE-CALIBRADO EM -30 GRAUS C", da sala de vacinas
    // (Mato Castelhano/RS, edital 8, item 14, 08/12/2026)
    'freezer laborator', 'refrigerador laborator', 'geladeira laborator', 'freezer cientific', 'refrigerador cientific', 'geladeira cientific'],
  // e o banho-maria de controle digital com precisao de decimo de grau, que e de
  // laboratorio (IF Sudeste MG, Juiz de Fora, item 57, 22/09/2026)
  // (e o de calibracao, "Banho maria digital, 2 a 4 litros com calibracao ... variacao
  // maxima aceitavel de 0,5°C", DMAE de Porto Alegre/RS, 06/10/2026)
  // (e o "Banho maria Beads, 5L" de laboratorio, de microesferas no lugar da
  // agua, R$ 18 mil: UEM, Maringa/PR, edital 236, item 1, 20/10/2026)
  CC: ['banho maria de laboratorio', 'banho-maria de laboratorio', 'aplicacoes laboratoriais', 'uso laboratorial', 'pid fuzzy', 'precisao de controle', 'calibracao', 'variacao maxima aceitavel', 'beads',
    // (e o atributo do PNCP, "Banho-maria, USO: Laboratorial", UEM, Maringa/PR, edital 1583, item 15, 27/10/2026)
    'uso: laboratorial',
    // (e o da Unioeste, "estabilidade em agitação de ± 2°C ... resistente a produtos
    // químicos corrosivos", Toledo/PR, edital 20, item 2, e o de "tubos de ensaio" de
    // Varginha/MG, PE 112, 28/10/2026)
    'estabilidade em agitacao', 'produtos quimicos corrosivos', 'tubos de ensaio', 'tubo de ensaio',
    // (e o modulo de apoio de pratos do buffet, sem aquecimento, que o catalogo chama de "Buffet ... pratos
    // frios": "APOIO DE PRATOS E TALHERES 85CM NEW BUFFET INOX", IFSC, Florianópolis/SC, edital 203, item 1,
    // 09/11/2026)
    'apoio de pratos'],
  // (e o purificador de osmose reversa de laboratorio: "água com elevado grau de
  // pureza ... atendendo as exigências laboratoriais ... substituição do uso de
  // destiladores", FMRP-USP, Ribeirao Preto/SP, edital 186, item 5, 21/10/2026)
  // (e o de osmose reversa com eletrodeionizacao ou destilacao, de laboratorio e odontologia: Sarandi/PR,
  // edital 90003, item 3, R$ 27 mil, 09/11/2026)
  BB: ['laboratorial', 'laboratoriais', 'destiladores', 'elevado grau de pureza', 'eletrodeionizacao', 'destilacao'],
  CX: ['soldagem', 'fumaca de bancada'],
  // a balanca de pesar gente, de bebe e de laboratorio, a mesma lista do
  // varredura.mjs (a categoria voltou em 14/10/2026)
  BL: lista('VETO_BL_MEDICA'),
  // a mesa inox de hospital, clinica e laboratorio (a categoria entrou em 15/10/2026)
  // e a de tampo de MDF, madeira, granito (so aqui, no texto do edital)
  MI: [...lista('VETO_MI'), ...lista('VETO_MI_TAMPO')],
  // lavanderia hospitalar (Sonora/MS, 21/09/2026)
  LV: ['hospitalar', 'barreira sanitaria',
    // e a lavadora/secadora de PISO, que o VETO_ITEM ja tira pelo nome do PNCP
    // mas que o PNCP pode chamar de "Lavadora Alta Pressao": os itens 12 e 62 de
    // Paranavai/PR (edital 16) sao "Lavadora/secadora de piso (compacta) ...
    // Acionamento a bateria ... similar a marca Karcher" no edital (14/10/2026)
    'secadora de piso', 'lavadora de piso', 'lavadora de pisos', 'lavadora/secadora de piso', 'automatica de piso',
    // e a lavadora extratora industrial, que o PNCP pode chamar so de "lavadora de
    // roupas" (usuario, 11/11/2026; Tunapolis/SC, edital 46, item 1)
    'lavadora extratora', 'lavadoura extratora', 'lavadora-extratora', 'lavadora/extratora', 'lavadora e extratora', 'maquina extratora', 'extratora de roupa', 'extratora industrial'],
  // o aquecedor halogeno saiu do radar (usuario, 30/09/2026); a mesma lista do
  // varredura.mjs (VETO_OT_HALOGENO), so na categoria dele
  OT: ['halogen', 'alogen', ...lista('VETO_OT_ANIMAIS'), ...lista('VETO_OT_FOLHAS'), ...lista('VETO_OT_AGUA')],
  // Em qualquer categoria: o item 16 da EBSERH Santa Maria/RS e "Ventilador
  // tipo: parede, potencia motor: 500" no catalogo e "Longarina de espera com
  // 03 (tres) lugares de assento" no anexo de descricao detalhada (18/09/2026).
  // E o absorvedor de umidade de silica ou de saco, que o catalogo chama de
  // "Desumidificador ... ambiente com 300 m²" (Cascavel/PR, itens 48 e 76,
  // 22/09/2026).
  // (e o aparelho ALUGADO por diaria: "Bebedouro, tipo geladeira, para galao ...
  // unidade/diaria", Porto Alegre/RS, edital 340, locacao de estrutura de evento)
  // (e o kit de limpeza de piscina, com "aspirador" de piscina, que o catalogo chama de
  // "Aspirador De Pó E Água": Unifal, Alfenas/MG, PE 137, item 70, 04/11/2026)
  TODAS: ['longarina de espera', 'absorvedor de umidade', 'gel de silica', 'saco de absorcao', 'caixa de desumidificacao', 'unidade/diaria',
    'manutencao para piscina', 'limpeza de piscina', 'aspirador de piscina', 'aspirador para piscina',
    // (e a diatermia de fisioterapia, Igarapava/SP, edital 058, 11/12/2026)
    'diatermia',
    // (e o marmiteiro pelo texto do edital: "Marmiteiro elétrico coletivo para no mínimo 50 marmitas",
    // Ribeirão Preto/SP, 28/12/2026 — usuario: "marmiteiro nao cotamos")
    'marmiteiro', 'marmiteira', 'aquecedor de marmita', 'aquecedor para marmita',
    // (e o banho-maria de banco de leite, EsPCEx, Campinas/SP, edital 105, item 39, 29/12/2026)
    'leite humano',
    // (e o bebedouro da gaiola de laboratorio, UFSM, Santa Maria/RS, edital 495, 29/12/2026)
    'camundongo', 'mini-isolador', 'mini isolador'],
};
// O descritivo que ABRE com produto que a Digiplus nao cota (regra 3c do
// README; exaustor, coifa e depurador sairam em 23/09/2026, e a coifa voltou em
// 14/10/2026 — exaustor e depurador seguem fora): o item 7 de Foz do
// Iguacu/PR e "Ventilador Axial tipo: helice, tipo corpo: semiduto" no catalogo
// e "Exaustor de ar - tipo: exaustor de ar; ... adequado para instalacao em
// parede" no edital (29/09/2026). So na abertura: "ventilador com funcao
// exaustor" continua ventilador. E o "VENTILADOR/ EXAUSTOR INDUSTRIAL MODELO
// 400MM ... ROTACAO 1750RPM", com os dois nomes do mesmo aparelho na abertura
// (Assis Chateaubriand/PR, item 291, 07/10/2026), e exaustor.
// E o pass-through, aquecido ou refrigerado (usuario, 14/10/2026: "pass-through
// nao cotamos"): o item 68 de Bento Goncalves/RS (edital 442) e "Forno
// Industrial tipo: resistivo" no catalogo e "PASS-THROUGH AQUECIDO EM ACO INOX -
// CAPACIDADE PARA 24 GNS 1/1" no edital.
// E o desumidificador (usuario, 15/10/2026: "desumidificador de ar tambem nao cotamos").
const ABRE_FORA_DO_RADAR = /^[^a-z]*(?:ventilador\s*\/\s*|ventilador\s+(?=exaustor\s+industrial))?(exaustor|depurador|pass[\s-]?(?:through|thru)|desumidificador(?:es)?|chapa\s+(?:bifeteira|para\s+grelhar|de\s+grelhar|lisa|a\s+gas|industrial|de\s+coccao|assadeira)|chapeira|char\s?broiler)\b/;
// O ar-condicionado que exige Wi-Fi (usuario, 22/10/2026: "neste edital, pede WI-FI
// em alguns ar condicionados" — e escolheu tirar do radar): "SMART COM CONEXÃO
// WI-FI" (UTFPR, Cornelio Procopio/PR, edital 198), "controle via wi-fi" (Relvado/RS),
// "conexão wifi, função SmartThings" (Davinopolis/GO). O "Wi-Fi opcional", "com ou
// sem Wi-Fi" e o "não é obrigatório" ficam. Em edital por lote, o aparelho fica em
// cinza no lote.
// (De 26/11/2026 a 03/12/2026 o Wi-Fi valeu para todos: "agora cotamos ar condicionado com
// conectividade wi-fi". Desde 04/12/2026 so nestas capacidades — usuario: "ar condicionado com
// wi-fi, cotamos apenas de 18000btu, 24000btu, 30000btu e 36000btu. Fora isso, continua na mesma
// regra de antes": o de 9.000, 12.000, 48.000, 60.000 BTUs que exige Wi-Fi sai, como saia ate
// 26/11; o que nao exige Wi-Fi fica como sempre. Sem a capacidade no texto, o item fica.)
const AR_CONDICIONADO = /ar[- ]?condicionad|arcondicionad|condicionador(?:es)? de ar|\bsplit\b|piso[ /-]?teto|cassete|hi[- ]?wall/;
const WIFI = /wi\s?-?\s?fi\b|\bwifi\b/;
// (e o "Wi-Fi Integrado Não" da ficha do produto, Blumenau/SC, edital 495)
const WIFI_OPCIONAL = /(?:opcional|opcionalmente|desejavel|preferencialmente|nao (?:e |sera |sendo )?(?:obrigatori|necessari|exigid)|dispensad|com ou sem)[^.;]{0,40}(?:wi\s?-?\s?fi\b|\bwifi\b)|(?:wi\s?-?\s?fi\b|\bwifi\b)[^.;]{0,40}(?:opcional|desejavel|nao (?:e |sera )?obrigatori|se houver|quando disponivel|em modelos selecionados|em alguns modelos)|(?:wi\s?-?\s?fi\b|\bwifi\b)(?:\s+integrado)?\s*:?\s*nao\b/;
const pedeWifi = t => WIFI.test(t) && !WIFI_OPCIONAL.test(t);
const BTUS_COM_WIFI = new Set([18000, 24000, 30000, 36000]);
// A capacidade do aparelho: "18.000 BTU/h", "18000BTUS", "18 mil BTUs", "18K BTU",
// "Quantidade de BTUs 48000". Vale a do descritivo quando ele so traz uma; com
// mais de uma ("mesmas caracteristicas do item 01, com 18.000 BTU/h"), a do rotulo
// do PNCP; o rotulo do catalogo pode trazer outra (Blumenau/SC, edital 495: 60.000
// no catalogo e 48000 no termo).
const btusDe = t => {
  const out = [];
  const num = s => /mil|k/.test(s) ? parseInt(s, 10) * 1000 : +s.replace(/[.,]/g, '');
  for (const m of String(t).matchAll(/(?:^|[^\d.,])(\d{1,3}(?:[.,]\d{3})+|\d{4,6}|\d{1,3}\s*(?:mil|k))\s*(?:btu|btus|btu's)\b|\bbtu'?s?(?:\/h)?\s*(?:de\s*)?:?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,6})(?![\d.,]*\d)/g)) {
    const v = num(m[1] || m[2]);
    if (v >= 5000 && v <= 200000) out.push(v);
  }
  return out;
};
const capacidadeBtu = (rotulo, d) => {
  const doTexto = [...new Set(btusDe(d))];
  if (doTexto.length === 1) return doTexto[0];
  const doRotulo = btusDe(rotulo);
  return doRotulo.length ? doRotulo[0] : (doTexto[0] ?? null);
};
const wifiForaDaFaixa = (rotulo, d) => {
  if (!pedeWifi(d + ' ' + rotulo)) return false;
  const btu = capacidadeBtu(rotulo, d);
  return btu !== null && !BTUS_COM_WIFI.has(btu);
};
// O ar-condicionado que exige a condensadora de caixa, com descarga HORIZONTAL (frontal) ou
// quadrada (usuario, 26/11/2026: "nao cotamos mais ar condicionado com a caixa condensadora
// quadrada/horizontal"): "unidade condensadora: descarga horizontal (frontal). vedada condensadora
// tipo 'barril'" (Tupã/SP, edital 132), "unidade condensadora com descarga horizontal" (TRE-SC,
// Florianópolis/SC, 125), "unidade externa com descarga horizontal" (Santiago/RS), "tipo do
// condensador: horizontal" (Cachoeira do Sul/RS, 161). Fica o que aceita as duas ("condensadora
// remota com descarga horizontal ou vertical", JFSC, Florianópolis/SC, 41) — por isso a frase da
// condensadora e lida sozinha: o "direcionadores de ar: horizontal/vertical" da evaporadora e outra
// coisa — e o "horizontal" da oscilacao do ventilador nao entra (so ar-condicionado).
const FRASE_DA_CONDENSADORA = /(?:condensador[a]?s?|unidades? externas?|equipamento externo)[^.;•✔]{0,90}/g;
const pedeCondensadoraHorizontal = t => {
  if (/(?:vedad[ao]s?|nao (?:sera |serao )?aceit[ao]s?|proibid[ao]s?)[^.;]{0,40}barril/.test(t)) return true;
  for (const m of t.matchAll(FRASE_DA_CONDENSADORA))
    if (/\bhorizonta(?:l|is)\b|quadrad[ao]s?\b/.test(m[0]) && !/vertical|barril/.test(m[0])) return true;
  return false;
};
// O texto do edital decide; o do PNCP so vale quando o edital nao diz a direcao da descarga. Em Santiago/RS
// (edital 161) a retificacao passou de "descarga horizontal" para "descarga horizontal ou vertical" e o PNCP
// ficou com o texto antigo (29/12/2026).
const dizADescarga = t => [...t.matchAll(FRASE_DA_CONDENSADORA)].some(m => /\bhorizonta(?:l|is)\b|quadrad[ao]s?\b|vertica(?:l|is)\b|barril/.test(m[0]));
const condensadoraFora = (d, rotulo) => pedeCondensadoraHorizontal(d) || (!dizADescarga(d) && pedeCondensadoraHorizontal(rotulo));
// (a "CHAPA BIFETEIRA A GÁS LISA" que o catalogo chama de "Fogão Industrial ...
// chapa bifeteira": Cornelio Procopio/PR, edital 198, item 73, 21/10/2026)

// E as listas do catalogo, sobre a descricao do PNCP, do mesmo jeito que o
// varredura.mjs as aplica: termo novo entra no dados.json ja publicado sem
// esperar a proxima varredura.
const VETO_OBJ_SEMPRE = JSON.parse((fonte.match(/const VETO_OBJ_SEMPRE = new Set\((\[[^\]]*\])\)/) || [, '[]'])[1]);
const VETO_ITEM = lista('VETO_ITEM'), VETO_RF_CIENT = lista('VETO_RF_CIENT');
const RE_VAN = /(^|[^a-z])vans?([^a-z]|$)/;       // o mesmo do varredura.mjs
const VETO_FORA_DE = { projetor: 'LD', 'em mdf': 'CL', 'de mdf': 'CL', veicul: 'LV', fisioterapia: 'MO' };  // idem
// A tabela de categorias e o limite de posicao do termo, tambem do varredura.mjs:
// a categoria e a do termo que aparece primeiro, e termo muito para o fim da
// descricao nao e o produto (ver TERMO_LONGE la).
const blocoCat = fonte.slice(fonte.indexOf('const CAT = ['), fonte.indexOf('\n];', fonte.indexOf('const CAT = [')) + 3);
const CAT = eval(blocoCat.replace('const CAT = ', ''));
// As categorias suspensas (varredura.mjs, CATEGORIAS_SUSPENSAS): o item sai e o valor
// dele conta para o piso do edital (as balancas, 30/10/2026)
const SUSPENSAS = lista('CATEGORIAS_SUSPENSAS');
// O edital que o TEXTO diz "por lote" e que se disputa por ITEM, como o PNCP cadastra (cada item com o
// seu "Menor preco", sem grupo): o sistema da prefeitura agrupa a tabela em "Lote 001 - ELETRODOMESTICOS",
// "Lote 002 - BEBEDOUROS"... e escreve "MENOR PREÇO por LOTE", mas a BLL disputa item a item (Nova
// Laranjeiras/PR, PE 46/2026; usuario, 19/11/2026: "o edital nao e em Lote", e o card e o resumo mostravam
// 118 itens que nao cotamos). Aqui o card fica so com os itens do radar.
const POR_ITEM = new Set(['95587648000112/2026/86']);
// E O LOTE ANOTADO A MAO ("lotes" no descritivos-manuais.json, lote -> faixa de itens do PNCP,
// "67-90"), quando a composicao dos grupos so esta num arquivo que o recorte nao le: o IFSP (Sao
// Paulo/SP, pregao 165) julga os itens 1 a 66 por item e os itens 67 a 212 em 12 grupos de menor preco
// global, e a tabela "Item Descricao Grupo" esta so no Apendice I do termo, de 97 paginas (09/12/2026).
// O item fora das faixas e avulso: nao puxa ninguem para o card. Vale no lugar dos detectores.
let MANUAIS = {};
try { MANUAIS = JSON.parse(fs.readFileSync(path.join(DIR, 'descritivos-manuais.json'), 'utf8')); } catch { /* sem lista */ }
function lotesAMao(caminho) {
  const l = (MANUAIS[caminho] || {}).lotes;
  if (!l) return null;
  const mapa = new Map();
  for (const [lote, faixas] of Object.entries(l))
    for (const f of String(faixas).split(',')) {
      const [a, b] = f.trim().split('-').map(Number);
      for (let n = a; n <= (b || a); n++) mapa.set(n, +lote);
    }
  return mapa.size ? mapa : null;
}
// o objeto de edital veterinario, em que a balanca e de animal (varredura.mjs, OBJ_VETERINARIO)
const OBJ_VETERINARIO = eval(fonte.match(/const OBJ_VETERINARIO = (\/.*\/[a-z]*);/)[1]);
// e a faixa de preco que fora de RS e SC so entra com volume (varredura.mjs, FAIXA_SO_COM_VOLUME)
const FAIXA = lista('FAIXA_SO_COM_VOLUME'), UFS_SEM_FAIXA = lista('UFS_SEM_FAIXA');
const TERMO_LONGE = Number((fonte.match(/const TERMO_LONGE = (\d+)/) || [])[1]) || 400;
// o termo citado como uso de outro produto nao conta (ver veto-item.mjs)
const termoMaisCedo = criaPosicaoDoTermo(CAT);
const cotaNaUf = criaCotaNaUf(termoMaisCedo);
// o veto por item com a mesma regra do varredura.mjs: termo de peca so conta
// quando vem antes do produto (ver veto-item.mjs)
const vetoItem = criaVetoItem({ VETO_ITEM, VETO_SO_NA_FRENTE: lista('VETO_SO_NA_FRENTE'), VETO_FORA_DE, RE_VAN, posicaoDoTermo: termoMaisCedo });
const vetoDoCatalogo = (d, cat) => ((termoMaisCedo(d) || { i: 0 }).i > TERMO_LONGE && 'termo da categoria so no fim da descricao')
  || vetoItem(d, cat)
  || (cat === 'RF' && VETO_RF_CIENT.find(v => d.includes(v)));

// Aparelho que o edital manda entregar instalado sai, menos no RS e em SC, onde a
// Digiplus instala (decisao do usuario, 17/09/2026; o lado do catalogo esta no
// 5.1b do varredura.mjs). So frase que OBRIGA: "acessorios necessarios para
// instalacao", "facil instalacao", "instalacao em parede", "kit de instalacao" e
// "sem instalacao" descrevem o produto e ficam. Casos de 17/09: Palmeiras de
// Goias/GO ("deverao ser entregues instalados e em perfeito funcionamento"),
// Mariopolis/PR ("devidamente instalado, no local de entrega") e Santa Rita do
// Passa Quatro/SP (BEC: "treinamento, instalacao e assistencia tecnica").
const UF_INSTALA = new Set(['RS', 'SC']);
// o item de SERVICO de instalacao do aparelho, entre os itens do edital:
// "INSTALACAO DE AR 60.000 BTUS", "46895 - INSTALACAO DE CONDICIONADOR DE AR
// CASSETE", "Ar condicionado - instalação/montagem/desmontagem/remoção"
// (e o servico de engenharia do catalogo, "Serviço Engenharia Serviço de Retrofit e
// ...", no lote unico da manutencao das estacoes da Telebras, Brasilia/DF, edital
// 42/2026, com o split piso-teto e o dutado no meio, 21/10/2026)
const ITEM_DE_INSTALACAO = /^(?:\d{3,7}\s*-\s*)?(?:servicos? de |mao de obra (?:para |de )?)?(?:instalac|montagem)|ar[ -]?condicionado\s*-\s*instalac|instalacao\/montagem|^servicos? (?:de )?engenharia/;
// As UFs atendidas, do varredura.mjs: o edital de UF que saiu (MT, em 05/10/2026)
// sai tambem da lista ja publicada, sem esperar a proxima varredura.
const UFS_ATENDIDAS = new Set(JSON.parse((fonte.match(/const UFS = (\[[^\]]*\])/) || [, '[]'])[1]));
// e os estados do topico das batedeiras planetarias industriais (30/11/2026): o
// edital deles fica quando e desse topico, e dele so fica a batedeira
const UFS_BATEDEIRA = new Set(JSON.parse((fonte.match(/const UFS_BATEDEIRA = (\[[^\]]*\])/) || [, '[]'])[1]));
const doTopicoBatedeira = e => e[C.topico] === 'batedeira' && UFS_BATEDEIRA.has(e[C.uf]);
// E o orgao vetado (militar e policia), tambem do varredura.mjs: as unidades de
// policia e bombeiros da Secretaria da Seguranca Publica de SP entraram em
// 06/10/2026 com nomes abreviados que o veto ainda nao pegava
const VETO_ORGAO = lista('VETO_ORGAO');
const EXIGE_INSTALACAO = [
  /entregues? (devidamente )?instalad[oa]s?/,
  // "DEVERÁ SER FORNECIDA COM TODOS OS MATERIAIS NECESSÁRIOS PARA SUA
  // INSTALAÇÃO E INSTALADA (DUTOS, FIXADORES...)" (Assis Chateaubriand/PR,
  // edital 30, itens 233 e 234, coifas, 14/10/2026)
  /(?:fornecid|entregu|entregad)[oae]s?\b[^.;]{0,120}?\be instalad[oa]s?\b/,
  /devidamente instalad[oa]s?/,
  /instalad[oa]s? e em (perfeito )?funcionamento/,
  /fornecimento e instalacao/,
  // "APARELHO AR CONDICIONADO 9.000 BTUS – Tipo SPLIT HI WALL Aquisição e
  // Instalação" (Goiania/GO, edital 115, item 2, 13/10/2026)
  /aquisicao e instalacao/,
  // (e "Motor e instalação inclusos" das coifas de Balsa Nova/PR, dispensa 22,
  // 28/10/2026; nao o "kit de instalacao incluso", que e acessorio do aparelho)
  // (e com virgula: "Voltagem 220 Volts, com instalação, incluso material aproximadamente 10 metros de
  // tubulação", Prudentópolis/PR, edital 157, item 1, 09/11/2026)
  // (nem o "controle remoto e acessorios necessarios a instalacao inclusos": inclusos sao os acessorios —
  // Mococa/SP, dispensa 12, item 3, 29/12/2026)
  /(?<!(?:kit|acessorios?|materia(?:l|is)|suportes?|pecas?|itens|componentes|ferragens)(?: (?:necessari[oa]s?|indispensave(?:l|is)|originais|exigid[oa]s))?(?: (?:de|para|a|p\/)(?: a| sua)?)? )instalacao,? (?:inclus[ao]s?|incluid[ao]s?|inclusive)/,
  // "A entrega e instalação devem ser realizadas no local indicado no empenho, incluindo todo o material
  // necessário" (Prudentópolis/PR, edital 157, itens 2 a 4, 09/11/2026)
  /entrega e (?:a )?instalacao (?:devem|deverao|deve|devera) ser (?:realizad|efetuad|feit)/,
  // "...filtro de ar removível e lavável, com instalação e funcionamento conforme
  // especificações do fabricante" (Urania/SP, edital 27, item 11; usuario, 29/10/2026:
  // "urania/sp pede instalação entao pode tirar")
  /com (?:a )?instalacao e (?:o )?funcionamento/,
  // (nao o "nao incluindo montagem, instalacao fisica" de Caraguatatuba/SP,
  // edital 32, item 1, 20/10/2026)
  /(?<!nao )(incluindo|inclusa|incluida|inclusive) (a )?instalacao/,
  // "Inclui instalacao padrao completa por profissional habilitado" (Goioxim/PR, 29/09/2026)
  /(?<!nao )inclui (a )?instalacao/,
  // "INCLUSO: INSTALACAO DO EQUIPAMENTO INCLUINDO CORTE DA PAREDE" e "A
  // INSTALACAO DO APARELHO NO LOCAL INDICADO PELO REQUISITANTE DEVE ESTAR
  // INCLUIDA NO PRECO" (Assis Chateaubriand/PR, 30/09/2026)
  /inclus[oa]s?:? (a )?instalacao/,
  /instalacao[^.;]{0,80}deve(ra)? estar inclu(sa|ida) no preco/,
  /instalacao e assistencia tecnica/,
  // "...GARANTIA TOTAL DE NO MINIMO 12 MESES, INCLUINDO COMPRESSOR E PROTECAO
  // ANTI-CORROSIVO, COM INSTALACAO" no fim da frase (Guiratinga/MT, edital 047,
  // item 2, 05/10/2026). "Com instalacao em parede" e "compativel com
  // instalacao" continuam, que ali a frase segue.
  // (nao o "compativel com a instalacao;" da rede eletrica: "admitindo-se
  // equipamento bivolt ou configuracao compativel com a instalacao; frequencia
  // de operacao de 60 Hz" — Rio Azul/PR, edital 98, item 10, aspirador, 13/10/2026)
  /(?<!(?:sem|nao|compativel|compatibilidade) )\bcom (a )?instalacao\s*(?:[.;]|$)/,
  // "com mao de obra de instalacao e drenos" (Sertanopolis/PR, 21/09/2026)
  // (nao quando a frase diz que NAO inclui: "Não estão incluídos serviços de
  // instalação, montagem em parede ... ou mão de obra de instalação", "sem
  // inclusão de serviços de instalação" — Ubiratã/PR, edital 18, 21/10/2026)
  // (e "A ausência de contratação dos serviços de instalação não afasta a
  // responsabilidade da fornecedora", o mesmo edital, item 2)
  /(?<!(?:nao|sem|ausencia|exceto|excluid[oa]s?)\b[^.;]{0,300})(mao de obra|servicos?) de (instalacao|montagem)/,
  // o INSTALADO no nome do produto: "AR CONDICIONADO 9000 BTU'S INSTALADO -
  // FRIO", "AR CONDICIONADO INSTALADO - AR-CONDICIONADO TIPO SPLIT TETO",
  // "CORTINA DE AR ... (EQUIPAMENTO INSTALADO)" (Tres Pontas/MG, edital 88,
  // 20/10/2026). "Instalado em parede" descreve o aparelho e fica.
  /^[^.;]{0,80}?\binstalad[oa]s?\s*(?:[-–(:]|$)/,
  // "ATENÇÃO: O fornecimento dos aparelhos de ar-condicionado deverá contemplar,
  // obrigatoriamente, a instalação completa dos equipamentos no Campus" (UFTM,
  // Uberaba/MG, edital 251, item 30, 20/10/2026)
  /(?:contemplar|contempla|prever|preve|abranger|abrange)[^.;]{0,40}\binstalacao (?:completa|dos equipamentos|do equipamento|dos aparelhos|do aparelho)/,
  /\(equipamento instalado\)/,
  /instalacao (sera |fica |ficara )?(por conta|a cargo|sob responsabilidade|de responsabilidade) d[ao] (contratad|fornecedor|licitante|empresa)/,
  // MONTADO conta como instalacao (usuario, 29/09/2026): "entregar o fogao
  // montado" (Pedras de Maria da Cruz/MG), "produto entregue montado ou montagem
  // por conta do fornecedor" (Uberlandia/MG), "equipamentos entregues montados no
  // local" (Avare/SP). O que descreve o produto fica: "medidas do fogao
  // montado", "diametro montado: 107 cm", "montado sobre 4 rodizios", "kit de
  // montagem", "facil montagem", "necessita apenas da montagem dos pes".
  /entreg(ar|ue|ues|a|ado|ados)\s+((o|a|os|as)\s+[a-z]+\s+)?(devidamente\s+)?montad[oa]s?/,
  /devidamente montad[oa]s?/,
  /fornecid[oa]s?\s+(completos?,?\s+)?montad[oa]s?/,
  /montad[oa]s? (e em (perfeito )?funcionamento|no local)/,
  /fornecimento e montagem/,
  /montagem (inclusa|incluida|inclusive)/,
  /(?<!nao )(incluindo|inclusa|incluida|inclusive|(?<!nao )inclui) (a )?montagem/,
  /montagem (sera |fica |ficara )?(por conta|a cargo|sob responsabilidade|de responsabilidade) d[ao] (contratad|fornecedor|licitante|empresa)/,
];
const exigeInstalacao = d => (EXIGE_INSTALACAO.find(r => r.test(d)) || '') && 'entrega instalada ou montada';

// A EXIGENCIA NO CORPO DO EDITAL, e nao na descricao do item (usuario,
// 25/09/2026: "algumas vezes nao vem escrito no descritivo do item se solicita
// instalacao ou nao, pode vir tambem no corpo do edital").
//
// Aqui a peneira e MUITO mais fina que a do item, e por medida: varrendo as
// secoes dos 124 editais de 25/09, a palavra "instalacao" aparecia em 12 deles
// fora do RS/SC, e 10 NAO eram exigencia nenhuma —
//
//   Pirajuba/MG:  "a instalacao dos equipamentos NAO INTEGRA o objeto"
//   Jaguariuna/SP:"a instalacao ... a ser CONDUZIDO PELA SECRETARIA"
//   Pinhal/PR:    "todos os ACESSORIOS PARA montagem e instalacao"
//   Paranavai/PR: "entrega e, QUANDO APLICAVEL, instalacao dos equipamentos"
//
// Os dois que sobraram tambem nao eram clausula geral: um estava dentro da
// linha de um armario de MDP e o outro era responsabilidade por avaria
// ("arcar com qualquer prejuizo causado durante a entrega e instalacao").
//
// Por isso so entram as formas que nao tem outra leitura, e ainda assim com as
// travas abaixo. "montagem e instalacao", "instalacao dos equipamentos" e
// "entrega e instalacao" ficaram DE FORA de proposito: sao justamente as que
// produzem os falsos positivos.
const CLAUSULA_INSTALACAO = [
  [/instala[çc][ãa]o[^.;]{0,30}(?:ser[áa]|fica(?:r[áa])?|[ée])[^.;]{0,30}(?:por conta|de responsabilidade|a cargo|sob responsabilidade) d[ao]s? (?:contratad|licitant|fornecedor|empresa|vencedor)/,
    'a instalacao e por conta da contratada'],
  [/contratada[^.;]{0,70}(?:dever[áa]|obriga-se a|fica obrigada a)[^.;]{0,50}(?:realizar|efetuar|executar|promover|providenciar|proceder)[^.;]{0,20}instala[çc][ãa]o/,
    'a contratada devera instalar'],
  [/dever[ãa]o? ser entregues? e instalad[oa]s?/, 'entregues e instalados'],
  [/entregues? instalad[oa]s? e em (?:perfeito )?funcionamento/, 'entregues instalados e funcionando'],
  // e montado, que conta como instalacao (usuario, 29/09/2026). A clausula geral
  // tambem tira o edital: "4.5. o transporte, a descarga, a montagem, a instalacao
  // e os testes serao de responsabilidade da contratada" (Goioxim/PR) — "pode
  // remover, pois solicita a montagem" (usuario, 01/10/2026)
  [/montagem[^.;]{0,30}(?:ser[áa]|fica(?:r[áa])?|[ée])[^.;]{0,30}(?:por conta|de responsabilidade|a cargo|sob responsabilidade) d[ao]s? (?:contratad|licitant|fornecedor|empresa|vencedor)/,
    'a montagem e por conta da contratada'],
  [/dever[ãa]o? ser entregues? (?:e )?montad[oa]s?/, 'entregues montados'],
  [/entregues? montad[oa]s? (?:e em (?:perfeito )?funcionamento|no local)/, 'entregues montados'],
];
// O que desarma a clausula na vizinhanca dela: negacao, condicao, obrigacao de
// outro, ou a peca que acompanha o produto.
// A primeira alternativa e O QUE se instala: rede eletrica do predio, software
// e afins nao sao o aparelho, e a Digiplus nao os instalaria de todo jeito.
// (e a alternativa: "devera ser entregue montado OU acompanhado de manual e
// todos os acessorios necessarios para montagem", na cadeira de Renascenca/PR)
const NAO_OBRIGA = /montad[oa]s?,? ou (?:acompanhad|com manual|desmontad)|instala[çc][ãa]o (?:d[oa]s? )?(?:software|aplicativo|sistema|programa|el[ée]tric|hidr[áa]ulic|predial|sanit[áa]ri|de g[áa]s|rede|ponto)|n[ãa]o (?:integra|faz parte|est[áa] inclu|ser[áa] inclu|compreende|abrange)|(?:conduzid|realizad|executad|providenciad)[oa]s? pel[ao] (?:secretaria|municip|prefeitura|contratante|[óo]rg[ãa]o|administra)|por conta d[ao]s? (?:contratante|municip|prefeitura|[óo]rg[ãa]o|secretaria|administra)|quando aplic[áa]v|(?:quando|se|caso) necess[áa]ri|se aplic[áa]v|caso (?:seja|haja)|se houver|quando couber|(?:acess[óo]rios?|pe[çc]as?|componentes?|materia(?:l|is)|kits?) (?:para|de)|manual (?:de|para)/;

// A clausula vale para o edital inteiro, entao devolve o motivo uma vez so.
// A frase que esta DENTRO do descritivo de um item vale so para aquele item, e a
// regra do item ja cuida dele: "entrega: equipamentos entregues montados no
// local indicado pelo IFSP" e do conjunto de cafe (item 6) de Avare/SP, e o
// edital tem ainda a cafeteira do item 1 (29/09/2026).
const clausulaDeInstalacao = (corpo, descritivos = []) => {
  for (const [re, rot] of CLAUSULA_INSTALACAO) {
    const m = re.exec(corpo);
    if (!m) continue;
    if (NAO_OBRIGA.test(corpo.slice(Math.max(0, m.index - 110), m.index + 130))) continue;
    const trecho = corpo.slice(Math.max(0, m.index - 40), m.index + m[0].length);
    if (descritivos.some(d => d.includes(trecho))) continue;
    return rot;
  }
  return '';
};

const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ');
const mostra = process.argv.includes('--mostra');

// Editais conferidos a mao que exigem o que a Digiplus nao atende (amostra,
// garantia contratual...), quando a varredura nao leu o arquivo: ver
// editais-fora.json. Sem a lista aqui, voltariam na varredura do dia seguinte.
let fora = {};
try { fora = JSON.parse(fs.readFileSync(path.join(DIR, 'editais-fora.json'), 'utf8')); } catch { /* sem lista */ }

let tirados = 0, porClausula = 0, editaisFora = 0, recategorizados = 0, limpos = 0, semDescritivo = 0, foraDeCategoria = 0;
const ficam = [];
// Os itens que a Digiplus nao cota e que entram no card por serem do mesmo lote
// (LT) ou do edital por lote que nao deu para confirmar (ED): o veta os refaz a
// cada execucao, entao primeiro saem os da execucao anterior.
const DO_LOTE = new Set(['LT', 'ED']);
// (o movel na abertura do descritivo, para o item de outra categoria: ver o filtro abaixo)
const MOVEL_NA_ABERTURA = /^[^a-z]*(?:mesas?|cadeiras?|bancos?|banquetas?|longarinas?|armarios?|aereos?|estantes?|gaveteiros?|poltronas?|sofas?|carteiras? escolar(?:es)?)\b/;
for (const e of dados.editais) e[C.itens] = e[C.itens].filter(it => !DO_LOTE.has(it[0]));

// A LETRA ACENTUADA QUE O PNCP PERDEU no nome do item: "CAPACIDADE DE
// REFRIGERA??O DE 12.000 BTU/H, TENS?O 220 V, MONOF?SICO" (Sao Joao da
// Ponte/MG, edital 20, 08/10/2026). Cada "?" e uma letra que nao chegou, e o
// descritivo do proprio item, recortado do edital, tem a palavra inteira. A
// letra volta so quando a palavra aparece la de UM jeito so; sem ela, o "?"
// fica — chutar o acento seria pior. ("AO INOXIDAVEL" e "FREQUNCIA", em que a
// letra sumiu sem deixar "?", nao tem como ser achados assim.)
const esc = s => s.replace(/[.*+^${}()|[\]\\]/g, '\\$&');
function devolveAcentos(rotulo, fonte) {
  if (!fonte || !rotulo.includes('?')) return rotulo;
  return rotulo.replace(/[A-Za-zÀ-ÿ]*\?+[A-Za-zÀ-ÿ?]*/g, palavra => {
    if (!/[A-Za-zÀ-ÿ]/.test(palavra)) return palavra;
    const re = new RegExp('(?<![A-Za-zÀ-ÿ])' + [...palavra].map(c => c === '?' ? '[^\\x00-\\x7F]' : esc(c)).join('') + '(?![A-Za-zÀ-ÿ])', 'gi');
    const achadas = new Set([...String(fonte).matchAll(re)].map(m => m[0].toLowerCase()));
    if (achadas.size !== 1) return palavra;
    const [a] = achadas;
    return palavra === palavra.toUpperCase() ? a.toUpperCase() : a;
  });
}

for (const e of dados.editais) {
  // O HTML e a acentuacao quebrada do PNCP (ver texto-pncp.mjs), tambem no
  // dados.json ja publicado.
  for (const it of e[C.itens]) { const l = limpaTextoPncp(it[3]); if (l !== it[3]) { it[3] = l; limpos++; } }
  { const l = limpaTextoPncp(e[C.objeto]); if (l !== e[C.objeto]) { e[C.objeto] = l; limpos++; } }
  const v = desc.editais[e[C.path]] || {};
  const nome = e[C.municipio] + '/' + e[C.uf] + ' ' + e[C.edital];
  for (const it of e[C.itens]) {
    const x = (v.itens || []).find(y => +y[0] === +it[5]);
    const l = devolveAcentos(it[3], x && x[6]);
    if (l !== it[3]) { it[3] = l; limpos++; }
  }
  if (UFS_ATENDIDAS.size && !UFS_ATENDIDAS.has(e[C.uf]) && !doTopicoBatedeira(e)) {
    editaisFora++;
    console.log(`  sai o edital ${nome}: ${e[C.uf]} nao e mais atendida`);
    continue;
  }
  {
    const orgao = norm(e[C.orgao] + ' ' + (e[C.unidade] || '')).replace(/\s+/g, ' ');
    const v = VETO_ORGAO.find(t => orgao.includes(t));
    if (v) {
      editaisFora++;
      console.log(`  sai o edital ${nome}: orgao vetado ("${v}") · ${e[C.unidade] || e[C.orgao]}`);
      continue;
    }
  }
  if (fora[e[C.path]] && e[C.path] !== '_leia') {
    editaisFora++;
    console.log(`  sai o edital ${nome}: ${fora[e[C.path]].motivo}`);
    continue;
  }
  // O objeto que diz que o edital inteiro e outra coisa (VETO_OBJ_SEMPRE do
  // varredura.mjs): termo novo vale para o dados.json ja publicado.
  const vetoObj = VETO_OBJ_SEMPRE.find(t => norm(e[C.objeto]).includes(t));
  if (vetoObj) {
    editaisFora++;
    console.log(`  sai o edital ${nome}: objeto "${vetoObj}"`);
    continue;
  }
  // A clausula de instalacao escondida no corpo do edital (ver acima). Vale
  // para todos os itens, entao o edital sai inteiro — fora do RS e de SC.
  if (!UF_INSTALA.has(e[C.uf])) {
    const clausula = clausulaDeInstalacao(norm((v.secoes || []).map(s => s.texto).join(' ')),
      (v.itens || []).map(x => norm(x[6])).filter(t => t.length > 60));
    if (clausula) {
      editaisFora++;
      porClausula++;
      console.log(`  sai o edital ${nome}: ${clausula} (clausula no corpo do edital)`);
      continue;
    }
  }
  for (const it of e[C.itens]) {
    const m = termoMaisCedo(norm(it[3]));
    if (m && m.c !== it[0]) { console.log(`categoria ${it[0]} -> ${m.c} · ${nome} · item ${it[5]}: ${String(it[3]).slice(0, 80)}`); it[0] = m.c; recategorizados++; }
    // O descritivo que ABRE com o produto de outra categoria e nao cita a do
    // rotulo: o item 10 da EBSERH Santa Maria/RS e "Exaustor material: plastico,
    // aplicacao: banheiro" no catalogo e "Fogao industrial a gas de baixa
    // pressao; 4 queimadores" no anexo de descricao detalhada (18/09/2026).
    const x = (v.itens || []).find(y => y[0] == it[5]);
    const dd = norm(x && x[6]);
    const abre = dd && termoMaisCedo(dd.slice(0, 60));
    const cita = dd && CAT.some(([c, ts]) => c === it[0] && ts.some(t => dd.includes(t)));
    // Para "Outros" nao: la mora o "aquecedor" solto, que e so o comeco de
    // "Aquecedor termico de agua" (EBSERH, item 1), da categoria AQ.
    if (abre && abre.i <= 5 && abre.c !== it[0] && abre.c !== 'OT' && !cita) {
      console.log(`categoria ${it[0]} -> ${abre.c} pelo descritivo · ${nome} · item ${it[5]}: ${x[6].slice(0, 80)}`);
      it[0] = abre.c; recategorizados++;
    }
  }
  // O objeto com instalacao CONDICIONAL ("com instalacao quando necessaria",
  // Assis Chateaubriand/PR): fora do RS e de SC sai o aparelho que se instala,
  // como na varredura (5.1e). Aqui vale tambem para o que a regra ganhou
  // depois de o edital entrar — o climatizador de parede, em 30/09/2026.
  const objN = norm(e[C.objeto]);
  // (o objeto misto, moveis e eletrodomesticos com instalacao, tambem, como la)
  // A INSTALACAO EM ITEM SEPARADO DO LOTE (usuario, 07/10/2026): quando o
  // julgamento e por lote, quem leva o lote leva tudo o que esta nele, e o
  // edital poe a instalacao do ar-condicionado como outro item — "LOTE 03 ...
  // compreende o fornecimento e a instalacao do sistema de climatizacao", com
  // "INSTALACAO DE AR 60.000 BTUS K7 PISO TETO" ao lado do aparelho (Ipora/PR,
  // edital 70). O item do aparelho nao fala em instalacao, e o de servico a
  // varredura descarta; fora do RS e de SC o aparelho que se instala sai.
  const textoEdital = norm((v.secoes || []).map(s => s.texto).join(' '));
  // ANVISA, AFE ou CRF (de farmacia) no texto do edital: o produto ortopedico ou
  // medico sai (02/12/2026; a varredura olha o PDF inteiro, aqui as secoes lidas)
  const sanitEdital = documentoSanitario(textoEdital);
  const instalaNoLote = !UF_INSTALA.has(e[C.uf]) && !POR_ITEM.has(e[C.path]) && vendaPorLote(textoEdital)
    && !umProdutoPorLote((v.itens || []).map(x => ({ n: +x[0], rot: x[1] || '' })).sort((a, b) => a.n - b.n), textoEdital)
    && (v.itens || []).some(x => ITEM_DE_INSTALACAO.test(norm(x[1])));
  const instalaNoObjeto = !UF_INSTALA.has(e[C.uf]) && /instalacao|montagem/.test(objN)
    && (OBJ_CONDICIONAL.test(objN) || (/mobiliario|moveis/.test(objN) && /eletrodomestic|eletroportat/.test(objN)));
  // O termo que define o objeto como compra COM instalacao, com o PNCP dizendo so "Aquisição de
  // aparelho ar condicionado": "1.1. Aquisição com instalação de condicionadores de ar" (Lins/SP,
  // edital 77, 06/11/2026). Fora do RS e de SC o aparelho que se instala sai; o resto do edital fica.
  const compraComInstalacao = /aquisi[cç][aã]o (?:com|e) instala[cç][aã]o d[eoa]s?\s/.exec(textoEdital);
  const instalaNoTermo = !UF_INSTALA.has(e[C.uf]) && !!compraComInstalacao
    && !NAO_OBRIGA.test(textoEdital.slice(Math.max(0, compraComInstalacao.index - 110), compraComInstalacao.index + 130));
  let valSuspenso = 0;
  const itens = e[C.itens].filter(it => {
    if (SUSPENSAS.includes(it[0])) {
      foraDeCategoria++;
      // (a balanca que nao e da casa — de laboratorio, de animal, de edital veterinario — nem conta
      // para o piso: Iturama/MG, edital 035, produtos veterinarios, 18/11/2026; ver OBJ_VETERINARIO)
      if (!(it[0] === 'BL' && (OBJ_VETERINARIO.test(objN) || VETO.BL.some(v => norm(it[3]).includes(v))))) valSuspenso += it[1] * it[2];
      console.log(`categoria ${it[0]} suspensa · ${nome} · item ${it[5]}: ${String(it[3]).replace(/\s+/g, ' ').slice(0, 80)}`);
      return false;
    }
    // Fora de RS e SC, o item ate R$ 300 so fica com 10 unidades ou mais (o sigiloso, zero, fica)
    // (varredura.mjs, FAIXA_SO_COM_VOLUME; usuario, 30/10/2026)
    if (!UFS_SEM_FAIXA.includes(e[C.uf]) && +it[2] >= FAIXA[0] && +it[2] <= FAIXA[1] && +it[1] < FAIXA[2]) {
      tirados++;
      console.log(`veta "R$ ${FAIXA[0]} a ${FAIXA[1]} com menos de ${FAIXA[2]} unidades fora de RS e SC" · ${it[0]} · ${nome} · item ${it[5]}: ${it[1]} x R$ ${it[2]} ${String(it[3]).replace(/\s+/g, ' ').slice(0, 60)}`);
      return false;
    }
    const x = (v.itens || []).find(y => y[0] == it[5]);
    const d = semRoupaDePiso(norm(x && x[6]));
    // Categoria que saiu do radar — BL, as balancas, em 23/09/2026. O item
    // continua no dados.json publicado ate a proxima varredura, entao sai aqui.
    if (!CAT.some(([c]) => c === it[0])) {
      foraDeCategoria++;
      console.log(`categoria ${it[0]} nao existe mais · ${nome} · item ${it[5]}: ${String(it[3]).replace(/\s+/g, ' ').slice(0, 80)}`);
      return false;
    }
    // Item sem descritivo sai: sem a especificacao do edital o card nao serve
    // para cotar (decisao do usuario em 23/09/2026). O edital que fica sem item
    // nenhum sai junto, na conta logo abaixo.
    if (!d) {
      semDescritivo++;
      console.log(`sem descritivo · ${it[0]} · ${nome} · item ${it[5]}: ${String(it[3]).replace(/\s+/g, ' ').slice(0, 100)}`);
      return false;
    }
    // a instalacao vale tambem no texto do PNCP, que muitas vezes traz a
    // informacao complementar do item colada na descricao
    const noCatalogo = vetoDoCatalogo(norm(it[3]), it[0]) || (!UF_INSTALA.has(e[C.uf]) && exigeInstalacao(norm(it[3])));
    const termo = noCatalogo || (d && ((VETO[it[0]] || []).find(t => d.includes(t)) || VETO.TODAS.find(t => d.includes(t))
      || (!UF_INSTALA.has(e[C.uf]) && exigeInstalacao(d))
      || (instalaNoObjeto && instalavel(norm(it[3]), it[0]) && 'instalacao quando necessaria, e o aparelho se instala')
      || (!UF_INSTALA.has(e[C.uf]) && ['CL', 'CX'].includes(it[0]) && OBJ_INSTALADOS.test(objN) && 'o objeto compra o aparelho instalado')
      || (instalaNoLote && instalavel(norm(it[3]), it[0]) && 'instalacao em item do mesmo lote')
      || (instalaNoTermo && instalavel(norm(it[3]), it[0]) && 'aquisicao com instalacao no termo')
      || (it[0] === 'PR' && amassadeiraRapida(d + ' ' + norm(it[3])) && 'amassadeira rapida')
      // a "mesa inox" do catalogo que o edital descreve como outro movel: o item 18
      // de Itaberai/GO e "Mesa material estrutura: aco inoxidavel..." no PNCP e
      // "Banqueta ergonomica giratoria" no edital, pelo numero e pelo preco
      // (15/10/2026)
      // (e a estante de inox, que entrou em 16/11/2026: sem ela aqui, toda estante com descritivo
      // saia por "outro movel" — Presidente Lucena/RS 136, itens 8 a 10, e Palmital/PR 44, item 8,
      // 08/12/2026)
      || (it[0] === 'MI' && !/(?:^|[^a-z])(?:mesa|bancada|estante)/.test(d.slice(0, 200)) && 'o edital descreve outro movel, nao uma mesa')
      // e a balanca do catalogo que o edital descreve como outro produto: Campo Novo/RS
      // (edital 40) cadastrou os 32 itens com o mesmo CATMAT de balanca, e na tabela do
      // edital sao biombo, mesa ginecologica, rolo de pilates, tapete sensorial,
      // fazendinha... (28/10/2026). Em 87 balancas da lista, todas citavam a balanca.
      || (it[0] === 'BL' && !/balanca/.test(d) && 'o edital descreve outro produto, nao uma balanca')
      // e o item de outra categoria que o edital descreve como MOVEL, sem citar o produto
      // do catalogo: o item 61 do IFSP (Sao Paulo/SP, pregao 165) e "Fogão Elétrico,
      // Tipo/Modelo: Rechaud K-Pot" no PNCP, com 345 unidades a R$ 1.992,68, e "MESA PARA
      // REFEITÓRIO COM BANCOS ACOPLADOS, COM 8 LUGARES ... em madeira MDP" no termo
      // (09/12/2026). A mesa inox continua na regra de cima.
      || (it[0] !== 'MI' && MOVEL_NA_ABERTURA.test(d.slice(0, 40)) && !CAT.some(([c, ts]) => c === it[0] && ts.some(t => d.includes(t)))
        && 'o edital descreve um movel, nao o produto do catalogo')
      // (e a mobilidade, que tem de comecar pelo produto: 28/10/2026)
      || (it[0] === 'MO' && !MO_NA_FRENTE.test(norm(it[3])) && !MO_NA_FRENTE.test(d) && 'outro produto que so cita muleta, andador ou cadeira')
      // e a lava-loucas em QUALQUER categoria, quando o texto do edital abre com
      // ela: o item 39 do CEFET-MG (Belo Horizonte, edital 335) e "Balanca
      // Eletronica ... capacidade pesagem: 500" no PNCP e "FORNECIMENTO E
      // INSTALACAO DE LAVA-LOUCAS INDUSTRIAL TIPO CAPO", R$ 50.902,50, no edital
      || (it[0] !== 'LV' && lavaLoucas(d) && 'lavadora de louca')
      || (it[0] === 'LV' && (lavaLoucas(norm(it[3])) || lavaLoucas(d)) && 'lavadora de louca')
      || (it[0] === 'PR' && chaleiraDeFogao(norm(it[3]), d) && 'chaleira de fogao')
      // o item comprado em HORAS e servico, nao aparelho: "BALANÇAS mecânicas
      // (antropométricas)", 100 Horas, e a manutencao de balancas do contrato de
      // manutencao do parque de equipamentos (Lunardelli/PR, edital 34, 22/10/2026)
      || (/^horas?\b/i.test(String(it[4] || '').trim()) && 'item em horas (servico)')
      // o item que nem o nome nem o edital chamam por produto do radar, so por uso:
      // "CANECA ... PODENDO SER USADO EM LAVA LOUÇAS E MICROONDAS" (Carazinho/RS,
      // PCE 44, 27/10/2026). A varredura ja nao o pega; aqui sai o que entrou antes.
      || (!termoMaisCedo(norm(it[3])) && !termoMaisCedo(d) && 'nenhum produto do radar, so o uso')
      || (it[0] === 'CL' && AR_CONDICIONADO.test(norm(it[3]) + ' ' + d.slice(0, 300)) && condensadoraFora(d, norm(it[3])) && 'ar-condicionado com condensadora horizontal/quadrada')
      || (it[0] === 'CL' && AR_CONDICIONADO.test(norm(it[3]) + ' ' + d.slice(0, 300)) && wifiForaDaFaixa(norm(it[3]), d) && 'ar-condicionado com Wi-Fi fora de 18.000, 24.000, 30.000 e 36.000 BTUs')
      // o "UMIDIFICADOR" sem mais nada no edital de oxigenio medicinal e o frasco
      // do fluxometro, nao o umidificador de ambiente (Campina da Lagoa/PR,
      // edital 108, item 6, 21/10/2026: "RECARGA DE OXIGENIO MEDICINAL COM
      // CILINDROS EM COMODATO")
      // o purificador de osmose reversa no edital de equipamentos de laboratorio: "troca
      // iônica", "6 estágios" (Salinas/MG, PE 37, itens 7 e 45, 05/11/2026; a mesma decisao
      // da FMRP-USP, Ribeirao Preto/SP, 21/10/2026)
      || (it[0] === 'BB' && /osmose/.test(d + ' ' + norm(it[3])) && /laborator/.test(objN) && 'osmose reversa de laboratorio')
      // o fancolete de agua gelada (usuario, 05/11/2026: "fancolete hidronico nem cotamos"; Salinas/MG, PE 37,
      // item 9, "Ar Condicionado Modelo: Fancolete Hidrônico"). So pelo texto do edital (ou do PNCP, quando e
      // o unico), e nao no split: o catalogo escreve "modelo: fancolete hidrônico" em split comum, e o edital
      // pede "SPLIT INVERTER" (Boraceia/SP, edital 19, item 6; Pederneiras/SP, edital 50, item 2)
      || (it[0] === 'CL' && /fancolete|fan[ -]?coil/.test(d) && !/split|hi[ -]?wall/.test(d) && 'fancolete')
      || (it[0] === 'CL' && /^[^a-z]*umidificador/.test(norm(it[3])) && /oxigenio|gasoterapia/.test(objN)
        && !/ambiente|umidificador de ar(?![a-z])/.test(d + ' ' + norm(it[3])) && 'umidificador do oxigenio medicinal')
      || (ehProdutoMedico(it[0], norm(it[3]) + ' ' + d.slice(0, 300)) && (sanitEdital || documentoSanitario(d))
        && 'documentacao sanitaria (ANVISA, AFE ou CRF) para produto ortopedico ou medico')
      || (doTopicoBatedeira(e)
        ? (!batedeiraPlanetariaIndustrial(norm(it[3]), d, termoMaisCedo) && 'nao e batedeira planetaria industrial (' + e[C.uf] + ' so cota essa)')
        : (!cotaNaUf(e[C.uf], norm(it[3]), d) && 'linha que nao se cota em ' + e[C.uf]))
      || (ABRE_FORA_DO_RADAR.exec(d) || [])[1]));
    if (!termo) return true;
    tirados++;
    console.log(`veta "${termo}" ${noCatalogo ? 'no PNCP' : 'no edital'} · ${it[0]} · ${nome} · item ${it[5]}: ${String(noCatalogo ? it[3] : x[6]).replace(/\s+/g, ' ').slice(0, 140)}`);
    return false;
  });
  const qtd = itens.reduce((s, x) => s + x[1], 0);
  const val = Math.round(itens.reduce((s, x) => s + x[1] * x[2], 0));
  // O piso conta so os itens que se cotam, e e conferido em todo edital, e nao so no
  // que perdeu item aqui: desde 02/12/2026 a categoria suspensa (valSuspenso) nao soma
  // mais (Muliterno/RS, um aquecedor de R$ 500 com a balanca de R$ 4.550; usuario: "o
  // teto de 4mil ainda segue", e escolheu "So itens que cotamos")
  if (!itens.length || (val > 0 && val <= (doTopicoBatedeira(e) ? PISO_EDITAL_BATEDEIRA : PISO_EDITAL))) {
    editaisFora++;
    console.log(`  sai o edital ${nome}: ${itens.length ? 'R$ ' + val + ' fica abaixo do piso' + (valSuspenso ? ' (sem os R$ ' + Math.round(valSuspenso) + ' da categoria suspensa)' : '') : 'sem item'}`);
    continue;
  }
  if (itens.length === e[C.itens].length) { ficam.push(e); continue; }
  e[C.itens] = itens; e[C.quantidade] = qtd; e[C.valorEstimado] = val;
  ficam.push(e);
}

// O mesmo orgao com o mesmo numero de edital no mesmo dia e o mesmo edital
// publicado por dois sistemas (ver 5.5 no varredura.mjs): fica o que tem mais
// itens; empatado, o mais novo.
const numEd = e => { const m = String(e[C.edital]).match(/(\d+)\s*\/\s*(\d{4})/); return m ? (+m[1]) + '/' + m[2] : null; };
const porNumero = new Map();
for (const e of ficam) {
  const n = numEd(e);
  const k = n ? `${e[C.path].split('/')[0]}|${e[C.modalidade]}|${String(e[C.encerramento]).slice(0, 10)}|${n}` : e[C.path];
  const a = porNumero.get(k);
  if (!a) { porNumero.set(k, e); continue; }
  const fica = e[C.itens].length > a[C.itens].length || (e[C.itens].length === a[C.itens].length && +e[C.path].split('/')[2] > +a[C.path].split('/')[2]) ? e : a;
  const sai = fica === e ? a : e;
  console.log(`  sai o edital ${sai[C.municipio]}/${sai[C.uf]} ${sai[C.edital]} (${sai[C.path]}): e o mesmo que ${fica[C.edital]} (${fica[C.path]})`);
  porNumero.set(k, fica); editaisFora++;
}
ficam.length = 0; ficam.push(...porNumero.values());

// OS DEMAIS ITENS DO LOTE (usuario, 07/10/2026: "quando o edital tiver
// produtos em lote, nao remova os itens que nao cotamos, pode manter todos os
// itens do lote (APENAS DO LOTE)"). Quem leva o lote leva tudo: a instalacao,
// a tubulacao e a bomba de dreno de Joinville/SC estao no mesmo lote do
// ar-condicionado. Com o lote confirmado ao centavo (lotes.mjs), entram os
// itens dos lotes que tem produto nosso, como LT; sem confirmacao, entram
// todos os itens do edital, como ED (decisao dele no mesmo dia). O valor e a
// quantidade do edital continuam sendo so os dos nossos itens.
let editaisComLote = 0, editaisInteiros = 0, itensDoLote = 0, lotesMarcados = 0;
// O nome do item que nao cotamos e o do PNCP, e no Compras.gov.br de
// Joinville/SC ele vem como "<texto do catalogo> 46950 - TUBULACAO ADICIONAL
// PARA APARELHOS...": o catalogo na frente e generico, chega a contradizer o
// edital ("tipo: split hi wall" no ar-condicionado cassete) e empurrava o texto
// do orgao para depois do corte de 400 caracteres. Fica do codigo em diante.
// Em 08/10/2026 o padrao aparecia em 48 dos 6.278 itens do descritivos.json,
// todos desse tipo.
const CATALOGO_E_CODIGO = /^(.{20,}?)\s(\d{4,6} - [A-ZÀ-Ú]{3}.{12,})$/s;
const doCodigoDoOrgao = s => { const m = CATALOGO_E_CODIGO.exec(s); return m ? m[2] : s; };
for (const e of ficam) poeColuna(e, C.loteOutros, '');
for (const e of ficam) {
  const v = desc.editais[e[C.path]];
  if (!v || !(v.itens || []).length) continue;
  const texto = (v.secoes || []).map(s => s.texto).join(' ').replace(/\s+/g, ' ');
  // (e sem o lote que a rodada anterior gravou nos itens: o resumo mostrava "Lote 2 · item 26")
  if (POR_ITEM.has(e[C.path])) { for (const x of v.itens) if (x[7] || x[8]) { x[7] = null; x[8] = null; lotesMarcados++; } continue; }
  const todos = v.itens.map(x => ({ x, n: +x[0], rot: x[1] || '', benef: x[5] || '', qtd: +x[2] || 0, total: Math.round((+x[2] || 0) * (+x[4] || 0) * 100) / 100 }))
    .sort((a, b) => a.n - b.n);
  // (ou o PNCP com o lote no nome de TODOS os itens, "LOTE 4 - SECADORA DE ROUPA - ...",
  // quando o edital nao declara o julgamento por item: o texto de Pelotas/RS (edital
  // 186/2026) saiu ilegivel do PDF, e o card mostrava o lote 5 sem o fogareiro e sem os
  // lotes — usuario, 02/12/2026: "e o edital e separado em lotes, entao ajeite isso tambem")
  const semLote = () => { for (const x of v.itens) if (x[7] || x[8]) { x[7] = null; x[8] = null; lotesMarcados++; } };
  const aMao = lotesAMao(e[C.path]);
  if (!aMao && !vendaPorLote(norm(texto)) && (declaraPorItem(norm(texto)) || !lotesPeloRotulo(todos))) continue;
  // UM PRODUTO POR LOTE, com o numero do item: disputa-se item a item, e o card fica so com
  // os nossos (Rio Azul/PR, pregao 127/2026, 07/12/2026)
  if (!aMao && umProdutoPorLote(todos, texto)) { semLote(); console.log(`um produto por lote · ${e[C.municipio]}/${e[C.uf]} ${e[C.edital]}: so os itens do radar`); continue; }
  const nossos = new Set(e[C.itens].map(it => +it[5]));
  // O lote, de quem o mostra com mais seguranca para o menos: o rotulo do PNCP
  // que ja traz "LOTE 2 - ..." (Cruzaltense/RS), os totais impressos por lote,
  // a coluna "Lote" ao lado da unidade (Sapiranga/RS), a linha "LOTE04 81
  // 02.01333 - NOME QTD UN" (Tupi Paulista/SP), as faixas "01 ao 03" (Sao
  // Paulo/SP, pregao 33), as secoes "LOTE 01 - TITULO" com os itens renumerados
  // (Ivai/PR) e a tabela com a coluna do grupo (Caxias do Sul/RS, pregao 145).
  // Todos de 09/10/2026; cada um so responde quando todos os itens do PNCP
  // acham o seu lote, e nenhum adivinha.
  // (a tabela "LOTE ITEM" com o item numerado dentro do lote, Medianeira/PR, 11/12/2026: ver
  // linhasDaTabelaLoteItem; o numero dentro do lote vai para o indice 10, "Lote 41 · item 1")
  // (e o quadro "Lote 7 Item Nome do produto/serviço" de Imbau/PR: ver linhasDoQuadroPorLote, 29/12/2026)
  const colunas = todos.map(t => ({ n: t.n, qtd: +t.x[2] || 0, unit: +t.x[4] || 0 }));
  const daTabela = aMao ? null : linhasDaTabelaLoteItem(colunas, texto) || linhasDoQuadroPorLote(colunas, texto);
  const lote = aMao || (daTabela && new Map(daTabela.map(l => [l.n, l.lote]))) || lotesPeloRotulo(todos) || lotesPelosTotais(todos, totaisPorLote(texto))
    || lotesPelaColunaDoLote(todos, texto) || lotesPelaLinhaComLote(todos, texto)
    || lotesPorFaixa(todos, texto) || lotesPorSecao(todos, texto) || lotesPelaTabelaDeGrupo(todos, texto)
    // (e as formas de 21/10/2026: o texto do proprio item, as faixas de itens do
    // grupo, as secoes com o primeiro item, a tabela "LOTE ITEM" e o lote unico)
    || lotesPeloTextoDoItem(todos) || lotesPorFaixaDeItens(todos, texto) || lotesPorSecaoComItem(todos, texto)
    // (e o cabecalho "Grupo N ITEM DESCRICAO" com os itens avulsos, da Codevasf, 27/10/2026)
    || lotesPeloCabecalhoDoGrupo(todos, texto)
    || lotesPelaTabelaLoteItem(todos, texto) || lotesPelaTabelaLoteItemNome(todos, texto) || lotesPelaLinhaLoteNome(todos, texto) || lotesUmItemPorLote(todos, texto)
    || lotesLoteUnico(todos, texto);
  if (!aMao && !daTabela && loteEOItem(lote) && lote.size > 1) { semLote(); console.log(`um produto por lote · ${e[C.municipio]}/${e[C.uf]} ${e[C.edital]}: so os itens do radar`); continue; }
  let entram, cod;
  // (no topico das batedeiras os outros itens do lote nao entram no card: so
  // quantos sao, na coluna loteOutros — usuario, 01/12/2026: "se no edital tiver
  // outros itens, pode retirar, e deixar apenas as batedeiras")
  const soBatedeiras = doTopicoBatedeira(e);
  if (lote) {
    const lotesNossos = new Set([...nossos].map(n => lote.get(n)));
    // (o lote 0 e o item fora de grupo, "ITENS NAO AGRUPADOS" de Pelotas/RS: nao
    // puxa ninguem e vai sem lote para o descritivos.json)
    entram = todos.filter(t => lote.get(t.n) && lotesNossos.has(lote.get(t.n)) && !nossos.has(t.n));
    cod = 'LT'; editaisComLote++;
    // o lote confirmado vai para o descritivos.json, para o resumo agrupar por lote
    const noLote = {};
    for (const t of todos) {
      const l = lote.get(t.n) || undefined, k = l && (noLote[l] = (noLote[l] || 0) + 1) || undefined;
      if ((t.x[7] ?? undefined) !== l || (t.x[8] ?? undefined) !== k) { t.x[7] = l; t.x[8] = k; lotesMarcados++; }
    }
    // E o NUMERO DO ITEM NO EDITAL quando o PNCP o traz no nome, com o lote: "LOTE 2 -
    // VENTILADOR - descritivo conforme item 2.1, lote 2" e o item 1 do lote 2, que o
    // PNCP chama de 3 (Pelotas/RS, edital 186/2026; usuario, 02/12/2026: "o edital esta
    // separado por lote, exemplo: Lote 2 - 2.1(lote 2 item 1), 2.2 (lote 2 item 2)").
    // Vai no indice 10 (o numero no edital), e o card e o resumo mostram "2.1" com o
    // numero do PNCP ao lado. So o lido do nome, e so quando confere com o lote.
    if (daTabela) for (const l of daTabela) {
      const t = todos.find(y => y.n === l.n);
      if (t && t.x[10] !== l.item) { for (let i = t.x.length; i < 10; i++) t.x[i] = null; t.x[10] = l.item; lotesMarcados++; }
    }
    for (const t of todos) {
      const l = lote.get(t.n);
      const m = l && /\bitem\s+0*(\d{1,3})\s*\.\s*0*(\d{1,3})\b/.exec(norm(t.rot));
      const ne = m && +m[1] === l ? (+m[1]) + '.' + (+m[2]) : null;
      if (ne && t.x[10] !== ne) { for (let i = t.x.length; i < 10; i++) t.x[i] = null; t.x[10] = ne; lotesMarcados++; }
    }
  } else {
    entram = todos.filter(t => !nossos.has(t.n));
    cod = 'ED'; editaisInteiros++;
  }
  if (!entram.length) continue;
  if (soBatedeiras) { poeColuna(e, C.loteOutros, cod + ':' + entram.length); continue; }
  for (const t of entram) {
    const rot = devolveAcentos(doCodigoDoOrgao(limpaTextoPncp(t.x[1])), t.x[6]);
    e[C.itens].push([cod, +t.x[2] || 0, +t.x[4] || 0, rot.length > 400 ? rot.slice(0, 397) + '...' : rot, t.x[3] || '', t.n, t.x[5] || '']);
    itensDoLote++;
  }
  e[C.itens].sort((a, b) => a[5] - b[5]);
}
console.log(`lotes: ${editaisComLote} edital(is) com o lote confirmado (rotulo, totais, coluna, linha, faixas, secoes ou grupos), ${editaisInteiros} por lote sem confirmacao (todos os itens), ${itensDoLote} item(ns) que nao cotamos no card`);

// AS BATEDEIRAS PLANETARIAS INDUSTRIAIS de cada edital, na coluna "batedeiras"
// (os numeros dos itens): a aba das batedeiras do site mostra o topico dos outros
// estados e tambem o edital de PR, RS, SC e SP que tem uma, este com todos os itens
// que cotamos (usuario, 02/12/2026: "Na aba onde cotamos as batedeiras
// industriais, coloque os estados de SC/PR/RS/SP tambem, porem mostre os itens que
// cotamos normalmente"). Com o descritivo, a regra do topico; sem ele, so o rotulo
// que se diz industrial.
let comBatedeira = 0, batedeirasMudaram = 0;
for (const e of ficam) {
  const v = desc.editais[e[C.path]] || {};
  const nums = [];
  for (const it of e[C.itens]) {
    if (DO_LOTE.has(it[0]) || it[0] !== 'PR') continue;
    const x = (v.itens || []).find(y => +y[0] === +it[5]);
    const rot = norm(it[3]), d = x && x[6] ? norm(x[6]) : '';
    const ok = d ? batedeiraPlanetariaIndustrial(rot, d, termoMaisCedo)
      : batedeiraPlanetariaIndustrial(rot, '', termoMaisCedo) && ehIndustrial('batedeira', rot, '');
    if (ok) nums.push(+it[5]);
  }
  const novo = nums.length ? nums : '';
  if (JSON.stringify(e[C.batedeiras] ?? '') !== JSON.stringify(novo)) batedeirasMudaram++;
  poeColuna(e, C.batedeiras, novo);
  if (nums.length) comBatedeira++;
}
console.log(`batedeiras: ${comBatedeira} edital(is) com batedeira planetaria industrial, ${batedeirasMudaram} marca(s) mudaram`);

// A cota reservada de ME/EPP, item a item, em it[7] (ver cota.mjs): 'R',
// 'R:n' (a principal no item n) ou 'P:n' (a reservada no item n). E o
// principal que saiu do recorte com a marca "(COTA EXCLUSIVA...)" copiada da
// reservada perde a marca no descritivos.json.
let cotas = 0, descLimpos = 0;
if (!dados.colunasItem.includes('cota')) { dados.colunasItem.push('cota'); cotas++; }
for (const e of ficam) {
  const v = desc.editais[e[C.path]];
  if (!v) continue;
  const { marcas, limpos } = marcaCotas(v.itens || [], norm((v.secoes || []).map(s => s.texto).join(' ')));
  for (const it of e[C.itens]) {
    const m = marcas.get(+it[5]) || '';
    if ((it[7] || '') === m) continue;
    if (m) it[7] = m; else it.length = 7;
    cotas++;
  }
  for (const [n, t] of limpos) {
    const x = (v.itens || []).find(y => +y[0] === n);
    if (x && x[6] !== t) { x[6] = t; descLimpos++; }
  }
}

console.log(`${tirados} item(ns) vetado(s) pelo descritivo, ${semDescritivo} sem descritivo, ${foraDeCategoria} de categoria que saiu, ${editaisFora} edital(is) fora (${porClausula} por clausula de instalacao no corpo), ${recategorizados} item(ns) de categoria corrigida`);
if (limpos) console.log(`${limpos} texto(s) do PNCP limpos de HTML e acentuacao quebrada`);
if (cotas) console.log(`${cotas} marca(s) de cota ME/EPP mudaram` + (descLimpos ? `, ${descLimpos} descritivo(s) de cota principal sem a marca da reservada` : ''));
if (!mostra && (tirados || semDescritivo || foraDeCategoria || editaisFora || recategorizados || limpos || cotas || itensDoLote || editaisComLote || editaisInteiros || batedeirasMudaram || colunasNovas)) {
  dados.editais = ficam;
  dados.meta.editais = ficam.length;
  // O porUf vem do publicar.mjs, que rodou ANTES deste veto — sem recalcular
  // ele fica contando os editais que acabaram de sair. Em 17/09/2026 dizia 76
  // editais em 8 UFs quando a lista tinha 59 em 7, com SC zerado mas presente.
  const porUf = {};
  for (const e of ficam) porUf[e[C.uf]] = (porUf[e[C.uf]] || 0) + 1;
  dados.meta.porUf = porUf;
  // A unidade "Cartucho" que o orgao cadastra no PNCP para eletrodomestico: Tuparendi/RS (edital 45)
  // pos "Cartucho" em 160 dos 161 itens — batedeira, freezer, climatizador —, e a tabela do edital
  // diz "UN" (usuario, 17/11/2026, no resumo com "1 Cartucho"). Nada da casa se vende em cartucho.
  for (const e of ficam) for (const it of e[C.itens] || []) if (/^cartuchos?$/i.test(String(it[4] || '').trim())) it[4] = 'Unidade';
  // O preco do EDITAL quando o PNCP traz outro ("valorEdital" no descritivos-manuais.json): Barra do
  // Ribeiro/RS (edital 101, item 2, bebedouro de mesa) esta a R$ 171,04 no PNCP e a R$ 717,05 no termo,
  // com o total de R$ 7.170,46 (usuario, 23/11/2026: "o valor esta errado"). So troca enquanto o PNCP
  // tem a quantidade e o preco anotados; o valor do edital na lista acompanha
  {
    let manuais = {};
    try { manuais = JSON.parse(fs.readFileSync(path.join(DIR, 'descritivos-manuais.json'), 'utf8')); } catch { /* sem lista */ }
    for (const e of ficam) {
      const m = (manuais[e[C.path]] || {}).itens || {};
      for (const it of e[C.itens] || []) {
        const x = m[String(it[5])];
        if (!x || !x.valorEdital || +it[1] !== x.qtd || Math.abs(+it[2] - x.valor) > 0.005) continue;
        e[C.valorEstimado] = Math.round(+e[C.valorEstimado] + it[1] * (x.valorEdital - it[2]));
        console.log(`valor do edital · ${e[C.municipio]}/${e[C.uf]} ${e[C.edital]} · item ${it[5]}: R$ ${it[2]} no PNCP, R$ ${x.valorEdital} no edital`);
        it[2] = x.valorEdital;
      }
    }
  }
  // O dia da disputa, quando ela e depois do prazo das propostas (ver disputaDepoisDoPrazo)
  {
    if (dados.colunas.indexOf('disputa') < 0) { dados.colunas.push('disputa'); C.disputa = dados.colunas.length - 1; }
    const vistas = leVistas();
    for (const e of ficam) {
      while (e.length <= C.disputa) e.push('');
      const texto = ((desc.editais[e[C.path]] || {}).secoes || []).map(s => s.texto).join(' ');
      e[C.disputa] = disputaDepoisDoPrazo(texto, e[C.encerramento], (vistas[e[C.path]] || {}).ed, !!e[C.dataAlterada]) || '';
      if (e[C.disputa]) console.log(`disputa em outro dia · ${e[C.municipio]}/${e[C.uf]} ${e[C.edital]} · PNCP ${e[C.encerramento]}, ${e[C.disputa][1] === 'disputa' ? 'disputa' : 'sessao no edital'} ${e[C.disputa][0]}`);
    }
  }
  fs.writeFileSync(arqDados, JSON.stringify(dados), 'utf8');
  console.log(`docs/dados.json: ${ficam.length} editais`);
}
if (!mostra && (descLimpos || lotesMarcados)) {
  fs.writeFileSync(path.join(DIR, 'docs', 'descritivos.json'), JSON.stringify(desc), 'utf8');
  console.log('docs/descritivos.json: ' + descLimpos + ' descritivo(s) corrigido(s), ' + lotesMarcados + ' item(ns) com o lote confirmado');
}
