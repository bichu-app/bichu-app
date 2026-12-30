import type { Mensagem } from '../ports/mailer.js';
import {
  ABERTURAS_DO_EMAIL,
  RODAPE_DO_EMAIL,
  apoioDoEmail,
  avisoDoEmail,
  botaoDoEmail,
  divisorDoEmail,
  enderecoPorExtensoDoEmail,
  juntar,
  montarEmailBase,
  nomeParaSaudacao,
  paragrafoDoEmail,
  tituloDoEmail,
} from '../../../shared/email/modelo-base.js';

export interface PedidoDeRedefinicao {
  readonly para: string;
  /** O nome de exibição da conta, como está gravado. Pode não existir. */
  readonly nomeDeExibicao: string | null | undefined;
  /** O endereço público do site deste ambiente, sem barra no fim. */
  readonly baseDoSite: string;
  readonly tokenBruto: string;
  /** A validade do link, da MESMA constante que grava o vencimento do token. */
  readonly validadeEmMs: number;
}

export const ASSUNTO_DA_REDEFINICAO = 'Redefinir sua senha do Bichu';

/** "30 minutos", "1 minuto". A validade do link é sempre um número inteiro de minutos. */
export function validadePorExtenso(validadeEmMs: number): string {
  const minutos = Math.round(validadeEmMs / 60_000);
  return minutos === 1 ? '1 minuto' : `${String(minutos)} minutos`;
}

/**
 * O e-mail do link de redefinição de senha, em texto puro e em HTML. Os dois
 * corpos saem das MESMAS frases: o HTML não diz nada que o texto não diga.
 */
export function montarEmailDeRedefinicaoDeSenha(pedido: PedidoDeRedefinicao): Mensagem {
  const base = pedido.baseDoSite.replace(/\/+$/, '');
  const link = `${base}/redefinir-senha?token=${pedido.tokenBruto}`;
  const nome = nomeParaSaudacao(pedido.nomeDeExibicao);

  const saudacao = nome === null ? 'Oi.' : `Oi, ${nome}.`;
  const oQueFoiPedido = 'Recebemos um pedido para criar uma senha nova para a sua conta no Bichu.';
  const rotuloDoBotao = 'Criar uma senha nova';
  const prazo = `O link vale por ${validadePorExtenso(pedido.validadeEmMs)} e só pode ser usado uma vez.`;
  const seVoltouAPedir = 'Se você pediu de novo depois, vale só o link do e-mail mais recente.';
  const seOBotaoNaoAbrir = 'Se o botão não abrir, copie este endereço e cole no navegador:';
  const naoFoiVoceTitulo = 'Não foi você que pediu?';
  const naoFoiVoceTexto = 'Ignore este e-mail. A sua senha continua a mesma.';
  const ajuda = 'Precisa de ajuda? Responda este e-mail.';
  const porQueRecebeu =
    'Você recebeu este e-mail porque pediram uma senha nova para a conta do Bichu ligada a este endereço.';
  const assinatura = RODAPE_DO_EMAIL.assinatura;

  const corpo = [
    saudacao,
    '',
    oQueFoiPedido,
    '',
    'Para criar a senha nova, abra:',
    '',
    link,
    '',
    `${prazo} ${seVoltouAPedir}`,
    '',
    `${naoFoiVoceTitulo} ${naoFoiVoceTexto}`,
    '',
    ajuda,
    '',
    porQueRecebeu,
    assinatura,
  ].join('\n');

  const corpoHtml = montarEmailBase({
    baseDoSite: base,
    assunto: ASSUNTO_DA_REDEFINICAO,
    preheader: prazo,
    abertura: ABERTURAS_DO_EMAIL.senha,
    miolo: juntar([
      tituloDoEmail(saudacao),
      paragrafoDoEmail(oQueFoiPedido, 'center'),
      botaoDoEmail(rotuloDoBotao, link),
      apoioDoEmail(`${prazo} ${seVoltouAPedir}`, 'center'),
      divisorDoEmail(),
      apoioDoEmail(seOBotaoNaoAbrir),
      enderecoPorExtensoDoEmail(link),
      avisoDoEmail(naoFoiVoceTitulo, naoFoiVoceTexto),
      apoioDoEmail(ajuda, 'center'),
    ]),
    rodape: [porQueRecebeu],
  });

  return { para: pedido.para, assunto: ASSUNTO_DA_REDEFINICAO, corpo, corpoHtml };
}
