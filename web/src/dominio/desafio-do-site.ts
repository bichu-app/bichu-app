/**
 * O DESAFIO ANTI-ROBO DOS DOIS FORMULARIOS PUBLICOS DO SITE (cliente,
 * 19/12/2026; ADR-0034 emenda 1). Contato e "quero cadastrar meu negocio".
 *
 * O desenho e o do login do painel (`admin/src/entrar/captcha.ts`), e o
 * verificador do servidor e o MESMO: reCAPTCHA Enterprise por nota, sem
 * caixinha, a chave do destino, limiar 0,5. O que muda aqui e o caminho do
 * token, porque o site nao fala com a API pelo navegador (ADR-0028, item 4):
 *
 *   navegador  colhe o token na hora do envio e o poe no campo escondido
 *              `captcha_token` do proprio formulario;
 *   servidor   do site le o campo e o repassa a API como `X-Captcha-Token`.
 *
 * A CHAVE DE SITE e lida do ambiente do conteiner na hora do pedido
 * (`CAPTCHA_SITE_KEY`), e nao assada no build: e a MESMA variavel com que a
 * API do destino avalia o token, lida do mesmo `.env` do host. Imagem do site
 * promovida de homologacao para producao continua valendo, e a chave do site
 * nao tem como divergir da chave com que o servidor avalia.
 *
 * SEM CHAVE (desenvolvimento local, mock do e2e, orcamento) o navegador nao
 * carrega nada do Google, e o servidor do site manda o token de
 * desenvolvimento. Ele so passa numa API com `CAPTCHA_DESENVOLVIMENTO_LOCAL`
 * ligado, que a API de homologacao e a de producao recusam subir
 * (`recusaDoCaptchaDeDesenvolvimento`): la, sem chave, o envio e recusado.
 */

/** As acoes, uma por formulario. As mesmas de `recados-do-site-service.ts`. */
export const ACAO_DO_CONTATO = 'site_contact';
export const ACAO_DO_INTERESSE = 'site_establishment_interest';

/** O nome do campo escondido que leva o token do navegador ao servidor do site. */
export const CAMPO_DO_TOKEN = 'captcha_token';

/**
 * O mesmo de `TOKEN_DE_DESENVOLVIMENTO` em `admin/src/entrar/captcha.ts` e em
 * `src/modules/admin-access/adapters/external/captcha-de-desenvolvimento-local.ts`.
 */
export const TOKEN_DE_DESENVOLVIMENTO = 'desenvolvimento-sem-chave-de-captcha';

/** O teto do contrato para `X-Captcha-Token`. Acima disso nao e token. */
const TETO_DO_TOKEN = 4096;

/** O script do provedor, o mesmo do painel (`admin/config/hosts-externos.ts`). */
export const URL_DO_SCRIPT_DO_DESAFIO = 'https://www.google.com/recaptcha/enterprise.js';

/**
 * O que a CSP das DUAS paginas de formulario passa a admitir quando ha chave,
 * e so elas. Os mesmos hosts que a borda admite no `/entrar` do painel
 * (`infra/caddy/Caddyfile`), que e onde este desenho ja roda: o script do
 * provedor e o quadro invisivel em que ele colhe os sinais.
 */
export const CSP_DO_DESAFIO = {
  script: ['https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/'],
  frame: ['https://www.google.com/recaptcha/', 'https://recaptcha.google.com/recaptcha/'],
} as const;

/** Os dois links que o aviso do Google exige quando o selo fica escondido. */
export const LINKS_DO_GOOGLE = {
  privacidade: 'https://policies.google.com/privacy?hl=pt-BR',
  termos: 'https://policies.google.com/terms?hl=pt-BR',
} as const;

/**
 * O valor que liga o desafio de desenvolvimento na `api` (o mesmo de
 * `VALOR_QUE_LIGA_O_CAPTCHA_DE_DESENVOLVIMENTO`). Ligado, a `api` troca o
 * verificador do Google por um que so aprova o token de desenvolvimento.
 */
const LIGA_O_DESAFIO_DE_DESENVOLVIMENTO = 'aprovar-token-de-desenvolvimento';

/**
 * A chave de site do destino, ou `undefined` quando o conteiner nao a recebeu.
 *
 * Tambem `undefined` com o desafio de desenvolvimento ligado, mesmo havendo
 * chave: a `api` da pilha local, nesse modo, recusa qualquer token do Google, e
 * o `.env` de quem desenvolve costuma ter a chave de PRODUCAO, que o Google nem
 * aceita em `localhost`. A `api` hospedada recusa subir com o interruptor.
 */
export function chaveDoSite(ambiente: Readonly<Record<string, string | undefined>>): string | undefined {
  if (ambiente['CAPTCHA_DESENVOLVIMENTO_LOCAL'] === LIGA_O_DESAFIO_DE_DESENVOLVIMENTO) return undefined;
  const valor = ambiente['CAPTCHA_SITE_KEY']?.trim();
  return valor === undefined || valor === '' ? undefined : valor;
}

/**
 * O valor do `X-Captcha-Token` que o servidor do site manda a API.
 *
 * - Veio token do formulario: ele, e a API avalia.
 * - Nao veio, e o site TEM chave: vazio. Foi a pessoa sem JavaScript, ou com o
 *   script do Google bloqueado, e a API recusa com `captcha-rejected`; a
 *   pagina diz o que fazer e devolve o que foi escrito.
 * - Nao veio, e o site NAO tem chave: o token de desenvolvimento.
 */
export function tokenParaAApi(doFormulario: string, chave: string | undefined): string {
  const token = doFormulario.trim();
  if (token !== '') return token.length > TETO_DO_TOKEN ? '' : token;
  return chave === undefined ? TOKEN_DE_DESENVOLVIMENTO : '';
}

/**
 * Os atributos do `<form>` que o script do navegador le. Sem chave, nenhum:
 * o script nao acha formulario e nao carrega nada do Google.
 */
export function atributosDoDesafio(
  chave: string | undefined,
  acao: string,
  mensagemDeFalha: string,
): Record<string, string> {
  if (chave === undefined) return {};
  return {
    'data-desafio-chave': chave,
    'data-desafio-acao': acao,
    'data-desafio-script': URL_DO_SCRIPT_DO_DESAFIO,
    'data-desafio-falha': mensagemDeFalha,
  };
}
