/**
 * O QUE UM TUTOR CRIA NO APP APARECE NO PAINEL (18/12/2026).
 *
 * Dois itens do quadro do cliente, lidos juntos porque a pergunta e a mesma:
 *
 * - 7: "INDICACOES: nao esta aparecendo a indicacao feita pelo usuario no app";
 * - 21: "Nao esta aparecendo o evento que foi cadastrado pelo usuario" (Rede).
 *
 * Cada caso escreve PELA ROTA DO APLICATIVO (`suggestDirectoryEntry` e
 * `createNetworkEvent`, com o corpo que o app monta) e le PELO REPOSITORIO QUE
 * AS ROTAS DO PAINEL USAM, com o recorte que a tela pede quando abre:
 *
 * - Indicacoes: aba `Na fila` (`review_status=pending`), 50 por pagina;
 * - Rede: filtro `Todos` (sem `publication_status` nem `timing`), ordem
 *   `agenda`, 20 por pagina.
 *
 * ## O que reprova sem a correcao
 *
 * So o caso da ORDEM da Rede. A ordem `agenda` era `starts_at ASC` sobre tudo,
 * e abria a lista pelo evento mais ANTIGO: com 25 encerrados aqui (70 em
 * producao em 18/12), o evento que o tutor acabou de criar nao cabe na primeira
 * pagina. Volte `listarEncontros` de `kysely-rede-administrativa.ts` para
 * `e.starts_at ASC, e.slug ASC` e os dois casos da ordem ficam vermelhos.
 *
 * O caso da indicacao passa com e sem a mudanca, e esta aqui como a reproducao
 * de ponta a ponta que descartou defeito na fila: a indicacao feita pela rota
 * do app entra `pending` e sai na aba padrao do painel.
 *
 * ## O que sobrevive a execucao
 *
 * Nada: contas, indicacoes e encontros com o prefixo deste arquivo saem no
 * `after`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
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
import { errosDeTextoDeUsuario } from '../../src/modules/network/domain/encontro-da-comunidade.js';
import { handleDoInstagram } from '../../src/modules/network/domain/escrita-do-encontro.js';
import { paginaNenhumaPublicada } from '../../src/modules/lostfound/ports/disponibilidade-da-pagina.js';
import { criarTrilhaTransacional } from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import { registroDeImagemDeCatalogo } from '../../src/modules/media/adapters/persistence/kysely-imagem-de-catalogo.js';
import { criarDirectorySuggestionRepository } from '../../src/modules/professionals/adapters/persistence/kysely-directory-suggestion-repository.js';
import { criarCanalDeContatoDoChamador } from '../../src/modules/professionals/adapters/persistence/kysely-canal-verificado-do-chamador.js';
import { criarFilaDeIndicacoesRepository } from '../../src/modules/professionals/adapters/persistence/kysely-fila-de-indicacoes.js';
import { registrarRotaDeSugestaoDoDiretorio } from '../../src/modules/professionals/adapters/http/directory-suggestion-routes.js';
import { SugestaoDoDiretorio } from '../../src/modules/professionals/application/sugestao-do-diretorio.js';
import type { AbsoluteUrl, Instant, UserId } from '../../src/shared/types/brands.js';
import { sufixoDeTeste } from '../../src/shared/texto/sufixo-de-teste.js';

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];

/** Prefixo proprio: a limpeza apaga so o que este arquivo criou. */
const PREFIXO = 'isca-do-app-no-painel-';
/** Sem digito: o titulo passa pelo detector de D59 (`src/shared/texto/sufixo-de-teste.ts`). */
const SUFIXO = sufixoDeTeste();
/**
 * O slug tem outro prefixo, curto: `network_events_slug_formato` limita o
 * endereco a 30 caracteres, e `isca-do-app-no-painel-encerrado-75-<sufixo>`
 * passava disso e derrubava o `before` (esteira de 19/12, run 50497103290).
 */
const PREFIXO_DO_SLUG = 'iap-';
/** O titulo comum desta execucao: `q` estreita a lista do painel ao que e daqui. */
const TITULO = `Isca do app no painel ${SUFIXO}`;
const DIA = 24 * 3600 * 1000;

/** O que a tela do painel pede quando abre (ver o cabecalho). */
const PAGINA_DA_REDE = 20;
const PAGINA_DA_FILA = 50;

let banco: DbHandle;
let cliente: pg.Client;
let app: RegistradorDeRotas;
let tutora = '';

async function criarConta(): Promise<string> {
  const id = randomUUID();
  await cliente.query(
    `INSERT INTO users (id, email, display_name, public_ref, email_verified_at)
     VALUES ($1, $2, 'Tutora da Isca',
             translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_'),
             now())`,
    [id, `${PREFIXO}${id}@exemplo-de-teste.invalid`],
  );
  return id;
}

/** Um encontro do painel que ja aconteceu, `dias` atras. */
async function inserirEncerrado(dias: number): Promise<void> {
  await cliente.query(
    `INSERT INTO network_events (
       id, slug, title, summary, place_name, neighborhood, city, state,
       starts_at, ends_at, time_zone, origin, publication_status, published_at)
     VALUES ($1, $2, $3, 'Um encontro que ja aconteceu.', 'Praca da Isca', 'Centro', 'Campinas', 'SP',
             now() - make_interval(days => $4::int), now() - make_interval(days => $4::int) + interval '2 hours',
             'America/Sao_Paulo', 'admin', 'published', now() - make_interval(days => $4::int + 10))`,
    [randomUUID(), `${PREFIXO_DO_SLUG}${SUFIXO}-e${String(dias)}`, TITULO, dias],
  );
}

async function limpar(): Promise<void> {
  await cliente.query(
    `DELETE FROM network_events
      WHERE slug LIKE $1
         OR created_by_user_id IN (SELECT id FROM users WHERE email LIKE $2)`,
    [`${PREFIXO_DO_SLUG}%`, `${PREFIXO}%@exemplo-de-teste.invalid`],
  );
  await cliente.query(
    `DELETE FROM directory_suggestions
      WHERE display_name LIKE $1`,
    [`Isca ${SUFIXO}%`],
  );
  await cliente.query('DELETE FROM users WHERE email LIKE $1', [`${PREFIXO}%@exemplo-de-teste.invalid`]);
}

interface Resposta {
  readonly status: number;
  readonly corpo: Record<string, unknown>;
  readonly bruto: string;
}

async function postar(url: string, conta: string, corpo: Record<string, unknown>): Promise<Resposta> {
  const r = await app.inject({
    method: 'POST',
    url: `/v1${url}`,
    headers: { authorization: `Bearer ${conta}`, 'idempotency-key': randomUUID() },
    payload: corpo,
  });
  return {
    status: r.statusCode,
    corpo: r.body === '' ? {} : (JSON.parse(r.body) as Record<string, unknown>),
    bruto: r.body,
  };
}

/** O encontro como o APP o cria (`criar_encontro.dart`), comecando daqui a `dias`. */
async function criarPeloApp(titulo: string, dias: number): Promise<string> {
  const r = await postar('/network/events', tutora, {
    title: titulo,
    summary: 'Um domingo de manha com os caes do bairro.',
    place: { place_name: 'Parque da Isca', neighborhood: 'Centro', city: 'Campinas', state: 'SP' },
    starts_at: new Date(Date.now() + dias * DIA).toISOString(),
  });
  assert.equal(r.status, 201, r.bruto);
  return String(r.corpo['slug']);
}

function painelDaRede() {
  return criarRedeAdministrativaRepository({ db: banco.db } as DependenciasDaRedeAdministrativaEmPostgres);
}

before(async () => {
  if (CONEXAO === undefined || CONEXAO === '') {
    throw new Error(
      'DATABASE_URL nao esta definida. Este arquivo mede o que o painel le do banco, e sem ' +
        'banco ele nao prova nada. Rode `npm run test:integration`.',
    );
  }
  banco = createDb(CONEXAO);
  cliente = new pg.Client({ connectionString: CONEXAO });
  await cliente.connect();
  await limpar();

  tutora = await criarConta();
  // 25 encerrados: mais do que a primeira pagina do painel (20).
  for (let dias = 1; dias <= 25; dias += 1) await inserirEncerrado(dias * 3);

  const contrato = carregarContrato('api/openapi.yaml');
  app = criarServidor({
    problemBaseUrl: 'https://api.bichu.test/problems' as AbsoluteUrl,
    isProduction: false,
    teto: tetoDeTeste(criarContadorDesligado()),
    bodyLimitBytes: 1_048_576,
  });
  const FORMA_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const autenticador = {
    autenticar: (token: string) =>
      FORMA_DE_UUID.test(token)
        ? Promise.resolve({ userId: token as UserId })
        : Promise.reject(problemas.naoAutenticado()),
  };
  const ids = criarIdGenerator(() => Date.now());
  const trilha = { record: () => Promise.resolve() };
  void app.register(
    (escopo, _opcoes, pronto) => {
      const rede = criarNetworkRepository(banco.db, { uuidv7: () => randomUUID() }, (chave) => `https://midia.exemplo.invalid/${chave}`);
      registrarRotasDaRede(escopo, {
        rede,
        autenticador,
        clock: systemClock,
        escritas: new EncontroDaComunidade({ rede, trilha, ids, clock: systemClock }),
        baseDaWeb: 'https://site.exemplo.invalid' as AbsoluteUrl,
        paginas: paginaNenhumaPublicada,
        contrato,
      });
      registrarRotaDeSugestaoDoDiretorio(escopo, {
        autenticador,
        sugestoes: new SugestaoDoDiretorio({
          sugestoes: criarDirectorySuggestionRepository(banco.db, ids),
          trilha,
          conferencias: { errosDeTextoDeUsuario, handleDoInstagram },
          canal: criarCanalDeContatoDoChamador(banco.db),
        }),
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

void describe('item 21: o evento que o tutor cria no app aparece na lista do painel', () => {
  void it('o evento do app abre a PRIMEIRA pagina do filtro Todos, na ordem agenda, mesmo com 25 encerrados', async () => {
    const slug = await criarPeloApp(`${TITULO} do tutor`, 6);
    const pagina = await painelDaRede().listarEncontros({
      q: TITULO,
      sort: 'agenda',
      agora: Date.now() as Instant,
      page: 1,
      limit: PAGINA_DA_REDE,
    });
    assert.equal(pagina.total, 26, 'os 25 encerrados e o do app, todos no filtro Todos');
    const doApp = pagina.itens.find((e) => e.slug === slug);
    assert.ok(doApp !== undefined, `o evento do app ficou fora da primeira pagina: ${pagina.itens.map((e) => e.slug).join(', ')}`);
    assert.equal(doApp.origem, 'community');
    assert.equal(doApp.publicacao, 'published');
    assert.equal(pagina.itens[0]?.slug, slug, 'o unico evento que ainda vai acontecer e o primeiro');
  });

  void it('agenda: os que nao terminaram do mais proximo ao mais distante, depois os encerrados do mais recente ao mais antigo', async () => {
    const maisDistante = await criarPeloApp(`${TITULO} distante`, 20);
    const maisProximo = await criarPeloApp(`${TITULO} proximo`, 2);
    const agora = Date.now() as Instant;
    const tudo = await painelDaRede().listarEncontros({ q: TITULO, sort: 'agenda', agora, page: 1, limit: 100 });
    const inicios = tudo.itens.map((e) => e.startsAt.getTime());
    const futuros = inicios.filter((t) => t > agora);
    const encerrados = inicios.filter((t) => t <= agora);
    assert.equal(futuros.length, 3);
    assert.equal(tudo.itens[0]?.slug, maisProximo);
    assert.equal(tudo.itens[2]?.slug, maisDistante);
    assert.deepEqual(inicios.slice(0, 3), [...futuros].sort((a, b) => a - b), 'futuros primeiro, do mais proximo');
    assert.deepEqual(inicios.slice(3), [...encerrados].sort((a, b) => b - a), 'encerrados depois, do mais recente');
  });
});

void describe('item 7: a indicacao que o tutor faz no app aparece na fila do painel', () => {
  void it('a indicacao feita pela rota do app entra pending e sai na aba padrao (Na fila)', async () => {
    const config = loadAppConfig();
    const relogio: Clock = { now: () => Date.now() as Instant };
    const ids = criarIdGenerator(() => relogio.now());
    // O corpo de `DiretorioApi.corpoDaSugestao` (app/lib/api/diretorio_api.dart).
    const r = await postar('/directory/suggestions', tutora, {
      display_name: `Isca ${SUFIXO} Banho e Tosa`,
      kind: 'groomer',
      entity_kind: 'professional',
      city: 'Campinas',
      state: 'SP',
      neighborhood: 'Centro',
      public_contact: { kind: 'phone', value: '+551930612200' },
    });
    assert.equal(r.status, 201, r.bruto);
    const ref = String(r.corpo['reference']);
    assert.equal(r.corpo['state'], 'pending');

    const fila = criarFilaDeIndicacoesRepository({
      db: banco.db,
      trilha: criarTrilhaTransacional({ ids, clock: relogio, ipHmacKey: config.ipHmacKey }),
      imagens: registroDeImagemDeCatalogo,
    });
    const refs: string[] = [];
    let total = 0;
    for (let page = 1; page === 1 || refs.length < total; page += 1) {
      const pagina = await fila.listar({ reviewStatus: 'pending', page, limit: PAGINA_DA_FILA });
      total = pagina.total;
      if (pagina.itens.length === 0) break;
      refs.push(...pagina.itens.map((i) => i.ref));
      assert.ok(pagina.pendentes >= 1);
    }
    assert.ok(refs.includes(ref), 'a indicacao do app nao saiu na aba Na fila');
  });
});
