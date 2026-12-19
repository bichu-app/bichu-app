import { sql, type CompiledQuery, type Kysely, type RawBuilder } from 'kysely';

import type { Database } from './schema.js';
import { comoData } from '../time/clock.js';
import type { Instant, UserId } from '../types/brands.js';

/**
 * **O BLOQUEIO DESFAZ O PAR: o pedido pendente E a conexão aceita.** Duas
 * decisões do cliente em 18/12/2026: *"pode corrigir o pedido ao bloquear
 * também"* e *"sim, bloquear também desfaz a conexão"*.
 *
 * O defeito, medido em 18/12: `bloquear` gravava `user_blocks` e não tocava em
 * `user_connections`. O pedido pendente continuava na caixa de quem recebeu, no
 * badge "Pendentes" e no sino, e a conexão aceita continuava na lista de
 * conexões e nas contagens.
 *
 * **Por que mora em `shared/db` e não no módulo de conexão.** O efeito tem de
 * acontecer NA MESMA TRANSAÇÃO do `INSERT` em `user_blocks`, e quem abre essa
 * transação é o repositório de segurança, que só enxerga `ports/` do módulo de
 * conexão. A porta `ConexaoSobBloqueio.desfazerPorBloqueio` existia para isto e
 * ninguém a chamava; chamá-la pela porta rodaria fora da transação. As duas
 * entradas, a porta e o bloqueio, executam ESTE construtor, e a regra é uma só.
 *
 * **O MESMO CAMINHO DE DADOS DO "DESFAZER CONEXÃO".** A rota de desfazer
 * (`construtorDoEncerramento`, `feito = 'undone'`) apaga a linha `accepted` de
 * `user_connections`, e é só isso: nenhuma coluna de outra tabela muda, nenhum
 * aviso nasce, e contadores, vitrine, mural e conversa leem a ausência da linha.
 * Aqui é o mesmo `DELETE` da mesma linha. Quem pergunta "estão conectados?"
 * (`EXISTS ... state = 'accepted'`) recebe a mesma resposta pelos dois caminhos.
 * Cancelar o pendente também é `DELETE` no produto, e por isso o pendente sai
 * do mesmo jeito.
 *
 * **O que a instrução faz, numa escrita só:**
 *
 *   1. **apaga a linha `pending` ou `accepted` do par**, seja quem for que
 *      pediu: o par tem UMA linha (`user_connections_um_par_uma_linha`), e por
 *      isso "nos dois sentidos" é o par canônico (`pair_low`, `pair_high`);
 *   2. **dispensa o aviso de pedido de conexão da linha que era PENDENTE**
 *      (`dismissed_at`, o mesmo apagamento lógico do "x" da caixa): sai da lista
 *      e do sino. O da conexão aceita não é tocado, porque desfazer a conexão
 *      também não o toca.
 *
 * **O que ela NÃO faz, de propósito:**
 *
 *   * **não toca a recusa** (`declined`): apagá-la apagaria o descanso de 90
 *     dias, e o desbloqueio liberaria pedido novo a quem foi recusado. A caixa de
 *     enviados a esconde enquanto houver bloqueio, na leitura;
 *   * **não avisa ninguém.** `DELETE` não dispara o gatilho de aviso
 *     (`user_connections_avisa_quem_recebeu` ouve `INSERT` e `UPDATE OF
 *     requested_at`), e não existe aviso de recusa nem de conexão desfeita;
 *   * **não filtra por conta habilitada**: o bloqueio limpa o par mesmo com uma
 *     das pontas desabilitada.
 *
 * Idempotente: sobre um par já limpo apaga zero linhas e não falha. Desbloquear
 * não refaz nada, porque a linha não existe mais.
 */
export function construtorDoParDesfeitoPeloBloqueio(
  db: Kysely<Database>,
  um: UserId,
  outro: UserId,
  agora: Instant,
): CompiledQuery<{ readonly ref: string }> {
  return sql<{ readonly ref: string }>`
    WITH desfeitas AS (
      DELETE FROM user_connections c
      WHERE c.pair_low = least(${um}::uuid, ${outro}::uuid)
        AND c.pair_high = greatest(${um}::uuid, ${outro}::uuid)
        AND c.state IN ('pending', 'accepted')
      RETURNING c.id, c.ref, c.state
    ),
    avisos AS (
      UPDATE notification_items i
      SET dismissed_at = COALESCE(i.dismissed_at, ${comoData(agora)}::timestamptz)
      FROM desfeitas e
      WHERE e.state = 'pending'
        AND i.item_kind = 'connection_requested'
        AND i.source_kind = 'connection_request'
        AND i.source_id = e.id
      RETURNING i.id
    )
    SELECT e.ref FROM desfeitas e
  `.compile(db);
}

/**
 * **A CONEXÃO ACEITA QUE CONTA**, como predicado sobre o apelido da linha de
 * `user_connections`: `accepted` e SEM bloqueio entre as duas pontas.
 *
 * Bloquear desfaz a conexão desde 18/12/2026, mas as aceitas que já existiam
 * entre contas bloqueadas continuam no banco, e nada em produção é reescrito por
 * esta mudança. Elas somem NA LEITURA: toda lista e toda contagem de conexão
 * aceita passa por aqui, para que a lista, o `connected_count`, o
 * `connections_count` de outra pessoa e os tetos digam o mesmo número.
 */
export function conexaoAceitaSemBloqueio(apelido: 'c' | 'o' | 'uc'): RawBuilder<boolean> {
  const t = sql.raw(apelido);
  return sql<boolean>`(${t}.state = 'accepted'
    AND NOT bloqueio_entre(${t}.requester_user_id, ${t}.addressee_user_id))`;
}
