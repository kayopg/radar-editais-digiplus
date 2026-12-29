// Quebra o texto das secoes em UM DESCRITIVO POR ITEM, para o resumo sair em
// tabela como no edital: uma linha por item, com a especificacao inteira.
//
// Antes as secoes iam como texto corrido. O usuario mandou a pagina do edital
// de Salto/SP mostrando o que quer — uma tabela com item, codigo e o
// descritivo completo em cada linha ("VENTILADOR DE PAREDE, preto, 60 cm de
// diametro (minimo), movimento oscilante...") — e texto corrido nao e isso.
//
// Nao baixa nada: trabalha em cima do que o descritivos.mjs ja extraiu, usando
// o extraiDescritivo, que existe desde a primeira versao justamente para
// ancorar no rotulo curto da API e pegar a celula inteira do Termo de
// Referencia.
//
// Uso: node descritivo-por-item.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extraiDescritivo } from './paginas-uteis.mjs';
import { criaRevisor } from './ortografia.mjs';
import { arrumaInterrogacao, limpaTextoPncp } from './texto-pncp.mjs';
import { linhasDaTabelaLoteItem } from './lotes.mjs';
import { numerosNoEdital } from './numero-no-edital.mjs';

// ----------------------------------------- quando o rotulo ja e o descritivo
// Ha edital cuja tabela e so lista de preco, sem especificacao nenhuma: em
// Carmo do Rio Verde/GO a linha inteira do item e "54 904787 EXTRATOR DE SUCO
// 300 W 1/4CV 1750 RPM 220V - UNIDADE 12 406,2000 4.874,40". Nao ha texto para
// recortar, o item ficava sem descritivo e a regra de 23/09/2026 ("item sem
// descritivo sai") o tirava do radar. So que ali o ROTULO e a especificacao —
// potencia, motor, rotacao e tensao — e da para cotar com ele.
//
// Custava caro: 40 itens da casa por dia, R$ 5 milhoes, entre eles 279
// ar-condicionados de Santa Maria/RS. Decisao do usuario em 25/09/2026, depois
// de ver a conta: aproveitar o rotulo QUANDO ELE JA DIZ O SUFICIENTE.
//
// O catalogo do PNCP escreve "atributo: valor, atributo: valor" ("Aparelho Ar
// Condicionado tipo: split hi wall, capacidade refrigeracao: 12.000"), e a
// prefeitura costuma escrever tudo corrido com numeros. Entao servem os dois
// jeitos: dois pares "atributo: valor", ou quatro digitos. Abaixo disso fica
// como estava — "VENTILADOR OSCILANTE PAREDE DIAMETRO 50" nao da para cotar.
const rotuloServeDeDescritivo = s => {
  const t = String(s || '');
  if (t.length < 40) return false;
  const pares = (t.match(/\p{L}\s*:\s*[\p{L}\d]/gu) || []).length;
  const digitos = (t.match(/\d/g) || []).length;
  if (pares >= 2 || digitos >= 4) return true;
  // E o rotulo em FRASE CORRIDA, que nao tem nem pares nem numeros bastantes,
  // mas diz o que importa (28/09/2026): "Lavadora de roupas, com capacidade de
  // ate 11,5 kg, destinada a lavagem de roupas e tecidos" (Inaja/PR) e
  // "purificador de agua refrigerado ... bivolt. Com refil com tecnologia de
  // filtragem" (Marcelandia/MT). Precisa ser longo e trazer uma MEDIDA com
  // unidade ou duas caracteristicas de aparelho — "conforme termo de
  // referencia, capacidade conforme anexo" continua nao servindo.
  const medida = /\d+(?:[.,]\d+)?\s*(?:kg|l\b|litros?|w\b|watts?|v\b|volts?|btus?|cm|mm|polegadas?)/i.test(t);
  const caracteristicas = (t.match(/bivolt|refrigerad|inox|autom[áa]tic|frost\s*free|digital|inverter/gi) || []).length;
  // O rotulo curto, de 40 a 70 caracteres, serve quando traz a MEDIDA e uma
  // caracteristica do aparelho: "FREEZER VERTICAL FROST FREE CAPACIDADE MINIMA
  // 270 LITROS" (Ivoti/RS, item 3, 09/10/2026) — o edital nao descreve o item
  // em lugar nenhum, e o rotulo ja diz tipo, tecnologia e capacidade.
  if (t.length < 70) return medida && caracteristicas >= 1;
  return medida || caracteristicas >= 2;
};

// ------------------------------------------------------- rodape da folha
// O edital repete um rodape em todas as paginas, e quando o item atravessa a
// quebra de pagina esse rodape entra DENTRO do descritivo. Em Pelotas/RS
// (24/09/2026) o freezer terminava com "...expedida pelo INMETRO. 16 -
// DEPARTAMENTO DE COMPRAS GOVERNAMENTAIS - 43/75", e em tres outros itens o
// rodape caiu no meio da frase: "corpo interno e externo em aco 26 -
// DEPARTAMENTO DE COMPRAS GOVERNAMENTAIS - 44/75 inoxidavel".
//
// Quem denuncia e o CONTADOR DE PAGINAS: um mesmo denominador que aparece
// muitas vezes com o numerador mudando ("43/75", "44/75", "45/75"...) so pode
// ser paginacao. O rodape e entao o trecho identico que vem antes dele em
// todas as ocorrencias. Assim nao e preciso uma regra por prefeitura — o
// proprio documento diz qual e o seu rodape.
function achaRodape(texto) {
  const porDenominador = new Map();
  for (const m of texto.matchAll(/(?<![\d,./])(\d{1,3})\s*\/\s*(\d{2,4})(?![\d,./])/g)) {
    if (+m[1] > +m[2] || +m[1] < 1) continue;          // "43/75" e pagina, "75/43" nao
    if (!porDenominador.has(m[2])) porDenominador.set(m[2], []);
    porDenominador.get(m[2]).push(m);
  }
  let melhor = null;
  for (const [d, ms] of porDenominador) {
    // paginas diferentes, e nao a mesma fracao repetida ("1/2 CV" mil vezes)
    if (ms.length < 5 || new Set(ms.map(m => m[1])).size < 5) continue;
    if (!melhor || ms.length > melhor.ms.length) melhor = { d, ms };
  }
  if (!melhor) return null;
  const antes = melhor.ms.map(m => texto.slice(Math.max(0, m.index - 160), m.index));
  let n = 0;
  while (n < 160 && antes.every(a => a.length > n
    && a[a.length - 1 - n] === antes[0][antes[0].length - 1 - n])) n++;
  const cauda = antes[0].slice(antes[0].length - n);
  // precisa ser texto de verdade: numeracao de itens ("1/75", "2/75") daria
  // uma cauda de espaco e pontuacao, que casaria com qualquer coisa.
  if (n < 12 || !/\p{L}{4}/u.test(cauda)) return null;
  return { cauda, denominador: melhor.d };
}

// O rodape com o numero da pagina SOZINHO, sem o total que o achaRodape pede:
// "Edital de Pregao Eletronico 333/2026 (41688046) SEI 26.0.000056802-2 / pg.
// 11" (Porto Alegre/RS). E o trecho identico que vem antes de todas as
// ocorrencias de "pg. N" / "Pagina N" no texto (ja com os espacos colapsados).
// Sem pelo menos tres folhas, ou com "pg." solto no meio do texto, nao ha
// trecho comum de verdade e volta null.
const _rodapePg = new Map();
function rodapeDaPagina(plano) {
  if (_rodapePg.has(plano)) return _rodapePg.get(plano);
  const ms = [...plano.matchAll(/(?:P[áa]gina|p[áa]g\.?|pg\.)\s*\d{1,3}(?!\d)/gi)];
  let cauda = null;
  if (ms.length >= 3) {
    const antes = ms.map(m => plano.slice(Math.max(0, m.index - 160), m.index));
    let n = 0;
    while (n < 160 && antes.every(a => a.length > n && a[a.length - 1 - n] === antes[0][antes[0].length - 1 - n])) n++;
    const c = antes[0].slice(antes[0].length - n);
    if (n >= 12 && /\p{L}{4}/u.test(c)) cauda = c;
  }
  _rodapePg.set(plano, cauda);
  return cauda;
}

// O TIMBRE que se repete sem contador de pagina nenhum, que o achaRodape nao
// enxerga. O aviso de dispensa de Cascavel/PR traz sete vezes "Universidade
// Estadual do Oeste do Parana - UNIOESTE ... Minuta - Aviso de Dispensa_mala
// <n>", e ele caiu dentro da primeira linha do descritivo da cafeteira:
// "CAFETEIRA INDUSTRIAL ELETRICA 02 C <timbre> Aquecimento Sistema eletrico...".
//
// A ancora aqui e uma PALAVRA LONGA que se repete ("Universidade",
// "Padronizada"): em volta de todas as suas ocorrencias, o trecho identico e o
// timbre. Mesma ideia do rodape, so que o que se repete e a palavra, e nao o
// numero da pagina.
const MARCA_DE_TIMBRE = /lei\s+(?:federal|n)|decreto|minuta|processo\s*n|cnpj|prefeitura\s+municipal|munic[íi]pio\s+de|estado\s+d[eo]|universidade|hospital\s+universit[áa]rio|secretaria\s+municipal|governo\s+d[eo]|p[áa]gina\s*\d|c[âa]mara\s+municipal|autarquia|funda[çc][ãa]o\s+municipal|cep\s*\d{5}/i;

// Onde aparece o primeiro termo de produto da casa num texto ja normalizado, ou
// -1. A tabela vem do proprio varredura.mjs, lida do arquivo, como fazem o
// veta-pelo-descritivo.mjs e o audita-itens.mjs: duas copias divergiriam.
let _termosDaCasa = null;
const termosDaCasa = () => {
  if (_termosDaCasa) return _termosDaCasa;
  const f = fs.readFileSync(path.join(DIR, 'varredura.mjs'), 'utf8');
  const i = f.indexOf('const CAT = [');
  const cat = eval(f.slice(i, f.indexOf('\n];', i) + 3).replace('const CAT = ', ''));
  return (_termosDaCasa = cat.flatMap(([, termos]) => termos));
};
const termoDaCategoria = t => {
  let menor = -1;
  for (const termo of termosDaCasa()) {
    const k = t.indexOf(termo);
    if (k >= 0 && (menor === -1 || k < menor)) menor = k;
  }
  return menor;
};

function achaTimbre(texto) {
  const onde = new Map();
  for (const m of texto.matchAll(/\p{Lu}\p{L}{9,}/gu)) {
    const a = onde.get(m[0]);
    if (a) a.push(m.index); else onde.set(m[0], [m.index]);
  }
  const candidatas = [...onde].filter(([, pos]) => pos.length >= 4 && pos.length <= 200)
    .sort((a, b) => b[1].length - a[1].length).slice(0, 40);
  let melhor = null;
  for (const [palavra, pos] of candidatas) {
    const antes = pos.map(i => texto.slice(Math.max(0, i - 220), i));
    const depois = pos.map(i => texto.slice(i + palavra.length, i + palavra.length + 220));
    let a = 0;
    while (a < 220 && antes.every(s => s.length > a && s[s.length - 1 - a] === antes[0][antes[0].length - 1 - a])) a++;
    let b = 0;
    while (b < 220 && depois.every(s => s.length > b && s[b] === depois[0][b])) b++;
    const bloco = (antes[0].slice(antes[0].length - a) + palavra + depois[0].slice(0, b)).trim();
    // curto demais nao e timbre, e um pedaco de frase que o edital repete
    if (bloco.length < 60) continue;
    // E PRECISA CHEIRAR A PAPEL TIMBRADO. Sem esta trava o detector confundia
    // ESPECIFICACAO REPETIDA com timbre: num edital de ar-condicionado os
    // quatro itens trazem o mesmo texto ("Timer digital 24hs; Gas ecologico...")
    // mudando so os BTUs, o bloco comum ficava enorme e o "conserto" comia a
    // especificacao inteira dos quatro. Timbre fala de orgao e de lei; a
    // especificacao fala do produto.
    if (!MARCA_DE_TIMBRE.test(bloco)) continue;
    const peso = bloco.length * pos.length;
    if (!melhor || peso > melhor.peso) melhor = { bloco, vezes: pos.length, peso };
  }
  return melhor;
}

// Tira o rodape de dentro do descritivo — inteiro, ou o pedaco dele que sobrou
// quando o recorte do item comecou no meio da folha. O numero grudado na
// frente so sai quando e a QUANTIDADE do item: e a coluna da tabela que veio
// junto, e exigir que bata evita comer um "500" que fosse da especificacao.
function tiraRodapeRepetido(txt, r, qtd) {
  if (!r || !txt) return txt;
  const re = new RegExp('(?<![\\d,./])(\\d{1,3})\\s*/\\s*' + r.denominador + '(?![\\d,./])', 'g');
  const cortes = [];
  for (const m of txt.matchAll(re)) {
    const antes = txt.slice(0, m.index);
    let k = 0;
    while (k < r.cauda.length && antes.length > k
      && antes[antes.length - 1 - k] === r.cauda[r.cauda.length - 1 - k]) k++;
    if (k < 10) continue;                     // casou de raspao: e fracao, nao rodape
    let ini = antes.length - k;
    const q = /(?:^|\s)(\d{1,5})\s*$/.exec(txt.slice(0, ini));
    if (q && qtd && +q[1] === Math.round(+qtd)) ini = q.index + (/^\s/.test(q[0]) ? 1 : 0);
    cortes.push([ini, m.index + m[0].length]);
  }
  if (!cortes.length) return txt;
  let out = txt;
  for (const [a, b] of cortes.reverse()) out = out.slice(0, a) + ' ' + out.slice(b);
  return out.replace(/\s+/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
}

const DIR = path.dirname(fileURLToPath(import.meta.url));
const arquivo = path.join(DIR, 'docs', 'descritivos.json');
const base = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
const dados = JSON.parse(fs.readFileSync(path.join(DIR, 'docs', 'dados.json'), 'utf8'));
const C = dados.colunas.reduce((o, n, i) => (o[n] = i, o), {});
// Os itens do lote que a Digiplus nao cota (LT e ED) entram no dados.json pelo
// veta-pelo-descritivo.mjs, DEPOIS deste recorte. Rodando de novo — o robo
// refaz o recorte no fim do job quando o main muda no meio dele —, eles ja
// estavam la e passavam por itens do radar: as vias so do radar (a linha entre
// o numero e o preco, os completamentos) mexiam neles, e 36 itens mudavam numa
// segunda rodada (08/10/2026), a tubulacao de Joinville/SC com o texto da
// instalacao colado na frente. Aqui o radar e so o que cotamos, como na
// primeira rodada. Este arquivo so le o dados.json; nao grava.
for (const e of dados.editais) e[C.itens] = (e[C.itens] || []).filter(it => it[0] !== 'LT' && it[0] !== 'ED');

// A ancora e o rotulo curto da API, e ele quase nunca aparece inteiro no
// edital. O PNCP escreve "Fogao Industrial aplicacao: alimentacao e nutricao,
// caracteristicas adicionais: sem forno" — um cabecalho de produto seguido de
// pares campo: valor — enquanto o Termo de Referencia escreve "FOGAO
// INDUSTRIAL, em aco inoxidavel, 6 bocas...". Procurando a frase inteira nao
// casa nada: eram 93 de 336 itens.
//
// Entao a ancora encurta por etapas, da mais especifica para a mais generica, e
// para na primeira que aparece no texto. Encurtar demais e perigoso — "Fogao"
// sozinho casaria com a linha de outro fogao — por isso o piso e de tres
// palavras.
const ACENTOS = { 'á':'a','à':'a','â':'a','ã':'a','ä':'a','é':'e','è':'e','ê':'e','ë':'e',
  'í':'i','ì':'i','î':'i','ï':'i','ó':'o','ò':'o','ô':'o','õ':'o','ö':'o','ú':'u','ù':'u',
  'û':'u','ü':'u','ç':'c','ñ':'n' };
// Troca cada caractere por UM caractere: as posicoes no texto normalizado tem
// de bater com as do original, senao o recorte sai deslocado.
const normIgual = s => String(s ?? '').toLowerCase()
  .replace(/[^\x00-\x7f]/g, c => ACENTOS[c] || c);

// O preco unitario do item (e o total da linha, se vier) no FIM do texto:
// "...4.104,50 32.836,00", "... R$ 1.255,70 R$ 21.346,90". Sem preco, nada casa.
const precoNoFim = v => {
  if (!(+v > 0)) return /$^/;
  const [int, cent] = (+v).toFixed(2).split('.');
  return new RegExp('\\s+(?:R\\$\\s*)?(?<![\\d.,])' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + cent + '(?:\\d{2})?(?:\\s+(?:R\\$\\s*)?[\\d.]*\\d,\\d{2,4})?\\s*$');
};

// O preco do item seguido do comeco da linha seguinte da tabela: "...270cm de
// comprimento; 179,00 2 Un 09" (Sapiranga/RS, edital 79, item 1 — o lote 2, a
// unidade e a quantidade do ar-condicionado que vem depois). So com o preco do
// proprio item (14/10/2026).
const precoComLinhaSeguinte = v => {
  if (!(+v > 0)) return /$^/;
  const [int, cent] = (+v).toFixed(2).split('.');
  return new RegExp('\\s+(?:R\\$\\s*)?(?<![\\d.,])' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + cent
    + '\\s+\\d{1,3}\\s+(?:UN|UND|UNID)\\.?\\s+\\d{1,5}\\s*$', 'i');
};
// O nome do municipio como expressao que aceita a letra com ou sem acento, em
// maiusculas: "Paranavaí" casa "PARANAVAÍ" e "PARANAVAI".
const municipioEmMaiusculas = nome => String(nome || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  .replace(/A/g, '[AÁÀÂÃ]').replace(/E/g, '[EÉÊ]').replace(/I/g, '[IÍ]').replace(/O/g, '[OÓÔÕ]').replace(/U/g, '[UÚÜ]').replace(/C/g, '[CÇ]')
  .replace(/\s+/g, '\\s+');
// A letra com o acento desenhado AO LADO dela, como caractere de espacamento:
// "Pote^ncia", "mi´n.", "ventilac¸a~o" (Faxinal/PR, edital 50, item 57,
// 15/10/2026). So minuscula com o acento que o portugues usa nela.
const ACENTO_AO_LADO = { '^': '̂', '´': '́', '`': '̀', '~': '̃', '¸': '̧', '¨': '̈' };
const compoeAcentos = s => s.replace(/([a-z])([\^´`~¸¨])(?=[a-zà-ú])/g, (m, l, a) => {
  const c = (l + ACENTO_AO_LADO[a]).normalize('NFC');
  return /^[áéíóúâêôãõçàü]$/.test(c) ? c : m;
});

// O texto dito duas vezes, "A - B", em que um lado repete o outro: o rotulo
// da tabela cortado e a descricao inteira ("AR CONDICIONADO INVERTER 12.000
// BTUS - TIPO SPLIT ... COM FUNÇÕES, REFR - AR CONDICIONADO INVERTER 12.000
// BTUS - Tipo Split ... refrigerar ventilar...", Iguaraçu/PR), ou o nome com a
// descricao e a descricao de novo ("BEBEDOURO ELÉTRICO. Bedouro elétrico de
// mesa, ... 20 litros, - Bedouro elétrico de mesa, ... 20 litros.", Santo
// Cristo/RS). Fica o lado que contem o outro (06/10/2026).
function semRepeticao(t) {
  const chave = s => normIgual(s).replace(/[^a-z0-9]+/g, ' ').trim();
  for (const m of String(t).matchAll(/\s[-–—]\s/g)) {
    const a = t.slice(0, m.index), b = t.slice(m.index + m[0].length);
    const ka = chave(a), kb = chave(b).replace(/ item para ampla (?:concorrencia|participacao)$/, '');
    if (ka.length < 30 || kb.length < 30) continue;
    if (chave(b).startsWith(ka)) return b.trim();
    if (ka.endsWith(kb)) return a.replace(/[\s,;:]+$/, '').trim();
  }
  return t;
}

// A palavra que a LEITURA DA IMAGEM (OCR) estragou na tabela escaneada, trocada
// pela do rotulo do PNCP: "...(110 BAR); VASA () MÁXIMA: 405/440 L/H" vira
// "...(110 BAR); VASÃO MÁXIMA: ..." (Caarapo/MS, item 59, 09/10/2026 — o
// termo de referencia do mesmo edital escreve "VASÃO", e e isso que o rotulo
// traz). So o lixo que texto de verdade nao tem: parenteses vazios, letra
// grudada em "()" ou em "°" (o "N°" de numero fica), simbolo no meio da palavra
// ("F/\IX/\", "PEBOL!M"). E so quando as tres palavras de cada lado aparecem
// iguais no rotulo, uma vez so, com no maximo tres palavras entre elas — fora
// disso o descritivo fica como o edital escreveu. Nos itens de 05 a 08/10 isso
// trocou so este.
const ehLixoDeOcr = t => /^\(\)[.,;:]?$/.test(t) || /[A-Za-zÀ-ÿ]\(\)/.test(t)
  || (/[A-Za-zÀ-ÿ]\.?°/.test(t) && !/^[Nn]\.?°/.test(t)) || /[A-Za-zÀ-ÿ][\\|!{}][A-Za-zÀ-ÿ]/.test(t) || /\/\\/.test(t);
function consertaPeloRotulo(desc, rotulo, ANC = 3) {
  const D = String(desc).split(/\s+/).filter(Boolean);
  if (!D.some(ehLixoDeOcr)) return desc;
  const chave = s => normIgual(s).replace(/[^a-z0-9]/g, '');
  const R = limpaTextoPncp(rotulo).split(/\s+/).filter(Boolean);
  const nR = R.map(chave);
  const acha = (seq, de = 0) => {
    for (let j = de; j + seq.length <= nR.length; j++) if (seq.every((s, k) => nR[j + k] === s)) return j;
    return -1;
  };
  const out = D.slice();
  let trocou = false;
  for (let i = 0; i < D.length; i++) {
    if (!ehLixoDeOcr(D[i])) continue;
    // a palavra colada antes do lixo ("VASA" de "VASA ()") vai junto quando o rotulo nao a tem
    let a = i;
    if (a > 0 && !/[.,;:]$/.test(D[a - 1]) && chave(D[a - 1]) && acha([chave(D[a - 1])]) < 0) a--;
    const antes = D.slice(Math.max(0, a - ANC), a).map(chave).filter(Boolean);
    const depois = D.slice(i + 1, i + 1 + ANC).map(chave).filter(Boolean);
    if (antes.length < ANC || depois.length < ANC) continue;
    const ja = acha(antes);
    if (ja < 0 || acha(antes, ja + 1) >= 0) continue;
    const jd = acha(depois, ja + antes.length);
    const meio = jd < 0 ? [] : R.slice(ja + antes.length, jd);
    if (!meio.length || meio.length > 3 || meio.some(ehLixoDeOcr)) continue;
    const letras = D.slice(a, i + 1).join('').replace(/[^A-Za-zÀ-ÿ]/g, '');
    for (let k = a; k <= i; k++) out[k] = null;
    out[a] = meio.map(t => (letras && letras === letras.toUpperCase() ? t.toUpperCase() : t)).join(' ');
    trocou = true;
  }
  return trocou ? out.filter(x => x !== null).join(' ') : desc;
}

// Palavras que o PNCP poe na frente do nome e o edital nao usa: "Aparelho Ar
// Condicionado" no catalogo e "AR CONDICIONADO SPLIT" no termo de referencia.
// Enquanto a ancora comecava por "aparelho", nada casava.
const GENERICAS = /^(?:aparelho|equipamento|conjunto|kit|material|produto|item|maquina)\s+/i;

// A CLASSE do produto, com os sinonimos que o catalogo do PNCP e o edital usam
// um no lugar do outro: "Refrigerador Duplex" no PNCP e "Geladeira dupex" no
// edital, "Maquina Secar Roupa" e "Secadora de roupas", "Forno Microondas" e
// "Micro-ondas". A ordem importa: "lavadora de alta pressao" e lava-jato antes
// de ser lavadora de roupa, e "forno micro-ondas" e micro-ondas antes de ser
// forno.
const CLASSES = [
  ['lavajato', /^(?:(?:lavadora|maquina)\s+(?:de\s+)?alta\s+press|lava\s?jato)/],
  ['lavar', /^(?:(?:maquina\s+(?:de\s+|para\s+)?)?lavar\s+roupa|lavadora(?:\s+de)?\s+roupa|lavadora\s+automatica|tanquinho)/],
  ['secar', /^(?:(?:maquina\s+(?:de\s+|para\s+)?)?secar\s+roupa|secadora)/],
  ['microondas', /^(?:forno\s+(?:de\s+)?)?micro\s?ondas/],
  ['forno', /^forno\b/],
  ['refrigerador', /^(?:geladeira|refrigerador)\b/],
  ['freezer', /^(?:freezer|congelador)\b/],
  ['tv', /^(?:televisor|televisao)/],
  ['fogao', /^(?:fogao|cooktop)\b/],
  ['fritadeira', /^(?:fritadeira|air\s?fryer)\b/],
  ['espremedor', /^(?:espremedor|extrator\s+de\s+sucos?)\b/],
  ['arcondicionado', /^(?:ar\s+condicionado|condicionador de ar)\b/],
];
// Classe pelo comeco de um texto ja normalizado (sem acento, minusculo).
const classeDoInicio = s => {
  const t = String(s).replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [c, re] of CLASSES) if (re.test(t)) return c;
  // Sem sinonimo conhecido, vale a propria palavra: "liquidificador",
  // "chaleira", "espremedor". Cinco letras, para nao virar classe "de" ou "com".
  const w = t.match(/^[a-z]{5,}/);
  return w ? w[0] : null;
};
const classeDoRotulo = rotulo => classeDoInicio(normIgual(rotulo).replace(GENERICAS, ''));

// Capacidades escritas como numero: "1.044" e mil e quarenta e quatro, "1,8" e
// um e oito decimos.
const valorDe = x => String(/^\d{1,3}(?:\.\d{3})+$/.test(x) ? +x.replace(/\./g, '') : +x.replace(',', '.'));
// A capacidade do rotulo do PNCP: "capacidade: 17 a 18", "capacidade: 11".
const capacidadesDoRotulo = rotulo => {
  const s = new Set();
  for (const m of normIgual(rotulo).matchAll(/capacidade[^:,;]{0,20}:\s*(\d+(?:[.,]\d+)*)(?:\s*(?:a|-)\s*(\d+(?:[.,]\d+)*))?/g))
    for (const x of [m[1], m[2]]) if (x) s.add(valorDe(x));
  return s;
};
// A capacidade anunciada na cabeca da celula: "capacidade minima de 17 kg",
// "80 litros".
const capacidadesDoTexto = texto => {
  const s = new Set();
  const t = normIgual(texto);
  for (const m of t.matchAll(/capacidade[^0-9,;.]{0,30}?(\d+(?:[.,]\d+)*)/g)) s.add(valorDe(m[1]));
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)*)\s*(?:kg|l|lts?|litros?)\b/g)) s.add(valorDe(m[1]));
  return s;
};

function ancoraDe(plano, planoH, curto, vale = () => true) {
  // O catalogo cola os campos: "CATMAT: 619108.PDM: 13768.Tipo: Hi-WallModelo:
  // Split Inverter" (Jaraguari/MS), e o edital os separa. Sem a versao
  // descolada o ar-condicionado do item 4 nao achava a propria linha, e o
  // numero de outra linha levava para ele a especificacao de um bebedouro.
  // So quando o rotulo como veio nao casa nada: descolar muda o rotulo de quem
  // ja achava a linha, e a ancora mais curta passava a cair em outro lugar.
  const achado = ancoraDoRotulo(plano, planoH, curto, vale);
  if (achado) return achado;
  const descolado = curto.replace(/([a-zà-ÿ0-9.])([A-ZÀ-Ú][a-zà-ÿ])/g, '$1 $2')
    .replace(/([.:])(?=[A-Za-zÀ-ÿ])/g, '$1 ').replace(/\s+/g, ' ');
  return descolado !== curto ? ancoraDoRotulo(plano, planoH, descolado, vale) : null;
}

function ancoraDoRotulo(plano, planoH, curto, vale = () => true) {
  const tentativas = [curto];
  const antesDoCampo = curto.split(/\s+[A-Za-zÀ-ÿ]+:\s/)[0];
  if (antesDoCampo && antesDoCampo.length >= 6 && antesDoCampo !== curto) tentativas.push(antesDoCampo);
  const semGenerica = (antesDoCampo || curto).replace(GENERICAS, '');
  if (semGenerica.length >= 6 && !tentativas.includes(semGenerica)) tentativas.push(semGenerica);

  // Duas palavras entram desde que somem 12 caracteres: "ar condicionado" e
  // especifico o bastante, "de mesa" nao seria. O piso existia em tres palavras
  // e deixava de fora justamente os nomes curtos de produto.
  for (const base of [semGenerica, curto]) {
    const palavras = base.split(/\s+/);
    for (const n of [6, 4, 3, 2]) {
      if (palavras.length > n || (n === 2 && palavras.length === 2)) {
        // Prefixo que termina num travessao solto nao e nome: "DE AR-CONDICIONADO
        // -" casava so em "seis aparelhos de ar-condicionado -, razao pela qual",
        // no meio do estudo tecnico de Luz/MG, e a linha da tabela ficava sem marca.
        if (/^[-–—,;:.]+$/.test(palavras[n - 1])) continue;
        const t = palavras.slice(0, n).join(' ');
        if (t.length >= (n === 2 ? 12 : 6) && !tentativas.includes(t)) tentativas.push(t);
      }
    }
  }
  // O catalogo do PNCP cola o numero na unidade e o edital separa: "TANQUINHO
  // 10KG" contra "TANQUINHO 10 KG". Sem a variante com espaco o item 10 de
  // Apiai/SP nao marcava a propria linha, e o microondas do item 8 seguia por
  // cima dela levando junto o ventilador do 11.
  for (const t of [...tentativas]) {
    const comEspaco = t.replace(/(\d)([A-Za-z])/g, "$1 $2");
    if (comEspaco !== t && !tentativas.includes(comEspaco)) tentativas.push(comEspaco);
  }

  // Procura primeiro no texto como ele e; so se nada casar, tenta de novo com
  // o hifen valendo espaco.
  //
  // Monte Alto/SP escreve "Ar-condicionado Split Inverter 9.000 BTU/h" e o
  // catalogo do PNCP escreve "Ar Condicionado": sem a segunda passada os tres
  // aparelhos (9.000, 12.000 e 18.000) caiam no texto generico do Anexo II.
  //
  // Mas a segunda passada nao pode ser a primeira. Em Paranavai/PR o edital usa
  // as duas grafias — "Ar Condicionado, TIPO: Split Cassete" abre a linha e
  // "Ar-condicionado 48.000 btus" aparece de novo no meio dela — e marcar as
  // duas cortava a celula ao meio. Os dois planos tem o mesmo comprimento, entao
  // a posicao encontrada vale igual no texto original.
  for (const onde of [plano, planoH]) {
    for (const t of tentativas) {
      const a = normIgual(t).replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
      const exata = normIgual(t).replace(/\s+/g, ' ').trim();
      const alvo = onde === plano ? exata : a;
      if (alvo.length < 6) continue;
      // Vale a tentativa que casa em algum lugar FORA da pesquisa de precos: o
      // rotulo inteiro do catalogo aparece palavra por palavra na compra de outro
      // orgao, e o nome curto e que abre a linha do termo ("REFRESQUEIRA
      // INDUSTRIAL", item 11 de Ponta Grossa/PR, edital 13).
      for (let k = onde.indexOf(alvo); k >= 0; k = onde.indexOf(alvo, k + 1))
        if (vale(k)) return { ancora: alvo, plano: onde };
    }
  }
  return null;
  return '';
}

// Teto por item. Existe so para o ULTIMO item da tabela, que nao tem um proximo
// para fechar a celula.
// Estava em 2.200 e cortava a especificacao no meio da frase em 8 itens — o
// item 18 de Bueno Brandao/MG parava em "Decreto Federal n 5445 de 12/05/05. 8
// pratel". O usuario pediu o descritivo inteiro, ate o detalhe menos
// relevante, entao o teto sobe: ele so vale para o ULTIMO item da tabela, que
// nao tem um proximo para fechar a celula, e o corte de reserva por fim de
// linha continua valendo antes dele.
const TETO_ITEM = 6000;

// Corte de reserva, para quando o proximo item nao vira marca — porque o rotulo
// dele na API nao aparece com essas palavras no edital, e ai nao ha limite pela
// frente. Sobrou em 3 dos 545 descritivos, e os tres tinham a mesma assinatura:
// o fim da linha da tabela, "R$ unitario R$ total <numero do proximo item>".
//
//   "...tolerância. UN 1 R$ 1.005,52 R$ 1.005,52 6 Maca Veterinária - Estrutura"
//   "...,00 R$ 5,56 R$ 2.224,00 196 001.020.079 SACO PARA LIXO DOMESTICO"
//
// O segundo padrao pega a linha que comeca com numero do item + codigo de
// catalogo ("2 165.6.205"), que e como o edital de Salto/SP separa as linhas.
// O (?=\s|$) no fim e proposital: sem ele o padrao exigia um espaco depois e
// nao casava quando a sobra ficava no FIM do texto — era o caso de Salto/SP,
// que terminava em "...mínima, média e máxima. 2 165.6.205".
// O carimbo de assinatura CORTA a celula, em vez de anular o descritivo.
//
// Cada sistema carimba de um jeito proprio — um deles sai ate sem espaco
// ("StatusASSINADOOutrasinforma esCategoria") — e perseguir todos os formatos
// nao acaba. So que descartar o trecho inteiro por causa do carimbo custa o
// descritivo de itens cuja celula esta perfeita antes dele: em Ponta Grossa/PR
// a cafeteira do item 6 e o fogao do 12 traziam mil e setecentos caracteres de
// especificacao boa, seguidos do carimbo.
//
// Entao o carimbo entra no FIM_DE_LINHA, que corta ali, e o AINDA_SUJO fica
// como ultima defesa para o caso de ele aparecer no COMECO — quando nao ha
// celula a salvar e o item volta a mostrar a descricao do PNCP.
const CARIMBO = /\s*[A-Za-z]?(?:assinad[oa]|assinatura eletr[oô]nica|pp-signer|tramitado e assinado|confira as assinatura|documento assinado|verifique pelo QRCode|verificar a autenticidade)/i;
const AINDA_SUJO = /^.{0,80}(?:assinad[oa]|pp-signer|tramitado e assinado|confira as assinatura)/i;

const FIM_DE_LINHA = [
  CARIMBO,
  // Valor total e valor unitario GRUDADOS, que e como a tabela da UFPel
  // (Pelotas/RS) fecha a linha: "...Sem instalacao. 211.875,002.118,75 CNPJ".
  /\s[\d.]{1,12},\d{2}[\d.]{1,12},\d{2}(?=\s|$)/,
  // A pesquisa de precos que vem depois de cada linha no termo de referencia
  // do governo federal: tres fornecedores com CNPJ, razao social e o inciso da
  // IN 65/2021. E orcamento, nao especificacao do produto.
  /\s*CNPJ\s*[-–]\s*Raz\u00e3o\s*Social/i,
  /\s*Par\u00e2metro\s+Utilizado/i,
  /\s*(?:Painel de Pre\u00e7os|VALOR TOTAL M\u00c9DIO ESTIMADO|SOLICITA\u00c7\u00c3O DE COMPRA)/i,
  // A quantidade que vem antes dos precos sai junto: cortando no "R$", o "9" de
  // "...do item como 220V 9 R$ 9.386,05 R$ 84.474,45" ficava no fim da celula
  // (Paranavai/PR).
  /(?:\s\d{1,4}\s+(?:(?:UNIDADES?|UNID|UND|UN)\.?\s+)?)?R\$\s*[\d.,]+\s+R\$\s*[\d.,]+\s+\d{1,4}(?=\s|$)/,
  /\s\d{1,4}\s+\d{1,3}(?:\.\d{1,3}){2,}(?=\s|$)/,
  // "MINI SPLIT. 10 04 UND APARELHO AR CONDICIONADO..." — numero do item,
  // quantidade e unidade abrindo a linha seguinte, em Descalvado/SP.
  // Depois de palavra de MEDIDA o primeiro numero e o valor dela: "VENTILADOR
  // OSCILANTE PAREDE DIAMETRO 50 50 UN" e o de 50 cm, 50 unidades (Tupi
  // Paulista/SP, itens 120 e 121, 09/10/2026) — o corte deixava "...PAREDE
  // DIAMETRO", sem o tamanho, e o item saia por falta de descritivo, enquanto o
  // de teto da linha de baixo ficava.
  /(?<!\b(?:DI[AÂ]METRO|di[aâ]metro|Di[aâ]metro|TAMANHO|tamanho|Tamanho|CAPACIDADE|capacidade|Capacidade|POT[EÊ]NCIA|pot[eê]ncia|Pot[eê]ncia|ALTURA|altura|LARGURA|largura|COMPRIMENTO|comprimento|PROFUNDIDADE|profundidade|ESPESSURA|espessura|VOLUME|volume))\s\d{1,4}\s+\d{1,4}\s+(?:UND|UNID|UN|PCS|PC|CX|PAR|KG|LT)(?=\s|$)/,
  // A mesma virada de linha com a unidade na FRENTE: "...PELO FABRICANTE.
  // UNIDADE 04 09 BALCAO COZINHA EM ACO" fecha a batedeira do item 8 de Nova
  // Tebas/PR — unidade, quantidade, numero do proximo item e o nome dele em
  // caixa alta. Dentro de uma especificacao essa sequencia nao acontece.
  //
  // O nome do produto seguinte pode vir so com a inicial maiuscula: "...garantia
  // minima de fabrica de 12 meses. UND 3 5 Micro-ondas de bancada..." em Nova
  // Tebas/PR, onde o forno do item 4 levava o micro-ondas inteiro.
  /\s(?:UNIDADES?|UNID|UND|UN|Unidades?|Unid|Und|PCS?|CX|PAR|KG|LT)\.?\s+\d{1,4}\s+\d{1,4}\s+[A-Z\u00c0-\u00da](?:[A-Z\u00c0-\u00da]{2,}|[a-z\u00e0-\u00ff]{2,})/,
  // A virada de linha SEM unidade nenhuma: quantidade, numero do proximo item e
  // o nome dele em caixa alta com duas palavras. E como a planilha de Apiai/SP
  // separa as linhas — "...EMEIEF ELISA 1 12 VENTILADOR COLUNA 110/220 v" fecha
  // o tanquinho do item 10. Duas palavras em caixa alta, e nao uma, para nao
  // confundir com "tensao 220 110 VOLTS" no meio de uma especificacao.
  /\s\d{1,3}\s+\d{1,3}\s+[A-Z\u00c0-\u00da]{4,}\s+[A-Z\u00c0-\u00da]{3,}/,
  // Fonte com codificacao propria devolve o texto em letras soltas:
  // "& ¤ P D U D  1 D F L R Q D O  G H". Nao da para consertar, mas da para
  // nao arrastar o lixo para dentro do descritivo — corta onde comeca.
  /(?:\s\S){8,}(?=\s|$)/,
  // Fim da linha sem o numero do proximo item, que fica fora do teto:
  // "...+/- 5% de tolerância. UN 2 R$ 37.963,33 R$ 75.926," em Catanduva/SP.
  // Nao quando os dois precos estao inteiros e a descricao continua depois: e
  // como o termo de referencia de Bento Goncalves/RS monta a linha — titulo,
  // "UNIDADE 45 R$ 2.013,00 R$ 90.585,00" e so entao a especificacao detalhada,
  // que o corte aqui jogava fora, deixando o item so com o titulo.
  // So nessa forma: "UNIDADE" em caixa alta logo depois do titulo em caixa alta.
  // "220V. UNID 02 R$ 761,66 R$ 1.523,31" (Cubatao/SP) e "608748 Unidade 05 R$
  // 579,97 R$ 2.899,85" (Botucatu/SP) continuam fechando a linha.
  /\s(?:UNIDADES?|UNID|UND|UN|PCS|PC|CX|PAR|KG|LT)\.?\s+\d{1,4}\s+R\$(?!(?<=[A-ZÀ-Ú0-9\/]\s(?-i:UNIDADE)\s+\d{1,4}\s+R\$)\s*[\d.]+,\d{2}\s+(?:R\$\s*)+[\d.]+,\d{2}\s+(?-i:[A-ZÀ-Ú][a-zà-ÿ]))/i,
  // Linha que comeca com o numero do item e o codigo de catalogo GRUDADOS, sem
  // espaco: "...1080I E 1080P.0016248542CABO EXTENSOR TIPO: FLEXIVEL". E como
  // Sabinopolis/MG monta a tabela, e sem isto o item 15 vinha com o 16 dentro.
  // Oito digitos seguidos de maiuscula nao acontecem dentro de uma
  // especificacao — "1080P" tem quatro.
  /\d{8,}(?=[A-ZÀ-Ú])/,
  // O ULTIMO item da tabela nao tem um proximo para fechar a celula, e o
  // recorte segue para o corpo do edital. Estas palavras nao aparecem em
  // descritivo de produto — aparecem em clausula: em Paranapoema/PR o
  // frigobar seguia por "1.3. DO PROSPECTO 1.4.1. A licitante classificada
  // provisoriamente em primeiro lugar devera encaminhar ao pregoeiro...".
  // A negativa na frente existe porque estas palavras tambem aparecem DENTRO da
  // especificacao, citadas de passagem: "catalogo anexo com especificacao
  // tecnica do produto, mediante solicitacao do pregoeiro" fechava o item 15 de
  // Santa Maria/RS antes da potencia, da voltagem e do material. Clausula comeca
  // depois de ponto ou de artigo, nunca depois de "do", "ao", "pelo".
  // (menos o pedido de catalogo que o orgao poe em cada linha da tabela: "...
  // PRAZO DE GARANTIA. O LICITANTE ARREMATANTE DEVERA ENVIAR CATALOGO. UN 70
  // 3.041,7100" \u2014 o buffet de Porto Alegre/RS, edital 333, item 19, perdia a
  // frase que os outros itens do mesmo edital mantem, 08/10/2026)
  /(?<!\b(?:d[eoa]|ao|[\u00e0a]|pel[oa]|junto|perante|contra))\s(?:o |a |ao |pelo |pela )?(?:pregoeir[oa]|licitantes?\b(?!\s+arrematante\s+dever[\u00e1a]\s+enviar\s+cat[\u00e1a]logo)|desclassifica|fase de lances|assinatura do contrato|custo estimado|vedada a inclus)/i,
  // Depois da tabela costuma vir a minuta do contrato, e o ultimo item entrava
  // nela: a mesa de futmesa de Rio Bom/PR seguia por "de um lado, a PREFEITURA
  // DO MUNICIPIO DE RIO BOM - PR, pessoa juridica de direito publico...".
  // A parte do contrato citada como quem decide a especificacao nao fecha a
  // celula: "(conforme necessidade da contratante)" cortava o ar-condicionado
  // de Caxambu/MG no meio (22/09/2026). "A contratada devera..." continua
  // fechando. A rede eletrica dela tambem e especificacao: "ALIMENTACAO
  // ELETRICA EM TENSAO COMPATIVEL COM A REDE ELETRICA DA CONTRATANTE, PODENDO
  // SER 127 V, 220 V..." (Bento Goncalves/RS, edital 151, 23/09/2026).
  // (e quem fornece o ponto: "Ponto elétrico e hidráulico será por conta do
  // contratante", no climatizador de Aguas Frias/SC, 29/09/2026)
  /\s(?:pessoa jur[íi]dica de direito|de um lado,?\s+[ao]\s+PREFEITURA|CL[ÁA]USULA\s+(?:PRIMEIRA|SEGUNDA|[IVX]+)|(?<!(?:necessidade|crit[ée]rio|interesse|escolha|solicita[çc][ãa]o|demanda|rede\s+el[ée]trica|conta|cargo|responsabilidade)\s+d[ao]\s)CONTRATANTE\b|(?<!-\s*A\s)(?<!(?:Instala[çc][ãa]o|Montagem)\s*:\s*A\s+(?:empresa\s+)?)CONTRATADA\b|doravante denominad)/i
  ,
  // A CLAUSULA que abre o contrato, com o ordinal por extenso. O padrao antigo
  // so listava PRIMEIRA e SEGUNDA, e os itens 7 e 14 de Descalvado/SP — as
  // cortinas de ar — seguiam por "CLAUSULA SEXTA - DOS PAGAMENTOS 6.1. Os
  // pagamentos serao efetuados em ate 15 (quinze) dias..." ate o teto. O usuario
  // abriu o resumo e viu a clausula de pagamento no lugar da especificacao.
  /CL[\u00c1A]USULA\s+[A-ZÀ-Ú]{4,}/,
  // Numeracao de clausula: "5.1. A", "1.3. Natureza do objeto". Dentro de uma
  // especificacao a medida usa virgula (2,35 x 3,51), nunca ponto seguido de
  // ponto e maiuscula.
  // Nunca depois de dois-pontos: ali e VALOR de campo, "CONSUMO APROXIMADO DE
  // ENERGIA (KWH): 56.6. EFICIENCIA ENERGETICA: A+++" na geladeira do item 11
  // de Renascenca/PR, que parava no "(KWH)".
  /(?<!:)\s\d{1,2}\.\d{1,2}\.\s+[A-ZÀ-Ú]/,
  // Cabecalho do edital ou da tabela reaparecendo depois da celula.
  /PROCESSO ADMINISTRATIVO N/i,
  /ESTIMATIVA DO VALOR TOTAL/i,
  /DESCRI[\u00c7C][\u00c3A]O DOS PRODUTOS\s+ITEM/i,
  /Natureza do objeto|FUNDAMENTA[\u00c7C][\u00c3A]O\s+(?:DA|E)\b/i,
  // (e "3. FUNDAMENTOS DA CONTRATACAO A presente contratacao tem por
  // finalidade...", depois do ultimo item da tabela de Humaita/RS, a lavadora
  // de alta pressao do item 14, 08/10/2026 \u2014 o numero da secao sai junto)
  /\s(?:\d{1,2}\.\s+)?FUNDAMENTOS\s+DA\s+CONTRATA/i,
  // O modelo de proposta que vem depois da tabela: o item 7 de Lucas do Rio
  // Verde/MT seguia por "Local e data. Carimbo da Empresa/Assinatura do
  // responsavel *(Elaborar em Papel Timbrado)".
  /Carimbo da Empresa|Elaborar em Papel Timbrado|\sLocal e data\./i,
  // A clausula de composicao de preco, que fecha a especificacao do item 7 de
  // Lucas do Rio Verde/MT: "...tributos, encargos previdenciarios, fiscais e
  // comerciais incidentes, taxa de administracao, frete, seguro... 1.5 Os precos
  // ajustados nao sofrerao reajuste". A numeracao "1.5" sem o segundo ponto nao
  // e pega pelo padrao de clausula, entao vao os termos inteiros.
  /encargos previdenci[\u00e1a]rios|taxa de administra[\u00e7c][\u00e3a]o|n[\u00e3a]o sofrer[\u00e3a]o reajuste/i,
  // A clausula de vigencia, que fecha a especificacao em Trabiju/SP.
  /vig[\u00eae]ncia do Contrato ser[\u00e1a]|contados a partir da assinatura/i,
  /ser[\u00e1a] atestada a entrega|servidor designado pela administra/i
  ,
  // O formulario de proposta e o estudo tecnico, que vem logo depois da tabela
  // e nao descrevem produto nenhum: em Descalvado/SP a cortina de ar seguia por
  // "VALOR TOTAL DA PROPOSTA EM REAIS E POR EXTENSO", e em Itai/SP a cafeteira
  // por "5.1 Metodologia de Definicao das Quantidades e Memoria de Calculo".
  //
  // Sao termos inteiros, e nao a numeracao "5.1" sozinha: dentro de uma
  // especificacao "1.2 Litros" e medida, e cortar ali comeria o descritivo.
  /VALOR TOTAL DA PROPOSTA/i,
  /Metodologia de Defini[\u00e7c][\u00e3a]o/i,
  // "...garantia minima de 12 meses 5.2 Classificacao dos bens/servicos: ( x )
  // Comuns" fecha a tabela do termo de referencia em Diamante D'Oeste/PR.
  /(?:\s\d{1,2}\.\d{1,2}\.?)?\s*Classifica[\u00e7c][\u00e3a]o dos bens/i,
  // As notas depois da tabela, na outra copia do mesmo termo: "...garantia
  // minima de 12 meses Havendo qualquer discordancia entre a descricao e
  // unidade de medida do CATMAT..." (Diamante D'Oeste/PR).
  /\sHavendo qualquer discord[\u00e2a]ncia|\sOs bens objeto desta contrata[\u00e7c][\u00e3a]o s[\u00e3a]o/i,
  // E o modelo de proposta na terceira copia: "...garantia minima de 12 meses
  // VALIDADE DA PROPOSTA: Sessenta (60) dias".
  /\sVALIDADE DA PROPOSTA\s*:/i,
  // "DE MERCADO" tambem: o fogao do item 3 de Trabiju/SP seguia por "5.
  // LEVANTAMENTO DE MERCADO E JUSTIFICATIVA DA ESCOLHA DO TIPO DE SOLUCAO" e o
  // estudo tecnico inteiro, ate o teto.
  /LEVANTAMENTO D[OE] MERCADO|JUSTIFICATIVA DA ESCOLHA DO TIPO DE SOLU/i,
  // A distribuicao por campus e o cabecalho da planilha seguinte, em Bento
  // Goncalves/RS: "...IDEM AO ITEM 38 Campus demandante Quantidade 1. Campus
  // Alvorada..." e "ITEM CATMAT DESCRICAO UNIDADE QTD R$ UNIT ESTIMADO".
  /\sCampus demandante\b/i,
  /\sITEM\s+CATMAT\s+DESCRI[ÇC][ÃA]O/i,
  /ESTIMATIVA DE VALORES DA CONTRATA/i,
  /Mem[\u00f3o]ria de C[\u00e1a]lculo/i
  ,
  // A conclusao do estudo tecnico. Sem ela, o item 6 de Itai/SP trocava a
  // especificacao da cafeteira pela justificativa da compra — "Destinada ao
  // apoio das atividades escolares, atualmente o cafe e passado em panos" —,
  // que e o trecho vizinho e ficava mais comprido depois dos outros cortes.
  /\d\.?\s*CONCLUS[\u00c3A]O/i,
  /Diante do exposto/i,
  /esta Nutricionista Respons/i
  ,
  // O cabecalho da tabela reaparecendo: dali para baixo e a proxima pagina da
  // planilha, nao a continuacao desta celula.
  /Item\s+Especifica[\u00e7c][\u00e3a]o\s+Unidade/i,
  /Unidade\s+Pre[\u00e7c]o\s+M[\u00e1a]ximo/i,
  /Descri[\u00e7c][\u00e3a]o\s+do\s+(?:Objeto|Produto)\s+(?:Unidade|Quantidade|Und)/i,
  // "Item Descricao Quantidade Unidade" e o cabecalho do pedido de compra da
  // UFTM (Uberaba/MG). Sem ele o tripe do item 53 seguia pelo item 54 inteiro
  // — um monitor interativo de dois mil caracteres — e ainda pelo bloco de
  // assinaturas e pelo pedido seguinte.
  /\bItem\s+Descri[\u00e7c][\u00e3a]o\s+(?:Quantidade|Unidade|Und|Qtd)/i,
  // Volta ao clausulado do edital. O ultimo item de cada tabela nao tem um
  // proximo para fechar a celula e seguia ate o teto: o bebedouro do item 37 de
  // Santa Maria/RS levava junto a TV do 41, e a fritadeira do 8 de Vicosa/MG
  // ia parar na lousa interativa.
  /\s(?:Termo de Recebimento|requisitos estabelecidos neste documento|hor[\u00e1a]rio oficial de Bras[\u00edi]lia|Considerando as solu[\u00e7c][\u00f5o]es|contrata[\u00e7c][\u00e3a]o especifica)/i
  ,
  // Cabecalho do documento reaparecendo no rodape da pagina seguinte: o nome do
  // orgao, o CNPJ solto e o "Anexo ao Termo de Referencia" fechavam a celula do
  // item 37 de Santa Maria/RS com 3.300 caracteres de papel timbrado.
  /Anexo ao Termo de Refer[\u00eae]ncia/i,
  /\s\d{14}(?=\s)/
  ,
  // A TABELA DE PESQUISA DE PRECOS que o edital cola depois do item, com as
  // compras que outros orgaos ja fizeram. O bebedouro do item 1 de Vicosa/MG
  // (edital 218/2026) terminava a especificacao em "4 torneiras geladas" e
  // seguia por 500 caracteres de "Esfera UASG Nome UASG Forma Federal 160034 6\u00ba
  // BATALHAO DE POLICIA DO EXERCITO SISPP Fornecedor Ni Fornecedor Marca/modelo
  // Modalidade PRISMA COMERCIO DE MATERIAIS DE CONSTRUCAO LTDA...".
  //
  // So os cabecalhos com UASG e "Ni Fornecedor", que sao do painel de precos do
  // Compras.gov.br e nunca aparecem numa especificacao. "Marca/modelo" sozinho
  // NAO serve: e texto legitimo em "ADMITIDA MARCA/MODELO SIMILAR OU SUPERIOR"
  // (Pirajuba/MG) e em "Marca/Modelo de Referencia: Electrolux MEO44"
  // (Mercedes/PR), que ate ajuda a cotar.
  /\s(?:Esfera\s+UASG|Nome\s+UASG|Ni\s+Fornecedor)\b/i,
  // Cauda de formulario e de rodape. A especificacao do produto ja terminou; o
  // que vem depois e o campo em branco para preencher, o endereco de entrega,
  // o carimbo do sistema ou o cabecalho da folha seguinte.
  //
  // Linha de sublinhados e campo de formulario, nunca descricao: e assim que a
  // planilha de Santa Maria/RS separa a celula do preco ("______ _____ 15,00
  // 2.433,0000 29 Geladeira /").
  /\s_{4,}/,
  // "Local de Entrega (Quantidade):Belo Horizonte/MG (1)Grupo:G215" fecha cinco
  // celulas do edital de Belo Horizonte/MG.
  // Com dois pontos ou parentese logo depois, porque so ai e ROTULO de campo.
  // Solto, "local de entrega" e parte da frase — "devidamente instalado no local
  // de entrega" fecha a especificacao dos itens 4 e 44 de Mariopolis/PR.
  /(?:Local|Endere[\u00e7c]o)\s+de\s+Entrega\s*[:(]/i,
  // "VALOR TOTAL:" fecha a linha da planilha. O umidificador do item 7 de Lucas
  // do Rio Verde/MT seguia por "UND 30 VALOR TOTAL: 1.2 O fornecimento do
  // objeto...".
  /\sVALOR\s+TOTAL\s*:/i,
  // O cabecalho do LOTE seguinte, que e como a planilha de Londrina/PR vira a
  // linha: "...CADERNO TECNICO FNDE 2017 DO LOTE:128.132,26 12.00Unidade
  // GELADEIRA..." e "...110 volts.3437450Lote: 10 - Lote 10 - Preferencial
  // ME/EPP". Nao ha espaco antes do "Lote:", por isso o padrao nao pede um.
  /Lote:\s*\d{1,3}\s*-\s*Lote/i,
  /DO\s+LOTE\s*:/i,
  // O somatorio da planilha, colado no fim da ultima celula: o ventilador do
  // item 14 de Vicosa/MG terminava em "Baixo nivel de ruidoTOTAL216.421,6011.
  // Justificativa para o Parcelamento...". Dentro de uma especificacao a palavra
  // TOTAL nao vem seguida de numero.
  /[^A-Z\u00c0-\u00da]TOTAL\s*[\d.]{3,}/,
  // Volta ao clausulado: numero de clausula logo depois de um PONTO, e o artigo
  // seguido de palavra em minuscula. O ponto na frente e o que separa isto de
  // uma medida ("potencia 12.5 A de corrente" nao casa, porque antes do numero
  // ha letra e nao ponto). Fecha o ventilador do item 14 de Vicosa/MG, que
  // seguia por "11.2 A licitacao sera dividida em 48 itens", e o fogao do item 3
  // de Trabiju/SP, que seguia por "1.5 O prazo de vigencia do Contrato".
  /(?:[.)]\s*|\d\s+)\d{1,2}\.\d{1,2}\.?\s+(?:O|A|Os|As|No|Na|Em|Para|Cada|Fica|Nos|Nas|Ser[\u00e1\u00e3]o?|Dever[\u00e1\u00e3]o?)\s+[a-z\u00e0-\u00ff]/,
  // Cabecalho do artefato do Compras.gov.br colado na quantidade da linha:
  // "...Em Portugues; 100ESP-CTO.ATENCAO INTEGRAL A SAUDE S.RITATermo de
  // Referencia 45/2026Informacoes Basicas...". Corta no digito da quantidade,
  // e so quando o que vem depois e mesmo esse cabecalho — a olhada a frente
  // impede que um codigo de modelo seja confundido com ele.
  /\d{1,5}\s?(?=[A-Z\u00c0-\u00da]{3,}[-.][A-Z\u00c0-\u00da]{2,}[^a-z]{0,60}(?:Termo de Refer|Informa[\u00e7c][\u00f5o]es B))/,
  /\sInforma[\u00e7c][\u00f5o]es B[\u00e1a]sicas\s+N[\u00famu]mero do artefato/i,
  /\bGrupo\s*:\s*G\d{2,}/,
  // Rodape do modelo da AGU ("Atualizacao: DEZ/2025") e carimbo de versao do
  // Compras.gov.br ("(v 0.3) Status ASSINADO").
  /Atualiza[\u00e7c][\u00e3a]o\s*:\s*[A-Za-z]{3}\/\d{4}/,
  /\(v\s*\d+\.\d+/
  ,
  // O RODAPE da tabela, que e onde a celula do ultimo item termina de verdade.
  // O item 74 de Mariopolis/PR e o ultimo da planilha e seguia por "492,00
  // 3.936,00 Total dos Itens R$ 592.908,71 2. CONDICOES GERAIS 2.1 As propostas
  // deverao vir datados... 2.3 Na nota fiscal, os itens deverao estar com".
  /\s(?:Total\s+d[oa]s\s+[Ii]tens|Total\s+[Gg]eral\s+d[oa])/i,
  /\s(?:CONDI[\u00c7C][\u00d5O]ES\s+GERAIS|Condi[\u00e7c][\u00f5o]es\s+[Gg]erais)/
  ,
  // PULO DE PAGINA. O descritivos.mjs marca com "\u2016\u2016" o ponto em que duas folhas
  // NAO seguidas do edital ficaram lado a lado no texto. A celula que chega ali
  // nao continua na folha seguinte, porque a folha seguinte nao e a dela: em
  // Luz/MG o bebedouro seguia de "compativel com o fluxo de" direto para "de
  // apoio. Dessa forma, a aplicacao do saldo remanescente...", de outra pagina.
  /\s*\u2016\u2016/,
  // A clausula que vem depois da tabela, pelo titulo numerado: "2. VALIDADE DO
  // OBJETO: De no Minimo 12 (doze) meses..." fechava o ar condicionado de
  // Avare/SP, e "1. Validade da Proposta Minimo 60 (sessenta) Dias" a cortina de
  // ar de Barra do Garcas/MT.
  /\s\d{1,2}\.\s+(?:VALIDADE DO OBJETO|PRAZO DE VIG[\u00caE]NCIA|PRAZO E FORMA DE ENTREGA|PRAZO DE ENTREGA|CONDI[\u00c7C][\u00d5O]ES DE PAGAMENTO|Validade da Proposta)\b/i,
  // A pesquisa de precos de Nova Tebas/PR, colada depois de cada descricao:
  // "UND 3 450,87 R$ 405,98 R$ 500,00 R$ NAO COTADO NAO COTADO..." e o quadro
  // "Consolidacao dos precos cotados Menor Preco Media Mediana ... Desvio
  // Padrao". O mesmo quadro estatistico, com outro nome, em Chapadao do Sul/MS.
  /\s(?:R\$\s*)?N[\u00c3A]O COTADO/,
  /\s(?:Consolida[\u00e7c][\u00e3a]o dos pre[\u00e7c]os|Menor Pre[\u00e7c]o\s+M[\u00e9e]dia|Coeficiente de Varia[\u00e7c][\u00e3a]o|Desvio Padr[\u00e3a]o|M[\u00e9e]todo de c[\u00e1a]lculo adotado)/i,
  /\sITEM\s+\d{1,3}\s+VALORES\s/,
  // "COTA RESERVADA" abrindo o bloco seguinte da tabela, logo antes do
  // cabecalho repetido (Descalvado/SP).
  /\sCOTA\s+(?:RESERVADA|PRINCIPAL)(?=\s+Item\b)/i,
  // O rodape do modelo da AGU com o "Camara" perdido na virada, e o nome do
  // arquivo de onde saiu: "...BOMBA DE 3800LT/H Nacional de Modelos de Licitacoes
  // e Contratos da Consultoria-Geral da Unia 14.133, de 2021. Fonte:
  // 14-133-nov-25.docx"; e o total da cota com a declaracao do modelo de
  // proposta: "...(P.BR30) TOTAL COTA RESERVADA.....R$ Pela presente, declaro
  // inteira submissao aos preceitos legais" (Assis Chateaubriand/PR, 30/09/2026)
  /\s(?:C[âa]mara\s+)?Nacional\s+de\s+Modelos\s+de\s+Licita[çc][õo]es\s+e\s+Contratos/i,
  /\sFonte:\s*[\w.-]+\.docx?\b/i,
  /\sTOTAL(?:\s+[A-ZÀ-Ú]{2,}){0,3}\s*\.{4,}/,
  /\sPela\s+presente,?\s+declar/i,
  // A clausula numerada do edital depois do ultimo item da tabela: "...
  // PROFUNDIDADE 58CM - 8.1- A empresa fornecedora devera apresentar..." (Porto
  // Belo/SC, item 121, 05/10/2026)
  /\s\d{1,2}\.\d{1,2}(?:\.\d{1,2})?\s?-\s+(?:A|O|As|Os)\s+[a-zà-ú]/,
  // A unidade partida ("Un d") com as quantidades por secretaria e o preco:
  // "...do fabricante. Un d 02 05 07 R$2.761,00 R$19.32 7,00 (34) 3423-0100"
  // (Comendador Gomes/MG, 30/09/2026)
  /\sUn\s?d\s+(?:\d{1,4}\s+){1,4}R\$/,
  // Codigo de catalogo, unidade e quantidade fechando a linha: "...TENSAO: 220 V
  // 618525 UN 20", em Chapadao do Sul/MS.
  /\s\d{5,9}\s+(?:UNIDADES?|UNID|UND|UN)\.?\s+\d{1,4}(?=[\s,]|$)/,
  // O relatorio de pesquisa de precos colado depois da especificacao, em Ponta
  // Grossa/PR: "Consumo: 0,24 KW/H Fonte: Data: 04/12/2025 15:00 Modalidade:
  // Dispensa SRP: NAO..." e dezenas de fornecedores com CNPJ.
  /\sFonte:\s*(?:\S+\s+)?Data:|\sFonte:\s*(?::|https?:|www)|\sRelat[\u00f3o]rio gerado no dia|\*VENCEDOR\*|\sModalidade:\s*(?:Dispensa|Preg[\u00e3a]o)\b|\sCatMat:\s*\d{5,6}\s+-\s+\S/i,
  // A pesquisa de precos do pedido de compra da UFTM (Uberaba/MG), colada na
  // celula: "...MONDIAL DUAL FE-03 OU AGRATTO. 2 R$ 251,85 19/08/2026 0,0000%
  // R$ 251,85 289,87 ..." \u2014 quantidade, preco, data da cotacao e percentual.
  /\s(?:\d{1,4}\s+)?(?:R\$\s*)?[\d.]+,\d{2}\s+\d{2}\/\d{2}\/\d{4}\s+[\d.,]+%/,
  // E a outra copia do mesmo pedido, com o codigo e a natureza da despesa:
  // "...OU AGRATTO. CATMAT/CATSER: 617471 NDD: 344905212 2.00 UNIDADE 14".
  /\s*CATMAT\/CATSER:\s*\d+/,
  // Unidade e quantidade minima/maxima do registro de precos fechando a linha:
  // "...220V, 12.000 BTUS UN 1/10 R$ 2.499,00 02 Ar-condicionado" (Pinhal
  // Grande/RS), e a observacao sobre os precos logo depois da ultima linha.
  /\s(?:UNIDADES?|UNID|UND|UN)\.?\s+\d{1,4}\/\d{1,4}(?=\s+R\$|\s*$)/,
  /\sOBS:\s*Nos pre[çc]os propostos/i,
  // A legenda da foto que fecha cada linha em Ponta Grossa/PR; o que vem depois
  // e a linha seguinte ou, na ultima, "VALOR MAXIMO ESTIMADO R$ ... *Obs: Em
  // estudo de mercado... 6. LOCAIS DE REALIZACAO DOS SERVICOS".
  /\s*Imagem meramente ilustrativa\b/i,
  // O total do grupo depois da ultima linha: "...Garantia 12 meses. Unidade 180
  // VALOR TOTAL GRUPO 02 R$......" (Sao Paulo/SP, edital 1081), e o cabecalho
  // do grupo seguinte: "Grupo 02 - Eletrodomestico Item Objeto".
  /\sVALOR TOTAL (?:DO |DO\s+)?(?:GRUPO|LOTE)\b/i,
  /\sGrupo\s+\d{1,2}\s+-\s+[A-ZÀ-Ú][a-zà-ÿ]+\s+Item\b/,
  /\s(?:UNID\.?\s+\d{1,5}\s+)?LOTE\/GRUPO\s+\d{1,2}\s+[–-]/,
  // Unidade, preco unitario e quantidade com quatro casas e o total, fechando a
  // linha: "...CONTROLE REMOTO SEM FIO UN 3.193,9800 83,0000 265.100,3400"
  // (Minacu/GO), o codigo do catalogo antes deles ("IC BASE: 64517") e o total
  // geral depois da ultima linha.
  /\s*IC BASE:\s*\d{3,8}/,
  /\s(?:UNIDADES?|UNID\.?|UND|UN|PCT|CX|KG|PAR|JOGO)\s+[\d.]+,\d{4}\s+[\d.]+,\d{4}\s+[\d.]+,\d{2,4}(?=\s|$)/,
  /\sTotal\s+[\d.]{5,},\d{2}(?=\s|$)/,
  // O nome curto que fecha a descricao e a linha seguinte, com o numero de
  // quatro digitos e o codigo: "...CATALOGO DO PRODUTO. - - REFRIGERADOR
  // EXPOSITOR 0014 392706 - REFRIGERADOR EXPOSITOR" (Florianopolis/SC).
  /(?<=[.;A-ZÀ-Ú0-9)])\s+-\s+-\s+(?=[A-ZÀ-Ú]{3,})/,
  /\s\d{4}\s+\d{5,9}\s+-\s+[A-ZÀ-Ú]/,
  // Quantidade com tres casas, preco com quatro e o total: "...Garantia minima:
  // 12 meses. 1,000 7.601,2900 7.601,29" (Pinhalao/PR).
  /\s\d{1,6},\d{3}\s+[\d.]+,\d{4}\s+[\d.]+,\d{2}(?=\s|$)/,
  // Quantidade com quatro casas antes da unidade, e depois preco, total, cota,
  // CATMAT e a linha seguinte: "...Conformidade do INMETRO. 40,0000 UN
  // 3.426,2100 137.048,40 GERAL 627990 2 Geladeira Industrial" (Paranavai/PR).
  // E o quadro de quantitativos por secretaria do mesmo edital: "...com prato
  // giratorio. Un 2 Nao e possivel estimar...", "...Cor: Preta. Un 1 1 A definir
  // 36 Lavadora".
  /\s\d{1,6},\d{4}\s+(?:UN|UND|UNID|CX|PCT|KG|PAR|JG|CONJ)\b/,
  /(?<=[.;])\s+Un\s+\d{1,3}\s+(?:\d{1,3}\s|N[ãa]o\s|Semestral|Pedido|[ÁA] definir|Conforme|De acordo|-\s)/,
  // Os dois precos, o numero e a quantidade da linha seguinte e o nome em caixa
  // alta: "...1 espatula. 937,88 937,88 14 3 ABAJUR" (Mariopolis/PR).
  /\s[\d.]+,\d{2}\s+[\d.]+,\d{2}\s+\d{1,3}\s+\d{1,4}\s+[A-ZÀ-Ú]{4,}/,
  // Numero da linha seguinte e o codigo de cinco ou seis digitos, depois do fim
  // da frase ou do preco: "...especificacoes acima ou superior. 9 11139 Jogo de
  // mesa com 4 cadeiras" (Pinhal de Sao Bento/PR).
  /(?:(?<=[.;])|(?<=\d,\d{2}))\s+\d{1,3}\s+\d{5,6}\s+(?=[A-ZÀ-Ú][A-Za-zÀ-ÿ])/,
  // A nota geral que Avare/SP poe depois da tabela, do objeto e da ata.
  /\s*Os objetos dever[ãa]o ser de boa qualidade/i,
  // Unidade, quantidade e precos fechando a linha, e a seguinte abrindo com
  // numero, codigo e travessao: "...Coifa em aco inoxidavel (sob medida) Unidad
  // e 1 21.800,00 21.800,00 6 48335 - ULTRACONGELADOR" (Joinville/SC).
  /\s(?:Unidad\s?e|Unidade)\s+\d{1,4}\s+[\d.]+,\d{2}\s+[\d.]+,\d{2}\s+\d{1,3}\s+\d{4,6}\s+-\s/,
  // Tres precos seguidos sao planilha de cotacao, nunca especificacao:
  // "DEIONIZADOR DE AGUA 11 11 1.679,09 1.679,09 1.679,09..." (Chapadao do Sul/MS).
  /(?:\s\d{1,3}(?:\.\d{3})*,\d{2}){3}(?=\s|$)/,
  // A dotacao orcamentaria e as cotacoes do pedido de compra depois da
  // especificacao: "...do equipamento. Dotacao:Acesso: 1375 | Projeto: 1050"
  // (Sao Luiz Gonzaga/RS), e o total da planilha: "Total -> 200.602,85" (Jaraguari/MS).
  /\sDota[çc][ãa]o:\s*Acesso:|\sTotal\s*->\s*[\d.]+,\d{2}/i,
  // O titulo do anexo seguinte depois do fim da frase, as vezes com a rubrica
  // de quem assina antes: "...diferentes tipos de ambientes. GK ANEXO I-A
  // QUANTITATIVOS DO ORGAO GERENCIADOR" (Salto/SP).
  /(?<=[.;])(?:\s[A-Z]{2,3})?\s+(?:AP[ÊE]NDICE\s+DO\s+)?ANEXO\s+[IVX]{1,4}(?:\s*-\s*[A-Z])?\s+(?:[–-]\s+)?[A-ZÀ-Ú]{4,}/,
  // O rodape da planilha do SEI: "...Nbr- 14136/2012; 4823648 1 TOTAL MENSAL
  // ESTIMADO" (Sao Paulo/SP).
  /\sTOTAL MENSAL ESTIMADO/i,
  // Codigo, unidade, quantidade, numero da linha seguinte e o codigo 8720 da
  // planilha da Unicamp (Campinas/SP): "...SEM DECORACAO. 335114 Unidade 120 39
  // 8720 TABUA P/MANIPULACAO".
  /\s\d{5,9}\s+Unidade\s+\d{1,4}\s+\d{1,3}\s+\d{4}\s+[A-ZÀ-Ú]/,
  // O carimbo do protocolo do governo do Parana no pe da folha: "...tensao do
  // item como 220V GMS No 822/2026 Protocolo No. 25.999.934-0" (Paranavai/PR).
  /\sGMS\s+N[ºo°]\.?\s*\d+\/\d{4}/,
  // O formulario do Portal de Compras de Belo Horizonte/MG depois de cada item:
  // "...Selo Procel Tratamento Diferenciado: Tipo I - Participacao Exclusiva de
  // ME/EPP ... Intervalo Minimo entre Lances (%): 5,00".
  /\sTratamento Diferenciado:/,
  // "...voltagem 220V. 6 UN R$ 3.145,72 R$ 18.874,32 Total Geral R$ 25.916,43" (Luz/MG)
  /\sTotal\s+Geral\s+R\$/i,
  // Quantidade, unidade e a cota da linha: "...Garantia minima do fabricante de
  // 01 (um) ano. 75 UN COTA RESERVADA PARA ME, EPP OU MEI" (Avare/SP).
  /\s\d{1,4}\s+(?:UN|UND|UNID)\s+(?:R\$\s*[\d.]+,\d{2}\s+R\$\s*[\d.]+,\d{2}\s+)?COTA\s+(?:RESERVADA|PRINCIPAL)/,
  // Numero da linha seguinte e os dois codigos (CATMAT e o do sistema do
  // municipio) antes do nome: "...Imagem meramente ilustrativa 2) 121713 474330
  // Carrinho plataforma para transporte de cargas" (Ponta Grossa/PR), onde o
  // climatizador do item 8 levava o carrinho inteiro.
  /\s\d{1,3}[).]?\s+\d{5,9}\s+\d{5,9}\s+[A-ZÀ-Ú][A-Za-zÀ-ÿ]{2,}/,
  // A linha seguinte do catalogo de Jaraguari/MS: numero, nome em caixa alta e
  // "(CATJAR)" — "...classificacao A. 31 FURADEIRA IMPACTO (CATJAR) PDM: 7868".
  // Nunca a medida: "Profundidade: 46 CM 16 CADEIRA FIXA (CATJAR)" corta no 16.
  /\s\d{1,3}\s+(?!(?:CM|MM|M|KG|G|L|ML|W|V|KW|MW|HP|CV|PSI|RPM|UN|UND|POL|LB|BTU|BTUS|HZ|A|FL|MIN)\b)[A-ZÀ-Ú][A-ZÀ-Ú0-9 \-–'"./,]{3,80}\(CATJAR\)/,
  // A fonte do recurso depois da linha: "...Un - Unidade 18 Recursos: FUNDEB/
  // COMPLEMENTACAO VAAT" (Apiai/SP).
  /\sRecursos?:\s*(?:FUNDEB|PR[\u00d3O]PRIO|RECURSO|TESOURO|MDE|QSE|PNAE|VAAT)/i,
  // Lista de distribuicao por escola, depois da linha: "...cor branca CEMAE -
  // PINHEIROS 1 CEMEIEF DINA - ARACAIBA 1" (Apiai/SP).
  /\s(?:CEMAE|CEMEIEF|EMEIEF|EMEF|EMEI|CMEI)\s+[-\u2013]\s+[A-Z\u00c0-\u00da]/,
  // A justificativa do estudo tecnico, que repete o nome do item e segue pelas
  // escolas atendidas: "4) Freezer Horizontal 309 Litros As unidades CEMEIEF
  // Maria Garcia - Palmitalzinho ... nao foram contempladas no Processo" (Apiai/SP).
  // Mais comprida que a linha da tabela, ganhava dela no desempate e ia para o
  // resumo no lugar da especificacao do freezer e da maquina de lavar.
  /\sAs unidades\s+(?:CEMAE|CEMEIEF|CEMEI|EMEIEF|EMEF|EMEI|CMEI)\b/,
  // Quantidade, unidade, numero do proximo item e o nome dele em caixa alta:
  // "...instalacao estavel do equipamento. 1 Unidade 7 DOCA MOVEL DE CARGA" em
  // Joinville/SC, onde o ultracongelador do item 6 levava a doca inteira. Nao
  // depois de "com": "Unidade (UN) com 1 Unidade 5 MICROSCOPIO" e a abertura da
  // propria linha no modelo do Compras.gov.br.
  /(?<!\bcom)\s\d{1,4}\s+(?:Unidades?|UNIDADES?|Und|UND|Unid|UNID|UN)\.?\s+\d{1,3}\s+[A-Z\u00c0-\u00da]{3,}/,
  // A garantia da coluna ao lado e o numero do proximo item: "...CERTIFICACAO
  // INMETRO. 12 MESES 26 PROCESSADOR DE ALIMENTO" (Campinas/SP).
  /\s\d{1,2}\s+MESES\s+\d{1,3}\s+[A-Z\u00c0-\u00da]{4,}/,
  // O proximo item numerado com ponto e o titulo em caixa alta com travessao:
  // "...defeitos de fabricacao. 45. MICROONDAS (26 A 30L) \u2013 Aparelho novo"
  // (Vicosa/MG), onde o bebedouro do item 44 levava o micro-ondas e o
  // computador. Depois de fim de frase ou do preco da linha ("...fabricacao. 2
  // UNIDADE R$ 1.055,33 R$ 2.110,66 45. MICROONDAS"), para nao pegar uma lista
  // numerada dentro da especificacao.
  /(?:(?<=[.;])|(?<=\d,\d{2}))\s+\d{1,3}\.\s+[A-Z\u00c0-\u00da]{4,}[A-Z\u00c0-\u00da0-9 /()]*\s[\u2013-]\s/,
  // Titulo de ANEXO abrindo outra parte do edital. O ultimo item da tabela de
  // Salto/SP seguia por "ANEXO II Cidades do Ambito Regional" e a lista inteira
  // das regioes metropolitanas de Sao Paulo. So o titulo: "conforme anexo I" no
  // meio da frase nao e seguido de palavra com maiuscula.
  /\sANEXO\s+[IVX]{1,4}\s+(?=[A-Z\u00c0-\u00da][a-z\u00e0-\u00ff]|[A-Z\u00c0-\u00da]{4,}|\d{1,2}\s*[-\u2013.)])/,
  // Subtitulo numerado do proximo item: "3.2.2. Item 02: Bebedouro de Coluna",
  // em Valinhos/SP.
  /\s\d{1,2}(?:\.\d{1,2})+\.?\s+Item\s+\d{1,3}\s*:/i,
  // Fim de linha completo — unidade, quantidade, precos — seguido do numero e
  // do codigo de catalogo da linha seguinte e do nome dela: "...garantia minima
  // 12 meses. UNID 10 782,30 7.823,00 19 354608 Mesa branca em polipropileno",
  // em Nova Esperanca/PR. Sem o numero e o codigo depois, os mesmos valores
  // estao no MEIO da celula e saem sem cortar (VALORES_DA_LINHA).
  /\s(?:UNIDADES?|UNID|UND|UN)\.?\s+\d{1,4}\s+[\d.]+,\d{2}\s+[\d.]+,\d{2}\s+\d{1,3}\s+\d{5,6}\s+[A-ZÀ-Ú]/,
  /(?<=[.;])\s+\d{1,3}\s+\d{5,6}\s+[A-ZÀ-Ú][a-zà-ÿ]/,
  // Numero do item, quantidade com decimal e unidade abrindo a linha seguinte:
  // "...tensao: 127 v ou 220 v. 458,00 2.748,00 12 8,0 UND Bebedouro eletronico"
  // em Mariopolis/PR. Os itens 12, 45 e 58 nao sao do radar, entao nao viram
  // marca, e sem este corte a batedeira do item 11 levava os dois bebedouros e
  // o ar-condicionado do 44 levava purificador, armario e balcao de pia.
  /\s\d{1,3}\s+\d{1,4},\d{1,2}\s+(?:UNIDADES?|UNID|UND|UN)\.?\s+[A-ZÀ-Úa-zà-ÿ]/,
  // Numero do item, codigo de catalogo, quantidade e unidade: "...290 X 600 X
  // 680MM. 3.023,52 6.047,04 06 482244 2 UN FOGAO 05 BOCAS" em Renascenca/PR,
  // onde o fogao industrial do item 5 levava o fogao de cinco bocas do 6.
  /\s\d{1,3}\s+\d{4,9}\s+\d{1,5}\s+(?:UNIDADES?|UNID|UND|UN)\.?\s+[A-ZÀ-Ú]{3,}/
];

// O modelo da Advocacia-Geral da Uniao carimba todas as folhas com o mesmo
// cabecalho, em duas versoes no mesmo edital ("Modelo de Edital", "Modelo de
// Termo de Referencia"), e cai no meio da celula na virada: Governador
// Valadares/MG, Vicosa/MG, Botucatu/SP, Montes Claros/MG.
// O timbre da prefeitura que abre cada folha, do estado ate o telefone, caindo
// no meio da linha da tabela: "...ACESSORIOS: JARRA, TAMPA, PENEIRA, COPO;
// ESTADO DE SANTA CATARINA MUNICIPIO DE PORTO BELO SECRETARIA DA ADMINISTRACAO
// COMISSAO PERMANENTE DE LICITACOES “Porto Belo Capital Catarinense dos
// Transatlanticos” Centro Administrativo ... – Fone/Fax: 0**47 – 3369-4111
// COMPRIMENTO DO FIO 1M; BIVOLT..." (Porto Belo/SC, 05/10/2026). Sai o bloco, e
// as duas pontas da linha se emendam — cortar ali perdia o resto do item.
const CABECALHO_SECRETARIA = /\s(?:ESTADO\s+D[EO]\s+(?:[A-ZÀ-Ú]+\s+){1,3})?(?:(?:MUNIC[ÍI]PIO|PREFEITURA(?:\s+MUNICIPAL)?)\s+)?(?:DE\s+(?:[A-ZÀ-Ú]+\s+){1,4})?SECRETARIA\s+(?:MUNICIPAL\s+)?D[AE]\s+ADMINISTRA[ÇC][ÃA]O\b[\s\S]{0,400}?Fone(?:\/Fax)?:\s*[\d*()\s]{2,12}[–-]?\s*\d{4}-?\d{4}/g;

const CABECALHO_AGU = /\s*(?:UASG\s+\d{5,6}\s+)?C[\u00e2a]mara Nacional de Modelos de Licita[\u00e7c][\u00f5o]es e Contratos da Consultoria-Geral da Uni[\u00e3a]o\s+Modelo de[\s\S]{0,200}?Identidade visual pela Secretaria de Gest[\u00e3a]o e Inova[\u00e7c][\u00e3a]o(?:\s+Atualiza[\u00e7c][\u00e3a]o:\s*[A-Z]{3}\/\d{4}\.?)?(?:\s+\d{1,3}\s+de\s+\d{1,3})?/gi;

// O carimbo de assinatura e o cabecalho que o HU/USP (Sao Paulo/SP) repetem em
// cada folha, e que caem no meio da especificacao do controle remoto: "Documento
// assinado digitalmente - Por favor, verifique o HASH de autenticidade na pagina
// 96 deste documento. PREGAO ELETRONICO No 102150-369/2026 - HU/USP ... Pagina 24
// | 95 Aprovado pelo Parecer ... Edital de Pregao - Bens e Servicos - Lei no
// 14.133, de 2021". Sai antes do timbre, que levava so as pontas.
// A unidade da coluna da linha da tabela, e a medida que um numero escrito
// na especificacao leva depois dele (para nao confundir com o numero da folha).
// DEPURA_ITEM="trecho do rotulo" mostra as candidatas e a decisao desse item
const DEPURA_ITEM = process.env.DEPURA_ITEM || '';
const UNID_LINHA = '(?:UN|UND|Und|und|Un|Unid\\.?|UNID\\.?|Unidade|UNIDADE|Unidades|UNIDADES|PC|PÇ|PCT|CX|KIT|Kit|CJ|CJT|CONJ|JG|PAR|APARELHOS?)';
const MEDIDA = '(?:kg|g|mg|l|lt|litros?|ml|cm|mm|m|m2|m²|m3|w|watts?|v|volts?|kw|kwh|hz|btus?|rpm|bar|pol|polegadas?|pés|pas|p[áa]s|velocidades?|bocas?|portas?|queimadores?|x|a|e|ou)(?![a-zà-ÿ])';
// A celula que atravessa a virada de folha (ou que tem as colunas no meio da
// altura da linha): quantidade, unidade e precos da linha, o que sobra do
// rodape e do cabecalho da folha — so numero, sinal e telefone, nenhuma
// palavra — e a continuacao. Ver o uso no recorte por posicao.
// (com o codigo do catalogo antes, quando a tabela o traz: "ventilacao, 625431
// 34570 UN 1 R$ ...", Mercedes/PR)
// (e a quantidade com casas decimais: "UNIDADE 20,0000 3.115,0000 62.300,00",
// Pirajuba/MG)
const COLUNAS_DA_LINHA = '(?:\\s+\\d{5,7}){0,3}\\s(?:\\d{1,5}(?:,\\d{1,4})?\\s+' + UNID_LINHA + '|' + UNID_LINHA + '\\s+\\d{1,5}(?:,\\d{1,4})?)\\s+(?:R\\$\\s*)?[\\d.]*\\d,\\d{2,4}\\s+(?:R\\$\\s*)?[\\d.]*\\d,\\d{2,4}';
const SOBRA_DA_FOLHA = '(?:\\s+(?:[°ºª.,;:|–-]\\S{0,3}|\\d+\\/\\d+|\\(?\\d{2}\\)?[\\s-]?\\d{4,5}-\\d{4}|\\d{1,3}(?=\\s+(?:[°ºª.,;:|–(-]|\\d|(?!' + MEDIDA + ')[a-zà-ÿ]))))*';
// A frase que pede um numero ("...capacidade de atendimento de ate UNID. 5 R$ 3.460,93 R$
// 17.304,65 520 pessoas por hora", Vale Verde/RS, edital 7 republicado em 28/12/2026): o numero
// logo depois do preco e da frase, e nao da folha. So quando a palavra vem em seguida: em "...minima
// de 40 UN R$ ... 42 1,7 litros" (Sao Joao do Triunfo/PR) o 42 continua sendo o da folha.
const COSTURA_PEDE_NUMERO = new RegExp('(?<=\\s(?:at[ée]|aproximadamente|(?:[Mm][íi]nim[ao]|[Mm][áa]xim[ao])(?:\\s+de)?))' + COLUNAS_DA_LINHA + '\\s+(?=\\d{1,3}(?:\\.\\d{3}|\\d)?(?:,\\d+)?\\s+[a-zà-ÿ])', 'gu');
const COSTURA_MINUSCULA = new RegExp(COLUNAS_DA_LINHA + SOBRA_DA_FOLHA + '\\s+(?=[a-zà-ÿ]|\\d+(?:[.,]\\d+)?\\s*[a-zà-ÿ])', 'gu');
const COSTURA_ABERTA = new RegExp('(?<=[:,]|\\s(?:de|da|do|das|dos|e|ou|com|sem|em|para|por|a|o|as|os|ao))' + COLUNAS_DA_LINHA + SOBRA_DA_FOLHA + '\\s+(?=\\p{Lu}\\p{Ll})', 'gu');
// O cabecalho repetido: "Item", depois so palavra de titulo (maiuscula, traco,
// ponto, parenteses, pedaco curto de palavra partida como o "ade" de "Quantid
// ade") e fecha em "Total": "Item Descricao Unid. Quant . Media Total
// (unitaria) Media total" (Pariquera-Acu/SP), "Item Produto - Descricao
// Unidade - Descricao Quantid ade - Licitada Cotacao Maxima - Unitaria Cotacao
// Maxima - Total" (Pirajuba/MG).
const COSTURA_CABECALHO = new RegExp(COLUNAS_DA_LINHA + SOBRA_DA_FOLHA + '(?:\\s+“[^”]{1,40}”)?\\s+Item\\s+(?:(?:\\p{Lu}[\\p{L}.]*|[-–.]|\\(\\p{L}+\\)|\\p{Ll}{1,4})\\s+){2,25}?(?:Total|total|TOTAL)\\s+(?=\\p{L})', 'gu');
// E com o cabecalho da folha seguinte INTEIRO no meio, palavras e tudo, quando
// ele fecha na marca de pagina: "...split high wall, capacidade UNID. 10 R$
// 2.290,00 R$ 22.900,00 223560-9 ESTADO DE MATO GROSSO CAMARA MUNICIPAL DE
// CUIABA PREGAO ELETRONICO N.º 004/2026 Pagina 30 | 74 nominal de 12.000
// BTU/h..." (Cuiaba/MT, 22/09/2026). A marca explicita de pagina e o que
// garante que o miolo e cabecalho, e nao o item seguinte.
const COSTURA_PAGINA = new RegExp(COLUNAS_DA_LINHA + '(?:\\s+[\\d-]{4,14})?\\s[^]{0,260}?P[áa]gina\\s+\\d{1,3}\\s*(?:\\||de|/)\\s*\\d{1,3}\\s+(?=[a-zà-ÿ])', 'gu');
const CABECALHO_HASH = /\s*Documento assinado digitalmente\s*-\s*Por favor, verifique o HASH de autenticidade na p[áa]gina \d+ deste documento\.(?:\s*‖‖)?\s*(?:EDITAL\s*[-–]\s*)?PREG[ÃA]O ELETR[ÔO]NICO[\s\S]{0,400}?Lei n[ºo°] 14\.133, de 2021/g;
// O rodape do Licita Facil que fecha cada folha dos anexos, com a unidade e a
// quantidade da linha antes dele e o cabecalho da tabela depois, caindo no meio
// da celula: "...com duas torneiras em alavanca, com grande vazao, totalmente
// Unidade 2.870,68 6/35 508 - PLANILHA ORCAMENTARIA - PREGAO ELETR. - AQUISICAO E
// SERVICOS - NLLC - RVA - Licita Facil desmontaveis, sendo uma para agua...", "...1
// copo de liquidificador com UNID 5,0000 22/31 1164 - ETP - ESTUDO TECNICO
// PRELIMINAR - ... - RVA - Licita Facil Item Descricao Unid. Quant. tampa, 1
// lamina trituradora..." (Lima Duarte/MG, edital 63, 03/11/2026). Sai o bloco e
// as pontas se emendam. (No modelo de proposta o cabecalho tem a coluna da marca:
// "Item Descricao Unid. Quant. Marca Vlr. Unit. Vlr. Total".)
const RODAPE_LICITA_FACIL = /\s(?:(?:UNID|Unidade|UNIDADE|UN|UND|CJ)\.?\s+[\d.]+,\d{2,4}(?:\s+[\d.]+,\d{2,4}){0,2}\s+)?\d{1,3}\/\d{1,3}\s+\d{2,6}\s+-\s+[^]{0,300}?\s-\s+Licita\s+F[áa]cil\b(?:\s+Item\s+Descri[çc][ãa]o\s+Unid\.\s+Quant\.(?:\s+Marca)?(?:\s+Vlr\.\s+Unit\.\s+Vlr\.\s+Total)?)?/g;

// O QUE NAO E ESPECIFICACAO DENTRO DA CELULA, depois do corte.
//
// A tabela centraliza as outras colunas da linha na altura da celula, e o PDF
// escreve linha por linha: a unidade, a quantidade e os precos caem NO MEIO da
// descricao, e a descricao continua depois deles. Em Nova Esperanca/PR o fogao
// do item 15 saia "...baixa pressao; em ferro fundido UNID 8 1.832,97
// 14.663,76 30x30; bandeja coletora...". Cortar ali jogaria fora a segunda
// metade da especificacao; entao sai o grupo de valores e fica o resto.
const QTD_E_PRECOS_4 = /\s(\d{1,4})\s+([\d.]+,\d{4})\s+([\d.]+,\d{2})(?=\s)/g;
const numBr = s => +s.replace(/\./g, '').replace(',', '.');
const qtdOuEspecificacao = (m, q, u, tot) => {
  const T = numBr(tot), perto = (a, b) => Math.abs(a - b) <= Math.max(1, b * 0.01);
  if (perto(+q * numBr(u), T)) return ' ';
  // (ou o milhar do unitario, separado por espaco na leitura do PDF: "AR 4
  // 572,5000 18.290,00" e R$ 4.572,50 vezes 4 — Caarapó/MS, item 23)
  if (/^\d{3},/.test(u) && q.length <= 3) {
    const un = numBr(q + '.' + u), k = Math.round(T / un);
    if (k >= 1 && perto(k * un, T)) return ' ';
  }
  return ' ' + q + ' ';
};
const VALORES_DA_LINHA = [
  // Unidade, quantidade e os dois precos da coluna da direita, que caem no meio
  // da especificacao quando ela passa para a folha seguinte: "...Componentes
  // plasticos atoxicos, proprios para Unid. 01 3.049,56 3.049,56 contato com
  // alimentos" (Ponta Grossa/PR). Antes das outras, que levariam so os precos.
  /\s(?-i:Unid)\.?\s+\d{1,4}\s+[\d.]+,\d{2}\s+[\d.]+,\d{2}(?=\s)/g,
  // Unidade, quantidade e precos de quatro casas no meio da descricao, com a
  // contagem de folhas: "...ARMAZENAMENTO DE PRODUTOS UN 3 6.500,3200 19.500,9600
  // 5 de 16 TERMOLABEIS" (Florianopolis/SC).
  /\s(?:UN|UND|UNID)\s+[\d,]{1,8}\s+[\d.]+,\d{4}\s+[\d.]+,\d{4}(?:\s+\d{1,3}\s+de\s+\d{1,3})?(?=\s)/g,
  // Unidade, colunas numericas e os dois precos no meio da celula: "...ao redor
  // da Un 1 1 1 3.219,31 3.219,31 mesa central" (Nova Fatima/PR).
  /\s(?:Un|UN|Und|UND)\s+\d{1,4}(?:\s+\d{1,4}){0,3}\s+[\d.]+,\d{2}\s+[\d.]+,\d{2}(?=\s)/g,
  // Quantidade e precos de quatro casas no meio da celula: "Ar-condicionado
  // tipo Split Piso- 10 11.980,8333 119.808,33 Teto, com capacidade de 60.000
  // BTU/h" (Maquine/RS, 22/09/2026). O numero so sai junto quando e mesmo a
  // quantidade (vezes o unitario da o total): em "CAPACIDADE DE 100 6.140,0000
  // 122.800,00 LITROS" ele e da especificacao (Caarapó/MS, PE 35, 06/10/2026).
  QTD_E_PRECOS_4,
  // A unidade, a quantidade e os dois precos entre o titulo em caixa alta e a
  // especificacao: "...SPLIT HI-WALL - 12.000 BTU/H UNIDADE 72 R$ 2.013,00 R$ R$
  // 144.936,00 Aparelho de ar-condicionado..." (Bento Goncalves/RS). Vem antes
  // das outras, que levariam os precos e deixariam o "UNIDADE" solto no meio.
  /\s(?<=[A-ZÀ-Ú0-9\/]\s)UNIDADE\s+\d{1,4}\s+R\$\s*[\d.]+,\d{2}\s+(?:R\$\s*)+[\d.]+,\d{2}(?=\s+[A-ZÀ-Ú][a-zà-ÿ])/g,
  // "01 R$ 4.000,00 R$ 4.000,00" (Santo Antonio do Caiua/PR)
  // ... com a quantidade antes: "Diametro (mm): 1070 5 1 R$ 409,78 R$ 2.048,90"
  // (Sao Jose da Boa Vista/PR), onde o "5" ficava no meio da especificacao.
  /\s(?:\d{1,4}\s+)?\d{1,4}\s+R\$\s*[\d.]+,\d{2}\s+R\$\s*[\d.]+,\d{2}(?=[\s,.;]|$)/g,
  // Quantidade, unidade e precos — com os precos em branco, como nos modelos
  // de proposta: "04 UNID R$ 7.847,69" no meio do aparelho de Campina do Monte
  // Alegre/SP, "10 UN R$ 677,31 R$ 6.773,10" e "20 UN R$ R$" em Birigui/SP.
  // Como FIM de linha isto cortava a celula ao meio: a descricao continua
  // depois dos valores.
  // (e o contador da folha do anexo, que vem logo depois dos valores: "...
  // VOLTAGEM 03 UN R$ 814,50 R$ 2.443,50 1/5 110 V", Birigui/SP, edital 129 —
  // nao o "1/4 CV" da potencia)
  /\s\d{1,4}\s+(?:UNIDADES?|UNID|UND|UN|P[ÇC]S?|CX)\.?\s+R\$\s*(?:[\d.]+,\d{2,4})?(?:\s+R\$\s*(?:[\d.]+,\d{2})?)?(?:\s+\d{1,2}\/\d{1,2}(?![\d\/])(?!\s*(?:CV|HP|cv|hp|pol|")))?(?=[\s,.;:]|$)/g,
  // "1 UNID 450,00 450,00" (Nova Esperanca/PR)
  /\s\d{1,4}\s+(?:UNIDADES?|UNID|UND|UN)\.?\s+[\d.]+,\d{2}\s+[\d.]+,\d{2}(?=[\s,.;]|$)/g,
  // A unidade com inicial maiuscula, o preco com tres casas e o rodape do
  // departamento, no meio da celula: "...temperatura: minima 160°C - Unidade
  // 23 652,667 15.011,34 - DEPARTAMENTO DE COMPRAS GOVERNAMENTAIS - 49/75
  // maxima 280°C" (Pelotas/RS, edital 034, 23/09/2026).
  /\s(?-i:Unidade)\s+\d{1,5}\s+[\d.]+,\d{2,4}\s+[\d.]+,\d{2}(?:\s*[-–]\s*DEPARTAMENTO DE COMPRAS GOVERNAMENTAIS\s*[-–]\s*\d{1,3}\/\d{1,3})?(?=[\s,.;]|$)/g,
  // Preco unitario, quantidade, unidade e total no meio da frase: "Controle de
  // 1.150,00 2 UN 2.300,00 Temperatura: Ajustavel" (Ijui/RS, edital 141).
  /\s[\d.]+,\d{2}\s+\d{1,4}\s+(?:UNIDADES?|UNID|UND|UN)\.?\s+[\d.]+,\d{2}(?=[\s,.;]|$)/g,
  // Unidade, quantidades das duas colunas de cota, preco e o numero do proximo
  // item, no meio da celula: "EQUIPAMENTO COM UN 1 2 R$ 3.405,67 6 DIAMETRO
  // MINIMO DO ROTOR" (Bento Goncalves/RS, edital 151).
  /\s(?:UNIDADES?|UNID|UND|UN)\.?\s+\d{1,4}(?:\s+\d{1,4})?\s+R\$\s*[\d.]+,\d{2}(?:\s+\d{1,3})?(?=\s)/g,
  // Unidade, sequencial, preco, quantidade e total com quatro casas logo depois
  // do nome, antes da especificacao: "BEBEDOURO 2 TORNEIRAS 50 LITROS ACO INOX
  // Un 1 2.689,9300 5,0000 13.449,6500 Especificacao: ..." (Manhumirim/MG,
  // edital 029) — e a variante com o campo em branco, "Un 2 Marca e Modelo:".
  /\s(?-i:Un)\.?\s+\d{1,4}\s+(?:[\d.]+,\d{2,4}\s+){1,3}[\d.]+,\d{2,4}(?=\s)/g,
  /\s(?-i:Un)\.?\s+\d{1,4}\s+Marca e Modelo:(?=\s)/g,
  // "Unidade" e a quantidade da coluna ao lado caindo dentro da frase:
  // "...proposta com item que possua descricao Unidade 5 igual ou superior"
  // (Ervalia/MG, edital 52).
  /(?<=[a-zà-ÿ])\s(?-i:Unidade)\s+\d{1,4}\s+(?=[a-zà-ÿ])/g,
  // Unidade, quantidade, preco com o R$ depois: "UNIDADE 174 111,25 R$
  // 19.357,50", entre o nome e a descricao em Bento Goncalves/RS; "UND 3 450,87
  // R$ 405,98" na pesquisa de precos de Nova Tebas/PR.
  /\s(?:UNIDADES?|UNID|UND|UN)\.?\s+\d{1,4}\s+[\d.]+,\d{2,4}\s+R\$\s*(?:[\d.]+,\d{2})?(?=[\s,.;]|$)/g,
  // CNPJ solto, sem a palavra, que o timbre deixa para tras (Chapadao do Sul/MS).
  /\s*:?\s*\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g,
  // Preco da linha e numero da pagina no meio da frase, na virada de folha: "...
  // grade metalica de 227,93 1.367,58 13 de 15 protecao e suporte..." (Vicosa/MG).
  /\s[\d.]{1,9},\d{2}\s+[\d.]{1,12},\d{2}\s+\d{1,3}\s+de\s+\d{1,3}(?=\s)/g,
  /\s\d{1,3}\s+de\s+\d{1,3}(?=\s+(?:[A-ZÀ-Ú]|\d))/g,
  // O modelo da Advocacia-Geral da Uniao carimba todas as folhas com o mesmo
  // cabecalho, em duas versoes no mesmo edital ("Modelo de Edital", "Modelo de
  // Termo de Referencia"), e cai no meio da celula na virada: Governador
  // Valadares/MG, Vicosa/MG, Botucatu/SP, Montes Claros/MG.
  CABECALHO_AGU,
  // Com o numero do item logo depois: "...35 Litros UASG 90173 02 Especificacao
  // Tecnica:" (Sao Paulo/SP, edital 89).
  /\s*UASG\s+\d{5,6}(?:\s+\d{1,3})?(?=\s)/g,
  // Codigo, unidade e quantidade da coluna ao lado, no meio da celula: "...do
  // parque de climatizacao 390407 Unidade 15 hospitalar)" (Sao Paulo/SP, HU/USP).
  /\s\d{6}\s+Unidade\s+\d{1,4}(?=\s)/g,
  // Numero do item e codigo de catalogo, da coluna ao lado, no meio da
  // descricao: "...Tipo: Split , 4 440747 Modelo: Split Inverter" (Governador
  // Valadares/MG).
  /\s\d{1,3}\s+\d{6}(?=\s+[A-Z\u00c0-\u00da][a-z\u00e0-\u00ff])/g,
  // A unidade do catalogo e o numero da pagina, na virada de folha do termo de
  // referencia de Vicosa/MG: "...cloro livre 4 de 14 2 306105 Unidade (UN) com
  // 1 Unidade 1 e melhoria das caracteristicas...".
  /\s*Unidade\s*\(UN\)\s*com\s*\d+(?:\s+Unidade(?:\s+\d{1,3})?)?/g,
  // Quantidade, cota e unidade: "16 100% UN", "10 25% UN" (Jaraguari/MS)
  /\s\d{1,4}\s+\d{1,3}%\s+UN\b/g,
  // Quantidade e participacao: "5 Exclusivo ME/EPP" (Pompeia/SP)
  /\s\d{1,4}\s+(?:Exclusivo|Ampla Concorr[êe]ncia|Cota Reservada)\s+ME\/EPP\b/gi,
  // Quantidade e precos no meio da frase, depois de virgula: "...gas
  // refrigerante R-32 ou R-410A, 5 2.840,00 14.200,00 alimentacao eletrica
  // 220 V" (Pompeia/SP), onde a celula atravessa a virada de folha.
  /(?<=[a-zà-ÿ,;])\s\d{1,4}\s+[\d.]{1,9},\d{2}\s+[\d.]{1,12},\d{2}(?=\s+[a-zà-ÿ])/g,
  // Preco e quantidade no meio de texto em caixa alta: "...CLASSIFICACAO DE
  // EFICIENCIA ENERGETICA 3.759,48 45 CONFORME LEGISLACAO VIGENTE" (Trabiju/SP).
  /(?<=[A-ZÀ-Ú])\s[\d.]{1,9},\d{2}\s+\d{1,4}(?=\s+[A-ZÀ-Ú]{3,})/g,
  // Rodape do relatorio do Compras Web: "Fiorilli Software - (Compras Web
  // (9.50.29.2994)) 28/08/2026 14:44 Usuario: FULANO" (Jaraguari/MS)
  /\s*Fiorilli Software[\s\S]{0,80}?Usu[áa]rio:\s*(?:[A-ZÀ-Ú]+\s?)+/g,
  // Cabecalho de impressao do SEI: "01/09/2026, 08:12 SEI/PMJ - 30646472 -
  // Edital https://sei.joinville...acao_retorno=procedi… 12/34" (Joinville/SC)
  /\s*\d{2}\/\d{2}\/\d{4},\s*\d{2}:\d{2}\s+SEI\/[A-Z]+\s*-\s*\d+\s*-\s*[^h]{0,40}https?:\/\/\S+(?:\s+\d{1,3}\/\d{1,3})?/g,
  // "UNID 8 1.832,97 14.663,76" (Nova Esperanca/PR), "UN 2 1.418,60 2.837,20"
  // (Saudade do Iguacu/PR)
  /\s(?:UNIDADES?|UNID|UND|UN)\.?\s+\d{1,4}(?:,\d{2})?\s+(?:R\$\s*)?[\d.]+,\d{2,4}\s+(?:R\$\s*)?[\d.]+,\d{2}(?=[\s,.;]|$)/g,
  // "3,00 UNIDADE 36.714,71 110.144,13" (Pinhal de Sao Bento/PR)
  /\s\d{1,4},\d{2}\s+(?:UNIDADES?|UNID|UND|UN)\.?\s+(?:R\$\s*)?[\d.]+,\d{2,4}\s+(?:R\$\s*)?[\d.]+,\d{2}(?=[\s,.;]|$)/g,
  // Preco unitario e total soltos antes do timbre ou no fim: "...fixacao em
  // parede. 227,93 1.367,58 Camara Nacional de Modelos" (Vicosa/MG).
  /\s[\d.]{1,9},\d{2}\s+[\d.]{1,12},\d{2}(?=\s+[A-Z\u00c0-\u00da]|\s*$)/g,
  // ... e no meio da frase, entre duas palavras: "altura do 499,50 7.492,50
  // encosto: 77cm" (Mariopolis/PR). Seguido de unidade de medida e medida, e
  // fica: "45,50 60,00 cm".
  /(?<=[a-z\u00e0-\u00ff])\s[\d.]{1,9},\d{2}\s+[\d.]{1,12},\d{2}(?=\s+(?!(?:cm|mm|m|kg|g|l|ml|w|v|kw|kva|x|a|hz|mts?|litros?)\b)[a-z\u00e0-\u00ff])/g,
  // Preco unitario e total sozinhos entre duas palavras, onde a coluna dos
  // precos se intercala com a da especificacao: "...garantia 12 meses, 1.820,00
  // 9.100,00 capacidade total 239l" (Mariopolis/PR), "...Multilaminado 512,19
  // 20.487,60 - Tipo Base" (Jaraguari/MS). So valor com cara de preco \u2014 tres
  // digitos ou milhar \u2014 para nao levar medida como "3,82 M". Depois das regras
  // com unidade e quantidade, que levam a linha inteira: antes delas, "1 UNID
  // 949,45 949,45" perdia so os precos e o "1 UNID" ficava (Nova Esperanca/PR).
  /(?<=[A-Za-z\u00c0-\u00ff,;])\s(?:\d{1,3}(?:\.\d{3})+|\d{3}),\d{2}\s+(?:\d{1,3}(?:\.\d{3})+|\d{3}),\d{2}(?=\s+(?:[a-z\u00e0-\u00ff(]|-\s))/g,
  // Linha de preencher do formulario: "\u23af\u23af\u23af\u23af\u23af\u23af" (Pinhal de Sao Bento/PR).
  /\s*[\u23af\u2500\u2501_]{4,}/g,
  // Carimbo de assinatura do 1Doc, inteiro ou nos pedacos em que a margem
  // vertical cai no meio da linha: "Assinado por 3 pessoas: FULANO, BELTRANO e
  // + 1. Para verificar a validade das assinaturas, acesse
  // https://....1doc.com.br/verificacao/XXXX e informe o codigo XXXX".
  /\s*Assinado por \d+ pessoas?:[\s\S]{0,700}?informe o c[\u00f3o]digo\s+[\w-]+/gi,
  /,?\s*(?:[A-Z\u00c0-\u00da][A-Z\u00c0-\u00da'\u2019.\-]*(?:\s+(?:e\s+\+\s*\d+\.?|e\s+)?|\s*,\s*)){2,}(?=Para verificar a validade)/g,
  /\s*Para verificar a validade das assinaturas,?\s*/gi,
  /,?\s*acesse\s+https?:\/\/\S+\s+e\s+informe o c[\u00f3o]digo\s+[\w-]+/gi
];

// O cabecalho da tabela numa fonte que troca cada letra pela seguinte, colado
// no fim da celula com a unidade e a quantidade: "...REGISTRO INMETRO. UND 10 -
// - A upubmAftujnbepAA NA jufnA eftdsj\u00e8\u00e4pA voeA rouA" e "total estimado",
// "item", "descri\u00e7\u00e3o", "und", "qtd" (Firminopolis/GO, 29/09/2026). Duas palavras
// diferentes dessas, desfeitas, e o texto e cabecalho: corta ali e leva a
// unidade junto.
const PALAVRAS_DO_CABECALHO = new Set(['total', 'estimado', 'item', 'descricao', 'und', 'qtd', 'valor', 'unitario', 'quantidade', 'unidade']);
const desloca = w => [...w].map(c => String.fromCharCode(c.charCodeAt(0) - 1)).join('').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Onde comeca o cabecalho cifrado no texto, ou -1.
const achaCifrado = t => {
  const achados = [...t.matchAll(/[a-z\u00e0-\u00ff]{3,}/g)].filter(m => PALAVRAS_DO_CABECALHO.has(desloca(m[0])));
  return new Set(achados.map(m => desloca(m[0]))).size < 2 ? -1 : achados[0].index;
};
export function tiraCabecalhoCifrado(t) {
  let i = achaCifrado(t);
  if (i < 0) return t;
  while (i > 0 && !/\s/.test(t[i - 1])) i--;
  return t.slice(0, i).replace(/\s+(?:UNIDADES?|UNID|UND|UN)\.?\s+\d{1,5}(?:\s*[-\u2013]+)*(?:\s+[A-Z])?\s*$/i, '').trim();
}

// O TIMBRE de cada edital, aprendido do proprio edital.
//
// Perseguir o cabecalho de cada prefeitura com uma expressao nao acaba: "AVENIDA
// SAO JOAO No 415 \u2013 CENTRO \u2013 CEP: 87.730-100 \u2013 SANTO ANTONIO DO CAIUA-PR
// DISPENSA ELETRONICA No 30/2026 PARANA DEPARTAMENTO DE LICITACAO SITE:",
// "Praca Juca Novaes, n\u00b0 1.169 \u2013 Centro \u2013 CEP 18.705-023 \u2013 Avare/SP",
// "Estado de Sao Paulo Ladeira Manoel Augusto, 92, Apiai"... Mas o timbre tem uma
// propriedade que a especificacao nao tem: REPETE-SE igual em toda folha, e
// traz endereco, CEP, site, CNPJ, numero de pagina ou carimbo.
//
// Entao: sequencias de oito palavras que aparecem tres vezes ou mais no texto do
// edital e contem um desses sinais sao semente; cada semente cresce para os
// lados enquanto as ocorrencias concordam (e ai para, porque o texto da folha em
// volta muda de pagina para pagina); o que sai e o timbre inteiro, e ele e
// tirado de dentro das celulas. Numero vira "#", para que "2 de 25" e "3 de 25"
// sejam a mesma coisa.
//
// So sinal FORTE, que nao aparece em especificacao. "Fone" sozinho casava a
// "entrada de fone externo" da camera de Vicosa/MG, "# de #" casava qualquer
// faixa de medida, e "secretaria" esta no objeto de todo edital: com eles o
// detector tomava por timbre a tabela de itens que o termo de referencia repete,
// e comia o comeco do liquidificador de Diamante D'Oeste/PR.
//
// Telefone e CEP pedem o numero FORMATADO, em dois grupos pelo menos: "AO
// FONE. 40 UN" \u2014 o fone de ouvido de Birigui/SP, com a quantidade logo depois \u2014
// vira "fone #" sem a pontuacao, e com o sinal frouxo a linha inteira do item,
// que a tabela repete, foi tomada por timbre e apagada.
const SINAL_DE_TIMBRE = /\bcep\s*#\s*#|\bcnpj\b|\bhttps?\b|\bwww\b|\bp[\u00e1a]gina\s*# de #|\b(?:fones?|telefone|tel|pabx)\s*#\s*#|\be-?mail\b|c[\u00e2a]mara nacional de modelos|identidade visual pela|assinado por #|\b1doc\b|verificar a validade|\b(?:rua|avenida|pra[\u00e7c]a|ladeira|rodovia|alameda)\s+(?:\S+\s+){1,5}(?:n\s*[\u00bao]?\s*)?#|\bbairro\b.{0,40}\bcep\b/i;
const SINAIS_DE_TIMBRE = /\bcep\s*#\s*#|\bcnpj\b|\bhttps?\b|\bwww\b|\bp[\u00e1a]gina\s*# de #|\b(?:fones?|telefone|tel|pabx)\s*#\s*#|\be-?mail\b|c[\u00e2a]mara nacional de modelos|identidade visual pela|assinado por #|\b1doc\b|verificar a validade|\b(?:rua|avenida|pra[\u00e7c]a|ladeira|rodovia|alameda)\b|\bbairro\b|prefeitura|munic[\u00edi]pio de|estado d[eo]\b/gi;
const TAM_SEMENTE = 8;
const PESQUISA = /\b(?:fonte|modalidade|relat[óo]rio|raz[ãa]o|mediana|fornecedor|vencedor|cotado|consolida[çc][ãa]o)\b/;

// O CABECALHO da tabela tambem se repete a cada folha e cai no meio da celula
// que atravessa a virada: "Exclusivo ME/EPP ITEM OBJETO / DESCRICAO QUANTI DADE
// VALOR UNITARIO VALOR TOTAL PARTICIPA CAO" no ar condicionado de Pompeia/SP.
// Nao traz sinal de timbre, mas e feito quase so destas palavras.
const DO_CABECALHO = new Set(('item itens objeto descricao descrição especificacao especificação ' +
  'especificacoes especificações minimas mínimas minima mínima produtos produto quantidade quant ' +
  'quanti dade qtd qtde unid unidade und un valor valores unitario unitário total r marca modelo ' +
  'codigo código catmat catser lote participacao participação participa cao ção exclusivo cota ' +
  'reservada principal preco preço maximo máximo estimado ref referencia referência me epp dos das ' +
  'do da de #').split(' '));
const FORTES_DE_CABECALHO = /\b(?:valor|unit[aá]rio|quantidade|quant|qtde?|descri[cç][aã]o|especifica[cç](?:[aã]o|[oõ]es))\b/g;
const ehCabecalho = chave => {
  const ws = chave.split(' ');
  const dele = ws.filter(w => DO_CABECALHO.has(w)).length;
  return dele >= 7 && (chave.match(FORTES_DE_CABECALHO) || []).length >= 2;
};
const tokensDe = t => {
  const out = [];
  for (const m of String(t).matchAll(/[\p{L}\p{N}]+/gu)) {
    out.push({ n: m[0].toLowerCase().replace(/\d+/g, '#'), i: m.index, f: m.index + m[0].length });
  }
  return out;
};
function timbresDoEdital(texto) {
  const toks = tokensDe(texto);
  const N = toks.length;
  const onde = new Map();
  for (let k = 0; k + TAM_SEMENTE <= N; k++) {
    let chave = toks[k].n;
    for (let j = 1; j < TAM_SEMENTE; j++) chave += ' ' + toks[k + j].n;
    if (!onde.has(chave)) onde.set(chave, []);
    onde.get(chave).push(k);
  }
  const timbres = new Map();
  const cobertos = new Set();
  for (const [chave, pos] of onde) {
    const cabecalho = !SINAL_DE_TIMBRE.test(chave) && ehCabecalho(chave);
    if (pos.length < 3 || !(SINAL_DE_TIMBRE.test(chave) || cabecalho)) continue;
    // Modelo de pesquisa de precos nao e timbre, mesmo com endereco de site
    // dentro: "Fonte: https://pncp.gov.br/... Data: ... Modalidade:" se repete a
    // cada cotacao em Ponta Grossa/PR, e tira-lo levava junto justamente as
    // palavras em que o fim da celula e reconhecido.
    if (PESQUISA.test(chave)) continue;
    // Ocorrencias que se sobrepoem (texto repetido colado) contam uma vez.
    const ocs = pos.filter((p, j) => j === 0 || p - pos[j - 1] >= TAM_SEMENTE);
    if (ocs.length < 3 || cobertos.has(ocs[0])) continue;
    const concorda = (desloc) => {
      const cont = new Map();
      for (const p of ocs) {
        const q = p + desloc;
        if (q < 0 || q >= N) continue;
        cont.set(toks[q].n, (cont.get(toks[q].n) || 0) + 1);
      }
      let melhor = 0;
      for (const v of cont.values()) melhor = Math.max(melhor, v);
      if (melhor < Math.ceil(ocs.length * 0.8)) return null;
      const w = [...cont].find(([, v]) => v === melhor)[0];
      // O cabecalho so cresce sobre palavra de cabecalho: a primeira linha da
      // tabela, que num edital com a tabela repetida vem igual depois dele,
      // e especificacao e fica.
      if (cabecalho && !DO_CABECALHO.has(w)) return null;
      return PESQUISA.test(w) ? null : w;
    };
    let esq = 0, dir = TAM_SEMENTE - 1;
    while (esq > -60 && concorda(esq - 1) !== null) esq--;
    while (dir < 120 && concorda(dir + 1) !== null) dir++;
    const seq = [];
    for (let d = esq; d <= dir; d++) seq.push(concorda(d));
    // Numero solto na ponta nao e do timbre, e o do vizinho: a borda que cresceu
    // sobre "110.144,13" levava o "13" e deixava "110.144," na celula de Pinhal
    // de Sao Bento/PR.
    while (seq.length && seq[0] === '#') seq.shift();
    while (seq.length && seq[seq.length - 1] === '#') seq.pop();
    // A coluna da unidade com a quantidade ("UN 10") fecha a linha da tabela:
    // o que vem antes dela e o fim do item, nao o timbre. Em Aguas de Lindoia/SP
    // (edital 52) varias folhas viram logo depois de "...GARANTIA MINIMA DE 12
    // MESES. UN 10", a borda esquerda crescia sobre isso, e o item 2 perdia a
    // garantia e ficava aberto em "INMETRO E" (usuario, 03/12/2026: "descritivos
    // incorretos"). Antes do primeiro sinal de timbre, o timbre comeca nela: as
    // colunas continuam saindo com o rodape ("UN 100,0000 Assinado por...",
    // Viamao/RS; "UND 1,00 ... Rua Moises Lupion", Palmital/PR), o texto do item fica.
    if (!cabecalho) {
      const s0 = seq.findIndex((w, k) => SINAL_DE_TIMBRE.test(seq.slice(k, k + 4).join(' ')));
      let corte = -1;
      for (let k = 0; k < (s0 < 0 ? seq.length - 1 : s0); k++)
        if (/^(?:un|und|unid|unidade|unidades|pc|pç|pca|peça|peca|cx|kit|par)$/.test(seq[k]) && seq[k + 1] === '#') corte = k;
      if (corte > 0) seq.splice(0, corte);
    }
    if (seq.length < 5) continue;
    // Timbre de verdade junta varios sinais — endereco, CEP, telefone, site —
    // num trecho curto. Sequencia comprida com um sinal so e texto repetido que
    // por acaso tem uma palavra dessas: foi assim que a linha inteira de um item
    // de Birigui/SP entrou como timbre.
    if (!cabecalho && seq.length > 40) {
      const sinais = new Set((seq.join(' ').match(SINAIS_DE_TIMBRE) || []).map(x => x.toLowerCase().replace(/[^a-z]/g, '')));
      if (sinais.size < 2) continue;
    }
    for (const p of ocs) for (let d = 0; d < TAM_SEMENTE; d++) cobertos.add(p + d);
    timbres.set(seq.join(' '), seq);
  }
  // O mais comprido primeiro: o carimbo inteiro sai de uma vez, e nao aos pedacos.
  return [...timbres.values()].sort((x, y) => y.length - x.length);
}

function tiraTimbre(txt, timbres) {
  if (!timbres || !timbres.length) return txt;
  let t = txt;
  for (let volta = 0; volta < 4; volta++) {
    const toks = tokensDe(t);
    let corte = null;
    for (const seq of timbres) {
      const L = seq.length;
      // inteiro, em qualquer lugar
      for (let k = 0; k + L <= toks.length && !corte; k++) {
        let ok = true;
        for (let j = 0; j < L && ok; j++) if (toks[k + j].n !== seq[j]) ok = false;
        if (ok) corte = [toks[k].i, toks[k + L - 1].f];
      }
      if (corte) break;
      // A PONTA FINAL: celula que termina no meio do timbre. So a final — a
      // celula comeca no nome do produto, nunca no fim de um timbre — e so se
      // o pedaco que sai tiver, ele mesmo, um sinal forte.
      for (let m = Math.min(L - 1, toks.length); m >= 8 && !corte; m--) {
        let ok = true;
        for (let j = 0; j < m && ok; j++) if (toks[toks.length - m + j].n !== seq[j]) ok = false;
        if (ok && SINAL_DE_TIMBRE.test(seq.slice(0, m).join(' '))) corte = [toks[toks.length - m].i, t.length];
      }
      if (corte) break;
    }
    // O timbre inteiro com os NUMEROS ja tirados por outra limpeza: o CNPJ e os
    // telefones saem antes (VALORES_DA_LINHA), sobra "CNPJ – Insc. Estadual ...
    // Fone – Fax e-mail: ..." e a comparacao palavra a palavra nao casa mais. Sem
    // os numeros dos dois lados, casa — e o numero da folha no meio sai junto
    // ("...terras do jequitibá” 30 Rua Victor Meirelles...", Santa Rita do Passa
    // Quatro/SP, edital 43, item 4, 12/11/2026). So o timbre inteiro e comprido.
    if (!corte) {
      const sem = toks.filter(x => x.n !== '#');
      for (const seq of timbres) {
        const s = seq.filter(w => w !== '#');
        const L = s.length;
        if (L < 12 || L === seq.length) continue;
        for (let k = 0; k + L <= sem.length && !corte; k++) {
          if (sem[k].n !== s[0]) continue;
          let ok = true;
          for (let j = 1; j < L && ok; j++) if (sem[k + j].n !== s[j]) ok = false;
          if (ok) corte = [sem[k].i, sem[k + L - 1].f];
        }
        if (corte) break;
      }
    }
    if (!corte) break;
    t = (t.slice(0, corte[0]) + ' ' + t.slice(corte[1])).replace(/\s{2,}/g, ' ');
  }
  // Separadores que o timbre deixa pendurados: " \u2013 ", " | ", ":".
  return t.replace(/(?:\s*[|\u2013\u2014]\s*){2,}/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

// Frase que termina pendurada: virgula, hifen, ou preposicao/artigo no fim.
const ACABA_NO_MEIO = /(?:[,\-–(]|\s(?:de|da|do|das|dos|com|e|ou|para|em|a|o|as|os|que|por|no|na|nos|nas|ao|aos|à|às|sem|sob|entre|até|um|uma|pelo|pela|pelos|pelas|seu|sua|cujo|cuja))$/i;

function limpaCelula(txt, timbres) {
  let t = ' ' + txt;
  for (const re of VALORES_DA_LINHA) t = t.replace(re, re === QTD_E_PRECOS_4 ? qtdOuEspecificacao : ' ');
  t = tiraTimbre(t.replace(/\s{2,}/g, ' ').trim(), timbres);
  // O numero do PROXIMO item, que fica para tras quando a marca dele cai logo
  // depois: "...Peso Liquido: 31 kg 02", "...garantia minima 12 meses. 16
  // 451451". So com zero a esquerda, depois de fim de frase ou depois do grupo
  // unidade/quantidade \u2014 nunca depois de uma palavra, porque "capacidade 12" e
  // medida.
  for (let volta = 0; volta < 4; volta++) {
    const antes = t;
    // Nenhuma destas regras age depois de dois-pontos: "Portas: 02",
    // "Capacidade: 120000" e "consumo: 0,24" sao a propria especificacao.
    // O travessao solto no fim sai antes, senao nada abaixo casa: "...12 (doze)
    // meses. 5.1 –" (Itai/SP), onde o titulo da clausula foi cortado.
    t = t.replace(/[\s–—-]+$/, '').replace(/(?<=[.;)\d]|\b(?:kg|KG|g|L|l|V|W|cm|mm|m|UN|UND|UNID|Unid|Und))\s+0\d{1,2}(?:\s+\d{5,9})?$/, '')
         .replace(/([.;)])\s+\d{1,3}(?:\s+\d{5,9})?$/, '$1')
         // unidade e quantidade da coluna ao lado, nas duas ordens: "UNID 03",
         // "1 Unid.", e a unidade sozinha depois do ponto final: "...de 1 ano. Und"
         .replace(/\s(?:Un\s*-\s*)?(?:UNIDADES?|UNID|UND|UN|Unid|Und|Unidade|Unidad\s?e|UNIDAD\s?E)\.?\s+\d{1,4}(?:,\d{2})?$/, '')
         // codigo de catalogo, quantidade e numero do proximo item depois do
         // ponto: "...Eficiencia Energetica Letra "a"; 625244 4 2" (Sao Paulo/SP)
         .replace(/([.;])\s+\d{5,9}\s+\d{1,4}(?:\s+\d{1,3})?$/, '$1')
         // unidade, preco unitario com quatro casas e quantidade com duas:
         // "...Marchesoni 6 Litros CF-1692 (220V) Unidade 964,1400 3,00" (Santa
         // Maria/RS), as vezes com o codigo do catalogo antes
         .replace(/\s(?:\d{5,9}\s+)?(?:Unidade|UNIDADE|Und|UND|Un|UN)\s+[\d.]+,\d{2,4}\s+[\d.]+,\d{2}$/, '')
         .replace(/\s\d{1,4}(?:,\d{2})?\s+(?:UNIDADES?|UNID|UND|UN|Unid|Und)\.?$/, '')
         // quantidade, unidade e numero do proximo item: "...12 (doze) meses. 5 UN 2."
         .replace(/\s\d{1,4}\s+(?:UNIDADES?|UNID|UND|UN|Unid|Und)\.?\s+\d{1,3}\.?$/, '')
         .replace(/([.;)])\s+(?:UNIDADES?|UNID|UND|UN|Unid|Und|UNIDAD\s?E)\.?$/, '$1')
         // preco solto depois do ponto final: "...CONTROLE REMOTO. 855,27 14"
         .replace(/([.;)])\s+[\d.]+,\d{2}(?:\s+\d{1,3})?$/, '$1')
         // preco unitario e total no fim, com o comeco da linha seguinte:
         // "...suporte para ate 50kg. 685,00 4.110,00 32 25,0" (Mariopolis/PR)
         // O total pode vir com virgula no milhar: "-TENSAO:127 V 994,89 3,979,56"
         // (Renascenca/PR).
         .replace(/\s[\d.]{1,9},\d{2}\s+[\d.,]{1,12},\d{2}(?:\s+\d{1,3}(?:\s+[\d.,]+)?)?$/, '')
         // preco com R$ sobrando no fim, depois do corte da pesquisa de precos
         .replace(/\sR\$\s*[\d.]+,\d{2,4}$/, '')
         // unidade, quantidade e numero do proximo item: "...INMETRO UND 3 8"
         .replace(/\s(?:UNIDADES?|UNID|UND|UN|Unid|Und)\.?\s+\d{1,4}\s+\d{1,3}$/, '')
         // codigo de catalogo solto no fim: "...TENSAO: 220 V 618525"
         .replace(/(?<=[A-Za-zÀ-ÿ])\s\d{6}$/, '')
         .replace(/([.;)])\s+\d{6}$/, '$1')
         // e depois do modelo de referencia que termina em numero: "...Marca/Modelo
         // de Referencia ou equivalente: Centrifuga de alimentos Britania Juicer
         // 1000 486489" (Botucatu/SP)
         .replace(/(Marca\/Modelo\s+de\s+refer[êe]ncia[^]{0,200}?\S)\s\d{6}$/i, '$1')
         // numero do proximo item com os codigos: "...ilustrativa 7. 424374 142027"
         .replace(/\s\d{1,3}\.?\s+\d{5,9}(?:\s+\d{5,9})?$/, '')
         // "...cor branca Un - Unidade 3 9" (Apiai/SP)
         // e com mais numeros da linha seguinte: "...cesto acoinoxidavel Un -
         // Unidade 4 13 8"
         .replace(/\s(?:Un\s*-\s*)?Unidade\s+\d{1,4}(?:\s+\d{1,3}){0,2}$/, '')
         // quantidade com a unidade entre parenteses: "...12 (doze) meses. 10
         // (unidades)" (Sao Paulo/SP)
         .replace(/\s\d{1,4}\s+\((?:unidades?|un|und|unid)\)$/i, '')
         // uma ou duas maiusculas soltas depois do ponto final: "...MINI SPLIT. DE"
         .replace(/([.;])\s+[A-ZÀ-Ú]{1,2}$/, '$1')
         // numero da clausula seguinte: "...12 (doze) meses. 5.1"
         .replace(/([.;)])\s+\d{1,2}\.\d{1,2}\.?$/, '$1')
         // numero do item seguinte com ponto: "...defeitos de fabricacao. 33."
         .replace(/([.;)])\s+\d{1,3}\.$/, '$1')
         // numero e quantidade da linha seguinte: "...Preto/Prata. 110V. 66 6,0"
         .replace(/([.;)])\s+\d{1,3}\s+\d{1,4},\d{1,2}$/, '$1')
         // quantidade e numero de outra linha soltos depois do ponto: "...220V. 02 6"
         // (Cubatao/SP, onde a tabela nao segue a ordem dos itens)
         .replace(/([.;])\s+\d{1,4}\s+\d{1,3}$/, '$1')
         // preco, numero e quantidade da linha seguinte: "...TIPO: MINI SPLIT.
         // 2.757,44 02 36" (Descalvado/SP), e o preco numa fonte que nao se le,
         // que sai como duas letras: "...CONTROLE REMOTO. DG 01"
         .replace(/([.;])\s+[\d.]+,\d{2}\s+\d{1,4}\s+\d{1,4}$/, '$1')
         .replace(/([.;])\s+(?!NR|IP|CE)[A-Z]{2}\s+\d{1,3}$/, '$1')
         // o "ITEM" do subtitulo seguinte: "...recebimento definitivo do
         // equipamento. ITEM" (Sao Luiz Gonzaga/RS)
         .replace(/([.;])\s+ITEM$/, '$1')
         // a garantia da coluna ao lado: "...CERTIFICACAO INMETRO. 12 MESES" (Campinas/SP)
         .replace(/([.;])\s+\d{1,2}\s+MESES$/, '$1')
         // numero e os dois codigos da linha seguinte, cuja marca cai no nome:
         // "...recebimento definitivo. Imagem meramente ilustrativa 5) 451454
         // 110727" (Ponta Grossa/PR)
         .replace(/\s\d{1,3}[).]\s+\d{5,9}\/?\s+\d{5,9}$/, '')
         // a linha seguinte inteira, com numero e codigo, quando o rodape da
         // folha estava entre as duas e so saiu na limpeza: "...acima ou
         // superior. 9 11139 Jogo de mesa com 4 cadeiras..." (Pinhal de Sao
         // Bento/PR). Codigo terminado em 000 e capacidade, nao codigo.
         .replace(/([.;])\s+\d{1,3}\s+(?!\d*000\s)\d{5,6}\s+[A-ZÀ-Ú][a-zà-ÿ][^]*$/, '$1')
         // o preco unitario que sobra no fim, depois da tensao ou de palavra em
         // caixa alta: "...-TENSAO:127 V 994,89" e "...EM COR CLARA 948,65"
         // (Renascenca/PR), "...NBR 14136, 220 V, 747,49" (Florianopolis/SC)
         .replace(/(?:(?<=\d\s?V,?)|(?<=[A-ZÀ-Ú]{3}))\s+(?:\d{1,3}(?:\.\d{3})+|\d{3}),\d{2}$/, '')
         // numero, quantidade e unidade da linha seguinte: "...12 (DOZE) MESES. 03
         // 01 un" (Trabiju/SP), e o preco partido: "...(DOZE) MESES. 2.102,8"
         .replace(/([.;])\s+\d{1,3}\s+\d{1,4}\s+(?:un|und|unid)\.?$/i, '$1')
         .replace(/([.;])\s+[\d.]+,\d{1,2}$/, '$1')
         // unidade, quantidade e as colunas de cota: "...Garantia 12 meses. Unidade
         // 55 Nao SIM" (Sao Paulo/SP)
         .replace(/\sUnidade\s+\d{1,5}(?:\s+(?:N[ãa]o|Sim|SIM|N[ÃA]O)){1,2}$/, '')
         // unidade e numeros da planilha: "...cobertura integral. Un 1 2 11" (Nova Fatima/PR)
         .replace(/\s(?:Un|UN|Und|UND)\s+\d{1,4}(?:\s+\d{1,4}){1,3}$/, '')
         // numero e codigo da linha seguinte: "...Voltagem 110V ou Bivolt. 12 9623"
         .replace(/([.;])\s+\d{1,3}\s+\d{4,9}$/, '$1')
         // quantidade e participacao, que sobram quando os precos saem depois:
         // "...12 (doze) meses. 4 Exclusivo ME/EPP" (Pompeia/SP)
         .replace(/\s\d{1,4}\s+(?:Exclusivo|Ampla Concorr[êe]ncia|Cota Reservada)(?:\s+(?:para\s+)?ME\/EPP)?(?:\s+\d{1,3})?$/i, '')
         .trim();
    if (t === antes) break;
  }
  // A unidade da coluna ao lado abrindo a celula: "UND CORTINA DE AR, MATERIAL:
  // METAL E PLASTICO..." (Descalvado/SP).
  t = t.replace(/^(?:UNIDADES?|UNID|UND|UN)\.?\s+(?=[A-Z\u00c0-\u00da]{3,})/, '');
  // A quantidade da coluna ao lado abrindo a celula: "3 SANDUICHEIRA - Sanduicheira/Grill"
  // e "1 BATEDEIRA PLANETARIA: Especificacoes" (Mariopolis/PR, edital 25).
  t = t.replace(/^\d{1,3}\s+(?=[A-Z\u00c0-\u00da]{5,}[\s:\u2013-])/, '');
  // E a abreviatura antes do nome com so a inicial maiuscula: "UND Batedeira
  // planetaria...", "UND Ar condicionado..." \u2014 todas as celulas de
  // Mariopolis/PR. "UNIDADE" por extenso nao entra: "Unidade condensadora" e
  // nome de produto.
  t = t.replace(/^(?:UNID|UND|UN|Unid|Und)\.?\s+(?=[A-Z\u00c0-\u00da][a-z\u00e0-\u00ff])/, '');
  // O codigo 8720 da planilha da Unicamp antes do nome: "8720 LIQUIDIFICADOR;
  // TIPO INDUSTRIAL" (Campinas/SP).
  t = t.replace(/^\d{4}\s+(?=[A-Z\u00c0-\u00da]{4,}[A-Z\u00c0-\u00da /.]*;)/, '');
  // A participacao da linha antes do nome: "EXCLUSIVO - CAFETEIRA ELETRICA EM
  // INOX" (Birigui/SP). Diz quem pode disputar, e isso o resumo ja mostra.
  t = t.replace(/^(?:EXCLUSIVO(?:\s+ME\/EPP)?|COTA RESERVADA(?:\s+ME\/EPP)?|COTA PRINCIPAL|AMPLA CONCORR[\u00caE]NCIA)\s*[-\u2013]?\s+(?=[A-Z\u00c0-\u00da])/, '');
  // Lixo depois do ultimo ponto final: valores da linha escritos numa fonte que
  // nao foi decodificada. "...PELO FABRICANTE. UNIDAD E IE f8 EBFDL@MI f8
  // JEBJIJ@HI" em Barra do Garcas/MT \u2014 o "IE f8" e "51 R$" com 20 somado em
  // cada letra. So sai rabo curto com arroba entre letras, ou com duas pecas
  // de letra-e-digito como "f8" \u2014 sigla tecnica ("HDMI USB") fica.
  const rabo = /([.;])((?:\s+\S+){1,8})$/.exec(t);
  if (rabo && rabo[2].length <= 60) {
    const r = rabo[2];
    const pecas = (r.match(/(?:^|\s)(?:[A-Za-z]\d|\d[A-Za-z])(?=\s|$)/g) || []).length;
    if (/[A-Za-z]@[A-Za-z]/.test(r) || pecas >= 2) t = t.slice(0, rabo.index + 1);
  }
  return t.replace(/[\s,;:\u2013-]+$/, '').trim();
}

// Rodape de pagina que cai no meio da celula quando o descritivo atravessa uma
// quebra: "Rua Jose Quirino Ribeiro, 55, Jardim Belem - Descalvado (SP) - PABX
// (19) 3583.9300 - CEP 13690-091 www.descalvado.sp.gov.br". Aqui se REMOVE em
// vez de cortar: cortar jogaria fora a continuacao da especificacao, que vem
// logo depois do rodape e e justamente o que se quer.
const CABECALHO_UFSM = /\s+UNIVERSIDADE\s+FEDERAL\s+[A-ZÀ-Ú][^_]{0,80}?\d{14}\s+Anexo ao Termo de Refer[êe]ncia\s+Item\s+Especifica[çc][ãa]o\s+Cat[áa]logo\s+Unidade\s+Pre[çc]o\s+M[áa]ximo\s+Quantidade\s+Pre[çc]o\s+Unit[áa]rio\s+Pre[çc]o\s+Total(?=\s+[a-zà-ú])/g;
const RODAPE = [
  // A VIRADA DE FOLHA no meio da linha da planilha da UFSM (Santa Maria/RS): a
  // unidade, o preco, a quantidade e os campos em branco da linha, e o
  // cabecalho da folha seguinte — e a descricao CONTINUA: "...Deve possuir
  // controle de temperatura Unidade 167,0000 15,00 ____ ____ UNIVERSIDADE
  // FEDERAL DE SANTA MARIA - UFSM ... Preco Total independente para cada boca".
  // Quando o que vem depois e o numero da linha seguinte, o bloco fica: ai ele
  // e o fim da linha, e o corte pelos sublinhados continua valendo.
  /\s*Unidade\s+[\d.]+,\d{2,4}\s+[\d.]+,\d{2}\s+_{4,}\s+_{4,}\s+[A-ZÀ-Ú][^_]{0,80}?\d{14}\s+Anexo ao Termo de Refer[êe]ncia\s+Item\s+Especifica[çc][ãa]o\s+Cat[áa]logo\s+Unidade\s+Pre[çc]o\s+M[áa]ximo\s+Quantidade\s+Pre[çc]o\s+Unit[áa]rio\s+Pre[çc]o\s+Total(?=\s+(?!\d{1,3}\s)\S)/g,
  // e o mesmo cabecalho sozinho, quando a folha vira no meio da frase e a
  // unidade e o preco ficam no fim da linha: "...no minimo, 02 (duas)
  // velocidades UNIVERSIDADE FEDERAL DE SANTA MARIA - UFSM 95591764000105 Anexo
  // ao Termo de Referencia Item ... Preco Total incluindo funcao turbo" (Santa
  // Maria/RS, edital 140, item 81, 15/10/2026). So antes de minuscula.
  CABECALHO_UFSM,
  // O rodape com o numero da folha, o endereco, o e-mail e o mandato, no meio da
  // frase: "...dotado de R$ 2.028,49 R$ 4.056,98 30 AV. RIO DE JANEIRO, 720,
  // ASSAI – PR, CEP: 86.220-000 Email: licitacao@assai.pr.gov.br GESTAO 2025 -
  // 2028 compartimento interno de freezer..." (Assai/PR, edital 102, item 18,
  // 20/10/2026 — sobravam o "30" e o "2025 - 2028"). E o mandato sozinho, em
  // qualquer timbre: "Administracao 2025-2028" (Roque Gonzales/RS).
  /\s*\d{1,3}\s+(?:AV\.|AVENIDA|RUA)\s[^@]{0,150}?@\S+\s+(?:GEST[ÃA]O|ADMINISTRA[ÇC][ÃA]O)\s+20\d\d\s*[-–\/]\s*20\d\d(?!\d)/gi,
  /\s*(?:GEST[ÃA]O|ADMINISTRA[ÇC][ÃA]O)\s+20\d\d\s*[-–\/]\s*20\d\d(?!\d)/gi,
  /\s*www\.[^\s]+/gi,
  // Cabecalho de impressao do sistema de compras no alto de cada folha, no meio
  // da celula: "...Tecnologia: Inverter; 17 Impressao: 01/09/2026 COMPRAS Hora:
  // 15:10:49 TERMO DE REFERENCIA Tipo: Split Hi-Wall" (Sao Luiz Gonzaga/RS).
  /\s*(?:\d{1,3}\s+)?(?:[A-Z\u00c0-\u00da][A-Za-z\u00c0-\u00ff]*(?:\s+[A-Za-z\u00c0-\u00ff]+){0,4}\s+-\s+[A-Z]{2}\s+)?Impress[\u00e3a]o:\s*\d{2}\/\d{2}\/\d{4}\s+COMPRAS\s+Hora:\s*\d{2}:\d{2}:\d{2}\s+(?:TERMO DE REFER[\u00caE]NCIA|ESTUDO T[\u00c9E]CNICO PRELIMINAR)/g,
  // (o CEP pode vir com ponto: "CEP: 36.970-000", Manhumirim/MG)
  /\s*CEP[:\s]*\d{2}\.?\d{3}-?\d{3}/gi,
  /\s*PABX[^A-Za-zÀ-ú]*(?:\(\d{2}\))?[\d\s.\-]{6,}/gi,
  /\s*(?:Rua|Avenida|Av\.|Praça)\s+[^,]{3,45},\s*n?º?\s*\d+[^,]{0,30},?/gi,
  // Carimbo de assinatura digital, que o sistema estampa no rodape de cada
  // pagina: "Assinado por 1 pessoa: SIMONE TORRES DUARTE Documento assinado
  // digitalmente/eletronicamente. Confira as assinaturas no link: https://..."
  // Cai no meio da celula quando o descritivo atravessa a quebra, em Itai/SP.
  /\s*Assinado por \d+ pessoas?:\s*[A-ZÀ-Ú][A-ZÀ-Úa-zà-ÿ\s.]{0,70}/gi,
  /\s*Documento assinado (?:digital|eletronic)[^.]{0,40}\.?/gi,
  /\s*Confira as assinaturas? no link:?\s*\S*/gi,
  /\s*\S*pp-signer\/verify\?code=\S*/gi,
  /\s*Tramitado e Assinado Eletronicamente por\s+\S+/gi,
  // Rodape do SEI com o nome do documento e o numero da folha: "Termo de
  // Referencia 0117933622 SEI 015.00368467/2026-23 / pg. 1" (Sao Paulo/SP),
  // "Licitacao - ETP 0190220 SEI 0007.0.000007242/2026-6 / pg. 5" (Vicosa/MG).
  // Vem antes da regra do "SEI n", que levava so o numero do processo e deixava
  // "Termo de Referencia 0117933622 / pg." no fim de tres celulas.
  /\s*(?:Termo de Refer[êe]ncia|Licita[çc][ãa]o\s*-\s*ETP|Edital de Preg[ãa]o[^/]{0,40}?)\s+\d{6,10}\s+SEI\s+[\d.]+\/\d{4}-\d{1,2}\s*\/\s*pg\.(?:\s*\d{1,3}(?=\s|$))?/gi,
  // O cabecalho da tabela repetido no alto da folha seguinte, no meio da celula:
  // "Item Descricao Quant. Unidade Valor Unit. Valor Total" (Vicosa/MG).
  /\s*(?:Item\s+Descri[çc][ãa]o\s+Quant\.\s+Unidade\s+Valor\s+)?Unit\.\s+Valor\s+Total/g,
  /\s*SEI\s*n[ºo°]?\s*[\d/.\-]+/gi,
  // Sem espaco obrigatorio depois de "Pagina" e com a barra como separador:
  // o item 6 de Bela Vista do Paraiso/PR trazia "Pagina21 | 59" no meio da
  // descricao, entre a aplicacao do equipamento e o painel digital dele.
  /\s*P[áa]gina:?\s*\d+(?:\s*(?:de|\|)\s*\d+)?/gi,
  // A VIRADA DE FOLHA no meio da celula: preco da linha e numero de pagina
  // espremidos entre o fim de uma frase e a maiuscula que continua a outra, sem
  // espaco nenhum — "...fixacao em parede.227,931.367,58 13 de 14Novo, sem uso,
  // acompanhado de manual..." no ventilador do item 14 de Vicosa/MG.
  //
  // Some daqui em vez de virar fim de linha porque o descritivo CONTINUA depois
  // dela: e o mesmo item, na folha seguinte. A assinatura e estreita de
  // proposito — preco colado numa letra minuscula e maiuscula colada no fim so
  // acontecem quando o PDF virou a pagina no meio da celula.
  /(?<=[a-z\u00e0-\u00ff.,;])[\d.]{1,12},\d{2}[\d.]{1,12},\d{2}(?:\s*\d{1,3}\s+de\s+\d{1,3})?(?=[A-Za-z\u00c0-\u00ff])/g,
  /(?<=[a-z\u00e0-\u00ff.,;])\s?\d{1,3}\s+de\s+\d{1,3}(?=[A-Za-z\u00c0-\u00ff])/g,
  // O TIMBRE do orgao e o cabecalho da planilha, que reaparecem no alto de cada
  // folha e caem no meio da celula quando o item atravessa a virada. Nenhum
  // deles e descricao de produto, e nenhum fecha o item — o descritivo continua
  // logo depois. Por isso saem daqui, e nao viram fim de linha.
  // (o da prefeitura termina no fim de uma palavra: com o limite de letras, ele levava
  // a primeira letra da linha seguinte e deixava "entro Administrativo Arthur Pedro
  // M\u00fcller" no meio do ar-condicionado e do bebedouro de Port\u00e3o/RS, edital 74,
  // 04/11/2026. O do estado NAO: em Ivoti/RS, edital 76, item 8, a celula continua
  // depois de "ESTADO DO RIO GRANDE DO SUL Secretaria Municipal de Educa\u00e7\u00e3o de 1 ano."
  // e e o "ecretaria" em minuscula que deixa a continuacao ser achada)
  /\s*PREFEITURA\s+(?:MUNICIPAL\s+)?(?:D[EO]\s+)?[A-Z\u00c0-\u00da][A-Z\u00c0-\u00da' .]{2,32}(?<=[A-Z\u00c0-\u00da'.])(?![A-Za-z\u00c0-\u00ff])/g,
  /\s*(?:GOVERNO\s+DO\s+)?ESTADO\s+D[EO]\s+[A-Z\u00c0-\u00da][A-Z\u00c0-\u00da' .]{2,24}/g,
  /\s*CNPJ[:\s.]*[\d.\/-]{14,20}/gi,
  /\s*Fone[s:\s]*\(?\d{2}\)?[\d\s.-]{6,}/gi,
  /\s*e-?mail:?\s*\S+@\S+/gi,
  /\s*Item\s*Descri[\u00e7c][\u00e3a]o\s*do\s*Produto\s*\/?\s*Servi[\u00e7c]o\s*Unidade/gi,
  /\s*Pre[\u00e7c]o\s*M[\u00e1a]ximo(?:\s*Total)?/gi,
  /\s*C[\u00f3o]d\.?\s*do\s*Produto/gi,
  // Rodape de sistema de compras, que assina cada folha com quem emitiu, a
  // versao e o numero da pagina. Cai no meio da celula dos itens 5 e 6 de
  // Londrina/PR, entre a descricao do refrigerador e a garantia dele.
  /\s*Emitido por:[\s\S]{0,60}?na vers[\u00e3a]o:\s*\d+/gi,
  /\s*Prefeitura do Munic[\u00edi]pio de\s+[A-Z\u00c0-\u00da][A-Za-z\u00c0-\u00ff ]{2,24}\s*-?\s*\d{4}/gi,
  /\s*P[\u00e1a]gina:\s*\d{1,3}/gi,
  /\s*Anexo\s*\d{1,3}\s*-\s*Processo:\s*[\d\/.-]+/gi,
  /\s*Processo\s*[\d\/]{4,12}\s*\d{2}\/\d{2}\/\d{4}\s*\d{2}:\d{2}(?::\d{2})?/gi
];

function tiraRodape(txt) {
  let t = txt;
  for (const re of RODAPE) t = t.replace(re, ' ');
  return t.replace(/\s{2,}/g, ' ').replace(/\s+([.,;])/g, '$1').trim();
}

// O edital que lista o item duas vezes — a linha da tabela e depois
// "Especificacao:" repetindo o mesmo texto — fazia o recorte sair dobrado, com
// 1.309 caracteres onde ha 650 de conteudo (Sabinopolis/MG). Voltando ao
// proprio comeco, o descritivo acabou ali.
// O rotulo de CAMPO repetido, que e como o edital de Sao Paulo/SP separa as
// linhas: cada item e "MODELO: ... TIPO DE MATERIAL: ... REFERENCIA: ...
// MEDIDAS: ...". Quando o "MODELO:" reaparece, comecou o item seguinte — o
// controle remoto do item 2 seguia por seis mil caracteres de tubo de cobre.
//
// So rotulo em caixa alta e so a partir de 250 caracteres: dentro de uma mesma
// especificacao o campo nao se repete, e o piso evita cortar um cabecalho que
// o edital escreve duas vezes coladas.
const CAMPO = /(?:^|[^A-Z\u00c0-\u00da])([A-Z\u00c0-\u00da][A-Z\u00c0-\u00da ]{2,24}):/;

function cortaNaRepeticao(t) {
  if (t.length < 200) return t;
  const inicio = t.slice(0, 50);
  const k = t.indexOf(inicio, 100);
  let fim = k > 0 ? k : t.length;

  const m = CAMPO.exec(t.slice(0, 200));
  if (m) {
    const rot = m[1] + ":";
    const r = t.indexOf(rot, Math.max(250, m.index + rot.length));
    if (r > 0 && r < fim) fim = r;
  }
  return fim === t.length ? t : t.slice(0, fim).trim().replace(/[\s.,;:-]+$/, '');
}

function cortaNaProximaLinha(txt) {
  const limpo = cortaNaRepeticao(tiraRodape(txt));
  let fim = limpo.length;
  for (const re0 of FIM_DE_LINHA) {
    // A busca continua DEPOIS dos primeiros vinte caracteres. Com exec simples
    // so a primeira ocorrencia era vista, e se ela caisse no comeco — onde a
    // trava a ignora — as seguintes nao eram procuradas: a celula do item 4 de
    // Itapirapua/GO abria com "Und 02 04 Cadeira" e por isso "Und 15 05
    // Armario", o item 5 inteiro, ficava dentro dela.
    const re = new RegExp(re0.source, re0.flags.includes('g') ? re0.flags : re0.flags + 'g');
    re.lastIndex = 21;
    const m = re.exec(limpo);
    // A trava so existe para o caso de o trecho ABRIR com o preco da linha
    // anterior; 20 basta. Estava em 60 e por isso deixou passar o item 34 de
    // Nova Prata do Iguacu/PR, onde o fim da linha casava na posicao 53 e o
    // descritivo seguiu ate o teto com dois itens de pinca cirurgica dentro.
    if (m && m.index > 20 && m.index < fim) fim = m.index;
  }
  return (fim === limpo.length ? limpo : limpo.slice(0, fim)).trim();
}

// Descritivo tem de comecar no nome do produto. Comecando com minuscula ou
// pontuacao, o que se pegou foi o meio de uma frase — em Severinia/SP a ancora
// casou em "especificacoes do objeto" no meio da clausula 8.6 do edital, e o
// "descritivo" era texto de proposta, nao produto.
const comecaNoMeio = t => /^[a-zà-ÿ,;.)\-]/.test(t.trim());

// Prova final: o comeco do descritivo tem de falar do MESMO produto do rotulo.
//
// A busca por proximidade acerta quase sempre, mas quando erra o resultado e
// perigoso — texto limpo, coerente, e de outro produto. Dois casos reais em
// 09/09/2026: o ar-condicionado de 20.000 BTU recebeu a celula do de 30.000, e
// a "PINCA KELLY CURVA 14 CM" recebeu a da "PINCA HARTMANN PARA COLOCACAO DE
// DIU". Cotar em cima disso e pior do que nao ter descritivo nenhum.
//
// A comparacao ignora hifen porque o PDF quebra palavra no fim da linha
// ("ELETROCARDIO-GRAMA") e isso nao e divergencia de produto.
const CABECA = 160;
function falaDoMesmoProduto(rotulo, texto) {
  const alvo = palavrasDoItem(rotulo);
  if (alvo.length < 2) return true;          // rotulo curto demais para julgar
  const cabeca = new Set(fatiaTexto(texto.slice(0, CABECA)).map(limpaNum));
  // O sinonimo conhecido vale uma palavra: "Maquina Secar Roupa" no PNCP e
  // "Secadora de roupas eletrica" no edital (Diamante D'Oeste/PR) nao tem
  // palavra nenhuma igual no nome, e so o cesto em comum no resto.
  const classe = classeDoRotulo(rotulo);
  const sinonimo = CLASSES.some(([c]) => c === classe) && classeDoInicio(normIgual(texto)) === classe ? 1 : 0;
  // O plural e a mesma palavra: "Ventilador ... tipo: coluna" no PNCP e
  // "Ventiladores de Coluna - 50cm, 3 Velocidades" no edital de Sao Paulo/SP
  // (edital 1081), que so tinha o "coluna" em comum ao pe da letra.
  const tem = w => cabeca.has(w) || cabeca.has(w + 's') || cabeca.has(w + 'es') || (/s$/.test(w) && cabeca.has(w.slice(0, -1)));
  return alvo.filter(tem).length + sinonimo >= 2;
}

// Recorta o descritivo de cada item cortando no comeco do PROXIMO item.
//
// Antes cada item era procurado sozinho e a celula terminava num padrao de
// "unidade + quantidade". Quando o edital nao usa esse padrao, o corte nao
// acontecia e o item engolia os seguintes: no edital de Salto/SP a descricao do
// item 1 (FRIGOBAR) vinha com os itens 2 a 8 dentro dela, porque ali a linha
// comeca com "2 165.6.205" e nao com "UN 5". O usuario abriu o PDF e viu a
// tabela embaralhada.
//
// Agora o texto e segmentado de uma vez: marca-se onde CADA item do edital
// aparece, ordena-se, e o descritivo de um item vai da sua marca ate a marca
// seguinte, seja de quem for. Item nenhum pode invadir o proximo, porque o
// proximo e o limite. Itens iguais repetidos (Salto lista a mesma geladeira nos
// itens 5 e 6) geram marcas separadas e recebem o mesmo texto, que e o certo.
// Palavras sem valor para reconhecer um produto.
const VAZIAS = new Set(['para','com','sem','dos','das','que','por','uma','nao','tipo','material',
  'modelo','unidade','medida','aplicacao','caracteristicas','adicionais','minimo','maximo',
  'cor','voltagem','tensao','potencia','capacidade','altura','largura','comprimento','dimensoes']);

// Remissoes que o orgao escreve no lugar da descricao: "AR-CONDICIONADO 30.000
// BTU, CONFORME DESCRITIVO NO TERMO DE REFERENCIA". As palavras da remissao
// aparecem no edital inteiro e puxavam a janela para o lugar errado.
const REMISSAO = /\s*[,.;-]?\s*(?:conforme|vide|ver)\s+(?:o\s+|a\s+|as\s+|os\s+)?(?:termo|descritiv|edital|anexo|tabela|especifica|item)[^,.;]*/gi;

// Os numeros contam, e juntos: "20.000" vira o token "20000", nao "20" e
// "000". Sem isso o ar-condicionado de 20.000 BTU casava com a celula do de
// 30.000 — texto limpo, produto errado, e ninguem percebia porque a auditoria
// de contaminacao so procura item dentro de item.
// O hifen sai das DUAS maneiras, e os dois conjuntos de tokens valem.
//
// Tirar o hifen junta o que ele separava: "AR-CONDICIONADO" vira
// "arcondicionado" e "BTUs- QUENTE" vira "btusquente". Nenhum dos dois casa com
// o rotulo "AR CONDICIONADO 18.000 BTUS", e o item 74 de Quedas do Iguacu/PR
// ficava sem descritivo com a celula certa recortada em maos — so faltava
// reconhece-la.
//
// Juntar continua necessario para a palavra quebrada no fim da linha
// ("ELETROCARDIO-GRAMA"), entao em vez de escolher, geram-se as duas formas: a
// colada e a separada. Quem consome isto usa Set, e token repetido nao conta
// duas vezes.
const RE_TOKEN = /[a-z]+|\d[\d.,]*\d|\d/g;
const fatia = s => normIgual(String(s).replace(/-\s*/g, '')).match(RE_TOKEN) || [];

// No TEXTO do edital o hifen sai das duas maneiras; no rotulo, nao.
//
// Tirar o hifen junta o que ele separava: "AR-CONDICIONADO" vira
// "arcondicionado" e "BTUs- QUENTE" vira "btusquente". O item 74 de Quedas do
// Iguacu/PR — rotulo "AR CONDICIONADO 18.000 BTUS", sem hifen — nao se
// reconhecia na propria celula por causa disso, e ficava sem descritivo com o
// texto certo recortado em maos.
//
// Juntar continua necessario para a palavra quebrada no fim da linha
// ("ELETROCARDIO-GRAMA"), entao o texto oferece as duas formas e o rotulo
// escolhe qual casa. Fazer o mesmo no rotulo seria pior: ele ganharia um token
// a mais, o minimo exigido subiria junto, e os itens 6 e 7 de Campina do Monte
// Alegre/SP passariam a precisar de tres coincidencias onde ha duas.
const fatiaTexto = s => [
  ...(normIgual(String(s).replace(/-\s*/g, '')).match(RE_TOKEN) || []),
  ...(normIgual(String(s).replace(/-/g, ' ')).match(RE_TOKEN) || []),
];
const util = w => (/^\d/.test(w) ? w.replace(/[.,]/g, '').length >= 3
                                 : w.length >= 4 && !VAZIAS.has(w));
const limpaNum = w => (/^\d/.test(w) ? w.replace(/[.,]/g, '') : w);

// E os avisos que o orgao cola no fim do rotulo, que falam do edital e nao do
// produto: "Os descritivos e as unidades a serem considerados na elaboracao da
// proposta sao os que constam no Termo de Referencia..." (UFSM, Santa
// Maria/RS). Com "descritivos" e "termo" contando como palavras do item, a frase
// "Termo, exceto para os itens em que consta no descritivo do item..." passava
// por especificacao do filtro de agua do item 13.
const AVISO_NO_ROTULO = /\s*(?:Os descritivos e as unidades a serem considerados|Maiores informa[çc][õo]es sobre a descri[çc][ãa]o|Considerar itens descritos no Anexo|ATEN[ÇC][ÃA]O,? LICITANTES|ATEN[ÇC][ÃA]O: Considerar a descri[çc][ãa]o|O item ser[áa] solicitado conforme)[^]*$/i;
// E o numero e a cota que o orgao poe no nome: "Item 1 - Ampla Concorrência -
// Refrigerador", "Item 2 - Exclusive ME/MEI/EPP - Microondas" (BRB, Brasilia/DF,
// pregao 075/2026, 21/10/2026). Com "item", "ampla" e "concorrencia" contando, o
// nome do produto sozinho nao chegava as duas palavras e a planilha do edital,
// com "Refrigerador com volume interno total de 410 litros", nao valia.
const COTA_NO_ROTULO = /\bitem\s*\d{1,4}\s*[-–:]\s*|\b(?:ampla\s+concorr[eê]ncia|exclusiv[oea]s?\s+(?:para\s+)?(?:me|mei|epp)(?:\s*\/\s*(?:me|mei|epp))*|cota\s+(?:reservada|principal))\b/gi;
const palavrasDoItem = rotulo => [...new Set(
  fatia(String(rotulo).replace(AVISO_NO_ROTULO, ' ').replace(REMISSAO, ' ').replace(COTA_NO_ROTULO, ' ')).filter(util).map(limpaNum))];

// Segunda passada, para o item cujo rotulo nao aparece LITERAL no edital.
//
// A ancora exige trecho exato e contiguo, e isso perde o caso mais comum de
// todos: o PNCP escreve "FOGAO 06 BOCAS" e o edital escreve "FOGAO INDUSTRIAL
// 6 BOCAS" — mesmo produto, texto diferente. Eram 127 itens em 09/09/2026, o
// maior grupo de faltantes, e o usuario pediu para conferir um por um.
//
// Aqui nao se procura a frase: procura-se ONDE as palavras do item se juntam.
// Uma janela corre o texto e a posicao vencedora e a que reune mais palavras
// distintas do rotulo. A segmentacao continua igual depois disso, entao um
// item nunca invade o outro mesmo que a janela erre.
const JANELA_TOKENS = 45;
// Palavras de ESPECIFICACAO generica, que fecham a descricao de qualquer item:
// contam dentro da janela, mas nao a abrem. O rotulo do frigobar do item 245 de
// Assis Chateaubriand/PR termina em "GARANTIA MINIMA DE 12 MESES", e a janela que
// comecava no "GARANTIA" do fim do item 244 reunia mais palavras dele do que a
// que comeca em "FRIGOBAR" — a marca do 245 caia ali e o freezer do 244 perdia a
// ultima frase (09/10/2026).
const NAO_ABRE_JANELA = new Set(['garantia', 'minima', 'minimo', 'meses', 'manual', 'instrucoes', 'portugues',
  'embalagem', 'original', 'lacrada', 'entrega', 'fabricacao', 'defeitos', 'inmetro', 'procel', 'selo']);
function marcaPorProximidade(tokens, alvo, numero, numeroDaLinha, vale = () => true) {
  if (alvo.length < 2) return -1;
  const querido = new Set(alvo);
  let melhorPos = -1, melhorN = 0, melhorNota = -1;
  for (let i = 0; i < tokens.length; i++) {
    // A janela so vale se comecar numa palavra do item: comecando no meio, a
    // marca cairia antes do nome do produto e o recorte abriria fora de lugar.
    if (!querido.has(tokens[i].w) || NAO_ABRE_JANELA.has(tokens[i].w) || !vale(tokens[i].p)) continue;
    const vistas = new Set();
    for (let j = i; j < tokens.length && j < i + JANELA_TOKENS; j++) {
      if (querido.has(tokens[j].w)) vistas.add(tokens[j].w);
    }
    // O numero do item impresso na abertura da linha vale mais que qualquer
    // palavra. Sem ele, os itens 2 e 3 de Cubatao/SP — "Cafeteira Eletrica
    // capacidade: 15" e "capacidade: 6" — caem na MESMA posicao, porque as
    // palavras sao as mesmas e a capacidade e curta demais para virar token; os
    // dois recebem o mesmo trecho e acabam os dois sem descritivo. O edital
    // separa as linhas com "...R$ 6.861,03 2 Cafeteira Industrial Eletrica" e
    // "...R$ 6.375,43 3 Cafeteira...", e e esse numero que decide.
    const nota = vistas.size
      + (numeroDaLinha && numeroDaLinha(tokens[i].p) === numero ? 1000 : 0);
    if (nota > melhorNota) { melhorNota = nota; melhorN = vistas.size; melhorPos = tokens[i].p; }
  }
  // Exige a maioria das palavras do item, e nunca menos de duas: com uma so,
  // "fogao" casaria com a linha de qualquer outro fogao.
  //
  // O teto de cinco existe porque a exigencia proporcional punia o rotulo
  // LONGO: "Aparelho Ar Condicionado capacidade refrigeracao: 12.000,
  // caracteristicas adicionais 1: controle remoto/display digital/timer/selo
  // procel, modelo: split inverter" tem 13 palavras uteis e precisava de 8
  // coincidencias, enquanto "FOGAO 06 BOCAS" precisava de 2. Quanto mais o
  // PNCP descrevia, mais dificil ficava casar — o inverso do que faz sentido.
  const minimo = Math.max(2, Math.min(5, Math.ceil(alvo.length * 0.6)));
  // A linha que abre com o numero do item nao precisa provar mais nada: a
  // identidade ja esta dada pelo edital. Sem esta saida, o item 3 de Cubatao/SP
  // achava a linha certa pelo numero e era reprovado logo depois por reunir so
  // tres palavras do rotulo — "Cafeteira Industrial Eletrica: Capacidade 06
  // litros..." simplesmente nao repete o vocabulario do catalogo do PNCP.
  if (melhorNota >= 1000) return melhorPos;
  return melhorN >= minimo ? melhorPos : -1;
}

// Vale a pena guardar este recorte para este item?
//
// Acrescenta 40 caracteres ao rotulo, ou e uma especificacao substancial por si
// (150+) e ainda maior que o rotulo; alem disso comeca no nome do produto, nao
// esta sujo de assinatura digital e fala do mesmo produto do rotulo.
function serve(rotulo, t, confirmado) {
  if (!t) return false;
  // A copia da pesquisa de precos nao serve, nem confirmada pelo numero: em
  // Viçosa/MG (pregao 97) ela abre com "Item Quantidade 1", vencia a copia
  // limpa do Termo de Referencia e depois era descartada, e o item ficava sem
  // descritivo (16/09/2026).
  if (/Lan[çc]ado\s+por:|Metodologia\s+Menor\s+Valor/i.test(t)) return false;
  // Nem a justificativa da compra com o nome do produto por titulo: "AR
  // CONDICIONADO A presente aquisicao tem por finalidade demonstrar a
  // necessidade ..." venceu a linha "Condicionador de Ar; do Tipo Split; ..."
  // do mesmo edital (Secretaria da Saude de SP, pregao 28, 16/09/2026).
  if (/tem\s+por\s+finalidade\s+demonstrar\s+a\s+necessidade|Justifica-se\s+a\s+(?:necessidade|aquisi)/i.test(t)) return false;
  // Nem a citacao abreviada do item, com "[...]", que vem da resposta a uma
  // impugnacao: "Item 01: Ventilador de teto, 3 pas em madeira [...], com
  // controle de velocidade" (Pitangueiras/SP) — a linha inteira esta na tabela.
  if (/\[\s*(?:\.\.\.|…)\s*\]/.test(t)) return false;
  // nem a pagina de loja virtual copiada na pesquisa: "Ar Condicionado Split
  // Agratto ... Política de Privacidade", "Hisense Eco Plus 12.000 Btus Frio
  // 220v R-32 4.8 (18)" (mesmo edital)
  if (/Pol[íi]tica\s+de\s+Privacidade|Adicionar\s+ao\s+carrinho|Frete\s+gr[áa]tis|\s\d\.\d\s+\(\d{1,5}\)\s/i.test(t)) return false;
  // Celula que correu ate o TETO nao achou o proprio fim: dali para a frente e
  // o resto do documento, nao a especificacao do produto. Seis mil caracteres
  // nao sao a descricao de uma geladeira.
  //
  // O item 78 de Bento Goncalves/RS e um freezer, e a celula dele comecava numa
  // PLANTA BAIXA ("Freezer 148x78 79 1,00 x 1,10 / peitoril ... Planta Baixa
  // CAMPUS") e seguia por seis mil caracteres de estudo tecnico. A palavra
  // "freezer" so aparece na planta nesse edital: a tabela de itens nao entrou no
  // texto, e melhor o item sem descritivo do que com a legenda de uma planta.
  //
  // So vale quando o numero do item vem impresso abrindo a linha: ai a linha e
  // dele por prova do edital, e o comprimento e so falta de um proximo item para
  // fechar a celula — que e justamente para o que o teto existe.
  if (!confirmado && t.length >= TETO_ITEM - 200) return false;
  // Especificacao de 150 caracteres para cima vale por si, sem comparar com o
  // rotulo. Comparar castigava justamente o item que o PNCP descreve por
  // extenso: o item 2 de Paranavai/PR tem 340 caracteres de rotulo de catalogo
  // e a celula do edital tem 280 — a celula oficial, do produto certo, era
  // recusada por ser "curta", e o item ficava com a linha do cassete de 48.000,
  // que passava so por ser a mais comprida da tabela.
  // Piso de 150 caracteres para a celula anonima; 60 para a que abre com o
  // numero do item impresso no edital, porque ai a identidade esta provada e o
  // que resta e so o tamanho. O item 107 de Sao Jose da Boa Vista/PR e assim: a
  // linha inteira dele e "Ventilador de parede - Com 50cm de diametro, baixo
  // nivel de ruido e facil instalacao", 85 caracteres, e recusa-la deixava o
  // item sem nada ou, pior, com a linha do ventilador de teto ao lado.
  const piso = confirmado ? 60 : 150;
  // Celula curta mas FECHADA tambem vale: o item 6 de Diamante D'Oeste/PR e
  // "Liquidificador industrial de alta rotacao, capacidade minima 4 litros, copo
  // em aco inoxidavel, motor potencia minima 0,5 cv." — 123 caracteres, o
  // descritivo inteiro que o edital escreveu, recusado por um piso de 150. O
  // ponto final no fim e o que separa a celula completa do fragmento.
  // Quando o rotulo so remete ao Termo de Referencia ("VENTILADOR DE PAREDE DE
  // 60 CM - conforme termo de referencia", Serrana/SP), a linha do TR e a unica
  // especificacao que existe, e a curta tambem vale: "Ventilador de Parede,
  // 170W. Cor: Preto. Dimensoes: 60cm." A remissao nao conta no tamanho do
  // rotulo, e a prova de produto continua valendo abaixo.
  const remete = /conforme\s+(?:o\s+)?(?:termo\s+de\s+refer|edital|anexo)|de\s+acordo\s+com\s+o\s+termo/i.test(rotulo);
  const fechada = t.length >= (remete ? 40 : 90) && /[.;]$/.test(t.trim());
  const grande = t.length >= piso || fechada || t.length > rotulo.length + 40;
  // A prova de produto e para quando nao se sabe de quem e a linha. Confirmada
  // pelo numero do item, ela so atrapalha: o item 6 de Cubatao/SP e "Coifa
  // aplicacao: cozinha" no catalogo e "Coifa Industrial/Residencial: Material em
  // aco inox..." no edital — uma palavra em comum, e a linha e inequivocamente
  // dele, aberta com o 6 depois do total da linha 5.
  // Confirmada pelo numero, a linha curta e fechada tambem vale quando diz algo
  // que o rotulo nao diz: o item 74 de Mariopolis/PR e "Multiprocessador
  // Alimentos ... potencia: 420/600" no catalogo, e a linha 74 do edital e
  // "Multiprocessador 9 Em 1 C/ Batedeira 1700w Turbo." — outro aparelho que o
  // usuario so ve pelo edital. O titulo que repete o rotulo continua de fora.
  const curtaPropria = t.length >= 30 && /\.$/.test(t.trim())
    && !normIgual(rotulo).replace(/[^a-z0-9]+/g, ' ').includes(normIgual(t).replace(/[^a-z0-9]+/g, ' ').trim());
  if (confirmado) return (grande || curtaPropria) && !comecaNoMeio(t) && !AINDA_SUJO.test(t);
  return grande && !comecaNoMeio(t) && !AINDA_SUJO.test(t) && falaDoMesmoProduto(rotulo, t);
}

// A grafia que o EDITAL usa, no rotulo do PNCP que escreve outra: "Microondas 25
// litros" no PNCP e "92 Micro-ondas Forno micro-ondas com capacidade minima de 25
// litros..." no termo (Tiete/SP, edital 82, 04/12/2026). Nenhuma via achava a linha
// — a ancora procura a frase, a proximidade so separa o hifen no texto e a via do
// numero procura "microondas" —, e a celula do item 91 seguia pelo 92 inteiro, que
// ficava com o texto do PNCP. O rotulo passa a ser escrito como o edital escreve,
// e so quando a grafia dele nao aparece em lugar nenhum do texto.
const GRAFIAS = [/\bmicro[\s-]?ondas\b/gi];
function naGrafiaDoEdital(itens, plano) {
  return itens.map(it => {
    let r = String(it[1] ?? '');
    for (const re of GRAFIAS) {
      const minhas = [...new Set((r.match(re) || []).map(normIgual))];
      if (!minhas.length || minhas.some(x => plano.includes(x))) continue;
      const conta = new Map();
      for (const m of plano.matchAll(re)) conta.set(m[0], (conta.get(m[0]) || 0) + 1);
      const doEdital = [...conta].sort((a, b) => b[1] - a[1])[0];
      if (doEdital) r = r.replace(re, doEdital[0]);
    }
    if (r === String(it[1] ?? '')) return it;
    const copia = [...it];
    copia[1] = r;
    return copia;
  });
}

// A linha da tabela de precos: o nome, a quantidade, o preco unitario e o total.
const LINHA_SO_DE_PRECO = /^[^:;•\n]{3,80}?\s\d{1,6}\s+(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}\s+(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}(?=\s|$)/;

// a quantidade, o preco unitario e o total que fecham a linha de uma planilha
const FECHA_COM_PRECO = /\s\d{1,6}\s+(?:(?:UNIDADES?|UNID|UND|UN|P[ÇC]|CX)\.?\s+)?(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}\s+(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}(?=\s|$)/i;

function descritivosPorItem(secoes, itens) {
  const plano = normIgual(secoes);
  itens = naGrafiaDoEdital(itens, plano);

  // Uma mencao solta a "LOTE 9" numa clausula nao faz o edital ser por lote —
  // tres lotes distintos, sim.
  const lotesVistos = new Set([...secoes.matchAll(/\bLOTE\s*(?:N?[\u00ba\u00b0o.]?\s*)?(\d{1,3})\b/gi)].map(m => m[1]));
  const lotesDeVerdade = lotesVistos.size >= 3;
  // O numero do item, impresso logo antes da linha, decide antes das palavras.
  //
  // Em Santa Maria/RS a tabela sai colada — "...do produto.45Cafeteira eletrica
  // com capacidade minima de 1,2 litros..." e "...232,000046Cafeteira automatica
  // com capacidade minima de 6 litros...". As palavras nao separam as duas
  // ("1,2" e curto demais para virar token), mas o numero separa, e ele e
  // exatamente o que o edital usa para identificar o item.
  // Le o numero que ABRE a linha, imediatamente antes do nome do produto.
  //
  // Tres formas, todas vistas em edital de verdade:
  //   "45Cafeteira eletrica..."        numero colado (Santa Maria/RS)
  //   "...490,75004Fogao eletrico"     numero com zero a esquerda, colado no
  //                                    centavo da linha de cima (Santa Maria/RS)
  //   "107 Unid Ventilador de parede"  numero, unidade, nome (Sao Jose da Boa
  //                                    Vista/PR)
  //   "03 391765 116669 FORNO MICROONDAS"  numero, codigo de catalogo, nome
  //                                       (Ponta Grossa/PR, que numera "6.",
  //                                       "1)" e "03" na mesma tabela)
  // O separador antes do codigo e obrigatorio: sem ele o motor partia o codigo
  // ao meio e lia "1" de "104740", dando o item 1 de Paranavai/PR como dono da
  // linha do 18.000 BTUs.
  // O codigo tambem pode vir com pontos, "34 165.6.198 ASPIRADOR DE PO" em
  // Salto/SP. Sem essa forma a leitura parava no "198" do codigo e nenhuma linha
  // de Salto se confirmava pelo numero.
  // O meio do codigo tem uma ou duas casas: "014.001.167" (Jaraguari/MS) e
  // "368.001.969" (Chapadao do Sul/MS) sao outra coisa e ficam de fora.
  // E com travessao depois do codigo: "0007 414334 - OSMOSE REVERSA PARA
  // PURIFICACAO DE AGUA" (Florianopolis/SC).
  // Nunca colado numa virgula: "R$ 17.864,76 Refresqueira" e o centavo do preco, e
  // lido como item fazia a linha da cota 77 de Bento Goncalves/RS passar pela do
  // item 76.
  // So depois do codigo: "10 - Sera adotado para o envio de lances" e clausula
  // (Diamante D'Oeste/PR), e com o travessao logo depois do numero ela passava
  // por abertura da linha do item 10.
  const ABERTURA = /(?:^|[^0-9,])(0*[0-9]{1,4})[.)\-]?(?:(?:\s+(?:[0-9]{5,9}|[0-9]{3}\.[0-9]{1,2}\.[0-9]{1,3})[.,)\-]*){1,2}\s*[-–]\s*|(?:\s+(?:[0-9]{5,9}|[0-9]{3}\.[0-9]{1,2}\.[0-9]{1,3})[.,)\-]*){0,2}\s*)(?:(?:un|und|unid|unidade|pc|pca|peca|cx|caixa|par|kit|servico|kg)\.?\s*)?$/i;
  // De que LOTE e a linha que comeca aqui.
  //
  // O PNCP nao tem campo de lote: a API entrega numeracao corrida de 1 a 100 e
  // quem separa em lotes e o texto do edital. Em Quedas do Iguacu/PR o item 74
  // da API e o "LOTE 37, ITEM 1" do edital, e e por esse par que se da lance.
  //
  // O lote e o ultimo anunciado ANTES da linha. A janela e de 4.000 caracteres:
  // um lote costuma ter poucos itens, e alem disso o cabecalho ja e outro.
  // De que LOTE e o item.
  //
  // O PNCP nao tem campo de lote: a API entrega numeracao corrida de 1 a 100 e
  // quem separa em lotes e o texto do edital. Em Quedas do Iguacu/PR o item 74
  // da API e o "LOTE 37, ITEM 1" do edital, e e por esse par que se da lance.
  //
  // A busca NAO parte do descritivo, e sim do nome do produto — porque o mesmo
  // item aparece duas vezes no edital: no termo de referencia, que descreve mas
  // nao usa lote, e na planilha de lotes, que so lista. O recorte vem do termo,
  // e ali o lote mais proximo estava a 20 e 33 mil caracteres de distancia: era
  // o cabecalho de outra parte do documento, e teria sido lido como se fosse o
  // do item.
  //
  // Na planilha o cabecalho fica colado na linha — nos itens que ja acertavam,
  // a 90 e 117 caracteres. Por isso a janela e curta: 600 caracteres. Cabecalho
  // longe nao e o do item.
  const RE_LOTE = /\bLOTE\s*(?:N?[\u00ba\u00b0o.]?\s*)?(\d{1,3})\b/gi;
  const JANELA_LOTE = 600;
  const posicoesDeLote = [];
  if (lotesDeVerdade) {
    RE_LOTE.lastIndex = 0;
    for (let m; (m = RE_LOTE.exec(secoes));) posicoesDeLote.push({ p: m.index, n: +m[1] });
  }
  const loteDoItem = (rotulo) => {
    if (!posicoesDeLote.length) return [];
    // o nome do produto e o que vem antes da primeira virgula ou do primeiro
    // par "campo: valor" — o resto e especificacao, que a planilha nao repete
    const nome = normIgual(String(rotulo)).split(/[,;:]/)[0].trim().slice(0, 24);
    if (nome.length < 8) return [];
    const vistos = new Map();
    for (let k = plano.indexOf(nome); k >= 0 && vistos.size < 30; k = plano.indexOf(nome, k + 1)) {
      for (let j = posicoesDeLote.length - 1; j >= 0; j--) {
        const L = posicoesDeLote[j];
        if (L.p >= k) continue;
        if (k - L.p <= JANELA_LOTE) vistos.set(L.n, (vistos.get(L.n) || 0) + 1);
        break;
      }
    }
    if (!vistos.size) return [];
    // todos os candidatos, do mais frequente para o menos
    return [...vistos.entries()].sort((x, y) => y[1] - x[1]).map(e => e[0]);
  };

  // A mesma linha, quando o edital imprime a QUANTIDADE entre o numero do item
  // e a unidade: "23 8,0 UND Forno micro-ondas 30 litros" (Mariopolis/PR).
  //
  // Vem antes da ABERTURA por ser mais exigente — pede numero, quantidade com
  // decimal E unidade —, entao nunca rouba uma linha dela. E precisa vir antes:
  // a ABERTURA, nessa linha, lia o "0" de "8,0" e devolvia item zero, que nao
  // existe em edital nenhum. Eram onze itens de Mariopolis/PR, todos com a
  // especificacao inteira no texto e o numero certo impresso ao lado.
  // A unidade e opcional porque o recuo do prefixo pode te-la engolido: a marca
  // do item 66 de Mariopolis/PR fica em "UND LIQUIDIFICADOR INDUSTRIAL", e o
  // que sobra antes dela e "...7.014,60 66 6,0 " — sem a unidade, que ja esta
  // dentro da celula. Sem isto o 66 nao se confirmava e ficava com a celula do
  // 65: os dois sao "Liquidificador Industrial" no catalogo do PNCP e so o
  // edital os separa, em baixa e alta rotacao.
  const ABERTURA_QTD = /(?:^|[^0-9])(0*[0-9]{1,4})\s+[0-9]{1,4}[.,][0-9]{1,3}\s*(?:(?:un|und|unid|unidade|pc|pca|peca|cx|caixa|par|kit|conj|cj|servico|kg)\.?)?\s*$/i;

  // Numero do item, codigo de catalogo, quantidade e unidade: "08 368956 6 UN
  // FORNO MICRO-ONDAS" (Renascenca/PR). A ABERTURA lia o "6 UN" — a quantidade
  // — como numero da linha, e o fogao do item 6, que tem "forno autolimpante"
  // no rotulo do PNCP, se confirmava na linha do micro-ondas e ficava com ela.
  // Codigo de quatro digitos para cima: "parafuso com bucha n 6 200 83 Unid" em
  // Sao Jose da Boa Vista/PR tem a medida e a quantidade antes do item 83.
  // Com dois codigos tambem: "1 119497 360770 10 unid BALANCA ELETRONICA" em
  // Campo Largo/PR (codigo interno e CATMAT).
  const ABERTURA_CAT_QTD = /(?:^|[^0-9.,])(0*[0-9]{1,4})(?:\s+[0-9]{4,9}){1,2}\s+[0-9]{1,5}\s*(?:un|und|unid|unidade|unidades)\.?\s*$/i;

  const numeroDaLinhaAntes = (pos) => {
    const antes = plano.slice(Math.max(0, pos - 34), pos);
    // O item seguido da referencia interna: "7 REF (CTI2288) Desumidificador de
    // ar" (UFSM, Santa Maria/RS). Lido o 2288, a linha do desumidificador do
    // item 18 parecia tao boa quanto a do 7.
    const rf = antes.match(/(?:^|[^0-9.,])(0*[0-9]{1,4})\s+ref\s+\([a-z]{2,5}[0-9]{2,6}\)\s*$/);
    if (rf && +rf[1] > 0) return +rf[1];
    // O item seguido do codigo de quatro digitos, com o nome em caixa alta
    // fechado por ponto e virgula: "; 26 8720 PROCESSADOR DE ALIMENTO;"
    // (Campinas/SP). Sem isso o numero lido era o 8720.
    const c4 = antes.match(/(?:^|[^0-9.,])(0*[0-9]{1,3})\s+[0-9]{4}\s+$/);
    if (c4 && +c4[1] > 0 && /^[A-ZÀ-Ú]{4,}[A-ZÀ-Ú ]*;/.test(secoes.slice(pos, pos + 60))) return +c4[1];
    // Item e quantidade, nessa ordem, quando a quantidade e a que o PNCP da para
    // aquele item: "ITEM QUANT. DESCRICAO ... 406,40 3 1 ASPIRADOR DE PO"
    // (Mariopolis/PR, edital 25). Lido o ultimo numero, a linha 3 passava por 1.
    // So logo depois do preco da linha de cima ou do cabecalho "VALOR TOTAL", e
    // com o nome em caixa alta em seguida.
    const iq = antes.match(/(?:,[0-9]{2}|total)\s+(0*[0-9]{1,3})\s+(0*[0-9]{1,4})\s+$/);
    if (iq && /^[A-ZÀ-Ú]{4,}/.test(secoes.slice(pos, pos + 10))
        && itens.some(it => it[0] === +iq[1] && Number(it[2]) === +iq[2])) return +iq[1];
    // Item, quantidade inteira e unidade: "01 117 UN Ventilador de teto"
    // (Pitangueiras/SP). Vale quando a quantidade e a do PNCP para esse item;
    // sem isso o 117 passava por numero do item, e a linha certa empatava com
    // cinco mil caracteres do estudo tecnico, que venciam por serem mais longos.
    // So com "UN"/"UND" sem ponto: com "Unid." (Serrana/SP, "7 06 Unid.
    // APARELHO DE AR CONDICIONADO: ...") a confirmacao caia no titulo da celula,
    // que o corpo logo abaixo separa, e o item ficava so com o titulo.
    const iqu = antes.match(/(?:^|[^0-9.,])(0*[0-9]{1,4})\s+([0-9]{1,5})\s+(?:UN|UND|un|und)\s*$/);
    if (iqu && itens.some(it => it[0] === +iqu[1] && Number(it[2]) === +iqu[2])) return +iqu[1];
    const q = antes.match(ABERTURA_QTD);
    if (q && +q[1] > 0) return +q[1];
    const c = antes.match(ABERTURA_CAT_QTD);
    if (c && +c[1] > 0) return +c[1];
    // O subtitulo "3.2.2. Item 02: Bebedouro de Coluna" (Valinhos/SP).
    const it = antes.match(/\bitem\s+(0*[0-9]{1,4})\s*:\s*$/);
    if (it && +it[1] > 0) return +it[1];
    // Numero, codigo, unidade e quantidade: "1 57651 UN 6 AR CONDICIONADO"
    // (Guimarania/MG) — o item e o primeiro.
    const cu = antes.match(/(?:^|[^0-9.,])(0*[0-9]{1,4})(?:\s+[0-9]{4,9}){1,2}\s+(?:un|und|unid|unidade|unidades)\.?\s+[0-9]{1,5}\s*$/i);
    if (cu && +cu[1] > 0) return +cu[1];
    // A unidade seguida de numero logo depois do nome entre parenteses e a
    // QUANTIDADE: "BEBEDOURO - 03 TORNEIRAS (CATJAR) UN 4 CATMAT: 618960"
    // (Jaraguari/MS). Lido como item, o 4 confirmava a linha do bebedouro para o
    // ar-condicionado do item 4. Fora dessa forma a mesma sequencia e o item: "4
    // Unid. 6 Impressora" (Guararapes/SP) e quantidade, unidade e item, e
    // "Quantidade Unid. 1 Notebook" e o cabecalho seguido do item 1.
    if (/\)\s*(?:un|und|unid|unidade|unidades)\.?\s+[0-9]{1,5}(?:,[0-9]{1,2})?\s*$/i.test(antes)) return null;
    // ... e no modelo do Compras.gov.br: "Unidade (UN) com 1 Unidade 6".
    if (/\bcom\s+1\s+unidade\s+[0-9]{1,5}\s*$/i.test(antes)) return null;
    const m = antes.match(ABERTURA);
    if (m && +m[1] > 0) return +m[1];
    // colado em outro numero, so vale com zero a esquerda: "75004" e o item 4,
    // "75" com o centavo nao e item nenhum
    const z = antes.match(/0{1,4}([1-9][0-9]{0,3})$/);
    return z ? +z[1] : null;
  };

  // Mesmo comprimento do plano, so com o hifen valendo espaco: serve de
  // segunda tentativa para a ancora, sem deslocar posicao nenhuma.
  const planoH = plano.replace(/-/g, ' ');


  // Recua a marca para incluir a palavra que o catalogo tirou do nome.
  //
  // A ancora encolhe ate "ar condicionado" porque o PNCP escreve "Aparelho Ar
  // Condicionado" e o edital escreve "Aparelho de ar condicionado" — o "de" no
  // meio impede o casamento da frase inteira. So que ai a marca cai no "ar", o
  // recorte abre em minuscula e o comecaNoMeio() o recusa como se fosse meio de
  // frase. Em Pelotas/RS os cinco aparelhos tinham a linha certa identificada e
  // os cinco eram jogados fora por isso.
  //
  // Recua no maximo uma palavra capitalizada e a preposicao seguinte, e so
  // quando ela esta colada na marca.
  // "AR" entra mesmo com duas letras: "06 AR CONDIONADO 9.000 BTUS" em Campina do
  // Monte Alegre/SP abria a celula em "CONDIONADO" e deixava o "AR" no fim da
  // celula de cima.
  // E o outro nome antes da barra: "28 Geladeira / Refrigerador domestico" e "47
  // Jarra eletrica/ Chaleira eletrica" (Santa Maria/RS). Com a marca depois da
  // barra o numero da linha nao era lido, e os itens ficavam sem descritivo.
  // "30 Geladeira / Refrigerador tipo | Frigobar, capacidade total entre 80 a
  // 122 litros" (Santa Maria/RS, edital 227): o nome da linha vem antes da
  // palavra do rotulo e tambem e do item.
  const PREFIXO = /((?<=\d\s)[A-ZÀ-Ú][a-zà-ÿ]{2,14}\s*\/\s*[A-ZÀ-Ú][a-zà-ÿ]{2,14}\s+tipo\s+|[A-ZÀ-Ú][A-Za-zÀ-ÿ]{2,14}(?:\s+[a-zà-ÿ]{3,14})?\s*\/\s*|[A-ZÀ-Ú][A-Za-zÀ-ÿ]{2,14}(?:\s+(?:de|da|do|DE|DA|DO)\s+|\s+)?|(?:AR|Ar)(?:\s+|-\s*))$/;
  function recuaPrefixo(pos) {
    const antes = secoes.slice(Math.max(0, pos - 40), pos);
    const m = antes.match(PREFIXO);
    // "Item" e cabecalho da tabela, nao nome de produto: em Diamante D'Oeste/PR
    // a celula abria "Item Maquina de lavar roupas..." e, com a palavra na
    // frente, o cortaNaRepeticao nao reconhecia a segunda maquina de lavar,
    // que comeca igual, e as duas linhas saiam numa celula so.
    if (m && /^item\b/i.test(m[1])) return pos;
    let p = m ? pos - m[1].length : pos;
    // A busca por proximidade marca no primeiro numero do rotulo ("9.000") e o
    // recuo acima volta so ate "CONDIONADO"; o "AR" antes dele e parte do nome.
    const ar = /^(?:AR|Ar)/.test(m ? m[1] : '') ? null : secoes.slice(Math.max(0, p - 4), p).match(/(?<![A-Za-zÀ-ÿ])(?:AR|Ar)(?:\s+|-\s*)$/);
    if (ar) p -= ar[0].length;
    // "FORNECIMENTO E INSTALACAO DE FOGAO INDUSTRIAL 8 BOCAS" (CEFET-MG, Belo
    // Horizonte/MG, edital 314, item 24, 08/10/2026): o recuo acima para em
    // "INSTALACAO DE", e o "FORNECIMENTO E" ficava no fim da celula de cima. Sem
    // ele a entrega instalada, que tira o item fora do RS e de SC, nao era vista.
    const forn = secoes.slice(Math.max(0, p - 20), p).match(/(?<![A-Za-zÀ-ÿ])(?:FORNECIMENTO|Fornecimento)\s+(?:E|e)\s+$/);
    if (forn && /^(?:INSTALA|Instala|MONTAGEM|Montagem)/.test(secoes.slice(p, p + 12))) p -= forn[0].length;
    return p;
  }
  // Uma marca por POSICAO, com todos os itens que casam ali. Guardar uma marca
  // por item dava marcas repetidas na mesma posicao quando dois itens sao o
  // mesmo produto, e o trecho entre duas marcas coladas tem tamanho zero: em
  // Salto/SP a geladeira do item 5 ficava sem descritivo e a do item 6, que e
  // identica, ficava com ele.
  // Ancora de uma palavra so nao vale no MEIO de uma frase.
  //
  // O item 29 de Mariopolis/PR e so "Liquidificador" no catalogo do PNCP, sem
  // nada antes do primeiro campo, e a ancora fica nessa palavra sozinha. Ela
  // casava tambem dentro de "conter uma jarra de liquidificador e 6
  // acessorios", no meio da celula do multiprocessador do item 72 — e como
  // cada marca fecha a celula anterior, o 72 terminava em "uma jarra de".
  //
  // Linha de tabela nao comeca depois de "de": comeca depois de numero, de
  // unidade ou de pontuacao. Vale so para a ancora de uma palavra; com duas ja
  // e especifica o bastante para nao cair no meio de frase.
  //
  // "tipo" e "como" NAO entram: "Refrigerador tipo Frigobar" e o nome do
  // produto, e nao uma mencao de passagem. Com eles na lista, o frigobar do
  // item 30 de Santa Maria/RS perdia a propria celula.
  //
  // Nem dentro de parenteses: o item 11 de Londrina/PR e so "Freezer" no
  // catalogo, e essa palavra sozinha casava dentro de "gabinete tipo duplex com
  // duas portas (freezer e refrigerador)" — no meio da celula dos itens 5 e 6,
  // que terminavam em "duas portas (".
  const NO_MEIO = /(?:^|[^a-z])(?:de|da|do|das|dos|e|ou|com|sem|para|em|no|na)[ ]+$|[(\[/]$/i;

  // A pesquisa de precos do Compras.gov.br anexada ao termo de referencia traz a
  // descricao do item COMPRADO POR OUTRO ORGAO: "Orgao: MINISTERIO DA DEFESA ...
  // Objeto: ... Descricao: Refresqueira material estrutura: ... capacidade: 16,
  // tensao: 220". O item 11 de Ponta Grossa/PR (edital 13) pede 15 litros e
  // 110 V e ficava com os 16 litros e 220 V do Exercito, porque o texto do
  // catalogo casava palavra por palavra. A marca ali continua fechando a celula
  // de cima, mas nao e candidata de item nenhum.
  // As zonas sao achadas uma vez por edital: a busca por proximidade pergunta
  // isso para cada palavra do texto.
  const zonasDePesquisa = [];
  for (const m of secoes.matchAll(/\bDescri[çc][ãa]o:\s/gi)) {
    if (!/[ÓO]rg[ãa]o:\s[^]{0,600}?\bObjeto:\s[^]{0,900}?$/i.test(secoes.slice(Math.max(0, m.index - 1600), m.index))) continue;
    const ini = m.index + m[0].length, fonte = secoes.indexOf('Fonte:', ini);
    // Ate o "Fonte:" que fecha a compra citada, que traz ainda a descricao do
    // CATMAT ("CatMat: 445212 - Refresqueira - Material Estrutura: ...").
    zonasDePesquisa.push([ini, fonte < 0 || fonte - ini > 8000 ? ini + 300 : fonte]);
  }
  const naPesquisaDePreco = p => zonasDePesquisa.some(([a, b]) => p >= a && p <= b);
  const porPos = new Map();
  const semAncora = [];
  // Marcas de pouca prova — a da busca por proximidade e a do nome de uma
  // palavra so logo depois de ponto e virgula —, que saem se o item acha a
  // linha confirmada pelo numero (logo antes da quinta via).
  const fracas = [];
  const marcaFraca = (pos, i) => fracas.push([pos, i]);
  itens.forEach((it, i) => {
    const achado = ancoraDe(plano, planoH, it[1], k => !naPesquisaDePreco(k));
    if (!achado) { semAncora.push(i); return; }
    const { ancora: a, plano: onde } = achado;
    const umaPalavra = !a.includes(" ");
    let de = 0;
    for (;;) {
      const k0 = onde.indexOf(a, de);
      if (k0 < 0) break;
      if (umaPalavra && NO_MEIO.test(onde.slice(Math.max(0, k0 - 14), k0))) { de = k0 + a.length; continue; }
      // Nem como NOME DE CAMPO: "Faixa de temperatura: Modo refrigerador:
      // aproximadamente 0°C a +8°C; Modo freezer: ate, no minimo, -18°C" e o
      // meio da especificacao do freezer do item 13 de Ponta Grossa/PR (edital
      // 13), que terminava ali, cortado pela propria marca.
      if (umaPalavra && /^\s*(?:\([^)]{0,12}\)\s*)?:/.test(onde.slice(k0 + a.length, k0 + a.length + 18))) { de = k0 + a.length; continue; }
      const k = recuaPrefixo(k0);
      if (!porPos.has(k)) porPos.set(k, []);
      porPos.get(k).push(i);
      if (umaPalavra && /;\s+$/.test(secoes.slice(Math.max(0, k - 3), k))) marcaFraca(k, i);
      de = k0 + a.length;
    }
  });

  // Quem nao casou pela frase exata tenta pela proximidade das palavras. Os
  // tokens sao montados uma vez so: sao editais de centenas de milhares de
  // caracteres, e refazer isso por item deixaria a rodada inviavel.
  if (semAncora.length) {
    const tokens = [];
    // A forma colada NAO entra aqui.
    //
    // Tentei acrescenta-la para o item 80 de Quedas do Iguacu/PR ("FORNO
    // MICROONDAS" no catalogo, "MICRO-ONDAS" no edital) e nao resolveu: o que
    // falta ali e a palavra "forno", que o edital nao usa. Em compensacao, o
    // token a mais por palavra hifenizada encurtava o alcance da janela de 45 e
    // custou tres itens que estavam certos — os dois "AR CONDIONADO" de Campina
    // do Monte Alegre/SP e o ventilador de Santa Rita do Passa Quatro/SP.
    for (const m of plano.matchAll(/[a-z]+|\d[\d.,]*\d|\d/g)) tokens.push({ p: m.index, w: limpaNum(m[0]) });
    for (const i of semAncora) {
      const pos = marcaPorProximidade(tokens, palavrasDoItem(itens[i][1]),
                                     itens[i][0], numeroDaLinhaAntes, p => !naPesquisaDePreco(p));
      if (pos < 0) continue;
      const posL = recuaPrefixo(pos);
      if (!porPos.has(posL)) porPos.set(posL, []);
      porPos.get(posL).push(i);
      // Depois de ponto final a marca abre linha de verdade, mesmo que de outra
      // copia da tabela: "...assistencia tecnica autorizada. | Lavadora de alta
      // pressao" (Diamante D'Oeste/PR). Tirada, a chaleira do item 11 levava a
      // lavadora do 12 junto.
      if (!/[.!?]\s+$/.test(secoes.slice(Math.max(0, posL - 3), posL))) marcaFraca(posL, i);
    }
  }
  // Terceira via: o NUMERO do item impresso na abertura da linha.
  //
  // A ancora e o nome que o catalogo do PNCP usa, e o edital nem sempre usa o
  // mesmo. Em Santa Maria/RS o item 46 e "Cafeteira Eletrica" no PNCP e
  // "Cafeteira automatica" no edital; o 28 e "Refrigerador Duplex" no PNCP e
  // "Refrigerador domestico" no edital. A ancora entao nao achava a celula
  // propria e casava na do VIZINHO, que por acaso usa a grafia do catalogo — e
  // a regra que proibe dois rotulos com o mesmo texto zerava os dois. Eram oito
  // itens so nesse edital, todos com a especificacao inteira ali no texto.
  //
  // So que o edital imprime o numero do item colado no nome do produto
  // ("...232,0000 46 Cafeteira automatica com capacidade minima de 6 litros"),
  // e o par numero-certo + primeira-palavra-do-produto nao acontece por acaso.
  //
  // Procura a primeira palavra do NOME do produto que tenha cinco letras ou
  // mais. Nao e a primeira palavra e ponto: "Aparelho Ar Condicionado" perde o
  // "aparelho" por ser generico e sobra "ar", que casaria em qualquer lugar do
  // edital. Com esta regra sobra "condicionado", e os tres aparelhos de
  // Mariopolis/PR — 12.000, 24.000 e 32.000 BTUs — acham a propria linha.
  //
  // So o nome, ate a primeira virgula ou o primeiro campo: dali para a frente e
  // especificacao, e "inoxidavel" nao identifica produto nenhum.
  //
  // O numero sozinho nao basta, porque nem todo numero impresso antes de um
  // nome e numero de item. Em Descalvado/SP a lista de quantidades diz
  // "...Ar-condicionado 48.000 BTUs, tipo Split 06 Cortina de Ar 200cm,
  // potencia 600w": o "06" ali e a QUANTIDADE da linha de cima, e a cortina que
  // vem depois e a de 200cm, que e outro item. Entao a linha tambem precisa
  // ABRIR falando deste item — nas primeiras palavras, nao em qualquer ponto
  // dela, senao a propria lista de quantidades, que cita as tres cortinas em
  // seguida, passaria no teste.
  const ABRE = 48;
  const numsDoItem = itens.map(x => new Set(palavrasDoItem(x[1]).filter(w => /^[0-9]/.test(w))));
  const numsDoEdital = new Set();
  for (const c of numsDoItem) for (const n of c) numsDoEdital.add(n);

  itens.forEach((it, i) => {
    const nome = (normIgual(it[1]).replace(GENERICAS, '').split(/[,;:]/)[0].match(/[a-z]{5,}/) || [''])[0];
    if (nome.length < 5) return;
    const meus = numsDoItem[i];
    for (let k = plano.indexOf(nome); k >= 0; k = plano.indexOf(nome, k + 1)) {
      // O numero e procurado em tres pontos: na palavra achada, no comeco da
      // linha e UMA palavra atras.
      //
      // A palavra achada nem sempre e a primeira do nome: "Aparelho Ar
      // Condicionado" perde o generico e sobra "ar", curto demais para procurar,
      // entao a busca cai em "condicionado" e o numero do item fica antes do
      // "Ar". O recuaPrefixo nao alcanca porque exige tres letras na palavra.
      //
      // Uma palavra, e nao tres: andando mais para tras o numero encontrado ja e
      // o da celula anterior, ou um pedaco de preco que por acaso bate. Com tres
      // passos Itaporanga/SP perdeu vinte itens de uma vez, por marcas plantadas
      // no meio das celulas certas.
      let inicio = k;
      if (numeroDaLinhaAntes(inicio) !== it[0]) {
        inicio = recuaPrefixo(k);
        if (numeroDaLinhaAntes(inicio) !== it[0]) {
          const antes = plano.slice(Math.max(0, k - 20), k).match(/(\S+\s*)$/);
          if (!antes) continue;
          inicio = k - antes[1].length;
          if (numeroDaLinhaAntes(inicio) !== it[0]) continue;
        }
      }
      // Recua o prefixo como a ancora recua, senao as duas vias marcam pontos
      // vizinhos na MESMA linha e o trecho entre elas fica com tres caracteres:
      // a ancora de Mariopolis/PR parava em "UND Ar condicionado" e esta via em
      // "Ar condicionado", e o "UND" sozinho virava a celula de um dos dois.
      inicio = recuaPrefixo(inicio);
      const abre = new Set(fatiaTexto(secoes.slice(inicio, inicio + ABRE)).map(limpaNum));
      const alheio = [...abre].some(w => numsDoEdital.has(w) && !meus.has(w));
      const meu = [...abre].some(w => meus.has(w));
      if (alheio && !meu) continue;
      const pos = inicio;
      if (!porPos.has(pos)) porPos.set(pos, []);
      if (!porPos.get(pos).includes(i)) porPos.get(pos).push(i);
    }
  });

  // Quarta via: a abertura de linha COMPLETA, com o numero do item.
  //
  // Quando o edital chama o produto por outro nome, nenhuma das vias acima acha
  // a linha: o item 11 de Renascenca/PR e "Refrigerador Duplex" no PNCP e
  // "GELADEIRA FRENCH DOOR" no edital, o 26 de Mariopolis/PR e "Refrigerador
  // Domestico" no PNCP e "Geladeira / refrigerador" no edital. So que a linha
  // abre com o numero do item, o codigo ou a quantidade e a unidade — "11 470946
  // 1 UN GELADEIRA", "26 5,0 UND Geladeira" —, e essa sequencia inteira nao
  // acontece por acaso. Mesmo assim a cabeca da linha precisa ter uma palavra
  // do rotulo, para que um desencontro de numeracao entre o PNCP e o edital nao
  // ponha a especificacao de outro produto no item.
  // Tambem numero e dois codigos antes do nome em caixa alta: "01 633460 121720
  // FOGAO GAS 04 BOCAS" em Ponta Grossa/PR, onde o PNCP chama o item 1 de "Forno
  // A Gas Para Cozinha".
  // E numero e codigo de quatro digitos antes do nome em caixa alta fechado por
  // ponto e virgula: "26 8720 PROCESSADOR DE ALIMENTO; INDUSTRIAL,
  // MULTIPROCESSADOR DE ALIMENTOS" em Campinas/SP.
  // E numero e um codigo de catalogo antes do nome com inicial maiuscula, logo
  // depois do fim da linha de cima (ponto ou preco): "...7.526,80 13 274935
  // Extrator de suco; corpo em aco inoxidavel" (Nova Esperanca/PR), o
  // "Espremedor Fruta" do PNCP. Nunca depois da contagem de folhas: "15 de 24 2
  // 306105 Unidade (UN) com 1 Unidade" e a coluna do modelo do Compras.gov.br
  // quebrando a pagina no meio da especificacao (Vicosa/MG).
  // E o numero depois das linhas de preencher da proposta: "Unidade 2.721,3800
  // 1,00 _______________ _____________ 19 Estufa eletrica para aquecimento de
  // marmitas" (UFSM, Santa Maria/RS, edital 235), o "Aquecedor De Marmita" do
  // PNCP. E o numero com zeros, o codigo e um travessao: "0007 414334 - OSMOSE
  // REVERSA PARA PURIFICACAO DE AGUA - APARELHO..." (Florianopolis/SC, edital
  // 149), o "Aparelho Purificador De Agua" do PNCP.
  const LINHA_NUMERADA = n => new RegExp('(?:(?:^|\\s)0*' + n + '\\s+(?:\\d{4,9}\\s+\\d{1,5}\\s+(?:UNIDADES?|UNID|UND|UN)\\.?\\s+|\\d{1,4},\\d{1,2}\\s+(?=(?:UNIDADES?|UNID|UND|UN)\\.?\\s)|\\d{5,9}\\s+\\d{5,9}\\s+(?=[A-Z\\u00c0-\\u00da]{3,})|\\d{4}\\s+(?=[A-Z\\u00c0-\\u00da]{4,}[A-Z\\u00c0-\\u00da ]*;))|(?:(?<=[.;]\\s)|(?<=\\d,\\d{2}\\s))0*' + n + '\\s+\\d{5,9}\\s+(?!Unidade\\b)(?=[A-Z\\u00c0-\\u00da][a-z\\u00e0-\\u00ff]{3,})|(?<=_{5,}\\s)0*' + n + '\\s+(?=[A-Z\\u00c0-\\u00da][a-z\\u00e0-\\u00ff]{3,})|(?:^|\\s)0*' + n + '\\s+\\d{5,9}\\s+-\\s+(?=[A-Z\\u00c0-\\u00da]{3,}))(?=[A-Z\\u00c0-\\u00da])', 'g');
  itens.forEach((it, i) => {
    if (!Number.isInteger(it[0])) return;
    if ([...porPos].some(([p, l]) => l.includes(i) && numeroDaLinhaAntes(p) === it[0])) return;
    const alvo = palavrasDoItem(it[1]).filter(w => !/^[0-9]/.test(w));
    for (const m of secoes.matchAll(LINHA_NUMERADA(it[0]))) {
      const pos = m.index + m[0].length;
      if (numeroDaLinhaAntes(pos) !== it[0]) continue;
      const cab = new Set(fatiaTexto(secoes.slice(pos, pos + CABECA)).map(limpaNum));
      // Com o plural: "Maquina Lavar Roupa" no PNCP e "30 13440 Lavadora
      // semiautomatica de roupas tipo tanquinho" (Pinhal de Sao Bento/PR).
      if (!alvo.some(w => cab.has(w) || cab.has(w + 's') || cab.has(w + 'es'))) continue;
      if (!porPos.has(pos)) porPos.set(pos, []);
      if (!porPos.get(pos).includes(i)) porPos.get(pos).push(i);
    }
  });

  // Via da QUANTIDADE: numero do item, codigo, titulo em caixa alta, unidade e a
  // quantidade que o PNCP informa para o item. "85 601114 REFRIGERADOR - MINI
  // CAMARA PARA CONGELADOS - 02 PORTAS - CAPACIDADE APROXIMADA DE 1.900 LITROS
  // UNIDADE 10 R$ 19.263,27" (Bento Goncalves/RS) e o item 85, que o catalogo do
  // PNCP chama de "Conjunto Camara Fria" — nenhuma palavra em comum para as
  // outras vias, mas numero e quantidade juntos nao coincidem por acaso.
  itens.forEach((it, i) => {
    if (!Number.isInteger(it[0]) || !Number.isInteger(it[2])) return;
    if ([...porPos].some(([p, l]) => l.includes(i) && numeroDaLinhaAntes(p) === it[0])) return;
    const re = new RegExp('(?:^|\\s)0*' + it[0] + '\\s+\\d{4,9}\\s+(?=[A-Z\\u00c0-\\u00da][^a-z\\u00e0-\\u00ff]{3,200}?\\s(?:UNIDADES?|UNID|UND|UN|CONJUNTO|CONJ|PAR|KIT|JOGO)\\s+0*' + it[2] + '\\s+R\\$)', 'g');
    for (const m of secoes.matchAll(re)) {
      const pos = m.index + m[0].length;
      if (!porPos.has(pos)) porPos.set(pos, []);
      if (!porPos.get(pos).includes(i)) porPos.get(pos).push(i);
    }
  });

  // A quantidade no FIM da linha, como no modelo da AGU: "6 Juicer
  // Especificacoes: Centrifuga de Alimentos tipo juicer... 486489 Unidade 01 R$
  // 709,90" (Botucatu/SP). O PNCP chama o item 6 de "Multiprocessador
  // Alimentos" e o edital de "Juicer", entao nenhuma via por palavra acha a
  // linha; e o numero dela vem logo depois dos valores da linha de cima — ou do
  // cabecalho da folha, quando a folha vira entre as duas. Vale com o numero
  // do item abrindo e, no fim da mesma linha, a quantidade que o PNCP informa.
  itens.forEach((it, i) => {
    if (!Number.isInteger(it[0]) || !Number.isInteger(it[2])) return;
    if ([...porPos].some(([p, l]) => l.includes(i) && numeroDaLinhaAntes(p) === it[0])) return;
    const re = new RegExp('(?:R\\$\\s*[\\d.]+,\\d{2}|Inova[\\u00e7c][\\u00e3a]o\\s+\\d{1,3}\\s+de\\s+\\d{1,3})\\s+0*' + it[0] + '\\s+(?=[A-Z\\u00c0-\\u00da][a-z\\u00e0-\\u00ff]{2,})', 'g');
    for (const m of secoes.matchAll(re)) {
      const pos = m.index + m[0].length;
      if (numeroDaLinhaAntes(pos) !== it[0]) continue;
      // e o preco unitario do PNCP logo depois da quantidade: numero e quantidade
      // coincidem por acaso numa tabela comprida, os tres juntos nao.
      const fimDaLinha = secoes.slice(pos, pos + 3000).match(/\s\d{4,9}\s+(?:Unidades?|UNIDADES?|Und|UND|Un|UN)\s+0*(\d{1,5})\s+R\$\s*([\d.]+,\d{2})/);
      if (!fimDaLinha || +fimDaLinha[1] !== it[2]) continue;
      if (typeof it[4] !== 'number' || Math.abs(+fimDaLinha[2].replace(/\./g, '').replace(',', '.') - it[4]) > 0.011) continue;
      if (!porPos.has(pos)) porPos.set(pos, []);
      if (!porPos.get(pos).includes(i)) porPos.get(pos).push(i);
    }
  });

  // A mesma prova pela quantidade, sem numero de linha: o nome do produto e, logo
  // depois da descricao, a unidade com a quantidade do PNCP. Em Sao Paulo/SP
  // (edital 1081) os grupos recomecam a numeracao, e o ventilador do item 5 e o
  // "1 Ventiladores de Coluna - 50cm ... Unidade 180" do Grupo 02. So para quem
  // nao tem marca nenhuma, e com duas palavras do rotulo na descricao.
  {
    const comMarca = new Set();
    for (const l of porPos.values()) for (const j of l) comMarca.add(j);
    itens.forEach((it, i) => {
      if (comMarca.has(i) || !Number.isInteger(it[2]) || it[2] < 2) return;
      const nome = (normIgual(it[1]).replace(GENERICAS, '').split(/[,;:]/)[0].match(/[a-z]{5,}/) || [''])[0];
      if (nome.length < 5) return;
      const alvo = palavrasDoItem(it[1]).filter(w => !/^[0-9]/.test(w));
      // Todas as palavras do NOME, antes do primeiro campo, tem de estar na
      // descricao: "Carrinho Distribuicao material bandeja: ..." nao e o
      // "Carrinho plataforma para transporte de cargas" de Ponta Grossa/PR, por
      // mais que os dois sejam de chapa de aco e venham em 6 unidades.
      const nomeInteiro = normIgual(it[1]).split(/\s+(?:material|tipo|capacidade|caracteristicas|cor|potencia|tensao|voltagem|aplicacao|modelo|largura|altura|comprimento|diametro|quantidade|acabamento|funcionamento|componentes|sistema|frequencia|temperatura|peso|dimensoes|vazao|consumo|acionamento|rotacao|garantia|normas|funcoes|faixa|acessorios)\b[^:]{0,30}:\s/)[0].replace(GENERICAS, '');
      const doNome = (nomeInteiro.match(/[a-z]{4,}/g) || []).filter(w => !VAZIAS.has(w));
      const QTD = new RegExp('(?:^|\\s)(?:Unidade|UNIDADE|UNID\\.?|Unid\\.?|UN|Un|UND|Und)\\s+0*' + it[2] + '(?=\\s|$)');
      for (let k = plano.indexOf(nome); k >= 0; k = plano.indexOf(nome, k + 1)) {
        if (k > 0 && /[a-z0-9]/.test(plano[k - 1])) continue;
        if (!/[A-ZÀ-Ú]/.test(secoes[k])) continue;
        const trecho = secoes.slice(k, k + 700);
        const q = QTD.exec(trecho);
        if (!q) continue;
        const cab = new Set(fatiaTexto(trecho.slice(0, q.index)).map(limpaNum));
        if (alvo.filter(w => cab.has(w)).length < 2) continue;
        if (!doNome.every(w => [...cab].some(c => c.startsWith(w)))) continue;
        const pos = recuaPrefixo(k);
        if (!porPos.has(pos)) porPos.set(pos, []);
        if (!porPos.get(pos).includes(i)) porPos.get(pos).push(i);
      }
    });
  }

  // A mesma abertura de linha nas outras copias da tabela. Diamante D'Oeste/PR
  // publica a especificacao tres vezes; a lavadora de alta pressao do item 12 so
  // tinha marca na primeira copia, e nas outras duas a chaleira do item 11
  // seguia por cima da linha dela — e, mais comprida, ganhava. Sessenta
  // caracteres iguais do comeco da linha nao se repetem por acaso.
  {
    // So entre aberturas depois de ponto final, que e como essas copias sem
    // numero de linha separam um produto do outro; em tabela com colunas o
    // mesmo comeco repetido leva preco e quantidade da copia de baixo.
    const depoisDePonto = p => /[.]\s+$/.test(secoes.slice(Math.max(0, p - 3), p));
    const ja = new Set(porPos.keys());
    for (const [p, l] of [...porPos]) {
      const cabeca = secoes.slice(p, p + 60);
      if (cabeca.length < 60 || !/^[A-ZÀ-Ú][a-zà-ÿ]/.test(cabeca) || !depoisDePonto(p) || naPesquisaDePreco(p)) continue;
      for (let k = secoes.indexOf(cabeca); k >= 0; k = secoes.indexOf(cabeca, k + 1)) {
        // Na copia o ponto pode ter caido: "...assistencia tecnica autorizada
        // Lavadora de alta pressao" (a segunda copia de Diamante D'Oeste/PR).
        if (k === p || ja.has(k) || naPesquisaDePreco(k)
            || !(depoisDePonto(k) || /[a-zà-ÿ]\s+$/.test(secoes.slice(Math.max(0, k - 3), k)))) continue;
        porPos.set(k, [...l]);
        ja.add(k);
      }
    }
  }

  // A marca fraca de quem ja tem a linha confirmada pelo numero sai. Em
  // Campinas/SP a busca por proximidade pos o multiprocessador do item 26 em
  // "...CAPACIDADE DA TIGELA DE 4,7 A 7 | LITROS APROXIMADAMENTE", e o nome
  // "TIGELA" dos itens 31 e 42 marcava "...ALUMINIO FUNDIDO; | TIGELA EM ACO
  // INOX" — as duas no meio da linha da batedeira do item 2, que saia cortada.
  // As linhas "26 8720 PROCESSADOR DE ALIMENTO;" e "42 8720 TIGELA;" existem.
  for (const [pos, i] of fracas) {
    const l = porPos.get(pos);
    if (!l || !l.includes(i) || numeroDaLinhaAntes(pos) === itens[i][0]) continue;
    if (![...porPos].some(([p, m]) => p !== pos && m.includes(i) && numeroDaLinhaAntes(p) === itens[i][0])) continue;
    l.splice(l.indexOf(i), 1);
    if (!l.length) porPos.delete(pos);
  }

  // Quinta via: a linha que ABRE com o nome do produto, sem numero nenhum.
  //
  // Em Diamante D'Oeste/PR a tabela saiu sem a coluna do numero e da
  // quantidade, e as descricoes vem uma atras da outra: "...garantia minima de
  // 12 meses contra defeitos de fabricacao Geladeira dupex, Frost Free,
  // capacidade minima 480 litros..." e "...material equivalente. Televisor
  // Smart TV LED...". O catalogo do PNCP chama a geladeira de "Refrigerador
  // Duplex" e a secadora de "Maquina Secar Roupa", entao nenhuma ancora achava
  // essas linhas, e o forno do item 3 saia com a geladeira e a secadora dentro.
  //
  // A abertura e o nome com a inicial maiuscula depois de fim de frase ou de
  // palavra minuscula — a linha anterior termina sem ponto —, e o nome tem de
  // ser da CLASSE de algum item do edital. Marca para todos os itens daquela
  // classe que nao tem a linha confirmada pelo numero: a escolha entre as
  // candidatas continua com as regras de sempre, e a capacidade decide entre
  // duas maquinas de lavar iguais.
  const classeDoItem = itens.map(it => classeDoRotulo(it[1]));
  const classesDoEdital = new Set(classeDoItem.filter(Boolean));
  // Depois de palavra toda minuscula ("fabricacao Geladeira dupex"): "Unid Caixa
  // de Ferramentas" (Sao Jose da Boa Vista/PR) nao abre linha. E ai, quando o
  // nome nao e de uma classe conhecida, ele tambem segue em minuscula.
  // Tambem depois do subtitulo numerado: "3.2.4. Item 04: Micro-ondas 30 litros
  // Prata" (Valinhos/SP), em que o catalogo diz "Forno Microondas".
  const ABRE_NOME = /(?:(?<=[.;])|(?<=\bItem)|(?<=\bItem\s+\d{1,3}\s*:)|(?<=(?:^|\s)[a-zà-ÿ]+))\s+(?=[A-ZÀ-Ú][a-zà-ÿ])/g;
  const CONHECIDAS = new Set(CLASSES.map(x => x[0]));
  const aberturasPorClasse = new Map();
  for (const m of secoes.matchAll(ABRE_NOME)) {
    const pos = m.index + m[0].length;
    const c = classeDoInicio(plano.slice(pos, pos + 40));
    // So as classes com sinonimo conhecido. A palavra solta como classe marcava
    // "...condensacao da porta; Camara com isolamento termico" para a camara fria
    // de Bento Goncalves/RS e cortava a especificacao do forno combinado ali.
    if (!c || !classesDoEdital.has(c) || !CONHECIDAS.has(c)) continue;
    // Nome citado no meio da frase nao abre linha: "jarra de Liquidificador",
    // "Refrigerador tipo Frigobar".
    if (/(?:^|[^a-z])(?:de|da|do|das|dos|e|ou|com|sem|para|em|no|na|um|uma|o|a|os|as|ao|tipo|como|pelo|pela)\s+$/.test(plano.slice(Math.max(0, pos - 14), pos))) continue;
    if (!aberturasPorClasse.has(c)) aberturasPorClasse.set(c, []);
    aberturasPorClasse.get(c).push(pos);
  }
  // So para o item que nao tem marca NENHUMA. Cada marca nova fecha a celula de
  // quem vem antes, e dar marca por classe a itens que ja tinham a sua linha
  // cortava celulas certas pelo meio em nove editais — "Split Hi-Wall" no meio
  // da especificacao de um ar-condicionado, "Caixa" no meio de uma lista.
  // Marca no meio de frase nao conta: ela cai no filtro logo abaixo, e o item de
  // Diamante D'Oeste/PR que so tinha uma dessas ficava sem marca nenhuma.
  // Tambem depois de travessao: "1 Bebedouro Industrial — bebedouro industrial
  // de coluna, com 2 saidas" (Luz/MG) e o nome repetido na descricao, e a marca
  // ali deixava a linha com as duas palavras do titulo e mais nada.
  // E dentro de lista: depois de marcador ("Caracteristicas minimas: ● Balanca
  // eletronica digital de plataforma") ou, em minuscula, depois de dois-pontos
  // ("• Tipo: aquecedor de agua a gas de passagem"), ambos em Bento
  // Goncalves/RS. A marca ali partia a especificacao do proprio item, que saia
  // terminando em "Caracteristicas minimas: ●".
  // Minuscula tambem depois de numero solto no meio da frase ("Possuir, no
  // minimo, 02 bicos/torneiras", "Acompanhar, no minimo, 01 grelha") e depois
  // de artigo ("OBS.: A grelha devera possuir"); e depois de ponto e virgula,
  // mesmo em maiuscula, e o proximo elemento da lista ("...alimentos
  // refrigerados; Freezer capaz de operar"). Todos em Bento Goncalves/RS, onde
  // cada uma dessas marcas cortava a especificacao de outro item no meio.
  const noMeioDaFrase = p => {
    const antes = secoes.slice(Math.max(0, p - 16), p);
    if (/^[a-zà-ÿ]/.test(secoes.slice(p, p + 1)) && (/(?:[a-zà-ÿ,:]|[—–])\s+$/.test(antes)
        || /[a-zà-ÿ,:]\s+\d{1,3}\s+$/.test(antes) || /(?:^|[\s.:;])[AO]\s+$/.test(antes))) return true;
    // Em caixa alta, o artigo ou a preposicao entre duas palavras: "PERMITE
    // ADICIONAR INGREDIENTES A | TIGELA DURANTE O PREPARO" (Campinas/SP) e a
    // batedeira falando da tigela, nao a linha da tigela dos itens 31 e 42.
    if (/^[A-ZÀ-Ú]{3}/.test(secoes.slice(p, p + 3))
        && /[A-ZÀ-Ú]{3,}\s+(?:A|O|AS|OS|AO|DE|DA|DO|DAS|DOS|NA|NO|EM|COM|SEM|PARA|PELA|PELO)\s+$/.test(secoes.slice(Math.max(0, p - 30), p))) return true;
    // O ponto e virgula nao vale para a abertura pelo nome da classe: em Diamante
    // D'Oeste/PR a linha da poltrona termina em "...para o piso;" e a da
    // fritadeira comeca logo depois.
    return /[●•]\s*$/.test(antes) || (/[a-zà-ÿ)];\s+$/.test(antes) && !marcasDeClasse.has(p));
  };
  const temMarca = new Set();
  const marcasDeClasse = new Set();
  for (const [p, l] of porPos) if (!noMeioDaFrase(p)) for (const i of l) temMarca.add(i);
  itens.forEach((it, i) => {
    const c = classeDoItem[i];
    if (!c || !aberturasPorClasse.has(c) || temMarca.has(i)) return;
    for (const pos of aberturasPorClasse.get(c)) {
      if (!porPos.has(pos)) porPos.set(pos, []);
      if (!porPos.get(pos).includes(i)) porPos.get(pos).push(i);
      marcasDeClasse.add(pos);
    }
  });
  // Sexta via, para o item que continua sem marca valida: o NOME do produto, a
  // primeira palavra do rotulo, em caixa alta logo depois do codigo de catalogo
  // — "4) 295556 142029 REFRESQUEIRA INDUSTRIAL, nova, de primeiro uso". O item
  // 11 de Ponta Grossa/PR (edital 13) so casava na pesquisa de precos, e o termo
  // numera a segunda tabela a partir de 1. Vale so com uma ocorrencia assim no
  // edital inteiro e com a palavra de nenhum outro rotulo.
  const comMarcaValida = new Set();
  for (const [p, l] of porPos) if (!noMeioDaFrase(p) && !naPesquisaDePreco(p)) for (const i of l) comMarcaValida.add(i);
  itens.forEach((it, i) => {
    if (comMarcaValida.has(i)) return;
    const w = (normIgual(String(it[1])).match(/[a-z]+/) || [''])[0];
    if (w.length < 6 || /^(?:aparelho|equipamento|conjunto|maquina|material|produto)$/.test(w)) return;
    if (itens.some((jt, j) => j !== i && normIgual(String(jt[1])).includes(w))) return;
    const achados = [];
    for (const m of plano.matchAll(new RegExp('(?<=\\b\\d{5,9}\\s+)' + w + '\\b', 'g'))) {
      const original = secoes.slice(m.index, m.index + w.length);
      if (original === original.toUpperCase() && !naPesquisaDePreco(m.index)) achados.push(m.index);
    }
    if (achados.length !== 1) return;
    if (!porPos.has(achados[0])) porPos.set(achados[0], []);
    if (!porPos.get(achados[0]).includes(i)) porPos.get(achados[0]).push(i);
  });

  // Marca no MEIO DE UMA FRASE nao abre celula: minuscula logo depois de palavra
  // ou virgula e continuacao do texto de cima. A busca por proximidade marcou o
  // item 38 de Bento Goncalves/RS em "...adequada ao uso continuo em | cozinha
  // profissional; ● Filtros metalicos", e essa marca cortava a propria celula
  // verdadeira ao meio. O serve() ja recusaria o trecho que comeca assim; o
  // estrago era so o corte que ela fazia no vizinho.
  const posicoes = [...porPos.keys()].sort((a, b) => a - b).filter(p => {
    const meioDeFrase = noMeioDaFrase(p);
    if (meioDeFrase) porPos.delete(p);
    return !meioDeFrase;
  }).filter((p, k, lista) => {
    // O titulo da linha e a especificacao dela, separados so pela unidade e pelos
    // precos: "04 618525 APARELHO DE AR-CONDICIONADO TIPO SPLIT HI-WALL - 12.000
    // BTU/H UNIDADE 72 R$ 2.013,00 R$ R$ 144.936,00 | Aparelho de
    // ar-condicionado tipo Split Hi-Wall, com capacidade..." (Bento
    // Goncalves/RS). A marca no comeco da especificacao partia a linha em duas, o
    // titulo ficava confirmado pelo numero e ganhava, e os aparelhos saiam so com
    // o titulo. Sendo do mesmo item, a segunda marca sai e a linha fica inteira.
    // A anterior e a ultima que FICOU: se o titulo ja engoliu uma marca, a
    // especificacao se junta a ele, e nao a marca que saiu ("78 601112
    // REFRIGERADOR - | FREEZER HORIZONTAL 02 PORTAS - 530 LITROS UNIDADE 18 R$...
    // | Freezer horizontal de grande capacidade", Bento Goncalves/RS).
    const ant = lista.slice(0, k).reverse().find(q => porPos.has(q));
    if (ant === undefined) return true;
    const entre = secoes.slice(ant, p);
    // Tambem o titulo em caixa alta logo antes da especificacao, sem unidade
    // nem preco no meio: "1 11127 AR CONDICIONADO SPLIT 12.000 BTUS QUENTE/FRIO
    // | Ar Condicionado. Sistema de geracao quente/frio..." e "2 11128 AR
    // CONDICIONADO SPLIT 18.000 BTUS QUENTE/FRIO Especificacoes: | Ar
    // Condicionado." (Pinhal de Sao Bento/PR). Partida, a linha saia "FRIO Ar
    // Condicionado..." num item e so com o titulo no outro. So quando o titulo
    // abre com o numero do item e a especificacao nao tem numero proprio.
    // Nem quando a especificacao repete o titulo: ai o titulo e so a primeira
    // copia do mesmo texto ("BLOCO DIGESTOR, TEMPERATURA: ... | BLOCO DIGESTOR,
    // TEMPERATURA: ...", Montes Claros/MG).
    const soLetras = x => normIgual(x).replace(/[^a-z0-9]+/g, ' ').trim();
    const tituloSo = /^[^a-zà-ÿ]{3,100}(?:Especifica[çc][õo]es\s*:?\s*)?$/.test(entre)
      && porPos.get(ant).some(i => numeroDaLinhaAntes(ant) === itens[i][0]) && numeroDaLinhaAntes(p) === null
      && !(soLetras(entre).length >= 40 && soLetras(secoes.slice(p, p + 400)).includes(soLetras(entre)));
    if (!tituloSo && !/^[^a-zà-ÿ]{3,160}UNIDADE\s+\d{1,4}\s+R\$\s*[\d.]+,\d{2}\s+(?:R\$\s*)+[\d.]+,\d{2}\s*$/.test(entre)) return true;
    if (!porPos.get(p).some(i => porPos.get(ant).includes(i))) return true;
    porPos.delete(p);
    return false;
  });

  // Cada posicao vira um trecho: da marca ate a marca seguinte.
  //
  // O timbre sai ANTES dos cortes. As regras de rodape antigas tiram pedacos
  // dele — o CEP, o CNPJ, o "PREFEITURA MUNICIPAL DE" —, e o que sobra ja nao
  // casa com o timbre aprendido: em Santo Antonio do Caiua/PR o endereco
  // inteiro ficava na celula depois de a regra do CEP levar so o numero.
  const timbres = timbresDoEdital(secoes);
  // A primeira palavra do rotulo de cada item, para reconhecer a LINHA SEGUINTE
  // quando o numero dela nao bate com o do PNCP: em Apiai/SP o edital numera
  // "09 TANQUINHO", "10 VENTILADOR" e o PNCP 9 relogio, 10 tanquinho, e o
  // micro-ondas do item 8 seguia pelos tres.
  const GENERICAS_DE_ROTULO = new Set(['aparelho', 'equipamento', 'conjunto', 'maquina', 'material', 'produto']);
  const primeiras = new Set(itens.map(it => (normIgual(String(it[1])).match(/[a-z0-9]+/) || [''])[0])
    .filter(w => w.length >= 4 && !/^\d/.test(w) && !GENERICAS_DE_ROTULO.has(w)));
  const cortaNoVizinho = t => {
    const minha = (normIgual(t).match(/[a-z]{3,}/) || [''])[0];
    // Em caixa alta, com seis letras ou mais: "...cor branca 09 TANQUINHO".
    // Com so a inicial maiuscula, so logo depois de fim de frase: "...garantia
    // minima 12 meses. 19 Mesa branca em polipropileno" (Nova Esperanca/PR).
    const re = /(?:\s\d{1,3}\s+([A-ZÀ-Ú]{6,})|(?<=[.;])\s+\d{1,3}\s+([A-ZÀ-Ú][a-zà-ÿ]{3,}))(?![A-Za-zÀ-ÿ])/g;
    for (const m of t.matchAll(re)) {
      if (m.index < 40) continue;
      const w = normIgual(m[1] || m[2]);
      if (m[1] && w.length < 6) continue;
      if (primeiras.has(w) && w !== minha) return t.slice(0, m.index + (t[m.index] === '.' || t[m.index] === ';' ? 1 : 0));
    }
    return t;
  };
  const trechos = posicoes.map((pos, k) => {
    const proxima = k + 1 < posicoes.length ? posicoes[k + 1] : secoes.length;
    const fim = Math.min(proxima, pos + TETO_ITEM, secoes.length);
    // O cabecalho da AGU sai antes do timbre aprendido: ele vem em duas versoes,
    // o detector aprende as pontas de cada uma e deixaria o miolo para tras.
    const cru = tiraTimbre(secoes.slice(pos, fim).replace(/\s+/g, ' ').replace(CABECALHO_AGU, ' ').replace(CABECALHO_HASH, ' ').replace(RODAPE_LICITA_FACIL, ' ').trim(), timbres)
      // A linha que a virada de folha partiu: as colunas de unidade, quantidade
      // e preco fecham a linha na folha de cima, e a celula continua na de
      // baixo depois do numero da folha e do cabecalho repetido da tabela.
      // "...Saude: Remove 99% UND 5 R$ 12.900,00 R$ 64.500,00 25 Ord. Cota
      // Descricao Und Qtd Valor Unit. Valor Total das bacterias do ar - ..."
      // (Ivaipora/PR, 16/09/2026). Costura quando o que vem depois do
      // cabecalho continua a frase, em minuscula.
      .replace(/\s(?:UND|UN|Und|und|Unid\.?)\s+\d{1,5}\s+R\$\s*[\d.]*,\d{2}\s+R\$\s*[\d.]*,\d{2}\s+\S{1,4}\s+(?:[\p{L}.]+\s+){2,10}?Valor\s+Total\s+(?=[a-zà-ÿ(])/gu, ' ')
      // A folha que vira DEPOIS dos valores da linha, com o fim da celula na
      // folha seguinte: "...Garantia minima de 12 meses 608748 Unidade 05 R$
      // 579,97 R$ 2.899,85 UASG 102315 [cabecalho da AGU] Marca/Modelo de
      // Referencia ou equivalente: Batedeira Planetaria Oster Bowl Inox III,
      // OBAT641" (Botucatu/SP, item 2). Os valores fecham a linha e a referencia
      // ficava de fora; ela toma o lugar deles, sem o numero do item seguinte
      // que fecha o trecho. So no FIM do trecho e curta: numa copia sem a marca
      // do item 3 o "fim" seria a linha inteira do mixer.
      .replace(/\s\d{5,6}\s+Unidade\s+\d{1,5}\s+R\$\s*[\d.]*,\d{2}\s+R\$\s*[\d.]*,\d{2}\s+(?:UASG\s+\d{4,6}\s+)?(?:\d{1,3}\s+)?(Marca\/Modelo\s+de\s+refer[êe]ncia\b[^]{0,200}?)(?:\s+\d{1,3})?$/i, ' $1')
      // O mesmo com as colunas na ordem quantidade, unidade e precos, e o que
      // sobra do rodape e do cabecalho da folha — so numero e sinal, nenhuma
      // palavra — antes da continuacao em minuscula: "...com sistema de
      // turbilhonamento, estrutura 8 UN R$ 554,74 R$ 4.437,92 25 ° 221/26
      // resistente e painel de facil operacao..." (Avare/SP, item 26, 22/09/2026).
      // Com palavra no meio nao costura: pode ser o numero e o nome do item
      // seguinte ("27 FOGAO: fogao de piso"). O numero da folha so sai quando
      // nao e medida: "...minima de 40 UN R$ ... 42 1,7 litros" perde o 42 e
      // guarda o 1,7; "... 10 kg" guarda o 10 (Sao Joao do Triunfo/PR).
      .replace(COSTURA_PEDE_NUMERO, ' ')
      .replace(COSTURA_MINUSCULA, ' ')
      // A frase aberta antes das colunas (dois-pontos, virgula, preposicao)
      // continua mesmo em maiuscula: onde as colunas ficam no meio da altura da
      // linha, o texto sai "...57,96 cm; Funcionamento: Unid. 5 R$ 1.936,25 R$
      // 9.681,25 Gas; Capacidade do Forno..." (Borrazopolis/PR, item 73).
      .replace(COSTURA_ABERTA, ' ')
      // E o cabecalho da tabela repetido no alto da folha seguinte: "...
      // congelador separados). UN 3 R$ 6.377,33 R$ 19.131,99 “Deus Seja
      // Louvado” Item Descricao Unid. Quant . Media Total (unitaria) Media total
      // Classificacao de eficiencia..." (Pariquera-Acu/SP, item 3).
      .replace(COSTURA_CABECALHO, ' ')
      .replace(COSTURA_PAGINA, ' ');
    // cortaOrcamento aqui tambem, e nao so no fim: a celula e julgada pelo
    // tamanho e pelo fecho, e o preco e a dotacao grudados atrapalhavam o
    // julgamento (o ventilador de Serrana/SP terminava em "Atencao Basica 13")
    const t = cortaOrcamento(limpaCelula(cortaNoVizinho(cortaNaProximaLinha(cru)), timbres));
    // Celula que para no PULO DE PAGINA no meio da frase esta cortada: a folha
    // seguinte, onde ela continuava, nao entrou no texto. Melhor sem descritivo
    // — ou com outra copia inteira da mesma linha — do que com "...compativel
    // com o fluxo de", como ficava o bebedouro de Luz/MG.
    const iPulo = cru.indexOf('‖‖');
    if (iPulo >= 0 && t && cru.indexOf(t.slice(-30)) + 30 >= iPulo - 40 && ACABA_NO_MEIO.test(t)) return '';
    return t;
  });

  // Entre os trechos que sobraram para o item, ganha o que FALA DELE — nao o
  // mais comprido.
  //
  // Escolher pelo tamanho parecia inofensivo e nao era. Quando a ancora encolhe
  // ate o nome generico do produto ("ar condicionado"), ela casa na linha de
  // TODOS os aparelhos do edital: os itens 1, 2 e 3 de Paranavai/PR — 9.000,
  // 18.000 e 36.000 BTUs — ficaram os tres com a celula do item 4, o cassete de
  // 48.000, so porque era a linha mais longa. Texto limpo, oficial e do produto
  // errado nos tres. Em Catanduva/SP a balanca de animais FILHOTES 15 kg recebeu
  // a de ADULTOS 200 kg pelo mesmo caminho.
  //
  // A contagem e na CABECA do trecho, onde fica o nome do produto: contando no
  // corpo inteiro o trecho comprido venceria de novo, so por ter mais palavras.
  const candidatos = new Map();
  posicoes.forEach((pos, k) => {
    for (const i of porPos.get(pos)) {
      if (!candidatos.has(i)) candidatos.set(i, []);
      candidatos.get(i).push(k);
    }
  });
  const CABECA_ESCOLHA = 220;


  // A capacidade do aparelho vale por varias palavras.
  //
  // Em Paranavai/PR os itens 1 e 2 sao os dois um split high wall quente/frio
  // com controle remoto sem fio a 220V; o que os separa e 9.000 contra 18.000
  // BTUs. Contando cada palavra igual, as duas linhas empatavam em 8 e o
  // desempate por tamanho dava a linha do 9.000 para os dois. O numero e o unico
  // token que distingue, entao pesa 3.
  const PESO_NUMERO = 3;
  const ehNumero = w => /^[0-9]/.test(w);

  // E a capacidade DO OUTRO item veta.
  //
  // Se a cabeca do trecho anuncia 48.000 BTUs, 48.000 e a capacidade de outro
  // item do mesmo edital e a capacidade deste nao aparece ali, entao aquela
  // linha e do outro — por mais palavras que as duas tenham em comum. Sem isto
  // os itens 3 e 6 de Paranavai/PR (36.000 e 60.000) ficavam os dois com a
  // celula do cassete de 48.000.
  const numsDe = new Map();
  for (const i of candidatos.keys()) numsDe.set(i, new Set(palavrasDoItem(itens[i][1]).filter(ehNumero)));
  const alheios = new Map();
  for (const i of candidatos.keys()) {
    const fora = new Set();
    for (const [j, ns] of numsDe) if (j !== i) for (const n of ns) fora.add(n);
    for (const n of numsDe.get(i)) fora.delete(n);
    alheios.set(i, fora);
  }

  const numerosDoEdital = new Set(itens.map(it => it[0]).filter(Number.isInteger));
  const lotes = new Map();
  const candidatosDeLote = new Map();
  const melhor = new Map();
  for (const [i, quais] of candidatos) {
    const rotulo = itens[i][1];
    const alvo = palavrasDoItem(rotulo);
    const meus = numsDe.get(i), fora = alheios.get(i);

    // Cabeca de cada candidato, uma vez so.
    // Trecho de uma duzia de caracteres nao e celula de nada: e a sobra entre
    // duas marcas da MESMA linha, que as duas vias de busca marcam em pontos
    // diferentes — a ancora para no nome do produto, a via do numero para antes
    // da quantidade. O que fica entre elas e "UND", e "01".
    //
    // Tirar da lista resolve duas coisas de uma vez: a sobra nao ganha a escolha
    // por ter o numero do item confirmado — a geladeira do item 2 de Trabiju/SP
    // ficava com uma celula de dois caracteres — e tambem nao faz as candidatas
    // de verdade parecerem do vizinho, o que custava o descritivo inteiro.
    //
    // A linha boa continua inteira na marca seguinte, entao nada se perde.
    const MINIMO = 12;
    const cabecas = quais.filter(k => (trechos[k] || "").length >= MINIMO && !naPesquisaDePreco(posicoes[k])).map(k => {
      const t = trechos[k] || '';
      const c = new Set(fatiaTexto(t.slice(0, CABECA_ESCOLHA)).map(limpaNum));
      return { k, t, c, nums: [...c].filter(ehNumero) };
    });

    // O veto so age quando tem como apontar o certo: ou existe candidato que
    // repete um numero DESTE item — e ai os que nao repetem sao de outro —, ou
    // a cabeca anuncia a capacidade de outro item.
    //
    // Sem essa trava o veto derrubava dez descritivos certos, entre eles o
    // FRIGOBAR do item 1 de Salto/SP, so porque a linha trazia o codigo do
    // material e o rotulo do PNCP nao tem numero nenhum para comparar.
    // Vale so o numero que e SO deste item. Tensao e potencia se repetem pelo
    // edital inteiro: o item 107 de Sao Jose da Boa Vista/PR tem "127/220" no
    // rotulo, o 109 tambem, e por causa desse 127 o veto derrubava a propria
    // linha do 107.
    const meusSo = new Set([...meus].filter(w => !fora.has(w)));
    const alguemTemMeu = meusSo.size > 0 && cabecas.some(x => x.nums.some(w => meusSo.has(w)));

    // A CAPACIDADE pequena, que nao vira token por ter dois digitos: as duas
    // maquinas de lavar de Diamante D'Oeste/PR sao "capacidade: 17 a 18" e
    // "capacidade: 11" no PNCP, e as linhas do edital dizem "capacidade minima
    // de 17 kg" e "de 10 kg". Pelas palavras as duas empatam. Vale como veto
    // entre produtos da MESMA classe: a linha que anuncia a capacidade de outro
    // item — ou uma capacidade diferente, quando outra candidata anuncia a
    // deste — e do outro.
    const capMinhas = capacidadesDoRotulo(rotulo);
    const btuMeu = btusDe(rotulo);
    const bocasMinhas = bocasDe(rotulo);
    const capAlheias = new Set();
    itens.forEach((jt, j) => {
      if (j === i || classeDoItem[j] !== classeDoItem[i]) return;
      for (const v of capacidadesDoRotulo(jt[1])) if (!capMinhas.has(v)) capAlheias.add(v);
    });
    const capCab = cabecas.map(x => capacidadesDoTexto(x.t.slice(0, CABECA_ESCOLHA)));
    const alguemCapMeu = capMinhas.size > 0 && capCab.some(cs => [...cs].some(v => capMinhas.has(v)));

    // "Forte" e o numero que so pode ser capacidade: 9.000, 18.000, 48.000 —
    // mil para cima e redondo. Codigo de catalogo nao passa (165.6.260 vira
    // 1656260, 104740 tambem nao e redondo) e a voltagem tambem nao: 220 esta
    // em todo item do edital e servia de salvo-conduto para a linha errada — o
    // item 5 de Paranavai/PR (55.000 BTUs) ficava com a celula do cassete de
    // 48.000 so porque as duas linhas dizem 220V.
    const forte = w => { const n = +w; return n >= 1000 && n % 100 === 0; };
    const meusFortes = new Set([...meus].filter(forte));

    // O numero impresso na abertura de cada linha candidata.
    const numLinha = cabecas.map(x => numeroDaLinhaAntes(posicoes[x.k]));
    // So veta pelo numero quando ele apontou a linha CERTA para este item; se
    // nenhuma candidata abre com o numero dele, o numero nao sabe de nada e
    // fica quieto. Era o que faltava para o item 107 de Sao Jose da Boa
    // Vista/PR (ventilador de PAREDE), que ficava com a linha do 108 (de TETO)
    // porque a celula certa e curta e a do vizinho e longa.
    // O numero que o EDITAL usa, quando o rotulo do PNCP o traz na frente:
    // em Viamao/RS o item 1 do PNCP e o "3 - Fogao Industrial com 04 Bocas" do
    // edital, e a linha do item 1 (seis bocas) levava o descritivo errado
    // (22/09/2026). So quando o prefixo discorda do numero do PNCP; se nenhuma
    // linha abrir com ele, o numero nao decide nada e vale a palavra.
    const mNumRot = /^\s*(\d{1,3})\s*[-–]\s*(?=\p{L})/u.exec(String(itens[i][1] || ''));
    const meuNumero = mNumRot && +mNumRot[1] !== itens[i][0] && numLinha.includes(+mNumRot[1]) ? +mNumRot[1] : itens[i][0];
    const achouMinhaLinha = numLinha.some(n => n === meuNumero);

    let vencedor = '', nota = -1, venceuPeloNumero = false, numeroVencedor = null, kVencedor = -1;
    const avaliados = [];
    cabecas.forEach(({ k, t, c, nums }, idx) => {
      if (!t) return;
      // O numero confirma a linha, mas a capacidade pode desmenti-lo: em
      // Palmeiras de Goiás/GO a quantidade da linha de cima ("UN 02") parecia o
      // numero do item 2, e o ar de 12.000 BTUs levava o texto do de 18.000.
      // So BTU: litros e faixas ("400 a 480") nao desmentem nada.
      const btuCab = btusDe(t.slice(0, CABECA_ESCOLHA));
      // e as bocas do fogao desmentem do mesmo jeito (Viamao/RS, 22/09/2026)
      const bocasCab = bocasDe(t.slice(0, CABECA_ESCOLHA));
      const bocaDeOutro = bocasMinhas.size > 0 && bocasCab.size > 0 && ![...bocasCab].some(v => bocasMinhas.has(v));
      const confirmado = numLinha[idx] === meuNumero
        && !(btuMeu.size > 0 && btuCab.size > 0 && ![...btuCab].some(v => btuMeu.has(v)))
        && !bocaDeOutro;
      const doVizinho = achouMinhaLinha && !confirmado
                     && numLinha[idx] !== null && numerosDoEdital.has(numLinha[idx]);
      const temMeu = nums.some(w => meusSo.has(w));
      // Se o edital imprime o numero deste item abrindo a linha, e a linha
      // dele — nenhuma heuristica de palavra ou de capacidade desmente isso.
      const capMeu = [...capCab[idx]].some(v => capMinhas.has(v));
      const capDeOutro = capMinhas.size > 0 && capCab[idx].size > 0 && !capMeu
        && (alguemCapMeu || [...capCab[idx]].some(v => capAlheias.has(v)));
      const deOutro = confirmado ? false : (doVizinho
        || (!temMeu && alguemTemMeu)
        || capDeOutro
        || bocaDeOutro
        || (meusFortes.size > 0 && !nums.some(w => meusFortes.has(w))
            && nums.some(w => fora.has(w) && forte(w))));
      // Ordem de peso: primeiro o trecho que SERVE (as mesmas regras que o
      // gravam la embaixo) e nao e de outro item; depois o que traz o numero do
      // item impresso antes; e so entao as palavras, com as numericas pesando
      // mais. Sem a primeira camada o numero levava a escolha para um trecho
      // que ia ser recusado adiante, e o item, que tinha uma celula boa entre
      // as candidatas, acabava sem nada: foram quatro assim em Bueno Brandao/MG.
      // Meio ponto contra o trecho que diz "inverter" quando o rotulo nao diz
      // (e vice-versa). So desempata: em Serrana/SP o ar de 48.000 BTUs comum e
      // o inverter tem o mesmo rotulo fora essa palavra, os dois pegavam a
      // linha do inverter, a mais longa, e o conflito deixava os dois vazios.
      // E meio ponto contra a LINHA DA TABELA DE PRECOS, sem especificacao nenhuma:
      // "94 Tanquinho de Lavar Roupas 10 635,40 6.354,00 VALORES GLOBAIS INFORMADOS NO
      // MAPA DE PRECOS..." (Tiete/SP, edital 82, 04/12/2026). Confirmada pelo numero
      // como a linha do termo, "94 Tanquinho de Lavar Roupas Lavadora semiautomatica
      // com capacidade minima de 10 kg...", empatava com ela e ganhava pelo tamanho,
      // que ali e o do texto do edital que vem depois da tabela. Tambem so desempata.
      const n = (serve(rotulo, t, confirmado) && !deOutro ? 1e6 : 0)
              + (confirmado ? 1e3 : 0)
              + alvo.filter(w => c.has(w)).reduce((s, w) => s + (ehNumero(w) ? PESO_NUMERO : 1), 0)
              - (/inverter/i.test(t) !== /inverter/i.test(rotulo) ? 0.5 : 0)
              - (LINHA_SO_DE_PRECO.test(secoes.slice(posicoes[k], posicoes[k] + 160)) ? 0.5 : 0);
      // Desempate pelo CONTEUDO, sem contar espaco, e com o mesmo conteudo fica a
      // copia de menos espacos. Vicosa/MG publica o termo de referencia em dois
      // PDFs, e num deles o gerador poe espaco no meio da palavra: "c
      // onfeccionadas", "equival ente". Pelo tamanho bruto essa copia ganhava,
      // justamente por ter um caractere a mais.
      // So quando as duas copias sao o MESMO texto sem os espacos: copias de
      // conteudo diferente seguem pelo tamanho, como sempre.
      // Numero solto tambem nao conta: "PORTA COM VIDRO DUPLO, 45 VALVULA" e a
      // copia de Trabiju/SP em que o timbre caiu no meio da linha e deixou para
      // tras o numero da folha; a outra copia, sem ele, e a boa.
      const semSolto = x => x.replace(/(?<![\w.,\/])\d{1,4}(?![\w.,\/])/g, '').replace(/\s+/g, '');
      const mesmoTexto = vencedor && semSolto(t) === semSolto(vencedor);
      avaliados.push({ k, t, n, confirmado, idx });
      if (DEPURA_ITEM && rotulo.includes(DEPURA_ITEM)) console.log('  DEPURA candidato', JSON.stringify({ n, confirmado, deOutro, serve: serve(rotulo, t, confirmado), doVizinho, capDeOutro, temMeu, alguemTemMeu, len: t.length, t: t.slice(0, 90) + ' ... ' + t.slice(-50) }));
      if (n > nota || (n === nota && (mesmoTexto ? t.length < vencedor.length : t.length > vencedor.length))) {
        nota = n; vencedor = t; venceuPeloNumero = confirmado;
        numeroVencedor = numLinha[idx]; kVencedor = k;
      }
    });
    // O ORCAMENTO DE UM FORNECEDOR anexado ao edital: a planilha dele numera os itens
    // como o termo e resume cada um com a marca que cotou — "03 FOGÃO CONVENCIONAL, na
    // cor branca ou inox, com tampa de vidro... BRASTEMP BFO4NAR ou BFO4NBR 01 UN 1.958,60
    // 1.958,60" —, e ganhava do termo por ter "acendimento automatico" mais perto do
    // comeco (USP, Pirassununga/SP, edital 646, item 3, 07/12/2026; usuario: "descritivo
    // incorreto"). O preco da linha separa os dois: a do termo fecha com o do proprio
    // item, "unidade 1 R$ 2.010,78 R$ 2.010,78". Quando a vencedora fecha com outro preco
    // e ha outra linha, tambem aberta pelo numero, com o preco do item e o texto bem mais
    // comprido, vale essa.
    if (vencedor && venceuPeloNumero && nota >= 1e6 && kVencedor >= 0 && +itens[i][4] > 0) {
      const crua = k => secoes.slice(posicoes[k], Math.min(k + 1 < posicoes.length ? posicoes[k + 1] : secoes.length, posicoes[k] + TETO_ITEM));
      const meuPreco = new RegExp('(?<![\\d.,])' + precoBr(itens[i][4]) + '(?!\\d)');
      const daVencedora = crua(kVencedor);
      if (!meuPreco.test(daVencedora) && FECHA_COM_PRECO.test(daVencedora)) {
        const doTermo = avaliados.filter(a => a.confirmado && a.n >= 1e6 && a.t.length >= vencedor.length * 1.5 && meuPreco.test(crua(a.k)))
          .sort((a, b) => b.n - a.n || b.t.length - a.t.length)[0];
        if (doTermo) { vencedor = doTermo.t; nota = doTermo.n; numeroVencedor = numLinha[doTermo.idx]; kVencedor = doTermo.k; }
      }
    }
    // A COPIA MAIS COMPLETA do mesmo texto. A contagem de palavras olha so a
    // cabeca do trecho, e duas copias da mesma linha podem diferir mais adiante:
    // em Paranavai/PR (edital 178) a planilha do edital diz "Caracteristicas
    // adicionais: tampa de vidro temperado" e as quatro tabelas do termo de
    // referencia dizem "autolimpante, automatico, tampa de vidro temperado",
    // como o rotulo do PNCP. A planilha ganhava porque a palavra "tampa" caia
    // dentro da cabeca dela e fora da cabeca das outras. Vale a copia que tem
    // quase todas as palavras da vencedora, pelo menos duas palavras do rotulo
    // a mais no texto inteiro e a mesma confirmacao pelo numero.
    if (vencedor && nota >= 1e6) {
      const tokens = x => new Set(fatiaTexto(x).map(limpaNum));
      const cobre = c => alvo.filter(w => c.has(w)).length;
      const tv = tokens(vencedor), cv = cobre(tv);
      let troca = null, melhorCobre = cv;
      for (const a of avaliados) {
        if (a.t === vencedor || a.n < 1e6 || (venceuPeloNumero && !a.confirmado)) continue;
        if (a.t.length > vencedor.length * 1.6) continue;
        const ta = tokens(a.t);
        let comuns = 0;
        for (const w of tv) if (ta.has(w)) comuns++;
        if (comuns < tv.size * 0.9) continue;
        const ca = cobre(ta);
        // Duas palavras a mais, pelo menos: uma so pode ser a palavra que a
        // outra copia parte ao meio ("e xigem", "nivel adores" em Vicosa/MG).
        if (ca < cv + 2) continue;
        if (ca > melhorCobre || (troca && ca === melhorCobre && a.t.length < troca.t.length)) { troca = a; melhorCobre = ca; }
      }
      if (troca) {
        vencedor = troca.t; nota = troca.n; venceuPeloNumero = troca.confirmado;
        numeroVencedor = numLinha[troca.idx]; kVencedor = troca.k;
      }
      // A copia que o PROPRIO PNCP confirma mais longe. Quando a vencedora para
      // num ponto em que o texto do item no PNCP continua, e outra candidata
      // segue exatamente como o PNCP, a vencedora e a copia cortada: em
      // Caxambu/MG a tabela do edital traz so "...24.000 BTUs/h, ciclo quente e
      // frio" e o termo de referencia a especificacao inteira; em Pirajuba/MG a
      // copia da virada de folha parava em "(TUBULACAO DE" (22/09/2026).
      const letras = x => normIgual(x).replace(/[^a-z0-9]/g, '');
      const pn = letras(rotulo), lv = letras(vencedor), rabo = lv.slice(-30);
      const kp = rabo.length >= 20 ? pn.lastIndexOf(rabo) : -1;
      if (kp >= 0 && pn.length - (kp + rabo.length) >= 25) {
        const segue = pn.slice(kp, kp + rabo.length + 25);
        let longe = null;
        for (const a of avaliados) {
          if (a.t === vencedor || a.n < 1e6 || (venceuPeloNumero && !a.confirmado)) continue;
          const la = letras(a.t);
          if (!la.includes(segue) || la.length <= lv.length) continue;
          if (!longe || la.length < letras(longe.t).length) longe = a;
        }
        if (longe) {
          vencedor = longe.t; nota = longe.n; venceuPeloNumero = longe.confirmado;
          numeroVencedor = numLinha[longe.idx]; kVencedor = longe.k;
        }
      }
      // A CONTINUACAO QUE O ROTULO CONFIRMA, logo depois do fim da celula. A
      // marca de outro item (ou o nome repetido) partia a linha no meio e
      // nenhuma candidata tinha o resto: "Freezer doméstico vertical: frost
      // free, capacidade mínima 240l . Freezer domestico; no modelo
      // descongelamento automático..." (Wenceslau Braz/PR, item 18) e "...com
      // base (cavalete ou pé). Iluminação interna. Voltagem 220V MONOFÁSICO..."
      // (Dourados/MS, item 89, forno industrial), 13/10/2026. O texto que vem
      // depois entra palavra por palavra enquanto as letras dele seguem as do
      // rotulo do PNCP do proprio item; na primeira que discorda, para.
      if (kVencedor >= 0) {
        const pnC = letras(rotulo), raboC = letras(vencedor).slice(-30);
        const kpC = raboC.length >= 20 ? pnC.lastIndexOf(raboC) : -1;
        if (kpC >= 0 && pnC.length - (kpC + raboC.length) >= 25) {
          const janela = secoes.slice(posicoes[kVencedor], Math.min(secoes.length, posicoes[kVencedor] + TETO_ITEM + 4000)).replace(/\s+/g, ' ');
          // onde o vencedor acaba na janela, pelas letras
          const mapa = [];
          let soL = '';
          for (let q = 0; q < janela.length; q++) { const l = letras(janela[q]); for (const ch of l) { soL += ch; mapa.push(q); } }
          const achou = soL.indexOf(raboC);
          if (achou >= 0) {
            const resto = janela.slice(mapa[achou + raboC.length - 1] + 1);
            const alvoC = pnC.slice(kpC + raboC.length);
            let acc = '', ate = 0;
            for (const m of resto.matchAll(/\S+/g)) {
              const l = letras(m[0]);
              if (!alvoC.startsWith(acc + l)) break;
              acc += l; ate = m.index + m[0].length;
            }
            // (a pontuacao do fim do vencedor sai: o resto comeca por ela)
            if (acc.length >= 25) vencedor = (vencedor.replace(/[^\p{L}\p{N}]+$/u, '') + resto.slice(0, ate)).replace(/(?<=\S)\s+(?=[.,;:](?:\s|$))/g, '').trim();
          }
        }
      }
    }
    // O numero que ABRE a linha seguinte fica antes da marca dela, e portanto no
    // fim desta celula: "...ligado manualmente e com regulador de potencia 35 |
    // 165.16.27 SOPRADOR" (Salto/SP). Pelo texto ele nao pode sair — "potencia
    // 35" poderia ser a potencia —, mas quando a marca seguinte se confirmou
    // exatamente por esse numero, ele e da linha de baixo.
    if (vencedor && kVencedor + 1 < posicoes.length) {
      const p = posicoes[kVencedor + 1];
      const nProx = numeroDaLinhaAntes(p);
      // Nunca depois de "item": "IDEM AO ITEM 6" (Bento Goncalves/RS) e remissao.
      if (nProx !== null && porPos.get(p).some(j => itens[j][0] === nProx)) {
        if (!new RegExp('\\bitem\\s+0*' + nProx + '$', 'i').test(vencedor))
          vencedor = vencedor.replace(new RegExp('\\s0*' + nProx + '$'), '');
        // e o numero solto de um ou dois digitos que sobra no fim, quando nao e
        // medida — o numero da folha: "...Plastico/Aco Inoxidavel 47 | 55
        // 165.6.265 FOGAO" (Salto/SP). Quatro digitos, nao: "Desidrat Plus 1000"
        // e o modelo.
        const solto = /(\S+)\s+\d{1,2}$/.exec(vencedor);
        if (solto && !MEDIDA_ANTES.test(solto[1]) && !/^(?:item|itens|lote)$/i.test(solto[1]) && /[A-Za-zÀ-ÿ).;]$/.test(solto[1]))
          vencedor = vencedor.slice(0, solto.index + solto[1].length);
      }
    }
    // Abaixo de 1e6 nenhum trecho servia, ou o unico que servia era de outro
    // item. Melhor o item sem descritivo do que com a especificacao do vizinho.
    // O lote vale por si, mesmo quando o descritivo e recusado: ele diz COMO o
    // item se chama no pregao, nao o que ele e. Em Londrina/PR so 4 dos 9 itens
    // tinham recorte aprovado, e a tabela saia com lote em uns e numero solto em
    // outros.
    candidatosDeLote.set(i, loteDoItem(rotulo));
    // O TITULO da celula, quando a marca caiu depois dele. O Termo de Referencia
    // de Serrana/SP escreve "12 01 Unid. VENTILADOR DE PAREDE 60CM: Ventilador
    // de Parede, 170W..." e "7 06 Unid. APARELHO DE AR CONDICIONADO: Ar
    // Condicionado SPLIT 9.000 BTU'S: Aparelho de Ar Condicionado tipo Split...";
    // o recorte comecava na especificacao, e o usuario viu o item 12 "com
    // descritivo faltando" (16/09/2026). Entra so o que fica entre a coluna da
    // unidade e a celula, em ate dois pedacos terminados em dois-pontos.
    if (vencedor && nota >= 1e6 && kVencedor >= 0) {
      const antes = secoes.slice(Math.max(0, posicoes[kVencedor] - 170), posicoes[kVencedor]);
      const tit = /(?:^|\s)(?:Unid\.?|UNID\.?|UN|UND|Unidade|UNIDADE)\s+((?:[A-ZÀ-Ú][^:]{2,90}:\s*){1,2})$/.exec(antes);
      if (tit && !/\d{1,3}(?:\.\d{3})*,\d{2}/.test(tit[1]) && !vencedor.startsWith(tit[1].trim().slice(0, 20)))
        vencedor = tit[1].trim() + ' ' + vencedor;
      // ... e o NOME em caixa alta entre o numero do item e a marca, quando a
      // marca caiu na palavra que o rotulo do PNCP tem: "CATMAT: 613924 04
      // LAVADORA TIPO TANQUINHO DE ROUPAS Gabinete..." — o rotulo diz "Maquina
      // Lavar Roupa tipo: tanquinho", a marca caiu em "TIPO" e o descritivo
      // comecava sem dizer o que era (Paranavai/PR, edital 1, item 4,
      // 14/10/2026). So com o numero do proprio item logo antes.
      else {
        const nome = /(?:^|\s)0*(\d{1,4})\s+((?:[A-ZÀ-ÚÇ]{3,}[\s/-]+){1,4})$/.exec(antes);
        if (nome && +nome[1] === +itens[i][0] && !normIgual(vencedor.slice(0, 40)).includes(normIgual(nome[2]).trim()))
          vencedor = nome[2].trim() + ' ' + vencedor;
      }
    }
    if (DEPURA_ITEM && rotulo.includes(DEPURA_ITEM)) console.log('  DEPURA escolha', JSON.stringify({ candidatos: quais.length, cabecas: cabecas.length, nota, vencedor: String(vencedor).slice(0, 120) }));
    if (vencedor && nota >= 1e6) melhor.set(i, { texto: vencedor, confirmado: venceuPeloNumero });
  }

  // O lote cresce junto com o numero do item, e e isso que desempata.
  //
  // A planilha lista os lotes em ordem, e a API numera os itens na mesma ordem:
  // em Quedas do Iguacu/PR os itens 71, 72, 75, 76 caem nos lotes 35, 36, 38,
  // 39. Quando um item casa com mais de um cabecalho — "FREEZER VERTICAL"
  // aparecia tambem na linha do lote 36, que e o horizontal — vale o candidato
  // que nao faz a sequencia andar para tras.
  {
    const ordem = [...candidatosDeLote.keys()].sort((x, y) => (itens[x][0] || 0) - (itens[y][0] || 0));
    let ultimo = 0;
    for (const i of ordem) {
      const cands = candidatosDeLote.get(i) || [];
      const bom = cands.find(n => n > ultimo);
      const escolhido = bom !== undefined ? bom : cands[0];
      if (escolhido === undefined) continue;
      if (escolhido > ultimo) ultimo = escolhido;
      lotes.set(i, { lote: escolhido, noLote: null });
    }
  }

  // Dois itens de rotulos diferentes nao podem sair com o MESMO descritivo.
  //
  // Quando isso acontece, uma das duas celulas e do outro produto — e nao ha
  // como saber qual sem inventar. Em Santa Maria/RS tres cafeteiras (8 L, 1,2 L
  // e 6 L) terminavam todas com a celula da de 1,2 L, e tres refrigeradores
  // (445 L, 378 L, 378 L) com a de "entre 370 e 407 litros".
  //
  // Fica com o texto so quem teve o numero do item confirmado no edital; os
  // demais ficam sem, e o resumo mostra o rotulo do PNCP, que ao menos traz a
  // capacidade certa. Descritivo faltando o usuario percebe; descritivo do
  // vizinho, nao.
  // A comparacao e pelo COMECO da celula, e nao pelo texto inteiro.
  //
  // Duas celulas que abrem com as mesmas cento e cinquenta letras sao a mesma
  // linha da tabela: o que muda depois e so ate onde cada uma foi. Em
  // Botucatu/SP o edital descreve UM multiprocessador e o PNCP lista dois, o
  // item 1 e o 6, com potencias diferentes; as duas celulas comecavam iguais e
  // seguiam por comprimentos diferentes, entao a chave pelo texto inteiro nao
  // as via como repetidas e o item 6 saia com a especificacao do item 1.
  const inicioDe = t => normIgual(t).replace(/[^a-z0-9]+/g, " ").trim().slice(0, 150);
  const porTexto = new Map();
  for (const [i, v] of melhor) {
    const chave = inicioDe(v.texto);
    if (!porTexto.has(chave)) porTexto.set(chave, []);
    porTexto.get(chave).push(i);
  }
  const soTexto = new Map();
  for (const quais of porTexto.values()) {
    // O mesmo produto publicado de novo pelo orgao, com a remissao ao item antigo
    // no fim ("... garantia: 1 Item 1"): a UFPel republicou os itens 1 a 5 como
    // 6 a 10, e os dez ficavam sem descritivo por "rotulos diferentes" (17/09/2026).
    const rotulos = new Set(quais.map(i => normIgual(itens[i][1]).replace(/[^a-z0-9]+/g, ' ').replace(/\s+item \d{1,3}\s*$/, '').trim()));
    if (rotulos.size < 2) { for (const i of quais) soTexto.set(i, melhor.get(i)); continue; }
    for (const i of quais) if (melhor.get(i).confirmado) soTexto.set(i, melhor.get(i));
    if (DEPURA_ITEM) for (const i of quais) if (itens[i][1].includes(DEPURA_ITEM) && !melhor.get(i).confirmado) console.log('  DEPURA conflito: mesmo texto de rotulos diferentes', quais.map(j => itens[j][0]));
  }
  return { textos: soTexto, lotes: lotes };
}

// A PLANILHA POR LOTE do sistema de compras de Londrina/PR, em que o texto sai
// fora de ordem: o cabecalho "Lote: 3 - Lote 3" vem DEPOIS da descricao do lote,
// e a quantidade, o preco e o titulo aparecem embaralhados antes dela —
// "...PRECO MAXIMO DO LOTE: 126.320,62 Subgrupo Cod. do Produto Quantidade 1 52
// FORNO DE MICROONDAS 30 LITROS 200.00 Unidade 647,41 129.482,00 Descricao: ...
// 12 26126 Lote: 3 - Lote 3". Nenhuma via por marca separa isso: a marca cai no
// meio, a celula leva o cabecalho do lote seguinte, e os dois refrigeradores de
// 410 L (lotes 5 e 6) saiam com a mesma linha.
//
// Aqui cada lote vai do fim do cabecalho anterior ate o seu "Lote: N", e so vale
// quando o PNCP numera os itens pelos lotes e a quantidade dele esta no bloco:
// "200.00 Unidade" no lote 3 e o item 3, de 200 unidades.
const FIM_DO_LOTE = /\s\d{1,3}\s+\d{4,6}\s+Lote:\s*(\d{1,3})\s*-\s*Lote\s*\d{1,3}/g;
const CABECALHO_DO_LOTE = /PRE[ÇC]O M[ÁA]XIMO DO LOTE:\s*[\d.]+,\d{2}(?:\s+Subgrupo\s+Cod\.\s+do\s+Produto\s+Quantidade)?/g;
const FOLHA_DO_LOTE = /P[áa]gina:\s*\d+\s+Anexo\s+\d+\s*-\s*Processo:\s*[\d\/]+/;
function celulasPorLote(secoes, itens, timbres) {
  const fins = [...secoes.matchAll(FIM_DO_LOTE)];
  const saida = new Map();
  if (fins.length < 3 || !/PRE[ÇC]O M[ÁA]XIMO DO LOTE/.test(secoes)) return saida;
  const blocos = new Map();
  let inicio = 0, sobraDoAnterior = null;
  for (const m of fins) {
    let bloco = secoes.slice(inicio, m.index);
    inicio = m.index + m[0].length;
    // O cabecalho do lote anterior e a folha nova: o que sobra entre a folha e
    // o "PRECO MAXIMO DO LOTE" e a continuacao do lote anterior (a garantia do
    // lote 5 fica na folha 2, antes do cabecalho do lote 6).
    const cabecalhos = [...bloco.matchAll(CABECALHO_DO_LOTE)];
    if (cabecalhos.length) {
      const ultimo = cabecalhos[cabecalhos.length - 1];
      const antes = bloco.slice(0, ultimo.index);
      const folha = FOLHA_DO_LOTE.exec(antes);
      if (folha && sobraDoAnterior !== null) blocos.set(sobraDoAnterior, blocos.get(sobraDoAnterior) + ' ' + antes.slice(folha.index + folha[0].length));
      bloco = bloco.slice(ultimo.index + ultimo[0].length);
    }
    const n = +m[1];
    blocos.set(n, bloco);
    sobraDoAnterior = n;
  }
  itens.forEach((it, i) => {
    const bloco = blocos.get(it[0]);
    if (!bloco || !Number.isInteger(it[2])) return;
    if (!new RegExp('(?:^|\\s)0*' + it[2] + '\\.00\\s+Unidade\\b').test(bloco)) return;
    let t = bloco
      .replace(/\s*\d{1,4}\.00\s+Unidade(?:\s+[\d.]+,\d{2,4}\s+[\d.]+,\d{2})?/g, ' ')
      .replace(/(?:^|\s)\d{1,3}\s+\d{2}\s+(?=[A-ZÀ-Ú]{3,})/, ' ')
      .replace(/\s\d{2}\s+1\s+(?=-\s)/g, ' ');
    t = limpaCelula(cortaNaProximaLinha(tiraTimbre(t.replace(/\s+/g, ' ').trim(), timbres)), timbres);
    if (t) saida.set(i, t);
  });
  return saida;
}

// A TABELA POR LOTE COM CODIGO de Marechal Cândido Rondon/PR (edital 64,
// 27/11/2026; usuario: "muito descritivo faltando"): "Lote: 16 - FREEZER
// HORIZONTAL It Cód Descrição do produto/serviço Qtd Un Vlr Unit Vlr Total 1
// 33417 FREEZER HORIZONTAL 2 PORTAS MINIMO DE 534 L??... DESTE ITEM. 13,00 UN
// 3.565,50 46.351,50 TOTAL 46.351,50". A linha abre com o numero DENTRO do lote
// (1) e o codigo, e os precos vem sem "R$": nenhuma via por numero e preco a
// achava, e o item ficava com o rotulo curto do PNCP. Cada linha so vale para o
// item de mesma quantidade e mesmo preco unitario, no lote de mesmo numero (ou,
// fora dele, quando e a unica linha com esses dois valores).
const CABECA_LOTE_COM_CODIGO = /It\s+C[óo]d\s+Descri[çc][ãa]o\s+do\s+produto\/servi[çc]o\s+Qtd\s+Un\s+Vlr\s+Unit\s+Vlr\s+Total\s+/g;
const VALOR_BR = '\\d{1,3}(?:\\.\\d{3})*,\\d{2,4}';
function linhasDoLoteComCodigo(secoes, itens, timbres) {
  const saida = new Map();
  const plano = secoes.replace(/\s+/g, ' ');
  const cabecas = [...plano.matchAll(CABECA_LOTE_COM_CODIGO)];
  if (cabecas.length < 2) return saida;
  const linhas = [];
  const LINHA = new RegExp('\\s*(\\d{1,3})\\s+(\\d{3,7})\\s+(\\S[\\s\\S]*?)\\s+(' + VALOR_BR + ')\\s+([A-Za-z]{1,6}\\.?)\\s+(' + VALOR_BR + ')\\s+(' + VALOR_BR + ')(?=\\s+TOTAL\\b|\\s+\\d{1,3}\\s+\\d{3,7}\\s)', 'y');
  const num = s => +String(s).replace(/\./g, '').replace(',', '.');
  for (const c of cabecas) {
    const antes = [...plano.slice(0, c.index).matchAll(/Lote:\s*(\d{1,3})\s*-/g)].pop();
    const lote = antes ? +antes[1] : null;
    LINHA.lastIndex = c.index + c[0].length;
    for (let m; (m = LINHA.exec(plano));) {
      // (a linha nao atravessa o cabecalho de outro lote: se atravessou, o
      // fim achado e de outra linha)
      if (/\sLote:\s*\d{1,3}\s*-\s/.test(m[3])) break;
      linhas.push({ lote, qtd: num(m[4]), unit: num(m[6]), texto: m[3] });
    }
  }
  if (linhas.length < 2) return saida;
  itens.forEach((it, i) => {
    const q = +it[2], v = +it[4];
    if (!q || !v) return;
    const iguais = linhas.filter(l => Math.abs(l.qtd - q) < 0.005 && Math.abs(l.unit - v) < 0.005);
    const doLote = iguais.filter(l => l.lote === +it[0]);
    const l = doLote.length === 1 ? doLote[0] : (iguais.length === 1 ? iguais[0] : null);
    if (!l) return;
    // (o cabecalho da tabela que a folha nova repete no meio da celula)
    let t = l.texto.replace(CABECA_LOTE_COM_CODIGO, ' ');
    t = limpaCelula(tiraTimbre(t.replace(/\s+/g, ' ').trim(), timbres), timbres);
    // (o nome do produto no catalogo do orgao, quando a descricao logo depois o
    // repete inteiro: "FOGÃO INDUSTRIAL FOGÃO INDUSTRIAL 06 BOCAS...", "FORNO
    // Micro-Ondas branco,31L,... 52 x 32,5 x FORNO Micro-Ondas branco,31L,...
    // 52 x 32,5 x 41,5 cm"; o nome que diz algo a mais fica, "Lavadora de Alta
    // Pressão de no mínimo 1,6CV ... Lavadora de Alta Pressão 1,6CV")
    if (t) {
      const nz = x => normIgual(x).replace(/[^a-z0-9]/g, '');
      for (let k = 8; k <= Math.min(220, t.length / 2); k++) {
        if (t[k - 1] !== ' ') continue;
        const nome = nz(t.slice(0, k));
        if (nome.length >= 8 && nz(t.slice(k)).startsWith(nome)) { t = t.slice(k).trim(); break; }
      }
    }
    // (a linha abre logo depois do codigo, e pode abrir em minuscula: "35849
    // ventilador de parede Potência..." — nao e o meio de uma frase, lote 27)
    if (t) saida.set(i, t[0].toUpperCase() + t.slice(1));
  });
  return saida;
}

// O numero da linha SEGUINTE colado no fim da celula, depois de uma palavra:
// "...tensao alimentacao 110/127 v, tipo vertical 6" no item 5 de Apiai/SP.
// Aqui ja se sabe o numero do proximo item, e so ele sai — e nunca depois de
// palavra de medida, porque "capacidade 12" no item 11 e a capacidade.
const MEDIDA_ANTES = /(?:capacidade|pot[eê]ncia|voltagem|tens[aã]o|garantia|bocas|portas|velocidades?|litros|quantidade|m[ií]nim[oa]|m[aá]xim[oa]|com|de|at[eé]|di[aâ]metro|altura|largura|comprimento|profundidade|peso|cor|n[oº]|modelo|classe|nivel|n[ií]vel|gavetas|prateleiras|queimadores|x)$/i;
// A QUANTIDADE da linha pode vir antes dele, quando o edital a imprime no fim
// da descricao: "...Cores: Branco e preto. 5 109" e "...Nas cores preto ou
// branco . 135wts 20 108" em Sao Jose da Boa Vista/PR — 5 e 20 unidades, 109 e
// 108 os itens seguintes.
function tiraNumeroDoProximo(t, prox) {
  if (!Number.isInteger(prox)) return t;
  const m = new RegExp('(\\S+)\\s+(?:\\d{1,4}\\s+)?0*' + prox + '$').exec(t);
  if (!m || !/[A-Za-zÀ-ÿ).;]$/.test(m[1]) || MEDIDA_ANTES.test(m[1])) return t;
  return t.slice(0, m.index + m[1].length).trim();
}

// PALAVRA PARTIDA pelo proprio PDF: um dos termos de referencia de Vicosa/MG
// escreve um espaco no meio da palavra — "preparo de alime ntos", "controle
// rem oto", "capacidade minim a" — e o outro, com o mesmo texto, nao. Quando so
// a copia partida tem a linha do item, o resumo mostrava as palavras quebradas.
//
// Junta dois pedacos quando a palavra inteira existe no vocabulario dos editais
// e pelo menos um dos pedacos NAO existe como palavra: "alime" e "ntos" nao sao
// palavras, "alimentos" e. "com o" nao vira "como", porque "com" e "o" sao.
const vocabulario = new Map();
for (const v of Object.values(base.editais)) {
  for (const s of v.secoes || []) for (const w of String(s.texto).toLowerCase().match(/[a-zà-ÿ]+/g) || []) vocabulario.set(w, (vocabulario.get(w) || 0) + 1);
}
//
// E so com PROVA no proprio edital: a outra copia do mesmo trecho, com a palavra
// inteira ao lado da mesma vizinha ("de alimentos", "controle remoto"). Sem
// isso, "aplicacao de correntes terapeuticas" (Itaporanga/SP) virava
// "decorrentes" — "correntes" e palavra rara, mas e palavra.
// A LIGADURA que a fonte nao traduziu: o edital 1081 de Sao Paulo/SP escreve
// "ti" com um glifo so, sem correspondencia de texto, e sai "Garan a 12 meses",
// "desligamento automa co", "base an derrapante". Recoloca as letras quando a
// palavra inteira existe e os pedacos nao — e so no edital em que isso acontece
// varias vezes, que e a prova de que a fonte dele perdeu a ligadura.
const LIGADURAS = ['ti', 'tt', 'ft', 'fi', 'fl', 'ff'];
const PAR_SOLTO = /(?<![A-Za-zÀ-ÿ])([A-Za-zÀ-ÿ][a-zà-ÿ]{0,13}) (?=([a-zà-ÿ]{1,14})(?![A-Za-zÀ-ÿ]))/g;
const resolveLigadura = (a, b) => {
  if ((vocabulario.get((a + b).toLowerCase()) || 0) >= 5) return null;
  for (const L of LIGADURAS) {
    const n = vocabulario.get((a + L + b).toLowerCase()) || 0;
    if (n < 10) continue;
    // Pedaco que so existe como sobra da propria copia partida nao e palavra:
    // "an" e "derrapante" aparecem seis vezes cada, "antiderrapante" 67 (Sao
    // Paulo/SP, edital 1081).
    const palavra = x => { const f = vocabulario.get(x.toLowerCase()) || 0; return f >= 3 && f * 5 >= n; };
    if (palavra(a) && palavra(b)) continue;
    return L;
  }
  return null;
};
const semLigadura = new Map();
function editalSemLigadura(textoDoEdital) {
  if (!semLigadura.has(textoDoEdital)) {
    const vistos = new Set();
    for (const m of textoDoEdital.matchAll(PAR_SOLTO)) if (resolveLigadura(m[1], m[2])) vistos.add(m[1] + ' ' + m[2]);
    semLigadura.set(textoDoEdital, vistos.size >= 3);
  }
  return semLigadura.get(textoDoEdital);
}

const PREFIXO_COM_HIFEN = /^(?:ar|pr[ée]|p[óo]s|anti|semi|auto|micro|multi|super|ultra|extra|inter|sub|mini|frost|hi|bi|tri|porta|guarda|lava|air|eco|termo|hidro|eletro)$/i;
function juntaPartidas(texto, textoDoEdital) {
  // O contrario tambem: a palavra colada na seguinte, sem o espaco da quebra de
  // linha — "ciclo quente/frio, tecnologiaInverter, composto" (Bento
  // Goncalves/RS). So quando as duas metades sao palavras comuns do edital;
  // nome de marca como "MaxxiClean" nao passa.
  texto = String(texto).replace(/(?<![A-Za-zÀ-ÿ])([a-zà-ÿ]{4,})([A-ZÀ-Ú][a-zà-ÿ]{3,})(?![A-Za-zÀ-ÿ])/g, (tudo, a, b) =>
    (vocabulario.get(a) || 0) >= 3 && (vocabulario.get(b.toLowerCase()) || 0) >= 3 ? a + ' ' + b : tudo);
  // Hifenizacao do fim de linha que ficou no meio do texto: "garantia minima 12
  // me- ses", "acabamen- to em pintura" (Nova Esperanca/PR).
  texto = String(texto).replace(/(?<![A-Za-zÀ-ÿ])([a-zà-ÿ]{1,15})- ([a-zà-ÿ]{1,15})(?![A-Za-zÀ-ÿ])/g, (tudo, a, b) =>
    (vocabulario.get((a + b).toLowerCase()) || 0) >= 5 ? a + b : tudo);
  // A palavra composta partida NO hifen fica com ele: "Funcoes pre- programadas"
  // (Valinhos/SP), "Tratamento Anti- ferrugem" (Santa Rita do Passa Quatro/SP),
  // "Ar- condicionado" (Campina do Monte Alegre/SP), "admitindo- se" (Bento
  // Goncalves/RS).
  texto = texto.replace(/(?<![A-Za-zÀ-ÿ])([A-Za-zÀ-ÿ]{2,15})- ([a-zà-ÿ]{2,15})(?![A-Za-zÀ-ÿ])/g, (tudo, a, b) =>
    PREFIXO_COM_HIFEN.test(a) || /^(?:se|lo|la|los|las|lhe|lhes)$/.test(b) ? a + '-' + b : tudo);
  const freq = x => vocabulario.get(x.toLowerCase()) || 0;
  if (editalSemLigadura(textoDoEdital)) {
    texto = texto.replace(PAR_SOLTO, (tudo, a, b) => { const L = resolveLigadura(a, b); return L ? a + L : tudo; });
  } else {
    // Sem o edital inteiro sem ligadura, so a palavra que o conjunto dos
    // editais conhece bem e cujos dois pedacos quase nao existem sozinhos:
    // "base an derrapante" (Sao Paulo/SP, edital 1081), onde o "ti" sumiu uma
    // vez so.
    texto = texto.replace(PAR_SOLTO, (tudo, a, b) => {
      if (freq(a + b) >= 5) return tudo;
      for (const L of LIGADURAS) {
        const n = freq(a + L + b);
        if (n >= 50 && freq(a) * 5 < n && freq(b) * 5 < n) return a + L;
      }
      return tudo;
    });
  }
  // A letra acentuada que a fonte do PDF nao traz e vira espaco: "VISUALIZACAO
  // DA TEMPERATURA A DIST NCIA" (Florianopolis/SC), "Pot ncia 41.2 KW". Mesma
  // prova da ligadura: a palavra inteira e conhecida e os pedacos quase nao
  // existem sozinhos. A letra sai na caixa do pedaco da esquerda.
  texto = texto.replace(/(?<![A-Za-zÀ-ÿ])([A-Za-zÀ-ÿ]{2,14}) (?=([A-Za-zÀ-ÿ]{2,14})(?![A-Za-zÀ-ÿ]))/g, (tudo, a, b) => {
    if (freq(a + b) >= 5) return tudo;
    for (const l of ['â', 'ã', 'á', 'ç', 'é', 'ê', 'í', 'ó', 'ô', 'õ', 'ú']) {
      const n = freq(a + l + b);
      if (n >= 30 && freq(a) * 5 < n && freq(b) * 5 < n) return a + (a === a.toUpperCase() ? l.toUpperCase() : l);
    }
    return tudo;
  });
  // O segundo pedaco fica numa olhada a frente, sem ser consumido: em "controle
  // rem oto" o par "controle rem" nao junta, e o "rem oto" seguinte ainda precisa
  // ser visto.
  return String(texto).replace(/(?<![A-Za-zÀ-ÿ])([a-zà-ÿ]{1,12}) (?=([a-zà-ÿ]{1,12})(?![A-Za-zÀ-ÿ]))/g, (tudo, a, b, pos, todo) => {
    const n = vocabulario.get((a + b).toLowerCase()) || 0;
    if (n < 5) return tudo;
    // Pedaco que aparece de vez em quando — "alime", da propria copia partida —
    // nao conta como palavra: tem de ser comum perto da palavra inteira. Letra
    // sozinha tambem nao: "plataforma e m aco" (Vicosa/MG) e "em".
    const palavra = x => { const f = vocabulario.get(x) || 0; return x.length >= 2 && f >= 3 && f * 20 >= n; };
    if (palavra(a) && palavra(b)) return tudo;
    // A palavra muito conhecida cujo primeiro pedaco nao existe sozinho, com o
    // segundo curto ou raro, dispensa a prova no texto: "capacidade maxi ma."
    // (Vicosa/MG), que o edital nao escreve inteiro em lugar nenhum.
    if (n >= 100 && a.length >= 3 && b.length >= 2 && freq(a) * 20 < n && (freq(b) * 20 < n || b.length <= 3)) return a;
    const antes = (todo.slice(0, pos).match(/(\S+)\s*$/) || [])[1];
    const resto = todo.slice(pos + tudo.length + b.length);
    const depois = (resto.match(/^\s*(\S+)/) || [])[1];
    // A pontuacao colada tambem serve de vizinha: "capacidade maxi ma."
    const colada = (resto.match(/^[^\sA-Za-zÀ-ÿ0-9]+/) || [])[0];
    const provaAntes = antes && textoDoEdital.includes(antes + ' ' + a + b);
    const provaDepois = depois && textoDoEdital.includes(a + b + ' ' + depois);
    const provaColada = colada && textoDoEdital.includes(' ' + a + b + colada);
    // Artigo ou conjuncao de uma letra no fim do par precisa das duas provas:
    // "e com o espaco" nao e "e como espaco" so porque o edital diz "e como".
    // No comeco do par, a prova e a palavra seguinte: "a traves de" e "atraves
    // de" (Saudade do Iguacu/PR), "manual e m portugues" e "em portugues".
    // Palavra muito comum com a palavra seguinte provada tambem serve: "de um a
    // ou duas portas" e "uma ou" (Vicosa/MG), e "com o espaco" continua de fora
    // porque o edital nao diz "como espaco".
    if (/^[aeoàé]$/.test(b)) return (provaAntes || n >= 300) && (provaDepois || provaColada) ? a : tudo;
    if (/^[aeoàé]$/.test(a)) return provaDepois || provaColada ? a : tudo;
    const prova = provaAntes || provaDepois || provaColada;
    return prova ? a : tudo;
  });
}

// O Termo de Referencia de Serrana/SP (anexo da BLL, 16/09/2026) poe na linha
// do item, depois da especificacao, o preco, a dotacao e as secretarias que
// recebem: "... 1200 Watts (127V). 172,63 1.208,41 Despesa 318 - 08.310.0000 -
// Emenda Impositiva n° 11/2025 ... Atenção Básica 2 03 - Unid. GELADEIRA". A
// especificacao acaba onde comeca o dinheiro ou a dotacao, e a linha seguinte
// ("2 03 - Unid.") leva junto o destino que a precede.
//
// O preco sozinho NAO encerra: em Renascenca/PR ele cai no meio da frase ("NO
// MINIMO 15 142,52 285,04 (QUINZE) METROS, DESTINADO..."). So conta quando vem
// seguido da dotacao ou da secretaria que recebe.
const PRECOS = /\s\d{1,3}(?:\.\d{3})*,\d{2}\s*[•·]?\s*\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)/g;
const DOTACAO = /\s(?:Valor\s+total\s+estimado|ITEM\s+CATMAT\s+IMAGEM|Despesa\s+\d|Emenda\s+(?:Impositiva|de\s+Bancada|Bancada)|Tesouro\b|Rec\.\s*Fin\.|\(\d{2}\s*[—–-]\s*Unid\.\)|\d{3}\s*[-—–]\s*\d{2}\.\d{3}\.\d{4}|\d{4}\.\d{2}\.\d{3}(?!\d))/;
const DESTINO = /^\s*(?:Secretaria\s+(?:Municipal\s+)?d[eao]s?\s+[A-ZÀ-Ú]|Aten[çc][ãa]o\s+B[áa]sica|Fundo\s+Municipal)/;
function cortaOrcamento(t) {
  // rodape do SEI que o timbre nao pega, porque muda o numero da folha: "DMT -
  // Termo de Referência e Anexos 2056045 SEI 23114.914207/2026-29 / pg. 12"
  t = t.replace(/\s*\b[A-Z]{2,8}\s+-\s+[^.]{3,60}?\s+\d{6,8}\s+SEI\s+\d{5}\.\d{6}\/\d{4}-\d{2}\s*\/\s*pg\.?(?:\s*\d+)?/g, ' ').trim();
  // rodape de telefone no meio da celula, com o preco da linha na frente:
  // "...com o copo 1.194,57 1.194,57 : (46) 3525-8100 / 99135-0488 mal
  // encaixado" (Marmeleiro/PR) — a frase continua depois dele
  t = t.replace(/(?:\s\d{1,3}(?:\.\d{3})*,\d{2}){0,2}\s*:\s*\(\d{2}\)\s*\d{4,5}-\d{4}(?:\s*\/\s*\d{4,5}-\d{4})*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  // secao seguinte do Termo de Referencia ou do estudo tecnico: "6. DA
  // ESTIMATIVA DO VALOR DA CONTRATAÇÃO", "7. DA JUSTIFICATIVA..." (Alcinópolis/MS)
  // (tambem "7- ESTIMATIVA DO PRECO DA CONTRATACAO", sem o "DA", em Alegrete/RS,
  // e "10. ADEQUAÇÃO ORÇAMENTÁRIA Tratando-se...", so com o ponto, em
  // Arvorezinha/RS — ai com o titulo inteiro em maiusculas, que "2. Prazo de
  // garantia" dentro da especificacao nao e secao)
  const secao = /\s\d{1,2}(?:\.\d{1,2})?(?:\.?\s+D[AOE]S?\s+|\s*[-–]\s+|\.\s+(?=[A-ZÀ-Ý]{4,}\s+[A-ZÀ-Ý]))(?:ESTIMATIVA|JUSTIFICATIVA|FUNDAMENTA|REQUISITOS|MODELO\s+DE|CRIT[ÉE]RIOS|OBRIGA[ÇC]|PAGAMENTO|VIG[ÊE]NCIA|DEMONSTRATIVO|ADEQUA[ÇC][ÃA]O|LEVANTAMENTO|DESCRI[ÇC][ÃA]O\s+DA\s+SOLU|PRAZO|SAN[ÇC][ÕO]ES|DOTA[ÇC][ÃA]O)/.exec(t);
  // A partir de 60 caracteres: a celula curta de Alegrete/RS ("Ventilador de
  // parede, 8 pas, turbo, 60 cm, na cor preto, 220 volts, 3 velocidades UN 211
  // 7- ESTIMATIVA DO PRECO...") corria tres mil caracteres de estudo tecnico.
  if (secao && secao.index > 60) t = t.slice(0, secao.index);
  // clausula do contrato colada no fim da celula: "Imagem apenas ilustrativa*
  // UN 2 2.500,00 5.000,00 O prazo de vigencia da contratacao e de 30 dias..."
  // (Franca/SP) e "O fornecedor devera enviar o produto novo lacrado ...
  // procede-se entao o pagamento do empenho" (Montes Claros/MG, 16/09/2026)
  // e os campos em branco do modelo de proposta: "... energetica A.
  // MARCA:........ FABRICANTE:........ MODELO:........ un." (Caxias do Sul/RS)
  const emBranco = /\s(?:MARCA|Marca|FABRICANTE|Fabricante|MODELO|Modelo)\s*:\s*[._…]{5,}/.exec(t);
  if (emBranco && emBranco.index > 60) t = t.slice(0, emBranco.index);
  // o rodape do SIPAC na linha: "...MODELO TURBO PREMIUM Quant. Int. 156679 -
  // UNIVERSIDADE FEDERAL DE CATALAO 41 SIPAC |" (UFCAT) — e o preco seguido do
  // anexo seguinte: "...QUANTIDADE PAS: 3 UN 368,73 ANEXO II - REGRAS
  // APLICAVEIS..." (UFV, pregao 218)
  // e o cabecalho repetido da tabela de Ivaipora/PR, quando nao ha continuacao
  // para costurar: "... fornos de micro-ondas. 61 Ord. Cota Descricao Und Qtd"
  const rodapeLinha = /\sQuant\.\s*Int\.\s|\s\d{1,3}(?:\.\d{3})*,\d{2}\s+ANEXO\s+[IVXL]+\b|\s\S{1,4}\s+Ord\.\s+Cota\s+Descri/.exec(t);
  if (rodapeLinha && rodapeLinha.index > 40) t = t.slice(0, rodapeLinha.index);
  // colunas soltas no meio e no fim: "controlador de UN 01 temperatura" (Vila
  // Flores/RS), "7HP 1 UN CK" (Vinhedo/SP), "branco 117 SIM (INMETRO + Selo
  // PROCEL)" (Pitangueiras/SP), "3 Velocidades E Oscilante Unidade 100 262 de
  // 420" (UFV, com o numero da folha)
  // a unidade e o preco partidos no fim ("... 700w UN R$ 283,00 R$ 9.339,00",
  // "... aço inox UN R$", Alegrete/RS), as colunas numericas soltas depois da
  // unidade ("... SEM UTILIZAR OLEO UNIDADE 10 2 1 0 13 329506", IF Goiano) e o
  // numero da folha no meio da lista ("... no Brasil. 46 • Garantia minima",
  // Pinheiro Machado/RS)
  // e a fileira de numeros sem letra no fim, colunas de distribuicao por
  // secretaria e o telefone do rodape: "... 3 velocidades 40 2 5 160 2 2 211 :
  // 55 3120-1104" (Alegrete/RS)
  t = t.replace(/(\p{L}[\p{L}.)\]%]*)(?:\s+[\d:()\-/.,]+){4,}$/u, '$1')
    // e a unidade (com a quantidade) que sobra no fim depois de uma palavra:
    // "... aco inox UN", "... 3 velocidades UN 211" — "Tampas: 2 UN" fica
    .replace(/(?<=\p{L}[.,]?)\s+(?:UNIDADE|Unidade|UN|UND|Unid\.?)(?:\s+\d{1,5})?$/u, '');
  const unPreco = /\s(?:UN|UND|Unid\.?|Unidade)\s+R\$(?:\s|$)/.exec(t);
  if (unPreco && unPreco.index > 40) t = t.slice(0, unPreco.index);
  t = t.replace(/\s(?:UNIDADE|Unidade|UN|UND)(?:\s+\d{1,7}){2,}$/, '')
    .replace(/([.;:])\s+\d{1,3}\s+(?=•)/g, '$1 ')
    .replace(/\s+Termo\s+de\s+Refer[êe]ncia\s+P[áa]gina\s+\S{1,4}\s+de\s+\S{1,4}(?=\s|$)/g, '');
  t = t.replace(/\s(?:UN|UND|Unid\.?)\s+\d{1,3}\s+(?=[a-zà-ÿ]{3})/g, ' ')
    .replace(/\s\d{1,5}\s+SIM\s+(?=\([^)]*INMETRO)/, ' ')
    .replace(/\s(?:Unidades?|UN|Und|Unid\.?)\s+\d{1,5}\s+\d{1,4}\s+de\s+\d{1,4}$/, '')
    .replace(/(\S)\s\d{1,4}\s+(?:UN|UND|Unid\.?)(?:\s+[A-Z]{1,3})?$/, '$1')
    // o numero e a letra da cota da linha seguinte: "...porta de aco. 50 E"
    // (Ivaipora/PR), e o "Item 06" da citacao seguinte
    .replace(/([.;])\s+(?:\d{1,3}\s+[A-E]|Item\s+\d{1,3})$/, '$1');
  // "Imagem Ilustrativa" sozinha tambem, depois de cada item do TR de Pinheiro
  // Machado/RS; e as colunas de cota da planilha de Sapezal/MT ("... 12 (DOZE)
  // MESES ITEM PARA AMPLA PARTICIPACAO.", "COTA DO ITEM 04 PARA ME E EPP (Art.
  // 48, III da LC 147/2014). UN: unidade"); e o que vem depois do item na tabela
  // de Triunfo/RS, que numera por extenso: "... industrial. Item 2 – 01 Suporte";
  // e a unidade e a quantidade com o titulo da secao seguinte do TR de Santos/SP:
  // "... GARANTIA MINIMA DE 1(UM) ANO. UNI 795 1. DA EXECUCAO DO OBJETO" (30/09/2026)
  const clausula = /\s(?:Image(?:m|ns)\s+(?:(?:apenas|meramente|somente)\s+)?ilustrativ[ao]s?|ITEM\s+PARA\s+AMPLA\s+PARTICIPA|(?:UNI|UNID\.?|UNIDADE|UN|UND)\s+[\d.]{1,7}\s+\d{1,2}\.\s+D[AO]S?\s+[A-ZÀ-Ú]{3}|COTA\s+DO\s+ITEM\s+\d{1,3}\s+PARA\s+ME\b|UN:\s*unidade|Item\s+\d{1,3}\s+[–-]\s+\d{1,3}\s+[A-ZÀ-Ú]|O\s+prazo\s+de\s+vig[êe]ncia\s+d[ao]\s+contrat|O\s+fornecedor\s+dever[áa]\s+enviar\s+o\s+produto)/i.exec(t);
  if (clausula && clausula.index > 60) t = t.slice(0, clausula.index);
  // o codigo do catalogo da prefeitura fechando a especificacao, com a linha
  // seguinte logo depois: "...pes antiderrapantes. 1004389 6 ME/", "...(1 p/
  // limao). 1014691 Batedeira Planetaria com 10 velocidades..." — a metade da
  // batedeira que ficou antes da virada de folha (Uberlandia/MG)
  const cod = /([.;)])\s+\d{6,7}(?=\s+(?:\d{1,3}\s+ME\s*\/|Un\b|UN\b|Unid|[A-ZÀ-Ú][a-zà-ÿ]))/.exec(t);
  if (cod && cod.index > 60) t = t.slice(0, cod.index + 1);
  // a linha da tabela sem preco: unidade, quantidade e codigo do catalogo, e
  // dali em diante o rodape da folha ("... com visor em Unidade 01 632257 TERMO
  // DE REFERENCIA (TR) - BENS", Camara de Belo Horizonte/MG)
  const linhaSemPreco = /\s(?:Unidades?|Unid\.?|UN|UND)\s+\d{1,4}\s+\d{5,7}(?!\d)/.exec(t);
  if (linhaSemPreco && linhaSemPreco.index > 40) t = t.slice(0, linhaSemPreco.index);
  for (const m of t.matchAll(PRECOS)) {
    const depois = t.slice(m.index + m[0].length, m.index + m[0].length + 160);
    // e o preco seguido da linha do proximo item: "luz interna. 3.659,93
    // 3.659,93 9 Unid. 1 Casinha Plástica..." (Marmeleiro/PR)
    const proxLinha = /^\s*\d{1,3}\s+(?:Unid\.?|UN|UND|Unidades?)\s+\d/.test(depois);
    if (m.index > 40 && (proxLinha || DOTACAO.test(' ' + depois) || DESTINO.test(depois))) { t = t.slice(0, m.index); break; }
  }
  const m = t.match(DOTACAO);
  if (m && m.index > 15) t = t.slice(0, m.index);
  // "... do produto. UN 01 2.680, 88 2.680, 88": unidade, quantidade e preco
  // em texto de PDF escaneado, com o espaco que o reconhecimento poe na virgula
  // (Guia Lopes da Laguna/MS)
  // e "Largura: 1m « 52 3 Unidades 394,00" (Cascavel/PR): numero da linha
  // seguinte, quantidade, unidade por extenso e preco
  const u = t.match(/\s(?:UN|UND|Unid\.?)\s+\d{1,4}\s+\d{1,3}(?:[.\s]?\d{3})*,\s?\d{2}|\s\d{1,3}\s+\d{1,4}\s+Unidades?\s+\d{1,3}(?:\.\d{3})*,\d{2}/);
  if (u && u.index > 40) t = t.slice(0, u.index);
  const prox = t.match(/\s\d{1,3}\s+\d{2,3}\s*[-—–]?\s*Unid\.?(?:\s+[A-ZÀ-Ú][^a-z]{3,}.*)?\s*$/);
  if (prox && prox.index > 40) {
    t = t.slice(0, prox.index)
      .replace(/([.;:)])\s+(?:\d+\s*[-—–]\s*)?[A-ZÀ-Ú][\p{L}.]*(?:\s+[A-ZÀ-Ú][\p{L}.]*){0,3}$/u, '$1');
  }
  // O que sobra depois do ultimo ponto e nao e especificacao: o preco ("meses.
  // 4.715,00 -6 9.430,00", "Cor Branca. v i.Q78,88 ' 5.636,65"), a conta da
  // emenda ou numero solto sem letra nenhuma ("meses. 4. 715 00, 4 0 0.").
  //
  // O corte e no dinheiro ou na marca, nao no ponto: na UNESPAR a especificacao
  // e o total estao na mesma frase ("UNID. DE MEDIDA: Unitario ... Monofasico
  // TOTAL 53 R$ 598.676,02"). O que fica entre o ponto e o corte so sai junto
  // quando quase nao tem letra ("v i.Q78,88 '").
  const LIXO = /(?:TOTAL\s+\d+\s+)?R\$\s*\d|\d{1,3}\.\s?\d{3},\s?\d{2}(?!\d)|Emenda\s|Conta\s+CEF|Plano\s+de\s+A[çc][ãa]o|Inc\.\s*Fin\.|Pa[çc]o\s+M|Secretaria\s+(?:Municipal\s+)?d[eao]s?\s+[A-ZÀ-Ú]/i;
  const poucaLetra = s => (s.match(/\p{L}/gu) || []).length < s.replace(/\s/g, '').length * 0.4;
  for (let k = 0; k < 4; k++) {
    const p = Math.max(t.lastIndexOf('. '), t.lastIndexOf('; '));
    if (p < 40) break;
    const rabo = t.slice(p + 1);
    if (rabo.length > 200) break;
    const lx = rabo.match(LIXO);
    if (lx) {
      const antes = rabo.slice(0, lx.index);
      t = t.slice(0, p + 1) + (antes.trim() && !poucaLetra(antes) ? antes : '');
      continue;
    }
    // numero solto sem letra: "meses. 4. 715 00, 4 0 0.", "garantia. 3 100%"
    // — mas nao o codigo inteiro de "COD. 1.010"
    // e o codigo de catalogo sozinho no fim ("panela. 1018898", Uberlândia/MG)
    const soNumero = !/\p{L}/u.test(rabo) && (/\d\S*\s+\S*\d/.test(rabo.trim()) || /^\s*(?:\d{1,2}\.?|\d{5,})\s*$/.test(rabo));
    if (!soNumero) break;
    t = t.slice(0, p + 1);
  }
  // o preco unitario sozinho no fim, sem R$: "PESA COM INCREMENTOS DE 100G
  // 511,30" (Casca/RS). So de 100 para cima, e nunca depois de rotulo (":"),
  // de preposicao ou do "x" das medidas: "Largura: 24,50", "de 150,00" ficam.
  const precoNoFim = /^([\s\S]{40,}?\S)\s+(\d{1,3}(?:\.\d{3})+,\d{2}|\d{3},\d{2})$/.exec(t);
  if (precoNoFim && !/(?:[:=xX×]|(?<!\p{L})(?:de|a|até|ate|e|com|mínimo|minimo|máximo|maximo|aprox\.?|aproximadamente|entre|DE|ATÉ|ATE|COM))$/u.test(precoNoFim[1])) t = precoNoFim[1];
  // a coluna da unidade depois do ponto final: "... selo/homologacao INMETRO. .
  // Unidade" (Camara de Belo Horizonte/MG)
  t = t.replace(/([.;])(?:\s*\.)*\s+(?:Unidades?|Unid\.?|UN|UND|un\.?|und\.?)$/, '$1');
  // "Unid BEBEDOURO INDUSTRIAL 50 LITROS: ...": a coluna da unidade na frente
  t = t.replace(/^(?:Unid|UN|UND)\.?\s+(?=[A-ZÀ-Ú]{3})/, '');
  // e a da cota: "EPP Liquidificador Industrial..." (Uberlandia/MG, onde a
  // coluna diz "ME/ EPP" e a quebra cai entre as duas siglas)
  t = t.replace(/^(?:ME\s*\/\s*)?EPP\s+(?=[A-ZÀ-Ú])/, '');
  // pontuacao solta no fim; aspa so quando solta ("... meses. '"), nunca a que
  // fecha 'Letra "A"'
  return t.replace(/\s+['"•·*«»]+$/, '').replace(/[\s•·,;:\-«»]+$/, '').trim();
}

function tiraRepeticao(t) {
  if (t.length < 400) return t;
  const sem = s => s.replace(/\s+/g, '');
  for (const m of t.matchAll(/\s/g)) {
    const p = m.index;
    if (p < t.length * 0.3 || t.length - p < 150) continue;
    const resto = t.slice(p + 1), antes = t.slice(0, p);
    if (!antes.includes(resto.slice(0, 60))) continue;
    if (sem(antes).includes(sem(resto))) return antes.trim();
  }
  return t;
}

// As capacidades em BTU citadas num texto: "9000 BTUs", "12.000 BTU/h",
// "18 000 btus". Abaixo de 5.000 nao e capacidade de aparelho.
// Quantas BOCAS o texto anuncia. E o que separa dois fogoes industriais iguais
// em tudo o mais, e "04"/"06" e curto demais para contar como palavra: em
// Viamao/RS o fogao de 4 bocas ficou com a linha do de 6 (22/09/2026).
// So "bocas": os QUEIMADORES contam outra coisa — o mesmo fogao de 6 bocas tem
// "3 queimadores duplos e 3 simples" (Renascenca/PR) — e o numero solto do
// meio do texto ("grelhas de 40x40") tambem nao entra.
function bocasDe(s) {
  const out = new Set();
  const poe = n => { if (+n >= 1 && +n <= 12) out.add(+n); };
  // "3 bocas simples, 3 bocas duplas" e um fogao de 6: o veto lia "3" contra o
  // "6 Bocas" do termo de referencia e apagava o descritivo certo (Santa
  // Maria/RS, edital 123, item 23, 09/10/2026)
  const TIPADA = /\b(\d{1,2})\s*bocas?\s+(?:simples|duplas?|triplas?)\b/gi;
  let soma = 0;
  for (const m of String(s || '').matchAll(TIPADA)) soma += +m[1];
  if (soma) poe(soma);
  for (const m of String(s || '').replace(TIPADA, ' ').matchAll(/\b(\d{1,2})\s*bocas?\b/gi)) poe(m[1]);
  // "quantidade bocas: 10" e campo de CATALOGO do PNCP, e o catalogo erra: o
  // fogao de 4 bocas do edital de Pinhal de Sao Bento/PR esta cadastrado como
  // de 10, e o cooktop de 5 como de 4. Vale o que o EDITAL escreve.
  return out;
}
function btusDe(s) {
  const out = new Set();
  for (const m of String(s || '').matchAll(/(\d{1,3}(?:[.\s]\d{3})|\d{4,6})\s*BTU/gi)) {
    const n = Number(m[1].replace(/[.\s]/g, ''));
    if (n >= 5000) out.add(n);
  }
  // A faixa vale pelas duas pontas e pelo que ha entre elas: "capacidade de
  // 9.000 a 12.000 BTUs" serve ao item de 9.000 (Sao Gabriel do Oeste/MS,
  // 22/09/2026), que saia sem descritivo porque so o 12.000 era lido.
  for (const m of String(s || '').matchAll(/(\d{1,3}(?:[.\s]\d{3})|\d{4,6})\s*(?:a|até|ate|-|–)\s*(\d{1,3}(?:[.\s]\d{3})|\d{4,6})\s*BTU/gi)) {
    const a = Number(m[1].replace(/[.\s]/g, '')), b = Number(m[2].replace(/[.\s]/g, ''));
    if (a >= 5000 && b > a) for (const p of [7000, 9000, 10000, 12000, 18000, 22000, 24000, 30000, 36000, 48000, 57000, 60000]) if (p >= a && p <= b) out.add(p);
    if (a >= 5000) out.add(a);
  }
  // A capacidade do CATALOGO do PNCP ("capacidade refrigeração: 16.000", sem
  // "BTU") fica de fora de proposito: o catalogo so tem capacidades padrao e o
  // orgao escolhe a mais proxima, entao o edital de 12.000 BTUs aparece com
  // rotulo de 16.000 (São Luiz Gonzaga/RS, Bento Gonçalves/RS) — e o edital e
  // que vale.
  return out;
}

// O anexo "Descricao detalhada dos itens" da EBSERH (Santa Maria/RS, pregao
// 40/2026), em texto corrido: "1 444993 155125 <descritivo simples>;
// <descritivo completo> unidade 5 0 0 0 0 0 0,5 2 450917 ...". Numero do item,
// CATMAT de seis digitos e um ou dois codigos internos abrem a linha; a unidade
// e as colunas de quantidade fecham. O completo repete o simples no comeco, e e
// o completo que fica. O cabecalho da tabela, repetido a cada folha, sai.
//
// A linha vai do comeco dela ao comeco da seguinte, e a seguinte tem de ser a
// do proximo numero: nem toda linha fecha com a unidade (a 11 termina em
// "...garantia minima de 12 meses. 2" e ja abre a 12). A sequencia recomeca a
// cada "1": o termo de referencia pode ter a sua propria tabela antes do anexo,
// e de cada item fica o texto mais comprido.
const COLUNAS_DO_FIM = /\s+(?:unidade|und|un|conjunto|kit|par|pe[çc]a|caixa|pacote|jogo|metro|rolo)\s+\d+(?:,\d+)?(?:\s+\d+(?:,\d+)?){2,}[\s\S]*$/i;
//
// So no modelo da EBSERH, reconhecido pelo cabecalho "Descritivo simples
// Descritivo completo": aberta a qualquer tabela com CATMAT, a segmentacao
// pegava as de Ponta Grossa/PR, Vicosa/MG e Bento Goncalves/RS e trocava a
// celula boa do termo pela linha com o cabecalho da folha dentro.
function tabelaEbserh(plano) {
  if (!/Descritivo\s+simples\s+Descritivo\s+completo/i.test(plano)) return {};
  const RE = /(?:^|\s)(\d{1,3})\s+\d{6}(?:\s+\d{5,7}){0,2}\s+(?=\S)/g;
  const tabelas = [];
  let atual = null;
  for (const m of plano.matchAll(RE)) {
    const n = +m[1];
    if (n === 1) { atual = []; tabelas.push(atual); }
    else if (!atual || n !== atual[atual.length - 1].n + 1) continue;
    atual.push({ n, ini: m.index, de: m.index + m[0].length });
  }
  const saida = {};
  for (const linhas of tabelas) {
    if (linhas.length < 2) continue;
    linhas.forEach((l, i) => {
      const prox = linhas[i + 1];
      let t = plano.slice(l.de, prox ? prox.ini : l.de + 6000);
      const fim = t.search(COLUNAS_DO_FIM);
      if (fim >= 0) t = t.slice(0, fim);
      else if (prox) t = t.replace(/(?:\s+(?:unidade|und|un|conjunto|kit|par|pe[çc]a|caixa|pacote|jogo|metro|rolo))?(?:\s+\d+(?:,\d+)?)*\s*$/i, '');
      else return;             // a ultima linha sem fecho nao se sabe onde acaba
      t = t.replace(/\s*Escopo:\s*Objeto:.{0,600}?Intervalo\s+M[íi]nimo\s+entre\s+Lances\s*/gi, ' ').trim();
      // O simples na frente do completo, que abre igual: "Geladeira portatil
      // Geladeira portatil com capacidade...", "Aquecedor ... 50 litros;
      // Aquecedor ... 50 litros; estrutura...".
      for (let k = 13; k <= Math.min(400, t.length / 2); k++) {
        if (!/[\s;]/.test(t[k - 1])) continue;
        const cab = t.slice(0, Math.min(k - 1, 25)).replace(/[\s;,.]+$/, '');
        if (cab.length >= 12 && t.startsWith(cab, k)) { t = t.slice(k); break; }
      }
      if (t.length >= 30 && (!saida[l.n] || t.length > saida[l.n].length)) saida[l.n] = t;
    });
  }
  return saida;
}

// Os BLOCOS DO TERMO DE REFERENCIA, um por item, com o numero na frente: "Item 1
// – Forno de Micro-ondas (CATMAT 357633 - SIMILAR) Especificacoes Tecnicas:
// Tipo: ... Quantidade de 91 unidades Item 2 – ..." (Santa Maria/RS, pregao
// 74/2026, edital 123, 09/10/2026). O recorte pegava a linha da tabela de
// precos do edital ("16318 FORNO DE MICRO-ONDAS, CONFORME TERMO DE
// REFERENCIA") e, na lavadora do item 5, o fim do item 4 com o titulo do 5.
//
// O bloco e reconhecido pelo numero com travessao seguido do nome e, logo
// depois, de "Especificacoes Tecnicas:" (ou "Gerais", "Minimas"); o "Item" na
// frente as vezes falta ("6 – Freezer Horizontal"). A sequencia tem de
// crescer de um em um (pulando no maximo dois), e o bloco fecha na frase da
// quantidade, que nao entra no descritivo. Sem a frase, e com um numero
// pulado antes do proximo, nao se sabe onde o bloco acaba, e ele fica de fora.
// A numeracao que recomeca (lotes) vira outra sequencia, e vale so a maior. O
// numero da folha ("7 de 34") sai do meio do texto.
const CABECA_DE_BLOCO = /(?:^|\s)(?:Item\s+)?(\d{1,3})\s*[–—-]\s+(?=[A-ZÀ-Ú])/gi;
// (ou "Deverá possuir, no mínimo:" depois de um paragrafo de apresentacao: "ITEM
// 01 – AR-CONDICIONADO SPLIT INVERTER – 9.000 BTU/h – 220V Equipamento de
// ar-condicionado tipo Split, destinado à ... Deverá possuir, no mínimo: a) ...",
// e "O equipamento deverá possuir as mesmas especificações técnicas mínimas
// estabelecidas para o Item 02, especialmente:" — Tambaú/SP, edital 92,
// 27/11/2026, "descritivos faltando")
const ESPECIFICACOES = /^[^]{0,250}?Especifica[çc][õo]es(?:\s+(?:T[ée]cnicas|Gerais|M[íi]nimas))?\s*:|^[^]{0,400}?\bdever[áa]\s+possuir\b[^:.]{0,160}:/i;
// O fim do ULTIMO bloco, quando ele nao traz a frase da quantidade: o titulo em
// maiusculas da parte seguinte do termo ("...Lei Complementar nº 123/2006.
// REQUISITOS GERAIS APLICÁVEIS A TODOS OS ITENS Independentemente...", Tambaú/SP)
const TITULO_DEPOIS_DO_BLOCO = /(?<=[.;])\s+[A-ZÀ-Ú]{4,}(?:\s+(?:[A-ZÀ-Ú]{1,}|\d{1,2}\.?)){2,}\s+(?=[A-ZÀ-Ú][a-zà-ú])/;
// (e com o numero por extenso e "equipamentos": "Quantidade: 2 (dois)
// equipamentos.", Nova Roma do Sul/RS, edital 22)
const QUANTIDADE_DO_BLOCO = /\s*Quantidade(?::|\s+de)\s+\d[\d.]*(?:\s*\([a-zà-ú\s-]{2,30}\))?\s+(?:unidades?|equipamentos?|aparelhos?)\b/i;
// O bloco aberto por "ITEM 01 –" (a palavra em maiusculas) que fecha na frase da
// quantidade vale sem o "Especificações Técnicas:": "ITEM 01 – APARELHO DE
// AR-CONDICIONADO SPLIT 9.000 BTUS Condicionador de ar tipo Split com
// capacidade de 9.000 BTUs, tecnologia inverter, ciclo quente e frio... Quantidade:
// 2 (dois) equipamentos." (Nova Roma do Sul/RS, edital 22, 30/11/2026; usuario:
// "os itens ficaram com descritivos faltando")
const CABECA_ITEM_MAIUSCULA = /^\s*ITEM\s/;
// O BLOCO QUE ABRE COM A QUANTIDADE: "1.4. Descrição completa dos itens: ITEM 01 QUANTIDADE: 13
// (TREZE) UNIDADES AR-CONDICIONADO SPLIT HI-WALL, INVERTER, 9.000BTUs Aparelho de ar-condicionado,
// novo de primeiro uso... ITEM 02 QUANTIDADE: 02 (DUAS) UNIDADES ..." (Câmara de Eldorado/SP, pregão
// 3/2026, 10/12/2026). O recorte ficava com a linha da tabela-resumo do objeto ("Ar-Condicionado Split
// Hi-Wall, Inverter, 24.000 BTUs, ciclo só frio... Wi-Fi integrado Unid. 02 (duas)"), sem a garantia
// de 5 anos do compressor, a serpentina de cobre e a assistência técnica no estado. Vale em sequência
// desde o 1, três ou mais; o último fecha na cláusula seguinte do termo ("1.5. Os bens...").
const CABECA_COM_QUANTIDADE = /(?:^|\s)ITEM\s+0*(\d{1,3})\s*[–—-]?\s*QUANTIDADE\s*:\s*\d[\d.]*\s*(?:\([^)]{2,30}\)\s*)?(?:UNIDADES?|UND|UN|PE[ÇC]AS?|CONJUNTOS?|KITS?|APARELHOS?|EQUIPAMENTOS?)\b\.?\s*/gi;
function blocosComQuantidade(plano, timbres) {
  const seq = [];
  for (const m of plano.matchAll(CABECA_COM_QUANTIDADE)) if (+m[1] === seq.length + 1) seq.push(m);
  if (seq.length < 3) return {};
  const saida = {};
  seq.forEach((m, i) => {
    const de = m.index + m[0].length, prox = seq[i + 1];
    let t = plano.slice(de, prox ? prox.index : de + 4000);
    if (!prox) {
      const fim = /\s\d{1,2}\.\d{1,2}\.?\s+(?=[A-ZÀ-Ú])/.exec(t);
      if (!fim) return;
      t = t.slice(0, fim.index);
    }
    // (com o timbre da folha que cai no meio ou no fim do bloco)
    t = tiraTimbre(t.replace(/\s+/g, ' ').trim(), timbres).replace(/\s+/g, ' ').trim();
    if (t.length >= 60) saida[+m[1]] = t;
  });
  return saida;
}

// O DESCRITIVO TECNICO EM BLOCOS "Item 01 – Nome": "Especificações e quantidades: Item Quant. Unid.
// Descritivo 01 01 Unidade Aquisição de geladeira 02 01 Unidade Aquisição de forno de micro-ondas
// Descritivo técnico: Item 01 – Geladeira Geladeira doméstica duplex... Item 02 – Micro-ondas Forno de
// micro-ondas. Tipo de bancada... 4. DA EMBALAGEM" (Piracicaba/SP, dispensa 124/2026, 11/12/2026). O
// recorte tomava o "01 Unidade" da linha do item 02 pela linha do item 01: a geladeira saía com
// "Aquisição de forno de micro-ondas" na frente e o micro-ondas só com o nome. Vale quando o "Item 01"
// vem logo depois do título "Descritivo técnico:" (ou "Descrição técnica", "Especificações técnicas"),
// em sequência, cada bloco perto do anterior; o último fecha na seção numerada seguinte.
const ABRE_DESCRITIVO_TECNICO = /(?:Descritivos?|Descri[çc][ãa]o|Especifica[çc](?:[ãa]o|[õo]es))\s+T[ée]cnic[oa]s?\s*(?:dos\s+(?:itens|produtos|bens)\s*)?:\s*(?=Item\s+0*1\s*[–—-]\s)/gi;
function blocosDoDescritivoTecnico(plano) {
  for (const a of plano.matchAll(ABRE_DESCRITIVO_TECNICO)) {
    const resto = plano.slice(a.index + a[0].length, a.index + a[0].length + 40000);
    const seq = [];
    for (const m of resto.matchAll(/(?:^|\s)Item\s+0*(\d{1,3})\s*[–—-]\s+(?=[A-ZÀ-Ú])/g)) {
      if (+m[1] !== seq.length + 1) continue;
      if (seq.length && m.index - seq[seq.length - 1].index > 6000) break;
      seq.push(m);
    }
    if (seq.length < 2) continue;
    const saida = {};
    seq.forEach((m, i) => {
      const de = m.index + m[0].length, prox = seq[i + 1];
      let t = resto.slice(de, prox ? prox.index : de + 6000);
      if (!prox) {
        const fim = /\s\d{1,2}(?:\.\d{1,2})*\.\s+(?=[A-ZÀ-Ú]{2,}\b)/.exec(t);
        if (!fim) return;
        t = t.slice(0, fim.index);
      }
      t = t.replace(/\s+/g, ' ').trim();
      // (o titulo repetido no comeco da especificacao: "Geladeira Geladeira doméstica duplex.")
      const w = /^(\S+)\s+/.exec(t);
      if (w && normIgual(t.slice(w[0].length)).startsWith(normIgual(w[1]))) t = t.slice(w[0].length);
      if (t.length >= 60) saida[+m[1]] = t;
    });
    if (Object.keys(saida).length >= 2) return saida;
  }
  return {};
}

function blocosComEspecificacao(plano) {
  const cabecas = [];
  for (const m of plano.matchAll(CABECA_DE_BLOCO)) {
    const de = m.index + m[0].length;
    const comQuantidade = () => {
      const t = plano.slice(de, de + 3000), prox = /\sITEM\s+\d{1,3}\s*[–—-]\s/.exec(t);
      return QUANTIDADE_DO_BLOCO.test(prox ? t.slice(0, prox.index) : t);
    };
    if (ESPECIFICACOES.test(plano.slice(de, de + 600)) || (CABECA_ITEM_MAIUSCULA.test(m[0]) && comQuantidade())) cabecas.push({ n: +m[1], ini: m.index, de });
  }
  const seqs = [];
  for (const c of cabecas) {
    const atual = seqs[seqs.length - 1];
    const ult = atual && atual[atual.length - 1];
    if (c.n === 1) seqs.push([c]);
    else if (ult && c.n > ult.n && c.n <= ult.n + 3) atual.push(c);
  }
  const seq = seqs.sort((a, b) => b.length - a.length)[0] || [];
  if (seq.length < 3) return {};
  // o numero da folha: "N de M" com o mesmo M em tres ou mais lugares
  const totais = {};
  for (const m of plano.matchAll(/\s\d{1,3} de (\d{1,3})(?=\s)/g)) totais[m[1]] = (totais[m[1]] || 0) + 1;
  const M = Object.keys(totais).find(k => totais[k] >= 3);
  const folha = M ? new RegExp('\\s\\d{1,3} de ' + M + '(?=\\s|$)', 'g') : null;
  const saida = {};
  seq.forEach((c, i) => {
    const prox = seq[i + 1];
    let t = plano.slice(c.de, prox ? prox.ini : c.de + 4000);
    const q = t.search(QUANTIDADE_DO_BLOCO);
    const titulo = !prox ? TITULO_DEPOIS_DO_BLOCO.exec(t) : null;
    if (q >= 0) t = t.slice(0, q);
    else if (titulo && titulo.index >= 200) t = t.slice(0, titulo.index);
    else if (!prox || prox.n !== c.n + 1) return;
    if (folha) t = t.replace(folha, '');
    // O "(CATMAT 481682 - SIMILAR)" do titulo sai: nao e especificacao, e o
    // recorte corta no "CATMAT" que passa dos 50 primeiros caracteres (e o
    // codigo da linha seguinte, no texto corrido) — o refrigerador do item 21
    // ficava so com o titulo, e o fogao do 23 ia para o catalogo do PNCP.
    t = t.replace(/\s*\(\s*CATMAT\s*:?\s*\d{5,7}(?:\s*[-–]\s*similar)?\s*\)/gi, '');
    t = t.replace(/\s+/g, ' ').trim();
    if (t.length >= 40) saida[c.n] = t;
  });
  return saida;
}

// A ESPECIFICACAO COMPLETA em paragrafos numerados do termo, um por item: "1.3 Os bens ofertados
// deverão atender, no mínimo, às seguintes especificações: • 1.3.1 ITEM 01 – AR CONDICIONADO SPLIT
// INVERTER 9000BTU: Capacidade térmica: 9.000 BTU/h ... Gás refrigerante: R-32 ou R-410A ... • 1.3.2
// ITEM 02 – ..." (Moreira Sales/PR, edital 42, 08/12/2026). O recorte ficava com o resumo da tabela de
// precos, que nao dizia o gas, a serpentina de cobre nem o Wi-Fi do item 7. Vale com o paragrafo e o
// item no mesmo numero, em sequencia desde o 1, tres ou mais, e dois "campo:" em cada um; o ultimo
// fecha no paragrafo seguinte do termo ("1.4 Requisitos gerais...").
// a linha que so remete ao termo (ver a linha entre o numero e o preco)
const REMETE_AO_TERMO = /conforme\s+(?:o\s+)?anexo\b|conforme\s+(?:o\s+)?termo\s+de\s+refer|especifica[çc][ãa]o\s+detalhada\s+constar/i;
function paragrafosPorItem(plano) {
  const grupos = new Map();
  // (e o "Item 1." com ponto, em prosa: "3.2. Segue a especificação dos itens: 3.2.1. Item 1. Bebedouro
  // industrial com reservatório mínimo de 500 L...; ... 3.2.2. Item 2. Botijão térmico..." — Ribeirão
  // Preto/SP, pregões 236 e 189/2026, 28/12/2026; a tabela do edital so dizia "A especificação
  // detalhada constará no subitem 3.2")
  for (const m of plano.matchAll(/(?:^|\s)(?:•\s*)?(\d{1,2}(?:\.\d{1,2}){0,2})\.(\d{1,3})\.?\s*(?:ITEM|Item)\s+0*(\d{1,3})\s*([–—-]|\.(?=\s))\s*(?=\p{Lu})/gu)) {
    if (+m[2] !== +m[3]) continue;
    const g = grupos.get(m[1]) || [];
    if (+m[3] === g.length + 1) g.push({ n: +m[3], ini: m.index, de: m.index + m[0].length, prosa: m[4] === '.' });
    grupos.set(m[1], g);
  }
  const maior = [...grupos].sort((a, b) => b[1].length - a[1].length)[0];
  if (!maior || maior[1].length < 3) return {};
  const [prefixo, seq] = maior;
  // o paragrafo que vem depois do ultimo: "1.3" -> "1.4"
  const partes = prefixo.split('.').map(Number); partes[partes.length - 1]++;
  const seguinte = new RegExp('\\s' + partes.join('\\.') + '\\.?\\s+(?=\\p{Lu})', 'u');
  const timbres = timbresDoEdital(plano);
  // o total de folhas ("Página 5 de 28") que o timbre deixa para tras
  const folhas = /P[áa]gina\s+\d{1,3}\s+de\s+(\d{1,3})/i.exec(plano);
  const sobra = folhas ? new RegExp('(?<=[:,;]\\s)' + folhas[1] + '\\s+(?=\\p{Lu})', 'gu') : null;
  const saida = {};
  seq.forEach((c, i) => {
    let t = plano.slice(c.de, i + 1 < seq.length ? seq[i + 1].ini : c.de + 4000);
    // (o ultimo fecha no paragrafo seguinte, "1.4", ou no irmao que nao e item, "3.2.11. Os bens devem
    // satisfazer...", Ribeirão Preto/SP)
    if (i + 1 === seq.length) {
      const irmao = new RegExp('\\s' + prefixo.replace(/\./g, '\\.') + '\\.' + (c.n + 1) + '\\.?\\s+(?=\\p{Lu})', 'u');
      const fins = [seguinte.exec(t), irmao.exec(t)].filter(Boolean);
      if (!fins.length) return;
      t = t.slice(0, Math.min(...fins.map(f => f.index)));
    }
    t = tiraTimbre(t, timbres).replace(/\s+/g, ' ').replace(/\s*•\s*$/, '');
    if (sobra && /P[áa]gina\s+\d/i.test(plano.slice(c.de, c.de + t.length + 400))) t = t.replace(sobra, '');
    t = t
      // os campos colados: "9.000 BTU/h (refrigeração e aquecimento)Ciclo: Quente e Frio,Tecnologia: Inverter"
      .replace(/([\p{Ll}\d).,])(?=\p{Lu}\p{Ll}{2,}(?:[ \/]\p{L}+){0,3}(?:\s\([^)]{2,20}\))?:)/gu, '$1 ')
      .replace(/\s+/g, ' ').trim();
    if (t.length >= 40 && t.length <= 2500 && ((t.match(/\p{L}\)?:/gu) || []).length >= 3 || (c.prosa && t.length >= 80))) saida[c.n] = t;
  });
  return saida;
}

// A tabela "Item | Quant | Característica | Requisito mínimo exigido | Cadmat | Preço" do
// modelo de edital da USP ("Aprovado pelo Parecer PG.P. nº 5018/2024"). Cada item e uma
// tabela de caracteristica e requisito que atravessa folhas, aberta pelo numero, pela
// quantidade e pelo "Tipo", com o codigo do catalogo e o preco no meio da primeira
// linha: "Item Quant Característica Requisito mínimo exigido Cadmat Preço 04 05 Tipo
// Refrigerador duplex, com compartimento refrigerador e congelador 624264 R$ 2.745,49
// Sistema de degelo Frost Free...". A folha seguinte repete o cabecalho sem o numero,
// e a leitura do PDF as vezes embaralha o cabecalho ("Característica Requisito mínimo
// exigido Item 03 Quant 02 Cadmat 636747 Preço Tipo Cooktop elétrico, de bancada R$
// 908,80 Tecnologia..."). O recorte achava a primeira linha e seguia pelas tabelas
// seguintes: o cooktop do item 3 levava o refrigerador do 4, e o 4, o 5 e o 6 ficavam
// com o texto do PNCP (FOB, Bauru/SP, pregao 117/2026, 04/12/2026; usuario:
// "descritivos incorretos").
const CAB_CARACTERISTICA = String.raw`Caracter[íi]stica\s+Requisito\s+(?:m[íi]nimo\s+)?exigido`;
const COD_CARACTERISTICA = String.raw`(?:Cadmat|Catmat|CATMAT|CADMAT)`;
const ABRE_CARACTERISTICA = new RegExp(
  String.raw`Item\s+Quant\.?\s+` + CAB_CARACTERISTICA + String.raw`\s+` + COD_CARACTERISTICA + String.raw`\s+Pre[çc]o\s+0*(\d{1,3})\s+\d{1,5}\s+(?=\p{Lu})`
  + '|' + CAB_CARACTERISTICA + String.raw`\s+Item\s+0*(\d{1,3})\s+Quant\.?\s+\d{1,5}\s+` + COD_CARACTERISTICA + String.raw`\s+\d{5,7}\s+Pre[çc]o\s+(?=\p{Lu})`, 'gu');
const SEGUE_CARACTERISTICA = new RegExp(String.raw`\s(?:Item\s+Quant\.?\s+` + CAB_CARACTERISTICA + String.raw`\s+` + COD_CARACTERISTICA + String.raw`\s+Pre[çc]o`
  + '|' + CAB_CARACTERISTICA + String.raw`\s+Item\s+Quant\.?\s+` + COD_CARACTERISTICA + String.raw`\s+Pre[çc]o)(?=\s|$)`, 'gu');
// o cabecalho e o rodape da folha do modelo: "EDITAL - PREGÃO ELETRÔNICO Nº 117/2026 - FOB
// P á g i n a 25 | 50 Aprovado pelo Parecer PG.P. nº 5018/2024 (versão 13/03/2024) Edital de
// Pregão – Bens e Serviços - Lei nº 14.133, de 2021 Documento assinado digitalmente - ..."
const FOLHA_DO_MODELO_USP = /\s*(?:EDITAL\s+-\s+PREG[ÃA]O\s+ELETR[ÔO]NICO\s+N[º°o]\s*[\d./]+(?:\s+-\s+[A-Z]{2,15})?\s+)?P\s?á\s?g\s?i\s?n\s?a\s+\d{1,3}\s*\|\s*\d{1,3}\s+Aprovado\s+pelo\s+Parecer\s+PG\.P\.\s+n[º°]\s*[\d/]+\s+\(vers[ãa]o\s+[\d/]+\)\s+Edital\s+de\s+Preg[ãa]o\s+[–-]\s+Bens\s+e\s+Servi[çc]os\s+-\s+Lei\s+n[º°]\s*14\.133,\s+de\s+2021(?:\s+Documento\s+assinado\s+digitalmente\s+-\s+Por\s+favor,\s+verifique\s+o\s+HASH\s+de\s+autenticidade\s+na\s+p[áa]gina\s+\d{1,3}\s+deste\s+documento\.)?/g;
function tabelaCaracteristica(plano) {
  const cabecas = [...plano.matchAll(ABRE_CARACTERISTICA)].map(m => ({ n: +(m[1] || m[2]), ini: m.index, de: m.index + m[0].length }));
  const seqs = [];
  for (const c of cabecas) {
    const atual = seqs[seqs.length - 1];
    const ult = atual && atual[atual.length - 1];
    if (c.n === 1) seqs.push([c]);
    else if (ult && c.n > ult.n && c.n <= ult.n + 3) atual.push(c);
  }
  const seq = seqs.sort((a, b) => b.length - a.length)[0] || [];
  if (seq.length < 3) return {};
  const saida = {};
  seq.forEach((c, i) => {
    const prox = seq[i + 1];
    let t = plano.slice(c.de, prox ? prox.ini : c.de + 8000).replace(FOLHA_DO_MODELO_USP, ' ').replace(SEGUE_CARACTERISTICA, ' ');
    // a ultima fecha na clausula seguinte do termo ("1.1.1. Em caso de eventual
    // divergência...") ou num titulo em maiusculas; sem nenhum dos dois, fica de fora
    if (!prox) {
      const fim = /\s\d{1,2}(?:\.\d{1,2}){1,3}\.\s+(?=\p{Lu})|\s\d{1,2}\.?\s+[A-ZÀ-Ú]{4,}\s+(?:[A-ZÀ-Ú]{1,3}\s+)?[A-ZÀ-Ú]{4,}/u.exec(t);
      if (!fim) return;
      t = t.slice(0, fim.index);
    }
    // o codigo do catalogo e o preco no meio da primeira linha
    const cab = t.slice(0, 300).replace(/\s\d{5,7}\s+R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}(?=\s|$)/, ' ').replace(/\s+R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}(?=\s|$)/, ' ');
    t = (cab + t.slice(300)).replace(/\s+/g, ' ').trim();
    if (t.length >= 40) saida[c.n] = t;
  });
  return saida;
}

// A linha da tabela achada pelo fim dela, e nao pelo nome do produto.
//
// O recorte ancora o item pelas palavras do rotulo do PNCP, e quando o orgao
// cadastra um codigo de catalogo que chama o produto de outro nome a linha nunca
// e achada: o item 120 de Goiania/GO e "Processador Alimentos" no PNCP e
// "LIQUIDIFICADOR INDUSTRIAL CAPACIDADE MINIMA 25 LITROS" no edital, o 1 de
// Cubatao/SP e "Refrigerador Domestico" e "Geladeira 3 portas Inox" (18/09/2026).
// Mas a linha fecha com as colunas do proprio item — unidade, quantidade e preco
// unitario: "UNIDADE 8 R$ 2.018,27", "UN 01 R$ 6.090,69", "UN 1/10 R$ 2.499,00".
// A quantidade tem de ser a do PNCP, e alem dela o preco unitario ou o nome do
// produto (a pesquisa do termo nem sempre e a do PNCP: 309,41 contra 307,66 no
// ventilador de Guia Lopes da Laguna/MS). A linha comeca onde terminam as colunas
// da anterior, e tem de abrir com o numero do item — ou traze-lo no meio seguido
// da coluna de beneficio, quando a celula do numero ficou centrada e a virada de
// folha a partiu (item 7 de Uberlandia/MG: "Batedeira Planetaria ... potencia
// [timbre] 7 ME/ EPP minima 800 W ..."). So entra onde o item ficou sem nada.
// Entre a quantidade e o preco pode haver mais uma ou duas colunas de numero —
// a "requisicao minima" do IFFar: "UNIDADE 279 1 R$ 2.366,82" (Santa Maria/RS,
// edital 25/2026, 29/09/2026) —, e ai o "R$" tem de estar la, para nao tomar
// por preco um numero da especificacao.
const CAUDA = /\s(?:(?:UNIDADES?|UNID\.?|UND|UN|PC|P[ÇC]|PCT)\s+((?:\d+\/)?\d{1,6})|((?:\d+\/)?\d{1,6})\s+(?:UNIDADES?|UNID\.?|UND|UN|PC|P[ÇC]|PCT))(?:(?:\s+\d{1,4}){1,2}\s+R\s?\$\s*|\s+(?:R\s?\$\s*)?)(\d{1,3}(?:\.?\d{3})*\s?,\s?\d{2})(?!\d)/gi;
const PRECOS_DEPOIS = /^(?:\s+(?:R\s?\$\s*)?\d{1,3}(?:\.?\d{3})*\s?,\s?\d{2}(?!\d))*/;
// (e o tipo do beneficio do Decreto 8.538: "EXCLUSIVO ME/EPP (BENEFICIO TIPO
// III) 379929 ASPIRADOR...", Santa Maria/RS, edital 25/2026)
const ANTES_DO_NUMERO = /^(?:(?:\d{5,7}|LOTE\s+\d{1,3}|ME\s?\/\s?EPP|EXCLUSIVO|COTA\s+(?:PRINCIPAL|RESERVADA)|AMPLA(?:\s+CONCORR[ÊE]NCIA)?|\(BENEF[ÍI]CIO\s+TIPO\s+[IVX]+\)|\*?AC)\s+)*/i;
const CABECALHO_ANTES = /(?:ITEM|VALOR\s+TOTAL|VALOR\s+UNIT[ÁA]RIO|\(R\$\)|REFER[ÊE]NCIA\)|QUANT\S*|QTDE?\.?|UNID\.?|MEDIDA|M[ÁA]X\.?)\s*$/i;
// (e o despacho que autoriza a compra, "(um) Refrigerador para atender demandas da
// hospedaria ... III - DA JUSTIFICATIVA DA CONTRATAÇÃO Autorizo o início dos
// procedimentos" (IAC, Campinas/SP, dispensa 64), e o sumario do edital, "DESCRIÇÃO
// DOS FORNECIMENTOS..........10 6. CONDIÇÕES DE PARTICIPAÇÃO" (Codevasf, Brasilia/DF,
// edital 85), 27/10/2026)
const JUSTIFICATIVA_NO_LUGAR = /^\(?[^()]{3,60}\s-\s\d{1,4}\s*UN\)\s*:|^.{0,160}?\b(?:Dimensionad[oa] para|Quantidade estipulada para|Quantitativo dimensionado para)\b|^Item\s+\d{1,3}\s*[–-]\s*[^;()]{3,60}\((?:ampla concorr[eê]ncia|exclusiv[oa][^)]{0,30})\)\s*[;.]?\s*(?:e\s+)?(?:\d{1,2}\.){2,}|^.{0,400}?\bDA\s+JUSTIFICATIVA\s+DA\s+(?:CONTRATA|AQUISI)|^.{0,400}?\bAutorizo\s+o\s+in[íi]cio\s+dos\s+procedimentos|\.{12,}\s*\d{1,3}\s+\d{1,2}\.\s/i;
// A LINHA DA TABELA DE PRECOS do estudo tecnico no lugar do descritivo: so o nome,
// a quantidade, o preco unitario e o total, e depois nada ou o capitulo seguinte do
// estudo — "Cadeira de rodas 10 559,33 5.593,30 8. Estimativa do Valor da
// Contratação Valor (R$): 134.938,87 A estimativa total..." (Ubiratã/PR, edital
// 206, item 10, 28/10/2026). A especificacao ficou nas folhas que nao foram lidas.
const LINHA_DE_PRECO = /^[^:;•]{3,80}?\s\d{1,6}\s+(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}\s+(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}(?:\s+\d{1,2}(?:\.\d{1,2})?\.?\s+(?:D[AOE]S?\s+)?(?:Estimativa|Justificativa|Fundamenta|Requisitos|Crit[ée]rios|Obriga[çc]|Pagamento|Vig[êe]ncia|Demonstrativo|Adequa[çc][ãa]o|Levantamento|Descri[çc][ãa]o\s+da\s+solu|Prazo|San[çc][õo]es|Dota[çc][ãa]o)[^]*)?\.?$/i;
// A LINHA DO LOTE do Equiplano, um item por lote: "Lote 098 0001 200.1.42432
// Chaleira elétrica ..., 201,00 UN 60,01 12.062,01 confeccionada ... 110 volts.
// PREÇO MÁXIMO DO LOTE : 12.062,01 Lote : 0099" (Toledo/PR, edital 97/2026). O
// numero do item no lote e o codigo do produto na frente, e o preco maximo do lote
// no fim, ficavam no descritivo (usuario, 28/10/2026: "esse edital tem palavras
// perdidas no meio do descritivo").
const CODIGO_DO_LOTE_NA_FRENTE = /^0\d{3}\s+\d{1,4}\.\d{1,2}\.\d{1,6}\s+/;
const PRECO_DO_LOTE_NO_FIM = /\s*PRE[ÇC]O\s+M[ÁA]XIMO\s+DO\s+LOTE(?:\s*:?\s*[\d.]+,\d{2})?(?:\s+Lote)?\s*$/i;
// E as outras sobras de folha e de pesquisa de preco achadas na mesma revisao
// (28/10/2026, "verifique nos demais editais se algo assim acontece tambem"):
// - o cabecalho da folha da Codevasf no meio da frase, com o CATMAT e a quantidade
//   da linha: "...mínimo 20 horas de 325312 unid. 2 Ministério da Integração e do
//   Desenvolvimento Regional - MIDR Companhia ... Territorial 4 autonomia" (Brasilia/DF,
//   editais 68 e 85);
const CABECALHO_DA_CODEVASF = /(?:\s+\d{5,7})?\s+(?:unid|und)\.?\s+\d{1,5}(?:\s+e-DOC\s+[0-9A-F]{8}(?:\s+[0-9A-F]{8})?)*\s+Minist[ée]rio\s+da\s+Integra[çc][ãa]o\s+e\s+do\s+Desenvolvimento\s+Regional\s*-\s*MIDR\s+Companhia\s+de\s+Desenvolvimento\s+dos\s+Vales\s+do\s+S[ãa]o\s+Francisco\s+e\s+do\s+Parna[íi]ba(?:\s+[ÁA]rea\s+de\s+Revitaliza[çc][ãa]o\s+e\s+Desenvolvimento\s+Territorial)?(?:\s+\d{1,3}(?=\s|$))?/g;
// - o fim que ja e a folha seguinte ou o mapa de precos: "EDITAL - PREGÃO ELETRÔNICO
//   Nº 012/2026 Item Descrição..." (Aracitaba/MG), "autenticidade na deste documento.
//   UNIVERSIDADE DE SÃO PAULO..." (Pirassununga/SP), "ORÇAMENTO R$ 1.327,91 R$
//   168,16 MAPA DE FORMAÇÃO DE PREÇOS" e "Uni 3% 1 Protocolo 01-267788/2026"
//   (Curitiba/PR, dispensa 120), "R$ ___ R$ ___" (Varginha/MG);
// (e o "MARCA: MODELO: Valor da proposta por extenso" do modelo de proposta,
// Areiopolis/SP, edital 30, item 10)
// (e, na lista de 29/10/2026: a coluna "Valor de Referência" vazia no fim, Sertao/RS,
// edital 33; a clausula "Eventual divergência entre este termo de referência e o
// sistema eletrônico...", Candoi/PR, edital 40, item 37; o codigo das colunas
// "ContabilizaSP Compras.gov.br", "...retrátil Contabiliza 3061450 Compras", Sao Jose do
// Rio Preto/SP, edital 193; e a unidade e as quantidades da linha seguidas da clausula
// de entrega, "...REGISTRO ANVISA. UN 01 03 A entrega dos produtos deverá ser feita...",
// Eugenio de Castro/RS, edital 24, item 5)
const SOBRA_NO_FIM = /,?\s+(?:(?:A\s+)?autenticidade\s+(?:na\s+|d[ao]\s+)?deste\s+documento|EDITAL\s*[-–]\s*PREG[ÃA]O\s+ELETR[ÔO]NICO\s+N[º°o.]?\s*\d|OR[ÇC]AMENTO\s+R\$|Uni\s+\d{1,2}%\s+\d|Protocolo\s+\d{2}-\d{4,}|MARCA:\s*MODELO:|(?:R\$\s*_{2,}\s*)+$|Valor\s+de\s+Refer[êe]ncia:?\s*$|(?:Eventual|Havendo)\s+diverg[êe]ncia\s+entre\s+(?:este|o)\s|Contabiliza\s+\d{6,8}\b|(?:OBS\.?\s*[-–:]?\s+)?(?:(?:UN|UND|UNID|UNIDADE)\s+\d{1,4}(?:\s+\d{1,4})?\s+)?A\s+entrega\s+d[oa]s?\s+(?:produtos?|bens|equipamentos?|itens|materiais)\s+dever[áa])/i;
// - e o que o modelo de proposta e o cabecalho da folha deixam no meio: as colunas de
//   preco vazias "R$ R$" (Areiopolis/SP, edital 30, item 10, na virada da folha) e a
//   quantidade "2,0000 Un" com o CEP do cabecalho, "16.015-920" (Aracatuba/SP, edital 84,
//   item 57; a relacao de itens "N - CODIGO NOME QTD,0000 Un Caracteristicas:")
const SOBRA_NO_MEIO = /\s+R\$\s+R\$(?=\s)|\s+\d{1,3}(?:\.\d{3})*,0000\s+Un\b,?(?:\s+\d{2}\.\d{3}-\d{3})?(?=\s)/g;
// - o titulo do grupo seguinte do termo, em caixa alta, com os requisitos gerais dele:
//   "...desde que preservadas a capacidade, estabilidade, funcionalidade e desempenho
//   exigidos. ITENS NÃO AGRUPADOS E ACESSÓRIOS Requisitos gerais, critérios de
//   aceitabilidade e normas técnicas aplicáveis Os requisitos abaixo aplicam-se..."
//   (IFSul, Pelotas/RS, edital 144, item 48, o ultimo do lote 13; 03/11/2026), com o
//   numero do grupo na frente: "GRUPO 13 – BEBEDOUROS Requisitos gerais..."
const REQUISITOS_DO_GRUPO = /\s+(?:GRUPO\s+\d+\s*[–-]\s*)?(?:[A-ZÀ-Ú]+\s+){1,8}Requisitos\s+gerais,\s+crit[ée]rios\s+de\s+aceitabilidade\b[\s\S]*$/;
// - o link da loja da pesquisa de precos, e o item seguinte depois dele: "...a Partir
//   Da Data de Entrega do Produto, https:// bfo4nbb/p/...&seller_id=magazineluiza..."
//   (Mogi das Cruzes/SP, edital 36, item 5);
const LINK_DE_LOJA = /,?\s*https?:\/\/\s?\S/;
const RASTRO_DE_LOJA = /utm_|gclid|gad_source|seller_id|gbraid/;
// - o CATMAT no titulo: "MULTIPROCESSADOR DE ALIMENTOS – CATMAT 452433 (Similar):"
//   (Santa Maria/RS, edital 140).
const CATMAT_NO_TITULO = /\s*[–-]\s*CATMAT\s*:?\s*\d{5,7}(?:\s*\(similar\))?(?=\s*:)/gi;
// - e o codigo de seis digitos da coluna seguinte no fim: "...Garantia mínima de 12
//   meses 325312" (Brasilia/DF, editais 68 e 85), "...a Contar Da Entrega 636278"
//   (Mogi das Cruzes/SP, edital 36).
// (e o de sete, da coluna ContabilizaSP dos termos da Secretaria da Saude de SP:
// "...Apoio Laterais Tronc; Adaptações: 6416144", Sorocaba/SP, edital 138, 29/10/2026)
const CODIGO_NO_FIM = /(?<=[\p{L}.):])\s+\d{6,7}$/u;
// E as achadas na revisao da lista de 29/10/2026 (49 editais novos):
// - o telefone do rodape no meio da frase: "ESTRUTURA EMAÇO (55) 3335-1145 CARBONO"
//   (Eugenio de Castro/RS, edital 24), "assegurada pelo (43)3461.8000 fornecedor"
//   (Faxinal/PR, dispensa 25), "desde ‘’’ : 0800 443-1221 que atendidas" (Santo
//   Antonio do Caiua/PR, PE 22);
const TELEFONE_NO_MEIO = /\s+(?:[‘’'"`]{2,}\s*:\s*)?(?:\(\d{2}\)\s?\d{4,5}[-.\s]?\d{4}|0800[\s-]?\d{3}[\s-]?\d{4})(?=\s)/g;
// - o cabecalho "Anexo I – Termo de Referência" com o numero da folha no meio da
//   celula, e a unidade e a quantidade da linha antes dele: "...confeccionados em PAR
//   20 Anexo I – Termo de Referência 15 polipropileno" (Santana de Parnaiba/SP, edital
//   188); seguido do numero, do codigo e do nome da linha seguinte, ele e o fim do item:
//   "...Altura total 1,00m Anexo I - Termo de Referência 5 14 4262335 Cadeira de rodas
//   Obeso..." (Santana de Parnaiba/SP, edital 131, item 8);
const ANEXO_DO_TERMO_E_LINHA_SEGUINTE = /\s+Anexo\s+I+\s*[-–]\s*Termo\s+de\s+Refer[êe]ncia\s+\d{1,3}\s+\d{1,3}\s+\d{5,7}\s+\p{Lu}[^]*$/u;
const ANEXO_DO_TERMO = /(?:\s+(?:PAR|PARES|UN|UND|UNID|UNIDADE|Unidade)\.?\s+\d{1,5})?\s+Anexo\s+I+\s*[-–]\s*Termo\s+de\s+Refer[êe]ncia(?:\s+\d{1,3})?(?=\s|$)/g;
// - o lixo da fonte do PDF: "apoios para braços DE ib f8EBHHJ@KK f8EBHHJ@KK e pés"
//   (Arroio do Padre/RS, PE 61, item 12);
// - o cabecalho da folha do sistema da Abase no meio da celula: "...MEDIDOR EXTERNO DO
//   NÍVEL DE Usuário/Matricula: MARCIANE ... - Sistema de Compras e Licitações - 3 Doutor
//   Maurício Cardoso - RS SISTEMA DE COMPRAS E LICITAÇÕES EDITAL - (PCE) PREGÃO
//   ELETRÔNICO LEI 14.133/21 ÓLEO DA BOMBA" (Doutor Mauricio Cardoso/RS, editais 43 e 46);
const CABECALHO_DA_ABASE = /\s*Usu[áa]rio\/Matr[íi]cula:[^]{0,300}?SISTEMA\s+DE\s+COMPRAS\s+E\s+LICITA[ÇC][ÕO]ES\s+EDITAL\s*-\s*\([A-Z]{2,4}\)\s*PREG[ÃA]O\s+ELETR[ÔO]NICO\s+LEI\s+14\.133\/21/g;
const LIXO_DA_FONTE = /\s+(?:[A-Z]{2}\s+ib\s+)?(?:[a-z]\d[A-Z]{3,8}@[A-Z]{2}(?=\s|$)\s*)+/g;
// - o CATMAT e o codigo interno da coluna ao lado, no meio da frase e no fim: "Tipo
//   Pneu 627814 4076 Traseiro: C/ 3 Rodas" e "Tipo Grill - 1097" (Sao Jeronimo/RS,
//   edital 77, itens 13 e 20);
const CATMAT_E_CODIGO_NO_MEIO = /\s\d{6}\s+\d{3,5}(?=\s+\p{Lu}\p{Ll}+:)/gu;
const CATMAT_E_CODIGO_NO_FIM = /\s+(?:\d{6}|[-–])\s+\d{3,5}$/;
// - o fim do endereco do site com o numero da folha: "...EM ALUMÍNIO; / 27 FREIOS
//   BILATERAIS" (Colorado/PR, edital 30, item 28);
// (so depois do ponto e virgula: "40 M.C.A. / 4 KGF/CM²" e especificacao, Curitiba/PR)
const BARRA_E_FOLHA = /(?<=;)\s+\/\s+\d{1,3}(?=\s)/g;
// - a linha do quadro de quantidades no fim: "...01 ANO DE GARANTIA. UNI 3 VALOR
//   TOTAL" (Lindoeste/PR, PE 68), "...ajuste. 01 Total" (Goiania/GO, TJGO, edital
//   123771, itens 69 e 71);
const QUADRO_NO_FIM = /\s+(?:(?:UNI|UN|UND|UNID)\.?\s+\d{1,5}\s+VALOR\s+(?:TOTAL|UNIT[ÁA]RIO)|\d{1,3}\s+Total)\s*$/;
// - o cabecalho da tabela no fim, com o titulo da secao antes dele: "...Garantia
//   mínima de 12 meses 4.1.2 - Itens a serem adquiridos para secretaria de saúde com
//   verba da portaria SES 1284/2025. ITEM QUANT UN DESCRIÇÃO Valor unitário de
//   referência (R$) Valor total (R$)" (Vale do Sol/RS, edital 33, item 9);
const CABECALHO_NO_FIM = /\s+(?:\d+(?:\.\d+){1,3}\s*[-–]?\s+[^.]{5,200}\.\s+)?ITEM\s+(?:QUANT|QTDE?|UNID|UN|DESCRI)[^]{0,200}$/;
// - e o fim da tabela no modelo de proposta, que pode vir comprido: "...220V MONOFÁSICO
//   - Total Geral: R$ Valor total por extenso: O proponente declara que dispõe de
//   estoques..." (Guidoval/MG, dispensa 137, item 2).
const FIM_DE_PROPOSTA = /\s*[-–]?\s*Total\s+Geral:\s*R\$|\s+Valor\s+total\s+por\s+extenso:|\s+O\s+proponente\s+declara\s/i;
// O preco unitario e o total do proprio item, no meio ou no fim, com o que a folha
// deixa depois deles (o codigo de autenticidade, o numero da folha ou o do item
// seguinte): "...Garantia mínima de 12 meses 1.354,00 10.832,00 9." e "...escamoteáveis;
// 1.703,93 3.407,86 /dJ0O5 10 - Apoio de pés..." (Vale do Sol/RS, edital 33, itens 8 e 9).
const precoBr = n => { const [i, c] = (+n).toFixed(2).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + c; };
const precoETotalDoItem = it => +it[4] > 0 && +it[2] > 0
  ? new RegExp('\\s+(?:R\\$\\s*)?' + precoBr(it[4]) + '\\s+(?:R\\$\\s*)?' + precoBr(Math.round(+it[4] * +it[2] * 100) / 100) + '(?:\\s+\\/\\w{4,8})?(?:\\s+\\d{1,3}\\.?)?(?=\\s|$)', 'g')
  : null;
// A unidade, a quantidade e a coluna "Anvisa" (S/N) da linha, com o cabecalho da folha
// seguinte quando vem no meio, e o titulo do grupo seguinte no fim: "...Cadeira de rodas
// para obeso: UN 13.080 S Item Descrição técnica mínima Un. Qtd. estimada Vl. unit. ref.
// (R$) Vl. total est. (R$) Anvi sa capacidade mínima..." e "...antes da aquisição. UN
// 1.090 N GRUPO 7 — HIGIENIZAÇÃO E ACESSÓRIOS" (Cravinhos/SP, consorcio, edital 10).
const colunasDaLinhaComAnvisa = it => +it[2] > 0
  ? new RegExp('\\s+UN\\s+' + String(Math.round(+it[2])).replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + '\\s+[SN](?:\\s+Item\\s+Descri[çc][ãa]o[^]{0,160}?\\(R\\$\\)\\s+Anvi\\s?sa|\\s+GRUPO\\s+\\d+\\s+[—–-][^a-z]*$)?(?=\\s|$)', 'g')
  : null;
// O cabecalho da prefeitura no meio da especificacao, que o timbre tirou pela metade:
// "...Freios bilaterais com regulagem; Aro IO DE NOVO CABRAIS NOSSA MAIOR OBRA É O SER
// HUMANO impulsor bilateral..." (Novo Cabrais/RS, edital 42, item 8). E a sequencia em
// maiusculas com o nome do municipio, num descritivo escrito em minusculas.
const cabecalhoComOMunicipio = nome => nome
  ? new RegExp('\\s(?:[A-ZÀ-Ú]{1,}\\s+){0,4}' + municipioEmMaiusculas(nome) + '(?:\\s+[A-ZÀ-Ú]{1,}(?=\\s))*', 'g')
  : null;
// A LIGADURA "ti"/"fi" que a leitura do PDF perdeu, com o caractere de substituicao no
// lugar: "LAVADORA ALTA PRESSÃO - �po: Monofásico", "con�das no Termo de Referência"
// (Brasilia/DF, edital 17, itens 1, 2 e 6, 30/10/2026 — e o artefato recusa a pagina com
// esse caractere). Volta a ligadura que forma uma palavra escrita inteira em algum edital
// ("contidas", "físicas" — a mais frequente no vocabulario dos editais, o mesmo da
// palavra partida); sem nenhuma, "ti", a mais comum. Maiuscula no comeco da frase.
const consertaLigadura = t => !t.includes('�') ? t : t.replace(/[A-Za-zÀ-ÿ]*�[A-Za-zÀ-ÿ�]*/g, (w, k, s) => {
  const freq = x => vocabulario.get(x.toLowerCase()) || 0;
  const opcoes = LIGADURAS.map(l => w.replace(/�/g, l)).filter(x => freq(x) > 0).sort((a, b) => freq(b) - freq(a));
  let c = opcoes[0] || w.replace(/�/g, 'ti');
  const letras = w.replace(/�/g, '');
  if (letras && letras === letras.toUpperCase()) c = c.toUpperCase();
  else if (w[0] === '�' && (k === 0 || /[-–.:;]\s*$/.test(s.slice(Math.max(0, k - 3), k)))) c = c[0].toUpperCase() + c.slice(1);
  return c;
}).replace(/�/g, '');
// A JUSTIFICATIVA DA QUANTIDADE no lugar da especificacao: o termo repete o nome do
// item numa tabela que da a quantidade e o porque dela, "Ar-condicionado split 24.000
// BTU/h 2 Previsão de dois equipamentos para ambientes de maior área..." e "Máquina de
// lavar roupas 1 Um equipamento para atendimento..." (Sapucaia do Sul/RS, edital 63,
// 29/10/2026). A linha achada pelo numero e pelo preco fica no lugar.
const JUSTIFICA_QUANTIDADE = /^.{3,150}?\s\d{1,4}\s+(?:Previs[ãa]o\s+de\s|(?:Um|Uma|Dois|Duas|Tr[êe]s|Quatro|Cinco|Seis|Sete|Oito|Nove|Dez|Onze|Doze)\s+(?:equipamentos?|unidades?|aparelhos?|conjuntos?)\b)/;
// A pagina do PNCP impressa e juntada como arquivo do termo: "COIFA Exibir: 1-5 de 7
// itens 1 Voltar Criado pela Lei nº 14.133/21, o Portal Nacional de Contratações
// Públicas..." (Balsa Nova/PR, dispensa 22, item 5, 29/10/2026). Nao e especificacao.
const PAGINA_DO_PNCP = /Exibir:\s*\d+\s*-\s*\d+\s+de\s+\d+\s+itens|Criado\s+pela\s+Lei\s+n[º°o]?\s*14\.133\/21,\s+o\s+Portal\s+Nacional/i;
const LIXO_DE_LINHA = /As\s+quantidades\s+foram\s+definidas|JUSTIFICATIVA\s+D[AO]\s|FUNDAMENTA[ÇC][ÃA]O\s+E\s+DESCRI|Lan[çc]ado\s+por:|Metodologia\s+Menor\s+Valor|Menor\s+Valor\s+Valor\s+Estimado/i;
function linhaPelaCauda(plano, caudas, it, timbres) {
  const n = +it[0], q = Math.round(+it[2] || 0);
  if (!n || !q) return null;
  const numeroNaFrente = new RegExp('^0*' + n + '\\s+');
  const numeroNoMeio = new RegExp('\\s0*' + n + '\\s+(?:ME\\s?\\/\\s?EPP|EXCLUSIVO|COTA\\s+\\S+|AMPLA\\S*)\\s');
  let melhor = null;
  caudas.forEach((c, j) => {
    if (+String(c[1] || c[2]).split('/').pop() !== q) return;
    const precoBate = Math.abs(+c[3].replace(/[\s.]/g, '').replace(',', '.') - (+it[4] || 0)) < 0.011;
    const ant = caudas[j - 1];
    let ini, depoisDaAnterior = false;
    if (ant && c.index - (ant.index + ant[0].length) < 4000) {
      ini = ant.index + ant[0].length;
      ini += plano.slice(ini).match(PRECOS_DEPOIS)[0].length;
      depoisDaAnterior = true;
    } else {
      // primeira linha da tabela: o numero do item logo depois do cabecalho
      // dela ("VALOR TOTAL 1 Geladeira", "(REFERENCIA) 01 Ar-condicionado"). O
      // numero mais perto sozinho nao serve: no televisor de Uberlandia/MG era o
      // "01 RF" de dentro da especificacao.
      const antes = plano.slice(Math.max(0, c.index - 1500), c.index);
      // (ou o numero seguido da coluna de beneficio, que so abre linha de
      // tabela: o cabecalho do IFFar termina na lista de campi, "... SLG SM STG
      // IFRS Ibiruba 1 AMPLA CONCORRENCIA 458192 APARELHO...", Santa Maria/RS)
      const k = [...antes.matchAll(new RegExp('(?:^|\\s)0*' + n + '\\s', 'g'))]
        .filter(x => CABECALHO_ANTES.test(antes.slice(Math.max(0, x.index - 40), x.index))
          || /^(?:AMPLA\s+CONCORR|EXCLUSIV|COTA\s+(?:RESERVADA|PRINCIPAL))/i.test(antes.slice(x.index + x[0].length, x.index + x[0].length + 30))).pop();
      if (!k) return;
      ini = c.index - antes.length + k.index;
    }
    let linha = tiraTimbre(plano.slice(ini, c.index), timbres).trim();
    // As colunas de numero que a linha anterior deixa depois dos precos — a
    // quantidade de cada campus, "10 42 10 21 25 33 ... 5" (IFFar, Santa
    // Maria/RS, edital 25/2026) — ficam na frente do numero deste item. Saem
    // ate o numero dele, seguido de beneficio, codigo ou do nome do produto.
    const colunas = new RegExp('^(?:\\d{1,5}\\s+)+?(?=0*' + n + '\\s+(?:\\d{5,9}\\s|\\p{Lu}))', 'u').exec(linha);
    if (colunas && depoisDaAnterior) linha = linha.slice(colunas[0].length);
    linha = linha.replace(ANTES_DO_NUMERO, '');
    if (numeroNaFrente.test(linha)) linha = linha.replace(numeroNaFrente, '');
    else if (depoisDaAnterior && /^\p{Lu}/u.test(linha) && numeroNoMeio.test(linha)) {
      // Entre as duas metades fica o timbre da folha, que o tiraTimbre nem
      // sempre conhece: e o fim da primeira metade que se repete no edital.
      const m = numeroNoMeio.exec(linha);
      const metade = linha.slice(0, m.index);
      let corte = -1;
      for (let i = 0; i < metade.length - 30; i++) {
        if (metade[i] !== ' ') continue;
        const timbre = metade.slice(i + 1);
        if (plano.indexOf(timbre) !== plano.lastIndexOf(timbre)) { corte = i; break; }
      }
      if (corte < 0) {
        // sem timbre no meio, as metades se emendam direto
        if (metade.length > 400) return;
        corte = metade.length;
      }
      linha = metade.slice(0, corte) + ' ' + linha.slice(m.index + m[0].length);
    }
    else return;
    linha = linha.replace(ANTES_DO_NUMERO, '').replace(/\s+\d{5,7}$/, '').replace(/\s{2,}/g, ' ').trim();
    if (linha.length < 30 || comecaNoMeio(linha) || AINDA_SUJO.test(linha) || LIXO_DE_LINHA.test(linha)) return;
    if (/(?<!\p{L})(?:com|em|de|da|do|das|dos|para|por|e|ou|no|na|nos|nas|ao|a|o)$/iu.test(linha)) return;
    // o titulo que so repete o rotulo nao acrescenta nada (Birigui/SP, item 12)
    if (normIgual(it[1]).replace(/[^a-z0-9]+/g, ' ').includes(normIgual(linha).replace(/[^a-z0-9]+/g, ' ').trim())) return;
    if (!precoBate && !falaDoMesmoProduto(it[1], linha)) return;
    if (!melhor || (precoBate && !melhor.precoBate)) melhor = { linha, precoBate };
  });
  return melhor && melhor.linha;
}

// A LINHA ENTRE O NUMERO E O PRECO (29/09/2026). O usuario, com o resumo de
// Santa Maria/RS (IFFar, edital 25/2026) na mao: "preciso da descricao completa,
// nada mais e nada menos". Ali 26 dos 44 itens saiam com o rotulo do catalogo, e
// em outros editais havia descritivo cortado ao meio. Cada orgao monta a tabela
// de um jeito, e as vias acima conhecem so alguns:
//   "43 904767 APARELHO DE AR... UNIDADE 42 2.340,9800 98.321,16" (Carmo do Rio Verde/GO)
//   "2 20 Unid. AR CONDICIONADO... (Item para Ampla Concorrência) R$ 3.317,15 R$ 66.343,00" (Iguaraçu/PR)
//   "1 1,00 141100015 Unidade Geladeira/Refrigerador... 2.643,8700 2.643,8700" (Juiz de Fora/MG)
//   "18 Geladeira: Descrição mínima:... 03 UNIDADE R$: 2.823,79 R$: 8.471,37" (Bela Vista do Paraíso/PR)
// O que todas tem em comum sao os dois dados que o PNCP garante: o NUMERO do
// item abre a linha e o PRECO unitario a fecha. O que fica entre eles, sem as
// colunas, e a descricao. E a celula que a tabela partiu nas colunas de preco —
// "...galao com succao automatica, Unidade 1 32.470,00 32.470,00 acompanhando
// todos os componentes..." (Avare/SP) — continua depois dos precos, ate a linha
// do item seguinte.
const UNID_COL = '(?:UNIDADES?|UNID|UND|UN|P[ÇC]S?|PCT|CX|KIT|CJ|CONJ|PAR|JG)';
const COLUNAS_NA_FRENTE = q => new RegExp('^(?:(?:0*' + q + '(?:,0+)?|\\d{5,12}|' + UNID_COL
  + '\\.?|AMPLA(?:\\s+CONCORR[ÊE]NCIA)?|EXCLUSIVO|ME\\s?\\/\\s?EPP|COTA\\s+(?:PRINCIPAL|RESERVADA)|\\(BENEF[ÍI]CIO\\s+TIPO\\s+[IVX]+\\)|LOTE\\s+\\d{1,3}'
  // a unidade do catalogo da Vicosa/MG: "306105 Unidade (UN) com 1 Unidade 20 MAQUINA..."
  + '|\\((?:UN|UND|UNID)\\)\\s+com\\s+\\d+|[-–:])\\s+)+', 'i');
// (e a coluna da fonte do preco, com a quantidade na frente: "...exigidas. 8
// FarmaCIS – Resolução SES/MG nº 8.368/2022", Januaria/MG)
const COLUNAS_NO_FIM = q => new RegExp('(?:\\s+0*' + q + '\\s+(?:FarmaCIS|Painel\\s+de\\s+Pre[çc]os|Banco\\s+de\\s+Pre[çc]os|BPS|Cota[çc][ãa]o|M[ée]dia|Mediana)\\b.{0,120})?'
  // (ou a quantidade sozinha, colada no preco: "...equivalente 20 2.652,2500", Maquine/RS)
  + '(?:\\s+(?:0*' + q + '(?:,0+)?\\s+' + UNID_COL + '\\.?|' + UNID_COL + '\\.?(?:\\s+0*' + q + '(?:,0+)?)?)(?:\\s+\\d{1,4}){0,2}|\\s+0*' + q + '(?:,0+)?)?'
  + '(?:\\s*\\((?:Item\\s+para\\s+)?(?:Ampla\\s+Concorr[êe]ncia|Cota\\s+(?:Reservada|Principal)[^)]{0,30}|Exclusiv[^)]{0,40})\\))?\\s*(?:R\\s?\\$\\s*:?)?\\s*$', 'i');
// (a quantidade pode vir com o codigo antes da unidade: "1 1,00 141100015
// Unidade Geladeira...", Juiz de Fora/MG)
const ABRE_FORTE = q => new RegExp('^(?:0*' + q + '(?:,0+)?\\s+(?:\\d{5,12}\\s+)?' + UNID_COL + '\\b|' + UNID_COL + '\\.?\\s+0*' + q + '\\b|\\d{5,12}\\s|AMPLA\\s|EXCLUSIV|COTA\\s)', 'i');
const ABRE_QUALQUER = /^(?:\d+(?:,\d+)?\s+(?:UNIDADES?|UNID|UND|UN|Unid|Und|Unidade)\b|(?:UNIDADES?|UNID|UND|UN|Unid|Und|Unidade)\.?\s+\d|\d{5,12}\s|AMPLA\s|EXCLUSIV|COTA\s|\p{Lu})/u;
// (os dois valores podem ter quatro casas: "UNIDADE 332,8200 3,0000 998,4600",
// Minacu/GO — e sem isto o item 48 levava o 49 inteiro, que tem o mesmo preco)
const PRECO_DE_OUTRA = /R\s?\$\s*:?\s*\d|(?:^|\s)\d{1,3}(?:\.\d{3})*,\d{2}(?:\d{2})?\s+(?:R\s?\$\s*:?\s*)?\d{1,3}(?:\.\d{3})*,\d{2}(?:\d{2})?(?!\d)/;
const TIMBRE_NO_MEIO = /\bCEP\b|CNPJ|\(\d{2}\)\s*\d{4}|www\.|@|E-?mail|\bFones?\b|Telefone|P[áa]gina\s+\d/i;
// Quando o numero exato nao acha a linha, o vizinho (±1) vale — com as ancoras
// fortes so: codigo de catalogo abrindo e a quantidade do PNCP colada no preco.
// A tabela do edital de Pinhal de Sao Bento/PR nao traz o item 52 do PNCP (a
// fragmentadora), e a lavadora, 53 no PNCP, e a linha "52 13975 Lavadora de
// roupas automática, com capacidade mínima de 16 kg ... 3,00 UNIDADE 3.182,03" —
// e o catalogo dizia "capacidade: 17 a 18" (29/09/2026).
// Os numeros-chave de um texto de aparelho, por tipo: BTU, litros por dia (do
// desumidificador), litros, bocas, portas, cubas e kg. Dois textos CONFLITAM
// quando ha um tipo nos dois e nenhum valor de um bate com o do outro (6% de
// folga) — "50 L/DIA" e "8 LITROS POR DIA" sao aparelhos diferentes.
function numerosChave(t) {
  t = normIgual(String(t || '')).slice(0, 900);
  const n = s => +String(s).replace(/\.(?=\d{3}\b)/g, '').replace(',', '.');
  const out = {};
  const add = (k, v) => { if (v > 0) (out[k] = out[k] || new Set()).add(v); };
  for (const m of t.matchAll(/(\d{1,3}(?:\.\d{3})+|\d{4,6})\s*(?:btu|b\.t\.u)/g)) add('btu', n(m[1]));
  for (const m of t.matchAll(/(\d{1,3}(?:[.,]\d+)?)\s*(?:litros|lts?|l)\s*(?:\/|por)\s*(?:dia|d\b)/g)) add('ldia', n(m[1]));
  for (const m of t.matchAll(/(\d{1,4}(?:[.,]\d+)?)\s*(?:litros|lts?\b|l\b)(?!\s*(?:\/|por)\s*(?:h|hora|min|dia|d\b))/g)) add('l', n(m[1]));
  for (const m of t.matchAll(/(\d{1,2})\s*(?:\(\w+\)\s*)?(?:bocas|queimadores)/g)) add('bocas', +m[1]);
  for (const m of t.matchAll(/(\d{1,2})\s*(?:\(\w+\)\s*)?portas/g)) add('portas', +m[1]);
  for (const m of t.matchAll(/(\d{1,2})\s*cubas/g)) add('cubas', +m[1]);
  for (const m of t.matchAll(/(\d{1,3})\s*kg\b/g)) add('kg', +m[1]);
  return out;
}
function numerosConflitam(a, b) {
  const x = numerosChave(a), y = numerosChave(b);
  return ['btu', 'ldia', 'bocas', 'portas', 'cubas'].some(k => x[k] && y[k]
    && ![...x[k]].some(v => [...y[k]].some(w => Math.abs(v - w) <= Math.max(0.5, v * 0.06))));
}

function linhaEntreNumeroEPreco(plano, it, timbres) {
  const t = linhaPeloNumero(plano, it, timbres, +it[0], false);
  if (t || !(+it[0] > 1)) return t;
  return linhaPeloNumero(plano, it, timbres, +it[0] - 1, true) || linhaPeloNumero(plano, it, timbres, +it[0] + 1, true);
}
function linhaPeloNumero(plano, it, timbres, n, vizinho) {
  const q = Math.round(+it[2] || 0), preco = +it[4] || 0;
  if (!n || !q || !(preco > 0)) return null;
  const qtdNoFim = new RegExp('(?:0*' + q + '(?:,0+)?\\s+' + UNID_COL + '\\.?|' + UNID_COL + '\\.?\\s+0*' + q + '(?:,0+)?)(?:\\s+\\d{1,4}){0,2}\\s*(?:R\\s?\\$\\s*:?)?\\s*$', 'i');
  // (o preco com quatro casas vale pelo arredondamento: "2.297,8750" do edital
  // e o R$ 2.297,88 do PNCP, Carmo do Rio Verde/GO, item 46)
  const [int] = preco.toFixed(2).split('.');
  const rePreco = new RegExp('(?<![\\d.,])' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',(\\d{2}(?:\\d{2})?)(?![\\d,])', 'g');
  const forte = ABRE_FORTE(q), naFrente = COLUNAS_NA_FRENTE(q), noFim = COLUNAS_NO_FIM(q);
  let melhor = null;
  for (const mp of plano.matchAll(rePreco)) {
    if (Math.abs(+(int + '.' + mp[1]) - preco) > 0.0051) continue;
    // o valor logo depois de outro valor e o TOTAL, que com quantidade 1 e igual
    // ao unitario: "...30 litros UNID. 1 426,71 426,71" (Almenara/MG)
    // — mas o "outro valor" pode ser a QUANTIDADE com casas decimais, depois da
    // unidade: "...sera instalado. UNID 3,00 R$ 18.318,72 R$ 54.956,16" (CEFET-MG,
    // Belo Horizonte/MG, edital 314, item 35, 08/10/2026). Sem esta excecao o
    // unitario passava por total, o ar-condicionado com "FORNECIMENTO E
    // INSTALACAO" ficava com o texto do catalogo e a instalacao nao era vista.
    const antesDoPreco = plano.slice(Math.max(0, mp.index - 30), mp.index);
    if (/\d,\d{2}(?:\d{2})?\s*(?:R\s?\$\s*:?)?\s*$/.test(antesDoPreco)
        && !new RegExp(UNID_COL + '\\.?\\s+0*' + q + ',0+\\s*(?:R\\s?\\$\\s*:?)?\\s*$', 'i').test(antesDoPreco)) continue;
    const janela = plano.slice(Math.max(0, mp.index - 8000), mp.index);
    // os comecos possiveis, do mais perto para o mais longe; o mais perto pode
    // ser numero de dentro da descricao ("2 PORTAS"), entao os seguintes tambem
    // valem — ate atravessar o preco da linha de cima
    const cands = [...janela.matchAll(new RegExp('(?:^|\\s)0*' + n + '[.)]?\\s+', 'g'))].reverse();
    let fraco = null;
    for (const c of cands) {
      const resto = janela.slice(c.index + c[0].length);
      if (PRECO_DE_OUTRA.test(resto.replace(/\s*R\s?\$\s*:?\s*$/, ''))) break;
      // nem o proprio preco no meio: dois itens iguais com o mesmo valor, e o
      // texto ia do 3 ao 4 de Vicosa/MG (edital 217, "...Garantia de 12 meses
      // 1.922,96 MÁQUINA LAVAR ROUPA...")
      if (new RegExp(rePreco.source).test(resto)) break;
      const ehForte = forte.test(resto);
      if (vizinho && !(/^\d{5,12}\s/.test(resto) && qtdNoFim.test(resto))) continue;
      // (a descricao em minuscula tambem abre a linha quando o numero vem logo depois do preco da
      // linha de cima e a linha fecha com a unidade e a quantidade: "...un 22 R$ 19,00 15 fogão
      // Industrial, 4 bocas 30x30, sem forno, ... para baixa pressão un 3 R$ 838,00" — Araricá/RS,
      // edital 136, itens 15 a 20, 35, 51, 53, 62, 64, 68; usuario, 25/11/2026: "descritivos
      // errados". Sem o preco antes, o "2 portas" de dentro da descricao nao abre linha.)
      const abreMinuscula = /^\p{Ll}/u.test(resto) && /\d,\d{2}\s*$/.test(janela.slice(Math.max(0, c.index - 20), c.index + 1)) && qtdNoFim.test(resto);
      if (!ehForte && (fraco || !(/^\p{Lu}/u.test(resto) || abreMinuscula))) continue;
      // (a limpaCelula tira o cabecalho da AGU inteiro e so depois o timbre; o
      // timbre antes levava pedacos do cabecalho e deixava o resto no meio)
      const cru = resto.replace(naFrente, '').replace(noFim, '').trim();
      let t = limpaCelula(cru, timbres).replace(naFrente, '').replace(/\s{2,}/g, ' ').trim();
      // pendurada no texto cru: a limpeza tira os dois-pontos do "LARGURA:"
      const pendurada = /[:,]$|\s(?:de|da|do|com|e|em|para|a)$/i.test(cru);
      // a celula partida pelas colunas: o resto dela vem depois dos precos, ate
      // o numero do item seguinte abrindo a linha dele
      const depois = plano.slice(mp.index + mp[0].length, mp.index + mp[0].length + 8000)
        .replace(/^(?:\s+(?:R\s?\$\s*:?\s*)?\d{1,3}(?:\.?\d{3})*,\d{2,4})*/, '');
      // (o item seguinte sem codigo de catalogo traz um traco no lugar: "...PROCEL, faixa de
      // classificação “A” ... 01 ano. 6 - EXCLUSIVA ME/EPP - Ar-Condicionado Portátil", Canoas/RS)
      const prox = [...depois.matchAll(new RegExp('(?:^|\\s)0*' + (n + 1) + '[.)]?\\s+(?:[-–]\\s+(?=EXCLUSIV|AMPLA\\s|COTA\\s))?', 'g'))]
        .find(m => ABRE_QUALQUER.test(depois.slice(m.index + m[0].length)));
      if (prox) {
        // (limpa como celula: sai o cabecalho da AGU e o "3 de 21" da folha, e o
        // que sobra so de numero sao as colunas — as quantidades por campus do
        // IFFar. A continuacao abre com minuscula, ou com qualquer coisa quando a
        // primeira parte ficou pendurada: "...ALTURA: 177,3 CM, LARGURA:" e,
        // depois dos precos e do cabecalho, "60,4 CM, PROFUNDIDADE: 71,2 CM.
        // GARANTÍA DE 12 MESES." — Curitiba/PR, item 6)
        // As duas ordens de limpeza: o cabecalho da AGU (Curitiba) so sai inteiro
        // com a limpeza de celula primeiro, e o timbre da prefeitura com CEP,
        // fone e "Pagina 21 de 41" (Agudos do Sul/PR) so com o timbre primeiro.
        const bruto = depois.slice(0, prox.index);
        const serve = c => c.length >= 12 && !/^[\d\s.,;:\/%-]*$/.test(c) && (/^[a-zà-ÿ(,;-]/.test(c) || (pendurada && /^[\dA-ZÀ-Ú]/.test(c)))
          && !TIMBRE_NO_MEIO.test(c) && !PRECO_DE_OUTRA.test(c);
        let cont = [tiraTimbre(limpaCelula(bruto, timbres), timbres), limpaCelula(tiraTimbre(bruto, timbres), timbres)]
          .map(c => c.replace(/\s{2,}/g, ' ').trim()).find(serve);
        // E a celula que continua na FOLHA SEGUINTE, depois das colunas de preco
        // e do rodape, em maiuscula: "...RELACAO DE OFICINAS DE ASSISTENCIA
        // TECNICAS UN 60 1.532,2100 91.932,60 DESEMPATE <rodape> pg. 12
        // AUTORIZADAS EM CADA ESTADO.O PRODUTO DEVE ATENDER AS NORMAS..." (Porto
        // Alegre/RS, edital 333, item 24, o fogao que atravessa tres folhas,
        // 08/10/2026). Vale quando a frase ficou aberta (sem ponto no fim) e o
        // que vem depois das colunas e o rodape da folha, achado pelo proprio
        // edital (rodapeDaPagina).
        const cauda = rodapeDaPagina(plano);
        if (!cont && cauda && !/[.;:!?)]\s*$/.test(cru)) {
          const r = bruto.replace(/^\s*(?:EXCLUSIV[OA]|DESEMPATE|AMPLA(?:\s+CONCORR[ÊE]NCIA)?|COTA\s+(?:PRINCIPAL|RESERVADA))\b\s*/i, '').trimStart();
          if (r.startsWith(cauda.trim())) {
            const resto = limpaCelula(r.slice(cauda.trim().length)
              .replace(/^\s*(?:pg\.|p[áa]g\.?|P[áa]gina)\s*\d{1,3}(?:\s*(?:de|\/)\s*\d{1,3})?/i, ''), timbres)
              .replace(/\s{2,}/g, ' ').trim();
            if (resto.length >= 12 && /^\p{Lu}/u.test(resto) && !PRECO_DE_OUTRA.test(resto) && !TIMBRE_NO_MEIO.test(resto)) cont = resto;
          }
        }
        if (cont) {
          const rotulo = /:$/.test(cru) && !/:$/.test(t) ? ':' : '';
          t = t + rotulo + ' ' + cont;
        }
      }
      // A CELULA PARTIDA PELA VIRADA DE FOLHA, com o numero do item so na
      // segunda metade, logo depois do rodape: "...56.385,00 EXCLUSIVO FOGAO
      // INDUSTRIAL ... DOTADOS DE ESPALHADORES DE CHAMAS. OS Edital de Pregao
      // Eletronico 333/2026 (41688046) SEI 26.0.000056802-2 / pg. 11 24 2009516
      // QUEIMADORES CONJUGADOS ... UN 60 1.532,2100" (Porto Alegre/RS, edital 333,
      // item 24, 08/10/2026 — o item saia sem descritivo e o veto o tirava). A
      // primeira metade vai do preco da linha de cima ate o rodape, e so entra
      // quando abre com o produto e fala do mesmo produto do rotulo.
      if (ehForte && termoDaCategoria(normIgual(t).slice(0, 120)) === -1) {
        const antes = janela.slice(Math.max(0, c.index - 4000), c.index);
        const rodape = /(?:P[áa]gina|p[áa]g\.?|pg\.)\s*\d{1,3}(?:\s*(?:de|\/)\s*\d{1,3})?\s*$/i.exec(antes);
        const precoDeCima = [...antes.matchAll(/\d,\d{2}(?:\d{2})?\s+(?:R\s?\$\s*:?\s*)?\d{1,3}(?:\.\d{3})*,\d{2}(?:\d{2})?(?![\d,])/g)].pop();
        if (rodape && precoDeCima) {
          // O rodape INTEIRO sai, e nao so o "pg. 11": o resto dele ("Edital de
          // Pregao Eletronico 333/2026 (41688046) SEI 26.0.000056802-2 /")
          // ficava no meio, e a limpeza do fim, que corta no rodape do SEI,
          // levava a segunda metade junto (08/10/2026, o usuario viu o fogao
          // parar em "...ESPALHADORES DE CHAMAS. OS").
          let trecho = antes.slice(precoDeCima.index + precoDeCima[0].length, rodape.index);
          const cauda = rodapeDaPagina(plano);
          if (cauda && trecho.endsWith(cauda)) trecho = trecho.slice(0, -cauda.length);
          else trecho = trecho.replace(/\s*(?:Termo\s+de\s+Refer[êe]ncia|Edital)[^()]{0,60}?\s\(?\d{6,10}\)?\s+SEI\s+[\d.\/-]+\s*\/?\s*$/i, '');
          // (so o timbre sai do meio: a limpeza de celula e para o FIM da linha,
          // e aqui o fim e o meio de uma frase — ela comia o "OS" de "...DE
          // CHAMAS. OS QUEIMADORES CONJUGADOS DEVEM POSSUIR")
          const metade = tiraTimbre(trecho
            .replace(/^\s*(?:EXCLUSIVO|AMPLA(?:\s+CONCORR[ÊE]NCIA)?|COTA\s+(?:PRINCIPAL|RESERVADA)|ME\s?\/\s?EPP)\b/i, ''), timbres)
            .replace(/\s{2,}/g, ' ').trim();
          if (metade.length >= 30 && metade.length < 3000 && termoDaCategoria(normIgual(metade).slice(0, 60)) !== -1
              && falaDoMesmoProduto(it[1], metade)) t = metade + ' ' + t;
        }
      }
      // a mesma frase duas vezes seguidas, como a celula do edital traz: "Garantia
      // mínima de 06 meses. Garantia mínima de 06 meses." (Balneario Camboriu/SC)
      t = t.replace(/(?<=^|[.;]\s)([^.;]{10,120}[.;])(?:\s+\1)+/g, '$1');
      // (a linha que abre em minuscula logo depois do preco de cima comeca no comeco, e nao no
      // meio: "fogão Industrial, 4 bocas..." vira "Fogão Industrial, 4 bocas...")
      if (abreMinuscula) t = t.charAt(0).toUpperCase() + t.slice(1);
      if (t.length < 30 || (comecaNoMeio(t) && !abreMinuscula) || AINDA_SUJO.test(t) || LIXO_DE_LINHA.test(t)) continue;
      const topo = normIgual(t).slice(0, 120);
      if (termoDaCategoria(topo) === -1 && !falaDoMesmoProduto(it[1], t)) continue;
      // o comeco forte encerra a busca; o fraco fica guardado, caso nao haja forte
      if (!ehForte) { fraco = t; continue; }
      if (!melhor || 1e6 + t.length > melhor.nota) melhor = { t, nota: 1e6 + t.length };
      fraco = null;
      break;
    }
    if (fraco && (!melhor || fraco.length > melhor.nota)) melhor = { t: fraco, nota: fraco.length };
  }
  return melhor && melhor.t;
}

// E a tabela SEM preco na linha, que fecha com a unidade e a quantidade antes do
// numero do item seguinte: "8 VENTILADOR DE COLUNA 60 CM: ... Especificações
// Técnicas: - Ventilador de Coluna 60 cm (mín.); ... Garantia de 12 meses Unid 01
// 9 CADEIRA TIPO PRESIDENTE..." (Mercedes/PR, 29/09/2026). O recorte parava no
// "Especificações Técnicas". A linha vai do "Unid NN" da anterior, seguido do
// numero deste item, ate o "Unid" com a quantidade do PNCP e o numero do proximo.
function linhaEntreNumeroEUnidade(plano, it, timbres) {
  const n = +it[0], q = Math.round(+it[2] || 0);
  if (!n || !q) return null;
  const fim = new RegExp('\\s(?:' + UNID_COL + '\\.?\\s+0*' + q + '(?:,0+)?|0*' + q + '(?:,0+)?\\s+' + UNID_COL + '\\.?)\\s+0*' + (n + 1) + '\\s+(?=\\S)', 'gi');
  const abre = new RegExp('(?:\\s' + UNID_COL + '\\.?\\s+\\d{1,5}(?:,\\d+)?|\\s\\d{1,5}(?:,\\d+)?\\s+' + UNID_COL + '\\.?)\\s+0*' + n + '\\s+(?=\\S)', 'gi');
  const naFrente = COLUNAS_NA_FRENTE(q);
  let melhor = null;
  for (const mf of plano.matchAll(fim)) {
    if (!/^\p{Lu}|^\d{5,12}\s/u.test(plano.slice(mf.index + mf[0].length))) continue;   // o proximo abre com nome ou codigo
    const janela = plano.slice(Math.max(0, mf.index - 6000), mf.index);
    const ma = [...janela.matchAll(abre)].pop();
    if (!ma) continue;
    const resto = janela.slice(ma.index + ma[0].length);
    // nao pode haver outra linha no meio (unidade, quantidade e outro numero)
    if (new RegExp('\\s' + UNID_COL + '\\.?\\s+\\d{1,5}\\s+\\d{1,4}\\s+\\p{Lu}', 'iu').test(resto) || PRECO_DE_OUTRA.test(resto)) continue;
    let t = limpaCelula(tiraTimbre(resto, timbres).replace(naFrente, ''), timbres).replace(/\s{2,}/g, ' ').trim();
    if (t.length < 30 || comecaNoMeio(t) || AINDA_SUJO.test(t) || LIXO_DE_LINHA.test(t)) continue;
    if (termoDaCategoria(normIgual(t).slice(0, 120)) === -1 && !falaDoMesmoProduto(it[1], t)) continue;
    if (!melhor || t.length > melhor.length) melhor = t;
  }
  return melhor;
}

// E a lista que ABRE cada linha com numero, quantidade e unidade, sem preco
// nenhum: "10 1 UN FOGÃO INDUSTRIAL 06 BOCAS - com queimadores duplos ... -
// Fogão industrial central de 6 bocas com forno ... Entregar Montado. 11 1 UN
// FORNO ELÉTRICO..." (Assis/SP, 29/09/2026). O descritivo parava no titulo, e
// a descricao — com o "Entregar Montado" — ficava de fora. A linha vai do
// "10 1 UN" ate o "11 N UN" do seguinte.
function linhaPelaAbertura(plano, it, timbres) {
  const n = +it[0], q = Math.round(+it[2] || 0);
  if (!n || !q) return null;
  const abre = new RegExp('(?:^|\\s)0*' + n + '\\s+0*' + q + '(?:,0+)?\\s+' + UNID_COL + '\\.?\\s+(?=\\p{Lu})', 'giu');
  const prox = new RegExp('\\s0*' + (n + 1) + '\\s+\\d{1,5}(?:,\\d+)?\\s+' + UNID_COL + '\\.?\\s+(?=\\p{Lu})', 'iu');
  let melhor = null;
  for (const ma of plano.matchAll(abre)) {
    const resto = plano.slice(ma.index + ma[0].length, ma.index + ma[0].length + 6000);
    const mp = prox.exec(resto);
    if (!mp) continue;
    const linha = resto.slice(0, mp.index);
    // nem outra linha no meio, aberta do mesmo jeito
    if (PRECO_DE_OUTRA.test(linha) || new RegExp('\\s\\d{1,4}\\s+\\d{1,5}(?:,\\d+)?\\s+' + UNID_COL + '\\.?\\s+\\p{Lu}', 'u').test(linha)) continue;
    const t = limpaCelula(linha, timbres).replace(/\s{2,}/g, ' ').trim();
    if (t.length < 30 || comecaNoMeio(t) || AINDA_SUJO.test(t) || LIXO_DE_LINHA.test(t)) continue;
    if (termoDaCategoria(normIgual(t).slice(0, 120)) === -1 && !falaDoMesmoProduto(it[1], t)) continue;
    if (!melhor || t.length > melhor.length) melhor = t;
  }
  return melhor;
}

// E a tabela que poe a DESCRICAO DEPOIS DO PRECO: "14 130802 5,00 UN 246,50
// 1.232,50 LIQUIDIFICADOR - CARACTERISTICA: COM 12 VELOCIDADES... 15 115786
// 5,00 UN 549,21 2.746,05 LIQUIDIFICADOR INDUSTRIAL..." (Porto Belo/SC,
// 05/10/2026) — numero, codigo, quantidade, unidade, preco unitario e total, e
// so entao o nome. O item 14 saia com o texto da bacia de 14 litros e o 20 com
// o fim do item 19 na frente. A linha abre no numero com a quantidade e o
// preco do PNCP e vai ate a abertura da seguinte, do mesmo jeito.
const precoBR = v => {
  const [i, d] = (+v).toFixed(2).split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + d;
};
function linhaDepoisDoPreco(plano, it, timbres) {
  const n = +it[0], q = Math.round(+it[2] || 0), p = +it[4] || 0;
  if (!n || !q || !p) return null;
  const abre = new RegExp('(?:^|\\s)0*' + n + '\\s+\\d{4,9}\\s+0*' + q + '(?:,0+)?\\s+' + UNID_COL
    + '\\.?\\s+(?:R\\$\\s*)?' + precoBR(p) + '\\s+(?:R\\$\\s*)?[\\d.]+,\\d{2}\\s+(?=\\p{Lu})', 'giu');
  const prox = new RegExp('\\s\\d{1,4}\\s+\\d{4,9}\\s+[\\d.]+(?:,\\d+)?\\s+' + UNID_COL
    + '\\.?\\s+(?:R\\$\\s*)?[\\d.]+,\\d{2,4}\\s+(?:R\\$\\s*)?[\\d.]+,\\d{2}\\s+(?=\\p{Lu})', 'iu');
  let melhor = null;
  for (const ma of plano.matchAll(abre)) {
    // sem o timbre da folha, que interrompe a linha seguinte entre o codigo e a
    // quantidade e esconderia o fim desta (item 7 de Porto Belo/SC)
    const resto = plano.slice(ma.index + ma[0].length, ma.index + ma[0].length + 6000).replace(CABECALHO_SECRETARIA, ' ');
    const mp = prox.exec(resto);
    const linha = mp ? resto.slice(0, mp.index) : resto.slice(0, 2500);
    const t = cortaNaProximaLinha(limpaCelula(tiraTimbre(linha, timbres), timbres)).replace(/\s{2,}/g, ' ').trim();
    if (t.length < 30 || comecaNoMeio(t) || AINDA_SUJO.test(t) || LIXO_DE_LINHA.test(t)) continue;
    if (termoDaCategoria(normIgual(t).slice(0, 120)) === -1 && !falaDoMesmoProduto(it[1], t)) continue;
    if (!melhor || t.length > melhor.length) melhor = t;
  }
  return melhor;
}

// A numeracao da tabela e a do PNCP quando a maioria das linhas fala do produto
// do rotulo com o mesmo numero — as que tem rotulo para julgar.
function tabelaBate(tabela, itens) {
  const julgaveis = itens.filter(it => tabela[it[0]] && palavrasDoItem(it[1]).length >= 2);
  const batem = julgaveis.filter(it => falaDoMesmoProduto(it[1], tabela[it[0]])).length;
  if (batem >= 2 && batem >= julgaveis.length * 0.7) return true;
  // Os rotulos de uma palavra so: "Item 1 - Ampla Concorrência - Refrigerador",
  // "... - Microondas", "... - Bebedouro" e os tres televisores do BRB
  // (Brasilia/DF, pregao 075/2026, 21/10/2026), em que nenhum item tinha duas
  // palavras para julgar. Vale quando nao ha rotulo maior, sao tres itens ou mais
  // na tabela, e TODOS tem a sua palavra no comeco da linha do mesmo numero.
  const curtos = itens.filter(it => tabela[it[0]] && palavrasDoItem(it[1]).length === 1);
  if (julgaveis.length || curtos.length < 3) return false;
  return curtos.every(it => {
    const w = palavrasDoItem(it[1])[0];
    const cabeca = new Set(fatiaTexto(tabela[it[0]].slice(0, CABECA)).map(limpaNum));
    return cabeca.has(w) || cabeca.has(w + 's') || (/s$/.test(w) && cabeca.has(w.slice(0, -1)));
  });
}

// o nome do estado como os timbres de prefeitura escrevem
// se o timbre "ESTADO DE ... MUNICIPIO DE <nome>" esta no texto do edital (por caminho)
const timbreComMunicipio = new Map();
// a segunda linha do timbre da prefeitura, que o edital repete em toda folha (por caminho)
const caudaDoTimbre = new Map();
const UF_POR_EXTENSO = { RS: 'Rio\\s+Grande\\s+do\\s+Sul', SC: 'Santa\\s+Catarina', PR: 'Paran[áa]', SP: 'S[ãa]o\\s+Paulo',
  MG: 'Minas\\s+Gerais', GO: 'Goi[áa]s', DF: 'Distrito\\s+Federal', MT: 'Mato\\s+Grosso', MS: 'Mato\\s+Grosso\\s+do\\s+Sul' };

let manuais = {};
try { manuais = JSON.parse(fs.readFileSync(path.join(DIR, 'descritivos-manuais.json'), 'utf8')); } catch { /* sem lista */ }

const revisaOrtografia = criaRevisor(Object.values(base.editais).flatMap(v => (v.secoes || []).map(s => s.texto)));

let itensDentroDeOutro = 0, avisosPedidos = 0, rotulosNoEdital = 0, linhasDePreco = 0, linhasDoLote = 0, sobrasDeFolha = 0, descricaoDepoisDoPreco = 0, continuacoesDaFolha = 0, seguintesCortados = 0, comTexto = 0, semTexto = 0, itensTotal = 0, itensRicos = 0, doCatalogo = 0, cabecasRecuperadas = 0, linhasTrocadas = 0, habilitacaoTirada = 0, sobrasTiradas = 0, linhasPeloPreco = 0, linhasCompletadas = 0, restosPelaCopia = 0, linhasCurtas = 0, cotasDoPrincipal = 0, lotesInteiros = 0, linhasLoteItem = 0, sobrasDaRevisao = 0, tabelasItemEspecificacao = 0, remissoesTrocadas = 0, precosNoMeio = 0;

// UM EDITAL, sobre o texto que vier: o termo de referencia sozinho ou o edital
// inteiro (ver o laco logo abaixo). As etapas que olham o edital inteiro e o
// rotulo do PNCP ficam em etapasFinais(), que roda uma vez so.
// A PRIMEIRA LETRA DE CADA CELULA SOLTA DO RESTO: o Diario Oficial de Canoas/RS imprime a primeira
// letra (ou o primeiro algarismo) de cada celula da tabela separada, "I tem C atmat/ Catser Descrição/
// Especificação U nid. medida Q uant. ... 1 4 58194 EXCLUSIVA ME/EPP - Ar-condicionado Split ... U n 6
// R $ 1.915,76", e nem a unidade, nem o codigo, nem o preco eram reconhecidos: os itens 1 a 5 do
// edital 21/2026 saiam com o texto do PNCP (usuario, 29/12/2026: "descritivos faltando"). So junta
// quando o edital tem tres linhas ou mais fechando em "U n 6 R $ 1.915,76".
function juntaPrimeiraLetra(txt) {
  if ((txt.match(/\sU n(?:id|d)?\.?\s+\d{1,6}\s+R \$ ?\d/g) || []).length < 3) return txt;
  return txt
    .replace(/(?<![\p{L}\d])R \$(?=\s?\d)/gu, 'R$')
    .replace(/(?<![\p{L}\d])(U) (n(?:id|d)?\b)/gu, '$1$2')
    .replace(/(?<![\p{L}\d])(I) (tem\b)/gu, '$1$2')
    .replace(/(?<![\p{L}\d])(C) (atmat\b)/gu, '$1$2')
    .replace(/(?<![\p{L}\d])(Q) (uant\b)/gu, '$1$2')
    .replace(/(?<![\p{L}\d])(V) (alor\b)/gu, '$1$2')
    .replace(/(?<=\s\d{1,3}\s)(\d) (\d{5})(?=\s+\p{Lu})/gu, '$1$2');
}

// OS NUMEROS CIFRADOS PELA FONTE: o PDF grava os algarismos da tabela com o codigo deslocado, um
// deslocamento por folha, e o "R$ 2.226,35" sai "f8 FBFFJ@GI" (+20) e o "17" do item, "EK" (Vale
// Verde/RS, edital 7/2026, Botucatu/SP 192/2026; revisão de 29/12/2026). O par "R$" repetido nas duas
// colunas de valor entrega o deslocamento, e os dois valores decifrados tem de ser dinheiro. Com ele se
// leem a unidade e a quantidade antes do preco e o numero do item que abre a linha.
const DINHEIRO = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
const decifra = (x, k) => [...x].map(c => String.fromCharCode(c.charCodeAt(0) - k)).join('');
function decifraNumeros(txt) {
  const precos = [];
  for (const m of txt.matchAll(/(?<=\s)([!-~])([!-~])\s?([!-~]{4,12})\s+\1\2\s?([!-~]{4,14})(?=\s)/g)) {
    const k = m[1].charCodeAt(0) - 82;
    if (!k || k !== m[2].charCodeAt(0) - 36) continue;
    const a = decifra(m[3], k), b = decifra(m[4], k);
    if (DINHEIRO.test(a) && DINHEIRO.test(b)) precos.push({ i: m.index, f: m.index + m[0].length, k, t: 'R$ ' + a + ' R$ ' + b });
  }
  if (precos.length < 2) return txt;
  let out = '', de = 0, ultimo = 0;
  for (const p of precos) {
    let trecho = txt.slice(de, p.i);
    // a unidade e a quantidade coladas no preco
    trecho = trecho.replace(/(?<=\s)([!-~]{1,6})\s+([!-~]{1,6})\s*$/, (m, u, q) => {
      const du = decifra(u, p.k), dq = decifra(q, p.k);
      const q2 = /^\d{1,6}$/.test(q) ? q : /^\d{1,6}$/.test(dq) ? dq : null;
      return q2 === null ? m : (/^(?:UN|UND|UNID|PC|CX|KIT|PCT|PAR|JG|CJ)\.?$/.test(du) ? du : u) + ' ' + q2 + ' ';
    });
    // o numero do item, na frente do nome: o seguinte ao ultimo, ou o primeiro logo depois do preco de cima
    for (const c of trecho.matchAll(/(?<=^\s*|\s)([!-~]{1,3})(?=\s+\p{Lu}[\p{Lu}\p{Ll}])/gu)) {
      const d = decifra(c[1], p.k);
      if (/^\d{1,3}$/.test(c[1]) || !/^\d{1,3}$/.test(d)) continue;
      if (ultimo ? +d !== ultimo + 1 : !/(?:^|[.;)\d])\s*$/.test(trecho.slice(0, c.index))) continue;
      trecho = trecho.slice(0, c.index) + d + trecho.slice(c.index + c[1].length);
      ultimo = +d;
      break;
    }
    out += trecho + p.t;
    de = p.f;
  }
  return out + txt.slice(de);
}
const arrumaTexto = txt => juntaPrimeiraLetra(decifraNumeros(txt));

// A TABELA COM QUANTIDADE, UNIDADE E CODIGO NA FRENTE e o preco no meio da celula partida pela folha:
// "Exclusivo ME/EPP 20 1,000 UN 94040278277 Forno Turbo Elétrico ... termostato para controle de
// 2.526,2000 2.526,20 licitacao@pmcm.pr.gov.br 45 temperatura e função de temporizador..." (Cruz
// Machado/PR, edital 72/2026; revisão de 29/12/2026: o recorte parava no preco, pegava a lista curta do
// objeto ou deixava o codigo na frente). Vale quando as linhas seguem a numeracao e a quantidade do PNCP
// em 90% dos itens, e cada texto so com o preco do item dentro da linha dele.
function linhasComQtdECodigo(plano, itens) {
  const out = {};
  const porN = new Map(itens.map(x => [+x[0], x]));
  const ms = [...plano.matchAll(/(?<=\s)(\d{1,3}) (\d{1,6}),0{2,4} (?:[A-ZÇ]{1,8}) (\d{5,12}) (?=\S)/g)].filter(m => porN.has(+m[1]) && +porN.get(+m[1])[2] === +m[2]);
  const seq = [];
  for (const m of ms) if (!seq.length || +m[1] === +seq[seq.length - 1][1] + 1) seq.push(m);
  if (seq.length < 5 || seq.length < itens.length * 0.9) return out;
  seq.forEach((m, k) => {
    const it = porN.get(+m[1]);
    let t = plano.slice(m.index + m[0].length, seq[k + 1] ? seq[k + 1].index : m.index + m[0].length + 6000);
    const [int, cent] = (+it[4]).toFixed(2).split('.');
    const p = new RegExp('\\s' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + cent + '(?:\\d{2})?\\s+\\d{1,3}(?:\\.\\d{3})*,\\d{2}(?!\\d)').exec(t);
    if (!p) return;
    // (a ultima linha nao tem a seguinte para fechar: vale so ate o preco)
    t = seq[k + 1] ? t.slice(0, p.index) + ' ' + t.slice(p.index + p[0].length) : t.slice(0, p.index);
    t = t.replace(/\s*\S+@\S+\.br\s+\d{1,3}(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/\s*(?:Exclusivo\s+ME\s*\/\s*EPP|Ampla\s+Concorr[êe]ncia|Cota\s+(?:Principal|Reservada)[^.;]{0,20})\s*$/i, '').trim();
    // "nome - nome e a especificacao": fica a segunda
    for (const h of t.matchAll(/ - /g)) {
      const a = soLetras(t.slice(0, h.index)), b = t.slice(h.index + 3);
      if (a.length >= 8 && soLetras(b).startsWith(a)) { t = b; break; }
    }
    if (t.length >= 12 && t.length < 6000) out[it[0]] = t.charAt(0).toUpperCase() + t.slice(1);
  });
  return out;
}

// A TABELA NUMERADA POR GRUPO, "1.4 GELADEIRA DUPLEX, 220 V ... 481682 Unidade 1 R$ 2.809,44 R$ 2.809,44
// 1.5 ... 2.1 FREEZER INDUSTRIAL" (modelo da USP; São Carlos/SP, edital 12/2026, pregão 19/2026 da
// PUSP-SC; revisão de 29/12/2026): o numero nao e o do PNCP, que segue corrido, e o recorte trocava o
// texto pelo vizinho ou ficava com o do PNCP. Vale com uma linha por item, na ordem, cada uma com o
// codigo, a quantidade e o preco do item de mesma posicao.
function linhasPorGrupo(plano, itens) {
  const cab = /Item\s+Especifica[çc][ãa]o\s+CATMAT\s+Unidade[^.;]{0,80}?Valor\s+Total\s+(?=1\.1\s)/i.exec(plano);
  if (!cab) return {};
  const base = plano.slice(cab.index + cab[0].length);
  const seq = [];
  for (const m of base.matchAll(/(?:^|\s)(\d{1,2})\.(\d{1,2})\s+(?=\p{Lu}{3,})/gu)) {
    const u = seq[seq.length - 1], g = +m[1], n = +m[2];
    if (!u ? g === 1 && n === 1 : (g === u.g && n === u.n + 1) || (g === u.g + 1 && n === 1)) seq.push({ g, n, i: m.index, f: m.index + m[0].length });
    if (seq.length === itens.length) break;
  }
  const ord = [...itens].sort((a, b) => a[0] - b[0]);
  if (seq.length !== ord.length || seq.length < 2) return {};
  const out = {};
  for (let k = 0; k < seq.length; k++) {
    const it = ord[k];
    let t = base.slice(seq[k].f, seq[k + 1] ? seq[k + 1].i : seq[k].f + 6000);
    const preco = (+it[4]).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?');
    const p = new RegExp('\\s\\d{4,6}\\s+\\p{L}+\\.?\\s+0*' + Math.round(+it[2]) + '\\s+R\\$\\s*' + preco + '\\s+R\\$\\s*[\\d.]+,\\d{2}', 'u').exec(t);
    if (!p) return {};
    let resto = t.slice(p.index + p[0].length).replace(/\s*VALOR TOTAL DO GRUPO[\s\S]*$/i, '')
      .replace(/\s*Documento assinado digitalmente - Por favor[\s\S]{0,420}?Lei n[ºo°] 14\.133, de 2021/g, ' ');
    if (!seq[k + 1]) resto = '';
    out[it[0]] = (t.slice(0, p.index) + ' ' + resto).replace(/\s+/g, ' ').trim();
  }
  return out;
}

function recortaEdital(e, v, secoes) {
  let secoesPlano = null;
  if (!secoes) { semTexto++; return; }
  comTexto++;

  // Rodando de novo sobre um arquivo ja recortado, o descritivo que veio do
  // catalogo na rodada anterior (indice 9) volta a ser "sem descritivo", e o
  // recorte e a regra do catalogo decidem outra vez. Sem isto a marca ficava
  // grudada num texto novo: a geladeira do item 2 de Santos/SP saiu com
  // "Registro Comercial, no caso de empresa individual." marcada como descricao
  // do catalogo, e a limpeza de habilitacao, que pula o que vem do catalogo,
  // nao a tirou (29/09/2026).
  for (const it of v.itens) if (it[9]) { it[6] = ''; it.length = 9; }
  // DEPURA_ITEM="caminho#numero" mostra o descritivo desse item entre as etapas
  const rastro = etapa => { for (const it of v.itens) if (process.env.DEPURA_ITEM === e[C.path] + '#' + it[0]) console.error('RASTRO', etapa + ':', String(it[6]).slice(-140)); };

  const { textos: recortes, lotes } = descritivosPorItem(secoes, v.itens);
  for (const [i, texto] of celulasPorLote(secoes, v.itens, timbresDoEdital(secoes))) recortes.set(i, { texto, confirmado: true });
  for (const [i, texto] of linhasDoLoteComCodigo(secoes, v.itens, timbresDoEdital(secoes))) recortes.set(i, { texto, confirmado: true });
  const textoPlano = secoes.replace(/\s+/g, ' ');
  v.itens.forEach((it, i) => {
    itensTotal++;
    // it = [numero, descricao, quantidade, unidade, valor, beneficio]
    const completo = recortes.get(i);
    // Uma regra so, a do serve(), para escolher entre trechos e para gravar.
    // Enquanto eram duas, a escolha elegia a celula certa do item 2 de
    // Paranavai/PR e a gravacao a recusava logo depois, por ser mais curta que
    // o rotulo de catalogo — o item ficava vazio com o texto certo em maos.
    if (completo && serve(it[1], completo.texto, completo.confirmado)) {
      // Sem o numero, sobra a letra solta que vinha antes dele: "...Apresentar
      // catalogo. I 1 2" (Saudade do Iguacu/PR) ficava "...catalogo. I".
      it[6] = juntaPartidas(tiraNumeroDoProximo(completo.texto, v.itens[i + 1] ? v.itens[i + 1][0] : it[0] + 1)
        .replace(/([.;])\s+[A-ZÀ-Ú]{1,2}$/, '$1')
        .replace(/([.;])\s+ITEM$/, '$1')
        // a garantia da coluna ao lado, que so aparece no fim depois de sair o
        // numero da linha seguinte: "...CERTIFICACAO INMETRO. 12 MESES 24"
        // (Campinas/SP, quadro de garantias)
        .replace(/([.;])\s+\d{1,2}\s+MESES$/, '$1')
        // e a unidade, a quantidade e as colunas de cota, pelo mesmo motivo:
        // "...Garantia 12 meses. Unidade 55 Nao SIM 2" (Sao Paulo/SP, edital 1081)
        .replace(/\sUnidade\s+\d{1,5}(?:\s+(?:N[ãa]o|Sim|SIM|N[ÃA]O)){1,2}$/, '')
        // "...contra defeitos de fabricacao. Imagem meramente ilustrativa" e a
        // legenda da foto que o termo de Ponta Grossa/PR poe em cada linha
        .replace(/\.?\s*Imagem meramente ilustrativa\.?$/i, '.')
        .replace(/\s+(?:UN|UND|UNID)?\s*CatMat:\s*\d{5,6}$/i, '')
        // O "U" acentuado que o gerador do catalogo da Prefeitura de Sao Paulo
        // grava como interrogacao: "Com Capacidade ? til Minima de 540 Litros".
        .replace(/(?<=\bcapacidade\s)\?\s?til\b/gi, 'Útil'), textoPlano);
      // Lote e numero dentro dele, quando o edital e por lote: e assim que a
      // linha e identificada no pregao ("Lote 37, item 1"), e nao pela
      // numeracao corrida da API.
      itensRicos++;
    } else if (it.length > 6) it.length = 6;
    // Lote e numero dentro dele, quando o edital e por lote: e assim que a
    // linha e identificada no pregao ("Lote 37, item 1"), e nao pela
    // numeracao corrida da API.
    const L = lotes.get(i);
    if (L) { it[7] = L.lote; it[8] = L.noLote || null; }
  });

  // A tabela estruturada, quando o edital tem uma: a planilha de itens (.xlsx,
  // Juiz de Fora/MG) ou o anexo "Descricao detalhada dos itens" da EBSERH
  // (Santa Maria/RS). As duas trazem o numero do item na propria linha, e quem
  // prova que essa numeracao e a do PNCP e a tabela inteira: a maioria das
  // linhas tem de falar do produto do rotulo. Provada, a linha dela vence o
  // recorte do texto corrido — na EBSERH o recorte pegava o codigo interno na
  // frente ("155125 Batedeira...") e o rodape da folha no fim — e vale mesmo
  // quando o rotulo do catalogo engana: o "Exaustor ... diametro: 25" de Juiz de
  // Fora e um sistema de exaustao com coifa e dutos, fornecido e instalado, e o
  // "Ventilador tipo: parede" 16 da EBSERH e uma longarina de espera.
  {
    // (e os blocos do termo de referencia, Santa Maria/RS, 09/10/2026)
    // (e a tabela "Característica | Requisito mínimo exigido" do modelo da USP, 04/12/2026)
    // (e os blocos "ITEM 01 QUANTIDADE: 13 (TREZE) UNIDADES", Eldorado/SP, 10/12/2026)
    const tabela = { ...tabelaEbserh(textoPlano), ...blocosComEspecificacao(textoPlano), ...tabelaCaracteristica(textoPlano), ...paragrafosPorItem(textoPlano), ...blocosComQuantidade(textoPlano, timbresDoEdital(secoes)), ...(v.planilha || {}) };
    if (tabelaBate(tabela, v.itens)) for (const it of v.itens) {
      if (!tabela[it[0]] || !serve(it[1], tabela[it[0]], true)) continue;
      if (!it[6]) itensRicos++;
      it[6] = tabela[it[0]];
      it.daTabela = true;
    }
  }
  // e o "Descritivo técnico: Item 01 – Nome ..." (ver blocosDoDescritivoTecnico), que vale tambem com
  // dois itens de nome curto ("Aquisição de geladeira"), quando todo bloco cita, no comeco, uma
  // palavra do nome do item de mesmo numero (Piracicaba/SP, dispensa 124/2026)
  {
    const dt = blocosDoDescritivoTecnico(textoPlano);
    const comBloco = v.itens.filter(it => dt[it[0]]);
    const cita = it => {
      const ws = palavrasDoItem(it[1]), cabeca = normIgual(dt[it[0]].slice(0, 160));
      return ws.length && ws.some(w => cabeca.includes(w));
    };
    if (comBloco.length >= 2 && comBloco.every(cita)) for (const it of comBloco) {
      if (!it[6]) itensRicos++;
      it[6] = dt[it[0]];
    }
  }

  // O que continua sem descritivo (ou com a justificativa da compra no lugar,
  // que o veto final apagaria): a linha pelas colunas do fim. Ver linhaPelaCauda.
  {
    const faltam = v.itens.filter(it => !it[6] || LIXO_DE_LINHA.test(it[6]));
    if (faltam.length) {
      const caudas = [...textoPlano.matchAll(CAUDA)];
      const timbres = timbresDoEdital(secoes);
      for (const it of faltam) {
        const t = linhaPelaCauda(textoPlano, caudas, it, timbres);
        if (!t) continue;
        if (!it[6]) itensRicos++;
        it[6] = t;
      }
    }
  }

  // E a linha entre o numero e o preco (ver linhaEntreNumeroEPreco), nos itens
  // do radar: entra onde nao ha descritivo, e no lugar do que e so um PEDACO
  // dela — o comeco e o fim do atual dentro da linha, e a linha maior.
  {
    const doRadar = new Set((e[C.itens] || []).map(x => String(x[5])));
    const timbres = timbresDoEdital(secoes);
    const so = s => normIgual(s).replace(/[^a-z0-9]+/g, ' ').trim();
    for (const it of v.itens) {
      if (!doRadar.has(String(it[0]))) continue;
      // (com a mesma juncao das palavras partidas no fim da linha que o recorte
      // principal faz: sem ela o micro-ondas de Palmas/PR ganhava a "Voltagem
      // 110V" que faltava e trazia "descongelar os alimen- tos", 08/10/2026)
      const peloPreco = linhaEntreNumeroEPreco(textoPlano, it, timbres);
      const linha = peloPreco || linhaEntreNumeroEUnidade(textoPlano, it, timbres)
        || linhaPelaAbertura(textoPlano, it, timbres) || linhaDepoisDoPreco(textoPlano, it, timbres);
      const t = linha && juntaPartidas(linha, textoPlano);
      if (process.env.DEPURA_ITEM === e[C.path] + '#' + it[0]) console.error('DEPURA atual:', it[6], '\nDEPURA linha:', t, '\nDEPURA termo:', termoDaCategoria(normIgual(it[6] || '').slice(0, 300)), 'fala:', falaDoMesmoProduto(it[1], String(it[6] || '')), 'palavras:', palavrasDoItem(it[1]));
      if (!t) continue;
      // A linha que so remete ao termo ("Purificador de água natural e gelada Conforme Anexo II –
      // Termo de Referência.", "A especificação detalhada constará no subitem 3.2") nao toma o lugar
      // de um descritivo muito maior: era o que o termo dizia do item (Ribeirão Preto/SP, 28/12/2026)
      if (it[6] && REMETE_AO_TERMO.test(t) && so(it[6]).length > 2 * so(t).length) continue;
      // O rotulo do PNCP que ja traz a linha INTEIRA ganha dela quando a tabela
      // a partiu na virada de folha: o freezer de Agudos do Sul/PR sai "...FAIXA
      // DE TEMPERATURA ENTRE 0°C A" do edital e completo do PNCP.
      if (so(it[1]).length > so(t).length * 1.1 && so(it[1]).includes(so(t).slice(0, 60))) continue;
      if (!it[6] || LIXO_DE_LINHA.test(it[6])) { itensRicos++; linhasPeloPreco++; (it[6] = t, it.doPreco = linha === peloPreco); continue; }
      // O descritivo que nao fala do produto em lugar nenhum do comeco e texto de
      // outra linha — o item 6 de Curitiba/PR tinha nesta etapa o fim da estufa do
      // item 5, "ALIMENTAÇÃO: BIVOLT OU 110V. ACESSÓRIOS INCLUSOS: BANDEJAS..." —, e
      // a linha achada pelo numero e pelo preco fica no lugar.
      // (so o nome do produto: a comparacao de palavras com o rotulo aceitava a
      // estufa pelo "alimentacao" e pelo "110" que ela divide com o rotulo)
      // (menos o texto da tabela de itens comprovada — os paragrafos "3.2.9. Item 9. Purificador de bancada..."
      // de Ribeirão Preto/SP, que nao comecam por "purificador de agua")
      if (!it.daTabela && termoDaCategoria(normIgual(it[6]).slice(0, 300)) === -1 && termoDaCategoria(normIgual(t).slice(0, 120)) !== -1) { linhasPeloPreco++; (it[6] = t, it.doPreco = linha === peloPreco); continue; }
      // E o descritivo que CONTRADIZ a linha achada pelo numero e pelo PRECO do
      // proprio item, a prova mais forte que ha: o item 2 de Florianopolis/SC
      // (edital 377, 12 un a R$ 2.043) e o "DESUMIDIFICADOR PARA AMBIENTES ATE 30
      // M2 ... NO MINIMO 8 LITROS POR DIA", e o recorte tinha posto nele o
      // profissional de 50 L/dia do item 45 (8 un a R$ 7.284,50). Os dois falam de
      // desumidificador, entao a regra de cima nao via; os numeros-chave (BTU,
      // litros, litros por dia, bocas, portas, cubas, kg) dizem que e outro
      // aparelho (usuario, 14/10/2026: "verifique novamente, edital por edital").
      if (linha === peloPreco && so(t).length >= 100 && numerosConflitam(it[6], t)) { linhasPeloPreco++; (it[6] = t, it.doPreco = linha === peloPreco); continue; }
      // E a justificativa da quantidade no lugar da especificacao (ver JUSTIFICA_QUANTIDADE)
      if (JUSTIFICA_QUANTIDADE.test(it[6]) && !JUSTIFICA_QUANTIDADE.test(t) && so(t).length >= 40) { linhasPeloPreco++; (it[6] = t, it.doPreco = linha === peloPreco); continue; }
      const a = so(it[6]), nv = so(t);
      if (nv.length > a.length * 1.1 && nv.includes(a.slice(0, 60)) && nv.includes(a.slice(-40))) { linhasCompletadas++; (it[6] = t, it.doPreco = linha === peloPreco); continue; }
      // e no lugar do atual que E a linha, mas com o fim do item anterior
      // grudado na frente: "GARANTIA MINIMA DE 12 MESES, DIMENSOES ... 20 115791
      // GRILL - COM REGULADOR DE TEMPERATURAS..." (Porto Belo/SC, item 20)
      {
        const k0 = nv.length >= 60 ? a.indexOf(nv.slice(0, 60)) : -1;
        if (k0 > 0 && Math.abs((a.length - k0) - nv.length) <= nv.length * 0.15) { linhasCompletadas++; (it[6] = t, it.doPreco = linha === peloPreco); continue; }
      }
      // e no lugar do que e a linha SEGUIDA das colunas e do que vem depois da
      // tabela: "...protetor térmico Unidade 27 1) Preço Total da Proposta R$
      // (por extenso) 2) Prazo de" (Conceicao das Alagoas/MG, item 56), que a
      // regra da preposicao pendurada, adiante, cortava na ultima virgula —
      // "Tensão: 127V, 220" —, levando ", bivolt Velocidade regulável..." junto.
      // (Nao quando depois das colunas vem a especificacao do proprio item: "Ar
      // Condicionado SPLIT 9.000 BTUS Un 5,0000 Especificação: CONDICIONADOR DE AR
      // SPLIT HI-WALL..." — Manhumirim/MG, edital 33, itens 15, 17 e 20; usuario,
      // 04/11/2026: "esta com descritivos faltando".)
      const k = a.indexOf(nv);
      if (k >= 0 && k < 40 && /^\s*(?:unidades?|unid|und|un|pc|pct|cx|kit)\s+\d/.test(a.slice(k + nv.length))
        && !/^\s*(?:unidades?|unid|und|un|pc|pct|cx|kit)(?:\s+\d+)+\s+especifica/.test(a.slice(k + nv.length))) { linhasCompletadas++; (it[6] = t, it.doPreco = linha === peloPreco); }
    }
  }

  // A CABECA QUE O CORTE PERDEU, quando o rotulo do PNCP prova o que vinha
  // antes.
  //
  // Em Maquine/RS (edital 47) a linha e "1. Unid. Ar-condicionado tipo Split
  // Hi- Wall, capacidade de 9.000 BTU/h, ciclo quente e frio..." e o corte
  // comecava no "9.000": os cinco primeiros itens sao ar-condicionado e so a
  // capacidade os separa, entao a via que acha a linha pelo nome nao marcou o
  // comeco dela. Mas o rotulo do PNCP traz a frase inteira, e o texto do edital
  // logo antes do corte repete exatamente o pedaco que falta — com as duas
  // pontas conferindo, o pedaco e deste item e volta.
  //
  // A trava e o rotulo: timbre, coluna de preco e celula do vizinho nao estao
  // no rotulo do PNCP deste item, entao nao voltam por aqui. O edital costuma
  // repetir a tabela (termo, modelo de proposta, minuta da ata); serve a
  // primeira copia em que o texto de tras confere com o rotulo, porque as
  // copias dizem a mesma coisa.
  {
    const so = s => normIgual(s).replace(/[^a-z0-9]/g, '');
    for (const it of v.itens) {
      const texto = it[6];
      if (!texto || texto.length < 40) continue;
      const rot = normIgual(it[1]).replace(/\s+/g, ' ');
      const k = rot.indexOf(normIgual(texto.slice(0, 40)).replace(/\s+/g, ' '));
      if (k < 8 || k > 120) continue;
      const falta = so(rot.slice(0, k));
      if (falta.length < 12 || !/[a-z]{4}/.test(falta)) continue;
      const textoSo = so(texto);
      // O edital repete a tabela (termo, modelo de proposta, minuta da ata) e
      // uma copia pode estar quebrada na virada de folha: vale a que devolve o
      // maior pedaco.
      let melhor = null;
      for (let p = textoPlano.indexOf(texto.slice(0, 40)); p >= 0; p = textoPlano.indexOf(texto.slice(0, 40), p + 1)) {
        const antes = textoPlano.slice(Math.max(0, p - k - 60), p);
        const antesSo = so(antes);
        // O rotulo do PNCP costuma trazer um nome de catalogo na frente que o
        // edital nao usa ("CONDICIONADOR DE AR - Ar-condicionado tipo Split..."):
        // volta o pedaco em que os dois coincidem, do fim para tras.
        let m = 0;
        while (m < antesSo.length && m < falta.length
          && antesSo[antesSo.length - 1 - m] === falta[falta.length - 1 - m]) m++;
        if (m < 12) continue;
        // O rotulo repetido ("Chaleira Eletrica - Chaleira Eletrica Chaleira
        // eletrica pratica...", Sao Valerio do Sul/RS) ja esta na celula:
        // recuar ali so gagueja o nome.
        if (textoSo.startsWith(falta.slice(falta.length - m))) continue;
        let corte = 0;
        while (corte < antes.length && so(antes.slice(antes.length - corte)).length < m) corte++;
        // Palavra inteira: sem isto o recuo podia parar dentro de "Hi- Wall".
        if (corte >= antes.length || /[0-9A-Za-zÀ-ÿ]/.test(antes[antes.length - corte - 1])) continue;
        if (!melhor || m > melhor.m) melhor = { m, t: antes.slice(antes.length - corte) };
      }
      if (melhor) it[6] = melhor.t.replace(/^[^0-9A-Za-zÀ-ÿ]+/, '') + texto;
    }
  }

  rastro('depois da linha pelo preco');
  // A cota reservada que remete a cota principal: "...COTA RESERVADA DE ATE 25%
  // PARA ME/EPP, CONFORME ART. 48, III, DA LC No 123/2006 - DO ITEM: 4 DESCRICAO
  // DETALHADA: IDEM AO ITEM 4" (Bento Goncalves/RS). O edital diz que a
  // especificacao e a mesma do item 4, entao o item leva a do item 4. Sem a do
  // item 4, fica sem nada: a remissao sozinha nao descreve produto nenhum.
  //
  // O bloco da remissao sai do texto em todo caso — o que fica antes dele e a
  // primeira frase da especificacao, que o termo repete na linha da cota. Quando
  // a folha com a linha principal nao entrou no texto (o fogao do item 50 de
  // Bento Goncalves/RS), essa frase e tudo o que o edital da sobre o produto.
  const REMISSAO_DA_COTA = /\s*COTA\s+RESERVADA\s+DE\s+AT[ÉE][\s\S]{0,200}?IDEM\s+AO\s+ITEM\s+0*(\d{1,4})\b\.?/i;
  const remete = new Map();
  for (const it of v.itens) {
    const m = REMISSAO_DA_COTA.exec(it[6] || '');
    if (!m) continue;
    remete.set(it, +m[1]);
    it[6] = it[6].replace(REMISSAO_DA_COTA, '').trim();
  }
  for (const [it, n] of remete) {
    const principal = n !== it[0] ? v.itens.find(x => x[0] === n) : null;
    const texto = principal && principal[6] && principal[6].length > it[6].length ? principal[6] : it[6];
    if (texto && texto.length >= 60) it[6] = texto;
    else { itensRicos--; if (it.length > 7) it[6] = null; else it.length = 6; }
  }

  // Cota principal e cota reservada com o MESMO rotulo no PNCP sao o mesmo
  // produto, e cada uma pode ter saido de uma copia diferente da linha: o item
  // 34 de Paranavai/PR (edital 178) saiu do termo de referencia, com
  // "autolimpante, automatico, tampa de vidro temperado", e a cota dele, o item
  // 51, so tem a linha da planilha, que diz "tampa de vidro temperado". Fica a
  // copia mais completa nas duas, com as mesmas travas da escolha entre copias.
  {
    const tokens = x => new Set(fatiaTexto(x).map(limpaNum));
    const porRotulo = new Map();
    for (const it of v.itens) if (it[6]) { const r = String(it[1]).trim(); if (!porRotulo.has(r)) porRotulo.set(r, []); porRotulo.get(r).push(it); }
    for (const [r, lista] of porRotulo) {
      if (lista.length < 2) continue;
      const alvo = palavrasDoItem(r);
      const cobre = c => alvo.filter(w => c.has(w)).length;
      const rico = lista.reduce((a, b) => cobre(tokens(b[6])) > cobre(tokens(a[6])) ? b : a);
      const tr = tokens(rico[6]), cr = cobre(tr);
      for (const it of lista) {
        if (it === rico || it[6] === rico[6] || rico[6].length > it[6].length * 1.6) continue;
        const ti = tokens(it[6]);
        let comuns = 0;
        for (const w of ti) if (tr.has(w)) comuns++;
        if (comuns >= ti.size * 0.9 && cr >= cobre(ti) + 2) it[6] = rico[6];
      }
    }
  }

  rastro('depois das cotas');
  // Edital de um item so, sem linha achada pelo rotulo: o modelo da Secretaria
  // da Saude de SP escreve "6075800 - Split Hi-wall Inverter 30.000btus
  // Especificação Técnica: Condicionador de Ar; do Tipo Split; ..." e o rotulo
  // do PNCP ("Aparelho Ar Condicionado tipo: split hi wall ...") nao ancora
  // nessa linha — a unica candidata era a justificativa da compra (pregao 28,
  // 16/09/2026). Com um item so, a unica especificacao tecnica do edital e dele.
  if (v.itens.length === 1 && !v.itens[0][6]) {
    // A mesma especificacao aparece de novo em outra copia do anexo, e ali o
    // fim da secao nao se acha e o trecho corre ate a assinatura: das copias
    // que abrem igual, vale a mais curta.
    const specs = [...textoPlano.matchAll(/Especifica[çc][ãa]o\s+T[ée]cnica:\s*(.{60,1500}?)(?=\s\d{1,2}\.\s+D[OAE]S?\s|\s\d{6,7}\s+P[ÇC]\s|$)/g)].map(m => m[1].trim());
    if (specs.length && new Set(specs.map(s => s.slice(0, 80))).size === 1)
      v.itens[0][6] = specs.reduce((a, b) => b.length < a.length ? b : a);
  }

  rastro('antes dos vetos finais');
  // Vetos finais, para qualquer edital (15/09/2026). Nenhum descritivo e melhor
  // que um errado:
  // - o sumario do edital ("1. DO OBJETO ........ 3"): Ilicinea/MG recebeu a
  //   capa e o sumario inteiros como descritivo do gerador;
  // - BTU diferente do rotulo: em Palmeiras de Goias/GO o item de 12.000 BTUs
  //   levou o texto do aparelho de 18.000. A capacidade e o que define o preco
  //   do ar-condicionado, o produto que mais aparece no radar.
  for (const it of v.itens) {
    if (!it[6]) continue;
    // - a justificativa da quantidade ou a lista de cotas no lugar da
    //   especificacao: "(Refrigerador 450L - 02 UN): Dimensionado para o
    //   armazenamento rotineiro de marmitas..." (SSP/SP, edital 51) e "Item 1 –
    //   Refrigerador (ampla concorrência); 13.2.5.2. Item 4 - Televisor..." (BRB,
    //   Brasilia/DF, pregao 075), 21/10/2026. Sem ele, o item fica com o nome
    //   do PNCP. (Em 14 listas, de 01/10 a 21/10, so esses casos casam.)
    if (JUSTIFICATIVA_NO_LUGAR.test(it[6])) { it[6] = ''; continue; }
    it[6] = cortaOrcamento(it[6]);
    // a quantidade da linha na frente: "60 Bebedouro - purificador de coluna, ..."
    // (Alegrete/RS, planilha "QTD DESCRICAO UN VALOR")
    const qtdFrente = String(Math.round(+it[2] || 0));
    if (+it[2] > 0 && it[6].startsWith(qtdFrente + ' ') && /^[A-ZÀ-Ú]/.test(it[6].slice(qtdFrente.length + 1))) it[6] = it[6].slice(qtdFrente.length + 1);
    // o cabecalho da folha do orgao no meio da celula: "... funcao freezer,
    // Municipio de Capanema - PR Secretaria Municipal de Familia e Evolucao Social
    // dimensoes aprox. ..." (Capanema/PR, 17/09/2026)
    const munRe = String(e[C.municipio] || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (munRe) it[6] = it[6].replace(new RegExp('\\s*(?:Prefeitura\\s+(?:Municipal\\s+)?(?:de\\s+)?|Munic[íi]pio\\s+de\\s+)' + munRe + '\\s*[-–/]\\s*' + e[C.uf]
      + '(?:\\s+Secretaria\\s+Municipal\\s+d[eao]s?\\s+(?:\\p{Lu}\\p{L}+|e|de|da|do|das|dos)(?:\\s+(?:\\p{Lu}\\p{L}+|e|de|da|do|das|dos)){0,5})?(?=\\s|$)', 'gu'), ' ')
      .replace(/\s{2,}/g, ' ').trim();
    // O mesmo timbre com o ESTADO por extenso, no meio ou no fim da celula, com
    // as colunas da linha coladas antes e o numero da folha depois (18/09/2026):
    //   "...ajuste de 5 em R$ 311,60 Estado do Rio Grande do Sul MUNICIPIO DE
    //   FORQUETINHA 33 5°C; com desligamento automatico." (Forquetinha/RS);
    //   "...garantia UN 10 55 98415-0409 | 55 98449-1068 @prefeituradesji Estado
    //   do Rio Grande do Sul MUNICIPIO DE SAO JOSE DO INHACORA minima de 12
    //   meses." (Sao Jose do Inhacora/RS);
    //   "...MANUAL DE INSTRUCOES 7,69% 1,0000 Un Municipio de Valparaiso Estado
    //   de Sao Paulo" (Valparaiso/SP).
    const est = UF_POR_EXTENSO[e[C.uf]];
    if (munRe && est) {
      // numero solto so depois da unidade ("UN 10"): antes dela pode ser dado
      // do produto ("CONJUNTO ... TAMANHO 6 10,00% 6,0000 Un")
      const colunas = '(?:\\s+(?:R\\$\\s*[\\d.]+,\\d{2}|\\d{1,3}(?:[.,]\\d+)?%|\\d+,\\d{4}|(?:UN|UND|Un|Und|UNID|Unid|CJT)\\.?(?:\\s+\\d{1,5})?(?=\\s)|P[áa]g(?:ina)?\\.?(?:\\s*\\d{1,3})?))*';
      const contato = '(?:\\s+(?:\\d{2}\\s+)?\\d{4,5}-\\d{4}(?:\\s*\\|)?)*(?:\\s+@\\S+)?';
      const munS = munRe.replace(/ +/g, '\\s+');
      const timbre = '(?:Estado\\s+d[eo]\\s+' + est + '\\s+MUNIC[ÍI]PIO\\s+DE\\s+' + munS + '|Munic[íi]pio\\s+de\\s+' + munS + '\\s+Estado\\s+d[eo]\\s+' + est + ')';
      it[6] = it[6].replace(new RegExp(colunas + contato + '\\s+' + timbre + '(?:\\s+\\d{1,3}(?=\\s))?(?=\\s|$)', 'giu'), ' ')
        // e o rodape "Sao Jose do Inhacora/RS | prefeito@...", com a unidade e a
        // quantidade da linha na frente, no meio da celula (22/09/2026)
        .replace(new RegExp('(?:\\s(?:UN|UND|Unid\\.?|Unidade)\\s+\\d{1,5})?\\s+' + munS + '\\s*/\\s*' + e[C.uf] + '\\s*\\|\\s*\\S+@\\S+', 'giu'), ' ')
        .replace(/\s{2,}/g, ' ').trim();
    }
    // o numero e o codigo BEC do item seguinte colados no fim: "... BALCAO. 110 -
    // 146244" (Valparaiso/SP, item 109)
    it[6] = it[6].replace(new RegExp('\\s+' + (+it[0] + 1) + '\\s*-\\s*\\d{5,7}$'), '')
      // e as colunas da planilha de precos que sobram no fim: "...COR: BRANCO
      // 91,67% 44,0000 Un" (percentual de desconto, quantidade e unidade)
      .replace(/(?:\s+(?:\d{1,3}(?:[.,]\d+)?%|\d+,\d{4}|UN|Un|UND|Und|UNID|Unid|Unidade|CJT|\d(?:\.\d{1,2}){3,}))+$/, '')
      // e a quantidade com a "Ultima Compra" do relatorio de precos: "... 5
      // Ultima Compra: 7/2021 - 375,0000" (Congonhal/MG), que na linha do item
      // 47 emendava o item 48 inteiro
      .replace(/\s+(?:\d[\d.]*\s+)?[ÚU]ltima\s+Compra:.*$/s, '')
      // A tabela "MATERIAL CODIGO DESCRICAO UN QTD N+1." de Congonhal/MG: o
      // codigo na frente, o "UN" da coluna no meio da celula ("TANQUE EM ACO UN
      // INOX") e a unidade, a quantidade e o numero do item seguinte no fim
      // ("... 1.400 W. UN 5 4."), quando nao o item seguinte inteiro ("UN 15 39.
      // FOGAO GAS, MAT...") ou o corpo do edital ("UN 50 A quantidade de cada
      // item foi estabelecida...") (22/09/2026).
      // So com o numero seguinte e ponto: "UN 02 Equipamento com funcionamento
      // eletrico..." (Cacapava do Sul/RS) e a continuacao da celula.
      .replace(/\s(?:UN|UND|Unid\.?|Unidade)\s+\d{1,5}\s+\d{1,3}\.(?=\s|$).*$/su, '')
      // as colunas soltas no fim: "... aplicaveis. UN 10 U de OS" (Senador
      // Firmino/MG), "... cor branca 2 5 un" (Inhumas/GO), "... 12 meses un"
      // (Brasilandia/MS)
      .replace(/\s+UN\s+\d{1,5}\s+\p{L}\s+de\s+OS$/u, '').replace(/(?:\s+\d{1,5}){0,3}\s+un$/i, '')
      // e as da EBSERH: "... Sem instalação. unidade 20 0 0 îì 0 0 0,5"
      .replace(/\s+unidade(?:\s+(?:[\d,.]+|[^\sA-Za-z0-9]{1,6}))+$/i, '').replace(/(?<=instala[çc][ãa]o\.?)\s+unidade$/i, '')
      // ... e no meio, quando a linha seguinte veio junto: "... Sem instalacao
      // Unidade 5 0 0 ñ 0 0 0,5 7 480929 155125 Ar-Condicionado, Split cassete
      // 4 vias, 60000 BTU/h..." (EBSERH Santa Maria/RS, item 6)
      .replace(/\s+unidade\s+\d{1,5}\s+\d+\s+\d+\s+\S{1,4}\s+\d+\s+\d+\s+[\d,]+\s.*$/is, '')
      // e o "Soma" da coluna de total (Pirajuba/MG), e "UNIDADE 1 a" (Viamao/RS)
      .replace(/\s+Soma$/, '').replace(/\s+UNIDADE\s+\d{1,5}\s+\p{L}$/u, '')
      // o cabecalho da tabela da folha seguinte fechando a celula: "... cor
      // 431265 29464 | 38 Item Descricao Catmat Codigo IPM Un" (Mercedes/PR)
      .replace(/(?:\s+[\d|]+)*\s(?:Item|Ordem)\s+Descri[çc][ãa]o(?:\s+[\p{L}.\-–]+){0,8}\s*$/u, '')
      // O cabecalho da tabela repetido no meio da celula, quando a folha vira:
      // "... divisoria fixa, 2 Ordem Descricao Unid. Quant. Valor Max. Unit.
      // Valor Max. Total porta, com dreno..." (Florestopolis/PR)
      // (com os codigos e a folha antes, "431265 29464 | 38 Item Descricao
      // Catmat Codigo IPM Und Qtd R$ Unit R$ Total", Mercedes/PR)
      .replace(/(?:(?:\s+\d{4,})*\s+\|\s+\d{1,3})?\s(?:Item|Ordem)\s+(?:Produto\s+-\s+)?Descri[çc][ãa]o[\s\p{L}.\-–$]{5,160}?(?:Total|m[áa]xima)(?=\s|$)/u, ' ')
      // e o "Nº Produto Descrição Técnica Quant." que a folha nova repete, com a
      // quantidade da linha na frente, no fim e no meio da celula: "...ponteiras de
      // borracha. 30 Nº Produto Descrição Técnica Quant." e "...termômetros digitais.
      // 3 Nº Produto Descrição Técnica Quant. Sistema de drenagem..." (Tiete/SP,
      // edital 82, 04/12/2026)
      .replace(/(?:\s+\d{1,5})?\s+N[º°o]\.?\s+(?:Produto|Item)\s+Descri[çc][ãa]o(?:\s+T[ée]cnica)?\s+(?:Quant|Qtde?)\s?\.?(?=\s|$)/gu, ' ').trim()
      // e o "LOTE PRODUTO / SERVIÇO UNIDADE QTDE. MÉDIA ARITMÉTICA TOTAL" da folha nova, com o
      // numero da folha e o resto do timbre na frente: "...certificação CONPET "A". 30 DA LOTE
      // PRODUTO / SERVIÇO...", "...voltagem 110V. 26 OS LOTE PRODUTO..." (Rio Azul/PR, pregao
      // 127, itens 12, 34 e 126, 07/12/2026)
      .replace(/(?:\s+\d{1,3}\s+(?:D[AEO]S?|[AO]S?|EM?|N[AO]S?))?\s+(?:LOTE|ITEM)\s+PRODUTO\s*\/\s*SERVI[ÇC]O\s+UNIDADE\s+QTDE?\.?(?:\s+M[ÉE]DIA\s+ARITM[ÉE]TICA)?(?:\s+TOTAL)?(?=\s|$)/g, ' ').trim()
      // e as colunas da linha com a do LOCAL de entrega, no meio da celula que atravessa a folha, com
      // o numero da folha depois: "...chapa galvanizada, com 2 a 3 1 R$17.478,33 EMEF FELIPE ODY 19
      // metros de comprimento" (Presidente Lucena/RS 136, itens 7 e 22, 08/12/2026). So com a
      // quantidade do proprio item; e o numero do item seguinte depois do "**" que fecha a nota
      .replace(Number.isInteger(+it[2]) && +it[2] > 0 ? new RegExp('\\s0*' + (+it[2]) + '(?:\\s+R\\$\\s*[\\d.]+,\\d{2})?\\s+(?:EMEF|EMEI|EMEB|CMEI|CEMEI|ESCOLA|CRECHE|PREFEITURA|SECRETARIA|UBS|ESF)\\s+[A-ZÀ-Ú. -]{3,60}?\\s+\\d{1,3}(?=\\s+\\p{L})', 'u') : /$^/, ' ')
      .replace(/(\*\*)\s+\d{1,3}\s*$/, '$1')
      // e a quantidade da ultima linha da tabela com o capitulo seguinte do termo:
      // "...classificação energética conforme regulamentação vigente. 10 5.
      // QUANTITATIVOS ESTIMADOS Os quantitativos máximos..." (Tiete/SP, edital 82,
      // item 94, 04/12/2026). So com a quantidade do proprio item, e com a unidade
      // que vier antes dela ("...INSTALAÇÃO INCLUSA. UNID 25 5. ALTERNATIVAS
      // DISPONÍVEIS NO MERCADO...", São José do Cedro/SC, edital 207): o "UNID"
      // sozinho no fim parecia texto cortado, e a outra copia que o "completava"
      // era a da tabela de precos, com a "Soma:" e a justificativa.
      .replace(Number.isInteger(+it[2]) && +it[2] > 0 ? new RegExp('(?:\\s+(?:UNIDADES?|Unidades?|unidades?|UNID|Unid|unid|UND|Und|und|UN|Un|un)\\.?)?\\s+0*' + (+it[2]) + '\\s+\\d{1,2}(?:\\.\\d{1,2})*\\.?\\s+[A-ZÀ-Ú]{4,}(?:,?\\s+(?:[A-ZÀ-Ú]{2,}|D[AEO]S?|E))+(?=\\s|$)[^]*$', 'u') : /$^/, '')
      // e o resto da planilha de proposta (22/10/2026): o codigo do sistema
      // "*CÓD INTERNO BETHA:" (Varginha/MG), "und 01 VALOR TOTAL" (Campo Largo/PR),
      // "UND 10 Emenda Municipal 1342/2026 ANEXO II DO" (Belo Horizonte/MG, edital
      // 109), a quantidade por extenso no meio, "144 (cento e quarenta e quatro) R$
      // R$ 83", e o "TOTAL: R$ Havendo divergência no descritivo..." com os dados
      // bancarios no fim (Cajamar/SP, edital 75)
      .replace(/\s*\*?\s*C[óÓoO][dD]\.?\s+interno\s+Betha:?[\s\d.\-/]*$/i, '')
      .replace(/\s+(?:und|UND|Und|UN|Un|unid\.?|UNID\.?)\s+\d{1,5}\s+VALOR\s+TOTAL\s*$/i, '')
      .replace(/\s+(?:UND|UN|und)\s+\d{1,5}\s+Emenda\s+Municipal\b.*$/s, '')
      .replace(/\s\d{1,5}\s+\((?:[a-zà-ú]+\s?){1,8}\)\s+R\$\s+R\$(?:\s+\d{1,3}(?=\s))?/g, ' ')
      .replace(/\s+(?:TOTAL:\s*R\$\s*)?(?:Havendo diverg[êe]ncia no descritivo|DADOS BANC[ÁA]RIOS PARA PAGAMENTO)[^]*$/i, '')
      // e as colunas da linha que o leitor do PDF intercalou no texto (27/10/2026,
      // "tem muitos editais com numeros perdidos nos descritivos"): a unidade e a
      // quantidade no meio do nome, "LIQUIDIFICADOR UNIDADE 01 INDUSTRIAL" (Nova
      // Tebas/PR), "BALANÇA PEDIÁTRICA DIGITAL. UN 8 BALANÇA..." (Presidente
      // Olegario/MG), "VENTILADOR DE COLUNA DE 50 CM Un 10,0000 Especificação:"
      // (Manhumirim/MG), "2 TORNEIRAS UND 14 IAGUA" (Betim/MG), "estrutura UNIDADE
      // 7,00 NÃO DA compacta" (Engenheiro Navarro/MG)
      .replace(/\s(?:UNIDADE|Unidade|UNID|Unid|UND|Und|UN|Un)\.?\s+\d{1,5}(?:[.,]\d{1,4})?(?:\s+N[ÃA]O(?:\s+DA)?)?\s+(?=[A-ZÀ-Ú]{3,}|[A-ZÀ-Ú][a-zà-úç]{2,}|[a-zà-ú]{3,}\s(?![\d]))(?!(?:V|W|HZ|BTU|KG|L|ML|CM|MM)\b)/g, ' ')
      // o cabecalho da folha seguinte no meio: "unidade 1 3/23 1243 - TERMO DE
      // REFERÊNCIA - ANEXO I - PREGÃO ELETRÔNICO - ... - APROVADO AD Item Descrição
      // Unid. Quant." (Areado/MG, edital 30)
      .replace(/\s(?:unidade|UNIDADE|Unidade|UN|UND)\s+\d{1,5}\s+\d{1,3}\/\d{1,3}\s+\d{3,6}\s+-\s+TERMO DE REFER[ÊE]NCIA\b[^]{0,400}?\bItem\s+Descri[çc][ãa]o\s+Unid\.?\s+Quant\.?\s/g, ' ')
      // os totais e a clausula seguinte no fim: "... COR PRETA R$ 6.802,00 17"
      // (Cocal do Sul/SC), "Monofásico TOTAL 53 R$ 598.675,97 Caso haja..."
      // (Paranavai/PR, edital 59), "... nacional. 1 4.266,67 4.266,67 7. DA
      // SUBCONTRATAÇÃO" (Ramilandia/PR), "... 1 Und Valor total R$ 25.395,20 Lote 02 –
      // ..." (Ipe/RS), "UND 50,00 ///// 204,00 219,87 ..." (pesquisa de precos,
      // Campo Alegre de Goias/GO), "VOLTAGEM 220V UNID 4.0000 LOTE" (Rio Branco do
      // Ivai/PR) e "UNIDADE 5,00 NÃO" (Engenheiro Navarro/MG)
      .replace(/\s+TOTAL\s+\d{1,5}\s+R\$\s*[\d.]+,\d{2}[^]*$/, '')
      .replace(/\s+\d{1,5}\s+(?:Und|UND|UN|Un|Unid\.?)\s+Valor\s+total\s+R\$[^]*$/i, '')
      .replace(/\s+\d{1,5}\s+\d{1,3}(?:\.\d{3})*,\d{2}\s+\d{1,3}(?:\.\d{3})*,\d{2}\s+\d{1,2}\.\s+[A-ZÀ-Ú]{2,}[^]*$/, '')
      .replace(/\s+(?:UND|UN|Und)\s+\d{1,5},\d{2}\s+\/{3,}[^]*$/, '')
      // o carimbo da assinatura digital no meio do texto, com o sobrenome de quem
      // assinou antes: "TAMANHO Noll =b5bc0e0e-06de-4724-b15b-7cd12f49f54d PÁG. 17
      // estado do Paraná DOS ANÉIS" (Ibipora/PR, edital 72)
      .replace(/(?:\s\p{Lu}\p{Ll}{1,20})?\s+=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\s+P[ÁA]G\.?\s*\d{1,3})?(?:\s+estado\s+d[eo]\s+\p{L}+(?:\s+do\s+Sul)?)?/gu, '')
      // e o carimbo de fonte sem mapa, que o PDF entrega embaralhado no meio e no
      // fim: "prateleiras tm OQ qC RMOQWKOO qC UMOTUKOO 0800-043 0061 internas",
      // "... em português tm OQ qC UWUKWR qC PMRVRKUU OV", "jc EG g9 HCLIHAEH g9
      // LCIMKAEK g9 GMCNKIAFG 0800-043 0061 1.2" (Siqueira Campos/PR, PE 53, 27/10/2026)
      // (no lugar dele, o ponto que a frase nao tinha: "... em português tm OQ qC ...
      // OU Lavadora de alta pressão" vira "... em português. Lavadora", e o corte do
      // item seguinte nao leva a frase inteira por ela estar sem ponto)
      .replace(/\s[a-z]{2}\s+[A-Z]{2}\s+[a-z][A-Z0-9]\s+[A-Z]{4,12}(?:\s+[a-z][A-Z0-9]\s+[A-Z]{4,12})+(?:\s+[A-Z]{2}(?=\s|$))?(?:\s+0800-\d{3}\s+\d{4})?(?:\s+\d{1,2}\.\d{1,2}(?=\s*$))?/g,
        (m, off, s) => !/\p{Ll}$/u.test(s.slice(0, off)) ? ' ' : /^\s*$/.test(s.slice(off + m.length)) ? '.' : /^\s*\p{Lu}/u.test(s.slice(off + m.length)) ? '. ' : ' ')      .replace(/\s+(?:UNID|UND|UN|Un|UNIDADE)\.?\s+\d{1,5}(?:[.,]\d{1,4})?(?:\s+(?:LOTE|N[ÃA]O))?\s*$/, '')
      .replace(/\s+R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}(?:\s+\d{1,4})?\s*$/, '')
      // e a virada de folha seguida do cabecalho do orgao e de uma clausula do
      // edital, no lugar da continuacao: "... quadro de portas ‖‖ ESTADO DE SANTA
      // CATARINA Câmara de Vereadores de Itajaí ... Página 13. FORMAS E CRITÉRIOS DE
      // SELEÇÃO DO FORNECEDOR 13.1. ..." (Itajai/SC, edital 6)
      .replace(/\s*‖‖(?:(?!‖‖)[^]){0,500}?\b\d{1,2}\.\s+[A-ZÀ-ÚÇ]{4,}(?:\s+[A-ZÀ-ÚÇ]{1,}){2,}[^]*$/, '')
      // e no fim: a numeracao do subitem seguinte, "Voltagem: 110 V; 1.2.7 Item 7"
      // (Maringa/PR, edital 239), e a silaba que abre o rodape, "... garantia minima
      // de 12 meses. DA" (Chapadao do Ceu/GO, edital 95), 27/10/2026
      .replace(/\s+\d{1,2}(?:\.\d{1,2}){1,3}\.?\s+Item\s+\d{1,3}\s*$/, '')
      // a tabela "LOTE N ITEM n Nome NOME: especificacao" da Prefeitura de Sao
      // Paulo (Pessoa com Deficiencia, edital 71, 27/10/2026): o comeco da linha
      // seguinte no fim, "... São Paulo. LOTE 3 ITEM", "... Manual de instruções
      // ITEM", "... ITEM 5 Telefone APARELHO DE TELEFONE:", "... Descrição", e o
      // rodape do SEI no meio, "22/10/2026, 07:58 SEI/PMSP - 167398818 -
      // Especificação Técnica https://sei.prefeitura.sp.gov.br/... 2/9"
      .replace(/\s\d{2}\/\d{2}\/\d{4},\s\d{2}:\d{2}\sSEI\/[A-Z]{2,8}\s-\s\d{5,12}\s-\s[^]{0,80}?https?:\/\/\S+(?:\s\d{1,3}\/\d{1,3})?/g, ' ')
      .replace(/\s+(?:LOTE\s+\d{1,3}\s+)?ITEM(?:\s+\d{1,3}\s+[A-ZÀ-Ú][^.]{0,120})?$/, '')
      .replace(/\s+Descri[çc][ãa]o$/, '')
      // a planilha de proposta da Saude de Sao Paulo: "Fogão 4 bocas – Branco – com
      // acendimento automático – Cap. 50 L 07 (Unid.) Valor que será considerado
      // para fins de negociação no sistema." (dispensa 1026, 27/10/2026); e a secao
      // seguinte no fim, "... oscilação horizontal automática. 2. JUSTIFICATIVA"
      // (Bambui/MG, edital 42)
      .replace(/\s+\d{1,5}\s+\((?:Unid|Un|Unidade|P[çc]|Cx|Kit)\.?\)\s+Valor que ser[áa] considerado[^]*$/i, '')
      .replace(/\s+\d{1,2}(?:\.\d{1,2})?\.?\s+(?:DA\s+)?JUSTIFICATIVA(?:\s+DA\s+CONTRATA[ÇC][ÃA]O)?$/, '')
      .replace(/([.;])\s+[A-ZÀ-Ú]{1,3}$/, '$1')
      // e a letra que abre a frase seguinte, colada no ponto: "...ficha tecnica
      // oficial do fabricante.O" (Januaria/MG, "O licitante vencedor devera...")
      .replace(/([.;])\s?[A-ZÀ-Ú]$/, '$1');
    // E as letras de fonte sem mapa no fim, que o PDF entrega embaralhadas: "...
    // manual de instruções em português tm OQ qC SURKVX qC XQVKTW OU" (Siqueira
    // Campos/PR, PE 53, item 5). Quatro palavras curtas ou mais no fim, das quais
    // pelo menos duas sem cara de palavra (minuscula seguida de maiuscula, ou
    // quatro maiusculas sem vogal), 27/10/2026.
    {
      const m = /(?:\s+[A-Za-z]{1,7}){4,}$/.exec(it[6]);
      if (m) {
        const toks = m[0].trim().split(/\s+/);
        const estranhas = toks.filter(w => /^[a-z]+[A-Z]/.test(w) || (/^[A-Z]{4,}$/.test(w) && (w.match(/[AEIOU]/g) || []).length <= 1)).length;
        // (fecha a frase: sem o ponto, o corte de frase aberta la adiante levava
        // junto o "Produto novo, de primeiro uso, ... manual em português")
        if (estranhas >= 2) it[6] = it[6].slice(0, m.index).trim().replace(/([^.;!?)])$/, '$1.');
      }
    }
    // O nome curto da coluna na frente do nome da especificacao, que repete a
    // primeira palavra: "Bebedouro BEBEDOURO: Gabinete em aço inox...", "Geladeira
    // GELADEIRA: Duplex...", "Ventilador de Coluna VENTILADOR TORRE (PEDESTAL):..."
    // (Sao Paulo/SP, Pessoa com Deficiencia, edital 71, 27/10/2026). Fica o da
    // especificacao.
    {
      const m = /^([A-ZÀ-Ú][a-zà-úç]+(?:\s+[A-ZÀ-Ú]?[a-zà-úç]+){0,3})\s+([A-ZÀ-ÚÇ]{3,})\b/.exec(it[6]);
      if (m && normIgual(m[1].split(/\s+/)[0]) === normIgual(m[2]) && it[6].length - m[1].length >= 60) it[6] = it[6].slice(m[1].length).trim();
    }
    // O item seguinte inteiro colado no fim (22/10/2026): as colunas da linha e o
    // numero do proximo item, "... Meses. Unidade 327808 1 4 Micro-ondas Micro-ondas
    // com Capacidade..." (Sao Paulo/SP, contratacao 158), "... Nacional. 308879
    // unidade 06 11 Tanquinho - ..." (Araraquara/SP, edital 7), "... 15 VELOCIDADES
    // 6. 04 UNID FRIGOBAR, ..." (Sao Jose da Bela Vista/SP, edital 10); e, sem
    // numero, o nome do proximo item depois do ponto, com outra palavra dele logo
    // em seguida: "... Selo INMETRO. Televisor Smart TV Tecnologia do painel..."
    // (MJSP, Brasilia/DF, contratacao 48, no climatizador).
    {
      const seg = +it[0] + 1, prox = v.itens.find(y => +y[0] === seg);
      const UNI = '(?:Unidade|unidade|UNIDADE|UNID|Unid|UND|Und|und|UN|Un)\\.?';
      const m = new RegExp('\\s(?:\\d{5,7}\\s+)?' + UNI + '\\s+(?:\\d{5,7}\\s+)?\\d{1,5}\\s+0*' + seg + '\\.?\\s+(?=[A-ZÀ-Ú])|\\s0*' + seg + '\\.\\s+\\d{1,5}\\s+' + UNI + '\\s+(?=[A-ZÀ-Ú])').exec(it[6]);
      if (m && m.index >= 60 && it[6].length - m.index >= 40) it[6] = it[6].slice(0, m.index).trim();
      else if (prox) {
        const palavras = normIgual(String(prox[1])).split(/[^a-z0-9]+/).filter(Boolean);
        const atual = new Set(normIgual(String(it[1])).split(/[^a-z0-9]+/));
        // (a palavra que confirma tem de dizer algo: "Suporte a tecnologias de
        // audio" e do televisor, nao o item "Suporte De Videocassete / Televisao
        // ... para tv de 32 a 75" seguinte, Sao Paulo/SP, contratacao 158, item 6)
        const GENERICA = new Set(['tipo', 'para', 'material', 'modelo', 'marca', 'capacidade', 'voltagem', 'tensao', 'minimo', 'minima', 'sendo', 'deve', 'devera', 'quando', 'como', 'mais']);
        const confirma = w => w && w.length >= 4 && !GENERICA.has(normIgual(w)) && palavras.slice(1).includes(normIgual(w));
        if (palavras[0] && palavras[0].length >= 5 && !atual.has(palavras[0])) {
          for (const mm of it[6].matchAll(/[.;]\s+([A-ZÀ-Ú][\p{L}]+)\s+([\p{L}\d-]+)(?:\s+([\p{L}\d-]+))?/gu)) {
            if (normIgual(mm[1]) === palavras[0] && (confirma(mm[2]) || confirma(mm[3])) && mm.index >= 60 && it[6].length - mm.index >= 150) {
              it[6] = it[6].slice(0, mm.index + 1).trim();
              break;
            }
          }
        }
      }
    }
    // O preco unitario e o total da linha no meio da celula, com o numero da
    // folha depois: "...drenagem por sistema manual ou 484,84 R$ 2.424,20 44
    // automatico" (Arvorezinha/RS, item 55). So quando o primeiro valor e o
    // preco do item no PNCP: dois valores seguidos nao sao especificacao.
    if (+it[4] > 0) {
      const brl = (+it[4]).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
      const par = '\\s(?:R\\$\\s*)?' + brl.replace(/\./g, '\\.') + '\\s+R\\$\\s*\\d{1,3}(?:\\.\\d{3})*,\\d{2}';
      // no fim, leva junto o numero do item seguinte ou da folha ("... classe
      // A. 2.112,17 R$ 6.336,51 9. 2", Vista Alegre/RS)
      it[6] = it[6].replace(new RegExp(par + '[\\s\\d.]*$', 'u'), '')
        .replace(new RegExp(par + '(?:\\s+\\d{1,3}(?=\\s+\\p{Ll}))?(?=\\s)', 'u'), '')
        // e o preco sozinho no meio da frase, entre duas palavras minusculas: "com
        // 1.092,00 painel em policarbonato" (Sapiranga/RS, edital 74, item 3), 27/10/2026
        .replace(new RegExp('(?<=\\p{Ll}[,;]?\\s)' + brl.replace(/\./g, '\\.') + '\\s(?=\\p{Ll})', 'u'), '');
    }
    // a unidade e a quantidade que so ficam no fim depois de o preco sair: "...
    // VOLTAGEM 220V UNID 4.0000 R$ 3.333,44 R$ 13.333,76 LOTE" (Rio Branco do
    // Ivai/PR, item 50); e o "1 ME 1132305206" (quantidade, cota e codigo) com o
    // item seguinte depois, do edital escaneado de Betim/MG (edital 32), 27/10/2026
    // (e o numero da secao seguinte, "Balança digital 40kg Unidade 9 2." de
    // "Unidade 9 R$ 1.516,33 2. Fundamentação", Balneario Pinhal/RS, edital 38; e o
    // comeco da linha seguinte com a cota, "... VOLTAGEM: 220 V. 200 EXCLUSIVOS
    // ME/EPP/MEI 4", Castro/PR, edital 157, itens 199 e 200, 27/10/2026)
    it[6] = it[6].replace(/\s+(?:UNID|UND|UN|Un|Unidade|UNIDADE)\.?\s+\d{1,5}(?:[.,]\d{1,4})?(?:\s+(?:LOTE|N[ÃA]O|\d{1,2}\.))?\s*$/, '')
      .replace(/\s\d{1,5}\s+(?:ME|EPP|ME\/EPP|AMPLA)\s+\d{6,12}(?:\s[^]*)?$/, '')
      .replace(/\s\d{1,5}\s+(?:ME|EPP|ME\/EPP|AMPLA)\s*$/, '')
      .replace(/\s\d{1,5}\s+(?:EXCLUSIVOS?\s+ME\/EPP(?:\/MEI)?|COTA\s+(?:ME\/EPP(?:\/MEI)?|RESERVADA|PRINCIPAL)|AMPLA\s+CONCORR[ÊE]NCIA)(?:\s+\d{1,6}(?:[.,]\d{1,3})?)?\s*$/, '');
    // O comeco da linha seguinte que sobra no fim: "...COR BRANCA 35" (o
    // numero do item 35 em Tuneiras do Oeste/PR) e "...garantia mínima de 12
    // meses. 0045 81754" (numero e codigo em Senador Firmino/MG), 22/09/2026.
    // (so depois do ponto final: o numero solto no fim do texto costuma ser do
    // produto — "PACOTE COM 100 UNIDADES PACOTE 100", "EMAI BP 150")
    it[6] = it[6].replace(/(?<=\.)\s+\d{2,6}(?:\s+\d{2,9})+\s*$/, '');
    // A unidade que abre a celula: "UND AR-CONDICIONADO SPLIT 9.000 BTUs..."
    // (Maria Helena/PR, 23/09/2026).
    it[6] = it[6].replace(/^(?:UNID(?:ADE)?|UND|UN|PC|P[ÇC]|CX)\.?\s+(?=\p{Lu}\p{L})/u, '');
    // "Unidade" por extenso na frente da celula, vindo da coluna ao lado:
    // "Unidade Fogão de 04 bocas doméstico" (Pelotas/RS, edital 034). So sai
    // quando o que vem depois ABRE o rotulo do PNCP — senao levaria junto a
    // "Unidade condensadora", que e nome de produto.
    {
      const m = /^Unidade\s+(\p{L}{4,})/u.exec(it[6]);
      if (m && normIgual(it[1]).replace(GENERICAS, '').startsWith(normIgual(m[1]))) it[6] = it[6].slice(m[0].length - m[1].length);
    }
    // A coluna da quantidade enfiada no meio da celula: "BEBEDOURO INDUSTRIAL
    // 100 LITROS 2,00 UNI BEBEDOURO INDUSTRIAL DE 100 LITROS...", "FREEZER
    // HORIZONTAL DE 2 PORTAS 546 LITROS 6,00 UNI 3.913,89 23.483,34. Com
    // capacidade..." (Santa Amelia/PR, 22/09/2026).
    it[6] = it[6].replace(/\s+\d{1,4},\d{2}\s+UNI(?:D|DADE|DADES)?\.?(?:\s+[\d.]+,\d{2}){0,2}\.?\s+/gi, ' ');
    // e a coluna que sobra no fim: "...12000 BTUS QUENTE/FRIO 2 13 R$" (Boa
    // Vista do Burica/RS); "...COR: BRANCO 91,67% 44,0000 Un 3 - 57622"
    // (Valparaiso/SP: percentual do beneficio, quantidade, unidade e o codigo
    // do proximo item); e o codigo do material na frente, "05.1091
    // REFRIGERADOR 412 LITROS..." (Itanhaem/SP), 22/09/2026.
    it[6] = it[6].replace(/\s+(?:\d{1,4}\s+){1,3}R\$\s*$/, '')
      .replace(/\s+\d{1,3},\d{2}%\s+[\d.,]+\s+Un\.?(?:\s+\d+\s*-\s*\d+)?\s*$/i, '')
      .replace(/^\d{2}\.\d{4}\s+(?=\p{Lu})/u, '')
      // e a coluna da pesquisa de precos: "...Potência: 100/1550 W, 638859
      // Média" — codigo do catalogo e o criterio do preco (Cáceres/MT)
      .replace(/[\s,]+\d{5,7}\s+(?:M[ée]dia|Mediana)\b[\s\S]*$/, '')
      // e as colunas da unidade e da origem, que a tabela escreve depois de
      // cada item: "...garantia minima de 12 meses. | Unidade: Und | Item de
      // origem PE 27/2026: 21" (Goioxim/PR, 29/09/2026)
      .replace(/\s*\|\s*Unidade:\s*[^|]{0,20}(?:\|[\s\S]*)?$/, '')
      // o total do lote colado no ultimo item dele: "...PISO-TETO 55K BTUS S/F +
      // FRETE Total Lote 3 R$ 19.395,10" (Ipora/PR, item 8, 29/09/2026)
      .replace(/\s+Total\s+(?:do\s+)?Lote\s+\d+\s+R\$\s*[\d.,]+\s*$/i, '')
      // Glifo de icone da fonte, que o PDF devolve como letras: "TIRA MANCHAS
      // O caO ADVANCED" (Arvorezinha/RS), "RS – O O caO Capital Gaucha" (timbre
      // de Salto do Jacui/RS), 29/09/2026.
      .replace(/\s[A-Z]\s[a-z]{2,3}[A-Z](?=\s)/g, '')
      // O rodape da folha no meio da celula, ancorado no "[Digite aqui]" do
      // modelo do Word — com a quantidade da coluna ao lado, o resto do link da
      // assinatura e o timbre ate o e-mail: "...ciclo 05 /k0ikzHM92t9g7e_1_8
      // [Digite aqui] Prefeitura Municipal de Sapucaia do Sul – ... (51)
      // 3451-8021 ou 8023 – licitacoes.compras@sapucaiadosul.rs.gov.br quente e
      // frio..." (Sapucaia do Sul/RS, itens 8 e 12, 01/10/2026)
      .replace(/(?:\s+\d{1,3})?(?:\s+\/?[\w-]{8,})?\s*\[Digite aqui\][^@]{0,300}@[\w.-]+\.(?:gov|com|org)(?:\.br)?\b\s*/g, ' ')
      // e o timbre da secretaria, do estado ao telefone (Porto Belo/SC)
      .replace(CABECALHO_SECRETARIA, ' ')
      .trim();
    it[6] = tiraCabecalhoCifrado(it[6]);
    // O objeto da secao seguinte emendado no fim: "...Tensão: Bivolt Aquisição de
    // cadeiras com braço fixa e cadeira de Obeso. Cadeira universitária..."
    // (Pelotas/RS, edital 413, item 6, 29/09/2026). Depois de preposicao e parte
    // da especificacao: "SOFTWARE PARA AQUISIÇÃO DE IMAGEM".
    {
      const m = /(?<!(?:^|\s)(?:para|PARA|de|DE|da|DA|na|NA|a|A|e|E|à|À))\s(?:Aquisi[çc][ãa]o|AQUISI[ÇC][ÃA]O)\s+(?:de|DE|do|DO|da|DA)\s/.exec(it[6]);
      if (m && m.index > 60) it[6] = it[6].slice(0, m.index).trim();
    }
    // A linha ANTERIOR grudada na frente, quando a tabela abre cada linha com o
    // numero do item e os codigos: "...Tipo: Vertical 1 unidade 15 5581 633899
    // Condicionador de ar, tipo Split..." (Caxias do Sul/RS, item 15, tabela
    // "Item Codigo SAMAE CATMAT Descricao Quant. Um.", 22/09/2026). Corta tudo
    // o que vem antes do numero DESTE item.
    {
      const abre = new RegExp('(?:^|[\\s.;:])(?:[\\d.,]{1,6}\\s+)?(?:unidades?|unid|und|un|pe[çc]as?|pc|m²|m2)\\.?\\s+'
        + it[0] + '\\s+\\d{3,8}\\s+\\d{3,8}\\s+(?=\\p{Lu})', 'u');
      const m = abre.exec(it[6]);
      if (m && m.index > 0) it[6] = it[6].slice(m.index + m[0].length).trim();
    }
    // O rodape do sistema de processo e os relatorios anexos colados depois da
    // especificacao (Campo Grande/MS, 21/09/2026): "... sem lustre. 120 Total:
    // 120 Item 22 1 Un.", "... baixa. Total: 00009636 - Forno ... HASH: ebe0...
    // Juntado em 06/08/2026 por ... Relatorio de Quantitativo de Orgaos",
    // "... inox. 1 Un. 5212 - Aparelhos e Utensilios Domesticos Sim -- Item",
    // "... FECHO REFORÇADO. Observação: Valor unitário, inclusos Frete CIF"
    // (Sao Gabriel/RS, 22/09/2026).
    // Corta no primeiro deles. "Total:" so depois de numero ou ponto:
    // "Capacidade Total: 400 litros" e do produto.
    const rodape = /(?:\s+\d+|\.)\s+Total:\s+\d|\s+HASH:\s*[0-9a-f]{16}|\s+Juntado\s+em\s+\d{2}\/\d{2}\/\d{4}|\s+C[óo]digo\s+do\s+documento:|\s+Relat[óo]rio\s+de\s+(?:Quantitativo|Itens\s+com\s+Aplica)|\s+(?:UN\s+\d{1,5}\s+)?A\s+quantidade\s+de\s+cada\s+item\s+foi\s+estabelecida|\s+Valor\s+Total\s+(?:Global|R\$)|\s+VALOR\s+TOTAL\s+ESTIMADO|\s+Valor\s+[Tt]otal\s+[Ee]stimado|\s+TOTAL\s+LOTE\s+\d|\s+(?:UNID\.?\s+\d+\s+)?TOTAL\s+DO\s+LOTE|\s+(?:UNI?D?\.?\s+[\d.]+\s+)?\(COTA\s+RESERVADA|\s+Total\s+R\$\s*[\d.]+,\d{2}|\s+(?:Valor\s+)?[Ee]stimado\s+da\s+contrata[çc][ãa]o:|\s+VALOR\s+ESTIMADO\s+DA\s+CONTRATA|\s+(?:Und\s+\d+\s+)?JUSTIFICATIVA\s+(?:A|O|DA|DO|E)\s|\s\d{1,2}\.\s+N[úu]mero\s+da\s+Unidade\s+Or[çc]ament|\s+VALOR\s+TOTAL\s+(?:GLOBAL|R\$)|\s\d{1,2}(?:\.\d{1,2})?\.?\s+(?:Valor\s+(?:total\s+)?estimado|Metodologia\s+aplicada|Estimativa\s+d[oa]\s+(?:valor|pre[çc]o))|\s+\d+\s*-?\s*Un\.?\s+\d{4}\s+-\s+\p{Lu}|\s+Observa[çc][ãa]o:\s+Valor\s+unit[áa]rio/u.exec(it[6]);
    if (rodape) it[6] = it[6].slice(0, rodape.index + (rodape[0][0] === '.' ? 1 : 0)).trim();
    // A clausula da minuta do contrato depois da tabela dela: "... NA COR
    // BRANCA. 1 EM II – DO PRAZO DE VIGÊNCIA DO CONTRATO 2. Este instrumento
    // ..." (Barueri/SP, 22/09/2026). Titulo em romano com travessao e "DO/DA".
    const clausula = /(?<=\.)(?:\s+\d{1,4}(?:\s+\p{Lu}{1,3})?)?\s+[IVX]{1,5}\s*[–-]\s*D[OA]S?\s+\p{Lu}{3,}/u.exec(it[6]);
    if (clausula && clausula.index > 30) it[6] = it[6].slice(0, clausula.index).trim();
    // E o texto de OUTRO item do mesmo edital emendado: a tabela de quantidades
    // por orgao repete as descricoes em sequencia, e o "Freezer - Tipo:
    // horizontal" levava junto "Freezer - Tipo: vertical ... Lavadora ...
    // Televisor" (Campo Grande/MS, 21/09/2026). Corta onde comeca a descricao do
    // PNCP de outro item (as seis primeiras palavras, de ao menos 30 letras),
    // salvo quando ela abre igual a deste (o mesmo produto em cota reservada).
    const junta = t => normIgual(t).replace(/\s+/g, ' ').trim();
    // A comparacao e so pelas LETRAS: o PNCP de Tuneiras do Oeste/PR escreve o
    // item 35 como "GELADEIRAREFRIGERADOR FROST FREE DUPLEX 400L" e o edital
    // como "GELADEIRA/REFRIGERADOR ...", e a barra fazia o corte falhar — o
    // item 34 saia com o 35 colado no fim (22/09/2026).
    const soLetras = s => {
      const n = normIgual(s); let out = ''; const idx = [];
      for (let i = 0; i < n.length; i++) if (/[a-z0-9]/.test(n[i])) { out += n[i]; idx.push(i); }
      return { out, idx };
    };
    const alvoL = soLetras(it[6]), proprioL = soLetras(it[1]).out;
    let corte = -1;
    // (nao no texto que veio da linha entre o numero e o PRECO do proprio item:
    // tudo ali e dele, mesmo o pedaco igual ao catalogo de outro item — a linha
    // 09 de Itaberai/GO, "Ar condicionado 18 mil Btus inverter Aparelho Ar
    // Condicionado Tipo: Split, Modelo: Teto...", perdia tudo depois do nome)
    if (!it.doPreco) for (const x of v.itens) {
      if (x[0] == it[0]) continue;
      const pal = junta(x[1]).split(' ').slice(0, 6);
      if (pal.length < 6) continue;
      const pre = soLetras(pal.join(' ')).out;
      // (e nao corta pelo rotulo que o rotulo DESTE item ja contem: em
      // Timburi/SP o item 11 e "AR-CONDICIONADO TIPO SPLIT HI-WALL, CAPACIDADE
      // DE 9.000" e o 12 e "AR-CONDICIONADO 12.000 BTU AR-CONDICIONADO TIPO
      // SPLIT HI-WALL, CAPACIDADE DE 12.000" — o 12 perdia o descritivo inteiro)
      if (pre.length < 26 || proprioL.includes(pre)) continue;
      const k = alvoL.out.indexOf(pre);
      if (k <= 0) continue;
      const orig = alvoL.idx[k];
      if (orig >= 20 && (corte < 0 || orig < corte)) corte = orig;
    }
    if (corte > 0) it[6] = it[6].slice(0, corte).replace(/[\s,;:–-]+$/, '').trim();
    if (it[6].length < 30) { it[6] = ''; continue; }
    // so o cabecalho da tabela: "AR CONDICIONADO PORTA TIL 3 Unidade B)
    // ESPECIFICAÇÕES MÍNIMAS Descrição" (Braganca Paulista/SP)
    // (em maiusculas: "...as especificações mínimas estabelecidas." fecha o
    // descritivo do cutter de Juiz de Fora/MG)
    if (/ESPECIFICA[ÇC][ÕO]ES\s+M[ÍI]NIMAS(?:\s+Descri[çc][ãa]o)?\s*$/.test(it[6])) { it[6] = ''; continue; }
    // A celula que o corte pegou pelo MEIO. O item 2 de Sao Luiz Gonzaga/RS
    // (edital 51) abriu em "Portas; - Tecnologia Inverter; - 05 niveis de
    // temperatura..." — o miolo da celula do freezer horizontal do item 4 —
    // enquanto o rotulo dele e "Refrigerador Domestico".
    //
    // Quando o descritivo abre com UMA palavra e ponto-e-virgula, essa palavra
    // e o nome do produto: "Freezer; Horizontal; 2 Portas", "Liquidificador;
    // Tipo Industrial", "Longarina; Modelo: Cadeira". Se ela nao estiver na
    // cabeca do rotulo do PNCP, o corte comecou no meio da frase do vizinho e
    // este item nao tem descritivo — melhor nenhum que o do produto errado.
    {
      const m = /^(\p{L}+);/u.exec(it[6]);
      if (m && !normIgual(it[1]).replace(GENERICAS, '').split(/[^a-z0-9]+/).slice(0, 3).includes(normIgual(m[1]))) { it[6] = ''; continue; }
    }
    // O cabecalho do modelo de proposta, que a celula do ULTIMO item da tabela
    // alcanca quando nao ha proximo item para fecha-la: "FREEZER VERTICAL
    // Especificacao abaixo. UNIDADE 15 SERVICOS No CODIGO MATERIAL UNID. DE
    // MEDIDA QTDE. VALOR UNITARIO TOTAL TOTAL QUALIFICACAO TECNICA Conforme
    // anexo I DA PARTICIPACAO POR CONSORCIO..." (Sao Jose do Rio Preto/SP,
    // 23/09/2026). Corta no cabecalho; o que sobra e so uma remissao ao anexo,
    // que nao descreve produto nenhum, e sai inteiro — nenhum descritivo e
    // melhor que um errado.
    it[6] = it[6].replace(/\s+N[ºo°.]?\s*C[ÓO]DIGO\s+MATERIAL\b[\s\S]*$/i, '').trim();
    if (it[6].length < 120 && /(?:especifica[çc][ãa]o|especifica[çc][õo]es|descri[çc][ãa]o)\s+(?:abaixo|anexa|em anexo|no anexo|conforme(?:\s+o)?\s+anexo|segue)\b/i.test(it[6])) { it[6] = ''; continue; }
    // O descritivo que ABRE com a descricao de outro item, bem mais parecido com
    // ela do que com a deste: o item 5 de Campo Grande/MS e "Bebedouro - Tipo:
    // industrial; Material: aco inox; Sistema de filtragem: com carvao" e
    // recebia "Bebedouro - Tipo: industrial; Material: aco inox 430; Acompanha:
    // 4 torneiras", que e o item 8 (21/09/2026). Nenhum e melhor que o errado.
    // So letras e numeros: "18.000 BTU/H.:" e "18.000 BTU/H." sao o mesmo (Quarai/RS).
    const comum = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
    const letras = t => normIgual(t).replace(/[^a-z0-9]/g, '');
    const abre = letras(it[6]).slice(0, 250), meu = comum(abre, letras(it[1]));
    if (v.itens.some(x => x[0] != it[0] && comum(abre, letras(x[1])) >= Math.max(35, meu + 12))) { it[6] = ''; continue; }
    // as colunas da tabela de quantidades por orgao no meio da especificacao:
    // "Material: tem 20 1 Un metal; ... 3 pas; 0 0 0 0 140. Velocidade: 3"
    if (/(?:^|\s)(?:0\s+){3,}\d/.test(it[6])) { it[6] = ''; continue; }
    // e a unidade com as quantidades no fim: "... 127/220 V. 1-Un. 1.949 489"
    it[6] = it[6].replace(/\s+\d+\s*-\s*Un\.?(?:\s+[\d.,]+)*$/, '');
    // A unidade e as quantidades das colunas de cota no fim da celula:
    // "...acompanhado de cavalete como suporte UNID 01 5 5" (Silvania/GO,
    // edital 74).
    it[6] = it[6].replace(/\s+(?:UNIDADES?|UNID|UND|UN)\.?\s+\d{1,4}(?:\s+\d{1,4}){1,3}\s*$/i, '');
    // a coluna da unidade depois de dois-pontos, com o que a folha trouxe
    // junto: "ALTURA MÍNIMA 1,20 : unidade 4 ISTÊNCIA SOCIAL assistencia...",
    // "PROFUNDIDADE 39,80CM:" (Jaíba/MG); e unidade, quantidade, lote e o
    // rotulo da coluna do item: "(EM INOX) Unidade 2 LOTE 011 Item" (Três
    // Lagoas/MS), 22/09/2026
    it[6] = it[6].replace(/\s*:\s*unidade\s+\d+\b[\s\S]*$/i, '').replace(/\s*:$/, '')
      .replace(/\s+Unidade\s+[\d.,]+\s+LOTE(?:\s+\d{1,4})?\s+Item\b[\s\S]*$/i, '');
    // (e o codigo do material na frente, com o "UN" que a coluna enfia no meio)
    // (aqui ainda sem o espaco que a revisao ortografica poe: "MATERIAL27740")
    if (/^MATERIAL\s*\d{4,6}\s+\p{Lu}/u.test(it[6])) it[6] = it[6].replace(/^MATERIAL\s*\d{4,6}\s+/, '').replace(/(?<=[\p{L}\d.,])\s+UN\s+(?=\p{Lu})/u, ' ');
    // o que o SIAFISICO poe antes da especificacao: "FORNECIMENTO (SIAFISICO)
    // QUANTIDADE 01 6502113 - Especificacao Tecnica: Ventilador de Parede; ..."
    // (Secretaria da Saude de SP, pregao 11)
    it[6] = it[6].replace(/^FORNECIMENTO\s*\(SIAF[IÍ]SICO\)[^:]{0,60}?Especifica[çc][ãa]o\s+T[ée]cnica:\s*/i, '');
    // O GRAU que o PDF perdeu e entregou como interrogacao: "Temperatura do
    // Forno: 270? Tipo de Porta" (Conceicao das Alagoas/MG, 24/09/2026). So
    // depois de numero e antes de espaco — "3 x 10?¹ Pa" e outro sinal perdido,
    // e "tem garantia?" e pergunta de verdade.
    it[6] = it[6].replace(/(?<=\d)\?(?=\s|$)/g, '°');
    // O quadro-resumo do aviso de contratacao direta, que a celula do ultimo
    // item alcanca por nao ter um proximo para fecha-la: "...Tamanho:
    // 68x42x125cm. VALOR ESTIMADO - ART. 18, § 1º, VI, Lei 14.133/2021 R$
    // 62.254,67 ... Menor Preço por Item" (Torrinha/SP, 23/09/2026).
    it[6] = it[6].replace(/\s*VALOR\s+ESTIMADO\s*[-–]\s*ART\.\s*18[\s\S]*$/i, '');
    // A pesquisa de precos colada depois da especificacao, com o edital de
    // OUTRO municipio dentro: "...Luz indicadora de func Preço (Compras
    // Governamentais) 1: MUNICÍPIO DE BALNEÁRIO RINCÃO / 01 - objeto: ..."
    // (Tenente Portela/RS, 23/09/2026).
    it[6] = it[6].replace(/\s*Pre[çc]o\s*\(Compras\s+Governamentais\)[\s\S]*$/i, '');
    // O rodape com o telefone e a folha, e o cabecalho da folha seguinte, no
    // meio da frase: "Controle de 1.150,00 2 UN 2.300,00 Telefone ou Whatsapp –
    // - PÁG. 20 DE 32. Pregão Eletrônico 141/2026 - Processo 702/2026 Abertura
    // na Terça-Feira, 06 de outubro de 2026, às 09:30 Temperatura: Ajustável..."
    // (Ijui/RS, 23/09/2026).
    it[6] = it[6].replace(/\s*Telefone\s+ou\s+Whatsapp[\s\S]{0,260}?\s[àa]s\s+\d{1,2}[:h]\d{2}\s*/gi, ' ');
    // O fim da celula repetido pela virada de folha: o PDF de Pirajuba/MG
    // redesenha na folha seguinte "(LÍQUIDO) 1/4 POL CÓDIGO EAN ... INSTALADO
    // POR REDE AUTORIZADA.", e o descritivo saia com a metade final duas vezes.
    // Sai a repeticao quando TODO o resto ja esta antes, sem contar espaco
    // ("PROFUNDIDAD E", "CLASSIFICAÇÃ O" da segunda copia).
    it[6] = tiraRepeticao(it[6]);
    // Frase cortada no meio: "...Os equipamentos instalados atualmente deverão
    // ser desinstalados pela" (Palmeiras de Goiás/GO), quando o edital segue com
    // "contratada e devolvidos...". Volta ao ultimo ponto, se ele guarda a
    // maior parte do texto; o resto e a clausula de instalacao, nao o produto.
    if (it[6].length > 200 && !/[.;:!?)"”»]$/.test(it[6])) {
      const plano = secoesPlano || (secoesPlano = secoes.replace(/\s+/g, ' '));
      const fim = it[6].slice(-40);
      const p = it[6].lastIndexOf('. ');
      const continua = k => {
        // (a unidade minuscula da coluna seguinte nao e continuacao: "...Ideal
        // para uso domestico e escritorio un 200,00", Sao Valerio do Sul/RS)
        const depois = plano.slice(k + fim.length, k + fim.length + 24);
        // (nem o cabecalho cifrado da tabela, que tambem vem em minusculas:
        // "...* GARANTIA TOTAL MINIMA 1 ANO upubmAftujnbepAA", Firminopolis/GO)
        const cifrado = achaCifrado(plano.slice(k + fim.length, k + fim.length + 120));
        return /^ [a-zà-ÿ]/.test(depois) && !/^ (?:un|und|unid|pc|p[çc]|cx|kit|cj|cjt|par|jg|pct)\.?\s+[\d.,]/.test(depois)
          && !(cifrado >= 0 && cifrado <= 3);
      };
      // A vez em que o fim aparece no edital DENTRO DESTE ITEM: "...12 (doze)
      // meses contra defeitos de fabricacao" se repete pelo termo da UFSM (Santa
      // Maria/RS, edital 140, item 69, 09/10/2026), e a primeira vez, de outro
      // item, seguia "a contar da data de recebimento" — o moedor de carne
      // perdia a garantia, que no item dele vem sem ponto e antes de "Unidade
      // 895,05". Os ultimos 120 caracteres levam junto o texto de antes, que e
      // do item; achados mais de uma vez (itens iguais), todos tem de continuar.
      const onde = [];
      const chave = it[6].slice(-120);
      for (let k = plano.indexOf(chave); k >= 0 && onde.length < 50; k = plano.indexOf(chave, k + 1)) onde.push(k + chave.length - fim.length);
      if (!onde.length) for (let k = plano.indexOf(fim); k >= 0 && onde.length < 50; k = plano.indexOf(fim, k + 1)) onde.push(k);
      if (onde.length && onde.every(continua) && p > it[6].length * 0.6)
        it[6] = it[6].slice(0, p + 1);
    }
    // Celula cortada pela virada de folha que termina pendurada numa
    // preposicao: "...ralagao e processamento de alimentos, com" (Guia Lopes da
    // Laguna/MS), quando o resto ficou depois do cabecalho da folha seguinte.
    // Volta a ultima virgula ou ponto; perto do comeco, nao sobra descritivo.
    // So a minuscula: a maiuscula costuma ser sobra de coluna, como o "EM" de
    // "COPO COLETOR E PENEIRA EM IC BASE: 253500" (Minacu/GO).
    if (/(?<!\p{L})(?:com|em|de|da|do|das|dos|para|por|e|ou|no|na|nos|nas|ao|aos|sem|entre)$/u.test(it[6])) {
      const p = Math.max(it[6].lastIndexOf(', '), it[6].lastIndexOf('. '), it[6].lastIndexOf('; '));
      it[6] = p > it[6].length * 0.5 ? it[6].slice(0, it[6][p] === ',' ? p : p + 1) : '';
      if (!it[6]) continue;
    }
    if (/SUM[ÁA]RIO/i.test(it[6]) && /\.{20,}\s*\d/.test(it[6])) { it[6] = ''; continue; }
    // justificativa do Termo de Referencia no lugar da especificacao: "VENTILADOR
    // DE PAREDE - 60 CM 06 unidades As quantidades foram definidas..." (Guia
    // Lopes da Laguna/MS)
    if (/As\s+quantidades\s+foram\s+definidas|JUSTIFICATIVA\s+D[AO]\s|FUNDAMENTA[ÇC][ÃA]O\s+E\s+DESCRI/i.test(it[6])) { it[6] = ''; continue; }
    // o preambulo do pregao no lugar da especificacao: "(UMA) CÂMARA FRIA PARA
    // A FEIRA DO PRODUTOR RURAL ... 2. LOCAL, DATA, HORÁRIO PARA RECEBIMENTO
    // DOS ENVELOPES ... 2.5 INTERVALO DE LANCE: R$ 100,00" (Tres Passos/RS,
    // 23/09/2026). Diz da sessao, nao do produto.
    if (/INTERVALO\s+DE\s+LANCE|RECEBIMENTO\s+DAS\s+PROPOSTAS\s+AT[ÉE]|HOR[ÁA]RIO\s+DE\s+ABERTURA\s+DAS\s+PROPOSTAS/i.test(it[6])) { it[6] = ''; continue; }
    // a pesquisa de precos colada na especificacao: "LTDA 2.981,69 2.981,69
    // 06/08/2026 Lançado por: ...", "Metodologia Menor Valor Valor Estimado"
    // (Viçosa/MG). O que ficou antes nao da para separar com seguranca.
    if (/Lan[çc]ado\s+por:|Metodologia\s+Menor\s+Valor|Menor\s+Valor\s+Valor\s+Estimado/i.test(it[6])) { it[6] = ''; continue; }
    const btuRot = btusDe(it[1]), btuDesc = btusDe(it[6]);
    if (btuRot.size && btuDesc.size && ![...btuRot].some(b => btuDesc.has(b))) it[6] = '';
    // e o fogao de 4 bocas nao fica com o descritivo do de 6 (Viamao/RS)
    const bocaRot = bocasDe(it[1]), bocaDesc = bocasDe(String(it[6]).slice(0, 200));
    if (bocaRot.size && bocaDesc.size && ![...bocaRot].some(b => bocaDesc.has(b))) it[6] = '';
  }

  rastro('depois da limpeza por item');
  // O arquivo que nao cita nenhum produto do radar e de OUTRA licitacao: a
  // prefeitura de Marcelandia/MT publicou no pregao 31/2026 (eletrodomesticos)
  // o edital do 029/2026 (materiais pedagogicos), e o item 3 saia com uma linha
  // dele (22/09/2026). Nenhum descritivo sai de um edital assim.
  {
    const plano = normIgual(secoes);
    const radar = e[C.itens] || [];
    // (as tres primeiras palavras longas do nome, e nao so a primeira: "Aparelho Ar Condicionado tipo:
    // split..." no PNCP e "Ar-condicionado tipo Split Hi-Wall..." no termo de Caçador/SC, edital 40, que
    // nao escreve "aparelho" em lugar nenhum — o item ficava com o texto do PNCP, 11/12/2026)
    const cita = radar.some(r => normIgual(r[3]).split(/[^a-z0-9]+/).filter(x => x.length >= 5).slice(0, 3).some(w => plano.includes(w)));
    // (so sem planilha de itens: em Juiz de Fora/MG os descritivos vem do .xlsx)
    if (!v.planilha && radar.length && plano.length > 8000 && !cita) for (const it of v.itens) it[6] = '';
  }
  // O item que ficou sem nada e que o edital descreve com o MESMO texto do
  // PNCP, seguido do preco dele: "61 910.001.078 FOGAO A GÁS, 4 BOCAS, 127V,
  // FORNO AUTOLIMPANTE, IGNIÇÃO AUTOMÁTICO, COM PÉS. UN 3, 680,25" (Pongaí/SP),
  // "06 37.1407 Bebedouro/ Purificador Refrigerado ... 3 R$1.375,7033"
  // (Parapuã/SP). A escolha la em cima recusa a celula que so repete o rotulo —
  // em Guia Lopes da Laguna/MS ela tomava o lugar da especificacao inteira —,
  // mas quando nada mais sobrou, o descritivo do edital e esse mesmo. Entre o
  // texto e o preco so pode haver unidade, quantidade e codigo: se o edital
  // continua a descricao, a celula e maior que o rotulo e nao e este caso
  // (22/09/2026).
  {
    const radar = new Set((e[C.itens] || []).map(r => r[5]));
    const plano = normIgual(secoes);
    const SO_COLUNAS = /^(?:[\s\d.,;:()\/$|-]|r\$|\b(?:un|und|unid|unidade|unidades|pc|pca|peca|cx|kit|jg|par|pct)\b)*$/;
    for (const it of plano.length === secoes.length ? v.itens : []) {
      if (it[6] || !radar.has(it[0]) || String(it[1]).length < 25) continue;
      const toks = normIgual(it[1]).split(/[^a-z0-9]+/).filter(Boolean);
      if (toks.length < 4) continue;
      // (o preco com quatro casas tambem: "R$3.082,6697" para os 3.082,67 do
      // PNCP, Parapuã/SP — confere ate a primeira casa)
      const [int, dec] = (+it[4]).toFixed(2).split('.');
      const precos = [int.replace(/\B(?=(\d{3})+(?!\d))/g, '.'), int].map(p => p.replace(/\./g, '\\.') + ',' + dec[0] + '\\d');
      const re = new RegExp('(?<![a-z0-9])' + toks.join('[^a-z0-9]{1,6}') + '(?![a-z0-9])', 'g');
      for (const m of plano.matchAll(re)) {
        let fim = m.index + m[0].length;
        // o parentese e o ponto que fecham o rotulo: "CAFETEIRA ELÉTRICA -
        // GRANDE (127V)" (Três Lagoas/MS)
        const abertos = (m[0].match(/\(/g) || []).length - (m[0].match(/\)/g) || []).length;
        if (abertos > 0 && secoes[fim] === ')') fim++;
        if (/\.\s*$/.test(it[1]) && secoes[fim] === '.') fim++;
        const depois = plano.slice(fim, fim + 70);
        const k = Math.min(...precos.map(p => { const x = depois.search(new RegExp('(?<![\\d.,])' + p)); return x < 0 ? 1e9 : x; }));
        if (k === 1e9 || !SO_COLUNAS.test(depois.slice(0, k))) continue;
        it[6] = secoes.slice(m.index, fim).trim();
        break;
      }
    }
  }
  // Por ultimo, o erro de digitacao e a palavra colada que vieram do proprio
  // edital: "na cor brnca", "Atraves Dechave Seletora". Ver ortografia.mjs.
  // A CABECA PERDIDA: o recorte comecou DEPOIS do nome do produto. Em Santa
  // Maria/RS o item 39 saiu "CAPACIDADE 340 LITROS, DUPLEX 2 PORTAS..." e a
  // palavra "GELADEIRA," estava onze caracteres atras; no item 12 o corte caiu
  // dentro de "CARACTERISTICAS ADICIONAIS: 12 VELOCIDADES", porque o "12"
  // tambem e o numero do item.
  //
  // A recuperacao volta ate a FRONTEIRA DA LINHA da tabela — o codigo CATMAT de
  // cinco a nove digitos, ou o preco — e traz o que vier dali em diante. Assim
  // nao invade a linha anterior, que e o item de cima. A que ja existe la em
  // cima resolve outro caso: quando o descritivo e um pedaco final do ROTULO do
  // PNCP; esta aqui olha o texto do edital.
  {
    const corpo = secoes;
    const FRONTEIRA = /\b\d{5,9}\b|R\$\s*[\d.,]+/g;
    // SO NOS ITENS DO RADAR. Sem esta trava a regra mexeu em tres mesas de
    // Jambeiro/SP, cujo descritivo estava certo, e colou na frente texto de
    // outras linhas ("pressao 2,8kPa UN 2 17 Gaveteiro... 18 Liquidificador"):
    // a cabeca "nomeava produto da casa", so que era o liquidificador do item
    // seguinte. Mesa nao e produto da casa e nao tinha nada a recuperar.
    const doRadar = new Set((e[C.itens] || []).map(x => String(x[5])));
    const corpoN = normIgual(corpo);
    for (const it of v.itens) {
      if (!it[6] || it[9] || it[6].length < 40 || !doRadar.has(String(it[0]))) continue;
      const i = corpo.indexOf(it[6].slice(0, 45));
      // A LINHA DESTE ITEM, aberta pelo numero dele e pelos codigos de catalogo,
      // bem antes do corte: "unidade 2 22 445455 6000421 155125 Lavadora de
      // louça industrial, Detalhes Técnicos: Construída em aço inoxidável..." —
      // e o descritivo so comecava 1.300 caracteres depois, em "Temperatura
      // maquina lavar:" (Santa Maria/RS, item 22, 29/09/2026). O "maquina lavar"
      // do subtitulo enganava o teste logo abaixo ("ja diz o produto"). Com essa
      // ancora a cabeca pode ser longa: o numero do item e os codigos dizem que a
      // linha e esta; so nao pode atravessar unidade com quantidade nem preco.
      // (procurado sem acento: a ortografia ja devolveu o "máquina" que o edital
      // escreve "maquina")
      const iN = corpoN.indexOf(normIgual(it[6]).slice(0, 45));
      if (iN >= 40) {
        const antes = corpo.slice(Math.max(0, iN - 2500), iN);
        const re = new RegExp('(?:^|\\s)0*' + it[0] + '(?:\\s+\\d{5,9}){2,3}\\s+(?=\\p{Lu})', 'gu');
        let ancora = null;
        for (const m of antes.matchAll(re)) ancora = m;
        const cabeca = ancora ? antes.slice(ancora.index + ancora[0].length).trim() : '';
        if (cabeca && termoDaCategoria(normIgual(cabeca).slice(0, 80)) !== -1
            && !/\b(?:un|und|unid|unidade|cx|caixa|pc|pç|peca|par|cj)\b\s*\.?\s*\d|R\$\s*\d/i.test(cabeca)
            && !normIgual(it[6]).startsWith(normIgual(cabeca).slice(0, 25))) {
          it[6] = (cabeca + ' ' + it[6]).replace(/\s+/g, ' ').trim();
          cabecasRecuperadas++;
          continue;
        }
      }
      // ja diz o produto nos primeiros 60? entao nao ha cabeca a recuperar
      const topo = normIgual(it[6]).slice(0, 75);
      const diz = termoDaCategoria(topo);
      if (diz !== -1 && diz <= 60) continue;
      if (i < 40) continue;

      // O TEXTO DE OUTRA LINHA: o descritivo e o fim do item ANTERIOR, e o do
      // proprio item vem logo depois, aberto pelo numero dele. Em Curitiba/PR
      // (edital 367/2026) a geladeira do item 6 mostrava "ALIMENTACAO: BIVOLT OU
      // 110V. ACESSORIOS INCLUSOS: BANDEJAS, FUSIVEL DE PROTECAO..." — o fim da
      // estufa do item 5 — e o texto certo estava ali adiante: "...R$ 4.503,24
      // 6 GELADEIRA FROST FREE DUPLEX 380 A 385 LITROS. COR BRANCA. 127V...".
      // Nessa tabela o numero abre a linha e o preco a fecha, e o recorte leu
      // ao contrario.
      //
      // Troca so quando o texto seguinte comeca com o NUMERO DESTE ITEM e diz
      // produto da casa logo em seguida; vai ate o fim da linha (unidade/preco).
      {
        const fim = i + it[6].length;
        const adiante = corpo.slice(fim, fim + 700);
        const m = new RegExp('^[\\s\\S]{0,90}?\\s0*' + it[0] + '\\s+(?=\\S)').exec(adiante);
        if (m) {
          const resto = adiante.slice(m[0].length);
          const corte = /\s(?:unidade|und|unid|un)\s+\d|\sR\$\s*\d/i.exec(resto);
          let novo = (corte ? resto.slice(0, corte.index) : resto.slice(0, 500)).trim();
          // rotulo de campo pendurado no fim ("LARGURA:") e virgula solta saem
          novo = novo.replace(/[,;]?\s*[A-ZÀ-Ý ]{3,20}:\s*$/, '').replace(/[,;]\s*$/, '').trim();
          const d0 = termoDaCategoria(normIgual(novo).slice(0, 70));
          if (novo.length >= 30 && d0 !== -1 && d0 <= 40) {
            it[6] = novo;
            linhasTrocadas++;
            continue;
          }
        }
      }

      const janela = corpo.slice(Math.max(0, i - 650), i);
      // a ULTIMA fronteira antes do corte, e nao a que estiver colada nele: o
      // que vem entre ela e o corte e justamente a cabeca que se procura
      let ultima = null;
      for (const m of janela.matchAll(FRONTEIRA)) ultima = m;
      if (!ultima) continue;
      const cabeca = janela.slice(ultima.index + ultima[0].length).replace(/^[^0-9A-Za-zÀ-ÿ]+/, '');
      // So vale se a cabeca DISSER o produto, e se nao for longa demais. O teto
      // era 260 e deixava de fora o micro-ondas do item 33 de Santa Maria/RS,
      // cujo nome esta 430 caracteres atras do corte ("FORNO MICRO-ONDAS
      // CONSTRUIDO EM ACO INOXIDAVEL. CARACTERISTICAS: TRAVA E DISPOSITIVO DE
      // SEGURANCA ... POTENCIA MINIMA:" e o corte caiu em "900 (W)"). A trava
      // contra pegar a linha anterior e a fronteira — codigo CATMAT ou preco —
      // e a proibicao de atravessar "UN 12" logo abaixo, nao o tamanho.
      if (!cabeca || cabeca.length > 600 || termoDaCategoria(normIgual(cabeca)) === -1) continue;
      // A cabeca nao pode ATRAVESSAR uma linha da tabela: "UN 2 17 Gaveteiro"
      // tem unidade seguida de quantidade e do numero do item seguinte.
      if (/\b(?:un|und|unid|unidade|cx|caixa|pc|pç|peca|par|cj)\b\s*\.?\s*\d/i.test(cabeca)) continue;
      // nem repetir o que o descritivo ja diz no comeco (Caceres/MT saia com
      // "Filtro de bebedouro de agua: Filtro de bebedouro de agua: Filtro...")
      if (normIgual(it[6]).startsWith(normIgual(cabeca).slice(0, 25))) continue;
      it[6] = (cabeca + ' ' + it[6]).replace(/\s+/g, ' ').trim();
      cabecasRecuperadas++;
    }
  }

  // O RESTO PELA OUTRA COPIA (29/09/2026, "verifique os editais com
  // descritivos cortados, todos eles"). A tabela do edital corta a celula e o
  // termo de referencia do mesmo edital traz o texto inteiro: "...ALIMENTAÇÃO
  // BIVOL 4 UN R$ 2.508,13" na tabela e "...alimentação bivolt. 4 Refrigerador"
  // no termo (Timburi/SP, item 15); "...Luz indicadora de func 3 70 Unidades" na
  // lista e "...Luz indicadora de funcionamento, Base com local para
  // armazenamento do cordão elétrico, Jarra sem fio, ... metal e plástico." no
  // detalhamento do Banco de Precos (Tenente Portela/RS, item 10).
  //
  // So no descritivo com cara de cortado — sem pontuacao no fim — e so onde o
  // texto seguinte CONTINUA o dele: a mesma palavra colada, ou virgula, ou
  // minuscula. O que acaba em ponto final nao e tocado: o item vizinho de mesmo
  // comeco (os micro-ondas 32 e 33 de Santa Maria/RS) emendaria o resto dele.
  {
    const doRadar = new Set((e[C.itens] || []).map(x => String(x[5])));
    const plano = secoes.replace(/\s+/g, ' ');
    const planoN = normIgual(plano);
    const timbres = timbresDoEdital(secoes);
    const FIM_DO_RESTO = /\s(?:\d{1,5}(?:,\d+)?\s+(?:UN|UND|Und|Unid|Unidades?|UNIDADES?|UNID|PC|P[ÇC]|CX|KIT|PCT|JG|CJ)\b|R\s?\$|Relat[óo]rio gerado|Fonte:|Pre[çc]o \(|Data:|Modalidade:|CNPJ|Marca:|Item \d+:|\d{1,3}\)\s|\d+ \/ \d+\s)|\.\s+\d{1,4}\s+(?=\p{Lu})/u;
    for (const it of v.itens) {
      if (!it[6] || it[9] || !doRadar.has(String(it[0]))) continue;
      const t = it[6].replace(/\s+/g, ' ').trim();
      if (/[.;:!?)\]"”»]$/.test(t) || t.length < 40) continue;
      const cauda = normIgual(t.slice(-35));
      const noMeio = /\p{L}$/u.test(t);
      let melhor = null;
      for (let k = planoN.indexOf(cauda); k >= 0; k = planoN.indexOf(cauda, k + 1)) {
        const resto = plano.slice(k + cauda.length, k + cauda.length + 1500);
        // So a palavra cortada no meio: a continuacao por virgula ou minuscula
        // emendava a pesquisa de precos, a estimativa do contrato e o item
        // seguinte em seis itens na primeira versao (Sao Valerio do Sul/RS,
        // Minacu/GO, Caxias do Sul/RS...).
        const colada = noMeio && /^\p{L}/u.test(resto);
        if (!colada) continue;
        const f = FIM_DO_RESTO.exec(resto);
        let ext = resto.slice(0, f ? f.index + (f[0][0] === '.' ? 1 : 0) : 700);
        if (!f) { const p = ext.lastIndexOf('. '); if (p < 0) continue; ext = ext.slice(0, p + 1); }
        ext = limpaCelula(ext, timbres).replace(/\s{2,}/g, ' ');
        ext = ext.trim();
        if (!ext || TIMBRE_NO_MEIO.test(ext) || PRECO_DE_OUTRA.test(ext)) continue;
        // colada na mesma palavra ou com virgula, sem espaco; o resto, com
        if (!melhor || ext.length > melhor.ext.length) melhor = { ext, junto: colada || /^[,;]/.test(ext) };
      }
      if (melhor) {
        // a outra copia pode estar em outra caixa: "BIVOL" + "t." vira "BIVOLT."
        let ext = melhor.ext;
        if (/\p{Lu}{2}$/u.test(t)) ext = ext.replace(/^\p{L}+[^\s]*/u, w => w.toUpperCase());
        it[6] = (t + (melhor.junto ? '' : ' ') + ext).replace(/\s{2,}/g, ' ').trim();
        restosPelaCopia++;
      }
    }
    // E o cortado depois de uma palavra de LIGACAO, com a coluna da unidade
    // atras: "...UM QUEIMADOR FAMÍLIA DE 2,0 KW, COM CHAMA SIMPLES E UNI" — na
    // tabela vinha "E UNI 9 866,60 7.799,40 3.2 A contratação..." e o resto da
    // frase, "ACENDIMENTO AUTOMÁTICO TANTO NA MESA...", so depois (Guarapuava/PR,
    // PCE 136, item 7, 06/10/2026). A outra copia do item no edital continua a
    // frase: vale ate o ultimo ponto final antes do fim da celula, e entre as
    // copias a mais curta — a mais longa trazia "IMAGENS MERAMENTE
    // ILUSTRATIVAS NO TERMO DE REFERÊNCIA".
    for (const it of v.itens) {
      if (!it[6] || it[9] || !doRadar.has(String(it[0]))) continue;
      const t = it[6].replace(/\s+/g, ' ').trim().replace(/\s+(?:UNI|UND|UNID|UN)\.?$/, '');
      if (t.length < 60 || !/\s(?:e|ou|de|da|do|das|dos|com|para|em|no|na|que|sem|ao|a|o)$/i.test(t)) continue;
      const cauda = normIgual(t.slice(-35));
      let melhor = null;
      for (let k = planoN.indexOf(cauda); k >= 0; k = planoN.indexOf(cauda, k + 1)) {
        const resto = plano.slice(k + cauda.length, k + cauda.length + 1500);
        if (!/^\s\p{L}/u.test(resto)) continue;
        const f = FIM_DO_RESTO.exec(resto);
        let ext = resto.slice(0, f ? f.index : 900);
        const p = ext.lastIndexOf('. ');
        ext = (/\.\s*$/.test(ext) ? ext : p > 0 ? ext.slice(0, p + 1) : '').trim();
        ext = limpaCelula(ext, timbres).replace(/\s{2,}/g, ' ').trim();
        if (ext.length < 15 || TIMBRE_NO_MEIO.test(ext) || PRECO_DE_OUTRA.test(ext)) continue;
        // a propria copia cortada, que segue com a unidade e o preco
        if (/^(?:UNI|UND|UNID|UN)\b/.test(ext) || /\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)/.test(ext)) continue;
        if (!melhor || ext.length < melhor.length) melhor = ext;
      }
      if (melhor) { it[6] = t + ' ' + melhor; restosPelaCopia++; }
    }
    // E o item que ficou SO COM O TITULO, quando o termo de referencia traz a
    // descricao em blocos "Item N TITULO DESCRIÇÃO • ... GARANTIA • ... Item
    // N+1": "APARELHO DE AR CONDICIONADO SPLIT 9.000 BTUS - AR3-NOVO DEFINIÇÃO •"
    // e "BEBEDOURO INDUSTRIAL 25L - BB2- NOVO" (Guaíra/PR, PCE 175, itens 2 e 6,
    // 06/10/2026) — o recorte parou no titulo ou pegou a linha da tabela de precos.
    for (const it of v.itens) {
      if (!it[6] || it[9] || !doRadar.has(String(it[0])) || it[6].length > 250) continue;
      const n = +it[0];
      if (!n) continue;
      const titulo = normIgual(it[1]).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 20);
      if (titulo.length < 12) continue;
      let melhor = null;
      for (const m of plano.matchAll(new RegExp('\\bItem\\s+0*' + n + '\\s+(?=\\p{Lu})', 'gu'))) {
        const ini = m.index + m[0].length;
        const prox = new RegExp('\\sItem\\s+0*' + (n + 1) + '\\s+\\p{Lu}', 'u').exec(plano.slice(ini, ini + 6000));
        let bloco = plano.slice(ini, ini + (prox ? prox.index : 4000));
        if (!/•/.test(bloco.slice(0, 200))) continue;
        if (!normIgual(bloco.slice(0, 120)).replace(/[^a-z0-9]+/g, ' ').includes(titulo)) continue;
        if (!/\.\s*$/.test(bloco)) { const p = bloco.lastIndexOf('. '); if (p > 0) bloco = bloco.slice(0, p + 1); }
        bloco = bloco.trim();
        if (bloco.length > it[6].length + 80 && (!melhor || bloco.length > melhor.length)) melhor = bloco;
      }
      // sem o "Item N", pelo proprio titulo seguido de "DESCRIÇÃO •": "...
      // MUNICIPIO DE GUAÍRA BEBEDOURO INDUSTRIAL 25L - BB2-NOVO DESCRIÇÃO •
      // Bebedouro elétrico industrial..." (item 6), ate o "DESCRIÇÃO •" do
      // seguinte, voltando ao ultimo ponto final antes dele
      if (!melhor) {
        const chave = normIgual(it[1]).slice(0, 22);
        const MARCA = /\s(?:DESCRI[ÇC][ÃA]O|DEFINI[ÇC][ÃA]O)\s+•/;
        for (let k = planoN.indexOf(chave); k >= 0; k = planoN.indexOf(chave, k + 1)) {
          const seg = plano.slice(k, k + 5000);
          const marca = MARCA.exec(seg.slice(0, 140));
          if (!marca) continue;
          const depois = marca.index + marca[0].length;
          const prox = MARCA.exec(seg.slice(depois));
          let bloco = seg.slice(0, prox ? depois + prox.index : 4000);
          const p = bloco.lastIndexOf('. ');
          if ((prox || !/\.\s*$/.test(bloco)) && p > 0) bloco = bloco.slice(0, p + 1);
          bloco = bloco.trim();
          if (bloco.length > it[6].length + 80 && (!melhor || bloco.length > melhor.length)) melhor = bloco;
        }
      }
      if (melhor) { it[6] = melhor; linhasCompletadas++; }
    }
    // E o comeco que ficou para tras, com o descritivo abrindo pela UNIDADE da
    // medida: "Litros Especificações Técnicas: Com tecnóloga I Wave..." — na
    // tabela, "... 5.822,40 8 Microondas capacidade de 30 Litros
    // Especificações..." (Palmas/PR, edital 32, item 8). Volta o que esta entre
    // o numero do item e esse comeco.
    for (const it of v.itens) {
      if (!it[6] || it[9] || !doRadar.has(String(it[0]))) continue;
      if (!/^(?:Litros?|litros?|L|Kg|kg|BTUs?|Btus?|btus?|W|cm|mm)\b/.test(it[6])) continue;
      const n = +it[0], ini = plano.indexOf(it[6].slice(0, 40));
      if (!n || ini < 0) continue;
      const antes = plano.slice(Math.max(0, ini - 120), ini);
      const m = [...antes.matchAll(new RegExp('\\s0*' + n + '\\s+(?=\\p{Lu})', 'gu'))].pop();
      if (!m) continue;
      const cabeca = antes.slice(m.index + m[0].length).trim();
      if (cabeca.length < 5 || cabeca.length > 80 || termoDaCategoria(normIgual(cabeca)) === -1) continue;
      it[6] = cabeca + ' ' + it[6];
      cabecasRecuperadas++;
    }
    // E o NOME DO PRODUTO partido pelo recuo da marca. A tabela abre a linha com o
    // numero, a coluna do produto e a especificacao, que repete o nome: "91
    // Geladeira Duplex Refrigerador duplex frost free..." A marca, achada no
    // "Refrigerador duplex" da especificacao, recuava so ate a ultima palavra da
    // coluna, e o descritivo abria "Duplex Refrigerador duplex frost free...";
    // "Cozinha Armário de cozinha..." no item 93 (Tiete/SP, edital 82, 04/12/2026).
    // Volta o resto da coluna, entre o numero do item e o corte: ate quatro
    // palavras, sem numero, a primeira em maiuscula e nenhuma de unidade.
    for (const it of v.itens) {
      if (!it[6] || it[9] || !/^\p{Lu}/u.test(it[6])) continue;
      const n = +it[0], ini = plano.indexOf(it[6].slice(0, 40));
      if (!n || ini < 0) continue;
      const pal = '(?:\\p{Lu}\\p{Ll}+|d[aeo]s?|para|com|e)';
      const m = new RegExp('(?:^|\\s)0*' + n + '\\s+(\\p{Lu}\\p{Ll}+(?:\\s+' + pal + '){0,3})\\s*$', 'u').exec(plano.slice(Math.max(0, ini - 60), ini));
      if (!m || /\b(?:Unidades?|Und|Unid|Item|Lote|Grupo|Total|Valor)\b/i.test(m[1])) continue;
      it[6] = m[1] + ' ' + it[6];
      cabecasRecuperadas++;
    }
  }

  // O rodape do SEI no MEIO da celula, quando ela continua na folha seguinte:
  // "...todas as funcoes do aparelho. Composto Edital 31045257 SEI
  // 26.0.214124-5 / pg. 16 5 Normal de unidade evaporadora e condensadora.
  // Bivolt ou 220V." (Joinville/SC, edital 87, item 17, 13/10/2026). Com ele
  // ali, a limpeza final cortava no rodape e o descritivo acabava em
  // "Composto". Sai o rodape e as colunas que vieram junto ("5 Normal"), so
  // quando a frase continua em minuscula.
  for (const it of v.itens) if (it[6]) it[6] = it[6].replace(/\s*Edital\s+\d{6,10}\s+SEI\s+[\d.\/-]+\s*\/\s*pg\.\s*\d{1,4}(?:\s+\d{1,3}\s+(?:Normal|Exclusiv[oa]|Cota\s+(?:Principal|Reservada)))?\s+(?=[a-zà-ÿ])/g, ' ');
  rastro('antes da ortografia');
  for (const it of v.itens) if (it[6]) it[6] = revisaOrtografia(it[6]);

  // O NUMERO DA FOLHA no meio da celula, quando a especificacao passa para a
  // pagina seguinte: o rodape e as colunas de preco saem, e o numero impresso
  // no alto da folha fica sozinho no meio da frase — "CILINDRO 30CM COM
  // EXTRUSOR E 36 MOEDOR INOX 430" (Arvorezinha/RS), "REFRIGERADO, DE 27
  // BANCADA/PAREDE" (Crissiumal/RS), "TENSAO/VOLTAGEM 4 220V" (Bento
  // Goncalves/RS). Fica por ultimo: so depois que as colunas saem o numero da
  // folha aparece solto entre duas palavras.
  //
  // Quem prova que o numero nao e do produto e o rotulo do PNCP: o mesmo
  // trecho, SEM ele, esta la, e COM ele nao esta. Fora disso o numero fica —
  // "com 4 bocas" e "de 20 litros" nao passam por aqui.
  {
    const so = s => normIgual(s).replace(/[^a-z0-9]/g, '');
    const JANELA = 40;
    for (const it of v.itens) {
      if (!it[6]) continue;
      const rot = so(it[1]);
      if (rot.length < 40) continue;
      it[6] = it[6].replace(/(?<=[^\d\s])\s+(\d{1,3})\s+(?=\S)/g, (todo, num, pos, str) => {
        const antes = so(str.slice(Math.max(0, pos - JANELA), pos));
        const depois = so(str.slice(pos + todo.length, pos + todo.length + JANELA));
        if (antes.length < 12 || depois.length < 12) return todo;
        if (!rot.includes(antes + depois) || rot.includes(antes + num + depois)) return todo;
        return ' ';
      });
    }
  }

  // O LOTE pelo titulo da secao da tabela, quando nenhuma outra via o leu: o
  // edital de Renascenca/PR separa os itens em "LOTE 1 - ELETROELETRONICOS",
  // "LOTE 2 - ELETRODOMESTICOS"... e numera corrido ("03 483886 2 UN BEBEDOURO"
  // e o item 3, do lote 2), 22/09/2026. Cada item fica com o ultimo titulo de
  // lote antes do seu descritivo no texto. So com dois lotes ou mais, e so
  // quando nenhum item ja tem lote.
  if (!v.itens.some(it => it[7])) {
    const titulos = [...secoes.matchAll(/\bLOTE\s*0*(\d{1,3})\s*[-–:]\s*\p{Lu}/gu)].map(m => ({ i: m.index, n: +m[1] }));
    if (new Set(titulos.map(x => x.n)).size >= 2) {
      const radar = new Set((e[C.itens] || []).map(r => r[5]));
      for (const it of v.itens) {
        if (!it[6] || !radar.has(it[0])) continue;
        const k = secoes.indexOf(String(it[6]).slice(0, 40));
        if (k < 0) continue;
        const antes = titulos.filter(x => x.i < k).pop();
        if (antes) { it[7] = antes.n; it[8] = null; }
      }
    }
  }
  // A CONTINUACAO DEPOIS DA VIRADA DE FOLHA (13/10/2026, a pedido do usuario:
  // "cuide com quebra de pagina, pois isso pode cortar o descritivo"). A celula
  // comeca no pe de uma folha, as colunas da linha (codigo, unidade,
  // quantidade, preco) fecham a linha ali, e a especificacao continua no alto
  // da folha seguinte, depois do rodape e do cabecalho: "...atendendo as normas
  // 453611 Unidade 8 R$ 282,09 fl. 22 Campus de Sao Jose dos Campos ... Versao
  // atualizada em: 01/01/2026 vigentes de protecao contra acidentes..." (Sao
  // Jose dos Campos/SP, edital 5, item 7), "...8. Mesa de apoio para unidade 01
  // R$ 2.497,71 R$ 2.497,71 [timbre] massa 9. Haste..." (Mormaco/RS, item 4).
  // A linha pelo preco parava nas colunas. Junta a continuacao quando: logo
  // depois do fim do descritivo vem o PRECO DO PROPRIO ITEM (a prova de que e a
  // linha dele), depois uma virada de folha (o timbre do edital ou a marca da
  // pagina), e a continuacao abre em minuscula e termina no item seguinte
  // (numero e nome dele) ou numa clausula ("1.1.1."). Sem fim claro, nada.
  {
    const timbresAqui = timbresDoEdital(secoes);
    const plano = secoes.replace(/\s+/g, ' ');
    const planoN = normIgual(plano);
    const ord = [...v.itens].sort((a, b) => a[0] - b[0]);
    const radar = new Set((e[C.itens] || []).filter(r => r[0] !== 'LT' && r[0] !== 'ED').map(r => r[5]));
    const UNIDADE = '(?:UN|UND|Und|und|Un|un|UNID\\.?|Unid\\.?|unid\\.?|Unidade|UNIDADE|unidade|PC|PÇ|CX|KIT|Kit|CJ|JG|PAR)';
    // (e a natureza da despesa antes da unidade: "...60Hz. Etiqueta 4.4.9.0.52.12 Unidade 10.330,0000",
    // UFSM, Santa Maria/RS, edital 45, 13/11/2026 — sem ela, o codigo ia para dentro do descritivo)
    const COLUNAS = new RegExp('(?:\\s+\\d(?:\\.\\d{1,2}){3,6})?(?:\\s+\\d{4,7}(?:-\\d)?)*(?:\\s+' + UNIDADE + '\\.?)?(?:\\s+\\d{1,6}(?:,\\d{1,4})?)?(?:\\s+' + UNIDADE + '\\.?)?\\s*(?:R\\$\\s*)?$');
    // (o "N/M" solto nao e a voltagem: "Bivolt (127/220V)" no meio da continuacao
    // de Ressaquinha/MG, edital 24, item 54, passava por marca de folha, 21/10/2026)
    const MARCA_DE_FOLHA = /(?:P[áa]gina|p[áa]g\.|\bpg\.|\bfl\.|\bfolha)\s*\d{1,4}(?:\s*(?:de|\/|\|)\s*\d{1,4})?|‖‖|(?<![\d,./(])\d{1,3}\s*\/\s*\d{1,3}(?![\d,./]|\s*[Vv](?![a-z]))/i;
    const letras = s => normIgual(s).replace(/[^a-z]/g, '');
    // o cabecalho que o timbresDoEdital nao aprendeu: trechos de seis palavras
    // que se repetem em quatro folhas ou mais ("Campus de Sao Jose dos Campos
    // Administracao Publica do Estado de Sao Paulo Minuta padronizada...")
    let repetidas = null;
    const repetida = () => {
      if (repetidas) return repetidas;
      const w = planoN.split(' '), conta = new Map();
      for (let i = 0; i + 6 <= w.length; i++) { const k = w.slice(i, i + 6).join(' '); conta.set(k, (conta.get(k) || 0) + 1); }
      return (repetidas = new Set([...conta].filter(([k, c]) => c >= 4 && k.length >= 25).map(([k]) => k)));
    };
    let compacto = null;
    for (let i = 0; i < ord.length; i++) {
      const it = ord[i], prox = ord[i + 1];
      if (!radar.has(it[0]) || !it[6] || it[9] || !(+it[4] > 0)) continue;
      // so o descritivo que para no meio da frase: o que fecha em ponto ja
      // terminou, e o que vem depois da folha e outra coisa (13/10/2026: em
      // Tupancireta, Planalto, Inhumas e Guarapuava a "continuacao" era o
      // item seguinte). O numero de lista no fim ("...quadrada 8.") nao fecha.
      // (O que fecha em PONTO passa, com travas: a frase seguinte da folha nova, em
      // maiuscula, que nao e o nome de item nenhum, que termina no nome do item seguinte
      // e que nao cita produto da casa — "...carambolas em poliestireno resistente. Und 1
      // R$ 388,00 [folha] Deve acompanhar 2 carambolas, ... Produto novo. QM Impressora
      // multifuncional..." (Altonia/PR, edital 52, item 1; usuario, 30/10/2026: "descritivos
      // cortados").)
      const fechou = /[.;!?)]\s*$/.test(String(it[6]).trim().replace(/\s\d{1,2}\.$/, ''));
      if (fechou && !/\.\s*$/.test(String(it[6]).trim())) continue;
      const fimN = normIgual(String(it[6]).replace(/\s+/g, ' ')).slice(-40);
      if (fimN.length < 25) continue;
      const [pInt, pCent] = (+it[4]).toFixed(2).split('.');
      const rePreco = new RegExp('(?<![\\d.,])' + pInt.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + pCent + '(?:\\d{2})?(?![\\d,])');
      let junta = null;
      // DEPURA_FOLHA="caminho#numero" mostra por onde a costura deste item passou
      const dbg = process.env.DEPURA_FOLHA === e[C.path] + '#' + it[0] ? (...a) => console.error('FOLHA', ...a) : () => {};
      dbg('fim do descritivo', JSON.stringify(fimN), planoN.indexOf(fimN));
      // onde o fim do descritivo acaba no texto: igual, ou so pelas letras e numeros,
      // que a limpeza poe espaco depois dos dois-pontos e junta a palavra partida — o
      // fogao de Pinhao/PR (edital 53, item 12) fica "ACABAMENTO DO FORNO: LIMPA" e o
      // edital tem "FORNO:LIMPA", "DU- PLA" (usuario, 29/10/2026: "descritivo cortado")
      const fins = [];
      for (let k = planoN.indexOf(fimN); k >= 0; k = planoN.indexOf(fimN, k + 1)) fins.push(k + fimN.length);
      if (!fins.length) {
        if (!compacto) { compacto = { s: '', pos: [] }; for (let q = 0; q < planoN.length; q++) if (/[a-z0-9]/.test(planoN[q])) { compacto.s += planoN[q]; compacto.pos.push(q); } }
        const fimC = fimN.replace(/[^a-z0-9]/g, '');
        if (fimC.length >= 20) for (let k = compacto.s.indexOf(fimC); k >= 0; k = compacto.s.indexOf(fimC, k + 1)) fins.push(compacto.pos[k + fimC.length - 1] + 1);
        dbg('pelas letras', JSON.stringify(fimC), fins);
      }
      for (const ondeAcaba of fins) {
        if (junta) break;
        const trecho = plano.slice(ondeAcaba, ondeAcaba + 3500);
        // 1. o resto da linha de cima e as colunas, com o preco deste item
        const mp = rePreco.exec(trecho);
        if (!mp || mp.index > 260) continue;
        const antes = trecho.slice(0, mp.index);
        const col = COLUNAS.exec(antes);
        const solto = antes.slice(0, col.index).trim();
        if (solto.length > 160 || /\d,\d{2}/.test(solto) || /\b\d{5,7}\b/.test(solto)
          || new RegExp('(?:^|\\s)' + UNIDADE + '(?:\\s|$)').test(solto)) continue;
        let j = mp.index + mp[0].length;
        const tot = /^\s+(?:R\$\s*)?[\d.]*\d,\d{2,4}(?![\d,])/.exec(trecho.slice(j));
        if (tot) j += tot[0].length;
        // 2. a virada de folha: o timbre do edital ou a marca da pagina
        const depois = trecho.slice(j, j + 900);
        let semTimbre = tiraTimbre(depois, timbresAqui).replace(/\s+/g, ' ').trim();
        const tirouTimbre = semTimbre.length < depois.replace(/\s+/g, ' ').trim().length - 30;
        // (os campos em branco da proposta, "_______ _______", antes da virada)
        semTimbre = semTimbre.replace(/^(?:_{3,}\s*)+/, '');
        // a continuacao comeca depois da ULTIMA marca de folha (ou logo depois
        // do timbre tirado)...
        let p = -1, cabecalhoDaTabela = false;
        for (const m of semTimbre.slice(0, 700).matchAll(new RegExp(MARCA_DE_FOLHA.source, 'gi'))) p = m.index + m[0].length;
        if (p < 0) {
          // ...ou, sem marca nem timbre com endereco, depois do cabecalho que o anexo repete no alto
          // de cada folha — o orgao e a linha de titulos da tabela: "UNIVERSIDADE FEDERAL DE SANTA
          // MARIA - UFSM 95591764000105 Anexo ao Termo de Referência Item Especificação Nat. Despesa
          // Catálogo Unidade Preço Máximo Quantidade Preço Unitário Preço Total" (UFSM, Santa Maria/RS,
          // edital 45, itens 5, 10 e 17, que paravam em "normalmente", "Etiqueta" e "Garantia";
          // usuario, 13/11/2026: "ficou cortado")
          if (!tirouTimbre) {
            const w6 = normIgual(semTimbre).split(' ').slice(0, 6).join(' ');
            const fimCab = /\b(?:Pre[çc]o|PRE[ÇC]O|Valor|VALOR)\s+(?:Total|TOTAL)\b(?:\s*\(R\$\))?/.exec(semTimbre.slice(0, 400));
            if (!fimCab || !repetida().has(w6) || !MARCA_DE_TIMBRE.test(semTimbre.slice(0, fimCab.index))) continue;
            p = fimCab.index + fimCab[0].length;
            cabecalhoDaTabela = true;
          } else p = 0;
        }
        // e o rodape com endereco, fone e CNPJ logo depois da marca: "Página 27
        // de 60 Secretaria Municipal de Administração – Departamento de
        // Licitações Rua São Paulo, 80. CEP 84350-000. Ortigueira/PR. FONE:
        // 32771388 CNPJ 77.721.363/0001-40 Sistema de Ar Forçado.-..."
        // (Ortigueira/PR, edital 99, item 4, 20/10/2026)
        {
          let fimRodape = -1;
          for (const m of semTimbre.slice(p, p + 400).matchAll(/CNPJ:?\s*\d{2}\.?\d{3}\.?\d{3}\s*\/?\s*\d{4}\s*-?\s*\d{2}|(?:FONE|TELEFONE|Fone|Telefone)[:\s]*\(?\d{2}\)?\s*\d[\d\s.-]{6,}\d|CEP:?\s*\d{2}\.?\d{3}-?\d{3}\.?/g)) fimRodape = p + m.index + m[0].length;
          if (fimRodape > 0) p = fimRodape;
        }
        // a lista de caracteristicas separada por "- " continua em maiuscula
        // ("...degelo automático- UND 1 7.565,00 [folha] Sistema de Ar Forçado.-")
        const listaAberta = /^[-–]$/.test(solto);
        // ...pulando o cabecalho repetido que o timbre nao levou (com cara de
        // timbre: orgao, estado, minuta, lei) e o da tabela, em maiusculas
        // ("ITEM QUANT. UNID. DESCRICAO / ESPECIFICACAO V. UNIT. (R$)",
        // Sentinela do Sul/RS) — e tem de abrir em minuscula
        dbg('marca/timbre', p, tirouTimbre, JSON.stringify(semTimbre.slice(0, 400)));
        // (e o brasao lido como texto com o timbre e o estado, antes da
        // continuacao: "ERA a e) Lu LE PREFEITURA MUNICIPAL DE RESSAQUINHA Estado
        // de Minas Gerais velocidades; Controle por chave..." — Ressaquinha/MG)
        // (e o cabecalho da tabela com minusculas: "| Página 3 de 28 Item Descrição do Objeto / Produto
        // Unid. Qtd. Valor Unitário Médio (R$) Valor Total (R$) inverter, 220V monofásico, Inmetro)" —
        // Moreira Sales/PR, edital 42, item 5, 08/12/2026: "ficou com o descritivo cortado")
        const resto = semTimbre.slice(p)
          .replace(/^\s*(?:\d{1,3}\s+)?Item\s+(?:[\p{L}.\/()$-]+\s+){2,18}?(?:Valor|Pre[çc]o)\s+Total(?:\s*\(R\$\))?(?=\s)/u, ' ')
          .replace(/^(?:\s*\S{1,3}){1,8}\s+(?=PREFEITURA\s+MUNICIPAL)/, ' ')
          .replace(/^\s*PREFEITURA\s+MUNICIPAL\s+D[EO]\s+[A-ZÀ-Ú][A-ZÀ-Ú ]{2,40}?(?=\s+(?:Estado\s|\p{Ll}))/u, ' ')
          .replace(/^\s*Estado\s+d[eo]\s+(?:Minas Gerais|S[ãa]o Paulo|Goi[áa]s|Paran[áa]|Santa Catarina|Rio Grande do Sul|Mato Grosso do Sul)(?=\s)/, ' ');
        const ws = resto.trim().split(' ');
        const wn = ws.map(x => normIgual(x));
        const coberto = q => { for (let s0 = Math.max(0, q - 5); s0 <= q; s0++) if (s0 + 6 <= wn.length && repetida().has(wn.slice(s0, s0 + 6).join(' '))) return true; return false; };
        let q = 0;
        // (depois do cabecalho da tabela, a continuacao pode repetir a frase de outros itens — "Nacional
        // de Conservação de Energia - ENCE..." esta em todos os ares da UFSM — e nao e cabecalho)
        if (!cabecalhoDaTabela) while (q < ws.length && q < 150 && coberto(q)) q++;
        dbg('cabecalho repetido', q, JSON.stringify(ws.slice(0, q + 3).join(' ')));
        if (q && !MARCA_DE_TIMBRE.test(ws.slice(0, q).join(' '))) continue;
        // (e a lista em "- " que segue na folha nova com o proximo "- ": "...- 01 (um)
        // bocal para cantos e frestas; Unid. 24 R$ 364,67 [folha] - 01 (uma) mangueira
        // flexível; Especificações Elétricas: ..." — Sao Francisco de Assis/RS, edital
        // 52, item 14, 29/10/2026)
        // (o "65" que sobra do "Página 22 de 65" antes do "- " fica de fora)
        const w0 = /^\d{1,3}$/.test(ws[0] || '') && /^[-–•]$/.test(ws[1] || '') ? 1 : 0;
        const listaNova = !q && /^[-–•]$/.test(ws[w0] || '') && (String(it[6]).match(/[;:]\s*[-–•]\s/g) || []).length >= 2;
        // (e o descritivo todo em maiusculas, que continua em maiusculas depois do
        // numero da folha: "...ACABAMENTO DO FORNO:LIMPA 01 UND R$ 820,20 [folha] 35
        // FÁCIL BOTÃO REMOVÍVEL:SIM ..." — Pinhao/PR, edital 53, item 12, 29/10/2026)
        const w1 = /^\d{1,3}$/.test(ws[0] || '') ? 1 : 0;
        const maiusculaNova = !q && !listaNova && !/[a-zà-ÿ]{2,}/.test(String(it[6])) && /^\p{Lu}{2,}/u.test(ws[w1] || '')
          && !/^(?:ITEM|ITENS|LOTE|QUANT|QTD|UNID|DESCRI|ESPECIFICA|VALOR|C[ÓO]DIGO)/.test(ws[w1] || '');
        if (fechou) {
          // (o ponto que sobra do fim do rodape, "...para verificar a autenticidade.", fica de fora)
          const p0 = /^[.;:|‖]+$/.test(ws[0] || '') ? 1 : 0;
          if (q || !/^\p{Lu}\p{Ll}{2,}$/u.test(ws[p0] || '')) continue;
          const inicio = letras(ws.slice(p0, p0 + 8).join(' '));
          if (v.itens.some(x => { const r = letras(limpaTextoPncp(x[1])).slice(0, 10); return r.length >= 6 && inicio.startsWith(r); })) continue;
          q = p0;
        } else if (listaNova) q = w0;
        else if (maiusculaNova) q = w1;
        else {
          while (q < ws.length && q < 200 && (!/[a-zà-ÿ]/.test(ws[q]) || /^(?:de|e)$/.test(ws[q]))) q++;
          // (depois do cabecalho da tabela, tambem em maiuscula, se nao for o nome de um item: "...60Hz.
          // Etiqueta [folha] Nacional de Conservação de Energia - ENCE...", UFSM, item 10)
          const nomeDeItem = () => { const ini = letras(ws.slice(q, q + 8).join(' ')); return v.itens.some(x => { const r = letras(limpaTextoPncp(x[1])).slice(0, 10); return r.length >= 6 && ini.startsWith(r); }); };
          if (q >= ws.length || !(/^[a-zà-ÿ]{2,}/.test(ws[q]) || (listaAberta && /^\p{Lu}[a-zà-ÿ]{2,}/u.test(ws[q]))
            || (cabecalhoDaTabela && /^\p{Lu}[a-zà-ÿ]{2,}/u.test(ws[q]) && !nomeDeItem()))) continue;
        }
        // sem marca da folha nem cabecalho repetido, o que fica entre as
        // colunas e a continuacao nao pode ter palavra minuscula (o timbre ja
        // saiu inteiro)
        if (p === 0 && /[a-zà-ÿ]{2,}/.test(ws.slice(0, q).join(' ').replace(/\b(?:de|e)\b/g, ''))) continue;
        const cont = ws.slice(q).join(' ') + ' ' + trecho.slice(j + 900, j + 2400).replace(/\s+/g, ' ');
        // 3. ate o item seguinte (numero e comeco do nome) ou uma clausula
        let fim = -1;
        if (prox) {
          const nome5 = letras(prox[1]).slice(0, 5);
          // (com a cota entre o numero e o nome: "02 Exclusiva ME/EPP AUTOCLAVE",
          // Caraguatatuba/SP, edital 32)
          // (e com o ponto depois do numero, "13. LANTERNA DE CABEÇA", Pinhao/PR)
          for (const m of cont.matchAll(new RegExp('\\s0*' + prox[0] + '\\.?\\s+(?:\\d{1,6}(?:,\\d{1,4})?\\s+)?(?:' + UNIDADE + '\\.?\\s+)?(?:\\d{4,7}\\s+)?(?:(?:Exclusiv[ao]|EXCLUSIV[AO])\\s+(?:para\\s+)?ME\\s*\\/\\s*EPP\\s+|(?:Ampla|AMPLA)\\s+(?:Concorr[êe]ncia\\s+|CONCORR[ÊE]NCIA\\s+)?)?', 'g'))) {
            if (nome5.length === 5 && letras(cont.slice(m.index + m[0].length, m.index + m[0].length + 30)).startsWith(nome5)) { fim = m.index; break; }
          }
        }
        // (ou o numero do seguinte com o codigo do catalogo e o nome em
        // maiusculas, quando o edital chama o produto de outro jeito: "...Admitido
        // equivalente técnico. 55 461261 KIT DE ELETRODOS..." — o PNCP diz
        // "Eletrodo Uso Médico", Ressaquinha/MG, edital 24, 21/10/2026)
        if (fim < 0 && prox) {
          const m = new RegExp('\\s0*' + prox[0] + '\\s+\\d{4,7}\\s+(?=\\p{Lu}{3,})', 'u').exec(cont);
          if (m) fim = m.index;
        }
        // (e o numero do seguinte com o nome em maiusculas, sem codigo, quando o
        // edital chama o produto de outro jeito que o PNCP: "...Garantia minima de 12
        // (doze) meses. 6 BALANÇA ANTROPOMETRICA INFANTIL" — o PNCP diz "Dispositivo P/
        // Medidas Antropométricas", Itabirito/MG, edital 1020, item 5 —, "...Garantia
        // mínima de 12 meses. 31 UN LONGARINA 3 LUGARES" — o PNCP diz "Cadeira
        // Escritório", Pinhalao/PR, edital 18, item 30, 29/10/2026. A continuacao tem de
        // fechar em ponto logo antes, como a regra de baixo exige.)
        if (fim < 0 && prox) {
          const m = new RegExp('(?<=[.;)]\\s)0*' + prox[0] + '\\.?\\s+(?:\\d{1,6}(?:,\\d{1,4})?\\s+)?(?:' + UNIDADE + '\\.?\\s+)?\\p{Lu}{4,}\\b', 'u').exec(cont);
          if (m) fim = m.index - 1;
        }
        // (e, na que fechou em ponto, a frase que termina antes do nome do seguinte, com
        // ate tres letras soltas no meio: "...Produto novo. QM Impressora multifuncional")
        if (fim < 0 && prox && fechou) {
          const nome = letras(limpaTextoPncp(prox[1]).split(/\s+/)[0] || '');
          if (nome.length >= 5) for (const m of cont.matchAll(/[.;]\s+(?:\S{1,3}\s+)?/g)) {
            if (letras(cont.slice(m.index + m[0].length, m.index + m[0].length + 30)).startsWith(nome)) { fim = m.index + 1; break; }
          }
        }
        // (ou o numero do seguinte com o comeco do DESCRITIVO dele, quando o nome do PNCP e outro:
        // "...do produto ofertado. 6 Condicionador de ar, capacidade de refrigeração de 27.000..." —
        // UFSM, Santa Maria/RS, edital 45, itens 5 e 10, 13/11/2026)
        if (fim < 0 && prox && prox[6]) {
          const ini = letras(String(prox[6])).slice(0, 12);
          if (ini.length >= 10) for (const m of cont.matchAll(new RegExp('\\s0*' + prox[0] + '\\.?\\s+', 'g'))) {
            if (letras(cont.slice(m.index + m[0].length, m.index + m[0].length + 40)).startsWith(ini)) { fim = m.index; break; }
          }
        }
        const pelaProx = fim >= 0;
        const cl = /\s\d{1,2}(?:\.\d{1,2}){1,3}\.?\s+\p{Lu}/u.exec(cont);
        if (cl && (fim < 0 || cl.index < fim)) fim = cl.index;
        // (e o titulo da secao seguinte: "...Certificado pelo INMETRO 3 – DA
        // NATUREZA DO OBJETO", Ortigueira/PR, que fecha a celula sem ponto)
        const tit = /\s\d{1,2}\s*[–-]\s*D[AO]S?\s+\p{Lu}{3,}/u.exec(cont);
        const fimTitulo = !!tit && (fim < 0 || tit.index < fim);
        if (fimTitulo) fim = tit.index;
        // (e os campos em branco da proposta depois do ultimo item: "...do produto ofertado.
        // ______/______/_______ Informar: Razão Social", UFSM, item 17, 13/11/2026)
        const branco = /\s_{3,}/.exec(cont);
        if (branco && (fim < 0 || branco.index < fim)) fim = branco.index;
        if (fim < 10 || fim > 1500) continue;
        if (fechou && (!pelaProx || fim > 400 || termoDaCategoria(normIgual(cont.slice(0, fim))) !== -1)) continue;
        dbg('fim', fim, JSON.stringify(cont.slice(0, 300)));
        let pedaco = cont.slice(0, fim).trim();
        // e as colunas da linha, se a continuacao as traz no fim
        pedaco = pedaco.replace(/(?:\s+(?:R\$\s*)?[\d.]*\d,\d{2,4})+$/, '').trim();
        // e nao traz preco (seria a linha de outro item) nem timbre (lei,
        // decreto, parecer, prefeitura: sobra do cabecalho, como o "Aprovado
        // pelo Parecer PG.P. ... Lei n 14.133" de Sao Paulo/SP, edital 132)
        if (pedaco.length < 10 || pedaco.length > 1000 || MARCA_DE_FOLHA.test(pedaco)
          || /\d,\d{2}(?!\d)/.test(pedaco) || MARCA_DE_TIMBRE.test(pedaco) || /\bparecer\b|\bassinad[oa]\b|inserido por/i.test(pedaco)
          // nem clausula do edital ("criterio de julgamento das propostas",
          // Tupancireta/RS; "justificativa constante do", Sao Paulo/SP, 613), e
          // termina em frase fechada
          || /julgamento|licita[cç]|\bpropostas?\b|preg[aã]o|\bedital\b|adjudica|habilita[cç]|justificativa|dota[cç][aã]o|empenho/i.test(pedaco)
          || (!/[.;)!]$/.test(pedaco) && !fimTitulo)) continue;
        junta = (solto ? solto + ' ' : '') + pedaco;
      }
      if (junta) { const base = String(it[6]).trim(); it[6] = /^[;:,.]/.test(junta) ? base + junta : base + ' ' + junta; continuacoesDaFolha++; }
    }
  }

  rastro('depois da continuacao da folha');
  // O ITEM SEGUINTE INTEIRO dentro do descritivo: a tabela sem preco de
  // Caarapo/MS (edital 35, 09/10/2026) e "8 16,000 UNI GELADEIRA ... 127V 9
  // 51,000 UNI TV de 55 polegadas ...", e a geladeira levava a TV junto (a
  // geladeira so apareceu quando MG, GO, DF e MS passaram a cotar refrigeracao).
  // Corta no numero do item seguinte com a quantidade dele, a unidade e o
  // comeco do nome dele — as quatro coisas juntas, para nao cortar medida.
  {
    const ord = [...v.itens].sort((a, b) => a[0] - b[0]);
    for (let i = 0; i + 1 < ord.length; i++) {
      const it = ord[i], prox = ord[i + 1];
      if (!it[6] || !(+prox[2] > 0)) continue;
      const nome = normIgual(prox[1]).split(/[^a-z0-9]+/).filter(Boolean).slice(0, 2).join(' ');
      if (nome.length < 4) continue;
      // (com o codigo do catalogo entre o numero e a quantidade: "227 29522 2 UD
      // BALANCA DIGITAL", Assis Chateaubriand/PR)
      const re = new RegExp('\\s0*' + prox[0] + '\\s+(?:\\d{4,7}\\s+)?0*' + Math.round(+prox[2]) + '(?:[.,]0{1,4})?\\s+(?:unidades?|unid|und|uni|un|ud|pc|pç|cx|kit|jg|par)\\.?\\s+', 'gi');
      for (const m of String(it[6]).matchAll(re)) {
        const depois = normIgual(it[6].slice(m.index + m[0].length, m.index + m[0].length + 80)).split(/[^a-z0-9]+/).filter(Boolean).join(' ');
        if (m.index >= 20 && depois.startsWith(nome)) { it[6] = it[6].slice(0, m.index).trim(); seguintesCortados++; break; }
      }
      // ou o NOME do item seguinte, quando a linha dele vem com o nome partido
      // em volta do numero: "Climatizador de ar portatil de 70 litros, 127V
      // Conjunto de mesa de cozinha em madeira 47 1 UNI com 6 cadeiras"
      // (Caarapo/MS, item 46). Os 30 primeiros caracteres do nome dele, que nao
      // estejam no nome deste item.
      const nome30 = normIgual(String(prox[1]).replace(/^["'“\s]+/, '').replace(/\s+/g, ' ')).slice(0, 30);
      if (it[6] && nome30.length >= 25 && !normIgual(it[1]).includes(nome30.slice(0, 20))) {
        const k = normIgual(String(it[6])).indexOf(nome30, 30);
        if (k > 0) { it[6] = it[6].slice(0, k).trim(); seguintesCortados++; }
      }
      // ou, depois de uma frase fechada, o numero dele com lixo de leitura no
      // meio e as tres primeiras palavras do nome dele: "...IN LOCO E / OU NO
      // SITE. 11 bnqmbA dpodpssëodjbA NA CONDICIONADOR DE AR SPLIT 24.000"
      // (Wenceslau Braz/PR, item 10)
      const tres = normIgual(String(prox[1]).replace(/^["'“\s]+/, '')).split(/[^a-z0-9]+/).filter(Boolean).slice(0, 3).join(' ');
      if (it[6] && tres.length >= 10) {
        for (const m of String(it[6]).matchAll(new RegExp('(?<=[.;])\\s+0*' + prox[0] + '\\s+', 'g'))) {
          const adiante = normIgual(it[6].slice(m.index + m[0].length, m.index + m[0].length + 100)).split(/[^a-z0-9]+/).filter(Boolean).join(' ');
          if (m.index >= 30 && adiante.includes(tres)) { it[6] = it[6].slice(0, m.index).trim(); seguintesCortados++; break; }
        }
      }
    }
    // a coluna da unidade na frente ("UD GELADEIRA/REFRIGERADOR FROST FREE...",
    // Assis Chateaubriand/PR, tabela "N CODIGO QTD UD DESCRICAO") e a palavra
    // que a quebra de linha partiu no hifen ("MOTO- COMPRESSOR"), quando o
    // edital escreve a forma junta em algum lugar
    for (const it of v.itens) {
      if (!it[6]) continue;
      it[6] = it[6].replace(/^(?:UD|UN|UND|UNID)\.?\s+(?=\p{Lu}{3})/u, '')
        .replace(/(\p{L}{2,})-\s+(\p{L}{2,})/gu, (m, a, b) => (secoes.includes(a + '-' + b) ? a + '-' + b : m));
    }
    // e o proprio comeco repetido no fim, depois de " - ": "FREEZER HORIZONTAL
    // ... OFERECIDA PELO FABRICANTE. - FREEZER HORIZONTAL NA COR BRANCA COM
    // CAPACIDADE MINIMA" (o mesmo edital de Caarapo, item 16)
    for (const it of v.itens) {
      const m = it[6] && /\s[-–]\s+([^-–]{20,})$/.exec(it[6]);
      if (m && m.index > m[1].length && normIgual(it[6]).startsWith(normIgual(m[1]).trim())) { it[6] = it[6].slice(0, m.index).trim(); seguintesCortados++; }
    }
  }

  // E o transcrito a mao, onde nenhuma regra le a tabela (descritivos-manuais.json).
  // So vale enquanto o item do PNCP tem a quantidade e o preco conferidos.
  for (const [n, m] of Object.entries((manuais[e[C.path]] || {}).itens || {})) {
    const it = v.itens.find(x => x[0] == n);
    if (!it || +it[2] !== m.qtd || Math.abs(+it[4] - m.valor) > 0.005) {
      console.log(`  descritivo manual ignorado: ${e[C.path]} item ${n} nao confere com o PNCP`);
      continue;
    }
    if (!it[6]) itensRicos++;
    // ("ortografia": true acentua como o texto recortado: o edital todo sem acento, "OPERACAO",
    // "VAZAO", ao lado dos outros itens do mesmo edital, acentuados — HU-USP, edital 367, 26/11/2026)
    it[6] = m.ortografia ? revisaOrtografia(m.texto) : m.texto;
  }

  // O rodape e o timbre da folha, que entram no meio do descritivo quando o
  // item atravessa a quebra de pagina (ver achaRodape e achaTimbre).
  {
    const corpo = secoes;
    const r = achaRodape(corpo);
    if (r) for (const it of v.itens) if (it[6]) it[6] = tiraRodapeRepetido(it[6], r, it[2]);
    const t = achaTimbre(corpo);
    if (t) {
      // o numero da folha fica de fora do bloco comum, porque muda a cada
      // pagina — entao sai junto, logo depois dele
      const re = new RegExp('\\s*' + t.bloco.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '\\s*\\d{0,3}\\s*', 'g');
      for (const it of v.itens) {
        if (!it[6] || !re.test(it[6])) continue;
        const limpo = it[6].replace(re, ' ').replace(/\s+/g, ' ').trim();
        // so vale se sobrar descritivo: se o timbre era quase tudo, o item nao
        // tinha especificacao nenhuma e e melhor deixar como estava
        if (limpo.length >= 40) it[6] = limpo;
      }
    }
  }


  // Por ultimo, o sinal que o PDF nao soube desenhar e entregou como "?". Sao
  // poucos e quase sempre separador de topico ou aspas — "4 TOMADAS 10A ? NBR
  // 14136" (Crissiumal/RS) e "NA FORMA ?FRONTAL ELEVADA?" (Boa Vista do
  // Burica/RS). Depois de tudo: a ortografia e a retirada do numero de pagina
  // ja passaram, entao o que sobrou de "?" e mesmo sinal perdido.
  for (const it of v.itens) if (it[6]) it[6] = arrumaInterrogacao(it[6]);

  // E a palavra que a LEITURA DA IMAGEM estragou, quando o rotulo do PNCP e o
  // mesmo texto: a tabela escaneada de Caarapo/MS (edital 115, item 59) da
  // "PRESSAO MINIMA: 1600 LIBRAS (110 BAR); VASA() MAXIMA: 405/440 L/H" e o
  // rotulo, "...(110 BAR); VASÃO MÁXIMA: 405/440 L/H" (09/10/2026).
  for (const it of v.itens) if (it[6] && it[1]) it[6] = consertaPeloRotulo(it[6], it[1]);

  // O COMECO DA LINHA SEGUINTE grudado no fim do descritivo. Sao tres formas,
  // todas vistas em 25/09/2026 e todas do mesmo tipo: a tabela recomeca e o
  // recorte levou o cabecalho da proxima linha junto.
  //
  //   "...o Selo INMETRO no equipamento. 106 - 143189"  (item + CATMAT)
  //   "...certificacoes vigentes aplicaveis 0026 81755" (dois codigos)
  //   "...FILTRO ANTI ACARO ANTI FUNG Caracteristicas"  (rotulo do campo)
  //
  // Nos numeros a trava e o TAMANHO: "tensao 220" e "capacidade 12000" ficam,
  // porque um numero de ate cinco digitos sozinho ainda e especificacao. So sai
  // o par de numeros com um deles longo, ou o numero de seis digitos para cima,
  // que ai e codigo de catalogo e nao medida de aparelho.
  for (const it of v.itens) {
    if (!it[6]) continue;
    it[6] = it[6]
      .replace(/\s+\d{1,4}\s*[-–]\s*\d{5,9}\s*$/, '')
      .replace(/\s+\d{6,9}\s*$/, '')
      .replace(/((?:\s+\d{1,6}){2,})\s*$/, (todo) =>
        /\b\d{5,6}\b/.test(todo) ? '' : todo)
      // O rotulo so sai quando e ROTULO. Em Bento Goncalves/RS a mesma palavra
      // fecha a frase — "para comprovacao das especificacoes;" — e tirar deixava
      // o descritivo terminando em "das". Artigo ou preposicao na frente
      // significa que a palavra e parte do texto, nao cabecalho de campo.
      .replace(/[\s:]+(?<!\b(?:d[aeo]s?|[ao]s?|su[ao]s|se[ou]s|n[ao]s?|com|sem|em|para|por|todas|todos)\s)(?:caracter[íi]sticas?|especifica[çc][õo]es?|descri[çc][ãa]o|observa[çc][õo]es?)\s*:?\s*$/i, '')
      .trim();
  }

  rastro('antes da coluna de quantidade');
  // A coluna de QUANTIDADE da tabela grudada no fim: o ar-condicionado do item
  // 6 de Quarai/RS termina em "Garantia de 01 ano 10 unidade", e "10 unidade" e
  // a coluna, nao a especificacao. So sai quando o numero BATE com a quantidade
  // do item — senao levaria junto o "cesto para 10 unidades" de um descritivo
  // de verdade.
  for (const it of v.itens) {
    if (!it[6]) continue;
    it[6] = it[6].replace(/\s+(\d{1,5})\s+(unidades?|und?|pe[çc]as?|p[çc]|caixas?|cx|pares?|conjuntos?|cj)\.?\s*$/i,
      (todo, n) => (+n === Math.round(+it[2]) ? '' : todo));
  }

  // E as outras colunas que ficam no descritivo, reconhecidas pelo NUMERO e pela
  // QUANTIDADE do proprio item (29/09/2026, "preciso da descricao completa, nada
  // mais e nada menos"):
  // (a coluna do local, que se repete na frente de varios itens, contada antes)
  const LOCAL_NA_FRENTE = /^((?:\p{Lu}\p{Ll}+|d[aeo]s?|e)(?:\s+(?:\p{Lu}\p{Ll}+|d[aeo]s?|e)){0,3})\s+\d{6}\s+(?=\p{Lu})/u;
  const locais = new Map();
  for (const it of v.itens) {
    const m = LOCAL_NA_FRENTE.exec(it[6] || '');
    if (m) locais.set(m[1], (locais.get(m[1]) || 0) + 1);
  }
  for (const it of v.itens) {
    if (!it[6]) continue;
    const n = +it[0], q = Math.round(+it[2] || 0);
    let t = it[6];
    // o item SEGUINTE da lista do termo de referencia emendado depois da
    // quantidade: "...Garantia mínima de 01 ano. 03 unidades 07 Batedeira
    // Bivolt..." no forno do item 6 (Sao Luiz Gonzaga/RS)
    if (n) {
      const m = new RegExp('\\s\\d{1,5}\\s+(?:unidades?|und|un|pe[çc]as?)\\.?\\s+0*' + (n + 1) + '\\s+(?=\\p{Lu})', 'iu').exec(t);
      if (m && m.index > t.length * 0.4) t = t.slice(0, m.index);
      // o numero e o codigo do seguinte no fim: "...contados a partir da data de
      // entrega 03 33.084" (Tupancireta/RS, item 2)
      t = t.replace(new RegExp('\\s+0*' + (n + 1) + '\\s+\\d{2}\\.\\d{3}\\s*$'), '');
      // e o numero e a quantidade que ABREM a linha do seguinte: "...Voltagem 220V
      // 35 10" (Rialma/GO, itens 34 a 36: "35 10 AR CONDICIONADO INVERTER...")
      // (e a quantidade com tres casas: "...SEM FIO 25 2,000", Caarapó/MS, item 24)
      t = t.replace(new RegExp('\\s+0*' + (n + 1) + '\\s+\\d{1,5}(?:,\\d{3})?\\s*$'), '');
      // ou so o numero dele, depois de outro numero: "...Consumo kWh/dia
      // (60Hz):4,7 53" (Rialma/GO, item 52), ou do ponto final: "...CAPACIDADE
      // BRUTA (LITROS): 1980. 30" (Porto Belo/SC, item 29, 06/10/2026)
      if (n + 1 >= 10) t = t.replace(new RegExp('(?<=[\\d).])\\s+0*' + (n + 1) + '\\s*$'), '');
      // ou depois do prazo da garantia, que fecha a linha: "...GARANTIA DE 12
      // MESES 8" (Porto Belo/SC, item 7, 05/10/2026) — ali nao e medida
      t = t.replace(new RegExp('(?<=\\b(?:MESES|meses|Meses|ANOS?|anos?|Anos?|DIAS|dias)\\.?)\\s+0*' + (n + 1) + '\\s*$'), '');
      // e o travessao que ligava a linha ao timbre que saiu: "...PROFUNDIDADE
      // 58CM -" (Porto Belo/SC, item 121)
      t = t.replace(/(?<=\S)\s+[-–]\s*$/, '');
      // e o numero e a quantidade DESTE item caidos no meio: "...degelo
      // automático natural 52 06 Prateleiras: 4 níveis" (Rialma/GO, item 52)
      if (q) t = t.replace(new RegExp('\\s0*' + n + '\\s+0*' + q + '\\s+(?=\\p{Lu})', 'u'), ' ');
    }
    // a palavra que fecha a linha de cima, na frente do nome: "Transporte
    // GELADEIRA/REFRIGERADOR COMERCIAL..." ("...01 Saco para Transporte", Rialma/GO)
    {
      const r = normIgual(it[1]).replace(/\s+/g, ' ').trim().slice(0, 25);
      const m = /^(\p{L}{3,14})\s+/u.exec(t);
      if (r.length >= 15 && m && !normIgual(t).startsWith(r) && normIgual(t.slice(m[0].length)).startsWith(r)) t = t.slice(m[0].length);
    }
    // a palavra repetida na frente, da coluna do nome e da descricao: "GELADEIRA
    // GELADEIRA FROST FREE..." (Timburi/SP)
    t = t.replace(/^(\p{L}{4,})\s+\1(?=\s)/iu, '$1');
    // o "U" do "UN" da coluna ao lado, sozinho no fim: "...QUANTIDADE PÁS: 3 U"
    // (Vicosa/MG, edital 218), tambem com o ponto: "...QUANTIDADE BOCAS: 6 U."
    // (São Gabriel/RS, edital 68)
    t = t.replace(/(?<=\d)\s+U\.?$/, '');
    // o total do lote colado no ultimo item dele: "...PISO-TETO 55K BTUS S/F +
    // FRETE Total Lote 3 R$ 19.395,10" (Ipora/PR, item 8)
    t = t.replace(/\s+Total\s+(?:do\s+)?Lote\s+\d+\s+R\$\s*[\d.,]+\s*$/i, '');
    // e a coluna "Unidade" no meio do titulo: "BEBEDOURO COLUNA Unidade 25L"
    // (Ressaquinha/MG, item 7; o edital escreve "BEBEDOURO COLUNA 25L")
    t = t.replace(/(?<=[A-ZÀ-Ú]{3})\s(?:Unidade|Und|Unid)\.?\s(?=\d)/g, ' ')
    // e "- UN" entre o titulo da tabela e a descricao: "REFRIGERADOR 240 LITROS
    // - UN Refrigerador 240 litros..." (Sapiranga/RS, item 24, 06/10/2026)
      .replace(/(?<=[A-ZÀ-Ú0-9]{2})\s[-–]\s+UN\s+(?=\p{Lu}\p{Ll})/u, ' - ');
    if (q) {
      // a quantidade e a unidade caidas no meio: "...alta resistência 01 Unidade
      // 39 Voltagem: 220 V" (Tupancireta/RS), e com a palavra seguinte
      // minuscula ou numero: "peso 09 Unidade 45 aproximado de 9,6kg" e
      // "voltagem 20 Unidade 46 220V" (Tupancireta/RS, edital 94, 06/10/2026 —
      // o 45 e o 46 sao o numero da folha do modelo de proposta)
      t = t.replace(new RegExp('\\s0*' + q + '\\s+(?:Unidades?|UNIDADES?|Und|UND|Un|UN)\\s+\\d{1,4}\\s+(?=[\\p{L}\\d])', 'gu'), ' ');
      // quantidade, unidade, cota, lote, numero e codigo, que a lista de Tupi
      // Paulista/SP poe depois do nome: "VENTILADOR TETO 3 PÁS 20 UN Ampla
      // Concorrência LOTE04 82 02.01675"
      t = t.replace(new RegExp('\\s+0*' + q + '\\s+(?:UN|UND|UNID|MT|PC|P[ÇC]|CX|KG|LT|PCT|JG|CJ)\\.?\\s+(?:Ampla\\s+Concorr[êe]ncia|Exclusiv\\S*(?:\\s+ME\\s?\\/\\s?EPP)?|Cota\\s+\\S+)(?:\\s+LOTE\\s?\\d+)?(?:\\s+\\d{1,4})?(?:\\s+[\\d.]{5,})?\\s*$', 'i'), '')
      // "...classificação A. Unid. 01 1.2" — a unidade, a quantidade e o numero
      // da clausula seguinte (Santos/SP, aviso 098, item 1)
        .replace(new RegExp('([.;])\\s+Unid\\.?\\s+0*' + q + '\\s+\\d{1,2}\\.\\d{1,2}\\.?$', 'i'), '$1');
      // A unidade e a quantidade do item fechando a linha, e o que vem depois e
      // outra parte do edital: "...PRAZO DE GARANTIA: MINIMO 12 MESES. Unidade 2
      // ANEXOS DISPONIVEIS NO PORTAL DE COMPRAS PUBLICAS - em separado ANEXO
      // VII-A..." (Porto Alegre/RS, edital 200, item 9, lavadora de alta pressao,
      // 09/10/2026). So depois de ponto, com a quantidade do PNCP e com a lista
      // de anexos depois: a coluna no MEIO da celula e comum, e a celula segue —
      // "...Injetor de gas horizontal. UN 2 Bandeja coletora de residuos.
      // Manipulador de temperatura..." (Paraisopolis/MG, item 8, fogao).
      // (pelo comeco, e nao pela metade: atras da lista ainda vem a assinatura do
      // SEI, maior que a propria especificacao)
      // (a lista pode vir depois do cabecalho da folha, que ainda nao saiu aqui:
      // "MESES. Unidade 2 Edital de Pregao Eletronico ... ANEXOS DISPONIVEIS")
      const m = new RegExp('(?<=[.;])\\s+(?:Unidades?|UNIDADES?|Und|UND|Un|UN)\\.?\\s+0*' + q + '\\s+(?=[\\s\\S]{0,300}?\\bANEXOS?\\s+(?:DISPON[ÍI]VEIS|[IVX]{1,5}\\b))', 'u').exec(t);
      if (m && m.index >= 80) t = t.slice(0, m.index);
    }
    // O codigo do catalogo fecha a linha no termo de referencia de Leopoldina/MG
    // (edital 147): "...ABNT NBR 16671; CATMAT: 270123 DC", e no item 10 depois
    // dele vinha o armario do item seguinte inteiro. O descritivo acaba ali.
    {
      // (e o parentese de "...Comprimento: 1 cm.(CATMAT 443912)" junto, que
      // ficava aberto no fim — Florianopolis/SC, edital 226, 13/10/2026)
      const m = /[;,.]?\s*\(?\s*CATMAT:?\s*\d{5,7}\b/i.exec(t);
      if (m && m.index > 50) t = t.slice(0, m.index);
    }
    // A coluna da unidade seguida da distribuicao por secretaria, so numeros, e
    // a linha seguinte: "INSTALACAO DE CONDICIONADOR DE AR SPLIT 9.000 BTUS
    // Servico 2 2 30 2 11 4 30 2 150 1 234 23 46.949 TUBULACAO ADICIONAL..."
    // (Joinville/SC, edital 87, itens do lote, 09/10/2026). Especificacao nao
    // tem unidade com quatro numeros soltos atras.
    {
      const m = /\s(?:Servi[çc]o|SERVI[ÇC]O|Metro|METRO|Unidade|UNIDADE|UN|Und|UND|Unid|UNID)\s+(?:\d{1,4}\s+){4,}/.exec(t);
      if (m && m.index >= 20) t = t.slice(0, m.index);
    }
    // e a unidade, a quantidade e o numero da folha no meio da frase:
    // "características adicionais: UN 2 4 de 12 oscilante" (Leopoldina, item 9)
    if (q) t = t.replace(new RegExp('\\s(?:UN|UND|UNID|Unid|Und)\\.?\\s+0*' + q + '(?:\\s+\\d{1,3}\\s+de\\s+\\d{1,3})?\\s+(?=\\p{Ll})', 'gu'), ' ');
    // Os restos da planilha e da folha que a conferencia de 05/10/2026 achou
    // ("confira edital por edital, descritivo por descritivo"). No FIM do texto,
    // cortando dali em diante:
    {
      const corta = re => { const m = re.exec(t); if (m && m.index > 20) t = t.slice(0, m.index); };
      // as declaracoes do modelo de proposta depois da ultima linha: "...voltagem
      // 220V. 20 Unidade DECLARAÇÕES 1. Declaramos que o preço..." (Tupancireta/RS,
      // edital 94, item 15)
      corta(/\sDECLARA[ÇC][ÕO]ES\s+1\s?[.)-]?\s*Declaramos/);
      // as linhas da planilha e o modelo de proposta depois da especificacao:
      // "...ecertificadodegarantia und 02 1 und 05 2 9 W und 04 3 a $ VALORTOTAL
      // R$ RuaCoronelJuvencio..." (Jardim/MS, edital 25, item 3) e "...36.000
      // BTUs/h. 2 R$ R$ 1. A validade da proposta será de 90 (noventa) dias"
      // (Curitiba/PR, PCE 32, item 3), 07/10/2026
      corta(/\s(?:und|unid|un)\.?\s+\d{1,4}\s+\d{1,3}\s+(?:und|unid|un)\b/i);
      corta(/\s\d{1,4}\s+R\$\s+R\$(?=\s|$)/);
      // e o produto seguinte da tabela que nao numera as linhas: "...GARANTIA
      // MÍNIMA DE 12 (DOZE) MESES. CAIXA DE SOM ATIVA. TIPO: CAIXA ACÚSTICA ..."
      // (Cascavel/PR, edital 90, item 17, o bebedouro levava a caixa de som e o
      // jogo de ferramentas)
      corta(/(?<=GARANTIA[^.]{0,40}MESES\)?\.)\s+(?=[A-ZÀ-Ú][A-ZÀ-Ú0-9 \-\/]{3,50}\.\s+TIPO:\s)/);
      // A conferencia de todos os editais pedida no mesmo dia ("confira em todos
      // os outros editais"):
      if (n) {
        // o codigo do catalogo, o numero e o nome do item SEGUINTE: "...Tensão:
        // 220 V 263801 03 Aparelho de ar condicionado 36.000 Btus" e
        // "...Timer. 296785 05 Aparelho de pilates chair" (Itaberaí/GO, itens 2 a 4)
        corta(new RegExp('\\s\\d{5,7}\\s+0*' + (n + 1) + '\\s+\\p{Lu}', 'u'));
        // ou o numero e o codigo, nessa ordem: "...GARANTIA DE 12 MESES 14
        // 130802 LIQUIDIFICADOR" (Porto Belo/SC, item 13)
        corta(new RegExp('\\s0*' + (n + 1) + '\\s+\\d{5,7}\\s+\\p{Lu}{3,}', 'u'));
        // ou o preco e o total, e o numero e o nome do seguinte: "...Garantia
        // mínima de 12 (doze) meses. : 960,39 R$: 7.683,12 18 Geladeira:"
        // (Bela Vista do Paraíso/PR, edital 20, item 17)
        corta(new RegExp('\\s*(?:R\\$)?:?\\s*[\\d.]+,\\d{2}\\s+(?:R\\$)?:?\\s*[\\d.]+,\\d{2}\\s+0*' + (n + 1) + '\\s+\\p{Lu}', 'u'));
        // ou o nome do seguinte com o numero dele atras, depois do ponto final:
        // "...Garantia mínima de 01 ano. Ventilador de Mesa 09 - Bivolt;" no
        // liquidificador do item 8 (São Luiz Gonzaga/RS, edital 51)
        corta(new RegExp('(?<=[.;])\\s+\\p{Lu}[\\p{L} ]{3,40}?\\s0*' + (n + 1) + '\\s+[-–]', 'u'));
      }
      // Na segunda conferencia de todos os editais (06/10/2026, "refaça essa
      // verificação geral para nao sobrar nenhum"):
      // o carimbo de data e hora da impressao do navegador, com as clausulas do
      // edital atras: "...DI METRO 60cm. 22/09/2026, 19:12 _… 5/22 fiscalização
      // ou na gestão do contrato..." (Pelotas/RS, edital 413, item 7)
      // (com a virgula da impressao: "22/09/2026 13:31" sem ela e o cabecalho do
      // relatorio de cotacao de Passo Fundo/RS, que a regra mais abaixo tira)
      // Mas antes, a mesma virada de folha da impressao NO MEIO da celula, com a
      // frase continuando embaixo: "...controle remoto sem fio, display de LED
      // UNID 4 28/09/2026, 09:48 SEI/PMG - 11453185 - Edital de Licitação
      // https://sei.goiania... 34/52 termostato digital, voltagem de 220V, ...
      // Deve contemplar: Serviço de instalação..." (Goiania/GO, edital 115, item
      // 2, 13/10/2026). O corte levava a exigencia de instalacao junto, e o item
      // ficava no radar. Aqui a linha de cima termina sem ponto (no maximo com a
      // unidade e a quantidade do proprio item, que a tabela poe antes do
      // rodape) e a de baixo comeca em minuscula: sai o rodape, a frase segue.
      // Em Pelotas a linha de cima fecha com ponto, e o corte continua.
      t = t.replace(new RegExp('(?<=[\\p{L}\\d)])' + (q ? '(?:\\s+(?:UNID|UND|UN|Unid|Und|Un|Unidades?|UNIDADES?)\\.?\\s+0*' + q + ')?' : '')
        // (o titulo e o endereco ja sairam com o timbre: chega "09:48 … 34/52")
        + '\\s+\\d{2}\\/\\d{2}\\/\\d{4},\\s+\\d{1,2}:\\d{2}(?::\\d{2})?\\s+(?:.{0,220}?\\s)?\\d{1,3}\\/\\d{1,3}\\s+(?=\\p{Ll})', 'gu'), ' ');
      corta(/\s\d{2}\/\d{2}\/\d{4},\s+\d{1,2}:\d{2}(?::\d{2})?\s/);
      // a clausula seguinte do termo que lista os itens um por paragrafo, com
      // a quantidade por extenso: "...abrangendo o aparelho e seus componentes.
      // 1.3.1.1. 02 (dois) aparelhos de ar-condicionado novos, ... 30.000 BTUs"
      // (Sorocaba/SP, dispensa 50, item 1, 14/10/2026) — e o item seguinte
      corta(/(?<=[.;])\s+\d{1,2}(?:\.\d{1,2}){1,4}\.?\s+\d{1,4}\s+\([a-zà-ú\s]{2,30}\)\s+\p{L}/u);
      // o total do lote por extenso: "...A PARTIR DE 500 LITROS Total: 73.704,03
      // (Setenta e três mil...)" (São João do Polêsine/RS, PCE 23, item 3)
      corta(/\sTotal:?\s*(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}/);
      // o codigo do item e a unidade: "...protetor de segurança para as mãos.
      // (2012114 - 1) UNI" (Palmas/PR, edital 29, item 62)
      corta(/\s*\(\d{5,8}\s*-\s*\d{1,2}\)\s*(?:UNI|UND|UNID|UN)?\.?\s*$/);
      // o numero, o codigo, a quantidade e a unidade da linha: "...COM CONTROLE
      // REMOTO. 18 18003-1 2,00 UN" (Caarapó/MS, item 1)
      corta(/(?<=[.;])\s+\d[\d.,\-\s]{3,30}\s(?:UNI|UND|UNID|UN)\.?\s*$/);
      // os campos em branco do modelo de proposta: "...desempenho do
      // equipamento. Procedência: Marca: Fabricante:" (São Paulo/SP, edital 65)
      t = t.replace(/(?:\s*(?:Proced[êe]ncia|Marca|Fabricante|Modelo)\s*:)+\s*$/i, '');
      // e o numero e o codigo do catalogo na frente: "0001 240.21.61933
      // Refrigerador 310L Tipo I - 2022" (Toledo/PR, edital 87, item 29)
      t = t.replace(/^\d{3,5}\s+\d{3}\.\d{2}\.\d{3,6}\s+(?=\p{Lu})/u, '');
      // e na FRENTE: o codigo BEC ("ITEM BEC: 5784050 Bebedouro Elétrico",
      // Itaí/SP), o cabecalho da tabela com o numero e o codigo ("Item Código
      // Nome do produto/serviço Quantidade Unidade Preço máximo Preço máximo
      // total 1 77932 VENTILADOR de coluna", Rio Azul/PR) e o fim da linha de
      // cima ("Voltagem 110V 4 68682-1 40,00 UN Ventilador de coluna 50 cm",
      // Palmas/PR, edital 32, item 9)
      t = t.replace(/^ITEM\s+BEC:?\s*\d+\s+/i, '')
        // (e sem o "/serviço", com "Código do produto": "Item Código do produto
        // Nome do produto Quantidade Unidade Preço máximo Preço máximo total 1
        // 40488 AR CONDICIONADO...", Palmital/PR, edital 43, lotes 2 a 12, 04/11/2026)
        .replace(/^(?:Lote:\s*Lote\s+\d+\s+)?Item\s+(?:C[óo]digo(?:\s+do\s+produto)?\s+)?Nome\s+do\s+produto(?:\/servi[çc]o)?\s.*?Pre[çc]o\s+m[áa]ximo\s+total\s+\d{1,3}\s+(?:\d{4,7}\s+)?/i, '')
        // (com o preco e o total, quando ainda estao ali: "Voltagem 110V
        // 637,6800 6.376,80 4 68682-1 40,00 UN Ventilador...")
        .replace(/^[^.]{0,60}?\s(?:\d{1,3}(?:\.\d{3})*,\d{2,4}\s+){0,2}\d{1,3}\s+\d{4,6}-\d\s+\d{1,5}(?:,\d{2})?\s+(?:UN|UND|UNID)\s+(?=\p{Lu})/u, '')
        // e no MEIO: o cabecalho da tabela com o numero da folha ("...baixo
        // nível 3 ITEM ELEM CÓDIGO UND QUANT ESPECIFICAÇÃO MÍNIMA de ruído",
        // Votuporanga/SP, item 10), o rodape do SEI ("...PROVIDOS DE GRELHAS UN
        // DESEMPATE Edital de Pregão Eletrônico 333/2026 (41688046) SEI
        // 26.0.000056802-2 / pg. 7 DE AÇO REDONDO", Porto Alegre/RS) e o numero
        // da folha antes do marcador ("...para as velocidades. 47 • Vazão", Guaíra/PR)
        // (com o preco e o total na frente e as colunas de valor atras, quando
        // o item continua na folha seguinte: "...em aço inox; 634,32 634,32 26
        // ITEM ELEM CÓDIGO UND QUANT DESCRIÇÃO/ESPECIFICAÇÃO MÍNIMA VALOR
        // ESTIMADO UNIT R$ TOTAL R$ As dobradiças e vedações da porta...",
        // Votuporanga/SP, item 24)
        .replace(/\s(?:\d{1,3}(?:\.\d{3})*,\d{2}\s+){0,2}\d{1,3}\s+ITEM\s+ELEM\s+C[ÓO]DIGO\s+UND\s+QUANT\s+(?:ESPECIFICA[ÇC][ÃA]O\s+M[ÍI]NIMA|DESCRI[ÇC][ÃA]O\/ESPECIFICA[ÇC][ÃA]O(?:\s+M[ÍI]NIMA)?)(?:\s+VALOR\s+ESTIMADO\s+UNIT\s+R\$\s+TOTAL\s+R\$)?\s*/g, ' ')
        // o codigo BEC e COMPRAS e o elemento de despesa no meio da frase:
        // "...destinado ao uso profissional em 1 BEC/SP 6021794 COMPRAS 630698
        // 44905234 cozinha institucional" (Campinas/SP, edital 64)
        .replace(/\s\d{0,3}\s*BEC\/SP\s+\d{5,8}\s+COMPRAS\s+\d{5,8}\s+(?:(?:3390|4490)\d{4}\s+)?/g, ' ')
        .replace(/\s*(?:UN\s+)?(?:DESEMPATE\s+)?Edital\s+de\s+Preg[ãa]o\s+Eletr[ôo]nico\s+\d+\/\d{4}\s*\(\d{6,10}\)\s*SEI\s+[\d.\/-]+\s*\/\s*pg\.\s*\d+\s*/g, ' ')
        .replace(/(?<=[.;])\s\d{1,3}\s+(?=•)/g, ' ');
      // Na lista de 06/10/2026, os formatos de outros sistemas de compras:
      // o item SEGUINTE do catalogo do Estado de SP ("...Abnt Nbr-10148/2011 e
      // Atualizações Posteriores; ESPECIFICAÇÃO DETALHADA DO OBJETO CATALOGADO
      // ITEM 09 ... Forno; Doméstico..." e, depois dele, um switch de rede no
      // fogão do item 8 de São Paulo/SP, edital 91) e o cabecalho do lote
      // seguinte ("...garantia mínima de 12 meses. Lote: Lote 5 Item Nome do
      // produto/serviço Quantidade Unidade 1", Imbaú/PR)
      corta(/\s*ESPECIFICA[ÇC][ÃA]O\s+DETALHADA\s+DO\s+OBJETO\s+CATALOGADO/);
      corta(/\sLote:\s*Lote\s+\d+/);
      // o elemento de despesa ("...Garantia de 12 Meses; 44905234 de 35", São
      // Paulo/SP, edital 395) e o codigo BEC/COMPRAS ("...Ciclo Frio 342137
      // (COMPRAS) 6167314 (BEC)", Piracicaba/SP)
      corta(/\s(?:3390|4490)\d{4}\b(?=(?:\s+\S+){0,4}\s*$)/);
      corta(/\s\d{5,8}\s*\((?:COMPRAS|BEC)\)/);
      // (e o "(COMPRAS)" que fica sem o codigo na frente: "...Garantia: 1 ANO
      // (COMPRAS) 5194474 (BEC)", Piracicaba/SP, item 2)
      t = t.replace(/\s*\((?:COMPRAS|BEC)\)\s*$/, '');
      // o codigo, o numero e o nome do item seguinte: "...Manual de Instruções;
      // 6198104 6 Equipamento para Melhoria Da Qualidade Da Água; Purificador
      // de Água;..." no micro-ondas (São Paulo/SP, edital 395, item 4)
      corta(/\s\d{6,7}\s+\d{1,3}\s+(?=\p{Lu})/u);
      // dois codigos com a unidade ou com o titulo do anexo atras: "...Atualizações
      // Posterior 6272860 440943 unidade 3 8. Estimativa..." (São Paulo/SP,
      // edital 126), "...12 Meses; 5556643 619006 23 2 und" (Guariba/SP),
      // "...12 Meses; 291492 6091520 Planilha Orçamentária e Justificativa"
      // (Itatinga/SP)
      corta(/\s\d{5,8}\s+\d{5,8}\s+(?:\d{1,3}\s+)?(?:\d{1,5}\s+)?(?:unidades?|und|unid|un)\b/i);
      corta(/\s\d{5,8}\s+\d{5,8}\s+(?=\p{Lu})/u);
      // o rodape do SEI no fim: "...127v, cor branca Unidade 2 Termo de
      // Referência 40679869 SEI 26.0.000121606-5 / pg." (Porto Alegre/RS,
      // edital 308, item 18)
      corta(/\s(?:Unidades?\s+\d{1,5}\s+)?(?:Termo\s+de\s+Refer[êe]ncia|Edital|Estudo|Planilha)[^()]{0,60}?\s\(?\d{6,10}\)?\s+SEI\s+[\d.\/-]+/i);
      // a clausula seguinte do termo de referencia, numerada e com titulo em
      // maiusculas: "...Aprox. 20,0 kg. 3.1 – SUBCONTRATAÇÃO Não será permitida
      // a subcontratação..." (Mirassol/SP, edital 96, item 2)
      corta(/(?<=[.;])\s\d{1,2}\.\d{1,2}(?:\.\d{1,2})?\s*[–-]\s*\p{Lu}{4,}/u);
      // a assinatura eletronica: "...com cabo de madeira. municipal, em
      // 23/09/2026, às 14:59:17 ..." (Não-Me-Toque/RS, item 19)
      corta(/\s\p{L}+,\s+em\s+\d{2}\/\d{2}\/\d{4},\s+às\s+\d{1,2}:\d{2}/u);
      // o titulo da secao seguinte do termo de referencia: "...substituindo as
      // peças com defeito. 6. EXECUÇÃO DO OBJETO CONDIÇÕES DE EXECUÇÃO" (Guaíra/PR)
      corta(/(?<=[.;])\s\d{1,2}\.\s+(?:EXECU[ÇC][ÃA]O\s+DO\s+OBJETO|MODELO\s+DE\s+(?:EXECU|GEST)|CONDI[ÇC][ÕO]ES\s+DE\s+(?:EXECU|ENTREGA|PAGAMENTO)|OBRIGA[ÇC][ÕO]ES|DA\s+ENTREGA|DO\s+PAGAMENTO)/);
      // a pesquisa de precos com asteriscos: "...Monofásico 5.498,90 * * * * *
      // 4.739,05 * *" (Campo Grande/MS, item 12)
      corta(/\s\d{1,3}(?:\.\d{3})*,\d{2}(?:\s+\*){2,}/);
      // a quantidade e o lote seguinte: "...Potência de refrigeração / 2,9 kW
      // 11 (unidades) 29 LOTE II – Participação Ampla" (São Paulo/SP, edital 33)
      corta(/\s\d{1,5}\s+\(unidades?\)/i);
      // o preco, o total e o numero da linha seguinte com o cabecalho: "...aço
      // inox; 634,32 634,32 26 ITEM ELEM CÓDIGO UND" (Votuporanga/SP, edital 160)
      corta(/\s\d{1,3}(?:\.\d{3})*,\d{2}\s+\d{1,3}(?:\.\d{3})*,\d{2}\s+\d{1,3}\s+\p{Lu}{2,}/u);
      // o estudo tecnico preliminar (ETP) depois da linha: "...01 UNIDADE A
      // quantidade foi definida considerando..." e "ALTERNATIVAS DISPONÍVEIS NO
      // MERCADO" (Santo Cristo/RS, edital 88, item 1), "...12 histórico baixo,
      // ... Estudo Técnico Preliminar - ETP Pregão mobiliário" e "TABELA 03 –
      // Estimativa da demanda" (Toledo/PR, edital 87, itens 7 e 8), com a linha
      // de numeros e porcentagem da tabela de demanda ("0 0 1 10 10%
      // 0,33333333 1 12")
      corta(/\s(?:A\s+quantidade\s+foi\s+definida|ALTERNATIVAS\s+DISPON[ÍI]VEIS|Entre\s+as\s+alternativas\s+analisadas|Estudo\s+T[ée]cnico\s+Preliminar|TABELA\s+\d+\s*[–-]\s*Estimativa)/i);
      corta(/\s(?:\d{1,5}\s+){2,6}\d{1,3}%\s/);
      // e o que sobra do ETP e a NECESSIDADE, nao a especificacao: "BEBEDOURO
      // PARA DISPONIBILIZAÇÃO DE ÁGUA POTÁVEL AOS USUÁRIOS DO AUDITÓRIO ..., COM
      // CARACTERÍSTICAS COMPATÍVEIS COM A DEMANDA DO LOCAL" — vale o rotulo
      if (t.length < 400 && /compat[íi]ve(?:l|is)\s+com\s+a\s+demanda/i.test(t)) t = '';
      // o numero da folha e o aviso de entrega: "...POTÊNCIA MÍNIMA 900W 37 Os
      // equipamentos serão entregues no Centro Operacional..." (Sorocaba/SP,
      // aviso 13, item 2). So a entrega NO lugar: "entregues instalados" fica,
      // que e o que o veta-pelo-descritivo.mjs procura.
      corta(/\s\d{1,3}\s+(?=Os?\s+(?:equipamentos?|produtos?|bens|materia\w*)\s+ser[ãa]o\s+entregues?\s+n[oa]\b)/i);
      // o aviso da cota dos itens seguintes: "...PROTETOR TÉRMICO BIVOLT. COTA
      // RESERVADA (EXCLUSIVO PARA ME/EPP/EQUIPARADAS) (ITENS 24 AO 27)"
      // (Pederneiras/SP, item 23)
      corta(/\s(?:COTA\s+RESERVADA|COTA\s+PRINCIPAL|AMPLA\s+(?:PARTICIPA|CONCORR)\S*)[^.]{0,80}\(ITENS?\s+\d+\s+\S{1,3}\s+\d+\)\s*$/i);
      // o total geral em maiusculas: "...VOLTAGEM: 220V. UNIDADE TOTAL:
      // 1.876.171,8" (Carmo do Rio Verde/GO, item 74)
      corta(/\s(?:UNIDADE\s+)?TOTAL:?\s*(?:R\$\s*)?\d{1,3}(?:\.\d{3})+,\d/);
      // e o que fecha a linha: o codigo com zeros ("...MATERIAL CORPO: AÇO
      // INOXIDÁVEL 00015", Manhumirim/MG, itens 14 a 18), o colchete da tabela
      // ("...garantia mínima de 12 (doze) meses. ] 3", Sapucaia do Sul/RS) e o
      // numero da lista sem o texto ("...7. Bucha de acoplamento quadrada 8.",
      // Mormaço/RS, item 4)
      t = t.replace(/\s0{2,}\d{2,4}\s*$/, '')
        .replace(/\s*\]\s*\d{0,3}\s*$/, '')
        .replace(/(?<=\p{L})\s\d{1,2}\.$/u, '')
        // a garantia cortada pelo relatorio de precos: "Garantia: 1 AN"
        // (Itaberaí/GO, itens 1 e 9)
        .replace(/(\d)\s+AN$/, '$1 ANO')
        // o numero comprido da planilha no fim ("...Sendo para educação infantil
        // 3143253619500") e o "TOTAL" da coluna na frente ("TOTAL BEBEDOURO 04
        // TORNEIRAS") (Palmeiras de Goiás/GO, edital 156)
        .replace(/\s\d{9,}\s*$/, '')
        .replace(/^TOTAL\s+(?=\p{Lu}{3,})/u, '')
        // e a coluna "Unidade" entre duas palavras em maiusculas: "...DE ACORDO
        // COM A REGULAMENTAÇÃO Unidade VIGENTE" (Pedras de Maria da Cruz/MG, item 3)
        .replace(/(?<=\p{Lu}{3})\s(?:Unidade|Und|Unid)\.?\s(?=\p{Lu}{3})/gu, ' ');
      // a unidade e a quantidade antes da garantia, das colunas: "...normas
      // vigentes Unidade 02 12 meses" (Penápolis/SP, edital 101, item 4)
      if (q) t = t.replace(new RegExp('\\s(?:Unidades?|UN|UND)\\s+0*' + q + '(?=\\s+\\d{1,2}\\s+(?:meses|anos?)\\s*$)'), '');
      // a unidade e a quantidade, nessa ordem, no fim: "...220V. un 6,00"
      // (Bonópolis/GO), "...220V. UN 1,00 1" (Itaguaru/GO); o "UNID." solto
      // ("...APRESENTAR CATÁLOGO UNID.", Senador Canedo/GO); e o numero que
      // sobra depois do prazo da garantia ("...garantia mínima de 12 meses 10",
      // Mato Leitão/RS)
      if (q) t = t.replace(new RegExp('\\s+(?:un|und|unid)\\.?\\s+0*' + q + '(?:,0+)?(?:\\s+\\d{1,3})?\\s*$', 'i'), '');
      t = t.replace(/\s+UNID\.$/, '')
        // (e "01 unidade" depois da tensao: "...Duplex 455 Litros, 220v 01
        // unidade", Humaitá/RS, RPPE 108, item 3; o "cesto para 10 unidades" nao
        // vem depois de "220v")
        .replace(/(?<=\d\s?[vV])\s+\d{1,4}\s+unidades?$/i, '')
        // o numero da clausula seguinte sem o texto: "...Garantia mínima: 2
        // (dois) anos; 1.2.1.20." (Ribeirão Preto/SP, edital 42, item 1)
        .replace(/(?<=[;.])\s+\d{1,2}(?:\.\d{1,2}){2,}\.?$/, '')
        // e o cabecalho da folha no meio: "...Tipo de Gás: R-32; TERMO DE
        // REFERÊNCIA - AQUISIÇÃO - LICITAÇÃO 1.2.1.7. Cor da..." (o mesmo edital)
        .replace(/\s*TERMO\s+DE\s+REFER[ÊE]NCIA\s*[-–]\s*AQUISI[ÇC][ÃA]O\s*[-–]\s*LICITA[ÇC][ÃA]O\s*/g, ' ')
        // (e o "] Item" da tabela: "...assistência técnica gratuita na sua
        // rede] Item", Guaíra/PR, item 10)
        .replace(/\s*\]\s*Item\s*$/, '')
        // e as colunas "UN DESEMPATE" antes do rodape do SEI ("...E ENVIAR
        // CATÁLOGO. UN DESEMPATE", Porto Alegre/RS, edital 333, item 7)
        .replace(/\s+(?:UN\s+)?DESEMPATE\s*$/, '')
        // a unidade da coluna depois do ponto ("...INDICAR MARCA. Kit", "...
        // INDICAR MARCA. *", Porto Alegre/RS, edital 308; "...(GWH12AGC-
        // D3DNA4J/I). Item", Campo Grande/MS), o codigo do catalogo depois do
        // ponto e virgula ("...Normas Da Abnt; 611340", Jales/SP) e "01
        // unidade", com o zero na frente, que e coluna ("...220V. 01 unidade",
        // "...220v 01 unidade 02 unidades R$", Humaitá/RS, RPPE 108)
        .replace(/(?<=[.;)])\s+(?:Kit|KIT|Item|ITEM|\*)$/, '')
        .replace(/(?<=[;.])\s+\d{5,7}\s*$/, '')
        .replace(/\s+0\d\s+unidades?(?:\s+\d{1,4}\s+unidades?)*(?:\s+R\$)?\s*$/i, '')
        // o rodape da pagina com a marca da cota: "...12 meses total. COTA – ME
        // /EPP Página DE de JI" (Inhumas/GO, item 6)
        .replace(/\s+COTA\s*[–-]\s*ME\s*\/?\s*EPP\s+P[áa]gina\b.*$/i, '')
        .replace(/(?<=\b(?:meses|MESES|anos?|ANOS?)\.?)\s+\d{1,3}\s*$/, '');
      // o cabecalho da folha no meio da frase: "...MANUAL DE INSTRUÇÕES EM
      // PORTUGUÊS E EDITAL PREGÃO ELETRÔNICO (SRP) Nº 136/2026 - MUNICÍPIO DE
      // GUARAPUAVA 1 GARANTIA MÍNIMA" (Guarapuava/PR, PCE 136, item 1)
      t = t.replace(/\s*EDITAL\s+(?:DE\s+)?PREG[ÃA]O\s+ELETR[ÔO]NICO\s*(?:\(SRP\)\s*)?N[º°o]\.?\s*\d+\/\d{4}\s*[-–]\s*MUNIC[ÍI]PIO\s+DE\s+[A-ZÀ-Ú][A-ZÀ-Ú ]{2,40}?\s+\d{1,3}\s+(?=\p{Lu})/gu, ' ');
      // e a coluna da unidade sozinha depois do ponto final: "...garantia
      // mínima de 12 meses. UNI" (Guarapuava/PR, PCE 136, item 2), com a
      // quantidade atras quando o corte foi pelo preco ("...12 meses. UNI 3", item 4)
      t = t.replace(/(?<=[.;])\s+(?:UNI|UND|UN|UNID)\.?(?:\s+\d{1,5})?$/, '');
      // o HTML da tabela que o orgao colou: "...GARANTIA DE 12 MESES - <DIV>
      // <TABLE STYLE=..." (Porto Belo/SC, item 9, com o frigobar do item 10 atras)
      corta(/\s*-?\s*<\s*\/?\s*(?:div|table|tbody|tr|td|span|p)\b/i);
      // a unidade, a quantidade, o preco e o total, e o que vem depois: "...12
      // meses. UNI 3 1.740,13 5.220,39 5 Conjunto composto por 01 (uma) mesa
      // plástica" (Guarapuava/PR, PCE 136, item 4; no PCE 137 era a justificativa)
      // (mas quando a frase continua depois das colunas, em minuscula, e a
      // celula que atravessou a folha: "...Origem: Nacional ou importado, UNI 05
      // 1.925,00 9.625,00 109 desde que atenda às normas brasileiras vigentes"
      // — Caraguatatuba/SP, edital 32, item 1, 20/10/2026: so as colunas saem)
      // (com o total de folhas que sobrou do rodape, "109", como prova da
      // virada: sem ele, o que segue em minuscula e a justificativa —
      // Guarapuava/PR, PCE 137, item 10)
      if (q) t = t.replace(new RegExp('\\sUNI(?:D(?:ADE)?)?\\.?\\s+0*' + q + '\\s+[\\d.]+,\\d{2}\\s+[\\d.]+,\\d{2}\\s+\\d{2,3}(?=\\s+\\p{Ll})', 'u'), '');
      if (q) corta(new RegExp('\\sUNI(?:D(?:ADE)?)?\\.?\\s+0*' + q + '\\s+[\\d.]+,\\d{2}\\s+[\\d.]+,\\d{2}(?!\\d)'));
      // o codigo do catalogo no fim: "...capacidade equivalente. Código Gov:
      // 613924 PDM: 1045" (Sorocaba/SP, aviso 13), "...do Equipamento; 446165
      // 5524369 UF.1" (Casa Branca/SP, edital 381)
      corta(/\sC[óo]digo\s+Gov\.?:?\s*\d{4,8}/);
      // (e com um numero atras: "Fogão industrial com forno 255374 4755812 1",
      // São Paulo/SP, edital 83)
      // (como substituicao, e nao corte: no descritivo curto o corte pula o
      // comeco — "Ventilador de Parede 612241 6431160 1", São Paulo/SP, edital 83)
      t = t.replace(/\s\d{5,8}\s+\d{5,8}(?:\s+UF\.?\s?\d*)?(?:\s+\d{1,4})?\s*$/, '');
      // o timbre "P. M. CAARAPÓ-MS FOLHA 0531" lido pela metade: "...220V 6-MS
      // FOLHA 0531" (Caarapó/MS, item 25)
      corta(/\s\S{0,20}-[A-Z]{2}\d?\s+FOLHA\s+\d{2,5}/);
      // o preco de quatro casas e o que sobra da linha: "...CONSUMO CLASSE A
      // 4.299,0000 2 1,000" (Toropi/RS, edital 11), "...220V 0,0000 UNI"
      // (Caarapó/MS, item 26)
      // (com o preco unitario na frente, se houver: "...12 MESES. 2.407,2600
      // 7.221,7800 2 UN 4,00", Veríssimo/MG)
      corta(/\s(?:\d{1,3}(?:\.\d{3})*,\d{2,4}\s+)?\d{1,3}(?:\.\d{3})*,\d{4}(?=(?:\s+\S+){0,3}\s*$)/);
      // e o preco que fecha a linha depois do ponto final: "...DEVENDO SER
      // ENTREGUE INSTALADO. 2.050,000 3 1,000" (Toropi/RS, item 2)
      corta(/(?<=[.)])\s\d{1,3}(?:\.\d{3})*,\d{2,4}(?=(?:\s+\S+){0,3}\s*$)/);
      // o cabecalho da coluna de valor, em maiusculas: "...1ª linha. VALOR TOTAL
      // MÁXIMO ESTIMADO (R$)" (Votuporanga/SP, item 213); "...2 PORTAS 01
      // unidade VALOR ESTIMADO GLOBAL: R$ 5.609,33 (cinco mil..." (Avaré/SP, aviso 068)
      corta(/\s(?:UNIDADE\s+)?VALOR\s+(?:TOTAL|ESTIMADO)\s+(?:\(R\$\)|M[ÁA]XIMO|GERAL|DA\s+LICITA|GLOBAL)/);
      // a pesquisa de precos da IN 75/2021 depois do nome: "...Tipos B e C IN
      // 75/2021 Art. 5 Incico i: 13890,000..." (Caarapó/MS, PE 35, itens 20 e 22)
      corta(/\sIN\s+\d{1,3}\/\d{4}\s+Art\.?\s*\d/);
      // e o timbre "P. M. CAARAPÓ-MS" com a planilha atras (o mesmo edital, item 82)
      corta(/\sP\.\s?M\.\s+[A-ZÀ-Ú]{3,}/);
      corta(/\s\(Valores expressos em Reais/);
      // a cidade, a unidade e a quantidade da planilha, e os precos: "...3 UN.
      // LAVRAS UNIDADE 39, -R$ 230,30-..." (Lavras/MG, edital 370, item 34)
      corta(/\s[A-ZÀ-Ú][A-ZÀ-Ú ]{2,30}\s+UNIDADE\s+\d{1,5},?\s+-?R\$/);
      // o preco, o numero, a quantidade, o codigo e o nome do item seguinte:
      // "...para item R$ 597,95 30 1 420876 CORTINA DE AR – 150 CM" (Itaberaí/GO,
      // edital 178, itens 30 e 31)
      corta(/\sR\$\s*[\d.]+,\d{2}\s+\d{1,4}\s+\d{1,4}\s+\d{5,7}\s+[A-ZÀ-Ú]/);
      // ou o preco unitario e o total com quatro casas, e o numero e o nome do
      // seguinte: "ESPREMEDOR INDUSTRIAL 1043,2667 3129,8000 41 FACA 1000,00
      // UNIDADE" (Guatapará/SP, item 40)
      if (n) corta(new RegExp('\\s[\\d.]+,\\d{4}\\s+[\\d.]+,\\d{4}\\s+0*' + (n + 1) + '\\s+\\p{Lu}', 'u'));
      // o quadro do aviso depois do objeto: "...ANEXO I. CONDIÇÃO DA PARTICIPAÇÃO
      // EXCLUSIVA PARA EPPS..." (Caxias do Sul/RS, aviso 51)
      corta(/\sCONDI[ÇC][ÃA]O DA PARTICIPA[ÇC][ÃA]O/);
      // e o que sobra ali e o OBJETO ("APARELHO DE AR CONDICIONADO PARA O NOVO
      // AUDITÓRIO ..., CONFORME TERMO DE REFERÊNCIA – ANEXO I."), sem medida
      // nenhuma: nao e especificacao, e o rotulo do catalogo fica no lugar
      if (t.length < 300 && !/\d/.test(t) && /conforme\s+(?:o\s+)?termo\s+de\s+refer[êe]ncia/i.test(t)) t = '';
      // o nome do orgao, em maiusculas, depois do ponto final: "...12 MESES.
      // HOSPITAL BENEFICENTE DR. CÉSAR SANTOS." (Passo Fundo/RS, edital 38)
      // (tambem colado no ponto ou depois de travessao: "...VOLTAGEM
      // 220V.HOSPITAL BENEFICENTE..." e "...68 CM. - HOSPITAL BENEFICENTE DR
      // CÉSAR SANTOS.", itens 1 a 3 do mesmo edital)
      t = t.replace(/(?:(?<=\.)\s*|\s+[-–]\s+)(?:HOSPITAL|PREFEITURA|C[ÂA]MARA|SECRETARIA|FUNDA[ÇC][ÃA]O|INSTITUTO|UNIVERSIDADE|CONS[ÓO]RCIO)\s[A-ZÀ-Ú .]{3,80}$/, '');
      // o codigo do catalogo e a unidade: "...acionamento da água. 307496
      // unidade" (São Paulo/SP, edital 613, item 3)
      t = t.replace(/\s+\d{5,7}\s+(?:unidade|UNIDADE|und|UND|un|UN)\.?$/, '');
      // e a quantidade da linha que o corte deixou no fim ("...2 PORTAS 01 unidade")
      if (q) t = t.replace(/\s+(\d{1,5})\s+(unidades?|und?|pe[çc]as?)\.?\s*$/i, (todo, k) => (+k === q ? '' : todo));
      // ou a quantidade sozinha, depois do ponto final ou da tensao: "...voltagem
      // 220V. 07", "...gancho). 10", "...voltagem 220V 05" (Tupancireta/RS, edital
      // 94, 06/10/2026). So depois de pontuacao ou de "220V": "capacidade 20"
      // fica, que ali o numero e a medida.
      if (q) t = t.replace(new RegExp('(?:(?<=[.)])|(?<=\\d\\s?[Vv]))\\s+0*' + q + '$'), '');
      // No MEIO do texto, tirando so o pedaco: o cabecalho da tabela que a folha
      // nova repete ("LOTE ITEM ESPECIFICAÇÃO CATMAT UNID DE MEDIDA QUANT TOTAL
      // VALOR UNITÁRIO VALOR TOTAL", São Paulo/SP, edital 132, item 7), o timbre
      // da Camara com o numero da folha ("CÂMARA MUNICIPAL DE PARANAVAÍ Estado do
      // Paraná - 6 -", Paranavaí/PR, itens 1 a 4) e o rodape com o CEP e o lema
      // da cidade (": 99440-000 20 Capital Gaúcha da Energia Elétrica", Salto do
      // Jacuí/RS, itens 2, 3, 27 e 39)
      t = t.replace(/\s*\bLOTE\s+ITEM\s+ESPECIFICA[ÇC][ÃA]O(?:\s+CATMAT)?\s+UNID(?:ADE)?\.?(?:\s+DE\s+MEDIDA)?\s+QUANT(?:IDADE)?\.?(?:\s+TOTAL)?\s+VALOR\s+UNIT[ÁA]RIO\s+VALOR\s+TOTAL\s*/g, ' ')
        .replace(/\s*\b(?:C[ÂA]MARA|PREFEITURA)\s+MUNICIPAL\s+DE\s+[A-ZÀ-Ú][A-ZÀ-Ú ]{2,40}?\s+Estado\s+d[oe]\s+\S+(?:\s+\S+){0,3}?\s+-\s*\d{1,3}\s*-\s*/g, ' ')
        .replace(/\s*(?:CEP\s*)?:?\s*\d{5}-\d{3}\s+\S{1,4}\s+Capital\s+Ga[úu]cha\s+da\s+Energia\s+El[ée]trica\s*/g, ' ');
      // as colunas de quantidade e preco de quatro casas decimais: "AR
      // CONDICIONADO 9000 BTUS SPLIT INVERTER 17,0000 UNIDA 2.220,3175
      // 37.745,3975 CONDICIONADOR DE AR...", "PROTEÇÃO ANTI- UNIDADE 50,0000 5
      // CORROSIVO" e o "UNIDADE" no fim (Guiratinga/MT, edital 047)
      t = t.replace(/\s\d{1,3}(?:\.\d{3})*,0000\s+UNIDA(?:DE)?\s+[\d.]+,\d{4}\s+[\d.]+,\d{4}(?=\s)/g, '')
        .replace(/\s+UNIDADE\s+\d{1,3}(?:\.\d{3})*,0000\s+\d{1,3}(?=\s)/g, '')
        .replace(/(?<=\S)\s+UNIDA(?:DE)?$/, '')
        // o cabecalho do relatorio de cotacao no meio da faixa de temperatura:
        // "AJUSTÁVEL ENTRE -18 UNIDADE de Hospital Beneficente Dr. César Santos
        // 22/09/2026 13:31 MARISA PICCININI BERTAO 5 Cotações de Preços ºC E 8°C"
        // (Passo Fundo/RS, edital 38, item 4)
        .replace(/\s*(?:UNIDADE\s+)?de\s+[^\d]{5,80}?\s+\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}\s+[A-ZÀ-Ú ]{3,60}?\s+\d{1,3}\s+Cota[çc][õo]es\s+de\s+Pre[çc]os\s*/g, '')
        // o rodape do edital padrao da Prefeitura de Sao Paulo, com a linha de
        // autenticidade embaralhada: "...seletores de autenticidade na deste
        // documento. dchs`k L oqdfân ... Edital de Pregão – Bens e Serviços - Lei
        // nº 14.133, de 2021 temperatura independentes" (edital 132, item 7)
        .replace(/\s+autenticidade\s.{0,40}?deste\s+documento\..{0,220}?Lei\s+n[º°o]\s*14\.133,?\s+de\s+2021(?=\s)/g, '')
        // a coluna "UNIDADE" impressa por cima da palavra: "8 FUNIDADEÇÕES" e
        // "8 FUNÇÕES" (Carmo do Rio Verde/GO, item 60). So na frente do Ç, que
        // nenhuma palavra tem — "COMUNIDADES" fica como esta.
        .replace(/(?<=\p{Lu})UNIDADE(?=Ç)/gu, 'UN')
        // e o carimbo lido no meio da linha do motor: "(1,5A) estado de Minas
        // Gerais ERA a e) Lu LE 190W" (Ressaquinha/MG, item 7)
        .replace(/\s+estado\s+de\s+Minas\s+Gerais\s+ERA\b[^\d]{0,20}?(?=\s\d)/g, '')
        // a coluna "CÓD." que fecha a linha (Paranavaí/PR, itens 1 a 4)
        .replace(/\s+C[ÓO]D\.?$/, '')
        // e o aviso da foto, que nao vem junto: "...Com controle remoto
        // Considerar foto como referências para item" (Itaberaí/GO, itens 30 e 31)
        .replace(/\s*Considerar\s+(?:a\s+)?foto\s+como\s+refer[êe]ncias?(?:\s+para\s+(?:o\s+)?item)?\.?$/i, '');
      // o numero do item anterior entre a unidade e o campo seguinte:
      // "Potência: 62 W 29 Tensão: 220 V" no item 30 (Itaberaí/GO)
      if (n > 1) t = t.replace(new RegExp('(?<=\\d\\s?(?:W|V|cm|CM|mm|kg|L|Hz))\\s+0*' + (n - 1) + '\\s+(?=\\p{Lu}\\p{Ll}+:)', 'u'), ' ');
      // e o preco do proprio item entre duas medidas: "...59,00 cm x R$17.567,55
      // 84,50 cm" (Planalto/RS, edital 39, item 1)
      if (+it[4] > 0) {
        const [ip, dp] = (+it[4]).toFixed(2).split('.');
        const valor = ip.replace(/\B(?=(\d{3})+$)/g, '.').replace(/\./g, '\\.?') + ',' + dp;
        t = t.replace(new RegExp('\\s*R\\$\\s?' + valor + '(?![\\d,])', 'g'), '');
        // e a quantidade e o preco da linha sem o "R$", com o total e o numero da folha,
        // onde a celula atravessa a virada e continua em minuscula: "...indicador luminoso
        // de 9 182,50 Total item: 1.642,50 24 funcionamento, peso...", "...gabinete 1
        // 2.475,68 26 lavável" (Nicolau Vergueiro/RS, edital 11; usuario, 03/11/2026: "os
        // valores do produto perdidos no meio do edital")
        if (q > 0) t = t.replace(new RegExp('\\s0*' + q + '\\s+' + valor + '(?:\\s+Total\\s+item:\\s*[\\d.]+,\\d{2})?(?:\\s+\\d{1,3})?(?=\\s+[a-zà-ÿ])', 'gu'), '');
        // (com o "Total item:", a quantidade pode nao bater com a do PNCP: 3 no edital e 1 no
        // PNCP no gaveteiro do item 5)
        t = t.replace(new RegExp('\\s\\d{1,4}\\s+' + valor + '\\s+Total\\s+item:\\s*[\\d.]+,\\d{2}(?:\\s+\\d{1,3})?(?=\\s+[a-zà-ÿ])', 'gu'), '');
        // e o preco sozinho entre duas palavras, onde a celula atravessou a folha e o
        // rodape ja saiu: "...CONFORME SOLICITAÇÃO, JARRA COM 345,95 CAPACIDADE TOTAL
        // MÍNIMA DE 3 LITROS" (Três Pontas/MG, PRE 100, item 2, 04/11/2026)
        t = t.replace(new RegExp('(?<=\\p{L})\\s' + valor + '(?=\\s+\\p{L})', 'gu'), '');
      }
      // e o preco unitario e o total, o primeiro com quatro casas, no meio da
      // frase: "...baixo nível de ruído, 1.890,0000 9.450,0000 tensão 220 V"
      // (Juiz de Fora/MG, edital 093), "...SEM FIO - AR 5.456,3300 5.456,33
      // CONDICIONADO SPLIT" (Caarapó/MS, item 24)
      t = t.replace(/\s\d{1,3}(?:\.\d{3})*,\d{4}\s+\d{1,3}(?:\.\d{3})*,\d{2,4}(?=\s)/g, '');
      // e a coluna do LOCAL de destino na frente, antes do CATMAT: "Complexo de
      // Alimentos 632259 Batedeira planetária", "Complexo Ala Norte 414531 Banho
      // maria digital" (UFCSPA, Porto Alegre/RS, edital 104). Sai quando nenhuma
      // palavra da frente esta no rotulo do item, ou quando a mesma frente abre
      // outros itens do edital e alguma palavra dela nao esta no rotulo
      // ("Complexo de Alimentos" no "Processador Alimentos"): "Geladeira 291026
      // Frost free" fica, e so o codigo sai, logo abaixo.
      const local = LOCAL_NA_FRENTE.exec(t);
      if (local) {
        const doRotulo = new Set(palavrasDoItem(it[1]));
        const pal = fatia(local[1]).filter(util).map(limpaNum);
        const noRotulo = pal.filter(w => doRotulo.has(w)).length;
        if (noRotulo < pal.length && (noRotulo === 0 || locais.get(local[1]) >= 2)) t = t.slice(local[0].length);
      }
      // e o codigo do catalogo (CATMAT) que a coluna ao lado enfiou no meio da
      // frase: "Gás refrigerante 619108 R410a", "Unidade interna 453530
      // evaporadora", "INMETRO/PROCEL: A; 63899 Classificação" (Maria Helena/PR,
      // edital 47). Nao o numero de norma ("NBR 14177", "ABNT/NBR/ 603351") nem o
      // que tem unidade depois ("12000 BTUs", "60000 kcal").
      t = t.replace(/(?<!(?:NBR|NM|IEC|ISO|n[º°o]|Lei|Decreto|Portaria|Resolu[çc][ãa]o)\/?\s?)(?<=[\p{L};:,.)])\s\d{5,6}(?=\s+\p{L})(?!\s+(?:btu|kcal|rpm|watt|w|l|litro|lt|mm|cm|m|kg|g|v|volt|hz|h|hora|ciclo|pa|psi|bar|m3|m³|m2|m²|ml|un|unid|unidade|pe[çc]a)s?(?!\p{L}))/giu, '');
      // O nome duas vezes, que e o que o corte deixou: "VENTILADOR DE PAREDE- 60
      // CM- 127V - VENTILADOR DE PAREDE- 60 CM- 127V" (Caarapó/MS, item 82)
      t = semRepeticao(t);
      t = t.replace(/^(.{20,}?)\s*[-–—.]?\s*\1\.?$/i, '$1')
      // e o travessao que ligava ao "UNIDADE" que saiu: "...2 TIGELAS 220V -
      // UNIDADE" (Carmo do Rio Verde/GO, itens 53 a 59)
        .replace(/(?<=\S)\s+[-–]\s*$/, '');
    }
    // O timbre da folha no MEIO do texto, com o nome do municipio do edital: "...
    // Profundidade máxima: 400 mm. Estado do Paraná MUNICÍPIO DE GUAÍRA
    // CARACTERÍSTICAS • ..." (Guaíra/PR, PCE 175, itens 1 e 2, 06/10/2026). So
    // com "Estado de/do" e "Municipio de" + o nome do proprio municipio.
    {
      const nomeMun = String(e[C.municipio] || '').trim();
      if (nomeMun) {
        const mun = nomeMun.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
        t = t.replace(new RegExp('\\s(?:\\S+\\.gov\\.br\\s+)?(?:\\d{1,3}\\s+)?Estado\\s+d[oe]\\s+\\S+(?:\\s+d[oe]\\s+\\S+)?\\s+(?:MUNIC[ÍI]PIO|Munic[íi]pio|PREFEITURA\\s+MUNICIPAL|Prefeitura\\s+Municipal)\\s+[Dd][Ee]\\s+' + mun + '(?=\\s)', 'giu'), '');
        // e a unidade e a quantidade da linha com o cabecalho da folha seguinte,
        // no meio ou no fim: "...Garantia mínima de 1 ano und 04 MUNICÍPIO DE IVOTI
        // secretaria Municipal de Educação 14" e "Garantia mínima und 01 MUNICÍPIO
        // DE IVOTI secretaria Municipal de Educação de 1 ano." (Ivoti/RS, 07/10/2026)
        t = t.replace(new RegExp('\\s+(?:und|unid|un)\\.?\\s+\\d{1,4}\\s+MUNIC[ÍI]PIO\\s+DE\\s+' + mun + '(?:\\s+secretaria\\s+municipal\\s+de\\s+\\p{L}+)?(?:\\s+\\d{1,3}(?=\\s*$))?', 'giu'), '');
        // e o fim do timbre em maiusculas que o RODAPE cortou na metade: ele tira
        // "ESTADO DE" e ate 24 letras, o que em "ESTADO DE SANTA CATARINA MUNICIPIO
        // DE CHAPECÓ" para no MUNICIPIO e deixa "DE CHAPECÓ" no meio da frase:
        // "capacidade mínima de DE CHAPECÓ 300 litros", "LAVADORA DE ROUPAS DE
        // CHAPECÓ AUTOMÁTICA" (Chapecó/SC, edital 069 - FMS, itens 25, 27 e 35,
        // 04/11/2026). So quando o timbre inteiro esta no texto do edital, com o
        // nome em maiusculas e sem MUNICIPIO, PREFEITURA, CIDADE ou SEDE antes.
        const MUN = nomeMun.toLocaleUpperCase('pt-BR'), MUN_SEM = normIgual(nomeMun).toUpperCase();
        const munM = [...new Set([MUN, MUN_SEM])].map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|');
        if (!timbreComMunicipio.has(e[C.path])) {
          const todo = (v.secoes || []).map(s => s.texto).join(' ');
          timbreComMunicipio.set(e[C.path], new RegExp('ESTADO\\s+D[EO]\\s+(?:[A-ZÀ-Ú]+\\s+){1,4}?MUNIC[ÍI]PIO\\s+DE\\s+(?:' + munM + ')(?![A-ZÀ-Ú])', 'u').test(todo));
        }
        if (timbreComMunicipio.get(e[C.path]))
          // (nem depois do pedaco de "MUNICIPIO" que o RODAPE deixa, "IO DE NOVO CABRAIS
          // NOSSA MAIOR OBRA É O SER HUMANO": esse sai inteiro mais adiante — Novo
          // Cabrais/RS, edital 42, item 8)
          t = t.replace(new RegExp('(?<!(?:MUNIC[ÍI]PIO|PREFEITURA|MUNICIPAL|CIDADE|SEDE|COMARCA|munic[íi]pio|cidade|sede|\\s[A-ZÀ-Ú]{0,7}IO))\\s+DE\\s+(?:' + munM + ')(?=[\\s,.;:]|$)', 'gu'), '');
        // e a segunda linha do timbre, que vem depois de "PREFEITURA MUNICIPAL DE
        // <nome>" em toda folha e fica quando o RODAPE tira a primeira: "...com baixo
        // consumo de energia 05 Centro Administrativo Arthur Pedro Müller (classificação
        // “a”)" (Portão/RS, edital 74, itens 2 e 21, 04/11/2026). A linha e a que o
        // proprio edital repete pelo menos 3 vezes depois do nome, com o numero da
        // folha; sai com a quantidade e o preco da linha de cima, quando estao antes.
        if (!caudaDoTimbre.has(e[C.path])) {
          const todo = (v.secoes || []).map(s => s.texto).join(' ').replace(/\s+/g, ' ');
          const cont = new Map();
          for (const m of todo.matchAll(new RegExp('PREFEITURA\\s+MUNICIPAL\\s+DE\\s+(?:' + munM + ')\\s+((?:\\p{Lu}\\p{Ll}+|d[aeo]s?|e)(?:\\s+(?:\\p{Lu}\\p{Ll}+|d[aeo]s?|e)){1,6})\\s+\\d{1,3}(?=\\s)', 'gu')))
            cont.set(m[1], (cont.get(m[1]) || 0) + 1);
          const [cauda, vezes] = [...cont].sort((a, b) => b[1] - a[1])[0] || [];
          caudaDoTimbre.set(e[C.path], vezes >= 3 && /^\p{Lu}/u.test(cauda) ? cauda : null);
        }
        // (e, no fim, a quantidade da coluna com zero na frente e o numero da secao
        // seguinte: "...com apoio de pés ajustável. 02 5." — Portão/RS, edital 74,
        // item 23, onde o termo emenda a tabela no "2. FUNDAMENTAÇÃO")
        t = t.replace(/(?<=[.;])\s+0\d\s+\d{1,2}\.?\s*$/, '')
          // (e o total do grupo e o titulo do grupo seguinte: "...manual de instruções
          // em português Total Grupo I (R$) 2.275,10 GRUPO II - PURIFICADORES" —
          // UNESP, Guaratinguetá/SP, contratação direta 134, item 1, 04/11/2026)
          .replace(/\s+Total\s+(?:do\s+)?(?:Grupo|Lote)\s+(?:[IVXLC]+|\d{1,3})\s*\(R\$\)[\s\S]*$/i, '')
          // (e a coluna da unidade na frente: "UNIDADE LIQUIDIFICADOR DOMÉSTICO ...",
          // Três Pontas/MG, PRE 100, item 2, 04/11/2026)
          .replace(/^(?:UNIDADES?|UNID\.?|UND)\s+(?=\p{Lu}{4})/u, '')
          // (lista de 05/11/2026) o titulo do item seguinte do termo: "...tensão de 127 V.
          // 1.3.56 ITEM 56" (Moreira Sales/PR, PE 34, itens 50, 51 e 57)
          .replace(/\s*"?\s*\b\d\.\d{1,2}\.\d{1,3}\s+ITEM\s+\d{1,3}(?:\s*[-–]\s*"?)?\s*$/, '')
          // o cabecalho do lote seguinte: "...Lote de itens: 10 ITEM Código PRODUTO/SERVIÇO
          // UN QT" (Carambeí/PR, PCE 63)
          .replace(/\s+Lote\s+de\s+itens:\s*\d+\s+ITEM\s+C[óo]digo\b[\s\S]*$/, '')
          // as colunas de preco vazias: "...CONFORME TERMO DE REFERÊNCIA R$" (Dois Irmãos/RS)
          .replace(/\s+R\$(?:\s*R\$)?\s*$/, '')
          // as observacoes gerais de todos os itens depois do ultimo (Itanhandu/MG, item 26)
          .replace(/\s+Observa[çc][õo]es\s+Gerais:\s+1\.\s[\s\S]*$/, '')
          // e a coluna da unidade no fim: "...PARA TRITURAR GELO unidade" (Monte Azul/MG, PE 026)
          // (no singular e sem numero antes: "caixa com 24 unidades", Cascavel/PR, fica)
          .replace(/(?<!\bpor|\bcada|\bde|\d)\s+(?:unidade|und|unid\.?)\s*$/, '')
          // (lista de 06/11/2026) "embalagem original do fabricante. ??" (Guarapuava/PR), "...
          // unidade exclusiva ME /EPP" (Jaguariúna/SP), "TOTAL GERAL" (Itobi/SP), "Total Máximo do
          // Lote" (Paranavaí/PR) e o timbre de São Marcos/RS ("– RS CENTRO ADM. MUN. PREF. MANOEL
          // RAMOS DE CASTILHOS “DOE SANGUE...” : (54) 3291.9900")
          .replace(/\s+\?\?\s*$/, '')
          .replace(/\s+TOTAL\s+GERAL\s*$/, '')
          .replace(/\s+Total\s+M[áa]ximo\s+do\s+Lote\s*$/, '')
          // (lista de 09/11/2026) o modo de disputa da linha e o rodape do portal: "... Ampla concorrência
          // Fechado A autenticidade do documento pode ser verificada..." (São Borja/RS, edital 63); as colunas
          // "unid 1 150049 NÃO" e "unid 1 327793 10% Normal" antes do campus de entrega e o "LOTE/GRUPO 1:
          // GRUPO" do fim (IFSC, Florianópolis/SC, edital 203)
          .replace(/\s+(?:Ampla\s+concorr[êe]ncia|Exclusivo|Cota\s+reservada|Cota\s+principal)\s+(?:Fechado|Aberto)\b[\s\S]*$/, '')
          .replace(/\s+(?:unid|Unid|UNID|UNIDADE|Um\.)\s+\d{1,4}\s+\d{5,7}\s+(?:N[ÃA]O|\d{1,2}%\s+Normal)(?:\s+[\d.]+,\d{1,2}(?:\s+[\d.]+,\d{1,2})?)?(?=\s|$)/, '')
          .replace(/\s+LOTE\/GRUPO\s+\d{1,3}:\s+GRUPO\s*$/, '')
          // (lista de 12/11/2026) o titulo e o cabecalho da tabela seguinte, a da cota reservada:
          // "...CONFORME NBR/ABNT VIGENTES. COTA RESERVADA (ME e EPP) ITENS QUANT. UNID. DESCRIÇÃO VLR.
          // UNIT. VLR. TT." (Santa Rita do Passa Quatro/SP, edital 43, item 5, que nao e de cota)
          .replace(/\s+(?:COTA\s+(?:RESERVADA|PRINCIPAL|EXCLUSIVA)\s*(?:\([^()]{1,30}\))?\s+)?ITE(?:NS|M)\s+QUANT\.?\s+UNID\.?\s+DESCRI[ÇC][ÃA]O\s+VLR\.?\s+UNIT\.?\s+VLR\.?\s+(?:TT|TOTAL)\.?\s*$/, '')          // (o timbre cai no meio da frase, e o texto continua depois dele: so ele sai)
          .replace(/\s*(?:[–-]\s*RS\s+)?CENTRO\s+ADM\.\s+MUN\.\s+PREF\.[^”]{0,80}”\s*:?\s*(?:\(\d{2}\)\s*[\d.\s-]{8,12}(?=\s|$))?(?:DATA\s*$)?/g, ' ')
          .trim()
          // e na frente, as colunas "Unidade 397100 03" (Charqueadas/RS) e o codigo "2053- "
          // (São Marcos/RS, item 27)
          .replace(/^Unidade\s+\d{4,7}\s+\d{1,4}\s+(?=\p{Lu})/u, '')
          .replace(/^\d{3,5}-\s+(?=\p{Lu})/u, '');
        {
          // a quantidade do proprio item depois da frase fechada ("...VIGENTE. 6", Unaí/MG,
          // item 235), a unidade e a quantidade no meio ("...DE unidade 6,00 COBRE", Monte
          // Azul/MG, item 141) e o numero e a quantidade do item seguinte, com a unidade "UM"
          // ("...30CM. 10 12 UM", Itanhandu/MG, item 9)
          const qtdItem = Math.round(+it[2] || 0);
          if (qtdItem > 0) t = t.replace(new RegExp('(?<=[.;])\\s+0*' + qtdItem + '\\s*$'), '')
            .replace(new RegExp('\\s+unidade\\s+0*' + qtdItem + ',00(?=\\s)', 'g'), '');
          t = t.replace(new RegExp('\\s+0*' + (+it[0] + 1) + '\\s+\\d{1,4}\\s+UM\\s*$'), '');
        }
        const cauda = caudaDoTimbre.get(e[C.path]);
        if (cauda)
          t = t.replace(new RegExp('(?:\\s+(?:un\\s+)?\\d{1,3}(?:\\s+[\\d.]+,\\d{2})?)?\\s+' + cauda.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '(?:\\s+\\d{1,3})?(?=\\s|$)', 'gu'), '');
      }
    }
    // O numero do CEP que o timbre da folha deixou para tras, sem o "CEP": "...
    // ESMALTADO A FOGO, : 36.970-000 ACOMPANHA 2 GRELHAS" (Manhumirim/MG, edital
    // 029, item 17, 06/10/2026).
    t = t.replace(/\s+:\s*\d{2}\.?\d{3}-\d{3}(?=\s|$)/g, '');
    // A quantidade e a unidade "UD" da linha na frente, e o comeco da linha
    // seguinte no fim: "41 UD GELADEIRA/REFRIGERADOR FROST FREE ..." e "...
    // GARANTIA DO FORNECEDOR 12 MESES. 49 29538 69 UD" (Assis Chateaubriand/PR,
    // edital 30, itens 48 e 106); a unidade solta no fim ("Garantia mínima de um
    // ano. unid", Ivoti/RS) e o "R$" da coluna vazia ("220 V. R$", Belmonte/SC)
    t = t.replace(/^\d{1,4}\s+UD\s+(?=\p{Lu})/u, '')
      .replace(/\s\d{1,4}\s+\d{4,7}\s+\d{1,5}\s+UD$/, '')
      .replace(/\s+(?:unid|und)\.?$/i, '')
      .replace(/\s+R\$\s*$/, '');
    // A descricao repetida pela celula, com uma palavra que o OCR leu diferente na
    // segunda vez: "...COM TRÊS TORNEIRAS DE ÁGUA GELADA - BEBEDOURO INDUSTRIAL ...
    // COM IRES TORNEIRAS DE ÁGUA GELADA" (Caarapó/MS, PE 35, item 14, 06/10/2026).
    // Fica a primeira metade quando as duas tem as mesmas palavras menos uma.
    for (const m of t.matchAll(/\s[-–]\s/g)) {
      const a = normIgual(t.slice(0, m.index)).split(/\s+/).filter(Boolean);
      const b = normIgual(t.slice(m.index + m[0].length)).split(/\s+/).filter(Boolean);
      if (a.length >= 8 && a.length === b.length && a.filter((w, i) => w !== b[i]).length <= 1) { t = t.slice(0, m.index); break; }
    }
    // A coluna da garantia, que vem depois da unidade e da quantidade e fica no
    // fim sem o nome quando as duas saem: "...compatível com as normas vigentes
    // 12 meses", da linha "... vigentes Unidade 02 12 meses 05 Mesa" sob o
    // cabecalho "Unidade Quantidade Garantia mínima" (Penápolis/SP, edital 101,
    // item 4, 06/10/2026). So quando o texto nao fala de garantia.
    if (!/garantia/i.test(t)) t = t.replace(/(?<=\p{L}{3})(?<!\b(?:de|validade|prazo|m[íi]nim[oa]|durante|por|at[ée]|em|com|uso|vida))\s(\d{1,2}) meses$/iu, '. Garantia: $1 meses');
    // A unidade e a quantidade da linha, que ficaram no meio do texto quando o
    // rodape da folha saiu: "...Injetor de gás horizontal. UN 2 Bandeja coletora
    // de resíduos" (Paraisópolis/MG, edital 202, item 8, 06/10/2026). So com a
    // quantidade do proprio item, entre fim de frase e palavra.
    {
      const q = Math.round(+it[2] || 0);
      if (q) t = t.replace(new RegExp('(?<=[.;])\\s+(?:UNIDADES?|UNID|UND|UN)\\.?\\s+0*' + q + '(?:,0+)?(?=\\s+\\p{Lu}\\p{Ll})', 'gu'), '');
    }
    // O comeco do timbre da folha seguinte, com o nome do MUNICIPIO do edital, e
    // o numero e o codigo da linha seguinte antes dele: "...GARANTIA DE 12 MESES
    // 8 113588 DE PORTO BELO" (Porto Belo/SC, item 7, 05/10/2026) — o resto do
    // timbre ja tinha saido. So com o nome do proprio municipio, para nao cortar
    // um "DE ALTA RESISTENCIA" de especificacao.
    {
      const mun = normIgual(e[C.municipio]).replace(/[^a-z ]/g, ' ').trim();
      const tn = normIgual(t);
      if (mun && tn.length === t.length) {
        const m = new RegExp('(?:\\s+\\d{1,4}\\s+\\d{4,9})?\\s+(?:estado\\s+d[eo]\\s+\\S+(?:\\s+\\S+)?\\s+)?(?:municipio\\s+|prefeitura\\s+municipal\\s+)?de\\s+'
          + mun.split(/\s+/).join('\\s+') + '\\s*[-\u2013]?\\s*$').exec(tn);
        if (m && m.index > 60) t = t.slice(0, m.index);
      }
    }
    it[6] = t.replace(/\s{2,}/g, ' ').trim();
  }

  rastro('antes da habilitacao');
  // TEXTO DE HABILITACAO no lugar do produto. A geladeira do item 2 de
  // Santos/SP (aviso 098/2026) saiu com "Registro Comercial, no caso de empresa
  // individual." — o recorte ancorou no "1.2." da lista de documentos exigidos,
  // achando que era o item 2, porque o rotulo do PNCP ("RefrigeradorGeladeira")
  // nao aparece no texto (28/09/2026).
  //
  // Descritivo que NAO cita produto da casa em lugar nenhum e fala de documento
  // de empresa nao e especificacao de nada: sai, e o item cai na regra abaixo
  // (descricao do catalogo do PNCP), que ai e a informacao certa.
  {
    const HABILITACAO = /registro comercial|contrato social|ato constitutivo|empresa individual|certidao negativa|habilitacao juridica|regularidade fiscal|balanco patrimonial|sociedade (?:empresaria|por acoes)|procuracao|documentos de eleicao/;
    const doRadar = new Set((e[C.itens] || []).map(x => String(x[5])));
    for (const it of v.itens) {
      if (!it[6] || it[9] || !doRadar.has(String(it[0]))) continue;
      const t = normIgual(it[6]);
      if (termoDaCategoria(t) !== -1 || !HABILITACAO.test(t)) continue;
      it[6] = '';
      habilitacaoTirada++;
    }
    // E a SOBRA do item anterior: o liquidificador de 2 L do item 15 de Palmeiras
    // de Goias/GO saiu com "Garantia minima de 12 meses; Manual em portugues.", o
    // fim da linha do liquidificador industrial do item 14 — a tabela nao tem o
    // numero do item e a linha nao foi achada (30/09/2026). Curto, sem produto
    // nenhum, e o rotulo do PNCP ja e a especificacao: vale o rotulo.
    for (const it of v.itens) {
      if (!it[6] || it[9] || !doRadar.has(String(it[0]))) continue;
      const t = normIgual(it[6]);
      if (t.length >= 120 || termoDaCategoria(t) !== -1) continue;
      if (termoDaCategoria(normIgual(it[1])) === -1 || !rotuloServeDeDescritivo(it[1])) continue;
      // nem a primeira palavra do rotulo: "ASPIRADOR INDUSTRIAL 2000W 70L 220V"
      // (Ressaquinha/MG) e o texto curto do proprio edital, e fica
      const nome = (normIgual(it[1]).match(/[a-z]{4,}/) || [''])[0];
      if (nome && t.includes(nome)) continue;
      it[6] = '';
      sobrasTiradas++;
    }
  }

  // O fim da linha que sobra depois de todas as limpezas acima, so depois do
  // ponto final: a unidade com a coluna de beneficio ("...INDICAR MARCA. UN
  // EXCLUSIVO") e, no ultimo item da tabela, o titulo da secao seguinte do
  // edital ("...ENVIAR CATALOGO. 2. DO REGISTRO DE PRECOS") — Porto Alegre/RS,
  // edital 333, 08/10/2026. Repete ate parar: um pode estar atras do outro.
  // E o timbre da folha com o nome do proprio municipio no meio da frase:
  // "...QUANTO AO DESEMPENHO, CÂMARA MUNICIPAL DE BOM JARDIM DE MINAS
  // SEGURANÇA, EFICIÊNCIA..." (Bom Jardim de Minas/MG, edital 6, item 6,
  // 14/10/2026). Nao depois de preposicao: "ENTREGA NA CÂMARA MUNICIPAL DE..."
  // e texto do item.
  const timbreDoMunicipio = e[C.municipio] ? new RegExp('(?<!\\b(?:NA|DA|À|A|PARA|PELA|NO|DO|EM|AO)\\s)\\s(?:C[ÂA]MARA|PREFEITURA)\\s+MUNICIPAL\\s+DE\\s+'
    + municipioEmMaiusculas(e[C.municipio])
    // e o estado na linha de baixo do timbre: "...FACAS EM AÇO INOX COM
    // PREFEITURA MUNICIPAL DE IGUARAÇU ESTADO DO PARANÁ BORDAS EM ALUMINIO"
    // (Iguaracu/PR, edital 052, item 53, 15/10/2026)
    + '(?:\\s+ESTADO\\s+D[OEA]\\s+(?:PARAN[ÁA]|RIO\\s+GRANDE\\s+DO\\s+SUL|SANTA\\s+CATARINA|S[ÃA]O\\s+PAULO|MINAS\\s+GERAIS|GOI[ÁA]S|MATO\\s+GROSSO\\s+DO\\s+SUL))?'
    + '(?=\\s+\\p{Lu})', 'gu') : null;
  const temErrata = /onde\s+se\s+l[êe]/i.test(secoes);
  rastro('antes da descricao depois do preco');
  // A TABELA COM A DESCRICAO DEPOIS DO PRECO: "13 130801 4,00 UN 2.688,53
  // 10.754,12 FOGÃO INDUSTRIAL ... 14 130802 5,00 UN 246,50 1.232,50
  // LIQUIDIFICADOR – COM NO MÍNIMO 12 VELOCIDADES..." (Porto Belo/SC, edital
  // 263, 15/10/2026). O recorte, que espera a descricao ANTES do preco, dava ao
  // liquidificador o texto do fogao, deixava o numero e as colunas do item
  // seguinte no fim ("...GARANTIA DE 1 ANO; 17") e pegava a versao velha da
  // tabela, que o edital traz duas vezes. Aqui o texto do item e o que vem
  // depois da linha dele (numero, codigo, quantidade, unidade, o preco do
  // proprio item e o total), ate a linha seguinte, o timbre da folha, o "Total
  // Requisicao" ou a clausula seguinte; entre as copias, a mais parecida com o
  // nome do item no PNCP. So no edital que tem essa tabela (dez linhas ou mais).
  {
    const UNI = '(?:UN|UND|UNID|CX|PC|KG|PCT|PAR|JG|CJ|Unidade|UNIDADE)\\.?';
    const LINHA = new RegExp('(?:^|\\s)\\d{1,3}\\s+\\d{4,7}\\s+[\\d.]+,\\d{2}\\s+' + UNI + '\\s+[\\d.]+,\\d{2}\\s+[\\d.]+\\s?,\\s?\\d\\s?\\d\\s+(?=\\p{Lu})', 'gu');
    const plano = secoes.replace(/\s+/g, ' ');
    if ((plano.match(LINHA) || []).length >= 10) {
      const nz = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const pal = t => new Set(nz(t).split(/[^a-z0-9]+/).filter(w => w.length >= 3));
      const parecido = (a, b) => { const A = pal(a), Bp = pal(b); let i = 0; for (const w of A) if (Bp.has(w)) i++; return i / Math.max(1, Math.min(A.size, Bp.size)); };
      for (const it of v.itens) {
        if (it[9] || !(+it[4] > 0)) continue;
        const [int, cent] = (+it[4]).toFixed(2).split('.');
        const preco = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + cent;
        const re = new RegExp('(?:^|\\s)0*' + it[0] + '\\s+\\d{4,7}\\s+[\\d.]+,\\d{2}\\s+' + UNI + '\\s+' + preco + '\\s+[\\d.]+\\s?,\\s?\\d\\s?\\d\\s+(?=\\p{Lu})', 'gu');
        let melhor = null, nota = 0;
        for (const m of plano.matchAll(re)) {
          // o timbre da folha sai de onde estiver (a celula continua depois
          // dele: "...COPO; ESTADO DE SANTA CATARINA MUNICÍPIO DE PORTO BELO ...
          // Fone/Fax: 0**47 – 3369-4111 COMPRIMENTO DO FIO 1M; BIVOLT...")
          let c = (' ' + plano.slice(m.index + m[0].length, m.index + m[0].length + 4000))
            .replace(/\s*ESTADO\s+D[EOA]\s+[A-ZÀ-Ú ]{4,40}\s+MUNIC[ÍI]PIO\s+DE\s[\s\S]{0,500}?\d{4}\s*[-–]\s*\d{4}(?=\s)/gu, '');
          const fim = new RegExp(LINHA.source + '|\\s-?\\s*ESTADO\\s+D[EOA]\\s+\\p{Lu}{4}|\\s-?\\s*Total\\s+Requisi|\\s\\d{1,2}(?:\\.\\d{1,2})*\\s*[-–—]\\s*\\p{Lu}|\\s-?\\s*<\\/?\\s*[A-Za-z]{1,6}[\\s>]', 'u').exec(c);
          if (fim) c = c.slice(0, fim.index);
          c = c.replace(/\s*[-–—]\s*$/, '').trim();
          if (c.length < 20) continue;
          const p = parecido(c, it[1]);
          if (p > nota) { nota = p; melhor = c; }
        }
        if (melhor && nota >= 0.5 && melhor !== it[6]) { it[6] = melhor; descricaoDepoisDoPreco++; }
      }
    }
  }
  // A CELULA COM AS COLUNAS NO MEIO: "98 622129 PURIFICADOR DE ÁGUA Unidade 5
  // R$1.147,75 R$5.738,75 REFRIGERADO COM FILTRO E LUZ UV. Aquisição de
  // purificador..." (Ressaquinha/MG, edital 24, 21/10/2026: "Muitos com o
  // descritivo faltando por quebra de pagina ainda, como o edital de RESSAQUINHA"):
  // a leitura poe as colunas depois da primeira linha da descricao, e o resto
  // vem depois delas, ate o numero e o codigo do item seguinte. O rodape do
  // sistema de assinatura ("Rua PREFEITURA MUNICIPAL ... codigo: ...") e o brasao
  // lido como texto saem do meio.
  {
    const plano = secoes.replace(/\s+/g, ' ');
    const UNI = '(?:Unidade|UNIDADE|UN|UND|Und|KIT|Kit|PCT|CX|PAR|JG|CJ|Conjunto)\\.?';
    const COLS = new RegExp('(?:^|\\s)\\d{1,3}\\s+\\d{5,7}\\s+\\S[\\s\\S]{0,300}?\\s' + UNI + '\\s+[\\d.]+(?:,\\d{1,4})?\\s+R\\$\\s?[\\d.]+,\\d{2}\\s+R\\$\\s?[\\d.]+,\\d{2}\\s', 'g');
    if ((plano.match(COLS) || []).length >= 5) {
      const tiraRodape = t => t
        .replace(/\s*Rua\s+PREFEITURA\s+MUNICIPAL[\s\S]{0,900}?c[óo]digo:\s*[\dA-Fa-f-]{10,}/g, ' ')
        .replace(/(?:\s\S{1,3}){1,8}\s+(?=PREFEITURA\s+MUNICIPAL\s+DE\s)/g, ' ')
        .replace(/\s*PREFEITURA\s+MUNICIPAL\s+DE\s+[A-ZÀ-Ú][A-ZÀ-Ú ]{2,40}?\s+Estado\s+d[eo]\s+(?:Minas Gerais|S[ãa]o Paulo|Goi[áa]s|Paran[áa]|Santa Catarina|Rio Grande do Sul|Mato Grosso do Sul)(?:(?:\s\S{1,3}){1,8}(?=\s))?/g, ' ')
        .replace(/\s+/g, ' ').trim();
      const aMao = (manuais[e[C.path]] || {}).itens || {};
      for (const it of v.itens) {
        if (!(+it[4] > 0) || aMao[String(it[0])]) continue;
        // (so o descritivo curto ou que para no meio da frase: o longo e fechado
        // ja e a celula, e o que vem depois dela e outra coisa — a tabela
        // "Campus demandante Quantidade" do IFRS, Bento Gonçalves/RS, edital 442)
        // (e so o curto: o que para no meio da frase a junção da folha e a cópia
        // limpa completam adiante — Anastácio/MS, item 50, ganhava o "124" da folha)
        const atual = String(it[6] || '').trim();
        if (atual.length > 150) continue;
        const q = Math.round(+it[2] || 0);
        const [int, cent] = (+it[4]).toFixed(2).split('.');
        const preco = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + cent;
        const re = new RegExp('(?:^|\\s)0*' + it[0] + '\\s+\\d{5,7}\\s+(\\S[\\s\\S]{0,300}?)\\s' + UNI + '\\s+0*' + q + '(?:,0{1,4})?\\s+R\\$\\s?' + preco + '\\s+R\\$\\s?[\\d.]+,\\d{2}\\s', 'u');
        const m = re.exec(plano);
        if (!m) continue;
        let resto = plano.slice(m.index + m[0].length, m.index + m[0].length + 12000);
        const prox = new RegExp('\\s0*' + (+it[0] + 1) + '\\s+\\d{5,7}\\s+(?=\\p{Lu})', 'u').exec(resto);
        if (!prox) continue;
        resto = resto.slice(0, prox.index);
        // (sem o cabecalho da folha no meio, "ESTADO DE MATO GROSSO DO SUL
        // MUNICÍPIO DE ANASTÁCIO Coordenadoria...", e sem a tabela de
        // distribuicao "Campus demandante Quantidade" do IFRS no fim)
        const c = tiraRodape(tiraTimbre(m[1] + ' ' + resto, timbresDoEdital(secoes)))
          .replace(/[;,]?\s+Campus\s+demandante\s+Quantidade[\s\S]*$/i, '').trim();
        // (e so quando ganha texto de verdade: "LAVAR E S E C A R ROUPA" nao e
        // mais que "LAVAR E SECAR ROUPA", Sant'Ana do Livramento/RS)
        // (so letras: o "124" da folha que sobra do cabecalho nao e ganho —
        // Anastácio/MS, edital 41, item 50, ja vinha inteiro)
        const letras = t => String(t || '').replace(/[^\p{L}]/gu, '').length;
        if (c.length < 40 || letras(c) <= letras(it[6]) + 20) continue;
        // (a celula de verdade: o comeco dela e o comeco do que o recorte tinha)
        const nz = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (it[6] && !nz(c).startsWith(nz(it[6]).split(' ').slice(0, 3).join(' '))) continue;
        it[6] = c; it.length = Math.min(it.length, 9); descricaoDepoisDoPreco++;
      }
    }
  }
  // E a mesma tabela com lote e ordem na frente e a unidade antes da
  // quantidade: "LOTE ORDEM ITEM UNIDADE QTDE VALOR UNITÁRIO VALOR TOTAL
  // DESCRIÇÃO 1 1 52346 UNIDADE 2 2.387,70 4.775,40 CONDICIONADOR DE AR SPLIT
  // HI- WALL..." (Ubiratã/PR, edital 18, 21/10/2026: o recorte ficava com o nome
  // do catalogo). A linha e achada pelo numero, pela quantidade e pelo preco do
  // proprio item; o texto vai ate a linha seguinte, sem o rodape da assinatura
  // eletronica no meio.
  {
    const UNI = '(?:UNIDADE|Unidade|UN|UND|UNID|CX|PC|KG|PCT|PAR|JG|CJ)\\.?';
    const LINHA2 = new RegExp('(?:^|\\s)\\d{1,3}\\s+\\d{1,3}\\s+\\d{4,7}\\s+' + UNI + '\\s+[\\d.]+(?:,\\d{1,4})?\\s+[\\d.]+,\\d{2}\\s+[\\d.]+,\\d{2}\\s+(?=\\p{Lu})', 'gu');
    const plano = secoes.replace(/\s+/g, ' ');
    if ((plano.match(LINHA2) || []).length >= 3) {
      const aMao = (manuais[e[C.path]] || {}).itens || {};
      for (const it of v.itens) {
        // (o transcrito a mao ganha: o texto lido nao tem todas as folhas)
        if (!(+it[4] > 0) || aMao[String(it[0])]) continue;
        const q = Math.round(+it[2] || 0);
        const [int, cent] = (+it[4]).toFixed(2).split('.');
        const preco = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + cent;
        const re = new RegExp('(?:^|\\s)0*' + it[0] + '\\s+\\d{1,3}\\s+\\d{4,7}\\s+' + UNI + '\\s+0*' + q + '(?:,0{1,4})?\\s+' + preco + '\\s+[\\d.]+,\\d{2}\\s+(?=\\p{Lu})', 'gu');
        const achados = new Set();
        for (const m of plano.matchAll(re)) {
          let c = plano.slice(m.index + m[0].length, m.index + m[0].length + 6000)
            .replace(/\s*Assinatura\s+Eletr[ôo]nica\s*-\s*Verifique\s+pelo\s+QRCode[\s\S]{0,300}?P[áa]gina\s+\d+\s*\|\s*\d+\s*/g, ' ');
          const fim = new RegExp(LINHA2.source + '|\\s(?:VALOR TOTAL DA REQUISI|Total\\s+Requisi)', 'u').exec(c);
          if (fim) c = c.slice(0, fim.index);
          // (o bloco do item fecha no paragrafo da garantia: quando a linha
          // seguinte nao esta no texto lido, as de 3, 4, 9 e 10 de Ubiratã, o
          // texto corria pelos itens de fora)
          const gar = /\sGARANTIA\s+Garantia\b[^.]*\./.exec(c);
          if (gar) c = c.slice(0, gar.index + gar[0].length);
          c = c.replace(/\s+/g, ' ').trim();
          if (c.length >= 30) achados.add(c);
        }
        if (achados.size === 1) { const c = [...achados][0]; if (c !== it[6]) { it[6] = c; it.length = Math.min(it.length, 9); delete it[9]; descricaoDepoisDoPreco++; } }
      }
    }
  }
  for (const it of v.itens) {
    if (!it[6] || it[9]) continue;
    let s = it[6], antes;
    // A ERRATA: o recorte pegou o "Onde se le: <especificacao velha>. Leia-se"
    // da alteracao do edital, e o que vale e o que vem depois do "Leia-se:".
    // "– REFRIGERADOR Onde se lê: REFRIGERADOR FROST FREE 2 PORTAS BRANCO 433
    // LITROS ... VOLTAGEM: BIVOLT. Leia-se: REFRIGERADOR FROST FREE, 2 PORTAS
    // ... CAPACIDADE TOTAL MINIMA DE 430 LITROS ... 1.2 – DA NOVA DATA"
    // (Pedras de Maria da Cruz/MG, edital 013, item 39, 14/10/2026). O texto
    // novo vai ate a clausula seguinte da alteracao.
    // E quando o recorte pegou a especificacao velha da TABELA e a errata a
    // repete depois do "Onde se lê:": "ITEM 15 – LAVADORA DE ALTA PRESSÃO Onde
    // se lê: LAVADORA DE ALTA PRESSÃO 1900W ... Leia-se: LAVADORA DE ALTA
    // PRESSÃO, ELÉTRICA, COM POTÊNCIA MÍNIMA DE 1.800 W..." (Pedras de Maria da
    // Cruz/MG, edital 013, item 15, 15/10/2026 — o PNCP ja traz o texto novo).
    const ini60 = s.replace(/\s+/g, ' ').slice(0, 60);
    let kErrata = -1;
    if (/onde\s+se\s+l[êe]/i.test(s)) kErrata = secoes.replace(/\s+/g, ' ').indexOf(ini60);
    else if (temErrata && ini60.length >= 40) {
      const m0 = new RegExp('Onde\\s+se\\s+l[êe]\\s*:?\\s*' + ini60.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').exec(secoes.replace(/\s+/g, ' '));
      if (m0) kErrata = m0.index + m0[0].length - ini60.length;
    }
    if (kErrata >= 0) {
      const plano = secoes.replace(/\s+/g, ' ');
      const k = kErrata;
      const m = /Leia-?se\s*:?\s*/i.exec(plano.slice(k, k + s.length + 400));
      if (m) {
        const ini = k + m.index + m[0].length;
        let novo = plano.slice(ini, ini + 3000);
        const fim = /\s\d{1,2}(?:\.\d{1,2}){1,3}\.?\s*[–—-]|\s(?:[–—-]\s*)?[A-ZÀ-Ú]{4,}[^.]{0,60}?\s+Onde\s+se\s+l[êe]|\sOnde\s+se\s+l[êe]/i.exec(novo);
        if (fim) novo = novo.slice(0, fim.index);
        novo = novo.trim();
        if (novo.length >= 30) s = novo;
      }
    }
    // A QUEBRA DE LINHA que o sistema de compras grava como "??" (e o PDF do
    // edital imprime assim): "FREEZER HORIZONTAL 2 PORTAS MINIMO DE 534
    // L??CLASSIFICAÇÃO ENERGÉTICA A??127 V??GARANTIA" (Marechal Cândido
    // Rondon/PR, edital 64), "encosto anatômico??que ocupa" (Reserva do
    // Iguaçu/PR). Entre maiusculas ou numeros vira ponto ("534 L. CLASSIFICAÇÃO");
    // no resto, espaco (27/11/2026).
    if (/\S\?\?/.test(s)) s = s.replace(/\s*\?\?+\s*/g, (x, k, str) => /[A-ZÀ-Ú0-9)]/.test(str[k - 1] || '') && /[A-ZÀ-Ú0-9]/.test(str[k + x.length] || '') ? '. ' : ' ').trim();
    do {
      antes = s;
      // O que sobra NA FRENTE da especificacao (14/10/2026, "confira este
      // mesmo caso nos outros editais"): o travessao da lista ("– BEBEDOURO
      // INDUSTRIAL...", Uberlandia/MG), a cota que o rotulo traz ("ME/EPP -
      // CONDICIONADOR DE AR...", Wenceslau Braz/PR), o codigo do catalogo do
      // orgao ("077.12.292382 FRIGOBAR", Florianopolis/SC, edital 377; "46950 -
      // TUBULACAO ADICIONAL", Joinville/SC), o numero de clausula ("12.000
      // 1.3.1. 09 (nove) aparelhos", Sorocaba/SP) e a quantidade do proprio item,
      // em algarismo ou por extenso ("01 Forno micro-ondas", Roque Gonzales/RS).
      const q = Math.round(+it[2] || 0);
      s = s.replace(/^\s*[–—•·-]\s*/, '')
           .replace(/^(?:COTA\s+(?:EXCLUSIVA|RESERVADA|PRINCIPAL)\s+)?(?:EXCLUSIV[OA]\s+)?ME\s*\/\s*EPP\s*[–—-]\s*/i, '')
           .replace(/^\d{3}\.\d{2}\.\d{4,7}\s+(?=\p{Lu})/u, '')
           .replace(/^\d{5,6}\s*[–—-]\s*(?=\p{Lu}{3})/u, '')
           .replace(/^(?:[\d.]+\s+)?\d{1,2}(?:\.\d{1,2}){1,4}\.\s+(?=\d|\p{L})/u, '')
           // e o cabecalho da tabela com o numero e o codigo do item: "Preço
           // máximo Preço máximo total 1 77933 ASPIRADOR DE PÓ E ÁGUA..." (Rio
           // Azul/PR, edital 98, item 10, 14/10/2026)
           .replace(/^(?:Item\s+C[óo]digo\s+Nome\s+do\s+produto\/servi[çc]o\s+Quantidade\s+Unidade\s+)?Pre[çc]o\s+m[áa]ximo\s+Pre[çc]o\s+m[áa]ximo\s+total\s+\d{1,4}\s+\d{3,7}\s+(?=\p{Lu})/iu, '');
      // (so "01 Forno" — zero na frente e maiuscula depois — ou "09 (nove)
      // aparelhos": "4 bocas" num item de 4 unidades e especificacao)
      if (q) s = s.replace(new RegExp('^(?:0+' + q + '\\s+(?=\\p{Lu})|0*' + q + '\\s*\\([a-zà-ú\\s]{2,30}\\)\\s+(?=\\p{L}))', 'u'), '');
      if (s !== antes && /^\p{Ll}/u.test(s)) s = s[0].toUpperCase() + s.slice(1);
      s = s.replace(/(?<=[.;])\s+(?:UN|UND|UNID|UNIDADE|UNIDADES)\.?\s+(?:EXCLUSIV[OA]|AMPLA(?:\s+CONCORR[ÊE]NCIA)?|COTA\s+(?:PRINCIPAL|RESERVADA)|DESEMPATE)\s*$/i, '')
           .replace(/(?<=[.;])\s+\d{1,2}\.\s+D[AEO]S?\s+(?:[A-ZÀ-Ú]+\s+){0,5}[A-ZÀ-Ú]{3,}\s*$/, '')
           // e a quantidade com a unidade e o beneficio, separados pela virada
           // de folha: "...certificado pelo INMETRO. 30 UN /2026 EXCLUSIVA"
           // (Atibaia/SP, item 5, lavadora de alta pressao). So com a
           // quantidade do proprio item.
           .replace(new RegExp('(?<=[.;])\\s+0*' + Math.round(+it[2]) + '\\s+(?:UN|UND|UNID|UNIDADES?)\\.?(?:\\s+\\/\\d{4})?(?:\\s+(?:EXCLUSIV[OA]|AMPLA(?:\\s+CONCORR[ÊE]NCIA)?|RESERVADA(?:\\s*\\(\\d{1,2}%\\))?|COTA\\s+(?:PRINCIPAL|RESERVADA)|DESEMPATE))?\\s*$', 'i'), '')
           // e as colunas de unidade e quantidade no MEIO, quando a celula
           // atravessou a folha e o resto do nome veio depois delas: "...MOTOR
           // INDUCAO 01 unidade 04 unidades Wap 4100" (Humaita/RS, item 14). So
           // com a quantidade do proprio item.
           .replace(new RegExp('\\s0?1\\s+unidade\\s+0*' + Math.round(+it[2]) + '\\s+unidades?(?=\\s)', 'i'), '')
           // o preco unitario e o total da linha no fim, quando o recorte veio
           // da tabela com precos: "...DEFEITOS DE FABRICACAO 4.104,50 32.836,00"
           // (Assis Chateaubriand/PR, item 44, 13/10/2026). So com o preco do
           // proprio item.
           .replace(precoNoFim(it[4]), '')
           // e a unidade partida com a quantidade em decimal: "...classificacao
           // energetica a. UNIDAD E 32,00" (Hidrolandia/GO, item 28). So com a
           // quantidade do proprio item.
           .replace(new RegExp('\\s+(?:UNIDAD\\s?E|UNIDADES?|UND|UNID|METROS?)\\.?\\s+0*' + Math.round(+it[2]) + '(?:,0{1,4})?\\s*$', 'i'), '')
           // e o total da tabela, quando o item e a ultima linha dela: "...Forno
           // micro-ondas, capacidade minima de 30 litros TOTAL ESTIMADO R$
           // 58.821,29" (Roque Gonzales/RS, item 18, 13/10/2026)
           .replace(/\s+(?:VALOR\s+)?TOTAL(?:\s+(?:ESTIMADO|GERAL|GLOBAL|M[ÁA]XIMO|DO\s+LOTE))?\s*:?\s*(?:\(R\$\)\s*|R\$\s*)?[\d.]+,\d{2}\s*$/i, '')
           // e a unidade com o titulo da secao seguinte da tabela e o subtotal
           // dela: "...Quantidade Bocas: 4 U UTENSÍLIOS R$ 47.772,55" (Belo
           // Horizonte/MG, CEFET, edital 335, item 42, 14/10/2026)
           .replace(/\s+(?:U|UN|UND|UNID)\.?\s+[A-ZÀ-ÚÇ]{4,}(?:\s+[A-ZÀ-ÚÇ]{2,}){0,4}\s+R\$\s*[\d.]+,\d{2}\s*$/, '')
           // e a coluna da unidade sozinha depois da frase: "...documentacao
           // pertinente a garantia e assistencia tecnica. uni" (Camboriu/SC,
           // itens 99 e 100, 13/10/2026 — a quantidade e o preco ja tinham saido)
           .replace(/(?<=[.;])\s+(?:UNI|UN|UND|UNID|UNIDADES?|P[ÇC]A?S?|PE[ÇC]AS?|CX|PAR)\.?\s*$/i, '');
      // Na revisao de 14/10/2026 ("confira tudo ... um por um"):
      // a pesquisa de precos colada na especificacao, "...QUENTE E FRIO
      // Fornecedores 0009842 MUNICÍPIO DE ACEGUA 2.066,80 6.200,40 ..." (Roque
      // Gonzales/RS, edital 32, itens 1, 2, 11, 12, 15 e 16 — no item 2 ela
      // levava junto os armarios das linhas seguintes);
      s = s.replace(/\s+Fornecedores\s+\d{5,}\s[\s\S]*$/, '')
        // a secao seguinte do termo, com o rodape da folha: "...garantia do
        // fabricante 4. RECEBIMENTO DO OBJETO Telefone ou Whatsapp – - PÁG. 23
        // DE 24..." (Ijuí/RS, edital 148, item 1);
        .replace(/\s+\d{1,2}\.\s+(?:RECEBIMENTO\s+DO\s+OBJETO|ENTREGA\s+DO\s+OBJETO|PRAZO\s+DE\s+ENTREGA|CONDI[ÇC][ÕO]ES\s+DE\s+(?:ENTREGA|PAGAMENTO)|DO\s+RECEBIMENTO|DA\s+ENTREGA|DO\s+PAGAMENTO|OBRIGA[ÇC][ÕO]ES\s+DA\s+CONTRATADA)\b[\s\S]*$/, '')
        // o codigo do catalogo, a quantidade e o numero da folha no meio,
        // "...Desumidificação; 618525 10 13 | 32 Controle automático..."
        // (Rancho Alegre/PR, edital 39, dez itens), so com a quantidade do item;
        .replace(new RegExp('\\s\\d{5,6}\\s+0*' + q + '\\s+\\d{1,3}\\s\\|\\s\\d{1,3}(?=\\s)', 'g'), '')
        // os codigos do catalogo do Estado de Sao Paulo no meio da palavra,
        // "ferro 441353 (compras) 5423090 (bec) fundido" (Apiaí/SP, item 2);
        .replace(/\s\d{5,7}\s\(compras\)\s\d{5,9}\s\(bec\)(?=\s)/gi, '')
        // o numero da folha duas vezes no meio da frase, "materiais adequados
        // 33 33 ao uso profissional" (Rio Azul/PR, edital 98, item 10);
        .replace(/\s(\d{2,3})\s\1(?=\s\p{Ll})/gu, '')
        // o preco do item e o comeco da linha seguinte (precoComLinhaSeguinte);
        .replace(precoComLinhaSeguinte(it[4]), '')
        // o numero solto depois do ponto final, da coluna seguinte, "...Cor:
        // Branco Voltagem: 220V. 1381" (Sant'Ana do Livramento/RS, item 8);
        .replace(/(?<=\.)\s+\d{2,6}\s*$/, '')
        // e o "í" que o PDF desenhou como "ı" com o acento solto, "Capacidade
        // Mı ́nima 30L" (Sant'Ana do Livramento/RS, itens 8 e 9).
        .replace(/ı\s?\u0301/g, 'í');
      // (o cabecalho da folha da UFSM tambem aqui: a linha achada pelo preco
      // nao passa pelo tiraRodape — Santa Maria/RS, edital 140, item 81)
      s = compoeAcentos(s).replace(CABECALHO_UFSM, '')
        // e o resto do rodape de mandato que chegou por outro caminho: o numero
        // da folha e os anos, "dotado de 30 2025 - 2028 compartimento" (Assai/PR)
        .replace(/\s\d{1,3}\s+(?:(?:GEST[ÃA]O|ADMINISTRA[ÇC][ÃA]O)\s+)?20\d\d\s*[-–]\s*20\d\d(?=\s+\p{Ll})/gu, '')
        .replace(/\s(?:GEST[ÃA]O|ADMINISTRA[ÇC][ÃA]O)\s+20\d\d\s*[-–\/]\s*20\d\d(?=\s)/g, '');
      // Na revisao de 15/10/2026 ("verifique novamente edital por edital"):
      // o cabecalho do item seguinte e o que vem depois dele, "...Garantia
      // minima de 12 meses. ITEM 08: GELADEIRA DUPLEX FROST FREE C3CCCC..."
      // (Uberlandia/MG, edital 378, item 7 — o resto era a fonte do PDF sem
      // mapa de caracteres). So com o numero de outro item;
      {
        const m = /(?<=[.;])\s+ITEM\s+0*(\d{1,3})\s*[:–—-]\s+\p{Lu}/u.exec(s);
        if (m && +m[1] !== +it[0] && m.index >= 100) s = s.slice(0, m.index);
      }
      // o cabecalho da tabela (do lote seguinte) no fim: "...a base de pilhas.
      // LOTE 12 – CORTINA E VARÃO ITEM PRODUTO / DESCRIÇÃO Unidad e QT D Valor
      // Unitário Valor Total" (Ivai/PR, edital 38, itens 10, 19, 24 e 31), "...
      // Item Nome do produto/serviço Quantidade" (Imbau/PR, edital 85);
      // e "...Unid. 04 LOTE 03 (COTA EXCLUSIVA PARA ME/EPP/COOP) Item Descrição
      // Marca/Mod. Unid. Quant." (Santos/SP, edital 13038, item 5);
      s = s.replace(/\s+(?:LOTE\s+\d{1,3}\s*(?:[–—-]\s*[^.;]{3,80}?|\([^)]{3,60}\))\s+)?(?:ITEM|N[úu]mero|Item)\s+(?:PRODUTO|Descri[çc][ãa]o|Nome\s+do\s+produto)[^;]{0,100}?(?:Valor\s+Total|Quantidade|Quant\.?|Qtde\.?)\s*$/i, '')
        // e a clausula do contrato, quando o recorte veio da minuta: "...pintura
        // na cor verde folha. Parágrafo Segundo - O valor global deste Termo de
        // Contrato é de R$..." (Caxias do Sul/RS, edital 145, item 4).
        .replace(/(?<=[.;])\s+Par[áa]grafo\s+(?:[ÚU]nico|Primeiro|Segundo|Terceiro|Quarto|Quinto|\d+º?)\s*[-–—:.]\s[\s\S]*$/i, '');
      if (timbreDoMunicipio) s = s.replace(timbreDoMunicipio, '');
      // as colunas de unidade, quantidade, preco unitario e total no meio da
      // frase, quando a celula atravessa a folha: "...TODOS OS ACESSORIOS
      // INDISPENSAVEIS UNIDADE 3 1596.6000 4.789,80 AO PERFEITO FUNCIONAMENTO"
      // (Bom Jardim de Minas/MG, edital 6, itens 2 e 11, 14/10/2026). So com a
      // quantidade do proprio item.
      if (q) s = s.replace(new RegExp('\\s(?:UNIDADES?|Unidades?|UND|Und|UNI|UN|UNID|CJ|P[ÇC])\\.?\\s+0*' + q + '\\s+[\\d.]+[.,]\\d{2,4}\\s+[\\d.]+,\\d{2}(?:\\s+\\d{1,3}(?=\\s+\\p{Ll}))?(?=\\s)', 'gu'), '');
      // (o "UNI 05 1.925,00 9.625,00" com o total de folhas que sobrou do
      // rodape, "109", antes da continuacao: Caraguatatuba/SP, edital 32, item
      // 1, 20/10/2026; e o NCM que o recorte cortou no meio, "NCM: 8415")
      // (e a unidade com a quantidade duas vezes, o numero e o codigo do item
      // seguinte, e o resto: "...CASSETE 55.000 A 60.000 BTUS Serviço 35 35 19
      // 46.951 TUBULAÇÃO ADICIONAL..." — Joinville/SC, edital 87, item 18)
      if (q) s = s.replace(new RegExp('\\s+(?:Servi[çc]o|SERVI[ÇC]O|Metro|METRO|Unidade|UNIDADE|Unid\\.?|UN|Pe[çc]a|PE[ÇC]A|Kit|KIT|Conjunto)\\s+0*' + q + '\\s+0*' + q + '\\s+\\d{1,3}\\s+\\d{2}\\.\\d{3}\\s[\\s\\S]*$'), '');
      // (e a linha da tabela do termo da UTFPR: "...NÃO SERÁ NECESSÁRIA. UNIDADE 8 8
      // 0 16 R$ 4.858,23 R$ 77.731,68 APARELHO DE AR-CONDICIONADO PORTÁTIL..." —
      // unidade, quantidades por campus, total e os dois precos fecham a linha,
      // e o que vem depois e o item seguinte; e a sobra "UNIDADE 0 0", "UNIDADE 6
      // 2 Compras:" no fim, Cornélio Procópio/PR, edital 198, 21/10/2026)
      s = s.replace(/\s+UNIDADE(?:\s+\d{1,5}){2,4}\s+R\$\s*[\d.]+,\d{2}\s+R\$\s*[\d.]+,\d{2}(?:\s[\s\S]*)?$/, '')
        .replace(/(?<=[.;\]])\s+UNIDADE(?:\s+\d{1,5}){1,4}(?:\s+Compras:?)?\s*$/, '');
      // (e a clausula seguinte do termo com o rodape do telefone na frente: "...
      // COTA RESERVADA PARA MEI/ME/EPP :(16)3749.1000 – Fax:(16)3749.1010 –
      // Ribeirão Corrente-SP 11 ADEQUAÇÃO ORÇAMENTÁRIA 11.1 As despesas..."
      // (Ribeirão Corrente/SP, edital 14, itens 1 e 2, 21/10/2026); e o
      // cabecalho da folha no meio da frase, "...com garantia IO DE CANOAS
      // Secretaria Municipal de Licitações e Contratos 9 mínima de 12 (doze)
      // meses" (Canoas/RS, edital 290)
      s = s.replace(/\s+\d{1,2}(?:\.\d{1,2})?\.?\s+(?:ADEQUA[ÇC][ÃA]O|DOTA[ÇC][ÃA]O)\s+OR[ÇC]AMENT[ÁA]RIA\b[\s\S]*$/, '')
        .replace(/\s*:?\s*\(\d{2}\)\s*\d{4}[.\s-]?\d{4}\s*[–-]\s*Fax:?\s*\(\d{2}\)\s*\d{4}[.\s-]?\d{4}\s*[–-]\s*[^\d]{3,40}$/, '')
        .replace(/\s+(?:MUNIC[ÍI]P)?IO\s+DE\s+[A-ZÀ-Ú][A-ZÀ-Ú ]{2,30}\s+Secretaria\s+Municipal\s+de\s+[\p{L} ]{3,40}?\s+\d{1,3}(?=\s+\p{Ll})/gu, '');
      // e o item SEGUINTE inteiro depois da frase fechada, pelo numero e pelo
      // nome do PNCP: "...defeitos de fabricação. 02 Computador Ultracompacto com
      // Monitor..." no bebedouro de Cravinhos/SP (edital 67, item 1)
      {
        const nx = v.itens.find(x => +x[0] === +it[0] + 1);
        const sa = t => [...String(t || '')].map(c => c.length > 1 ? c : c.normalize('NFD')[0]).join('');
        const w = nx ? (sa(nx[1]).match(/[A-Za-z]{4,}/) || [''])[0].slice(0, 6) : '';
        const meu = (sa(it[1]).match(/[A-Za-z]{4,}/) || [''])[0].slice(0, 6).toLowerCase();
        if (w.length >= 4 && w.toLowerCase() !== meu) {
          const m = new RegExp('(?<=[.;])\\s+0*' + (+it[0] + 1) + '\\s+' + w, 'i').exec(sa(s));
          if (m && m.index >= 80) s = s.slice(0, m.index).trim();
          // e so o nome dele, em maiusculas, fechando o texto sem ponto antes: "...manual de
          // instruções em português 22 MESA DE ESCRITÓRIO EM FORMATO L" (Oscar Bressane/SP, edital
          // 35, item 21, a cafeteira; usuario, 24/11/2026: "descritivos confusos")
          const f = new RegExp('\\s+0*' + (+it[0] + 1) + '\\s+' + w + '[A-Z0-9 ,./"-]{0,80}$', 'i').exec(sa(s));
          if (f && f.index >= 80 && !/[a-z]/.test(sa(s).slice(f.index))) s = s.slice(0, f.index).trim();
        }
      }
      // o codigo do catalogo (BR + 7 digitos) da coluna ao lado, no fim: "Cadeira de banho simples
      // BR0400778" (São Pedro do Iguaçu/PR, edital 61, itens 151 e 152)
      s = s.replace(/\s+(?:C[ÓO]D(?:IGO)?\.?\s*)?BR\d{7}\s*$/i, '');
      // e o codigo do produto do orgao que o rotulo do PNCP traz entre tracos,
      // com a aspa que sobrou da celula: "...ALIMENTACAO 220V. - 46426"" com o
      // rotulo "... 220V. - 46426 - LAVADORA..." (Santiago/RS, edital 157, item 11)
      s = s.replace(/\s+[–—-]\s*(\d{4,6})["”]?\s*$/, (x, c) => new RegExp('[–—-]\\s*' + c + '\\s*[–—-]').test(String(it[1])) ? '' : x);
      // a coluna da unidade entre o nome curto, em maiusculas, e a descricao: "MICRO-ONDAS UN
      // MICRO-ONDAS BRANCO, 34 LITROS...", "CAFETEIRA ESPRESSO UN Cafeteira elétrica para..."
      // (Oscar Bressane/SP, edital 35, itens 11 e 21)
      s = s.replace(/^([A-ZÀ-Ú0-9][A-ZÀ-Ú0-9 ,./"”'-]{2,60}?)\s+(?:UN|UND|UNID)\s+(?=\p{L})/u, '$1 – ');
      // (e o brasao lido como texto antes do nome do estado, no meio da frase:
      // "...3. ALIMENTAÇÃO: ERA a e) Lu LE Estado de Minas Gerais Alimentação por
      // pilhas..." — Ressaquinha/MG, edital 24, item 70, 21/10/2026)
      s = s.replace(/(?:\s\S{1,3}){3,8}\s+Estado\s+d[eo]\s+(?:Minas Gerais|S[ãa]o Paulo|Goi[áa]s|Paran[áa]|Santa Catarina|Rio Grande do Sul|Mato Grosso do Sul)(?=\s+\p{Lu})/gu, '');
      s = s.replace(/(?<=[.;])\s+NCM:?\s*[\d.]{1,7}$/, '')
        // e o comeco da linha seguinte com a cota: "...já existentes. 05 Exclusiva
        // ME/" (Caraguatatuba/SP, edital 32, item 4)
        .replace(/(?<=[.;])\s+\d{1,3}\s+(?:Exclusiv[ao]|EXCLUSIV[AO]|Ampla|AMPLA|Cota|COTA)\b[^.;]{0,20}$/, '');
      // e as colunas de quantidade, beneficio e orgao no meio da lista de
      // caracteristicas: "...ambientes de aproximadamente 45 m²; 08 unidades
      // AMPLA vPREFEITURA · Voltagem (V): 220V" e "12 unidades EXCLUSIVO ME/EPP
      // vPREFEITURA" (Mirassol/SP, edital 96, itens 1 e 2, 14/10/2026)
      // e a coluna do nome curto da tabela no fim: "...MARCAS/MODELOS DE
      // REFERENCIA: ARSEC MODELO 160BR e THERMOMATIC MODELO D150. - -
      // DESUMIDIFICADOR DE AR PARA AMBIENTES" (Florianopolis/SC, edital 377,
      // itens 2, 18 e 41, 14/10/2026)
      s = s.replace(/(?<=\S)\s+-\s+-\s+[A-ZÀ-ÚÇ0-9 ,.\/()-]{3,80}$/, '');
      // e a quantidade com a sigla do destino, coluna de distribuicao: "...
      // materiais e volumes diversos. 01 - SMED" (Barao do Triunfo/RS, edital 57,
      // itens 6, 9, 15 e 30, 14/10/2026). So com a quantidade do proprio item.
      if (q) s = s.replace(new RegExp('(?<=[.;])\\s+0*' + q + '\\s*-\\s*[A-ZÀ-Ú]{2,10}\\s*$'), '');
      // e o campo da quantidade que fecha o bloco do item, com ou sem o numero e
      // o item seguinte: "...garantia mínima de 12 meses. Quantidade:", "...
      // Quantidade: 6 ITEM 19" (Embrapa, Brasilia/DF, edital 45, 15/10/2026)
      // (e o "Item" sem numero depois: "...Selo Procel. Quantidade: 01 unidade Item", TRE-SC, item 5)
      s = s.replace(/(?<=[.;])\s+Quantidade\s*:\s*(?:\d+(?:\s+(?:unidades?|un)\.?)?\.?)?(?:\s+ITEM(?:\s+\d+)?)?\s*$/i, '');
      // e a quantidade do item com os dois codigos do catalogo, e o que vem depois
      // (o item seguinte): "...DIMENSÕES APROXIMADAS 100X70X76CM 1 UNIDADE 611654
      // 5242000000681 CHAPA, ASSADEIRA..." (UFG, Goiania/GO, edital 353, item 32)
      if (q) s = s.replace(new RegExp('\\s+0*' + q + '\\s+(?:UNIDADES?|Unidades?|UN|UND)\\s+\\d{5,7}\\s+\\d{10,13}(?=\\s|$)[\\s\\S]*$'), '');
      // e a unidade com a quantidade em decimal e mais uma coluna no fim: "...baixo
      // consumo de energia. UN 1,00 1" (Itaguaru/GO, item 5)
      if (q) s = s.replace(new RegExp('(?<=[.;])\\s+(?:UN|UND|UNID)\\.?\\s+0*' + q + ',0{1,4}(?:\\s+\\d{1,3})?\\s*$', 'i'), '');
      // e a quantidade da ultima coluna com o numero e o texto do item SEGUINTE:
      // "...Marca: Venâncio, ou equivalente. 4 4 Micro- ondas 32 litros 220V
      // BMS46AR..." (TRF3, edital 56, item 3, 20/10/2026)
      if (q) s = s.replace(new RegExp('(?<=[.;])\\s+0*' + q + '\\s+0*' + (+it[0] + 1) + '\\s+\\p{Lu}[\\s\\S]*$', 'u'), '');
      // e a unidade e a quantidade das colunas seguidas do texto da folha
      // seguinte, que continua outra frase: "...com duas prateleiras 140x70 cm
      // unida de 10 [rodape do SEI] o gerenciador e para os participantes." (TRF3,
      // edital 56, item 6)
      if (q) s = s.replace(new RegExp('\\s(?:[Uu]nida\\s?de|UNIDA\\s?DE|UN|UND|Und)\\.?\\s+0*' + q + '\\s+(?=\\p{Ll})[\\s\\S]*$', 'u'), '');
      // Os itens que entraram com SP, MG, GO, MS e DF cotando tudo (20/10/2026):
      // a tabela de distribuicao por escola depois do descritivo, "...potência
      // de 600 W. - 1 Educação Fundamental DARCY APARECIDA BURANELLO MARIN EMEF
      // PROF9", "...LR-01 1 Educação Infantil ADHEMAR MÓDENA CENTRO DE EDUCAÇÃO
      // INFANTIL MUNICIPAL" (Penápolis/SP, edital 114)
      s = s.replace(/\s+(?:-\s*)?\d{1,3}\s+Educa[çc][ãa]o\s+(?:Infantil|Fundamental|Especial)\s[\s\S]*$/, '');
      // o titulo do grupo seguinte depois da frase fechada: "...(ver especificação
      // completa no Apêndice deste Termo de Referência) GRUPO 2" (USP, Lorena/SP, edital 19, itens 4
      // e 13), "...tonalidade equivalente. GRUPO 4" (Pelotas/RS), "...legislação vigente. 1 Lote 3"
      // (Jaboti/PR), lista de 12/11/2026
      s = s.replace(/(?<=[.;:)])\s+(?:\d{1,4}\s+)?(?:GRUPO|LOTE|Grupo|Lote)\s+\d{1,3}\s*$/, '');
      // e o titulo do anexo seguinte, todo em maiusculas, com o cabecalho da tabela dele (e as
      // letras soltas do logotipo antes): "...adequado para uso comercial ou institucional QS
      // ANEXO I-A QUANTITATIVOS DO ÓRGÃO GERENCIADOR E DO ÓRGÃO PARTICIPANTE ITEM CÓDIGO
      // DESCRIÇÃO QUANTIDADE ÓRGÃO GERENCIADOR" (Salto/SP, edital 42, item 58, 13/11/2026). Nao
      // depois de "conforme", "do", "no"...: "CONFORME ANEXO I DO TERMO" e remissao e fica
      s = s.replace(/(?<!\b(?:conforme|CONFORME|Conforme|vide|VIDE|Vide|ver|VER|Ver|no|NO|No|do|DO|Do|ao|AO|Ao|em|EM|Em|com|COM|Com|o|O|seu|SEU|pelo|PELO|Pelo))\s+(?:(?!(?:O|A|OS|AS|DO|DA|NO|NA|AO|EM|DE|E|COM)\s)[A-Z]{1,3}\s+)?ANEXO\s+[IVXL]{1,5}(?:\s*[-–]\s*[A-Z0-9]{1,2})?\s+[^a-zà-ÿ]{12,}$/, '');
      // e, depois da frase fechada, a quantidade da linha, o timbre da folha seguinte e o cabecalho
      // da tabela ("N.° do Item Equipamento Descrição e especificação mínima") com a linha de OUTRO
      // item depois dele: "...garantia mínima de 12 meses. 20 princesa do Jacuí – Capital Nacional do
      // Arroz SECRETARIA MUNICIPAL DA SAÚDE – SMS N.° do Item Equipamento ... 03 Jarra elétrica: ..."
      // (Cachoeira do Sul/RS, edital 155, item 2, a cafeteira; o termo da Saude numera diferente do
      // PNCP; usuario, 16/11/2026: "descritivo errado")
      s = s.replace(/(?<=[.;])\s+(?:\d{1,4}\s+)?[^.;]{0,200}?\bN\.?\s*[°º]\s*do\s+[Ii]tem\b[\s\S]*$/, '');
      // e o numero da folha com o telefone do rodape: "...garantia mínima de 12 meses. 12 (51)
      // 99465-8165" (Cachoeira do Sul/RS, edital 155, itens 3 e 8)
      s = s.replace(/(?<=[.;])\s+\d{1,3}\s+\(\d{2}\)\s*\d{4,5}-?\d{4}\s*$/, '');
      // o rodape da folha no meio da frase, com o numero do pregao, do processo, o e-mail e a pagina:
      // "...potência conforme a Pregão nº 51/2026 Processo nº 134/2026 licitação@pmcm.pr.gov.br 36
      // necessidade térmica" (Cruz Machado/PR, pregao 51, itens 2 e 22; usuario, 19/11/2026:
      // "descritivos errados")
      s = s.replace(/\s*Preg[ãa]o\s+(?:Eletr[ôo]nico\s+)?n[º°o]\.?\s*\d{1,5}\/\d{4}\s+Processo\s+(?:Administrativo\s+)?n[º°o]\.?\s*\d{1,6}\/\d{4}(?:\s+\S+@\S+)?(?:\s+\d{1,3}(?=\s))?\s*/g, ' ').trim();
      // e o codigo do catalogo na frente, colado no nome: "94040283760 Fogão industrial de piso...",
      // "12031123 LAVADORA DE ALTA PRESSÃO..." (Cruz Machado/PR, pregao 51, itens 19, 21 e 22). So o
      // numero comprido, de 7 digitos ou mais: "1500 WATTS" e "220V" sao da especificacao
      s = s.replace(/^\d{7,12}\s+(?=\p{Lu}\p{L})/u, '');
      // Da auditoria da lista de 19/11/2026 (usuario: "esta vindo muitos editais com descritivos
      // errados, confira os demais"):
      // o rodape "Edital Pregão nº 82/2026 - M.C.A- Forma Eletrônico Página 5 / 78" no meio da frase
      // (Céu Azul/PR, pregao 82, itens 42 e 43)
      s = s.replace(/\s*Edital\s+Preg[ãa]o\s+n[º°o]\.?\s*\d{1,5}\/\d{4}\s*-\s*[A-Z.]{2,12}-?\s*Forma\s+Eletr[ôo]nic[ao]\s*(?:P[áa]gina\s+\d{1,3}\s*)?\/\s*\d{1,3}\s*/g, ' ').trim();
      // o cabecalho da folha com o da tabela, e o item seguinte depois dele: "...5. Dimensões e
      // Peso: 1 1 Pregão Eletrônico SRP 37/2026- Item CATMAT Unidade Descrição Imagens de referência
      // ... 18 629350 un Módulo de apoio para buffet..." (Blumenau/SC, edital 37, itens 17 e 19)
      s = s.replace(/(?:\s+\d{1,4}){0,6}\s+Preg[ãa]o\s+Eletr[ôo]nico\s+(?:SRP\s+)?(?:n[º°o]\.?\s*)?\d{1,5}\/\d{4}\s*-?\s*(?:UASG\s+\d+\s+)?Item\s+CATMAT\b[\s\S]*$/, '');
      // o cabecalho da tabela no meio da frase, quando a celula vira a folha: "...Rodas traseiras
      // aro 24" Item Descrição Resumida / Especificação Técnica Quant. Valor Unit. (R$) Valor Total
      // (R$) maciças/antifuro." (Gramado/RS, PCE 63, item 16)
      s = s.replace(/\s+Item\s+Descri[çc][ãa]o(?:\s+Resumida)?\s*\/?\s*(?:Especifica[çc][ãa]o\s+T[ée]cnica\s+)?Quant\.?\s+Valor\s+Unit\.?\s*\(R\$\)\s+Valor\s+Total\s*\(R\$\)\s*/g, ' ').trim();
      // as colunas da tabela em barras e o que vem depois: "...garantia mínima de 12 meses. | Un. |
      // 6 | | R$ 7.188,00 cod TOTAL GLOBAL ESTIMADO..." (Chuí/RS, edital 12, item 3)
      s = s.replace(/\s*\|\s*(?:Un|UN|Und|UND|Unid|UNID|Unidade|UNIDADE|P[çc]|P[ÇC]|Cx|CX)\.?\s*\|[\s\S]*$/, '');
      // a secao seguinte do termo depois da especificacao: "...Marca de Referência: Consul CVU30MB;
      // Electrolux FEI27T 5. DA EMBALAGEM: Os produtos..." (Piracicaba/SP, edital
      // 337, item 4), "...Cor: Branca 4. ENTREGA Os materiais..." (Carapicuíba/SP, 85), "...art. 23
      // da Lei nº 14.133/2021. V - MODALIDADE DE LICITAÇÃO" (Chuí/RS). So o titulo em maiusculas
      // com o numero na frente, depois do comeco do texto, e com cara de titulo: com o "DA/DO" ("5. DA
      // EMBALAGEM") ou seguido de frase normal ("4. ENTREGA Os materiais"). No texto todo em
      // maiusculas a especificacao continua: "...ESTÉRIL Nº 16. EMBALAGEM UNITÁRIA, QUE PROPORCIONE...",
      // "...GAMMA COBALTO 60. EMBALAGEM INDIVIDUAL..." (Quitandinha/PR, edital 44, itens 201 a 215)
      {
        const T = '(?:EMBALAGEM|ENTREGA|PRAZO\\s+DE\\s+ENTREGA|PRAZO|PAGAMENTO|RECEBIMENTO|OBRIGA[ÇC][ÕO]ES|VIG[ÊE]NCIA|FISCALIZA[ÇC][ÃA]O|SAN[ÇC][ÕO]ES|DOTA[ÇC][ÃA]O|LOCAL\\s+DE\\s+ENTREGA|JUSTIFICATIVA|MODALIDADE|CRIT[ÉE]RIOS?\\s+DE\\s+JULGAMENTO)';
        const m = new RegExp('(?<!\\bn[º°o]\\.?|\\bN[º°O]\\.?)\\s(?:\\d{1,2}(?:\\.\\d{1,2})?\\.?|[IVX]{1,4}\\s*[-–.])\\s*(?:D[AOE]S?\\s+' + T + '(?![\\p{L}])|' + T + '(?=\\s+\\p{Lu}\\p{Ll}))', 'u').exec(s);
        if (m && m.index >= 80) s = s.slice(0, m.index).trim();
      }
      // o cabecalho do item seguinte com a lista dos itens: "...etiqueta Inmetro). ITEM 02 e 10:
      // Cadeira Giratória Tipo Diretor Descrição detalhada" (Piracicaba/SP, edital 335, itens 1 e 9)
      {
        const m = /(?<=[.;)])\s+ITEM\s+\d{1,3}(?:\s*(?:,|e|E|a|A)\s*\d{1,3})*\s*:\s+\S/.exec(s);
        if (m && m.index >= 80) s = s.slice(0, m.index).trim();
      }
      // o "ITEM 17" do item seguinte no fim, sem ponto antes: "...com 6 lâminas, 127V ITEM 17" (São
      // Paulo/SP, aviso 85, item 15). Nao "COTA RESERVADA DO ITEM 06" nem "conforme ITEM 3"
      s = s.replace(/(?<!\b(?:DO|AO|NO|DE|PARA|AT[ÉE]|E|O|COTA|CONFORME|VIDE|do|ao|no|de|para|até|ate|e|o|conforme|vide))\s+ITEM\s+\d{1,3}\s*$/, '');
      // o modelo da proposta depois da especificacao: "...contados da data de entrega. Marca e Modelo:
      // Informamos que cumpriremos todos os termos deste edital..." (Vista Gaúcha/RS, edital 60, item 10)
      s = s.replace(/\s+(?:Marca\s+e\s+Modelo\s*:?\s+)?Informamos\s+que\s+cumpriremos\b[\s\S]*$/i, '');
      // o titulo do lote seguinte com o cabecalho da tabela e o item dele: "...garantia mínima de 12
      // meses. LOTE 3 – BEBEDOURO ITEM ESPECIFICAÇÕES TÉCNICAS MÍNIMAS UNID. QUANTIDADE 1 RECEIVER AV
      // 7.2 CANAIS..." (São Paulo/SP, aviso 1125, item 5; o edital repete o "LOTE 3" no lote 4)
      s = s.replace(/(?<=[.;])\s+(?:LOTE|GRUPO)\s+\d{1,3}\s*[–-]\s*[^.;]{1,80}?\s+ITEM\s+(?:ESPECIFICA[ÇC][ÕO]ES|DESCRI[ÇC][ÃA]O)\b[\s\S]*$/, '');
      // as colunas do modelo da proposta com o preco em branco no fim: "...GARANTIA DE NO MÍNIMO 12
      // MESES. unidade 10 10 0 20 R$ XXX R$ XXX" (Medianeira/PR, edital 5, lista de 23/11/2026)
      s = s.replace(/\s+(?:unidades?|Unidades?|UNIDADES?|un|UN|und|UND|Und)\.?\s+(?:\d{1,5}\s+){1,8}R\$\s*X{2,}[\s\S]*$/, '');
      // a quantidade e a unidade da linha com o numero da folha no meio da frase, antes da
      // continuacao em minuscula: "...tipo do condensador: 02 Un 13 horizontal" (Cachoeira do Sul/RS,
      // edital 161, item 3; o timbre da folha ja saiu)
      if (q) s = s.replace(new RegExp('\\s0*' + q + '\\s+(?:Un|UN|Und|UND|Unid|UNID)\\.?\\s+\\d{1,3}(?=\\s+\\p{Ll})', 'gu'), '');
      // o nome repetido na frente: "LIQUIDIFICADOR. - LIQUIDIFICADOR. Com copo...", "BEBEDOURO
      // INDUSTRIAL. - BEBEDOURO INDUSTRIAL. Em inox..." (Pinhalão/PR, edital 24)
      s = s.replace(/^(\p{Lu}[^.]{2,80})\.\s*[-–]\s*\1\.\s*/u, '$1. ');
      // o rodape do processo administrativo no meio da lista: "...✔ Tipo: split; PAE nº 20.053/2026,
      // Pág. nº 18 Tribunal Regional Eleitoral de Santa Catarina ✔ Modelo: split inverter..." (TRE-SC,
      // Florianópolis/SC, pregao 125, itens 2 e 5)
      s = s.replace(/\s*PAE\s+n[º°]\s*[\d.]+\/\d{4},\s*P[áa]g\.\s*n[º°]\s*\d+(?:\s+Tribunal\s+Regional\s+Eleitoral\s+de\s+[A-ZÀ-Ú][a-zà-ú]+(?:\s+[A-ZÀ-Ú][a-zà-ú]+)?)?\s*/g, ' ').trim();
      // e o codigo do sistema com a cota na frente: "Cód.: 80735 - Exclusivo ME/EPP CLIMATIZADOR
      // EVAPORATIVO..." (Tupãssi/PR, edital 15, itens 3 e 4)
      s = s.replace(/^C[óo]d\.?\s*:?\s*\d{3,8}\s*-\s*(?:Exclusivo\s+(?:para\s+)?ME\s*\/\s*EPP|Ampla\s+Concorr[êe]ncia|Cota\s+(?:Reservada|Principal)(?:\s+(?:para\s+)?ME\s*\/\s*EPP)?)\s+/i, '');
      // a quantidade solta no fim, da coluna ao lado: "Freezer 420 litros
      // horizontal 2", "Umidificador de ar ultrassônico 2,2, litros 4", "...e 12
      // meses de garantia 3" (Lucélia/SP, edital 48, itens 102, 196 e 186). So
      // a quantidade do proprio item, e nao depois de dois-pontos, "x", "de" e
      // afins ("Bocas: 4"); nem depois de "ITEM": "COTA PRINCIPAL DO ITEM 06" e o
      // numero do item da cota, que por acaso e a quantidade (Santa Rita do Passa
      // Quatro/SP, edital 43, item 1, 6 unidades, 12/11/2026)
      if (q) s = s.replace(new RegExp('(?<![:=x×]|\\b(?:de|com|até|ate|a|e|por|n[º°o]|cerca|aprox\\.?|[Ii]tem|ITEM|[Ii]tens|ITENS|[Ll]ote|LOTE|[Gg]rupo|GRUPO))\\s0*' + q + '\\s*$'), '');
      // as colunas unidade, codigo do catalogo, quantidade e total no fim:
      // "FRIGOBAR 76 LTS UNIDADE 346623 33 R$ 33.438,90" (Bento Gonçalves/RS,
      // edital 442, itens 57 e 78); e o codigo com asterisco, "...manual do
      // produto. 621443*" (Campo Grande/MS, edital 40, item 1)
      if (q) s = s.replace(new RegExp('\\s+(?:UNIDADES?|Unidades?|UND|UN)\\.?\\s+\\d{5,7}\\s+0*' + q + '\\s+R\\$\\s*[\\d.]+,\\d{2}(?:\\s+EXCLUSIVO\\s+ME\\s*\\/\\s*EPP)?\\s*$'), '');
      s = s.replace(/(?<=[;.])\s+\d{5,7}\*\s*$/, '');
      // o codigo do catalogo da BEC no fim, "...COM SELO PROCEL LETRA "A"
      // 548087-6/463056", e o codigo com o orgao comprador, "...Letra A; 6251340
      // DEPARTAMENTO DE ADMINISTRAÇÃO DA REGIÃO III – DAR-III" (São Paulo/SP,
      // editais 307 e 395)
      s = s.replace(/\s+\d{5,7}-\d(?:\/\d{5,7})?\s*$/, '')
        .replace(/(?<=[;.])\s+\d{5,7}\s+(?:DEPARTAMENTO|SECRETARIA|DIRETORIA|COORDENADORIA|SUBPREFEITURA)\s[A-ZÀ-Ú0-9 ,.–-]{3,120}$/, '');
      // a unidade, a quantidade, os dois precos e o "Não" da cota no meio da
      // frase, quando a celula atravessa a folha: "...ALTURA: 200 CM, UNIDAD E
      // 6,00 R$ 21.300,0000 R$ 127.800,0000 Não LARGURA: 180 CM" (Hidrolândia/GO,
      // edital 41, item 15); e o "Exclusivo ME/EPP." da coluna no fim (item 16, e
      // "...- 01 Manual Exclusivo para ME e EPP", Rio Novo/MG)
      if (q) s = s.replace(new RegExp('\\s(?:UNIDAD\\s?E|UNIDADES?|Unidad\\s?e|Unidades?|UND|UN)\\.?\\s+0*' + q + '(?:,0{1,4})?\\s+R\\$\\s*[\\d.]+,\\d{2,4}\\s+R\\$\\s*[\\d.]+,\\d{2,4}(?:\\s+(?:Não|Sim|NÃO|SIM))?(?=\\s)', 'g'), '');
      s = s.replace(/\s+Exclusivo\s+(?:para\s+)?ME\s*(?:\/|e)\s*EPP\.?\s*$/i, '')
        // a pesquisa de precos depois do descritivo: "...TENSÃO 220 V R$ 643,87
        // 0,0000% R$ 643,87 R$ 700,00 3,8197% ..." (Uberaba/MG, edital 251, item 5)
        .replace(/\s+R\$\s*[\d.]+,\d{2}\s+\d+,\d{2,4}%[\s\S]*$/, '')
        // o "de NN" da folha sem o numero dela, depois de frase fechada: "...LIGAR
        // + 30 SEG. de 33" (Uberaba/MG, item 7)
        .replace(/(?<=[.:;])\s+de\s+\d{1,3}\s*$/, '')
        // o cabecalho do item seguinte sozinho no fim: "...0,30m de profundidade.
        // ITEM 06" (Uberlândia/MG, edital 378, item 3)
        .replace(/(?<=[.;])\s+ITEM\s+\d{1,3}\s*$/, '')
        // as notas de entrega do termo de referencia: "...peso aprox. 42kg. Notas:
        // LOCAL DE ENTREGA • As entregas deverão..." (Assis/SP, edital 45, item 15)
        // (so como nota: o "...GARANTIA: 36 MESES. PRAZO DE ENTREGA DE 60 A 90
        // DIAS. CABO DE FORÇA DEVE ATENDER A NBR 14136." e do proprio item,
        // Florianópolis/SC, edital 386, item 6)
        .replace(/(?<=[.;])\s+(?:Notas?:\s+(?:LOCAL|PRAZO)\s+DE\s+ENTREGA|LOCAL\s+DE\s+ENTREGA\s*[•:])[\s\S]*$/, '')
        // o cabecalho da folha do termo de referencia de Uberlândia/MG (edital 378)
        .replace(/\s*\d{1,3}\s+Secretaria\s+Municipal\s+d[eao]\s+[^.]{3,40}?Atualiza[çc][ãa]o:\s*\d{2}\/\d{2}\/\d{4}\s+Termo\s+de\s+Refer[êe]ncia\s+Compras\s*[–-]\s*Modelo\s+para\s+Preg[ãa]o\s+Eletr[ôo]nico,\s+Concorr[êe]ncia,\s+Inexigibilidades\s+e\s+Dispensas\s*/g, ' ');
      // e o lixo da fonte sem mapa de caracteres: "...compatível com o modelo
      // fornecido. /uPu}WŒ}µš}uŒuvš]oµ..." e "PURIFICADOR DE ÁGUA RDDR¤\q¤o..."
      // (Uberlândia/MG, edital 378, itens 3 e 9): corta na primeira palavra com
      // dois desses caracteres
      {
        // (a barra invertida nao: e a formula do edital, "\(200W\)", Ivaí/PR)
        const lixo = /(?:^|\s)\S*[¤½¶¡¯©ŒšŸ]\S*[¤½¶¡¯©ŒšŸ]/.exec(s);
        if (lixo) s = s.slice(0, lixo.index).trim();
      }
      // e o item SEGUINTE escrito como o catalogo da UFG, em maiusculas e com
      // virgulas, logo depois da garantia: "...GARANTIA MÍNIMA DE 12 (DOZE) MESES
      // BALCÃO, TÉRMICO, CARRINHO BUFFET..." (Goiânia/GO, edital 12, item 3, o
      // aspirador; o item 4 e o "Balcão Térmico" no PNCP)
      {
        const nx = v.itens.find(x => +x[0] === +it[0] + 1);
        const sa = t => [...String(t || '')].map(c => c.length > 1 ? c : c.normalize('NFD')[0]).join('');
        const w = nx ? (sa(nx[1]).match(/[A-Za-z]{3,}/g) || []).slice(0, 2) : [];
        const meu = (sa(it[1]).match(/[A-Za-z]{3,}/) || [''])[0].toLowerCase();
        if (w.length === 2 && w[0].toLowerCase() !== meu) {
          const m = new RegExp('\\s' + w[0].toUpperCase() + ',\\s+' + w[1].toUpperCase() + ',\\s').exec(sa(s));
          if (m && m.index >= 80) s = s.slice(0, m.index).trim();
        }
      }
      // e a linha seguinte da tabela da proposta, com o numero do item ilegivel
      // ("ITEM 7" saiu "fqbj T"): "...Garantia mínima de 12 meses. fqbj T · Unid.:
      // UNIDADE · Qtd.: 1 · marca: Valor Unitário:", e o "Unitário:" solto no fim
      // (Nova Londrina/PR, edital 60, itens 4, 6 e 8, 20/10/2026)
      // (e qualquer coluna depois do ponto medio, como "...12 meses. epai NT · $
      // 2.681,67", Nova Londrina/PR, item 27)
      s = s.replace(/\s+(?:\S+\s+){0,2}·\s+Unid\.:\s[\s\S]*$/, '')
        // (so com coluna depois do ponto: ele tambem e marcador de lista, "...
        // placa de grill. · placa lisa: para as mais...", Wenceslau Braz/PR, e
        // "...410 litros. LOCAL · Despensa.", São Jerônimo/RS)
        .replace(/(?<=[.;])\s+(?:\S+\s+){0,2}·\s+(?:R?\$|Unid\.|Qtd\.|marca:)[\s\S]*$/i, '')
        .replace(/(?<=[.;])\s+(?:Valor\s+)?Unit[áa]rio:\s*$/, '')
        // o codigo do catalogo com o rodape do SEI da Justica Federal: "...junto
        // à proposta de preços. 636747* ETP - LEI 14.133/2021 - RES. 587/2023 -
        // JF3R 13498192 SEI 0002449-48.2026.4.03.8002 / pg." (Campo Grande/MS,
        // edital 40, item 4)
        .replace(/(?<=[.;])\s+(?:\d{5,7}\*?\s+)?(?:ETP|Termo\s+de\s+Refer[êe]ncia)\s*-?\s*(?:LEI\s+14\.133\/2021\s*-\s*RES\.\s*\d+\/\d{4}\s*-\s*\S+\s+)?\d{6,}\s+SEI\s+[\d.\/-]+\s*\/\s*pg\.(?:\s*\d+)?\s*$/i, '')
        // o "CATMAT" solto no fim (Araxá/MG, edital 81, item 1) e o cabecalho da
        // tabela de precos ("...26 A 30 LITROS 1 Nome do Equipamento Qtd. Valor
        // Unitário Valor Total (R$)", Cruzaltense/RS, edital 37, item 3)
        .replace(/\s+CATMAT\s*$/, '')
        // a clausula do termo de referencia depois da especificacao ("...GARANTIA
        // MÍNIMA DE 12 MESES E DOCUMENTAÇÃO TÉCNICA DO FABRICANTE. Constituem
        // requisitos mínimos do objeto...", Amambaí/MS, 019), a carta do orgao
        // ("...Regulador Sucção, Atenciosamente, MARIO BUENO DE LARA Diretor
        // Geral...", Campo Magro/PR, 14), "MARCA: MODELO" das colunas (Guaíba/RS,
        // 43), o "LOTE 35" do cabecalho seguinte (Mondaí/SC) e o cabecalho da
        // tabela de especificacoes (Ribeirão Preto/SP, 27), 20/10/2026
        .replace(/(?<=[.;])\s+Constituem\s+requisitos\s+m[íi]nimos\b[\s\S]*$/i, '')
        .replace(/[,;]?\s+Atenciosamente\b[\s\S]*$/i, '')
        .replace(/\s+MARCA:\s*MODELO:?\s*$/, '')
        .replace(/(?<=[.;])\s+LOTE\s+\d{1,3}\s*$/i, '')
        .replace(/\s+(?:ITEM\s+ESPECIFICA[ÇC][ÃA]O\s+CATMAT|ESPECIFICA[ÇC][ÕO]ES\s+T[ÉE]CNICAS\s+DOS\s+ITENS)\b[\s\S]*$/, '')
        .replace(/\s+Quantidade:\s*\d+\s+Unidades?\s+autenticidade\b[\s\S]*$/i, '')
        // o rodape com endereco, CEP e "Página N de M" no meio da frase: "...220
        // volts (monofásico) Praça Cel. Joaquim Luiz da Costa Maia, 01 – Centro
        // PABX / 2203 / 2204 / 2205 CEP 37.275-000 – Cristais - Minas Gerais
        // Página OS de NMQ • Tipo: Split" (Cristais/MG, edital 71, item 3)
        .replace(/\s*(?:Pra[çc]a|P[çc]a\.|Rua|Av\.|Avenida)\s[^•]{0,160}?CEP\s*[\d.]+-\d{3}\s*[–-][^•]{0,80}?P[áa]gina\s+\S{1,4}\s+de\s+\S{1,4}\s*/g, ' ')
        .replace(/\s+(?:\d{1,3}\s+)?Nome\s+do\s+Equipamento\s+Qtd\.[\s\S]*$/, '');
      // e o numero do item SEGUINTE, com as colunas dele, no fim: "...GARANTIA
      // DE 1 ANO; 17", "...MEDIDAS EXATAS. 30 113594 80,00 UN 132,31 10.584,8 0"
      // (Porto Belo/SC, edital 263), "...com divisão de 5 g; 4" (Sapiranga/RS,
      // edital 74), 15/10/2026. Nao depois de dois-pontos, "x", "de" e afins
      // ("Bocas: 4", o "5 de 21" da folha).
      s = s.replace(new RegExp('(?<![:=x×]|\\b(?:de|com|até|ate|a|e|por|n[º°o]|cerca|aprox\\.?))\\s0*' + (+it[0] + 1)
        + '(?:\\s+\\d{4,7})?(?:\\s+[\\d.]+,\\d{1,2})?(?:\\s+(?:UN|UND|UNID|Unidade|UNIDADE|PC|CX|KG)\\.?)?(?:\\s+[\\d.]+,\\d{1,2})*(?:\\s+[\\d.]+,\\d\\s\\d)?\\s*$', 'i'), '');
      if (q) s = s.replace(new RegExp('\\s0*' + q + '\\s+unidades?\\s+(?:AMPLA(?:\\s+CONCORR[ÊE]NCIA)?|EXCLUSIV[OA](?:\\s+(?:PARA\\s+)?ME\\s*\\/?\\s*EPP)?|COTA\\s+(?:PRINCIPAL|RESERVADA)(?:\\s+(?:PARA\\s+)?ME\\s*\\/?\\s*EPP)?)(?:\\s+\\S*PREFEITURA)?(?=\\s)', 'gi'), '');
    } while (s !== antes);
    // A COPIA LIMPA do mesmo item em outro ponto do edital, quando a que o
    // recorte pegou tem a coluna "Unidade <qtd>" ou o "N de M" da folha no meio
    // do texto (usuario, 14/10/2026: "descritivos muito errado!"). O processador
    // do item 11 da UNILA (Foz do Iguacu/PR, edital 67) saiu da tabela de
    // distribuicao por laboratorio: "...ao remover Unidade 10 3 unidades para
    // Bloco de Laboratorios ... 9 de 15 a tampa. ... (2) 12 Mixer.", e o termo de
    // referencia traz o mesmo item inteiro e limpo, ate a coluna "Unidade 10".
    {
      const q = Math.round(+it[2] || 0);
      const UN = '(?:Unidades?|UNIDADES?|UND|Und|UN|UNID|CJ|P[ÇC])\\.?';
      const sujo = t => (q && new RegExp('\\s' + UN + '\\s+0*' + q + '\\s+(?=\\S.{20,})').test(t)) || /\s\d{1,3} de \d{1,3}\s(?=[a-zà-ú])/.test(t);
      // (e tambem o descritivo que termina no meio da frase: a tabela de
      // distribuicao por escola de Penápolis/SP, edital 114, item 19, corta em
      // "...315 mm de largura e 370 mm de", e o termo traz a copia inteira,
      // "...370 mm de profundidade. - UN 17", 20/10/2026)
      const aberto = s.length > 100 && !/[.;)!]\s*$/.test(s);
      if (q && (sujo(s) || aberto)) {
        const plano = secoes.replace(/\s+/g, ' ');
        const ini = s.replace(/\s+/g, ' ').slice(0, 50);
        let k = -1, melhor = null;
        while ((k = plano.indexOf(ini, k + 1)) >= 0) {
          const resto = plano.slice(k, k + 6000);
          const fim = new RegExp('\\s' + UN + '\\s+0*' + q + '(?:[,.]0+)?(?=\\s|$)|\\sR\\$\\s*[\\d.]+,\\d{2}').exec(resto);
          if (!fim) continue;
          const c = resto.slice(0, fim.index).trim().replace(/\s*[-–]$/, '');
          // (no descritivo aberto, so a copia que CONTINUA o mesmo texto, com
          // palavra no pedaco a mais e sem coluna nem item seguinte: "UND 12
          // Condicionador..." em Wenceslau Braz/PR, "(2012948 - 1)" em Palmas/PR)
          if (!sujo(s)) {
            const sN = s.replace(/\s+/g, ' ').trim();
            const mais = c.slice(sN.length);
            if (c.length <= sN.length + 5 || !c.startsWith(sN.slice(0, Math.max(40, sN.length - 15))) || mais.length > 400
              || !/\p{L}{4,}/u.test(mais) || /\s(?:UND|UN|Unid|UNID)\.?\s+\d|R\$/.test(mais)) continue;
          }
          // e OUTRA copia, nao a mesma cortada onde a sujeira comeca: a
          // motosserra de Sao Francisco de Paula/RS perdia o "Conteudo da
          // Embalagem" que vinha depois de um "UN. 5" no meio
          if (s.replace(/\s+/g, ' ').startsWith(c)) continue;
          if (sujo(c) || !/[.;)]$/.test(c) || c.length < 0.4 * s.length) continue;
          if (!melhor || c.length > melhor.length) melhor = c;
        }
        if (melhor) s = melhor;
      }
    }
    // A TABELA "000/019 UN 2,00 00113784 - FORNO MICROONDAS Descrição adicional:
    // ..." (Santo Cristo/RS, edital 91, 20/10/2026): o nome do item vem ANTES da
    // descricao, e o recorte dava ao item a do anterior ("FORNO ELÉTRICO
    // Descrição adicional..." no micro-ondas, a fritadeira no liquidificador).
    // Quando o rotulo abre com "NOME." e o edital tem "- NOME Descrição
    // adicional:", vale o texto dali ate a linha seguinte da tabela; quando o
    // edital nao traz o item (o forno a gas de 5 esteiras) e o descritivo abre
    // com o nome de OUTRO item, fica o rotulo.
    {
      const sa = t => [...String(t || '')].map(c => c.length > 1 ? c : c.normalize('NFD')[0]).join('');
      const nomeRot = (/^([A-ZÀ-Ú0-9][A-ZÀ-Ú0-9 \/-]{2,60}?)\.\s/.exec(String(it[1])) || [])[1];
      const plano = sa(secoes.replace(/\s+/g, ' '));
      if (nomeRot && /\sDescricao adicional:/.test(plano)) {
        const esc = sa(nomeRot).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp('\\s-\\s+' + esc + '(?:\\s+UN\\s+[\\d.,]+\\s+[\\d.,]+)?\\s+Descricao adicional:\\s*([\\s\\S]*?)(?=\\s+\\d{3,4}\\/\\d{3}\\s+(?:UN|UND|PC|PCT|CX|KG|LT|CJ|KIT|JG|[\\d.]+,\\d{2})\\s|\\s+Acesso\\s+Projeto\\b'
          // (e o rodape do sistema quando o item e o ultimo da folha: "...12
          // meses. Usuário/Matricula: ... Página 1 de 4", "TERMO DE REFERENCIA:
          // DEFINIÇÃO DO OBJETO", "02/09/2026 ÀS 08:17:37 PEDIDO AUTORIZADO" —
          // São José do Inhacorá e Tucunduva/RS, 20/10/2026)
          + '|\\s+(?:Usuario\\/Matricula|TERMO DE REFERENCIA|Pagina\\s+\\d+\\s+de\\s+\\d+|\\d{2}\\/\\d{2}\\/\\d{4}\\s+AS\\s+\\d|Assinaturas e Autenticidade|Lote\\/Item\\s+Unid)'
          + '|$)', 'gi');
        const conta = new Map(); let m;
        while ((m = re.exec(plano))) { const k = secoes.replace(/\s+/g, ' ').slice(m.index + m[0].length - m[1].length, m.index + m[0].length).trim(); if (k.length >= 15) conta.set(k, (conta.get(k) || 0) + 1); }
        const melhor = [...conta].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
        const outro = /^([A-ZÀ-Ú][A-ZÀ-Ú0-9 \/-]{2,60}?)\s+Descri[çc][ãa]o adicional:/.exec(s);
        // (so troca quando o descritivo e de outro item ou a copia da tabela
        // esta inteira: o lava-jato de São José do Inhacorá/RS, item 20, ja
        // vinha completo, e a copia da tabela parava na virada de folha)
        const nzn = t => sa(t).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
        const ehDele = nzn(s).startsWith(nzn(nomeRot));
        if (melhor && (!ehDele || /[.;)]$/.test(melhor[0]) || melhor[0].length + nomeRot.length + 2 >= 0.9 * s.length)) s = nomeRot + '. ' + melhor[0];
        else if (melhor) s = s.replace(/\s+\d{3,4}\/\d{3}\s*$/, '');
        else if (outro && sa(outro[1]).toUpperCase() !== sa(nomeRot).toUpperCase()) s = '';
      }
    }
    // O descritivo que e so o comeco do rotulo do PNCP, cortado no meio:
    // "REFRIGERADOR DOMÉSTICO; MODELO VERTICAL DUPLEX, FROST FREE, CAPACIDADE"
    // (Eldorado/SP, edital 28, item 19, 20/10/2026), com o rotulo dizendo
    // "...CAPACIDADE TOTAL 463 LITROS...": fica o rotulo (no fim, abaixo)
    {
      const nz = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const a = nz(s), b = nz(limpaTextoPncp(it[1]));
      // (menos quando o rotulo e a especificacao REPETIDA, "GELADEIRA ... GARANTIA
      // DE 01 ANO - 45483 - GELADEIRA ... GARANTIA DE 01 ANO": o edital traz uma
      // vez so e esta inteiro — Santiago/RS, edital 157, itens 10, 11 e 23,
      // 27/11/2026, "tem o descritivo ali, nao precisa buscar do PNCP")
      // (e so quando a repeticao comeca logo depois, com o codigo ou sem: a
      // "TABUA ... VERDE" cortada na virada de folha, com o rotulo "TABUA ...
      // VERDE E AMARELA) - TABUA ...", fica o rotulo — Santiago/RS, edital 153, item 7)
      // (e a repeticao do MESMO tamanho: em Cruz Machado/PR, edital 51, o rotulo
      // e o comeco da especificacao seguido dela inteira, mais longa, e fica o rotulo)
      const resto = b.slice(a.length).replace(/^\s*\d{3,7}\s*/, '').trim();
      const repetido = resto.startsWith(a.slice(0, Math.min(40, a.length))) && resto.length <= a.length + 10;
      if (a.length >= 10 && b.length > a.length + 15 && b.startsWith(a) && !repetido && !/[.;)]$/.test(s.trim())) s = '';
      // e o caco de outro item, curto e sem as palavras do rotulo: "PRODUÇÃO
      // 300KG /H", o fim do descascador de legumes, no processador de alimentos
      // (Goiânia/GO, edital 353, item 38)
      const ws = a.split(' ').filter(w => w.length >= 3 && !/^\d/.test(w));
      if (a && a.length < 40 && b.length > 60 && ws.filter(w => b.includes(w)).length < Math.max(1, ws.length / 2)) s = '';
    }
    it[6] = s;
  }

  rastro('depois da limpeza final');
  // UM ITEM DENTRO DO OUTRO (15/10/2026, "verifique novamente edital por
  // edital"): o descritivo que engoliu o item seguinte inteiro, "...garantia de
  // no mínimo 12 meses. 06 UNID. AUTOCLAVE HORIZONTAL, de bancada..." (Jardim/MS,
  // edital 1, item 1: o ar-condicionado levava a autoclave do item 2), corta onde
  // o outro comeca — quando o outro e produto diferente e o texto dele diz o
  // produto. E a frase de um item dada a outro produto, "Acionamento através de
  // controle remoto sem fio. Gás ecológico r-32..." no compressor odontologico
  // (Osorio/RS, edital 79, itens 7 e 12, pedacos do ar-condicionado do item 1):
  // o item de fora do radar cujo texto e um pedaco do de um item do radar, de
  // outro produto, e nao diz o proprio produto fica sem descritivo (e ganha o
  // nome do PNCP logo abaixo, se ele servir).
  {
    const nzp = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const sp = t => String(t || '').replace(/\s+/g, ' ').trim();
    const pal = t => new Set(nzp(t).split(/[^a-z0-9]+/).filter(w => w.length >= 3));
    const parecido = (a, b) => { const A = pal(a), Bp = pal(b); let i = 0; for (const w of A) if (Bp.has(w)) i++; return i / Math.max(1, Math.min(A.size, Bp.size)); };
    // o texto diz o proprio produto: a primeira palavra de 4 letras ou mais do nome
    const dizOProduto = (txt, nome) => { const w = (nzp(nome).match(/[a-z]{4,}/) || [])[0]; return !!w && nzp(txt).slice(0, 160).includes(w.slice(0, 5)); };
    const doRadar = new Set((e[C.itens] || []).filter(r => r[0] !== 'LT' && r[0] !== 'ED').map(r => String(r[5])));
    const com = v.itens.filter(x => x[6] && !x[9]);
    for (const y of com) {
      const t = sp(y[6]);
      let corte = -1;
      for (const x of com) {
        if (x === y) continue;
        const s = sp(x[6]);
        if (s.length < 60 || t.length <= s.length + 60) continue;
        const k = t.indexOf(s);
        if (k < 60) continue;
        if (parecido(x[1], y[1]) >= 0.5 || !dizOProduto(s, x[1])) continue;
        if (corte < 0 || k < corte) corte = k;
      }
      if (corte > 0) {
        const q = Math.round(+y[2] || 0);
        y[6] = t.slice(0, corte).replace(new RegExp('\\s+0*' + q + '\\s+(?:UN|UND|UNID|UNIDADES?)\\.?\\s*$', 'i'), '').trim();
        itensDentroDeOutro++;
      }
    }
    for (const x of com) {
      if (doRadar.has(String(x[0])) || !x[6]) continue;
      const s = sp(x[6]);
      if (s.length < 40 || dizOProduto(s, x[1])) continue;
      if (com.some(y => y !== x && doRadar.has(String(y[0])) && sp(y[6]).length > s.length + 20 && sp(y[6]).includes(s) && parecido(x[1], y[1]) < 0.3)) {
        x[6] = ''; itensDentroDeOutro++;
      }
    }
  }

  // E a linha da tabela de precos que ficou no lugar do descritivo (ver
  // LINHA_DE_PRECO): o item fica com o texto do PNCP, com o aviso (etapasFinais).
  for (const it of v.itens) {
    if (it[6] && !it[9] && LINHA_DE_PRECO.test(it[6])) { it[6] = ''; linhasDePreco++; }
  }
  // E o codigo e o preco maximo da linha do lote (ver CODIGO_DO_LOTE_NA_FRENTE)
  for (const it of v.itens) {
    if (!it[6] || it[9]) continue;
    const t = it[6].replace(CODIGO_DO_LOTE_NA_FRENTE, '').replace(PRECO_DO_LOTE_NO_FIM, '');
    if (t !== it[6]) { it[6] = t; linhasDoLote++; }
  }
  // E as sobras de folha e de pesquisa de preco (ver CABECALHO_DA_CODEVASF): o
  // fim so sai quando o que vem depois e curto, que folha nova no meio da
  // especificacao nao pode levar o resto dela.
  const doMunicipio = cabecalhoComOMunicipio(e[C.municipio]);
  for (const it of v.itens) {
    if (!it[6] || it[9]) continue;
    // (a pagina do PNCP impressa nao e especificacao: fica o texto do PNCP, com o aviso)
    if (PAGINA_DO_PNCP.test(it[6])) { it[6] = ''; sobrasDeFolha++; continue; }
    // (nem a exigencia de habilitacao, que o recorte de todos os arquivos tambem acha:
    // "COIFA - Apresentar, a documentação de responsabilidade técnica...", Balsa Nova/PR)
    if (HABILITACAO_NO_TERMO.test(it[6])) { it[6] = ''; habilitacaoTirada++; continue; }
    let t = consertaLigadura(it[6]).replace(CABECALHO_DA_CODEVASF, ' ').replace(CATMAT_NO_TITULO, '').replace(SOBRA_NO_MEIO, ' ')
      .replace(ANEXO_DO_TERMO_E_LINHA_SEGUINTE, '').replace(ANEXO_DO_TERMO, ' ').replace(TELEFONE_NO_MEIO, ' ')
      .replace(LIXO_DA_FONTE, ' ').replace(CATMAT_E_CODIGO_NO_MEIO, '').replace(BARRA_E_FOLHA, '').replace(CABECALHO_DA_ABASE, ' ').replace(RODAPE_LICITA_FACIL, ' ');
    for (const re of [precoETotalDoItem(it), colunasDaLinhaComAnvisa(it)]) if (re) t = t.replace(re, ' ');
    // (com o nome e pelo menos mais quatro palavras: em "V - BARRETOS - CÓDIGO" e o nome so)
    if (doMunicipio && (t.match(/[a-zà-ÿ]/g) || []).length > (t.match(/[A-ZÀ-Ú]/g) || []).length) t = t.replace(doMunicipio, m => m.trim().split(/\s+/).length >= 6 ? ' ' : m);
    const proposta = FIM_DE_PROPOSTA.exec(t);
    if (proposta && proposta.index > 30) t = t.slice(0, proposta.index);
    const fim = SOBRA_NO_FIM.exec(t);
    if (fim && fim.index > 30 && t.length - fim.index <= 600) t = t.slice(0, fim.index);
    const grupo = REQUISITOS_DO_GRUPO.exec(t);
    if (grupo && grupo.index > 30) t = t.slice(0, grupo.index);
    const link = LINK_DE_LOJA.exec(t);
    if (link && link.index > 30 && RASTRO_DE_LOJA.test(t.slice(link.index, link.index + 600))) t = t.slice(0, link.index);
    t = t.trim().replace(CODIGO_NO_FIM, '').replace(CATMAT_E_CODIGO_NO_FIM, '').replace(QUADRO_NO_FIM, '').replace(CABECALHO_NO_FIM, '')
      // a clausula de comprovacao que comeca no fim e o corte deixou pela metade: "...pelo
      // fabricante ou fornecedor. Para fins de comprovação das características técnicas"
      // (Catas Altas/MG, edital 103, item 12, 29/10/2026)
      .replace(/(?<=[.;])\s+Para\s+fins\s+de\s+comprova[çc][ãa]o\b[^.;]*$/i, '')
      // e o parentese que a coluna seguinte deixou aberto: "...manual de instrução em
      // Português (BR" (Dourados/MS, edital 8, item 5) — so a sigla curta: o "(ALTA" de
      // Palmeira das Missoes/RS e o comeco de "(ALTA ROTAÇÃO)", nao uma palavra inteira
      .replace(/(\(\s?[A-Za-zÀ-ú]{2,3})$/, '$1)');
    // O "PAR" que o corte tomou pela coluna da unidade: "2 PAR DE MULETAS CANADENSES:"
    // virava "DE MULETAS CANADENSES:" (Cajati/SP, PE 82, itens 2 e 7, 29/10/2026)
    if (/^D[EOA]\s/i.test(t) && /^PAR\s+D[EOA]\s/i.test(String(it[1]).trim())) t = (/^D[EOA]\s/.test(t) ? 'PAR ' : 'Par ') + t;
    if (t === it[6]) continue;
    it[6] = t.replace(/\s+/g, ' ').replace(/[\s,;:–-]+$/, '').trim();
    sobrasDeFolha++;
  }
  // E o transcrito a mao que as limpezas de cima zeraram volta: o texto curto que nao
  // cita produto da casa ("ROLO DE PILATES DIMENSÕES 90X15X15 CM.", Campo Novo/RS,
  // edital 40, item 13, 28/10/2026) caia no nome do PNCP. O que elas so aparam fica
  // aparado (o "11. CONDIÇÕES DE ENTREGA" de Ubirata/PR, o CATMAT de Santa Maria/RS).
  for (const [n, m] of Object.entries((manuais[e[C.path]] || {}).itens || {})) {
    const it = v.itens.find(x => x[0] == n);
    if (it && !it[6] && +it[2] === m.qtd && Math.abs(+it[4] - m.valor) <= 0.005) it[6] = m.texto;
  }
}

// A LINHA CURTA DO EDITAL. O recorte tem um tamanho minimo, para nao tomar um pedaco de
// frase por especificacao, e recusava tambem a descricao que e curta mesmo: "01 2 AR
// CONDICIONADO CICLO SPLIT 12000 BTUS QUENTE/FRIO R$ 2.645,00" (Mato Castelhano/RS, edital 8)
// e "11 Cadeira de rodas Unidade 10 R$ 608,82" (Cacequi/RS, pregao 64) saiam com o texto do
// PNCP e o aviso de conferir (usuario, 08/12/2026: "por que foi pego do PNCP se o edital
// possui o descritivo?"). Vale, do tamanho que for, a linha que abre com o numero do item e
// tem a quantidade e o preco unitario dele, com uma palavra do nome e nenhum preco no meio.
const UNIDADE_DA_LINHA = '(?:UNIDADES?|UNID|UND|UN|P[ÇC]S?|PE[ÇC]AS?|CX|KITS?|CJ|PAR(?:ES)?)\\.?';
const letrasDe = x => normIgual(x).replace(/[^a-z0-9]/g, '');
function linhaCurtaDoEdital(it, plano) {
  const n = +it[0], q = +it[2], v = +it[4];
  if (!Number.isInteger(n) || !(q > 0) || !Number.isInteger(q) || !(v > 0)) return '';
  const qt = '0*' + String(q).replace(/\B(?=(\d{3})+$)/g, '\\.?') + '(?:,0+)?', un = UNIDADE_DA_LINHA;
  const abre = '(?:^|\\s)0*' + n + '[.)]?\\s+', texto = '(\\p{L}[^|‖]{3,240}?)', preco = '(?:R\\$\\s*)?' + precoBr(v) + '(?:00)?(?!\\d)';
  const formas = [
    abre + qt + '\\s+(?:' + un + '\\s+)?' + texto + '\\s+(?:' + un + '\\s+)?' + preco,
    abre + texto + '\\s+(?:' + un + '\\s+)?' + qt + '\\s+(?:' + un + '\\s+)?' + preco,
  ];
  const palavras = palavrasDoItem(it[1]).filter(w => !/^\d/.test(w));
  const rot = letrasDe(it[1]);
  for (const forma of formas) {
    const re = new RegExp(forma, 'giu');
    for (let m; (m = re.exec(plano)); re.lastIndex = m.index + 1) {
      const t = m[1].trim();
      if (/\d,\d{2}(?!\d)|R\$/.test(t) && new RegExp('\\d{1,3}(?:\\.\\d{3})*,\\d{2}(?!\\d)').test(t)) continue;
      const tokens = new Set(fatiaTexto(t).map(limpaNum));
      if (palavras.length ? !palavras.some(w => tokens.has(w)) : !letrasDe(t).startsWith(rot.slice(0, 6))) continue;
      // o comeco do nome do PNCP, que continua: a celula foi cortada na virada da folha
      const l = letrasDe(t);
      if (rot.length >= l.length + 12 && rot.startsWith(l.slice(0, Math.max(6, l.length - 4)))) return '';
      return t.replace(/\s+/g, ' ');
    }
  }
  return '';
}

// A DESCRICAO PARTIDA NA VIRADA DA FOLHA, quando o PNCP tem o texto inteiro: "33 Centrífuga De
// Roupas ... voltagem 110v ou 220v Unidade 3 R$ 547,10 R$ 1.641,30 32 Rua Amazonas, nº 373 ...
// conforme demanda, Classificação Eficiência Energética A, garantia de 12 meses." (Piên/PR,
// pregao 91; e Pinhão/PR 53, Guarujá do Sul/SC 196, 08/12/2026). O texto do PNCP e seguido letra
// por letra no edital, a partir do numero do item, saltando as colunas e o timbre entre uma
// folha e a outra: ate quatro pedacos de vinte letras ou mais, e todos com as letras iguais. O
// que sai e o texto do EDITAL, dos pedacos, e nao o do PNCP.
function descricaoPartida(it, plano) {
  const rot = letrasDe(it[1]);
  if (rot.length < 60 || !Number.isInteger(+it[0])) return '';
  const onde = [];
  let letras = '';
  const n = normIgual(plano);
  for (let i = 0; i < n.length; i++) if (/[a-z0-9]/.test(n[i])) { letras += n[i]; onde.push(i); }
  for (let k = letras.indexOf(rot.slice(0, 20)); k >= 0; k = letras.indexOf(rot.slice(0, 20), k + 1)) {
    if (!new RegExp('(?:^|\\s)0*' + it[0] + '[.)]?\\s*(?:[\\d.]+\\s+){0,2}(?:' + UNIDADE_DA_LINHA + '\\s+)?$', 'i').test(plano.slice(Math.max(0, onde[k] - 24), onde[k]))) continue;
    const pedacos = [];
    let r = 0, p = k;
    while (r < rot.length && pedacos.length < 4) {
      let t = 0;
      while (r + t < rot.length && p + t < letras.length && letras[p + t] === rot[r + t]) t++;
      if (t < Math.min(20, rot.length - r)) break;
      // o pedaco acaba no fim de uma palavra do edital
      let fim = p + t - 1;
      if (r + t < rot.length) while (fim > p && /[a-z0-9]/.test(n[onde[fim] + 1] || ' ')) { fim--; t--; }
      let ate = onde[fim] + 1;
      while (ate < plano.length && /[^\s\p{L}\d]/u.test(plano[ate]) && !/[|‖(]/.test(plano[ate])) ate++;
      pedacos.push(plano.slice(onde[p], ate).trim());
      r += t; p += t;
      if (r >= rot.length) break;
      const prox = letras.indexOf(rot.slice(r, r + 20), p);
      if (prox < 0 || onde[prox] - onde[p - 1] > 900) break;
      // (o salto curto e sem preco nao e virada de folha: e o que o edital diz a mais, "de uso
      // doméstico." na lavadora do item 71 de Piên, e fica)
      const salto = plano.slice(ate, onde[prox]);
      if (salto.trim().length <= 60 && !/\d,\d{2}(?!\d)|‖/.test(salto)) pedacos[pedacos.length - 1] += ' ' + salto.trim();
      p = prox;
    }
    if (r < rot.length) continue;
    let t = pedacos.join(' ').replace(/\s+/g, ' ').trim();
    // O PNCP corta o texto comprido no meio da frase, e o edital segue ate o item de baixo (a
    // geladeira de 4 portas do item 63 de Piên): vem o resto, se nao tiver preco no meio
    if (!/[.;:!)"”]$/.test(t)) {
      const resto = plano.slice(onde[Math.min(p, onde.length - 1)], onde[Math.min(p, onde.length - 1)] + 2500);
      const fim = new RegExp('\\s0*' + (+it[0] + 1) + '[.)]?\\s+(?=\\p{Lu})', 'u').exec(resto);
      const mais = fim ? resto.slice(0, fim.index) : '';
      if (mais && !/\d,\d{2}(?!\d)\s+(?:R\$|\d)|R\$/.test(mais)) t = (t + (/^[\s,.;]/.test(plano.slice(onde[p] - 1, onde[p])) ? ' ' : '') + mais).replace(/\s+/g, ' ').trim();
      else if (rot.length > 400) return '';
    }
    return t;
  }
  return '';
}

// O ITEM DO PNCP QUE E O LOTE INTEIRO (10/12/2026). A Camara de Santa Helena/PR (dispensa
// 33/2026) cadastra cada lote como UM item, de 1 unidade e preco igual ao total do lote, e o
// termo traz a tabela "Lote 02 Item Catmat Qtde Unid Discriminação Valor Unitário Estimado R$
// Valor Total Estimado R$ 01 636747 01 Uni Fogão, tipo Cooktop, de Indução... R$ 1.856,00 R$
// 1.856,00 02 640230 01 Unidade Fritadeira... Valor total do Lote R$ 4.806,49". O recorte
// procurava o "item 2" e achava a "Declaração de que o Licitante se compromete a comprovar..."
// da habilitacao (usuario: "??"). Quando o bloco abre com o lote de mesmo numero do item e
// fecha com o total do lote igual ao valor do item, o descritivo e o lote, produto por produto,
// com a quantidade e o preco estimado de cada um.
// (o codigo do catalogo pode faltar na frente: "06 02 Unidade Garrafa térmica botijão... 630193
// revestimento externo...", com o codigo deslocado para o meio da celula — lote 04)
const LINHA_DO_LOTE = /(?:^|\s)(\d{1,2})\s+(?:(\d{4,7})\s+)?(\d{1,4}(?:,\d+)?)\s+(Uni(?:dades?|d\.?)?|UN|Und|D[úu]zias?|Pacotes?|Caixas?|Kits?|Jogos?|Pares?|Conjuntos?|P[çc]s?\.?|Pe[çc]as?|Rolos?|Litros?|Metros?)\s+(?=(\S))/gi;
function loteInteiroDoItem(it, plano, timbres) {
  const n = +it[0], total = Math.round(+it[2] * +it[4] * 100) / 100;
  if (!Number.isInteger(n) || !(total > 0)) return '';
  const fecha = new RegExp('Valor\\s+total\\s+(?:estimado\\s+)?do\\s+lote\\s*:?\\s*(?:R\\$\\s*)?' + precoBr(total) + '(?![\\d,])', 'gi');
  for (const f of plano.matchAll(fecha)) {
    // o bloco vai do fim do lote anterior ate o total deste
    const antes = plano.slice(0, f.index);
    const fimAnterior = [...antes.matchAll(/Valor\s+total\s+(?:estimado\s+)?do\s+lote/gi)].pop();
    const bloco = antes.slice(fimAnterior ? fimAnterior.index + fimAnterior[0].length : Math.max(0, antes.length - 20000));
    const cab = [...bloco.matchAll(/\bLote\s*0*(\d{1,3})\s+Item\b[^]{0,160}?Valor\s+Total\s+Estimado\s*(?:R\$)?/gi)].pop();
    if (!cab || +cab[1] !== n) continue;
    const corpo = bloco.slice(cab.index + cab[0].length);
    // as linhas numeradas em sequencia, 01, 02, 03... (a que nao segue a sequencia e texto da
    // celula; a sem o codigo so vale abrindo com maiuscula, o nome do produto)
    const linhas = [];
    for (const m of corpo.matchAll(LINHA_DO_LOTE)) {
      if (+m[1] !== linhas.length + 1 || (!m[2] && !/[A-ZÀ-Ú]/.test(m[5]))) continue;
      linhas.push(m);
    }
    if (!linhas.length) continue;
    // (e a soma dos totais das linhas, quando todas trazem o preco, e o total do lote)
    let somaDasLinhas = 0;
    const partes = linhas.map((m, k) => {
      let t = corpo.slice(m.index + m[0].length, k + 1 < linhas.length ? linhas[k + 1].index : corpo.length);
      if (!m[2]) t = t.replace(/(^|\s)\d{5,7}(?=\s)/, '$1');
      // o preco unitario e o total da linha saem do meio (a celula que atravessa a folha
      // traz os dois antes da continuacao) e o preco vai para a frente
      const precos = [...t.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})\s+R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/g)];
      const unit = precos.length ? precos[0][1] : null;
      somaDasLinhas = precos.length && somaDasLinhas !== null ? somaDasLinhas + +precos[0][2].replace(/\./g, '').replace(',', '.') : null;
      t = t.replace(/\s*R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}\s+R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}/g, ' ');
      // (e o ponto final do timbre que fica solto: "...elétrico, . frequência de 60Hz")
      t = tiraTimbre(t.replace(/‖+/g, ' ').replace(/\s+/g, ' ').trim(), timbres).replace(/\s\.(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();
      const qtd = String(+m[3].replace(',', '.')).replace('.', ',');
      return `Item ${m[1].padStart(2, '0')} (${qtd} ${m[4]}${unit ? ', R$ ' + unit + ' cada' : ''}): ${t}`;
    });
    if (partes.some(p => p.length < 30) || (somaDasLinhas !== null && Math.abs(somaDasLinhas - total) > 0.05)) continue;
    return `Lote ${String(n).padStart(2, '0')}, com ${linhas.length} ${linhas.length === 1 ? 'item' : 'itens'}. ` + partes.join(' ');
  }
  return '';
}
const rastroFinal = (e, it, etapa) => { if (process.env.DEPURA_ITEM === e[C.path] + '#' + it[0]) console.error('RASTRO', etapa + ':', String(it[6]).slice(-140)); };
// O QUE A LEITURA INTEIRA DA LISTA ACHOU (29/12/2026; usuario: "tem muitos editais com esses erros de
// descritivos... Confira edital por edital"). Cada regra so age com prova no proprio edital.
//
// Em quantos editais do dia cada palavra aparece, e cada palavra com hifen (para a quebra de linha
// que o orgao colou com o hifen dentro: "PORTU-GUÊS", "LIGA-DO", "COR-TE", Botucatu/SP, 192;
// "compac-to", Passo Fundo/RS, 133).
let vocabularioDoDia = null;
const semAcentoMin = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function palavrasDoDia() {
  if (vocabularioDoDia) return vocabularioDoDia;
  const juntas = new Map(), comHifen = new Map();
  for (const x of Object.values(base.editais)) {
    const t = semAcentoMin((x.secoes || []).map(s => s.texto).join(' '));
    for (const w of new Set(t.match(/(?<![a-z-])[a-z]{4,}(?![a-z-])/g) || [])) juntas.set(w, (juntas.get(w) || 0) + 1);
    for (const w of new Set(t.match(/(?<![a-z-])[a-z]{2,}-[a-z]{2,}(?![a-z-])/g) || [])) comHifen.set(w, (comHifen.get(w) || 0) + 1);
  }
  return (vocabularioDoDia = { juntas, comHifen });
}
const PREFIXO_QUE_FICA = /^(?:anti|auto|micro|mini|semi|multi|ultra|super|sub|pre|pos|pro|contra|infra|inter|extra|intra|eletro|termo|hidro|foto|tele|bio|porta|guarda|nao|bem|mal|recem|ex|vice|co|re|bi|tri|hi)$/;
const PRONOME_NO_FIM = /^(?:se|lo|la|los|las|lhe|lhes|me|nos|no|na|nas)$/;
function daLeituraInteira(t, it, plano) {
  t = t.replace(/(?<![\p{L}-])(\p{L}{2,})-(\p{L}{2,})(?![\p{L}-])/gu, (m, a, b) => {
    const x = semAcentoMin(a), y = semAcentoMin(b);
    if (PREFIXO_QUE_FICA.test(x) || PRONOME_NO_FIM.test(y)) return m;
    const { juntas, comHifen } = palavrasDoDia();
    return (juntas.get(x + y) || 0) >= 3 && (comHifen.get(x + '-' + y) || 0) <= 1 ? a + b : m;
  });
  // o hifen partido na virada de linha: "R- 410A", "(R- 22)" (Capitão Leônidas Marques/PR), "PRÉ- PINTADO" (Cruz Machado/PR)
  t = t.replace(/(?<![\p{L}\d-])R- (?=\d{2,3}[A-Za-z]?(?![\p{L}\d]))/gu, 'R-')
    .replace(/(?<![\p{L}\d-])(PR[ÉE]|HI|ANTI|SEMI|AUTO|MICRO|MULTI)- (?=\p{L}{3})/giu, '$1-')
    // e o "PORTA- OVOS" (Santa Lúcia/SP, 16), so com o que se guarda na porta: "1 porta- cor branca" fica
    .replace(/(?<![\p{L}\d-])(PORTA)- (?=(?:OVOS?|LATAS?|GARRAFAS?|COPOS?|OBJETOS?|TALHERES|TEMPEROS|CONDIMENTOS)(?!\p{L}))/giu, '$1-');
  // o numero da pagina do manual que o orgao copiou para dentro da celula, na lista de marcadores "o":
  // "AISI 304. 70 o O equipamento...", "conforme demanda. 156 o Cordão de alimentação", "Equipamentos. 69
  // Dimensões e tolerância:" (o caderno do Proinfância em Cruz Machado/PR, 72)
  if ((t.match(/\so\s\p{Lu}/gu) || []).length >= 3)
    t = t.replace(/(?<=[.;:)])\s+\d{2,3}\s+(?=o\s\p{Lu}|(?:Dimens|DIMENS|Caracter|CARACTER|Mat[ée]ria|MAT[ÉE]RIA)\p{L}+)/gu, ' ');
  // A LISTA NUMERADA DE REQUISITOS QUE PARA NO MEIO: "7.2.1.6. Alimentação ... ou "127 V"." com o edital
  // seguindo em "7.2.1.7. No mínimo 3 velocidades de ventilação. 7.2.1.8. Dotado de rodízios..." ate o
  // 7.2.1.14 (Campinas/SP, Fumec, 17/2026). O texto tem de trazer dois numeros seguidos da mesma serie, e
  // o que entra e so a mesma serie, sem pular numero.
  const nums = [...t.matchAll(/(?<![\d.])((?:\d{1,2}\.){2,4})(\d{1,2})\.?\s+(?=\p{Lu})/gu)];
  const ult = nums[nums.length - 1], pen = nums[nums.length - 2];
  if (ult && pen && ult[1] === pen[1] && +ult[2] === +pen[2] + 1) {
    const i = plano.indexOf(t.slice(-60)), serie = ult[1].replace(/\./g, '\\.');
    if (i >= 0) {
      let resto = plano.slice(i + Math.min(60, t.length), i + 6000), n = +ult[2] + 1;
      for (;;) {
        const m = new RegExp('^\\s*' + serie + n + '\\.?\\s+\\p{Lu}[^]*?(?=\\s\\d{1,2}(?:\\.\\d{1,2}){1,4}\\.?\\s+\\p{Lu}|$)', 'u').exec(resto);
        if (!m || m[0].length > 900 || t.length + m[0].length > 5000) break;
        t += ' ' + m[0].trim(); resto = resto.slice(m[0].length); n++;
      }
    }
  }
  // O NOME DO PRODUTO QUE FICOU COM O CARIMBO DA COTA: "8 AMPLA CONCORRÊNCIA VENTILADOR DE PAREDE
  // Características gerais: Ventilador de parede silencioso..." saia sem o nome (Astorga/PR, 9/2027, item 8)
  const cab = new RegExp('(?:^|\\s)0*' + it[0] + '\\s+(?:AMPLA CONCORR[ÊE]NCIA|COTA (?:RESERVADA|PRINCIPAL)|EXCLUSIV[OA] (?:PARA )?ME/?\\s?EPP)\\s+(\\p{Lu}[\\p{Lu}\\d ,/.-]{4,70}\\s+Caracter[íi]sticas(?: gerais)?:)\\s+'
    + t.slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'u').exec(plano);
  if (cab) t = cab[1].replace(/\s+/g, ' ') + ' ' + t;
  return t;
}
function etapasFinais(e, v, secoes) {
  // E, por fim, o item que o edital nao especifica em lugar nenhum: se o
  // proprio rotulo ja serve, ele vira o descritivo — marcado no indice 9, para
  // o card nao anunciar como "Descritivo do edital" o que veio do catalogo.
  // O item DO RADAR fica sempre, com o rotulo que tiver (usuario, 13/10/2026:
  // "do microondas de Bombinhas pode manter, e o ar condicionado pode manter
  // tambem", e "Sempre" como regra): o "MICRO-ONDAS LINHA BRANCA 36L - 220L"
  // de Bombinhas/SC e o "AR CONDICIONADO SPLINT 12000 BTUS" de Santa Rita do
  // Araguaia/GO saiam do radar porque o edital so traz o nome. A exigencia de
  // rotulo rico (rotuloServeDeDescritivo) fica para os itens de fora do radar.
  const noRadar = new Set((e[C.itens] || []).filter(r => r[0] !== 'LT' && r[0] !== 'ED').map(r => String(r[5])));
  let planoDoEdital = null, timbresDaqui = null;
  const planoCorrido = String(secoes || '').replace(/\s+/g, ' ');
  // A LINHA DA TABELA "LOTE ITEM" com o item numerado dentro do lote (ver linhasDaTabelaLoteItem, em
  // lotes.mjs): a linha inteira, achada pelas colunas da quantidade e do preco do proprio item, com a
  // continuacao depois da virada da folha — o purificador de Medianeira/PR (pregão 54, lote 41)
  // parava em "indicador de necessidade de troca do filtro.", e o bebedouro, a cafeteira e a lavadora
  // de 18 kg ficavam com o texto do PNCP (11/12/2026). Saem o total do lote, o timbre e o numero da folha.
  if (/\bLOTE\s+ITEM\s+(?:ESPECIFICA|DESCRI|OBJETO)/i.test(planoCorrido)) {
    const linhas = linhasDaTabelaLoteItem(v.itens.map(x => ({ n: +x[0], qtd: +x[2], unit: +x[4] })).sort((a, b) => a.n - b.n), planoCorrido);
    if (linhas) {
      if (timbresDaqui === null) timbresDaqui = timbresDoEdital(String(secoes || ''));
      const totais = {};
      for (const m of planoCorrido.matchAll(/\s\d{1,3} de (\d{1,3})(?=\s)/g)) totais[m[1]] = (totais[m[1]] || 0) + 1;
      const M = Object.keys(totais).find(k => totais[k] >= 3);
      const folha = M ? new RegExp('\\s\\d{1,3} de ' + M + '(?=\\s|$)', 'g') : null;
      // (e o cabecalho curto em maiusculas logo antes do numero da folha, tres vezes ou mais:
      // "MUNICÍPIO DE MEDIANEIRA ESTADO DO PARANÁ 40 de 85", que o timbre nao pegava)
      const cabecas = {};
      if (M) for (const m of planoCorrido.matchAll(new RegExp('((?:[A-ZÀ-Ú]{2,}\\s+){2,8}[A-ZÀ-Ú]{2,})\\s+\\d{1,3} de ' + M + '(?=\\s|$)', 'g'))) cabecas[m[1]] = (cabecas[m[1]] || 0) + 1;
      const cabeca = Object.keys(cabecas).filter(k => cabecas[k] >= 3).sort((a, b) => cabecas[b] - cabecas[a] || b.length - a.length)[0];
      for (const l of linhas) {
        const it = v.itens.find(x => +x[0] === l.n);
        let t = l.texto.replace(/\s*Total\s+(?:do\s+)?Lote\s*0*\d{1,3}\s*:?\s*(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}/gi, ' ');
        t = tiraTimbre(t.replace(/\s+/g, ' ').trim(), timbresDaqui);
        if (folha) t = t.replace(folha, ' ');
        if (cabeca) t = t.split(cabeca).join(' ');
        t = t.replace(/\s+/g, ' ').trim();
        if (it && t.length >= 40) { rastroFinal(e, it, 'antes da linha da tabela lote item'); it[6] = revisaOrtografia(t); linhasLoteItem++; }
      }
    }
  }
  // o item que e o lote inteiro (ver loteInteiroDoItem)
  if (/Valor\s+total\s+(?:estimado\s+)?do\s+lote/i.test(planoCorrido)) {
    for (const it of v.itens) {
      if (timbresDaqui === null) timbresDaqui = timbresDoEdital(String(secoes || ''));
      const t = loteInteiroDoItem(it, planoCorrido, timbresDaqui);
      if (t) { rastroFinal(e, it, 'antes do lote inteiro'); it[6] = revisaOrtografia(t); lotesInteiros++; }
    }
  }
  // O "Descritivo Técnico:" do edital de UM item, sem o "Item 01 –" (ver blocosDoDescritivoTecnico):
  // "Item Quant. Unid. Descritivo 01 01 Unidade Aparelho de ar-condicionado 30.000 BTUs/h Descritivo
  // Técnico: Aparelho de ar-condicionado novo, sem uso anterior... 4. DA EMBALAGEM" (Piracicaba/SP,
  // dispensa 122/2026, 11/12/2026: o ar saía com "Aquisição de aparelho ar-condicionado 30.000 BTUs/h.
  // Unidade Requisitante: Secretaria Municipal de Educação. Valor estimado da contratação"). Vale com
  // um item só, fechando na seção numerada seguinte, quando o texto cita o produto do item.
  if (v.itens.length === 1) {
    const it = v.itens[0];
    const m = /Descritivo\s+T[ée]cnico\s*:\s*(?!Item\s)([^]{60,6000}?)(?=\s\d{1,2}\.\s+(?:DA|DO|DAS|DOS|[A-ZÀ-Ú]{4,})\b)/.exec(planoCorrido);
    const ws = palavrasDoItem(it[1]);
    if (m && ws.some(w => normIgual(m[1].slice(0, 300)).includes(w))) {
      rastroFinal(e, it, 'antes do descritivo tecnico de um item');
      it[6] = revisaOrtografia(m[1].replace(/\s+/g, ' ').trim());
    }
  }
  // A TABELA "ITEM ESPECIFICAÇÃO" DE DUAS COLUNAS, sem quantidade nem preco: "3.1. ... descritas na
  // tabela abaixo: ITEM ESPECIFICAÇÃO 01 Refrigerador Duplex (02 portas), Frost Free, cor branca, 127V...
  // [rodape da assinatura digital] 02 Frigobar com capacidade de 90 – 125 litros... 4. REQUISITOS DA
  // CONTRATAÇÃO" (SEMAE, Piracicaba/SP, dispensa 2027/000001, 28/12/2026; usuario: "descritivo
  // incorreto"). O recorte juntava a linha de preco do item 1 com o texto de tras dela, a clausula
  // "1.1. Aquisição de refrigerador e frigobares, nos termos da tabela abaixo... ITEM ESPECIFICAÇÃO
  // UNID. QTD. ESTIMADA VALOR UNITÁRIO VALOR TOTAL". Vale com uma linha por item do PNCP, em sequencia
  // desde o 01, cada uma citando o produto do item, e a ultima fechando na secao numerada seguinte.
  {
    const cab = /\bITEM\s+ESPECIFICA[ÇC][ÃA]O\s+(?=0*1\s+[A-ZÀ-Ú])/.exec(planoCorrido);
    if (cab && v.itens.length >= 1) {
      const resto = planoCorrido.slice(cab.index + cab[0].length, cab.index + cab[0].length + 3000 * (v.itens.length + 1));
      const linhas = [];
      for (const m of resto.matchAll(/(?:^|\s)0*(\d{1,3})\s+(?=[A-ZÀ-Ú])/g)) {
        if (+m[1] !== linhas.length + 1) continue;
        if (linhas.length && m.index - linhas[linhas.length - 1].index > 3000) break;
        linhas.push(m);
      }
      const itens = [...v.itens].sort((a, b) => a[0] - b[0]);
      if (linhas.length === itens.length && itens.every((it, k) => +it[0] === k + 1)) {
        const textos = linhas.map((m, k) => {
          let t = resto.slice(m.index + m[0].length, linhas[k + 1] ? linhas[k + 1].index : m.index + m[0].length + 3000);
          if (!linhas[k + 1]) { const fim = /\s\d{1,2}\.\s+[A-ZÀ-Ú]{3,}/.exec(t); t = fim ? t.slice(0, fim.index) : ''; }
          // (o rodape da assinatura digital no meio: "Para conferência, acesse o site https://sempapel...
          // Pág. 1 de 8 - Documento assinado digitalmente por ... CPF: ***.989.868-**")
          t = t.replace(/\s*Para confer[êe]ncia,\s+acesse\s+o\s+site[\s\S]*?CPF:\s*\S+/gi, ' ');
          if (timbresDaqui === null) timbresDaqui = timbresDoEdital(String(secoes || ''));
          return tiraTimbre(t.replace(/\s+/g, ' ').trim(), timbresDaqui).replace(/\s+/g, ' ').trim();
        });
        const cita = (it, t) => { const ws = palavrasDoItem(it[1]); return ws.length && ws.some(w => normIgual(t.slice(0, 200)).includes(w)); };
        if (textos.every((t, k) => t.length >= 30 && cita(itens[k], t))) itens.forEach((it, k) => {
          if (it[6] === textos[k]) return;
          rastroFinal(e, it, 'antes da tabela item especificacao');
          it[6] = revisaOrtografia(textos[k]);
          tabelasItemEspecificacao++;
        });
      }
    }
  }
  // As tabelas com o preco no meio da celula (ver linhasComQtdECodigo e linhasPorGrupo)
  for (const linhas of [linhasComQtdECodigo(planoCorrido, v.itens), linhasPorGrupo(planoCorrido, v.itens)]) {
    for (const it of v.itens) {
      // (o transcrito a mao ganha: a geladeira FR1 de Cruz Machado/PR, item 68, 29/12/2026)
      if (!linhas[it[0]] || ((manuais[e[C.path]] || {}).itens || {})[it[0]]) continue;
      if (timbresDaqui === null) timbresDaqui = timbresDoEdital(String(secoes || ''));
      const t = revisaOrtografia(juntaPartidas(tiraTimbre(linhas[it[0]], timbresDaqui), planoCorrido));
      if (it[6] === t) continue;
      rastroFinal(e, it, 'antes da tabela com o preco no meio');
      it[6] = t; it.length = Math.min(it.length, 9);
      precosNoMeio++;
    }
  }
  // A REMISSAO AO TERMO NO LUGAR DA ESPECIFICACAO: "Frigobar A especificação detalhada constará no
  // subitem 3.2 deste Termo." (Ribeirão Preto/SP, pregão 189/2026, 28/12/2026; usuario: "os descritivos
  // estao no edital"). O termo descreve o item numa linha "9 Refrigerador compacto tipo frigobar...
  // Garantia mínima de 12 meses. UN 40", ou junta a cota principal e a reservada, "1 e 2 Refrigerador
  // doméstico vertical, duplex... UN 90" (68 + 22). Vale a linha com o numero do item e a quantidade
  // dele (ou a soma das duas), que nao seja outra remissao e cite o produto do item.
  for (const it of v.itens) {
    if (!it[6] || it[9] || !REMETE_AO_TERMO.test(it[6])) continue;
    const n = +it[0], qtd = x => +((v.itens.find(y => +y[0] === x) || [])[2]) || 0;
    const ws = palavrasDoItem(it[1]);
    // (primeiro o gemeo da cota — mesmo nome e mesmo preco no PNCP, numero vizinho — quando ele ja tem
    // o texto do termo: a linha "3 e 4 Bebedouro industrial de bancada..." atravessa a folha e o item 4
    // ja a tem inteira)
    const gemeo = v.itens.find(y => y !== it && Math.abs(+y[0] - n) === 1 && soLetrasEspaco(y[1]) === soLetrasEspaco(it[1])
      && Math.abs(+y[4] - +it[4]) < 0.005 && y[6] && !y[9] && !REMETE_AO_TERMO.test(y[6]) && y[6].length >= 60);
    if (gemeo) { rastroFinal(e, it, 'antes do gemeo no lugar da remissao'); it[6] = gemeo[6]; remissoesTrocadas++; continue; }
    for (const m of planoCorrido.matchAll(/(?:^|\s)0*(\d{1,3})(?:\s+e\s+0*(\d{1,3}))?\s+(?=[A-ZÀ-Ú])([^]{20,1500}?)\s+(?:UN|UND|UNID|UNIDADE)\.?\s+0*(\d{1,5})(?![\d.,])/g)) {
      const a = +m[1], b = m[2] ? +m[2] : null;
      if (a !== n && b !== n) continue;
      if (+m[4] !== (b ? qtd(a) + qtd(b) : +it[2])) continue;
      const t = m[3].replace(/\s+/g, ' ').trim();
      if (REMETE_AO_TERMO.test(t) || !ws.some(w => normIgual(t.slice(0, 200)).includes(w))) continue;
      rastroFinal(e, it, 'antes da linha no lugar da remissao');
      it[6] = revisaOrtografia(t);
      remissoesTrocadas++;
      break;
    }
  }
  // AS SOBRAS NO FIM (e no meio) que a revisao de 11/12/2026 achou na lista inteira (usuario: "tem
  // MUITOS editais com descritivo errado ... Confira um por um"): o rodape do grupo de avisos
  // ("Whatsapp – Entre no grupo de avisos do Whatsapp pelo link: ijui.net/grupo - PÁG. 27 DE 30.
  // Pregão Eletrônico 175/2026 ... às 09:30", Ijuí/RS), a errata com a assinatura digital ("UN 30 2)
  // Altera-se a data da Sessão Pública... Lei nº 14.063/2020...", Campo Bom/RS), a declaracao do
  // modelo de proposta ("A proponente declara conhecer os termos...", Jari/RS), as clausulas do termo
  // depois da especificacao ("1.2. Não será utilizada neste processo a minuta...", Cascavel/PR), e no
  // fim: "TOTAL" e "TOTAL Lote: 14 - Lote" (Palmital/PR), "Total Geral" (Bela Vista da Caroba/PR),
  // "Marca: Modelo" e "MARCA" do campo da proposta (Guaíba/RS, Nova Pádua/RS), "UND 01 4/14"
  // (Pacaembu/SP), "TABELA II: ESTIMATIVA DE PREÇOS" (Nova Palma/RS), "● Item" (Barra do Choça/BA),
  // "LOTE 02 - SMAS" (Três Passos/RS), "20 01 KIT" (Agudo/RS), "ETP" (Campo Bom/RS) e o numero do item
  // seguinte depois do ponto ("... 12 meses. 02", Três de Maio/RS).
  {
    const DEPOIS_DO_PONTO = '(?<=[.;)])';
    const cru = (v.secoes || []).map(x => x.texto).join('  ');
    const temCifra = decifraNumeros(cru) !== cru;
    const SOBRAS_NO_FIM = [
      new RegExp(DEPOIS_DO_PONTO + '\\s+TOTAL(?:\\s+Lote:?\\s*\\d{1,3}\\s*-\\s*Lote(?:\\s*\\d{1,3})?)?\\s*$'),
      /\s+Total\s+Geral\s*$/,
      new RegExp(DEPOIS_DO_PONTO + '\\s+Valor\\s+estimado\\s+da\\s+contrata[çc][ãa]o\\s*$', 'i'),
      new RegExp(DEPOIS_DO_PONTO + '\\s+Marca\\s*:?\\s*(?:Modelo\\s*:?)?\\s*_*\\s*$', 'i'),
      /\s+UND\.?\s+\d{1,4}\s+\d{1,3}\/\d{1,3}\s*$/,
      /\s+TABELA\s+[IVX\d]{1,4}\s*:[^.;]{0,60}$/,
      /\s+●\s*Item\s*$/,
      new RegExp(DEPOIS_DO_PONTO + '\\s+LOTE\\s+\\d{1,3}\\s*(?:[-–]\\s*)?[A-ZÀ-Ú]{2,12}\\s*$'),
      new RegExp(DEPOIS_DO_PONTO + '\\s+\\d{1,3}\\s+\\d{1,3}\\s+(?:KIT|UN|UND|UNID)\\.?\\s*$'),
      new RegExp(DEPOIS_DO_PONTO + '\\s+ETP\\s*$'),
      // (revisão de 29/12/2026)
      /\s+(?:(?:COMPRAS\s+)?(?:PREFEITURA|SETOR|SECRETARIA|DEPARTAMENTO)\s[A-ZÀ-Ú\s]{5,200})?Item\s+Descri[çc][ãa]o\s*(?:\/\s*Especifica[çc][ãa]o)?\s+Und\.?\s+Qtd\.?\s+Valor\s+Unit[\s\S]{0,40}$/,
      /\s+(?:UN|UND|UNID)\.?\s+\d{1,4}\s+[A-Z]{2}\s+de\s+[A-Z]{2}\s*$/,
      /\s*[–-]\s*CATMAT\/CATSERV:?\s*$/,
      /(?<=\.)\s+CATMAT\s+BR\s*$/,
      /\s+\d{1,3}\s+O\s+c[óo]digo\s+se\s+refere\s+ao\s+produto:?\s*$/,
      /\s+\d{1,3}\.\s+\p{Lu}[^.;]{4,80}\s+com\s+as\s+seguintes\s+especifica[çc][õo]es\s+m[íi]nimas:?\s*$/u,
      // (Castilho/SP, a coluna da unidade; Santo Antônio do Planalto/RS, a lei do rodape)
      new RegExp(DEPOIS_DO_PONTO + '\\s+Unit\\.?\\s*$'),
      new RegExp(DEPOIS_DO_PONTO + '\\s+\\d{1,2}\\.\\d{3}\\/\\d{4}\\.?\\s*$'),
      new RegExp(DEPOIS_DO_PONTO + '\\s+0?\\d{1,2}\\s*$'),
      new RegExp(DEPOIS_DO_PONTO + '\\s+(?:UN|UND|UNID|UNIDADE)\\.?\\s+\\d{1,4}\\s*$'),
    ];
    const SOBRAS_NO_MEIO = [
      [/\s*(?:\d\)\s+)?Altera-se\s+a\s+data\s+d[ae]\s+Sess[ãa]o[\s\S]*$/i, ''],
      [/\s*Whatsapp\s*[–-]\s*Entre\s+no\s+grupo\s+de\s+avisos[\s\S]*?(?:^|\s)[àa]s\s+\d{1,2}[:h]\d{2}(?!\d)/gi, ' '],
      [new RegExp(DEPOIS_DO_PONTO + '\\s+A\\s+proponente\\s+declara[\\s\\S]*$', 'i'), ''],
      // (revisão de 29/12/2026: o fim do modelo de proposta, o relatorio por municipio, o termo que
      // comeca depois da ultima linha do Anexo I e a lista do estudo tecnico, "... 12 UNID. 65. Travessa")
      [new RegExp(DEPOIS_DO_PONTO + '\\s+(?:TOTAL\\s+GERAL\\s[\\s\\S]{0,60}?)?\\d{1,2}\\.\\s+O\\s+prazo\\s+de\\s+validade\\s+da\\s+(?:presente\\s+)?proposta[\\s\\S]*$', 'i'), ''],
      [new RegExp(DEPOIS_DO_PONTO + '\\s+(?:(?:Unidade|UN)\\s[\\d.,/:\\s]{5,60})?Descri[çc][ãa]o:[\\s\\S]{0,160}?Relat[óo]rio\\s+Itens\\s+Programados[\\s\\S]*$'), ''],
      [new RegExp(DEPOIS_DO_PONTO + '\\s+Preg[ãa]o\\s+Lei\\s+14\\.133[\\s\\S]*?TERMO\\s+DE\\s+REFER[ÊE]NCIA[\\s\\S]*$'), ''],
      [new RegExp(DEPOIS_DO_PONTO + '\\s+\\d{1,5}\\s+UNID\\.\\s+\\d{1,3}\\.\\s+\\p{Lu}[\\s\\S]*$', 'u'), ''],
      // (Ibicaré/SC, 29/12/2026: a legenda da tabela; Indiaporã/SP: "und 01 2.2 – O contrato terá vigência...";
      // Passo Fundo/RS: o cabecalho da folha com o numero grudado, "Eletrônico2026/133"; Cascavel/PR: o codigo
      // da coluna CATMAT, "capacidade 01031• de produção")
      [/\s*\(\*\)\s+Materiais;\s+servi[çc]os[\s\S]*$/i, ''],
      [new RegExp(DEPOIS_DO_PONTO + '\\s+(?:[Uu][Nn]|[Uu][Nn][Dd]|[Uu][Nn][Ii][Dd])\\.?\\s+\\d{1,4}\\s+\\d{1,2}\\.\\d{1,2}\\.?\\s*[–-]\\s+\\p{Lu}[\\s\\S]*$', 'u'), ''],
      [/\s*Preg[ãa]o\s+Lei\s+14\.133\/21\s+Eletr[ôo]nico\s*\d{4}\/\d{1,4}\s+Munic[íi]pio\s+de(?:\s+(?:d[aeo]s?|\p{Lu}\p{Ll}+)(?!\p{L})){1,5}(?:\s+P[áa]gina\s+\d+\s+de\s+\d+)?/gu, ' '],
      [/\s\d{4,6}•(?=\s+\p{Ll})/gu, ' '],
      [/^INDUSTRIAL\s+(?=\p{Lu}+\s+INDUSTRIAL\s)/u, ''],
      [new RegExp(DEPOIS_DO_PONTO + '\\s+\\d{1,2}\\.\\d{1,2}\\.?\\s+(?:Não será utilizada|Os bens objeto|O objeto desta contrata|A forma de contrata|O prazo de vig[êe]ncia|O contrato oferece)[\\s\\S]*$'), ''],
    ];
    // O ENXERTO COM PROVA (29/12/2026, Ibicaré/SC, edital RPPE88/2026; usuario: "descritivos incorretos"): a
    // quantidade e a unidade do proprio item caiam no meio da frase na virada da folha ("com capacidade de 20
    // Unid refrigeração de 9.000 BTU/h", "funções; Unid 10 • Cor:", "lavável; 5 Unid Material Permanente •
    // Controle remoto"). So saem quando o edital traz, em outra tabela, as tres palavras de antes coladas nas
    // tres de depois: "As 50 unidades corresponderão" (Ribeirão Preto/SP) nao tem essa prova e fica.
    const palavrasDe = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).map(w => w.replace(/[^a-z0-9]/g, '')).filter(Boolean);
    const planoPalavras = ' ' + palavrasDe(planoCorrido).join(' ') + ' ';
    const paraRegex = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const UNID = '(?:UNIDADES?|UNID|UND|UN|PÇ|PC)\\.?';
    const colunaNoMeio = (t, qtd) => t.replace(new RegExp('(?<=\\s)(?:0*' + qtd + '(?:,0+)?\\s+' + UNID + '|' + UNID + '\\s+0*' + qtd + ')(?:\\s+Material\\s+(?:Permanente|(?:de\\s+)?Consumo))?\\s+', 'giu'), (m, i) => {
      const a = palavrasDe(t.slice(Math.max(0, i - 120), i)).slice(-3), c = palavrasDe(t.slice(i + m.length, i + m.length + 120)).slice(0, 3);
      return a.length === 3 && c.length === 3 && planoPalavras.includes(' ' + a.join(' ') + ' ' + c.join(' ') + ' ') ? '' : m;
    });
    for (const it of v.itens) {
      if (!it[6] || it[9]) continue;
      let t = String(it[6]);
      // (o quadro do plano anual no lugar da especificacao: "Equipamento de Ar-Condicionado V – Identificador da
      // futura contratação 80307-3957/2026...", Franca/SP, dispensa 4/2026; a linha da tabela fecha com o
      // codigo, a unidade, a quantidade e o preco do item)
      if (/Identificador\s+da\s+futura\s+contrata/i.test(t)) {
        const preco = Number(it[4]).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const m = new RegExp('(?:^|\\s)0*' + it[0] + '\\s+(\\p{L}(?:(?!R\\$|\\s0*' + it[0] + '\\s+\\p{L})[^]){40,3000}?)\\s+\\d{6}\\s+' + UNID.replace('\\.?', '') + '\\.?\\s+0*' + Math.round(+it[2]) + '\\s+R\\$\\s*' + paraRegex(preco), 'iu').exec(planoCorrido);
        if (m) t = revisaOrtografia(juntaPartidas(tiraTimbre(m[1], timbresDaqui), planoCorrido));
      }
      const qtdDoItem = Math.round(+it[2]);
      if (qtdDoItem > 0) {
        t = colunaNoMeio(t, qtdDoItem);
        // (a mesma coluna no fim, quando no edital vem o preco ou o item seguinte: "Voltagem 127V 10 UNID. R$ 479,22", Imbaú/PR)
        const fim = new RegExp('\\s+0*' + qtdDoItem + '\\s+(?:UNID|UND|UN)\\.?\\s*$').exec(t);
        if (fim && new RegExp(paraRegex(t.slice(Math.max(0, fim.index - 25)).trim()).replace(/\s+/g, '\\s+') + '\\s+(?:R\\$|\\d{1,3}\\.\\s+\\p{Lu})', 'u').test(planoCorrido)) t = t.slice(0, fim.index);
        // (a folha seguinte emendada depois do fim da celula: "...SECRETARIA REQUISITANTE. 17 UNIDADE 29 vigência.
        // Enquanto houver disponibilidade...", Capitão Leônidas Marques/PR: a celula acabou em ponto e o resto comeca em minuscula)
        for (const m of t.matchAll(/(\S+\s+\S+\.)\s+(\p{Ll}\S*\s+\S+\s+\S+)/gu)) {
          if (!new RegExp(paraRegex(m[1]).replace(/\s+/g, '\\s+') + '\\s+0*' + qtdDoItem + '\\s+' + UNID + '\\s+(?:\\d{1,3}\\s+)?' + paraRegex(m[2]).replace(/\s+/g, '\\s+'), 'iu').test(planoCorrido)) continue;
          t = t.slice(0, m.index + m[1].length); break;
        }
      }
      // (o numero da tensao que ficava com as colunas: "tensão (V) 127. UN 16 R$ 3.960,00", Astorga/PR)
      if (/\(V\)\s*$/.test(t)) { const m = new RegExp(paraRegex(t.trim().slice(-30)).replace(/\s+/g, '\\s+') + '\\s+(\\d{2,3}(?:\\/\\d{2,3})?\\.?)\\s+(?:UN|UND|UNID)', 'iu').exec(planoCorrido); if (m) t = t.trim() + ' ' + m[1]; }
      for (const [re, por] of SOBRAS_NO_MEIO) t = t.replace(re, por);
      // (e as colunas da linha no meio da frase, na virada da folha: "tampa em PP, com UN 100 pés" —
      // a quantidade do item ou a soma com o gemeo da cota, 75 + 25, Ribeirão Preto/SP, 28/12/2026)
      {
        const qs = new Set([Math.round(+it[2])]);
        for (const y of v.itens) if (y !== it && Math.abs(+y[0] - +it[0]) === 1 && soLetrasEspaco(y[1]) === soLetrasEspaco(it[1]) && Math.abs(+y[4] - +it[4]) < 0.005) qs.add(Math.round(+it[2] + +y[2]));
        t = t.replace(/\s(?:UN|UND|UNID|UNIDADE)\.?\s+0*(\d{1,5})\s+(?=[a-zà-ú])/g, (m, q) => qs.has(+q) ? ' ' : m);
      }
      for (let volta = 0; volta < 3; volta++) {
        const antes = t;
        for (const re of SOBRAS_NO_FIM) t = t.replace(re, '');
        if (t === antes) break;
      }
      // (o numero do item seguinte numa folha cifrada sem preco que entregue o deslocamento: "...demais
      // estabelecimentos coletivos. OS", o 04 de Vale Verde/RS)
      if (temCifra) t = t.replace(/(?<=[.;)])\s+[A-Z]{2}\s*$/, '');
      // A MEDIDA QUE PERDEU O NUMERO para as colunas de preco da virada de folha: "51 dB(A) na unidade
      // interna e UN 20 R$ 2.753,00 R$ 55.060,00 62 dB(A) na unidade externa" saia "interna e dB(A) na
      // unidade externa" (Vale Verde/RS, item 27, 29/12/2026). O numero so volta quando o edital traz a
      // mesma frase com ele, e nunca sem ele.
      t = t.replace(/(?<=\p{L}\s)(dB|BTUs?|litros|cm|mm|kg|Hz|rpm)(?![\p{L}\d])/gu, (m, un, i) => {
        const antes = t.slice(0, i).trim().split(/\s+/).slice(-4).join(' ');
        if (antes.length < 12 || planoCorrido.includes(antes + ' ' + un)) return m;
        const n = new RegExp(antes.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' (\\d{1,5}(?:[.,]\\d{1,3})?) ' + un + '(?![\\p{L}\\d])', 'u').exec(planoCorrido);
        return n ? n[1] + ' ' + m : m;
      });
      t = daLeituraInteira(t, it, planoCorrido);
      t = t.replace(/\s+/g, ' ').trim();
      if (t !== it[6] && (t.length >= 20 || (t.length >= 12 && it[6].length - t.length <= 25))) { rastroFinal(e, it, 'antes das sobras da revisao'); it[6] = t; sobrasDaRevisao++; }
    }
  }
  // A COTA RESERVADA CADASTRADA COMO OUTRO ITEM (09/12/2026): o IFSP (Sao Paulo/SP,
  // pregao 165) cadastra a cota de cada item como item a parte, "vinculado ao
  // respectivo item principal (itens 213 a 221)", com o mesmo nome e o mesmo preco no
  // PNCP, e o termo so especifica o principal. A cota saia com o texto do catalogo
  // (o do relatorio de cotacoes, ou o do PNCP com o aviso). Com o mesmo nome, o mesmo
  // preco, quantidade menor e o edital falando em cota reservada, a cota leva a
  // especificacao do principal — quando a dela esta vazia ou e so o catalogo.
  if (/cota\s+reservada/i.test(planoCorrido)) {
    const ehCatalogo = it => {
      const d = soLetrasEspaco(it[6]).split(' ').filter(w => w.length >= 3);
      if (!d.length) return true;
      const r = new Set(soLetrasEspaco(it[1]).split(' '));
      return d.filter(w => r.has(w)).length >= d.length * 0.8;
    };
    const grupos = new Map();
    for (const it of v.itens) {
      const nome = soLetrasEspaco(it[1]);
      if (nome.length < 15 || !(+it[4] > 0)) continue;
      const k = nome + '|' + (+it[4]).toFixed(2);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(it);
    }
    for (const lista of grupos.values()) {
      if (lista.length !== 2) continue;
      const [p, c] = [...lista].sort((a, b) => a[0] - b[0]);
      if (!(+c[2] < +p[2]) || !p[6] || ehCatalogo(p) || (c[6] && !ehCatalogo(c))) continue;
      rastroFinal(e, c, 'antes da cota pelo principal');
      c[6] = p[6]; cotasDoPrincipal++;
    }
  }
  for (const it of v.itens) {
    if (it[6] || (!rotuloServeDeDescritivo(it[1]) && !noRadar.has(String(it[0])))) continue;
    // o texto do edital antes do nome do PNCP (ver linhaCurtaDoEdital e descricaoPartida)
    if (noRadar.has(String(it[0]))) {
      const t = descricaoPartida(it, planoCorrido) || linhaCurtaDoEdital(it, planoCorrido);
      if (t) {
        // (o resto da celula pode atravessar mais uma folha, com o timbre no meio)
        if (timbresDaqui === null) timbresDaqui = timbresDoEdital(String(secoes || ''));
        it[6] = revisaOrtografia(tiraTimbre(t, timbresDaqui).replace(/\s+/g, ' ').trim()); linhasCurtas++; continue;
      }
    }
    // O PNCP as vezes escreve o nome duas vezes: "VENTILADOR DE PAREDE DE 60
    // CM, TENSAO BIVOLT, COR PRETA. - VENTILADOR DE PAREDE DE 60 CM, TENSAO
    // BIVOLT, COR PRETA." (Iguaracu/PR). Fica so uma.
    // E a clausula do aviso que o orgao colou na descricao do catalogo:
    // "...inverter Havendo divergência entre o código CATMAT, conforme tabela
    // ..., prevalecerá, sempre, a descrição do item constante do Aviso" (Caxias
    // do Sul/RS, aviso 51, 05/10/2026)
    it[6] = semRepeticao(limpaTextoPncp(it[1]).replace(/\s*Havendo\s+diverg[êe]ncia\s+entre\s+o\s+c[óo]digo\s+CATMAT\b.*$/i, '')
      // a quantidade com dez casas no meio: "...bombona de água de 20 litros,
      // (1,0000000000) - Bedouro elétrico de mesa..." (Santo Cristo/RS, item 2)
      .replace(/\s*\(\d+,\d{4,}\)/g, '')
      .replace(/^(.{20,}?)\s*[-–—.]?\s*\1\.?$/i, '$1'))
      // e a virgula em que o PNCP cortou o texto: "...TIPO DE ÁGUA NATURAL,
      // FRIA E GELADA," (Santo Cristo/RS, item 1)
      .replace(/\s*[,;:]\s*$/, '');
    // O nome que o orgao cadastrou no PNCP e que esta escrito, inteiro, no arquivo
    // do edital nao e "texto do PNCP": e o texto do edital, e o aviso de conferir no
    // termo de referencia sobra (28/10/2026, 8 dos 72 itens com o aviso: Osorio/RS,
    // Palmeiras de Goias/GO, Tres de Maio/RS, Aracatuba/SP...).
    const r = soLetrasEspaco(it[6]);
    if (r.length >= 25) {
      if (planoDoEdital === null) planoDoEdital = soLetrasEspaco(secoes);
      if (planoDoEdital.includes(r)) { rotulosNoEdital++; continue; }
    }
    it[9] = 1;
    doCatalogo++;
  }
  // E o aviso pedido num item que tem o texto do edital, mas em que o edital se
  // contradiz ("avisos" no descritivos-manuais.json): o card mostra o mesmo aviso do
  // texto do PNCP. Uberlandia/MG (dispensa 202, item 1) e "SPLIT PISO-TETO" na tabela e
  // "SPLIT HI-WALL" na especificacao (usuario, 29/10/2026: "deixe o mesmo aviso de
  // quando o descritivo e do pncp").
  for (const n of Object.keys((manuais[e[C.path]] || {}).avisos || {})) {
    const it = v.itens.find(x => x[0] == n);
    if (it && it[6] && !it[9]) { it[9] = 1; avisosPedidos++; }
  }

  // A NOMENCLATURA DE LOTE DO EQUIPLANO/BLL (usuario, 20/10/2026: "este edital
  // esta por lote, e voce colocou os itens sem ordem e fora do lote"):
  // Bandeirantes/PR (edital 39) julga por item, mas a plataforma chama cada
  // linha de lote — "ITENS - JULGAMENTO POR ITEM Lotes de 3 a 84 e itens de 15
  // a 96 Nomenclatura lote e usada pelo sistema Equiplano e plataforma BLL", e a
  // tabela "LOTE IT. MED." traz "20. 32. UNID AR-CONDICIONADO...". O item do
  // PNCP e o IT; o card mostra "Lote 20 · item 32", que e como se disputa.
  {
    const plano = secoes.replace(/\s+/g, ' ');
    if (/Nomenclatura\s+(?:de\s+)?lote|Equiplano/i.test(plano)) {
      for (const m of plano.matchAll(/Lotes?\s+de\s+(\d{1,3})\s+a\s+(\d{1,3})\s+e\s+itens\s+de\s+(\d{1,3})\s+a\s+(\d{1,3})/gi)) {
        const [a, b, c, d] = m.slice(1).map(Number);
        if (b - a !== d - c || c < a) continue;
        for (const it of v.itens) { const n = +it[0]; if (n >= c && n <= d && !it[7]) { it[7] = n - (c - a); it[8] = 1; } }
      }
    }
  }

  // O NUMERO DA LINHA na tabela do edital, quando nao e o do PNCP (usuario,
  // 14/10/2026: "voce marcou como item 8, mas e o item 9"). Paranagua/PR
  // (edital 14) numera o bebedouro de 9 na tabela do termo de referencia e de 8
  // na relacao de itens do edital, que e a do sistema da disputa e do PNCP. O
  // resumo e o card mostram os dois (indice 10). So com o codigo do catalogo na
  // linha ("9 64931 UND. 10 BEBEDOURO"): "com 1 Unidade 1" e texto (Vicosa/MG).
  {
    const plano = secoes.replace(/\s+/g, ' ');
    const UN = '(?:UND|UN|UNID|UNIDADES?|P[ÇC]|PE[ÇC]AS?|CX|KIT|CJ|CONJ|CONJUNTO)\\.?';
    for (const it of v.itens) {
      if (it.length > 10) it.length = 10;
      if (!it[6] || it[9] || it[7]) continue;
      const k = plano.indexOf(String(it[6]).replace(/\s+/g, ' ').slice(0, 40));
      if (k < 0) continue;
      const q = Math.round(+it[2] || 0);
      const m = new RegExp('(?:^|\\s)0*(\\d{1,3})\\s+\\d{4,7}\\s+(?:' + UN + '\\s+0*' + q + '(?:,0+)?|0*' + q + '(?:,0+)?\\s+' + UN + ')\\s*$', 'i')
        .exec(plano.slice(Math.max(0, k - 70), k));
      if (m && +m[1] !== +it[0]) it[10] = +m[1];
    }
  }
  // e o edital inteiro numerado diferente do PNCP, pela ordem dos numeros colados nos nomes (Bage/RS,
  // edital 117; usuario, 29/12/2026: "a ordem dos itens esta errada"): ver numero-no-edital.mjs
  if (!v.itens.some(it => it[7])) {
    const nums = numerosNoEdital(v.itens.filter(it => it[6] && !it[9]).map(it => ({ n: +it[0], qtd: +it[2], texto: it[6] })), secoes);
    for (const it of v.itens) if (nums.has(+it[0]) && !it[10]) { while (it.length < 10) it.push(null); it[10] = nums.get(+it[0]); }
  }
  // e o numero no edital anotado a mao ("noEdital" no descritivos-manuais.json), quando o termo
  // numera diferente do PNCP sem o codigo do catalogo na linha: Urânia/SP (edital 34) poe o
  // computador em 05 e o PNCP por ultimo, entao o 6 do PNCP e o ITEM 07 do termo (usuario,
  // 23/11/2026: "este edital ficou sem descritivo e na ordem errada")
  for (const [n, m] of Object.entries((manuais[e[C.path]] || {}).itens || {})) {
    const it = v.itens.find(x => x[0] == n);
    if (it && m.noEdital && +m.noEdital !== +it[0] && +it[2] === m.qtd && Math.abs(+it[4] - m.valor) <= 0.005) it[10] = +m.noEdital;
  }
}

// O TERMO DE REFERENCIA PRIMEIRO (usuario, 27/10/2026: "sempre que for do gov ou
// de qualquer outro portal, voce junte os arquivos que estiverem disponibilizados,
// e sempre pegue o descritivo do arquivo de termo de referencia, nunca pegue no
// site, e sim nos arquivos"). O descritivos.mjs marca com "tr" as secoes que
// vieram do arquivo do termo de referencia. O recorte passa primeiro so nelas; o
// item que nao sair dali passa pelo edital inteiro (os outros arquivos); o que
// nao sair de nenhum fica com o texto do PNCP, que o site mostra com o aviso
// "Texto do PNCP, conferir no arquivo do Termo de Referência" (etapasFinais).
// Ligado com TR_PRIMEIRO=1 enquanto e medido contra o recorte de antes (28/10/2026).
// O recorte roda no texto de todos os arquivos (como antes) e so nas secoes do
// termo de referencia, e fica o do termo, menos quando (medido na lista de
// 28/10/2026, 52 itens do radar mudando):
// - o do termo e o COMECO do outro: o termo acabou na virada da folha e o texto
//   seguiu em outro arquivo ("...Funções integradas de", Campo Grande/MS, edital
//   40, item 4; "...(ou conforme", Araraquara/SP, edital 7, item 8);
// - o do termo so acrescenta uns caracteres ao outro ("...12 meses 325312",
//   Brasilia/DF, edital 68, item 50) ou difere so nos numeros (o numero da folha
//   no meio, "removíveis e 11 reguláveis", Sao Paulo/SP, edital 63, item 1);
// - o do termo abre com o numero de OUTRO item ("3 BEBEDOURO INDUSTRIAL..." no
//   item 2 de Uberaba/MG, edital 251) ou e a exigencia de habilitacao ("COIFA -
//   Apresentar, a documentação de responsabilidade técnica... ART", Balsa
//   Nova/PR, dispensa 22, item 5) ou a pagina do PNCP impressa (ver PAGINA_DO_PNCP).
// O que se ganha: a especificacao do termo no lugar do texto do catalogo do PNCP
// repetido na tabela do edital (Florianopolis/SC, edital 37, itens 3 a 9), do
// "CONFORME TERMO DE REFERÊNCIA - CATMAT" (Santa Maria/RS, edital 140) e da
// justificativa da potencia da lavadora (Montenegro/RS, edital 50).
// TR_PRIMEIRO=0 desliga.
const TR_PRIMEIRO = process.env.TR_PRIMEIRO !== '0';
const soLetras = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const soLetrasEspaco = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const HABILITACAO_NO_TERMO = /^.{0,120}?\b(?:Apresentar,?\s+(?:a\s+)?documenta[çc][ãa]o|Comprovar\s+(?:a\s+)?capacidade\s+t[ée]cnica|Atestado\s+de\s+capacidade|Anota[çc][ãa]o\s+de\s+Responsabilidade\s+T[ée]cnica)/i;
function ficaODoTermo(it, doTermo) {
  const a = String(it[6] || ''), b = String(doTermo[6] || '');
  if (!b) return false;
  if (!a) return true;
  const na = soLetras(a), nb = soLetras(b);
  if (na.startsWith(nb.slice(0, Math.max(0, nb.length - 10)))) return false;
  if (nb.startsWith(na.slice(0, Math.max(0, na.length - 10)))) return nb.length - na.length >= 40;
  if (na.replace(/\d+/g, '') === nb.replace(/\d+/g, '')) return false;
  const n = /^(\d{1,3})\s+\p{Lu}/u.exec(b);
  if (n && +n[1] !== +it[0]) return false;
  // (nem a pagina do PNCP impressa e juntada como termo, Balsa Nova/PR, 29/10/2026)
  return !HABILITACAO_NO_TERMO.test(b) && !PAGINA_DO_PNCP.test(b);
}
// A RETIFICACAO CURTA, QUE SO TRAZ O QUADRO DE ITENS NOVO. Santiago/RS (pregao 161, 29/12/2026) publicou em
// 16/12 uma folha que "altera o quadro constante no item 2.1": a condensadora de "descarga horizontal"
// passou a "horizontal ou vertical" (e os itens 1 e 2, que o radar tinha tirado, voltam a servir) e a
// certificacao aceita a etiqueta ENCE. O edital original continuava valendo aqui, porque a folha nao cobre
// o edital inteiro. Ela vem na secao "rt" (descritivos.mjs) e o texto do item passa a ser o dela quando os
// dois falam do mesmo produto. Do "onde se lê ... leia-se" so vale a segunda parte.
let retificados = 0;
const textoDaRetificacao = v => arrumaTexto((v.secoes || []).filter(s => s.rt).map(s => s.texto).join('  ')
  .replace(/onde\s+(?:se\s+)?l[êe](?:-se)?(?!\p{L})[^]*?(?=(?<!\p{L})(?:l[êe]|leia)-se(?!\p{L}))/giu, ' '));
function aplicaRetificacao(e, v) {
  const texto = textoDaRetificacao(v);
  if (!texto || texto.length < 200) return;
  const novo = { ...v, secoes: [{ rotulo: 'RETIFICAÇÃO', texto }], itens: JSON.parse(JSON.stringify(v.itens)).map(it => { it[6] = null; return it; }) };
  recortaEdital(e, novo, texto);
  const palavras = x => new Set(semAcentoMin(x).match(/[a-z]{4,}|\d{2,}/g) || []);
  v.itens.forEach((it, i) => {
    const de = novo.itens[i];
    if (!de || !de[6] || de[9] || de[6] === it[6] || de[6].length < 40) return;
    const a = palavras(it[6] || it[1]), b = palavras(de[6]);
    const comuns = [...a].filter(w => b.has(w)).length;
    if (a.size < 4 || comuns < a.size * 0.7 || comuns < b.size * 0.6) return;
    // (e o ponto colado na frase seguinte: "CLASSE A DO PBE/INMETRO.NO MÍNIMO 01 ANO DE GARANTIA")
    it[6] = de[6].replace(/(?<=\p{Lu}{4})\.(?=\p{Lu}{2,}\s)/gu, '. ').replace(/(?<=[\p{L}\d)])\s*$/u, /\.\s*$/.test(it[6] || '') ? '.' : ''); retificados++;
  });
}
let doTermo = 0, doResto = 0;
// SO_EDITAL="caminho[,caminho...]" refaz o recorte so desses editais (para depurar;
// os outros ficam como estao no arquivo)
const SO_EDITAL = process.env.SO_EDITAL ? new Set(process.env.SO_EDITAL.split(',')) : null;
for (const e of dados.editais) {
  if (SO_EDITAL && !SO_EDITAL.has(e[C.path])) continue;
  const v = base.editais[e[C.path]];
  if (!v || !v.itens) continue;
  // (a secao da retificacao, "rt", fica de fora do texto corrido e e lida depois: ver aplicaRetificacao)
  const todas = arrumaTexto((v.secoes || []).filter(s => !s.rt).map(s => s.texto).join('  '));
  const soTR = arrumaTexto((v.secoes || []).filter(s => s.tr).map(s => s.texto).join('  '));
  if (TR_PRIMEIRO && soTR && soTR.length < todas.length) {
    const termo = { ...v, itens: JSON.parse(JSON.stringify(v.itens)) };
    recortaEdital(e, v, todas);
    recortaEdital(e, termo, soTR);
    v.itens.forEach((it, i) => {
      const de = termo.itens[i];
      if (de && de[6] && de[6] === it[6]) { doTermo++; return; }
      if (!de || !ficaODoTermo(it, de)) { if (it[6]) doResto++; return; }
      it[6] = de[6]; doTermo++;
      if (!it[7] && de[7]) { it[7] = de[7]; it[8] = de[8]; }
    });
  } else recortaEdital(e, v, todas);
  aplicaRetificacao(e, v);
  if (todas) etapasFinais(e, v, todas + '  ' + textoDaRetificacao(v));
}

fs.writeFileSync(arquivo, JSON.stringify(base), 'utf8');
console.log(`${comTexto} edital(is) com texto de secao · ${semTexto} sem`);
console.log(`${itensRicos} de ${itensTotal} itens ganharam descritivo completo`);
console.log(`${doCatalogo} itens sem especificacao no edital ficaram com o rotulo do catalogo`);
console.log(`${rotulosNoEdital} item(ns) com o nome do PNCP escrito inteiro no edital (sem o aviso)`);
console.log(`${linhasCurtas} item(ns) com a linha curta do edital, ou a partida na virada da folha, no lugar do texto do PNCP`);
console.log(`${cotasDoPrincipal} item(ns) de cota reservada com a especificacao do item principal`);
console.log(`${lotesInteiros} item(ns) do PNCP que sao o lote inteiro, com a tabela do lote como descritivo`);
console.log(`${linhasLoteItem} item(ns) com a linha da tabela "LOTE ITEM" numerada dentro do lote`);
console.log(`${sobrasDaRevisao} descritivo(s) sem as sobras do fim achadas na revisao de 11/12`);
console.log(`${tabelasItemEspecificacao} item(ns) pela tabela "ITEM ESPECIFICAÇÃO" de duas colunas`);
console.log(`${precosNoMeio} item(ns) pelas tabelas com o preco no meio da celula (codigo na frente, numeracao por grupo)`);
console.log(`${remissoesTrocadas} item(ns) com a linha do termo no lugar da remissao ("A especificação detalhada constará...")`);
console.log(`${avisosPedidos} item(ns) com o aviso de conferir no termo de referencia a pedido (descritivos-manuais.json, "avisos")`);
console.log(`${retificados} item(ns) com o texto da retificacao do edital`);
console.log(`termo de referencia primeiro: ${doTermo} item(ns) com o texto do termo, ${doResto} com o de todos os arquivos`);
console.log(cabecasRecuperadas + " descritivo(s) tiveram o nome do produto recuperado na frente");
console.log(linhasTrocadas + " descritivo(s) trocados pelo texto da propria linha, que vinha logo depois");
console.log(habilitacaoTirada + " descritivo(s) que eram texto de habilitacao sairam · " + sobrasTiradas + " sobra(s) do item anterior trocadas pelo rotulo");
console.log(`${linhasPeloPreco} item(ns) do radar achados pela linha entre o numero e o preco · ${linhasCompletadas} descritivo(s) cortados completados por ela · ${restosPelaCopia} completados pela outra copia do edital`);
console.log(`${seguintesCortados} descritivo(s) que levavam o item seguinte inteiro cortados no numero dele`);
console.log(`${continuacoesDaFolha} descritivo(s) completados com a continuacao depois da virada de folha`);
console.log(`${descricaoDepoisDoPreco} descritivo(s) da tabela com a descricao depois do preco`);
console.log(`${itensDentroDeOutro} descritivo(s) com o texto de outro item (cortado ou tirado)`);
console.log(`${linhasDePreco} descritivo(s) que eram so a linha da tabela de precos (fica o texto do PNCP)`);
console.log(`${linhasDoLote} descritivo(s) sem o codigo e o preco maximo da linha do lote`);
console.log(`${sobrasDeFolha} descritivo(s) sem sobra de folha, de mapa de precos ou de link de loja`);
console.log(`docs/descritivos.json: ${(fs.statSync(arquivo).size / 1024).toFixed(0)} KB`);
