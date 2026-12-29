// O NUMERO DO ITEM NO EDITAL, quando ele numera diferente do PNCP.
//
// Usuario, 29/12/2026, com o pregao 117/2026 da Unipampa (Bage/RS): "a ordem dos itens esta errada".
// O termo de referencia tem 31 itens e o PNCP 34 (mais as cotas), entao o liquidificador e o item 8 do
// termo e o 10 do PNCP, a maquina de lavar o 9 e o 11, o freezer o 24 e o 26. O card e o resumo mostram
// os dois numeros ("10 (no edital: 8)"), como em Urania/SP e Ubatuba/SP, que estavam anotados a mao.
//
// O numero e o que vem colado no nome ("8 Liquidificador Industrial...", "Item 02 – refrigerador
// duplex:"), mas nesse lugar tambem cai a quantidade ("11 UN 03 FOGAO", Pindorama/SP) e o codigo do
// produto ("1 481 AR CONDICIONADO", Camaqua/RS). O que separa e a ORDEM: numero de item sobe de linha em
// linha, na tabela inteira. So vale quando quase todos os itens achados formam essa subida.
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  // (o ponto e a virgula de dentro do numero ficam: "R$ 744,36 COLCHAO" nao e o item 36, nem "18.0178/LUVA" o 178)
  .replace(/(\d)[.,](?=\d)/g, '$1x').replace(/[^a-z0-9]+/g, ' ')
  // (o recorte acerta a grafia, "Forno Micro-ondas", e a tabela traz "Forno Microondas")
  .replace(/\bmicro ondas\b/g, 'microondas').trim();

const COLUNA = /^(?:un|und|unid|uni|unidades?|pc|pca|pcs|pecas?|kit|cj|conj|conjuntos?|jg|jogos?|par|pares|cx|item|itens|exclusiv[oa]s?|cota|principal|reservada|ampla|concorrencia|me|epp|mei)$/;

// itens: [{ n, qtd, texto }] (texto = o descritivo recortado do edital). Devolve Map(n do PNCP -> n no edital),
// so com os que diferem; vazio quando a numeracao e a mesma ou quando nao ha certeza.
export function numerosNoEdital(itens, texto) {
  const t = ' ' + norm(texto) + ' ';
  // O comeco do texto que so aquele item tem: nove palavras, ou mais quando outro item comeca igual (os
  // dois ar-condicionados da dispensa 18 de Sao Paulo/SP so diferem nos BTUs, na 16a palavra). O item de
  // cota, que repete o texto inteiro do principal, fica de fora: "7 AMPLA CONCORRENCIA FREEZER" de
  // Astorga/PR nao e o 5.
  const textos = itens.map(x => norm(x.texto) + ' ');
  const unico = k => {
    const pal = textos[k].trim().split(' ');
    for (let q = 9; ; q += 4) {
      const c = pal.slice(0, q).join(' ') + ' ';
      if (c.length < 13) return null;
      if (!textos.some((y, j) => j !== k && y.startsWith(c))) return c.trim();
      if (q >= pal.length || q > 60) return null;
    }
  };
  const usam = itens.map((x, k) => ({ n: x.n, qtd: Math.round(+x.qtd || 0), c: unico(k) })).filter(x => x.c);
  const teto = Math.max(...itens.map(x => x.n), itens.length) * 1.25 + 3;
  const ocorre = [], iguais = new Set();
  for (const x of usam) {
    const c = ' ' + x.c;
    for (let p = t.indexOf(c); p >= 0; p = t.indexOf(c, p + 1)) {
      // para tras a partir do nome, pelas colunas que ficam entre ele e o numero da linha: a quantidade, a
      // unidade, o codigo do catalogo e o beneficio ("59 15 UN LAVADORA", "25 25759 MOINHO", "3 ITEM
      // EXCLUSIVO BALANCA")
      const pal = t.slice(Math.max(0, p - 70), p).trim().split(' ');
      let k = pal.length - 1;
      const numero = w => /^0{0,2}\d{1,3}$/.test(w || '') ? +w : 0;
      while (k > 0 && (COLUNA.test(pal[k]) || /^\d{4,8}$/.test(pal[k]) || numero(pal[k]) === x.qtd)) k--;
      const num = numero(pal[k]) || (k < pal.length - 1 ? numero(pal[k + 1]) : 0);
      if (pal.slice(Math.max(0, k)).some(w => numero(w) === x.n)) iguais.add(x.n);
      if (num && num <= teto) ocorre.push({ n: x.n, num, p, dito: pal[k - 1] === 'item' });
    }
  }
  const achados = new Set(ocorre.map(o => o.n));
  ocorre.sort((a, b) => a.p - b.p);
  // a subida mais comprida, sem repetir item
  let melhor = [];
  const ate = ocorre.map(o => [o]);
  ocorre.forEach((o, k) => {
    for (let j = 0; j < k; j++) {
      if (ocorre[j].num < o.num && ate[j].length + 1 > ate[k].length && !ate[j].some(y => y.n === o.n)) ate[k] = [...ate[j], o];
    }
    if (ate[k].length > melhor.length) melhor = ate[k];
  });
  // (quatro itens pelo menos, ou tres quando o edital escreve "Item 02 –" antes de cada um)
  if (melhor.length < (melhor.every(o => o.dito) ? 3 : 4) || melhor.length < 0.8 * achados.size) return new Map();
  // (e a diferenca tem de ser da numeracao, e nao de uma linha: um numero solto que por acaso cabe na
  // subida nao muda o item)
  const outros = melhor.filter(o => o.num !== o.n && !iguais.has(o.n));
  return outros.length >= 2 && outros.length >= 0.2 * melhor.length ? new Map(outros.map(o => [o.n, o.num])) : new Map();
}
