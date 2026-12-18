import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type DatabaseConnection,
  type Driver,
  type QueryResult,
} from 'kysely';

import type { Database } from '../../../../shared/db/schema.js';
import type { Instant, UserId } from '../../../../shared/types/brands.js';
import type { RefPublicoDaPessoa } from '../../ports/safety-repository.js';
import { criarSafetyRepository } from './kysely-safety-repository.js';

/**
 * **BLOQUEAR DESFAZ O PAR, NA MESMA TRANSAÇÃO**: o pedido pendente e a conexão
 * aceita (cliente, 18/12/2026: *"pode corrigir o pedido ao bloquear também"* e
 * *"sim, bloquear também desfaz a conexão"*).
 *
 * O banco aqui é de mentira e registra, na ordem, cada instrução e cada marca de
 * transação. O que se mede é a FORMA da escrita: o `INSERT` em `user_blocks` e o
 * `DELETE` do pendente entre o mesmo `BEGIN` e o mesmo `COMMIT`, e o `ROLLBACK`
 * quando a segunda instrução falha. O efeito em linhas de verdade está em
 * `tests/integration/lista-das-proprias-conexoes.test.ts`.
 */

const CHAMADOR = '018f3a2b-0000-7000-8000-0000000000aa' as UserId;
const ALVO = '018f3a2b-0000-7000-8000-0000000000bb';
const REF_DO_ALVO = 'refPublicaDoAlvo000000' as RefPublicoDaPessoa;
const AGORA = 1_790_000_000_000 as Instant;

interface Bancada {
  readonly registro: string[];
  readonly db: Kysely<Database>;
}

function bancada(falharNoEncerramento = false): Bancada {
  const registro: string[] = [];
  const conexao: DatabaseConnection = {
    executeQuery: <R>(consulta: { sql: string }): Promise<QueryResult<R>> => {
      registro.push(consulta.sql);
      if (/from "users"/i.test(consulta.sql)) {
        return Promise.resolve({ rows: [{ id: ALVO }] as R[] });
      }
      if (falharNoEncerramento && /delete from user_connections/i.test(consulta.sql)) {
        return Promise.reject(new Error('falha simulada no encerramento'));
      }
      return Promise.resolve({ rows: [] as R[] });
    },
    streamQuery: () => {
      throw new Error('o banco de mentira não transmite');
    },
  };
  const driver: Driver = {
    init: () => Promise.resolve(),
    acquireConnection: () => Promise.resolve(conexao),
    beginTransaction: () => {
      registro.push('BEGIN');
      return Promise.resolve();
    },
    commitTransaction: () => {
      registro.push('COMMIT');
      return Promise.resolve();
    },
    rollbackTransaction: () => {
      registro.push('ROLLBACK');
      return Promise.resolve();
    },
    releaseConnection: () => Promise.resolve(),
    destroy: () => Promise.resolve(),
  };
  const db = new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => driver,
      createIntrospector: (instancia) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { registro, db };
}

const ids = {
  uuidv7: () => '018f3a2b-0000-7000-8000-0000000000cc',
  opaqueToken: () => 'token' as never,
  random128: () => Buffer.alloc(16),
  random80: () => Buffer.alloc(10),
};

function marcas(registro: readonly string[]): string[] {
  return registro.map((linha) => {
    if (linha === 'BEGIN' || linha === 'COMMIT' || linha === 'ROLLBACK') return linha;
    if (/insert into user_blocks/i.test(linha)) return 'INSERT user_blocks';
    if (/delete from user_connections/i.test(linha)) return 'DESFAZ par';
    if (/from "users"/i.test(linha)) return 'LÊ alvo';
    return 'OUTRA';
  });
}

void describe('bloquear: o pedido pendente do par sai na mesma transação do bloqueio', () => {
  void it('o INSERT do bloqueio e o encerramento do pendente ficam entre o mesmo BEGIN e COMMIT', async () => {
    const { registro, db } = bancada();
    const desfecho = await criarSafetyRepository(db, ids).bloquear(CHAMADOR, REF_DO_ALVO, AGORA);

    assert.equal(desfecho, 'feito');
    assert.deepEqual(marcas(registro), [
      'LÊ alvo',
      'BEGIN',
      'INSERT user_blocks',
      'DESFAZ par',
      'COMMIT',
    ]);
  });

  void it('o encerramento alcança o par nos dois sentidos: pendente e aceita', async () => {
    const { registro, db } = bancada();
    await criarSafetyRepository(db, ids).bloquear(CHAMADOR, REF_DO_ALVO, AGORA);

    const encerramento = registro.find((linha) => /delete from user_connections/i.test(linha));
    assert.ok(encerramento !== undefined);
    assert.match(encerramento, /c\.pair_low = least\(/i);
    assert.match(encerramento, /c\.pair_high = greatest\(/i);
    assert.match(
      encerramento,
      /c\.state IN \('pending', 'accepted'\)/i,
      'o pedido pendente e a conexão aceita saem juntos (cliente, 18/12/2026)',
    );
    assert.doesNotMatch(encerramento, /'declined'/i, 'a recusa guarda o descanso de 90 dias');
    assert.match(encerramento, /update notification_items/i, 'o aviso do pedido sai do sino');
  });

  void it('se o encerramento falha, o bloqueio também não fica: ROLLBACK e não COMMIT', async () => {
    const { registro, db } = bancada(true);
    await assert.rejects(
      criarSafetyRepository(db, ids).bloquear(CHAMADOR, REF_DO_ALVO, AGORA),
      /falha simulada/,
    );
    assert.deepEqual(marcas(registro), [
      'LÊ alvo',
      'BEGIN',
      'INSERT user_blocks',
      'DESFAZ par',
      'ROLLBACK',
    ]);
  });
});
