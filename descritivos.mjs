// Extrai de cada edital o texto das secoes que descrevem os produtos — Termo de
// Referencia, Descricao dos Itens, Descricao Detalhada, Especificacao dos Bens —
// e guarda em docs/descritivos.json.
//
// Por que isto existe: o resumo baixado PELA PAGINA saia com uma pagina so. A
// pagina nao consegue buscar o arquivo do edital no PNCP — o endpoint devolve o
// cabecalho de CORS errado ("access-control-allow-origin: *, *") e o navegador
// recusa; dentro do artefato do claude.ai nem isso, o sandbox bloqueia qualquer
// busca externa. Entao o texto e extraido AQUI, onde nao ha navegador no
// caminho, e viaja junto com os dados. O PDF baixado passa a trazer o
// descritivo completo sem depender de rede nenhuma.
//
// O lote de PDFs (resumos.mjs) continua anexando as PAGINAS originais, que sao
// melhores: tem tabela, carimbo e diagramacao. Este arquivo e o que da para
// entregar dentro do navegador.
//
// Uso:
//   node descritivos.mjs               -> todos os editais do dados.json
//   node descritivos.mjs --limite 5    -> so os cinco primeiros, para testar
//   node descritivos.mjs --uf PR       -> so um estado
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { textoDasPaginas, escolhePaginas, textoUtil, coberturaItens, CABECALHOS } from './paginas-uteis.mjs';
import { arquivosPublicados, fontesDe, buscaTodosItens, classe } from './resumo-pdf.mjs';
import { textoDocx, textoDoc, abreZip } from './arquivo-oficial.mjs';
import { ehPlataformaComAnexos, anexosDaPlataforma } from './anexos-plataforma.mjs';
import { createRequire } from 'node:module';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const LE = createRequire(import.meta.url)(path.join(DIR, 'docs', 'pdf-le.js'));

const arg = (nome, padrao) => {
  const i = process.argv.indexOf(nome);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : padrao;
};
const UF = (arg('--uf', '') || '').toUpperCase();
const LIMITE = Number(arg('--limite', 0));

// Teto por edital.
//
// Eram 60 mil caracteres, escolhidos quando este texto viajava embutido na
// pagina do artefato. Desde 09/09/2026 ele nao viaja mais — o resumo deixou de
// imprimir as folhas com os trechos do edital — e o teto virou so um limite de
// extracao, sem contrapartida.
//
// E ele estava cortando fundo: 23 dos 60 editais batiam nele. Em Bueno
// Brandao/MG a tabela de itens comeca na posicao 54.700, entao quase toda ela
// caia fora, e "frigobar" e "geladeira" simplesmente nao existiam no texto que
// sobrava. Era a maior causa de item sem descritivo — maior que a ancora.
//
// 250 mil cobre o edital inteiro na quase totalidade dos casos.
//
// --teto N muda o teto, para diagnostico. Em 09/10/2026 os 8 editais que batiam
// nele foram lidos inteiros: nenhum item novo entrou (o texto que sobrava era
// a segunda copia do edital ou anexo), e em Caarapo/MS o recorte passou a ver
// "lotes" que o edital, julgado por item, nao tem. O teto ficou.
const TETO = Number(arg('--teto', 0)) || 250000;

const dados = JSON.parse(fs.readFileSync(path.join(DIR, 'docs', 'dados.json'), 'utf8'));
const C = dados.colunas.reduce((o, n, i) => (o[n] = i, o), {});

// --path: um edital so, pelo caminho do PNCP. A saida e mesclada no arquivo que
// ja existe, entao rodar filtrado nao apaga o resto — e o jeito de conferir uma
// correcao de extracao sem gastar dez minutos refazendo os sessenta.
const SOPATH = arg('--path', '');

let alvos = dados.editais;
if (SOPATH) alvos = alvos.filter(e => e[C.path] === SOPATH);
if (UF) alvos = alvos.filter(e => e[C.uf] === UF);
if (LIMITE) alvos = alvos.slice(0, LIMITE);

// --faltantes: so os editais que estao sem texto. O PNCP devolve 502 de vez em
// quando, e uma rodada de 10 minutos inteira para recuperar dois editais e
// desperdicio — pior, mexe no que ja estava bom.
if (process.argv.includes('--faltantes')) {
  let jaTem = {};
  try { jaTem = JSON.parse(fs.readFileSync(path.join(DIR, 'docs', 'descritivos.json'), 'utf8')).editais || {}; } catch {}
  alvos = alvos.filter(e => !((jaTem[e[C.path]] || {}).secoes || []).length);
}

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Texto que saiu embaralhado da extracao nao pode ser entregue como descritivo.
//
// Alguns PDFs usam fonte com codificacao propria e o extrator devolve
// "CÁmara Nacional de LicitaÆÔes" no lugar de "Câmara Nacional de Licitações".
// No lote isso nao aparecia, porque ali se copiam as PAGINAS do PDF e nao o
// texto; aqui o texto e o produto, entao lixo tem de ser recusado — melhor
// dizer que nao deu do que entregar descritivo ilegivel para cotar em cima.
// O sinal e maiuscula acentuada colada depois de minuscula — "ReferÉncia",
// "dispÔe", "LicitaÆÔes". Em portugues escrito isso nao acontece: acentuada em
// caixa alta so aparece em inicio de palavra ou em palavra inteira maiuscula.
// Contar so os caracteres estranhos nao bastava, porque "É" e legitimo em
// "É necessario" e o limiar deixava passar Caceres/MT inteiro.
const RUIM = /[a-z][ÁÉÍÓÚÂÊÎÔÛÀÈÌÒÙÃÕÇÆØ]|\$ü/g;
// Densidade de palavra portuguesa comum. Texto de verdade tem varias por linha;
// texto de fonte com codificacao propria nao tem nenhuma.
const LEGIVEL = /\b(?:de|da|do|dos|das|para|com|que|nao|sera|deve|item|valor|unidade|conforme|sendo|pelo|pela)\b/gi;

// Uma coisa e o texto embaralhado, que traz marca; outra e o texto que nao diz
// nada. O edital de Aparecida do Taboado/MS entregava 250 mil caracteres de
// tabulacoes e sinais de pontuacao soltos, sem nenhuma marca de RUIM: passava
// direto e ocupava o teto inteiro sem servir para nada.
function ehPortugues(t) {
  if (!t || t.length < 500) return true;
  return (t.match(LEGIVEL) || []).length / (t.length / 100) >= 0.5;
}

function embaralhado(t) {
  if (!t || t.length < 200) return false;
  const n = (t.match(RUIM) || []).length;
  if (!(n > 4 && n / t.length > 0.0012)) return false;
  // O limiar de RUIM e proporcional e, num documento longo, o acaso o alcanca:
  // o .doc de Diamante D'Oeste/PR tem 270 mil caracteres perfeitamente legiveis
  // e foi recusado inteiro, deixando os 8 itens sem descritivo. Texto que tem
  // densidade normal de palavra portuguesa nao esta embaralhado, por mais
  // marcas que junte.
  const boas = (t.match(LEGIVEL) || []).length;
  // 0,8 e o piso. Medido nos 48 textos que temos: os legitimos vao de 1,0
  // (Santa Rita do Passa Quatro/SP) a 3,6, com mediana 2,3; o .doc de Diamante
  // D'Oeste/PR fica em 1,48 porque a extracao de DOC junta as passagens de 8
  // bits e as de 16 e deixa ruido entre as palavras. Texto de fonte com
  // codificacao propria fica em zero.
  return boas / (t.length / 100) < 0.8;
}

// A codificacao quebrada e por FONTE, nao por documento: em Caceres/MT o
// cabecalho do orgao sai limpo e o corpo sai embaralhado, no mesmo PDF.
// Descartar o edital inteiro por causa de algumas paginas jogava fora
// descritivo bom, entao a pagina ruim vira vazia e as demais seguem. O indice
// e preservado porque o seletor de paginas trabalha por posicao.
// Antes de jogar a pagina fora, tenta consertar.
//
// Boa parte do que parecia "fonte com codificacao propria" e so o acento
// deslocado 33 posicoes: "LicitaÆÔes" e "Licitações", "GestÂo" e "Gestão",
// "ReferÉncia" e "Referência" — c6->e7, d4->f5, c2->e3, c9->ea, todos +33. As
// letras sem acento sempre estiveram certas, entao o texto servia e ia para o
// lixo inteiro: Governador Valadares/MG perdia 56 das 64 paginas, Santa
// Maria/RS 26 das 48, e com elas o descritivo dos itens.
//
// Tres passadas porque o par sai grudado ("aÆÔ"): a primeira troca o Æ, e so
// entao o Ô fica precedido de letra.
function desloca(t) {
  let x = t;
  for (let n = 0; n < 3; n++) {
    x = x.replace(/([A-Za-zÀ-ÿ])([\u00C0-\u00DF])/g,
      (m, a, c) => a + String.fromCharCode(c.charCodeAt(0) + 33));
  }
  return x.replace(/\$ü/g, '-');
}

// So aceita o conserto se ele produzir portugues: sem esta prova, um texto
// legitimo cheio de maiuscula acentuada sairia estragado.
const PORTUGUES = /ção|ções|ão|ência|ário|ível|não/gi;
function conserta(t) {
  const x = desloca(t);
  const antes = (t.match(PORTUGUES) || []).length;
  const depois = (x.match(PORTUGUES) || []).length;
  return depois > antes + 2 ? x : t;
}

const limpaPaginas = paginas => paginas.map(p => {
  // O conserto e sempre tentado, e nao so quando a pagina parece embaralhada:
  // ele tem prova propria (so vale se produzir mais portugues) e, desde que o
  // embaralhado() passou a exigir tambem baixa densidade de palavra comum, as
  // paginas de acento deslocado deixaram de ser marcadas — e saiam sem conserto,
  // com "Capacidade RefrigeraÆÂo" no descritivo de Governador Valadares/MG.
  const c = conserta(p);
  return embaralhado(c) ? '' : c;
});

// Corta o texto nos cabecalhos que abrem secao de descritivo, e devolve cada
// pedaco com o rotulo COMO ESTA NO EDITAL — "ANEXO I - TERMO DE REFERENCIA" e
// mais util do que um rotulo inventado por nos.
// Rotula as secoes pela CLASSIFICACAO DAS PAGINAS, nao por cabecalho no texto.
//
// Cacar cabecalho no texto corrido nao funciona bem: textoDasPaginas achata os
// espacos e o comeco de linha se perde, entao nao da para separar o titulo da
// secao de uma citacao no meio de um paragrafo. Exigir caixa alta ajudou, mas
// muito edital escreve "Termo de Referência" em caixa mista, e ai o resumo
// inteiro saia num bloco unico de 60 mil caracteres — sem nenhuma das secoes
// que o usuario pediu.
//
// O escolhePaginas ja separa as paginas por papel e essa parte e testada: qual
// e a pagina do objeto, quais citam os descritivos dos itens, qual e a faixa do
// Termo de Referencia. Os rotulos saem dai. Quando a pagina traz um cabecalho
// de verdade em caixa alta, ele ganha — e melhor mostrar "ANEXO I - TERMO DE
// REFERENCIA" como o edital escreveu do que um rotulo nosso.
function rotuloDaPagina(texto, i, sel) {
  const plano = norm(texto);
  for (const c of CABECALHOS) {
    const k = plano.indexOf(c);
    if (k < 0) continue;
    const bruto = texto.slice(k, k + c.length);
    if (bruto === bruto.toUpperCase()) return bruto.replace(/\s+/g, ' ').trim().toUpperCase();
  }
  if ((sel.tabela || []).includes(i)) return 'DESCRIÇÃO DOS ITENS';
  if ((sel.tr || []).includes(i)) return 'TERMO DE REFERÊNCIA';
  if (sel.objeto === i) return 'OBJETO DO EDITAL';
  if (i <= 1) return 'ABERTURA DO EDITAL';
  return 'TRECHO DO EDITAL';
}

// Marca, no texto, o ponto em que duas folhas NAO seguidas do edital ficaram
// lado a lado.
//
// A selecao pula paginas, e o texto das secoes emendava a pagina 25 na 31 como
// se fossem uma so: a celula que atravessava a virada da 25 continuava no meio
// de outro assunto. Em Luz/MG o bebedouro seguia de "compativel com o fluxo de"
// direto para "de apoio. Dessa forma, a aplicacao do saldo remanescente...". O
// descritivo-por-item corta a celula nesta marca; o texto das secoes nao vai
// para a pagina publicada, entao ela nao aparece para ninguem.
export const PULO_DE_PAGINA = '‖‖';

// trDaPagina[i]: a pagina i veio de um arquivo de termo de referencia; a secao
// com essas paginas leva "tr: true" (ver extraiSecoes).
function secoesPorPagina(paginas, quais, sel, trDaPagina = []) {
  const secoes = [];
  let anterior = null;
  for (const i of quais) {
    let t = (paginas[i] || '').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (anterior !== null && i !== anterior + 1) t = PULO_DE_PAGINA + ' ' + t;
    anterior = i;
    const rotulo = rotuloDaPagina(paginas[i], i, sel);
    const tr = !!trDaPagina[i];
    const ultima = secoes[secoes.length - 1];
    // Paginas seguidas com o mesmo papel viram uma secao so, para nao repetir
    // "TERMO DE REFERENCIA" doze vezes no PDF.
    if (ultima && ultima.rotulo === rotulo && !!ultima.tr === tr) ultima.texto += ' ' + t;
    else secoes.push({ rotulo, texto: t, ...(tr ? { tr: true } : {}) });
  }
  // Secao curta demais e descartada, e com ela sai um pedaco do texto: a
  // seguinte ja nao continua a anterior, entao leva a marca.
  const saida = [];
  let pulou = false;
  for (const s of secoes) {
    if (s.texto.length <= 120) { pulou = true; continue; }
    if (pulou && saida.length && !s.texto.startsWith(PULO_DE_PAGINA)) s.texto = PULO_DE_PAGINA + ' ' + s.texto;
    pulou = false;
    saida.push(s);
  }
  return saida;
}

function secoesDe(texto, rotuloInicial) {
  const plano = norm(texto);
  const achados = [];
  for (const c of CABECALHOS) {
    let de = 0;
    for (;;) {
      const k = plano.indexOf(c, de);
      if (k < 0) break;
      de = k + c.length;
      // So conta como CABECALHO o que esta em caixa alta no original. Sem isso
      // o corte acontecia em qualquer MENCAO ao termo, e as secoes comecavam no
      // meio de uma frase: "Termo de Referencia, assumindo o proponente o
      // compromisso de executar os servicos nos seus termos" virava uma secao
      // rotulada TERMO DE REFERENCIA cheia de habilitacao. O edital escreve o
      // titulo da secao em maiuscula e a citacao no corpo em caixa mista.
      const bruto = texto.slice(k, k + c.length);
      if (bruto !== bruto.toUpperCase()) continue;
      achados.push({ pos: k, tam: c.length });
    }
  }
  achados.sort((a, b) => a.pos - b.pos);

  // Cabecalhos coladinhos (o mesmo titulo no indice e na secao) viram um so.
  const cortes = [];
  for (const a of achados) {
    if (!cortes.length || a.pos - cortes[cortes.length - 1].pos > 400) cortes.push(a);
  }

  const secoes = [];
  const poe = (rotulo, ini, fim) => {
    const t = texto.slice(ini, fim).replace(/\s+/g, ' ').trim();
    if (t.length > 120) secoes.push({ rotulo, texto: t });
  };

  if (!cortes.length) { poe(rotuloInicial, 0, texto.length); return secoes; }
  poe(rotuloInicial, 0, cortes[0].pos);
  for (let i = 0; i < cortes.length; i++) {
    const ini = cortes[i].pos;
    const fim = i + 1 < cortes.length ? cortes[i + 1].pos : texto.length;
    // O rotulo sai do texto original, no lugar exato onde o cabecalho casou.
    const rotulo = texto.slice(ini, ini + cortes[i].tam).replace(/\s+/g, ' ').trim();
    poe(rotulo.toUpperCase(), ini, fim);
  }
  return secoes;
}

// Corta no teto sem partir palavra, e avisa que cortou.
function limita(secoes, teto = TETO) {
  let usado = 0;
  const saida = [];
  for (const s of secoes) {
    if (usado >= teto) break;
    const sobra = teto - usado;
    if (s.texto.length <= sobra) { saida.push(s); usado += s.texto.length; continue; }
    const corte = s.texto.slice(0, sobra);
    const fim = corte.lastIndexOf(' ');
    saida.push({ rotulo: s.rotulo, texto: corte.slice(0, fim > 0 ? fim : corte.length), cortado: true, ...(s.tr ? { tr: true } : {}) });
    usado = teto;
  }
  return saida;
}

// O preco unitario como o edital o imprime: "3.506,30", "3506,30", "3.506,3000".
const rePrecoDe = v => {
  const [int, cent] = (+v).toFixed(2).split('.');
  return new RegExp('(?<![\\d.,])' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + cent + '(?:\\d{2})?(?![\\d,])');
};

// O TETO QUE ESCONDE O ITEM DO RADAR. Assis Chateaubriand/PR (pregao 30/2026,
// 13/10/2026) publica o edital duas vezes, 809 paginas ao todo, e a
// especificacao do fogao industrial de 6 bocas (item 237, 20 x R$ 3.506,30) so
// esta no termo de referencia, perto do fim — atravessando a folha. Com 250 mil
// caracteres o texto parava nos anexos da ata e do contrato, que so trazem o
// nome, e o item saia do radar por falta de descritivo. Quando o corte deixa
// de fora a linha de preco de um item do radar que esta nas paginas
// escolhidas, o teto DESTE edital sobe ate ela entrar, com a folha seguinte
// (onde a celula continua), no maximo 600 mil. Os outros editais nao mudam.
const TETO_DO_ITEM = 600000;

// A folha b continua a tabela da folha a? No alto de b (depois do timbre, nos
// primeiros 500 caracteres) tem de haver um cabecalho de tabela de itens que a
// tambem traz: "Item Qtde. UN Descrição Material" (Camara de Itajai/SC, edital
// 6/2026). Vale o trecho mais longo, a partir do "Item", que esta nas duas.
const NUMERO_DA_FOLHA = /\b(?:p[áa]gina|p[áa]g\.?|fls?\.?|folha)\s*\d{1,4}(?:\s*(?:de|\/)\s*\d{1,4})?/gi;
function continuaTabela(a, b) {
  const x = String(a || '').replace(NUMERO_DA_FOLHA, ' ').replace(/\s+/g, ' ').trim();
  const y = String(b || '').replace(NUMERO_DA_FOLHA, ' ').replace(/\s+/g, ' ').trim();
  for (const m of y.slice(0, 500).matchAll(/\bitem\b/gi)) {
    let k = 4;
    while (m.index + k < y.length && k < 120 && x.includes(y.slice(m.index, m.index + k + 1))) k++;
    const cab = y.slice(m.index, m.index + k);
    if (cab.length >= 20 && /^item\b[^.;:]{0,40}?(?:descri|especifica|qtd|quant|unid)/i.test(cab)) return true;
  }
  return false;
}

function limitaSemPerderItem(secoes, e) {
  const curto = limita(secoes);
  if (!curto.some(s => s.cortado)) return curto;
  const noCorte = curto.map(s => s.texto).join(' ');
  const tudo = secoes.map(s => s.texto).join(' ');
  let precisa = 0;
  for (const it of e[C.itens] || []) {
    if (!(+it[2] > 0)) continue;
    const re = rePrecoDe(it[2]);
    if (re.test(noCorte)) continue;
    const m = re.exec(tudo);
    if (m) precisa = Math.max(precisa, m.index + 8000);
  }
  if (!precisa) return curto;
  if (process.env.DEPURA_WORD) console.log(`  teto do item: ${e[C.municipio]}/${e[C.uf]} ${e[C.path]} · ${Math.min(TETO_DO_ITEM, precisa)} caracteres`);
  return limita(secoes, Math.max(TETO, Math.min(TETO_DO_ITEM, precisa)));
}

// Numero do item -> descricao, das planilhas publicadas (ver linhasXlsx no
// arquivo-oficial.mjs). O cabecalho e a linha que tem uma coluna "ITEM" e uma
// de descricao; havendo duas ("DESCCRICAO SIMPLIFICADA" e "DESCRICAO
// DETALHADA", IF Sudeste MG), vale a detalhada. Quem decide se a numeracao da
// planilha bate com a do PNCP e o descritivo-por-item.mjs, item a item.
function descricoesDaPlanilha(folhas) {
  const porItem = {};
  const curta = /simplif|resum|sucint|abrevia/;
  for (const linhas of folhas) {
    let colItem = null, colDesc = [], colNome = null;
    for (const l of linhas) {
      if (!colItem) {
        const cab = Object.entries(l).map(([k, t]) => [k, norm(t).trim()]);
        const it = cab.find(([, t]) => /^(?:n[º°o.]?\s*(?:do\s+)?)?item$|^item\s*n/.test(t));
        const ds = cab.filter(([, t]) => /desc+ri|especifica/.test(t));
        if (it && ds.length) {
          colItem = it[0];
          // a coluna do nome, ao lado da descricao: "ITEM | Produto | Descricao
          // Minima" com "Refrigerador com volume interno total de 410 litros -
          // Ampla Concorrencia" e "• Tecnologia: Frost Free • ..." (BRB, Brasilia/DF,
          // pregao 075/2026, uma aba por item, 21/10/2026)
          colNome = (cab.find(([, t]) => /^(?:produto|nome(?: do (?:produto|item|material))?|objeto|material|bem)$/.test(t)) || [])[0] || null;
          // a detalhada primeiro; a simplificada so quando a detalhada da linha
          // esta vazia (o item 30 de Juiz de Fora so tem a simplificada)
          const peso = t => (/detalhad|complet|especifica|tecnic/.test(t) ? 0 : 1) + (curta.test(t) ? 2 : 0);
          colDesc = ds.sort((a, b) => peso(a[1]) - peso(b[1])).map(([k]) => k);
        }
        continue;
      }
      const n = String(l[colItem] || '').trim();
      let d = colDesc.map(k => l[k]).find(t => t && t.length >= 30);
      // A detalhada que continua a simplificada: no item 30 de Juiz de Fora a
      // simplificada e "Fogao a Gas Material: Aco Inoxidavel ... Forno
      // ergonomico" e a detalhada comeca em "com Mesa de Inox, Acendimento...".
      const antes = d && /^[a-zà-ÿ]/.test(d) && colDesc.map(k => l[k]).find(t => t && t !== d);
      if (antes) d = antes + ' ' + d;
      // E a detalhada que nem comeca pelo produto: "220Volts; 500 a 700W de
      // potencia..." com "ESPREMEDOR/ EXTRATOR DE FRUTAS INDUSTRIAL" so na
      // coluna "Descritivo simples" (Florianopolis/SC, edital 226, item 133,
      // 13/10/2026 — o resumo saia sem dizer o que era). Quando a primeira
      // palavra da simplificada nao aparece no comeco da detalhada, ela vai
      // na frente.
      else if (d) {
        const nome = colDesc.map(k => l[k]).find(t => t && t !== d && t.length <= 120)
          || (colNome && String(l[colNome] || '').replace(/(?:\s*-)+\s*(?:ampla concorr[eê]ncia|exclusiv[oa]\b.*|cota reservada.*)$/i, '').trim()) || null;
        const w = nome && (norm(nome).match(/[a-z]{4,}/) || [])[0];
        if (w && !norm(d.slice(0, 80)).includes(w)) d = nome.trim().replace(/[\s,;:.-]+$/, '') + ': ' + d;
      }
      if (/^\d{1,4}$/.test(n) && d && !porItem[+n]) porItem[+n] = d;
    }
  }
  return Object.keys(porItem).length ? porItem : undefined;
}

async function extrai(e) {
  const planilhas = [];
  const r = await extraiSecoes(e, planilhas);
  const planilha = descricoesDaPlanilha(planilhas);
  return planilha ? { ...r, planilha } : r;
}

// O EDITAL RETIFICADO VALE NO LUGAR DO ORIGINAL (29/12/2026). Astorga/PR (pregao 60) publica "Edital  PE
// 060.pdf", "Edital  PE 060 Retificado.pdf" e "Edital  PE 060 Retificado 1.pdf", os tres inteiros, e o radar
// lia o primeiro: o micro-ondas saia com 1450 W, que a retificacao trocou por 1400 W, e o ventilador "BIVOLT",
// que passou a "127V ou BIVOLT". Dois arquivos com o mesmo nome fora a marca de versao ("retificado",
// "retif1", "corrigido 3", "rev1") sao o mesmo documento, e fica o que foi publicado por ultimo — desde que
// seja o documento inteiro (60% do texto do outro), e nao so o aviso.
const MARCA_DE_VERSAO = /\b(?:re)?(?:retifica(?:d[oa]s?|cao|coes)?|retif|corrigid[oa]s?|correcao|republica(?:d[oa]s?|cao)|atualizad[oa]s?|alterad[oa]s?|rev(?:isad[oa]|isao)?|versao|v(?=\s?\d{1,2}\b))\b\.?(?:\s*(?:n[ºo°]?\s*)?\d{1,2}\b(?!\s*[/.-]?\s*\d))?/g;
const nomeSemVersao = titulo => String(titulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\.(?:pdf|docx?|odt|zip|rtf|html?)$/, '').replace(/[_+\s]+/g, ' ').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z]{3,})/g, '$1 $2')
  .replace(MARCA_DE_VERSAO, ' ').replace(/\b(?:ass|assinad[oa]s?|final|para|novo|nova|completo)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').replace(/^\s*\d{1,2}\s+(?=[a-z])/, '').trim();
const temMarcaDeVersao = titulo => { const n = String(titulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_+\s]+/g, ' ').replace(/([a-z])(\d)/g, '$1 $2'); MARCA_DE_VERSAO.lastIndex = 0; return MARCA_DE_VERSAO.test(n); };
// A RETIFICACAO CURTA: a folha que so traz o quadro novo (Santiago/RS, "30-2026_Retif._PE_161-2026.pdf"). Vai
// numa secao a parte, "rt", que o descritivo-por-item.mjs le por cima do texto original (aplicaRetificacao).
const EH_RETIFICACAO = /retif|errata|adendo|rerratifica/i;
function versoesVelhas(lidos) {
  const fora = new Set();
  for (const a of lidos) for (const b of lidos) {
    if (a === b || fora.has(a) || a.nome.length < 4 || a.nome !== b.nome || !temMarcaDeVersao(b.titulo)) continue;
    const depois = String(b.publicado).localeCompare(String(a.publicado)) || (b.seq - a.seq);
    if (depois > 0 && b.texto >= a.texto * 0.6) fora.add(a);
  }
  return fora;
}

async function extraiSecoes(e, planilhas) {
  const tropecos = [];
  const cands = await arquivosPublicados(e);
  const itens = await buscaTodosItens(e) || [];

  // Junta TODOS os arquivos publicados num texto so, na ordem em que o PNCP os
  // pesa (edital primeiro, termo de referencia depois).
  //
  // Parar no primeiro arquivo nao serve aqui. Em Severinia/SP o PDF do edital
  // tem 26 paginas e nenhuma delas descreve item: cita seis vezes "ANEXO I -
  // Termo de Referencia", que e OUTRO arquivo. Sozinho ele dava cobertura zero
  // e o descritivo ficava de fora — justamente o que o usuario precisa.
  let paginas = [], textoWord = null, formato = null;
  // O que se chama de Termo de Referencia vai na frente, e leem-se oito
  // arquivos, nao quatro.
  //
  // Chapadao do Sul/MS publica 27 arquivos e o "4__Termo_de_referncia" fica em
  // decimo; com quatro leituras o edital entrava sem a tabela de itens e os 8
  // itens ficavam sem descritivo. O mesmo em Montes Claros/MG e Pouso Alegre/MG.
  const ehTR = a => /termo|referencia|refer[eê]ncia|anexo|especifica|memorial|planilha/i.test(String(a.titulo || ''));
  const ordem = [...cands.filter(ehTR), ...cands.filter(a => !ehTR(a))];
  const paginasDeTexto = [];
  // DE QUE ARQUIVO veio cada pagina, e se ele e o termo de referencia (usuario,
  // 27/10/2026: "sempre pegue o descritivo do arquivo de termo de referencia,
  // nunca pegue no site, e sim nos arquivos"). O recorte procura o item primeiro
  // nas secoes marcadas "tr" e so depois no resto (descritivo-por-item.mjs).
  // Pelo nome do arquivo, com a mesma regra da ordem do pacote (classe, no
  // resumo-pdf.mjs): "Termo de Referência", "TR984767_000186_2026.pdf",
  // "Especificações", "Memorial descritivo". (Ler mais arquivos — doze, e oito PDFs
  // de cada zip — fica para depois de medir, so nos editais que tem mais que isso.)
  let trDaPagina = [];
  const trDoTexto = [];
  // de que arquivo publicado veio cada pagina, para tirar a versao que a retificacao substituiu
  let arquivoDaPagina = [];
  const lidos = [], retificacoes = [];
  // (o nome vem com sublinhado, 'SEI_26096378_Termo_de_Referencia.pdf', e o tipo do
  // PNCP diz 'Termo de Referência' mesmo quando o nome nao diz)
  const semSublinhado = x => String(x || '').replace(/[_]+/g, ' ');
  const ehArquivoTR = (nome, tipo) => classe(semSublinhado(nome), '') === 'tr' || classe(semSublinhado(tipo), '') === 'tr';
  for (const c of ordem.slice(0, +process.env.ARQUIVOS_MAX || 8)) {
    let f;
    try { f = await fontesDe(c, tropecos, +process.env.PDFS_DO_ZIP || 3); } catch (err) { tropecos.push(err.message); continue; }
    planilhas.push(...(f.planilhas || []));
    for (const p of f.pdfs) {
      try {
        const novas = await textoDasPaginas(await LE.abre(p.bytes));
        const titulo = p.zip ? p.nome : c.titulo, tamanho = novas.join(' ').length;
        if (EH_RETIFICACAO.test(titulo) && novas.length <= 6 && tamanho >= 300) { retificacoes.push({ texto: novas.join(' '), publicado: c.publicado || '', seq: c.seq || 0 }); }
        else {
          const arq = { titulo, nome: nomeSemVersao(titulo), publicado: c.publicado || '', seq: c.seq || 0, texto: tamanho };
          lidos.push(arq);
          paginas = paginas.concat(novas);
          const tr = ehArquivoTR(p.nome || c.titulo, p.zip ? p.tipo : c.tipo);
          for (let k = 0; k < novas.length; k++) { trDaPagina.push(tr); arquivoDaPagina.push(arq); }
        }
      }
      catch (err) { tropecos.push(err.message); }
    }
    // ODT e HTML (o edital e o termo de referencia de Caxias do Sul/RS, o edital
    // do SEI de Londrina/PR) entram como paginas de uns 3.500 caracteres, e
    // passam pela mesma selecao das paginas de PDF. Vao DEPOIS dos PDFs: o
    // edital em HTML de Londrina vinha no primeiro zip, e o cabecalho dele virou
    // a celula do item 1, que abre o lote 1 da tabela em PDF.
    for (const x of f.textos || []) {
      const novas = emPaginas(x.texto);
      paginasDeTexto.push(...novas);
      for (let k = 0; k < novas.length; k++) trDoTexto.push(ehArquivoTR(x.nome || c.titulo, c.tipo));
    }
    if (f.textos && f.textos.length && !f.pdfs.length) continue;
    if (!textoWord && f.texto) {
      try {
        let bytes = await baixaDe(c);
        // O Word de dentro do zip: o zip inteiro no leitor de DOCX nao dava
        // texto, e o edital de Nova Prata do Iguacu/PR ("Pregao 040 - ERRATA e
        // EDITAL.zip") ficava com os 4 mil caracteres da errata em .doc
        // publicada ao lado (18/09/2026).
        const zip = Buffer.from(bytes.slice(0, 4)).toString('hex') === '504b0304' ? abreZip(bytes) : null;
        if (zip && !zip.some(x => x.nome === 'word/document.xml')) {
          const dentro = zip.find(x => x.nome === f.texto.nome);
          if (dentro) bytes = dentro.abre();
        }
        textoWord = f.texto.formato === 'DOC' ? textoDoc(bytes) : textoDocx(bytes);
        formato = f.texto.formato;
      } catch (err) { tropecos.push(err.message); }
    }
  }
  {
    const fora = versoesVelhas(lidos);
    if (fora.size) {
      console.log(`  ${e[C.municipio]}/${e[C.uf]}: vale a retificacao, fica fora ${[...fora].map(a => a.titulo).join(' · ')}`);
      const fica = arquivoDaPagina.map(a => !fora.has(a));
      paginas = paginas.filter((_, i) => fica[i]);
      trDaPagina = trDaPagina.filter((_, i) => fica[i]);
    }
  }
  paginas = paginas.concat(paginasDeTexto);
  trDaPagina.push(...trDoTexto);
  const comRetificacao = r => {
    const secoes = retificacoes.sort((a, b) => String(b.publicado).localeCompare(String(a.publicado)) || (b.seq - a.seq))
      .map(x => conserta(x.texto).replace(/\s+/g, ' ').trim()).filter(t => t && !embaralhado(t))
      .map(texto => ({ rotulo: 'RETIFICAÇÃO', texto, rt: true }));
    return secoes.length && r.secoes.length ? { ...r, secoes: [...r.secoes, ...secoes] } : r;
  };

  // O que o PNCP nao tem, a plataforma da disputa pode ter. Em Serrana/SP o
  // PNCP trazia so o corpo do edital, e todos os itens diziam "conforme termo
  // de referencia"; o Anexo I estava so na BLL. Quando os arquivos do PNCP nao
  // cobrem os itens, entram os anexos da BLL/BNC (ver anexos-plataforma.mjs).
  const link = e[C.linkPortal];
  if (link && ehPlataformaComAnexos(link) && coberturaItens(e, paginas, paginas.map((_, i) => i)) < 0.6) {
    for (const a of await anexosDaPlataforma(link, tropecos)) {
      try {
        if (a.word) {
          const t = textoDocx(a.bytes);
          if (String(t || '').length > String(textoWord || '').length) { textoWord = t; formato = 'DOCX'; }
          continue;
        }
        const novas = await textoDasPaginas(await LE.abre(a.bytes));
        paginas = paginas.concat(novas);
        for (let k = 0; k < novas.length; k++) trDaPagina.push(ehArquivoTR(a.nome, ''));
      }
      catch (err) { tropecos.push(err.message); }
    }
  }

  if (paginas.length) {
    const boas = limpaPaginas(paginas);
    const perdidas = boas.filter((p, i) => !p && paginas[i]).length;
    if (!textoUtil(paginas)) tropecos.push('PDF sem texto extraivel (imagem)');
    else if (!ehPortugues(paginas.join(' '))) tropecos.push('texto do PDF nao e legivel (fonte com codificacao propria)');
    else if (!boas.some(p => p.length > 200)) tropecos.push('texto do PDF saiu embaralhado (fonte com codificacao propria)');
    else {
      paginas = boas;
      const doWord = wordQueCobreMais(e, textoWord, formato, paginas);
      if (doWord) return comRetificacao(doWord);
      // Quantas paginas de tabela cabem na selecao: 40 e o padrao, e para o
      // edital grande e pouco.
      //
      // Quedas do Iguacu/PR publica 265 paginas para uma ata de 100 itens, e o
      // teto de 40 deixava de fora dois tercos da tabela — com eles, os
      // cabecalhos dos lotes 12 a 49 e a continuacao de varios itens. Uma pagina
      // e meia por item cobre a tabela de qualquer edital sem trazer o contrato
      // junto, e o teto de 250 mil caracteres por edital continua valendo.
      const teto = Math.max(40, Math.min(150, Math.ceil(itens.length * 1.5)));
      const sel = escolhePaginas(e, itens, paginas, { maxTabela: teto });
      const cobre = coberturaItens(e, paginas, sel.escolhidas);
      // Mesma regra do anexo: selecao que nao cobre os itens nao serve, e ai
      // vale mais mandar o documento inteiro do que perder descritivo.
      // (TODAS_AS_PAGINAS=1 le o documento inteiro: para reler, a mao, o edital
      // cujo item do radar ficou so com o catalogo do PNCP — 14/10/2026)
      const base = !process.env.TODAS_AS_PAGINAS && (cobre >= 0.6 && (sel.tabela.length || (sel.tr && sel.tr.length)))
        ? [...sel.escolhidas] : paginas.map((_, i) => i);
      // O item do radar que nenhuma pagina escolhida cita traz as paginas que
      // citam o nome dele (a primeira palavra do rotulo do PNCP), ate tres. O
      // bebedouro de Renascenca/PR esta na pagina 31 de 82, na tabela do lote 2,
      // e a selecao de 19 paginas nao a pegava: o catalogo chama o item de
      // "Bebedouro Agua tipo: pressao conjugado" e o edital de "BEBEDOURO EM ACO
      // INOX. AGUA FILTRADA E GELADA" (22/09/2026).
      // Conta como citado tambem o que esta na pagina vizinha de uma escolhida,
      // que entra logo abaixo. Sem isso Bento Goncalves/RS (IFRS, 307) ganhava a
      // tabela-resumo do edital, e a linha curta dela ("AR CONDICIONADO 9.000
      // BTU/h UNIDADE ...") tomava o lugar da descricao do termo de referencia.
      const normPag = paginas.map(p => norm(p));
      const perto = i => base.some(j => Math.abs(i - j) <= 1);
      for (const it of e[C.itens] || []) {
        const w = norm(it[3]).split(/[^a-z0-9]+/).find(x => x.length >= 5);
        if (!w || normPag.some((p, i) => perto(i) && p.includes(w))) continue;
        for (const i of normPag.map((p, i) => p.includes(w) ? i : -1).filter(i => i >= 0).slice(0, 3)) base.push(i);
      }
      // E pelo PRECO unitario, que so aparece na linha da tabela do proprio
      // item. Em Perola/PR (edital 17, 09/10/2026) o "ar condicionado" dos itens 1
      // e 2 aparecia na lista do selo do INMETRO e na justificativa, que estavam
      // escolhidas, e a especificacao deles, nas paginas 24 e 25 com "R$
      // 2.295,83" e "R$ 2.677,96", ficava de fora: 12 aparelhos sem descritivo,
      // fora da lista. Duas paginas no maximo por item.
      for (const it of e[C.itens] || []) {
        if (!(+it[2] > 0)) continue;
        const [int, cent] = (+it[2]).toFixed(2).split('.');
        const rePreco = new RegExp('(?<![\\d.,])' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?') + ',' + cent + '(?:\\d{2})?(?![\\d,])');
        const comPreco = paginas.map((p, i) => rePreco.test(p) ? i : -1).filter(i => i >= 0);
        if (!comPreco.length || comPreco.some(i => perto(i))) continue;
        base.push(...comPreco.slice(0, 2));
      }
      // E as paginas dos BLOCOS do termo de referencia, um por item ("Item 1 –
      // Forno de Micro-ondas (CATMAT ...) Especificacoes Tecnicas: ..."), quando
      // ha tres ou mais. Santa Maria/RS (edital 123, 09/10/2026) junta estudo
      // tecnico, edital e termo em 109 paginas, e das 18 escolhidas so algumas
      // traziam bloco: 37 itens ficavam com a linha da tabela de precos, que so
      // diz "CONFORME TERMO DE REFERENCIA". O recorte le os blocos pelo numero
      // (blocosComEspecificacao, no descritivo-por-item.mjs).
      const comBloco = paginas.map((p, i) => BLOCO_DO_TR.test(p) ? i : -1).filter(i => i >= 0);
      if (comBloco.length >= 3) {
        const novas = comBloco.filter(i => !base.includes(i));
        if (novas.length && process.env.DEPURA_WORD) console.log(`  blocos do TR: ${e[C.municipio]}/${e[C.uf]} ${e[C.path]} · ${novas.length} pagina(s) a mais`);
        base.push(...novas);
      }

      // A pagina SEGUINTE de cada escolhida entra junto.
      //
      // A celula de um item nao respeita a folha: a descricao comeca no pe de
      // uma pagina e termina no alto da outra. A selecao achava a pagina em que
      // o item aparece e parava ali, entao o descritivo saia cortado no meio da
      // frase — foi o que o usuario viu no item 79 de Quedas do Iguacu/PR, onde
      // de 265 paginas so 42 entravam.
      //
      // A anterior tambem, pelo motivo simetrico: um item que comeca no fim da
      // pagina 40 tem o nome la e o corpo na 41, e se a busca casou na 41 a
      // linha abre sem o nome.
      const vizinhas = new Set();
      for (const i of base) { vizinhas.add(i); if (i > 0) vizinhas.add(i - 1); if (i + 1 < paginas.length) vizinhas.add(i + 1); }
      // E a TABELA que segue nas folhas seguintes, com o cabecalho repetido no alto
      // de cada uma ("Item Qtde. UN Descrição Material"): entra folha a folha
      // enquanto a seguinte abrir com o mesmo cabecalho. Na Camara de Itajai/SC
      // (edital 6/2026, 27/10/2026) o PNCP descreve os itens pelo catalogo
      // ("Refrigerador Duplex capacidade refrigeração: 450..."), nenhuma folha casava
      // com essas palavras, e da tabela das paginas 24 a 28 so a 24 entrava, como
      // vizinha do termo de referencia: os itens 2 a 8 ficavam so com o nome do PNCP.
      const antesDaTabela = vizinhas.size;
      for (const i of [...vizinhas].sort((a, b) => a - b)) {
        for (let k = i; k + 1 < paginas.length && k - i < 40 && !vizinhas.has(k + 1) && continuaTabela(paginas[k], paginas[k + 1]); k++) vizinhas.add(k + 1);
      }
      if (process.env.DEPURA_WORD && vizinhas.size > antesDaTabela) console.log(`  tabela continua: ${e[C.municipio]}/${e[C.uf]} ${e[C.path]} · ${vizinhas.size - antesDaTabela} folha(s) a mais`);
      const quais = [...vizinhas].sort((a, b) => a - b);
      return comRetificacao({ fonte: 'PDF', paginas: quais.length, total: paginas.length,
               cobertura: +cobre.toFixed(2), ilegiveis: perdidas || undefined,
               secoes: limitaSemPerderItem(secoesPorPagina(paginas, quais, sel, trDaPagina), e) });
    }
  }

  if (textoWord) textoWord = conserta(textoWord);
  if (textoWord && !embaralhado(textoWord)) {
    return comRetificacao({ fonte: formato, paginas: null, total: null,
             secoes: limita(secoesDe(textoWord, 'ABERTURA DO EDITAL')) });
  }
  return { fonte: null, secoes: [], motivo: tropecos[0] || 'nao foi possivel ler o arquivo' };
}

// O WORD QUE DESCREVE OS ITENS MELHOR QUE O PDF. Santa Barbara do Sul/RS
// (edital 54, 09/10/2026) publica o edital em Word, com o termo de referencia
// digitado e os 26 itens descritos, e o estudo tecnico em PDF escaneado, com a
// leitura da imagem ("FRTEZER VERTTCAL", "FoGÃo A GÁs euArRo BocAs"). Com PDF
// legivel o Word nao era lido: 12 itens da casa (fogoes industriais, geladeira,
// freezer, lavadoras) sairam sem descritivo, e o fogao de 6 bocas ficou com o
// titulo do de quatro. O Word vale quando cobre claramente mais itens do radar
// que o PDF inteiro; empatados, segue o PDF, como sempre foi.
function wordQueCobreMais(e, textoWord, formato, paginasPdf) {
  if (!textoWord) return null;
  const t = conserta(textoWord);
  if (embaralhado(t)) return null;
  const pw = emPaginas(t);
  const cw = coberturaItens(e, pw, pw.map((_, i) => i));
  const cp = coberturaItens(e, paginasPdf, paginasPdf.map((_, i) => i));
  if (process.env.DEPURA_WORD) console.log(`  word x pdf: ${e[C.municipio]}/${e[C.uf]} ${e[C.path]} · word ${cw.toFixed(2)} · pdf ${cp.toFixed(2)}`);
  if (cw < cp + 0.25) return null;
  return { fonte: formato, paginas: null, total: null, cobertura: +cw.toFixed(2),
           secoes: limita(secoesDe(t, 'ABERTURA DO EDITAL')) };
}

// o bloco de um item no termo de referencia (ver a selecao de paginas, acima)
const BLOCO_DO_TR = /(?:^|\s)(?:Item\s+)?\d{1,3}\s*[–—-]\s+[A-ZÀ-Ú][^]{0,250}?Especifica[çc][õo]es(?:\s+(?:T[ée]cnicas|Gerais|M[íi]nimas))?\s*:/i;

function emPaginas(texto, tamanho = 3500) {
  const paginas = [];
  let atual = '';
  for (const linha of texto.split('\n')) {
    if (atual.length + linha.length > tamanho && atual) { paginas.push(atual); atual = ''; }
    atual += (atual ? '\n' : '') + linha;
  }
  if (atual) paginas.push(atual);
  return paginas;
}

// fontesDe ja baixou os bytes, mas nao os devolve no caminho de texto; para
// DOC/DOCX vale mais rebaixar do que mudar a assinatura dela e mexer no anexo,
// que esta funcionando.
async function baixaDe(c) {
  const r = await fetch(c.url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}

console.log(`${alvos.length} edital(is) · teto de ${(TETO / 1000)} mil caracteres por edital\n`);

const arquivoSaidaDesc = path.join(DIR, 'docs', 'descritivos.json');
// Parte do que ja esta gravado, e nao de um objeto vazio.
//
// Com --uf ou --limite o arquivo era reescrito so com os editais filtrados, e
// os outros sumiam: um "node descritivos.mjs --uf PR" para conferir um edital
// deixou o docs/descritivos.json com 18 dos 63. O git salvou, mas a rodada
// seguinte teria publicado a perda.
//
// No fim, o que nao esta mais no dados.json e descartado — assim o arquivo se
// limpa sozinho quando um edital encerra.
let saida = {};
try { saida = { ...(JSON.parse(fs.readFileSync(arquivoSaidaDesc, 'utf8')).editais || {}) }; } catch {}
let ok = 0, vazios = 0, erros = 0, chars = 0;

async function pool(itens, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < itens.length) { const k = i++; await fn(itens[k], k); }
  }));
}

// Concorrencia 2, e nao 4: aqui cada edital baixa ate quatro arquivos, e com
// quatro em paralelo o PNCP passou a responder 503 em tudo. O lote de PDFs
// aguenta 4 porque baixa um arquivo por edital.
await pool(alvos, 2, async (e) => {
  await new Promise(x => setTimeout(x, 400));
  const chave = e[C.path];
  try {
    const r = await extrai(e);
    saida[chave] = r;
    const n = r.secoes.reduce((s, x) => s + x.texto.length, 0);
    chars += n;
    if (r.secoes.length) ok++; else vazios++;
    console.log(`  ${e[C.municipio]}/${e[C.uf]} · ${r.fonte || 'sem fonte'} · `
      + `${r.secoes.length} secao(oes) · ${(n / 1000).toFixed(1)} mil chars`
      + (r.motivo ? ' · ' + r.motivo : ''));
  } catch (err) {
    erros++;
    saida[chave] = { fonte: null, secoes: [], motivo: err.message };
    console.log(`  [erro] ${e[C.municipio]}/${e[C.uf]}: ${err.message}`);
  }
});

const arquivo = path.join(DIR, 'docs', 'descritivos.json');
const vivos = new Set(dados.editais.map(e => e[C.path]));
for (const k of Object.keys(saida)) if (!vivos.has(k)) delete saida[k];
fs.writeFileSync(arquivo, JSON.stringify({ varredura: dados.meta.varredura, editais: saida }), 'utf8');
const kb = fs.statSync(arquivo).size / 1024;
console.log(`\n${ok} com secoes · ${vazios} sem · ${erros} erro(s)`);
console.log(`docs/descritivos.json: ${kb.toFixed(0)} KB · ${(chars / 1000).toFixed(0)} mil caracteres`);
