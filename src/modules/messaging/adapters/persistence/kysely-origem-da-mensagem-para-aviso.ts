import type { Db } from '../../../../shared/db/pool.js';
import type { ConversationId, UserId } from '../../../../shared/types/brands.js';
import type {
  MensagemGravadaParaAviso,
  OrigemDaMensagemParaAviso,
} from '../../ports/aviso-de-mensagem.js';

/** A consulta, separada para que um teste leia o SQL compilado. */
export function construtorDaMensagemParaAviso(db: Db, mensagemId: string) {
  return db
    .selectFrom('conversation_messages as m')
    .innerJoin('conversations as c', 'c.id', 'm.conversation_id')
    .select([
      'm.conversation_id',
      'm.sender_role',
      'm.body',
      'm.photo_object_key',
      'c.tutor_user_id',
      'c.finder_user_id',
      'c.held_for_review_at',
    ])
    .where('m.id', '=', mensagemId);
}

/** A mensagem e as duas contas da conversa, como estão no banco. Sem regra. */
export function criarOrigemDaMensagemParaAviso(db: Db): OrigemDaMensagemParaAviso {
  return {
    async mensagem(mensagemId): Promise<MensagemGravadaParaAviso | undefined> {
      const linha = await construtorDaMensagemParaAviso(db, mensagemId).executeTakeFirst();
      if (linha === undefined) return undefined;
      return {
        conversa: linha.conversation_id as ConversationId,
        papelDoRemetente: linha.sender_role,
        texto: linha.body,
        temFoto: linha.photo_object_key !== null,
        contaDoTutor: linha.tutor_user_id as UserId,
        contaDoAchador: linha.finder_user_id === null ? null : (linha.finder_user_id as UserId),
        retidaParaRevisao: linha.held_for_review_at !== null,
      };
    },
  };
}
