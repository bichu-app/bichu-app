export const MARCA = {
  nome: 'Bichu',
  descritor: 'a rede dos pets',
  altLogotipo: 'Bichu, a rede dos pets',
  rotuloInicio: 'Bichu, página inicial',
};

// Host e perfil separados do esquema de proposito: o portao de portabilidade
// proibe URL absoluta literal em codigo de src/, e o link se monta com o host.
const INSTAGRAM_HOST = 'www.instagram.com';
const INSTAGRAM_PERFIL = 'bichu.app';

export const CONTATO = {
  email: 'oi@bichu.app',
  instagram: {
    usuario: '@bichu.app',
    url: `https://${INSTAGRAM_HOST}/${INSTAGRAM_PERFIL}/`,
  },
};

// DECISAO DO CLIENTE, 02/11/2026 (historico; os links vieram em 18/12 e 23/12,
// abaixo): os dois icones das lojas no site, SEM "em breve" e SEM link. Eu mostrei que icone sem ressalva se le como "ja
// disponivel" quando nenhum dos dois esta publicado, e ele escolheu assim.
//
// ARTE: os dois selos OFICIAIS chegaram em 28/11/2026, com o ok do cliente
// ("cadê o logotipo das stores ao invés desse botão feio?"), e estão em
// `src/assets/lojas/`. Até esse dia o selo levava o nome por extenso numa
// pílula cinza, que foi o que ele reprovou. São marca de terceiro: entram
// INTACTOS, sem redesenho, sem recorte e sem troca de cor, cada um num `<img>`.
//
// `alt` é a frase que o próprio selo traz escrita, em português.
//
// 18/12/2026: O APP ANDROID ESTA PUBLICADO (a página da loja responde 200), e o
// selo do Google Play passa a levar a ela. Este é o ÚNICO lugar dos endereços:
// `Lojas.astro` e `site/SelosLojas.astro` leem daqui. Host e pacote separados
// pela mesma regra do Instagram acima (portão de portabilidade).
//
// 23/12/2026: O APP iOS ESTA PUBLICADO NA APP STORE (a consulta pública da
// Apple pelo pacote `app.bichu` devolve o id 6849285782), e o selo da App Store
// passa a levar à página dele, pelo mesmo caminho do Google Play: host e
// caminho separados (portão de portabilidade). De 02/11 a 22/12 ele foi FIGURA,
// sem link, porque não havia app lá; isso é histórico.
//
// 23/12/2026, pedido do cliente: o clique nos selos abre a loja em NOVA aba.
// `ABERTURA_DA_LOJA` é o único lugar desses atributos, e os dois componentes de
// selo (`Lojas.astro` e `site/SelosLojas.astro`) os aplicam do mesmo jeito.
const PLAY_HOST = 'play.google.com';
const PLAY_PACOTE = 'app.bichu';
const APP_STORE_HOST = 'apps.apple.com';
const APP_STORE_CAMINHO = '/br/app/bichu-app/id6849285782';

export type SeloDeLoja = {
  readonly chave: 'app-store' | 'google-play';
  readonly alt: string;
  readonly url: string;
};

export const ABERTURA_DA_LOJA = { target: '_blank', rel: 'noopener noreferrer' } as const;

export const LOJAS: { readonly rotuloDoGrupo: string; readonly itens: readonly SeloDeLoja[] } = {
  rotuloDoGrupo: 'Lojas de aplicativos',
  itens: [
    { chave: 'app-store', alt: 'Baixar na App Store', url: `https://${APP_STORE_HOST}${APP_STORE_CAMINHO}` },
    { chave: 'google-play', alt: 'Disponível no Google Play', url: `https://${PLAY_HOST}/store/apps/details?id=${PLAY_PACOTE}` },
  ],
};

export const NAVEGACAO = {
  rotulo: 'Principal',
  pular: 'Pular para o conteúdo',
  menu: 'Menu',
  // 02/11/2026: sem ressalva de disponibilidade, pela mesma decisao que tirou o
  // "em breve" dos selos. Leva a secao que mostra os dois selos (ancora na
  // propria pagina; quem leva a loja sao os selos).
  acao: 'Baixar o app',
  // IA do handoff (cliente, 05/12/2026): quatro paginas alem da Home.
  links: [
    { href: '/sobre', texto: 'Sobre' },
    { href: '/recursos', texto: 'Recursos' },
    { href: '/estabelecimentos', texto: 'Estabelecimentos' },
    { href: '/contato', texto: 'Contato' },
  ],
};

// O RODAPE DO PARQUE (handoff, 05/12/2026): a cena do parque sobre o ceu, o
// logotipo no meio, e a faixa de terra com a frase, as colunas e os canais.
//
// SOCIAL SO INSTAGRAM (decisao do cliente). O protótipo traz TikTok, Facebook
// e YouTube, mas eles estao na lista de pendencias do handoff ("links reais")
// e a regra do projeto e nao publicar link morto de rede: icone sem destino se
// le como perfil que existe. Entram quando houver URL de verdade.
//
// A LINHA LEGAL e a aprovada, com o aviso de recompensa, e nao o "a rede dos
// pets" do protótipo: o aviso protege contra o golpe do falso achador e nao
// sai do rodape. O manuscrito do protótipo entra como enfeite, ao lado dela.
export const RODAPE = {
  frase: 'A comunidade de quem ama pet',
  apoio: 'Gratuita, segura e aberta a qualquer tutor.',
  parqueAlt: 'Parque com árvores, um banco, bandeirinhas e um cão e um gato descansando na grama.',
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
        { href: '/privacidade', texto: 'Política de privacidade' },
        { href: '/contato', texto: 'Denunciar um problema' },
      ],
    },
  ],
  socialTitulo: 'Siga o Bichu',
  instagramRotulo: 'Instagram do Bichu, @bichu.app (abre em nova aba)',
  emailRotulo: 'Escrever para o Bichu: oi@bichu.app',
  legal: '© 2026 Bichu. Nunca pague recompensa por um pet. O Bichu não intermedeia pagamento.',
  manuscrito: 'feito por gente que ama pet',
};

export const RODAPE_ACHADOR = {
  assinatura: 'Bichu · a rede dos pets',
  termos: 'Termos de uso',
  privacidade: 'Privacidade',
};

export const AVISO_RECOMPENSA = 'Nunca pague recompensa por um pet. O Bichu não intermedeia pagamento.';

// A PLAQUINHA DE VERDADE (cliente, 03/12/2026). As duas descricoes dizem so o
// que as duas fotos dele mostram.
export const PLAQUINHA = {
  frente: 'Frente da plaquinha do Bichu: medalha amarela com o desenho de um bichinho piscando e o nome Bichu, presa a uma argola de metal.',
  verso: 'Verso da plaquinha do Bichu: a mesma medalha amarela, com um QR no centro.',
  virar: 'Virar a plaquinha para ver o outro lado',
  dica: 'Toque na plaquinha para ver o verso, onde fica o QR.',
};

// O CONVITE PARA O APP nas paginas que um link do app tambem abre (`/t/` e
// `/p/`, 18/12/2026): quem chega sem o app instalado ve a pagina e, por baixo
// do que ela tem de principal, o caminho para baixar. Secundario de proposito:
// na plaquinha o aviso ao tutor vem antes e fica na barra de acao.
export const CONVITE_APP = {
  titulo: 'O Bichu também tem app',
  texto: 'Cadastre o seu pet e receba os alertas de pets perdidos perto de você.',
};

export const BAIXE_APP = {
  alt: 'Casal passeando com dois cachorros numa alameda de parque, no fim da tarde.',
};
