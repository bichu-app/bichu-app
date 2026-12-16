import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type DatabaseConnection,
  type Driver,
  type QueryResult,
} from 'kysely';

import type { Db } from '../../../../shared/db/pool.js';
import type { Database } from '../../../../shared/db/schema.js';
import type { ItemDaVitrine } from '../../domain/item-da-vitrine.js';
import type { RecorteDaVitrine } from '../../ports/store-repository.js';
import {
  comoDataSimples,
  construtorDaVitrine,
  criarStoreRepository,
  escaparCuringas,
} from './kysely-store-repository.js';

function bancoQueDevolve(...lotes: readonly (readonly unknown[])[]): Db {
  const fila = [...lotes];

  const conexao: DatabaseConnection = {
    executeQuery: <R,>(): Promise<QueryResult<R>> => {
      const proximo = fila.shift();
      if (proximo === undefined) {
        return Promise.reject(new Error('O adaptador fez mais consultas do que o teste preparou.'));
      }
      return Promise.resolve({ rows: proximo as R[], numAffectedRows: BigInt(proximo.length) });
    },
    streamQuery: () => {
      throw new Error('A vitrine não faz streaming.');
    },
  };

  const motor: Driver = {
    init: () => Promise.resolve(),
    acquireConnection: () => Promise.resolve(conexao),
    beginTransaction: () => Promise.resolve(),
    commitTransaction: () => Promise.resolve(),
    rollbackTransaction: () => Promise.resolve(),
    releaseConnection: () => Promise.resolve(),
    destroy: () => Promise.resolve(),
  };

  return new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => motor,
      createIntrospector: (db) => new PostgresIntrospector(db),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
}

const semBanco = new Kysely<Database>({
  dialect: {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new PostgresIntrospector(db),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  },
});

const RECORTE: RecorteDaVitrine = { sort: 'curadoria', page: 1, limit: 20 };

const URL_DE_MIDIA = (chave: string): string => `https://midia.example/${chave}`;

const COMPLEMENTOS_VAZIOS: readonly (readonly unknown[])[] = [[], [], []];

function linhaDaVitrine(sobrescrever: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '0192a3b4-0000-7000-8000-000000000001',
    slug: 'bola-pop',
    title: 'Bola Pop',
    summary: 'Bola de borracha atóxica que flutua.',
    category: 'toy',
    image_path: '/vitrine/bola-pop.jpg',
    target_path: '/bola-pop-borracha',
    partner_slug: 'patas-do-bairro',
    partner_name: 'Patas do Bairro',
    partner_host: 'patas-do-bairro.example',
    price_amount: 990,
    price_currency: 'BRL',
    price_checked_at: new Date(Date.UTC(2026, 8, 1)),
    ...sobrescrever,
  };
}

async function umItem(sobrescrever: Record<string, unknown> = {}) {
  const repo = criarStoreRepository(
    bancoQueDevolve([{ total: '1' }], [linhaDaVitrine(sobrescrever)], ...COMPLEMENTOS_VAZIOS),
    URL_DE_MIDIA,
  );
  const pagina = await repo.listarVitrine(RECORTE);
  const item = pagina.itens[0];
  assert.ok(item !== undefined, 'o adaptador não devolveu a linha que o banco entregou');
  return item;
}

void describe('o endereço do item é COMPOSTO, e o host não vem do item', () => {
  void it('o destino sai absoluto, em https, no host do parceiro', async () => {
    const item = await umItem();
    assert.equal(item.targetUrl, 'https://patas-do-bairro.example/bola-pop-borracha');
  });

  void it('a imagem sai absoluta pelo mesmo caminho', async () => {
    const item = await umItem();
    assert.equal(item.imageUrl, 'https://patas-do-bairro.example/vitrine/bola-pop.jpg');
  });

  void it('item sem imagem continua sem imagem, e não vira o host sozinho', async () => {
    const item = await umItem({ image_path: null });
    assert.equal(item.imageUrl, null);
  });

  void it('trocar o parceiro troca o host dos dois endereços', async () => {
    const item = await umItem({ partner_host: 'mundo-pet.example' });
    assert.equal(item.targetUrl, 'https://mundo-pet.example/bola-pop-borracha');
    assert.equal(item.imageUrl, 'https://mundo-pet.example/vitrine/bola-pop.jpg');
  });
});

// ---------------------------------------------------------------------------
// A DESCRICAO ANULAVEL, NAS DUAS DIRECOES (16/12/2026)
// ---------------------------------------------------------------------------
//
// `store_items.summary` e uma UNIAO DUPLICADA: ela esta escrita em
// `shared/db/schema.ts` (`string | null`) e de novo nos tipos do dominio
// (`LinhaDoItem`, `ItemDaVitrine`, `ItemProjetado`). Ate 16/12/2026 os dois
// lados DISCORDAVAM: o schema dizia `string | null` e o dominio dizia `string`,
// e NADA acusava, porque este adaptador monta a linha com uma interface escrita
// a mao em vez de derivar do schema. Quem fazia os dois nao mentirem era o
// `CHECK store_items_publicado_esta_completo`; solto o CHECK, o nulo passaria
// reto ate o JSON, calado e sem erro de compilacao.
//
// POR ISSO A CONFERENCIA E NOS DOIS SENTIDOS. Uma assercao so de "o dominio
// aceita o que a coluna da" fica verde se o dominio ALARGAR sozinho (virar
// `string | null | number`), e uma so de "a coluna cabe no dominio" fica verde
// se a coluna ESTREITAR sozinha. `Identicos` exige as duas atribuicoes, entao
// mexer em um lado so reprova a compilacao em vez de reprovar em producao.

/** Verdadeiro so quando os dois tipos se aceitam MUTUAMENTE. */
type Identicos<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

// Direcao 1, schema -> dominio: o que a coluna pode entregar cabe no dominio.
// Direcao 2, dominio -> schema: o dominio nao promete nada que a coluna nao de.
// A atribuicao `= true` so compila quando AS DUAS valem.
const _aColunaEODominioDizemOMesmo: Identicos<
  Database['store_items']['summary'],
  ItemDaVitrine['summary']
> = true;
void _aColunaEODominioDizemOMesmo;

void describe('a descrição anulável atravessa o adaptador sem virar outra coisa', () => {
  // ISCA -- em `kysely-store-repository.ts`, volte `LinhaDoItem.summary` para
  // `string`. A compilacao reprova na constante acima, e nao aqui: o defeito
  // desta classe nao e de execucao, e e esse o ponto.
  void it('`summary` nulo chega nulo em `ItemDaVitrine`, e não vira string vazia', async () => {
    const item = await umItem({ summary: null });
    assert.equal(item.summary, null, 'nulo virou outra coisa no meio do caminho');
  });

  void it('`summary` preenchido continua chegando igual', async () => {
    const item = await umItem({ summary: 'Bola de borracha atóxica que flutua.' });
    assert.equal(item.summary, 'Bola de borracha atóxica que flutua.');
  });

  void it('o resto do item não muda quando falta a descrição', async () => {
    const item = await umItem({ summary: null });
    assert.equal(item.title, 'Bola Pop', 'o item continua inteiro sem a descrição');
    assert.equal(item.targetUrl, 'https://patas-do-bairro.example/bola-pop-borracha');
  });
});

void describe('a linha vira `ItemDaVitrine` sem perder nem inventar campo', () => {
  void it('o total é o do recorte, lido da consulta de contagem', async () => {
    const repo = criarStoreRepository(
      bancoQueDevolve([{ total: '7' }], [linhaDaVitrine()], ...COMPLEMENTOS_VAZIOS),
      URL_DE_MIDIA,
    );
    const pagina = await repo.listarVitrine(RECORTE);
    assert.equal(pagina.total, 7);
  });

  void it('a contagem ausente é zero, e não `NaN`', async () => {
    const repo = criarStoreRepository(bancoQueDevolve([], []), URL_DE_MIDIA);
    const pagina = await repo.listarVitrine(RECORTE);
    assert.equal(pagina.total, 0);
    assert.deepEqual(pagina.itens, []);
  });

  void it('o preço chega como número inteiro, mesmo vindo do driver como texto', async () => {
    const item = await umItem({ price_amount: '124990' });
    assert.equal(item.priceAmount, 124_990);
  });

  void it('o parceiro chega desmembrado nos três campos que a projeção usa', async () => {
    const item = await umItem();
    assert.equal(item.partnerSlug, 'patas-do-bairro');
    assert.equal(item.partnerName, 'Patas do Bairro');
    assert.equal(item.partnerHost, 'patas-do-bairro.example');
  });
});

void describe('`comoDataSimples` lê a data pura em UTC', () => {
  void it('a `Date` de meia-noite UTC não anda um dia para trás', () => {
    assert.equal(comoDataSimples(new Date(Date.UTC(2026, 8, 1))), '2026-09-01');
  });

  void it('o texto é cortado no dia, sem passar por fuso nenhum', () => {
    assert.equal(comoDataSimples('2026-09-01T23:59:59.000Z'), '2026-09-01');
  });

  void it('nulo continua nulo: item sem preço não tem data', () => {
    assert.equal(comoDataSimples(null), null);
  });
});

void describe('`escaparCuringas` procura o que a pessoa digitou, e não um padrão', () => {
  void it('escapa `%`, que casaria a vitrine inteira', () => {
    assert.equal(escaparCuringas('50%'), '50\\%');
  });

  void it('escapa `_`, que casa qualquer caractere', () => {
    assert.equal(escaparCuringas('bola_pop'), 'bola\\_pop');
  });

  void it('a barra invertida vem PRIMEIRO, senão ela duplica a que acabou de entrar', () => {
    assert.equal(escaparCuringas('\\%'), '\\\\\\%');
  });

  void it('termo sem curinga atravessa intacto', () => {
    assert.equal(escaparCuringas('ração úmida'), 'ração úmida');
  });
});

function whereDaVitrine(sql: string): string {
  const corte = sql.indexOf(' where ');
  assert.ok(
    corte !== -1,
    'a consulta da vitrine ficou SEM cláusula WHERE. Os dois predicados de ' +
      '`active` são incondicionais, então isso é defeito; e um recorte vazio ' +
      `deixaria as asserções NEGATIVAS deste arquivo passando sem alvo. SQL: ${sql}`,
  );
  return sql.slice(corte + ' where '.length);
}

void describe('o recorte do WHERE da vitrine', () => {
  void it('REPROVA um SQL sem `WHERE`, em vez de devolver vazio', () => {
    assert.throws(
      () => whereDaVitrine('select "i"."id" from "store_items" as "i"'),
      /SEM cláusula WHERE/,
      'o recorte aceitou um SQL sem `WHERE` e devolveu texto vazio. A partir ' +
        'daí `doesNotMatch` aprova qualquer coisa: o portão varre nada e passa.',
    );
  });

  void it('com `WHERE`, devolve a clausula e NAO as juncoes', () => {
    const where = whereDaVitrine(
      'select "i"."id" from "store_items" as "i" ' +
        'inner join "categories" as "c" on "c"."id" = "i"."category" ' +
        'where "i"."active" = $1',
    );
    assert.equal(where, '"i"."active" = $1');
    assert.ok(
      !where.includes('inner join'),
      'o recorte engoliu a juncao: a taxonomia nomeia `i.category` em TODO ' +
        'select, e e por isso que a juncao nao pode entrar no que se mede.',
    );
  });
});

void describe('o item retirado e o parceiro desativado ficam fora pela cláusula WHERE', () => {
  void it('a consulta carrega os DOIS predicados de `active`', () => {
    const { sql } = construtorDaVitrine(semBanco, RECORTE).compile();
    assert.match(sql, /"i"\."active"\s*=\s*\$\d+/, `o predicado do item sumiu. SQL: ${sql}`);
    assert.match(sql, /"p"\."active"\s*=\s*\$\d+/, `o predicado do parceiro sumiu. SQL: ${sql}`);
  });

  void it('a junção é pela identidade INTERNA do parceiro (ADR-0024)', () => {
    const { sql } = construtorDaVitrine(semBanco, RECORTE).compile();
    assert.match(sql, /"p"\."id"\s*=\s*"i"\."partner_id"/, `a junção mudou de coluna. SQL: ${sql}`);
    assert.doesNotMatch(
      sql,
      /"p"\."slug"\s*=\s*"i"\./,
      'a junção voltou a ser pelo endereço público, que é o que o critério 2 da BICHUS-19 proíbe',
    );
  });

  void it('a categoria entra no WHERE quando o recorte a traz, e só então', () => {
    const comum = whereDaVitrine(construtorDaVitrine(semBanco, RECORTE).compile().sql);
    assert.doesNotMatch(comum, /"i"\."category"/, `a categoria entrou no WHERE sem recorte: ${comum}`);
    const filtrada = construtorDaVitrine(semBanco, { ...RECORTE, category: 'food' }).compile();
    assert.match(whereDaVitrine(filtrada.sql), /"i"\."category"\s*=\s*\$\d+/);
    assert.ok(filtrada.parameters.includes('food'));
  });

  void it('o termo de busca entra escapado e nos dois campos', () => {
    const { sql, parameters } = construtorDaVitrine(semBanco, { ...RECORTE, q: '50%' }).compile();
    assert.match(sql, /ilike/i, `a busca sumiu do SQL: ${sql}`);
    assert.ok(
      parameters.includes('%50\\%%'),
      `o termo não foi escapado antes de virar padrão: ${JSON.stringify(parameters)}`,
    );
  });

  void it('termo vazio não vira filtro que casa tudo', () => {
    const { sql } = construtorDaVitrine(semBanco, { ...RECORTE, q: '' }).compile();
    assert.doesNotMatch(sql, /ilike/i, `string vazia virou filtro: ${sql}`);
  });
});
