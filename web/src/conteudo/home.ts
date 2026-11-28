export const HOME = {
  titulo: 'Bichu',
  descricao: 'Bichu é a rede dos pets: em Pets fica tudo do seu pet, na Rede os eventos do bairro e quem os vizinhos indicam, no Mural as publicações dos tutores, na Loja os produtos dos parceiros e no AuAu as mensagens.',

  hero: {
    titulo: 'A rede dos pets.',
    manuscrito: 'Pets conectam pessoas.',
    lead: 'Em Pets fica tudo do seu pet, começando pelo dia em que ele some. Na Rede estão os eventos do bairro, os profissionais que os vizinhos indicam e os outros tutores. No Mural, o que a comunidade publica.',
    alt: 'Ilustração de três pessoas abraçadas a um cachorro e a um gato, com árvores e prédios ao fundo.',
  },

  pilares: {
    titulo: 'Uma comunidade para quem vive com pets',
    itens: [
      {
        chave: 'eventos',
        titulo: 'Eventos no bairro, na Rede',
        texto: 'Eventos em praças e parques para juntar os pets do bairro, criados pela equipe do Bichu e pela própria comunidade, com galeria de fotos.',
        link: { href: '#rede', texto: 'Como funcionam os eventos' },
      },
      {
        chave: 'profissionais',
        titulo: 'Indicados e avaliados, na Comunidade',
        texto: 'Veterinários, clínicas, hospitais, banhistas e adestradores indicados pelos vizinhos, com nota de 1 a 5 e, no perfil, o que foi conferido.',
        link: { href: '/comunidade#profissionais', texto: 'Como funciona a indicação' },
      },
    ],
  },

  rede: {
    sobretitulo: 'Rede',
    titulo: 'Na Rede ficam os eventos, e os pets do bairro se encontram na praça.',
    lead: 'A Rede é o que a comunidade recomenda e o lugar onde os tutores se encontram: os eventos em praças e parques, os profissionais indicados por quem mora perto e a busca por outros tutores para adicionar à sua rede.',
    passos: [
      { icone: 'park', titulo: 'Eventos no bairro', texto: 'Passeios e eventos em praças e parques. O lugar aparece pelo nome da praça e do bairro, sem mapa.' },
      { icone: 'photo_library', titulo: 'Galeria do evento', texto: 'As fotos ficam na página do evento, sem o nome de quem enviou.' },
    ],
    cartao: { titulo: 'Evento no bairro', href: '/comunidade#eventos' },
    botao: { href: '/comunidade', texto: 'Conhecer a comunidade' },
  },

  vantagens: {
    titulo: 'O que você faz no Bichu',
    itens: [
      {
        icone: 'photo_camera',
        titulo: 'Publique os momentos do seu pet no Mural',
        texto: 'No Mural fica tudo que é conteúdo e atualização: as publicações dos tutores, uma foto e um texto curto. Você escolhe o que publicar, e descreve a foto para quem usa leitor de tela.',
      },
      {
        icone: 'group',
        titulo: 'Conecte-se com os tutores do bairro',
        texto: 'Você pede conexão, a outra pessoa aceita. Sem conexão, o perfil dela mostra o nome, quantos pets tem e quantas conexões. Depois do aceite, você vê as fotos dela.',
      },
      {
        icone: 'qr_code_2',
        titulo: 'Identidade com QR na coleira',
        texto: 'Cada pet ganha uma página e um QR para a coleira. Quem encontrar lê com a câmera do celular, sem precisar de app.',
      },
      {
        icone: 'notifications_active',
        titulo: 'Em Pets, perdido e achado a 5 km',
        texto: 'Em Pets fica tudo do seu pet, e o pet perdido é o que mais pesa. Marcou como perdido, os tutores do Bichu num raio de 5 km recebem o alerta com a foto. Quem acha a plaquinha avisa você pelo Bichu, sem precisar de conta nem de app.',
      },
      {
        icone: 'badge',
        titulo: 'RG Animal guardado',
        texto: 'Já tem o RG Animal do SinPatinhas? Guarde o número no cadastro do pet. O Bichu só guarda o número: não consulta, não valida e não altera nada no registro oficial.',
      },
    ],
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
    texto: 'O aviso chega pelo Bichu, sem exigir conta de quem achou, e as mensagens ficam no Bichu, no AuAu. Antes de gravar cada uma, o servidor retira telefone, e-mail, endereço e link, nos dois sentidos, e avisa ali mesmo o que saiu: é o que fecha a porta do golpe do falso achador.',
  },

  loja: {
    titulo: 'A Loja do Bichu, com cupom de desconto.',
    texto: 'Na Loja ficam os produtos de sites parceiros, escolhidos pela equipe. Ajude a mantermos o Bichu gratuito e ainda ganhe descontos.',
    ressalva: 'A vitrine é escolhida a dedo pela equipe do Bichu e leva ao site da loja parceira. A compra é feita no site do parceiro: o Bichu não é o vendedor e não controla preço, estoque nem entrega. O valor que aparece é de referência, com a data em que alguém da equipe o leu na página do parceiro, e 30 dias depois dessa leitura o número deixa de aparecer, para ninguém ver preço velho como se fosse de hoje. Quando você compra pelo link, a loja parceira pode pagar comissão ao Bichu, e é ela que ajuda a manter o Bichu gratuito.',
  },

  profissionais: {
    titulo: 'Você cuida de pets?',
    texto: 'No Bichu, quem indica é o vizinho. Veja como a comunidade leva o seu trabalho a quem mora perto.',
    manuscrito: 'Vizinhos também cuidam de pets.',
    botao: { href: '/para-profissionais', texto: 'Para profissionais' },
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
          { icone: 'event', nome: 'Eventos', texto: 'Os encontros do bairro, em praças e parques.' },
          { icone: 'location_on', nome: 'Comunidade', texto: 'Veterinários, clínicas e hospitais indicados por quem mora perto.' },
          { icone: 'group', nome: 'Usuários', texto: 'Busque outros tutores e adicione à sua rede.' },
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
      texto: 'Logo depois do cadastro o app emite o código da coleira e mostra a imagem do QR, com o endereço legível embaixo para o caso de a leitura falhar.',
      alt: 'Ilustração de um cachorro sorrindo numa praça, com árvores e prédios ao fundo.',
      botao: { href: '/como-funciona', texto: 'Ver como funciona' },
    },
  },

  baixeApp: {
    titulo: 'Entre na rede com o seu pet.',
    texto: 'Cadastre seu pet em poucos minutos.',
  },
} as const;
