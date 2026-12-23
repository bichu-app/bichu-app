import type { JobQueue } from '../../../../shared/ports/job-queue.js';
import {
  TRABALHO_DO_AVISO_DE_MENSAGEM,
  type FilaDoAvisoDeMensagem,
} from '../../ports/aviso-de-mensagem.js';

/**
 * A fila do push de mensagem nova: um trabalho por mensagem, com SÓ o id dela
 * na carga (`JobQueue.enqueue`: "payload só com identificador"). Quem recebe, o
 * nome e o texto são lidos pelo worker no instante do envio.
 */
export function criarFilaDoAvisoDeMensagem(fila: Pick<JobQueue, 'enqueue'>): FilaDoAvisoDeMensagem {
  return {
    async enfileirar(mensagemId: string): Promise<void> {
      await fila.enqueue(TRABALHO_DO_AVISO_DE_MENSAGEM, { message_id: mensagemId });
    },
  };
}
