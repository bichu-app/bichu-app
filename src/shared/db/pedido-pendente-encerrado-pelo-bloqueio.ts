import { sql, type CompiledQuery, type Kysely } from 'kysely';

import type { Database } from './schema.js';
import { comoData } from '../time/clock.js';
import type { Instant, UserId } from '../types/brands.js';

/**
 * **O BLOQUEIO ENCERRA O PEDIDO PENDENTE DO PAR** (cliente, 18/12/2026: *"pode
 * corrigir o pedido ao bloquear também"*).
 *
 * O defeito, medido em 18/12: `bloquear` gravava `user_blocks` e não tocava em
 * `user_connections`. O pedido pendente entre as duas contas continuava de pé, na
 * caixa de pedidos de quem recebeu, no número do badge "Pendentes" e no aviso de
 * pedido de conexão do sino.
 *
 * **Por que mora em `shared/db` e não no módulo de conexão.** O efeito tem de
 * acontecer NA MESMA TRANSAÇÃO do `INSERT` em `user_blocks`, e quem abre essa
 * transação é o repositório de segurança, que só enxerga `ports/` do módulo de
 * conexão. A porta `ConexaoSobBloqueio.desfazerPorBloqueio` existia para isto e
 * ninguém a chamava; chamá-la pela porta rodaria fora da transação. As duas
 * entradas, a porta e o bloqueio, executam ESTE construtor, e a regra é uma só.
 *
 * **O que a instrução faz, numa escrita só:**
 *
 *   1. **apaga a linha pendente do par**, seja quem for que pediu: o par tem UMA
 *      linha (`user_connections_um_par_uma_linha`), e por isso "nos dois
 *      sentidos" é o par canônico (`pair_low`, `pair_high`), não duas buscas.
 *      `DELETE` porque é assim que o produto já encerra um pendente sem resposta:
 *      cancelar é `DELETE` (`construtorDoEncerramento`). Recusar NÃO serve aqui: a
 *      recusa grava `declined` com 90 dias de descanso, e para quem pediu ela
 *      continua aparecendo como "enviado" até expirar, que é exatamente o pedido
 *      que não pode continuar existindo;
 *   2. **dispensa o aviso de pedido de conexão daquela linha** (`dismissed_at`,
 *      o mesmo apagamento lógico do "x" da caixa, `notificacao_dispensar`): sai
 *      da lista e do sino. Apagar a linha do aviso seria o `DELETE` que a
 *      `20261020000011` proíbe, e só limpar o destino deixaria o aviso contando.
 *
 * **O que ela NÃO faz, de propósito:**
 *
 *   * **não toca a conexão aceita.** Até aqui o bloqueio não desfazia conexão, e
 *     continua não desfazendo: a aresta `accepted` fica, e as superfícies que a
 *     leem já filtram por `bloqueio_entre`;
 *   * **não toca a recusa** (`declined`): apagá-la apagaria também o descanso de
 *     90 dias, e o desbloqueio liberaria um pedido novo a quem foi recusado. A
 *     caixa de enviados a esconde enquanto houver bloqueio, na leitura;
 *   * **não avisa ninguém.** `DELETE` não dispara o gatilho de aviso
 *     (`user_connections_avisa_quem_recebeu` ouve `INSERT` e `UPDATE OF
 *     requested_at`), e não existe aviso de recusa no produto;
 *   * **não filtra por conta habilitada**: o bloqueio limpa o par mesmo com uma
 *     das pontas desabilitada.
 *
 * Idempotente: sobre um par já limpo apaga zero linhas e não falha. Desbloquear
 * não devolve nada, porque não há o que devolver: a linha não existe mais.
 */
export function construtorDoPendenteEncerradoPeloBloqueio(
  db: Kysely<Database>,
  um: UserId,
  outro: UserId,
  agora: Instant,
): CompiledQuery<{ readonly ref: string }> {
  return sql<{ readonly ref: string }>`
    WITH encerrados AS (
      DELETE FROM user_connections c
      WHERE c.pair_low = least(${um}::uuid, ${outro}::uuid)
        AND c.pair_high = greatest(${um}::uuid, ${outro}::uuid)
        AND c.state = 'pending'
      RETURNING c.id, c.ref
    ),
    avisos AS (
      UPDATE notification_items i
      SET dismissed_at = COALESCE(i.dismissed_at, ${comoData(agora)}::timestamptz)
      FROM encerrados e
      WHERE i.item_kind = 'connection_requested'
        AND i.source_kind = 'connection_request'
        AND i.source_id = e.id
      RETURNING i.id
    )
    SELECT e.ref FROM encerrados e
  `.compile(db);
}
