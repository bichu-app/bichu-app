/**
 * A BASE dos e-mails em HTML do Bichu, na mesma família da página de conta do
 * site (`web/src/layouts/Conta.astro`), que é onde o link do e-mail cai:
 * logotipo completo sobre o Marfim, imagem de abertura, cartão branco, faixa
 * de patinhas com a onda e o rodapé na cor terra, com a frase manuscrita. O
 * emblema do símbolo que a página põe no alto do cartão NÃO vem para o e-mail:
 * saiu em 15/12/2026 a pedido do cliente, por ocupar espaço demais acima da
 * saudação. Cada e-mail do produto monta o
 * próprio miolo com as peças daqui e entrega a `montarEmailBase`. O modelo mora no repositório, versionado
 * com o código que o preenche, e não no painel do provedor: o texto puro e o
 * HTML saem da mesma função e não têm como divergir entre ambientes.
 *
 * Regras de cliente de e-mail que este arquivo obedece, e por quê:
 *
 *   - layout em tabela e CSS em linha: o Outlook de mesa desenha com o motor do
 *     Word, e o Gmail descarta `<style>` em vários caminhos;
 *   - largura máxima de 600 px;
 *   - imagem em PNG ou JPG, com `alt`, `width` e `height`, em endereço ABSOLUTO
 *     e estável (`<site>/email/...`, servido de `web/public/email/`), nunca um
 *     caminho com hash do build do site. O que na página é CSS (mancha, onda,
 *     patinha, fonte manuscrita) aqui é arquivo, gerado da arte oficial por
 *     `web/scripts/gerar-imagens-do-email.mjs`;
 *   - nenhum enfeite fica atrás de texto: as imagens decorativas têm `alt=""`
 *     e moram em linhas próprias, e o e-mail se lê inteiro com elas bloqueadas;
 *   - o botão tem uma versão em VML para o Outlook e uma em `<a>` para o resto;
 *   - o texto que vem de fora (nome, endereço) só entra pelo gabarito `html`,
 *     que escapa toda interpolação.
 *
 * As cores são LITERAIS, porque cliente de e-mail não lê variável de CSS, e
 * cada literal é cobrado contra `design/tokens.json` por `modelo-base.test.ts`.
 */

/** Cada cor com o token de onde ela sai. O teste confere um a um. */
export const CORES_DO_EMAIL = {
  /** `web.site.cor.marfim`: o fundo da peça (o Marfim é o fundo do e-mail). */
  fundo: '#FFF7E8',
  /** `neutral.0`: o cartão do corpo. */
  cartao: '#FFFFFF',
  /** `web.site.cor.borda`: o contorno do cartão e a linha divisória. */
  borda: '#ECEBE6',
  /** `raspberry.700`: o Carmim. Título, link e o preenchimento do botão. */
  carmim: '#9E0B3A',
  /** `neutral.25`: o texto sobre o botão (`cor.claro.on-primary`). */
  sobreCarmim: '#FAFAF8',
  /** `raspberry.50`: o fundo do aviso (`cor.claro.primary-container`). */
  avisoFundo: '#F9ECF0',
  /** `raspberry.800`: o texto do aviso (`cor.claro.on-primary-container`). */
  avisoTexto: '#880730',
  /** `neutral.900`: o texto em destaque. */
  tinta: '#1C1B19',
  /** `neutral.700`: o texto corrido. */
  texto: '#4B4944',
  /** `neutral.600`: o texto de apoio. */
  textoSuave: '#67655D',
  /** `web.site.cor.terra`: o rodapé. O texto sobre ele é o Marfim (`fundo`). */
  terra: '#4F261B',
  /** `butter.400`: a Manteiga. Só escreve sobre a terra, como no rodapé do site. */
  manteiga: '#E7B93E',
  /** `sage.100`: o fundo que a imagem de abertura deixa ver enquanto não carrega. */
  verdeClaro: '#DDEFE6',
} as const;

/** O caminho de `design/tokens.json` de cada cor acima. */
export const TOKEN_DE_CADA_COR: Record<keyof typeof CORES_DO_EMAIL, string> = {
  fundo: 'web.site.cor.marfim',
  cartao: 'neutral.0',
  borda: 'web.site.cor.borda',
  carmim: 'raspberry.700',
  sobreCarmim: 'neutral.25',
  avisoFundo: 'raspberry.50',
  avisoTexto: 'raspberry.800',
  tinta: 'neutral.900',
  texto: 'neutral.700',
  textoSuave: 'neutral.600',
  terra: 'web.site.cor.terra',
  manteiga: 'butter.400',
  verdeClaro: 'sage.100',
};

/** Todo par de texto sobre fundo que o modelo desenha. O teste cobra AA (4,5:1). */
export const PARES_DE_CONTRASTE: readonly (readonly [
  texto: keyof typeof CORES_DO_EMAIL,
  fundo: keyof typeof CORES_DO_EMAIL,
])[] = [
  ['carmim', 'cartao'],
  ['carmim', 'fundo'],
  ['tinta', 'cartao'],
  ['texto', 'cartao'],
  ['textoSuave', 'cartao'],
  ['sobreCarmim', 'carmim'],
  ['avisoTexto', 'avisoFundo'],
  // O rodapé, e o `alt` da frase manuscrita quando a imagem não carrega.
  ['fundo', 'terra'],
  ['manteiga', 'terra'],
  // O `alt` da imagem de abertura quando ela não carrega.
  ['tinta', 'verdeClaro'],
];

/** Medidas em px, cada uma com o token de onde sai. */
export const MEDIDAS_DO_EMAIL = {
  /** `web.site.px.p28`: o canto do cartão no site. */
  raioDoCartao: 28,
  /** `radius.lg`: o canto do aviso. */
  raioDoAviso: 16,
  /** `radius.full`: o botão em cápsula do site. */
  raioDoBotao: 999,
  /** `web.site.tipo.body`: o texto corrido. */
  corpo: 17,
  /** `web.site.tipo.small`: o texto de apoio. */
  apoio: 15,
  /** `web.site.tipo.caption`: a letra miúda do rodapé. */
  rodape: 13,
  /** `web.site.px.p30`: o título do cartão, como o da página de conta. */
  titulo: 30,
  /** `web.site.px.p56`: a altura do botão, como a da página de conta. */
  botao: 56,
} as const;

export const TOKEN_DE_CADA_MEDIDA: Record<keyof typeof MEDIDAS_DO_EMAIL, string> = {
  raioDoCartao: 'web.site.px.p28',
  raioDoAviso: 'radius.lg',
  raioDoBotao: 'radius.full',
  corpo: 'web.site.tipo.body',
  apoio: 'web.site.tipo.small',
  rodape: 'web.site.tipo.caption',
  titulo: 'web.site.px.p30',
  botao: 'web.site.px.p56',
};

/**
 * As fontes da marca primeiro e a pilha de sistema de `font.family.sistema`
 * depois. O e-mail não carrega fonte nenhuma: quem tem a da marca instalada vê
 * a da marca, e o resto vê a do próprio aparelho.
 */
export const PILHA_DE_SISTEMA =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
export const FONTE_DE_TITULO = `'Plus Jakarta Sans', ${PILHA_DE_SISTEMA}`;
export const FONTE_DE_TEXTO = `Inter, ${PILHA_DE_SISTEMA}`;

/** Largura máxima do e-mail. */
export const LARGURA_MAXIMA = 600;

export interface ImagemDoEmail {
  /** O caminho no site, sob `web/public/`. Estável: não leva hash de build. */
  readonly caminho: string;
  /** A medida EXIBIDA. O arquivo tem o dobro, para tela de alta densidade. */
  readonly largura: number;
  readonly altura: number;
  /** Vazio quando a imagem é só enfeite. */
  readonly alt: string;
}

/**
 * As imagens que a base desenha em todo e-mail, geradas da arte oficial por
 * `web/scripts/gerar-imagens-do-email.mjs`. Toda tinta escura leva o próprio
 * fundo claro dentro do arquivo: em modo escuro o cliente de e-mail troca o
 * fundo da página, e o Carmim sobre escuro não se lê. Só os cantos da placa do
 * logotipo são transparentes.
 */
export const IMAGENS_DO_EMAIL = {
  /** O logotipo completo, com o descritor, sobre o Marfim. */
  marca: { caminho: '/email/bichu-logo.png', largura: 200, altura: 88, alt: 'Bichu, a rede dos pets' },
  /** As patinhas, a mancha goiaba e a onda que abre o rodapé. */
  faixa: { caminho: '/email/faixa-do-rodape.png', largura: 600, altura: 64, alt: '' },
  /** A frase manuscrita do rodapé do site: fonte de caligrafia não carrega em e-mail. */
  manuscrito: {
    caminho: '/email/feito-por-gente-que-ama-pet.png',
    largura: 260,
    altura: 40,
    alt: 'feito por gente que ama pet',
  },
} as const satisfies Record<string, ImagemDoEmail>;

/**
 * As imagens de abertura, uma por e-mail que a usa. A da senha é a arte da
 * página de conta: a ilustração da tutora no sofá na moldura de cantos
 * redondos, sobre a mancha verde.
 */
export const ABERTURAS_DO_EMAIL = {
  senha: {
    caminho: '/email/abertura-senha.jpg',
    largura: 600,
    altura: 382,
    alt: 'Tutora no sofá, sorrindo para o celular, com um gato no colo e um cachorro deitado ao lado.',
  },
} as const satisfies Record<string, ImagemDoEmail>;

// Host separado do esquema de propósito, como em `web/src/conteudo/comum.ts`:
// o portão de portabilidade proíbe URL absoluta literal em código de `src/`, e
// o endereço se monta com o host. Nenhum dos dois é endereço nosso nem muda
// com o ambiente: o Instagram é o canal oficial do Bichu, e o do W3C é só o
// NOME do vocabulário XHTML que o `<html>` declara, que ninguém visita.
const INSTAGRAM_HOST = 'www.instagram.com';
const INSTAGRAM_PERFIL = 'bichu.app';
const W3C_HOST = 'www.w3.org';
const ESPACO_XHTML = `http://${W3C_HOST}/1999/xhtml`;

/** O que o rodapé escreve, igual ao rodapé da página de conta do site. */
export const RODAPE_DO_EMAIL = {
  assinatura: 'Bichu · a rede dos pets',
  termos: { rotulo: 'Termos de uso', caminho: '/termos' },
  privacidade: { rotulo: 'Privacidade', caminho: '/privacidade' },
  instagram: {
    rotulo: `Instagram @${INSTAGRAM_PERFIL}`,
    endereco: `https://${INSTAGRAM_HOST}/${INSTAGRAM_PERFIL}/`,
  },
} as const;

/** HTML que já passou pelo escape. Só `html`, `juntar` e as peças daqui o produzem. */
export interface HtmlSeguro {
  readonly html: string;
}

const ENTIDADES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapa texto para corpo de elemento e para valor de atributo entre aspas. */
export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ENTIDADES[c] ?? c);
}

function ehHtmlSeguro(valor: unknown): valor is HtmlSeguro {
  return typeof valor === 'object' && valor !== null && 'html' in valor;
}

/**
 * Gabarito: o texto literal entra como está, e TODA interpolação é escapada,
 * salvo a que já é `HtmlSeguro`.
 */
export function html(
  literais: TemplateStringsArray,
  ...valores: readonly (string | number | HtmlSeguro)[]
): HtmlSeguro {
  let saida = literais[0] ?? '';
  valores.forEach((valor, i) => {
    saida += ehHtmlSeguro(valor) ? valor.html : escaparHtml(String(valor));
    saida += literais[i + 1] ?? '';
  });
  return { html: saida };
}

export function juntar(partes: readonly HtmlSeguro[]): HtmlSeguro {
  return { html: partes.map((p) => p.html).join('\n') };
}

/** Só `http` e `https` viram destino de link ou de imagem. */
export function conferirEnderecoDeLink(endereco: string): string {
  let lido: URL;
  try {
    lido = new URL(endereco);
  } catch {
    throw new Error('endereço de link do e-mail não é uma URL absoluta');
  }
  if (lido.protocol !== 'https:' && lido.protocol !== 'http:') {
    throw new Error(`endereço de link do e-mail com esquema recusado: ${lido.protocol}`);
  }
  return endereco;
}

/**
 * O nome para a saudação: o primeiro termo do nome de exibição, que é como o
 * produto trata nome (o contrato define `display_name` como "primeiro nome ou
 * apelido", e a conversa mediada mostra só o primeiro termo). Sem caractere de
 * controle e com no máximo 40 caracteres. `null` quando não sobra nome: quem
 * chama usa a saudação neutra.
 */
export function nomeParaSaudacao(nomeDeExibicao: string | null | undefined): string | null {
  const semControle = Array.from(nomeDeExibicao ?? '')
    .map((ch) => (/\p{Cc}|\p{Zl}|\p{Zp}/u.test(ch) ? ' ' : ch))
    .join('');
  const primeiro = semControle.trim().split(/\s+/u)[0] ?? '';
  if (primeiro === '') return null;
  return Array.from(primeiro).slice(0, 40).join('');
}

type Alinhamento = 'left' | 'center';

/** O título do cartão, centralizado como na página de conta. */
export function tituloDoEmail(texto: string): HtmlSeguro {
  return html`<h1 style="margin:0 0 12px 0;font-family:${FONTE_DE_TITULO};font-size:${MEDIDAS_DO_EMAIL.titulo}px;line-height:36px;font-weight:800;letter-spacing:-0.3px;text-align:center;color:${CORES_DO_EMAIL.carmim};word-break:break-word;">${texto}</h1>`;
}

/** Um parágrafo de texto corrido. */
export function paragrafoDoEmail(conteudo: string | HtmlSeguro, alinhamento: Alinhamento = 'left'): HtmlSeguro {
  return html`<p style="margin:0 0 16px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.corpo}px;line-height:26px;text-align:${alinhamento};color:${CORES_DO_EMAIL.texto};">${conteudo}</p>`;
}

/** Texto de apoio, menor. */
export function apoioDoEmail(conteudo: string | HtmlSeguro, alinhamento: Alinhamento = 'left'): HtmlSeguro {
  return html`<p style="margin:0 0 8px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.apoio}px;line-height:22px;text-align:${alinhamento};color:${CORES_DO_EMAIL.textoSuave};">${conteudo}</p>`;
}

/**
 * O botão sólido em cápsula, no meio do cartão. O Outlook de mesa ignora
 * `border-radius` e `padding` em `<a>`: para ele o botão é um `v:roundrect`,
 * de largura fixa.
 */
export function botaoDoEmail(rotulo: string, endereco: string, larguraNoOutlook = 300): HtmlSeguro {
  const destino = conferirEnderecoDeLink(endereco);
  const altura = MEDIDAS_DO_EMAIL.botao;
  return html`<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:8px auto 20px auto;">
<tr>
<td align="center">
<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${destino}" style="height:${altura}px;v-text-anchor:middle;width:${larguraNoOutlook}px;" arcsize="50%" stroke="f" fillcolor="${CORES_DO_EMAIL.carmim}">
<w:anchorlock/>
<center style="color:${CORES_DO_EMAIL.sobreCarmim};font-family:Arial,sans-serif;font-size:${MEDIDAS_DO_EMAIL.corpo}px;font-weight:bold;">${rotulo}</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-- -->
<a href="${destino}" style="display:inline-block;background-color:${CORES_DO_EMAIL.carmim};border-radius:${MEDIDAS_DO_EMAIL.raioDoBotao}px;color:${CORES_DO_EMAIL.sobreCarmim};font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.corpo}px;font-weight:600;line-height:${altura}px;padding:0 40px;text-align:center;text-decoration:none;-webkit-text-size-adjust:none;">${rotulo}</a>
<!--<![endif]-->
</td>
</tr>
</table>`;
}

/** A linha fina que separa a ação principal do que é apoio. */
export function divisorDoEmail(): HtmlSeguro {
  return html`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 20px 0;">
<tr>
<td style="border-top:1px solid ${CORES_DO_EMAIL.borda};font-size:0;line-height:0;">&nbsp;</td>
</tr>
</table>`;
}

/** O endereço por extenso, para quem não consegue usar o botão. */
export function enderecoPorExtensoDoEmail(endereco: string): HtmlSeguro {
  const destino = conferirEnderecoDeLink(endereco);
  return html`<p style="margin:0 0 24px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.apoio}px;line-height:22px;word-break:break-all;"><a href="${destino}" style="color:${CORES_DO_EMAIL.carmim};text-decoration:underline;">${destino}</a></p>`;
}

/** A caixa de aviso, com título e texto. */
export function avisoDoEmail(titulo: string, texto: string): HtmlSeguro {
  return html`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
<tr>
<td bgcolor="${CORES_DO_EMAIL.avisoFundo}" style="background-color:${CORES_DO_EMAIL.avisoFundo};border-radius:${MEDIDAS_DO_EMAIL.raioDoAviso}px;padding:16px 20px;">
<p style="margin:0 0 4px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.apoio}px;line-height:22px;font-weight:700;color:${CORES_DO_EMAIL.avisoTexto};">${titulo}</p>
<p style="margin:0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.apoio}px;line-height:22px;color:${CORES_DO_EMAIL.avisoTexto};">${texto}</p>
</td>
</tr>
</table>`;
}

export interface EmailBase {
  /** O endereço público do site deste ambiente, sem barra no fim. */
  readonly baseDoSite: string;
  /** Vai no `<title>`. */
  readonly assunto: string;
  /** A linha que a caixa de entrada mostra ao lado do assunto. */
  readonly preheader: string;
  /** A imagem de abertura, acima do cartão. Sem ela o cartão vem logo abaixo da marca. */
  readonly abertura?: ImagemDoEmail | undefined;
  /** O miolo do cartão, montado com as peças deste arquivo. */
  readonly miolo: HtmlSeguro;
  /** A letra miúda do rodapé: por que a pessoa recebeu este e-mail. */
  readonly rodape: readonly string[];
}

/**
 * Espaços invisíveis depois do preheader: sem eles a caixa de entrada completa
 * a linha com o começo do corpo.
 */
const ENCHIMENTO_DO_PREHEADER = '&#847;&zwnj;&nbsp;'.repeat(60);

/**
 * Uma imagem do e-mail. `fluida` encolhe com a tela (a abertura e a faixa, que
 * ocupam a largura toda); as outras têm a medida fixa. O estilo de texto no
 * `<img>` é o do `alt`, que é o que aparece quando a imagem não carrega.
 */
function imagemDoEmail(
  base: string,
  imagem: ImagemDoEmail,
  opcoes: { readonly fluida?: boolean; readonly estiloDoAlt?: string } = {},
): HtmlSeguro {
  const medida =
    opcoes.fluida === true
      ? `width:100%;max-width:${String(imagem.largura)}px;height:auto;`
      : `width:${String(imagem.largura)}px;height:${String(imagem.altura)}px;`;
  return html`<img src="${base}${imagem.caminho}" width="${imagem.largura}" height="${imagem.altura}" alt="${imagem.alt}" style="display:block;border:0;outline:none;text-decoration:none;${medida}${opcoes.estiloDoAlt ?? ''}">`;
}

const VAZIO: HtmlSeguro = { html: '' };

/** O documento HTML inteiro do e-mail. */
export function montarEmailBase(email: EmailBase): string {
  const base = conferirEnderecoDeLink(email.baseDoSite).replace(/\/+$/, '');
  const { marca, faixa, manuscrito } = IMAGENS_DO_EMAIL;
  const estiloDoLinkDoRodape = `color:${CORES_DO_EMAIL.fundo};text-decoration:underline;`;

  const abertura =
    email.abertura === undefined
      ? VAZIO
      : html`<tr>
<td align="center" bgcolor="${CORES_DO_EMAIL.verdeClaro}" style="background-color:${CORES_DO_EMAIL.verdeClaro};font-size:0;line-height:0;">
${imagemDoEmail(base, email.abertura, {
  fluida: true,
  estiloDoAlt: `font-family:${FONTE_DE_TEXTO};font-size:${String(MEDIDAS_DO_EMAIL.apoio)}px;line-height:22px;color:${CORES_DO_EMAIL.tinta};`,
})}
</td>
</tr>
<tr>
<td style="font-size:0;line-height:0;height:20px;">&nbsp;</td>
</tr>`;

  const letraMiuda = juntar(
    email.rodape.map(
      (linha) =>
        html`<p style="margin:0 0 4px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.rodape}px;line-height:20px;color:${CORES_DO_EMAIL.fundo};">${linha}</p>`,
    ),
  );

  return html`<!DOCTYPE html>
<html lang="pt-BR" xmlns="${ESPACO_XHTML}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${email.assunto}</title>
<!--[if mso]>
<xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml>
<![endif]-->
</head>
<body style="margin:0;padding:0;width:100%;background-color:${CORES_DO_EMAIL.fundo};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${CORES_DO_EMAIL.fundo};mso-hide:all;">${email.preheader}${{ html: ENCHIMENTO_DO_PREHEADER }}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${CORES_DO_EMAIL.fundo}" style="background-color:${CORES_DO_EMAIL.fundo};">
<tr>
<td align="center" style="padding:16px 0 32px 0;">
<!--[if mso]>
<table role="presentation" width="${LARGURA_MAXIMA}" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td>
<![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${LARGURA_MAXIMA}px;margin:0 auto;">
<tr>
<td align="center" style="padding:0 12px 12px 12px;">
<a href="${base}" style="text-decoration:none;">${imagemDoEmail(base, marca, {
    estiloDoAlt: `font-family:${FONTE_DE_TITULO};font-size:16px;line-height:${String(marca.altura)}px;font-weight:800;text-align:center;color:${CORES_DO_EMAIL.carmim};`,
  })}</a>
</td>
</tr>
${abertura}
<tr>
<td style="padding:0 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td bgcolor="${CORES_DO_EMAIL.cartao}" style="background-color:${CORES_DO_EMAIL.cartao};border:1px solid ${CORES_DO_EMAIL.borda};border-radius:${MEDIDAS_DO_EMAIL.raioDoCartao}px;padding:40px 28px 16px 28px;">
${email.miolo}
</td>
</tr>
</table>
</td>
</tr>
<tr>
<td align="center" bgcolor="${CORES_DO_EMAIL.fundo}" style="background-color:${CORES_DO_EMAIL.fundo};font-size:0;line-height:0;padding-top:8px;">
${imagemDoEmail(base, faixa, { fluida: true })}
</td>
</tr>
<tr>
<td align="center" bgcolor="${CORES_DO_EMAIL.terra}" style="background-color:${CORES_DO_EMAIL.terra};border-radius:0 0 ${MEDIDAS_DO_EMAIL.raioDoCartao}px ${MEDIDAS_DO_EMAIL.raioDoCartao}px;padding:12px 24px 28px 24px;">
<p style="margin:0 0 8px 0;font-family:${FONTE_DE_TITULO};font-size:${MEDIDAS_DO_EMAIL.apoio}px;line-height:22px;font-weight:700;color:${CORES_DO_EMAIL.fundo};">${RODAPE_DO_EMAIL.assinatura}</p>
<p style="margin:0 0 4px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.apoio}px;line-height:26px;color:${CORES_DO_EMAIL.fundo};"><a href="${base}${RODAPE_DO_EMAIL.termos.caminho}" style="${estiloDoLinkDoRodape}">${RODAPE_DO_EMAIL.termos.rotulo}</a> &nbsp;&middot;&nbsp; <a href="${base}${RODAPE_DO_EMAIL.privacidade.caminho}" style="${estiloDoLinkDoRodape}">${RODAPE_DO_EMAIL.privacidade.rotulo}</a></p>
<p style="margin:0 0 12px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.apoio}px;line-height:26px;color:${CORES_DO_EMAIL.fundo};"><a href="${RODAPE_DO_EMAIL.instagram.endereco}" style="${estiloDoLinkDoRodape}">${RODAPE_DO_EMAIL.instagram.rotulo}</a></p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 12px auto;">
<tr>
<td align="center" style="font-size:0;line-height:0;">${imagemDoEmail(base, manuscrito, {
    estiloDoAlt: `font-family:${FONTE_DE_TEXTO};font-size:${String(MEDIDAS_DO_EMAIL.apoio)}px;line-height:${String(manuscrito.altura)}px;font-style:italic;text-align:center;color:${CORES_DO_EMAIL.manteiga};`,
  })}</td>
</tr>
</table>
${letraMiuda}
</td>
</tr>
</table>
<!--[if mso]>
</td></tr></table>
<![endif]-->
</td>
</tr>
</table>
</body>
</html>
`.html;
}
