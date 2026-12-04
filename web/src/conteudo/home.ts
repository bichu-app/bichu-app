export const HOME = {
  titulo: 'Bichu',
  descricao: 'Bichu é a rede dos pets: em Pets fica tudo do seu pet, na Rede os eventos do bairro e quem os vizinhos indicam, no Mural as publicações dos tutores, na Loja os produtos dos parceiros e no AuAu as mensagens.',

  hero: {
    titulo: 'A rede dos pets.',
    manuscrito: 'Pets conectam pessoas.',
    lead: 'O Bichu junta no mesmo lugar quem ama pet e mora perto. Em Pets fica tudo do seu pet, começando pelo dia em que ele some. Na Rede estão os eventos do bairro, os profissionais que os vizinhos indicam e os outros tutores. No Mural, o que a comunidade publica.',
    alt: 'Ilustração de três pessoas abraçadas a um cachorro e a um gato, com árvores e prédios ao fundo.',
  },

  /*
   * PILARES É O RESUMO, e só o resumo (cliente, 28/11/2026: "adicione as
   * outras funcionalidades principais da plataforma também nesse bloco").
   * Eram dois cartões, eventos e indicados; agora são as seis funcionalidades
   * que existem no aplicativo. Cada cartão tem UMA frase e um link para onde o
   * assunto é aprofundado: a demonstração mais abaixo nesta página (`#alerta`,
   * `#conexao`), a faixa da Loja (`#loja`) ou a página `comunidade`.
   *
   * A MESMA FRASE NÃO SE REPETE EM TRÊS BLOCOS. Esta página fala de cada coisa
   * três vezes, de propósito e com papéis diferentes: aqui o resumo, em
   * `vantagens` a demonstração animada, em `mapa` onde cada coisa fica no app.
   *
   * O DESENHO DE CADA CARTÃO (cliente, 03/12/2026: "esse logotipo do mural que
   * você subiu no site é horrível, por que não está reaproveitando os ícones
   * oficiais que estão no app?"). `secao` é a seção do aplicativo em que a
   * funcionalidade mora, e o selo "No app" de cada cartão leva o desenho
   * OFICIAL dela, de `design/icones-da-barra/`. `icone` é o desenho grande:
   * quando o cartão É a seção (Mural, Loja, Pets), é o oficial também; nos
   * três que são pedaços da Rede, é um ícone de traço de `src/assets/icones/`,
   * na mesma gramática dos cinco.
   */
  pilares: {
    titulo: 'Uma comunidade para quem ama pets.',
    lead: 'Seis coisas que os tutores do bairro fazem juntos no Bichu. Cada uma tem o lugar dela no aplicativo, com o mesmo desenho que você vê aqui.',
    noApp: 'No app:',
    itens: [
      {
        chave: 'eventos',
        icone: 'calendario',
        secao: 'rede',
        secaoNome: 'Rede',
        titulo: 'Eventos no bairro',
        texto: 'Encontros em praças e parques, criados pela equipe do Bichu e pela própria comunidade, com galeria de fotos.',
        link: { href: '#rede', texto: 'Como funcionam os eventos' },
      },
      {
        chave: 'profissionais',
        icone: 'estrela',
        secao: 'rede',
        secaoNome: 'Rede',
        titulo: 'Profissionais indicados e avaliados',
        texto: 'Veterinários, clínicas, banhistas e adestradores indicados pelos vizinhos, com nota de 1 a 5.',
        link: { href: '/comunidade#profissionais', texto: 'Como funciona a indicação' },
      },
      {
        chave: 'perdido',
        icone: 'pets',
        secao: 'pets',
        secaoNome: 'Pets',
        titulo: 'Pet perdido: alerta a 5 km e plaquinha na coleira',
        texto: 'Marcou como perdido, os tutores por perto recebem o alerta. Quem encontra encosta o celular na plaquinha (NFC) ou lê o QR com a câmera, sem app.',
        link: { href: '#alerta', texto: 'Ver o alerta e a plaquinha' },
      },
      {
        chave: 'mural',
        icone: 'mural',
        secao: 'mural',
        secaoNome: 'Mural',
        titulo: 'O Mural da comunidade',
        texto: 'Uma foto e um texto curto do que o seu pet aprontou hoje, para a comunidade acompanhar.',
        link: { href: '/comunidade#mural', texto: 'Conhecer o Mural' },
      },
      {
        chave: 'conexao',
        icone: 'pessoa-mais',
        secao: 'rede',
        secaoNome: 'Rede',
        titulo: 'Conexão entre tutores',
        texto: 'Busque outro tutor pelo nome, peça conexão e espere o aceite.',
        link: { href: '#conexao', texto: 'Ver como se conectar' },
      },
      {
        chave: 'loja',
        icone: 'loja',
        secao: 'loja',
        secaoNome: 'Loja',
        titulo: 'Loja com cupom',
        texto: 'Produtos de sites parceiros, escolhidos pela equipe, com cupom de desconto.',
        link: { href: '#loja', texto: 'Conhecer a Loja' },
      },
    ],
  },

  /*
   * A REDE, refeita em 28/11/2026 (cliente: "a parte da rede está ridícula,
   * feia, amador, sem conteúdo, todo quebrado no layout"). Eram dois passos,
   * um cartão e a grade do Instagram numa coluna só. Agora são duas colunas:
   * de um lado as TRÊS abas da Rede com o que cada uma tem, do outro a maquete
   * da tela do aplicativo, alternando entre as três.
   *
   * NOME E ORDEM DAS ABAS saem de `AbaDaSecaoRede` em
   * `app/lib/telas/rede/secao_da_rede.dart`: Eventos, Comunidade, Usuários.
   *
   * O QUE ESTE TEXTO NÃO DIZ, de propósito: presença em evento ("vou") não
   * existe, conversa entre tutores não existe, e o profissional não tem
   * "perfil oficial" nem aceita convite. A aba Usuários é busca e pedido de
   * conexão, e é só isso que a frase dela afirma.
   */
  rede: {
    sobretitulo: 'Rede',
    titulo: 'Na Rede ficam os eventos, e os pets do bairro se encontram na praça.',
    lead: 'A Rede é o que a comunidade recomenda e o lugar onde os tutores se encontram. São três abas no aplicativo. Escolha uma para ver a tela ao lado.',
    mostrar: 'Mostrar na tela ao lado a aba',
    abas: [
      {
        chave: 'eventos',
        nome: 'Eventos',
        texto: 'Passeios e encontros em praças e parques. O lugar aparece pelo nome da praça e do bairro, sem mapa, e as fotos ficam na galeria do evento, sem o nome de quem enviou.',
      },
      {
        chave: 'comunidade',
        nome: 'Comunidade',
        texto: 'Veterinários, clínicas, hospitais e outros profissionais indicados por quem mora perto. O cartão mostra a média das notas e quantas avaliações a sustentam.',
      },
      {
        chave: 'usuarios',
        nome: 'Usuários',
        texto: 'A busca por outros tutores, pelo nome ou pelo apelido. Você pede conexão e a outra pessoa decide se aceita.',
      },
    ],
    botao: { href: '/comunidade', texto: 'Conhecer a comunidade' },
  },

  /*
   * "O QUE VOCÊ FAZ NO BICHU" É A DEMONSTRAÇÃO (cliente, 28/11/2026: "não tem
   * nenhuma foto simulando uma publicação do usuário com seu pet feliz na
   * timeline, não tem nenhuma animação do usuário buscando e adicionando o
   * outro"). Eram cinco cartões de texto; agora cada um dos quatro primeiros
   * tem uma maquete animada ao lado do texto, e o RG Animal fecha a seção.
   *
   * OS CINCO TEXTOS SÃO OS MESMOS de antes, palavra por palavra: eles já
   * tinham sido conferidos contra o código, e a demonstração não é motivo
   * para reescrever promessa. `chave` vira o `id` do cartão, e é para ele que
   * os links de `pilares` apontam.
   */
  vantagens: {
    titulo: 'O que você faz no Bichu',
    lead: 'Quatro telas do aplicativo, em movimento. É assim que fica na sua mão.',
    itens: [
      {
        chave: 'mural',
        titulo: 'Publique os momentos do seu pet no Mural',
        texto: 'No Mural fica tudo que é conteúdo e atualização: as publicações dos tutores, uma foto e um texto curto. Você escolhe o que publicar, e descreve a foto para quem usa leitor de tela.',
      },
      {
        chave: 'conexao',
        titulo: 'Conecte-se com os tutores do bairro',
        texto: 'Você pede conexão, a outra pessoa aceita. Sem conexão, o perfil dela mostra o nome, quantos pets tem e quantas conexões. Depois do aceite, você vê as fotos dela.',
      },
      {
        chave: 'alerta',
        titulo: 'Em Pets, perdido e achado a 5 km',
        texto: 'Em Pets fica tudo do seu pet, e o pet perdido é o que mais pesa. Marcou como perdido, os tutores do Bichu num raio de 5 km recebem o alerta com a foto. Quem acha a plaquinha avisa você pelo Bichu, sem precisar de conta nem de app.',
      },
      {
        chave: 'plaquinha',
        titulo: 'A plaquinha fala pelo seu pet',
        texto: 'Cada pet ganha uma página e um código para a plaquinha da coleira. Quem encontrar encosta o celular na plaquinha (NFC) ou lê o QR com a câmera, sem precisar de app.',
      },
    ],
    rg: {
      icone: 'rg',
      titulo: 'RG Animal guardado',
      texto: 'Já tem o RG Animal do SinPatinhas? Guarde o número no cadastro do pet. O Bichu só guarda o número: não consulta, não valida e não altera nada no registro oficial.',
    },
  },

  /*
   * O QUE AS MAQUETES MOSTRAM. Toda maquete é decoração com alternativa em
   * texto: ela sai no HTML como `role="img"` com a `descricao` daqui, e o
   * texto de verdade continua ao lado, fora dela.
   *
   * RÓTULO É O DO APLICATIVO, LETRA POR LETRA, e cada um tem de onde saiu:
   *
   *  - "Buscar evento": `agenda_da_rede.dart`. "Buscar profissional" e
   *    "Ligar": `perto/lista_do_diretorio.dart`. A nota sai como
   *    "4,8 · 23 avaliações", que é `textoDaAvaliacao` do mesmo arquivo.
   *  - "Buscar usuários por nome ou apelido", "1 usuário": `busca_de_pessoas.dart`.
   *  - "Pedir conexão", "Pedido enviado, aguardando aceite", "Cancelar",
   *    "1 pet · 8 conexões": `cartao_de_pessoa_encontrada.dart`.
   *  - "Avisar a vizinhança", "Vamos avisar N tutores num raio de 5 km.",
   *    "Avisar agora" e a frase do telefone e do endereço:
   *    `perdido/tela_alcance_do_alerta.dart`. "Perdido" é o selo de
   *    `cartao_do_perdido.dart`.
   *  - "Este pet está perdido", "Avisar o tutor" e "Pronto. O tutor de ...
   *    foi avisado.": `src/conteudo/tag.ts`, que é a página `/t/` deste site.
   *  - A publicação do Mural copia `_CartaoDaPublicacao` de
   *    `mural/tela_do_mural.dart`: foto quadrada, o nome de quem publicou num
   *    véu sobre a foto, curtir e comentar com a contagem, e o texto embaixo.
   *
   * NOME DE PESSOA, DE PET E DE LUGAR É FICTÍCIO, e as quatro fotos de
   * `src/assets/fotos/` são de pessoas que não existem, geradas para o site.
   * O número de tutores avisados e as contagens também são de mentira: a
   * moldura de celular é o que diz que isto é demonstração, e o rótulo
   * "Exemplo ilustrativo" saiu do site por decisão do cliente em 28/11/2026.
   */
  maquetes: {
    rede: {
      descricao: 'Demonstração da tela Rede do aplicativo, alternando sozinha entre as abas Eventos, Comunidade e Usuários.',
      titulo: 'Rede',
      abas: ['Eventos', 'Comunidade', 'Usuários'],
      buscas: ['Buscar evento', 'Buscar profissional', 'Buscar usuários por nome ou apelido'],
      eventos: ['Cãominhada na Praça das Figueiras', 'Piquenique dos vira-latas'],
      locais: [
        { nome: 'Clínica Quatro Patas', atividade: 'Clínica veterinária', bairro: 'Jardim das Flores', nota: '4,8 · 23 avaliações' },
        { nome: 'Banho da Lua', atividade: 'Banho e tosa', bairro: 'Vila Aurora', nota: '4,6 · 11 avaliações' },
        { nome: 'Passo Certo', atividade: 'Adestramento', bairro: 'Jardim das Flores', nota: '5,0 · 6 avaliações' },
      ],
      ligar: 'Ligar',
      contagem: '2 usuários',
      pessoas: [
        { nome: 'Camila Prado', apelido: '@camila.prado', linha: '1 pet · 14 conexões' },
        { nome: 'Rafael Lima', apelido: '@rafael.lima', linha: '1 pet · 8 conexões' },
      ],
      pedir: 'Pedir conexão',
      barra: ['Pets', 'Rede', 'Mural', 'Loja', 'AuAu'],
    },
    mural: {
      descricao: 'Demonstração do Mural. Primeira publicação: foto de uma mulher de cabelo cacheado rindo, abraçada a um vira-lata caramelo numa praça. Segunda: um homem de barba num banco de parque com um cachorrinho branco de coleira vermelha no colo. O coração de cada uma é tocado e a contagem de curtidas sobe.',
      publicacoes: [
        { autor: 'Marina Souza', texto: 'Caramelo descobriu a praça nova e não quer mais ir embora.', antes: '23', depois: '24', comentarios: '4' },
        { autor: 'Diego Ramos', texto: 'Domingo de banco de praça com a Nuvem no colo.', antes: '17', depois: '18', comentarios: '2' },
      ],
    },
    conexao: {
      descricao: 'Demonstração da busca de usuários: o nome Rafael é digitado, aparece o cartão de Rafael Lima, com a foto de um homem de óculos ao lado de um golden retriever, o botão Pedir conexão é tocado e vira Pedido enviado, aguardando aceite.',
      dica: 'Buscar usuários por nome ou apelido',
      termo: 'Rafael',
      contagem: '1 usuário',
      nome: 'Rafael Lima',
      apelido: '@rafael.lima',
      linha: '1 pet · 8 conexões',
      pedir: 'Pedir conexão',
      enviado: 'Pedido enviado, aguardando aceite',
      cancelar: 'Cancelar',
    },
    alerta: {
      descricao: 'Demonstração do alerta de pet perdido: ao redor do desenho de um cachorro marcado como perdido, um raio de 5 km pulsa e alcança os tutores por perto. O aplicativo diz quantos tutores vai avisar.',
      selo: 'Perdido',
      raio: '5 km',
      titulo: 'Avisar a vizinhança',
      alcance: 'Vamos avisar 42 tutores num raio de 5 km.',
      garantia: 'Ninguém vê seu telefone nem seu endereço.',
      botao: 'Avisar agora',
    },
    plaquinha: {
      descricao: 'Demonstração da plaquinha: o celular encosta na plaquinha amarela do Bichu, a plaquinha vira e mostra o QR do verso, a página do pet abre no navegador e o botão Avisar o tutor é tocado.',
      nome: 'Pipoca',
      estado: 'Este pet está perdido',
      botao: 'Avisar o tutor',
      avisado: 'Pronto. O tutor de Pipoca foi avisado.',
    },
  },

  /*
   * A FAIXA DE PRIVACIDADE, com a segunda metade medida e nao suposta.
   *
   * `redigirCanalMediado` (`src/shared/redaction/redigir.ts`) retira `phone`,
   * `email`, `address` e `external_link`, e ela roda ANTES de `gravarMensagem`
   * nos dois lados: `conversation-service.ts` para quem tem conta e
   * `conversa-do-achador.ts` para quem nao tem. O recado que a pessoa escreve
   * em `/t/` tambem passa, por `primeiraMensagemDoSistema`. Quando algo sai,
   * entra na conversa a mensagem de `AVISO_DE_DADO_RETIRADO`, que e de onde vem
   * o "nos dois sentidos" desta frase.
   *
   * O QUE ESTA FRASE DEIXOU DE DIZER, e a retirada e medida: ela prometia que
   * "a conversa tambem acontece pelo Bichu" PARA QUEM ACHOU. O servidor entrega
   * a essa pessoa `conversation_url`, que e `${baseDaWeb}/c/${finderToken}`
   * (`src/modules/tags/application/tag-service.ts`), e `src/pages/` nao tem
   * rota `/c/`. Enquanto nao tiver, a promessa manda quem ajudou para um 404.
   */
  privacidade: {
    titulo: 'Quem acha seu pet avisa você. E nunca vê seu telefone nem seu endereço.',
texto: 'O aviso chega pelo Bichu, sem exigir conta de quem achou, e as mensagens ficam no Bichu, no AuAu. Telefone, e-mail, endereço e link são retirados de cada mensagem antes de ela ser guardada, dos dois lados, e o Bichu avisa ali mesmo o que saiu. É o que fecha a porta do golpe do falso achador.',
    // AS DUAS FORMAS DE AVISAR (cliente, 03/12/2026: a plaquinha tem NFC de
    // verdade, alem do QR). O que ele confirmou foi so isso: nada aqui fala de
    // alcance, de modelo de celular, de internet nem de como ligar o NFC.
    formas: [
      { icone: 'aproximar', titulo: 'Encoste o celular na plaquinha (NFC)', texto: 'A página do pet abre no navegador de quem achou.' },
      { icone: 'qr', titulo: 'Ou leia o QR com a câmera', texto: 'O QR fica no verso da plaquinha.' },
      { icone: 'toque', titulo: 'Um toque avisa você', texto: 'Sem conta, sem app e sem cadastro para quem achou.' },
    ],
    alt: 'Mulher de cabelo grisalho agachada na calçada, apontando o celular para um cachorro de coleira vermelha sentado ao lado dela.',
  },

  loja: {
    titulo: 'A Loja do Bichu, com cupom de desconto.',
    texto: 'Na Loja ficam os produtos de sites parceiros, escolhidos pela equipe. Ajude a mantermos o Bichu gratuito e ainda ganhe descontos.',
    /*
     * OS TRES PONTOS E A LINHA DO PRECO dizem o que a ressalva de um paragrafo
     * so dizia antes, sem tirar nada: vitrine escolhida pela equipe, compra no
     * site do parceiro (o Bichu nao e o vendedor), comissao que pode vir da
     * loja parceira, e o preco de referencia que o servidor deixa de mostrar
     * 30 dias depois da leitura (`api/openapi.yaml`, "O preco de referencia, e
     * o vencimento que o SERVIDOR aplica"). O terceiro titulo fala da COMPRA,
     * e nao do cupom: quem pode pagar comissao e a loja, pela compra feita
     * pelo link.
     */
    pontos: [
      { icone: 'conferido', titulo: 'Escolhidos pela equipe', texto: 'A vitrine é montada a dedo pela equipe do Bichu, item por item.' },
      { icone: 'seta', titulo: 'A compra é no site do parceiro', texto: 'O link leva à loja parceira. O Bichu não é o vendedor e não controla preço, estoque nem entrega.' },
      { icone: 'cupom', titulo: 'Sua compra ajuda o Bichu a seguir gratuito', texto: 'Quando você compra pelo link, a loja parceira pode pagar comissão ao Bichu, e é ela que ajuda a manter o Bichu gratuito.' },
    ],
    preco: 'O valor que aparece é de referência, com a data em que alguém da equipe o leu na página do parceiro. Depois de 30 dias dessa leitura, o número deixa de aparecer, para ninguém ver preço velho como se fosse de hoje.',
  },

  profissionais: {
    titulo: 'Você cuida de pets?',
    texto: 'No Bichu, quem indica é o vizinho. Veja como a comunidade leva o seu trabalho a quem mora perto.',
    manuscrito: 'Vizinhos também cuidam de pets.',
    botao: { href: '/para-profissionais', texto: 'Para profissionais' },
    alt: 'Veterinária de uniforme verde sorrindo enquanto examina um cachorro caramelo na mesa do consultório.',
  },

  /*
   * ONDE FICA CADA COISA NO BICHU, a seção que ocupa o lugar da FAQ.
   *
   * A FAQ saiu desta página por decisão do cliente de 28/11/2026 ("leve a faq
   * para como funciona, traga poucos itens") e hoje vive em
   * `COMO_FUNCIONA.faq`, com CINCO perguntas. O que entra aqui é a resposta
   * mais longa e menos aberta daquela lista, "onde fica cada coisa no app",
   * desenhada em vez de escondida num acordeão.
   *
   * O TEXTO É O MODELO DELE, nas palavras dele: "tudo em relação ao pet",
   * "onde os tutores se encontram e se adicionam", "tudo que é conteúdo e
   * atualização". Onde a frase dele era melhor que a minha, a dele ficou.
   *
   * O MECANISMO DA PALAVRA "HOJE". O cartão diz a visão inteira ("tudo em
   * relação ao pet") e depois o construído ("hoje, o pet perdido e a
   * plaquinha"). Isso deixa a porta aberta para o que ele citou e que NÃO
   * existe, sem prometer nada:
   *
   *  - ONG e adoção, de "os pets vão ficar tudo em relação ao pet, perdido,
   *    ong". Não há rota de ONG nem de adoção no contrato, e a tela de adoções
   *    do aplicativo diz "em construção".
   *  - "Tutores que se conheceram no evento", de "mensagens entre os tutores
   *    que se conheceu no evneto". Para o app saber isso precisaria saber quem
   *    foi ao encontro, e a Rede NÃO TEM lista de presença: é a decisão 1 do
   *    ADR-0025, repetida no cabeçalho de
   *    `migrations/20260928000001_secao-rede-eventos-e-presenca.sql`, e as
   *    únicas tabelas de encontro são `network_events`, `_bring_items`,
   *    `_sizes`, `_amenities`, `_join_requests` e `_images`. Pedido de entrada
   *    em encontro privado não é presença. Por isso o cartão do AuAu descreve
   *    a conversa que existe e para aí.
   *
   * ORDEM E NOMES saem de `app/lib/telas/casca_com_abas.dart`: Pets, Rede,
   * Mural, Loja e AuAu. "Comunidade" NÃO é item da barra: é uma das três abas
   * de dentro da Rede, junto de "Eventos" e "Usuários"
   * (`app/lib/telas/rede/secao_da_rede.dart`, `TabController(length: 3)`).
   */
  mapa: {
    sobretitulo: 'O app',
    titulo: 'Onde fica cada coisa no Bichu',
    lead: 'Cinco seções na barra de baixo, e três abas dentro da Rede. Os desenhos aqui são os mesmos que você encontra no aplicativo.',
    itens: [
      {
        chave: 'pets',
        nome: 'Pets',
        texto: 'Tudo em relação ao pet. Hoje, o pet perdido e a plaquinha da coleira.',
      },
      {
        chave: 'rede',
        nome: 'Rede',
        texto: 'Tudo que a comunidade recomenda, e onde os tutores se encontram e se adicionam. São três abas:',
        abas: [
          { icone: 'evento', nome: 'Eventos', texto: 'Os encontros do bairro, em praças e parques.' },
          { icone: 'lugar', nome: 'Comunidade', texto: 'Veterinários, clínicas e hospitais indicados por quem mora perto.' },
          { icone: 'pessoa-lupa', nome: 'Usuários', texto: 'Busque outros tutores e adicione à sua rede.' },
        ],
      },
      {
        chave: 'mural',
        nome: 'Mural',
        texto: 'Tudo que é conteúdo e atualização: as publicações dos tutores. Quem validou o e-mail ou o telefone vê as publicações de quem também validou.',
      },
      {
        chave: 'loja',
        nome: 'Loja',
        texto: 'Produtos de sites parceiros. O Bichu não é o vendedor: o link leva ao site do parceiro, e é a Loja que ajuda a manter o Bichu gratuito.',
      },
      {
        chave: 'auau',
        nome: 'AuAu',
        texto: 'Tudo de mensagem e conversa. Hoje a que existe é a de um pet encontrado, entre o tutor e quem achou.',
      },
    ],
    arte: {
      manuscrito: 'Tudo num app só.',
      titulo: 'A plaquinha do seu pet é a porta de entrada.',
      texto: 'De um lado a marca do Bichu, do outro o QR, e dentro dela o NFC. Quem encontrar encosta o celular na plaquinha ou lê o QR com a câmera, e a página do seu pet abre.',
      botao: { href: '/como-funciona', texto: 'Ver como funciona' },
    },
  },

  baixeApp: {
    titulo: 'Entre na rede com o seu pet.',
    texto: 'Cadastre seu pet em poucos minutos.',
  },
} as const;
