/**
 * AS RODADAS DO EXPURGO DE CONTA, gravadas para o painel ler (decisão do cliente
 * de 19/12/2026; tabela `account_purge_runs`, migração `20261220000401`).
 *
 * Só números e o modo: a tabela não tem chave para `users`, e nada aqui recebe
 * conta. O que a rodada fez com cada conta continua na trilha
 * (`privacy.account_purged`), só no modo real.
 *
 * Nada é apagado daqui: apagar por prazo exige decisão escrita (portão da
 * retenção declarada, ADR-0010 emenda 6), e o cliente não decidiu um. São 96
 * linhas de números por dia, uma por rodada do worker.
 */
import { sql } from 'kysely';

import type { Db } from '../../../../shared/db/pool.js';
import type { IdGenerator } from '../../../../shared/ports/id-generator.js';
import type { Instant } from '../../../../shared/types/brands.js';
import type {
  ExecucaoDoExpurgo,
  RegistroDeExecucoesDoExpurgo,
} from '../../ports/expurgo-de-conta.js';

const MODO_NO_BANCO = { simulacao: 'dry_run', ligado: 'live' } as const;

export function criarRegistroDeExecucoesDoExpurgo(db: Db, ids: IdGenerator): RegistroDeExecucoesDoExpurgo {
  return {
    async registrar(execucao: ExecucaoDoExpurgo): Promise<void> {
      const passos = execucao.passos.map((p) => ({ step: p.passo, rows: p.linhas }));
      await db
          .insertInto('account_purge_runs')
          .values({
            id: ids.uuidv7(),
            mode: MODO_NO_BANCO[execucao.modo],
            started_at: new Date(execucao.inicio),
            finished_at: new Date(execucao.fim),
            examined_count: execucao.examinadas,
            purged_count: execucao.expurgadas,
            failed_count: execucao.falhas,
            objects_count: execucao.objetos,
            steps: JSON.stringify(passos),
          })
          .execute();
    },

    async ultima(): Promise<ExecucaoDoExpurgo | null> {
      const linha = await db
        .selectFrom('account_purge_runs')
        .select([
          'mode',
          'started_at',
          'finished_at',
          'examined_count',
          'purged_count',
          'failed_count',
          'objects_count',
          sql<{ step: string; rows: number }[]>`steps`.as('steps'),
        ])
        .orderBy('started_at', 'desc')
        .orderBy('id', 'desc')
        .limit(1)
        .executeTakeFirst();
      if (linha === undefined) return null;
      return {
        modo: linha.mode === 'live' ? 'ligado' : 'simulacao',
        inicio: linha.started_at.getTime() as Instant,
        fim: linha.finished_at.getTime() as Instant,
        examinadas: linha.examined_count,
        expurgadas: linha.purged_count,
        falhas: linha.failed_count,
        objetos: linha.objects_count,
        passos: linha.steps.map((p) => ({ passo: p.step, linhas: p.rows })),
      };
    },
  };
}
