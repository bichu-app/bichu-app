// Conteudo do SITE INSTITUCIONAL refeito do handoff (05/12/2026). A copy e a
// final dos arquivos de `prototipo/`. Sem travessao, sem exclamacao, inicial
// maiuscula no apoio. Fatos de marca (nome, e-mail, Instagram, selos) saem de
// `comum.ts` para nao divergir dos fluxos de produto.
export { MARCA, CONTATO, LOJAS, ABERTURA_DA_LOJA } from './comum.ts';
import { CONTATO } from './comum.ts';

export const NAV = {
  rotulo: 'Principal',
  menu: 'Menu',
  cta: { href: '/#baixar', texto: 'Baixar o app' },
  links: [
    { id: 'home', href: '/', texto: 'Início' },
    { id: 'sobre', href: '/sobre', texto: 'Sobre' },
    { id: 'recursos', href: '/recursos', texto: 'Recursos' },
    { id: 'estabelecimentos', href: '/estabelecimentos', texto: 'Estabelecimentos' },
    { id: 'contato', href: '/contato', texto: 'Contato' },
  ],
};

// Rodape "parque". Social so Instagram com link real: TikTok, Facebook e
// YouTube estao como pendencia no handoff (sem URL), e a regra do projeto e nao
// publicar link morto de rede. A linha legal mantem o aviso de recompensa.
export const RODAPE = {
  parqueAlt: 'Parque com árvores, um banco, bandeirinhas e um cão e um gato descansando na grama.',
  frase: 'A comunidade de quem ama pet',
  apoio: 'Gratuita, segura e aberta a qualquer tutor.',
  colunas: [
    {
      titulo: 'Bichu',
      links: [
        { href: '/sobre', texto: 'Sobre' },
        { href: '/recursos', texto: 'Recursos' },
        { href: '/estabelecimentos', texto: 'Para estabelecimentos' },
        { href: '/contato', texto: 'Contato' },
      ],
    },
    {
      titulo: 'Confiança',
      links: [
        { href: '/termos', texto: 'Termos de uso' },
        { href: '/privacidade', texto: 'Privacidade' },
        { href: '/contato', texto: 'Denunciar um problema' },
      ],
    },
  ],
  socialTitulo: 'Siga o Bichu',
  instagramRotulo: `Instagram do Bichu, ${CONTATO.instagram.usuario} (abre em nova aba)`,
  legal: '© 2026 Bichu. Nunca pague recompensa por um pet. O Bichu não intermedeia pagamento.',
  assinatura: 'feito por gente que ama pet',
};

export const HOME = {
  titulo: 'Bichu',
  descricao:
    'A comunidade gratuita e segura de quem ama pet: eventos perto de você, indicações de profissionais de confiança e gente do bem para se ajudar no dia a dia.',
  hero: {
    selo: 'Gratuito e aberto a todos os tutores',
    tituloLinha1: 'A comunidade',
    tituloLinha2: 'de quem ama pet',
    lead: 'Um lugar seguro, cheio de gente do bem, para ir a eventos, trocar indicações de profissionais e se ajudar no dia a dia com os pets.',
    manuscrito: 'gente do bem, pet feliz',
    link: { href: '/recursos', texto: 'Conhecer os recursos' },
    familia: 'piquenique',
    alt: 'Quatro amigos sentados juntos com um gato e dois cães.',
  },
  pilares: {
    rotulo: 'O que move o Bichu',
    itens: [
      { icone: 'comunidade', titulo: 'Gente do bem', texto: 'Pessoas reais, com moderação humana' },
      { icone: 'bairro', titulo: 'Aberto a todos', texto: 'Perto de casa ou do outro lado da cidade' },
      { icone: 'proximidade', titulo: 'Eventos pet', texto: 'Passeios, feiras e encontros' },
      { icone: 'encontros', titulo: 'Ajuda mútua', texto: 'Indicações, dicas e uma mão quando precisa' },
    ],
  },
  seguranca: {
    titulo: 'Um lugar seguro',
    texto:
      'Aqui todo mundo tem o mesmo motivo para estar: o carinho pelos animais. Por isso a comunidade é cuidada de perto.',
    familia: 'seguranca',
    alt: 'Vizinho e vizinha sorrindo, cada um com seu cão no colo.',
    itens: [
      'Perfis com e-mail verificado e visíveis só para quem é da comunidade',
      'Moderação feita por pessoas, com denúncia em cada publicação',
      'Seu telefone e seu endereço nunca aparecem',
      'Nenhuma venda de animais, só apoio à adoção responsável',
    ],
  },
  comunidade: {
    titulo: 'O que a comunidade faz',
    lead: 'Um pouco do que acontece no Bichu toda semana.',
    rotulo: 'O que a comunidade faz',
    link: '/recursos',
    itens: [
      { titulo: 'Eventos', texto: 'Passeios em grupo, feiras e encontros para ir com o seu pet.', familia: 'calcada', cor: 'goiaba', alt: 'Três tutores passeando juntos com seus cães.' },
      { titulo: 'Indicações', texto: 'Veterinário, adestrador ou banho e tosa recomendados por quem já foi atendido.', familia: 'veterinaria-il', cor: 'manteiga', alt: 'Veterinária segurando um gato ao lado do tutor.' },
      { titulo: 'Loja', texto: 'Produtos de parceiros com cupom exclusivo para quem é da comunidade.', familia: 'entrega', cor: 'verde', alt: 'Tutor abrindo uma caixa de produtos com o cão e o gato.' },
      { titulo: 'Mural', texto: 'Fotos e histórias do dia a dia compartilhadas com quem você segue.', familia: 'amigas-banco', cor: 'goiaba', alt: 'Amigas rindo no banco do parque com um cãozinho no colo.' },
    ],
  },
  frase: {
    manuscrito: 'Onde quem ama pet se sente em casa.',
    texto: 'Um ambiente cuidado para ser bom de estar, com gente que respeita os animais e as pessoas.',
    chips: [
      { icone: 'coracao', texto: 'Gratuito para tutores' },
      { icone: 'escudo', texto: 'Moderação humana' },
      { icone: 'pessoas', texto: 'Aberto a todos' },
      { icone: 'check', texto: 'Sem venda de animais' },
    ],
    botao: { href: '/sobre', texto: 'Conheça o Bichu' },
    familia: 'abraco',
    alt: 'Tutora abraçando um cão e um gato ao mesmo tempo.',
  },
  estabelecimentos: {
    eyebrow: 'Para estabelecimentos',
    titulo: 'Tem um negócio pet?',
    texto: 'Apareça para quem procura indicação de confiança.',
    botao: { href: '/estabelecimentos', texto: 'Cadastrar meu negócio' },
  },
  baixar: {
    titulo: 'Entre na rede',
    texto: 'Gratuito para iPhone e Android. Em poucos minutos você cadastra seu pet e já faz parte da comunidade.',
    alt: 'Ícone do app Bichu.',
  },
};

export const SOBRE = {
  titulo: 'Sobre',
  descricao: 'O Bichu é a comunidade gratuita e segura de quem ama pet: eventos, indicações de confiança e gente do bem para se ajudar no dia a dia.',
  abertura: {
    eyebrow: 'Sobre o Bichu',
    titulo: 'Feito por quem ama pet',
    paragrafos: [
      'Quem tem pet vive pedindo e dando indicação de veterinário, procurando um evento para o fim de semana, trocando dicas com outros tutores. Faltava um lugar confiável para tudo isso acontecer, longe do barulho das redes sociais comuns.',
      'O Bichu é essa comunidade: gratuita, aberta a qualquer tutor e cuidada para reunir gente do bem. Aqui as pessoas vão a eventos, recomendam profissionais, se ajudam e, de quebra, descobrem que o tutor da rua de baixo é um ótimo vizinho.',
    ],
    manuscrito: 'gente do bem, um motivo em comum',
    familia: 'tres-amigas',
    alt: 'Três amigas com um cão e um gato.',
  },
  crencas: {
    titulo: 'No que acreditamos',
    itens: [
      { icone: 'comunidade', titulo: 'Comunidade segura', texto: 'Pessoas reais, com e-mail verificado e moderação feita por gente.' },
      { icone: 'bairro', titulo: 'Aberto a todos', texto: 'Começa perto de casa, mas ninguém fica de fora: qualquer tutor é bem-vindo, de qualquer lugar.' },
      { icone: 'proximidade', titulo: 'Eventos que unem', texto: 'Passeios, feiras e encontros pet que reúnem a comunidade fora da tela.' },
      { icone: 'encontros', titulo: 'Gente do bem', texto: 'Uma indicação, uma ajuda espontânea, uma presença no evento: cada gesto fortalece a rede.' },
    ],
  },
  compromissos: {
    titulo: 'Nossos compromissos',
    texto: 'Uma rede só funciona quando as pessoas confiam nela.',
    itens: [
      { tom: 'manteiga', icone: 'presente', titulo: 'Gratuito para tutores', texto: 'Cadastrar o pet, participar da comunidade e usar o app não custa nada.' },
      { tom: 'verde', icone: 'cadeado', titulo: 'Privacidade de verdade', texto: 'Seu perfil é visto só por quem está na rede, e seu telefone nunca aparece.' },
      { tom: 'goiaba', icone: 'escudo-check', titulo: 'Moderação feita por pessoas', texto: 'Qualquer publicação pode ser denunciada, e nossa equipe revisa cada caso.' },
      { tom: 'carmim', icone: 'coracao', titulo: 'Bem-estar animal acima de tudo', texto: 'A plataforma não intermedeia venda de animais e apoia quem trabalha com adoção responsável.' },
    ],
  },
  cta: {
    titulo: 'Vamos conversar?',
    texto: 'Imprensa, parcerias, ONGs ou uma ideia nova: estamos ouvindo.',
    botao: { href: '/contato', texto: 'Falar com o Bichu' },
  },
};

// Loja parceira (pedido do cliente, 22/12/2026): o link sai na seção Loja de
// /recursos, em nova aba. Host e caminho separados pela mesma regra do
// Instagram e do Google Play em `comum.ts` (portão de portabilidade).
const LOJA_PARCEIRA_HOST = 'petz.com.br';
const LOJA_PARCEIRA_CAMINHO = '/parceiro/BICHU';

export const RECURSOS = {
  titulo: 'Recursos',
  descricao: 'Tudo num app só: perfil do pet com tag NFC, eventos e indicações da Rede, Mural, Loja com cupom e conversas entre tutores.',
  topo: {
    eyebrow: 'Recursos',
    titulo: 'Tudo num app só',
    lead: 'Cinco seções, cada uma cuidando de uma parte da vida com pet. Escolha uma para ver o que dá para fazer.',
  },
  secoes: [
    { id: 'pets', nome: 'Pets', fundo: 'verde', chamada: 'O perfil do seu pet', texto: 'Foto, jeito, cuidados e tudo o que faz dele único, num cadastro ligado à tag com NFC da coleira.', pontos: ['Foto, sinais e microchip num só lugar', 'Tag com NFC: quem encontrar aproxima o celular e sabe a quem avisar', 'Seus contatos protegidos, sempre'], previa: 'pets' },
    { id: 'rede', nome: 'Rede', fundo: 'goiaba', chamada: 'Eventos e contatos de confiança', texto: 'Duas abas: Eventos, com os próximos encontros, e Comunidade, com quem atende bem.', pontos: ['Encontros, feiras e mutirões com data e local', 'Veterinários, pet shops, adestradores e ONGs', 'Indicações de tutores que já foram atendidos'], previa: 'rede' },
    { id: 'mural', nome: 'Mural', fundo: 'manteiga', chamada: 'O dia a dia da sua turma', texto: 'A linha do tempo com as publicações de quem você segue, das fotos do passeio ao recado do evento.', pontos: ['Textos curtos, de até 280 caracteres, com foto', 'Fotos dos encontros compartilhadas por quem foi', 'Denúncia em cada publicação, revisada pela equipe'], previa: 'mural' },
    { id: 'loja', nome: 'Loja', fundo: 'carmim', chamada: 'Vantagens de quem é da rede', texto: 'Uma seleção de produtos com link direto para a loja do parceiro e cupom exclusivo Bichu.', pontos: ['Cupom de desconto para membros da rede', 'Preço com data de consulta, para você saber se está atualizado', 'Compra feita direto no site do parceiro'], link: { href: `https://${LOJA_PARCEIRA_HOST}${LOJA_PARCEIRA_CAMINHO}`, texto: 'Ver a loja parceira' }, previa: 'loja' },
    { id: 'auau', nome: 'Mensagens', fundo: 'verde', chamada: 'Conversa entre tutores', texto: 'O canal para combinar um passeio, continuar a conversa do evento ou pedir uma dica a quem já passou pelo mesmo.', pontos: ['Mensagens entre membros da rede', 'Sem precisar trocar telefone', 'Conversas privadas, visíveis só para os participantes'], previa: 'auau' },
  ],
  eventosTitulo: { eyebrow: 'Rede · Eventos', titulo: 'Próximos eventos', link: { href: '/#baixar', texto: 'Ver agenda completa no app' } },
  // Dados prontos para virem da agenda da Rede (3 próximos eventos públicos).
  eventos: [
    { dia: 'sáb', num: '12', mes: 'dez', tom: 'goiaba', selo: 'Gratuito', nome: 'Piquenique pet no parque', local: 'Parque Ibirapuera · 10h' },
    { dia: 'dom', num: '13', mes: 'dez', tom: 'manteiga', selo: 'Aberto ao público', nome: 'Feira de adoção responsável', local: 'Praça Benedito Calixto · 9h às 15h' },
    { dia: 'sáb', num: '19', mes: 'dez', tom: 'verde', selo: 'Gratuito', nome: 'Aula aberta de adestramento', local: 'Parque Villa-Lobos · 9h30' },
  ],
  eventosNota: 'Exemplo ilustrativo. No site publicado, os três próximos eventos públicos vêm da agenda da Rede.',
  faq: {
    titulo: 'Dúvidas comuns',
    familia: 'atendente',
    alt: 'Cão com fone de atendente sorrindo em frente ao notebook.',
    balao: 'Posso ajudar?',
    itens: [
      { p: 'O Bichu é gratuito mesmo?', r: 'Sim. Para tutores, todos os recursos do app são gratuitos: cadastro do pet, Rede, Mural e conversas.' },
      { p: 'Preciso morar perto de outros tutores?', r: 'Não. O app mostra primeiro o que está perto de você, mas qualquer pessoa pode ir aos eventos, seguir tutores e conversar com quem quiser.' },
      { p: 'Quem encontra meu pet precisa ter o app?', r: 'Não. Basta aproximar o celular da tag com NFC, sem instalar nada. A página do pet abre no navegador e o aviso chega para você.' },
      { p: 'Como vocês escolhem os profissionais da Rede?', r: 'Cada cadastro passa por revisão da equipe antes de aparecer. Depois disso, quem dá o tom são as indicações de quem foi atendido.' },
      { p: 'Onde consigo a tag com NFC?', r: 'As primeiras mil tags são gratuitas. No lote seguinte, também limitado a mil unidades, a tag passa a ter um valor simbólico. Nos dois casos você escolhe como recebe: retira sem pagar frete ou recebe em qualquer lugar do Brasil pagando só o envio.' },
    ],
  },
  ctaTurma: 'Sua turma já está lá',
};

export const ESTABELECIMENTOS = {
  titulo: 'Para estabelecimentos',
  descricao: 'Clínicas, pet shops, banho e tosa, adestradores, creches e hotéis para pets, passeadores e ONGs aparecem na Rede do Bichu com indicações de quem já foi atendido.',
  hero: {
    eyebrow: 'Para estabelecimentos',
    titulo: 'Indicado por quem confia',
    texto: 'Clínicas, pet shops, banho e tosa, adestradores, creches e hotéis para pets, passeadores e ONGs aparecem na Rede do Bichu com as indicações de quem já foi atendido.',
    familia: 'petshop',
    alt: 'Dona de pet shop recebendo uma cliente e seu cão no balcão.',
    botaoPrimario: { href: '#cadastro', texto: 'Quero cadastrar meu negócio' },
    botaoSecundario: { href: '#como', texto: 'Como funciona' },
    cartao: { nome: 'Pet Shop Amigo Fiel', tipo: 'Pet shop e banho', selo: 'Indicado por tutores' },
  },
  beneficios: {
    titulo: 'Onde a escolha acontece',
    itens: [
      { tom: 'verde', titulo: 'Perfil na Rede', texto: 'Endereço, horários, serviços, fotos e link para o seu site, para quem procura um serviço de confiança.' },
      { tom: 'manteiga', titulo: 'Indicações reais', texto: 'Tutores atendidos recomendam você para a comunidade, com reputação construída por gente real.' },
      { tom: 'goiaba', titulo: 'Eventos e Loja', texto: 'Divulgue seus encontros na agenda da Rede e ofereça produtos na Loja com o cupom Bichu.' },
    ],
  },
  indicadosTitulo: { eyebrow: 'Rede · Comunidade', titulo: 'Os mais indicados', texto: 'Quem os tutores mais recomendaram nos últimos 30 dias.' },
  // Dados prontos para virem da Rede (3 profissionais mais indicados).
  indicados: [
    { iniciais: 'CA', tom: 'verde', nome: 'Clínica Aurora', tipo: 'Clínica veterinária · Vila Mariana', indicacoes: '86 indicações', quote: '“Atenderam a Mel num domingo, com toda a calma.”' },
    { iniciais: 'CB', tom: 'goiaba', nome: 'Casa do Bicho', tipo: 'Creche e hotel para pets · Lapa', indicacoes: '64 indicações', quote: '“O Theo volta da creche cansado e feliz.”' },
    { iniciais: 'AB', tom: 'manteiga', nome: 'Adestra Bem', tipo: 'Adestramento · Pinheiros', indicacoes: '51 indicações', quote: '“Em três aulas a Nina parou de puxar a guia.”' },
  ],
  indicadosNota: 'Nomes e números ilustrativos. No site publicado, os três profissionais mais indicados vêm da Rede.',
  como: {
    titulo: 'Como entrar',
    texto: 'Três passos entre o seu cadastro e o primeiro tutor chegando por indicação.',
    passos: [
      { num: '1', titulo: 'Envie seus dados', texto: 'Nome, endereço, serviços e site. Leva poucos minutos.' },
      { num: '2', titulo: 'A equipe revisa', texto: 'Conferimos cada informação antes de publicar, para manter a Rede confiável.' },
      { num: '3', titulo: 'Você aparece na Rede', texto: 'Tutores encontram seu perfil, visitam e começam a indicar.' },
    ],
  },
  cadastro: {
    titulo: 'Cadastre seu negócio',
    texto: 'Respondemos por e-mail com os próximos passos e as condições para estabelecimentos.',
    // Tipos de negócio: os 10 valores de `ProfessionalKind` do contrato.
    tipos: [
      { v: 'clinic', rotulo: 'Clínica veterinária' },
      { v: 'hospital', rotulo: 'Hospital veterinário' },
      { v: 'vet', rotulo: 'Veterinário(a)' },
      { v: 'store', rotulo: 'Pet shop ou loja' },
      { v: 'groomer', rotulo: 'Banho e tosa' },
      { v: 'trainer', rotulo: 'Adestramento' },
      { v: 'daycare', rotulo: 'Creche para pets' },
      { v: 'boarding', rotulo: 'Hotel para pets' },
      { v: 'walker', rotulo: 'Passeador(a)' },
      { v: 'sitter', rotulo: 'Pet sitter ou cuidador(a)' },
    ] as const,
    // Tipo de contato público: os dois valores de `EstablishmentInterestContact.kind`.
    contatoTipos: [
      { v: 'website', rotulo: 'Site' },
      { v: 'instagram', rotulo: 'Instagram' },
    ] as const,
    enviado: { titulo: 'Recebemos seu cadastro', texto: 'Em breve você recebe um e-mail com a revisão e os próximos passos.', botao: 'Cadastrar outra unidade' },
  },
};

export const CONTATO_PAGINA = {
  titulo: 'Contato',
  descricao: 'Fale com a gente: dúvida, parceria, imprensa ou uma ideia. Uma pessoa da equipe lê cada mensagem.',
  eyebrow: 'Contato',
  tituloH1: 'Fale com a gente',
  texto: 'Dúvida, parceria, imprensa ou uma ideia. Uma pessoa da equipe lê cada mensagem.',
  familia: 'casa',
  alt: 'Tutora no sofá mandando mensagem com um gato no colo e um cão aos pés.',
  canais: [
    { tom: 'goiaba', icone: 'email', rotulo: 'E-mail', valor: 'oi@bichu.app', href: 'mailto:oi@bichu.app' },
    { tom: 'manteiga', icone: 'instagram', rotulo: 'Instagram', valor: CONTATO.instagram.usuario, href: CONTATO.instagram.url },
    { tom: 'verde', icone: 'imprensa', rotulo: 'Imprensa', valor: 'oi@bichu.app', href: 'mailto:oi@bichu.app' },
  ],
  // Motivos do contato: os 8 valores de `ContactReason` do contrato (pedido do
  // cliente em 28/11: "campo de motivo com as principais sugestões de contato").
  motivos: [
    { v: 'lost_pet', rotulo: 'Perdi meu pet' },
    { v: 'found_pet', rotulo: 'Encontrei um pet' },
    { v: 'collar_tag', rotulo: 'Tag com NFC' },
    { v: 'account_access', rotulo: 'Acesso à conta' },
    { v: 'professional_interest', rotulo: 'Sou estabelecimento' },
    { v: 'report_something', rotulo: 'Denunciar um problema' },
    { v: 'privacy_data', rotulo: 'Privacidade e dados' },
    { v: 'other', rotulo: 'Outro assunto' },
  ] as const,
  enviado: { titulo: 'Mensagem recebida', texto: 'Obrigado por escrever. Respondemos no e-mail que você informou em até 2 dias úteis.', botao: 'Enviar outra mensagem' },
  cta: {
    titulo: 'Organiza encontros pet?',
    texto: 'Divulgue na Rede do Bichu e receba tutores que gostam do mesmo que você.',
    botao: { href: '/estabelecimentos', texto: 'Quero divulgar' },
  },
};

/**
 * Os dois textos do desafio anti-robo dos formularios publicos (ADR-0034
 * emenda 1). Os dois dizem que nada saiu, por que, o que fazer, e a saida que
 * nao depende do Google: o e-mail. O que a pessoa escreveu fica na tela nos
 * dois casos (o primeiro nem navega; o segundo volta preenchido).
 */
export const DESAFIO_DO_FORMULARIO = {
  /** No navegador: o script do Google nao carregou, ou nao respondeu. */
  scriptNaoCarregou: (email: string) =>
    `Não conseguimos carregar a verificação anti-robô do Google, e sem ela o envio não sai. Se você usa bloqueador de anúncios ou de rastreamento, libere este site e tente de novo, ou escreva para ${email}. O que você escreveu continua aqui.`,
  /** No servidor: a API respondeu `captcha-rejected` (sem token, ou nota baixa). */
  naoConfirmado: (email: string) =>
    `Não conseguimos confirmar que foi uma pessoa que enviou, e nada foi enviado. Confira se o JavaScript está ligado e se nenhum bloqueador impede a verificação do Google, e tente de novo. Se continuar, escreva para ${email}.`,
} as const;
