/**
 * A CONVERSA ABRE NAS MENSAGENS MAIS NOVAS (23/12/2026).
 *
 * O defeito, medido neste mesmo arquivo antes da correcao, numa conversa de
 * 25 mensagens (`msg 01` a mais antiga, `msg 25` a mais nova):
 *
 *   p1 (sem cursor, limit=20) = msg 01 ... msg 20
 *   p2 (next_cursor)          = msg 21 ... msg 25, next_cursor nulo
 *
 * A primeira pagina era a das mais ANTIGAS e o cursor andava para as mais
 * novas. O app insere a pagina do cursor NO TOPO ("carregar anteriores"), e a
 * tela ficava 21..25 acima de 01..20.
 *
 * A regra agora (decisao do cliente de 23/12/2026: "o app deve mostrar as
 * ultimas 10 mensagens, e conforme o usuario rolar ... trazer de 10 em 10"):
 * a primeira pagina e a das mais NOVAS, cada cursor traz as ANTERIORES, e a
 * pagina sai em ordem cronologica. Os casos passam pela rota de verdade, com
 * servico, repositorio e Postgres de verdade.
 *
 * Como reprova com a correcao desfeita (ordem `asc` e cursor `>` em
 * `construtorDasMensagens`, cursor na ultima em `proximoCursor`): p1 sai
 * `msg 01..10` e nao `msg 16..25`, nos tres casos da rota; e a leitura do
 * achador sai `msg 01..10`.
 */
import assert from 'node:assert/strict';
import { after, before, it } from 'node:test';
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
  FoundReportId,
  Instant,
  OpaqueToken,
  PetId,
  UserId,
} from '../../src/shared/types/brands.js';

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];
const AGORA = 1_790_000_000_000 as Instant;
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

let banco: DbHandle;
let db: Db;
let cliente: pg.Client;
const contas: UserId[] = [];
const avisos: FoundReportId[] = [];

function refPublica(): string {
  return randomUUID().replace(/-/g, '').slice(0, 22);
}

async function criarConta(nome: string): Promise<UserId> {
  const id = randomUUID() as UserId;
  await cliente.query(
    `INSERT INTO users (id, email, display_name, public_ref, email_verified_at)
     VALUES ($1, $2, $3, $4, now())`,
    [id, `medir-${id}@exemplo.invalid`, nome, refPublica()],
  );
  contas.push(id);
  return id;
}

const idempotenciaInerte: Idempotencia = {
  reservar: () => Promise.resolve(undefined),
  concluir: () => Promise.resolve(),
  liberar: () => Promise.resolve(),
};
const trilhaInerte = {
  record: () => Promise.resolve(),
  recordIn: () => Promise.resolve(),
} as unknown as AuditLog;

async function ler(quemChama: UserId, url: string) {
  const app = criarServidor({
    problemBaseUrl: 'https://api.bichu.test/problems' as AbsoluteUrl,
    isProduction: false,
    teto: tetoDeTeste(criarContadorEmMemoria(() => AGORA)),
    bodyLimitBytes: 1_048_576,
  });
  await escoparRotas(app, '/v1', (escopo) => {
    registrarRotasDeConversas(escopo, {
      conversas: new ConversationService({
        repositorio: criarConversationRepository(db),
        evidencias: criarLeitorDeEvidenciasDeCanal(db),
        fotos: criarFotoDaConversa(db),
        ids: {
          uuidv7: () => randomUUID(),
          opaqueToken: () => refPublica() as unknown as OpaqueToken,
          random128: () => randomBytes(16),
          random80: () => randomBytes(10),
        },
        clock: { now: () => AGORA },
        trilha: trilhaInerte,
        // O push de mensagem nova (#273) tem caso proprio; aqui so precisa existir.
        avisoDeMensagem: { enfileirar: () => Promise.resolve() },
      }),
      autenticador: { autenticar: () => Promise.resolve({ userId: quemChama }) },
      contrato: carregarContrato('api/openapi.yaml'),
      idempotencia: idempotenciaInerte,
      clock: { now: () => AGORA },
      assinarFoto: (chave: string) =>
        Promise.resolve(`https://privado.invalid/${chave}` as AbsoluteUrl),
      baseDeMidia: 'https://midia.bichu.test' as AbsoluteUrl,
    });
  });
  await app.ready();
  const r = await app.inject({
    method: 'GET',
    url,
    headers: { authorization: 'Bearer token-de-teste' },
  });
  await app.close();
  return { status: r.statusCode, corpo: JSON.parse(r.body) as Record<string, unknown> };
}

before(async () => {
  assert.ok(CONEXAO !== undefined && CONEXAO !== '', 'sem DATABASE_URL');
  banco = createDb(CONEXAO);
  db = banco.db;
  cliente = new pg.Client({ connectionString: CONEXAO });
  await cliente.connect();
});

after(async () => {
  if (contas.length > 0) {
    await cliente.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [contas]);
  }
  if (avisos.length > 0) {
    await cliente.query('DELETE FROM found_reports WHERE id = ANY($1::uuid[])', [avisos]);
  }
  await cliente.end();
  await banco.close();
});

type Corpo = Record<string, unknown>;

const corpos = (c: Corpo): string[] =>
  (c['messages'] as { body: string }[]).map((m) => m.body);

/** `msg 01`..`msg 25` no intervalo fechado pedido. */
function faixa(de: number, ate: number): string[] {
  const r: string[] = [];
  for (let i = de; i <= ate; i++) r.push(`msg ${String(i).padStart(2, '0')}`);
  return r;
}

interface Cenario {
  readonly tutor: UserId;
  readonly conversa: ConversationId;
  readonly resumoDoToken: Buffer;
}

/** Uma conversa de achado com 25 mensagens, um minuto entre cada uma. */
async function cenario(): Promise<Cenario> {
  const tutor = await criarConta('Tutor Medido');
  const achador = await criarConta('Achador Medido');
  const especie = (await cliente.query<{ code: string }>('SELECT code FROM ref_species LIMIT 1'))
    .rows[0]!.code;
  const porte = (await cliente.query<{ code: string }>('SELECT code FROM ref_sizes LIMIT 1'))
    .rows[0]!.code;
  const pet = randomUUID() as PetId;
  await cliente.query(
    'INSERT INTO pets (id, owner_user_id, name, species_code, size_code) VALUES ($1,$2,$3,$4,$5)',
    [pet, tutor, 'Pet Medido', especie, porte],
  );
  const tag = randomUUID();
  const resumo = createHash('sha256').update(`tag-${tag}`).digest();
  const sufixo = [...resumo.subarray(0, 4)].map((b) => ALFABETO[b % ALFABETO.length]).join('');
  await cliente.query(
    'INSERT INTO pet_tags (id, pet_id, code_hash, code_suffix) VALUES ($1,$2,$3,$4)',
    [tag, pet, resumo, sufixo],
  );
  const aviso = randomUUID() as FoundReportId;
  const resumoDoToken = createHash('sha256').update(aviso).digest();
  await cliente.query(
    `INSERT INTO found_reports
       (id, origin, tag_id, pet_id, finder_display_name,
        finder_token_hash, finder_token_expires_at, found_at)
     VALUES ($1, 'tag_scan', $2, $3, NULL, $4, now() + interval '30 days', now())`,
    [aviso, tag, pet, resumoDoToken],
  );
  avisos.push(aviso);
  const conversa = randomUUID() as ConversationId;
  await cliente.query(
    `INSERT INTO conversations (id, found_report_id, pet_id, tutor_user_id, finder_user_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [conversa, aviso, pet, tutor, achador],
  );
  // Os ids sao aleatorios de proposito: a ordem tem de vir de `created_at`.
  const base = Date.parse('2026-12-01T10:00:00.000Z');
  for (let i = 1; i <= 25; i++) {
    const quem = i % 2 === 0 ? 'finder' : 'tutor';
    await cliente.query(
      `INSERT INTO conversation_messages
         (id, conversation_id, sender_role, sender_user_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        randomUUID(),
        conversa,
        quem,
        quem === 'tutor' ? tutor : achador,
        `msg ${String(i).padStart(2, '0')}`,
        new Date(base + i * 60_000),
      ],
    );
  }
  return { tutor, conversa, resumoDoToken };
}

async function pagina(c: Cenario, limite: number | undefined, cursor?: string | null) {
  const q = new URLSearchParams();
  if (limite !== undefined) q.set('limit', String(limite));
  if (cursor !== undefined && cursor !== null) q.set('cursor', cursor);
  const sufixo = q.toString() === '' ? '' : `?${q.toString()}`;
  const r = await ler(c.tutor, `/v1/conversations/${c.conversa}${sufixo}`);
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  return r.corpo;
}

void it('limit=10 (o app novo): 16..25, depois 06..15, depois 01..05 e o cursor acaba', async () => {
  const c = await cenario();
  const p1 = await pagina(c, 10);
  assert.deepEqual(corpos(p1), faixa(16, 25), 'a primeira pagina tem de ser a das MAIS NOVAS');
  const p2 = await pagina(c, 10, p1['next_cursor'] as string | null);
  assert.deepEqual(corpos(p2), faixa(6, 15), 'o cursor tem de trazer as ANTERIORES');
  const p3 = await pagina(c, 10, p2['next_cursor'] as string | null);
  assert.deepEqual(corpos(p3), faixa(1, 5));
  assert.equal(p3['next_cursor'], null, 'nao ha mensagem mais antiga que a msg 01');
});

void it('limit=20 (o app 1.0.3 das lojas): inserir a pagina do cursor NO TOPO da a conversa inteira em ordem', async () => {
  const c = await cenario();
  const p1 = await pagina(c, 20);
  assert.deepEqual(corpos(p1), faixa(6, 25));
  const p2 = await pagina(c, 20, p1['next_cursor'] as string | null);
  assert.deepEqual(corpos(p2), faixa(1, 5));
  assert.equal(p2['next_cursor'], null);
  // O que o 1.0.3 faz: `_mensagens.addAll(p1)` e `_mensagens.insertAll(0, p2)`.
  const tela = [...corpos(p1)];
  tela.splice(0, 0, ...corpos(p2));
  assert.deepEqual(tela, faixa(1, 25));
});

void it('sem limit: o padrao continua 20, e sao as 20 mais novas', async () => {
  const c = await cenario();
  const p1 = await pagina(c, undefined);
  assert.deepEqual(corpos(p1), faixa(6, 25));
});

void it('a leitura do achador sem conta segue a mesma regra, pela posicao contada da mais nova', async () => {
  const c = await cenario();
  const repo = criarConversationRepository(db);
  const p1 = await repo.mensagensPeloTokenDoAchador(c.resumoDoToken, { limit: 10, deslocamento: 0 });
  const p2 = await repo.mensagensPeloTokenDoAchador(c.resumoDoToken, { limit: 10, deslocamento: 10 });
  const p3 = await repo.mensagensPeloTokenDoAchador(c.resumoDoToken, { limit: 10, deslocamento: 20 });
  assert.deepEqual(p1.map((m) => m.body), faixa(16, 25));
  assert.deepEqual(p2.map((m) => m.body), faixa(6, 15));
  assert.deepEqual(p3.map((m) => m.body), faixa(1, 5));
});
