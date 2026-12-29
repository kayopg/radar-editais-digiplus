// O EDITAL QUE ESTAVA NA LISTA E NAO VEIO NA BUSCA DE HOJE.
//
// Em 29/12/2026 o pregao 88 de General Carneiro/PR (tres splits, R$ 30.328, prazo 20/01) sumiu do
// Radar com o edital aberto e igual no PNCP: 27 das 310 buscas do dia ficaram sem resposta, e ele so
// vinha nelas. A trava do conferir.mjs so para o dia com mais de 10% de falha, e abaixo disso o
// edital saia sem ninguem saber — nos 22 dias anteriores, de 1 a 27 buscas por dia.
//
// Aqui, cada edital da lista anterior que ainda esta no prazo e nao veio em nenhuma busca e
// conferido no proprio PNCP, um por um:
//   - aberto: volta para os candidatos e passa pelos mesmos filtros dos outros;
//   - suspenso, revogado, anulado ou com o prazo ja vencido: sai, como antes;
//   - sem resposta: fica. Falha de rede nao pode virar exclusao silenciosa.
//
// dados: o docs/dados.json da lista anterior; vieram: Set de "cnpj/ano/sequencial" da busca de hoje;
// consulta: async (caminho) => a compra na API de consulta, 'nao existe' (404) ou null (sem resposta).
const MODALIDADE = { 'Dispensa': 8, 'Pregão - Eletrônico': 6, 'Pregão - Presencial': 7 };
const semSegundos = s => String(s || '').replace(/^(\d{4}-\d\d-\d\dT\d\d:\d\d):00$/, '$1');

export async function daListaAnterior(dados, vieram, consulta, agora = new Date()) {
  const r = { voltam: [], semResposta: [], sairam: [] };
  if (!dados || !Array.isArray(dados.editais) || !Array.isArray(dados.colunas)) return r;
  const C = Object.fromEntries(dados.colunas.map((c, i) => [c, i]));
  for (const e of dados.editais) {
    const caminho = e[C.path], nome = `${e[C.municipio]}/${e[C.uf]} ${e[C.edital]}`;
    if (!caminho || vieram.has(caminho)) continue;
    const j = await consulta(caminho);
    // o prazo da lista anterior so vale sem a resposta do PNCP: o orgao pode ter adiado
    const fecha = semSegundos((j && j.dataEncerramentoProposta) || e[C.encerramento]);
    if (!(new Date(fecha) > agora)) continue;
    if (j === 'nao existe') { r.sairam.push(nome + ' (nao esta mais no PNCP)'); continue; }
    if (j && j.situacaoCompraId && +j.situacaoCompraId !== 1) { r.sairam.push(`${nome} (${j.situacaoCompraNome || 'situacao ' + j.situacaoCompraId})`); continue; }
    if (!j) r.semResposta.push(nome);
    const [cnpj, ano, seq] = caminho.split('/');
    r.voltam.push({
      numero_controle_pncp: `${cnpj}-1-${String(seq).padStart(6, '0')}/${ano}`,
      orgao_cnpj: cnpj, ano, numero_sequencial: seq,
      municipio_nome: e[C.municipio], uf: e[C.uf], orgao_nome: e[C.orgao], unidade_nome: e[C.unidade],
      unidade_codigo: (j && j.unidadeOrgao && j.unidadeOrgao.codigoUnidade) || '',
      title: e[C.edital], description: (j && j.objetoCompra) || e[C.objeto],
      modalidade_licitacao_id: (j && j.modalidadeId) || MODALIDADE[e[C.modalidade]] || 0,
      modalidade_licitacao_nome: e[C.modalidade], esfera_nome: e[C.esfera], situacao_nome: e[C.situacao],
      data_publicacao_pncp: e[C.publicacao], data_fim_vigencia: fecha,
      data_inicio_vigencia: semSegundos((j && j.dataAberturaProposta) || e[C.aberturaPropostas]),
    });
  }
  return r;
}
