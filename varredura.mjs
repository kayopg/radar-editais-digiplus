// Radar de Editais Digiplus — varredura do PNCP e geração dos dados do artifact.
// Uso: node varredura.mjs            -> grava dados-YYYY-MM-DD.json e imprime as estatísticas
// Requer Node 18+ (fetch global). Roda direto na máquina; não precisa do navegador.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { textoDasPaginas, textoUtil } from './paginas-uteis.mjs';
import { analisaExigencias } from './exigencias.mjs';
import { devedorDe } from './devedores.mjs';
import { linkDoPortal, ehComprasGov, montaLinkComprasGov } from './participar.mjs';
import { portalOk, plataformaDoEdital, linkDaCasa } from './plataforma.mjs';
import { criaVetoItem, criaPosicaoDoTermo, OBJ_CONDICIONAL, OBJ_INSTALADOS, instalavel, amassadeiraRapida, chaleiraDeFogao, lavaLoucas, criaCotaNaUf, MO_NA_FRENTE, batedeiraPlanetariaIndustrial, ehProdutoMedico, documentoSanitario } from './veto-item.mjs';
import { limpaTextoPncp } from './texto-pncp.mjs';
import { escolheEdital, daListaDoPncp, medidaPeloPncp } from './versao-do-edital.mjs';
import { daListaAnterior } from './da-lista-anterior.mjs';

// fileURLToPath e nao o pathname cru: o import.meta.url vem percent-encoded,
// entao uma pasta de usuario com acento no nome virava Usu%C3%A1rio e o
// require nao achava nada. So aparece fora do Actions, onde o caminho e ASCII.
const DIR = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- parâmetros
// Termos de busca. Os 32 primeiros sao os originais; os 8 do fim entraram em
// 01/09/2026, da lista de produtos que a Digiplus de fato trabalha. Tres deles
// — ventilador, aquecedor de agua e purificador de ar — ja tinham categoria mas
// nao eram BUSCADOS: so apareciam de carona quando o edital tambem citava um
// termo antigo, entao edital so de ventilador nunca era encontrado.
const TERMOS = ["eletrodomesticos","eletroportateis","refrigerador","geladeira","freezer","frigobar","fogao industrial","fogao","forno industrial","forno eletrico","microondas","cooktop","liquidificador industrial","liquidificador","batedeira planetaria","cafeteira","chaleira eletrica","jarra eletrica","sanduicheira","grill eletrico","fritadeira","lavadora de roupas","maquina de lavar roupas","secadora de roupas","bebedouro","purificador de agua","camara fria","expositor refrigerado","ar condicionado","climatizador","cortina de ar","equipamentos de cozinha",
// acrescentados em 01/09/2026
// "balcao termico" saiu da busca em 24/09/2026 junto com a categoria; o
// "buffet termico", que o usuario manteve, continua trazendo o mesmo movel.
"ventilador","purificador de ar","gerador de energia","aquecedor de agua","refresqueira","buffet termico","cafeteira expresso",
// segunda leva da lista da Digiplus, 01/09/2026. "coifa" e "exaustor" voltam:
// tinham saido nesta mesma data, antes de a coifa industrial ser confirmada.
"coifa","exaustor","balanca","lousa digital","geladeira industrial","climatizador industrial",
// 18/09/2026, da auditoria com todos os itens do dia: edital so de gerador a
// gasolina (Indaiatuba/SP) ou so de umidificador de ar (Dracena/SP) nao casava
// com nenhum termo, e extrator de suco nao tinha nem categoria.
"gerador a gasolina","gerador a diesel","grupo gerador","umidificador","extrator de suco",
// 14/10/2026: a Digiplus cota (usuario, "adicione na lista de itens tambem,
// picador de batata (cabrita) e buffet eletrico (mesmo que buffet termico)")
"buffet eletrico","picador de batata","cortador de batata","cabrita",
// 08/10/2026: a lavadora de alta pressao voltou ao radar, e edital so de
// lava-jato (material de limpeza, de garagem) nao casava com termo nenhum.
"lavadora de alta pressao",
// 15/10/2026: a mesa inox entrou (usuario, "Mesa Inox agora e um item que cotamos
// tambem")
"mesa inox","mesa aco inox",
// 16/11/2026: a mesa inox voltou e a estante inox entrou (usuario, "pode adicionar Mesa Inox e
// Estante Inox nos itens que cotamos")
"estante inox","estante aco inox","estante de aco inox","estante em aco inox",
// 28/10/2026: mobilidade (usuario, "tambem estamos cotando agora: Muletas. Andador.
// Cadeira de rodas. Cadeira de Banho")
"muleta","andador","cadeira de rodas","cadeira de banho",
// 28/10/2026: a despolpadeira de frutas (usuario, "despoupadeira tambem"). A camara
// frigorifica entrou no mesmo dia e saiu em 04/11/2026 ("camara fria nao cotamos")
"despolpadeira"];
// DF entrou em 05/10/2026 e MT saiu em 06/10/2026 ("MT nao cotamos mais nada").
// Fora de RS, SC e PR cada UF tem as suas linhas de produto (LINHAS_DA_UF, no
// veto-item.mjs). O veta-pelo-descritivo.mjs le esta lista e tira da lista ja
// publicada o edital de UF que sair dela.
// MS, GO e DF sairam em 30/10/2026 (usuario: "Mato grosso do sul pode remover dos
// estados que cotamos", "pode retirar goias tambem" e "distrito federal sai tambem").
// MG saiu em 19/11/2026 (usuario: "pode retirar MG").
const UFS = ["PR","RS","SP","SC"];
// OS ESTADOS QUE SAIRAM, so para a BATEDEIRA PLANETARIA INDUSTRIAL, num topico
// separado da lista (usuario, 30/11/2026: "Lembra aqueles estados que antes a
// gente cotava e agora nao mais? entao, coloque eles de volta, porem APENAS
// batedeiras planetarias industriais, APENAS esse produto" e "crie um topico
// separado para buscar apenas por essas batedeiras"). Busca propria, com os termos
// de TERMOS_BATEDEIRA; do edital so entra a batedeira (batedeiraPlanetariaIndustrial,
// no veto-item.mjs), e ele vai para a lista marcado com o topico "batedeira"
// (coluna 24 do docs/dados.json), que o site mostra numa aba a parte. O
// veta-pelo-descritivo.mjs e o publicar.mjs leem esta lista daqui.
// Desde 02/12/2026 TODOS os estados fora de UFS (usuario: "nos demais estados do
// brasil, mostre apenas as batedeiras planetarias industriais"); antes, so os cinco
// que tinham saido (MG, MS, GO, DF e MT).
const UFS_BATEDEIRA = ["AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","RJ","RN","RO","RR","SE","TO"];
// A busca do PNCP pela palavra acha o edital pelos ITENS, e nao so pelo objeto:
// em MG, os 27 editais de 01/12/2026 com "batedeira" tinham objeto generico
// ("material permanente", "mobiliario e equipamentos escolares"). Por isso basta a
// palavra — os 17 termos de cozinha de 30/11 viraram dois, e com 23 estados.
const TERMOS_BATEDEIRA = ["batedeira","batedeiras"];

const CAT = [
  // O balcao saiu em 24/09/2026, a pedido do usuario: nem o refrigerado nem o
  // termico. O "Balcao Conservacao Alimento ... componentes: pasta fria", nome
  // do catalogo do PNCP para o balcao refrigerado, sai junto.
  ["RF",["refrigerador","geladeira","frigobar","freezer","congelador","conservadora","camara fria","camaras frias","camara frigorifica","camaras frigorificas","expositor refrigerado","cervejeira","resfriador"]],
  // "PURIFICADOR/FILTRO DE AGUA INSTALACAO: PAREDE OU BANCADA" (Pedras de Maria da Cruz/MG, 29/09/2026)
  ["BB",["bebedouro","purificador de agua","purificador/filtro de agua","refresqueira","suqueira","refresqueira industrial"]],
  // "buffet termico" fica e "balcao termico" sai, por decisao do usuario em
  // 24/09/2026 — sao o mesmo movel, e ele quis manter so o nome buffet. A
  // "pista termica" saiu na mesma resposta ("mantenha apenas buffet termico").
  // (e o "buffet eletrico", que e o mesmo movel: usuario, 14/10/2026)
  // (e o BUFFET de qualquer nome — "buffet self service", "buffet aquecido",
  // "carro termico (buffet)" —, na lista do usuario de 14/10/2026: "Buffet". O
  // movel de sala/cafe, o de madeira e o servico de buffet de evento saem — ver
  // VETO_ITEM e o item de servico no laco de itens.)
  // A chapa de grelhar carnes e o char broiler (o grelhador a gas) sairam em
  // 15/10/2026: "nem chapa para grelhar carnes" (usuario). A chapa entrava pela
  // "fritadeira" do catalogo "Chapa Assadeira/Fritadeira" (Florianopolis/SC, edital
  // 377, item 20): sai pelo VETO_ITEM, so na frente do produto.
  ["CC",["fogao","forno","microondas","micro-ondas","micro ondas","cooktop","fritadeira","salamandra","caldeirao","panela eletrica","churrasqueira","buffet","banho maria","banho-maria"]],
  // PR e EP viraram uma so em 23/09/2026, a pedido do usuario: na pagina as
  // duas eram "Para preparar" e "Para o dia a dia", e ele preferiu um rotulo
  // unico, "Eletrodomesticos". Masseira e amassadeira sairam na mesma conversa, e
  // voltaram em 05/10/2026: "amassadeira industrial pode deixar tambem, e um
  // produto que cotamos". A masseira nao ("masseira nao cotamos, apenas
  // amassadeira industrial lenta/semi rapida", no mesmo dia): fica no VETO_ITEM,
  // e a amassadeira rapida sai pelo amassadeiraRapida do veto-item.mjs.
  // O aspirador de po (e o de po e agua) saiu em 13/11/2026 (usuario: "retire
  // aspirador de po dos itens que cotamos"): os nomes sairam daqui e da busca, e
  // ele e veto (VETO_ITEM).
  // "processador industrial" (28/09/2026): "PROCESSADOR INDUSTRIAL DE ALIMENTOS
  // BM 116-NR + DISCO DE CORTE 8MM" (Minacu/GO, R$ 5.715) nao casava com
  // "processador de alimentos" por causa do "industrial" no meio; o produto so
  // era achado depois, em "fatiador", e o "disco" do acessorio incluso — que
  // veta quando vem antes do produto — tirava o item.
  ["PR",["liquidificador","batedeira","amassadeira","processador de alimentos","processador alimentos","preparador de alimentos","processador industrial","mini processador","multiprocessador","espremedor","moedor","cortador de frios","fatiador","descascador",
    // 18/09/2026: nomes que o PNCP usa e a tabela nao tinha. Mixer so com
    // complemento de cozinha: "mixer" solto e tambem a mesa de som.
    // "EXTRATOR SUCO; MATERIAL: ACO INOX" (Minacu/GO, item 29): o catalogo sem o "de"
    "extrator de suco","extrator suco","centrifuga de fruta","centrifuga de alimento","centrifuga de suco",
    // e o catalogo "Aparelho Extracao Suco tipo: industrial, capacidade: 120"
    // (Bento Goncalves/RS, edital 442, item 49, 14/10/2026: "extrator de sucos
    // cotamos")
    "extracao suco","extracao de suco",
    "mixer de alimento","mixer de mao","mixer 2 em 1","mixer 3 em 1","mixer eletrico","mixer portatil",
    "mixer vertical","mixer profissional","mixer com lamina","mixer com haste",
    // Cortador de legumes: a Digiplus cota (usuario, 08/10/2026). O de mesa,
    // com tripe, de Porto Alegre/RS (200 un a R$ 213,80) ia para "Demais itens".
    // O fatiador pequeno de mao ja entrava por "fatiador" e o piso o tira.
    "cortador de legumes","cortador de legume","cortador legumes","cortador de vegetais","cortador de frutas e legumes",
    // O picador de batata, a "cabrita": a Digiplus cota (usuario, 14/10/2026).
    // O catalogo escreve sem o "de" ("Picador Batata"), e os editais chamam de
    // "CORTADOR E PICADOR DE LEGUMES INDUSTRIAL(CABRITA)" (Bombinhas/SC),
    // "CABRITA (CORTADOR DE LEGUMES MANUAL)" (Camboriu/SC) e "CABRITA/CORTADOR
    // OU PICADOR DE MESA" (Iguaracu/PR). A "carne de cabrita/cabrito" da
    // merenda sai pela VETO_ITEM.
    "picador de batata","picador de batatas","picador batata","cortador de batata","cortador de batatas","cortador batata",
    "picador de legumes","picador de legume","picador legumes","cortador e picador","cabrita",
    "cafeteira","chaleira","jarra eletrica","sanduicheira","torradeira","air fryer","airfryer","grill eletrico","grill",
    // Maquina de waffle: a Digiplus cota (usuario, 28/09/2026). Pelo nome do
    // APARELHO, e nao "waffle" solto, que pegaria o biscoito da merenda.
    "maquina de waffle","maquina de fazer waffle","maquina para waffle","maquina waffle","maquina de waffles","waffleira","wafleira",
    // a despolpadeira de frutas (usuario, 28/10/2026: "despoupadeira tambem")
    "despolpadeira","despolpadora"]],
  // O catalogo do PNCP chama a maquina de lavar de "Maquina Lavar Roupa", SEM o
  // "de", e a secadora de "Maquina Secar Roupa" — e a tabela so tinha "maquina
  // de lavar" e "lavadora de roupa". Na lista de 28/09/2026 ficaram fora onze
  // aparelhos de editais que ja estavam no radar por outros itens (Congonhal/MG,
  // Cocalzinho/GO, Caxias do Sul/RS, Pinhal de Sao Bento/PR, Bela Vista do
  // Paraiso/PR, Renascenca/PR...), fora os editais que so compravam isso e nem
  // chegavam. "Lavadora automatica/semiautomatica" e o jeito da prefeitura de
  // escrever o mesmo. A de piso continua vetada (VETO_ITEM).
  // (e "Lavadora, de roupas, 15 kg", com a virgula do cadastro da Prefeitura de
  // Curitiba, SGP 71.01.12.58847-6: dispensa 120, item 3, 28/10/2026)
  // (a "lavadora extratora" saiu daqui em 11/11/2026: e veto, ver o VETO_ITEM)
  ["LV",["lavadora de roupa","lavadora, de roupa","maquina de lavar","secadora","lava e seca","lava-e-seca","centrifuga de roupa","calandra","tanquinho",
    "maquina lavar","maquina secar","maquina lavadora","lavadora automatica","lavadora semiautomatica","lavadora semi automatica","lavadora semi-automatica",
    // "Lavadoura", com o "u", e como o usuario escreve (lista de 14/10/2026) e
    // como algumas prefeituras escrevem tambem (ver o lava-jato abaixo).
    "lavadoura de roupa","lavadoura automatica","lavadoura semiautomatica","lavadoura semi automatica",
    // A lavadora de louca saiu em 14/10/2026 (usuario: "maquina de lavar loucas
    // industrial e item que nao cotamos" e "lavadora de loucas tambem nao
    // cotamos"): os nomes sairam da tabela, e a "Maquina Lavar Loucas" do
    // catalogo, que entra pelo "maquina lavar", sai pelo lavaLoucas do veto-item.mjs.
    // Lavadora de alta pressao, o lava-jato: a Digiplus cota (usuario,
    // 08/10/2026; tinha saido em 28/09). O prefixo "pres" cobre o "PRESAO"
    // escrito assim (Cerro Grande do Sul/RS, Cocalzinho/GO); "lavadoura" e
    // como Assis Chateaubriand/PR escreve, e "lavadora jato" como Birigui/SP.
    "lavadora de alta pres","lavadora alta pres","lavadoura de alta pres","lavadora jato","lavadora de pressao",
    "lava-jato","lava jato","lavajato","hidrolavadora"]],
  // "Cortina Ar material: metal e plastico, comprimento: 120..." e "CORTINA AR,
  // MATERIAL: CAIXA METALICA" sao o nome do catalogo do PNCP, sem o "de" (como
  // a "Maquina Lavar Roupa"), e "CORTINAS DE AR PARA PORTAS" vem no plural: as
  // tres cortinas do IFFar de Santa Maria/RS (itens 25 a 27), a de Mariopolis/PR,
  // as duas de Minacu/GO e as tres de Iguaracu/PR ficavam fora (29/09/2026). Com
  // o espaco ou a virgula depois do "ar", para nao pegar "cortina articulada".
  ["CL",["ar-condicionado","ar condicionado","arcondicionado","condicionador de ar","split","climatizador","cortina de ar","cortinas de ar","cortina ar ","cortina ar,","cortinas ar ","ventilador","umidificador","purificador de ar"]],
  // O desumidificador saiu em 15/10/2026 ("desumidificador de ar tambem nao
  // cotamos"). Como o "umidificador" acima esta dentro da palavra, ele sai pelo
  // VETO_ITEM, so na frente do produto: "Ar condicionado ... funcao desumidificador"
  // continua ar-condicionado.
  // CX (coifa, exaustor, depurador) saiu em 23/09/2026: o usuario nao cota
  // nenhum deles. Tinha voltado em 01/09 so com coifa industrial e exaustores.
  // A COIFA voltou em 14/10/2026 (usuario, na lista dos produtos que cotamos:
  // "Coifas"); exaustor e depurador continuam fora.
  ["CX",["coifa"]],
  // BL (balancas) saiu em 23/09/2026 ("nao cotam balanca") e VOLTOU em
  // 14/10/2026: "Balancas tambem cotamos". Com os mesmos termos e o mesmo veto
  // da balanca de pesar gente, de bebe e de laboratorio (VETO_BL_MEDICA), que
  // foram decisoes do usuario antes de a categoria sair. Linha so de RS, SC e
  // PR (LINHAS_DA_UF, veto-item.mjs).
  // SUSPENSA em 30/10/2026 (CATEGORIAS_SUSPENSAS, abaixo).
  ["BL",["balanca","balanca comercial","balanca industrial","balanca digital","balanca de plataforma","balanca eletronica"]],
  // MI (mesa inox) entrou em 15/10/2026: "Mesa Inox agora e um item que cotamos
  // tambem". A categoria nao sai destes termos, e sim de a descricao COMECAR por
  // "mesa" e falar em inox logo adiante (criaPosicaoDoTermo, veto-item.mjs): o
  // PNCP escreve "MESA DE TRABALHO AÇO INOX", "Mesa Manipulação / Preparação
  // Alimentos material tampo: aço inoxidável", "Mesa, Material:Aço Inoxidável",
  // e o "inox" solto tambem vem no garfo, na faca e na colher DE MESA, na
  // autoclave e na balanca "de mesa" e no fogao "com mesa inox". Os termos
  // ficam para o objeto da compra (vetoDoObjeto). Linha de RS, SC e PR
  // (LINHAS_DA_UF, veto-item.mjs). A mesa de hospital, de clinica e de
  // laboratorio sai pelo VETO_MI.
  // SUSPENSA em 04/11/2026 e de volta em 16/11/2026, junto com a ESTANTE inox (usuario: "pode
  // adicionar Mesa Inox e Estante Inox nos itens que cotamos"), que entra pela mesma regra: a
  // descricao que comeca por "estante" e fala em inox logo adiante (MESA_NA_FRENTE, veto-item.mjs).
  ["MI",["mesa inox","mesa de inox","mesa em inox","mesa aco inox","mesa de aco inox","mesa em aco inox",
    "estante inox","estante de inox","estante em inox","estante aco inox","estante de aco inox","estante em aco inox"]],
  // MO (mobilidade) entrou em 28/10/2026: "tambem estamos cotando agora: Muletas.
  // Andador. Cadeira de rodas. Cadeira de Banho". Com a grafia do catalogo do PNCP,
  // que tira a preposicao ("Cadeira Rodas material: aço", "Cadeira Banho"). O item
  // tem de COMECAR pelo produto (MO_NA_FRENTE): "Almofada para cadeira de rodas",
  // "Mesa acessível para cadeira de rodas" e "Plataforma elevatória para cadeira
  // de rodas" so citam a cadeira.
  ["MO",["muleta","andador","cadeira de roda","cadeiras de roda","cadeira roda","cadeira de banho","cadeiras de banho","cadeira para banho","cadeira banho"]],
  ["LD",["lousa digital","lousa interativa","lousa eletronica","quadro interativo","painel interativo","tela interativa"]],
  // GE entrou em 01/09/2026: gerador nao e climatizacao nem cozinha, e virava
  // "Outros" — categoria que a pagina mostra como se fosse sobra.
  // GE saiu inteira em 24/09/2026: primeiro sairam o grupo gerador e o
  // motogerador, e depois o usuario tirou tambem o portatil — nao cota gerador
  // nenhum. Os nomes ficam no VETO_ITEM, porque um gerador ainda pode entrar
  // pela palavra de OUTRA categoria ("com ventilador de arrefecimento").
  // AQ (aquecedor de agua, boiler, aquecedor solar) saiu em 23/09/2026: o
  // usuario nao cota aquecimento de agua. O aquecedor de AMBIENTE continua, em
  // "Outros", pelo "aquecedor" solto da linha de baixo.
  ["OT",["aquecedor"]],
];

// 5.4 - piso por PRODUTO, unico para todas as categorias (decisao do usuario em
// 31/08/2026). Antes havia nove pisos por categoria, e o de Climatizacao (R$ 400)
// fora calibrado para ar-condicionado: derrubava ventilador de verdade junto -
// "Ventilador de coluna, 20 un, R$ 244,59" no edital 163/2026 de Gravatai/RS.
// Quem decide se o edital vale a viagem e o PISO_EDITAL, nao este.
const PISO_ITEM = 150;

// 5.4b - produtos que a Digiplus cota mesmo baratos (decisao do usuario em
// 01/09/2026). Chaleira eletrica de 1,7 L sai por R$ 73 e e produto de linha; o
// piso de R$ 150 estava derrubando 15 itens assim. Chaleira de aluminio de
// fogao continua fora, porque nao casa com "eletrica" nem "industrial" — e
// panela, nao eletrodomestico. Quem decide se o edital vale a viagem continua
// sendo o PISO_EDITAL, nao este.
// Sanduicheira e grill tambem (decisao do usuario em 22/09/2026). A maquina de
// waffle entrou junto com a categoria (28/09/2026): e o mesmo aparelho de chapa
// da sanduicheira, e a domestica sai por menos de R$ 150.
// O cooktop nao: o usuario pediu a isencao e voltou atras no mesmo dia
// (30/09/2026) — o piso fica, e o cooktop barato aparece com o preco em "Demais
// itens do edital", no resumo.
// A muleta tambem (28/10/2026, na entrada da categoria MO): o par sai por menos de
// R$ 150 e e produto da linha nova. E o andador, que sai por R$ 120 a R$ 145 no
// catalogo (Herveiras/RS, Florianopolis/SC, Palmeira das Missoes/RS, 28/10/2026).
// E a jarra eletrica, que e a mesma chaleira: "CHALEIRA OU JARRA ELETRICA" de 20 un a R$ 57,53
// (Cachoeira do Sul/RS, edital 155, item 11; usuario, 16/11/2026: "jarra eletrica ficou de fora").
const SEM_PISO = ['chaleira eletrica','jarra eletrica','chaleira industrial','cafeteira','sanduicheira','grill','waffle','wafleira','muleta','andador'];

// 5.4c - volume salva o item de preco quase no piso (decisao do usuario em
// 18/09/2026): acima de R$ 140 e com mais de 10 unidades, o item fica. A
// auditoria do dia mostrou o piso derrubando sanduicheira, liquidificador
// domestico, batedeira e aquecedor de ambiente de R$ 140 a R$ 149.
// E acima de R$ 100 com mais de 25 unidades (usuario, 08/10/2026: "itens
// pequenos (acima de 100 reais) acima de 25 itens, pode manter nos editais") —
// o liquidificador domestico de 280 unidades a R$ 136,78 de Porto Alegre/RS e o
// de 50 a R$ 116,66 de Novo Hamburgo/RS. A chaleira de aluminio que o piso
// segurava sai agora pelo chaleiraDeFogao do veto-item.mjs.
const PISO_VOLUME = [[140, 10], [100, 25]];   // [preco acima de, unidades acima de]
const salvoPeloVolume = (v, q) => PISO_VOLUME.some(([p, n]) => v > p && q > n);

// 5.4d - fora de RS e SC, o item de R$ 150 a R$ 300 so entra com pelo menos 10 unidades
// (usuario, 30/10/2026: "produtos fora de SC e RS, que sejam entre 150 e 250 reais,
// coloque apenas quando for acima de 10 unidades", e logo depois, "corrigindo, a
// quantidade minima de 10, se aplica para produtos entre 150 e 300 reais").
// [de, ate, unidades no minimo]. O veta-pelo-descritivo.mjs le a mesma faixa e aplica na
// lista ja publicada.
// Desde 03/11/2026 a faixa comeca no primeiro centavo: o item sem piso (muleta, andador,
// cafeteira, sanduicheira, chaleira) abaixo de R$ 150 tambem so entra com 10 unidades fora
// de RS e SC (usuario, perguntado se valia para eles: "sim"). O valor zero (sigiloso) fica.
const FAIXA_SO_COM_VOLUME = [0.01, 300, 10];
const UFS_SEM_FAIXA = ['RS', 'SC'];
const foraDaFaixa = (uf, v, q) => !UFS_SEM_FAIXA.includes(uf) && v >= FAIXA_SO_COM_VOLUME[0] && v <= FAIXA_SO_COM_VOLUME[1] && q < FAIXA_SO_COM_VOLUME[2];

// 5.6 - piso do edital inteiro. Compra de troco (uma chaleira, um liquidificador)
// nao vale a viagem. Valor ZERO e orcamento sigiloso e fica: nao se sabe o tamanho,
// e pode ser grande (decisao do usuario em 31/08/2026).
const PISO_EDITAL = 4000;
// e o do topico das batedeiras planetarias industriais de UFS_BATEDEIRA, que conta
// so as batedeiras do edital (usuario, 30/11/2026: "para esse topico, coloque o
// piso de R$6000,00 por edital"). O sigiloso fica, como no resto.
const PISO_EDITAL_BATEDEIRA = 6000;

// 5.7 - categorias SUSPENSAS: continuam sendo reconhecidas (termos, vetos, linhas por
// UF), mas o item nao entra na lista — e o valor dele conta para o piso do edital, para
// que so ele saia, e nao o edital com os outros itens que se cotam. As balancas desde
// 30/10/2026 (usuario: "pode retirar as balancas por enquanto, pois como estamos sem
// fornecedor, nao vamos cotar temporariamente"; e logo depois, quando a dispensa 120 de
// Curitiba/PR saiu inteira, com a lavadora e o liquidificador, por ficar abaixo do piso:
// "itens que cotamos tambem foram retirados, como maquina de lavar roupas"). Para voltar
// a cotar, tirar a categoria daqui. As mesas inox desde 04/11/2026 (usuario, ao ver
// Gravatai/RS, edital 251, com so a mesa auxiliar inox: "a gente nao esta cotando mesa
// inox lembra"; perguntado se era so a hospitalar: "nenhuma mesa inox"), e de volta em
// 16/11/2026 ("pode adicionar Mesa Inox e Estante Inox nos itens que cotamos").
// DESDE 02/12/2026 O VALOR SUSPENSO NAO CONTA MAIS NO PISO: o piso e so dos itens que se
// cotam. Muliterno/RS (edital 012) entrou com um aquecedor de R$ 500 porque a balanca
// antropometrica de R$ 4.550 somava (usuario: "o teto de 4mil ainda segue"; perguntado,
// escolheu "So itens que cotamos", sabendo que o caso da dispensa 120 de Curitiba sairia).
const CATEGORIAS_SUSPENSAS = ['BL'];

// 5.0 — modalidade. Ids conferidos na API em 31/08/2026:
//   1 Leilao-Eletronico | 4 Concorrencia-Eletronica | 6 Pregao-Eletronico
//   7 Pregao-Presencial | 8 Dispensa | 12 Credenciamento | 13 Leilao-Presencial
// Fora da lista some tudo: leilao (que trazia veiculo sucateado), credenciamento
// e concorrencia. O PNCP nao separa dispensa eletronica de presencial: id 8 e uma so.
const MOD_OK = new Set([6, 8]);
const MOD_PRESENCIAL = 7;
const UF_PRESENCIAL = new Set(['RS', 'SC']);   // pregao presencial so nesses dois

// 5.0b — tipo de orgao. Regra: tudo que e do municipio (prefeitura, camara,
// fundo, autarquia) mais instituicoes de ensino e de saude de qualquer esfera.
// O campo esfera_nome do PNCP resolve o municipio inteiro sem depender do nome;
// para estadual/federal a classificacao e por nome do orgao + da unidade.
const ENSINO = ['universidade','faculdade','instituto federal','centro universitario',
  'escola','colegio','cefet','educacao','educacional','ensino','campus','fundepar'];
const SAUDE = ['hospital','saude','santa casa','hemocentro','hemonucleo','maternidade',
  'pronto socorro','pronto-socorro','odontoclinica','ezequiel dias'];
// Militar e policia saem mesmo quando o nome casaria com saude (decisao do usuario
// em 31/08/2026: hospital militar tambem fica de fora).
const VETO_ORGAO = ['comando do exercito','comando da marinha','comando da aeronautica',
  'exercito brasileiro','ministerio da defesa','policia militar','policia civil',
  'policia rodoviaria','corpo de bombeiros','batalhao','quartel','hospital militar',
  // e as policias que vem debaixo de um ministerio, agora que ministerio entra no
  // DF: "MINISTERIO DA JUSTICA E SEGURANCA PUBLICA | MJ-DPRF-DEPART.DE
  // POL.RODOVIARIA FEDERAL/DF" (06/10/2026)
  'policia federal','policia penal','pol.rodoviaria','pol. rodoviaria','dprf','forca nacional',
  // e os nomes abreviados das unidades da Secretaria da Seguranca Publica de
  // SP, que entraram com as secretarias de estado (06/10/2026): "ESP-DELEG.SECC.
  // POLICIA DE DIADEMA", "ESP-COM.POLIC.AREA METROP-4", "ESP-COMANDO DE
  // POLICIAMENTO DO INTER-9", "ESP-9. GRUPAMENTO DE BOMBEIROS (9.GB)"
  'policia','polic.','bombeiro','deleg.','delegacia',
  // e o sistema prisional (usuario, 06/10/2026: "penitenciarias de SP saem"):
  // "SAO PAULO SECRETARIA DA ADMINISTRACAO PENITENCIARIA", com as unidades
  // "ESP-PENIT. FEMININA DE GUARIBA" e "ESP-PENITENCIARIA DE ITATINGA"
  'penitenci','penit.','prisional','presidio',
  // e as estatais das Forcas Armadas, agora que estatal entra no DF
  'material belico','imbel','emgepron','amazul'];

// No DF entram tambem os CONSELHOS, o SENADO e os MINISTERIOS (usuario,
// 06/10/2026: "Conselhos, Senado e Ministerios pode incluir"), que la sao a maior
// parte das compras: "CONSELHO REGIONAL DE ADMINISTRACAO DO DF" (mobiliario e
// ar-condicionado), "SENADO FEDERAL", "MINISTERIO DO MEIO AMBIENTE". O militar
// continua fora pelo VETO_ORGAO acima ("MINISTERIO DA DEFESA", "COMANDO DO
// EXERCITO"). No mesmo dia, "Camara e estatais entram": a Camara dos Deputados e
// a Camara Legislativa do DF, e as empresas publicas e de economia mista, pelo
// nome — "EMPRESA BRASILEIRA DE CORREIOS E TELEGRAFOS", "COMPANHIA DE DESENV. DO
// VALE DO SAO FRANCISCO", "ALADA - EMPRESA DE PROJETOS AEROESPACIAIS DO BRASIL
// S.A", "SERVICO FEDERAL DE PROCESSAMENTO DE DADOS (SERPRO)". O Banco Central
// (autarquia) e as agencias reguladoras continuam fora.
const FEDERAIS_DO_DF = ['conselho', 'senado federal', 'ministerio', 'camara dos deputados', 'camara legislativa'];
const ESTATAL = /(?:^|[^a-z])(?:empresa|companhia|cia)(?![a-z])|(?:^|[^a-z])s(?:\.\s?|\s?\/\s?)a(?![a-z])|serpro|dataprev|caixa economica|banco do brasil|banco de brasilia|petrobras|petroleo brasileiro|eletrobras|eletronorte|casa da moeda|conab|embrapa|infraero|codevasf|novacap|caesb|terracap|hemobras|correios|telebras/;

// Tribunais de qualquer esfera e secretarias de estado entraram em 05/10/2026, a
// pedido do usuario ("pode adicionar secretarias de estado e tribunais"). No PNCP
// o tribunal vem como "TRIBUNAL DE JUSTICA DO ESTADO DO RIO G.DO SUL" (orgao "RIO
// GRANDE DO SUL PODER JUDICIARIO") ou "TRIBUNAL REGIONAL FEDERAL DA 4 REGIAO", e a
// secretaria com esfera Estadual e "SECRETARIA" no nome do orgao ou da unidade.
// A secretaria de seguranca entra, mas as policias dela continuam no VETO_ORGAO.
const TRIBUNAL = ['tribunal','poder judiciario','justica federal','justica do trabalho',
  'justica eleitoral','justica militar'];
const ESFERA_ESTADUAL = /estadual|distrital/;

function orgaoOk(o) {
  const txt = norm((o.orgao_nome || '') + ' ' + (o.unidade_nome || ''));
  if (VETO_ORGAO.some(v => txt.includes(v))) return false;
  if (norm(o.esfera_nome) === 'municipal') return true;            // prefeitura, camara, autarquia
  if (TRIBUNAL.some(v => txt.includes(v))) return true;
  if (ESFERA_ESTADUAL.test(norm(o.esfera_nome)) && txt.includes('secretaria')) return true;
  if (o.uf === 'DF' && (FEDERAIS_DO_DF.some(v => txt.includes(v)) || ESTATAL.test(txt))) return true;
  return ENSINO.some(v => txt.includes(v)) || SAUDE.some(v => txt.includes(v));
}


// 5.8 — portal de origem (decisao do usuario em 02/09/2026). A Digiplus so
// disputa em seis portais; edital publicado por outro sistema fica de fora.
//
// Todo portal e obrigado a publicar no PNCP desde a Lei 14.133, entao o Radar
// ja via todos — o campo usuarioNome e o registro de QUEM publicou. A maioria
// dos editais nao vem de bolsa de licitacao e sim do ERP da prefeitura
// (ECustomize, Megasoft, IPM, Elotech), e esses agora saem.
//
// O nome vem por extenso e varia ("BLL Compras", "Bolsa Nacional De Compras -
// BNC"), por isso a comparacao e por trecho e nao por igualdade.
// A lista e a comparacao moram em plataforma.mjs, junto com a leitura da
// plataforma escrita no edital.


// A API de consulta e outra: tem o portal, mas com cota curta — seis requisicoes
// em paralelo derrubam tudo por 30 s. Por isso roda serializada, e so sobre a
// lista final (uns 250), nao sobre os 1500 candidatos.
// Toda chamada tem prazo. Sem ele, a consulta que trava espera os 5 min do
// Node a cada tentativa: em 21/09/2026 a API de consulta ficou fora do ar, a
// etapa dos portais levou 4h45 na maquina local e o job do GitHub (teto de
// 300 min) morreu nela sem publicar.
const PRAZO_CONSULTA = 20000, PRAZO_ARQUIVO = 120000;
async function buscaPortal(e) {
  const [c, a, s] = e.path.split('/');
  for (let t = 0; t < 5; t++) {
    try {
      const r = await fetch(`https://pncp.gov.br/api/consulta/v1/orgaos/${c}/compras/${a}/${s}`, { signal: AbortSignal.timeout(PRAZO_CONSULTA) });
      if (r.status === 429) { await new Promise(x => setTimeout(x, 35000)); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      // O endereco do edital DENTRO do portal, para o botao "Participar" da
      // pagina: no Compras.gov.br e o acompanhamento da compra, na BLL e na
      // BNC a pagina do processo, onde o fornecedor entra na disputa.
      e.link = linkDoPortal(j.linkSistemaOrigem);
      // Sem link no PNCP, o do Compras.gov.br e montado (ver participar.mjs).
      if (!e.link && ehComprasGov(j.usuarioNome)) {
        e.link = montaLinkComprasGov({ uasg: (j.unidadeOrgao && j.unidadeOrgao.codigoUnidade) || e.uasg,
          modId: j.modalidadeId || e.modId, numero: j.numeroCompra || e.ed, ano: j.anoCompra });
        e.linkMontado = !!e.link;
      }
      return limpa(j.usuarioNome || '');
    } catch {
      await new Promise(x => setTimeout(x, 3000));
    }
  }
  return null;      // nao deu para saber: mantem o edital, ver nota no filtro
}

// 5.1 — serviço no item
const SERV_ITEM = ["instalacao","montagem","manutencao","higienizacao","desinstalacao","recarga de gas","limpeza de ar","mao de obra","servicos de"];
// 5.1 — serviço no objeto do edital (mais estreito: "manutenção das atividades" é praxe e não é serviço)
const SERV_OBJ = ["instalacao","montagem","mao de obra"];
// 5.1b — no RS e em SC a Digiplus instala (decisao do usuario, 17/09/2026): ali
// instalacao e montagem nao derrubam o edital. O item de servico que so instala
// (m = 'S', "instalacao de ar-condicionado") sai da lista, mas o edital fica pelos
// aparelhos. "desinstalacao" continua servico: casa com "instalacao" como texto,
// por isso o teste e por termo da lista e nao por substring. Fora dessas duas UFs
// o veto-pelo-descritivo.mjs tira tambem o aparelho que o EDITAL manda entregar
// instalado — o catalogo do PNCP quase nunca diz isso.
const UF_INSTALA = new Set(["RS","SC"]);
const SERV_INSTALA = ["instalacao","montagem"];
const servicoEm = (lista, d, uf) => lista.some(v => d.includes(v) && !(UF_INSTALA.has(uf) && SERV_INSTALA.includes(v)));
// "servicos de instalacao" e "mao de obra de instalacao" ainda sao so instalar.
const NAO_SO_INSTALA = SERV_ITEM.filter(v => !SERV_INSTALA.includes(v) && v !== "servicos de" && v !== "mao de obra");
const soInstala = (d, uf) => UF_INSTALA.has(uf) && SERV_INSTALA.some(v => d.includes(v)) && !NAO_SO_INSTALA.some(v => d.includes(v));
// 5.1b' — e a INSTALACAO DO AR-CONDICIONADO em item separado, no RS e em SC,
// entra na lista como item (usuario, 30/11/2026, Nova Roma do Sul/RS, edital
// 22: "voce nao colocou a instalacao do ar condicionado, que vinha separado, e
// como e de RS, entao cotamos"). Antes o item saia e o edital ficava so pelos
// aparelhos. So a do ar-condicionado: montagem de movel e instalacao de outra
// coisa continuam fora.
const INSTALACAO_DE_AR = /\binstalac(?:ao|oes)\b[^;]{0,80}?(?:ar[ -]?condicionad|condicionador(?:es)? de ar|\bsplit\b)/;
const instalacaoQueCotamos = (d, cat) => cat === 'CL' && INSTALACAO_DE_AR.test(d) && !/desinstalac/.test(d);
// 5.1c — no item de MATERIAL a palavra solta nao e servico (18/09/2026). A
// auditoria do dia, com todos os itens dos 2.539 candidatos, achou 46 editais
// derrubados inteiros por "de facil higienizacao" e "removivel para
// higienizacao", outros por "termostato ... para manutencao da temperatura",
// "instalacao: piso com pes", "metodos de instalacao: fixacao na parede", "kit
// completo para instalacao", "facil desmontagem" (que contem "montagem"),
// "limpeza de areas" (que contem "limpeza de ar") e "servicos de saude" —
// bebedouro, balanca, fogao, cafeteira, lavadora. No material so conta o que
// contrata servico junto com o aparelho:
//   - manutencao contratada, desinstalacao, mao de obra: derruba o edital, como
//     o item de servico;
//   - instalacao ou montagem exigida: fora do RS e de SC sai so o ITEM, como no
//     veta-pelo-descritivo.mjs (decisao do usuario, 17/09/2026 — "aparelhos que
//     solicitam instalacao pode remover"); no RS e em SC fica.
// O item de servico (m != 'M') segue como antes.
// (o "servicos de limpeza" como FINALIDADE do aparelho nao e servico: a
// lavadora de alta pressao de Porto Belo/SC tem "VAZAO ADEQUADA PARA SERVICOS DE
// LIMPEZA", e o edital inteiro — 27 itens nossos — sumia da lista desde
// 09/10/2026, quando a lavadora voltou ao radar. Achado em 14/10/2026.)
const SERVICO_NO_MATERIAL = /(?<!(?:para|em|nos|aos|nas|a)\s)servicos? de (?:manutencao|higienizacao|limpeza)|manutencao (?:preventiva|corretiva)|contrato de manutencao|desinstalacao|recarga de gas|limpeza de ar(?:-| )?condicionad|mao de obra(?! de (?:instalacao|montagem))/;
// COMO O APARELHO SE MONTA, e nao servico contratado: "cortina de ar para
// instalacao horizontal sobre portas", "INSTALACAO: PAREDE OU BANCADA",
// "instalacao no piso". Decisao do usuario em 25/09/2026: quando vem assim, o
// edital esta descrevendo o MODELO do produto — o ar-condicionado de parede, o
// split cassete, a cortina de ar horizontal —, nao pedindo que alguem instale.
//
// Vale para as duas regras abaixo: a palavra que vem DEPOIS de "instalacao"
// decide. Se for orientacao, lugar de fixacao ou tipo de aparelho, nao e
// servico.
// O LUGAR onde o aparelho se fixa, ou a orientacao dele. So isto e montagem.
const LUGAR_DE_MONTAGEM = '(?:horizontal|vertical|parede|teto|piso|bancada|mesa|janela|embutid|cassete|hi[- ]?wall|coluna|sobre|direta|fixa|compativel)';
// Depois de "com instalacao" a lista e mais larga, porque ali as preposicoes ja
// bastavam antes ("com instalacao em parede", "com instalacao de teto").
const MONTAGEM_DO_APARELHO = '(?:' + LUGAR_DE_MONTAGEM + '|em|na|no|de|tipo|a)';
const INSTALACAO_NO_MATERIAL = new RegExp(
  // "Inclui instalacao padrao completa por profissional habilitado" (Goioxim/PR, 29/09/2026)
  // "INCLUSO: INSTALACAO DO EQUIPAMENTO INCLUINDO CORTE DA PAREDE" (Assis Chateaubriand/PR, 30/09/2026)
  '(?:servicos? de |mao de obra de |incluindo (?:a )?|incluir (?:a )?|(?<!nao )inclui (?:a )?|inclus[ao]s?:? (?:a )?|inclusive (?:a )?|fornecimento e |confeccao e )(?:instalacao|montagem)'
  + '|(?:instalacao|montagem) (?:inclusa|incluida|inclusive|completa|no local|no ato)'
  + '|com (?:instalacao|montagem)(?! ' + MONTAGEM_DO_APARELHO + ')'
  + '|entregues? (?:devidamente )?instalad|devidamente instalad'
  + '|instalad[oa]s? e em (?:perfeito )?funcionamento'
  // montado conta como instalacao (usuario, 29/09/2026); "medidas do fogao
  // montado" e "diametro montado" descrevem o produto e ficam
  + '|entreg(?:ar|ue|ues|a|ado|ados) (?:(?:o|a|os|as) [a-z]+ )?(?:devidamente )?montad|devidamente montad'
  + '|fornecid[oa]s? (?:completos?,? )?montad|montad[oa]s? (?:e em (?:perfeito )?funcionamento|no local)'
  + '|(?:instalacao|montagem) (?:sera |fica |ficara )?(?:por conta|a cargo|sob responsabilidade|de responsabilidade) d');
const SERVICO_NA_FRENTE = /^(?:re|des)?(?:instalacao|montagem|manutencao|higienizacao|limpeza|recarga|reposicao|substituicao|conserto|reparo|servicos?|mao de obra|calibracao|locacao|troca de|assistencia tecnica|demolicao|remocao|retirada|desmontagem|recebimento|destinacao|coleta)(?![a-z])/;
// A descricao que ABRE com "instalacao"/"montagem" derruba o edital inteiro
// (ver o `servico = true; break` mais abaixo), entao aqui o engano custa caro:
// um item escrito "Instalacao: parede ou bancada" levaria junto a geladeira e o
// fogao do mesmo pregao. "Desinstalacao" segue sendo servico.
// Aqui NAO valem as preposicoes sozinhas: "instalacao de ar condicionado" e
// servico, e so "instalacao de parede" e montagem. Por isso o lugar tem de
// aparecer, com ou sem a preposicao na frente.
const SO_DIZ_A_MONTAGEM = new RegExp(
  '^(?:instalacao|montagem)\\s*:?\\s*(?:(?:em|na|no|de|do|da|para|tipo)\\s+)?' + LUGAR_DE_MONTAGEM + '\\b');
// "kit de instalacao" no OBJETO e acessorio, nao servico: "ar condicionado tipo
// split Hi Wall Inverter e kits de instalacao" (Jaguariuna/SP) caia inteiro.
const objetoSemKit = obj => obj.replace(/(?:kits?|materia(?:l|is)|acessorios?) (?:de|para) (?:instalacao|montagem)/g, ' ')
  // "incluindo entrega, montagem dos moveis correspondentes aos itens 15, 16 e
  // 17" (Camara de Cuiaba/MT) e montagem de movel, nao do ar-condicionado
  .replace(/montagem d[oe]s? (?:moveis|mobiliarios?)/g, ' ');
// 5.1e — objeto MISTO (moveis e eletrodomesticos) ou com instalacao
// CONDICIONAL ("caso seja aplicavel aos itens") nao cai inteiro pela instalacao
// (18/09/2026): "mobiliario, eletrodomesticos e equipamentos eletroeletronicos
// (com montagem e instalacao dos bens moveis)" (Lucelia/SP), "(climatizacao,
// hospitalares, eletronicos, eletrodomesticos) e mobiliario, com montagem,
// instalacao e testes" (Boa Esperanca/PR) levavam fogao, geladeira e lavadora
// junto. Fora do RS e de SC saem so os itens que se instalam — ar-condicionado,
// cortina de ar, coifa e exaustor, aquecedor de agua —; o resto fica.
// O OBJ_CONDICIONAL e o instalavel vem do veto-item.mjs, que o veto pelo
// descritivo tambem usa.
const objetoMisto = obj => /mobiliario|moveis/.test(obj) && /eletrodomestic|eletroportat/.test(obj);

// 5.2 — veto por objeto
const VETO_OBJ = ["veiculo","picape","caminhao","onibus","ambulancia","motociclet","automov","trator","maquinas agricolas","brinquedo","material de construcao","processamento de dados","formulas aliment","dieta enteral","generos aliment","material de limpeza","higiene e limpeza","sucata","velorio","tecidos aviamento",
// acrescentados em 09/09/2026. O objeto ja dizia o que o item escondia:
// Praia Grande/SP e "aquisicao de coletor de residuos organicos e detritos",
// R$ 3,1 milhoes de varricao urbana que entrou como eletroportatil; Coxim/MS e
// "materiais de refrigeracao e rede de gases para MANUTENCAO de aparelhos de
// ar condicionado", cujos itens sao pecas de reposicao.
"coletor de residuos","residuos organicos","rede de gases","manutencao de aparelhos",
// 18/09/2026: gerador ALUGADO para evento (Barao de Cocais/MG, "ADESAO:
// ESTRUTURAS E SERVICOS PARA EVENTOS"), que veio com o termo de busca "gerador"
"servicos para eventos","estruturas para eventos",
// 22/09/2026: ventiladores de reposicao para inversor de frequencia WEG
// (COMUSA, Novo Hamburgo/RS)
"inversores de frequencia","inversor de frequencia",
// 06/10/2026: aluguel de estrutura para evento (Porto Alegre/RS, edital 340, "Locacao
// de estrutura, incluindo RH, para a realizacao das Assembleias", bebedouro e
// climatizador por diaria) e compra de laboratorio (DMAE de Porto Alegre,
// "Aparelhos, materiais e reagentes para laboratorio": freezer cientifico e
// banho-maria com calibracao)
"locacao de estrutura","reagentes",
// e o contrato de MANUTENCAO com pecas (Dois Vizinhos/PR, 06/10/2026: "prestacao de
// servicos de manutencao preventiva, corretiva e fornecimento de pecas" das camaras
// de vacina, com o motor do ventilador como item)
"prestacao de servicos de manutencao","fornecimento de pecas",
// e a funilaria (usuario, 21/10/2026: "editais de funilaria pode tirar"): "RP para
// futuras prestacoes de servicos de funilaria (fabricacao, fornecimento e instalacao
// de ... calhas, condutores, rufos, pingadeiras, dutos, chamines e coifas)", Santa
// Cruz do Sul/RS, edital 131, lote unico com a coifa inox no meio das calhas
"funilaria",
// e os servicos continuos de manutencao (Lunardelli/PR, edital 34/2026, 22/10/2026:
// "prestacao de servicos continuos de manutencao preventiva e corretiva ... para o
// parque de equipamentos medicos", com 100 horas de manutencao de balancas como item)
"servicos continuos de manutencao",
// e a compra de pneus e pecas de viatura (usuario, 27/10/2026: "nao cotamos", sobre
// o "Pivo Balanca Suspensao ... Veiculo Chevrolet Modelo S-10" da Policia Militar,
// Mogi das Cruzes/SP, edital 90025, "Aquisicao de pneus e pecas para a motomec").
// So "pneus": "motomec" pegaria "ferramentas motomecanizadas" (Braco do Norte/SC,
// com a lavadora de alta pressao)
"pneus",
// e a compra de viatura (Rio das Pedras/SP, edital 38, "AQUISICAO DE (02) DUAS VIATURAS
// AUTOMOTIVAS, TIPO SUV", 27/10/2026, com o carro entrando pelo ar-condicionado)
"viatura",
// e a locacao para eventos ("contratacao de empresas especializadas na locacao de bens,
// na prestacao de servicos correlatos ... destinados ao apoio a realizacao dos eventos",
// Aguas Lindas de Goias/GO, edital 38, 146 itens de som, ambulancia e trofeu, com uma
// "Balança digital de pesagem homologada" no meio, 27/10/2026)
"locacao de bens"];
// 5.2c — o objeto que TAMBEM compra eletrodomestico nao cai inteiro por uma
// palavra (18/09/2026). "Aquisicao de Moveis, Eletrodomesticos, Eletronicos e
// brinquedos", "motocicleta, bicicleta eletrica e refrigerador frost free" e
// "material de Copa, Cozinha, Higiene e Limpeza" saiam antes de ler os itens.
// Com eletrodomestico no objeto, quem decide e o item: o veiculo, o brinquedo e
// o genero alimenticio caem pelo VETO_ITEM, a geladeira fica. Os termos que
// dizem que o edital inteiro e outra coisa (sucata, velorio, varricao urbana,
// pecas de manutencao) seguem derrubando sempre. "trator" como comeco de
// palavra, pelo mesmo motivo do veto-item.mjs ("extrator").
const VETO_OBJ_SEMPRE = new Set(["sucata","velorio","locacao de estrutura","prestacao de servicos de manutencao","fornecimento de pecas","coletor de residuos","residuos organicos","rede de gases","manutencao de aparelhos","inversores de frequencia","inversor de frequencia","funilaria","servicos continuos de manutencao","locacao de bens"]);
const OBJ_ELETRO = /eletrodomestic|eletroportat|linha branca/;
const vetoDoObjeto = txt => {
  const v = VETO_OBJ.find(t => t === 'trator' ? /(?:^|[^a-z])trator/.test(txt) : txt.includes(t));
  if (!v) return RE_VAN.test(txt) ? 'van' : null;
  if (VETO_OBJ_SEMPRE.has(v)) return v;
  const compraEletro = OBJ_ELETRO.test(txt) || CAT.some(([, ts]) => ts.some(t => txt.includes(t)));
  return compraEletro ? null : v;
};

// 5.3 — veto por item (lista viva, construída de falsos positivos reais)
// (a chapa de ferro fundido que vai SOBRE o fogao — "Chapa Fogão Em Ferro
// Fundido ... CHAPA BIFETEIRA REMOVÍVEL ... uso para sobre fogão industrial",
// IFMS de Campo Grande/MS, 07/10/2026 — e acessorio; so na frente, que o
// "fogao industrial com chapa bifeteira" e fogao)
// (e o movel para o forno: "Balcão Multiuso para Forno Elétrico e Microondas
// ... Espaço para forno, microondas e nicho", Novo Hamburgo/RS, 07/10/2026)
const VETO_ITEM = ["evaporador de agua","mangueira","chapa fogao","chapa para fogao","chapa bifeteira","chapa bifeira","balcao multiuso","balcao para forno","balcao para micro","bucha","difusor","motor ventilador","motor do ventilador","motor de ventilacao","masseira","manometro","manifold","ventilador mecanic","ventilador pulmon","ventilacao mecanic","fisioterapia","ultrassom","cpap","bipap","trator","agricol","retroescav","colheitadeira","em mdf","de mdf","suporte para tv","suporte de tv","pedestal para","suporte pedestal","armario","prateleira","embalagem","saco","sabao","detergente","limpa forno","limpador","desengordurante","amaciante","lava roupas em po","refil","filtro refil","unidade filtrante","disco abrasivo","manta abrasiva","brinquedo","miniatura","cooler","gabinete","nobreak","no-break","split bolt","conector","gas refrigerante","pecas e acessorios","peca/acessorio","peca / acessorio","placa eletronica","compressor","separador de oleo","resfriador de liquido","condensador","termometro","isqueiro","acendedor","garrafa plastica","pote plastico","suporte dispenser","escova","carrinho","carro material","caldeirao","panela","copos","jogo 12","playground","tarol","caixa de guerra","camera de","locacao de container","contratacao de empresa","sala para velorio","sucata","mufla","calorimetro","digestor","splitter","ventilador artificial","colhedora","ensiladeira","manta aquecedora","niple","kit registro","kit de limpeza","kit limpeza","conjunto para limpeza","descascador giratorio","turbilhao","dispenser","coletor lixo","martelo","adubo","inseminacao","coador de pano","filtro ar condicionado","controle de ventilador","botijao de gas","pano multiuso","veicul","ambulanci","cabine",
// o pass-through, aquecido ou refrigerado: a Digiplus nao cota (usuario,
// 14/10/2026, "pass-through nao cotamos"; Bento Goncalves/RS, edital 442)
"pass-through","pass through","passthrough",
// e o "pass-thru", a grafia curta: "Câmara Frigorífica, Tipo:Pass-Thru Vertical"
// (Goiania/GO, edital 353, itens 9 e 10) e "Estufa Elétrica Para Cozinha tipo:
// pass-thru refrigerado" (Belo Horizonte/MG, 439), 20/10/2026
"pass-thru","pass thru","passthru",
// a carne da merenda, agora que "cabrita" (o picador de batata) e produto
"carne de cabrit","carne caprina","cabrito",
// acrescentados em 30/08/2026
"torneira de parede","torneira para pia","tubo de ferro","tubo de cobre","tubo cobre","pecas /","pecas/","para pedreiro","suporte para televis","suporte de televis","suporte de videocassete","embalag","espaco destinado","onibus","caminhao","impressao 3d","sem funcionamento","quarto de hotel","diaria","estadia","hospedagem","locacao de","prestacao de","autoclave","concentrador de","tampao","projetor","resistencia aquecedor","luva termica","frigideira","prato fundo","alicate","removedor de","coador pano","ralador/fatiador","carro balde","chave controle","elemento filtrante","filtro purificacao","liner","projeto executivo","fantasia","formula infantil","nutricao oral","nutricao geral","placa aquecedora","boia para","controle universal","controle remoto universal",
// acrescentados em 03/09/2026: EPI casando com "purificador de ar". Montes
// Claros/MG entrou com 5 itens, todos respirador PFF2 e filtro de mascara
// contra gas — mascara purificadora de ar nao e eletrodomestico.
"respirador","mascara","pff2","pff1","pff3","filtro de mascara","protecao respiratoria",
// acrescentados em 01/09/2026. Tres mecanismos distintos, todos medidos na
// varredura de 31/08:
//   - hardware de PC casando com Climatizacao porque a descricao cita o
//     ventilador da propria peca: fonte ATX em Guaporema/PR e placa de video
//     em Mario Campos/MG. O "cooler" e o "gabinete" que ja estavam na lista
//     nao pegam nenhum dos dois.
//   - filtro de ar de maquina pesada (pa carregadeira, escavadeira, rolo
//     compactador) em Terra Boa/PR: casa com "ar condicionado", e o veto que
//     ja existia, "filtro ar condicionado", nao tem o "de".
//   - peca de vestuario cuja etiqueta manda lavar a maquina, o que casa com
//     Lavanderia: jaqueta de nylon em Assis Chateaubriand/PR.
// "esteira para" e estreito de proposito: a esteira de pao frances e acessorio,
// mas "forno turbo 10 esteiras" e forno de verdade, de R$ 7 a 9 mil.
"filtro de ar","escavadeira","carregadeira","rolo compactador","jaqueta",
"esteira para","placa de video","placa-mae","pci-e","para computador","atx",
// acrescentados em 04/09/2026, conferindo os 291 itens do lote um a um. Todos
// tem em comum a palavra da categoria aparecendo LA NO MEIO da descricao, como
// peca do que esta sendo comprado, e nao como o produto:
//   - Vere/PR: "Conjunto de britagem e rebritagem ... COM GERADOR DE ENERGIA
//     de 260KA" — R$ 2 milhoes de britador que entrou como Gerador. Foi este
//     que o usuario pegou e mandou conferir todos.
//   - Sao Paulo/SP: "Acessorio Para Equipamento Medico tipo: UMIDIFICADOR" e
//     "Ventilador / Exaustor Axial - PECA / ACESSORIO".
//   - Barretos/SP: "Material Confeccao De Protese Dental ... c/ EXAUSTOR".
//   - Cuiaba/MT: banho-maria e chapa aquecedora de LABORATORIO. Vetar por
//     "agitacao de agua" e "aplicacao: laboratorio" e mais seguro que vetar
//     "banho maria", que no balcao termico e produto da casa.
"britagem","rebritagem","britador","peneira vibratoria","mesa alimentadora",
// acrescentados em 09/09/2026, conferindo edital por edital os itens sem
// descritivo — o descritivo faltava porque o produto do edital nao era o que a
// categoria dizia:
//   - Praia Grande/SP, R$ 3.177.610: o PNCP catalogou como "Aspirador Po /
//     Agua - Industrial", mas o objeto e "coletor de residuos organicos e
//     detritos" e o edital descreve aspirador urbano SOBRE REBOQUE com motor a
//     gasolina de 23 HP. Nao e o aspirador de po e agua da casa.
//   - Coxim/MS: edital de manutencao de ar condicionado, e os 15 itens sao
//     pecas — porca flange, valvula de servico, kit placa, fita de pvc, bolsa
//     coletora, micro motor de ventilador.
// "recolhimento de folhas" e "alimentacao gasolina" estao na descricao do
// PROPRIO item de Praia Grande e nao deixam duvida: e maquina de varricao
// urbana, movida a gasolina. Nao se veta "a gasolina" solto porque gerador a
// gasolina e produto da casa e esta na lista de categorias.
"sobre reboque","aspirador urbano","recolhimento de folhas","alimentacao gasolina",
"porca flange","valvula de servico","valvula de servicos","kit placa","bolsa coletora",
"fita de pvc","micro motor","rede de gases",
// Varredura de 10/09/2026. Tres editais novos que nao sao da Digiplus:
//   Marechal Candido Rondon/PR — carreta reboque para equinos e bebedouro
//     australiano de gado, catalogados como "Reboque Transporte Animal" e
//     "Bebedouro Bovino";
//   Conquista D'Oeste/MT — "IMA DE GELADEIRA, IMPRESSAO EM PAPEL", brinde
//     personalizado que entrou pela palavra geladeira;
//   Goiania/GO — "Desumidificador De Papel", aparelho de arquivo para
//     documentos, nao o desumidificador de ambiente que a empresa vende.
"reboque transporte animal","bebedouro bovino","tipo australiano",
"ima de geladeira","ima geladeira","desumidificador de papel",
// Revisao dos 70 editais em 10/09/2026, item a item. Mais quatro que nao sao
// da Digiplus e entraram por uma palavra solta:
//   Francisco Beltrao/PR — "Conjunto de Bioterios completos para Ratos e
//     Camundongos": gaiola de laboratorio que entrou por trazer bebedouro;
//   Foz do Iguacu/PR — "material para laboratorio de enfermagem": forno de
//     calibracao de sensores e calandra rotativa. Cheguei a devolver a calandra
//     em 10/09/2026, achando que maquina de passar roupa industrial fosse
//     lavanderia; o usuario respondeu que calandra nao esta na lista de
//     produtos dele. Fica vetada;
//   Vale de Sao Domingos/MT — descascador de laranja MANUAL, de manivela;
//   Campinas/SP item 14 — espremedor de legume, manual, para alho. Utensilio,
//     nao aparelho, e o usuario confirmou em 10/09/2026 que nao cota.
"gaiola cobaia","bioterio","camundongo","forno calibracao","calandra rotativa",
"descascador manual","espremedor legume",
// O usuario conferiu a lista em 10/09/2026 e disse que a Digiplus nao cota:
// lousa interativa (a tela, de 52 a 86 polegadas, que aparecia em cinco
// editais), secadora de papeis, reservatorio de bebedouro solto, balanca
// veterinaria de pesagem de animais, espremedor de legume e calandra rotativa.
"lousa interativa","lousa digital","secadora papeis","secadora de papeis",
"reservatorio bebedouro","pesagem de animais",
"equipamento medico","peca / acessorio","peca/acessorio","acessorio para equipamento",
// Revisao dos 78 editais em 16/09/2026, item a item. Entraram por uma palavra
// da categoria, mas o produto e outro — e o nome dele abre a descricao:
//   Itai/SP — "KIT DE ANESTESIA HIPNOS PLUS COM VENTILADOR COMPLETO";
//   Juiz de Fora/MG — "Haltere ... forma: chaleira", peso de ginastica;
//   Pinhalao/PR — "Descascador Industrial ... aplicacao: cafe", maquina de
//     amostra de cafe para sala de prova, nao descascador de legume;
//   USP e UNIFEI — "Controle Remoto tipo: sem fio, aplicacao: aparelho ar
//     condicionado" e "Dreno Ar Condicionado" (bomba de dreno): peca, como os
//     itens de manutencao de Coxim/MS;
//   Cascavel/PR — "Termostato aplicacao: camara frigorifica", que o edital
//     descreve como aquecedor submerso de aquario;
//   Bento Goncalves/RS — "Grelha material: aco inoxidavel ... aplicacao:
//     churrasqueira", a grelha GN 1/1 de forno: utensilio, nao aparelho;
//   Lavras/MG — banho-maria de 90 tubos com "controle digital PID Fuzzy", de
//     laboratorio.
"anestesia","haltere","aplicacao: cafe","controle remoto tipo:","dreno ar condicionado",
"bomba dreno","termostato aplicacao","grelha material","pid fuzzy",
// Varredura de 16/09/2026: "Rolo Plastico Filme De Pvc ... podendo ir em
// freezers, geladeira e micro-ondas" (Dores de Guanhaes/MG) e o homogeneizador
// com banho-maria e a envasadora com balanca, de mel, da associacao de
// apicultores de Rosario do Sul/RS.
"filme de pvc","filme pvc","papel filme","rolo plastico","homogeneizador","envasadora",
// 03/11/2026, na revisao da lista: o descristalizador de mel "TIPO BANHO-MARIA -
// CAPACIDADE PARA 1 BALDE ... ADEQUADO PARA USO APÍCOLA" (Guaraciaba/SC, PCE 65, item
// 20), e o banho-maria de laboratorio pelo campo do catalogo, "componentes: com tampa
// cônica" (UFCSPA, Porto Alegre/RS, edital 104, item 5; Unifal, Alfenas/MG, edital
// 128, item 4, "equipamentos para os laboratorios de ensino")
"descristalizador","tampa conica",
// 17/09/2026: "Suportes para freezer medindo 740x710mm" (Triunfo/RS, movel de
// cozinha) e "Gas Refrigeracao ... R 22, aplicacao: central ar condicionado"
// (IF Sul de Minas, cilindro de gas).
"suporte para freezer","suportes para freezer","gas refrigeracao",
"protese","jateamento","agitacao de agua","aplicacao: laboratorio","uso laboratorial",
// 28/10/2026, na revisao da lista: o banho-maria de laboratorio no plural ("COMPATIVEL COM
// ATE 100 TUBOS DE ENSAIO", Varginha/MG, PE 112) e o da Unioeste ("estabilidade em
// agitacao de ± 2°C", "resistente a produtos quimicos corrosivos", Toledo/PR, edital 20)
"tubos de ensaio","estabilidade em agitacao","produtos quimicos corrosivos",
// 18/09/2026: com "umidificador" na busca vem o umidificador de OXIGENIO, de
// hospital ("Umidificador para O2", "Material Gasoterapia modelo: umidificador",
// "Umidificador de ar comprimido"), que nao e o umidificador de ambiente da casa.
// "oxigenio" solto nao: o aquecedor de ambiente anuncia que "NAO QUEIMA OXIGENIO".
"p/ oxigenio","para oxigenio","umidificador de oxigenio","umidificador oxigenio","cilindro de oxigenio",
"oxigenio medicinal","fluxometro","gasoterapia","ar comprimido","para o2",
// 23/11/2026: o umidificador AQUECIDO de hospital, de terapia respiratoria ("UMIDIFICADOR AQUECIDO
// COM ACESSORIOS", Rosário do Sul/RS, edital 54, para o Hospital de Caridade; usuario: "tira")
"umidificador aquecido","terapia respiratoria",
// A lousa interativa ja estava vetada por decisao do usuario (10/09/2026, "a
// tela, de 52 a 86 polegadas"), mas so pelos nomes "lousa interativa" e "lousa
// digital": "TELA INTERATIVA 86 COM CAMERA" (Xangri-la/RS, R$ 2,1 milhoes),
// "Tela Interativa LED 75 polegadas" (Alegrete/RS) e "painel interativo" passavam.
"tela interativa","painel interativo","quadro interativo","lousa eletronica",
// 18/09/2026, da simulacao das regras novas sobre todos os itens do dia: com o
// edital nao caindo mais inteiro por uma palavra, apareceram itens que a regra
// antiga so escondia. Lavadora/secadora de PISO (Paranavai/PR, Nazareno/MG),
// conector "split-bolt" com hifen (Amparo/SP), manta termica de paciente
// (Governador Valadares/MG), circuito respiratorio de ventilador pulmonar
// (Flores de Goias/GO, Santana de Parnaiba/SP), termostato de aquario
// (Cascavel/PR), air bike e simuladores de academia (Santa Vitoria/MG,
// Saudade do Iguacu/PR), balde espremedor de mop, secadora de instrumental
// cirurgico e o kit de iluminacao para foto.
"secadora de piso","lavadora de piso","lavadora de pisos","secadora automatica de piso","automatica de piso","split-bolt","parafuso fendido",
"manta termica","p/ paciente","para paciente","circuito paciente","circuito respiratorio",
"aquario","air bike","eliptico","simulador de esqui","mop","instrumentais","produtos para saude",
"fotografia","caixa de desumidificacao","notebook","computador portatil",
// maquina de gelo nao e da casa (usuario, 18/09/2026)
"maquina de gelo","producao de gelo","fabricador de gelo","gerador de gelo",
// equipamento de laboratorio do IFNMG (Montes Claros/MG) e de Ponta Grossa/PR:
// chapa aquecedora de bancada e misturador de argamassa
"chapa aquecedora","misturador / amassadeira","misturador/amassadeira",
// 21/09/2026, editais novos da varredura: aspirador cirurgico de secrecao
// (Consorcio de Saude de Pato Branco/PR), berco aquecido neonatal
// (Bituruna/PR), peca de CATMAT "Ventilador / Exaustor Axial - Peca /
// Acessorio" (SAAE Lambari/MG), purificador de laboratorio por
// eletrodeionizacao ou destilacao (UFMT), revitalizacao de camara fria em
// alvenaria (UFPel)
"secrecoes","secrecao","neonatal","berco aquecido","recem-nascido","recem nascido","peca / acessorio",
"microventilador","eletrodeionizacao","destilacao","revitalizacao",
// e o purificador de laboratorio por resina de troca ionica (deionizador de
// 1.800 L/h, Sao Gabriel/RS, pregao 68/2026, 22/09/2026)
"deionizador","deionizacao",
// utensilio de cozinha que entrava pela palavra solta do texto: conjunto de
// potes plasticos "pode ser utilizado em freezer" (Marcelandia/MT) e
// descascador/bolador manual de frutas (Campo Mourao/PR), 23/09/2026
"porta mantimentos","bolador",
// churrasqueira e moedor de cafe nao sao cotados (decisao do usuario em
// 23/09/2026). So o de CAFE: o "cilindro com extrusor e moedor" de
// Arvorezinha/RS e outra maquina e continua.
"churrasqueira","moedor de cafe","moinho de cafe",
// enceradeira/lustradeira de piso nao e cotada (decisao do usuario em
// 23/09/2026). A camara fria, perguntada junto, ficava; saiu em 27/10/2026
// ("camara frigorifica ... nao cotamos"), voltou em 28/10/2026 ("camara fria pode
// adicionar nos itens que cotamos tambem") e saiu de novo em 04/11/2026 ("camara fria
// nao cotamos"; ver o "estabilizador", mais abaixo).
"enceradeira","lustradeira",
// e, na mesma conversa: aquecimento de agua (aquecedor de agua, boiler,
// aquecedor solar, aquecedor de passagem — o aquecedor de AMBIENTE continua);
// e o gerador de motor a combustao, que o PNCP chama de grupo gerador ou
// motogerador. O gerador portatil fica. A masseira/amassadeira de padaria
// saiu junto; a amassadeira voltou em 05/10/2026 (ver CAT, PR), a masseira nao.
"aquecedor de agua","aquecedor d agua","boiler","aquecedor solar","aquecedor de passagem",
"grupo gerador","motogerador","moto gerador","gerador a diesel",
// e, em 24/09/2026, o gerador portatil tambem: a categoria GE saiu inteira.
"gerador de energia","gerador energia","gerador de eletricidade","gerador eletrico","gerador a gasolina",
// fogao de brinquedo: "O fogao devera ser confeccionado em fibra de MADEIRA
// PRENSADA (MDF) ... botoes reguladores de gas devem possuir mecanismo para ser
// girados ... similar a um botao de fogao real. Dimensoes: 53 x 37 x 30 cm"
// (Ervalia/MG, 23/09/2026). O "em mdf" da lista nao pega o "(MDF)" entre
// parenteses, e o termo aparece depois do nome do produto.
"madeira prensada",
// movel de apoio que so cita o aparelho: "Estrado em metalon para armazenar
// refrigeradores para medicamentos" era o unico item do pregao de prateleiras
// metalicas de Venancio Aires/RS (23/09/2026). So na frente do produto, para
// nao derrubar o freezer que tem estrado dentro.
"estrado",
// Balcao sai inteiro, refrigerado e termico, por decisao do usuario em
// 24/09/2026. Tirar os termos do CAT ja basta para a varredura nova; estes
// aqui sao o que tira os 10 itens que JA estavam publicados naquele dia
// (Bento Goncalves/RS e Santa Maria/RS) sem esperar a proxima varredura.
//
// POR EXPRESSAO, e nao pela palavra solta: "balcao" sozinho derrubava
// "Geladeira frost free 430 litros, instalar ao lado do balcao da copa", que e
// produto da casa citando o movel. O "buffet termico", que o usuario manteve,
// nao casa com nenhuma delas — Lajeado/RS pede "BUFFET TERMICO QUENTE" e
// Planalto/RS "Buffet Termico Aquecido 8 Cubas".
// Obra e demolicao, que o rotulo disfarça de produto: "Lote 1 - DEMOLICAO
// BEBEDOURO C/REMOCAO DE ENTULHOS" (Porto Alegre/RS, item 17, R$ 220,82 x 20),
// cujo descritivo e "REMOCAO DE ESTRUTURAS 4, 6, 8 e 9... estruturas
// metalicas". Entrou pela palavra "bebedouro" no meio do nome do servico.
"demolicao","remocao de entulho","entulho",
// A lavadora de alta pressao (lava-jato) saiu em 28/09/2026 e VOLTOU em
// 08/10/2026 ("pode incluir lava a jato (lavadora de alta pressao) na lista de
// produtos que cotamos"): agora e da categoria "Para lavar" (LV), la em cima.
"balcao termico","balcao refrigerado","balcao conservacao","balcao expositor",
"balcao self service","balcao de conservacao","balcao frigorifico","pista termica",
// lavadora extratora hospitalar de 50 kg com barreira sanitaria (Sonora/MS,
// decisao do usuario em 21/09/2026)
"lavadora de roupas hospitalar","lavadora hospitalar","barreira sanitaria",
// e a lavadora extratora industrial, de lavanderia, de qualquer tamanho (usuario,
// 11/11/2026: "lavadora extratora industrial e produto que nao cotamos";
// Tunapolis/SC, edital 46, item 1, 20 kg, R$ 62 mil)
"lavadora extratora","lavadoura extratora","lavadora-extratora","lavadora/extratora","lavadora e extratora","maquina extratora","extratora de roupa","extratora industrial",
// e o aspirador de po, o de po e agua, o vertical e o industrial (usuario, 13/11/2026:
// "retire aspirador de po dos itens que cotamos"; saiu tambem da categoria PR e da busca)
"aspirador",
// o queimador de fogao vendido sozinho, peca de reposicao: "Queimador Cachimbo Duplo Tron 1000
// Fogao Industrial Fundido" (Dom Pedrito/RS, edital 156, item 10, 100 un, sigiloso; usuario,
// 13/11/2026: "nao cotamos isso"). So na frente (VETO_SO_NA_FRENTE): "fogao 4 queimadores" fica
"queimador",
// o pote de plastico hermetico "para uso seguro em freezer e forno micro-ondas", que entrava em "Para
// gelar" pelo freezer (Novo Itacolomi/PR, edital 27, itens 163 e 164; usuario, 19/11/2026: "nao cotamos
// potes"). Palavra inteira (FRONTEIRA, veto-item.mjs) e so na frente: a geladeira com "porta-potes" fica
"pote","potes",
// suqueira de vidro com torneira plastica e utensilio, nao refresqueira
// eletrica (Porto Vitoria/PR, 22/09/2026)
"suqueira de vidro",
// 22/09/2026, na revisao edital por edital: peca de bote e de motor de
// embarcacao num pregao de ar-condicionado (EBSERH Santa Maria/RS), bandeja
// termica de uso medico (UFSM), ventilador de 24/48 V de inversor WEG
"embarcacao","peca/componente","uso medico","vcc c/ cabo","cfw50","cfw11",
// 22/09/2026, editais novos da varredura: palito de churrasco "seco em estufa"
// (Conceicao da Barra de Minas/MG, Alfredo Vasconcelos/MG), estante de tubo de
// ensaio "para geladeiras/freezers" (consorcio de saude, Uberlandia/MG),
// suqueira de plastico (Pecanha/MG, Divinolandia/SP), ultrafreezer de
// laboratorio (UDESC) e marmore de bancada de churrasqueira (Crissiumal/RS)
"palitos de churrasco","palito de churrasco","tubo de ensaio","suqueira cristal","suqueira dispenser",
"suqueira acrilic","suqueira plastic","suqueira de plastico","ultrafreezer","ultra freezer","ultracongelador",
// e os de peca/utensilio, que so vetam na frente do produto (VETO_SO_NA_FRENTE)
"balde","filtro","suporte","rack","ferramenta","gaiola","jarra plastica","jarra graduada","jarra - do tipo","jarra do tipo","disco","kit manual","utensilio","tampo","granito","mesa de apoio","borracha vedacao","borracha de vedacao","marmore",
// 29/09/2026: "BEBEDOURO PET - CMVBG" (Bento Goncalves/RS), bebedouro de
// cachorro em praca, no mesmo edital de bancos e "lixeira dog"; e "Painel
// montado com fusivel ultra rapido soft. Start ... disjuntor de comando e
// ventilador" (Vicentinopolis/GO), painel eletrico de bomba.
"bebedouro pet","bebedouro para pet","bebedouro para animais","bebedouro para caes","bebedouro canino","bebedouro dog",
// 28/10/2026: "Comedouro/bebedouro veterinario em aluminio" (Dom Pedrito/RS, edital 148,
// item 7; usuario: "bebedouro veterinario nao cotamos"). O comedouro e sempre de animal.
"comedouro","bebedouro veterinario","bebedouros veterinarios",
"painel montado","painel eletrico","quadro de comando","soft start","soft. start",
// 14/10/2026: o BUFFET entrou com qualquer nome (CAT, CC). Saem o movel de sala
// ("Aparador buffet", o buffet de madeira, MDF ou MDP) e a comida de evento
// (coffee break, refeicao tipo buffet, buffet para festa). O "aparador" e a
// "refeicao" so vetam na frente do produto (VETO_SO_NA_FRENTE): o forno "para
// refeicoes" fica.
"aparador","buffet de madeira","buffet em madeira","buffet madeira","buffet mdf","buffet de mdp","buffet em mdp","buffet mdp",
"coffee break","coffe break","coffee-break","refeicao","refeicoes","servico de buffet","servicos de buffet","fornecimento de buffet",
"buffet para evento","buffet de evento","buffet para festa","buffet de festa",
// e, na conferencia contra os editais abertos do PNCP no mesmo dia, a comida
// servida "em buffet": "ALMOCO BUFFET LIVRE CIDADE PATO BRANCO/PR" (Boa
// Esperanca do Iguacu/PR), "fornecimento de jantar, servido atraves de buffet"
// (Arvoredo/SC, Paial/SC), "servico de brunch: servico completo de buffet"
// (Florianopolis/SC), "BUFFET AMERICANO TIPO 3" (Jacarezinho/PR); e os
// utensilios de mesa ("toalha para mesa de buffet", "concha para servir ...
// uso em buffet", "display identificador de buffet"). Almoco, jantar, lanche,
// toalha, concha e display so vetam na frente (VETO_SO_NA_FRENTE).
"buffet livre","atraves de buffet","forma de buffet","sistema buffet","sistema de buffet","formato buffet","buffet completo","buffet americano",
"brunch","promocao de eventos","fornecimento de almoco","fornecimento de jantar","fornecimento de cafe","fornecimento de lanche","fornecimento de alimentacao",
"almoco","jantar","lanche","toalha","concha","display",
// e a COIFA de carro, a capa de borracha da homocinetica, da direcao e da
// suspensao: "COIFA DO LADO DA RODA - VEICULO: CRONOS" (Itapaci/GO), "kit
// composto por batente e coifa, uso: suspensao" (Bento Goncalves/RS). As que
// citam o veiculo ja saiam pelo "veicul"; estas sao as que nao citam.
"homocinetic","semi eixo","semieixo","semi-eixo","trizeta","trambulador","cremalheira","lado da roda","lado do cambio","lado cambio",
"alavanca de cambio","alavanca do cambio","coifa do cambio","coifa de cambio","coifa cambio","caixa de direcao","coluna direcao","coluna de direcao",
"coifa do amortecedor","coifa de amortecedor","coifa amortecedor","coifa da suspensao","coifa de suspensao","coifa suspensao","batente e coifa","coifa e batente",
"solucao limpeza","solucao de limpeza","solucao para limpeza",
// e a coifa que e protecao de maquina ("serra circular de bancada ... com coifa
// para disco", Vacaria/RS) ou peca da cozinha de brinquedo ("cozinha infantil:
// confeccionado em rotomoldado", Tubarao/SC e Sangao/SC, R$ 3.924,80), e o
// cardapio do buffet de comida de Florianopolis/SC
"serra circular","coifa para disco","coifa de protecao","coifa protetora","cozinha infantil","cozinha de brinquedo","cozinha brinquedo",
"minissanduiche","mini sanduiche","finger food",
// o gas de cozinha, que cita o fogao como uso: "Gás liquefeito de Petróleo
// (GLP) P13 - fornecimento de botijões de 13 kg ... Indicação: Fogão" (Novo
// Itacolomi/PR, aviso 20, 14/10/2026). So na frente (VETO_SO_NA_FRENTE): o
// fogao "para botijao P13" fica.
"gas liquefeito","botijoes","carga de gas","gas de cozinha","gas glp","glp p13","glp p-13","glp (p13)",
// e o aspirador de SUCCAO hospitalar, que e equipamento medico (bomba de vacuo,
// frasco coletor, registro na ANVISA): "Aspirador Portatil Hospitalar -Sistema
// de succao por bomba de vacuo" (Humaita/RS, edital 89, item 4, 14/10/2026). O
// da casa e o de po e agua.
"aspirador portatil hospitalar","aspirador hospitalar","aspirador cirurgico","aspirador de secrec","aspirador de fluido","aspirador nasal","aspirador de muco",
// 15/10/2026: a manta magnetica "ideal para imas de geladeira" de uma compra de
// material grafico (Pedra do Anta/MG, edital 27, item 1)
"imas de geladeira","ima de geladeira","imas para geladeira","ima para geladeira","manta magnetica",
// 21/10/2026: a diaria de hotel que cita o ventilador do quarto ("APARTAMENTO
// AREJADO VENTILADOR CAMA E TV WI FI CAFE DA MANHA INDIVIDUAL", Morrinhos/GO,
// contratacao direta 001.188, itens 1 a 3). "apartamento" so na frente
"hospedagem","cafe da manha","apartamento",
// e a marmita e o pote "apto para freezer, forno convencional e microondas"
// (Diorama/GO, edital 35, itens 126 e 167, 21/10/2026): utensilio. So na
// frente — o "marmiteiro eletrico" e outra palavra
"marmita",
// e o "balancar" da poltrona reclinavel ("ao mesmo tempo balancar", Patrocinio
// do Muriae/MG, edital 175, item 1, 21/10/2026), que entrava como balanca
"balancar",
// e os que so valem na frente do produto (VETO_SO_NA_FRENTE, abaixo)
"container","conteiner","adesivo","recebimento, tratamento","destinacao final",
// 15/10/2026: ferramenta eletrica e a gasolina (usuario: "Serra tico tico, martelo
// demolidor, maquina de corte plasma, furadeira, martelete, serra copo,
// esmirilhadeira, rocadeira lateral, sao itens que nao cotamos!", sobre o edital de
// ferramentas do DMAE de Porto Alegre/RS, edital 200, em que so a lavadora de alta
// pressao e do radar). So na frente do produto (VETO_SO_NA_FRENTE)
"furadeira","parafusadeira","serra tico","tico-tico","tico tico","martelete","martelo demolidor","demolidor","corte plasma","corte a plasma","corte de plasma","serra copo","serra-copo","esmerilhadeira","esmirilhadeira","rocadeira","motosserra","soprador termico","lixadeira",
// 15/10/2026: o desumidificador ("desumidificador de ar tambem nao cotamos")
"desumidificador",
// e a chapa de grelhar carnes e o char broiler ("nem chapa para grelhar carnes",
// 15/10/2026). A sanduicheira com "chapa grill" e o fogao "com chapa bifeteira" ficam.
"chapa assadeira","chapa para grelhar","chapa de grelhar","chapa lisa","chapa a gas","chapa industrial","chapa de coccao","chapeira","char broiler","charbroiler",
// 20/10/2026: a correia de transmissao ("correia de transmissao definitivamente
// nao cotamos"). "Correia Transmissão ... Aplicação: Equipamento Ventilação/
// Exaustão/Ar Condicionado" (Embrapa, Brasilia/DF, edital 10, itens 41 a 55)
// entrava pelo ar-condicionado da aplicacao. So na frente do produto
// (VETO_SO_NA_FRENTE): a amassadeira "com transmissao por correia" fica.
"correia",
// e o ventilador centrifugo de processo (20/10/2026, ver o VETO_SO_NA_FRENTE)
"ventilador centrifugo","ventiladores centrifugos",
// e o termostato de ar-condicionado, peca: "Termostato Termostato, Aplicação:Ar
// Condicionado, Referência:T6861v8wg ... Tipo Equipamento:Honeywell, Split" (Embrapa,
// Brasilia/DF, edital 10, item 56, 21/10/2026) entrava pelo "Split" do fim; o
// "termostato aplicacao" acima nao pegava por causa da virgula. So na frente.
"termostato",
// e a passadeira a vapor (usuario, 22/10/2026: "passadeira a vapor nao cotamos"; a
// "Ferro Passar Roupa, Tipo:Passadeira A Vapor" da Embrapa, Brasilia/DF, edital 45,
// lote 05, fica so em cinza no lote)
"passadeira a vapor","passadeira vertical","vaporizador de roupa","vaporizador vertical",
// e a torneira (usuario, 22/10/2026: "torneira nao cotamos"): "TORNEIRA PARA TANQUE E
// MAQUINA DE LAVAR – DE PAREDE" (Campos Novos/SC, PE 62/2026, item 254) entrava pela
// maquina de lavar. So na frente (VETO_SO_NA_FRENTE): "BEBEDOURO INDUSTRIAL 4 TORNEIRAS" fica
"torneira",
// e o estabilizador de tensao (usuario, 27/10/2026: "esse estabilizador nao cotamos";
// "ESTABILIZADOR DE TENSAO DESTINADO A PROTECAO DE REFRIGERADORES", Panambi/RS, PCE
// 160, entrava pelos refrigeradores). So na frente. A camara fria/frigorifica saiu junto
// (Pelotas/RS, edital 514; Tucunduva/RS, edital 28), voltou no dia seguinte (usuario,
// 28/10/2026: "camara fria pode adicionar nos itens que cotamos tambem") e saiu DE NOVO
// em 04/11/2026 (usuario, sobre "Camara Fria - Geladeira Mini Camara 4 Portas Plus
// Resfriados MC4P G2 220v", Sapucaia do Sul/RS, PE 257, item 21: "camara fria nao
// cotamos"). Em qualquer lugar, como em 27/10 (ela e termo da categoria RF, e o veto so
// na frente nao vale para o proprio produto), e com a mini camara, a geladeira comercial
// de 4 portas que o mercado chama assim ("GELADEIRA COMERCIAL MINI CAMARA 4 PORTAS INOX",
// Santa Monica/PR, edital 61, item 44).
"estabilizador","camara frigorifica","camara fria","camaras frias","camara de resfriamento","camara de congelamento","camara de refrigeracao","mini camara","minicamara",
// (lista de 05/11/2026) a peca do ar-condicionado: "Conjunto capacitor, para Ar Split, 30.000 BTUS"
// (São José do Rio Preto/SP, contratacao direta 202, itens 7 e 8), e a cadeira que entrava pelo forno
// da pintura: "CADEIRA FIXA TECIDO ... PINTURA ELETROSTÁTICA A PÓ EPÓXI E EM FORNO DE ALTA TEMPERATURA"
// (Tamboara/PR, PE 079, item 24). So na frente: a cadeira de rodas e de banho comecam no proprio termo
"capacitor","cadeira",
// e o tanque de resfriar leite (usuario, 05/11/2026: "refrigerador de leite nao cotamos"; Palmital/PR,
// PE 43, lote 12, "RESFRIADOR DE LEITE COM CAPACIDADE MÍNIMA DE 500 LITROS, TIPO TANQUE")
"resfriador de leite","refrigerador de leite","resfriador para leite","refrigerador para leite","tanque de leite","tanque resfriador",
// e o controle do ventilador vendido sozinho (Araraquara/SP, contratacao direta 3923, item 3: "CONTROLE DO
// VENTILADOR", "Controle Dimmer para ventilador de parede", 06/11/2026). So na frente
"controle do ventilador","controle para ventilador","dimmer",
// (lista de 09/11/2026) o switch de rede que entrava pelos ventiladores redundantes (Curitiba/PR, dispensa
// 746), o ventilador centrifugo industrial "Limit Load" (São Paulo/SP, PE 58, R$ 590 mil), o jogo de cha de
// porcelana e a suqueira de vidro (Ivorá/RS, itens 6 e 122), as cubas de buffet GN, o apoio de pratos do buffet
// e o fatiador manual tipo mandoline (IFSC, Florianópolis/SC, edital 203). Os de frente, so na frente
"switch","limit load","ventilador centrifugo","aparelho de cha","pe em vidro","cuba cuba","cubas buffet","cuba buffet","cuba gn","cubas gn","apoio de pratos","mandoline","fatiador manual",
// 27/10/2026, na revisao da lista: o kit de instalacao vendido sozinho ("KIT P/ INSTALAR
// DE AR CONDICIONADO. Suporte 450mm Fita de PVC ... Tubo de Cobre", Itacurubi/RS, edital
// 36, item 1) e o carro com ar-condicionado ("Automovel caracteristicas adicionais: 0 km,
// ar condicionado", Rio das Pedras/SP, edital 38, viaturas). So na frente
// (VETO_SO_NA_FRENTE): o "bebedouro ... + kit de instalacao" e o "ar condicionado ...
// com kit de instalacao incluido" ficam. "automotiv" nao: o frigobar de Uberlandia pede
// "pintura automotiva".
"kit p/ instalar","kit para instalar","kit de instalacao","kit instalacao","kit para instalacao","kit p/ instalacao","automovel","automoveis","viatura",
// 30/10/2026: o prato de louca que so cita o micro-ondas ("PRATO – NA COR BRANCA, FUNDO,
// DE PORCELANA. VAI AO MICROONDAS E AO FREEZER", Doutor Mauricio Cardoso/RS, edital 48,
// item 66; usuario: "prato nao cotamos"). So na frente: o "prato giratorio" do forno fica.
"prato","pratos",
// 11/12/2026: a tenda inflavel (ver VETO_SO_NA_FRENTE; usuario: "nao cotamos tenda")
"tenda","tendas",
// 11/12/2026 (revisao da lista inteira): o equipamento de fisioterapia "DIATERMIA POR MICRO-ONDAS"
// (Igarapava/SP, edital 058) e a cozinha planejada em MDF "CONJUNTO DE COZINHA - Cozinha Completa
// (5Aereos+4Balcoes...)" (Novo Machado/RS, edital 39), em qualquer lugar; a "Bomba De Vácuo ... Bomba de
// drenagem para aparelho de ar condicionado" (SSP/SP, edital 130) e o armario "Aéreo com passa fio ...
// para tomada do ar condicionado" (Tres Passos/RS, edital 214), so na frente (VETO_SO_NA_FRENTE)
"diatermia","cozinha completa","cozinha modulada","cozinha planejada","bomba de vacuo","bomba de drenagem","bomba de dreno","aereo","aereos",
// 28/12/2026: o marmiteiro, que o PNCP cadastra como "Aquecedor De Marmita material: aço inoxidável..."
// (Ribeirão Preto/SP, pregão 236/2026, item 8; usuario: "marmiteiro nao cotamos"), em qualquer lugar
"marmiteiro","marmiteira","aquecedor de marmita","aquecedor de marmitas","aquecedor para marmita","aquecedor para marmitas",
// 29/12/2026 (usuario, "pode" tirar): o banho-maria "p/ descongelamento de leite humano" (EsPCEx, Campinas/SP,
// edital 105, item 39), em qualquer lugar, e o "Conjunto Ventilação" de painel eletrico (SAAE São Carlos/SP,
// edital 1/2027, item 27), so na frente (VETO_SO_NA_FRENTE)
"leite humano","conjunto ventilacao","conjunto de ventilacao",
// 29/12/2026 (usuario, "nao cotamos"): a caixa de PVC embutida na parede para a instalacao do split, "CAIXA EM PVC
// PARA INSTALACAO DE AR CONDICIONADO SPLIT" (Guariba/SP, edital 143, itens 58 e 268). So na frente do produto: o
// ar-condicionado "com caixa de passagem" fica.
"caixa em pvc","caixa de pvc","caixa pvc","caixa de passagem","caixa para instalacao","caixa p/ instalacao","caixa de instalacao","caixa para pre instalacao","caixa para pre-instalacao","caixa de pre-instalacao",
// 29/12/2026 (usuario, "sim" a tirar): o bebedouro de animal de laboratorio, a garrafa de polissulfona da gaiola,
// "Bebedouro Animal Laboratório ... mini-isoladores de camundongos" (UFSM, Santa Maria/RS, edital 495, itens 33
// e 34), em qualquer lugar. O bovino e o australiano ja saiam.
"bebedouro animal","animal laboratorio","camundongo","mini-isolador","mini isolador",
// 30/12/2026 (usuario, "nao cotamos nenhum desses dois itens"; Teutonia/RS, edital 58, itens 23 e 32): o conjunto
// de exaustao da cozinha, coifa + duto + exaustor instalados, so na frente (VETO_SO_NA_FRENTE) — a coifa avulsa,
// tambem a "com sistema de exaustao", segue no radar (14/10/2026) —, e a estufa de salgados.
"conjunto de exaustao","conjunto exaustao","sistema de exaustao","kit de exaustao","kit exaustao","conjunto exaustor","conjunto de exaustor","kit exaustor",
"estufa para salgado","estufa para salgados","estufa de salgado","estufa de salgados","estufa p/ salgados","estufa salgados","estufa dupla para salgados"];

// 5.3e - termos de PECA ou ACESSORIO: so vetam quando vem antes do termo da
// categoria, isto e, quando sao o nome do produto (ver veto-item.mjs). Os outros
// termos da VETO_ITEM vetam em qualquer ponto da descricao.
// "EVAPORADOR DE AGUA PARA AR CONDICIONADO ... INCLUINDO MODELOS SPLIT E DE
// JANELA" (Guiratinga/MT, 30/09/2026): o acessorio que evapora a agua do dreno,
// e nao o aparelho — entrava pelo "split".
// e a "MANGUEIRA PARA DRENO DE AR CONDICIONADO" (Corumba/MS, item 100, 01/10/2026):
// a mangueira na frente e o acessorio; depois do aparelho ("bicos e mangueiras"
// do aspirador) ela fica
// e o manometro (manifold) de refrigerista, ferramenta "PARA AR CONDICIONADO SPLIT"
// (Sinop/MT, item 268, 05/10/2026)
// (e "aparador", "refeicao", "almoco", "toalha"..., o movel, a comida e a mesa
// do buffet: ver o fim da VETO_ITEM)
// (e "esteira para": a "esteira para forno turbo" e acessorio, o "BUFFET ELETRICO
// ... COM ESTEIRA PARA APOIAR O PRATO" de Bombinhas/SC e o buffet, 14/10/2026)
const VETO_SO_NA_FRENTE = ["conjunto de exaustao","conjunto exaustao","sistema de exaustao","kit de exaustao","kit exaustao","conjunto exaustor","conjunto de exaustor","kit exaustor","caixa em pvc","caixa de pvc","caixa pvc","caixa de passagem","caixa para instalacao","caixa p/ instalacao","caixa de instalacao","caixa para pre instalacao","caixa para pre-instalacao","caixa de pre-instalacao","conjunto ventilacao","conjunto de ventilacao","pote","potes","queimador","gas liquefeito","botijoes","carga de gas","gas de cozinha","gas glp","glp p13","glp p-13","glp (p13)","esteira para","aparador","refeicao","refeicoes","almoco","jantar","lanche","toalha","concha","display","evaporador de agua","mangueira","chapa fogao","chapa para fogao","chapa bifeteira","chapa bifeira","balcao multiuso","balcao para forno","balcao para micro","bucha","difusor","motor ventilador","motor do ventilador","motor de ventilacao","masseira","manometro","manifold","suporte para tv","suporte de tv","pedestal para","suporte pedestal","armario","prateleira",
"embalagem","embalag","saco","sabao","detergente","limpa forno","limpador","desengordurante","amaciante","lava roupas em po",
"refil","filtro refil","unidade filtrante","elemento filtrante","filtro purificacao","disco abrasivo","manta abrasiva",
"cooler","gabinete","nobreak","no-break","conector","gas refrigerante","gas refrigeracao","pecas e acessorios","pecas /","pecas/",
"peca / acessorio","peca/acessorio","acessorio para equipamento","placa eletronica","compressor","separador de oleo",
"resfriador de liquido","condensador","termometro","isqueiro","acendedor","garrafa plastica","pote plastico",
"suporte dispenser","dispenser","escova","carrinho","carro material","carro balde","panela","frigideira","copos","jogo 12",
"switch","ventilador centrifugo","aparelho de cha","cuba cuba","cubas buffet","cuba buffet","cuba gn","cubas gn","apoio de pratos","fatiador manual","controle do ventilador","controle para ventilador","dimmer","capacitor","cadeira","niple","kit registro","kit de limpeza","kit limpeza","conjunto para limpeza","coletor lixo","martelo","coador de pano","coador pano",
"filtro ar condicionado","filtro de ar","controle de ventilador","controle universal","controle remoto universal",
"controle remoto tipo:","chave controle","botijao de gas","pano multiuso","cabine","torneira de parede","torneira para pia",
"tubo de ferro","tubo de cobre","tubo cobre","suporte para televis","suporte de televis","suporte de videocassete",
"tampao","resistencia aquecedor","luva termica","prato fundo","alicate","removedor de","ralador/fatiador","liner",
"placa aquecedora","boia para","porca flange","valvula de servico","valvula de servicos","kit placa","bolsa coletora",
"fita de pvc","micro motor","ima de geladeira","ima geladeira","reservatorio bebedouro","dreno ar condicionado",
"bomba dreno","termostato aplicacao","grelha material","filme de pvc","filme pvc","papel filme","rolo plastico",
"suporte para freezer","suportes para freezer","agricol","estrado",
"balde","filtro","suporte","rack","ferramenta","gaiola","jarra plastica","jarra graduada","jarra - do tipo","jarra do tipo","disco","kit manual","utensilio",
// 21/09/2026: "Tampo e rodatampo em granito para balcao de cozinha ... recorte
// para cuba, fogao cooktop" (Ipora do Oeste/SC) e "Mesa de apoio para forno"
// (Arvorezinha/RS). "Fogao ... com tampo de vidro" fica.
"tampo","granito","mesa de apoio","borracha vedacao","borracha de vedacao","marmore",
// 29/09/2026: painel eletrico de bomba que termina em "e ventilador"
// (Vicentinopolis/GO). "Ar condicionado ... painel eletronico" fica.
"painel montado","painel eletrico","quadro de comando","soft start","soft. start",
// 15/10/2026: o conteiner de escritorio "com fornecimento de aparelho de
// ar-condicionado" (UNIFEI, Itabira/MG, edital 150, item 27, R$ 56 mil), o
// adesivo de ima (Pedra do Anta/MG) e o servico de entulho "com afericao por
// balanca" que o PNCP marcou como material (Braganey/PR, edital 67, item 1)
"container","conteiner","adesivo","recebimento, tratamento","destinacao final",
// e as ferramentas (15/10/2026, ver o VETO_ITEM)
"furadeira","parafusadeira","serra tico","tico-tico","tico tico","martelete","martelo demolidor","demolidor","corte plasma","corte a plasma","corte de plasma","serra copo","serra-copo","esmerilhadeira","esmirilhadeira","rocadeira","motosserra","soprador termico","lixadeira",
// 15/10/2026: o desumidificador ("desumidificador de ar tambem nao cotamos")
"desumidificador",
// e a chapa de grelhar carnes e o char broiler ("nem chapa para grelhar carnes",
// 15/10/2026). A sanduicheira com "chapa grill" e o fogao "com chapa bifeteira" ficam.
"chapa assadeira","chapa para grelhar","chapa de grelhar","chapa lisa","chapa a gas","chapa industrial","chapa de coccao","chapeira","char broiler","charbroiler",
// e a correia (20/10/2026, ver o VETO_ITEM). E o "eliptico" do aparelho de
// academia, que vetava em qualquer ponto e derrubava a "Batedeira planetária,
// potência mínima de 700W ... movimentos planetários" de batedor eliptico
// (Rancho Alegre/PR, edital 38, item 19, 20/10/2026): so na frente.
"correia","eliptico","apartamento","marmita","termostato","torneira","estabilizador",
"kit p/ instalar","kit para instalar","kit de instalacao","kit instalacao","kit para instalacao","kit p/ instalacao","automovel","automoveis","viatura",
// e o ventilador centrifugo de processo ("Ventilador Centrífugo com pás voltadas
// para trás tipo Limit load ... Vazão m³/h: 5.058; Pressão", Tres Passos/RS,
// edital 184, 20/10/2026): equipamento de ventilacao industrial, como o exaustor
"ventilador centrifugo","ventiladores centrifugos",
// 30/10/2026: o prato de louca que so cita o micro-ondas ("PRATO – NA COR BRANCA, FUNDO,
// DE PORCELANA. VAI AO MICROONDAS E AO FREEZER", Doutor Mauricio Cardoso/RS, edital 48,
// item 66; usuario: "prato nao cotamos"). So na frente: o "prato giratorio" do forno fica.
"prato","pratos",
// 11/12/2026: a tenda inflavel com motoventilador ("Tenda Inflável material: nylon ... acessórios:
// motoventilador", UTFPR, Curitiba/PR, edital 107, itens 246 e 247; usuario: "nao cotamos tenda").
// So na frente: o "climatizador evaporativo para tendas e eventos" fica.
"tenda","tendas",
// 11/12/2026: a bomba de vacuo/drenagem do ar-condicionado e o armario aereo, so na frente: o "ar
// condicionado ... com bomba de drenagem inclusa" fica (ver o VETO_ITEM)
"bomba de vacuo","bomba de drenagem","bomba de dreno","aereo","aereos"];

const RE_VAN = new RegExp('(^|[^a-z])vans?([^a-z]|$)');

// 5.3b - refrigeracao cientifica/hospitalar (decisao do usuario em 31/08/2026).
// Camara de vacina, refrigerador de imunobiologicos e freezer de hemocomponentes
// sao outro mercado - Indrel, Fanem, Nova Etica - com registro na Anvisa e faixa
// de temperatura controlada, nao linha branca.
//
// So vale para itens de REFRIGERACAO, e isso e proposital: 'laboratori' solto
// derrubaria "Aspirador Po/Liquido, potencia 1.200, aplicacao: laboratorio"
// (Rio Verde/GO), que e produto legitimo. Escopar na categoria resolve sem
// precisar adivinhar o contexto pelo texto.
// (e o banco de gelo, que o catalogo chama de "Resfriador De Liquido": "capacidade util entre 1.000
// e 1.200 litros ... agua gelada para processos industriais, especialmente para
// pasteurizacao", IFC Rio do Sul, Blumenau/SC, edital 458, item 14 — usuario, 15/10/2026:
// "banco de gelo sai". O "resfriador de liquido" do VETO_ITEM so vale na frente de outro
// produto; aqui ele e o produto)
const VETO_RF_CIENT = ['imunobiolog','termolab','hemocompon','laboratori','vacina','cientific','resfriador de liquido','banco de gelo'];
// O aquecedor HALOGENO saiu do radar (usuario, 30/09/2026: "pode remover
// aquecedor alogenio"): Arvorezinha/RS e Borrazopolis/PR, os dois de 1.200 W. O
// aquecedor de ambiente de outro tipo (ceramico, a oleo, termoventilador)
// continua em "Outros". So na categoria dele: "lampada halogena" e a luz do
// forno, e o forno fica.
const VETO_OT_HALOGENO = ['halogen','alogen'];
// e o aquecedor de ANIMAIS: "Campanula (Resistencia) Refletora de Calor Eletrica ...
// destinada ao aquecimento localizado de animais em criacao, especialmente indicada
// para suinocultura e avicultura" (IFC Rio do Sul, Blumenau/SC, edital 458, item 11,
// 15/10/2026), o mesmo mercado da balanca veterinaria
const VETO_OT_ANIMAIS = ['campanula','avicultura','suinocultura','pintinho','leitoes','aves e suinos','animais em criacao'];
// e o aquecedor de FOLHAS de papel: "AQUECEDOR DE FOLHAS: EQUIPAMENTO ELETRICO PARA
// AQUECIMENTO E SECAGEM DE FOLHAS DE PAPEL" (Nova Padua/RS, edital 25, item 7; usuario,
// 07/12/2026: "aquecedor de folhas nao cotamos")
const VETO_OT_FOLHAS = ['aquecedor de folha','aquecedor de papel','aquecedor para folha','aquecedor para papel','folhas de papel','secagem de folha','secagem de papel'];
// e o aquecedor de AGUA que o orgao nao chama de "aquecedor de agua": "Aquecedor a gas,
// bivolt, minimo 12L/min, incluso kit de instalacao" (Pien/PR, edital 91, item 3). O
// aquecimento de agua saiu em 23/09/2026 (ver o VETO_ITEM), e a vazao em litros por
// minuto diz que e de agua
const VETO_OT_AGUA = ['l/min','litros/min','litros por min','lts/min','aquecimento de agua','aquecedor instantaneo'];

// A VETO_GE_GRUPO, que separava o grupo gerador trifasico do portatil, durou um
// dia: em 24/09/2026 o usuario tirou o gerador inteiro e a categoria GE saiu da
// tabela. Os nomes de gerador estao todos no VETO_ITEM.

// 5.3d - balanca medica e de laboratorio (01/09/2026). "balanca" entrou como
// termo e trouxe 143 itens, dos quais 95 sao de outro mercado: antropometrica
// (pediatrica, para obeso, de bioimpedancia), analitica de laboratorio com
// resolucao de 0,0001 g, e ate uma cama hospitalar e uma mesa de apoio para
// balanca. Sobram as comerciais e industriais: cozinha, plataforma, eletronica
// digital. A categoria saiu em 23/09/2026 e voltou em 14/10/2026 com esta lista.
//
// Escopado em BL, como o VETO_RF_CIENT e em RF: "paciente" e "corporal" soltos
// derrubariam item legitimo de outra categoria. "antopometr" nao e erro meu, e
// como o orgao escreveu ("BALANCA ANTOPOMETRICA ADULTO"). E o veto e por
// PRODUTO, nao pela palavra: "balanca precisao" veta a balanca de precisao, mas
// "precisao minima de 5 g" na balanca comercial de 15 kg continua passando.
// (e a de laboratorio pelo nome do lote ou pela precisao: "Balança eletrônica de
// precisão de bancada", "Lote 1 - Instrumentos e equipamentos laboratoriais de
// pequeno porte", Ribeirao Preto/SP, edital 27, item 2, 20/10/2026)
// 21/10/2026: a balanca de PESAR PESSOAS volta ao radar, em todos os editais
// (usuario: "algumas balancas ficaram de fora deste edital", sobre a infantil,
// a adulta com regua antropometrica e a de obesos de Fenix/PR, edital 19; e,
// perguntado, "Sim, em todos os editais"). Sairam desta lista a antropometrica,
// a pediatrica e de bebe, a de obesos, a de bioimpedancia, a de banheiro e de
// vidro, a de 180 kg e a de pesar paciente. Continuam fora a de laboratorio
// (analitica, de precisao), a veterinaria, a de gado e a rodoviaria, e os
// outros produtos que citam balanca (incubadora, placa, cama hospitalar).
// A balanca de edital VETERINARIO e de animal, mesmo quando a descricao nao diz: Iturama/MG (edital
// 035, "AQUISIÇÃO DE MEDICAMENTOS, EQUIPAMENTOS, INSTRUMENTOS E PRODUTOS VETERINÁRIOS PARA CÃES E
// GATOS") tem a "BALANCA DIGITAL COM COLUNA 80X60 CM ... PESA ATE 200 KG" e a de filhotes, que, com a
// categoria suspensa, contavam para o piso e seguravam o edital com R$ 1.757 de aquecedor (usuario,
// 18/11/2026: "o veto nao é 4mil?"). So a balanca: o aquecedor do mesmo edital fica.
const OBJ_VETERINARIO = /veterinari|caes e gatos|clinica de animais|bem-estar animal|bem estar animal|zoonoses|castracao/;
const VETO_BL_MEDICA = ['laboratoriais','eletronica de precisao',
  'balanca analitica','analitica de precisao','balanca precisao','balanca de precisao','cama hospitalar',
  'mesa auxiliadora','tipo balanca','paleteira','pilha tipo bateria',
  // 04/09/2026: a palavra no meio da descricao de outro produto (a incubadora
  // neonatal "c/ balanca", a placa "aguarde a sua vez para entrar na balanca")
  'incubadora','placa sinalizadora','sinalizadora',
  // 16/09/2026: a semi-analitica de 0,001 g da UFSM e a rodoviaria de 120
  // toneladas, instalada e com obra civil, de Alcinopolis/MS
  'semi-analitica','semi analitica','semianalitica','rodoviaria',
  // 22/09/2026: "Balanca de laboratorio, tipo analitica, 0,0001 g" (Januaria/MG)
  'tipo analitica','balanca de laboratorio',
  // 14/10/2026, na volta da categoria: a de gado ("BALANCA PARA PESAGEM DE
  // BOVINOS", Sao Joao do Polesine/RS), o mesmo mercado da veterinaria que o
  // usuario ja tinha tirado em 10/09/2026 ("pesagem de animais", VETO_ITEM)
  'bovino','gado','pecuari','curral','suino','ovino','animais',
  // e a de pet: "BALANCA PARA FILHOTES ... CAPACIDADE: 15 KG DIVISAO: 5 G" (Iturama/MG, edital 035,
  // produtos veterinarios para caes e gatos, 18/11/2026). A do mesmo edital que nao se diz de
  // animal ("BALANCA DIGITAL COM COLUNA 80X60 CM ... PESA ATE 200 KG") sai pelo objeto (OBJ_VETERINARIO)
  'filhote','caes e gatos','pet shop',
  // e a de laboratorio que nao se diz analitica: "Balanca eletronica digital de
  // precisao, destinada a pesagem de materiais e amostras em atividades
  // laboratoriais" (UFSM, Santa Maria/RS, edital 140, item 72). Pela expressao,
  // nao pela palavra: a balanca de cozinha de Sao Jose do Inhacora/RS diz "sem
  // utilizacao para ... analises laboratoriais", e fica.
  'atividades laboratoriais','uso laboratorial','uso em laboratorio','para laboratorio','pesagem de amostras','materiais e amostras',
  // 15/10/2026: a veterinaria do canil (Castro/PR, edital 149, item 86)
  'veterinari',
  // 27/10/2026: a "balanca" da suspensao do carro ("Pivo Balanca Suspensao ...
  // Tipo Uso: Balanca Inferior, Aplicacao: Veiculo Chevrolet", Mogi das Cruzes/SP,
  // edital 90025, item 26; usuario: "nao cotamos")
  'suspensao','pivo','balanca inferior','balanca superior','veicul','automotiv',
  // e a analitica escrita como atributo do PNCP, "Balança, TIPO: Analítica, com quatro
  // casas decimais, CAPACIDADE MÁXIMA: 220g" (UEM, Maringa/PR, edital 1583, item 2)
  'tipo: analitica','casas decimais','uso: laboratorial'];

// A mesa inox que nao e de cozinha (15/10/2026, na entrada da categoria MI): a de
// hospital e de clinica — "MESA DE MAYO", "Mesa Ginecologica", "Mesa auxiliar
// hospitalar em aco inox", "MESA INSTRUMENTAL CIRURGICA", "MESA DE EXAMES FIXA
// EM ACO INOX", a auxiliar de 40 x 40 x 80 cm, a de refeicao de leito, "MESA
// PARA AUTOCLAVE", "Mesa para atendimento veterinario", "Mesa Para Anatomia
// ... necropsia", "Mesa auxiliar odontologica". A
// Digiplus cota a de cozinha (manipulacao, apoio, trabalho, com cuba).
const VETO_MI = ['mayo','ginecolog','hospitalar','hospital','cirurgic','instrumental','instrumentos','exame','necropsia','anatomia','autopsia',
  'veterinari','odontolog','procedimento','curativo','enfermagem','paciente','unidades de saude','autoclave','40x40x80','40 x 40 x 80',
  'mesa de refeicao','refeicao acoplada','cabeceira','elevatoria','pantograf','obstetric','massagem','maca',
  // e a bancada/mesa com PIA (usuario, 23/10/2026: "bancada com pia nao cotamos"; Goioere/PR,
  // edital 27, itens 58 e 59, "TAMPO/BANCADA DE PIA EM ACO INOX COM 01 CUBA"). A mesa de
  // trabalho "com cuba", sem pia, continua (15/10/2026). Com espaco ou sinal em volta: "copia" nao.
  ' pia ',' pia,',' pia.',' pia/','/pia ',' pias ','pia em aco','pia inox','pia de aco','tampo de pia','bancada de pia',
  // e a mesa desoperculadora de mel, de apicultura (usuario, 03/11/2026: "nao cotamos essa
  // mesa"; Mondai/SC, PE 65, item 20, "MESA DESOPERCULADORA 32 QUADROS COM ABA E PENEIRA INOX
  // 304", e Guaraciaba/SC, PCE 65, item 38)
  'desopercul','apicola','apicultura',
  // e a auxiliar hospitalar de 40 x 60 x 80, e as medidas em metros (16/11/2026, na volta da
  // categoria): "MESA AUXILIAR 60X40X80CM INOX COM RODÍZIOS" (Oliveira/MG, equipamentos
  // médico-hospitalares), "MESA AUXILIAR 40X60x80CM EM INOX" (Cruz Machado/PR), "DIMENSÕES 0,40M X
  // 0,60M X 0,80M" (São Marcos/RS, material ambulatorial) e "0,40m x 0,40m x 0,80m" (Gravataí/RS,
  // edital 251, que passou em 04/11)
  '40x60x80','40 x 60 x 80','60x40x80','60 x 40 x 80','0,40m x 0,40m x 0,80m','0,40 x 0,40 x 0,80',
  '0,40m x 0,60m x 0,80m','0,40 x 0,60 x 0,80','0,60m x 0,40m x 0,80m','0,60 x 0,40 x 0,80'];
// E a mesa de tampo de outro material, que so tem o pe ou a borda de inox. So no
// texto do EDITAL (veta-pelo-descritivo.mjs), nao no nome do PNCP: o catalogo que o
// orgao escolheu pode estar errado — o item 19 da UNILA (Foz do Iguacu/PR) e "Mesa
// Copa/Cozinha ... revestimento tampo: mdf com lamina de imbuia" no PNCP e "Produto
// inteiro fabricado em Aco Inox AISI 430 (Tampo e Estrutura)" no edital.
// E a de estrutura de outro material (usuario, 15/10/2026: "apenas cotamos mesas em
// INOX, demais mesas nao queremos"): "MESA DE SERVICO, TAMPO DE INOX ..., ESTRUTURA
// EM ACO CARBONO, COM PINTURA EPOXI" (Assis Chateaubriand/PR, item 151).
const VETO_MI_TAMPO = ['mdf','mdp','madeira','granito','formica','melamin','aco carbono','pintura epoxi','pintura eletrostatica'];

// ---------------------------------------------------------------- utilidades
// Cada linha de progresso sai carimbada com o tempo decorrido.
//
// Sem isso ninguem sabia quanto a varredura realmente levava: o teto do job no
// GitHub Actions foi calculado sobre "uns 12 minutos", a varredura cresceu para
// 101, e em 07/09/2026 as tres janelas do dia morreram no teto sem gerar erro
// nem aviso — o site ficou quatro dias parado. Estimativa nao medida foi o que
// escondeu o problema, entao agora toda rodada se cronometra.
const T0 = Date.now();
const escreveErr = process.stderr.write.bind(process.stderr);
process.stderr.write = (txt, ...resto) => {
  const s = Math.round((Date.now() - T0) / 1000);
  const carimbo = String((s / 60) | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') + ' ';
  return escreveErr(String(txt).replace(/^(?=.)/gm, carimbo), ...resto);
};

const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ');
const limpa = s => String(s ?? '').replace(/\s+/g, ' ').trim();

// O PNCP derruba conexoes (ECONNRESET) acima de ~6 requisicoes simultaneas.
// Concorrencia baixa + backoff exponencial mantem a varredura em 0 erros.
async function getJson(url, tent = 7) {
  for (let i = 0; i < tent; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (i === tent - 1) throw e;
      await new Promise(res => setTimeout(res, 500 * Math.pow(2, i) + Math.random() * 300));
    }
  }
}

async function pool(itens, n, fn) {
  let i = 0, feitos = 0;
  const worker = async () => {
    while (i < itens.length) {
      const k = i++;
      await fn(itens[k], k);
      if (++feitos % 200 === 0) process.stderr.write(`  ${feitos}/${itens.length}\n`);
    }
  };
  await Promise.all(Array.from({ length: n }, worker));
}

// ---------------------------------------------------------------- 1. buscas
const res = new Map();
let errBusca = 0;
// Uma consulta por termo/UF, trazendo tudo de uma vez.
//
// Antes eram duas paginas de 50, e isso perdia edital em silencio. A lista vem
// ordenada por data e nao para de crescer enquanto a varredura roda: um edital
// publicado entre o pedido da pagina 1 e o da pagina 2 empurra todo mundo uma
// posicao para baixo, e quem estava na fronteira das duas paginas escorrega de
// uma para a outra sem aparecer em nenhuma. Foi o que aconteceu com
// Severinia/SP em 08/09/2026: ventiladores de R$ 210 mil, prazo no dia
// seguinte, portal BLL, passava em todos os filtros — e simplesmente nao
// estava na lista. Estava na posicao 51 de 115 para "ventilador"/SP.
//
// tam_pagina=500 devolve tudo num pedido so nos termos medidos (o maior era
// "material eletrico"/SP com 208), entao nao ha fronteira para escorregar. De
// quebra sao 352 consultas em vez de 704, o que encurta a fase mais demorada.
// Se algum termo passar de 500, o laco abaixo pega o resto.
const TAM_PAGINA = 500;
const jobs = [];
// Os estados vao juntos na mesma busca ("PR|RS|SP|SC"), desde 29/12/2026: o resultado e o mesmo, e sao
// 68 consultas em vez de 310. O PNCP corta parte das conexoes (naquele dia, 27 das 310 ficaram sem
// resposta e um edital aberto sumiu da lista), e cada consulta a menos e uma falha a menos.
for (const t of TERMOS) jobs.push([t, UFS.join('|'), 1]);
// e a busca das batedeiras, nos estados de UFS_BATEDEIRA (30/11/2026)
const consultasBatedeira = TERMOS_BATEDEIRA.length;
for (const t of TERMOS_BATEDEIRA) jobs.push([t, UFS_BATEDEIRA.join('|'), 1]);

process.stderr.write(`Buscas: ${jobs.length} consultas\n`);
const buscaUrl = ([t, u, p]) => `https://pncp.gov.br/api/search/?q=${encodeURIComponent(t)}&tipos_documento=edital&ordenacao=-data&pagina=${p}&tam_pagina=${TAM_PAGINA}&status=recebendo_proposta&ufs=${encodeURIComponent(u)}`;
let falhas = [];
const sobras = [];      // termos que passaram de TAM_PAGINA e pedem outra pagina
// Guarda os editais da resposta e devolve as paginas que ainda faltam daquele termo. A repescagem usa a
// mesma funcao: a primeira pagina que so respondia nela perdia as seguintes.
const guarda = (j, d) => {
  for (const it of (d.items || [])) res.set(it.numero_controle_pncp, it);
  const mais = [];
  if (j[2] === 1) for (let p = 2; (p - 1) * TAM_PAGINA < (+d.total || 0); p++) mais.push([j[0], j[1], p]);
  return mais;
};
// (de tres em tres, e nao de seis: o PNCP corta quem pergunta depressa demais, 29/12/2026)
await pool(jobs, 3, async (j) => {
  try {
    sobras.push(...guarda(j, await getJson(buscaUrl(j))));
  } catch { falhas.push(j); }
});
if (sobras.length) {
  process.stderr.write(`  ${sobras.length} consulta(s) passaram de ${TAM_PAGINA} resultados\n`);
  await pool(sobras, 4, async (j) => {
    try {
      guarda(j, await getJson(buscaUrl(j)));
    } catch { falhas.push(j); }
  });
}
// A repescagem insiste. Ate 29/12/2026 era uma volta so, logo em seguida e de duas em duas, e nos 22
// dias anteriores sobraram de 1 a 27 buscas sem resposta por dia: cada uma e um termo inteiro de um
// estado que ninguem olhou. Em dia ruim o PNCP corta a maior parte das conexoes na hora (29/12/2026: de
// cada oito pedidos, um respondia) e a seguinte passa: aqui vai uma de cada vez, a cada tres segundos, ate
// todas responderem. Com teto de 40 minutos, para o dia em que a busca esta mesmo fora do ar.
const espera = ms => new Promise(x => setTimeout(x, ms));
const tetoRepescagem = Date.now() + 40 * 60 * 1000;
for (let volta = 1; falhas.length && Date.now() < tetoRepescagem; volta++) {
  process.stderr.write(`  repescagem ${volta}: ${falhas.length} consultas\n`);
  await espera(10000);
  const resto = falhas; falhas = [];
  for (const j of resto) {
    if (Date.now() > tetoRepescagem) { falhas.push(j); continue; }
    try {
      falhas.push(...guarda(j, await getJson(buscaUrl(j), 1)));
    } catch { falhas.push(j); }
    await espera(3000);
  }
}
errBusca = falhas.length;
// Nomear a consulta que ficou de fora: uma falha e um pedaco da varredura que
// nao aconteceu, e sem o termo/UF nao da para saber se o buraco importa.
const naoConsultados = falhas.map(([t, u, p]) => `${t}/${u} p${p}`);
process.stderr.write(`  ${res.size} editais unicos, ${errBusca} erros\n`);
if (errBusca) process.stderr.write(`  sem resposta: ${naoConsultados.join(', ')}\n`);

// E o edital que ja estava na lista, continua no prazo e nao veio em nenhuma busca: conferido um por
// um no PNCP, para a busca que falhou nao tirar da lista edital aberto (ver da-lista-anterior.mjs).
let daAnterior = { voltam: [], semResposta: [], sairam: [] };
try {
  const anterior = JSON.parse(fs.readFileSync(path.join(DIR, 'docs', 'dados.json'), 'utf8'));
  const vieram = new Set([...res.values()].map(o => `${o.orgao_cnpj}/${o.ano}/${o.numero_sequencial}`));
  // (com teto de 15 minutos e parando na terceira sem resposta seguida: com a consulta fora do ar,
  // todos ficam na lista do mesmo jeito, e insistir so atrasa o resto)
  const tetoAnterior = Date.now() + 15 * 60 * 1000;
  let mudas = 0;
  daAnterior = await daListaAnterior(anterior, vieram, async caminho => {
    const [c, a, s] = caminho.split('/');
    for (let t = 0; t < 20 && mudas < 3 && Date.now() < tetoAnterior; t++) {
      await espera(3000);
      try {
        const r = await fetch(`https://pncp.gov.br/api/consulta/v1/orgaos/${c}/compras/${a}/${s}`, { signal: AbortSignal.timeout(20000) });
        if (r.status === 404) { mudas = 0; return 'nao existe'; }
        if (r.ok) { const j = await r.json(); mudas = 0; return j; }
        if (r.status === 429) await espera(35000);
      } catch { /* de novo */ }
    }
    mudas++;
    return null;
  });
  for (const o of daAnterior.voltam) res.set(o.numero_controle_pncp, o);
} catch (err) { process.stderr.write('  a lista anterior nao foi conferida: ' + err.message + '\n'); }
process.stderr.write(`  ${daAnterior.voltam.length} da lista anterior fora da busca de hoje e ainda abertos${daAnterior.voltam.length ? ': ' + daAnterior.voltam.map(o => o.municipio_nome + '/' + o.uf + ' ' + o.title).join(', ') : ''}\n`);
if (daAnterior.semResposta.length) process.stderr.write(`  destes, sem resposta do PNCP: ${daAnterior.semResposta.join(', ')}\n`);
if (daAnterior.sairam.length) process.stderr.write(`  sairam pela situacao no PNCP: ${daAnterior.sairam.join(', ')}\n`);

// ------------------------------------------- 2. veto por objeto + data valida
const hoje = new Date();
const cands = [];
let vObj = 0, vData = 0, vMod = 0, vOrgao = 0, vDevedor = 0;
const porDevedor = {};
const porModalidade = {};
for (const o of res.values()) {
  const mod = Number(o.modalidade_licitacao_id);
  if (!(MOD_OK.has(mod) || (mod === MOD_PRESENCIAL && UF_PRESENCIAL.has(o.uf)))) {
    vMod++;
    const nome = o.modalidade_licitacao_nome || String(mod);
    porModalidade[nome] = (porModalidade[nome] || 0) + 1;
    continue;
  }
  if (!orgaoOk(o)) { vOrgao++; continue; }

  // 5.0c — devedor. Orgao que deve para a casa ou para as coligadas nao se cota
  // (decisao do usuario em 03/09/2026, lista de 13/07/2026). Aqui em cima, antes
  // da leitura de itens: e o filtro mais barato que existe, so compara nome.
  const dev = devedorDe(o.municipio_nome, o.uf, o.orgao_nome, o.unidade_nome, o.esfera_nome);
  if (dev) { vDevedor++; porDevedor[dev.nome] = (porDevedor[dev.nome] || 0) + 1; continue; }

  const f = o.data_fim_vigencia;
  const dt = f ? new Date(f) : null;
  if (!dt || isNaN(dt) || dt < hoje || dt.getFullYear() > 2030) { vData++; continue; }
  const txt = norm((o.description || '') + ' ' + (o.title || ''));
  // (nos estados das batedeiras o edital e quase sempre generico — "material
  // permanente", "mobiliario e equipamentos escolares" — e so a batedeira entra:
  // ali vale so o veto de objeto que vale sempre, e os outros itens saem um a um.
  // Usuario, 01/12/2026: "se no edital tiver outros itens, pode retirar, e deixar
  // apenas as batedeiras, o edital nao precisa ser especificamente apenas de batedeira")
  const vo = vetoDoObjeto(txt);
  if (vo && (!UFS_BATEDEIRA.includes(o.uf) || vo === 'van' || VETO_OBJ_SEMPRE.has(vo))) { vObj++; continue; }
  cands.push(o);
}
console.error("Candidatos: " + cands.length + " (modalidade " + vMod + ", orgao " + vOrgao + ", objeto " + vObj + ", data " + vData + ")");
console.error("  descartes por modalidade: " + JSON.stringify(porModalidade));

// ---------------------------------------------------------------- 3. itens
let errItens = 0;
process.stderr.write(`Itens: ${cands.length} leituras\n`);
// TODAS as paginas de itens. Ate 07/10/2026 a leitura era so da primeira, de
// 300: o edital de Alto Piquiri/PR tem 661 itens e os ventiladores 483 a 486
// nunca apareceram — e o edital cujo eletrodomestico so vem depois do item 300
// nem entrava no radar. Depois da ultima pagina o PNCP responde 200 com [].
const TAM_PAG_ITENS = 500;
const itensUrl = (o, p) => `https://pncp.gov.br/api/pncp/v1/orgaos/${o.orgao_cnpj}/compras/${o.ano}/${o.numero_sequencial}/itens?pagina=${p}&tamanhoPagina=${TAM_PAG_ITENS}`;
async function leItens(o) {
  const todos = [];
  for (let p = 1; p <= 20; p++) {
    const j = await getJson(itensUrl(o, p));
    const pag = Array.isArray(j) ? j : [];
    todos.push(...pag);
    if (pag.length < TAM_PAG_ITENS) break;
  }
  return todos.map(x => ({ d: x.descricao, m: x.materialOuServico, q: x.quantidade, v: x.valorUnitarioEstimado, u: x.unidadeMedida, n: x.numeroItem,
    b: x.tipoBeneficioNome, sit: x.situacaoCompraItemNome }));
}
await pool(cands, 6, async (o) => {
  try { o.__it = await leItens(o); } catch { o.__it = null; }
});
const semItens = cands.filter(o => o.__it === null || o.__it === undefined);
if (semItens.length) {
  process.stderr.write(`  repescagem de ${semItens.length} leituras\n`);
  await pool(semItens, 2, async (o) => {
    try { o.__it = await leItens(o); } catch { o.__it = null; }
  });
}
// O numeroItem do PNCP nem sempre e o numero do item.
//
// Em algumas compras o PNCP publica o ID interno no lugar da numeracao: Santo
// Antonio do Caiua/PR sai como 7965701, 7965702, 7965703 e o edital imprime
// 01, 02, 03. Quem le o resumo cota "o item 7965701", que nao existe.
//
// Nao se reescreve por suspeita: so quando a compra INTEIRA e uma corrida
// contigua que comeca alto demais para ser numeracao (a leitura sempre parte
// da pagina 1, entao numeracao de verdade comeca em 1). Ai a posicao na lista
// e o numero impresso — conferido no texto do edital de Santo Antonio do
// Caiua/PR (01, 02, 03), Barra do Garcas/MT (8), Itapirapua/GO (02) e Vale de
// Sao Domingos/MT (82).
//
// Contigua nao e preciso (28/09/2026): Inaja/PR publica IDs com buracos
// (8038590, 8038592, 8038624...) e o card mostrava "item 8038586" onde o
// edital imprime "07 Geladeira/refrigerador". Todos acima de 10.000 e em ordem
// crescente basta. Mesma regra no itens-embutidos.mjs.
function corrigeNumeracao(lista) {
  if (!Array.isArray(lista) || lista.length < 2) return lista;
  const ns = lista.map(x => x.n);
  if (ns.some(n => !Number.isInteger(n) || n <= 10000)) return lista;
  if (!ns.every((n, i) => i === 0 || n > ns[i - 1])) return lista;
  lista.forEach((x, i) => { x.n = i + 1; });
  return lista;
}
let idTrocado = 0;
for (const o of cands) {
  if (!o.__it) continue;
  const antes = o.__it.length ? o.__it[0].n : null;
  corrigeNumeracao(o.__it);
  if (o.__it.length && o.__it[0].n !== antes) idTrocado++;
}
if (idTrocado) process.stderr.write(`  ${idTrocado} compras vinham com ID no lugar do numero do item; renumeradas
`);

errItens = cands.filter(o => !o.__it).length;
process.stderr.write(`  ${errItens} erros\n`);

// ------------------------------------------------- 4. cinco filtros + dedupe
// A categoria e a do termo que aparece PRIMEIRO na descricao, que e o nome do
// produto: "Coifa para fogao industrial inox" (Triunfo/RS) e coifa, e caia em
// Coccao so porque a lista de Coccao vem antes na tabela (17/09/2026).
// O termo que aparece como USO de outro produto ("apto para micro-ondas",
// "aplicacao: refrigerador") nao conta: ver criaPosicaoDoTermo no veto-item.mjs.
const posicaoDoTermo = criaPosicaoDoTermo(CAT);
const cotaNaUf = criaCotaNaUf(posicaoDoTermo);
const classifica = d => { const m = posicaoDoTermo(d); return m ? m.c : null; };
// Termo que so aparece depois do caractere 400 de uma descricao longa nao e o
// produto, e citacao ou peca: "CONJUNTO REFEITORIO COM TAMPO INJETADO ... 10
// LUGARES" (Morrinhos/GO) entrou como Lavanderia pela palavra "calandra" na
// posicao 1.121. Nos 214 itens legitimos de 15 a 17/09/2026 o termo nunca
// passou da posicao 225.
const TERMO_LONGE = 400;

// Beneficio em uma letra. O PNCP manda a frase por extenso em cada item.
const beneficio = s => {
  const t = norm(s);
  if (t.includes('exclusiva')) return 'E';
  if (t.includes('cota')) return 'C';
  if (t.includes('sem beneficio')) return 'S';
  // "Nao se aplica" e o tipoBeneficio 5 do PNCP, e nao era lido: 152 dos 951
  // itens de 25/09/2026 (16%), em 24 editais, ficavam sem letra nenhuma e o
  // card nao dizia nada sobre ME/EPP. Para quem vai disputar, "nao se aplica" e
  // "sem beneficio" dao no mesmo — ninguem fica de fora —, mas sao valores
  // diferentes no PNCP, entao vai com letra propria em vez de virar "S".
  if (t.includes('nao se aplica')) return 'N';
  return '';
};

// 5.7 - item ja cancelado. O PNCP mantem no /itens o que foi anulado, revogado
// ou cancelado, e sem olhar isso o resumo mandava cotar item morto: eram 96 na
// varredura de 01/09/2026. So o item sai; o edital continua pelos outros.
// E o item DESERTO, fracassado, cancelado ou revogado tambem (14/10/2026): o
// aquecedor do item 1 de Sapiranga/RS (edital 79) estava "Deserto" no PNCP
// desde 13/10, com os outros 28 itens "Em andamento", e ia para o card.
const itemVivo = s => !/anulado|cancelado|deserto|fracassado|revogado/.test(norm(s));
// 5.3c - "projetor" veta projetor de video avulso, que nao e produto da casa,
// mas lousa digital costuma ser descrita "com projetor integrado" e seria
// derrubada junto. Escopar o veto para fora da categoria LD resolve sem ter de
// adivinhar o contexto pelo texto — mesmo recurso do VETO_RF_CIENT.
// "em mdf"/"de mdf" vetam movel (torre de micro-ondas, rack de TV) em qualquer
// ponto da descricao, mas em climatizacao o MDF e a PA do ventilador de teto:
// "Ventilador de teto com 3 pas de MDF, com luminaria" (Votuporanga/SP, item
// 213, 28/09/2026) saia do radar. Nenhum aparelho de climatizacao e feito de
// MDF, entao ali o termo nao veta.
// "veicul" tira o aparelho de carro (geladeira, ar de veiculo), mas a lavadora
// de alta pressao, que voltou em 08/10/2026, se descreve "para limpeza de
// pisos, paredes, areas externas, VEICULOS" (Bonito/MS): em "Para lavar" nao veta.
// (e a fisioterapia, que tira o aparelho de clinica mas e o uso do andador e da
// muleta: "andador articulado ... indicado para fisioterapia", 28/10/2026)
const VETO_FORA_DE = { projetor: 'LD', 'em mdf': 'CL', 'de mdf': 'CL', veicul: 'LV', fisioterapia: 'MO' };
const vetoDoItem = criaVetoItem({ VETO_ITEM, VETO_SO_NA_FRENTE, VETO_FORA_DE, RE_VAN, posicaoDoTermo });
const temVeto = (d, cat) => !!vetoDoItem(d, cat);

let vPiso = 0, vCient = 0, vCancel = 0;
const st = { objServ: 0, itemServ: 0, itemInstala: 0, semItem: 0, ok: 0 };
const bruto = [];
for (const o of cands) {
  const obj = norm((o.description || '') + ' ' + (o.title || ''));
  const objLimpo = objetoSemKit(obj);
  let instalaNoObjeto = false;
  // (a montagem ou instalacao do objeto e dos moveis e aparelhos do edital, nao da
  // batedeira: no estado das batedeiras ela nao derruba o edital — 01/12/2026)
  if (!UFS_BATEDEIRA.includes(o.uf) && servicoEm(SERV_OBJ, objLimpo, o.uf)) {
    const soInstalacao = !objLimpo.includes('mao de obra');
    if (soInstalacao && (objetoMisto(objLimpo) || OBJ_CONDICIONAL.test(objLimpo))) instalaNoObjeto = true;
    else { st.objServ++; continue; }
  }

  const interesse = [];
  let servico = false;
  // nos estados de UFS_BATEDEIRA so a batedeira planetaria industrial existe: o
  // resto do edital nem e olhado, nem o servico (30/11/2026)
  const soBatedeira = UFS_BATEDEIRA.includes(o.uf);
  for (const it of (o.__it || [])) {
    // O texto LIMPO do HTML, como o que vai para a lista: o PNCP devolve
    // "PURIFICADOR DE &Aacute;GUA" e "<p><strong>", e o cru nao casava com
    // "purificador de agua" — o purificador do item 4 de Santo Cristo/RS ficava
    // sem categoria (05/10/2026).
    const d = norm(limpaTextoPncp(it.d));
    const cat = classifica(d);
    if (!cat || posicaoDoTermo(d).i > TERMO_LONGE) continue;
    if (soBatedeira && !batedeiraPlanetariaIndustrial(d, '', posicaoDoTermo, { semDescritivo: true, valor: +it.v || 0 })) continue;
    // O buffet de COMIDA ("Buffet Buffet", servico de Arapongas/PR a R$ 128,21
    // x 1.920; "prestacao de servico de buffet completo") nao e servico sobre o
    // movel que a Digiplus vende: o item sai sozinho, sem marcar o edital
    // inteiro como de servico (14/10/2026, quando o buffet entrou com qualquer
    // nome).
    if (posicaoDoTermo(d).t === 'buffet' && (it.m !== 'M' || temVeto(d, cat))) continue;
    if (it.m !== 'M') {
      if (soInstala(d, o.uf)) { if (instalacaoQueCotamos(d, cat)) interesse.push([cat, it, d]); continue; }
      servico = true; break;
    }
    // o servico cadastrado como material abre a descricao: "Instalacao Split
    // 9.000 12.000 BTUs", "Reposicao de gas para Split", "Higienizacao Split"
    // (Cachoeira do Sul/RS), "SERVICO MANUTENCAO: calibracao das balancas"
    // (Osorio/RS). A mesma palavra DEPOIS do aparelho e descricao dele.
    // Tem de ABRIR a descricao: "Esponja de limpeza (lava loucas)" e esponja,
    // e derrubava o edital de limpeza de Herculandia/SP com o aspirador junto.
    // Alem do numero solto na frente, o rotulo de LOTE/ITEM/GRUPO: o item 17 de
    // Porto Alegre/RS e "Lote 1 - DEMOLICAO BEBEDOURO C/REMOCAO DE ENTULHOS", e
    // com o "lote 1 - " no caminho a palavra de servico nao abria a descricao
    // (25/09/2026).
    const dAberto = d.replace(/^[^a-z]*(?:(?:lote|item|grupo)\s*)?(?:\d+\s*[-–:]\s*)?/, '');
    const serv = SERVICO_NA_FRENTE.exec(dAberto);
    if (serv && serv.index === 0 && !SO_DIZ_A_MONTAGEM.test(dAberto)) {
      if (UF_INSTALA.has(o.uf) && /instalacao|montagem/.test(serv[0]) && !/desinstalacao/.test(serv[0])) {
        if (instalacaoQueCotamos(d, cat)) interesse.push([cat, it, d]);
        continue;
      }
      servico = true; break;
    }
    if (SERVICO_NO_MATERIAL.test(d)) { servico = true; break; }
    if (!UF_INSTALA.has(o.uf) && (INSTALACAO_NO_MATERIAL.test(d) || (instalaNoObjeto && instalavel(d, cat)) || (['CL', 'CX'].includes(cat) && OBJ_INSTALADOS.test(objLimpo)))) { st.itemInstala++; continue; }
    interesse.push([cat, it, d]);
  }
  if (servico) { st.itemServ++; continue; }

  const keep = [];
  let valSuspenso = 0;
  for (const [cat, it, d] of interesse) {
    if (temVeto(d, cat)) continue;
    if (cat === 'RF' && VETO_RF_CIENT.some(v => d.includes(v))) { vCient++; continue; }
    if (cat === 'BL' && (VETO_BL_MEDICA.some(v => d.includes(v)) || OBJ_VETERINARIO.test(objLimpo))) continue;
    if (cat === 'MI' && VETO_MI.some(v => d.includes(v))) continue;
    if (cat === 'MO' && !MO_NA_FRENTE.test(d)) continue;
    if (cat === 'LV' && lavaLoucas(d)) continue;
    if (cat === 'OT' && VETO_OT_HALOGENO.some(v => d.includes(v))) continue;
    if (cat === 'OT' && VETO_OT_ANIMAIS.some(v => d.includes(v))) continue;
    if (cat === 'OT' && (VETO_OT_FOLHAS.some(v => d.includes(v)) || VETO_OT_AGUA.some(v => d.includes(v)))) continue;
    if (!soBatedeira && !cotaNaUf(o.uf, d, '', true)) continue;
    if (cat === 'PR' && amassadeiraRapida(d)) continue;
    if (cat === 'PR' && chaleiraDeFogao(d)) continue;
    if (!itemVivo(it.sit)) { vCancel++; continue; }
    const v = +it.v || 0;
    if (v > 0 && v < PISO_ITEM && !SEM_PISO.some(p => d.includes(p)) && !salvoPeloVolume(v, +it.q || 0)) continue;
    // e fora de RS e SC, ate R$ 300 so com 10 unidades ou mais (ver FAIXA_SO_COM_VOLUME)
    if (v > 0 && foraDaFaixa(o.uf, v, +it.q || 0)) continue;
    // a categoria suspensa conta para o piso e nao entra (ver CATEGORIAS_SUSPENSAS)
    if (CATEGORIAS_SUSPENSAS.includes(cat)) { valSuspenso += Math.round(+it.q || 0) * v; continue; }
    // Posicoes 0-3 sao as antigas; 4 e 5 vieram com o resumo mais completo
    // (01/09/2026) e 6 logo depois. Acrescente sempre no fim: a pagina le por indice.
    //
    // O beneficio vai como letra para nao repetir a frase inteira 12 mil vezes
    // no JSON: E = exclusiva ME/EPP, C = cota reservada, S = sem beneficio.
    // Nao e detalhe: 41% dos itens da varredura de 01/09 sao exclusivos de
    // ME/EPP, e quem nao e ME/EPP nem pode disputar.
    keep.push([cat, Math.round(+it.q || 0), Math.round(v * 100) / 100, limpaTextoPncp(it.d),
               limpa(it.u), +it.n || 0, beneficio(it.b)]);
  }
  if (!keep.length) { st.semItem++; continue; }

  const qtd = keep.reduce((s, x) => s + x[1], 0);
  const val = Math.round(keep.reduce((s, x) => s + x[1] * x[2], 0));
  // (com o valor dos itens de categoria suspensa, que nao entram mas contam)
  // (so os itens que se cotam: o valor da categoria suspensa nao conta desde 02/12/2026)
  if (val > 0 && val <= (soBatedeira ? PISO_EDITAL_BATEDEIRA : PISO_EDITAL)) { vPiso++; continue; }
  bruto.push({
    mun: limpa(o.municipio_nome), uf: o.uf, org: limpa(o.orgao_nome), ed: limpa(o.title),
    // cabecalho padrao do edital: objeto e o que faltava, e e o campo mais importante
    obj: limpaTextoPncp(o.description), uni: limpa(o.unidade_nome),
    mod: limpa(o.modalidade_licitacao_nome), pub: o.data_publicacao_pncp || null,
    fecha: o.data_fim_vigencia, qtd, val,
    // acrescentados em 01/09/2026: abertura das propostas, esfera do orgao e
    // situacao do edital. A abertura e o que diz quando a sessao comeca — o
    // encerramento sozinho nao contava metade da historia.
    abre: o.data_inicio_vigencia || null, esfera: limpa(o.esfera_nome),
    sit: limpa(o.situacao_nome), portal: null, exige: null,
    // para montar o link do Compras.gov.br quando o PNCP nao traz (participar.mjs)
    uasg: String(o.unidade_codigo || ''), modId: Number(o.modalidade_licitacao_id) || 0,
    path: `${o.orgao_cnpj}/${o.ano}/${o.numero_sequencial}`, it: keep,
    // o topico separado das batedeiras (30/11/2026); vazio e a lista principal
    topico: soBatedeira ? 'batedeira' : null,
  });
  st.ok++;
}

// As duplicatas (5.5) sao decididas DEPOIS do filtro por portal (4c) — ver la.
const fin = [...bruto];

// ------------------------------------------------ 4c. filtro por portal
// Serializado de proposito: a API de consulta tem cota curta e uma rajada
// derruba tudo por 30 s. Sao uns 250, entao custa uns 5 min.
process.stderr.write('Portais: ' + fin.length + ' consultas (serializadas)\n');
let vPortal = 0, errPortal = 0;
const porPortal = {};
// API fora do ar: depois de 6 sem resposta seguidos para de insistir edital
// por edital e so testa de novo a cada 20. Os que ficam sem consulta seguem a
// regra do "sem resposta" logo abaixo (valem pela plataforma escrita no edital).
let seguidas = 0, pulados = 0;
// Quem publicou cada edital ja consultado, com o link do portal
// (publicadores.json). O publicador nao muda, e com a consulta fora do ar a
// varredura de 22/09/2026 trouxe de volta uns trinta editais do IPM, da
// Fiorilli, da AZ Informatica, do Licitar Digital: sem resposta e sem
// plataforma legivel, o edital fica. Com o publicador guardado de um dia em
// que a consulta respondeu, a regra de baixo decide igual nos dois dias.
const ARQ_PUBLICADORES = path.join(DIR, 'publicadores.json');
let publicadores = {};
try { publicadores = JSON.parse(fs.readFileSync(ARQ_PUBLICADORES, 'utf8')); } catch { /* primeiro dia */ }
const hojeIso = new Date().toISOString().slice(0, 10);
let doCache = 0;
const doPublicador = e => {
  const x = publicadores[e.path];
  if (!x || !x.nome) return null;
  if (!e.link && x.link) e.link = x.link;
  doCache++;
  return x.nome;
};
for (let i = 0; i < fin.length; i++) {
  const e = fin[i];
  if (seguidas >= 6 && i % 20) { e.portal = doPublicador(e); errPortal++; pulados++; continue; }
  e.portal = await buscaPortal(e);
  if (e.portal === null) {
    errPortal++;
    if (++seguidas === 6) process.stderr.write('  a API de consulta nao responde; testando so a cada 20\n');
    e.portal = doPublicador(e);
  } else {
    seguidas = 0; porPortal[e.portal] = (porPortal[e.portal] || 0) + 1;
    if (e.portal) publicadores[e.path] = { nome: e.portal, link: e.link || '', visto: hojeIso };
  }
  if ((i + 1) % 50 === 0) process.stderr.write(`  ${i + 1}/${fin.length}\n`);
  await new Promise(x => setTimeout(x, 1200));
}
if (doCache) process.stderr.write(`  ${doCache} sem resposta decididos pelo publicador ja conhecido (publicadores.json)\n`);
// Guarda o que a consulta respondeu; o que nao aparece ha 90 dias sai.
{
  const limite = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  for (const [p, x] of Object.entries(publicadores)) if (!x.visto || x.visto < limite) delete publicadores[p];
  fs.writeFileSync(ARQ_PUBLICADORES, JSON.stringify(publicadores, null, 0) + '\n', 'utf8');
}
// Quem publicou num portal da casa fica. Os outros — publicados pelo sistema de
// gestao da prefeitura, ou sem resposta da consulta — valem pela plataforma
// escrita no edital (ver plataforma.mjs): Vila Flores/RS publica pela Tecnosweb
// e disputa no Pregao Banrisul, e fica; Pitangueiras/SP disputa no Licitar
// Digital, e sai, mesmo no dia em que a consulta falha. Ate 17/09/2026 a falha
// da consulta mantinha o edital e o publicador de fora o tirava, e a lista
// oscilava conforme a API respondia.
//
// Sem resposta E sem plataforma legivel no edital, o edital FICA: falha de rede
// nao pode virar exclusao silenciosa.
let vPortalTexto = 0;
const decide = new Map();
// Com teto de 60 min: com a consulta fora do ar sao uns 240 editais a ler, e em
// 21/09/2026 esta leitura levou quase 3 h. Passado o teto, o que falta fica
// sem plataforma lida — o sem resposta fica, o publicador de fora sai.
const tetoPlataforma = Date.now() + 60 * 60 * 1000;
let semTempo = 0;
await pool(fin.filter(e => !(e.portal !== null && portalOk(e.portal))), 4, async (e) => {
  if (Date.now() > tetoPlataforma) { semTempo++; return; }
  const linha = []; linha[7] = e.path;
  decide.set(e, await plataformaDoEdital(linha, e.obj));
});
if (semTempo) process.stderr.write(`  ${semTempo} sem plataforma lida: passou o teto de 60 min\n`);
const finP = fin.filter(e => {
  if (e.portal !== null && portalOk(e.portal)) return true;
  // O link da disputa que o PROPRIO PNCP da (linkSistemaOrigem) num portal da
  // casa vale por si: o pregao 263 de Porto Belo/SC e publicado pela
  // "ECustomize Consultoria em Software S.A", a empresa do Portal de Compras
  // Publicas, com o link portaldecompraspublicas.com.br/processos/SC/... (14/10/2026)
  if (e.link && linkDaCasa(e.link)) { vPortalTexto++; return true; }
  const plat = decide.get(e);
  if (plat && plat.daCasa) { vPortalTexto++; return true; }
  if (e.portal === null && !plat) return true;
  vPortal++; return false;
});
process.stderr.write(`  ${vPortal} fora dos portais da casa, ${vPortalTexto} ficam pela plataforma escrita no edital, ${errPortal} sem resposta${pulados ? ` (${pulados} nem consultados: API fora do ar)` : ''}\n`);
fin.length = 0; fin.push(...finP);

// 5.5 — duplicatas: mesmo municipio+uf+dia de encerramento+quantidade+valor.
// Depois do filtro por portal, e nao antes: o pregao 27/2026 de Sao Joao
// d'Alianca/GO esta no PNCP pela prefeitura, publicado pela BNC, e pelo Fundo
// Municipal de Assistencia Social, publicado pelo sistema de gestao (Megasoft).
// Com as duplicatas antes, ficou o registro da Megasoft (sequencial menor), o
// filtro por portal tirou esse, e o edital sumiu da lista de 30/09/2026 — a
// copia da BNC, que ficaria, ja tinha sido descartada.
// Usa o DIA e nao o horario exato: o mesmo edital republicado sai com alguns
// minutos de diferenca (ex. 12:30 e 13:01) e escapava do agrupamento.
// Das copias que passaram, fica a que o PROPRIO portal da disputa publicou: em
// 01/10/2026 as duas de Sao Joao d'Alianca passaram (a da Megasoft pela BNC
// escrita no edital), e ficou a do Fundo Municipal, pelo sequencial menor —
// "Edital nº (11749) | 27-0/2026", com o botao Participar na pagina inicial da
// BNC; a da prefeitura tinha o link do processo. Empatado, como antes: a que
// encerra primeiro, e entao o sequencial menor.
// (e o registro com o link da disputa num portal da casa ganha do registro do
// sistema da prefeitura, sem link: Porto Belo/SC tem os dois, 263 e PCE 72)
const doPortal = e => ((e.portal && portalOk(e.portal)) || (e.link && linkDaCasa(e.link)) ? 1 : 0);
const grupo = new Map();
for (const e of fin) {
  const k = `${e.mun}|${e.uf}|${e.fecha.slice(0, 10)}|${e.qtd}|${e.val}`;
  const a = grupo.get(k);
  if (!a) grupo.set(k, e);
  else if (doPortal(e) > doPortal(a) || (doPortal(e) === doPortal(a)
    && (e.fecha < a.fecha || (e.fecha === a.fecha && +e.path.split('/')[2] < +a.path.split('/')[2])))) grupo.set(k, e);
}
// E o mesmo orgao com o mesmo numero de edital no mesmo dia, quando os dois
// registros nao batem em quantidade e valor: o pregao 138/2026 de Bento
// Goncalves/RS entrou no PNCP pelo sistema da prefeitura (31 itens, R$ 1,01 mi)
// e pelo Pregao Banrisul como "0138/2026" (33 itens, R$ 1,05 mi) e saia duas
// vezes (22/09/2026). Fica o registro com mais itens; empatado, o mais novo.
const numEd = e => { const m = String(e.ed).match(/(\d+)\s*\/\s*(\d{4})/); return m ? (+m[1]) + '/' + m[2] : null; };
const porNumero = new Map();
for (const e of grupo.values()) {
  const n = numEd(e);
  const k = n ? `${e.path.split('/')[0]}|${e.mod}|${e.fecha.slice(0, 10)}|${n}` : e.path;
  const a = porNumero.get(k);
  if (!a || e.it.length > a.it.length || (e.it.length === a.it.length && +e.path.split('/')[2] > +a.path.split('/')[2])) porNumero.set(k, e);
}
grupo.clear();
for (const [k, e] of porNumero) grupo.set(k, e);
const unicos = [...grupo.values()].sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (a.mun < b.mun ? -1 : 1));

st.dup = fin.length - unicos.length;
fin.length = 0; fin.push(...unicos);



// ------------------------------------------------ 4b. arquivo oficial do edital
// O antigo botao apontava sempre para arquivos/1, e isso estava errado duas vezes:
// o arquivo 1 costuma ser "Pedido de compra" ou "ETP" (em Carlos Barbosa/RS o edital
// era o arquivo 7), e em alguns orgaos os sequenciais nem comecam em 1.
//
// O formato tambem nao da para adivinhar pelo titulo da listagem: 7 de cada 8 titulos
// sem extensao eram PDF assim mesmo. Quem sabe a verdade e o Content-Disposition, que
// um HEAD entrega sem baixar o arquivo.
const ehEdital = a => {
  const s = norm(a.tipoDocumentoNome || '');
  return s.includes('edital') || s.includes('aviso de contratacao');
};

function extDe(nome) {
  const n = String(nome || '').toLowerCase().split('?')[0].trim();
  const p = n.lastIndexOf('.');
  if (p < 0 || p === n.length - 1) return '';
  const e = n.slice(p + 1);
  return e.length <= 5 ? e : '';
}

function nomeDoCd(cd) {
  const s = String(cd || '');
  const i = s.indexOf('filename="');
  if (i < 0) return '';
  const j = s.indexOf('"', i + 10);
  return j < 0 ? '' : s.slice(i + 10, j);
}

// Entre os do tipo Edital, o que e o edital de verdade e, se o orgao republicou
// o edital inteiro, a versao mais nova (versao-do-edital.mjs, 13/10/2026): o
// primeiro do tipo Edital era o PARECER em Caarapo/MS e o edital ORIGINAL de
// Humaita/RS, com a sessao de 21/08 que a retificacao 2 adiou para 27/10.
async function melhorArquivo(lista, path) {
  if (!Array.isArray(lista) || !lista.length) return null;
  const ed = await escolheEdital(daListaDoPncp(lista), medidaPeloPncp(path));
  if (ed) return ed.escolhido.bruto;
  return lista.find(a => ehEdital(a) && extDe(a.titulo) === 'pdf')
      || lista.find(a => ehEdital(a))
      || lista.find(a => extDe(a.titulo) === 'pdf')
      || lista[0];
}

process.stderr.write('Arquivos: ' + fin.length + ' listagens\n');
let errArq = 0;
await pool(fin, 6, async (e) => {
  const [cnpj, ano, seq] = e.path.split('/');
  const base = `https://pncp.gov.br/pncp-api/v1/orgaos/${cnpj}/compras/${ano}/${seq}/arquivos`;
  try {
    const lista = await getJson(`https://pncp.gov.br/api/pncp/v1/orgaos/${cnpj}/compras/${ano}/${seq}/arquivos`);
    const a = await melhorArquivo(lista, e.path);
    if (!a) return;
    e.arq = a.sequencialDocumento;
    e.arqExt = extDe(a.titulo);
    try {
      const h = await fetch(`${base}/${a.sequencialDocumento}`, { method: 'HEAD', signal: AbortSignal.timeout(PRAZO_CONSULTA) });
      if (h.ok) {
        const real = extDe(nomeDoCd(h.headers.get('content-disposition')));
        if (real) e.arqExt = real;
      }
    } catch { /* fica a extensao do titulo, se houver */ }
  } catch { errArq++; }
});
process.stderr.write('  ' + errArq + ' erros\n');

// ------------------------------------ 4d. exigencias que impedem participar
// A ORDEM IMPORTA e ja quebrou uma vez: esta fase precisa do e.arq, que so
// existe depois do 4b. Rodando antes, todo edital caia em "sem-arquivo" e a
// analise nao avaliava nenhum — sem erro, sem aviso, so zeros nas estatisticas.
// Amostra, comprovacao de sustentabilidade, carta de solidariedade e garantia
// contratual: se o edital EXIGE qualquer uma delas, a Digiplus nao disputa.
// So o que e obrigatorio derruba — "podera solicitar", "caso o TR exija" e
// "reserva-se no direito" ficam, por decisao do usuario em 02/09/2026.
//
// O texto so existe dentro do PDF do orgao, entao esta fase baixa o edital de
// cada um: uns 0,6 GB e 10 min para 250. E o preco de nao mandar cotar edital
// que a casa nao pode disputar.
const LE = createRequire(import.meta.url)(path.join(DIR, 'docs', 'pdf-le.js'));
process.stderr.write('Exigencias: ' + fin.length + ' editais\n');
let vExige = 0, semTexto = 0, errExige = 0, vSanit = 0, vSanitEdital = 0;
const porExigencia = {};
let feitosEx = 0;
await pool(fin, 4, async (e) => {
  e.exige = null;
  if (String(e.arqExt).toLowerCase() !== 'pdf' || !e.arq) { e.exige = 'sem-arquivo'; return; }
  try {
    const [c, a, s] = e.path.split('/');
    const r = await fetch(`https://pncp.gov.br/api/pncp/v1/orgaos/${c}/compras/${a}/${s}/arquivos/${e.arq}`, { signal: AbortSignal.timeout(PRAZO_ARQUIVO) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const le = await LE.abre(new Uint8Array(await r.arrayBuffer()));
    const pgs = await textoDasPaginas(le);
    // PDF digitalizado: nao da para afirmar nem que exige nem que dispensa.
    if (!textoUtil(pgs)) { e.exige = "sem-texto"; semTexto++; return; }
    // (a exigencia que a frase restringe a itens que a casa nao cota nao barra:
    // usuario, 13/10/2026 — ver analisaExigencias)
    const nomes = (e.it || []).flatMap(x => {
      const w = (norm(x[3]).match(/[a-z]{4,}/g) || []).find(p => !/^(?:aparelho|equipamento|conjunto|maquina|material|produto|unidade|lote|item|tipo)s?$/.test(p));
      return !w ? [] : /ao$/.test(w) ? [w, w.slice(0, -2) + 'oes'] : [w];
    });
    const ex = analisaExigencias(pgs, { cotados: (e.it || []).map(x => x[5]), nomes });
    // O produto ORTOPEDICO OU MEDICO (cadeira de rodas, andador, cadeira de banho,
    // muleta, o que se diz hospitalar) sai quando o edital fala em ANVISA, AFE ou
    // CRF de farmacia: e documentacao que a casa nao tem (usuario, 02/12/2026; ver
    // documentoSanitario, no veto-item.mjs). Sai o item; o resto do edital fica.
    const sanit = documentoSanitario(norm(pgs.join(' ')));
    if (sanit) {
      const fica = (e.it || []).filter(x => !ehProdutoMedico(x[0], norm(x[3])));
      if (fica.length < (e.it || []).length) {
        vSanit += e.it.length - fica.length; e.sanitaria = sanit;
        e.it = fica; e.qtd = fica.reduce((s, x) => s + x[1], 0); e.val = Math.round(fica.reduce((s, x) => s + x[1] * x[2], 0));
      }
    }
    e.exige = ex.bloqueia;
    if (ex.bloqueia.length) e.exigeTrechos = Object.fromEntries(Object.values(ex).filter(v => v && v.exige).map(v => [v.rotulo, v.trechos]));
    if (ex.ignorados.length) e.exigeOutros = Object.fromEntries(Object.values(ex).filter(v => v && !v.exige && v.outrosItens && v.outrosItens.length).map(v => [v.rotulo, v.outrosItens]));
  } catch { e.exige = 'erro'; errExige++; }
  if (++feitosEx % 50 === 0) process.stderr.write(`  ${feitosEx}/${fin.length}\n`);
});

// Sai so quem EXIGE de verdade. Nao avaliado (sem texto, sem arquivo, erro)
// continua na lista, marcado, para conferencia humana — nunca sumir calado.
// Os barrados, com os trechos que barraram, para a conferencia a mao: em
// 06/10/2026 24 dos 34 eram engano, e sem esta lista achar isso custou uma
// varredura de 90 minutos. O job publica junto com o dados.json.
try {
  fs.writeFileSync(path.join(DIR, 'docs', 'barrados.json'), JSON.stringify({
    varredura: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }),
    editais: fin.filter(e => Array.isArray(e.exige) && e.exige.length).map(e => ({
      path: e.path, municipio: e.mun, uf: e.uf, edital: e.ed, objeto: String(e.obj || '').slice(0, 160),
      exige: e.exige, trechos: e.exigeTrechos || {} })),
    // os que ficaram porque a exigencia e so de itens que a casa nao cota
    ignorados: fin.filter(e => e.exigeOutros).map(e => ({
      path: e.path, municipio: e.mun, uf: e.uf, edital: e.ed, cotados: (e.it || []).map(x => x[5]),
      outrosItens: e.exigeOutros })),
  }, null, 1) + '\n', 'utf8');
} catch (err) { process.stderr.write('  barrados.json nao gravado: ' + err.message + '\n'); }
const finE = fin.filter(e => {
  // (o edital que ficou sem item, ou abaixo do piso, depois de sair o produto medico)
  if (e.sanitaria && (!e.it.length || (e.val > 0 && e.val <= (e.topico === 'batedeira' ? PISO_EDITAL_BATEDEIRA : PISO_EDITAL)))) { vSanitEdital++; return false; }
  if (!Array.isArray(e.exige) || !e.exige.length) return true;
  vExige++;
  e.exige.forEach(x => { porExigencia[x] = (porExigencia[x] || 0) + 1; });
  return false;
});
process.stderr.write(`  ${vExige} com exigencia impeditiva, ${semTexto} sem texto, ${errExige} erro\n`);
process.stderr.write(`  ${vSanit} item(ns) ortopedico(s) ou medico(s) fora por ANVISA/AFE/CRF no edital, ${vSanitEdital} edital(is) sem item ou abaixo do piso por isso\n`);
fin.length = 0; fin.push(...finE);

st.vPortal = vPortal;
st.vPortalTexto = vPortalTexto;
st.errPortal = errPortal;
st.porPortal = porPortal;
st.vExige = vExige;
st.semTextoExige = semTexto;
st.errExige = errExige;
st.porExigencia = porExigencia;
st.vSanitaria = vSanit;
st.vSanitariaEditais = vSanitEdital;
st.final = fin.length;
st.porUf = {};
for (const e of fin) st.porUf[e.uf] = (st.porUf[e.uf] || 0) + 1;

// ---------------------------------------------------------------- 5. saidas
// Data em America/Sao_Paulo, nao em UTC: rodando de noite no Brasil o toISOString
// ja virou o dia e a varredura saia carimbada com a data de amanha.
const hojeISO = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const resumo = { consultas: jobs.length, consultasBatedeira, errBusca, naoConsultados, daListaAnterior: daAnterior.voltam.map(o => `${o.orgao_cnpj}/${o.ano}/${o.numero_sequencial}`), unicos: res.size, vMod, porModalidade, vOrgao, vDevedor, porDevedor, vCient, vCancel, vPiso, vObj, vData, candidatos: cands.length, errItens, ...st };
const bruta = { st: resumo, editais: fin };

// A saida bruta nao vai para o git (uns 320 KB por dia). O que o site consome
// eh docs/dados.json, gerado pelo publicar.mjs a partir de dados/ultima.json.
const saida = path.join(DIR, 'dados');
fs.mkdirSync(saida, { recursive: true });
fs.writeFileSync(path.join(saida, 'dados-' + hojeISO + '.json'), JSON.stringify(bruta), 'utf8');
fs.writeFileSync(path.join(saida, 'ultima.json'), JSON.stringify(bruta), 'utf8');

console.log(JSON.stringify(resumo, null, 1));
