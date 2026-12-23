import type { FilaDoAvisoDeMensagem } from '../ports/aviso-de-mensagem.js';

/**
 * Enfileira o push da mensagem que ACABOU de ser gravada, sem nunca derrubar o
 * envio.
 *
 * A mensagem já está no banco quando isto roda: estourar aqui responderia erro a
 * quem enviou com a mensagem gravada, e a nova tentativa dele (outra chave de
 * idempotência) a gravaria duas vezes. O push é o aviso de que a mensagem
 * existe; a mensagem é o produto. Por isso a falha vira registro, e não resposta.
 */
export async function enfileirarAvisoDeMensagem(
  fila: FilaDoAvisoDeMensagem,
  mensagemId: string,
): Promise<void> {
  try {
    await fila.enfileirar(mensagemId);
  } catch (erro: unknown) {
    console.error(
      JSON.stringify({
        evento: 'conversation.message_notify_nao_enfileirado',
        erro: erro instanceof Error ? erro.name : 'desconhecido',
      }),
    );
  }
}
