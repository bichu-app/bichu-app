export const COMO_FUNCIONA = {
  titulo: 'Como funciona',
  descricao: 'O Bichu é a rede dos pets do seu bairro: cadastro do pet, o Mural das publicações, os eventos na Rede, os indicados na Comunidade e os tutores por perto quando um pet some.',
  hero: {
    titulo: 'Como funciona',
    lead: 'O Bichu é a rede dos pets do seu bairro. Você cadastra o seu pet, encontra quem mora perto e, se ele sumir, os tutores por perto procuram com você. Esta página mostra o caminho inteiro, do cadastro ao reencontro.',
    alt: 'Ilustração de três pessoas abraçadas a um cachorro e a um gato, com árvores e prédios ao fundo.',
  },

  // O PASSO A PASSO DO CADASTRO (cliente, 28/11/2026), texto dele.
  //
  // Ele e quem fica `numerados`, e os tres blocos de baixo DEIXARAM de ser:
  // numero em lista e promessa de ordem, e identidade, eventos e indicacao nao
  // acontecem em sequencia -- este aqui acontece. Com os dois numerados a
  // pagina tinha duas listas comecando em 1, uma ao lado da outra.
  //
  // O PASSO 4 ESTEVE RETIDO E VOLTOU REVISADO (cliente, 28/11/2026). Como ele
  // escreveu, dizia que cadastrar uma indicacao faz o profissional passar a
  // aparecer, e `POST /v1/directory/suggestions` diz o contrario no contrato:
  // "a sugestao nasce `pending` e NAO publica nada, nem agora nem
  // automaticamente depois". A revisao poe a conferencia da equipe no meio,
  // que e `approveAdminDirectorySuggestion`, e ai o texto passa a descrever o
  // que acontece. NAO tire a conferencia da frase sem tirar a aprovacao do
  // fluxo. Passo novo entra como UM objeto aqui.
  cadastroTitulo: 'Como funciona',
  cadastroSobretitulo: 'Passo a passo',
  cadastro: [
    { icone: 'how_to_reg', titulo: 'Baixe o app e cadastre-se.', texto: 'Crie sua conta e cadastre o seu pet em poucos minutos. Validar o e-mail é o que libera avaliar, indicar um profissional, propor um encontro e abrir um caso de pet perdido.' },
    { icone: 'location_on', titulo: 'Encontre profissionais e estabelecimentos.', texto: 'Na Comunidade, que é uma aba da Rede, busque pelo tipo de serviço: veterinário, clínica, hospital, banho e tosa, creche, adestrador ou passeador.' },
    { icone: 'visibility', titulo: 'Veja o perfil e as avaliações.', texto: 'A página de cada local mostra a média das notas, quantas pessoas avaliaram, como as notas se distribuem e o que cada pessoa escreveu.' },
    { icone: 'person_add', titulo: 'Indique quem você confia.', texto: 'Não achou o seu profissional de confiança? Cadastre uma indicação. Ela entra numa fila e nada aparece na Comunidade até a equipe do Bichu olhar. Em Minhas indicações você acompanha o estado, e se ela for recusada o motivo chega até você.' },
    { icone: 'star', titulo: 'Avalie.', texto: 'Uma nota inteira de 1 a 5, sem meia estrela, e um comentário opcional. A avaliação de um local que já está no Bichu aparece na hora, sem fila. Você tem uma avaliação por local e pode reescrevê-la depois.' },
  ],

  passosTitulo: 'O que você encontra no Bichu',
  passos: [
    { icone: 'pets', titulo: 'A identidade do seu pet', texto: 'Você cadastra o pet com foto, espécie, raça, porte, cor e os sinais que ajudam a reconhecê-lo, e escreve os cuidados que quem achar precisa saber. Logo depois do cadastro o app emite o código da coleira e mostra a imagem do QR, com o endereço legível embaixo para o caso de a leitura falhar. Os pets perdidos ficam na seção Pets.' },
    { icone: 'park', titulo: 'A Rede, os eventos e os tutores', texto: 'Na Rede fica tudo que a comunidade recomenda e é onde os tutores se encontram: eventos em praças e parques, criados pela equipe do Bichu e pela comunidade, com o que levar, o que tem no local e quem pode ir, e a busca por outros tutores para adicionar à sua rede.' },
    { icone: 'verified', titulo: 'Na Comunidade, quem os vizinhos indicam', texto: 'Veterinários, clínicas, hospitais, banhistas, adestradores e passeadores entram no Bichu pela indicação de quem já foi atendido. A nota é de quem mora perto.' },
    { icone: 'photo_camera', titulo: 'O Mural, o que a comunidade publica', texto: 'Tudo que é conteúdo e atualização dos tutores: um texto de até 280 caracteres e, se você quiser, uma foto, com curtida e comentário. Nada do Mural é público nem alcançável sem conta, e quem validou o e-mail ou o telefone vê as publicações de quem também validou.' },
    { icone: 'mail', titulo: 'AuAu, as mensagens', texto: 'No AuAu fica tudo de mensagem e conversa. Hoje, toda troca nasce de um aviso de plaquinha, entre o tutor e quem encontrou o pet. Antes de gravar cada mensagem, o servidor retira telefone, e-mail, endereço e link, nos dois sentidos.' },
  ],
  sumiu: {
    titulo: 'E se o seu pet sumir, os tutores por perto procuram com você.',
    itens: [
      { icone: 'qr_code_2', titulo: 'Quem encontra, avisa você', texto: 'Quem acha o pet lê o QR com a câmera do celular. Não precisa de app nem de cadastro, nenhum campo é obrigatório e o botão funciona até com o JavaScript desligado. Você recebe o aviso com a hora do escaneamento, e essa pessoa nunca vê seu telefone nem seu endereço.' },
      { icone: 'notifications_active', titulo: 'Alerta para os tutores por perto', texto: 'Marque como perdido e o alerta vai para os tutores do Bichu num raio de 5 km, com a foto e o bairro, nunca o endereço. Um cartaz pronto para imprimir e compartilhar sai junto. Sem o lugar onde o pet foi visto por último não há raio, e o caso continua valendo pela lista pública e pela plaquinha.' },
      { icone: 'lock', titulo: 'A conversa fica dentro do Bichu', texto: 'As mensagens entre você e quem achou passam pelo servidor, que retira telefone, e-mail, endereço e link antes de gravar, nos dois sentidos. Quem achou pode deixar o contato dela para você, e isso só acontece se essa pessoa marcar a caixa de consentimento.' },
    ],
  },
  /*
   * AS PERGUNTAS FREQUENTES, e elas MORAM AQUI por decisão do cliente de
   * 28/11/2026: *"leve a faq para como funciona, traga poucos itens, não da
   * pra ter uma faq grande"*. Saíram da home, onde eram dez, e chegaram aqui
   * como CINCO.
   *
   * O CRITÉRIO DAS CINCO QUE FICARAM foi um só: serve a quem ainda não decidiu
   * se usa o Bichu? Pergunta de quem já usa foi para fora.
   *
   * E AS CINCO QUE SAÍRAM, com o motivo de cada uma, porque esta lista é o
   * único lugar onde a decisão fica escrita:
   *
   *  - "O Bichu cobra recompensa pelo pet encontrado?": o que ela resolve já
   *    está em "Usar o Bichu custa alguma coisa?", que ficou. Duas negativas
   *    de dinheiro numa lista de cinco gastariam metade dela no mesmo assunto.
   *  - "Que tipo de profissional posso encontrar no Bichu?": a mesma lista
   *    já está NESTA página, palavra por palavra, no passo 2 do passo a passo:
   *    "veterinário, clínica, hospital, banho e tosa, creche, adestrador ou
   *    passeador".
   *  - "Para que serve validar o e-mail?": também já está NESTA página, no
   *    passo 1, com o mesmo conteúdo.
   *  - "O que escrever em uma avaliação?": é pergunta de quem já usa, não de
   *    quem está decidindo. Pertence ao aplicativo ou a uma página de ajuda.
   *  - "Onde fica cada coisa no app?": esta não saiu do site, ela VIROU a
   *    seção nova da home (`HOME.mapa`). Em texto corrido dentro de um
   *    acordeão era a resposta mais longa da lista e a que menos gente abria.
   *
   * SEM ACORDEÃO, e a razão está no CSS, em `.faq-fichas`.
   *
   * A RESPOSTA DO PET PERDIDO FOI REESCRITA, e isto é texto do cliente sendo
   * mexido. A que estava no ar dizia: "Quem encontrou conversa com você pelo
   * chat do Bichu, sem necessidade de trocar telefone nem endereço." Medido:
   * quando alguém lê a plaquinha, o servidor devolve a essa pessoa uma
   * `conversation_url` que é `${baseDaWeb}/c/${finderToken}`
   * (`src/modules/tags/application/tag-service.ts`), e em `web/src/pages/` NÃO
   * EXISTE rota `/c/`, e o controle positivo é que a pasta `t/` está lá e a `c/` não.
   * Quem achou o pet e clica cai num 404. Então a frase saiu, e o que entrou
   * no lugar é remontado de frases já publicadas: o raio de 5 km, a foto e o
   * bairro de `sumiu.itens[1]`, e a hora da leitura de `sumiu.itens[0]`.
   */
  faq: {
    sobretitulo: 'Perguntas frequentes',
    titulo: 'As dúvidas que mais chegam para a gente',
    lead: 'Cinco perguntas, com a resposta à vista. Nada aqui abre nem fecha.',
    alt: 'Ilustração de três mulheres fazendo carinho num cachorro numa praça, com um gato ao lado, bandeirinhas, árvores e prédios ao fundo.',
    itens: [
      {
        icone: 'info',
        pergunta: 'O que é o Bichu?',
        resposta: 'O Bichu é a rede dos pets: uma comunidade de tutores que cuidam dos pets uns dos outros, com ajuda para pets perdidos, eventos e indicações de profissionais.',
      },
      {
        icone: 'notifications_active',
        pergunta: 'Como o Bichu ajuda a encontrar um pet perdido?',
        resposta: 'Você marca o pet como perdido no app e os tutores do Bichu num raio de 5 km recebem o alerta, com a foto e o bairro, nunca o endereço. Quem acha a plaquinha avisa você pelo Bichu, e o aviso chega com a hora da leitura.',
      },
      {
        icone: 'qr_code_2',
        pergunta: 'Preciso de conta para avisar que achei um pet?',
        resposta: 'Não. A plaquinha abre uma página deste site com o nome do pet, a foto, os sinais e os cuidados, e um toque avisa o tutor. Nenhum campo é obrigatório, não há cadastro e o botão funciona até com o JavaScript desligado. Quem precisa de conta é o tutor, porque é ele que cadastra o pet.',
      },
      {
        icone: 'lock',
        pergunta: 'Quem achou o meu pet vê o meu telefone?',
        resposta: 'Não. Antes de gravar cada mensagem, o servidor retira telefone, e-mail, endereço e link, nos dois sentidos, e avisa na própria troca de mensagens o que saiu. Quem achou pode deixar o contato dela para você, e isso só acontece se ela marcar a caixa de consentimento.',
      },
      {
        icone: 'check_circle',
        pergunta: 'Usar o Bichu custa alguma coisa?',
        resposta: 'Não. Dentro do Bichu não existe carrinho, pagamento, pedido nem entrega: os produtos da Loja levam ao site da loja parceira. Quando alguém compra por um desses links, a loja pode pagar comissão ao Bichu, e é ela que ajuda a manter o Bichu gratuito.',
      },
    ],
    rodape: 'Ficou outra dúvida?',
    rodapeLink: { href: '/contato', texto: 'Fale com a gente' },
  },

  baixeApp: { titulo: 'Cadastre seu pet pelo app.' },
} as const;

export const PARA_PROFISSIONAIS = {
  titulo: 'Para profissionais',
  descricao: 'No Bichu, o perfil do profissional nasce da indicação de quem ele atendeu e ganha força com as avaliações de quem mora perto.',
  hero: {
    titulo: 'Para profissionais',
    lead: 'No Bichu, quem coloca você no mapa é o tutor que você atendeu.',
    alt: 'Ilustração de um cachorro sorrindo numa praça.',
  },
  indicacao: {
    titulo: 'Indicação da comunidade',
    lead: 'O perfil de um profissional nasce da indicação de um tutor, passa pela conferência da equipe do Bichu e ganha força com as avaliações de quem mora perto. Ele aparece na Comunidade, junto das clínicas e dos hospitais indicados.',
    manuscrito: 'Vizinhos também cuidam de pets.',
  },
} as const;

export const SOBRE = {
  titulo: 'Sobre',
  descricao: 'O Bichu é a rede dos pets: uma comunidade de tutores do mesmo bairro, com seção própria para os pets perdidos, os eventos, quem os vizinhos indicam, as publicações, a vitrine e as mensagens.',
  hero: {
    titulo: 'Sobre o Bichu',
    manuscrito: 'Pets conectam pessoas.',
    lead: 'O Bichu é a rede dos pets: uma comunidade de tutores do mesmo bairro, para encontrar quem mora perto, trocar indicação e cuidar dos pets juntos.',
    alt: 'Ilustração de três mulheres com um cachorro e um gato numa praça.',
  },

  /*
   * AS SEÇÕES, uma por item, e esta é a Única página do site que as explica
   * juntas. O modelo é o de `app/lib/telas/casca_com_abas.dart`: `Pets`,
   * `Rede`, `Mural`, `Loja` e `AuAu` são rótulos da barra, e `Comunidade` NÃO
   * é: ela é uma das três abas de dentro da `Rede`
   * (`AbaDaSecaoRede`: `Eventos`, `Comunidade` e `Usuários`). Quem mexer aqui
   * confere lá primeiro, porque ordem e nome de seção já mudaram três vezes.
   *
   * NÃO HÁ TOTAL ESCRITO, de propósito: o comentário da classe daquele
   * arquivo diz "cinco destinos" e a lista tem SEIS entradas, `Perfil`
   * incluído. Um número aqui escolheria um dos dois lados de uma divergência
   * que não é deste site.
   */
  secoes: {
    sobretitulo: 'Por dentro do Bichu',
    titulo: 'Cada seção tem um trabalho',
    lead: 'O app é dividido por assunto, e saber onde cada coisa fica poupa tempo no dia em que o tempo importa.',
    itens: [
      {
        icone: 'pets',
        titulo: 'Pets',
        texto: 'Tudo em relação ao pet. Hoje, o pet perdido e a plaquinha da coleira: quando o tutor marca o pet como perdido, o caso entra na lista pública do bairro e da cidade; se ele informou onde o pet foi visto por último, o alerta com a foto sai para os tutores num raio de 5 km.',
      },
      {
        icone: 'park',
        titulo: 'Rede',
        texto: 'Tudo que a comunidade recomenda, e onde os tutores se encontram e se adicionam. Os eventos são passeios e encontros em praças e parques, criados pela equipe do Bichu e pelos próprios tutores, e é na Rede que você procura outros tutores, pelo nome ou pelo apelido, para adicionar à sua rede.',
      },
      {
        icone: 'verified',
        titulo: 'Comunidade',
        texto: 'Uma aba dentro da Rede, com os veterinários, as clínicas, os hospitais e os outros profissionais que os vizinhos indicaram. A página de cada um reúne a média das notas, quantas pessoas avaliaram, como as notas se distribuem e o que cada pessoa escreveu.',
      },
      {
        icone: 'photo_camera',
        titulo: 'Mural',
        texto: 'Tudo que é conteúdo e atualização: as publicações dos tutores, um texto de até 280 caracteres e, se você quiser, uma foto, com curtida e comentário. Nada do Mural é público nem alcançável sem conta, e quem validou o e-mail ou o telefone vê as publicações de quem também validou.',
      },
      {
        icone: 'loja',
        titulo: 'Loja',
        texto: 'Os produtos dos parceiros do Bichu, e é ela que sustenta a plataforma. A vitrine é escolhida pela equipe, cada item leva ao site do parceiro e a compra acontece lá: dentro do Bichu não existe carrinho, pagamento, pedido nem entrega.',
      },
      {
        icone: 'mail',
        titulo: 'AuAu',
        texto: 'Tudo de mensagem e conversa. Hoje, toda troca nasce de um aviso de plaquinha, entre o tutor e quem encontrou o pet, e o servidor fica no meio dela.',
      },
    ],
  },

  /*
   * O ARGUMENTO MAIS FORTE DO PRODUTO, e ele estava escondido numa linha só.
   *
   * MEDIDO antes de escrever, porque a frase óbvia aqui é falsa por um fio:
   *
   *  - `POST /tags/{code}/found-reports` (api/openapi.yaml) abre dizendo "A
   *    exceção permanente: não exige conta", aceita CORPO VAZIO e tem
   *    `security: [bearerAuth, {}]`. É a rota que `src/pages/t/[code].astro`
   *    chama sem nenhuma credencial.
   *  - O toque funciona com JavaScript DESLIGADO, e isso é medido pelo projeto
   *    `sem-js` da suíte (`tests/e2e/sem-js.spec.ts`, caso "avisar o tutor pela
   *    tag, um toque").
   *  - O contato de quem achou só atravessa com consentimento explicito
   *    (`finder_contact.share_consent` em `PATCH /v1/finder/found-report`), e o
   *    servidor recusa telefone sem ele.
   *
   * O QUE NÃO ENTROU, e a ausência é medida: a FOTO de quem achou existe no
   * contrato (`POST /v1/media/finder-photo-intents`, autorizada por
   * `finderToken`) e no banco (`migrations/20260928000009`), mas quem não tem
   * conta só a mandaria pela conversa do achador, e a página dela é
   * `${baseDaWeb}/c/${finderToken}` (`src/modules/tags/application/tag-service.ts`),
   * que NÃO EXISTE em `src/pages/`. Enquanto `/c/` não existir, prometer
   * foto ou resposta no navegador manda a pessoa para um 404.
   */
  achador: {
    sobretitulo: 'Quem acha',
    titulo: 'Quem acha o seu pet não precisa de nada.',
    lead: 'Nenhum passo deste caminho pede app, cadastro ou senha de quem encontrou. Quem precisa de conta é você, porque é você que cadastra o pet.',
    itens: [
      {
        icone: 'qr_code_scanner',
        titulo: 'A câmera do celular basta',
        texto: 'O QR da coleira abre uma página deste site com o nome do pet, a foto, os sinais e os cuidados que você escreveu. Se o leitor falhar, o endereço vai impresso embaixo do código e pode ser digitado com ou sem hífen, em maiúscula ou minúscula.',
      },
      {
        icone: 'check_circle',
        titulo: 'Um toque avisa você',
        texto: 'Nenhum campo é obrigatório: a página tem um botão, e ele funciona até com o JavaScript desligado. O aviso leva a hora do escaneamento e a região, que é bairro e cidade, nunca o endereço de ninguém.',
      },
      {
        icone: 'lock',
        titulo: 'O contato só passa com autorização',
        texto: 'Quem achou pode deixar nome, e-mail, telefone e um recado, e isso só chega a você se essa pessoa marcar a caixa de consentimento. Sem a caixa marcada o servidor recusa o telefone, e o aviso sai do mesmo jeito.',
      },
    ],
  },

  /*
   * A SEGUNDA PROTEÇÃO, medida em `src/shared/redaction/redigir.ts`: a função
   * `redigirCanalMediado` tira `phone`, `email`, `address` e `external_link`, e
   * ela é chamada ANTES de `gravarMensagem` nos dois lados
   * (`conversation-service.ts`, quem tem conta, e `conversa-do-achador.ts`,
   * quem não tem). Quando algo sai, uma mensagem de sistema entra na conversa
   * com o texto de `AVISO_DE_DADO_RETIRADO`
   * (`src/modules/messaging/domain/primeira-mensagem.ts`), que diz "nos dois
   * sentidos", e é de lá que vem o conselho do ponto de encontro público.
   *
   * O "até escrito por extenso" também é medido, e não é figura de
   * linguagem: o mesmo arquivo canoniza homoglifo (cirílico, grego, largura
   * cheia), apaga caractere de largura zero e traduz `NUMERO_POR_EXTENSO` e
   * `SIMBOLO_POR_EXTENSO` (`arroba`, `ponto`) antes de procurar.
   */
  mensagens: {
    sobretitulo: 'Mensagens',
    titulo: 'O servidor retira o que serve ao golpista.',
    lead: 'O golpe do falso achador começa quando alguém tira a conversa do Bichu e leva para onde ninguém vê. Então, antes de gravar cada mensagem, o servidor retira quatro coisas, nos dois sentidos:',
    itens: [
      'Telefone, inclusive escrito por extenso, com “dois” no lugar do 2.',
      'Endereço de e-mail, inclusive com “arroba” e “ponto” escritos.',
      'Endereço, CEP e ponto de encontro.',
      'Link para fora do Bichu.',
    ],
    nota: 'Quando algo é retirado, uma mensagem do Bichu entra na conversa dizendo o que saiu e por quê, e recomendando combinar um ponto de encontro público e movimentado. Letra cirílica no lugar da latina, caractere invisível entre os dígitos e número por extenso não escapam: o servidor normaliza o texto antes de procurar.',
  },

  naoFaz: {
    titulo: 'O que a gente não faz',
    texto: 'Recompensa é a porta do golpe do falso achador, e por isso ela não existe aqui.',
    itens: [
      'Não mostramos o seu telefone nem o seu endereço para quem acha o seu pet.',
      'Não intermediamos recompensa e não intermediamos pagamento nenhum.',
      'Não vendemos nada: a compra de um produto da vitrine acontece no site da loja parceira.',
      'Não consultamos, não validamos e não alteramos o registro oficial do RG Animal; do SinPatinhas o Bichu guarda só o número.',
    ],
  },
} as const;

export const CONTATO_PAGINA = {
  titulo: 'Contato',
  descricao: 'Fale com o Bichu pelo e-mail oi@bichu.app ou pelo Instagram @bichu.app. Quem achou um pet com a plaquinha avisa o tutor pelo próprio QR, sem passar por aqui.',
  hero: {
    titulo: 'Contato',
    lead: 'São dois canais, e um aviso antes de você escrever: se você está com um pet que tem a plaquinha do Bichu, o caminho mais rápido não passa por nós.',
  },
  canaisTitulo: 'Canais',
  canaisItem: 'Canais oficiais',
  canaisTexto: 'Escreva por e-mail quando precisar de resposta nossa, e acompanhe o Instagram para as novidades e os eventos da comunidade. Estes são os canais oficiais do Bichu, e por isso vale repetir aqui: o Bichu nunca pede pagamento para devolver um pet.',
  instagram: 'Instagram',
  socorro: {
    titulo: 'Achou um pet com a plaquinha do Bichu?',
    texto: 'Leia o QR com a câmera do celular e toque em "Avisar o tutor". Se o QR não ler, digite o endereço que está impresso na plaquinha, com ou sem hífen, em maiúscula ou minúscula. Não precisa escrever para a gente: o aviso chega direto ao tutor, e você não precisa de app nem de cadastro.',
    urgente: 'Se o animal estiver machucado ou em perigo agora, procure uma clínica veterinária ou a autoridade local da sua cidade. O Bichu não atende emergência.',
  },

  /*
   * O QUE RESOLVE E O QUE NÃO RESOLVE POR E-MAIL. Cada linha abaixo aponta para
   * um caminho que EXISTE hoje, e isso foi medido uma por uma:
   *
   *  - pet achado: `POST /tags/{code}/found-reports`, sem conta.
   *  - senha nova e e-mail: `/redefinir-senha` e `/verificar-email` são rotas
   *    deste site (`src/pages/`), pedidas de dentro do app.
   *  - indicação de profissional: `POST /v1/directory/suggestions`, que nasce
   *    `pending`, mais `listMyDirectorySuggestions`, que mostra o estado e o
   *    motivo da recusa a quem indicou (18/10/2026). Ou seja: pedir indicação
   *    por e-mail é dar a volta mais longa, e a página diz isso.
   *  - avaliação fora de linha: `reportDirectoryEntryReview` e a remoção pelo
   *    administrador são o contrapeso de a avaliação aparecer na hora.
   *
   * NÃO PROMETE PRAZO DE RESPOSTA. Procurado antes de escrever: não há SLA em
   * `adr/`, em `api/openapi.yaml` nem em `web/src/conteudo/juridico/`, e inventar
   * "em até X dias" aqui seria a frase mais fácil de desmentir do site.
   */
  resolvemos: {
    sobretitulo: 'Antes de escrever',
    titulo: 'O que tem caminho mais curto que o e-mail',
    lead: 'Quatro pedidos têm caminho próprio dentro do Bichu, e os quatro se resolvem sem esperar resposta nossa.',
    itens: [
      'Achou um pet com plaquinha: leia o QR e toque em "Avisar o tutor". O tutor é notificado na hora.',
      'Esqueceu a senha ou precisa validar o e-mail: os dois pedidos saem de dentro do app, e o link que chega abre aqui no site.',
      'Quer indicar um profissional de confiança: a indicação se cadastra no app, e em Minhas indicações você vê se ela está na fila, se foi aprovada ou por que foi recusada.',
      'Viu uma avaliação fora de linha: denuncie pela própria avaliação, que é o caminho que chega a quem modera.',
    ],
    naoPassa: 'O que não passa pela gente: recompensa, pagamento e cobrança. O Bichu não intermedeia nada disso, e um pedido de dinheiro em nome do Bichu é golpe.',
  },
} as const;
