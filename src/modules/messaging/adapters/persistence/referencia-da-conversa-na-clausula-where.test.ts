import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
} from 'kysely';

import type { Database } from '../../../../shared/db/schema.js';
import type { UserId } from '../../../../shared/types/brands.js';
import {
  construtorDaContagemDoChamador,
  construtorDaListaDoChamador,
} from './kysely-conversation-repository.js';
import { construtorDaMensagemParaAviso } from './kysely-origem-da-mensagem-para-aviso.js';

const CHAMADOR = '018f3a2b-0000-7000-8000-0000000000aa' as UserId;
const REF = 'Qx7pZr3XmBvNs2TdLk9wAa';

const semBanco = new Kysely<Database>({
  dialect: {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new PostgresIntrospector(db),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  },
});

function clausulaWhere(sql: string): string {
  const corte = sql.lastIndexOf(' where "conversations"');
  return corte >= 0 ? sql.slice(corte) : sql.slice(sql.indexOf(' where '));
}

void describe('`listConversations?ref=`: a referência recorta DENTRO das conversas de quem chama', () => {
  void it('a lista leva a referência E as duas pontas do chamador no mesmo WHERE', () => {
    const { sql, parameters } = construtorDaListaDoChamador(semBanco, CHAMADOR, {
      limit: 20,
      depoisDe: undefined,
      termo: undefined,
      ref: REF,
    }).compile();
    const where = clausulaWhere(sql);
    assert.match(where, /"conversations"\."ref" = \$\d+/);
    assert.match(where, /"conversations"\."tutor_user_id" = \$\d+/);
    assert.match(where, /"conversations"\."finder_user_id" = \$\d+/);
    assert.ok(parameters.includes(REF));
    assert.ok(parameters.includes(CHAMADOR));
  });

  void it('a contagem do total usa o MESMO recorte', () => {
    const { sql, parameters } = construtorDaContagemDoChamador(
      semBanco,
      CHAMADOR,
      undefined,
      REF,
    ).compile();
    assert.match(clausulaWhere(sql), /"conversations"\."ref" = \$\d+/);
    assert.ok(parameters.includes(REF));
  });

  void it('sem `ref`, nada muda: o recorte não aparece', () => {
    const { sql } = construtorDaListaDoChamador(semBanco, CHAMADOR, {
      limit: 20,
      depoisDe: undefined,
      termo: undefined,
    }).compile();
    assert.doesNotMatch(sql, /"conversations"\."ref" =/);
  });

  void it('a leitura sai com a referência, para o contrato e para o push', () => {
    const { sql } = construtorDaListaDoChamador(semBanco, CHAMADOR, {
      limit: 20,
      depoisDe: undefined,
      termo: undefined,
    }).compile();
    assert.match(sql, /select "conversations"\."id", "conversations"\."ref"/);
  });
});

void describe('a mensagem para o push é lida pelo id dela', () => {
  void it('um id, uma linha: a consulta filtra pela mensagem', () => {
    const { sql, parameters } = construtorDaMensagemParaAviso(semBanco, 'mensagem-1').compile();
    assert.match(sql, /where "m"\."id" = \$1/);
    assert.deepEqual(parameters, ['mensagem-1']);
  });
});
