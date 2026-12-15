/**
 * A BASE dos e-mails em HTML do Bichu: cabeçalho com a marca, cartão do corpo,
 * botão e rodapé. Cada e-mail do produto monta o próprio miolo com as peças
 * daqui e entrega a `montarEmailBase`. O modelo mora no repositório, versionado
 * com o código que o preenche, e não no painel do provedor: o texto puro e o
 * HTML saem da mesma função e não têm como divergir entre ambientes.
 *
 * Regras de cliente de e-mail que este arquivo obedece, e por quê:
 *
 *   - layout em tabela e CSS em linha: o Outlook de mesa desenha com o motor do
 *     Word, e o Gmail descarta `<style>` em vários caminhos;
 *   - largura máxima de 600 px;
 *   - imagem em PNG, com `alt`, `width` e `height`, em endereço ABSOLUTO e
 *     estável (`<site>/email/...`, servido de `web/public/email/`), nunca um
 *     caminho com hash do build do site;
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
  /** `neutral.600`: o texto de apoio e o rodapé. */
  textoSuave: '#67655D',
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
  ['textoSuave', 'fundo'],
  ['sobreCarmim', 'carmim'],
  ['avisoTexto', 'avisoFundo'],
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
  /** `web.site.tipo.caption`: o rodapé. */
  rodape: 13,
} as const;

export const TOKEN_DE_CADA_MEDIDA: Record<keyof typeof MEDIDAS_DO_EMAIL, string> = {
  raioDoCartao: 'web.site.px.p28',
  raioDoAviso: 'radius.lg',
  raioDoBotao: 'radius.full',
  corpo: 'web.site.tipo.body',
  apoio: 'web.site.tipo.small',
  rodape: 'web.site.tipo.caption',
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

/**
 * A marca do cabeçalho: `web/public/email/bichu-logo.png`, gerada de
 * `web/src/assets/marca/lockup-sem-descritor.svg` por
 * `web/scripts/gerar-imagens-do-email.mjs`. O arquivo tem o dobro da medida
 * exibida e fundo Marfim OPACO: em modo escuro o cliente de e-mail troca o
 * fundo da página, e o Carmim sobre escuro não se lê.
 */
export const MARCA_DO_EMAIL = {
  caminho: '/email/bichu-logo.png',
  largura: 168,
  altura: 72,
  alt: 'Bichu',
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

/** O título do cartão. */
export function tituloDoEmail(texto: string): HtmlSeguro {
  return html`<h1 style="margin:0 0 16px 0;font-family:${FONTE_DE_TITULO};font-size:28px;line-height:34px;font-weight:800;color:${CORES_DO_EMAIL.carmim};word-break:break-word;">${texto}</h1>`;
}

/** Um parágrafo de texto corrido. */
export function paragrafoDoEmail(conteudo: string | HtmlSeguro): HtmlSeguro {
  return html`<p style="margin:0 0 16px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.corpo}px;line-height:26px;color:${CORES_DO_EMAIL.texto};">${conteudo}</p>`;
}

/** Texto de apoio, menor. */
export function apoioDoEmail(conteudo: string | HtmlSeguro): HtmlSeguro {
  return html`<p style="margin:0 0 8px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.apoio}px;line-height:22px;color:${CORES_DO_EMAIL.textoSuave};">${conteudo}</p>`;
}

/**
 * O botão sólido em cápsula. O Outlook de mesa ignora `border-radius` e
 * `padding` em `<a>`: para ele o botão é um `v:roundrect`, de largura fixa.
 */
export function botaoDoEmail(rotulo: string, endereco: string, larguraNoOutlook = 280): HtmlSeguro {
  const destino = conferirEnderecoDeLink(endereco);
  return html`<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px 0;">
<tr>
<td align="left">
<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${destino}" style="height:52px;v-text-anchor:middle;width:${larguraNoOutlook}px;" arcsize="50%" stroke="f" fillcolor="${CORES_DO_EMAIL.carmim}">
<w:anchorlock/>
<center style="color:${CORES_DO_EMAIL.sobreCarmim};font-family:Arial,sans-serif;font-size:${MEDIDAS_DO_EMAIL.corpo}px;font-weight:bold;">${rotulo}</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-- -->
<a href="${destino}" style="display:inline-block;background-color:${CORES_DO_EMAIL.carmim};border-radius:${MEDIDAS_DO_EMAIL.raioDoBotao}px;color:${CORES_DO_EMAIL.sobreCarmim};font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.corpo}px;font-weight:700;line-height:52px;padding:0 32px;text-align:center;text-decoration:none;-webkit-text-size-adjust:none;">${rotulo}</a>
<!--<![endif]-->
</td>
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
  /** O miolo do cartão, montado com as peças deste arquivo. */
  readonly miolo: HtmlSeguro;
  /** As linhas do rodapé, abaixo do cartão. */
  readonly rodape: readonly string[];
}

/**
 * Espaços invisíveis depois do preheader: sem eles a caixa de entrada completa
 * a linha com o começo do corpo.
 */
const ENCHIMENTO_DO_PREHEADER = '&#847;&zwnj;&nbsp;'.repeat(60);

/** O documento HTML inteiro do e-mail. */
export function montarEmailBase(email: EmailBase): string {
  const base = conferirEnderecoDeLink(email.baseDoSite).replace(/\/+$/, '');
  const marca = `${base}${MARCA_DO_EMAIL.caminho}`;
  const rodape = juntar(
    email.rodape.map(
      (linha) =>
        html`<p style="margin:0 0 4px 0;font-family:${FONTE_DE_TEXTO};font-size:${MEDIDAS_DO_EMAIL.rodape}px;line-height:20px;color:${CORES_DO_EMAIL.textoSuave};">${linha}</p>`,
    ),
  );

  return html`<!DOCTYPE html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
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
<td align="center" style="padding:24px 12px 32px 12px;">
<!--[if mso]>
<table role="presentation" width="${LARGURA_MAXIMA}" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td>
<![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${LARGURA_MAXIMA}px;margin:0 auto;">
<tr>
<td align="left" style="padding:0 12px 16px 12px;">
<a href="${base}" style="text-decoration:none;"><img src="${marca}" width="${MARCA_DO_EMAIL.largura}" height="${MARCA_DO_EMAIL.altura}" alt="${MARCA_DO_EMAIL.alt}" style="display:block;border:0;outline:none;text-decoration:none;width:${MARCA_DO_EMAIL.largura}px;height:${MARCA_DO_EMAIL.altura}px;font-family:${FONTE_DE_TITULO};font-size:28px;line-height:${MARCA_DO_EMAIL.altura}px;font-weight:800;color:${CORES_DO_EMAIL.carmim};"></a>
</td>
</tr>
<tr>
<td bgcolor="${CORES_DO_EMAIL.cartao}" style="background-color:${CORES_DO_EMAIL.cartao};border:1px solid ${CORES_DO_EMAIL.borda};border-radius:${MEDIDAS_DO_EMAIL.raioDoCartao}px;padding:32px 28px 12px 28px;">
${email.miolo}
</td>
</tr>
<tr>
<td align="left" style="padding:20px 12px 0 12px;">
${rodape}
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
