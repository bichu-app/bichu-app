import type { Mailer } from '../../../identity/ports/mailer.js';
import type { AvisoDeRecado } from '../../ports/aviso-de-recado.js';

export interface DependenciasDoAvisoDeRecado {
  readonly mailer: Mailer;
  /**
   * A caixa da equipe que recebe o aviso: `oi@bichu.app` (cliente, 06/12/2026).
   * O REMETENTE nao e daqui: o mailer usa `MAIL_FROM` (`avisos@mail.bichu.app`),
   * e o `Reply-To` e o fixo da config -- por isso o e-mail de quem preencheu vai
   * no CORPO, para a equipe copiar e responder.
   */
  readonly para: string;
  readonly registrarOcorrencia: (dados: Record<string, unknown>, mensagem: string) => void;
}

/**
 * Manda UM e-mail para a caixa da equipe quando um recado do site chega.
 *
 * **MELHOR-ESFORCO, e isto e o ponto todo**: o recado ja esta gravado quando
 * este metodo roda. Se o provedor cair, o aviso se perde e a mensagem NAO --
 * ela continua na fila do painel. Por isso o `catch` engole a falha, registra e
 * retorna; nunca relanca. Em `dev`/local o transporte e o mailpit; envio de
 * verdade so em hml/prod, com o token no gerenciador (ADR-0009).
 */
export function criarAvisoDeRecadoPorEmail(deps: DependenciasDoAvisoDeRecado): AvisoDeRecado {
  return {
    async avisar({ assunto, linhas }) {
      const corpo = `${linhas.join('\n')}\n\nVeja e responda em "Recados do site", no painel do Bichu.`;
      try {
        await deps.mailer.enviar({ para: deps.para, assunto: `[Bichu site] ${assunto}`, corpo });
      } catch (erro) {
        deps.registrarOcorrencia(
          { evento: 'site_form.notice_failed', err: String(erro) },
          'aviso de recado do site nao saiu; o recado continua na fila',
        );
      }
    },
  };
}
