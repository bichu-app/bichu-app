/**
 * AS RODADAS DO EXPURGO DE CONTA, gravadas para o painel ler (decisão do cliente
 * de 19/12/2026; tabela `account_purge_runs`, migração `20261220000401`).
 *
 * Só números e o modo: a tabela não tem chave para `users`, e nada aqui recebe
 * conta. O que a rodada fez com cada conta continua na trilha
 * (`privacy.account_purged`), só no modo real.
 *
 * A guarda é de 90 dias, aplicada por quem grava: o worker roda a cada 15
 * minutos, e a tabela cresceria 96 linhas por dia sem teto.
 */
import { sql } from 'kysely';

import type { Db } from '../../../../shared/db/pool.js';
import type { IdGenerator } from '../../../../shared/ports/id-generator.js';
import type { Instant } from '../../../../shared/types/brands.js';
import type {
  ExecucaoDoExpurgo,
  RegistroDeExecucoesDoExpurgo,
} from '../../ports/expurgo-de-conta.js';

export const DIAS_DE_GUARDA_DAS_RODADAS = 90;

const DIA_EM_MS = 24 * 60 * 60 * 1000;

const MODO_NO_BANCO = { simulacao: 'dry_run', ligado: 'live' } as const;

export function criarRegistroDeExecucoesDoExpurgo(db: Db, ids: IdGenerator): RegistroDeExecucoesDoExpurgo {
  return {
    async registrar(execucao: ExecucaoDoExpurgo): Promise<void> {
      const passos = execucao.passos.map((p) => ({ step: p.passo, rows: p.linhas }));
      const guardaAte = new Date(execucao.inicio - DIAS_DE_GUARDA_DAS_RODADAS * DIA_EM_MS);
      await db.transaction().execute(async (trx) => {
        await trx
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
        await trx.deleteFrom('account_purge_runs').where('started_at', '<', guardaAte).execute();
      });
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
