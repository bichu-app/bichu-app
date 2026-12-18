import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
} from 'kysely';

import type { Database } from '../../../../shared/db/schema.js';
import type { Instant } from '../../../../shared/types/brands.js';
import type { RecorteDaAgenda } from '../../ports/network-repository.js';
import type { DependenciasDaRedeAdministrativaEmPostgres } from './kysely-rede-administrativa.js';
import { criarRedeAdministrativaRepository } from './kysely-rede-administrativa.js';
import { agendaOrdenada, construtorDaAgenda } from './kysely-network-repository.js';

/**
 * 18/12/2026: o cliente estava em Lins e a aba Rede veio vazia. O filtro de
 * cidade dos encontros comparava por `lower(e.city) = lower($1)`, que nao tira
 * acento, enquanto o diretorio e os perdidos ja comparavam por
 * `texto_para_busca`. Este arquivo le o SQL COMPILADO das duas listagens de
 * encontro (agenda publica e painel) e cobra a regra unica.
 */

const AGORA = 1_800_000_000_000 as Instant;

/** "Sao Paulo" com o til COMBINANTE (U+0303) e com o "a com til" composto. */
const SAO_PAULO_NFD = 'Sa\u0303o Paulo';
const SAO_PAULO_NFC = 'S\u00e3o Paulo';

const capturadas: CompiledQuery[] = [];

const semBanco = new Kysely<Database>({
  dialect: {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new PostgresIntrospector(db),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  },
  log: (evento) => {
    if (evento.level === 'query') capturadas.push(evento.query);
  },
});

/** Os dois lados passam pela funcao do banco, e nao so a coluna. */
const PREDICADO_NOVO = /texto_para_busca\(\s*"?e"?\."?city"?\s*\)\s*=\s*texto_para_busca\(\s*\$(\d+)\s*\)/;
const PREDICADO_VELHO = /lower\(\s*"?e"?\."?city"?\s*\)/;

function agenda(city: string): RecorteDaAgenda {
  return { when: 'upcoming', sort: 'proximos', agora: AGORA, page: 1, limit: 20, city };
}

function parametroDaCidade(compilada: CompiledQuery): unknown {
  const casou = PREDICADO_NOVO.exec(compilada.sql);
  assert.ok(
    casou !== null,
    `o recorte de cidade nao compara por \`texto_para_busca\` dos dois lados. SQL: ${compilada.sql}`,
  );
  return compilada.parameters[Number(casou[1]) - 1];
}

void describe('o filtro de cidade dos encontros ignora acento e caixa, como o diretorio', () => {
  void it('a agenda publica (e por ela a agenda por distancia) usa `texto_para_busca` dos dois lados', () => {
    for (const compilada of [
      construtorDaAgenda(semBanco, agenda('Lins')).compile(),
      agendaOrdenada(semBanco, agenda('Lins')).compile(),
    ]) {
      assert.doesNotMatch(compilada.sql, PREDICADO_VELHO, `sobrou \`lower(e.city)\`. SQL: ${compilada.sql}`);
      assert.equal(parametroDaCidade(compilada), 'Lins');
    }
  });

  void it('o parametro sai em NFC e aparado, venha a cidade em NFD ou com espaco', () => {
    assert.notEqual(SAO_PAULO_NFD, SAO_PAULO_NFC, 'a isca precisa ser NFD de verdade');
    const compilada = construtorDaAgenda(semBanco, agenda(`  ${SAO_PAULO_NFD} `)).compile();
    assert.equal(parametroDaCidade(compilada), SAO_PAULO_NFC);
  });

  void it('cidade vazia ou so de espaco nao recorta', () => {
    for (const vazia of ['', '   ']) {
      const compilada = construtorDaAgenda(semBanco, agenda(vazia)).compile();
      assert.doesNotMatch(compilada.sql, /texto_para_busca/, `recortou por cidade vazia. SQL: ${compilada.sql}`);
    }
  });

  void it('a listagem do PAINEL usa a mesma regra e o mesmo parametro NFC', async () => {
    capturadas.length = 0;
    const repositorio = criarRedeAdministrativaRepository({
      db: semBanco,
    } as DependenciasDaRedeAdministrativaEmPostgres);
    await repositorio.listarEncontros({
      city: SAO_PAULO_NFD,
      sort: 'agenda',
      agora: AGORA,
      page: 1,
      limit: 20,
    });
    assert.ok(capturadas.length >= 2, 'a listagem do painel faz a contagem e a pagina');
    for (const compilada of capturadas) {
      assert.doesNotMatch(compilada.sql, PREDICADO_VELHO, `sobrou \`lower(e.city)\`. SQL: ${compilada.sql}`);
      assert.equal(parametroDaCidade(compilada), SAO_PAULO_NFC);
    }
  });
});
