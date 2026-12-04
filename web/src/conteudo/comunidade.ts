export const COMUNIDADE = {
  titulo: 'Comunidade',
  descricao: 'No Bichu, o Mural reúne as publicações dos tutores, a Rede reúne os eventos do bairro e a Comunidade reúne os profissionais, as clínicas e os hospitais indicados.',

  hero: {
    sobretitulo: 'Comunidade',
    titulo: 'Os pets do bairro e as pessoas que cuidam deles.',
    lead: 'No Mural você acompanha as publicações dos tutores, na Rede encontra os eventos do bairro e a busca por outros tutores, e na Comunidade os profissionais, as clínicas e os hospitais que os vizinhos indicam. Nenhum evento mostra o endereço de ninguém.',
    alt: 'Ilustração de três mulheres fazendo carinho num cachorro numa praça, com um gato ao lado, bandeirinhas, árvores e prédios ao fundo.',
  },

  mural: {
    sobretitulo: 'Mural',
    titulo: 'No Mural fica tudo que a comunidade publica.',
    lead: 'Conteúdo e atualização dos tutores: as publicações que a comunidade acompanha todos os dias, a começar pelo que o seu pet aprontou hoje.',
    alt: 'Mulher de tranças sorrindo no sofá de casa com um gato rajado deitado no colo.',
    passos: [
      { icone: 'camera', titulo: 'Publique um momento', texto: 'Um texto curto e, se você quiser, uma foto. A foto mostra o que estiver nela: envie só o que você aceita que outras pessoas vejam.' },
      { icone: 'pessoa-mais', titulo: 'Peça conexão', texto: 'Você pede, a outra pessoa aceita. São três caminhos: procurar a pessoa no Bichu, escanear o QR do perfil dela quando vocês se encontram, ou abrir um link de convite.' },
      { icone: 'olho', titulo: 'O que a conexão abre', texto: 'Sem conexão, o perfil mostra o nome, quantos pets a pessoa tem e quantas conexões. Depois do aceite, você vê as fotos dela. As publicações do Mural não dependem de conexão: quem validou o e-mail ou o telefone vê as de quem também validou.' },
    ],
  },

  eventos: {
    sobretitulo: 'Rede',
    titulo: 'Na Rede ficam os eventos na praça, com os pets do bairro',
    lead: 'A Rede é o que a comunidade recomenda e onde os tutores se encontram: passeios e eventos em praças e parques, criados pela equipe do Bichu e pela própria comunidade, e a busca por outros tutores para adicionar à sua rede.',
    alt: 'Cinco vizinhos de idades diferentes conversando num parque, cada um com o seu cachorro na guia.',
    passos: [
      { icone: 'calendario', titulo: 'Ache um evento perto de você', texto: 'Os eventos aparecem no app com data, horário, o nome da praça ou do parque e o bairro. Sem mapa e sem endereço de ninguém.' },
      { icone: 'galeria', titulo: 'Veja a galeria', texto: 'As fotos ficam reunidas na página do evento, sem o nome de quem enviou.' },
      { icone: 'lugar', titulo: 'Proponha um evento', texto: 'Quem tem conta no Bichu pode propor um evento numa praça ou num parque do bairro. Local público, sempre.' },
    ],
    // O `exemplo` desta seção saiu em 28/11/2026, por decisão do cliente:
    // "pode tirar o exemplo ilustrativo". Ele descrevia um encontro inventado,
    // e a página passou a mostrar os três encontros de verdade logo abaixo. O
    // `exemplo` da seção de profissionais saiu no mesmo dia, mais tarde, e o
    // comentário dele está logo abaixo.
  },

  /**
   * O BLOCO DE DADO VIVO: os 3 próximos encontros públicos e gratuitos
   * (pedido do cliente de 28/11/2026). O recorte da chamada e o motivo de cada
   * parâmetro estão em `src/dominio/blocos-da-comunidade.ts`.
   *
   * Três textos para três estados, e os três são escritos aqui porque os três
   * são visíveis. O `vazio` não é texto de erro: a agenda sem encontro é uma
   * situação normal da Rede, e o que a página faz nela é convidar, não se
   * desculpar.
   */
  proximosEncontros: {
    sobretitulo: 'Agenda',
    titulo: 'Os próximos encontros',
    lead: 'Encontros abertos a todo mundo e com entrada gratuita, na ordem em que acontecem. Quem organiza publica a data, o horário, o nome do lugar e o bairro.',
    listaRotulo: 'Próximos encontros da Rede',
    verEncontro: 'Ver o encontro',
    acontecendoAgora: 'Acontecendo agora',
    vazio: 'Ainda não há encontro público e gratuito marcado para os próximos dias. A agenda se enche com o que a comunidade marca, e quem tem conta no Bichu pode propor o próximo numa praça ou num parque do bairro.',
    vazioManuscrito: 'o próximo pode ser o seu',
    conviteTitulo: 'O próximo pode ser o seu',
    conviteTexto: 'Quem tem conta no Bichu pode propor um encontro numa praça ou num parque do bairro. Local público, sempre.',
    alt: 'Um senhor e uma jovem conversam na calçada de uma rua arborizada enquanto os cachorros dos dois se cheiram.',
    indisponivel: 'A agenda não carregou agora. Atualize a página em alguns instantes.',
  },

  profissionais: {
    sobretitulo: 'Comunidade',
    titulo: 'Quem indica é o vizinho',
    lead: 'Veterinários, clínicas, hospitais, banhistas, creches, adestradores e passeadores indicados e avaliados por quem mora perto.',
    manuscrito: 'Vizinhos também cuidam de pets.',
    alt: 'Banhista de avental secando com uma toalha um cachorrinho branco e cinza sobre a mesa do banho e tosa.',
    passos: [
      { icone: 'pessoa-mais', titulo: 'Indique alguém em quem você confia', texto: 'Você indica e a equipe do Bichu confere. Depois disso o perfil passa a aparecer para toda a comunidade.' },
      { icone: 'estrela', titulo: 'Avalie com nota', texto: 'Nota de 1 a 5 e um comentário. A avaliação é sua: o profissional pode responder, mas não pode apagar.' },
      { icone: 'conferido', titulo: 'O que foi conferido', texto: 'O perfil diz o que foi conferido: CRMV, CNPJ ou telefone do estabelecimento.' },
    ],
    // O `exemplo` DESTA SEÇÃO SAIU EM 28/11/2026, por decisão do cliente:
    // "tira o exemplo de profissional também". Era o segundo e último cartão
    // marcado "Exemplo ilustrativo" da página; o da Rede saiu mais cedo no
    // mesmo dia, quando a agenda real dos três próximos encontros entrou.
    //
    // NÃO foi esquecimento, e a seção não ficou vazia: continuam o
    // sobretítulo, o título, o lead, o manuscrito, os três passos acima e o
    // botão para `/para-profissionais`. O que ela não tem é dado vivo de
    // profissional, e o lugar reservado para ele está comentado em
    // `src/pages/comunidade.astro`.
    botao: { href: '/para-profissionais', texto: 'Para profissionais' },
  },

  faleConosco: {
    titulo: 'Tem uma ideia de evento no seu bairro?',
    texto: 'Proponha pelo app, ou escreva para a gente.',
    canal: 'O e-mail da equipe do Bichu.',
  },

  baixeApp: {
    titulo: 'Entre na rede com o seu pet.',
    texto: 'Cadastre seu pet em poucos minutos.',
  },
} as const;
