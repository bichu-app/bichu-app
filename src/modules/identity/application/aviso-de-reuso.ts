import type { AvisoAoTitular } from './dependencies.js';
import type { IdentityRepository } from '../ports/identity-repository.js';
import type { Mailer, Mensagem } from '../ports/mailer.js';
import type { IdGenerator } from '../../../shared/ports/id-generator.js';
import { hashDeToken } from '../../../shared/crypto/digest.js';
import type { AbsoluteUrl, Instant, TokenHash, UserId } from '../../../shared/types/brands.js';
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

/** O que esta função precisa de um registrador de log. */
export type { RegistrarOcorrencia } from './dependencies.js';
import type { RegistrarOcorrencia } from './dependencies.js';

const VALIDADE_DO_DISAVOW_EM_MS = 7 * 24 * 60 * 60 * 1000;

export interface DependenciasDoAvisoDeReuso {
  readonly repositorio: Pick<IdentityRepository, 'buscarContaPorId' | 'criarTokenDeVerificacao'>;
  readonly mailer: Mailer;
  readonly registrarOcorrencia: RegistrarOcorrencia;
  readonly ids: IdGenerator;
  /** Base das páginas públicas. */
  readonly baseDaWeb: AbsoluteUrl;
}

export const ASSUNTO_DO_AVISO_DE_REUSO = 'Encerramos as sessões da sua conta no Bichu';

export interface AvisoDeReuso {
  readonly para: string;
  /** O nome de exibição da conta, como está gravado. Pode não existir. */
  readonly nomeDeExibicao?: string | null | undefined;
  /** O endereço público do site deste ambiente, sem barra no fim. */
  readonly baseDoSite: string;
  /** O link de uso único do "Não fui eu", com o token em claro. */
  readonly linkDoNaoFuiEu: string;
}

/**
 * O aviso, em texto puro e em HTML, os dois das MESMAS frases. O botão leva ao
 * mesmo link que o texto puro escreve por extenso, e o aviso destacado diz o
 * que ele faz antes de a pessoa apertar.
 */
export function montarAvisoDeReuso(aviso: AvisoDeReuso): Mensagem {
  const base = aviso.baseDoSite.replace(/\/+$/, '');
  const nome = nomeParaSaudacao(aviso.nomeDeExibicao);
  const link = aviso.linkDoNaoFuiEu;

  const saudacao = nome === null ? 'Oi.' : `Oi, ${nome}.`;
  const oQueAconteceu =
    'Detectamos um sinal de que alguém pode ter copiado o acesso da sua conta, ' +
    'e encerramos por precaução a sessão que apresentou esse acesso.';
  const oQueFazer =
    'Entre de novo no aplicativo. Se você não reconhece nenhuma atividade estranha, ' +
    'não precisa fazer mais nada.';
  const naoFoiVoceTitulo = 'Se não foi você, abra este link.';
  const naoFoiVoceTexto =
    'Ele encerra TODAS as sessões da sua conta, em todos os aparelhos, e não pede senha nem login.';
  const rotuloDoBotao = 'Encerrar todas as sessões';
  const prazo =
    'O link vale por 7 dias e só pode ser usado uma vez. Depois de usá-lo, peça uma ' +
    'senha nova em "Esqueci minha senha".';
  const seOBotaoNaoAbrir = 'Se o botão não abrir, copie este endereço e cole no navegador:';
  const porQueRecebeu =
    'Você recebeu este e-mail porque encerramos uma sessão da conta do Bichu ligada a este endereço.';
  const assinatura = RODAPE_DO_EMAIL.assinatura;

  const corpo = [
    saudacao,
    '',
    oQueAconteceu,
    '',
    oQueFazer,
    '',
    `${naoFoiVoceTitulo} ${naoFoiVoceTexto}`,
    '',
    link,
    '',
    prazo,
    '',
    porQueRecebeu,
    assinatura,
  ].join('\n');

  const corpoHtml = montarEmailBase({
    baseDoSite: base,
    assunto: ASSUNTO_DO_AVISO_DE_REUSO,
    preheader: oQueAconteceu,
    miolo: juntar([
      tituloDoEmail(saudacao),
      paragrafoDoEmail(oQueAconteceu),
      paragrafoDoEmail(oQueFazer),
      divisorDoEmail(),
      avisoDoEmail(naoFoiVoceTitulo, naoFoiVoceTexto),
      botaoDoEmail(rotuloDoBotao, link),
      apoioDoEmail(prazo, 'center'),
      divisorDoEmail(),
      apoioDoEmail(seOBotaoNaoAbrir),
      enderecoPorExtensoDoEmail(link),
    ]),
    rodape: [porQueRecebeu],
  });

  return { para: aviso.para, assunto: ASSUNTO_DO_AVISO_DE_REUSO, corpo, corpoHtml };
}

/**
 * A implementação de `avisarTitular` que a raiz de composição entrega ao serviço
 * de identidade.
 */
export function criarAvisoDeReusoAoTitular(
  deps: DependenciasDoAvisoDeReuso,
): (aviso: AvisoAoTitular) => Promise<void> {
  return async (aviso) => {
    deps.registrarOcorrencia(
      { tipo: aviso.tipo, correlationId: aviso.correlationId },
      'reuso de refresh detectado',
    );

    const conta = await deps.repositorio.buscarContaPorId(aviso.userId as UserId);
    if (conta === undefined) return;

    const tokenBruto = deps.ids.opaqueToken();
    await deps.repositorio.criarTokenDeVerificacao({
      id: deps.ids.uuidv7(),
      userId: conta.id,
      proposito: 'session_disavow',
      tokenHash: hashDeToken(tokenBruto) as TokenHash,
      enviadoPara: conta.email,
      expiraEm: (aviso.ocorridoEm + VALIDADE_DO_DISAVOW_EM_MS) as Instant,
      ipHmac: aviso.ipHmac,
    });

    const base = deps.baseDaWeb.replace(/\/$/, '');
    // A família JÁ foi revogada e a renovação vai responder 401 de qualquer
    // jeito. Provedor de e-mail lento ou fora do ar não pode trocar esse 401
    // por um 500: a falha do envio fica no log, sem o endereço e sem o link.
    try {
      await deps.mailer.enviar(
        montarAvisoDeReuso({
          para: conta.email,
          nomeDeExibicao: conta.displayName,
          baseDoSite: base,
          linkDoNaoFuiEu: `${base}/nao-fui-eu?token=${tokenBruto}`,
        }),
      );
    } catch (erro) {
      deps.registrarOcorrencia(
        {
          evento: 'email.send_failed',
          proposito: 'session_disavow',
          userId: conta.id,
          correlationId: aviso.correlationId,
          motivo: erro instanceof Error ? erro.message : String(erro),
        },
        'o aviso de reuso de sessão não saiu; a sessão segue encerrada',
      );
    }
  };
}
