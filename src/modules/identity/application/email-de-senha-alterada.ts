import type { Mensagem } from '../ports/mailer.js';
import {
  ABERTURAS_DO_EMAIL,
  RODAPE_DO_EMAIL,
  apoioDoEmail,
  avisoDoEmail,
  divisorDoEmail,
  juntar,
  montarEmailBase,
  nomeParaSaudacao,
  paragrafoDoEmail,
  tituloDoEmail,
} from '../../../shared/email/modelo-base.js';

export interface AvisoDeSenhaAlterada {
  readonly para: string;
  /** O nome de exibição da conta, como está gravado. Pode não existir. */
  readonly nomeDeExibicao?: string | null | undefined;
  /** O endereço público do site deste ambiente, sem barra no fim. */
  readonly baseDoSite: string;
}

export const ASSUNTO_DA_SENHA_ALTERADA = 'Sua senha do Bichu foi alterada';

/**
 * O aviso de que a senha MUDOU, em texto puro e em HTML. Os dois corpos saem das
 * MESMAS frases.
 *
 * É UM modelo para os DOIS caminhos que alteram a senha, porque para quem lê os
 * dois são o mesmo fato: a senha mudou e as sessões caíram. O texto não afirma
 * COMO a senha foi trocada, justamente por servir aos dois: pelo link enviado
 * por e-mail (`confirmPasswordReset`) e pela troca com a pessoa já autenticada
 * (`changeMyPassword`). Até 16/12/2026 eram duas frases soltas dentro do
 * `auth-service`, só em texto puro, e uma delas sem acento.
 *
 * Este aviso NÃO leva link nem botão de propósito: ele chega depois do fato, e
 * um link num e-mail de alerta de segurança é exatamente o que uma fraude
 * imitaria. Quem precisa agir vai ao aplicativo.
 */
export function montarEmailDeSenhaAlterada(aviso: AvisoDeSenhaAlterada): Mensagem {
  const base = aviso.baseDoSite.replace(/\/+$/, '');
  const nome = nomeParaSaudacao(aviso.nomeDeExibicao);

  const saudacao = nome === null ? 'Oi.' : `Oi, ${nome}.`;
  const oQueAconteceu =
    'A senha da sua conta no Bichu acabou de ser alterada, e todas as sessões abertas foram encerradas.';
  const seFoiVoce = 'Se foi você, é só entrar de novo no aplicativo com a senha nova.';
  const naoFoiVoceTitulo = 'Não foi você?';
  const naoFoiVoceTexto =
    'Peça uma senha nova agora mesmo no aplicativo, pela opção de esqueci minha senha. Quem entrar depois disso precisa da senha nova.';
  const ajuda = 'Precisa de ajuda? Responda este e-mail.';
  const porQueRecebeu =
    'Você recebeu este e-mail porque a senha da conta do Bichu ligada a este endereço foi alterada.';
  const assinatura = RODAPE_DO_EMAIL.assinatura;

  const corpo = [
    saudacao,
    '',
    oQueAconteceu,
    '',
    seFoiVoce,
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
    assunto: ASSUNTO_DA_SENHA_ALTERADA,
    preheader: oQueAconteceu,
    // A mesma arte do e-mail do link de senha: é o mesmo assunto, do começo ao fim.
    abertura: ABERTURAS_DO_EMAIL.senha,
    miolo: juntar([
      tituloDoEmail(saudacao),
      paragrafoDoEmail(oQueAconteceu, 'center'),
      paragrafoDoEmail(seFoiVoce, 'center'),
      divisorDoEmail(),
      avisoDoEmail(naoFoiVoceTitulo, naoFoiVoceTexto),
      apoioDoEmail(ajuda, 'center'),
    ]),
    rodape: [porQueRecebeu],
  });

  return { para: aviso.para, assunto: ASSUNTO_DA_SENHA_ALTERADA, corpo, corpoHtml };
}
