// TEXTO DAS PAGINAS `como-funciona`, `para-profissionais`, `sobre` e `contato`.
//
// REVISTO INTEIRO EM 03/12/2026 (cliente: "reveja todo o conteudo do site ...
// algo que as pessoas sintam orgulho de fazer parte da comunidade"). Duas
// regras guiaram a revisao, e as duas valem para quem mexer depois:
//
// 1. VOZ DE VIZINHO, SEM JARGAO. "Servidor", "JavaScript", "normaliza" e
//    "escaneamento" sairam. A promessa de cada frase NAO mudou: onde estava "o
//    servidor retira telefone ... antes de gravar", esta "o Bichu retira
//    telefone ... antes de guardar". Quem retira continua sendo
//    `redigirCanalMediado` (`src/shared/redaction/redigir.ts`).
//
// 2. O SITE SO PROMETE O QUE O APLICATIVO FAZ. Nao existem, e por isso nao
//    aparecem aqui: conversa entre tutores (AuAu e so o nome da aba),
//    confirmacao de presenca em evento, ONG e adocao, "perfil oficial" do
//    profissional, cadastro de profissional e a conversa de quem achou pelo
//    site (`/c/` nao e rota). Frase nova so entra com a tela de
//    `app/lib/telas/` ou a operacao de `api/openapi.yaml` que a sustenta.
//
// A PLAQUINHA TEM NFC E QR (cliente, 03/12/2026). O gesto e sempre dito das
// duas formas: encostar o celular na plaquinha (NFC) ou ler o QR com a camera.
// O que o cliente confirmou foi SO que a plaquinha tem NFC. Nada aqui fala de
// alcance, de bateria, de internet, de modelo de celular nem de como ligar o
// NFC no aparelho.
//
// `icone` e o nome de um arquivo de `src/assets/icones/` (traco, do site) ou
// de `src/assets/icones-da-barra/` (os cinco oficiais do aplicativo). Tudo que
// representa uma SECAO do app usa o oficial: pets, rede, mural, loja, auau.

export const COMO_FUNCIONA = {
  titulo: 'Como funciona',
  descricao: 'O Bichu é a rede dos pets do seu bairro: cadastro do pet, o Mural das publicações, os eventos na Rede, os indicados na Comunidade e os tutores por perto quando um pet some.',
  hero: {
    titulo: 'Como funciona',
    lead: 'O Bichu é a rede dos pets do seu bairro. Você cadastra o seu pet, encontra quem mora perto e, se ele sumir, os tutores por perto procuram com você. Esta página mostra o caminho inteiro, do cadastro ao reencontro.',
    alt: 'Um senhor e uma jovem conversam na calçada de uma rua arborizada enquanto os cachorros dos dois se cheiram.',
  },

  // O PASSO A PASSO (cliente, 28/11/2026), o unico bloco numerado da pagina:
  // numero em lista e promessa de ordem, e so este acontece em sequencia.
  //
  // O PASSO 4 TEM A CONFERENCIA DA EQUIPE NO MEIO, e ela nao sai da frase sem
  // sair do fluxo: `POST /v1/directory/suggestions` diz no contrato que "a
  // sugestao nasce `pending` e NAO publica nada", e quem publica e
  // `approveAdminDirectorySuggestion`.
  cadastro: {
    sobretitulo: 'Passo a passo',
    titulo: 'Do cadastro à primeira avaliação',
    lead: 'São cinco passos, e o primeiro leva poucos minutos. Os outros você faz no seu tempo, conforme for conhecendo o bairro.',
    passos: [
      { icone: 'pessoa-mais', titulo: 'Baixe o app e cadastre-se.', texto: 'Crie sua conta e cadastre o seu pet em poucos minutos. Validar o e-mail é o que libera avaliar, indicar um profissional, propor um encontro e abrir um caso de pet perdido.' },
      { icone: 'lupa', titulo: 'Encontre profissionais e estabelecimentos.', texto: 'Na Comunidade, que é uma aba da Rede, busque pelo tipo de serviço: veterinário, clínica, hospital, banho e tosa, creche, adestrador ou passeador.' },
      { icone: 'olho', titulo: 'Veja o perfil e as avaliações.', texto: 'A página de cada local mostra a média das notas, quantas pessoas avaliaram, como as notas se distribuem e o que cada pessoa escreveu.' },
      { icone: 'conferido', titulo: 'Indique quem você confia.', texto: 'Não achou o seu profissional de confiança? Cadastre uma indicação. Ela entra numa fila e nada aparece na Comunidade até a equipe do Bichu olhar. Em Minhas indicações você acompanha o estado, e se ela for recusada o motivo chega até você.' },
      { icone: 'estrela', titulo: 'Avalie.', texto: 'Uma nota inteira de 1 a 5, sem meia estrela, e um comentário opcional. A avaliação de um local que já está no Bichu aparece na hora, sem fila. Você tem uma avaliação por local e pode reescrevê-la depois.' },
    ],
  },

  // AS SEIS PECAS DO APP. Eram cinco, sem a Loja, e a grade de tres colunas
  // fechava com uma celula sobrando. A frase da Loja e a de `SOBRE.secoes`,
  // que ja estava no site.
  secoes: {
    sobretitulo: 'Por dentro do app',
    titulo: 'O que você encontra no Bichu',
    lead: 'Cada assunto tem o seu lugar. Os desenhos são os mesmos da barra do aplicativo, para você reconhecer quando abrir.',
    itens: [
      { icone: 'pets', titulo: 'A identidade do seu pet', texto: 'Você cadastra o pet com foto, espécie, raça, porte, cor e os sinais que ajudam a reconhecê-lo, e escreve os cuidados que quem achar precisa saber. Logo depois do cadastro o app emite o código da coleira e mostra a imagem do QR, com o endereço legível embaixo para o caso de a leitura falhar. Os pets perdidos ficam na seção Pets.' },
      { icone: 'rede', titulo: 'A Rede, os eventos e os tutores', texto: 'Na Rede fica tudo que a comunidade recomenda e é onde os tutores se encontram: eventos em praças e parques, criados pela equipe do Bichu e pela comunidade, com o que levar, o que tem no local e quem pode ir, e a busca por outros tutores para adicionar à sua rede.' },
      { icone: 'lugar', titulo: 'Na Comunidade, quem os vizinhos indicam', texto: 'Veterinários, clínicas, hospitais, banhistas, adestradores e passeadores entram no Bichu pela indicação de quem já foi atendido. A nota é de quem mora perto.' },
      { icone: 'mural', titulo: 'O Mural, o que a comunidade publica', texto: 'Tudo que é conteúdo e atualização dos tutores: um texto de até 280 caracteres e, se você quiser, uma foto, com curtida e comentário. Nada do Mural é público nem alcançável sem conta, e quem validou o e-mail ou o telefone vê as publicações de quem também validou.' },
      { icone: 'loja', titulo: 'A Loja, com os parceiros', texto: 'Os produtos dos parceiros do Bichu, escolhidos pela equipe. Cada item leva ao site do parceiro e a compra acontece lá: dentro do Bichu não existe carrinho, pagamento, pedido nem entrega.' },
      { icone: 'auau', titulo: 'AuAu, as mensagens', texto: 'No AuAu fica tudo de mensagem e conversa. Hoje, toda troca nasce de um aviso de plaquinha, entre o tutor e quem encontrou o pet. O Bichu retira telefone, e-mail, endereço e link de cada mensagem antes de guardar, dos dois lados.' },
    ],
  },

  sumiu: {
    sobretitulo: 'Pet perdido',
    titulo: 'E se o seu pet sumir, os tutores por perto procuram com você.',
    lead: 'A plaquinha na coleira fala por ele. De um lado a marca do Bichu, do outro o QR, e dentro dela o NFC.',
    plaquinha: 'Frente e verso da plaquinha do Bichu.',
    itens: [
      { icone: 'aproximar', titulo: 'Quem encontra, avisa você', texto: 'Quem acha o pet encosta o celular na plaquinha (NFC) ou lê o QR com a câmera. Não precisa de app nem de cadastro, e nenhum campo é obrigatório. Você recebe o aviso com a hora da leitura, e essa pessoa nunca vê seu telefone nem seu endereço.' },
      { icone: 'alerta', titulo: 'Alerta para os tutores por perto', texto: 'Marque como perdido e o alerta vai para os tutores do Bichu num raio de 5 km, com a foto e o bairro, nunca o endereço. Um cartaz pronto para imprimir e compartilhar sai junto. Sem o lugar onde o pet foi visto por último não há raio, e o caso continua valendo pela lista pública e pela plaquinha.' },
      { icone: 'cadeado', titulo: 'A conversa fica dentro do Bichu', texto: 'O Bichu retira telefone, e-mail, endereço e link de cada mensagem entre você e quem achou, antes de guardar e dos dois lados. Quem achou pode deixar o contato dela para você, e isso só acontece se essa pessoa marcar a caixa de consentimento.' },
    ],
  },

  // CINCO PERGUNTAS, com a resposta a vista (cliente, 28/11/2026: "leve a faq
  // para como funciona, traga poucos itens"). Sem acordeao.
  faq: {
    sobretitulo: 'Perguntas frequentes',
    titulo: 'As dúvidas que mais chegam para a gente',
    lead: 'Cinco perguntas que quase todo mundo faz antes de entrar, com a resposta à vista.',
    itens: [
      { icone: 'info', pergunta: 'O que é o Bichu?', resposta: 'O Bichu é a rede dos pets: uma comunidade de tutores que cuidam dos pets uns dos outros, com ajuda para pets perdidos, eventos e indicações de profissionais.' },
      { icone: 'alerta', pergunta: 'Como o Bichu ajuda a encontrar um pet perdido?', resposta: 'Você marca o pet como perdido no app e os tutores do Bichu num raio de 5 km recebem o alerta, com a foto e o bairro, nunca o endereço. Quem acha a plaquinha avisa você pelo Bichu, e o aviso chega com a hora da leitura.' },
      { icone: 'aproximar', pergunta: 'Preciso de conta para avisar que achei um pet?', resposta: 'Não. A plaquinha abre uma página deste site com o nome do pet, a foto, os sinais e os cuidados, e um toque avisa o tutor. Nenhum campo é obrigatório e não há cadastro. Quem precisa de conta é o tutor, porque é ele que cadastra o pet.' },
      { icone: 'cadeado', pergunta: 'Quem achou o meu pet vê o meu telefone?', resposta: 'Não. O Bichu retira telefone, e-mail, endereço e link de cada mensagem antes de guardar, dos dois lados, e avisa na própria troca de mensagens o que saiu. Quem achou pode deixar o contato dela para você, e isso só acontece se ela marcar a caixa de consentimento.' },
      { icone: 'cupom', pergunta: 'Usar o Bichu custa alguma coisa?', resposta: 'Não. Dentro do Bichu não existe carrinho, pagamento, pedido nem entrega: os produtos da Loja levam ao site da loja parceira. Quando alguém compra por um desses links, a loja pode pagar comissão ao Bichu, e é ela que ajuda a manter o Bichu gratuito.' },
    ],
    rodape: 'Ficou outra dúvida?',
    rodapeLink: { href: '/contato', texto: 'Fale com a gente' },
  },

  baixeApp: { titulo: 'Cadastre seu pet pelo app.', texto: 'Cadastre seu pet em poucos minutos.' },
} as const;

// PARA PROFISSIONAIS, pagina de verdade desde 03/12/2026 (era um heroi e um
// paragrafo). De onde sai cada afirmacao:
//
//  - A ENTRADA E A INDICACAO DE UM TUTOR: `suggestDirectoryEntry`. O corpo
//    pede nome, tipo de servico, cidade, estado e um contato publico. A
//    sugestao nasce pendente e so aparece depois de
//    `approveAdminDirectorySuggestion`; recusada, o motivo volta a quem
//    indicou (`listMyDirectorySuggestions`).
//  - O CARTAO: `CartaoDoDiretorio` em `app/lib/telas/perto/lista_do_diretorio.dart`
//    mostra nome, atividade, bairro, a estrela com "4,8 · 23 avaliacoes" e
//    "Ligar".
//  - AS AVALIACOES: `putMyDirectoryEntryReview` (nota inteira de 1 a 5, uma
//    por pessoa por local, reescrevivel), `deleteMyDirectoryEntryReview`,
//    `reportDirectoryEntryReview` e `removeAdminDirectoryReview`.
//  - A CONFERENCIA: `VerificationLevel` e `EvidenceKind` (crmv, cnpj,
//    phone_callback, document). `none` e publicavel: passeador, creche, banho
//    e tosa e adestrador nao tem conselho obrigatorio.
//
// O QUE ESTA PAGINA NAO DIZ, DE PROPOSITO. Nao existe cadastro de
// profissional, nem conta de profissional, nem "perfil oficial"
// (`professional_claims` nao existe no contrato), e a resposta publica do
// profissional a uma avaliacao (`professional_review_replies`) esta FORA da
// fatia construida. Por isso a pagina nao fala em responder avaliacao, e a
// chamada final e pedir a indicacao a um cliente e escrever para o e-mail.
export const PARA_PROFISSIONAIS = {
  titulo: 'Para profissionais',
  descricao: 'No Bichu, o profissional entra pela indicação de um tutor que ele atendeu, passa pela conferência da equipe e aparece para quem mora perto com a nota dos vizinhos.',
  hero: {
    titulo: 'Para profissionais',
    lead: 'No Bichu, quem apresenta o seu trabalho aos vizinhos é o tutor que você atendeu. Ele indica, a equipe confere, e o bairro passa a encontrar você pela nota de quem já foi cliente.',
    alt: 'Veterinária de uniforme verde sorrindo enquanto examina um cachorro caramelo na mesa do consultório.',
  },
  entrada: {
    sobretitulo: 'Como você entra',
    titulo: 'A porta de entrada é a indicação de um cliente.',
    lead: 'Não existe cadastro de profissional no Bichu. Quem coloca você na Comunidade é um tutor, pelo aplicativo, em três passos.',
    passos: [
      { icone: 'pessoa-mais', titulo: 'Um tutor indica você', texto: 'Quem foi atendido cadastra a indicação pelo app, com o nome, o tipo de serviço, a cidade e um contato público seu.' },
      { icone: 'conferido', titulo: 'A equipe do Bichu confere', texto: 'A indicação entra numa fila e nada aparece até alguém da equipe olhar. Se ela for recusada, o tutor que indicou recebe o motivo.' },
      { icone: 'lugar', titulo: 'Você aparece na Comunidade', texto: 'Depois da conferência, o seu cartão fica na aba Comunidade, dentro da Rede, junto das clínicas e dos hospitais indicados, para quem busca pelo tipo de serviço.' },
    ],
  },
  cartao: {
    sobretitulo: 'O seu cartão',
    titulo: 'O que o tutor vê quando encontra você',
    lead: 'O cartão é curto, de propósito: é o que alguém precisa para decidir ligar.',
    // Nome e numeros ficticios, os mesmos da maquete da home.
    exemplo: {
      descricao: 'Demonstração do cartão de um profissional na aba Comunidade: Clínica Quatro Patas, clínica veterinária, Jardim das Flores, nota 4,8 com 23 avaliações e o botão Ligar.',
      nome: 'Clínica Quatro Patas',
      atividade: 'Clínica veterinária',
      bairro: 'Jardim das Flores',
      nota: '4,8 · 23 avaliações',
      ligar: 'Ligar',
    },
    itens: [
      { icone: 'estrela', titulo: 'A média das notas', texto: 'Uma nota só, de 1 a 5, feita das avaliações de quem foi atendido.' },
      { icone: 'olho', titulo: 'Quantas avaliações', texto: 'O número aparece ao lado da média, para o tutor saber quanta gente está por trás dela.' },
      { icone: 'lugar', titulo: 'O bairro', texto: 'O cartão diz o bairro onde você atende, e é por ele que os vizinhos reconhecem quem está perto.' },
      { icone: 'telefone', titulo: 'O telefone', texto: 'O botão Ligar chama o telefone público do seu cartão.' },
    ],
  },
  avaliacoes: {
    sobretitulo: 'Avaliações',
    titulo: 'A nota é de quem foi atendido',
    lead: 'É a parte que mais pesa no cartão, e por isso as regras são poucas e valem para todo mundo.',
    itens: [
      { icone: 'estrela', titulo: 'Nota inteira, de 1 a 5', texto: 'Sem meia estrela, com um comentário opcional de quem avaliou.' },
      { icone: 'rg', titulo: 'Uma avaliação por pessoa', texto: 'Cada tutor tem uma avaliação por local. Ele pode reescrever ou apagar a dele quando quiser.' },
      { icone: 'relogio', titulo: 'Aparece na hora', texto: 'A avaliação de um local que já está no Bichu entra sem fila, e a página mostra como as notas se distribuem.' },
      { icone: 'alerta', titulo: 'Denúncia e moderação', texto: 'Qualquer avaliação pode ser denunciada pela própria página. Ninguém apaga a avaliação de outra pessoa: quem tira do ar a que quebra as regras é a equipe do Bichu.' },
    ],
  },
  conferencia: {
    sobretitulo: 'Conferência',
    titulo: 'O que a equipe confere',
    lead: 'A página de cada profissional diz o que foi conferido. Nada além disso é afirmado em seu nome.',
    itens: [
      { icone: 'conferido', titulo: 'CRMV', texto: 'O registro do veterinário no conselho.' },
      { icone: 'rg', titulo: 'CNPJ', texto: 'Para o estabelecimento que tem um.' },
      { icone: 'telefone', titulo: 'Telefone', texto: 'O telefone do estabelecimento, conferido pela equipe.' },
      { icone: 'info', titulo: 'Sem conselho, também entra', texto: 'Passeador, creche, banho e tosa e adestrador não têm conselho obrigatório, e podem aparecer sem documento conferido.' },
    ],
  },
  chamada: {
    titulo: 'Quer aparecer no Bichu? Peça a indicação a um cliente.',
    texto: 'Fale com um cliente que já usa o Bichu e peça para ele indicar você pelo aplicativo. Ficou com dúvida, ou viu algo errado no seu cartão? Escreva para a gente.',
    manuscrito: 'Vizinhos também cuidam de pets.',
    alt: 'Banhista de avental secando com uma toalha um cachorrinho branco e cinza sobre a mesa do banho e tosa.',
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

  // POR QUE O BICHU EXISTE e NO QUE A GENTE ACREDITA (03/12/2026). E a
  // declaracao de proposito, e cada crenca aponta para algo que o produto ja
  // faz: o alerta a 5 km, o telefone que quem acha nunca ve, a recompensa
  // recusada (decisao de 20/10) e a entrada do profissional por indicacao.
  porque: {
    sobretitulo: 'Por que o Bichu existe',
    titulo: 'Porque pet que some é um susto que ninguém resolve sozinho.',
    paragrafos: [
      'Quem acha um pet na rua quase nunca tem como avisar o dono. E quem perdeu acaba espalhando o próprio telefone em cartaz, sem saber quem vai ligar. O Bichu nasceu para pôr a vizinhança no meio desse caminho, sem expor ninguém.',
      'E porque pet aproxima gente. O passeio de todo dia, a praça, a indicação daquele veterinário de confiança: é assim que os vizinhos se conhecem. O Bichu junta tudo isso num lugar só.',
    ],
    alt: 'Senhora de cabelo branco rindo num banco de praça com um cachorrinho preto no colo.',
  },
  crencas: {
    sobretitulo: 'No que a gente acredita',
    titulo: 'Quatro coisas que não mudam',
    lead: 'É o que separa uma comunidade de uma lista de contatos, e é por elas que a gente decide o que entra no aplicativo.',
    itens: [
      { icone: 'alerta', titulo: 'Vizinho ajuda vizinho', texto: 'O alerta de pet perdido vai para os tutores num raio de 5 km. Quem está perto é quem pode ajudar.' },
      { icone: 'cadeado', titulo: 'Seu telefone é seu', texto: 'Quem acha o seu pet avisa você sem ver seu telefone nem seu endereço.' },
      { icone: 'nao', titulo: 'Recompensa, não', texto: 'Recompensa é a porta do golpe do falso achador, e por isso ela não existe aqui.' },
      { icone: 'estrela', titulo: 'Quem indica é quem foi atendido', texto: 'O profissional entra pela indicação de um tutor, e a nota é de quem mora perto.' },
    ],
  },

  // ORDEM E NOMES saem de `app/lib/telas/casca_com_abas.dart`: Pets, Rede,
  // Mural, Loja e AuAu. "Comunidade" e uma aba de dentro da Rede.
  secoes: {
    sobretitulo: 'Por dentro do Bichu',
    titulo: 'Cada seção tem um trabalho',
    lead: 'O app é dividido por assunto, e saber onde cada coisa fica poupa tempo no dia em que o tempo importa.',
    itens: [
      { icone: 'pets', titulo: 'Pets', texto: 'Tudo em relação ao pet. Hoje, o pet perdido e a plaquinha da coleira: quando o tutor marca o pet como perdido, o caso entra na lista pública do bairro e da cidade; se ele informou onde o pet foi visto por último, o alerta com a foto sai para os tutores num raio de 5 km.' },
      { icone: 'rede', titulo: 'Rede', texto: 'Tudo que a comunidade recomenda, e onde os tutores se encontram e se adicionam. Os eventos são passeios e encontros em praças e parques, criados pela equipe do Bichu e pelos próprios tutores, e é na Rede que você procura outros tutores, pelo nome ou pelo apelido, para adicionar à sua rede.' },
      { icone: 'lugar', titulo: 'Comunidade', texto: 'Uma aba dentro da Rede, com os veterinários, as clínicas, os hospitais e os outros profissionais que os vizinhos indicaram. A página de cada um reúne a média das notas, quantas pessoas avaliaram, como as notas se distribuem e o que cada pessoa escreveu.' },
      { icone: 'mural', titulo: 'Mural', texto: 'Tudo que é conteúdo e atualização: as publicações dos tutores, um texto de até 280 caracteres e, se você quiser, uma foto, com curtida e comentário. Nada do Mural é público nem alcançável sem conta, e quem validou o e-mail ou o telefone vê as publicações de quem também validou.' },
      { icone: 'loja', titulo: 'Loja', texto: 'Os produtos dos parceiros do Bichu, e é ela que sustenta a plataforma. A vitrine é escolhida pela equipe, cada item leva ao site do parceiro e a compra acontece lá: dentro do Bichu não existe carrinho, pagamento, pedido nem entrega.' },
      { icone: 'auau', titulo: 'AuAu', texto: 'Tudo de mensagem e conversa. Hoje, toda troca nasce de um aviso de plaquinha, entre o tutor e quem encontrou o pet, e o Bichu fica no meio dela.' },
    ],
  },

  achador: {
    sobretitulo: 'Quem acha',
    titulo: 'Quem acha o seu pet não precisa de nada.',
    lead: 'Nenhum passo deste caminho pede app, cadastro ou senha de quem encontrou. Quem precisa de conta é você, porque é você que cadastra o pet.',
    itens: [
      { icone: 'aproximar', titulo: 'O celular basta', texto: 'Encostar o celular na plaquinha (NFC) ou ler o QR com a câmera abre uma página deste site com o nome do pet, a foto, os sinais e os cuidados que você escreveu. Se a leitura falhar, o endereço vai impresso embaixo do código e pode ser digitado com ou sem hífen, em maiúscula ou minúscula.' },
      { icone: 'toque', titulo: 'Um toque avisa você', texto: 'Nenhum campo é obrigatório: a página tem um botão, e um toque nele basta. O aviso leva a hora da leitura e a região, que é bairro e cidade, nunca o endereço de ninguém.' },
      { icone: 'cadeado', titulo: 'O contato só passa com autorização', texto: 'Quem achou pode deixar nome, e-mail, telefone e um recado, e isso só chega a você se essa pessoa marcar a caixa de consentimento. Sem a caixa marcada o telefone não é aceito, e o aviso sai do mesmo jeito.' },
    ],
  },

  // O QUE SAI DE CADA MENSAGEM: `redigirCanalMediado` retira `phone`, `email`,
  // `address` e `external_link`, e a normalizacao (cirilico, caractere
  // invisivel, numero por extenso) roda antes da busca. A nota diz isso em
  // palavra de gente.
  mensagens: {
    sobretitulo: 'Mensagens',
    titulo: 'O Bichu tira da conversa o que serve ao golpista.',
    lead: 'O golpe do falso achador começa quando alguém tira a conversa do Bichu e leva para onde ninguém vê. Então, antes de guardar cada mensagem, o Bichu retira quatro coisas, dos dois lados.',
    nota: 'Quando algo é retirado, uma mensagem do Bichu entra na conversa dizendo o que saiu e por quê, e recomendando combinar um ponto de encontro público e movimentado. Trocar uma letra por outra parecida, esconder um sinal entre os dígitos ou escrever o número por extenso não adianta: o Bichu arruma o texto antes de procurar.',
    itens: [
      { icone: 'telefone', texto: 'Telefone, inclusive escrito por extenso, com “dois” no lugar do 2.' },
      { icone: 'carta', texto: 'Endereço de e-mail, inclusive com “arroba” e “ponto” escritos.' },
      { icone: 'casa', texto: 'Endereço, CEP e ponto de encontro.' },
      { icone: 'seta', texto: 'Link para fora do Bichu.' },
    ],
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
  descricao: 'Fale com o Bichu pelo e-mail oi@bichu.app ou pelo Instagram @bichu.app. Quem achou um pet com a plaquinha avisa o tutor pela própria plaquinha, sem passar por aqui.',
  hero: {
    titulo: 'Contato',
    lead: 'São dois canais, e um aviso antes de você escrever: se você está com um pet que tem a plaquinha do Bichu, o caminho mais rápido não passa por nós.',
  },
  canaisTitulo: 'Canais oficiais',
  canaisTexto: 'Escreva por e-mail quando precisar de resposta nossa, e acompanhe o Instagram para as novidades e os eventos da comunidade. Estes são os canais oficiais do Bichu, e por isso vale repetir aqui: o Bichu nunca pede pagamento para devolver um pet.',
  canais: {
    email: { titulo: 'E-mail', texto: 'Para falar com a equipe quando você precisar de uma resposta nossa.' },
    instagram: { titulo: 'Instagram', texto: 'Novidades do Bichu e os eventos da comunidade, no perfil oficial.' },
  },
  socorro: {
    sobretitulo: 'Achou um pet?',
    titulo: 'Achou um pet com a plaquinha do Bichu?',
    texto: 'Encoste o celular na plaquinha (NFC) ou leia o QR com a câmera, e toque em "Avisar o tutor". Se a leitura falhar, digite o endereço que está impresso na plaquinha, com ou sem hífen, em maiúscula ou minúscula. Não precisa escrever para a gente: o aviso chega direto ao tutor, e você não precisa de app nem de cadastro.',
    urgente: 'Se o animal estiver machucado ou em perigo agora, procure uma clínica veterinária ou a autoridade local da sua cidade. O Bichu não atende emergência.',
    plaquinha: 'É esta a plaquinha: a marca do Bichu na frente e o QR no verso.',
  },

  resolvemos: {
    sobretitulo: 'Antes de escrever',
    titulo: 'O que tem caminho mais curto que o e-mail',
    lead: 'Quatro pedidos têm caminho próprio dentro do Bichu, e os quatro se resolvem sem esperar resposta nossa.',
    itens: [
      { icone: 'aproximar', titulo: 'Achou um pet com plaquinha', texto: 'Encoste o celular nela ou leia o QR, e toque em "Avisar o tutor". O tutor é notificado na hora.' },
      { icone: 'cadeado', titulo: 'Esqueceu a senha ou precisa validar o e-mail', texto: 'Os dois pedidos saem de dentro do app, e o link que chega abre aqui no site.' },
      { icone: 'conferido', titulo: 'Quer indicar um profissional de confiança', texto: 'A indicação se cadastra no app, e em Minhas indicações você vê se ela está na fila, se foi aprovada ou por que foi recusada.' },
      { icone: 'alerta', titulo: 'Viu uma avaliação fora de linha', texto: 'Denuncie pela própria avaliação, que é o caminho que chega a quem modera.' },
    ],
    naoPassa: 'O que não passa pela gente: recompensa, pagamento e cobrança. O Bichu não intermedeia nada disso, e um pedido de dinheiro em nome do Bichu é golpe.',
  },
} as const;
