/**
 * O EVENTO CRIADO NO APP LEVA ENTRADA, LINKS E OS DETALHES DO LOCAL (30/12/2026).
 *
 * Cliente, sobre a tela `Marcar encontro`: *"inclua os campos"* que o evento do
 * painel tem e o do app nao tinha. Tres deles (`dog_age`,
 * `fenced_off_leash_area`, `amenities`) o contrato ja aceitava e o app nao
 * mandava; os outros tres (`admission`, `ticket_url`, `instagram_url`) a rota do
 * usuario RECUSAVA, de proposito, ate esta data.
 *
 * Cada caso escreve PELA ROTA DO APLICATIVO (`createNetworkEvent`, com o corpo
 * que `RedeApi.corpoDeCriacao` monta) e le PELA LEITURA PUBLICA
 * (`getNetworkEvent`), que e o que a pagina do evento no app e no site consomem.
 *
 * ## O que reprova sem a mudanca
 *
 * - O caso de ida e volta: com o contrato antigo o corpo com `admission`,
 *   `ticket_url` e `instagram_url` e `400` (`additionalProperties: false`); com
 *   o contrato novo e o INSERT antigo (que gravava `admission_kind: 'free'` e
 *   `ticket_url: null` fixos), a leitura volta gratuita e sem links.
 * - As recusas passam nos dois estados (o contrato antigo recusava qualquer
 *   valor), e estao aqui para cravar que a protecao dos links NAO afrouxou
 *   quando os campos entraram.
 *
 * ## O que sobrevive a execucao
 *
 * Nada: a conta e os encontros dela saem no `after`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

import { createDb, type DbHandle } from '../../src/shared/db/pool.js';
import { carregarContrato } from '../../src/shared/http/contract.js';
import { criarServidor } from '../../src/shared/http/server.js';
import { tetoDeTeste } from '../../src/shared/http/teto-de-teste.js';
import { criarContadorDesligado } from '../../src/shared/http/rate-limit.js';
import { problemas } from '../../src/shared/http/errors.js';
import type { RegistradorDeRotas } from '../../src/shared/http/registrar-rota.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import { systemClock } from '../../src/shared/time/clock.js';
import { EncontroDaComunidade } from '../../src/modules/network/application/encontro-da-comunidade.js';
import { criarNetworkRepository } from '../../src/modules/network/adapters/persistence/kysely-network-repository.js';
import { registrarRotasDaRede } from '../../src/modules/network/adapters/http/network-routes.js';
import { paginaNenhumaPublicada } from '../../src/modules/lostfound/ports/disponibilidade-da-pagina.js';
import type { AbsoluteUrl, UserId } from '../../src/shared/types/brands.js';
import { sufixoDeTeste } from '../../src/shared/texto/sufixo-de-teste.js';

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];

/** Prefixo proprio: a limpeza apaga so o que este arquivo criou. */
const PREFIXO = 'isca-entrada-e-links-';
/** Sem digito: o titulo passa pelo detector de D59 (`src/shared/texto/sufixo-de-teste.ts`). */
const SUFIXO = sufixoDeTeste();
const DIA = 24 * 3600 * 1000;
/** A base que a leitura usa para montar `instagram_url` a partir do handle guardado. */
const BASE_DO_INSTAGRAM = 'https://www.instagram.com';

let banco: DbHandle;
let cliente: pg.Client;
let app: RegistradorDeRotas;
/** Quem cria os tres encontros que passam (o teto da conta e 3 ativos). */
let tutora = '';
/**
 * Quem manda os corpos recusados. **Outra conta, e de proposito:** o teto de 3
 * encontros ativos e conferido ANTES do corpo, e com os tres da `tutora` no ar
 * toda recusa daqui sairia `409` e nao `400`, e o caso mediria o teto.
 */
let recusada = '';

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

async function limpar(): Promise<void> {
  await cliente.query(
    `DELETE FROM network_events
      WHERE created_by_user_id IN (SELECT id FROM users WHERE email LIKE $1)`,
    [`${PREFIXO}%@exemplo-de-teste.invalid`],
  );
  await cliente.query('DELETE FROM users WHERE email LIKE $1', [`${PREFIXO}%@exemplo-de-teste.invalid`]);
}

interface Resposta {
  readonly status: number;
  readonly corpo: Record<string, unknown>;
  readonly bruto: string;
}

async function pedir(
  metodo: 'GET' | 'POST',
  url: string,
  corpo?: Record<string, unknown>,
  conta: string = tutora,
): Promise<Resposta> {
  const r = await app.inject({
    method: metodo,
    url: `/v1${url}`,
    headers: {
      authorization: `Bearer ${conta}`,
      ...(metodo === 'POST' ? { 'idempotency-key': randomUUID() } : {}),
    },
    ...(corpo === undefined ? {} : { payload: corpo }),
  });
  return {
    status: r.statusCode,
    corpo: r.body === '' ? {} : (JSON.parse(r.body) as Record<string, unknown>),
    bruto: r.body,
  };
}

/** O minimo que `criar_encontro.dart` sempre manda. */
function corpoMinimo(titulo: string): Record<string, unknown> {
  return {
    title: titulo,
    summary: 'Um domingo de manha com os caes do bairro.',
    place: { place_name: 'Parque da Isca', neighborhood: 'Centro', city: 'Campinas', state: 'SP' },
    starts_at: new Date(Date.now() + 5 * DIA).toISOString(),
  };
}

/** O `POST` da conta que nao tem encontro no ar. */
function recusar(corpo: Record<string, unknown>): Promise<Resposta> {
  return pedir('POST', '/network/events', corpo, recusada);
}

function codigos(r: Resposta): { field: string; code: string }[] {
  return (r.corpo['errors'] as { field: string; code: string }[] | undefined) ?? [];
}

before(async () => {
  if (CONEXAO === undefined || CONEXAO === '') {
    throw new Error(
      'DATABASE_URL nao esta definida. Este arquivo mede o que o banco grava e a leitura ' +
        'devolve, e sem banco ele nao prova nada. Rode `npm run test:integration`.',
    );
  }
  banco = createDb(CONEXAO);
  cliente = new pg.Client({ connectionString: CONEXAO });
  await cliente.connect();
  await limpar();
  tutora = await criarConta();
  recusada = await criarConta();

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
      const rede = criarNetworkRepository(
        banco.db,
        { uuidv7: () => randomUUID() },
        (chave) => `https://midia.exemplo.invalid/${chave}`,
        BASE_DO_INSTAGRAM,
      );
      registrarRotasDaRede(escopo, {
        rede,
        autenticador,
        clock: systemClock,
        escritas: new EncontroDaComunidade({ rede, trilha, ids, clock: systemClock }),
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

void describe('o evento do app grava e devolve entrada, links e os detalhes do local', () => {
  void it('ISCA: pago, com ingresso, Instagram, idade, area cercada e estrutura, de ida e volta', async () => {
    const criado = await pedir('POST', '/network/events', {
      ...corpoMinimo(`Isca completa ${SUFIXO}`),
      admission: { kind: 'paid', price: { amount: 2500, currency: 'BRL', unit: 'per_pet' } },
      ticket_url: 'https://www.sympla.com.br/evento/encontro-de-caes',
      instagram_url: 'https://www.instagram.com/Bichu.App/',
      dog_age: 'from_4_months',
      fenced_off_leash_area: true,
      amenities: ['shade', 'dog_water_fountain'],
    });
    assert.equal(criado.status, 201, criado.bruto);
    const slug = String(criado.corpo['slug']);

    const lido = await pedir('GET', `/network/events/${slug}`);
    assert.equal(lido.status, 200, lido.bruto);
    assert.deepEqual(lido.corpo['admission'], {
      kind: 'paid',
      price: { amount: 2500, currency: 'BRL', unit: 'per_pet' },
    });
    assert.equal(lido.corpo['ticket_url'], 'https://www.sympla.com.br/evento/encontro-de-caes');
    assert.equal(lido.corpo['instagram_handle'], 'bichu.app', 'o handle e guardado em minusculas, como no painel');
    assert.equal(lido.corpo['instagram_url'], 'https://www.instagram.com/bichu.app/');
    assert.equal(lido.corpo['dog_age'], 'from_4_months');
    assert.equal(lido.corpo['fenced_off_leash_area'], true);
    assert.deepEqual([...(lido.corpo['amenities'] as string[])].sort(), ['dog_water_fountain', 'shade']);
    assert.equal(lido.corpo['origin'], 'community');
    assert.deepEqual(criado.corpo['admission'], lido.corpo['admission'], 'a resposta da criacao e a leitura publica');
  });

  void it('sem os campos novos, o evento nasce gratuito e sem links, como antes', async () => {
    const criado = await pedir('POST', '/network/events', corpoMinimo(`Isca simples ${SUFIXO}`));
    assert.equal(criado.status, 201, criado.bruto);
    const lido = await pedir('GET', `/network/events/${String(criado.corpo['slug'])}`);
    assert.deepEqual(lido.corpo['admission'], { kind: 'free', price: null });
    assert.equal(lido.corpo['ticket_url'], null);
    assert.equal(lido.corpo['instagram_url'], null);
    assert.equal(lido.corpo['dog_age'], 'any');
    assert.equal(lido.corpo['fenced_off_leash_area'], false);
  });

  void it('gratuito com link de inscricao: o link volta, e a entrada segue gratuita', async () => {
    const criado = await pedir('POST', '/network/events', {
      ...corpoMinimo(`Isca de inscricao ${SUFIXO}`),
      admission: { kind: 'free' },
      ticket_url: 'https://forms.gle/inscricao',
    });
    assert.equal(criado.status, 201, criado.bruto);
    const lido = await pedir('GET', `/network/events/${String(criado.corpo['slug'])}`);
    assert.deepEqual(lido.corpo['admission'], { kind: 'free', price: null });
    assert.equal(lido.corpo['ticket_url'], 'https://forms.gle/inscricao');
  });
});

void describe('a protecao dos links nao afrouxou quando os campos entraram', () => {
  void it('ISCA: link de ingresso fora de https e recusado, e nada e gravado', async () => {
    for (const link of [
      'http://www.sympla.com.br/evento',
      'javascript:alert(1)',
      'data:text/html,oi',
      'ftp://exemplo.com.br/arquivo',
      'https://usuario:senha@exemplo.com.br/x',
      'https://192.168.0.1/ingresso',
      'https://localhost/ingresso',
      `https://exemplo.com.br/${'a'.repeat(500)}`,
    ]) {
      const r = await recusar({ ...corpoMinimo(`Isca recusa ${SUFIXO}`), ticket_url: link });
      assert.equal(r.status, 400, `${link}: ${r.bruto}`);
      assert.equal(codigos(r).some((e) => e.field === 'ticket_url'), true, `${link}: ${r.bruto}`);
    }
  });

  void it('ISCA: Instagram de outro dominio, sem https ou sem perfil e recusado', async () => {
    for (const link of [
      'https://instagram.com.golpe.example/perfil',
      'https://www.facebook.com/perfil',
      'https://instagram.co/perfil',
      'http://www.instagram.com/perfil',
      'javascript:alert(1)',
      'www.instagram.com/perfil',
      '@perfil',
      'https://www.instagram.com/',
    ]) {
      const r = await recusar({ ...corpoMinimo(`Isca recusa ${SUFIXO}`), instagram_url: link });
      assert.equal(r.status, 400, `${link}: ${r.bruto}`);
      assert.equal(codigos(r).some((e) => e.field === 'instagram_url'), true, `${link}: ${r.bruto}`);
    }
  });

  void it('pago sem valor e gratuito com valor sao recusados', async () => {
    const semValor = await recusar({
      ...corpoMinimo(`Isca recusa ${SUFIXO}`),
      admission: { kind: 'paid' },
    });
    assert.equal(semValor.status, 400, semValor.bruto);
    assert.equal(codigos(semValor).some((e) => e.code === 'admission_incomplete'), true, semValor.bruto);

    const gratuitoComValor = await recusar({
      ...corpoMinimo(`Isca recusa ${SUFIXO}`),
      admission: { kind: 'free', price: { amount: 100, currency: 'BRL', unit: 'per_pet' } },
    });
    assert.equal(gratuitoComValor.status, 400, gratuitoComValor.bruto);
    assert.equal(codigos(gratuitoComValor).some((e) => e.code === 'price_on_free_event'), true, gratuitoComValor.bruto);
  });

  void it('a recusa nao grava nada: a conta das recusas segue sem encontro', async () => {
    const { rows } = await cliente.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM network_events
        WHERE created_by_user_id = $1`,
      [recusada],
    );
    assert.equal(rows[0]?.n, '0');
  });

  void it('o texto livre continua recusando link: a excecao e so dos dois campos', async () => {
    const r = await recusar({
      ...corpoMinimo(`Isca recusa ${SUFIXO}`),
      ticket_url: 'https://www.sympla.com.br/evento',
      notes: 'Compre em https://www.sympla.com.br/evento',
    });
    assert.equal(r.status, 400, r.bruto);
    assert.equal(codigos(r).some((e) => e.field === 'notes' && e.code === 'contact_or_payment_detected'), true, r.bruto);
  });
});
