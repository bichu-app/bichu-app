/**
 * **A CONVERSA ENTRE CONEXÕES, contra o Postgres de verdade (ADR-0035).**
 *
 * O SQL compilado mostra ONDE cada predicado mora
 * (`abertura-por-conexao-na-clausula-where.test.ts`); este arquivo mostra o que o
 * banco faz com ele: a conexão aceita como única porta, a conversa única por par,
 * o estado só leitura do bloqueio, da conexão desfeita e da conta desabilitada, a
 * exigência de canal, a conversa do achado intacta, a lista e a fila do painel.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';

import { createDb, type Db, type DbHandle } from '../../src/shared/db/pool.js';
import { criarConversationRepository } from '../../src/modules/messaging/adapters/persistence/kysely-conversation-repository.js';
import { criarFotoDaConversa } from '../../src/modules/messaging/adapters/persistence/kysely-foto-da-conversa.js';
import { criarLeitorDeEvidenciasDeCanal } from '../../src/shared/db/canal-de-contato-confirmado.js';
import { ConversationService } from '../../src/modules/messaging/application/conversation-service.js';
import { registrarRotasDeConversas } from '../../src/modules/messaging/adapters/http/conversation-routes.js';
import { escoparRotas } from '../../src/shared/http/registrar-rota.js';
import { criarServidor } from '../../src/shared/http/server.js';
import { carregarContrato } from '../../src/shared/http/contract.js';
import { criarContadorEmMemoria } from '../../src/shared/http/rate-limit.js';
import { tetoDeTeste } from '../../src/shared/http/teto-de-teste.js';
import type { Idempotencia } from '../../src/shared/http/idempotency.js';
import type { AuditLog } from '../../src/modules/audit/ports/audit-log.js';
import type {
  AbsoluteUrl,
  ConversationId,
  OpaqueToken,
  FoundReportId,
  Instant,
  PetId,
  UserId,
} from '../../src/shared/types/brands.js';

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];

/** `.invalid` é reservado por RFC 2606: nenhum e-mail sai daqui para o mundo. */
const DOMINIO_DE_TESTE = 'exemplo.invalid';
const BASE_DE_PROBLEMA = 'https://api.bichu.test/problems' as AbsoluteUrl;
const BASE_DE_MIDIA = 'https://midia.bichu.test' as AbsoluteUrl;
const AGORA = 1_790_000_000_000 as Instant;

/** O alfabeto de `pet_tags.code_suffix`: base32 de Crockford. */
const ALFABETO_DA_PLAQUINHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

let banco: DbHandle;
let db: Db;
let cliente: pg.Client;
let especie: string;
let porte: string;
const contasCriadas: UserId[] = [];
const avisosCriados: FoundReportId[] = [];
const apelidosCriados: string[] = [];
const imagensCriadas: string[] = [];

/** 22 símbolos de base64url, que é a forma que `users_public_ref_forma` cobra. */
function refPublica(): string {
  return randomUUID().replace(/-/g, '').slice(0, 22);
}

async function criarConta(nome: string | null, verificada = true): Promise<UserId> {
  const id = randomUUID() as UserId;
  await cliente.query(
    `INSERT INTO users (id, email, display_name, public_ref, email_verified_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $5 THEN now() ELSE NULL END)`,
    [id, `conexao-${id}@${DOMINIO_DE_TESTE}`, nome, refPublica(), verificada],
  );
  contasCriadas.push(id);
  return id;
}

/** O apelido da pessoa: é ele que dá endereço ao toque no ícone. */
async function darApelido(conta: UserId, apelido: string): Promise<string> {
  // O APELIDO ENTRA DUAS VEZES, com casts explicitos, e isso nao e estilo:
  // `handle` e `citext` e `handle_esqueleto(text)` recebe `text`. Com um `$1`
  // nos dois lugares o Postgres recusa a sentenca inteira com
  // `42P08 inconsistent types deduced for parameter $1` -- medido.
  await cliente.query(
    `INSERT INTO handles (handle, handle_esqueleto, kind, user_id)
     VALUES ($1::citext, handle_esqueleto($2::text), 'pessoa', $3)`,
    [apelido, apelido, conta],
  );
  apelidosCriados.push(apelido);
  return apelido;
}

/**
 * A foto da pessoa, PRONTA, com as duas derivadas.
 *
 * `purpose = 'user_photo'` e `thumb_key` preenchida: é a `thumb` de 176 px que
 * o ícone da conversa pede. `public_key` (a `card` de 512) também entra, e é de
 * propósito — se a consulta trocasse de derivada, o caso abaixo acusaria pela
 * URL, e não por ausência de valor.
 */
async function darFoto(conta: UserId, marca: string): Promise<string> {
  const id = randomUUID();
  await cliente.query(
    `INSERT INTO catalog_images (id, purpose, status, public_key, thumb_key)
     VALUES ($1, 'user_photo', 'ready', $2, $3)`,
    [id, `card/${marca}-512.jpg`, `thumb/${marca}-176.jpg`],
  );
  await cliente.query('UPDATE users SET photo_image_id = $1 WHERE id = $2', [id, conta]);
  imagensCriadas.push(id);
  return `thumb/${marca}-176.jpg`;
}

/** A aresta, no estado dado. `requester`/`addressee` na ordem recebida. */
async function ligar(
  requester: UserId,
  addressee: UserId,
  state: 'pending' | 'accepted' | 'declined',
): Promise<void> {
  const [baixo, alto] = requester < addressee ? [requester, addressee] : [addressee, requester];
  await cliente.query(
    `INSERT INTO user_connections
       (id, ref, requester_user_id, addressee_user_id, pair_low, pair_high,
        state, origin, expires_at, responded_at, rest_until)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'anchored_case', now() + interval '30 days',
             CASE WHEN $7 = 'pending' THEN NULL ELSE now() END,
             CASE WHEN $7 = 'declined' THEN now() + interval '90 days' ELSE NULL END)`,
    [randomUUID(), refPublica(), requester, addressee, baixo, alto, state],
  );
}

async function bloquear(quem: UserId, alvo: UserId): Promise<void> {
  await cliente.query(
    'INSERT INTO user_blocks (id, blocker_user_id, blocked_user_id) VALUES ($1,$2,$3)',
    [randomUUID(), quem, alvo],
  );
}

async function criarPet(dono: UserId, nome: string): Promise<PetId> {
  const id = randomUUID() as PetId;
  await cliente.query(
    'INSERT INTO pets (id, owner_user_id, name, species_code, size_code) VALUES ($1,$2,$3,$4,$5)',
    [id, dono, nome, especie, porte],
  );
  return id;
}

async function criarPlaquinha(pet: PetId): Promise<string> {
  const id = randomUUID();
  const resumo = createHash('sha256').update(`tag-${id}`).digest();
  const sufixo = [...resumo.subarray(0, 4)]
    .map((b) => ALFABETO_DA_PLAQUINHA[b % ALFABETO_DA_PLAQUINHA.length])
    .join('');
  await cliente.query(
    'INSERT INTO pet_tags (id, pet_id, code_hash, code_suffix) VALUES ($1,$2,$3,$4)',
    [id, pet, resumo, sufixo],
  );
  return id;
}

/** A conversa DE ACHADO, pelo mesmo `INSERT` de antes da migração: sem `origin`. */
async function abrirConversaDeAchado(
  pet: PetId,
  achadorComConta: UserId | null,
  nomeDoAchador: string | null,
): Promise<ConversationId> {
  const aviso = randomUUID() as FoundReportId;
  const tag = await criarPlaquinha(pet);
  await cliente.query(
    `INSERT INTO found_reports
       (id, origin, tag_id, pet_id, finder_display_name,
        finder_token_hash, finder_token_expires_at, found_at)
     VALUES ($1, 'tag_scan', $2, $3, $4, $5, now() + interval '30 days', now())`,
    [aviso, tag, pet, nomeDoAchador, createHash('sha256').update(aviso).digest()],
  );
  avisosCriados.push(aviso);
  const conversa = randomUUID() as ConversationId;
  await cliente.query(
    `INSERT INTO conversations (id, found_report_id, pet_id, tutor_user_id, finder_user_id)
     SELECT $1, $2, p.id, p.owner_user_id, $3 FROM pets p WHERE p.id = $4`,
    [conversa, aviso, achadorComConta, pet],
  );
  return conversa;
}

/** A idempotência não é o que este arquivo mede: o envio passa por ela, inerte. */
const idempotenciaInerte: Idempotencia = {
  reservar: () => Promise.resolve(undefined),
  concluir: () => Promise.resolve(),
  liberar: () => Promise.resolve(),
};

/** A trilha grava de verdade em outro arquivo; aqui ela so precisa existir. */
const trilhaInerte = {
  record: () => Promise.resolve(),
  recordIn: () => Promise.resolve(),
} as unknown as AuditLog;

interface Resposta {
  readonly status: number;
  readonly corpo: Record<string, unknown>;
}

interface Participante {
  readonly role: string;
  readonly display_name: string;
  readonly handle: string | null;
  readonly photo_icon_url: string | null;
}

/**
 * O SERVIDOR DE VERDADE, com as rotas de verdade e o repositório de verdade.
 *
 * `quemChama` entra pelo autenticador: a rota lê o `Bearer`, e o dublê de
 * autenticação devolve a conta que o token nomeia. Nada mais é dublado — o
 * serviço, o repositório, o Kysely, o Postgres e a projeção da borda são os
 * reais, e é essa cadeia inteira que precisa estar no caminho para o corpo
 * medido ser o corpo servido.
 */
async function servidorPara(quemChama: UserId) {
  const app = criarServidor({
    problemBaseUrl: BASE_DE_PROBLEMA,
    isProduction: false,
    teto: tetoDeTeste(criarContadorEmMemoria(() => AGORA)),
    bodyLimitBytes: 1_048_576,
  });
  // `escoparRotas` com o MESMO prefixo de `api.ts`, e nao registro na raiz.
  //
  // Medido: registrando na raiz, `GET /v1/conversations/{id}` responde **404
  // do Fastify** -- rota inexistente --, e o caso passa a medir o 404 errado.
  // Os dois 404 deste produto sao indistinguiveis de fora de propósito
  // (ADR-0021), e e exatamente por isso que uma bancada que erre o prefixo
  // fica verde em todo caso de ausencia e vermelha em todo caso de presenca,
  // sem dizer por que.
  await escoparRotas(app, '/v1', (escopo) => {
  registrarRotasDeConversas(escopo, {
    conversas: new ConversationService({
      repositorio: criarConversationRepository(db),
      // A exigencia de canal so morde na conversa de CONEXAO; este arquivo so le
      // conversas de ACHADO, e o leitor de verdade fica no caminho mesmo assim.
      evidencias: criarLeitorDeEvidenciasDeCanal(db),
      // BICHUS-35. Este arquivo mede `photo_icon_url` -- a foto de PERFIL do
      // outro participante --, que e outro campo e outra decisao. A foto da
      // MENSAGEM usa o adaptador de verdade, porque so a leitura e exercida
      // aqui e ela nao passa por esta porta.
      fotos: criarFotoDaConversa(db),
      // O gerador de ids NÃO é exercido por nenhuma das duas LEITURAS. Ele está
      // aqui porque o serviço o exige no construtor, e um objeto completo é mais
      // honesto do que uma marca de tipo: se um caminho de leitura passar a
      // gerar id, o valor que sai daqui é real.
      ids: {
        uuidv7: () => randomUUID(),
        opaqueToken: () => refPublica() as unknown as OpaqueToken,
        random128: () => randomBytes(16),
        random80: () => randomBytes(10),
      },
      clock: { now: () => AGORA },
      trilha: trilhaInerte,
      // O push de mensagem nova tem caso proprio
      // (`push-de-mensagem-nova.test.ts`); aqui ele so precisa existir.
      avisoDeMensagem: { enfileirar: () => Promise.resolve() },
    }),
    autenticador: { autenticar: () => Promise.resolve({ userId: quemChama }) },
    contrato: carregarContrato('api/openapi.yaml'),
    idempotencia: idempotenciaInerte,
    clock: { now: () => AGORA },
    // BICHUS-35. O assinador da foto da mensagem. A URL carrega a CHAVE, para
    // que um caso possa afirmar QUAL chave foi assinada: um duble de URL fixa
    // deixaria a isca da invariante verde com a chave do original gravada.
    assinarFoto: (chave: string) =>
      Promise.resolve(`https://privado.invalid/${chave}` as AbsoluteUrl),
    baseDeMidia: BASE_DE_MIDIA,
  });
  });
  return app;
}

async function lerConversa(quemChama: UserId, conversa: ConversationId): Promise<Resposta> {
  const app = await servidorPara(quemChama);
  await app.ready();
  const r = await app.inject({
    method: 'GET',
    url: `/v1/conversations/${conversa}`,
    headers: { authorization: 'Bearer token-de-teste' },
  });
  await app.close();
  return { status: r.statusCode, corpo: JSON.parse(r.body) as Record<string, unknown> };
}

async function listarConversas(quemChama: UserId): Promise<Resposta> {
  const app = await servidorPara(quemChama);
  await app.ready();
  const r = await app.inject({
    method: 'GET',
    url: '/v1/conversations',
    headers: { authorization: 'Bearer token-de-teste' },
  });
  await app.close();
  return { status: r.statusCode, corpo: JSON.parse(r.body) as Record<string, unknown> };
}

function participantes(corpo: Record<string, unknown>): readonly Participante[] {
  return corpo['participants'] as readonly Participante[];
}

before(async () => {
  assert.ok(
    CONEXAO !== undefined && CONEXAO !== '',
    'DATABASE_URL não está definida. Esta suíte REPROVA sem banco em vez de se pular: ' +
      'um arquivo de integração que se pula sozinho termina verde e ocupa o lugar de um ' +
      'que funcionaria.',
  );
  banco = createDb(CONEXAO);
  db = banco.db;
  cliente = new pg.Client({ connectionString: CONEXAO });
  await cliente.connect();

  const especies = await cliente.query<{ code: string }>('SELECT code FROM ref_species LIMIT 1');
  const portes = await cliente.query<{ code: string }>('SELECT code FROM ref_sizes LIMIT 1');
  assert.ok(
    especies.rows[0] !== undefined && portes.rows[0] !== undefined,
    'os dados de referência não estão na base: sem eles nenhum pet pode ser criado, e ' +
      'todos os casos abaixo passariam por não ter olhado para nada',
  );
  especie = especies.rows[0].code;
  porte = portes.rows[0].code;
});

after(async () => {
  // A ORDEM AQUI NÃO É ARBITRÁRIA, e ela custou uma execução: `handles.user_id`
  // é `ON DELETE SET NULL`, e `handles_pessoa_tem_dono` proíbe
  // `kind = 'pessoa'` sem dono. Apagar a conta ANTES do apelido viola o
  // `CHECK` e derruba o `after` -- com os casos todos verdes, o que deixa a
  // suite vermelha por causa da limpeza. Apelido primeiro, conta depois.
  if (apelidosCriados.length > 0) {
    await cliente.query('DELETE FROM handles WHERE handle = ANY($1::citext[])', [apelidosCriados]);
  }
  if (contasCriadas.length > 0) {
    // `ON DELETE CASCADE` leva pets, conversas, arestas e bloqueios junto.
    await cliente.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [contasCriadas]);
  }
  if (avisosCriados.length > 0) {
    await cliente.query('DELETE FROM found_reports WHERE id = ANY($1::uuid[])', [avisosCriados]);
  }
  if (imagensCriadas.length > 0) {
    await cliente.query('DELETE FROM catalog_images WHERE id = ANY($1::uuid[])', [imagensCriadas]);
  }
  await cliente.end();
  await banco.close();
});

async function chamar(
  quemChama: UserId,
  method: 'GET' | 'POST',
  url: string,
  payload?: Record<string, unknown>,
): Promise<Resposta> {
  const app = await servidorPara(quemChama);
  await app.ready();
  const r = await app.inject({
    method,
    url,
    headers: {
      authorization: 'Bearer token-de-teste',
      'idempotency-key': randomUUID(),
      ...(payload === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }),
  });
  await app.close();
  return {
    status: r.statusCode,
    corpo: r.body === '' ? {} : (JSON.parse(r.body) as Record<string, unknown>),
  };
}

const abrir = (quem: UserId, handle: string): Promise<Resposta> =>
  chamar(quem, 'POST', '/v1/conversations', { handle });

const enviar = (quem: UserId, conversa: string, body: string): Promise<Resposta> =>
  chamar(quem, 'POST', `/v1/conversations/${conversa}/messages`, { body });

function apelidoNovo(prefixo: string): string {
  return `${prefixo}-${refPublica().slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`;
}

/** Duas contas verificadas, com apelido, e a aresta no estado dado. */
async function par(
  estado: 'pending' | 'accepted' | 'declined' | null,
): Promise<{ eu: UserId; ela: UserId; apelidoDela: string; apelidoMeu: string }> {
  const eu = await criarConta('Leandro Panegassi');
  const ela = await criarConta('Marina Souza');
  const apelidoMeu = await darApelido(eu, apelidoNovo('leandro'));
  const apelidoDela = await darApelido(ela, apelidoNovo('marina'));
  if (estado !== null) await ligar(eu, ela, estado);
  return { eu, ela, apelidoDela, apelidoMeu };
}

async function desfazer(a: UserId, b: UserId): Promise<void> {
  await cliente.query(
    `DELETE FROM user_connections
      WHERE (requester_user_id = $1 AND addressee_user_id = $2)
         OR (requester_user_id = $2 AND addressee_user_id = $1)`,
    [a, b],
  );
}

function itens(corpo: Record<string, unknown>): readonly Record<string, unknown>[] {
  return corpo['items'] as readonly Record<string, unknown>[];
}

void describe('abrir a conversa entre conexões: só com conexão ACEITA, uma por par', () => {
  void it('conexão aceita: 201 na primeira, 200 com o MESMO id na segunda, dos dois lados', async () => {
    const { eu, ela, apelidoDela, apelidoMeu } = await par('accepted');
    const primeira = await abrir(eu, apelidoDela);
    assert.equal(primeira.status, 201, JSON.stringify(primeira.corpo));
    assert.equal(primeira.corpo['origin'], 'connection');
    assert.equal(primeira.corpo['status'], 'open');
    for (const campo of ['found_report_id', 'case_id', 'pet_display_name']) {
      assert.ok(!(campo in primeira.corpo), `\`${campo}\` saiu numa conversa de conexão`);
    }
    const id = primeira.corpo['id'];

    const deNovo = await abrir(eu, apelidoDela);
    assert.equal(deNovo.status, 200);
    assert.equal(deNovo.corpo['id'], id);

    const doOutroLado = await abrir(ela, apelidoMeu);
    assert.equal(doOutroLado.status, 200, 'quem aceitou abre a MESMA conversa de quem pediu');
    assert.equal(doOutroLado.corpo['id'], id);

    const linhas = await cliente.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM conversations
        WHERE origin = 'connection' AND $1::uuid IN (tutor_user_id, finder_user_id)`,
      [eu],
    );
    assert.equal(linhas.rows[0]?.n, 1);
  });

  void it('abrir ao mesmo tempo dos dois lados cai na mesma linha', async () => {
    const { eu, ela, apelidoDela, apelidoMeu } = await par('accepted');
    const [a, b] = await Promise.all([abrir(eu, apelidoDela), abrir(ela, apelidoMeu)]);
    assert.deepEqual([a.status, b.status].sort(), [200, 201]);
    assert.equal(a.corpo['id'], b.corpo['id']);
  });

  for (const estado of ['pending', 'declined', null] as const) {
    void it(`sem conexão aceita (${estado ?? 'nenhuma aresta'}): 404, e nada é criado`, async () => {
      const { eu, apelidoDela } = await par(estado);
      const r = await abrir(eu, apelidoDela);
      assert.equal(r.status, 404);
      const linhas = await cliente.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM conversations WHERE $1::uuid IN (tutor_user_id, finder_user_id)`,
        [eu],
      );
      assert.equal(linhas.rows[0]?.n, 0);
    });
  }

  void it('apelido que não existe e o próprio apelido: o mesmo 404', async () => {
    const { eu, apelidoMeu } = await par('accepted');
    assert.equal((await abrir(eu, apelidoNovo('ninguem'))).status, 404);
    assert.equal((await abrir(eu, apelidoMeu)).status, 404);
  });

  void it('sem e-mail nem telefone confirmado: 409, antes de olhar a conexão', async () => {
    const eu = await criarConta('Leandro Panegassi', false);
    const ela = await criarConta('Marina Souza');
    const apelidoDela = await darApelido(ela, apelidoNovo('marina'));
    await ligar(eu, ela, 'accepted');
    const r = await abrir(eu, apelidoDela);
    assert.equal(r.status, 409);
    assert.match(String(r.corpo['type']), /contact-channel-unverified$/);
    const naoConexao = await abrir(eu, apelidoNovo('ninguem'));
    assert.equal(naoConexao.status, 409, 'o 409 não pode depender do apelido: seria oráculo');
  });
});

void describe('bloqueio, conexão desfeita e conta desabilitada: só leitura', () => {
  void it('bloqueio em qualquer sentido: abrir dá 404, e a conversa existente fica `closed` e listada', async () => {
    const { eu, ela, apelidoDela, apelidoMeu } = await par('accepted');
    const aberta = await abrir(eu, apelidoDela);
    const id = String(aberta.corpo['id']);
    assert.equal((await enviar(eu, id, 'Oi, Marina!')).status, 201);

    await bloquear(ela, eu);

    assert.equal((await abrir(eu, apelidoDela)).status, 404, 'quem foi bloqueado não reabre');
    assert.equal((await abrir(ela, apelidoMeu)).status, 404, 'nem quem bloqueou');

    const lida = await lerConversa(eu, id as ConversationId);
    assert.equal(lida.status, 200, 'o histórico continua legível');
    assert.equal(lida.corpo['status'], 'closed', 'o mesmo valor da conexão desfeita: sem oráculo');
    assert.equal((lida.corpo['messages'] as unknown[]).length, 1);

    const lista = await listarConversas(eu);
    const naLista = itens(lista.corpo).find((c) => c['id'] === id);
    assert.ok(naLista !== undefined, 'a conversa sumiu da lista com o bloqueio');
    assert.equal(naLista['status'], 'closed');

    assert.equal((await enviar(eu, id, 'Oi?')).status, 410);
  });

  void it('conexão desfeita: `closed`; aceita de novo: a MESMA conversa, aberta', async () => {
    const { eu, ela, apelidoDela } = await par('accepted');
    const id = String((await abrir(eu, apelidoDela)).corpo['id']);

    await desfazer(eu, ela);
    assert.equal((await lerConversa(eu, id as ConversationId)).corpo['status'], 'closed');
    assert.equal((await enviar(ela, id, 'Ainda está aí?')).status, 410);
    assert.equal((await abrir(eu, apelidoDela)).status, 404);

    await ligar(ela, eu, 'accepted');
    const deNovo = await abrir(eu, apelidoDela);
    assert.equal(deNovo.status, 200);
    assert.equal(deNovo.corpo['id'], id);
    assert.equal(deNovo.corpo['status'], 'open');
  });

  void it('conta desabilitada do outro lado: abrir dá 404; a existente fica `closed` e despersonalizada', async () => {
    const { eu, ela, apelidoDela } = await par('accepted');
    const id = String((await abrir(eu, apelidoDela)).corpo['id']);

    await cliente.query('UPDATE users SET deleted_at = now() WHERE id = $1', [ela]);

    assert.equal((await abrir(eu, apelidoDela)).status, 404);
    const lida = await lerConversa(eu, id as ConversationId);
    assert.equal(lida.corpo['status'], 'closed');
    const outra = participantes(lida.corpo).find((p) => p.handle !== null || p.display_name !== 'Leandro');
    assert.ok(outra !== undefined);
    assert.equal(outra.display_name, 'Conexão', 'o nome de quem desabilitou a conta vazou');
    assert.equal(outra.photo_icon_url, null);
    assert.equal(outra.handle, null);
  });

  void it('quem desabilitou a PRÓPRIA conta não abre (o token ainda vale até vencer)', async () => {
    const { eu, apelidoDela } = await par('accepted');
    await cliente.query('UPDATE users SET deleted_at = now() WHERE id = $1', [eu]);
    assert.equal((await abrir(eu, apelidoDela)).status, 404);
  });

  void it('enviar na conversa de conexão sem canal confirmado: 409, e nada é gravado', async () => {
    const { eu, apelidoDela } = await par('accepted');
    const id = String((await abrir(eu, apelidoDela)).corpo['id']);
    await cliente.query('UPDATE users SET email_verified_at = NULL WHERE id = $1', [eu]);
    const r = await enviar(eu, id, 'Oi!');
    assert.equal(r.status, 409);
    assert.match(String(r.corpo['type']), /contact-channel-unverified$/);
    const n = await cliente.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM conversation_messages WHERE conversation_id = $1',
      [id],
    );
    assert.equal(n.rows[0]?.n, 0);
  });
});

void describe('a conversa do achado continua igual', () => {
  void it('o achador SEM canal confirmado ainda responde na conversa do pet', async () => {
    const tutor = await criarConta('Leandro Panegassi');
    const achador = await criarConta('Ana Lima', false);
    const pet = await criarPet(tutor, 'Tobias');
    const conversa = await abrirConversaDeAchado(pet, achador, null);
    const origem = await cliente.query<{ origin: string }>('SELECT origin FROM conversations WHERE id = $1', [conversa]);
    assert.equal(origem.rows[0]?.origin, 'found_report', 'o DEFAULT da coluna nova mudou');

    const r = await enviar(achador, conversa, 'Ela está comigo.');
    assert.equal(r.status, 201, JSON.stringify(r.corpo));
    const lida = await lerConversa(tutor, conversa);
    assert.equal(lida.corpo['origin'], 'found_report');
    assert.equal(lida.corpo['pet_display_name'], 'Tobias');
    assert.ok(typeof lida.corpo['found_report_id'] === 'string');
  });

  void it('o bloqueio entre as pessoas NÃO fecha a conversa do achado', async () => {
    const tutor = await criarConta('Leandro Panegassi');
    const achador = await criarConta('Ana Lima');
    await ligar(tutor, achador, 'accepted');
    const pet = await criarPet(tutor, 'Nina');
    const conversa = await abrirConversaDeAchado(pet, achador, null);
    await bloquear(tutor, achador);
    assert.equal((await lerConversa(tutor, conversa)).corpo['status'], 'open');
  });

  void it('o banco recusa conversa de conexão com aviso, e de achado sem aviso', async () => {
    const tutor = await criarConta('Leandro Panegassi');
    const outro = await criarConta('Ana Lima');
    const [baixo, alto] = tutor < outro ? [tutor, outro] : [outro, tutor];
    await assert.rejects(
      cliente.query(
        `INSERT INTO conversations (id, tutor_user_id, finder_user_id) VALUES ($1, $2, $3)`,
        [randomUUID(), baixo, alto],
      ),
      /conversations_uma_origem/,
      'uma conversa sem origem declarada virou conversa de achado sem aviso',
    );
    await assert.rejects(
      cliente.query(
        `INSERT INTO conversations (id, origin, tutor_user_id, finder_user_id) VALUES ($1, 'connection', $2, $3)`,
        [randomUUID(), alto, baixo],
      ),
      /conversations_uma_origem/,
      'o par fora de ordem entrou: dois lados abririam duas conversas',
    );
  });
});

void describe('a lista e a fila do painel enxergam a conversa de conexão', () => {
  void it('a lista traz a conversa de conexão com nome, apelido e foto do outro lado', async () => {
    const { eu, ela, apelidoDela } = await par('accepted');
    const chave = await darFoto(ela, 'marina');
    const id = String((await abrir(eu, apelidoDela)).corpo['id']);
    await enviar(ela, id, 'Oi, Leandro!');

    const lista = await listarConversas(eu);
    assert.equal(lista.status, 200);
    const naLista = itens(lista.corpo).find((c) => c['id'] === id);
    assert.ok(naLista !== undefined, 'a conversa de conexão não saiu na lista');
    assert.equal(naLista['origin'], 'connection');
    const outra = (naLista['participants'] as Participante[]).find((p) => p.handle === apelidoDela);
    assert.ok(outra !== undefined, 'o outro lado saiu sem apelido');
    assert.equal(outra.display_name, 'Marina');
    assert.equal(outra.photo_icon_url, `${BASE_DE_MIDIA}/${chave}`);
  });

  void it('a denúncia de uma conversa de conexão chega à fila do painel', async () => {
    const { eu, apelidoDela } = await par('accepted');
    const id = String((await abrir(eu, apelidoDela)).corpo['id']);
    const r = await chamar(eu, 'POST', `/v1/conversations/${id}/report`, { reason: 'harassment' });
    assert.ok(r.status < 300, `a denúncia foi recusada: ${String(r.status)} ${JSON.stringify(r.corpo)}`);
    const fila = await cliente.query<{ target_subject: string }>(
      `SELECT target_subject FROM fila_de_moderacao WHERE origin = 'conversation' AND target_ref = $1`,
      [id],
    );
    assert.equal(fila.rows.length, 1, 'a denúncia sumiu da fila: a junção com `pets` voltou a ser interna');
    // Com acento desde a 20261220000101 (item 7 da revisao de 19/12/2026).
    assert.equal(fila.rows[0]?.target_subject, 'Conversa entre conexões');
  });
});
