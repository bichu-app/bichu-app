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
import type { ConversationId, UserId } from '../../../../shared/types/brands.js';
import {
  construtorDaAberturaPorConexao,
  construtorDaConversaDaConexao,
} from './kysely-conversation-repository.js';

/**
 * **A ABERTURA DA CONVERSA ENTRE CONEXÕES, lida no SQL compilado.**
 *
 * O recorte de quem pode abrir mora na cláusula `WHERE` (ADR-0021), e não num
 * `if`: este arquivo prova ONDE cada predicado mora, sem banco. O irmão de
 * integração (`tests/integration/conversa-entre-conexoes.test.ts`) prova o que o
 * Postgres faz com ele.
 *
 * As DUAS consultas carregam o recorte inteiro, e não só a que insere: a que
 * encontra a conversa existente também precisa dele, senão a conversa de uma
 * conexão desfeita (ou de um par bloqueado) voltaria por ela, aberta.
 */
const CHAMADOR = '018f3a2b-0000-7000-8000-0000000000aa' as UserId;
const CONVERSA = '018f3a2b-0000-7000-8000-0000000000cc' as ConversationId;
const APELIDO = 'marina-souza';

const semBanco = new Kysely<Database>({
  dialect: {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new PostgresIntrospector(db),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  },
});

interface Compilada {
  readonly sql: string;
  readonly parameters: readonly unknown[];
}

const asDuas = (): { nome: string; compilada: Compilada }[] => [
  {
    nome: 'a abertura',
    compilada: construtorDaAberturaPorConexao(semBanco, {
      id: CONVERSA,
      chamador: CHAMADOR,
      apelido: APELIDO,
    }),
  },
  {
    nome: 'a conversa que já existe',
    compilada: construtorDaConversaDaConexao(semBanco, CHAMADOR, APELIDO),
  },
];

const PREDICADOS: readonly { nome: string; re: RegExp; porque: string }[] = [
  {
    nome: 'a conexão ACEITA',
    re: /uc\.state = 'accepted'/,
    porque: 'pendente e recusado não são conexão: o cliente decidiu que CONECTADOS conversam',
  },
  {
    nome: 'as duas pontas da aresta, nos dois sentidos',
    re: /\(uc\.requester_user_id = \$\d+::uuid AND uc\.addressee_user_id = u\.id\)\s*OR \(uc\.requester_user_id = u\.id AND uc\.addressee_user_id = \$\d+::uuid\)/,
    porque: 'a conexão é simétrica: quem pediu e quem aceitou abrem a mesma conversa',
  },
  {
    nome: 'bloqueio em qualquer sentido',
    re: /NOT bloqueio_entre\(\$\d+::uuid, u\.id\)/,
    porque: 'o bloqueado não alcança quem bloqueou, nem por mensagem',
  },
  {
    nome: 'conta habilitada da outra ponta',
    re: /conta_habilitada\(u\.id\)/,
    porque: 'conta desabilitada não é encontrada em nenhuma funcionalidade (cliente, 17/10/2026)',
  },
  {
    nome: 'conta habilitada de quem chama',
    re: /conta_habilitada\(\$\d+::uuid\)/,
    porque: 'quem desabilitou a própria conta continua com token válido até ele vencer',
  },
  {
    nome: 'perfil denunciado por quem chama',
    re: /NOT perfil_ocultado_para_quem_denunciou\(u\.public_ref, \$\d+::uuid\)/,
    porque: 'o mesmo recorte do perfil e do pedido por apelido',
  },
  {
    nome: 'apelido de PESSOA',
    re: /h\.kind = 'pessoa'/,
    porque: 'apelido reservado ou de estabelecimento não é gente com quem conversar',
  },
  {
    nome: 'não é o próprio chamador',
    re: /u\.id <> \$\d+::uuid/,
    porque: 'conversa consigo mesmo faria o papel do chamador responder duas coisas',
  },
];

void describe('a abertura da conversa entre conexões carrega o recorte no WHERE', () => {
  for (const { nome: predicado, re, porque } of PREDICADOS) {
    void it(`${predicado}, nas duas consultas`, () => {
      for (const { nome, compilada } of asDuas()) {
        assert.match(compilada.sql, re, `${nome} perdeu: ${predicado}. ${porque}. SQL: ${compilada.sql}`);
      }
    });
  }

  void it('todo parâmetro de usuário ligado nas duas consultas é o CHAMADOR', () => {
    for (const { nome, compilada } of asDuas()) {
      const ligados = [...compilada.sql.matchAll(/\$(\d+)::uuid/g)].map(
        (achado) => compilada.parameters[Number(achado[1]) - 1],
      );
      assert.ok(ligados.length >= 5, `${nome}: o chamador sumiu de algum predicado. SQL: ${compilada.sql}`);
      for (const valor of ligados) {
        assert.equal(
          valor,
          CHAMADOR,
          `${nome}: coluna certa, valor errado (${String(valor)}). SQL: ${compilada.sql}`,
        );
      }
    }
  });

  void it('o par é ORDENADO (menor, maior), e a unicidade é a do índice parcial', () => {
    const { sql } = construtorDaAberturaPorConexao(semBanco, {
      id: CONVERSA,
      chamador: CHAMADOR,
      apelido: APELIDO,
    });
    assert.match(sql, /least\(\$\d+::uuid, alvo\.id\), greatest\(\$\d+::uuid, alvo\.id\)/);
    assert.match(
      sql,
      /ON CONFLICT \(tutor_user_id, finder_user_id\) WHERE origin = 'connection' DO NOTHING/,
      'sem o alvo do conflito igual ao índice parcial, a segunda abertura LANÇA em vez de cair na que existe',
    );
    assert.match(sql, /'connection'/, 'a origem tem de ser escrita: o DEFAULT é a do achado');
  });

  void it('a conversa existente: mesmo par, origem de conexão, e não removida pela moderação', () => {
    const { sql } = construtorDaConversaDaConexao(semBanco, CHAMADOR, APELIDO);
    assert.match(sql, /c\.tutor_user_id = least\(\$\d+::uuid, alvo\.id\)/);
    assert.match(sql, /c\.finder_user_id = greatest\(\$\d+::uuid, alvo\.id\)/);
    assert.match(sql, /c\.origin = 'connection'/);
    assert.match(sql, /c\.moderation_removed_at IS NULL/);
  });

  void it('ISCA: a varredura REPROVA uma abertura sem o predicado de conexão aceita', () => {
    const { sql } = construtorDaAberturaPorConexao(semBanco, {
      id: CONVERSA,
      chamador: CHAMADOR,
      apelido: APELIDO,
    });
    const sem = sql.replace(/uc\.state = 'accepted'/g, "uc.state IS NOT NULL");
    assert.doesNotMatch(sem, PREDICADOS[0]?.re ?? /$^/);
  });
});
