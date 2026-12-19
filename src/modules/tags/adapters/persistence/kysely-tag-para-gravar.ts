import type { DbExecutor } from '../../../../shared/db/pool.js';
import type { LeitorDaTagParaGravar, TagParaGravar } from '../../ports/tag-para-gravar.js';

/**
 * A consulta da tag que o painel grava no chip, exposta para o teste que compila o
 * SQL sem banco e confere o `WHERE` (`tag-para-gravar.test.ts`).
 *
 * **O dono do pet e quem pediu, no mesmo `WHERE`**, e nao num `if` depois: o pedido
 * guarda o endereco de quem pediu, e se o pet mudou de dono as tags que existem
 * agora sao do tutor novo. Entrega-las ao endereco do antigo seria entregar uma
 * credencial (ADR-0004) a quem nao e mais dono.
 */
export function construtorDaTagParaGravar(db: DbExecutor, pedidoId: string) {
  return db
    .selectFrom('pet_tags')
    .innerJoin('pets', 'pets.id', 'pet_tags.pet_id')
    .innerJoin('collar_tag_requests', 'collar_tag_requests.pet_id', 'pet_tags.pet_id')
    .select(['pet_tags.id as id', 'pet_tags.code_ciphertext as code_ciphertext'])
    .where('collar_tag_requests.id', '=', pedidoId)
    .whereRef('pets.owner_user_id', '=', 'collar_tag_requests.requested_by')
    .where('pets.deleted_at', 'is', null)
    .where('pet_tags.status', '=', 'active')
    .where('pet_tags.code_ciphertext', 'is not', null)
    .orderBy('pet_tags.created_at', 'desc')
    .orderBy('pet_tags.id', 'desc')
    .limit(1);
}

export function criarLeitorDaTagParaGravar(): LeitorDaTagParaGravar {
  return {
    async tagAtivaDoPedido(trx, pedidoId): Promise<TagParaGravar | undefined> {
      const linha = await construtorDaTagParaGravar(trx, pedidoId).executeTakeFirst();
      if (linha === undefined || linha.code_ciphertext === null) return undefined;
      return { tagId: linha.id, codeCiphertext: Uint8Array.from(linha.code_ciphertext) };
    },
  };
}
