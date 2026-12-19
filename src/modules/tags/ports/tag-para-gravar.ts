import type { TransacaoDeEscrita } from '../../audit/ports/audit-log.js';

/**
 * A tag cujo endereco o painel grava no chip NFC da plaquinha (decisao do cliente,
 * 19/12/2026). So o que a revelacao precisa: o `id` para a trilha e o cifrado para
 * decifrar. Nunca o codigo em claro, que so existe dentro do servico, na memoria,
 * pelo tempo de montar a resposta.
 */
export interface TagParaGravar {
  readonly tagId: string;
  readonly codeCiphertext: Uint8Array;
}

export interface LeitorDaTagParaGravar {
  /**
   * A tag ATIVA mais recente do pet do pedido, com o dono do pet igual a quem pediu
   * na MESMA clausula `WHERE`: pet transferido depois do pedido nao entrega as tags
   * do tutor novo ao endereco do antigo. Tag revogada nao tem cifrado (ADR-0004) e
   * nao sai. `undefined` quando nao ha o que gravar.
   */
  tagAtivaDoPedido(trx: TransacaoDeEscrita, pedidoId: string): Promise<TagParaGravar | undefined>;
}
