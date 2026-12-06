// A HOME, na composicao do handoff do cliente (05/12/2026). A copy daqui e a
// final do prototipo navegavel. Sem travessao, sem exclamacao, inicial
// maiuscula no texto de apoio. O "perdido" aparece como gesto natural da
// comunidade, nunca como campanha de medo.

export const HOME = {
  titulo: 'Bichu',
  descricao:
    'A comunidade gratuita e segura de quem ama pet: eventos perto de você, indicações de profissionais de confiança e gente do bem para se ajudar no dia a dia.',

  hero: {
    selo: 'Gratuito e aberto a todos os tutores',
    // Quebra fixa: "A comunidade" nunca deixa o "A" sozinho no fim da linha.
    tituloLinha1: 'A comunidade',
    tituloLinha2: 'de quem ama pet',
    tituloCompleto: 'A comunidade de quem ama pet',
    lead: 'Um lugar seguro, cheio de gente do bem, para ir a eventos, trocar indicações de profissionais e se ajudar no dia a dia com os pets.',
    manuscrito: 'gente do bem, pet feliz',
    link: { href: '/recursos', texto: 'Conhecer os recursos' },
    alt: 'Quatro amigos sentados juntos na grama com um gato e dois cães.',
  },

  // Quatro pilares em linha. `icone` e o arquivo de marca em assets/marca/.
  pilares: {
    rotulo: 'O que move o Bichu',
    itens: [
      { icone: 'comunidade', titulo: 'Gente do bem', texto: 'Pessoas reais, com moderação humana.' },
      { icone: 'bairro', titulo: 'Aberto a todos', texto: 'Perto de casa ou do outro lado da cidade.' },
      { icone: 'proximidade', titulo: 'Eventos pet', texto: 'Passeios, feiras e encontros.' },
      { icone: 'encontros', titulo: 'Ajuda mútua', texto: 'Indicações, dicas e uma mão quando precisa.' },
    ],
  },

  seguranca: {
    titulo: 'Um lugar seguro',
    texto:
      'Aqui todo mundo tem o mesmo motivo para estar: o carinho pelos animais. Por isso a comunidade é cuidada de perto.',
    itens: [
      'Perfis com e-mail verificado e visíveis só para quem é da comunidade.',
      'Moderação feita por pessoas, com denúncia em cada publicação.',
      'Seu telefone e seu endereço nunca aparecem.',
      'Nenhuma venda de animais, só apoio à adoção responsável.',
    ],
    alt: 'Vizinho e vizinha sorrindo, cada um com seu cão no colo.',
  },

  comunidade: {
    titulo: 'O que a comunidade faz',
    lead: 'Um pouco do que acontece no Bichu toda semana.',
    rotulo: 'O que a comunidade faz',
    link: '/recursos',
    itens: [
      { titulo: 'Eventos', texto: 'Passeios em grupo, feiras e encontros para ir com o seu pet.', familia: 'calcada', cor: 'goiaba', alt: 'Três tutores passeando juntos com seus cães.' },
      { titulo: 'Indicações', texto: 'Veterinário, adestrador ou banho e tosa recomendados por quem já foi atendido.', familia: 'veterinaria-il', cor: 'manteiga', alt: 'Veterinária segurando um gato ao lado do tutor.' },
      { titulo: 'Rede de apoio', texto: 'Uma dica, uma carona ao veterinário, um pet sozinho que volta para casa.', familia: 'ajuda', cor: 'verde', alt: 'Senhor abraçando um cão enquanto a tutora chega sorrindo.' },
      { titulo: 'Adoção responsável', texto: 'ONGs e protetores divulgam feiras e encontram lares cuidadosos.', familia: 'adocao', cor: 'goiaba', alt: 'Voluntária entregando um filhote para mãe e filha.' },
      { titulo: 'Aulas e treinos', texto: 'Adestradores da Rede organizam turmas em parques e praças.', familia: 'adestramento', cor: 'manteiga', alt: 'Adestradora dando petisco a um cão ao lado do tutor.' },
      { titulo: 'Mural', texto: 'Fotos e histórias do dia a dia compartilhadas com quem você segue.', familia: 'amigas-banco', cor: 'verde', alt: 'Amigas rindo no banco do parque com um cãozinho no colo.' },
      { titulo: 'Loja', texto: 'Produtos de parceiros com cupom exclusivo para quem é da comunidade.', familia: 'entrega', cor: 'goiaba', alt: 'Tutor abrindo uma caixa de produtos com o cão e o gato.' },
    ],
  },

  blocoVerde: {
    frase: 'Onde quem ama pet se sente em casa.',
    texto: 'Um ambiente cuidado para ser bom de estar, com gente que respeita os animais e as pessoas.',
    chips: [
      { icone: 'conferido', texto: 'Gratuito para tutores' },
      { icone: 'cadeado', texto: 'Moderação humana' },
      { icone: 'pessoa-mais', texto: 'Aberto a todos' },
      { icone: 'nao', texto: 'Sem venda de animais' },
    ],
    botao: { href: '/sobre', texto: 'Conheça o Bichu' },
    alt: 'Tutora abraçando um cão e um gato ao mesmo tempo.',
  },

  estabelecimentos: {
    sobretitulo: 'Para estabelecimentos',
    titulo: 'Tem um negócio pet?',
    texto:
      'Clínicas, pet shops, banho e tosa, adestradores e ONGs aparecem para quem procura indicação de confiança perto de casa, recomendados por tutores que já foram atendidos.',
    botao: { href: '/estabelecimentos', texto: 'Cadastrar meu negócio' },
    familia: 'petshop',
    alt: 'Atendente de pet shop ao lado de um cão, numa loja cheia de produtos.',
  },

  baixar: {
    titulo: 'Entre na rede',
    texto: 'Gratuito para iPhone e Android. Em poucos minutos você cadastra seu pet e já faz parte da comunidade.',
    alt: 'Ícone do app Bichu.',
  },
} as const;
