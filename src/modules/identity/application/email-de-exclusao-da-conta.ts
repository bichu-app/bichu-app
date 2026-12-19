import { comoData } from '../../../shared/time/clock.js';
import type { Instant } from '../../../shared/types/brands.js';
import type { Mensagem } from '../ports/mailer.js';
import {
  RODAPE_DO_EMAIL,
  avisoDoEmail,
  divisorDoEmail,
  juntar,
  montarEmailBase,
  nomeParaSaudacao,
  paragrafoDoEmail,
  tituloDoEmail,
} from '../../../shared/email/modelo-base.js';

export const ASSUNTO_DA_EXCLUSAO_DA_CONTA = 'Sua conta do Bichu foi desativada';

/** A data do apagamento como a pessoa lê: dia, mês e ano no horário de Brasília. */
function dataLegivel(instante: Instant): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(comoData(instante));
}

export interface AvisoDeExclusaoDaConta {
  readonly para: string;
  /** O nome de exibição da conta, como está gravado. Pode não existir. */
  readonly nomeDeExibicao?: string | null | undefined;
  /** O endereço público do site deste ambiente, sem barra no fim. */
  readonly baseDoSite: string;
  readonly expurgoLigado: boolean;
  /** Quando o expurgo alcança a conta: o pedido mais 30 dias. */
  readonly apagamentoEm: Instant;
}

/**
 * O aviso de que a conta foi desativada, em texto puro e em HTML, os dois das
 * MESMAS frases. O que ele promete depende de o expurgo de 30 dias estar LIGADO.
 *
 * Desligado (o padrão, `ACCOUNT_PURGE_ENABLED` diferente de `true`), o worker só
 * simula e nada é apagado: o e-mail diz que os dados ficam guardados e que o
 * apagamento se pede respondendo. Ligado, o e-mail diz a data em que os dados
 * saem e o que fica (a conversa, que é também da outra pessoa). Um texto só
 * para os dois modos seria mentira em um deles.
 *
 * Não leva botão: a única ação que ele oferece é responder a mensagem.
 */
export function montarEmailDeExclusaoDaConta(aviso: AvisoDeExclusaoDaConta): Mensagem {
  const base = aviso.baseDoSite.replace(/\/+$/, '');
  const nome = nomeParaSaudacao(aviso.nomeDeExibicao);

  const saudacao = nome === null ? 'Oi.' : `Oi, ${nome}.`;
  const desativada =
    'Recebemos o seu pedido e a sua conta já foi desativada: as sessões foram encerradas ' +
    'em todos os aparelhos, as plaquinhas dos seus pets pararam de responder e o seu ' +
    'perfil, os seus pets e os seus anúncios não aparecem mais no Bichu.';

  let oQueAcontece: string;
  let seNaoFoiVoce: string;
  if (aviso.expurgoLigado) {
    const dia = dataLegivel(aviso.apagamentoEm);
    oQueAcontece =
      `Em ${dia} os seus dados serão apagados definitivamente: conta, pets, fotos, ` +
      'publicações, comentários, encontros, avaliações e conexões. As conversas de que você ' +
      'participou ficam guardadas, sem o seu nome, porque elas também são da outra pessoa.';
    seNaoFoiVoce =
      `Se não foi você que pediu, ou se mudou de ideia, responda esta mensagem antes de ${dia}: ` +
      'até lá dá para reativar.';
  } else {
    oQueAcontece =
      'Os seus dados ficam guardados e inacessíveis no aplicativo. Para pedir o ' +
      'apagamento definitivo, responda esta mensagem.';
    seNaoFoiVoce = 'Se não foi você que pediu, responda também: dá para reativar.';
  }

  const reativarTitulo = 'Ainda dá para reativar';
  const porQueRecebeu =
    'Você recebeu este e-mail porque foi pedida a exclusão da conta do Bichu ligada a este endereço.';
  const assinatura = RODAPE_DO_EMAIL.assinatura;

  const corpo = [
    saudacao,
    '',
    desativada,
    '',
    oQueAcontece,
    '',
    `${reativarTitulo}. ${seNaoFoiVoce}`,
    '',
    porQueRecebeu,
    assinatura,
  ].join('\n');

  const corpoHtml = montarEmailBase({
    baseDoSite: base,
    assunto: ASSUNTO_DA_EXCLUSAO_DA_CONTA,
    preheader: ASSUNTO_DA_EXCLUSAO_DA_CONTA,
    miolo: juntar([
      tituloDoEmail(saudacao),
      paragrafoDoEmail(desativada),
      paragrafoDoEmail(oQueAcontece),
      divisorDoEmail(),
      avisoDoEmail(reativarTitulo, seNaoFoiVoce),
    ]),
    rodape: [porQueRecebeu],
  });

  return { para: aviso.para, assunto: ASSUNTO_DA_EXCLUSAO_DA_CONTA, corpo, corpoHtml };
}
