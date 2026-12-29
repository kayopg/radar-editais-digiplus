// Casos do numero do item no edital (numero-no-edital.mjs), com trechos dos editais de verdade.
// Uso: node testa-numero-no-edital.mjs   (sai com codigo 1 se algum caso falhar)
import { numerosNoEdital } from './numero-no-edital.mjs';
const it = (n, qtd, texto) => ({ n, qtd, texto });
const CASOS = [
  ['Bage/RS, edital 117: o termo numera de 8 a 19 o que o PNCP numera de 10 a 21',
    [it(10, 5, 'Liquidificador Industrial Material Copo: Aço Inoxidável, Capacidade: 4 L'), it(11, 4, 'Máquina Lavar Roupa Tipo: Automática, Capacidade: 15 KG'),
      it(12, 4, 'Autoclave Para Esterilização Tipo: Horizontal De Bancada'), it(20, 10, 'Forno Micro-ondas Material: Aço Inoxidável Capacidade: 30 L'), it(21, 10, 'Forno Micro-ondas Material: Aço Inoxidável Capacidade: 31 L')],
    '3 1 2 6 4 10 8 Liquidificador Industrial Material Copo: Aço Inoxidável , Capacidade: 4 L 620300 5 Unidade R$ 898,34 R$ 4.491,70 9 Máquina Lavar Roupa Tipo: Automática , Capacidade: 15 KG 445414 4 Unidade '
    + 'R$ 2.978,59 R$ 11.914,36 10 Autoclave Para Esterilização Tipo: Horizontal De Bancada 625457 4 Unidade 18 Forno Microondas Material: Aço Inoxidável Capacidade: 30 L 445383 10 Unidade 19 Forno Microondas Material: Aço Inoxidável Capacidade: 31 L',
    { 10: 8, 11: 9, 12: 10, 20: 18, 21: 19 }],
  ['Sao Paulo/SP, dispensa 18: "Item 02 –" antes de cada um, e dois que comecam iguais',
    [it(1, 3, 'Aquisição de 03 (três) aparelhos de forno micro-ondas, com capacidade mínima de 30 litros'),
      it(2, 1, 'Aparelho de Ar-Condicionado: Aquisição de 01 (um) aparelho de ar-condicionado, com capacidade de refrigeração de 9.000 (nove mil) BTUs'),
      it(3, 1, 'Aparelho de Ar-Condicionado: Aquisição de 01 (um) aparelho de ar-condicionado, com capacidade de refrigeração de 12.000 (doze mil) BTUs'),
      it(4, 1, 'Refrigerador duplex: Aquisição de 01 (um) refrigerador duplex, com capacidade mínima de 450 litros')],
    '- Item 01 – Forno micro-ondas: Aquisição de 03 (três) aparelhos de forno micro-ondas, com capacidade mínima de 30 litros. - Item 02 – Refrigerador duplex: Aquisição de 01 (um) refrigerador duplex, com capacidade mínima de 450 litros. '
    + '- Item 03 – Aparelho de Ar-Condicionado: Aquisição de 01 (um) aparelho de ar-condicionado, com capacidade de refrigeração de 12.000 (doze mil) BTUs. - Item 04 – Aparelho de Ar-Condicionado: Aquisição de 01 (um) aparelho de ar-condicionado, com capacidade de refrigeração de 9.000 (nove mil) BTUs.',
    { 2: 4, 4: 2 }],
  ['Camaqua/RS, edital 18: o codigo do produto entre o numero e o nome ("1 481")',
    [1, 2, 3, 4, 5].map(n => it(n, 100 + n, `Ar condicionado ${n * 6}.000 BTU/h ciclo quente e frio`)),
    [1, 2, 3, 4, 5].map(n => `${n} 48${n} Ar condicionado ${n * 6}.000 BTU/h ciclo quente e frio 10${n} Unidade R$ 1.770,00`).join(' '), {}],
  ['Pindorama/SP, edital 139: a quantidade colada no nome ("11 UN 03 FOGAO")',
    [it(9, 2, 'Geladeira frost free duplex 375 litros'), it(11, 3, 'Fogão 4 bocas com forno autolimpante'), it(13, 4, 'Cooktop voltagem 127/220V'), it(15, 5, 'Frigobar retrô 76 litros 110V'), it(17, 10, 'Ventilador de teto sem lâmpada')],
    '09 UN 02 Geladeira frost free duplex 375 litros 11 UN 03 Fogão 4 bocas com forno autolimpante 13 UN 04 Cooktop voltagem 127/220V 15 UN 05 Frigobar retrô 76 litros 110V 17 UN 10 Ventilador de teto sem lâmpada', {}],
  ['os centavos do preco colados no nome ("R$ 744,36 COLCHAO")',
    [it(24, 4, 'Cortador de grama motorizado a gasolina'), it(25, 1, 'Soprador de folhas costal, com motor'), it(27, 2, 'Colchão de solteiro, D33, em espuma'), it(28, 2, 'Bebedouro de coluna com refrigeração')],
    'UN 4 R$ 3,03 R$ 12,12 Cortador de grama motorizado a gasolina UN 1 R$ 3.433,33 R$ 3.433,33 Soprador de folhas costal, com motor UN 2 R$ 372,18 R$ 744,36 Colchão de solteiro, D33, em espuma UN 2 R$ 20,00 R$ 40,40 Bebedouro de coluna com refrigeração', {}],
  ['o termo numera sem as cotas, mas a relacao do edital traz o numero do PNCP ("3 ITEM EXCLUSIVO")',
    [it(3, 30, 'Balança digital eletrônica de mesa'), it(4, 20, 'Batedeira planetária industrial de 12 litros'), it(5, 7, 'Bebedouro de água industrial 100 litros'), it(6, 8, 'Buffet térmico quente 6 cubas')],
    '2 Balança digital eletrônica de mesa 3 Batedeira planetária industrial de 12 litros 4 Bebedouro de água industrial 100 litros 5 Buffet térmico quente 6 cubas '
    + '3 ITEM EXCLUSIVO Balança digital eletrônica de mesa 4 ITEM EXCLUSIVO Batedeira planetária industrial de 12 litros 5 ITEM EXCLUSIVO Bebedouro de água industrial 100 litros 6 ITEM EXCLUSIVO Buffet térmico quente 6 cubas', {}],
  ['um numero solto diferente no meio de uma tabela igual a do PNCP',
    [1, 2, 3, 4, 5, 6].map(n => it(n, 50 + n, `Produto ${'abcdef'[n - 1]} de aço inoxidável escovado`)),
    [1, 2, 3, 4, 5, 6].map(n => `${n === 4 ? '' : n} ${n === 4 ? '4 a' : ''} Produto ${'abcdef'[n - 1]} de aço inoxidável escovado`).join(' ').replace('4 a', 'classe 4'), {}],
];
let erros = 0;
for (const [nome, itens, texto, quer] of CASOS) {
  const deu = JSON.stringify(Object.fromEntries([...numerosNoEdital(itens, texto)].sort((a, b) => a[0] - b[0])));
  if (deu !== JSON.stringify(quer)) { erros++; console.log(`FALHOU ${nome}\n  veio ${deu}\n  quer ${JSON.stringify(quer)}`); }
}
console.log(`${CASOS.length - erros} de ${CASOS.length} corretos`);
process.exit(erros ? 1 : 0);
