// Qual resposta DO CONTRATO o mock devolve para cada codigo ou token.
// Nada aqui e corpo escrito a mao: `exemplo` e o nome de um `example` de
// api/openapi.yaml, `slug` e um tipo de `x-problem-types`, e `sobrescrever` so
// aceita campo que existe no schema da resposta (o mock confere na subida).
//
// Os codigos tem 16 caracteres, como o contrato define (TagCode).

export const CODIGOS = {
  perdido: '7K3M9QXA2HPV4R8T',
  semFoto: 'SEMF0T0NA0PERD1D',
  jaAvisou: 'JAAV1S0U00000000',
  malformado: '7K3M-9QXA-2HPV-4R',
  inexistente: 'NA0EX1STE0000000',
  desativada: 'DESAT1VADA000000',
  muitasTentativas: 'MU1TASTENTAT1VAS',
  lento: 'LENT0000000000AB',
  foraDoAr: 'F0RAD0AR00000000',
  tipoInesperado: 'T1P01NESPERAD000',
  avisoLento: 'AV1S0LENT0000000',
  avisoNoLimite: 'AV1S0L1M1TE00000',
  avisoDesativada: 'AV1S0DESAT1VADA0',
};

export const TOKENS = {
  emailValido: 'token-email-valido-0000000000',
  emailVencido: 'token-email-vencido-000000000',
  emailLento: 'token-email-lento-00000000000',
  emailLimite: 'token-email-limite-0000000000',
  senhaValido: 'token-senha-valido-0000000000',
  senhaVencido: 'token-senha-vencido-000000000',
  senhaLento: 'token-senha-lento-00000000000',
};

/**
 * Os `slug` de encontro que o mock conhece (`eventSlug`: 3 a 30 no contrato).
 *
 * Um por ESTADO RENDERIZADO de `/encontro/{slug}`, e nao um por situacao: as
 * seis situacoes em que a pagina nao mostra encontro desenham **a mesma tela**
 * (emenda 4 do ADR-0017), e medir a mesma tela seis vezes nao mede nada a mais.
 */
export const ENCONTROS = {
  publicado: 'passeio-na-benedito-calixto',
  // Cai na tela unica, como o privado, o cancelado e o encerrado.
  indisponivel: 'encontro-que-nao-existe',
  muitasTentativas: 'encontro-no-limite',
  foraDoAr: 'encontro-fora-do-ar',
  lento: 'encontro-lento',
  tipoInesperado: 'encontro-tipo-inesperado',
};

/**
 * Os `shareToken` de caso de pet perdido que o mock conhece (`ShareToken`: 20 a
 * 128 no contrato), um por estado de `/p/{shareToken}`. `curto` fica FORA da
 * faixa de proposito: e o 400 `validation-failed` que a API responde antes do
 * manipulador, e a pagina o trata como o encerrado.
 */
export const CASOS = {
  aberto: 'caso-aberto-do-thor-00000000',
  semFoto: 'caso-sem-foto-nem-regiao-0000',
  reencontrado: 'caso-reencontrado-0000000000',
  encerrado: 'caso-encerrado-000000000000',
  curto: 'curto',
  muitasTentativas: 'caso-no-limite-0000000000000',
  foraDoAr: 'caso-fora-do-ar-000000000000',
  lento: 'caso-lento-00000000000000000',
  tipoInesperado: 'caso-tipo-inesperado-0000000',
};

// O desafio anti-robo dos formularios publicos (ADR-0034 emenda 1). O mock faz
// o que a API faz: `X-Captcha-Token` ausente ou vazio responde `captcha-rejected`,
// e este token tambem (e o "nota baixa" do provedor, para o teste com script).
export const DESAFIO = {
  recusado: 'token-que-o-provedor-reprova-000000',
};

export const SENHAS = {
  vazada: 'senha-que-vazou-1234',
  parecida: 'nome-do-tutor-12345',
  lenta: 'senha-que-demora-123',
  perdida: 'senha-cuja-resposta-some',
  boa: 'uma frase que so eu sei',
};

const perdido = { status: 200, exemplo: 'perdido', sobrescrever: { pet: { care_notes: 'É medroso, não corra atrás.' } } };
const avisado = { status: 201, sobrescrever: { pet_display_name: 'Thor', owner_notified: true } };
const LENTO = 3000; // acima dos 2 s de tempo limite do site (ADR-0028, item 3)
const casoAberto = {
  share_token: CASOS.aberto,
  pet_display_name: 'Thor',
  species: 'dog',
  breed_label: 'SRD',
  size: 'M',
  primary_color: 'caramelo',
  lost_since: '2026-12-16T18:00:00Z',
  area_label: 'Pinheiros, São Paulo',
  photo_url: 'https://img.dominio-a-definir.com.br/p/thor/card.webp',
  description: 'Saiu pelo portão aberto perto da praça. Usa coleira vermelha.',
  care_notes: 'É medroso, não corra atrás.',
  found_by_community: false,
  can_report_sighting: true,
};

export const CENARIOS = {
  resolveTagCode: {
    [CODIGOS.perdido]: perdido,
    [CODIGOS.semFoto]: { status: 200, exemplo: 'perdido', sobrescrever: { pet: { photo_url: null, care_notes: 'É medroso, não corra atrás.' }, lost: { is_lost: false, since: null } } },
    [CODIGOS.jaAvisou]: { status: 200, exemplo: 'perdido', sobrescrever: { already_notified: true } },
    [CODIGOS.malformado]: { slug: 'tag-code-malformed' },
    [CODIGOS.inexistente]: { slug: 'tag-code-not-found' },
    [CODIGOS.desativada]: { slug: 'tag-revoked', exemplo: 'revogada' },
    [CODIGOS.muitasTentativas]: { slug: 'rate-limited', cabecalhos: { 'Retry-After': '600' } },
    [CODIGOS.lento]: { ...perdido, atrasoMs: LENTO },
    [CODIGOS.foraDoAr]: { slug: 'internal' },
    [CODIGOS.tipoInesperado]: { slug: 'forbidden', foraDaOperacao: true },
    [CODIGOS.avisoLento]: perdido,
    [CODIGOS.avisoNoLimite]: perdido,
    [CODIGOS.avisoDesativada]: perdido,
  },
  createFoundReportFromTag: {
    '*': avisado,
    [CODIGOS.avisoLento]: { ...avisado, atrasoMs: LENTO },
    [CODIGOS.avisoNoLimite]: { slug: 'rate-limited', cabecalhos: { 'Retry-After': '3600' } },
    [CODIGOS.avisoDesativada]: { slug: 'tag-revoked' },
    [CODIGOS.malformado]: { slug: 'tag-code-malformed' },
  },
  // O enriquecimento do aviso, que e por onde o contato de quem achou chega ao
  // tutor (decisao do cliente, 03/11/2026). A chave do mock e `''` aqui -- a
  // operacao nao tem parametro de caminho --, entao `'*'` e o cenario de todas.
  //
  // `contact_shared_at` e o que a tela le para dizer a verdade sobre o contato
  // em vez de afirmar sucesso por otimismo.
  enrichFinderFoundReport: {
    '*': {
      status: 200,
      sobrescrever: { pet_display_name: 'Thor', contact_shared_at: '2026-11-03T18:00:00Z' },
    },
  },
  confirmEmailVerification: {
    [TOKENS.emailValido]: { status: 200 },
    [TOKENS.emailVencido]: { slug: 'verification-token-expired' },
    [TOKENS.emailLento]: { status: 200, atrasoMs: LENTO },
    [TOKENS.emailLimite]: { slug: 'rate-limited', foraDaOperacao: true, cabecalhos: { 'Retry-After': '120' } },
  },
  checkPasswordResetToken: {
    [TOKENS.senhaValido]: { status: 200 },
    [TOKENS.senhaVencido]: { slug: 'verification-token-expired' },
    [TOKENS.senhaLento]: { status: 200, atrasoMs: LENTO },
  },
  getNetworkEvent: {
    [ENCONTROS.publicado]: {
      status: 200,
      sobrescrever: {
        title: 'Passeio matinal na Benedito Calixto',
        summary: 'Volta tranquila pela praça, com parada na sombra.',
        place: { place_name: 'Praça Benedito Calixto', neighborhood: 'Pinheiros', city: 'São Paulo', state: 'SP' },
        status: 'upcoming',
        amenities: ['shade', 'benches', 'dog_water_fountain'],
        bring_items: ['water', 'water_bowl', 'leash', 'poop_bags'],
        // **COM QUEBRA DE LINHA DE VERDADE, e as tres linhas sao o ponto.**
        // O cliente pediu em 22/10/2026 que as observacoes aceitem quebra de
        // linha *"para nao deixar as informacoes todas juntas"*. Num `<p>`
        // comum o navegador colapsa `\n` em espaco: as tres frases sairiam
        // numa linha so. O caso de `telas-do-encontro` e o e2e do encontro
        // medem a ALTURA do paragrafo contra a altura de uma linha, e e por
        // isso que este exemplo precisa de mais de uma.
        notes: 'Chegue 10 minutos antes.\nLeve agua para o seu cachorro.\nSe chover forte, fica para o sabado seguinte.',
      },
    },
    // `not-found` e o que o contrato responde para `slug` inexistente,
    // `pending_review` e `removed` -- os tres com o mesmo corpo.
    [ENCONTROS.indisponivel]: { slug: 'not-found' },
    [ENCONTROS.muitasTentativas]: { slug: 'rate-limited', cabecalhos: { 'Retry-After': '600' } },
    [ENCONTROS.foraDoAr]: { slug: 'internal' },
    [ENCONTROS.lento]: { status: 200, atrasoMs: LENTO },
    [ENCONTROS.tipoInesperado]: { slug: 'forbidden', foraDaOperacao: true },
  },
  // A PAGINA PUBLICA DO CASO, `/p/{shareToken}` (18/12/2026). O corpo do
  // aberto e sintetizado do schema `PublicLostCase` e sobrescrito so com campo
  // que ele declara; o reencontrado e o encerrado sao os dois `example` do 410
  // (`LostCaseClosedOrReunited`).
  getPublicLostCase: {
    [CASOS.aberto]: { status: 200, sobrescrever: casoAberto },
    [CASOS.semFoto]: {
      status: 200,
      sobrescrever: { ...casoAberto, photo_url: null, area_label: null, description: null, care_notes: null },
    },
    [CASOS.reencontrado]: { slug: 'lost-case-reunited', exemplo: 'reencontrado' },
    [CASOS.encerrado]: { slug: 'lost-case-closed', exemplo: 'encerrado' },
    [CASOS.curto]: { slug: 'validation-failed' },
    [CASOS.muitasTentativas]: { slug: 'rate-limited', cabecalhos: { 'Retry-After': '600' } },
    [CASOS.foraDoAr]: { slug: 'internal' },
    [CASOS.lento]: { status: 200, sobrescrever: casoAberto, atrasoMs: LENTO },
    [CASOS.tipoInesperado]: { slug: 'forbidden', foraDaOperacao: true },
  },
  // A AGENDA DA PAGINA DE COMUNIDADE (`/comunidade`, 28/11/2026).
  //
  // Chave `'*'`: a operacao nao tem parametro de caminho, entao a chave que o
  // mock monta e `''` e o cenario de todas as chamadas e este. O recorte que a
  // pagina pede (`when=upcoming&admission=free&visibility=public&limit=3`) nao
  // entra na chave, e por isso a suite de ponta a ponta exercita UM estado por
  // execucao: o cheio, que e o que tem cartao, imagem, link e contraste para
  // medir. O estado VAZIO e o que o `node:test` cobre, em
  // `tests/unidade/blocos-da-comunidade.test.ts`, chamando `blocoDaAgenda` com
  // uma pagina sem itens.
  //
  // `items` e escrito aqui porque o contrato nao tem `example` para
  // `NetworkEventPage`, e o que o mock sintetiza do schema e uma pagina VAZIA
  // (`type: array` sintetiza `[]`). Os tres tem a forma de
  // `NetworkEventPublic`, na ordem `proximos` (data crescente), e cada um
  // exercita um ramo da pagina: o primeiro e `happening` e tem `alt_text`
  // IGUAL ao titulo (cobre a linha de "acontecendo agora" e o `alt` vazio por
  // repeticao, que e o caso de todo encontro da homologacao hoje); o segundo
  // tem capa com `alt_text` proprio; o terceiro nao tem capa nem `ends_at`, e
  // cobre o cartao sem imagem e a frase "a partir das".
  //
  // `status` e CALCULADO NO SERVIDOR (o contrato diz isso com estas letras), e
  // aqui o mock so o declara: o rotulo nao precisa concordar com o relogio de
  // quem roda a suite, e e exatamente por isso que o site nunca o recalcula.
  listNetworkEvents: {
    '*': {
      status: 200,
      sobrescrever: {
        items: [
          {
            slug: 'natal-encantado-no-paco',
            title: 'Natal Encantado no Paço',
            summary: 'Shows e atrações gratuitas no estacionamento do Paço, com os pets.',
            place: { place_name: 'Estacionamento do Paço Municipal', neighborhood: 'Centro', city: 'Santo André', state: 'SP' },
            starts_at: '2026-12-04T21:00:00.000Z',
            ends_at: '2026-12-07T01:00:00.000Z',
            time_zone: 'America/Sao_Paulo',
            status: 'happening',
            visibility: 'public',
            cover_image_url: 'https://img.dominio-a-definir.com.br/events/card/paco.jpeg',
            cover_banner_url: null,
            images: [{ url: 'https://img.dominio-a-definir.com.br/events/card/paco.jpeg', thumb_url: null, alt_text: 'Natal Encantado no Paço' }],
            admission: { kind: 'free', price: null },
            accepted_sizes: ['P', 'M', 'G', 'GG'],
            dog_age: 'any',
            vaccination_required: false,
            fenced_off_leash_area: false,
            amenities: ['shade'],
            bring_items: ['water', 'leash', 'poop_bags'],
            notes: null,
            ticket_url: null,
            instagram_handle: null,
            instagram_url: null,
            origin: 'admin',
          },
          {
            slug: 'passeio-na-benedito-calixto',
            title: 'Passeio matinal na Benedito Calixto',
            summary: 'Volta tranquila pela praça, com parada na sombra.',
            place: { place_name: 'Praça Benedito Calixto', neighborhood: 'Pinheiros', city: 'São Paulo', state: 'SP' },
            starts_at: '2026-12-05T12:00:00.000Z',
            ends_at: '2026-12-05T14:00:00.000Z',
            time_zone: 'America/Sao_Paulo',
            status: 'upcoming',
            visibility: 'public',
            cover_image_url: 'https://img.dominio-a-definir.com.br/events/card/benedito.jpeg',
            cover_banner_url: null,
            images: [{ url: 'https://img.dominio-a-definir.com.br/events/card/benedito.jpeg', thumb_url: null, alt_text: 'Cachorros na praça, debaixo das árvores.' }],
            admission: { kind: 'free', price: null },
            accepted_sizes: ['P', 'M', 'G', 'GG'],
            dog_age: 'any',
            vaccination_required: false,
            fenced_off_leash_area: false,
            amenities: ['shade', 'benches'],
            bring_items: ['water', 'leash', 'poop_bags'],
            notes: null,
            ticket_url: null,
            instagram_handle: null,
            instagram_url: null,
            origin: 'admin',
          },
          {
            slug: 'feira-de-adocao-no-ipiranga',
            title: 'Feira de adoção no Ipiranga',
            summary: 'Feira de adoção com a comunidade do bairro, em frente ao museu.',
            place: { place_name: 'Em frente ao Museu do Ipiranga', neighborhood: 'Ipiranga', city: 'São Paulo', state: 'SP' },
            starts_at: '2026-12-06T13:00:00.000Z',
            ends_at: null,
            time_zone: 'America/Sao_Paulo',
            status: 'upcoming',
            visibility: 'public',
            cover_image_url: null,
            cover_banner_url: null,
            images: [],
            admission: { kind: 'free', price: null },
            accepted_sizes: ['P', 'M'],
            dog_age: 'any',
            vaccination_required: true,
            fenced_off_leash_area: false,
            amenities: [],
            bring_items: ['water', 'leash'],
            notes: null,
            ticket_url: null,
            instagram_handle: null,
            instagram_url: null,
            origin: 'community',
          },
        ],
        page: 1,
        limit: 3,
        total: 15,
        effective_sort: 'proximos',
        effective_when: 'upcoming',
        applied_filters: { admission: 'free', visibility: 'public' },
      },
    },
  },
  // Os dois formulários públicos do site (06/12/2026). Sem parâmetro de
  // caminho: a chave do mock é `''`, então `'*'` é o cenário de todas as
  // chamadas. 202 com o recibo `PublicFormReceipt` (o corpo é sintetizado do
  // schema; a tela só precisa saber que deu certo).
  submitContactMessage: {
    '*': { status: 202 },
  },
  submitEstablishmentInterest: {
    '*': { status: 202 },
  },
  confirmPasswordReset: {
    [`${TOKENS.senhaValido}|${SENHAS.vazada}`]: { slug: 'weak-password', sobrescrever: { errors: [{ field: 'new_password', code: 'breached' }] } },
    [`${TOKENS.senhaValido}|${SENHAS.parecida}`]: { slug: 'weak-password', sobrescrever: { errors: [{ field: 'new_password', code: 'similar_to_identity' }] } },
    // 3 s: passa do limite das leituras (2 s) e fica longe do limite proprio de
    // salvar a senha. A API salva devagar e a pagina TEM de esperar e dizer que
    // salvou: com o limite de 2 s ela dizia "sua senha nao foi alterada" de uma
    // senha que tinha sido alterada.
    [`${TOKENS.senhaValido}|${SENHAS.lenta}`]: { status: 204, atrasoMs: LENTO },
    // A API salvou (204) e a resposta nao chegou ao site: o mock registra o
    // pedido e derruba a conexao. A pagina nao sabe se salvou, e e isso que diz.
    [`${TOKENS.senhaValido}|${SENHAS.perdida}`]: { status: 204, derrubar: true },
    [TOKENS.senhaValido]: { status: 204 },
    [TOKENS.senhaVencido]: { slug: 'verification-token-expired' },
  },
};
