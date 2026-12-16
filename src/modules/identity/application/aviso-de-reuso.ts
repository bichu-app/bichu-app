import type { AvisoAoTitular } from './dependencies.js';
import type { IdentityRepository } from '../ports/identity-repository.js';
import type { Mailer, Mensagem } from '../ports/mailer.js';
import type { IdGenerator } from '../../../shared/ports/id-generator.js';
import { hashDeToken } from '../../../shared/crypto/digest.js';
import type { AbsoluteUrl, Instant, TokenHash, UserId } from '../../../shared/types/brands.js';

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

/** O texto do aviso. */
export function montarAvisoDeReuso(paraOEnderecoDaConta: string, linkDoNaoFuiEu: string): Mensagem {
  return {
    para: paraOEnderecoDaConta,
    assunto: 'Encerramos as sessões da sua conta no Bichu',
    corpo:
      'Detectamos um sinal de que alguém pode ter copiado o acesso da sua conta, ' +
      'e encerramos por precaução a sessão que apresentou esse acesso.\n\n' +
      'Entre de novo no aplicativo. Se você não reconhece nenhuma atividade estranha, ' +
      'não precisa fazer mais nada.\n\n' +
      'Se não foi você, abra este link. Ele encerra TODAS as sessões da sua conta, ' +
      'em todos os aparelhos, e não pede senha nem login:\n\n' +
      `${linkDoNaoFuiEu}\n\n` +
      'O link vale por 7 dias e só pode ser usado uma vez. Depois de usá-lo, peça uma ' +
      'senha nova em "Esqueci minha senha".',
  };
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
        montarAvisoDeReuso(conta.email, `${base}/nao-fui-eu?token=${tokenBruto}`),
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
