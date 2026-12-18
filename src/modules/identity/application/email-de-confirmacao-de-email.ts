import type { Mensagem } from '../ports/mailer.js';
import {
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

/**
 * Qual dos dois e-mails de confirmação: o do CADASTRO (`email_verify`, o
 * endereço que acabou de criar a conta) e o da TROCA (`email_change`, o
 * endereço novo que a conta quer passar a usar). O que muda entre eles é o que
 * está em jogo, não o desenho.
 */
export type MotivoDaConfirmacao = 'cadastro' | 'troca';

export interface PedidoDeConfirmacao {
  readonly motivo: MotivoDaConfirmacao;
  readonly para: string;
  /** O nome de exibição da conta, como está gravado. Pode não existir. */
  readonly nomeDeExibicao?: string | null | undefined;
  /** O endereço público do site deste ambiente, sem barra no fim. */
  readonly baseDoSite: string;
  readonly tokenBruto: string;
  /** A validade do link, da MESMA constante que grava o vencimento do token. */
  readonly validadeEmMs: number;
}

export const ASSUNTO_DA_CONFIRMACAO: Record<MotivoDaConfirmacao, string> = {
  cadastro: 'Confirme seu e-mail no Bichu',
  troca: 'Confirme seu novo e-mail no Bichu',
};

/** "24 horas", "1 hora", "30 minutos". A validade é sempre inteira na unidade que couber. */
export function prazoPorExtenso(validadeEmMs: number): string {
  const minutos = Math.round(validadeEmMs / 60_000);
  if (minutos % 60 !== 0) return minutos === 1 ? '1 minuto' : `${String(minutos)} minutos`;
  const horas = minutos / 60;
  return horas === 1 ? '1 hora' : `${String(horas)} horas`;
}

/**
 * Os e-mails que pedem a confirmação de um endereço, em texto puro e em HTML.
 * Os dois corpos saem das MESMAS frases: o HTML não diz nada que o texto não
 * diga. Até 16/12/2026 os dois eram texto puro solto dentro do `auth-service`.
 *
 * Estes levam botão, porque o que se pede a quem lê é abrir um link.
 *
 * Eles saem SEM imagem de abertura: a única arte de abertura que existe é a da
 * senha (a tutora no sofá), e ela é daquele assunto. Arte própria para estes
 * dois é pedido de desenho, e desenho novo não entra sem aprovação.
 */
export function montarEmailDeConfirmacaoDeEmail(pedido: PedidoDeConfirmacao): Mensagem {
  const base = pedido.baseDoSite.replace(/\/+$/, '');
  const link = `${base}/verificar-email?token=${pedido.tokenBruto}`;
  const nome = nomeParaSaudacao(pedido.nomeDeExibicao);
  const assunto = ASSUNTO_DA_CONFIRMACAO[pedido.motivo];
  const daTroca = pedido.motivo === 'troca';

  const saudacao = nome === null ? 'Oi.' : `Oi, ${nome}.`;
  const oQueFoiPedido = daTroca
    ? 'Pediram para a sua conta no Bichu passar a usar este endereço de e-mail.'
    : 'Falta confirmar este endereço para a sua conta no Bichu ficar pronta.';
  const paraQueServe = daTroca
    ? 'Até você confirmar, a conta continua no endereço anterior, e é por ele que a recuperação de senha passa.'
    : 'É por ele que a gente avisa você se alguém encontrar o seu pet.';
  const rotuloDoBotao = daTroca ? 'Confirmar este e-mail' : 'Confirmar meu e-mail';
  const prazo = `O link vale por ${prazoPorExtenso(pedido.validadeEmMs)} e só pode ser usado uma vez.`;
  const seOBotaoNaoAbrir = 'Se o botão não abrir, copie este endereço e cole no navegador:';
  const naoFoiVoceTitulo = 'Não foi você que pediu?';
  const naoFoiVoceTexto = daTroca
    ? 'Ignore este e-mail. Sem a confirmação nada muda, e a conta segue no endereço de antes.'
    : 'Ignore este e-mail. Sem a confirmação nenhuma conta é ligada a este endereço.';
  const ajuda = 'Precisa de ajuda? Responda este e-mail.';
  const porQueRecebeu = daTroca
    ? 'Você recebeu este e-mail porque pediram para uma conta do Bichu passar a usar este endereço.'
    : 'Você recebeu este e-mail porque este endereço foi usado para criar uma conta no Bichu.';
  const assinatura = RODAPE_DO_EMAIL.assinatura;

  const corpo = [
    saudacao,
    '',
    oQueFoiPedido,
    '',
    paraQueServe,
    '',
    'Para confirmar, abra:',
    '',
    link,
    '',
    prazo,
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
    assunto,
    preheader: prazo,
    miolo: juntar([
      tituloDoEmail(saudacao),
      paragrafoDoEmail(oQueFoiPedido, 'center'),
      paragrafoDoEmail(paraQueServe, 'center'),
      botaoDoEmail(rotuloDoBotao, link),
      apoioDoEmail(prazo, 'center'),
      divisorDoEmail(),
      apoioDoEmail(seOBotaoNaoAbrir),
      enderecoPorExtensoDoEmail(link),
      avisoDoEmail(naoFoiVoceTitulo, naoFoiVoceTexto),
      apoioDoEmail(ajuda, 'center'),
    ]),
    rodape: [porQueRecebeu],
  });

  return { para: pedido.para, assunto, corpo, corpoHtml };
}
