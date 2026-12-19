/**
 * AS CONTAS EM EXCLUSÃO, para o painel (decisão do cliente de 19/12/2026).
 *
 * "Em exclusão" é o MESMO recorte das candidatas do expurgo
 * (`kysely-expurgo-de-conta.ts`): `status = 'deletion_requested'` com
 * `deleted_at` preenchido. A lápide continua nesse recorte depois do expurgo
 * (`purged_at` preenchido), e é assim que o painel mostra "já expurgada".
 *
 * A consulta seleciona SÓ `handle`, `deletion_requested_at` e `purged_at`: a
 * projeção mínima de D53 começa aqui, e não no filtro da resposta.
 */
import { sql } from 'kysely';

import type { Db, DbTransaction } from '../../../../shared/db/pool.js';
import type { AdminAccountId, Instant } from '../../../../shared/types/brands.js';
import type { ContagemNaTrilha, TrilhaTransacional } from '../../../audit/ports/audit-log.js';
import {
  ACAO_DA_LEITURA,
  type ContaEmExclusao,
  type ContasEmExclusaoRepository,
  type TransacaoDasContasEmExclusao,
} from '../../ports/contas-em-exclusao.js';
import type { RegistroDeExecucoesDoExpurgo } from '../../ports/expurgo-de-conta.js';

const PREFIXO_DA_TRAVA = `${ACAO_DA_LEITURA}:`;

export interface DependenciasDasContasEmExclusaoEmPostgres {
  readonly db: Db;
  readonly trilha: TrilhaTransacional;
  readonly contagem: ContagemNaTrilha;
  readonly execucoes: RegistroDeExecucoesDoExpurgo;
}

function transacao(
  trx: DbTransaction,
  deps: DependenciasDasContasEmExclusaoEmPostgres,
): TransacaoDasContasEmExclusao {
  return {
    async travarLeitura(conta: AdminAccountId) {
      await sql`select pg_advisory_xact_lock(hashtext(${PREFIXO_DA_TRAVA + conta}))`.execute(trx);
    },

    async linhasDevolvidasDesde(conta, desde) {
      const r = await deps.contagem.somarNaJanela(trx, {
        actorAdminId: conta,
        action: ACAO_DA_LEITURA,
        campo: 'rows_returned',
        desde: new Date(desde),
      });
      return {
        total: r.total,
        maisAntiga: r.maisAntigo === null ? null : (r.maisAntigo.getTime() as Instant),
      };
    },

    async listar(recorte) {
      let base = trx
        .selectFrom('users')
        .where('status', '=', 'deletion_requested')
        .where('deleted_at', 'is not', null)
        .where('deletion_requested_at', 'is not', null);
      if (recorte.estado === 'pending') base = base.where('purged_at', 'is', null);
      if (recorte.estado === 'purged') base = base.where('purged_at', 'is not', null);

      const contagem = await base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirst();
      const linhas = await base
        .select(['handle', 'deletion_requested_at', 'purged_at'])
        // Da mais recente para a mais antiga; o desempate pelo id so fixa a
        // ordem entre paginas, e o id nao sai daqui.
        .orderBy('deletion_requested_at', 'desc')
        .orderBy('id', 'desc')
        .limit(recorte.limit)
        .offset((recorte.page - 1) * recorte.limit)
        .execute();

      const itens = linhas.map(
        (l): ContaEmExclusao => ({
          apelido: l.handle,
          pedidaEm: (l.deletion_requested_at as Date).getTime() as Instant,
          expurgadaEm: l.purged_at === null ? null : (l.purged_at.getTime() as Instant),
        }),
      );
      return { itens, total: Number(contagem?.total ?? 0) };
    },

    registrarNaTrilha: (evento) => deps.trilha.recordIn(trx, evento),
  };
}

export function criarContasEmExclusaoRepository(
  deps: DependenciasDasContasEmExclusaoEmPostgres,
): ContasEmExclusaoRepository {
  const { db } = deps;
  return {
    emTransacao: (trabalho) => db.transaction().execute((trx) => trabalho(transacao(trx, deps))),

    async contar(corte) {
      const r = await sql<{ aguardando: string; vencidas: string; expurgadas: string }>`
        SELECT
          count(*) FILTER (WHERE purged_at IS NULL AND deletion_requested_at > ${new Date(corte)}) AS aguardando,
          count(*) FILTER (WHERE purged_at IS NULL AND deletion_requested_at <= ${new Date(corte)}) AS vencidas,
          count(*) FILTER (WHERE purged_at IS NOT NULL) AS expurgadas
          FROM users
         WHERE status = 'deletion_requested' AND deleted_at IS NOT NULL
           AND deletion_requested_at IS NOT NULL`.execute(db);
      const l = r.rows[0];
      return {
        aguardando: Number(l?.aguardando ?? 0),
        vencidas: Number(l?.vencidas ?? 0),
        expurgadas: Number(l?.expurgadas ?? 0),
      };
    },

    ultimaExecucao: () => deps.execucoes.ultima(),
  };
}
