# Radar de Editais — Digiplus

Monitoramento diário de licitações públicas abertas no [PNCP](https://pncp.gov.br) com itens
de linha branca, climatização, cocção, lavanderia, eletroportáteis, mesa e estante inox e mobilidade (muleta,
andador, cadeira de rodas e cadeira de banho) — filtradas para
**fornecimento**: fora do RS e de SC, sem exigência de instalação ou montagem; em todo lugar,
sem manutenção.

**Página:** https://kayopg.github.io/radar-editais-digiplus/ — desde 07/10/2026 com a folha de
abertura do edital no resumo e o edital convertido para PDF, como o artefato. Quem publica é o
`site.yml`, depois de cada varredura; o Pages precisa estar com a fonte "GitHub Actions".
Na entrada, só os usuários cadastrados entram, cada um com o seu usuário e a sua senha, e o
site diz "Olá, <nome>" (08/10/2026). O acesso não fica guardado: recarregou a página, fechou a
aba, o navegador ou o computador, pede de novo. A página guarda só códigos (SHA-256) do usuário
e do par usuário + senha, nunca a senha nem o usuário. Usuário e senha valem exatamente como
foram cadastrados, maiúsculas e minúsculas inclusive. Para incluir, trocar a senha ou tirar
alguém: `node usuarios-site.mjs adicionar USUARIO "senha" "Nome"`, `remover USUARIO` ou
`listar`, e commit do `docs/index.html`. É reconhecimento, não cofre: os dados continuam em
arquivos públicos. O artefato não tem a tela.

Estados atendidos: PR, RS, SP e SC (MG saiu em 19/11/2026, "pode retirar MG": 30 editais saíram da lista de 19/11;
MS, GO e DF saíram em 30/10/2026, a pedido do usuário; MT saiu em 06/10/2026: a
Digiplus não cota mais nada lá). Desde 20/10/2026 todos eles cotam tudo o que o radar
pega — o usuário, vendo secadora, refrigerador, multiprocessador, micro-ondas e mixer
cortados em SP e MG: "cotar tudo em todos". A instalação continua só em RS e SC
(`UF_INSTALA`): nos outros estados sai o aparelho que o edital manda entregar
instalado.

**Batedeiras planetárias industriais em MG, MS, GO, DF e MT** (desde 30/11/2026; usuário:
"coloque eles de volta, porem APENAS batedeiras planetarias industriais, APENAS esse produto" e
"crie um topico separado para buscar apenas por essas batedeiras"). Os estados que saíram voltam
só para esse produto, numa busca à parte (`UFS_BATEDEIRA` e `TERMOS_BATEDEIRA` no `varredura.mjs`:
o nome da batedeira, cozinha e panificação). Do edital só entra a batedeira planetária industrial
(`batedeiraPlanetariaIndustrial`, no `veto-item.mjs`): na varredura, pelo rótulo (planetária,
industrial, profissional, 10 litros ou mais) ou pelo preço de R$ 1.500 para cima, e no
`veta-pelo-descritivo.mjs`, com o descritivo, industrial pela mesma regra dos outros estados (a
palavra, "profissional", "tipo: industrial", bacia de 10 litros ou mais; a "semi-industrial" só
com 10 litros ou mais), e sai a batedeira de outro tipo (espiral de massa, "Batedeira Cereal" agrícola,
pele de tambor). O edital vai para o `docs/dados.json` com o tópico
`batedeira` na coluna 24, e o site o mostra numa aba própria ("Batedeiras planetárias
industriais"), com os seus filtros, números do topo e agenda; a lista principal não muda. O piso do
edital nesse tópico é de **R$ 6.000**, contando só as batedeiras (`PISO_EDITAL_BATEDEIRA`; usuário, 30/11/2026:
"para esse topico, coloque o piso de R$6000,00 por edital"); o sigiloso fica.
Desde 01/12/2026 (usuário: "tambem podem aparecer como batedeira industrial, ou batedeira tipo industrial" e
"se no edital tiver outros itens, pode retirar, e deixar apenas as batedeiras"): na varredura entra toda
batedeira que não se diz doméstica nem é de outro tipo, mesmo com o rótulo só "BATEDEIRA", e quem decide é o
veto, com o descritivo ("tipo industrial", "uso em cozinha industrial" contam; "indústria nacional" não); e
nesses estados o edital genérico fica — só o veto de objeto que vale sempre (sucata, locação, manutenção) e a
montagem ou instalação no objeto não derrubam mais o edital, que fica só com as batedeiras. A busca do PNCP
por "batedeira" já acha o edital pelos itens: em MG, os 27 resultados de 01/12 tinham objeto genérico.
Desde 02/12/2026 o tópico cobre **todos os estados fora de PR, RS, SC e SP** (23, `UFS_BATEDEIRA`; usuário:
"nos demais estados do brasil, mostre apenas as batedeiras planetarias industriais"), com a busca só por
"batedeira" e "batedeiras". E a aba das batedeiras mostra também o edital de PR, RS, SC e SP que tem uma, com
todos os itens que cotamos e a batedeira destacada (usuário: "coloque os estados de SC/PR/RS/SP também, porem
mostre os itens que cotamos normalmente"): o `veta-pelo-descritivo.mjs` grava os números desses itens na coluna
25 (`batedeiras`), com a mesma regra e o descritivo. No edital dos outros estados vendido por lote, os outros
itens não entram no card: a coluna 26 (`loteOutros`, "ED:72") só diz quantos são. A "semiprofissional" conta
como a semi-industrial (só de 10 litros para cima; Piên/PR, edital 91, R$ 405).

De 05/10 a 20/10/2026 cada estado teve as suas linhas de produto. A tabela continua no
`veto-item.mjs` (`LINHAS_DE_05_10`), testada, para o caso de alguma UF voltar a ter
restrição — basta pôr a UF em `LINHAS_DA_UF`, que hoje só tem MT, vazia:

| UF | O que se cotava |
|---|---|
| RS, SC, PR | tudo o que o radar pega |
| SP | ar-condicionado, bebedouro industrial, fogão industrial, batedeira industrial, micro-ondas, ventilador e, desde 15/10/2026, balança e mesa inox |
| DF, GO, MS, MG | ar-condicionado, bebedouro industrial, fogão industrial, batedeira industrial e, desde 09/10/2026, forno industrial, refrigeração (freezer, geladeira, refrigerador, frigobar), liquidificador industrial e climatizador; desde 15/10/2026, balança e mesa inox |

"Industrial" era a palavra no rótulo ou no começo do descritivo; a batedeira, o
liquidificador e o forno "de uso profissional" contavam, o liquidificador também
quando é "comercial", de "baixa rotação" ou de 4 litros para cima, o forno quando
é comercial, de convecção, turbo, de lastro, com esteiras, com cavalete ou de 90
litros para cima (o "de bancada" de 65 L não), e o bebedouro também pelo reservatório (50 L para
cima, ou 25 L em inox — o de pressão, de garrafão e de mesa não, nem quando o "tipo:
industrial" vem só do catálogo do PNCP e o edital descreve um bebedouro de pressão
de parede, como em Dourados/MS em 06/10/2026). O edital que
ficava sem item dessas linhas saía. Teste: `node testa-linhas-uf.mjs`.

## Como funciona

O GitHub Actions roda o pipeline inteiro de segunda a sexta. O agendamento é 1h23 da manhã
(horário de Brasília), com repescagem às 3h23, 5h23 e 9h23 — mas o horário marcado não é o
horário em que roda: a fila do Actions em repositório gratuito atrasa a execução entre 4h e
6h, de forma bem constante, e é por isso que o agendamento é de madrugada. Na prática a
lista fica pronta por volta das 9h. Ele grava
`docs/dados.json` e `docs/descritivos.json` e commita. A página busca esses JSON toda vez
que alguém abre — não é preciso republicar nada, e o link nunca muda.

Antes de commitar, o `conferir.mjs` checa se o resultado faz sentido: lista vazia,
encolhimento maior que 40% em relação ao dia anterior, ou mais de 10% das buscas falhando
derrubam o job. Nesse caso o `dados.json` de ontem continua no ar e o GitHub avisa por
e-mail — dado velho e inteiro é melhor que dado novo pela metade.

O job leva mais de duas horas. Se alguém empurrar código para o `main` nesse meio tempo, o
passo de publicar pula para o `main` atual e refaz o recorte com o código novo antes do push.
O recorte refeito parte do `dados.json` que já passou pelo veto, com os itens do lote que não
cotamos (LT e ED); o `descritivo-por-item.mjs` os ignora na leitura, para a segunda rodada dar
o mesmo que a primeira (antes, 36 itens de editais por lote mudavam, 08/10/2026).

```
varredura.mjs → publicar.mjs → docs/dados.json
descritivos.mjs → itens-embutidos.mjs → descritivo-por-item.mjs → docs/descritivos.json → veta-pelo-descritivo.mjs
                                                     ↓
                                              docs/index.html
```

| Arquivo | O que faz |
|---|---|
| `varredura.mjs` | 32 termos × 8 UFs × 2 páginas no PNCP, lê os itens de cada processo (todas as páginas: até 07/10/2026 só os 300 primeiros, e os ventiladores 483 a 486 de Alto Piquiri/PR nunca apareceram) e aplica os filtros. ~100 min. Desde 29/12/2026 os estados vão juntos na mesma busca (`ufs=PR|RS|SP|SC`: 68 consultas em vez de 310, com os mesmos editais), e a que fica sem resposta é repetida, uma de cada vez a cada 3 segundos, por até 40 minutos: em dia ruim o PNCP corta quatro de cada cinco conexões, e nos 22 dias anteriores sobraram de 1 a 27 buscas por dia sem resposta. As que ainda sobrarem ficam escritas em `meta.buscasSemResposta` do `dados.json`. |
| `da-lista-anterior.mjs` | O edital que estava na lista, continua no prazo e não veio em nenhuma busca do dia: conferido um por um no PNCP. Aberto, volta para os candidatos e passa pelos mesmos filtros; suspenso, revogado ou vencido, sai; sem resposta, fica. É de 29/12/2026: General Carneiro/PR, 88, sumiu com o edital aberto porque 27 das 310 buscas do dia falharam. Os que voltaram por aqui ficam em `meta.daListaAnterior`. Casos no `testa-lista-anterior.mjs` |
| `veto-item.mjs` | A regra comum do veto por item e da categoria, usada pela varredura e pelo `veta-pelo-descritivo.mjs`: termo de peça só veta antes do aparelho, e aparelho citado como uso ("apto para micro-ondas") não dá categoria. |
| `publicar.mjs` | Converte a saída bruta no `docs/dados.json` que a página consome. |
| `plataforma.mjs` | Em que plataforma é a disputa: o publicador aceito no PNCP (BLL, BNC, Compras.gov.br, Banrisul, Portal de Compras Públicas, Licitanet) ou, quando a prefeitura publica pelo sistema de gestão dela, a plataforma escrita no começo do edital. Desde 14/10/2026 vale também o link da disputa que o próprio PNCP dá (linkSistemaOrigem) num portal da casa: a "ECustomize Consultoria em Software" é a empresa do Portal de Compras Públicas. A varredura usa para aplicar a regra dos seis portais; o `links-portal.mjs`, para o botão Participar. |
| `links-portal.mjs` | Completa o link do edital dentro do portal da disputa (Compras.gov.br, BLL, BNC, Licitanet), usado pelo botão "Participar" de cada card. Quando o PNCP não informa, lê a plataforma escrita no começo do edital (Pregão Banrisul, Licitar Digital, portal próprio do órgão) e deixa a nota do que procurar lá. |
| `participar.mjs` | Monta o link do Compras.gov.br (UASG + modalidade + número + ano) quando o PNCP não informa; a página avisa que o link foi montado. |
| `publicadores.json` | Quem publicou cada edital já consultado no PNCP (e o link do portal), gravado pela varredura. Quando a consulta do PNCP cai, a regra dos seis portais decide pelo publicador guardado, e os editais de sistemas de fora não voltam à lista. Entradas não vistas há 90 dias saem. |
| `participar-manual.json` | Como participar dos editais sem plataforma (disputa por e-mail ou no balcão), escrito à mão; o `links-portal.mjs` aplica todo dia. |
| `datas-alteradas.mjs` | "Data alterada": quando a data de encerramento das propostas muda depois que o Radar viu o edital (era 09/10, passou para 21/10), o card ganha a etiqueta "Data alterada · era 09/10 às 09:00", e o resumo em PDF e a agenda dizem o mesmo. O PNCP não guarda a data antiga, então a comparação é com o `datas-vistas.json`: a última data vista de cada edital nos últimos 120 dias, gravado pelo `publicar.mjs` e commitado pelo robô com a lista do dia. `node datas-alteradas.mjs --historico` remonta o arquivo pelo histórico do git (09/10/2026). |
| `data-do-edital.mjs` | "Data alterada" também quando o órgão adiou a disputa ANTES de o Radar ver o edital (aviso de nova data, retificação, suspensão): lê nas primeiras folhas do edital original a data que vem depois de "sessão pública", "abertura das propostas", "início da disputa"..., e se ela é anterior à do PNCP marca "Data alterada · era 25/08" (o título explica que veio do edital). Cauteloso: sem data clara, não marca. Desde 05/11/2026 vale também a sessão de até 60 dias antes da publicação no PNCP, quando não há nenhuma depois dela: o órgão que só publicou depois de adiar (Ivoti/RS, PE 76: "Data da sessão: 22/10/2026" no edital, publicado em 30/10 junto com a retificação que transferiu a sessão para 19/11; usuário: "aqui marca que vai ser dia 19/11 mas no edital esta 22/10"). Cada edital é lido uma vez (campo `ed` do `datas-vistas.json`); no robô roda depois do `links-portal.mjs`, com 15 minutos de prazo (13/10/2026). Desde 29/12/2026 não conta o começo do recebimento escrito "a partir de 28/12/2026" (Osasco/SP, 164) nem o carimbo de impressão do SEI no pé da folha, "22/12/2026, 15:34 SEI/PMPA" (Porto Alegre/RS, 512; Bagé/RS, 117): os três davam a marca sem o órgão ter mudado nada. |
| `versao-do-edital.mjs` | Qual arquivo do PNCP é o edital: entre os do tipo Edital, o que não se chama de outra coisa (ETP, TR, parecer, pesquisa de preços, aviso, errata) e, quando o órgão republicou o edital inteiro, a versão mais nova (com pelo menos 70% das páginas da original — a retificação de 5 folhas é aviso, não edital). Usado pela varredura (botão do edital, exigências) e pela folha de abertura, que é refeita quando o arquivo muda (13/10/2026). A capa do resumo (`pagina-abertura.mjs`) segue a mesma ideia: a coleta de estimativas, o aviso de retificação, a errata, o esclarecimento e a impugnação só servem de reserva, e desde 20/10/2026 o Edital.odt de Caxias do Sul/RS (edital 160) ganha do "RETIFICACAO.pdf" e da folha "Coleta de Estimativa - Itens" (o usuário: "a capa certa é a do edital"). |
| `firestore.rules` | O quadrado verde da agenda (edital já impresso para participar) é de todos: no site, as marcas ficam no Firestore do projeto Firebase da Digiplus (configuração em `FIRESTORE`, no `docs/index.html`), num documento só, `radar/impressos`, lido a cada 30 s com a aba aberta, e cada marca guarda quem marcou (13/10/2026). Estas são as regras do banco: só esse documento aceita leitura e gravação. No artefato, que não alcança a internet, as marcas ficam no banco próprio dele. Sem a configuração, o site guarda a marca só no navegador, como antes. Desde 21/10/2026 ("um quadradinho vermelho, para marcar os editais que foram impressos porém descartados") a agenda tem, ao lado do verde, o quadrado vermelho do edital impresso mas descartado: é a mesma marca com o campo `descartado`, dentro do mapa — as regras não mudam —, um quadrado ou o outro, e o card da lista mostra a marca na cor dela. Desde 23/11/2026 ("quando for marcado um edital como impresso, e ele alterar a data depois, mantenha o impresso na nova data também") a marca segue o edital **republicado**: quando só a data muda a compra é a mesma e a marca já seguia (a chave é o caminho do PNCP), mas o órgão muitas vezes republica o edital como compra nova, com outro caminho (Salto/SP, "42/2026 - Republicação" e depois "42/2026 - Rep. 2/2026"). A marca guarda também a chave do edital, `ed` (CNPJ, unidade, modalidade, número e ano), e vale para o caminho novo do mesmo edital, com "(na publicação anterior do edital)" no texto do quadrado; desmarcar tira as duas. As 114 marcas que já existiam e tinham edital do mesmo órgão na lista ganharam a chave no mesmo dia (número e unidade lidos do PNCP). |
| `delta.mjs` | Compara duas versões do `dados.json` e imprime o que entrou, o que saiu e o que fecha em 48 h. |
| `conferir.mjs` | Trava de sanidade: derruba o job antes do commit se o resultado do dia parecer degradado. |
| `descritivos.mjs` | Baixa o edital de cada processo e extrai o texto das seções que descrevem os produtos. Lê PDF, DOC/DOCX, ODT, HTML, ZIP e RAR (RAR só com 7z ou bsdtar na máquina), e guarda a planilha de itens `.xlsx` quando o órgão publica uma. Na planilha com a coluna "Produto" ao lado da "Descrição" (uma aba por item, "Refrigerador com volume interno total de 410 litros" e "• Tecnologia: Frost Free • …", BRB, Brasília/DF, pregão 075/2026, 21/10/2026), o nome entra na frente da descrição, sem o "- Ampla Concorrência"; no `descritivo-por-item.mjs` o "Item 1 - Ampla Concorrência -" do nome do PNCP não conta como palavra do produto, e a tabela com nomes de uma palavra só vale quando todas as linhas começam por ela. Com PDF e Word publicados juntos, vale o Word quando ele descreve claramente mais itens do radar (Santa Bárbara do Sul/RS: o termo de referência digitado no Word e o estudo técnico escaneado em PDF, 09/10/2026). As páginas com os blocos "Item N – Nome ... Especificações Técnicas:" do termo de referência entram todas. O texto para em 250 mil caracteres por edital, salvo quando o corte esconderia a linha de preço de um item do radar: aí o teto daquele edital sobe até ela, no máximo 600 mil (Assis Chateaubriand/PR, 809 páginas, o fogão industrial de 6 bocas só especificado no fim do termo, 13/10/2026). `--faltantes` refaz só quem ficou sem texto. Com `TODAS_AS_PAGINAS=1` relê o documento inteiro, só para conferir à mão: no uso diário isso traz a tabela-resumo de preços para dentro do descritivo. Desde 27/10/2026, a folha seguinte de uma escolhida entra enquanto abrir com o mesmo cabeçalho de tabela de itens ("Item Qtde. UN Descrição Material"): na Câmara de Itajaí/SC (edital 6) o PNCP descreve os itens pelo catálogo, nenhuma folha casava com essas palavras e a tabela das páginas 24 a 28 ficava de fora; na lista de 27/10 só esse edital mudou. ~50 min. Desde 28/12/2026 o zip do termo DENTRO do zip do pacote também é lido (`pdfsDoZip`, em `arquivo-oficial.mjs`): "Anexo II - Termo de Referência.zip" com o "TR.pdf" dentro (Ribeirão Preto/SP, pregões 236 e 189) — só o zip cujo nome diz termo, especificação, descritivo ou memorial, um nível. Desde 29/12/2026 vale a versão **retificada**: de dois arquivos com o mesmo nome a menos da marca de versão ("Edital PE 060" e "Edital PE 060 Retificado 1", Astorga/PR; "TR_..._rev1" e "TR_..._retificado1", Botuverá/SC; o termo de Flor da Serra do Sul/PR, 110V no original e 220V no retificado) fica só o mais novo, se ele traz pelo menos 60% do texto do outro; e a folha curta de retificação, errata ou adendo (até 6 páginas) entra numa seção própria (`rt`), que o recorte usa no item cujo texto ela repete (Santiago/RS, edital 161). |
| `anexos-plataforma.mjs` | Quando os arquivos do PNCP não descrevem os itens, busca os anexos (Termo de Referência, Anexo I) na página do processo na BLL ou na BNC, em PDF e, desde 08/12/2026, em Word (.docx: Ibicuí/BA). |
| `itens-embutidos.mjs` | Junta a lista de itens do PNCP a cada edital do `docs/descritivos.json`. |
| `descritivo-por-item.mjs` | Recorta do texto do edital o descritivo de cada item. Quando o edital traz tabela estruturada (planilha `.xlsx` de itens, anexo "Descrição detalhada dos itens" da EBSERH, ou os blocos "Item N – Nome ... Especificações Técnicas:" do termo de referência, como em Santa Maria/RS, 09/10/2026) e a numeração dela bate com a do PNCP, vale a linha da tabela. Na dúvida deixa o item sem descritivo: nenhum é melhor que um errado. A linha "FORNECIMENTO E INSTALAÇÃO DE ..." fica inteira (CEFET-MG, 08/10/2026): é dela que o veto lê a instalação. Na tabela escaneada, a palavra que a leitura da imagem estragou ("VASA ()") é trocada pela do rótulo do PNCP quando as palavras em volta são as mesmas (Caarapó/MS, 09/10/2026). Desde 13/10/2026: a célula que atravessa a **quebra de página** ganha a continuação da folha seguinte quando o descritivo para no meio da frase, logo depois vêm as colunas com o preço do próprio item e uma virada de folha (o timbre do edital ou "Página N de M", "fl. N"), e a continuação fecha em frase completa antes do item seguinte ou de uma cláusula (São José dos Campos/SP, Mormaço/RS, Sentinela do Sul/RS); o descritivo para no item seguinte quando ele aparece dentro (número, quantidade e nome dele, mesmo com o código do catálogo no meio ou lixo de leitura depois de uma frase fechada); e saem do fim o preço e o total da linha, a unidade com a quantidade ("UNIDAD E 26,00") e, do meio, o rodapé do SEI ("Edital 31045257 SEI ... / pg. 16", Joinville/SC). `audita-cortes.mjs` confere a lista do dia. Desde 14/10/2026 (revisão edital por edital): quando o texto escolhido tem a coluna "Unidade <qtd>" ou o "N de M" da folha no meio, vale a outra cópia limpa do mesmo item no edital (a tabela de distribuição da UNILA); as colunas de unidade, quantidade, preço, benefício e nome curto saem do meio e do fim da frase (Bom Jardim de Minas, Mirassol, Florianópolis 377); a linha achada pelo número e pelo PREÇO do próprio item ganha do texto que a contradiz nos números-chave — BTU, litros por dia, bocas, portas, cubas (o desumidificador de 8 L/dia de Florianópolis, o ar de teto de 18.000 BTU de Itaberaí) — e não é cortada pelo catálogo de outro item. Desde 15/10/2026: o descritivo para no cabeçalho de outro item ("ITEM 08: GELADEIRA...", Uberlândia/MG); saem do fim o cabeçalho da tabela do lote seguinte (Ivaí/PR) e a cláusula do contrato ("Parágrafo Segundo - O valor global...", Caxias do Sul/RS), e do meio o cabeçalho de folha da UFSM sem as colunas; e a letra com o acento desenhado ao lado volta a ser uma letra só ("Pote^ncia" → "Potência", Faxinal/PR). Na mesma revisão: a **tabela com a descrição depois do preço** ("14 130802 5,00 UN 246,50 1.232,50 LIQUIDIFICADOR – ...", Porto Belo/SC) é lida da linha do item até a seguinte, e entre as cópias (o edital traz a tabela velha e a nova) vale a mais parecida com o nome do item no PNCP; o descritivo que **engoliu o item seguinte** (o ar-condicionado de Jardim/MS com a autoclave) corta onde o outro começa, e o item de fora do radar que recebeu uma frase de outro produto (o compressor odontológico de Osório/RS com um pedaço do ar-condicionado) fica com o nome do PNCP; a **errata** vale também quando o recorte pegou a especificação velha da tabela e o "Onde se lê:" a repete (Pedras de Maria da Cruz/MG, item 15); saem do fim o número do item seguinte com as colunas dele ("...GARANTIA DE 1 ANO; 17") e o campo "Quantidade:" (Embrapa, Brasília/DF); o timbre leva junto o "ESTADO DO PARANÁ" da linha de baixo (Iguaraçu/PR). Desde 20/10/2026: o rodapé com o número da folha, o endereço e o mandato ("30 AV. RIO DE JANEIRO, 720 ... GESTÃO 2025 - 2028") sai do meio da frase, e o mandato sozinho também ("Administração 2025-2028") — o refrigerador de Assaí/PR dizia "dotado de 30 2025 - 2028 compartimento"; e saem do fim a quantidade da última coluna com o número e o texto do item seguinte ("...ou equivalente. 4 4 Micro- ondas 32 litros...") e a unidade com a quantidade seguidas do texto da folha seguinte ("...140x70 cm unidade 10 o gerenciador e para os participantes"), as duas no TRF3 (edital 56/2026). Com SP, MG, GO, MS e DF cotando tudo (20/10/2026), mais itens novos e mais sujeira: saem a tabela de distribuição por escola ("- 1 Educação Infantil EMÍLIA ANICETO ROSSI...", Penápolis/SP), a quantidade solta no fim ("Freezer 420 litros horizontal 2", Lucélia/SP), o código da BEC e o órgão comprador ("548087-6/463056", "6251340 DEPARTAMENTO DE ADMINISTRAÇÃO DA REGIÃO III", São Paulo/SP), as colunas de unidade, preço e cota no meio da frase ("UNIDAD E 6,00 R$ 21.300,0000 R$ 127.800,0000 Não", Hidrolândia/GO), o "Exclusivo ME/EPP" do fim, a pesquisa de preços ("R$ 643,87 0,0000% ...", Uberaba/MG), o "de 33" da folha, o "ITEM 06" e as notas de entrega ("Notas: LOCAL DE ENTREGA", Assis/SP), o cabeçalho da folha e o lixo de fonte sem mapa de caracteres do termo de referência de Uberlândia/MG, e o item seguinte escrito como o catálogo da UFG ("...12 (DOZE) MESES BALCÃO, TÉRMICO, CARRINHO BUFFET...", Goiânia/GO); e o descritivo que é só o começo do rótulo do PNCP cortado no meio (Eldorado/SP) ou um caco curto de outro item ("PRODUÇÃO 300KG /H" no processador de Goiânia 353) dá lugar ao rótulo; e sai a linha seguinte da tabela da proposta com o número ilegível ("...12 meses. fqbj T · Unid.: UNIDADE · Qtd.: 1 · marca: Valor Unitário:", Nova Londrina/PR, edital 60), o código do catálogo com o rodapé do SEI da Justiça Federal ("636747* ETP - LEI 14.133/2021 ... / pg.", Campo Grande/MS), o "CATMAT" solto (Araxá/MG) e o cabeçalho "Nome do Equipamento Qtd. Valor Unitário" (Cruzaltense/RS). O banho-maria de laboratório "Beads" (UEM, Maringá/PR) sai pelo veto do descritivo. Na revisão "verifique em todos os editais" (20/10/2026): a tabela do sistema IPM/Abase "000/019 UN 2,00 00113784 - FORNO MICROONDAS Descrição adicional: ..." (Santo Cristo, São José do Inhacorá e Tucunduva/RS), em que o nome vem antes da descrição, é lida pelo nome do rótulo ("NOME. ..."), parando na linha seguinte da tabela ou no rodapé do sistema; o item que o edital não traz e recebeu a descrição de outro fica com o rótulo. Saem a cláusula "Constituem requisitos mínimos" (Amambaí/MS), a carta "Atenciosamente, ..." (Campo Magro/PR), o rodapé com endereço, CEP e "Página" no meio da frase (Cristais/MG), "MARCA: MODELO" (Guaíba/RS), "LOTE 35" e o cabeçalho da tabela no fim (Mondaí/SC, Ribeirão Preto/SP) e as colunas "Serviço 35 35" com o item seguinte (Joinville/SC). A continuação depois da virada de folha pula o rodapé com endereço, fone e CNPJ, aceita a lista em "- " que continua em maiúscula e fecha no título da seção seguinte ("3 – DA NATUREZA DO OBJETO"): o descritivo da geladeira de Ortigueira/PR parava em "degelo automático" (o usuário: "descritivo cortado por quebra de pagina"). As colunas "UNI 05 1.925,00 9.625,00" seguidas do total de folhas e da frase em minúscula saem do meio, sem cortar o resto (Caraguatatuba/SP), e o descritivo que termina no meio da frase troca pela cópia do edital que continua o mesmo texto ("...370 mm de" → "...370 mm de profundidade.", Penápolis/SP). Na lista de 21/10/2026: a tabela "LOTE ORDEM ITEM UNIDADE QTDE VALOR UNITÁRIO VALOR TOTAL DESCRIÇÃO" com a descrição depois do preço (Ubiratã/PR; o transcrito a mão ganha dela), as colunas "UNIDADE 8 8 0 16 R$ ... R$ ..." do termo da UTFPR e o "UNIDADE 0 0" no fim (Cornélio Procópio/PR), a cláusula "11 ADEQUAÇÃO ORÇAMENTÁRIA" com o rodapé de telefone e fax (Ribeirão Corrente/SP), o cabeçalho "IO DE CANOAS Secretaria Municipal..." no meio da frase (Canoas/RS), o item seguinte inteiro depois da frase fechada, achado pelo número e pelo nome do PNCP ("...02 Computador Ultracompacto...", Cravinhos/SP) e o brasão lido como texto antes de "Estado de Minas Gerais" (Ressaquinha/MG). E ainda em Ressaquinha/MG ("muitos com o descritivo faltando por quebra de página"): a continuação depois da virada de folha passa pelo rodapé de endereço, CNPJ, fone e CEP e pelo número da folha ("1/2", mas não a voltagem "127/220 V"), e a célula da tabela que o leitor do PDF partiu com as colunas no meio ("98 CATMAT PURIFICADOR ... UNIDADE 3 R$ ... R$ ... resto do texto") é juntada até a linha "99 CATMAT" quando o recorte tinha só o começo. Desde 22/10/2026: o item seguinte inteiro colado no fim sai, pelo número dele depois das colunas da linha ("... Unidade 327808 1 4 Micro-ondas", São Paulo/SP; "... 308879 unidade 06 11 Tanquinho", Araraquara/SP; "6. 04 UNID FRIGOBAR", São José da Bela Vista/SP) ou pelo nome dele depois do ponto, com outra palavra significativa do nome logo em seguida ("... Selo INMETRO. Televisor Smart TV ...", MJSP, Brasília/DF); saem também o resto da planilha de proposta ("*CÓD INTERNO BETHA:", "und 01 VALOR TOTAL", "UND 10 Emenda Municipal ...", a quantidade por extenso e os dados bancários) e, no lugar da especificação, a justificativa da quantidade ("(Refrigerador 450L - 02 UN): Dimensionado para ...", SSP/SP) e a lista de cotas com números de cláusula (BRB) — o item fica com o nome do PNCP. Desde 27/10/2026 ("tem muitos editais com números perdidos nos descritivos") saem também as colunas que o leitor do PDF intercalou no texto: a unidade e a quantidade no meio ("LIQUIDIFICADOR UNIDADE 01 INDUSTRIAL", "Un 10,0000 Especificação:", "estrutura UNIDADE 7,00 NÃO DA compacta"), o preço do item entre duas palavras ("com 1.092,00 painel"), os totais e a cláusula seguinte no fim ("R$ 6.802,00 17", "TOTAL 53 R$ 598.675,97 Caso haja...", "1 4.266,67 4.266,67 7. DA SUBCONTRATAÇÃO", a planilha de pesquisa de preços com "/////"), o cabeçalho "1/23 1243 - TERMO DE REFERÊNCIA - ... Item Descrição Unid. Quant." no meio, a quantidade, a cota e o código do edital escaneado ("1 ME 1132305206") com o item seguinte, o carimbo da assinatura digital ("=b5bc0e0e-... PÁG. 17 estado do Paraná") e a virada de folha seguida do cabeçalho do órgão e de uma cláusula do edital ("‖‖ ESTADO DE SANTA CATARINA ... 13. FORMAS E CRITÉRIOS"). Edital do Equiplano/BLL que chama cada linha de lote ("Lotes de 3 a 84 e itens de 15 a 96 Nomenclatura lote é usada pelo sistema Equiplano e plataforma BLL", Bandeirantes/PR): o card mostra "Lote 22 · item 34", como se disputa. Na lista de 03/11/2026: o rodapé do Licita Fácil ("6/35 508 - PLANILHA ORÇAMENTÁRIA - ... - RVA - Licita Fácil", com a unidade e a quantidade da linha antes dele e o cabeçalho da tabela depois) sai do meio da célula e as pontas se emendam — o processador de Lima Duarte/MG parava em "1 copo de liquidificador com"; a coluna do local de destino antes do CATMAT ("Complexo de Alimentos 632259 Batedeira planetária", UFCSPA, Porto Alegre/RS) sai da frente quando não é o nome do item; e o título do grupo seguinte com os "Requisitos gerais, critérios de aceitabilidade" dele sai do fim (IFSul, Pelotas/RS); e a quantidade e o preço da linha sem "R$", com o "Total item:" e o número da folha, saem do meio da célula que atravessa a virada ("...indicador luminoso de 9 182,50 Total item: 1.642,50 24 funcionamento", Nicolau Vergueiro/RS; usuário: "os valores do produto perdidos no meio do edital"). Na lista de 04/11/2026: o timbre "ESTADO DE ..." e o "PREFEITURA MUNICIPAL DE ..." do meio da célula terminam no fim de uma palavra — o limite de letras deixava "DE CHAPECÓ" no meio de 26 itens de Chapecó/SC ("capacidade mínima de DE CHAPECÓ 300 litros") e comia o "C" de "Centro Administrativo Arthur Pedro Müller" (Portão/RS); o resto "DE <MUNICÍPIO>" em maiúsculas sai quando o timbre inteiro está no edital, e a segunda linha do timbre, que o edital repete em toda folha depois do nome do município, sai com a quantidade e o preço da linha de cima; sai da frente o cabeçalho "Item Código do produto Nome do produto Quantidade Unidade Preço máximo Preço máximo total 1 40488" de cada lote (Palmital/PR) e a coluna "UNIDADE"; sai do meio o preço do item sozinho entre duas palavras ("JARRA COM 345,95 CAPACIDADE", Três Pontas/MG); e saem do fim "Total Grupo I (R$) 2.275,10 GRUPO II - PURIFICADORES" (UNESP, Guaratinguetá/SP) e a quantidade com o número da seção seguinte ("ajustável. 02 5.", Portão/RS). Na lista de 05/11/2026 saem do fim o título do item seguinte do termo ("1.3.56 ITEM 56", Moreira Sales/PR), o cabeçalho do lote seguinte ("Lote de itens: 10 ITEM Código PRODUTO/SERVIÇO UN QT", Carambeí/PR), as colunas de preço vazias ("CONFORME TERMO DE REFERÊNCIA R$", Dois Irmãos/RS), as "Observações Gerais" de todos os itens (Itanhandu/MG), a coluna "unidade" (Monte Azul/MG), a quantidade do próprio item depois da frase fechada ("VIGENTE. 6", Unaí/MG) e o número e a quantidade do item seguinte com a unidade "UM" ("30CM. 10 12 UM", Itanhandu/MG); e do meio, a unidade com a quantidade ("DE unidade 6,00 COBRE", Monte Azul/MG). Na lista de 06/11/2026 saem do fim "??" (Guarapuava/PR), "unidade exclusiva ME /EPP" (Jaguariúna/SP), "TOTAL GERAL" (Itobi/SP), "Total Máximo do Lote" (Paranavaí/PR) e o timbre de São Marcos/RS, e da frente as colunas "Unidade 397100 03" (Charqueadas/RS) e o código "2053- " (São Marcos/RS). Na lista de 09/11/2026 saem o modo de disputa da linha com o rodapé do portal ("Ampla concorrência Fechado A autenticidade do documento...", São Borja/RS), as colunas "unid 1 150049 NÃO" antes do campus de entrega e o "LOTE/GRUPO 1: GRUPO" (IFSC, Florianópolis/SC). Na lista de 12/11/2026 o timbre da folha sai mesmo quando outra limpeza já tirou os números dele (o CNPJ e os telefones saem antes, e a comparação palavra a palavra deixava "Prefeitura Municipal da Estância Climática de Santa Rita do Passa Quatro – SP ... CNPJ – Insc. Estadual ... Fone – Fax e-mail: ..." no fim do ar-condicionado; usuário: "ficou com descritivo errado"); sai do fim o título com o cabeçalho da tabela seguinte ("COTA RESERVADA (ME e EPP) ITENS QUANT. UNID. DESCRIÇÃO VLR. UNIT. VLR. TT.", que ainda marcava o item 5 como cota reservada); a quantidade no fim não sai depois de "ITEM" ("COTA PRINCIPAL DO ITEM 06", item de 6 unidades); e sai do fim o título do grupo seguinte depois da frase fechada ("...(ver especificação completa no Apêndice deste Termo de Referência) GRUPO 2", USP, Lorena/SP; "...legislação vigente. 1 Lote 3", Jaboti/PR). Em 13/11/2026 sai do fim o título do anexo seguinte, todo em maiúsculas, com o cabeçalho da tabela dele ("...uso comercial ou institucional QS ANEXO I-A QUANTITATIVOS DO ÓRGÃO GERENCIADOR...", Salto/SP, item 58), mas não depois de "conforme", "do", "no" (remissão ao anexo fica). E a continuação depois da virada de folha passa também pelo cabeçalho que o anexo repete no alto de cada folha, sem número de página nem endereço ("UNIVERSIDADE FEDERAL DE SANTA MARIA - UFSM 95591764000105 Anexo ao Termo de Referência Item Especificação ... Preço Total"), aceita a continuação em maiúscula logo depois dele ("...60Hz. Etiqueta [folha] Nacional de Conservação de Energia..."), trata a natureza da despesa ("4.4.9.0.52.12") como coluna, fecha no número do item seguinte com o começo do descritivo dele (quando o nome do PNCP é outro) e, no último item, nos campos em branco da proposta ("______/______"): UFSM, Santa Maria/RS, edital 45, itens 5, 10 e 17 (usuário: "ficou cortado", "texto diferente"). Em 16/11/2026 sai do fim, depois da frase fechada, a quantidade com o timbre da folha seguinte e o cabeçalho "N.° do Item Equipamento Descrição e especificação mínima" seguido da linha de outro item (a cafeteira de Cachoeira do Sul/RS, edital 155, levava a jarra elétrica do termo da Saúde, que numera diferente do PNCP; usuário: "descritivo errado"), e o número da folha com o telefone do rodapé ("...12 meses. 12 (51) 99465-8165"). O par de cota se acha também com "COTA PRINCIPAL DO ITEM 06" e "COTA RESERVADA DO ITEM 01" no fim dos dois textos (cota.mjs). Em 19/11/2026 (Cruz Machado/PR, pregão 51; usuário: "descritivos errados") sai do meio da frase o rodapé "Pregão nº 51/2026 Processo nº 134/2026 licitação@... 36" e da frente o código do catálogo colado no nome ("94040283760 Fogão industrial...", só número de 7 dígitos ou mais). Na auditoria de 19 a 23/11/2026 (usuário: "esta vindo muitos editais com descritivos errados, confira os demais"), com um levantamento de todos os itens do radar procurando rodapé, cabeçalho de tabela, código, seção do edital, texto de outro item e texto do PNCP: saem o rodapé "Edital Pregão nº 82/2026 - M.C.A- Forma Eletrônico Página 5 / 78" (Céu Azul/PR), o cabeçalho da folha "Pregão Eletrônico SRP 37/2026- Item CATMAT Unidade Descrição Imagens de referência..." com o item seguinte (Blumenau/SC), o cabeçalho "Item Descrição Resumida / Especificação Técnica Quant. Valor Unit. (R$) Valor Total (R$)" no meio da célula (Gramado/RS), as colunas em barras "| Un. | 6 | | R$ ..." com o resto (Chuí/RS), a seção seguinte do termo com número na frente ("5. DA EMBALAGEM", "4. ENTREGA", "V - MODALIDADE", depois do começo do texto: Piracicaba/SP, Carapicuíba/SP, Chuí/RS), o cabeçalho do item seguinte "ITEM 02 e 10: Cadeira Giratória..." (Piracicaba/SP), o "ITEM 17" no fim sem ponto antes (São Paulo/SP), o modelo da proposta "Marca e Modelo: Informamos que cumpriremos..." (Vista Gaúcha/RS) e o título do lote seguinte com o cabeçalho e o item dele ("LOTE 3 – BEBEDOURO ITEM ESPECIFICAÇÕES TÉCNICAS MÍNIMAS UNID. QUANTIDADE 1 RECEIVER AV...", São Paulo/SP, aviso 1125), o rodapé "PAE nº 20.053/2026, Pág. nº 18 Tribunal Regional Eleitoral de Santa Catarina" no meio da lista e o "Quantidade: 01 unidade Item" do fim (TRE-SC) e o "Cód.: 80735 - Exclusivo ME/EPP" da frente (Tupãssi/PR); na lista de 23/11/2026 ("tem muitos editais que estão com erros assim, tanto valores, quanto descritivos"), as colunas do modelo da proposta com o preço em branco no fim ("unidade 10 10 0 20 R$ XXX R$ XXX", Medianeira/PR), a quantidade e a unidade da linha com o número da folha no meio da frase ("tipo do condensador: 02 Un 13 horizontal", Cachoeira do Sul/RS 161) e o nome repetido na frente ("LIQUIDIFICADOR. - LIQUIDIFICADOR. Com copo...", Pinhalão/PR); em 24/11/2026 ("descritivos confusos", Oscar Bressane/SP, edital 35, tabela com nome, unidade, quantidade e preços antes da descrição) saem a coluna da unidade entre o nome curto e a descrição ("MICRO-ONDAS UN MICRO-ONDAS BRANCO..." → "MICRO-ONDAS – MICRO-ONDAS BRANCO...") e o número com o nome do item seguinte em maiúsculas no fim, sem ponto antes ("...manual de instruções em português 22 MESA DE ESCRITÓRIO EM FORMATO L"); o fogão de 4 bocas, que levava o nome da fritadeira da linha seguinte, e o tanquinho, que só tem o nome, ficaram transcritos. Em 25/11/2026 ("descritivos errados", Araricá/RS, edital 136) a linha entre o número e o preço também abre com a descrição em minúscula, quando o número vem logo depois do preço da linha de cima e a linha fecha com a unidade e a quantidade ("...un 22 R$ 19,00 15 fogão Industrial, 4 bocas 30x30... un 3 R$ 838,00"): 13 itens que ficavam com o texto do PNCP passaram a ter a descrição do edital, com a primeira letra maiúscula; e sai do fim o código do catálogo "BR0400778" (São Pedro do Iguaçu/PR). O que não tinha regra foi transcrito do edital em `descritivos-manuais.json`: a numeração do edital diferente da do PNCP (Urânia/SP, Câmara de Ubatuba/SP; em Pérola d'Oeste/PR o termo numera o lote 04 de 20 a 24 e o PNCP de 17 a 21, e a cadeira de banho levava o texto da cadeira de rodas), as folhas que o robô não guardou (itens 6 a 13 de Flórida Paulista/SP, lidos do PDF do edital), os termos escaneados com as colunas no meio (Reserva/PR, Serrana/SP) ou não lidos (Frederico Westphalen/RS, item 1, cujo texto do PNCP para em 1000 caracteres), a lista das portarias no lugar do item (Jóia/RS), o objeto do edital no lugar da especificação (Severínia/SP), a cota que ficou com a linha curta (TRE-SC, item 8), o modelo da proposta (Vista Gaúcha/RS, item 10), o título e o cabeçalho na frente (Faxinal do Soturno/RS), o fogão com o micro-ondas e a entrega (Carapicuíba/SP) e o micro-ondas que o recorte não achou (Piracicaba/SP, 335), e o edital 337 da mesma Piracicaba (25/11/2026, "descritivos faltando": o descritivo técnico "Item 01 e Item 05 - Fogão industrial sob medida..." não era lido, e o item 1, de 6 queimadores, mostrava o nome do 2, de 4); e os nove itens da FAURG (Rio Grande/RS, edital 37, 25/11/2026: "descritivos errados"), cuja célula atravessa a folha com as colunas de quantidade e preço no meio ("...o Acabamento e Estrutura: 5 Unid. R$ 2.702,91 R$ 13.514,55 • Gabinete externo...") e parava ali; e, dos editais novos de 23/11/2026, o anexo de Arroio Grande/RS (nome do item partido numa coluna estreita e as colunas de quantidade, secretaria e dotação no meio: 19 itens), a lavadora de alta pressão de Medianeira/PR que levava o telefone IP da linha seguinte e a cafeteira com a frase repetida, os seis ares-condicionados da Justiça Federal de Santa Catarina (termo com o rodapé do SEI no meio) e a geladeira, o micro-ondas e o cooktop da Subprefeitura de Sapopemba (São Paulo/SP, aviso 44), que estavam com o texto do PNCP, e a cadeira para obeso e o andador de Sangão/SC (célula atravessando as colunas de preço). O transcrito a mão pode levar também o número do item no edital ("noEdital"), quando o termo numera diferente do PNCP e a linha não traz o código do catálogo para o recorte achar sozinho: o card e o resumo mostram "Item 6 (no edital: 7)" (Urânia/SP, Pérola d'Oeste/PR, Câmara de Ubatuba/SP; usuário, 23/11/2026: "ficou sem descritivo e na ordem errada"; Santiago/RS, edital 157, itens 23 e 24, que no edital são 22 e 23 porque a poltrona em korino vem sem número; Parecis/RO, pregão 38, 03/12/2026: o edital e o termo numeram os 26 itens em ordem alfabética, e a batedeira, 16 no PNCP, é o Item 04 do termo — o "item 16" do edital é o freezer vertical, que aparecia no lugar dela; usuário: "aparece um freezer, ao invez da batedeira"). E os 18 itens de Severínia/SP (pregão 40, 03/12/2026: "descritivos incorretos"): a descrição de cada item só está no anexo "04 - Especificações", escaneado, e o recorte deixava o texto do PNCP com o aviso (e, no item 5, uma frase do termo sobre normas ambientais); o texto da planilha, lido na imagem, é o do PNCP palavra por palavra, e fica transcrito como conferido. Desde 27/11/2026 o texto do edital fica quando o rótulo do PNCP é a mesma especificação repetida ("GELADEIRA ... GARANTIA DE 01 ANO - 45483 - GELADEIRA ... GARANTIA DE 01 ANO"): antes a limpeza final tomava o texto do edital pelo começo cortado do rótulo e o item saía com o texto do PNCP (Santiago/RS, edital 157, geladeira, lavadora e bebedouro; usuário: "tem o descritivo ali, nao precisa buscar do PNCP"). Não vale quando a segunda cópia é mais longa (Cruz Machado/PR, edital 51: o rótulo é o começo da especificação e depois ela inteira) nem quando ela não começa logo depois (a tábua do edital 153 de Santiago, cortada na virada de folha). E o código do produto do órgão no fim ("- 46426"") sai quando o rótulo o traz entre traços. Também desde 27/11/2026 o recorte lê a **tabela por lote com código** ("Lote: 16 - FREEZER HORIZONTAL It Cód Descrição do produto/serviço Qtd Un Vlr Unit Vlr Total 1 33417 FREEZER ... 13,00 UN 3.565,50 46.351,50 TOTAL"), em que a linha abre com o número dentro do lote e os preços vêm sem "R$": cada linha vale para o item de mesma quantidade e mesmo preço unitário, no lote de mesmo número, e perde o nome do catálogo quando a descrição o repete inteiro logo depois (Marechal Cândido Rondon/PR, edital 64: o freezer, a lavadora de alta pressão, os bebedouros, o ventilador, o cortador de frios, a cortina de ar e a secadora saíam com o rótulo curto do PNCP; usuário: "muito descritivo faltando"). E a quebra de linha que o sistema de compras grava como "??" ("MINIMO DE 534 L??CLASSIFICAÇÃO ENERGÉTICA A??127 V", e o PDF imprime assim) vira ponto entre maiúsculas ou números e espaço no resto ("encosto anatômico??que ocupa", Reserva do Iguaçu/PR). Os **blocos do termo de referência**, um por item ("Item 1 – Forno de Micro-ondas ... Especificações Técnicas:", Santa Maria/RS), valem desde 27/11/2026 também quando o bloco abre com um parágrafo de apresentação e "Deverá possuir, no mínimo:" ("ITEM 01 – AR-CONDICIONADO SPLIT INVERTER – 9.000 BTU/h – 220V Equipamento de ar-condicionado tipo Split... Deverá possuir, no mínimo: a) ... u) ...") e o último bloco fecha no título em maiúsculas da parte seguinte ("REQUISITOS GERAIS APLICÁVEIS A TODOS OS ITENS"): os nove itens de Tambaú/SP (edital 92) saíam com a linha curta da tabela de preços (usuário: "descritivos faltando"). E desde 30/11/2026 vale também o bloco aberto por "ITEM 01 –" em maiúsculas que fecha na frase da quantidade, mesmo sem "Especificações Técnicas:" ("ITEM 01 – APARELHO DE AR-CONDICIONADO SPLIT 9.000 BTUS Condicionador de ar tipo Split... Quantidade: 2 (dois) equipamentos.", Nova Roma do Sul/RS, edital 22). Desde 03/12/2026 o **rodapé aprendido** (timbre) não começa antes da coluna de unidade e quantidade ("UN 10"): em Águas de Lindóia/SP (edital 52) várias folhas viram logo depois de "...GARANTIA MÍNIMA DE 12 MESES. UN 10", o rodapé aprendido crescia sobre esse fim de item e o apagava de toda célula que atravessava a folha — o ar de 12.000 BTUs ficava aberto em "INMETRO E" e a continuação da folha o completava com o título do de 18.000 (usuário: "descritivos incorretos"), e o freezer, a fragmentadora, o refrigerador e a TV de 55" perdiam a garantia. A coluna continua saindo com o rodapé (Viamão/RS, Palmital/PR), e em Porto Murtinho/MS dois itens passaram a ficar com a cópia sem o rodapé no meio. Desde 04/12/2026 (Tietê/SP, edital 82; usuário: "descritivos faltando") o rótulo do PNCP passa a usar a grafia de **micro-ondas** do edital quando a dele não aparece no texto ("Microondas" no PNCP, "Micro-ondas" no termo): o micro-ondas do item 92 ficava com o texto do PNCP e a geladeira do 91 levava o texto dele inteiro (em Sapiranga/RS o micro-ondas começava em "ONDAS"; em Cajamar/SP o frigobar ganhou a linha do lote); a linha da **tabela de preços** (nome, quantidade, preço e total) perde o empate para a da especificação (o tanquinho do item 94 saía com "VALORES GLOBAIS INFORMADOS NO MAPA DE PREÇOS..."); volta o resto da **coluna do produto** que o recuo da marca deixou para trás ("Duplex Refrigerador duplex..." vira "Geladeira Duplex Refrigerador duplex..."); sai, do meio e do fim, o cabeçalho "Nº Produto Descrição Técnica Quant." que a folha nova repete, com a quantidade da linha na frente; e sai do fim da última linha o capítulo seguinte do termo colado na quantidade do próprio item ("10 5. QUANTITATIVOS ESTIMADOS..."), com a unidade que vier antes dela — o "UNID" sozinho em São José do Cedro/SC fazia o descritivo ser "completado" pela tabela de preços. Também desde 04/12/2026 o recorte lê a **tabela "Item | Quant | Característica | Requisito mínimo exigido | Cadmat | Preço"** do modelo de edital da USP ("Aprovado pelo Parecer PG.P. nº 5018/2024"), uma tabela por item que atravessa folhas, aberta pelo número, pela quantidade e pelo "Tipo", com o código do catálogo e o preço no meio da primeira linha e o cabeçalho repetido (às vezes embaralhado) na folha seguinte: o cooktop do item 3 da FOB (Bauru/SP, pregão 117/2026) levava o refrigerador do 4, e o 4, o 5 e o 6 ficavam com o texto do PNCP (usuário: "descritivos incorretos"). Saem o cabeçalho e o rodapé da folha do modelo, o código e o preço; a última tabela fecha na cláusula seguinte do termo ("1.1.1. Em caso de eventual divergência..."). O item 9 da FOB, que o texto lido pelo robô cortava na primeira folha, ficou transcrito: o termo o descreve como cooktop de 2 zonas a R$ 1.022,00 e o PNCP como micro-ondas de 32 litros a R$ 608,89 — vale o termo (ele próprio diz que prevalece sobre o catálogo), com o valor do edital e sem o aviso de conferir (usuário: "aqui esta o item 9"). Desde 07/12/2026 o **orçamento de um fornecedor** anexado ao edital perde para a linha do termo: ele numera os itens do mesmo jeito e resume cada um com a marca cotada ("FOGÃO CONVENCIONAL, na cor branca ou inox... BRASTEMP BFO4NAR ou BFO4NBR 01 UN 1.958,60 1.958,60", USP, Pirassununga/SP, edital 646, item 3; usuário: "descritivo incorreto"). Quem separa é o preço: quando a linha escolhida fecha com outro preço e há outra, também aberta pelo número, com o preço do próprio item e o texto bem mais comprido, vale essa. Desde 08/12/2026 a **linha curta** do edital vale do tamanho que for, quando abre com o número do item e tem a quantidade e o preço dele (`linhaCurtaDoEdital`): o tamanho mínimo, que existe para não tomar um pedaço de frase por especificação, recusava "AR CONDICIONADO CICLO SPLIT 12000 BTUS QUENTE/FRIO" (Mato Castelhano/RS, edital 8) e "Cadeira de rodas" (Cacequi/RS, pregão 64), e o resumo saía com o texto do PNCP e o aviso (usuário: "por que foi pego do PNCP se o edital possui o descritivo?"). E a **descrição partida na virada da folha** é remontada seguindo o texto do PNCP letra por letra no edital (`descricaoPartida`), com o resto da célula quando o PNCP corta o texto (Piên/PR 91, itens 33, 63, 71 e 126; Pinhão/PR 53, item 19): o que sai é o texto do edital. Transcritos no mesmo dia: Campinas/SP (Unicamp) e Bagé/RS (Unipampa), em que as letras do PDF são desenho; Pelotas/RS 200, com a fonte sem mapa de caracteres; Bauru/SP, São Paulo/SP 39, Guarujá do Sul/SC e Presidente Lucena/RS. E a cláusula "Instalação: A empresa contratada será responsável..." dentro da célula fica (Presidente Lucena/RS 136): o recorte parava no "contratada", que é o começo das cláusulas do contrato, e o resumo não dizia que a mesa, a coifa e as estantes vão instaladas; saem do meio da célula as colunas com o local de entrega ("com 2 a 3 1 R$17.478,33 EMEF FELIPE ODY 19 metros de comprimento"). Na mesma data, os **parágrafos numerados do termo, um por item** ("1.3.5 ITEM 05 – AR-CONDICIONADO SPLIT INVERTER 30000BTU: Capacidade: ... Voltagem: ... Gás Refrigerante: ...", `paragrafosPorItem`), passam a valer no lugar do resumo da tabela de preços (Moreira Sales/PR 42): a tabela não dizia o gás, a serpentina nem o "Wi- Fi integrado" do ar de 48.000 BTUs, que sai pela regra do Wi-Fi. E a continuação na folha nova pula também o cabeçalho da tabela com minúsculas ("Item Descrição do Objeto / Produto Unid. Qtd. ... Valor Total (R$)") e aceita a unidade com ponto ("Un."): o item 5 parava em "compressor" (usuário: "ficou com o descritivo cortado"). Desde 09/12/2026, a **cota reservada cadastrada como outro item**: com o mesmo nome e o mesmo preço do principal no PNCP, quantidade menor e o edital falando em cota reservada, o item da cota leva a especificação do principal quando a dele está vazia ou é só o texto do catálogo (IFSP, São Paulo/SP, pregão 165: "a cota reservada de cada item é cadastrada como item específico, vinculado ao respectivo item principal (itens 213 a 221)", e a cota da estante, da mesa, do micro-ondas, da cortina de ar e da geladeira saía com o texto do relatório de cotações ou do PNCP). Desde 10/12/2026, o **item do PNCP que é o lote inteiro**: quando o bloco abre com "Lote N Item Catmat Qtde Unid Discriminação..." do mesmo número do item e fecha com "Valor total do Lote" igual ao valor do item (e a soma das linhas bate), o descritivo é a tabela do lote, produto por produto, com a quantidade e o preço estimado de cada um (Câmara de Santa Helena/PR, dispensa 33/2026: o item 2 é o Lote 02, com cooktop de indução, fritadeira, máquina de lavar e forno elétrico, e saía com "Declaração de que o Licitante se compromete a comprovar..." da habilitação). E o **bloco que abre com a quantidade** ("ITEM 01 QUANTIDADE: 13 (TREZE) UNIDADES AR-CONDICIONADO SPLIT HI-WALL... Garantia... Marcas de referência..."), em sequência desde o 1, três ou mais, o último fechando na cláusula seguinte do termo: a Câmara de Eldorado/SP (pregão 3/2026, 10/12/2026) saía com a linha da tabela-resumo do objeto, com "Unid. 02 (duas)" no fim. E o **descritivo técnico em blocos** ("Descritivo técnico: Item 01 – Geladeira ... Item 02 – Micro-ondas ..."), em sequência desde o 1, cada bloco perto do anterior, o último fechando na seção numerada seguinte, quando todo bloco cita no começo uma palavra do nome do item — vale também com dois itens de nome curto (Piracicaba/SP, dispensa 124/2026, 11/12/2026: a geladeira saía com "Aquisição de forno de micro-ondas" na frente e o micro-ondas só com o nome). E a **linha da tabela "LOTE ITEM" com o item numerado dentro do lote** ("1 1 Ar-condicionado... Und 2 R$ 1.789,67 R$ 3.579,34 1 2 ... 2 1 ..."), achada pelas colunas da quantidade e do preço do próprio item, com a continuação depois da virada da folha e sem o total do lote, o timbre e o cabeçalho curto antes do número da folha ("MUNICÍPIO DE MEDIANEIRA ESTADO DO PARANÁ 40 de 85"): Medianeira/PR, pregão 54/2026, 11/12/2026 — o purificador parava na virada da folha e o bebedouro, a cafeteira e a lavadora de 18 kg ficavam com o texto do PNCP (ver `linhasDaTabelaLoteItem`, em `lotes.mjs`). Na **revisão da lista inteira de 11/12/2026** (usuário: "tem MUITOS editais com descritivo errado ... Confira um por um"): saem as sobras que se repetiam entre editais — o rodapé do grupo de avisos de Ijuí/RS, a errata com assinatura digital de Campo Bom/RS, o "A proponente declara..." do modelo de proposta, as cláusulas do termo depois da especificação (Cascavel/PR) e, no fim, "TOTAL Lote: N - Lote", "Total Geral", "Marca: Modelo"/"MARCA: ____", "UND 01 4/14", "TABELA II: ...", "● Item", "LOTE 02 - SMAS", "20 01 KIT", "ETP" e o número do item seguinte depois do ponto; o "Descritivo Técnico:" do edital de um item só vale (Piracicaba/SP, dispensa 122); e a trava do "arquivo de outra licitação" olha as três primeiras palavras longas do nome no PNCP, e não só a primeira (o termo de Caçador/SC não escreve "aparelho" e o ar ficava com o texto do PNCP). O que não virou regra foi transcrito (Restinga/SP, Campo Bom/RS 25, Jataizinho/PR 2, Jari/RS 15, Flor da Serra do Sul/PR 27, Três Barras do Paraná/PR 21, Nova Palma/RS 95, Mangueirinha/PR 189, Bujari/AC 81, DRE Itaquera São Paulo/SP 51). E a **tabela "ITEM ESPECIFICAÇÃO" de duas colunas**, sem quantidade nem preço ("ITEM ESPECIFICAÇÃO 01 Refrigerador Duplex (02 portas), Frost Free... 02 Frigobar... 4. REQUISITOS DA CONTRATAÇÃO"), com uma linha por item do PNCP, em sequência, cada uma citando o produto do item, sem o rodapé da assinatura digital ("Para conferência, acesse o site... CPF: ..."): SEMAE, Piracicaba/SP, dispensa 2027/000001, 28/12/2026 — o item 1 saía com a cláusula "1.1. Aquisição de refrigerador e frigobares, nos termos da tabela abaixo..." e o cabeçalho da tabela de preços. Desde 28/12/2026 (Ribeirão Preto/SP, pregões 236 e 189; usuário: "os descritivos estao no edital"): os parágrafos "3.2.1. Item 1. Bebedouro industrial..." ("Item N." com ponto, em prosa) valem como os "ITEM 01 –", e o último fecha também no irmão seguinte que não é item ("3.2.11. Os bens..."); a linha que só remete ao termo ("Conforme Anexo II – Termo de Referência", "A especificação detalhada constará no subitem 3.2") não toma o lugar de um descritivo muito maior, nem a linha curta troca o texto da tabela comprovada; e o item que ficou só com a remissão ganha o texto do gêmeo da cota (mesmo nome e preço, número vizinho) ou a linha do termo com o número dele e a quantidade ("9 Refrigerador compacto tipo frigobar... UN 40", "1 e 2 Refrigerador doméstico... UN 90", 68 + 22). E sai do meio da frase a coluna "UN <quantidade>" que a virada de folha deixa ("tampa em PP, com UN 100 pés"), quando o número é a quantidade do item ou a soma com o gêmeo da cota (Ribeirão Preto/SP, 28/12/2026). O Diário Oficial de Canoas/RS imprime a primeira letra de cada célula separada ("U n 6 R $ 1.915,76", "1 4 58194 EXCLUSIVA"): com três linhas ou mais assim, a letra volta para a palavra antes do recorte; e a célula partida pela folha se completa também quando o item seguinte traz um traço no lugar do código ("6 - EXCLUSIVA ME/EPP - ...") (edital 21/2026, 29/12/2026). Revisão de 29/12/2026: os números que a fonte do PDF cifra por folha ("f8 FBFFJ@GI" = "R$ 2.226,35", "EK" = 17) são decifrados pelo par "R$" das duas colunas de valor (Vale Verde/RS, Botucatu/SP); a tabela com quantidade, unidade e código na frente e o preço no meio da célula partida ("20 1,000 UN 94040278277 Forno Turbo... controle de 2.526,2000 2.526,20 <e-mail> 45 temperatura...", Cruz Machado/PR) e a numerada por grupo ("1.4 GELADEIRA... 481682 Unidade 1 R$ 2.809,44", modelo da USP) são lidas linha a linha; a medida que perdeu o número para as colunas o recupera quando o edital traz a mesma frase com ele ("62 dB(A)"); e saem do fim o modelo de proposta, o relatório por município, o cabeçalho da folha seguinte e a lista do estudo técnico. Ainda em 29/12/2026 (Ibicaré/SC, edital RPPE88/2026, "descritivos incorretos"): a quantidade e a unidade do próprio item no meio da frase ("com capacidade de 20 Unid refrigeração", "5 Unid Material Permanente") saem quando o edital traz, em outra tabela, a mesma frase inteira; o quadro do plano anual de contratações no lugar da especificação ("Identificador da futura contratação", Franca/SP, dispensa 4/2026) dá lugar à linha da tabela que fecha com código, unidade, quantidade e preço; e saem a legenda "(*) Materiais; serviços...", o "Unit." da coluna (Castilho/SP), o cabeçalho com o número grudado (Passo Fundo/RS), a cláusula ou a folha seguinte emendada (Indiaporã/SP, Capitão Leônidas Marques/PR) e o código da coluna (Cascavel/PR). Desde 29/12/2026, na leitura dos 255 itens da lista: o item que a folha de retificação reescreve fica com o texto dela (só o "leia-se", nunca o "onde se lê"); a lista numerada de requisitos vai até o último número da mesma série (Campinas/SP, 7.2.1.1 a 7.2.1.14); a palavra partida no fim da linha é emendada ("compac-to", "PORTU-GUÊS"), quando a forma inteira aparece nos outros editais; e sai o número da folha do caderno do FNDE no meio do texto (Cruz Machado/PR). O número que vem logo depois das colunas de quantidade e preço fica quando a frase o pede ("...atendimento de até UNID. 5 R$ 3.460,93 R$ 17.304,65 520 pessoas por hora", Vale Verde/RS, edital 7, 29/12/2026); fora disso continua saindo como número da folha. |
| `numero-no-edital.mjs` | O número do item **no edital**, quando ele numera diferente do PNCP (usuário, 29/12/2026, com o pregão 117 da Unipampa, Bagé/RS: "a ordem dos itens está errada"). O termo tem 31 itens e o PNCP 34, então o liquidificador é o 8 lá e o 10 aqui. O card e o resumo mostram os dois: "10 (no edital: 8)". O número é o que vem antes do nome na tabela, atravessando quantidade, unidade e código, e só vale quando os números sobem de linha em linha em quase todos os itens; se o número do PNCP também está no edital, fica só ele. Testes em `testa-numero-no-edital.mjs`. |
| `veta-pelo-descritivo.mjs` | Depois do recorte, tira o item que o Termo de Referência mostra ser de outro mercado (refrigerador de termolábeis, banho-maria de laboratório, lavanderia hospitalar) e o de categoria que saiu do radar, e aplica as listas de veto da varredura ao dados.json já publicado. Devolve ao nome do item a letra acentuada que o PNCP perdeu ("REFRIGERA??O"), quando o descritivo do próprio item tem a palavra inteira. Recalcula valor e quantidade e tira o edital que fica sem item ou abaixo do piso. Desde 09/12/2026: sai o item de outra categoria que o edital descreve como **móvel** (mesa, cadeira, banco, armário, estante...) sem citar o produto do catálogo — o item 61 do IFSP (São Paulo/SP, pregão 165) é "Fogão Elétrico, Rechaud K-Pot" no PNCP e "MESA PARA REFEITÓRIO COM BANCOS ACOPLADOS ... em madeira MDP" no termo; e vale o **lote anotado à mão** (`lotes` no `descritivos-manuais.json`) no lugar dos detectores, quando a composição dos grupos só está num arquivo que o recorte não lê (o mesmo IFSP: itens 1 a 66 por item, itens 67 a 212 em 12 grupos de menor preço global, no Apêndice I do termo). Desde 11/12/2026, a tabela "LOTE ITEM" com o item numerado dentro do lote também confirma o lote, e o número dentro do lote vai para o índice 10: o card e o resumo mostram "Lote 41 · item 1" (usuário: "esse edital é separado por lotes ... fica Lote 41 - Item 1"), e os lotes que não cotamos não entram em cinza (Medianeira/PR, pregão 54: 44 lotes, só o lote 1 com três itens, os três nossos). Desde 11/12/2026 o móvel na abertura inclui o armário "Aéreo com passa fio ... para tomada do ar condicionado" (Três Passos/RS), e a diatermia de fisioterapia sai também pelo texto do edital (VETO.TODAS). Desde 29/12/2026 a descarga da condensadora vale pelo texto do edital, e o do PNCP só quando o edital não a diz (Santiago/RS: a retificação passou a aceitar "horizontal ou vertical" e o PNCP ficou com o texto antigo); e a "secadora de ROUPAS automática de piso" não é máquina de lavar piso (`semRoupaDePiso`, Porto Alegre/RS, edital 512). E "acessórios necessários à instalação inclusos" não é instalação contratada: inclusos são os acessórios (Mococa/SP, dispensa 12, item 3, 29/12/2026). |
| `cota.mjs` | A cota reservada de ME/EPP, item a item, chamada pelo `veta-pelo-descritivo.mjs`: junta o benefício do PNCP, a marca na linha do edital ("COTA RESERVADA (BENEFÍCIO TIPO III)") e o par de itens iguais em que o menor leva até 30% da quantidade (a cota principal e a reservada). Grava `it[7]` no `dados.json`, e o card e o resumo mostram "Cota reservada ME/EPP (principal: item 2)" e "Cota principal, ampla (reservada: item 3)". Desde 03/12/2026, quando o item tem mais de um gêmeo, vale o único de texto e preço iguais ao centavo: os ares de 18.000 e 24.000 BTUs de Severínia/SP (edital 40) só diferem na capacidade e custam R$ 4.728,75 e R$ 4.764,58, e os itens 5, 6, 14 e 15 ficavam sem cota (o card mostrava "—"). `testa-cota.mjs` roda os casos reais. |
| `editais-fora.json` | Editais conferidos à mão que exigem amostra ou garantia contratual quando a varredura não conseguiu ler o arquivo (zip, docx, odt, html); o `veta-pelo-descritivo.mjs` aplica todo dia. |
| `descritivos-manuais.json` | Descritivos transcritos à mão do edital para itens cuja tabela nenhuma regra lê com segurança (OCR com colunas de preço no meio da célula), para o termo de referência que só existe em **imagem** (João Pinheiro/MG e Carlos Chagas/MG, lidos da página escaneada) para a retificação publicada em imagem (Cerro Grande do Sul/RS, item 12) e para o texto que fica fora das páginas lidas (Bento Gonçalves/RS 442, extrator de suco depois da página 100 de 228; Bodoquena/MS, item 1, 14/10/2026). Cada entrada guarda a quantidade e o preço do PNCP conferidos e deixa de valer se o órgão mudar o item; o `descritivo-por-item.mjs` aplica todo dia. Desde 26/11/2026 a entrada pode pedir a acentuação do recorte (`ortografia`: true), para o edital todo sem acento ("OPERACAO", "VAZAO") ficar como os outros itens dele (HU-USP, São Paulo/SP, edital 367, itens 1 e 5: o 1 saía cortado em "60 HZ, 1" com uma frase do edital, e o 5 com um "1" sobrando no fim). Desde 23/11/2026 a entrada pode levar também o número do item no edital (`noEdital`, ver acima) e o **preço do edital** quando o PNCP traz outro (`valorEdital`): o `veta-pelo-descritivo.mjs` troca o preço do item e o valor do edital na lista enquanto o PNCP tiver a quantidade e o preço anotados (Barra do Ribeiro/RS, edital 101, item 2: R$ 171,04 no PNCP, R$ 717,05 e total R$ 7.170,46 no termo; usuário: "o valor esta errado"). E os **lotes** (`lotes`: número do lote → faixa de itens do PNCP, "67-90"), com a fonte em `fonteLotes`: o item fora das faixas é avulso e não puxa ninguém para o card (IFSP, São Paulo/SP, pregão 165, 09/12/2026). Desde 29/12/2026 a transcrição também ganha das tabelas com o preço no meio da célula (Cruz Machado/PR, item 68). |
| `ortografia.mjs` | Revisão ortográfica dos descritivos (acentos que o edital não escreveu, letras perdidas na extração do PDF, e desde 15/10/2026 a palavra partida pela quebra de linha, "MA- TERIAL" → "MATERIAL", só quando a palavra inteira é do dicionário e aparece nos editais, e a palavra com as letras espaçadas, "e n e r g i a" → "energia", pela mesma regra), com os dicionários de `ortografia/` (pt-BR e en-US, LGPL). Desde 29/12/2026 não corrige o pedaço da palavra colada com o hífen da virada de linha: "PORTU-GUÊS" saía "PORTO-GUÊS" (Botucatu/SP, 192). |
| `texto-pncp.mjs` | Limpa o texto que vem do PNCP: HTML do editor, entidades, UTF-8 lido como Latin-1 e o sinal que chega como "?". A letra acentuada trocada por "?" ("BOA VEDA??O", "N?O SENDO ACEITO") volta pelo vocabulário dos editais (`palavras-acentuadas.json`), só quando uma forma domina: "P?S" fica, porque podem ser pés ou pás. No texto que perdeu todos os acentos, o "?" solto depois de "pertencente", "resistente", "destinado" é a crase (São João da Ponte/MG, 09/10/2026). `testa-interrogacao.mjs` roda os casos reais. |
| `vocabulario.mjs` | Monta o `palavras-acentuadas.json` com as palavras acentuadas do texto dos editais das últimas 12 varreduras e quantas vezes cada uma apareceu. Rodar de novo de vez em quando: `node vocabulario.mjs`. |
| `confere-*.mjs`, `audita-descritivos.mjs` | Auditorias do recorte: texto de um item invadindo outro, cortes, numeração, mistura. Contam no Summary do job, não derrubam. |
| `edital-pdf.mjs` | O edital que o órgão publicou em ZIP, RAR, DOC, DOCX, ODT ou RTF, convertido para PDF. O ZIP e o RAR (inclusive zip com rar dentro) viram, desde 14/10/2026, **um PDF só com o pacote inteiro**, na ordem pedida pelo usuário: 1. Edital; 2. Termo de Referência; 3. Declarações (na ordem do pacote); 4. Ata; 5. Contrato; 6. Estudo Técnico Preliminar — e por último o que não é nenhum deles (pesquisa de preços, DFD, mapa de riscos), para nada ficar de fora. O grupo sai do nome do arquivo; dentro dele, a ordem do nome com os números comparados como número, e o número do anexo quando os dois têm. O documento que vem em PDF e em Word entra uma vez, e o mesmo arquivo repetido (no pacote e solto no PNCP, ou cadastrado duas vezes, como em Goiânia/GO, edital 353) também, desde 20/10/2026; o original que tem a versão "RETIFICADO" ao lado sai (Palmeiras de Goiás/GO). Pacote acima do teto (`--teto`, 25 MB no robô do site) fica só com o edital, como antes. Desde 16/10/2026 ("quando aparecer o termo de referencia, o edital, etc, separados no portal, faça o mesmo esquema"), o edital cujos documentos o órgão publicou **separados no PNCP** — edital, termo de referência, estudo técnico, declarações, cada um num arquivo — também vira um PDF só, na mesma ordem, inclusive o edital publicado em PDF. O título genérico ("TR", "ETP", "918/2026.pdf") vai pelo tipo de documento que o PNCP informa; certidão e comprovante de publicação vão para o fim. Refaz quando a lista de arquivos do PNCP muda (errata, anexo novo). Desde 21/10/2026, quando os documentos estão só no portal da disputa ("Os arquivos deste edital estão na BLL, e não estão no PNCP", Cruz Alta/RS, dispensa 04/2026, com o link do PNCP para a BLL quebrado), os links conferidos a mão no portal vão em `arquivos-do-portal.json` e valem no lugar da lista do PNCP; o card diz "Os documentos estão na plataforma BLL Compras". Desde 04/11/2026 também os da BNC (Unaí/MG, PE 044/2026: o edital, os seis termos de referência escaneados e a resposta de esclarecimento, que diz qual termo vale para cada faixa de itens); "Pregão Eletrônico Nº 044-2026 - ..." é reconhecido como o edital, e a resposta de esclarecimento ou de impugnação vai para o fim, em Outros. Acima do teto, o edital em PDF fica com a cópia do arquivo principal (`originais.mjs`). Grava `docs/editais-pdf.json`, que vai para o artefato e, desde 07/10/2026, para o site — no card o botão "Baixar edital (PDF)" entrega esse arquivo. Desde 21/10/2026 ("deixe apenas a opção de baixar o edital completo") é a única opção de baixar o edital nesses casos: o link "Arquivo original" saiu, e o original segue no PNCP pelo "Abrir no PNCP". Desde 12/11/2026 o `docs/editais-pdf.json` é só o índice, e cada PDF fica em `docs/editais-pdf/<cnpj-ano-seq>.pdf` (`convertidos.mjs`, lido também pelo `site.mjs` e pelo `artefato.mjs`): com os bytes em base64 dentro do JSON, a lista de 191 editais com o teto de 25 MB do site passou do maior texto que o Node monta ("RangeError: Invalid string length" na gravação), e desde a lista de 11/11 o robô do site caía no fim do passo e nenhum edital novo ganhava o PDF único — o da UNESP de Presidente Prudente/SP (PE 487/2026) saía só com o edital (usuário: "este edital esta sem o termo de referencia"). O formato antigo ainda é lido e passa para a pasta na primeira gravação; o robô guarda a pasta num cache próprio (`pdfs-`). Em 26/11/2026 entrou Serrana/SP (pregão 71, edital 087): o PNCP só tem as 20 páginas do corpo, e o Termo de Referência (Anexo I, escaneado), o Estudo Técnico Preliminar e os outros anexos estão só na BLL (usuário: "este edital está sem o termo de referência ou estudo técnico preliminar"); o robô já lia o termo da BLL para os descritivos, mas o PDF do edital do site vinha só com o corpo. Agora são 85 páginas, na ordem de sempre. Em 03/12/2026, Parecis/RO (pregão 38) publica dois ZIPs, um com o edital e outro com o termo de referência cifrado (ver `docs/pdf-le.js`): a conversão falhava e o card mostrava "Baixar edital (ZIP)"; agora sai o PDF de 161 páginas (edital, 102; termo, 59). E o sublinhado do nome do arquivo vale espaço na hora de achar a parte ("1.201.896_-_TERMO_DE_REFERÊNCIA_-_14.133-2021.pdf" caía em "Outros"). Desde 09/12/2026, **acima do teto saem os "Outros" maiores**, um de cada vez, até caber: edital, termo, declarações, ata, contrato e estudo técnico ficam sempre (usuário: "este edital ficou sem o termo de referencia/estudo tecnico preliminar" — o IFSP, São Paulo/SP, pregão 165, publica 14 arquivos, 33,5 MB juntos, e com o teto de 25 MB o botão entregava só o edital; agora sai o PDF de 541 páginas, 17,8 MB, sem a planilha de utensílios de 9,8 MB). O que ficou de fora vai em `fora` e o botão diz que está no PNCP. O arquivo de dentro do zip que também foi publicado solto com o mesmo nome entra uma vez só (o solto); o apêndice vai com o termo de referência, depois dele, e a "análise da minuta" que o PNCP cadastra como termo vai para o fim. |
| `pdf-do-documento.mjs` | Converte DOC, DOCX, ODT, RTF e HTML para PDF pelo LibreOffice, se houver, ou pelo Word (COM do Windows). Na máquina do usuário é o Word; no robô do site, o LibreOffice. |
| `originais.mjs` | Copia do PNCP para a pasta `originais/` cada edital do dia que o órgão publicou em PDF (até 40 MB), para o site baixar o arquivo com o nome no padrão do usuário (14/10/2026). O link direto do PNCP não deixa trocar o nome: o arquivo vem de outro domínio e o PNCP manda o cabeçalho CORS duplicado. Roda no `site.yml`, com a pasta em cache: só baixa o edital novo e apaga o que saiu da lista. |
| `site.mjs` | Monta o site na pasta `_site`: a `docs/` mais uma folha de abertura por edital (`capas/<cnpj-ano-seq>.json`), cada edital convertido (`pdfs/<cnpj-ano-seq>.pdf`, com o `pdfs/indice.json`) e a cópia de cada edital em PDF (`originais/<cnpj-ano-seq>.pdf`), para a página buscar só o edital que abriu. Roda no `.github/workflows/site.yml`, que gera as folhas e os convertidos e publica direto no Pages, sem commit (07/10/2026). O `descritivos.json` do site vai sem o texto das seções e com o nome de cada item limpo pelo `texto-pncp.mjs`, de onde sai a lista "Demais itens do edital" do resumo. |
| `artefato.mjs` | Monta a página num arquivo só, com dados e PDF embutidos, para publicar como artefato. Desde 14/10/2026 os editais convertidos (agora o pacote inteiro) têm orçamento de 120 MB: a versão do artefato aceita 256 MB, mas cada publicação leva no máximo 64 MB, então a página e as capas vão numa chamada e os `editais-N.js` em outras, ao mesmo artefato. |
| `docs/index.html` | A página, com a identidade da Loja DigiPlus. Sem build; as fontes vêm do Google Fonts, com fonte do sistema de reserva. Desde 30/11/2026 o item cujo descritivo pede **garantia acima de 12 meses** ("Garantia mínima de 24 meses", "03 ANOS DE GARANTIA", "10 anos no compressor e 2 anos no produto") ganha um aviso em vermelho ao lado do descritivo no card e, no resumo em PDF, o aviso em maiúsculas na frente da descrição e a linha em vermelho claro, com a frase da garantia do edital (`garantiaLonga`; usuário: "quando o item pedir garantia de mais de 12 meses, coloque um aviso ao lado do descritivo"). |
| `docs/pdf.js` | Gerador de PDF próprio, sem biblioteca. "Baixar resumo + edital" baixa um arquivo por edital, com a tabela de itens e o edital oficial anexado. |
| `docs/pdf-le.js` | Leitor de PDF: abre o edital oficial do órgão e copia páginas dele para dentro do PDF gerado. Entende xref clássico e xref stream, object stream e FlateDecode. Desde 03/12/2026 abre também o PDF **cifrado sem senha de abrir** (só com trava de edição ou cópia: RC4, AES-128 e AES-256), decifrando cada texto e cada fluxo na leitura, e o que sai copiado vai limpo: o termo de referência de Parecis/RO (pregão 38, AES-256) parava em "falha ao descomprimir", o robô não lia o texto dele e o site entregava o ZIP do PNCP em vez do PDF (usuário: "o arquivo esta vindo em .zip, e nao esta do jeito certo"). O PDF que pede senha para abrir continua dando erro. Na mesma data, o fluxo com o tamanho em referência (`/Length 283 0 R`) passou a ser lido pelo tamanho anotado, e não mais só até o "endstream": o recuo da quebra de linha comia o último byte do dado quando ele era um 0x0A, e a folha saía sem texto (Ivoti/RS, folhas 23 e 27; Erechim/RS, folha 30). |
| `testa-pdf.mjs` | Gera os dois PDFs pelo Node com dados reais, para conferir layout e paginação sem abrir o navegador. |
| `testa-descritivo.mjs` | Prova que o PDF não altera o descritivo de nenhum produto. |
| `testa-anexo.mjs` | Baixa editais oficiais reais e confere que a página copiada sai idêntica à original. |

Rodar na mão:

```bash
node varredura.mjs && node publicar.mjs && node descritivos.mjs && node descritivos.mjs --faltantes && node itens-embutidos.mjs && node descritivo-por-item.mjs && node veta-pelo-descritivo.mjs
```

Para conferir antes de publicar, sirva a pasta `docs/` (`python -m http.server 8765 --directory docs`)
— abrir o `index.html` direto pelo `file://` não funciona, porque o `fetch` do JSON é bloqueado.

## Os filtros

Sem eles cerca de 60% da lista é lixo. Aplicados nesta ordem, dentro do `varredura.mjs`:

0. **Modalidade** — só Pregão Eletrônico e Dispensa em todas as UFs, mais Pregão
   Presencial em RS e SC. Leilão, credenciamento e concorrência ficam de fora. É o que
   elimina na origem os leilões de veículo sucateado, que casavam com a busca por causa
   do "ar-condicionado" no descritivo. Desde 14/10/2026 o card, a agenda e o resumo em PDF
   marcam **Presencial** quando a disputa é no órgão (pregão presencial, edital que se diz
   presencial, dispensa entregue no balcão), para separar dos eletrônicos.
   E, desde a mesma data, o arquivo baixado tem o nome no padrão das pastas do usuário:
   `19.10.2026 PE 87.2026 PM Toledo - PR` — a data da disputa, a modalidade (PE pregão
   eletrônico, DE dispensa eletrônica, PP pregão presencial), o número do edital com o
   ano, o órgão (PM prefeitura, CM câmara, ou a sigla: IFRS, UFSM, EBSERH...), o município
   e a UF. O resumo leva o mesmo nome com "(resumo)" no fim. No site vale para o edital
   em PDF (cópia do `originais.mjs`), o convertido e o resumo; no artefato, para o
   convertido e o resumo — o edital em PDF ali continua vindo do PNCP, com o nome de lá.
   Desde 07/12/2026, quando a **disputa é num dia depois do prazo das propostas**, o nome usa o dia
   dela: em Nova Pádua/RS (edital 25) as propostas vão até 21/12 e a disputa é em 28/12 (usuário:
   "marca que é pro dia 21/12, mas a disputa de preços é dia 28/12"). O card e o resumo mostram as duas
   datas, com o prazo das propostas na frente; a agenda mostra o edital nos dois dias; e ele fica na
   lista até a disputa (o `publicar.mjs` o traz da lista anterior, porque a busca do PNCP só devolve
   quem está recebendo proposta). Quando a sessão escrita no edital é depois da data do PNCP, o card
   diz "sessão no edital" (Rio Negro/PR, pregão 86: retificado para 14/12, com o PNCP ainda em 09/12).
   A data vem do `disputaDepoisDoPrazo` (`data-do-edital.mjs`), vai na coluna `disputa` e tem os
   casos reais no `testa-disputa.mjs`.
0b. **Tipo de órgão** — município (prefeitura, câmara, fundo, autarquia — via o campo
   `esfera_nome` do PNCP), instituições de ensino e de saúde de qualquer esfera e, desde
   05/10/2026, **tribunais** de qualquer esfera (TJ, TRF, TRT, TRE, tribunal de contas) e
   **secretarias de estado**. Agências, saneamento, Ministério Público, militares e polícia
   ficam de fora.
0c. **Devedores** (`devedores.mjs`) — sai o edital de órgão que deve para a Digiplus ou
   para as coligadas (VMLX, LM, MT, Medic). Quando a dívida é da prefeitura, sai todo
   edital municipal da cidade; quando é de um fundo ou secretaria, só o desse órgão. A
   lista vem do usuário: a de 14/10/2026 (recebida em 15/10) acrescentou Inajá/PR e Novo
   Oriente de Minas/MG. A de 17/11/2026 (recebida no mesmo dia) acrescentou Bom Jesus/RS (Digiplus),
   Machado/MG e Triunfo/RS (VMLX) e Lapa/PR (Medic), e a MV passou a se chamar LM; saiu da lista de
   17/11 o edital 59/2026 de Machado/MG.
   Na mesma regra, numa lista à parte (`FORA_POR_DECISAO`, que não some quando chega a lista
   nova de devedores), as cidades que a casa não cota por decisão do usuário, sem dívida:
   Garruchos/RS desde 27/11/2026 ("A prefeitura de Garrucho RS, fica de fora da nossa lista,
   nao cotamos nenhum edital que seja de la").
0d. **Produto ortopédico ou médico com documentação sanitária** (desde 02/12/2026; usuário: "na parte
   de produtos ORTOPEDICOS (cadeira de rodas, andador, cadeira de banho, e produtos medicos em geral),
   se aparecer as palavras chave no edital: ANVISA, CRF ou AFE pode retirar, pois pede uma documentacao
   que nao possuimos"). O produto é o da mobilidade (MO) ou o que se diz hospitalar, médico, ortopédico
   (`ehProdutoMedico`), e a palavra é ANVISA, AFE ("autorização de funcionamento de empresa") ou o CRF do
   Conselho Regional de Farmácia — o CRF do FGTS, que quase todo edital pede, não conta
   (`documentoSanitario`, no `veto-item.mjs`). Sai o item, e o edital fica com o resto (ou sai, sem item ou
   abaixo do piso). A varredura olha o PDF inteiro do edital, na fase das exigências (4d), e o
   `veta-pelo-descritivo.mjs` as seções lidas e o descritivo do item. Na lista de 02/12 saíram 14 editais
   (Joinville/SC, Lages/SC, Novo Hamburgo/RS, Reserva/PR...) e 10 perderam os itens ortopédicos; em boa
   parte deles a ANVISA é a do próprio produto ("possuir registro na ANVISA"), em outros a de outro item
   do edital (o álcool gel de Quitandinha/PR, o raio-x de Rio Negro/PR) — a regra do usuário é pelo
   edital.
1. **Só material** — descarta itens de serviço (`materialOuServico !== 'M'`) e o material que é
   serviço: descrição que **abre** com instalação, higienização, reposição, substituição,
   serviço, calibração ("Instalação Split", "Reposição de gás para Split"), ou que contrata
   manutenção preventiva/corretiva, desinstalação ou mão de obra. A mesma palavra depois do
   aparelho é descrição dele ("de fácil higienização", "termostato para manutenção da
   temperatura") e não derruba nada. Um edital só entra se **nenhum** item de interesse for
   serviço. No RS e em SC a Digiplus instala: ali instalação e montagem não
   derrubam o edital, e o item de serviço que só instala sai da lista sem levar o edital junto —
   menos a **instalação do ar-condicionado**, que desde 30/11/2026 entra na lista como item, na
   categoria do ar (`INSTALACAO_DE_AR`; Nova Roma do Sul/RS, edital 22, itens 8 a 10; usuário:
   "você não colocou a instalação do ar condicionado, que vinha separado, e como é de RS, então
   cotamos"). Montagem de móvel e instalação de outra coisa continuam fora.
   "Serviços de limpeza/manutenção" como FINALIDADE do aparelho ("vazão adequada PARA
   serviços de limpeza", da lavadora de alta pressão) não é serviço: com isso o pregão de
   Porto Belo/SC, 27 itens da casa, sumia inteiro da lista desde 09/10/2026 (achado em 14/10).
   Fora dessas duas UFs, o `veta-pelo-descritivo.mjs` tira também o aparelho que o edital
   manda entregar instalado ("entregues instalados e em perfeito funcionamento") ou diz que o
   preço inclui a instalação ("Inclui instalação padrão completa", 29/09/2026). **Montado conta
   como instalação** (usuário, 29/09/2026): "entregar o fogão montado", "entregues montados no
   local", "a montagem ... correrão por conta da contratada" saem fora do RS e de SC —
   também quando a cláusula é geral, no corpo do edital: "o transporte, a descarga, a
   montagem, a instalação e os testes serão de responsabilidade da contratada" (Goioxim/PR,
   confirmado pelo usuário em 01/10/2026). "Medidas do fogão montado", "diâmetro montado" e
   "kit de montagem" descrevem o produto e ficam. A frase
   dentro do descritivo de um item vale só para aquele item, não para o edital inteiro.
   "Para instalação horizontal sobre portas", "instalação em parede ou teto" dizem **como** o
   aparelho é instalado, não que o fornecedor instala (usuário, 29/09/2026). E a instalação
   condicional — "entregues e instalados, **se necessário**", "quando aplicável" — não derruba
   o edital inteiro: saem só os aparelhos que precisam ser instalados (split, cortina de ar,
   climatizador evaporativo de parede, que pede abertura na alvenaria), e fogão, forno,
   liquidificador e o climatizador portátil ficam (São João d'Aliança/GO e Assis
   Chateaubriand/PR, 30/09/2026). Vale também no objeto: "com instalação quando necessária".
   "Incluso: instalação do equipamento" é exigência, como "inclui instalação", e "deverá ser
   fornecida com todos os materiais necessários para sua instalação e instalada" também
   (as coifas de Assis Chateaubriand/PR, 14/10/2026).
   E a instalação em **item separado do mesmo lote**: quando o julgamento é por lote, quem leva
   o lote leva tudo, e o edital põe "INSTALAÇÃO DE AR 60.000 BTUS" como outro item ao lado do
   aparelho (Iporã/PR, 07/10/2026). Fora do RS e de SC, o aparelho que se instala sai. Vale
   também o "Serviço Engenharia …" do catálogo no mesmo lote (o lote único da manutenção das
   estações da Telebras, Brasília/DF, edital 42, com dois splits no meio de 176 itens de
   serviço, 21/10/2026).
   E no edital por lote o card mostra **o lote inteiro** — também os itens que a Digiplus
   não cota (instalação, tubulação, bomba de dreno), em cinza, e só dos lotes que têm
   produto nosso (usuário, 07/10/2026). Exceção: o edital que o texto diz "por lote" e que a plataforma disputa por item, como o PNCP
   cadastra (cada item com o seu "Menor preço", sem grupo), vai na lista `POR_ITEM` do
   `veta-pelo-descritivo.mjs` e fica só com os itens do radar — Nova Laranjeiras/PR, PE 46/2026 (BLL), cuja tabela vem agrupada em
   "Lote 001 - ELETRODOMESTICOS" (usuário, 19/11/2026: "o edital não é em Lote"). Desde 07/12/2026 fica só com os itens do radar também o
   edital de **um produto por lote**, com o lote no número do item (`umProdutoPorLote`): a tabela de Rio Azul/PR (127/2026) é "LOTE PRODUTO /
   SERVIÇO UNIDADE QTDE.", 131 lotes de um produto, e o card mostrava 104 que não cotamos (usuário: "este edital nao é
   em lote"); o que marca "( x ) Por item ( ) por lote" (Itobi/SP, 26/2026); e o que declara os dois jeitos sem citar
   nenhum lote com número (Bauru/SP, 27/2027). E, fora do RS e de SC, sai a climatização do edital cujo objeto compra o
   aparelho já instalado, sem a palavra "instalação" ("climatizadores instalados", Palotina/PR, 131/2026: `OBJ_INSTALADOS`).
   Desde 02/12/2026 o edital também é
   por lote quando TODOS os itens do PNCP trazem o lote no nome ("LOTE 4 - SECADORA DE ROUPA - ...") e o texto não
   declara o julgamento por item (`declaraPorItem`): o texto de Pelotas/RS (edital 186/2026) sai ilegível do PDF (fonte
   sem mapa de caracteres), e o card perdia os lotes e o fogareiro do lote 5 (usuário: "e o edital é separado em lotes,
   então ajeite isso também"); os descritivos dele foram lidos das folhas escaneadas do Anexo I. E quando o PNCP traz no nome o número do item no edital por lote ("descritivo conforme item 2.1, lote 2"), ele vai no índice 10 do item (o número no edital) e o card e o resumo mostram "Lote 2 · item 2.1" (só o do edital, a pedido do usuário) (usuário: "o edital esta separado por lote, exemplo: Lote 2 - 2.1(lote 2 item 1), 2.2 (lote 2 item 2)"). O PNCP não diz o lote de cada item; o `lotes.mjs`
   só aceita o lote quando os itens, em blocos seguidos, somam **centavo por centavo** os
   totais por lote impressos no edital, e a divisão é única (Joinville/SC, 17 lotes). Sem
   os totais, vale a tabela do termo com a coluna do grupo na frente ("GRUPO ITEM CÓD.
   ..."), quando todos os itens aparecem nela, as cópias da tabela concordam, cada grupo
   tem um benefício só e nenhum número fica ambíguo entre grupo e quantidade (Caxias do
   Sul/RS, pregão 145/2026, 09/10/2026; `testa-lotes.mjs`). Desde 29/12/2026 lê também o quadro "Lote 7 Item Nome do produto/serviço Quantidade..." de prefeituras do Paraná (`linhasDoQuadroPorLote`): Imbaú/PR 111 tem 65 lotes para 68 itens e o radar mostrava tudo como um lote só; agora ficam só os três nossos ("Lote 7 · item 1", "Lote 55 · item 1" e "Lote 61 · item 1"). Desde 09/10/2026 valem também
   o rótulo do PNCP que já traz "LOTE 2 - …" (Cruzaltense/RS), a coluna "Lote" ao lado da
   unidade (Sapiranga/RS), a linha "LOTE04 81 02.01333 - NOME QTD UN" achada pelo nome e
   pela quantidade (Tupi Paulista/SP), as faixas "01 ao 03" (São Paulo/SP, pregão 33) e as
   seções "LOTE 01 - TÍTULO" com os itens renumerados 1., 2., … (Ivaí/PR) — cada um só
   responde quando todos os itens do PNCP acham o seu lote. Desde 21/10/2026 ("tem muitos
   editais que são em lote (grupo) e você não está marcando") valem ainda: o lote escrito no
   texto do próprio item ("[LOTE 02]", "Item 2 do TR – Lote 01", Embrapa); as faixas no
   cabeçalho do grupo ("GRUPO 1 – … – itens 1 a 39 e 308 a 310"); as seções "GRUPO 2 -
   TÍTULO ITEM DESCRIÇÃO 6 …" com o primeiro item de cada grupo, e os "ITENS NÃO AGRUPADOS"
   do fim fora de grupo (Pelotas/RS); a tabela "LOTE ITEM …" com o lote em toda linha (São
   Carlos/SP) ou só na primeira linha do lote, achada pelo número e pelo começo do nome,
   que o PNCP abrevia (Cocal do Sul/SC, 214 itens em 26 lotes); a linha "LOTE N 1 NOME …
   2 NOME" com o item recomeçando a cada lote (Mondaí/SC); "LOTE k NOME" com um item por
   lote (Rio Branco do Ivaí/PR); a lista "Lote 01 - R$ … Lote 02 - R$ …" conferida pelos
   totais (Santos/SP); e o "lote único" (Telebras, Santa Cruz do Sul/RS). O total geral
   que vem depois do último lote não é mais tomado pelo total dele (Mondaí/SC juntava os
   37 itens no lote 35). O edital que declara os dois critérios vale pelo que diz mais vezes: Palmas/PR
   (edital 32/2026) diz "menor preço por item" cinco vezes e traz colado um trecho de outro processo com
   "menor preço por lote" (22/10/2026). E conta como por grupo o termo que só justifica "a divisão dos
   itens em grupos" (Pelotas/RS). E o edital só é tido como por
   lote quando não declara "menor preço por item": a lei citada ("o critério … por grupo
   somente poderá ser adotado…") e a justificativa do contrário ("não se justifica a
   adjudicação por grupo") não contam (Senador Canedo/GO, Anápolis/GO, Pato Branco/PR). Com o lote confirmado, o card
   separa os itens com o título "Lote N", como o portal da disputa. Sem essa confirmação,
   o card mostra todos os itens do edital. Valor e quantidade do edital
   continuam sendo os dos nossos itens. A tabela do resumo em PDF traz os mesmos itens
   do card, os que não cotamos em cinza e com "Não cotamos" (usuário, 08/10/2026). O nome
   desses itens é o do PNCP, sem o texto do catálogo que o Compras.gov.br põe na frente
   do código do órgão ("46950 - TUBULAÇÃO ADICIONAL…"). Quando o edital só traz uma linha
   curta do item (menos de 150 caracteres) e a descrição do portal — o nome do item no PNCP,
   que é a "Descrição detalhada" do Compras.gov — tem ao menos dois "campo: valor" que a
   linha não diz, a célula leva as duas: "MÁQUINA DE LAVAR E SECAR ROUPA - Capacidade:
   11Kg, 220V. — Descrição no portal: Máquina Lavar Roupa, Tipo: Lavadora E Secadora, …
   Abertura Frontal Com Trava De Segurança …" (Sant'Ana do Livramento/RS, usuário,
   14/10/2026). O catálogo escolhido errado (o "Sistema Magnetotelúrico" no lugar do
   climatizador da Telebras) não entra: o produto do portal tem de ser o do edital.
2. **Veto por objeto** — derruba o edital inteiro quando o objeto é de veículo, trator,
   alimento, material de limpeza e afins. Veículos casam com a busca porque têm
   ar-condicionado de fábrica. Se o objeto também compra eletrodoméstico ("Móveis,
   Eletrodomésticos, Eletrônicos e brinquedos"), quem decide é o item.
   Alguns termos derrubam sempre, mesmo com eletrodoméstico no objeto (sucata, velório,
   manutenção com peças); desde 21/10/2026 também a **funilaria** ("editais de funilaria pode
   tirar": Santa Cruz do Sul/RS, edital 131, calhas e rufos com a coifa inox no mesmo lote).
3b. **Refrigeração científica** — itens de refrigeração para vacina, imunobiológico,
   hemocomponente ou laboratório saem: é outro mercado, com registro na Anvisa. O teste vale
   só para a categoria Refrigeração, senão derrubaria aspirador de pó "aplicação: laboratório".
3. **Veto por item** — lista de falsos positivos reais, ampliada conforme aparecem novos:
   ventilador pulmonar, conector "split bolt", cooler de PC, diária de hotel "com
   ar-condicionado e frigobar", tubo de cobre, fórmula infantil. O termo de peça ou
   acessório (prateleira, refil, compressor, filtro, gabinete, embalagem) só veta quando vem
   **antes** do aparelho — "Prateleira para geladeira" sai, "Geladeira ... prateleiras de
   vidro" fica (`veto-item.mjs`). E o aparelho citado como uso de outra coisa ("apto para
   micro-ondas", "aplicação: refrigerador") não dá categoria ao item.
   O catálogo do PNCP que põe a classe do aparelho antes da peça — "Ar Condicionado - Defletor"
   (Ribeirão Preto/SP, 08/10/2026, defletores de acrílico para o cassete) — é a peça, e sai.
   Em 15/10/2026: a manta magnética "ideal para ímãs de geladeira" (Pedra do Anta/MG), o
   contêiner de escritório que vem com ar-condicionado (UNIFEI, Itabira/MG) e o serviço de
   entulho "com aferição por balança" que o PNCP marcou como material (Braganey/PR).
3c. **O que a Digiplus não cota** — diferente do veto por item, que corrige erro de captura:
   aqui o produto foi entendido certo, só não é da casa. A decisão é do usuário e cada uma
   entrou na data em que ele pediu. Fora do radar: ferramenta elétrica e a gasolina — serra
   tico-tico, martelo demolidor, corte plasma, furadeira, parafusadeira, martelete, serra copo,
   esmerilhadeira, roçadeira, motosserra (15/10/2026) —, correia de transmissão (20/10/2026:
   "definitivamente nao cotamos"; a da Embrapa em Brasília/DF entrava pelo "Aplicação: ... Ar
   Condicionado"; a amassadeira "com transmissão por correia" fica), o ar-condicionado que exige a condensadora de caixa, com descarga horizontal (frontal) ou quadrada
   (usuário, 26/11/2026: "não cotamos mais ar condicionado com a caixa condensadora quadrada/horizontal":
   "unidade condensadora: descarga horizontal (frontal). vedada condensadora tipo 'barril'", Tupã/SP;
   "unidade condensadora com descarga horizontal", TRE-SC; "unidade externa com descarga horizontal",
   Santiago/RS; o que aceita "descarga horizontal ou vertical" fica, JFSC; em edital por lote fica em
   cinza) — e o ar-condicionado com Wi-Fi, tirado de 22/10 a 26/11/2026, voltou ("agora cotamos ar
   condicionado com conectividade wi-fi"), e desde 04/12/2026 só nas capacidades de 18.000, 24.000,
   30.000 e 36.000 BTUs (usuário: "ar condicionado com wi-fi, cotamos apenas de 18000btu, 24000btu,
   30000btu e 36000btu. Fora isso, continua na mesma regra de antes"): o que exige Wi-Fi em outra
   capacidade sai (os dois piso-teto de 60.000 BTUs de Tupãssi/PR, edital 15; o de 24.000 do mesmo
   edital fica); Wi-Fi opcional, "com ou sem" e "Wi-Fi Integrado Não" (Blumenau/SC) não contam, e
   sem a capacidade no texto o item fica,
   a torneira na frente do nome ("TORNEIRA PARA TANQUE E MÁQUINA DE LAVAR", Campos Novos/SC, 22/10/2026; o
   "BEBEDOURO INDUSTRIAL 4 TORNEIRAS" fica), a passadeira a vapor (22/10/2026), o estabilizador de tensão (27/10/2026, Panambi/RS: entrava pelos "refrigeradores" que ele protege), o utensílio que só cita o aparelho como uso, "podendo ser usado em lava louças e microondas" (canecas, potes, pratos e xícaras de Carazinho/RS, 27/10/2026), a bancada ou mesa com pia (23/10/2026: "bancada com pia não cotamos", Goioerê/PR; a mesa de trabalho "com cuba", sem pia, fica), o item comprado em horas
   (serviço: as "BALANÇAS mecânicas", 100 horas de manutenção, Lunardelli/PR) e o contrato de "serviços
   contínuos de manutenção" pelo objeto, o termostato de ar-condicionado, peça (Embrapa,
   Brasília/DF, edital 10, 21/10/2026: entrava pelo "Split" do fim do nome; só na frente do produto),
   o "UMIDIFICADOR" sem mais nada no edital de oxigênio medicinal, que é o frasco do fluxômetro
   (Campina da Lagoa/PR, edital 108, 21/10/2026), o umidificador aquecido de hospital, de terapia
   respiratória (Rosário do Sul/RS, edital 54, 23/11/2026: "tira"), desumidificador de ar (15/10/2026; o
   ar-condicionado com "função desumidificar" fica, e o umidificador também), chapa de grelhar
   carnes e char broiler (15/10/2026: "nem chapa para grelhar carnes"; a sanduicheira com "chapa grill",
   o grill elétrico portátil — confirmado: "grill eletrico fica" — e o fogão com chapa bifeteira
   ficam), banco de gelo de processo, que o catálogo chama de "Resfriador De Líquido" (laticínio
   do IFC em Blumenau/SC, 15/10/2026), churrasqueira, caldeirão (confirmado em
   14/10/2026), lavadora de louças, industrial ou doméstica (14/10/2026; também a "lava-pratos" e a "de bandejas e pratos", e em qualquer categoria quando o edital a descreve, 15/10/2026), moedor/moinho de
   café, enceradeira e lustradeira de piso, exaustor e depurador (também quando o
   catálogo chama o exaustor de "Ventilador Axial" e só o descritivo do edital diz o que ele
   é, 29/09/2026, e quando o edital abre com "ventilador/ exaustor", 07/10/2026), os
   acessórios e móveis do fogão e do forno ("chapa bifeteira" para pôr sobre o fogão,
   "balcão multiuso para forno e micro-ondas", 07/10/2026), aquecimento de água
   (aquecedor de água, boiler, aquecedor solar, aquecedor de passagem), **masseira**
   (05/10/2026: a amassadeira industrial lenta ou semi-rápida entra; a que se diz só
   "rápida" fica fora), gerador de qualquer tipo, e **balcão** — térmico, refrigerado e
   de conservação (24/09/2026). Nessa mesma conversa o usuário mandou **manter o buffet
   térmico**, que é o mesmo móvel com outro nome, então ali o corte é pelo nome e não pelo
   produto: o `VETO_ITEM` leva as expressões ("balcao termico", "balcao refrigerado"…) e
   não a palavra solta, senão derrubaria a geladeira cujo rótulo diz "instalar ao lado do
   balcão". Quando o grupo sai inteiro, a
   **categoria** sai da tabela `CAT` e o `veta-pelo-descritivo.mjs` tira do `dados.json` já
   publicado o item que ficou órfão ("categoria que saiu"); quando só um produto sai, o nome
   entra na `VETO_ITEM`. As duas coisas juntas quando o nome ainda pode entrar pela palavra
   de outra categoria — um gerador "com ventilador de arrefecimento" cairia em climatização.
   O aquecedor de **ambiente** continua, em "Outros" — menos o **halógeno**, que saiu em
   30/09/2026 (só na categoria dele: a "lâmpada halógena" do forno não derruba o forno).
   Nem o aquecedor de animais, a campânula de aviário e pocilga (IFC Rio do Sul, Blumenau/SC,
   15/10/2026), nem, desde 07/12/2026, o aquecedor de **folhas de papel** (Nova Pádua/RS, edital 25;
   usuário: "aquecedor de folhas nao cotamos") e o de água que o órgão chama só de "aquecedor a gás",
   reconhecido pela vazão em L/min (Piên/PR, edital 91, item 3).
   E a lava-louças sai em qualquer categoria quando o texto do edital abre com
   ela: o CEFET-MG (edital 335, item 39) cadastrou no PNCP com o catálogo de balança a
   "LAVA-LOUÇAS INDUSTRIAL TIPO CAPÔ" de R$ 50.902,50.
   A **lavadora de alta pressão** (lava-jato) saiu em 28/09/2026 e voltou em 08/10/2026, na
   categoria "Para lavar"; ali o "veículo" da descrição ("limpeza de pisos, paredes,
   veículos") não veta. A **lavadora/secadora de piso** (a bateria, tipo Kärcher BR) fica fora mesmo quando o PNCP a chama de "lavadora alta pressão": o descritivo do item derruba (Paranavaí/PR, 14/10/2026). Ela entra também em SP, MG, GO, MS e DF, de qualquer porte (08/10/2026).
   O **cortador de legumes** entrou em 08/10/2026, em "Eletrodomésticos" (Preparo). O
   **picador de batata (cabrita)** e o **buffet elétrico** (o mesmo móvel do buffet térmico)
   entraram em 14/10/2026; a "carne de cabrita/cabrito" da merenda sai pela VETO_ITEM, e a
   "esteira para" só veta na frente ("com esteira para apoiar o prato" é do buffet). O
   **pass-through**, aquecido ou refrigerado, saiu em 14/10/2026 (também quando só o
   descritivo do edital diz o que é: Bento Gonçalves/RS, catálogo "Forno Industrial").
   Na conferência da lista de produtos do usuário (14/10/2026) voltou a **coifa** (categoria
   "Para exaustão", só RS, SC e PR; tinha saído em 23/09 junto com exaustor e depurador,
   que seguem fora; desde 30/12/2026 sai também o **conjunto de exaustão**, coifa + duto + exaustor
   instalados, quando é ele que abre o nome, e a **estufa de salgados** — usuário, "não cotamos nenhum
   desses dois itens", Teutônia/RS 58, itens 23 e 32 —; a coifa avulsa fica), o **buffet** passou a entrar com qualquer nome ("self service",
   "aquecido", "carro térmico (buffet)") e a lavadora de roupas também como
   "lavadoura". O que o nome novo puxaria e não é da casa sai pela VETO_ITEM: o móvel de
   sala ("aparador buffet", buffet de madeira/MDF/MDP), a comida servida em buffet
   ("almoço buffet livre", coffee break, refeição, brunch, serviço de buffet), a mesa
   (toalha, concha, display), a coifa de carro (homocinética, direção, suspensão), a de
   serra circular e a cozinha infantil de brinquedo. E o item de buffet que é serviço
   sai sozinho, sem marcar o edital inteiro como de serviço.
   As **balanças** saíram em 23/09/2026 e voltaram em 14/10/2026 ("Balanças também
   cotamos"). **Desde 30/10/2026 estão SUSPENSAS** (usuário: "pode retirar as balanças por
   enquanto, pois como estamos sem fornecedor, não vamos cotar temporariamente"): a categoria
   BL está em `CATEGORIAS_SUSPENSAS` no `varredura.mjs` — continua sendo reconhecida, o item
   não entra na lista e o valor dele CONTA para o piso do edital, para que só a balança saia
   e não o edital com os outros itens (no mesmo dia, quando a dispensa 120 de Curitiba/PR
   saiu inteira com a lavadora e o liquidificador: "itens que cotamos também foram
   retirados"). **Desde 02/12/2026 o valor suspenso não conta mais**: o piso é só dos itens que se cotam
   (Muliterno/RS, edital 012, entrou com um aquecedor de R$ 500 por causa da balança antropométrica de R$ 4.550;
   usuário: "o teto de 4mil ainda segue", e escolheu "Só itens que cotamos" sabendo que um caso como o de Curitiba
   sairia); e o `veta-pelo-descritivo.mjs` confere o piso em todo edital, e não só no que perdeu item.
   Para voltar, tirar BL da lista. Até 02/12 só contava para o piso a balança da casa: a de laboratório, a de animal e a de
   edital VETERINÁRIO não contam (18/11/2026: Iturama/MG, edital 035, de produtos veterinários para cães e
   gatos, ficava na lista com R$ 1.757 de aquecedor por causa da balança de coluna de 200 kg e da
   de filhotes; usuário: "o veto não é 4mil?" e "balança para filhotes não cotamos"). Desde 21/10/2026 a balança de PESAR PESSOAS também entra, em todos os editais
   (o usuário, sobre a infantil, a adulta com régua antropométrica e a de obesos de Fênix/PR:
   "algumas balanças ficaram de fora deste edital"; e, perguntado, "em todos os editais"):
   saíram dos vetos a antropométrica, a pediátrica e de bebê, a de obesos, a de
   bioimpedância, a de banheiro e de vidro e a de pesar paciente. Continuam fora a de
   laboratório (analítica, de precisão), a veterinária, a de gado e a rodoviária, e o
   "balançar" da poltrona reclinável (Patrocínio do Muriaé/MG). Até 21/10 os vetos eram os
   que o usuário tinha decidido em 14/10: a balança de
   pesar gente (antropométrica, de bebê, de banheiro, "mamãe-bebê"), a de laboratório
   (analítica, de precisão "para atividades laboratoriais") e a de gado — e, desde 15/10/2026,
   também nas demais UFs ("mesa inox e balanças pode adicionar nos demais estados"), a de
   bebê escrita errado ("Antompométrica infantil ... concha", Bicas/MG),
   a veterinária (canil de Castro/PR) e a portátil de vidro de 200 kg de consórcio de saúde
   (Palmeira das Missões/RS), que é a de pesar paciente. Na mesma conversa
   entrou o extrator pelo nome do catálogo ("Aparelho Extração Suco") e saiu a lavadora de
   louças, que o catálogo chama de "Máquina Lavar Louças" e entrava pela máquina de roupa.
   A **mobilidade** entrou em 28/10/2026 ("também estamos cotando agora: Muletas. Andador.
   Cadeira de rodas. Cadeira de Banho"), categoria MO ("Mobilidade"), em todas as UFs: os
   quatro produtos com e sem a preposição do catálogo do PNCP ("Cadeira Rodas", "Cadeira
   Banho"), e só quando o item COMEÇA pelo produto (`MO_NA_FRENTE`, no veto-item.mjs) —
   "Almofada para cadeira de rodas", "Mesa acessível para cadeira de rodas", "Plataforma
   elevatória para cadeira de rodas" e "Pneu para cadeira de rodas" ficam fora. A muleta não
   tem o piso de R$ 150 (o par sai por menos), nem o andador (R$ 120 a R$ 145 no catálogo), e
   a "fisioterapia", que tira o aparelho de clínica, não vale contra o andador e a muleta.
   No mesmo dia voltou a **câmara fria** ("câmara fria pode adicionar nos itens que cotamos
   também"; tinha saído em 27/10) e entrou a **despolpadeira** de frutas, na categoria dos
   eletroportáteis ("despoupadeira também"). A câmara fria **saiu de novo em 04/11/2026**
   (usuário, sobre "Câmara Fria - Geladeira Mini Câmara 4 Portas Plus Resfriados MC4P G2
   220v", Sapucaia do Sul/RS, PE 63, item 21: "câmara fria não cotamos"): fria, frigorífica,
   de resfriamento, de congelamento e de refrigeração no VETO_ITEM, em qualquer lugar, e
   também a **mini câmara** (a geladeira comercial de 4 portas que o mercado chama assim,
   Santa Mônica/PR, edital 45, item 44). Na lista de 04/11 saíram 6 itens, e Pelotas/RS
   (edital 514), que só tinha a câmara.
   A **mesa inox** entrou em 15/10/2026 ("Mesa Inox agora é um item que cotamos também"),
   categoria MI ("Mesas inox"), em todas as UFs, e só a de inox ("apenas cotamos mesas em
   INOX, demais mesas não queremos"): a descrição que COMEÇA por "mesa" e fala
   em inox logo adiante — "MESA DE TRABALHO AÇO INOX", "Mesa Manipulação / Preparação
   Alimentos material tampo: aço inoxidável", "LOTE 1 - Mesa inox 160 x 70 x 90 cm" — com
   cuba, de apoio, de manipulação. O garfo, a faca e a colher "de mesa", a autoclave e a
   balança "de mesa" e o fogão "com mesa inox" não são mesa. Saem a de hospital e de clínica
   (de Mayo, ginecológica, auxiliar hospitalar, instrumental, de exame, a auxiliar de 40 × 40 ×
   80, de necropsia, veterinária, odontológica, de autoclave) e, pelo texto do edital, a de
   tampo de MDF, madeira, granito ou fórmica, a de estrutura em aço carbono pintado (Assis
   Chateaubriand/PR) e a que o edital descreve como outro móvel (a "mesa inox" do catálogo
   que é uma banqueta no edital, Itaberaí/GO) — no nome do PNCP não, porque o catálogo pode
   estar errado (a UNILA, Foz do Iguaçu/PR: "tampo: mdf" no PNCP, "inteiro em aço inox" no
   edital). Na lista de 15/10 ficaram 20 mesas em 11 editais (RS, SC, PR, MG e GO), entre elas 210 mesas de apoio
   para buffet em Porto Alegre/RS (edital 333). Desde 20/10/2026 a **bancada** de inox também
   é mesa ("Bancada em inox, estrutura inteiramente em inox", Lucélia/SP; "Mesa Bancada Em
   Aço Inox", TRF3), com os mesmos vetos (a bancada de laboratório sai).
   **Desde 04/11/2026 a mesa inox está SUSPENSA**, como as balanças (usuário, ao ver a mesa
   auxiliar de Gravataí/RS, edital 251: "a gente não está cotando mesa inox lembra"; e,
   perguntado se era só a hospitalar, "nenhuma mesa inox"): MI está em `CATEGORIAS_SUSPENSAS`,
   o item não entra e o valor conta para o piso. Na lista de 03/11 saíram 13 mesas, e três
   editais que só tinham mesa (Gravataí/RS 251, Imbaú/PR 94, Erechim/RS 192). Para voltar,
   tirar MI da lista — e, nesse dia, o veto da auxiliar hospitalar precisa pegar também a
   medida em metros ("0,40m x 0,40m x 0,80m", a de Gravataí, que passou).
   (Até 08/12/2026 a estante com descritivo saía no veto final, pela regra "o edital descreve outro móvel,
   não uma mesa", que é de antes dela: Presidente Lucena/RS 136, itens 8 a 10, e Palmital/PR 44, item 8.)
   **Desde 16/11/2026 a mesa inox voltou, junto com a ESTANTE inox** (usuário: "pode adicionar Mesa
   Inox e Estante Inox nos itens que cotamos"): MI saiu de `CATEGORIAS_SUSPENSAS`, a categoria virou
   "Mesas e estantes inox" e a estante entra pela mesma regra da mesa — a descrição que começa por
   "estante" e fala em inox logo adiante ("Estante, Material: Aço Inoxidável Tipo Aisi 304",
   Florianópolis/SC; "ESTANTE EM INOX (ESTOQUE SECO)", Tuparendi/RS); a estante de aço pintada sai pelo
   texto do edital, como a mesa. E a auxiliar hospitalar sai também em 40 × 60 × 80 e com a medida em
   metros (Oliveira/MG, Cruz Machado/PR, São Marcos/RS, Gravataí/RS).
   Na mesma data entraram a máquina **lava e seca** ("MAQUINA LAVA E SECA 11KG", Humaitá/RS;
   "LAVADORA LAVA E SECA AUTOMATICA ... 17KG", Assis Chateaubriand/PR) e o "Processador/
   **preparador de alimentos** modelo industrial" (Wenceslau Braz/PR), e o "elíptico" (o
   aparelho de academia) passou a vetar só no nome do produto: no meio da descrição ele
   derrubava a batedeira planetária de Rancho Alegre/PR. Também em 20/10/2026 saem o
   ventilador centrífugo de processo (Três Passos/RS; o termo "só na frente" passou a
   vetar também quando É o nome do produto, mais comprido que o da categoria), a
   balança de laboratório pelo lote ou pela precisão (Ribeirão Preto/SP), e, fora de RS e
   SC, o aparelho com "INSTALADO" no próprio nome (Três Pontas/MG) e o que "deverá
   contemplar, obrigatoriamente, a instalação completa" (UFTM, Uberaba/MG); "não
   incluindo montagem, instalação" não conta (Caraguatatuba/SP), nem "Não estão incluídos
   serviços de instalação ... ou mão de obra de instalação" e "A ausência de contratação dos
   serviços de instalação" (Ubiratã/PR). Em 21/10/2026 saem a diária de hotel que cita o
   ventilador do quarto ("APARTAMENTO AREJADO VENTILADOR CAMA E TV WI FI CAFE DA MANHA",
   Morrinhos/GO), a marmita "apta para freezer e micro-ondas" (Diorama/GO), a chapa
   bifeteira que o catálogo chama de fogão (Cornélio Procópio/PR) e o purificador de osmose
   reversa de laboratório (FMRP-USP, Ribeirão Preto/SP). Em 03/11/2026 saem o
   descristalizador de mel "tipo banho-maria" (Guaraciaba/SC), a mesa desoperculadora de
   mel (Mondaí/SC; usuário: "não cotamos essa mesa") e o banho-maria de
   laboratório pelo campo do catálogo, "componentes: com tampa cônica" (UFCSPA, Porto
   Alegre/RS; Unifal, Alfenas/MG). Em 04/11/2026 sai o "Kit limpeza - manutenção para
   piscina com peneira e aspirador" que o catálogo chama de "Aspirador De Pó E Água" (Unifal,
   Alfenas/MG, PE 137, item 70): "kit limpeza", sem o "de", entra ao lado de "kit de limpeza".
   Em 05/11/2026 saem o capacitor do ar-condicionado (São José do Rio Preto/SP), a cadeira que
   entrava pelo "forno de alta temperatura" da pintura (Tamboara/PR) e o purificador de osmose
   reversa em edital de equipamentos de laboratório (Salinas/MG), e o tanque de resfriar leite
   (Palmital/PR; usuário: "refrigerador de leite não cotamos"), e o fancolete de água gelada
   (Salinas/MG; usuário: "fancolete hidrônico nem cotamos"), este só pelo texto do edital: o
   catálogo do PNCP escreve "modelo: fancolete hidrônico" em split comum (Boracéia/SP, Pederneiras/SP).
   Em 06/11/2026 saem o controle do ventilador vendido sozinho (Araraquara/SP) e, fora do RS e de SC,
   o aparelho do termo que define o objeto como "Aquisição com instalação de condicionadores de ar",
   com o PNCP dizendo só "Aquisição de aparelho ar condicionado" (Lins/SP).
   Em 09/11/2026 saem o switch de rede (Curitiba/PR), o ventilador centrífugo industrial "Limit Load" (São
   Paulo/SP), o jogo de chá de porcelana e a suqueira de vidro (Ivorá/RS), as cubas de buffet GN, o apoio de
   pratos e o fatiador manual tipo mandoline (IFSC, Florianópolis/SC), o purificador de eletrodeionização ou
   destilação (Sarandi/PR) e, fora do RS e de SC, o ar "com instalação, incluso material" e o de "A entrega e
   instalação devem ser realizadas" (Prudentópolis/PR).
   Em 11/11/2026 sai a lavadora extratora industrial, de qualquer capacidade, também a conjugada com
   secadora (usuário: "lavadora extratora industrial é produto que não cotamos"): Tunápolis/SC fica com
   os lava-jatos e Cornélio Procópio/PR (edital 196) sai.
   Em 13/11/2026 sai o aspirador de pó, o de pó e água, o vertical e o industrial (usuário: "retire
   aspirador de pó dos itens que cotamos"): os nomes saíram da categoria "Para cozinhar" (PR) e da busca,
   e "aspirador" é veto no nome do item. Na lista de 12/11 saíram 31 aspiradores de 27 editais, e Mafra/SC
   (edital 054) saiu inteira, abaixo do piso só com a hidrolavadora. No mesmo dia sai o queimador de fogão
   vendido sozinho, peça de reposição ("Queimador Cachimbo Duplo Tron 1000 Fogao Industrial Fundido", Dom
   Pedrito/RS, edital 156, que saiu inteiro; usuário: "nao cotamos isso"), só quando vem antes do produto:
   o fogão "4 queimadores" fica.
   Em 19/11/2026 sai o pote de plástico hermético ("para uso seguro em freezer e forno micro-ondas", que
   entrava em "Para gelar"; Novo Itacolomi/PR, edital 27, que saiu inteiro; usuário: "não cotamos potes"),
   como palavra inteira e só na frente do produto: "potência", "potente" e a geladeira com porta-potes ficam.
   E quando a tabela do edital numera a linha diferente do PNCP, o resumo e o card mostram
   os dois: "8 (no edital: 9)" — Paranaguá/PR numera o bebedouro de 9 no termo de
   referência e de 8 na relação de itens, que é a da disputa.
   A unidade "Cartucho" que o órgão
   cadastra no PNCP para eletrodoméstico (160 dos 161 itens de Tuparendi) vira "Unidade".
4. **Piso de preço unitário** de R$ 150 — equipamento de verdade custa. Chaleira elétrica,
   jarra elétrica (16/11/2026: "CHALEIRA OU JARRA ELETRICA" de R$ 57,53, Cachoeira do Sul/RS; usuário:
   "jarra eletrica ficou de fora"), cafeteira, sanduicheira, grill, máquina de waffle, muleta e andador não têm piso. O volume também salva o
   item: acima de R$ 140 com mais de 10 unidades, ou acima de R$ 100 com mais de 25 unidades
   (08/10/2026), ele fica. **Fora de RS e SC**, o item de R$ 150 a R$ 300 só entra com pelo
   menos 10 unidades (`FAIXA_SO_COM_VOLUME`; usuário, 30/10/2026: "a quantidade mínima de 10,
   se aplica para produtos entre 150 e 300 reais"); desde 03/11/2026, também os itens sem
   piso abaixo de R$ 150 (muleta, andador, cafeteira, sanduicheira, chaleira) — o sigiloso
   (valor zero) fica — vale
   também para os itens sem piso, quando caem nessa faixa. A chaleira de alumínio, de fogão, é panela e sai pelo veto, não
   pelo piso — a "industrial" também, quando é de alumínio e não é elétrica. Itens com valor
   **zero** são mantidos: é orçamento sigiloso, e a página mostra "sigiloso", nunca "R$ 0".
   O item que o PNCP marca como anulado, cancelado, revogado, **deserto** ou fracassado sai
   (deserto e fracassado desde 14/10/2026: o aquecedor de Sapiranga/RS estava "Deserto" com
   os outros itens do edital em andamento). O gás de cozinha que cita o fogão como uso ("Gás
   liquefeito de Petróleo (GLP) P13 ... Indicação: Fogão", Novo Itacolomi/PR) sai pela
   VETO_ITEM, só na frente do produto: o fogão "para botijões P13" fica. A **tenda** também
   (11/12/2026, usuário: "nao cotamos tenda"): a "Tenda Inflável ... acessórios:
   motoventilador" da UTFPR (Curitiba/PR, edital 107) entrava como climatização. Só na frente
   e só a palavra inteira: o "climatizador evaporativo para tendas" fica, e o "que atenda"
   não conta. Na revisão de 11/12/2026 também: a **diatermia** de fisioterapia (Igarapava/SP), a
   **cozinha completa/modulada/planejada** em MDF (Novo Machado/RS), e, só na frente do nome, a **bomba
   de vácuo/drenagem/dreno** de ar-condicionado (SSP/SP 130) e o armário **aéreo** (Três Passos/RS). E o **marmiteiro** (28/12/2026, usuário: "marmiteiro nao cotamos"), que o PNCP cadastra como
   "Aquecedor De Marmita" (Ribeirão Preto/SP, pregão 236/2026, item 8): no nome e no texto do edital.
   Em 29/12/2026 (usuário: "pode" tirar) saíram também o **difusor de ar** de teto, que o PNCP cadastra
   como "Ar Condicionado - Difusor" (Unicamp, edital 549/2027); a **peça com código** no lugar do modelo
   ("AR CONDICIONADO 332/A9113", Caraá/RS, edital 50/2026); o banho-maria para **leite humano** (EsPCEx,
   Campinas/SP, edital 105/2026, item 39); e, só na frente do nome, o **conjunto de ventilação** de painel
   elétrico (SAAE São Carlos/SP, edital 1/2027, item 27).
   E, também só na frente do nome, a **caixa de PVC para instalação** de ar-condicionado e a caixa de
   passagem (29/12/2026, usuário: "nao cotamos"; Guariba/SP, edital 143, itens 58 e 268). E o
   **bebedouro de animal de laboratório**, a garrafa da gaiola de camundongos (29/12/2026, com o "sim" do
   usuário; UFSM, Santa Maria/RS, edital 495, itens 33 e 34).
5. **Duplicatas** — o mesmo edital sai duas vezes (publicação direta e via portal
   intermediário). Agrupa por município + UF + dia de encerramento + quantidade + valor,
   depois do filtro por portal: das cópias, fica a que passou por ele (30/09/2026).
6. **Piso do edital** — descarta edital cujo valor total estimado fique entre R$ 1 e
   R$ 4.000: compra de troco não vale a viagem. Valor **zero** fica, porque é orçamento
   sigiloso e pode ser grande.
7. **Item sem descritivo fica com o nome do PNCP** — desde 13/10/2026 (decisão do
   usuário: "Sempre"), o item do radar que o edital não especifica em lugar nenhum fica com o
   rótulo do catálogo do PNCP como descritivo, e o card avisa que a descrição é do catálogo
   (o micro-ondas de Bombinhas/SC, o ar-condicionado de Santa Rita do Araguaia/GO). De
   23/09 a 13/10 ele saía. Antes de cair no rótulo vale procurar a especificação no PDF
   inteiro: termo de referência escaneado, retificação em imagem, teto do texto e quebra de
   página já esconderam especificação que existia.
8. **Exigências que impedem** (`exigencias.mjs`) — sai o edital que OBRIGA amostra,
   comprovação de sustentabilidade, carta de solidariedade ou garantia de execução do
   contrato (a caução do art. 96). Só o que é obrigatório: "poderá solicitar", "caso o termo
   de referência exija" e "caso a qualidade não possa ser aferida" ficam (02/09/2026). Desde
   05/10/2026 a regra lê a CLÁUSULA inteira em que a palavra aparece, e não só uma distância
   fixa em volta dela: dos 14 editais do RS barrados naquele dia, 13 eram engano — o quadro
   "garantia de execução ... (x) não", a garantia do produto ("o período de garantia
   contratual será contado..."), a cláusula padrão da AGU sobre a amostra condicional e o
   destino das amostras ("as amostras entregues deverão ser recolhidas"), entre eles o
   pregão de eletrodomésticos de R$ 6,2 milhões de Porto Alegre/RS. Desde 06/10/2026 a
   amostra se lê também pela SEÇÃO: quando "8 – DAS AMOSTRAS" abre com "poderá ser
   solicitada", o "prazo para entrega da amostra é de 3 dias úteis, sob pena de
   desclassificação" que vem depois é o procedimento da amostra que PODE ser pedida
   (Manhumirim/MG); e o título seguido de "não haverá a exigência de amostra" dispensa
   (Caxias do Sul/RS). A condição tem de ser a da própria amostra, na primeira frase da
   seção que fala dela, e nada na seção pode dizer "será exigida" ou "é obrigatória".
   Na revisão dos 34 editais barrados em 06/10/2026, 24 eram engano: "não exigência",
   "não há necessidade", "não ser viável a exigência", "eventual exigência", "quando
   houver", "caso se trate", a amostra de laboratório e a da pesquisa de preços, a
   garantia do produto ("prazos de garantia", "garantia técnica"), a multa por "reforço de
   garantia", o modelo de edital com "x% (xxxx por cento)" em branco e o texto do PDF com
   as palavras grudadas ou partidas ("naoseraonecessarias", "na o havera"). Os 10 que
   ficaram barrados exigem de verdade. `testa-exigencias-casos.mjs` guarda os casos.
   Em 09/10/2026, 3 dos 13 barrados eram engano: a seção "exigências de amostra" que só
   pede catálogo, ficha técnica ou documento equivalente (Camboriú/SC), a remissão "serão
   exigidas amostras nos termos do item 4.15 do anexo I" a uma seção que só pede catálogo
   (Sant'Ana do Livramento/RS) e a "amostra, e/ou laudo(s) técnico(s) e/ou informações
   técnicas", que o documento substitui (Goiânia/GO). Esses três passam a ficar.
   Desde 13/10/2026 a exigência que a FRASE restringe a itens que a Digiplus não cota não
   barra (pedido do usuário: "pode ignorar as exigências de produtos que não cotamos"): o
   selo Procel/Energy Star "das Smart TVs e Monitores (Itens 10, 11 e 14)" do CNMP
   (Brasília/DF, edital 44), que só cota o climatizador do item 15. Vale pelo NÚMERO do item
   na frase e só quando a frase não nomeia um produto cotado (o edital por lote numera
   diferente do PNCP); sem número, a exigência vale para o edital inteiro. Esses ficam na
   lista e aparecem em `docs/barrados.json`, em "ignorados", com o trecho.
   Em 29/10/2026, 7 dos 10 barrados novos eram engano e passam a ficar: "esta secretaria não
   exige garantia contratual" (Cajamar/SP), "fica a empresa contratada dispensada da
   apresentação de garantia" (Cascavel/PR), o título "garantia contratual" cuja cláusula é
   a garantia dos equipamentos (Urânia/SP), a garantia que o fabricante conceder e a
   garantia complementar de 9 meses (Joinville/SC, Palotina/PR), a "eventual necessidade"
   de amostra e a amostra já apresentada (Palotina/PR, Vera Cruz/RS) e as "amostras físicas
   ou por catálogo" das cadeiras de rodas da Secretaria da Saúde de São Paulo.

## Ressalvas

- Sobram cerca de **4% de falsos positivos** mesmo depois dos filtros. Confira o edital
  antes de cotar.
- Os valores são **estimativas do órgão**, não referência de mercado.
- Vários editais vêm com valor zerado por **orçamento sigiloso** — não é erro.
- A lista **não é exaustiva**. A busca do PNCP indexa o texto completo do edital, então é
  ampla, mas não perfeita.
