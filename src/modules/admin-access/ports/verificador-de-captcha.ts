/**
 * O desafio antiautomacao do login administrativo (D41, ADR-0027 item 5) e,
 * desde 19/12/2026, dos dois formularios publicos do site (ADR-0034 emenda 1).
 * UM verificador, a mesma chave e o mesmo limiar: o que muda por superficie e
 * so a acao esperada e, no site, o host.
 *
 * Devolve a nota, ou `undefined` quando nao ha nota em que confiar: token
 * ausente, invalido, de outra acao, de outro host (quando `hostEsperado` vem),
 * provedor fora do ar. `undefined` RECUSA em todo chamador.
 */
export interface VerificadorDeCaptcha {
  avaliar(
    token: string | undefined,
    acaoEsperada: string,
    hostEsperado?: string,
  ): Promise<number | undefined>;
}

/** O limiar de D41. Abaixo dele, `403 captcha-rejected`. */
export const NOTA_MINIMA_DO_CAPTCHA_ADMINISTRATIVO = 0.5;

/** O verificador de quando nenhum provedor foi configurado: **recusa sempre**. */
export const captchaNaoConfigurado: VerificadorDeCaptcha = {
  avaliar: () => Promise.resolve(undefined),
};
