/**
 * **A EQUIPE ENCERRA CASO DE PERDIDO E AVISO DE ACHADO** (cliente, 19/12/2026):
 * havia avisos de teste em producao e nenhum caminho para tira-los do ar.
 *
 * Contra a API de verdade (`http://api:3000` da pilha efemera, com a fiacao de
 * `src/bin/api.ts`) e lendo o banco: o que a rota responde e o que a linha
 * guarda. Cada caso monta a propria massa, com nome que so ele usa, e a busca
 * filtra por esse nome: a suite roda sobre um banco que outros arquivos tambem
 * escrevem.
 *
 * | mexa em | reprova |
 * |---|---|
 * | `closure_channel` diferente de nulo | `o encerramento espelha o do tutor` (e o CHECK do banco) |
 * | prazo de reabertura diferente de 7 dias | `o encerramento espelha o do tutor` |
 * | encerrar por cima do desfecho do tutor | `caso que o tutor ja encerrou fica como esta` |
 * | gravar trilha na segunda chamada | `a segunda chamada nao grava trilha` |
 * | tirar o filtro de conta desabilitada | `caso de conta desabilitada nao aparece` |
 * | soltar `notes` do achador | `o aviso sai sem nada do achador` |
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { sql } from 'kysely';

import { loadAppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type Db } from '../../src/shared/db/pool.js';
import { hashDeToken } from '../../src/shared/crypto/digest.js';
import { derivarTokenAntiCsrf } from '../../src/modules/admin-access/domain/sessao-administrativa.js';
import { gerarHashDeSenha } from '../../src/modules/identity/ports/senha.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import { systemClock } from '../../src/shared/time/clock.js';
import type { AdminAccountId } from '../../src/shared/types/brands.js';

const config = loadAppConfig();
const BASE = process.env['API_INTERNA_BASE_URL'] ?? 'http://api:3000';

const ORIGEM_ADMIN = (() => {
  const origem = config.adminOrigin;
  if (origem === undefined || origem === '') {
    throw new Error(
      'ADMIN_ORIGIN nao esta no ambiente. A guarda administrativa recusaria toda ' +
        'chamada deste arquivo com 403 de origem.',
    );
  }
  return origem;
})();

const MOTIVO = 'Aviso de teste publicado em producao.';
const NOTA = 'Encerrado pela equipe do bichu.';
const SETE_DIAS_EM_MS = 7 * 24 * 3600 * 1000;

let banco: { db: Db; close: () => Promise<void> };
let admin: AdminAccountId;
let sessao: { cookie: string; csrf: string };
const ids = criarIdGenerator(() => systemClock.now());

function sufixo(): string {
  return randomUUID().replace(/-/g, '').slice(0, 10);
}

interface Resposta {
  readonly status: number;
  readonly corpo: Record<string, unknown> | undefined;
}

async function chamar(
  metodo: string,
  caminho: string,
  opcoes: { corpo?: unknown; correlacao?: string; semSessao?: boolean } = {},
): Promise<Resposta> {
  const cabecalhos: Record<string, string> = {
    accept: 'application/json',
    'x-internal-surface': 'admin',
    origin: ORIGEM_ADMIN,
    ...(opcoes.semSessao === true ? {} : { cookie: sessao.cookie, 'x-csrf-token': sessao.csrf }),
    ...(opcoes.correlacao === undefined ? {} : { 'x-correlation-id': opcoes.correlacao }),
  };
  if (opcoes.corpo !== undefined) cabecalhos['content-type'] = 'application/json';
  const r = await fetch(`${BASE}/v1${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    ...(opcoes.corpo === undefined ? {} : { body: JSON.stringify(opcoes.corpo) }),
  });
  const texto = await r.text();
  return {
    status: r.status,
    corpo: texto === '' ? undefined : (JSON.parse(texto) as Record<string, unknown>),
  };
}

async function trilha(correlacao: string) {
  return banco.db
    .selectFrom('audit.events')
    .select(['action', 'actor_kind', 'actor_admin_id', 'resource_kind', 'resource_id', 'before', 'after'])
    .where('correlation_id', '=', correlacao)
    .execute();
}

/** Uma conta do app com apelido. `handles` primeiro: `users.handle` aponta para ela. */
async function contaDoApp(apelido: string): Promise<string> {
  const id = ids.uuidv7();
  await banco.db
    .insertInto('users')
    .values({
      id,
      email: `perdidos-${sufixo()}@exemplo.invalid`,
      display_name: 'Tutora do painel de perdidos',
      public_ref: randomBytes(16).toString('base64url'),
      email_verified_at: new Date(),
      birth_date: '1990-05-12',
      sessions_invalid_before: new Date(0),
    })
    .execute();
  await banco.db
    .insertInto('handles')
    .values({ handle: apelido, kind: 'pessoa', user_id: id, claimed_at: new Date() })
    .execute();
  await banco.db.updateTable('users').set({ handle: apelido }).where('id', '=', id).execute();
  return id;
}

async function pet(dono: string, nome: string): Promise<string> {
  const id = ids.uuidv7();
  await sql`
    INSERT INTO pets (id, owner_user_id, name, species_code, size_code)
    VALUES (${id}::uuid, ${dono}::uuid, ${nome}, 'dog', 'M')
  `.execute(banco.db);
  return id;
}

interface Massa {
  readonly caso: string;
  readonly pet: string;
  readonly dono: string;
  readonly nome: string;
  readonly apelido: string;
  readonly cidade: string;
}

async function casoAberto(opcoes: { cidade?: string } = {}): Promise<Massa> {
  const marca = sufixo();
  const apelido = `tutora-${marca}`;
  const nome = `Bidu ${marca}`;
  const cidade = opcoes.cidade ?? `Cidade ${marca}`;
  const dono = await contaDoApp(apelido);
  const petId = await pet(dono, nome);
  const caso = ids.uuidv7();
  await sql`
    INSERT INTO lost_cases (id, pet_id, owner_user_id, status, last_seen_at, last_seen_city,
                            last_seen_neighborhood, share_token)
    VALUES (${caso}::uuid, ${petId}::uuid, ${dono}::uuid, 'open', now(), ${cidade},
            'Centro', ${`tok-${caso}`})
  `.execute(banco.db);
  return { caso, pet: petId, dono, nome, apelido, cidade };
}

async function linhaDoCaso(caso: string) {
  const r = await sql<{
    status: string;
    closed_at: Date | null;
    closure_outcome: string | null;
    closure_channel: string | null;
    closure_note: string | null;
    reopen_deadline: Date | null;
  }>`
    SELECT status, closed_at, closure_outcome, closure_channel, closure_note, reopen_deadline
      FROM lost_cases WHERE id = ${caso}::uuid
  `.execute(banco.db);
  return r.rows[0];
}

async function achadoAvulso(): Promise<{ id: string; apelido: string; cidade: string }> {
  const marca = sufixo();
  const apelido = `achou-${marca}`;
  const cidade = `Achados ${marca}`;
  const relator = await contaDoApp(apelido);
  const id = ids.uuidv7();
  await sql`
    INSERT INTO found_reports (id, origin, reporter_user_id, found_at, species, size, found_city,
                               notes, retention_until)
    VALUES (${id}::uuid, 'stray_report', ${relator}::uuid, now(), 'cat', 'P', ${cidade},
            'recado do achador para o tutor', now() + interval '30 days')
  `.execute(banco.db);
  return { id, apelido, cidade };
}

/** O aviso ANONIMO da plaquinha: sem conta de quem achou, com o pet e o tutor. */
async function avisoDaPlaquinha(): Promise<{ id: string; nome: string; apelido: string }> {
  const marca = sufixo();
  const apelido = `dona-${marca}`;
  const nome = `Mel ${marca}`;
  const dono = await contaDoApp(apelido);
  const petId = await pet(dono, nome);
  const tag = ids.uuidv7();
  const alfabeto = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const sufixoDaTag = Array.from(randomBytes(4), (b) => alfabeto[b % alfabeto.length]).join('');
  await sql`
    INSERT INTO pet_tags (id, pet_id, code_hash, code_suffix, status)
    VALUES (${tag}::uuid, ${petId}::uuid, ${createHash('sha256').update(tag).digest()},
            ${sufixoDaTag}, 'active')
  `.execute(banco.db);
  const id = ids.uuidv7();
  await sql`
    INSERT INTO found_reports (id, origin, tag_id, pet_id, found_at, finder_display_name,
                               finder_email, finder_token_hash, finder_token_expires_at)
    VALUES (${id}::uuid, 'tag_scan', ${tag}::uuid, ${petId}::uuid, now(), 'Achador Fulano',
            'achador@exemplo.invalid', ${createHash('sha256').update(id).digest()},
            now() + interval '30 days')
  `.execute(banco.db);
  return { id, nome, apelido };
}

function itensDe(resposta: Resposta): Record<string, unknown>[] {
  const itens = resposta.corpo?.['items'];
  return Array.isArray(itens) ? (itens as Record<string, unknown>[]) : [];
}

before(async () => {
  banco = createDb(config.databaseUrl);
  admin = randomUUID() as AdminAccountId;
  await banco.db
    .insertInto('admin_accounts')
    .values({
      id: admin,
      email: `perdidos-${sufixo()}@exemplo.invalid`,
      display_name: 'Operacao de perdidos e achados',
      password_phc: await gerarHashDeSenha('uma frase longa que so esta suite conhece'),
      password_updated_at: new Date(),
    })
    .execute();
  const valor = `sessao-${randomUUID()}-${randomUUID()}`;
  const agora = systemClock.now();
  await banco.db
    .insertInto('admin_sessions')
    .values({
      id: randomUUID(),
      admin_account_id: admin,
      token_hash: hashDeToken(valor),
      csrf_token_hash: hashDeToken(derivarTokenAntiCsrf(valor)),
      created_at: new Date(agora),
      last_seen_at: new Date(agora),
      idle_expires_at: new Date(agora + 30 * 60_000),
      absolute_expires_at: new Date(agora + 12 * 3_600_000),
    })
    .execute();
  sessao = { cookie: `__Host-bichu_adm=${valor}`, csrf: derivarTokenAntiCsrf(valor) };
});

after(async () => {
  await banco.close();
});

void describe('perdidos e achados no painel', () => {
  void it('controle positivo: a API de verdade responde /v1/health', async () => {
    const r = await fetch(`${BASE}/v1/health`);
    assert.equal(r.status, 200, `a API nao respondeu em ${BASE}`);
  });

  void it('sem sessao do painel, a lista responde 401', async () => {
    const r = await chamar('GET', '/admin/lost-cases', { semSessao: true });
    assert.equal(r.status, 401, JSON.stringify(r.corpo));
  });

  void it('a lista acha o caso pelo nome do pet, pela cidade sem acento e pelo @apelido', async () => {
    const m = await casoAberto({ cidade: `São Tomé ${sufixo()}` });
    const semAcento = m.cidade.replace('São Tomé', 'sao tome');
    for (const termo of [m.nome, semAcento, `@${m.apelido}`]) {
      const r = await chamar('GET', `/admin/lost-cases?q=${encodeURIComponent(termo)}`);
      assert.equal(r.status, 200, JSON.stringify(r.corpo));
      const achados = itensDe(r).filter((i) => i['id'] === m.caso);
      assert.equal(achados.length, 1, `o termo "${termo}" nao achou o caso`);
      const item = achados[0]!;
      assert.equal(item['owner_handle'], m.apelido);
      assert.deepEqual(item['pet'], { name: m.nome, species: 'dog' });
      for (const proibido of ['email', 'phone', 'lat', 'lon', 'owner_user_id', 'pet_id']) {
        assert.ok(!(proibido in item), `REPROVA: ${proibido} saiu na lista do painel`);
      }
    }
    const encerrados = await chamar('GET', `/admin/lost-cases?state=closed&q=${encodeURIComponent(m.nome)}`);
    assert.equal(itensDe(encerrados).length, 0, 'caso aberto apareceu entre os encerrados');
  });

  void it('o encerramento espelha o do tutor, com a nota da equipe e a trilha', async () => {
    const m = await casoAberto();
    const correlacao = randomUUID();
    const antes = Date.now();
    const r = await chamar('POST', `/admin/lost-cases/${m.caso}/closure`, {
      corpo: { reason: MOTIVO },
      correlacao,
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo?.['status'], 'closed_false_alarm');
    assert.deepEqual(r.corpo?.['resolution'], {
      outcome: 'false_alarm',
      reunion_channel: null,
      note: NOTA,
    });

    const linha = await linhaDoCaso(m.caso);
    assert.ok(linha !== undefined);
    assert.equal(linha.status, 'closed_false_alarm');
    assert.equal(linha.closure_outcome, 'false_alarm');
    assert.equal(linha.closure_channel, null);
    assert.equal(linha.closure_note, NOTA);
    assert.ok(linha.closed_at !== null && linha.closed_at.getTime() >= antes - 5_000);
    assert.equal(
      linha.reopen_deadline?.getTime(),
      (linha.closed_at?.getTime() ?? 0) + SETE_DIAS_EM_MS,
      'REPROVA: o prazo de reabertura nao e o de 7 dias do tutor',
    );

    const petDepois = await sql<{ deleted_at: Date | null }>`
      SELECT deleted_at FROM pets WHERE id = ${m.pet}::uuid
    `.execute(banco.db);
    assert.equal(petDepois.rows.length, 1, 'REPROVA: o pet sumiu');
    assert.equal(petDepois.rows[0]?.deleted_at, null, 'REPROVA: o pet foi excluido');

    const eventos = await trilha(correlacao);
    assert.equal(eventos.length, 1, JSON.stringify(eventos));
    const evento = eventos[0]!;
    assert.equal(evento.action, 'admin.lost_case.closed');
    assert.equal(evento.actor_kind, 'admin');
    assert.equal(evento.actor_admin_id, admin);
    assert.equal(evento.resource_kind, 'lost_case');
    assert.equal(evento.resource_id, m.caso);
    assert.deepEqual(evento.after, { status: 'closed_false_alarm', outcome: 'false_alarm', reason: MOTIVO });

    const encerrados = await chamar('GET', `/admin/lost-cases?state=closed&q=${encodeURIComponent(m.nome)}`);
    assert.deepEqual(itensDe(encerrados).map((i) => i['id']), [m.caso]);
  });

  void it('o desfecho escolhido entre os do tutor e o que grava', async () => {
    const m = await casoAberto();
    const r = await chamar('POST', `/admin/lost-cases/${m.caso}/closure`, {
      corpo: { outcome: 'reunited', reason: MOTIVO },
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const linha = await linhaDoCaso(m.caso);
    assert.equal(linha?.status, 'closed_reunited');
    assert.equal(linha?.closure_channel, null);
  });

  void it('a segunda chamada responde 200 e nao grava trilha', async () => {
    const m = await casoAberto();
    await chamar('POST', `/admin/lost-cases/${m.caso}/closure`, { corpo: { reason: MOTIVO } });
    const correlacao = randomUUID();
    const r = await chamar('POST', `/admin/lost-cases/${m.caso}/closure`, {
      corpo: { outcome: 'not_found', reason: MOTIVO },
      correlacao,
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo?.['status'], 'closed_false_alarm', 'REPROVA: a segunda chamada trocou o desfecho');
    assert.equal((await trilha(correlacao)).length, 0, 'REPROVA: trilha sem mudanca');
  });

  void it('caso que o tutor ja encerrou fica como esta', async () => {
    const m = await casoAberto();
    await sql`
      UPDATE lost_cases
         SET status = 'closed_reunited', closed_at = now(), closure_outcome = 'reunited',
             closure_channel = 'tag_scan', closure_note = 'voltou sozinho',
             reopen_deadline = now() + interval '7 days'
       WHERE id = ${m.caso}::uuid
    `.execute(banco.db);
    const correlacao = randomUUID();
    const r = await chamar('POST', `/admin/lost-cases/${m.caso}/closure`, {
      corpo: { reason: MOTIVO },
      correlacao,
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const linha = await linhaDoCaso(m.caso);
    assert.equal(linha?.status, 'closed_reunited');
    assert.equal(linha?.closure_channel, 'tag_scan');
    assert.equal(linha?.closure_note, 'voltou sozinho');
    assert.equal((await trilha(correlacao)).length, 0);
  });

  void it('caso de conta desabilitada nao aparece, nao abre e nao encerra', async () => {
    const m = await casoAberto();
    await banco.db.updateTable('users').set({ deleted_at: new Date() }).where('id', '=', m.dono).execute();
    const lista = await chamar('GET', `/admin/lost-cases?q=${encodeURIComponent(m.nome)}`);
    assert.equal(itensDe(lista).length, 0);
    assert.equal((await chamar('GET', `/admin/lost-cases/${m.caso}`)).status, 404);
    const r = await chamar('POST', `/admin/lost-cases/${m.caso}/closure`, { corpo: { reason: MOTIVO } });
    assert.equal(r.status, 404, JSON.stringify(r.corpo));
    assert.equal((await linhaDoCaso(m.caso))?.status, 'open');
  });

  void it('caso que nao existe responde 404; id malformado e motivo curto, 400', async () => {
    assert.equal((await chamar('GET', `/admin/lost-cases/${randomUUID()}`)).status, 404);
    assert.equal((await chamar('GET', '/admin/lost-cases/nao-e-uuid')).status, 400);
    const m = await casoAberto();
    const curto = await chamar('POST', `/admin/lost-cases/${m.caso}/closure`, { corpo: { reason: 'x' } });
    assert.equal(curto.status, 400, JSON.stringify(curto.corpo));
    const desfecho = await chamar('POST', `/admin/lost-cases/${m.caso}/closure`, {
      corpo: { outcome: 'deleted', reason: MOTIVO },
    });
    assert.equal(desfecho.status, 400, JSON.stringify(desfecho.corpo));
    assert.equal((await linhaDoCaso(m.caso))?.status, 'open');
  });

  void it('o aviso de achado encerra uma vez, com trilha, e sai sem nada do achador', async () => {
    const a = await achadoAvulso();
    const lista = await chamar('GET', `/admin/found-reports?q=${encodeURIComponent(`@${a.apelido}`)}`);
    assert.equal(lista.status, 200, JSON.stringify(lista.corpo));
    const [item] = itensDe(lista).filter((i) => i['id'] === a.id);
    assert.ok(item !== undefined, 'o aviso nao apareceu na busca pelo apelido de quem registrou');
    assert.equal(item['reporter_handle'], a.apelido);
    assert.equal(item['pet'], null);
    for (const proibido of ['notes', 'finder_email', 'finder_display_name', 'photo_url', 'lat', 'lon']) {
      assert.ok(!(proibido in item), `REPROVA: ${proibido} saiu na lista do painel`);
    }

    const correlacao = randomUUID();
    const r = await chamar('POST', `/admin/found-reports/${a.id}/closure`, {
      corpo: { reason: MOTIVO },
      correlacao,
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo?.['status'], 'closed');
    const eventos = await trilha(correlacao);
    assert.equal(eventos.length, 1);
    assert.equal(eventos[0]?.action, 'admin.found_report.closed');
    assert.equal(eventos[0]?.resource_id, a.id);

    const linha = await sql<{ status: string }>`
      SELECT status FROM found_reports WHERE id = ${a.id}::uuid
    `.execute(banco.db);
    assert.equal(linha.rows[0]?.status, 'closed');

    const segunda = randomUUID();
    const de_novo = await chamar('POST', `/admin/found-reports/${a.id}/closure`, {
      corpo: { reason: MOTIVO },
      correlacao: segunda,
    });
    assert.equal(de_novo.status, 200);
    assert.equal((await trilha(segunda)).length, 0, 'REPROVA: trilha sem mudanca');

    const encerrados = await chamar('GET', `/admin/found-reports?state=closed&q=${encodeURIComponent(a.cidade)}`);
    assert.deepEqual(itensDe(encerrados).map((i) => i['id']), [a.id]);
  });

  void it('o aviso da plaquinha mostra o pet e o tutor, e o achador sem conta fica nulo', async () => {
    const a = await avisoDaPlaquinha();
    const r = await chamar('GET', `/admin/found-reports/${a.id}`);
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo?.['origin'], 'tag_scan');
    assert.deepEqual(r.corpo?.['pet'], { name: a.nome, species: 'dog' });
    assert.equal(r.corpo?.['owner_handle'], a.apelido);
    assert.equal(r.corpo?.['reporter_handle'], null);
    const texto = JSON.stringify(r.corpo);
    assert.ok(!texto.includes('Achador Fulano'), 'REPROVA: o nome do achador saiu');
    assert.ok(!texto.includes('achador@exemplo.invalid'), 'REPROVA: o e-mail do achador saiu');

    const busca = await chamar('GET', `/admin/found-reports?q=${encodeURIComponent(a.nome)}`);
    assert.deepEqual(itensDe(busca).map((i) => i['id']), [a.id]);
  });
});
