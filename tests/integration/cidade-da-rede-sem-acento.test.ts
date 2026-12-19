/**
 * A cidade dos encontros, contra um Postgres de verdade (18/12/2026).
 *
 * O cliente estava em Lins e a aba Rede veio vazia: o aplicativo filtra a
 * agenda pela cidade do aparelho, e o predicado era `lower(e.city) =
 * lower($1)`, que nao tira acento. E havia encontro gravado em NFD (o "a"
 * seguido do til COMBINANTE). Este arquivo prova, no banco migrado:
 *
 * 1. **A agenda publica acha "Sao Paulo" por `sao paulo`, `SAO PAULO` com til e
 *    pelo parametro em NFD**, pela rota de verdade; e a listagem do painel usa
 *    a mesma regra.
 * 2. **O encontro escrito pelo aplicativo com cidade em NFD sai gravado em
 *    NFC.**
 * 3. **A entrada do diretorio escrita pelo painel em NFD sai gravada em NFC.**
 * 4. **A subida de `20261218000071_lugar-em-nfc.sql` e idempotente**: aplicada
 *    duas vezes sobre linhas em NFD, normaliza na primeira, nao acha nada na
 *    segunda e nao mexe em outra coluna. Roda dentro de uma transacao desfeita
 *    no fim, para nao reescrever linha de outro arquivo da suite.
 *
 * **Verificacao que nao consegue verificar REPROVA.** Sem `DATABASE_URL` o
 * `before` levanta.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';

import { loadAppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type DbHandle } from '../../src/shared/db/pool.js';
import { carregarContrato } from '../../src/shared/http/contract.js';
import { criarServidor } from '../../src/shared/http/server.js';
import { tetoDeTeste } from '../../src/shared/http/teto-de-teste.js';
import { criarContadorDesligado } from '../../src/shared/http/rate-limit.js';
import { problemas } from '../../src/shared/http/errors.js';
import type { RegistradorDeRotas } from '../../src/shared/http/registrar-rota.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import { systemClock, type Clock } from '../../src/shared/time/clock.js';
import { EncontroDaComunidade } from '../../src/modules/network/application/encontro-da-comunidade.js';
import { criarNetworkRepository } from '../../src/modules/network/adapters/persistence/kysely-network-repository.js';
import {
  criarRedeAdministrativaRepository,
  type DependenciasDaRedeAdministrativaEmPostgres,
} from '../../src/modules/network/adapters/persistence/kysely-rede-administrativa.js';
import { registrarRotasDaRede } from '../../src/modules/network/adapters/http/network-routes.js';
import { paginaNenhumaPublicada } from '../../src/modules/lostfound/ports/disponibilidade-da-pagina.js';
import { criarTrilhaTransacional } from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import { registroDeImagemDeCatalogo } from '../../src/modules/media/adapters/persistence/kysely-imagem-de-catalogo.js';
import { criarDiretorioAdministrativoRepository } from '../../src/modules/professionals/adapters/persistence/kysely-diretorio-administrativo.js';
import { DiretorioAdministrativo } from '../../src/modules/professionals/application/diretorio-administrativo.js';
import type { AbsoluteUrl, AdminAccountId, Instant, UserId } from '../../src/shared/types/brands.js';
import { sufixoDeTeste } from '../../src/shared/texto/sufixo-de-teste.js';

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];
const MIGRACAO = 'migrations/20261218000071_lugar-em-nfc.sql';

/** Prefixo proprio: a limpeza apaga so o que este arquivo criou. */
const PREFIXO = 'isca-cidade-';
/** Sem digito: o titulo passa pelo detector de D59 (`src/shared/texto/sufixo-de-teste.ts`). */
const SUFIXO = sufixoDeTeste();
/** O titulo unico desta execucao: `q` estreita a agenda ao que e daqui. */
const TITULO = `Isca cidade sem acento ${SUFIXO}`;

const EM_SAO_PAULO = `${PREFIXO}sao-paulo-${SUFIXO}`;
const GRAVADO_EM_NFD = `${PREFIXO}nfd-${SUFIXO}`;
const EM_LINS = `${PREFIXO}lins-${SUFIXO}`;

const SAO_PAULO = 'São Paulo'.normalize('NFC');
const SAO_PAULO_NFD = 'São Paulo'.normalize('NFD');
const BAIRRO = 'Jardim São Luís'.normalize('NFC');
const BAIRRO_NFD = 'Jardim São Luís'.normalize('NFD');

let banco: DbHandle;
let cliente: pg.Client;
let app: RegistradorDeRotas;
let autora = '';
let contaNfd = '';
let contaDoPainel = '' as AdminAccountId;
const slugsDoDiretorio: string[] = [];

async function criarConta(referenciaNfd: boolean): Promise<string> {
  const id = randomUUID();
  await cliente.query(
    `INSERT INTO users (id, email, public_ref, email_verified_at, reference_city, reference_neighborhood)
     VALUES ($1, $2,
             translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_'),
             now(), $3, $4)`,
    [
      id,
      `${PREFIXO}${id}@exemplo-de-teste.invalid`,
      referenciaNfd ? SAO_PAULO_NFD : null,
      referenciaNfd ? BAIRRO_NFD : null,
    ],
  );
  return id;
}

async function inserirEncontro(slug: string, cidade: string, bairro = 'Bairro da Isca'): Promise<void> {
  await cliente.query(
    `INSERT INTO network_events (
       id, slug, title, summary, place_name, neighborhood, city, state,
       starts_at, ends_at, time_zone, origin, publication_status, published_at)
     VALUES ($1, $2, $3, 'Um caso da cidade sem acento.', 'Praca da Isca', $4, $5, 'SP',
             now() + interval '2 days', now() + interval '2 days 2 hours',
             'America/Sao_Paulo', 'admin', 'published', now() - interval '1 day')`,
    [randomUUID(), slug, TITULO, bairro, cidade],
  );
}

async function limpar(): Promise<void> {
  await cliente.query(
    `DELETE FROM network_events
      WHERE slug LIKE $1
         OR created_by_user_id IN (SELECT id FROM users WHERE email LIKE $2)`,
    [`${PREFIXO}%`, `${PREFIXO}%@exemplo-de-teste.invalid`],
  );
  await cliente.query('DELETE FROM users WHERE email LIKE $1', [`${PREFIXO}%@exemplo-de-teste.invalid`]);
  for (const slug of slugsDoDiretorio) {
    await cliente.query('DELETE FROM professionals WHERE slug = $1', [slug]);
  }
  if (contaDoPainel !== '') {
    await cliente.query('DELETE FROM audit.events WHERE actor_admin_id = $1', [contaDoPainel]);
    await cliente.query('DELETE FROM admin_accounts WHERE id = $1', [contaDoPainel]);
  }
}

interface Resposta {
  readonly status: number;
  readonly corpo: Record<string, unknown>;
  readonly bruto: string;
}

async function chamar(
  metodo: 'GET' | 'POST',
  url: string,
  opcoes: { conta?: string; corpo?: Record<string, unknown> } = {},
): Promise<Resposta> {
  const r = await app.inject({
    method: metodo,
    url: `/v1${url}`,
    headers: opcoes.conta === undefined ? {} : { authorization: `Bearer ${opcoes.conta}` },
    ...(opcoes.corpo === undefined ? {} : { payload: opcoes.corpo }),
  });
  return {
    status: r.statusCode,
    corpo: r.body === '' ? {} : (JSON.parse(r.body) as Record<string, unknown>),
    bruto: r.body,
  };
}

async function slugsDaAgenda(cidade: string): Promise<string[]> {
  const parametros = new URLSearchParams({ city: cidade, q: TITULO });
  const r = await chamar('GET', `/network/events?${parametros.toString()}`);
  assert.equal(r.status, 200, r.bruto);
  return (r.corpo['items'] as Record<string, unknown>[]).map((i) => String(i['slug'])).sort();
}

before(async () => {
  if (CONEXAO === undefined || CONEXAO === '') {
    throw new Error(
      'DATABASE_URL nao esta definida. Este arquivo prova a regra de cidade no banco, e sem ' +
        'banco ele nao prova nada. Rode `npm run test:integration`.',
    );
  }
  banco = createDb(CONEXAO);
  cliente = new pg.Client({ connectionString: CONEXAO });
  await cliente.connect();
  await limpar();

  autora = await criarConta(false);
  contaNfd = await criarConta(true);
  await inserirEncontro(EM_SAO_PAULO, SAO_PAULO);
  // Gravado em NFD direto no banco, como o `cao-silvestre-2026`.
  await inserirEncontro(GRAVADO_EM_NFD, SAO_PAULO_NFD, BAIRRO_NFD);
  await inserirEncontro(EM_LINS, 'Lins');

  const contrato = carregarContrato('api/openapi.yaml');
  app = criarServidor({
    problemBaseUrl: 'https://api.bichu.test/problems' as AbsoluteUrl,
    isProduction: false,
    teto: tetoDeTeste(criarContadorDesligado()),
    bodyLimitBytes: 1_048_576,
  });
  const FORMA_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  void app.register(
    (escopo, _opcoes, pronto) => {
      const rede = criarNetworkRepository(
        banco.db,
        { uuidv7: () => randomUUID() },
        (chave) => `https://midia.exemplo.invalid/${chave}`,
      );
      registrarRotasDaRede(escopo, {
        rede,
        autenticador: {
          autenticar: (token: string) =>
            FORMA_DE_UUID.test(token)
              ? Promise.resolve({ userId: token as UserId })
              : Promise.reject(problemas.naoAutenticado()),
        },
        clock: systemClock,
        escritas: new EncontroDaComunidade({
          rede,
          trilha: { record: () => Promise.resolve() },
          ids: criarIdGenerator(() => Date.now()),
          clock: systemClock,
        }),
        baseDaWeb: 'https://site.exemplo.invalid' as AbsoluteUrl,
        paginas: paginaNenhumaPublicada,
        contrato,
      });
      pronto();
    },
    { prefix: '/v1' },
  );
  await app.ready();
});

after(async () => {
  if (cliente !== undefined) {
    await limpar();
    await cliente.end();
  }
  if (banco !== undefined) await banco.close();
});

void describe('o cenario existe', () => {
  void it('as tres linhas estao gravadas, e a NFD e NFD de verdade', async () => {
    const r = await cliente.query<{ slug: string; nfc: boolean }>(
      'SELECT slug, city IS NFC NORMALIZED AS nfc FROM network_events WHERE slug LIKE $1 ORDER BY slug',
      [`${PREFIXO}%`],
    );
    assert.equal(r.rows.length, 3);
    assert.equal(r.rows.find((l) => l.slug === GRAVADO_EM_NFD)?.nfc, false);
    assert.equal(r.rows.find((l) => l.slug === EM_SAO_PAULO)?.nfc, true);
  });
});

void describe('a agenda publica acha a cidade sem acento, sem caixa e em qualquer forma Unicode', () => {
  const ESPERADO = [EM_SAO_PAULO, GRAVADO_EM_NFD].sort();

  for (const [rotulo, cidade] of [
    ['sem acento e minuscula', 'sao paulo'],
    ['com acento e maiuscula', 'SÃO PAULO'],
    ['em NFC', SAO_PAULO],
    ['em NFD', SAO_PAULO_NFD],
  ] as const) {
    void it(`\`city\` ${rotulo} devolve os dois encontros de Sao Paulo e nao o de Lins`, async () => {
      assert.deepEqual(await slugsDaAgenda(cidade), ESPERADO);
    });
  }

  void it('CONTRAPESO: `city=lins` acha so o de Lins, e outra cidade nao acha nada', async () => {
    assert.deepEqual(await slugsDaAgenda('lins'), [EM_LINS]);
    assert.deepEqual(await slugsDaAgenda('Campinas'), []);
  });

  void it('a listagem do PAINEL usa a mesma regra', async () => {
    const painel = criarRedeAdministrativaRepository({
      db: banco.db,
    } as DependenciasDaRedeAdministrativaEmPostgres);
    for (const cidade of ['sao paulo', SAO_PAULO_NFD]) {
      const pagina = await painel.listarEncontros({
        q: TITULO,
        city: cidade,
        sort: 'agenda',
        agora: Date.now() as Instant,
        page: 1,
        limit: 20,
      });
      assert.deepEqual(pagina.itens.map((e) => e.slug).sort(), ESPERADO);
    }
  });
});

void describe('a escrita grava o lugar em NFC', () => {
  void it('o encontro criado pelo APLICATIVO com cidade e bairro em NFD sai gravado em NFC', async () => {
    const r = await chamar('POST', '/network/events', {
      conta: autora,
      corpo: {
        title: `Isca escrita nfd ${SUFIXO}`,
        summary: 'Um domingo de manhã com os cães do bairro.',
        place: { place_name: 'Praça da Isca', neighborhood: BAIRRO_NFD, city: ` ${SAO_PAULO_NFD} `, state: 'SP' },
        starts_at: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
      },
    });
    assert.equal(r.status, 201, r.bruto);
    const gravado = await cliente.query<{ city: string; neighborhood: string }>(
      'SELECT city, neighborhood FROM network_events WHERE slug = $1',
      [String(r.corpo['slug'])],
    );
    assert.equal(gravado.rows[0]?.city, SAO_PAULO);
    assert.equal(gravado.rows[0]?.neighborhood, BAIRRO);
  });

  void it('a entrada do DIRETORIO criada pelo painel com cidade em NFD sai gravada em NFC', async () => {
    const config = loadAppConfig();
    const relogio: Clock = { now: () => Date.now() as Instant };
    const ids = criarIdGenerator(() => relogio.now());
    contaDoPainel = ids.uuidv7() as AdminAccountId;
    await cliente.query(
      `INSERT INTO admin_accounts (id, email, display_name, password_phc, password_updated_at)
       VALUES ($1, $2, 'Cadastro', '$pbkdf2-sha512$i=1$c2Fs$aGFzaA', now())`,
      [contaDoPainel, `${PREFIXO}${SUFIXO}@exemplo.invalid`],
    );
    const diretorio = new DiretorioAdministrativo({
      repositorio: criarDiretorioAdministrativoRepository({
        db: banco.db,
        trilha: criarTrilhaTransacional({ ids, clock: relogio, ipHmacKey: config.ipHmacKey }),
        imagens: registroDeImagemDeCatalogo,
      }),
      ids,
      clock: relogio,
      urlDeMidia: (chave: string) => `https://midia.invalido/${chave}`,
    });
    const slug = `${PREFIXO}diretorio-${SUFIXO}`;
    slugsDoDiretorio.push(slug);
    await diretorio.criarEntrada(
      { adminAccountId: contaDoPainel, sessao: 'a1b2c3d4e5f60718', ip: '203.0.113.9', correlationId: randomUUID() },
      {
        slug,
        display_name: 'Clínica da Isca',
        kinds: ['clinic'],
        city: SAO_PAULO_NFD,
        state: 'SP',
        neighborhood: BAIRRO_NFD,
        images: [],
        status: 'draft',
      },
    );
    const gravada = await cliente.query<{ city: string; neighborhood: string }>(
      'SELECT city, neighborhood FROM professionals WHERE slug = $1',
      [slug],
    );
    assert.equal(gravada.rows[0]?.city, SAO_PAULO);
    assert.equal(gravada.rows[0]?.neighborhood, BAIRRO);
  });
});

void describe(`a subida de ${MIGRACAO} e idempotente e so toca as colunas de lugar`, () => {
  function subida(): string {
    const texto = readFileSync(resolve(process.cwd(), MIGRACAO), 'utf8');
    const inicio = texto.indexOf('-- Up Migration');
    const fim = texto.indexOf('-- Down Migration');
    assert.ok(inicio !== -1 && fim > inicio, `${MIGRACAO} sem os marcadores de subida e descida`);
    return texto.slice(inicio, fim);
  }

  /** As linhas inteiras, em JSON, para comparar coluna por coluna. */
  async function linhas(): Promise<{ evento: Record<string, unknown>; conta: Record<string, unknown> }> {
    const e = await cliente.query<{ j: Record<string, unknown> }>(
      'SELECT to_jsonb(e) AS j FROM network_events e WHERE slug = $1',
      [GRAVADO_EM_NFD],
    );
    const u = await cliente.query<{ j: Record<string, unknown> }>('SELECT to_jsonb(u) AS j FROM users u WHERE id = $1', [
      contaNfd,
    ]);
    return { evento: e.rows[0]!.j, conta: u.rows[0]!.j };
  }

  function semLugar(linha: Record<string, unknown>, colunas: readonly string[]): Record<string, unknown> {
    return Object.fromEntries(Object.entries(linha).filter(([k]) => !colunas.includes(k)));
  }

  void it('a primeira normaliza, a segunda nao acha nada, e o resto da linha nao muda', async () => {
    const sql = subida();
    await cliente.query('BEGIN');
    try {
      const antes = await linhas();
      assert.equal(antes.evento['city'], SAO_PAULO_NFD, 'a linha do cenario precisa estar em NFD');
      assert.equal(antes.conta['reference_city'], SAO_PAULO_NFD);

      const primeira = (await cliente.query(sql)) as unknown as pg.QueryResult[];
      const depoisDaPrimeira = await linhas();
      const segunda = (await cliente.query(sql)) as unknown as pg.QueryResult[];
      const depoisDaSegunda = await linhas();

      assert.equal(primeira.length, 15, 'a subida tem um UPDATE por coluna, cinco tabelas com tres colunas');
      assert.ok(
        primeira.reduce((soma, r) => soma + (r.rowCount ?? 0), 0) >= 4,
        'a primeira aplicacao precisa normalizar ao menos as quatro colunas NFD deste arquivo',
      );
      assert.equal(
        segunda.reduce((soma, r) => soma + (r.rowCount ?? 0), 0),
        0,
        'a segunda aplicacao reescreveu linha: a subida nao e idempotente',
      );

      assert.equal(depoisDaPrimeira.evento['city'], SAO_PAULO);
      assert.equal(depoisDaPrimeira.evento['neighborhood'], BAIRRO);
      assert.equal(depoisDaPrimeira.conta['reference_city'], SAO_PAULO);
      assert.equal(depoisDaPrimeira.conta['reference_neighborhood'], BAIRRO);
      assert.deepEqual(depoisDaSegunda, depoisDaPrimeira);

      const doEvento = ['city', 'neighborhood', 'state'];
      const daConta = ['reference_city', 'reference_neighborhood', 'reference_state'];
      assert.deepEqual(
        semLugar(depoisDaPrimeira.evento, doEvento),
        semLugar(antes.evento, doEvento),
        'a subida mexeu em coluna do encontro que nao e de lugar (updated_at, version...)',
      );
      assert.deepEqual(
        semLugar(depoisDaPrimeira.conta, daConta),
        semLugar(antes.conta, daConta),
        'a subida mexeu em coluna da conta que nao e de lugar',
      );
    } finally {
      await cliente.query('ROLLBACK');
    }
  });
});
