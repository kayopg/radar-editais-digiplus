// Gera docs/dados.json — o arquivo que a página busca — a partir da saída da
// varredura. É este arquivo, e só ele, que o GitHub Actions commita todo dia.
// Uso: node publicar.mjs [dados/ultima.json]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marcaDatasAlteradas, leVistas, gravaVistas } from './datas-alteradas.mjs';

// fileURLToPath e nao o pathname cru: o import.meta.url vem percent-encoded,
// entao uma pasta de usuario com acento no nome virava Usu%C3%A1rio e o
// require nao achava nada. So aparece fora do Actions, onde o caminho e ASCII.
const DIR = path.dirname(fileURLToPath(import.meta.url));
const entrada = process.argv[2] || path.join(DIR, 'dados', 'ultima.json');

const { st, editais } = JSON.parse(fs.readFileSync(entrada, 'utf8'));

// Ordem fixa dos estados atendidos, para o cabeçalho e os chips de filtro
// saírem sempre iguais. Mexeu aqui, mexeu no filtro da página junto — é de
// propósito: era esse o antigo pé na jaca de a lista viver só no HTML.
// (Desde 19/11/2026 vem do varredura.mjs, a mesma que o veta-pelo-descritivo.mjs lê: a cópia
// daqui ficou com MS, GO e DF depois de 30/10, e o cabeçalho continuava mostrando os três.)
const fonteVarredura = fs.readFileSync(path.join(DIR, 'varredura.mjs'), 'utf8');
const UFS = JSON.parse(fonteVarredura.match(/const UFS = (\[[^\]]*\])/)[1]);
// e os estados do topico das batedeiras planetarias industriais (30/11/2026)
const UFS_BATEDEIRA = JSON.parse((fonteVarredura.match(/const UFS_BATEDEIRA = (\[[^\]]*\])/) || [, '[]'])[1]);

// Colunas 0-8 sao as antigas; 9 em diante vieram com o resumo em PDF (31/08/2026).
// Acrescente sempre no fim: a pagina le por indice.
const linhas = editais.map(e => [e.mun, e.uf, e.org, e.ed, e.fecha, e.qtd, e.val, e.path, e.it,
  e.obj || '', e.uni || '', e.mod || '', e.pub || '', e.arq || 0, e.arqExt || '',
  // 15 em diante entraram em 01/09/2026, com o resumo mais completo
  e.abre || '', e.esfera || '', e.sit || '', e.portal || '',
  // 19: vazio = edital lido e sem exigencia impeditiva. Texto = NAO foi
  // possivel avaliar (PDF digitalizado, sem arquivo, erro), e por isso ele
  // continua na lista — cabe conferencia humana.
  Array.isArray(e.exige) ? '' : (e.exige || ''),
  // 20: o endereco do edital dentro do portal, para o botao "Participar" (15/09/2026)
  e.link || '',
  // 21: 1 quando o link acima foi montado pelo Radar e nao veio do PNCP
  e.linkMontado ? 1 : '',
  // 22: como participar, quando nao ha plataforma (participar-manual.json)
  '',
  // 23: [data anterior, dia em que mudou] quando a data de encerramento mudou
  // depois que o Radar viu o edital (datas-alteradas.mjs, 09/10/2026)
  '',
  // 24: o topico, quando o edital nao e da lista principal: "batedeira" para a
  // batedeira planetaria industrial dos estados de UFS_BATEDEIRA (30/11/2026)
  e.topico || '',
  // 25: os numeros dos itens que sao batedeira planetaria industrial, e 26: no
  // topico das batedeiras, os outros itens do lote que nao aparecem ("LT:5",
  // "ED:72"). Os dois sao do veta-pelo-descritivo.mjs, que tem o descritivo
  // (02/12/2026: a aba das batedeiras mostra tambem os editais de UFS que as tem)
  '', '']);

const saida = {
  meta: {
    // ver a nota do hojeISO no varredura.mjs: a data e a de Sao Paulo, nao UTC
    varredura: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }),
    gerado: new Date().toISOString(),
    ufs: UFS,
    ufsBatedeira: UFS_BATEDEIRA,
    // Derivado, nao fixo: ficou 32 no arquivo depois que a lista virou 38 termos
    // em 01/09/2026, e a pagina passou a anunciar menos busca do que faz.
    // consultas = termos x UFs, entao o caminho de volta e este. Era dividido
    // tambem por 2 enquanto a busca lia duas paginas por termo; desde 08/09/2026
    // e uma consulta so, com tam_pagina grande, e o /2 passou a mostrar metade
    // dos termos na pagina.
    // (so as da lista principal: a busca das batedeiras tem termos e estados proprios)
    termos: st.consultas ? Math.round((st.consultas - (st.consultasBatedeira || 0)) / UFS.length) : 0,
    candidatos: st.unicos ?? 0,
    editais: linhas.length,
    porUf: st.porUf ?? {},
    // usados pelo conferir.mjs para detectar varredura degradada
    consultas: st.consultas ?? 0,
    errBusca: st.errBusca ?? 0,
    errItens: st.errItens ?? 0,
  },
  // documenta o formato para quem abrir o JSON direto
  colunas: ['municipio', 'uf', 'orgao', 'edital', 'encerramento', 'quantidade',
            'valorEstimado', 'path', 'itens', 'objeto', 'unidade', 'modalidade',
            'publicacao', 'arquivoSeq', 'arquivoExtensao',
            'aberturaPropostas', 'esfera', 'situacao', 'portal', 'naoAvaliado', 'linkPortal', 'linkMontado', 'comoParticipar',
            'dataAlterada', 'topico', 'batedeiras', 'loteOutros'],
  colunasItem: ['categoria', 'quantidade', 'valorUnitario', 'descricao',
                'unidadeMedida', 'numeroItem', 'beneficio', 'cota'],
  editais: linhas,
};

// A data que mudou desde a ultima vez que o Radar viu o edital (ver
// datas-alteradas.mjs). O datas-vistas.json vai no commit do dia, com o resto.
const vistas = leVistas();
const alteradas = marcaDatasAlteradas(saida, vistas, saida.meta.varredura);
gravaVistas(vistas, saida.meta.varredura);

const destino = path.join(DIR, 'docs', 'dados.json');
fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.writeFileSync(destino, JSON.stringify(saida), 'utf8');

const kb = (fs.statSync(destino).size / 1024).toFixed(0);
console.log(`docs/dados.json: ${linhas.length} editais, ${kb} KB · ${alteradas} com a data alterada`);
