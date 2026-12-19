/**
 * A consulta da tag que o painel grava no chip (decisao do cliente, 19/12/2026),
 * compilada sem banco: o que autoriza a revelacao esta no `WHERE`, e e la que este
 * arquivo olha.
 */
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
import { construtorDaTagParaGravar } from './kysely-tag-para-gravar.js';

const PEDIDO = '018f3a2b-0000-7000-8000-0000000000e1';

const semBanco = new Kysely<Database>({
  dialect: {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new PostgresIntrospector(db),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  },
});

void describe('a tag para gravar: o que autoriza esta no WHERE', () => {
  const { sql, parameters } = construtorDaTagParaGravar(semBanco, PEDIDO).compile();

  void it('o dono do pet e quem pediu, na mesma clausula', () => {
    assert.match(
      sql,
      /"pets"\."owner_user_id"\s*=\s*"collar_tag_requests"\."requested_by"/,
      'REPROVA: o dono do pet saiu do WHERE. Pet transferido depois do pedido entregaria ' +
        `as tags do tutor novo ao endereco do antigo. SQL: ${sql}`,
    );
  });

  void it('o pedido e o do parametro', () => {
    assert.match(sql, /"collar_tag_requests"\."id"\s*=\s*\$\d+/);
    assert.ok(parameters.includes(PEDIDO));
  });

  void it('so tag ativa, com cifrado, de pet nao excluido', () => {
    assert.match(sql, /"pet_tags"\."status"\s*=\s*\$\d+/);
    assert.ok(parameters.includes('active'), 'REPROVA: a tag revogada tambem sairia.');
    assert.match(sql, /"pet_tags"\."code_ciphertext"\s+is not null/);
    assert.match(sql, /"pets"\."deleted_at"\s+is\s+null/);
  });

  void it('uma tag so, a mais recente', () => {
    assert.match(sql, /order by "pet_tags"\."created_at" desc/);
    assert.match(sql, /limit \$\d+/);
    assert.ok(parameters.includes(1));
  });

  void it('nao le o codigo em claro de lugar nenhum: so o cifrado e o id', () => {
    const selecionado = sql.slice(0, sql.indexOf(' from '));
    assert.deepEqual(
      [...selecionado.matchAll(/"pet_tags"\."(\w+)"/g)].map((m) => m[1]).sort(),
      ['code_ciphertext', 'id'],
    );
  });
});
