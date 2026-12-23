/**
 * O PUSH DE MENSAGEM NOVA (pedido do cliente de 23/12/2026: "precisamos
 * implementar a notificacao nativa no ios e android quando estiver mensagem").
 *
 * O envio da mensagem so ENFILEIRA; quem monta e manda o push e o worker, pelo
 * mesmo caminho do aviso ao tutor e do pedido aprovado. A resposta do envio
 * nunca espera o transporte, e uma falha dele nunca desfaz a mensagem.
 */
import type { ConversationId, UserId } from '../../../shared/types/brands.js';
import type { Papel } from '../domain/conversa-mediada.js';

/** O tipo do trabalho na fila, o mesmo de `JobKind` (`shared/ports/job-queue.ts`). */
export const TRABALHO_DO_AVISO_DE_MENSAGEM = 'conversation.message_notify' as const;

/** O que o envio entrega a fila: so o identificador da mensagem gravada. */
export interface FilaDoAvisoDeMensagem {
  enfileirar(mensagemId: string): Promise<void>;
}

/**
 * O que a entrega precisa saber, lido NO INSTANTE DO ENVIO do push, e nao no da
 * mensagem: um bloqueio, uma conexao desfeita ou uma leitura que aconteceu no
 * meio valem.
 */
export interface MensagemParaAviso {
  /** A conta do OUTRO lado, a que recebe. Nunca quem enviou. */
  readonly destinatario: UserId;
  /**
   * Como a conversa nomeia quem enviou PARA QUEM RECEBE: o mesmo
   * `participants[].display_name` que a tela mostra (primeiro nome, ou o rotulo
   * neutro: "Quem achou", "Tutor", "Conexao").
   */
  readonly nomeDoRemetente: string;
  /** O corpo da mensagem como esta no banco, isto e, ja redigido. */
  readonly texto: string;
  /** A mensagem levou foto. */
  readonly temFoto: boolean;
  /** `conversations.ref`: a referencia publica e opaca da conversa. */
  readonly refDaConversa: string;
}

/** Por que nao ha push, quando nao ha. Desfecho, e nao falha. */
export type MotivoSemAviso =
  /** A mensagem nao existe mais, ou e do Bichu (sistema). */
  | 'sem_mensagem'
  /** O outro lado nao tem conta: o achador sem conta le pelo link. */
  | 'sem_conta_do_outro_lado'
  /**
   * A conversa nao esta aberta para quem receberia: bloqueada, encerrada,
   * conexao desfeita ou bloqueio entre as duas contas (na de conexao), conta
   * desabilitada, ou removida pela moderacao.
   */
  | 'conversa_fechada'
  /**
   * A conversa foi retida para revisao (`held_for_review_at`). O contrato manda
   * reter "SEM notificar os tutores, porque notificar e ajudar o golpe a
   * chegar" (`postConversationMessage`, `x-rate-limit`).
   */
  | 'conversa_retida'
  /** Quem receberia ja leu: estava na conversa quando a mensagem chegou. */
  | 'ja_lida';

export type LeituraParaAviso =
  | { readonly tipo: 'avisar'; readonly mensagem: MensagemParaAviso }
  | { readonly tipo: 'nao_avisar'; readonly motivo: MotivoSemAviso };

/** A mensagem gravada e as duas contas da conversa, como o banco as tem. */
export interface MensagemGravadaParaAviso {
  readonly conversa: ConversationId;
  readonly papelDoRemetente: Papel;
  /** Já redigido: é o que está no banco. */
  readonly texto: string;
  readonly temFoto: boolean;
  /** `conversations.tutor_user_id`: sempre há conta nesta posição. */
  readonly contaDoTutor: UserId;
  /** `conversations.finder_user_id`: nulo quando o achador não tem conta. */
  readonly contaDoAchador: UserId | null;
  /** `conversations.held_for_review_at` não é nulo. */
  readonly retidaParaRevisao: boolean;
}

/** A leitura crua, sem regra nenhuma: a regra mora na aplicação. */
export interface OrigemDaMensagemParaAviso {
  /** `undefined` quando a mensagem não existe mais. */
  mensagem(mensagemId: string): Promise<MensagemGravadaParaAviso | undefined>;
}

export interface LeituraDaMensagemParaAviso {
  mensagemParaAviso(mensagemId: string): Promise<LeituraParaAviso>;
}

export interface ResultadoDoAvisoDeMensagem {
  readonly aceitos: number;
  readonly falhos: number;
  readonly semAparelho: boolean;
}

export interface EntregaDoAvisoDeMensagem {
  /** Nao estoura: um aparelho que falha nao pode derrubar o aviso dos outros. */
  avisar(mensagem: MensagemParaAviso): Promise<ResultadoDoAvisoDeMensagem>;
}
