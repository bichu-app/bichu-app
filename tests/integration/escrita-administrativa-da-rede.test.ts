/**
 * **A escrita administrativa da `Rede` e a fila de pedidos contra Postgres de
 * verdade** (BICHUS-273 e BICHUS-292; ADR-0027 itens 8, 12 e 17).
 *
 * O caso de uso roda com o repositorio Kysely, a trilha transacional e a
 * contagem na trilha reais. O que so o banco responde, e que o duble de
 * `admin-network-routes.test.ts` so imita:
 *
 * - **trilha que falha desfaz a escrita** (ISCA): o encontro nao existe depois;
 * - **a coordenada nunca vai para `audit.events`**, e o ponto e gravado e lido
 *   por `ST_MakePoint`/`ST_Y`/`ST_X`;
 * - **a leitura da fila grava `admin.network_join_request.listed`** (ISCA), e o
 *   teto de 300 linhas por hora e somado dessa linha, sob o papel de escrita da
 *   trilha (D56);
 * - **aprovar grava quem decidiu e enfileira o push**; recusar depois recusa
 *   (ISCA aprovado -> recusado);
 * - **a galeria nasce em `network_event_images`** e a leitura publica devolve
 *   `images` e `cover_image_url` so com imagem pronta;
 * - **apagar a intencao de envio nao leva a imagem do encontro**
 *   (`ON DELETE SET NULL`, decisao de 28/09), e a conta do painel que enviou
 *   nao se apaga por baixo da imagem (item 20.1: conta desativa, nao some);
 * - **D54**: pedido de encontro terminado ha mais de 30 dias sai do banco.
 *
 * ## Este arquivo REPROVA quando nao consegue verificar
 *
 * Sem banco, falha ruidosa. Linha de trilha que falta onde se espera uma
 * reprova nomeando a operacao.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';

import { loadAppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type Db } from '../../src/shared/db/pool.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import type { AdminAccountId, Instant } from '../../src/shared/types/brands.js';
import type { Clock } from '../../src/shared/time/clock.js';
import { sufixoDeTeste } from '../../src/shared/texto/sufixo-de-teste.js';
import { AppError } from '../../src/shared/http/errors.js';
import {
  criarContagemNaTrilha,
  criarTrilhaTransacional,
} from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import type { TrilhaTransacional } from '../../src/modules/audit/ports/audit-log.js';
import { registroDeImagemDeCatalogo } from '../../src/modules/media/adapters/persistence/kysely-imagem-de-catalogo.js';
import { chaveDoOriginalDeCatalogo } from '../../src/modules/media/domain/chave-de-objeto.js';
import {
  criarRedeAdministrativaRepository,
  expurgarPedidosVencidos,
} from '../../src/modules/network/adapters/persistence/kysely-rede-administrativa.js';
import { criarNetworkRepository } from '../../src/modules/network/adapters/persistence/kysely-network-repository.js';
import { projetarEncontro } from '../../src/modules/network/domain/encontro-da-rede.js';
import { RedeAdministrativa, type Autor } from '../../src/modules/network/application/rede-administrativa.js';
import { criarAvisoAosAdministradores } from '../../src/modules/network/adapters/external/aviso-aos-administradores-por-email.js';

const DIA = 86_400_000;
const relogio: Clock = { now: () => Date.now() as Instant };
const ids = criarIdGenerator(() => relogio.now());

let banco: { db: Db; close: () => Promise<void> };
let config: ReturnType<typeof loadAppConfig>;
let autor: Autor;
let tutor: string;
const avisos: string[] = [];
const contas: string[] = [];
/** Contas do painel criadas pela massa, em `admin_accounts` (ADR-0027 item 20). */
const contasDoPainel: string[] = [];
const slugs: string[] = [];

/** Sem digito: o titulo passa pelo detector de D59 (`src/shared/texto/sufixo-de-teste.ts`). */
function sufixo(): string {
  return sufixoDeTeste();
}

function rede(trilha: TrilhaTransacional): RedeAdministrativa {
  return new RedeAdministrativa({
    repositorio: criarRedeAdministrativaRepository({
      db: banco.db,
      trilha,
      contagem: criarContagemNaTrilha(),
      imagens: registroDeImagemDeCatalogo,
    }),
    avisos: {
      avisar: ({ assunto }) => {
        avisos.push(assunto);
        return Promise.resolve();
      },
    },
    ids,
    clock: relogio,
    urlDeMidia: (chave) => `https://midia.exemplo.invalid/${chave}`,
    registrarOcorrencia: () => undefined,
  });
}

let r: RedeAdministrativa;

function emDias(dias: number, hora = 12): string {
  const d = new Date(relogio.now() + dias * DIA);
  d.setUTCHours(hora, 0, 0, 0);
  return d.toISOString();
}

function corpo(ajuste: Record<string, unknown> = {}) {
  return {
    title: `Caminhada ${sufixo()}`,
    summary: 'Encontro de tutores para caminhar.',
    place: { place_name: 'Parque da Cidade', neighborhood: 'Centro', city: 'Sao Paulo', state: 'SP' },
    starts_at: emDias(10, 12),
    ends_at: emDias(10, 14),
    ...ajuste,
  };
}

/**
 * Cria o encontro E O PUBLICA, que e o que `criarEncontro` sozinho fazia ate
 * 15/11/2026 (ADR-0027 item 25, decisao do cliente).
 *
 * A composicao mora NO AUXILIAR, e nao espalhada pelos casos, porque quase todo
 * caso deste arquivo mede uma operacao SOBRE encontro publicado -- mover,
 * cancelar, mudar acesso, galeria, fila de pedidos -- e para eles "publicado" e
 * ponto de partida, nao o objeto da medicao. Quem mede o rascunho usa
 * `criarRascunho`, logo abaixo, e os dois nomes dizem em que estado o encontro
 * esta.
 *
 * Devolve o resultado da PUBLICACAO: e dele que saem a versao e o `ETag` que as
 * operacoes seguintes precisam.
 */
async function criar(ajuste: Record<string, unknown> = {}) {
  const rascunho = await criarRascunho(ajuste);
  return r.publicarEncontro(autor, rascunho.recurso.slug, rascunho.etag);
}

/** Cria e PARA no rascunho, para quem mede o rascunho. */
async function criarRascunho(ajuste: Record<string, unknown> = {}) {
  const criado = await r.criarEncontro(autor, corpo(ajuste));
  slugs.push(criado.recurso.slug);
  return criado;
}

async function idDoEncontro(slug: string): Promise<string> {
  const l = await banco.db.selectFrom('network_events').select('id').where('slug', '=', slug).executeTakeFirstOrThrow();
  return l.id;
}

async function trilhaDe(resourceId: string): Promise<
  { action: string; before: unknown; after: unknown; metadata: unknown; actor_kind: string; actor_admin_id: string | null; actor_user_id: string | null }[]
> {
  const linhas = await banco.db
    .selectFrom('audit.events')
    .select(['action', 'before', 'after', 'metadata', 'actor_kind', 'actor_admin_id', 'actor_user_id'])
    .where('resource_id', '=', resourceId)
    .orderBy('occurred_at', 'asc')
    .execute();
  return linhas;
}

/** Uma conta do painel. O hash e de teste e nunca confere com senha nenhuma. */
async function novaContaDoPainel(nome: string): Promise<AdminAccountId> {
  const id = ids.uuidv7() as AdminAccountId;
  await banco.db.insertInto('admin_accounts').values({
    id,
    email: `rede-painel-${sufixo()}@exemplo.invalid`,
    display_name: nome,
    password_phc: '$pbkdf2-sha512$i=1$c2Fs$aGFzaA',
    password_updated_at: new Date(),
  }).execute();
  contasDoPainel.push(id);
  return id;
}

async function novaConta(ajuste: { displayName?: string | null; verificada?: boolean } = {}): Promise<string> {
  const id = randomUUID();
  await sql`
    insert into users (id, email, display_name, email_verified_at, created_at, updated_at, public_ref)
    values (${id}::uuid, ${`rede-adm-${sufixo()}@exemplo.invalid`}, ${ajuste.displayName ?? null},
            ${ajuste.verificada === false ? null : new Date()}, '2025-03-14T10:00:00Z', now(),
            translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_'))
  `.execute(banco.db);
  contas.push(id);
  return id;
}

async function pedir(eventoId: string, userId: string, status: 'pending' | 'approved' | 'declined' = 'pending'): Promise<string> {
  const ref = randomUUID().replace(/-/g, '').slice(0, 24);
  await sql`
    insert into network_event_join_requests (id, ref, event_id, user_id, status, decided_at)
    values (${randomUUID()}::uuid, ${ref}, ${eventoId}::uuid, ${userId}::uuid, ${status},
            ${status === 'pending' ? null : new Date()})
  `.execute(banco.db);
  return ref;
}

async function envio(purpose: 'network_event' | 'store_item', dono: string): Promise<string> {
  const id = ids.uuidv7();
  await registroDeImagemDeCatalogo.registrarIntencao(banco.db, {
    id,
    adminAccountId: dono,
    purpose,
    objectKey: chaveDoOriginalDeCatalogo(ids.random128()),
    declaredType: 'image/jpeg',
    maxBytes: 5 * 1024 * 1024,
    expiresAt: new Date(relogio.now() + 600_000),
  });
  return id;
}

function codigo(erro: unknown): string | undefined {
  if (!(erro instanceof AppError)) return undefined;
  return erro.errors?.[0]?.code ?? erro.problemType;
}

before(async () => {
  config = loadAppConfig();
  banco = createDb(config.databaseUrl);
  const adminAccountId = await novaContaDoPainel('Operacao');
  autor = { adminAccountId, sessao: 'a1b2c3d4e5f60718', ip: '203.0.113.7', correlationId: randomUUID() };
  tutor = await novaConta({ displayName: null });
  r = rede(criarTrilhaTransacional({ ids, clock: relogio, ipHmacKey: config.ipHmacKey }));
});

after(async () => {
  if (banco === undefined) return;
  for (const slug of slugs) await banco.db.deleteFrom('network_events').where('slug', '=', slug).execute();
  await sql`delete from jobs where kind = 'network.join_request_approved'`.execute(banco.db);
  for (const id of contas) await banco.db.deleteFrom('users').where('id', '=', id).execute();
  await sql`delete from catalog_images where upload_intent_id in
              (select id from catalog_upload_intents where admin_account_id = any(${contasDoPainel}::uuid[]))`.execute(banco.db);
  await sql`delete from catalog_upload_intents where admin_account_id = any(${contasDoPainel}::uuid[])`.execute(banco.db);
  await sql`update network_event_join_requests set decided_by_admin_id = null
             where decided_by_admin_id = any(${contasDoPainel}::uuid[])`.execute(banco.db);
  for (const id of contasDoPainel) await banco.db.deleteFrom('admin_accounts').where('id', '=', id).execute();
  await banco.close();
});

void describe('a escrita administrativa da Rede, contra Postgres', () => {
  void it('criar NASCE RASCUNHO com published_at nulo, grava UMA linha de trilha pelo id interno, com a sessao, e sem a coordenada', async () => {
    // Era "criar publica". A decisao do cliente de 15/11/2026 (ADR-0027 item 25)
    // virou a assercao do avesso, e por isso este caso usa `criarRascunho`: ele
    // mede a CRIACAO, e nao o encontro publicado como ponto de partida.
    const criado = await criarRascunho({ place: { ...corpo().place, point: { lat: -23.561, lon: -46.655 } } });
    assert.equal(criado.recurso.publication_status, 'draft');
    assert.equal(criado.recurso.published_at, null);
    assert.deepEqual(criado.recurso.place.point, { lat: -23.561, lon: -46.655 });
    const id = await idDoEncontro(criado.recurso.slug);
    const trilha = await trilhaDe(id);
    assert.deepEqual(trilha.map((t) => t.action), ['admin.network_event.created']);
    assert.deepEqual(trilha[0]?.metadata, { surface: 'admin', session: autor.sessao });
    // ADR-0027 20.7 fatia 7: a trilha do painel e `actor_kind = 'admin'`, com o
    // id em `actor_admin_id`, e nunca em `actor_user_id`.
    assert.equal(trilha[0]?.actor_kind, 'admin');
    assert.equal(trilha[0]?.actor_admin_id, autor.adminAccountId);
    assert.equal(trilha[0]?.actor_user_id, null);
    assert.ok(!JSON.stringify(trilha).includes('-23.561'), 'a coordenada foi para a trilha');
    const peloSlug = await banco.db.selectFrom('audit.events').select('id').where('resource_id', '=', criado.recurso.slug).execute();
    assert.equal(peloSlug.length, 0);
  });

  /**
   * O ciclo inteiro contra o banco de verdade (ADR-0027 item 25). Aqui importa o
   * que o `CHECK network_events_visivel_foi_publicado` faz nos dois sentidos: ele
   * ACEITA `draft` com `published_at` nulo, e EXIGE o instante em `published`.
   * Se a publicacao esquecesse de gravar `published_at`, o banco recusaria -- e e
   * este caso que prova que ela nao esquece.
   */
  void it('publicar o rascunho grava published_at no banco, muda o estado e grava a trilha propria', async () => {
    const rascunho = await criarRascunho();
    const id = await idDoEncontro(rascunho.recurso.slug);

    const antes = await banco.db
      .selectFrom('network_events')
      .select(['publication_status', 'published_at'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    assert.equal(antes.publication_status, 'draft');
    assert.equal(antes.published_at, null, 'o rascunho nasceu com instante de publicacao');

    const publicado = await r.publicarEncontro(autor, rascunho.recurso.slug, rascunho.etag);
    assert.equal(publicado.recurso.publication_status, 'published');
    assert.notEqual(publicado.recurso.published_at, null);

    const depois = await banco.db
      .selectFrom('network_events')
      .select(['publication_status', 'published_at'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    assert.equal(depois.publication_status, 'published');
    assert.ok(depois.published_at instanceof Date, 'o banco ficou sem o instante da publicacao');

    assert.deepEqual(
      (await trilhaDe(id)).map((t) => t.action),
      ['admin.network_event.created', 'admin.network_event.published'],
    );

    // Publicar de novo recusa: nao e idempotente (diverge de publishAdminStoreItem).
    const erro = await r
      .publicarEncontro(autor, rascunho.recurso.slug, publicado.etag)
      .catch((e: unknown) => e);
    assert.deepEqual(
      ((erro as { errors?: { code: string }[] }).errors ?? []).map((c) => c.code),
      ['event_not_draft'],
    );
  });

  /**
   * O aviso condicional ao estado, contra o Postgres (decisao do cliente de
   * 15/11/2026): *"Sim, editar antes de publicar"*, e mover um rascunho nao
   * avisa ninguem *"porque nao ha quem avisar"*.
   *
   * Os dois estados andam LADO A LADO, pela mesma rota e com o mesmo corpo, e a
   * contagem de avisos e medida POR DIFERENCA -- `avisos` e um array de modulo
   * que nenhum caso zera, entao contagem absoluta aqui mediria a ordem dos casos.
   *
   * Reprova nos dois sentidos: rascunho que passe a avisar quebra a primeira
   * assercao, publicado que pare de avisar quebra a segunda.
   */
  void it('mover rascunho NAO avisa e mover publicado AVISA, com a trilha nos dois (contra Postgres)', async () => {
    const mudanca = { starts_at: emDias(12, 12), ends_at: emDias(12, 14), reason: 'Corrigindo a data.' };

    const rascunho = await criarRascunho();
    const antesDoRascunho = avisos.length;
    const movidoR = await r.moverEncontro(autor, rascunho.recurso.slug, rascunho.etag, mudanca);
    assert.equal(movidoR.recurso.publication_status, 'draft', 'mover publicou o rascunho');
    assert.equal(movidoR.recurso.published_at, null);
    assert.equal(
      avisos.length,
      antesDoRascunho,
      'mover um rascunho avisou os administradores: ninguem ve esse encontro ainda',
    );
    assert.deepEqual(
      (await trilhaDe(await idDoEncontro(rascunho.recurso.slug))).map((t) => t.action),
      ['admin.network_event.created', 'admin.network_event.relocated'],
    );

    // CONTROLE POSITIVO: o publicado, mesma rota, mesmo corpo.
    const publicado = await criar();
    const antesDoPublicado = avisos.length;
    await r.moverEncontro(autor, publicado.recurso.slug, publicado.etag, mudanca);
    assert.equal(
      avisos.length,
      antesDoPublicado + 1,
      'mover um encontro PUBLICADO parou de avisar os administradores: a trava de T11 caiu',
    );
    assert.match(avisos.at(-1) ?? '', /Evento movido/);
    assert.deepEqual(
      (await trilhaDe(await idDoEncontro(publicado.recurso.slug))).map((t) => t.action),
      ['admin.network_event.created', 'admin.network_event.published', 'admin.network_event.relocated'],
    );
  });

  /**
   * O par do caso acima para a condicao de acesso (decisao do cliente de
   * 15/11/2026, a terceira do dia): *"Sim, abrir junto"*. Mesma forma, mesma
   * medicao por diferenca, e reprova nos dois sentidos.
   */
  void it('mudar acesso do rascunho NAO avisa e do publicado AVISA, com a trilha nos dois (contra Postgres)', async () => {
    const fechar = { visibility: 'private' as const, reason: 'Fechando antes de publicar.' };

    const rascunho = await criarRascunho();
    const antesDoRascunho = avisos.length;
    const mudadoR = await r.mudarAcesso(autor, rascunho.recurso.slug, rascunho.etag, fechar);
    slugs.push(mudadoR.recurso.slug);
    assert.equal(mudadoR.recurso.visibility, 'private');
    assert.equal(mudadoR.recurso.publication_status, 'draft', 'mudar o acesso publicou o rascunho');
    assert.equal(avisos.length, antesDoRascunho, 'mudar o acesso de um rascunho avisou os administradores');
    assert.deepEqual(
      (await trilhaDe(await idDoEncontro(mudadoR.recurso.slug))).map((t) => t.action),
      ['admin.network_event.created', 'admin.network_event.access_changed'],
    );

    // CONTROLE POSITIVO: o publicado, mesma rota, mesmo corpo.
    const publicado = await criar();
    const antesDoPublicado = avisos.length;
    const mudadoP = await r.mudarAcesso(autor, publicado.recurso.slug, publicado.etag, fechar);
    slugs.push(mudadoP.recurso.slug);
    assert.equal(
      avisos.length,
      antesDoPublicado + 1,
      'mudar o acesso de um encontro PUBLICADO parou de avisar: a trava caiu junto com a do rascunho',
    );
    assert.match(avisos.at(-1) ?? '', /Condição de acesso alterada/);
  });

  void it('ISCA DE ESCOPO (contra Postgres): cancelar o rascunho continua recusando; remover funciona nele', async () => {
    // A unica rota administrativa do encontro que ainda exige `published`.
    // Cancelar existe para avisar quem JA VIU o encontro no app; rascunho nunca
    // esteve la, e quem desiste dele remove.
    const rascunho = await criarRascunho();
    const erro = await r
      .cancelarEncontro(autor, rascunho.recurso.slug, rascunho.etag, { note: 'Tentando cancelar um rascunho.' })
      .catch((e: unknown) => e);
    assert.equal(codigo(erro), 'event_not_published');
    await r.removerEncontro(autor, rascunho.recurso.slug, rascunho.etag);
    assert.deepEqual(
      (await trilhaDe(await idDoEncontro(rascunho.recurso.slug))).map((t) => t.action),
      ['admin.network_event.created', 'admin.network_event.removed'],
    );
  });

  void it('rascunho vencido volta a ser publicavel depois de mover a data (contra Postgres)', async () => {
    // Nasce no FUTURO, porque a criacao recusa encontro passado, e o relogio
    // deste arquivo e o de verdade. O que envelhece o rascunho e o UPDATE
    // abaixo: ele simula o tempo que passou, que e a situacao que a decisao de
    // 15/11/2026 veio consertar.
    const rascunho = await criarRascunho();
    const id = await idDoEncontro(rascunho.recurso.slug);
    await sql`update network_events
                 set starts_at = now() - interval '3 days',
                     ends_at   = now() - interval '3 days' + interval '2 hours'
               where id = ${id}::uuid`.execute(banco.db);

    const vencido = await r
      .publicarEncontro(autor, rascunho.recurso.slug, rascunho.etag)
      .catch((e: unknown) => e);
    // `codigo()` devolve o codigo do CAMPO, e nao o tipo do problema: a
    // assercao certa aqui e `event_in_past`, que diz por que a publicacao
    // recusou, e nao so que ela recusou.
    assert.equal(codigo(vencido), 'event_in_past');

    const movido = await r.moverEncontro(autor, rascunho.recurso.slug, rascunho.etag, {
      starts_at: emDias(14, 12),
      ends_at: emDias(14, 14),
      reason: 'Remarcando o rascunho vencido.',
    });
    const publicado = await r.publicarEncontro(autor, rascunho.recurso.slug, movido.etag);
    assert.equal(publicado.recurso.publication_status, 'published');
    assert.notEqual(publicado.recurso.published_at, null);
  });

  void it('ISCA: o banco recusa `published` sem instante, que e o que a publicacao grava', async () => {
    // Sem este caso, o anterior ficaria verde mesmo se `published_at` fosse
    // decorativo. Aqui o banco e quem fala.
    const rascunho = await criarRascunho();
    const id = await idDoEncontro(rascunho.recurso.slug);
    const recusado = await sql`update network_events set publication_status = 'published' where id = ${id}::uuid`
      .execute(banco.db)
      .catch((e: unknown) => e);
    assert.equal(
      (recusado as { constraint?: string }).constraint,
      'network_events_visivel_foi_publicado',
      'o banco aceitou `published` sem `published_at`',
    );
  });

  void it('fatia 7: autor do painel so em encontro admin, autor do app so em encontro community (CHECK)', async () => {
    const criado = await criar();
    const id = await idDoEncontro(criado.recurso.slug);
    // O autor do painel cabe no encontro do painel.
    await sql`update network_events set created_by_admin_id = ${autor.adminAccountId}::uuid where id = ${id}::uuid`.execute(banco.db);
    // ISCA: encontro `community` com autor do painel viola o CHECK.
    const doPainelNaComunidade = await sql`update network_events set origin = 'community' where id = ${id}::uuid`
      .execute(banco.db)
      .catch((e: unknown) => e);
    assert.equal((doPainelNaComunidade as { constraint?: string }).constraint, 'network_events_autor_do_painel');
    // ISCA: encontro `admin` com autor do app viola o outro CHECK.
    const doAppNoPainel = await sql`update network_events set created_by_user_id = ${tutor}::uuid where id = ${id}::uuid`
      .execute(banco.db)
      .catch((e: unknown) => e);
    assert.equal((doAppNoPainel as { constraint?: string }).constraint, 'network_events_autor_da_comunidade');
    await sql`update network_events set created_by_admin_id = null where id = ${id}::uuid`.execute(banco.db);
  });

  void it('descricao (01/10): 200 caracteres chegam ao banco pela escrita; ISCA: 201 viola o CHECK alargado', async () => {
    const duzentos = 'd'.repeat(200);
    const criado = await criar({ summary: duzentos });
    const id = await idDoEncontro(criado.recurso.slug);
    const linha = await banco.db.selectFrom('network_events').select('summary').where('id', '=', id).executeTakeFirstOrThrow();
    assert.equal(linha.summary, duzentos);
    const demais = await sql`update network_events set summary = ${'d'.repeat(201)} where id = ${id}::uuid`
      .execute(banco.db)
      .catch((e: unknown) => e);
    assert.equal((demais as { constraint?: string }).constraint, 'network_events_resumo_tem_tamanho');
    // O caso de uso recusa antes do banco, com 400 e nao 23514.
    const pelaEscrita = await criar({ summary: 'd'.repeat(201) }).catch((e: unknown) => e);
    assert.equal(codigo(pelaEscrita), 'length');
  });

  void it('ISCA: com a trilha falhando, o encontro NAO e gravado', async () => {
    const quebrada: TrilhaTransacional = { recordIn: () => Promise.reject(new Error('trilha fora do ar')) };
    const titulo = `Sem trilha ${sufixo()}`;
    await assert.rejects(() => rede(quebrada).criarEncontro(autor, corpo({ title: titulo })), /trilha fora do ar/);
    const linha = await banco.db.selectFrom('network_events').select('id').where('title', '=', titulo).executeTakeFirst();
    assert.equal(linha, undefined, 'o encontro ficou gravado sem linha de trilha');
  });

  void it('duas edicoes com o mesmo If-Match em paralelo: exatamente uma passa', async () => {
    const criado = await criar();
    const resultados = await Promise.allSettled([
      r.alterarEncontro(autor, criado.recurso.slug, criado.etag, { title: 'Titulo A' }),
      r.alterarEncontro(autor, criado.recurso.slug, criado.etag, { title: 'Titulo B' }),
    ]);
    assert.equal(resultados.filter((x) => x.status === 'fulfilled').length, 1);
  });

  void it('mover troca o ponto no banco e grava point_changed, nunca a coordenada', async () => {
    const criado = await criar({ place: { ...corpo().place, point: { lat: -23.5, lon: -46.6 } } });
    const movido = await r.moverEncontro(autor, criado.recurso.slug, criado.etag, {
      place: { ...corpo().place, place_name: 'Praca Nova', point: { lat: -23.4, lon: -46.5 } },
      reason: 'Reforma no parque.',
    });
    assert.deepEqual(movido.recurso.place.point, { lat: -23.4, lon: -46.5 });
    const trilha = await trilhaDe(await idDoEncontro(criado.recurso.slug));
    const evento = trilha.find((t) => t.action === 'admin.network_event.relocated');
    assert.equal((evento?.after as Record<string, unknown>)['point_changed'], true);
    assert.ok(!JSON.stringify(trilha).includes('-23.4'), 'a coordenada foi para a trilha');
  });

  void it('o pino ponta a ponta (01/10): criar, editar sem lugar, mover so o horario e mover o ponto; o app le em location', async () => {
    const publica = criarNetworkRepository(banco.db, ids, (c) => c);
    const noBanco = async (slug: string) => {
      const l = await sql<{ lat: number | null; lon: number | null; geo_source: string | null }>`
        select ST_Y(geo::geometry) as lat, ST_X(geo::geometry) as lon, geo_source
          from network_events where slug = ${slug}`.execute(banco.db);
      return l.rows[0];
    };
    const perto = (v: { lat: number | null; lon: number | null } | null | undefined, lat: number, lon: number, oque: string) => {
      assert.ok(v !== null && v !== undefined, `${oque}: sem ponto`);
      assert.ok(Math.abs((v.lat ?? NaN) - lat) < 1e-9 && Math.abs((v.lon ?? NaN) - lon) < 1e-9, `${oque}: ${JSON.stringify(v)}`);
    };
    const noApp = async (slug: string) => (await publica.buscarLocalDoEncontro(slug, tutor))?.ponto ?? null;

    // 1. criar com ponto
    const criado = await criar({ place: { ...corpo().place, point: { lat: -23.5586, lon: -46.6814 } } });
    const slug = criado.recurso.slug;
    const origem = async () => (await noBanco(slug))?.geo_source;
    perto(await noBanco(slug), -23.5586, -46.6814, 'noBanco');
    perto(await noApp(slug), -23.5586, -46.6814, 'noApp');

    // 2. ISCA: editar tudo o que o PATCH aceita, sem lugar, nao zera o ponto
    const editado = await r.alterarEncontro(autor, slug, criado.etag, {
      title: 'Titulo novo do encontro',
      summary: 'Descricao nova.',
      notes: 'Levem agua.',
      dog_age: 'from_1_year',
      vaccination_required: false,
      fenced_off_leash_area: true,
      amenities: ['shade'],
      bring_items: ['water'],
      accepted_sizes: ['P', 'M'],
    });
    perto(editado.recurso.place.point, -23.5586, -46.6814, 'resposta do PATCH');
    perto(await noBanco(slug), -23.5586, -46.6814, 'noBanco');

    // 3. ISCA: mover so o horario, sem `place`, nao zera o ponto
    const soHorario = await r.moverEncontro(autor, slug, editado.etag, {
      starts_at: emDias(11, 12),
      ends_at: emDias(11, 14),
      reason: 'Chuva.',
    });
    perto(await noBanco(slug), -23.5586, -46.6814, 'noBanco');

    // 4. mover o ponto
    await r.moverEncontro(autor, slug, soHorario.etag, {
      place: { ...corpo().place, point: { lat: -23.5513, lon: -46.7139 } },
      reason: 'Arrastei o pino.',
    });
    perto(await noBanco(slug), -23.5513, -46.7139, 'noBanco');
    assert.equal(await origem(), 'map_pin');
    perto(await noApp(slug), -23.5513, -46.7139, 'noApp');
  });

  void it('endereco (01/10) ponta a ponta: a criacao grava, location o devolve com conta, a leitura aberta nao', async () => {
    const publica = criarNetworkRepository(banco.db, ids, (c) => c);
    const ENDERECO = 'Rua Fradique Coutinho, 1234 - Pinheiros, 05416-001';
    const criado = await criar({ street_address: ENDERECO });
    const slug = criado.recurso.slug;
    const linha = await banco.db.selectFrom('network_events').select(['street_address', 'geo_source']).where('slug', '=', slug).executeTakeFirstOrThrow();
    assert.deepEqual(linha, { street_address: ENDERECO, geo_source: null });
    assert.deepEqual(await publica.buscarLocalDoEncontro(slug, tutor), { ponto: null, endereco: ENDERECO });
    // ISCA: o detalhe e a agenda, serializados como as rotas os projetam, nao levam o endereco.
    const { projetarEncontro } = await import('../../src/modules/network/domain/encontro-da-rede.js');
    const detalhe = await publica.buscarEncontro(slug);
    assert.ok(detalhe !== undefined);
    const bruto = JSON.stringify(projetarEncontro(detalhe, relogio.now()));
    assert.ok(!bruto.includes('Fradique'), 'o endereco saiu no detalhe publico');
    assert.ok(!bruto.includes('street_address'), 'a chave street_address saiu no detalhe publico');
    // CHECK do banco: 4 code points apos btrim e recusado.
    const curto = await sql`update network_events set street_address = ${'  R 1 '} where slug = ${slug}`
      .execute(banco.db)
      .catch((e: unknown) => e);
    assert.equal((curto as { constraint?: string }).constraint, 'network_events_endereco_tem_tamanho');
  });

  void it('links e unidade (01/10) contra o banco: gravam, saem na leitura publica, e o CHECK segura o resto', async () => {
    const publica = criarNetworkRepository(banco.db, ids, (c) => c);
    // `instagram_url` NA ENTRADA, E NAO `instagram_handle`.
    //
    // A entrada foi renomeada em 17/10/2026, pelo padrao do cliente ("todo
    // campo de site/url, o usuario deve preencher completo o endereco
    // completo, inclusive com o https"): `api/openapi.yaml`,
    // `NetworkEventInstagramUrlInput` (linha 11783) e o corpo de criacao
    // (linha 13153). `@usuario` e `usuario` **nao sao mais aceitos**, e nada e
    // completado em silencio.
    //
    // Este caso continuou mandando `instagram_handle`, que o caso de uso
    // simplesmente IGNORA -- `rede-administrativa.ts` le `corpo.instagram_url`
    // (linha 449) --, entao o encontro nascia com `instagram_handle` nulo e a
    // assercao comparava nulo com `encontro.dos_caes`. Nao era defeito de
    // produto: era um teste velho de um dia.
    //
    // A LEITURA nao mudou, e e por isso que a assercao abaixo continua igual:
    // o servidor guarda o HANDLE e devolve `instagram_handle` e
    // `instagram_url` (`api/openapi.yaml` linha 11807, e o `required` da
    // linha 11946). Guardar o handle e o que mantem a forma canonica --
    // `instagram.com/x`, `www.instagram.com/x` e `m.instagram.com/x/` sao o
    // mesmo perfil. A prova viva da mesma troca, na borda, esta em
    // `src/modules/network/adapters/http/admin-network-routes.test.ts` linhas
    // 554-568, que passa.
    const criado = await criar({
      ticket_url: 'https://ingressos.exemplo.br/evento/1',
      instagram_url: 'https://www.instagram.com/Encontro.Dos_Caes/',
      admission: { kind: 'paid', price: { amount: 3000, currency: 'BRL', unit: 'per_two_people' } },
    });
    const slug = criado.recurso.slug;
    const linha = await banco.db
      .selectFrom('network_events')
      .select(['ticket_url', 'instagram_handle', 'admission_unit'])
      .where('slug', '=', slug)
      .executeTakeFirstOrThrow();
    assert.deepEqual(linha, {
      ticket_url: 'https://ingressos.exemplo.br/evento/1',
      instagram_handle: 'encontro.dos_caes',
      admission_unit: 'per_two_people',
    });
    const detalhe = await publica.buscarEncontro(slug);
    assert.equal(detalhe?.linkDeIngresso, 'https://ingressos.exemplo.br/evento/1');
    assert.equal(detalhe?.instagram, 'encontro.dos_caes');

    // ISCA: o CHECK do banco recusa http, @ e maiuscula, mesmo por fora do caso de uso.
    for (const [coluna, valor, restricao] of [
      ['ticket_url', 'http://ingressos.exemplo.br/evento/1', 'network_events_link_de_ingresso_https'],
      ['ticket_url', 'javascript:alert(1)', 'network_events_link_de_ingresso_https'],
      ['ticket_url', 'HTTPS://ingressos.exemplo.br/evento/1', 'network_events_link_de_ingresso_https'],
      ['ticket_url', 'https:/ingressos.exemplo.br/evento/1', 'network_events_link_de_ingresso_https'],
      ['instagram_handle', '@bichu', 'network_events_instagram_forma'],
      ['instagram_handle', 'Bichu', 'network_events_instagram_forma'],
      ['admission_unit', 'per_cat', 'network_events_unidade_do_valor_conhecida'],
    ] as const) {
      const erro = await sql`update network_events set ${sql.ref(coluna)} = ${valor} where slug = ${slug}`
        .execute(banco.db)
        .catch((e: unknown) => e);
      assert.equal((erro as { constraint?: string }).constraint, restricao, `${coluna}=${valor}`);
    }
    // `per_dog` legado continua valido no banco.
    await sql`update network_events set admission_unit = 'per_dog' where slug = ${slug}`.execute(banco.db);
  });

  void it('ISCA (hml 05/10): If-Match com o sufixo da borda ("-gzip", "-zstd") passa; versao velha com sufixo continua 412', async () => {
    const criado = await criar();
    const slug = criado.recurso.slug;
    // `"2"`, e nao `"1"`: desde 15/11/2026 chegar a `published` sao DUAS
    // escritas (criar o rascunho e publicar), e `criar()` faz as duas. Os
    // numeros abaixo andaram um, todos pelo mesmo motivo -- o que o caso mede e
    // o sufixo da borda no `If-Match`, e nao a versao de partida.
    assert.equal(criado.etag, '"2"');
    const comGzip = await r.alterarEncontro(autor, slug, '"2-gzip"', { title: 'Titulo pela borda gzip' });
    assert.equal(comGzip.etag, '"3"');
    const comZstd = await r.alterarEncontro(autor, slug, 'W/"3-zstd"', { title: 'Titulo pela borda zstd' });
    assert.equal(comZstd.etag, '"4"');
    // A mudanca de lugar, que foi a do log de hml, pelo mesmo caminho.
    const movido = await r.moverEncontro(autor, slug, '"4-gzip"', { starts_at: emDias(11, 12), ends_at: emDias(11, 14), reason: 'Chuva.' });
    assert.equal(movido.etag, '"5"');

    const velha = await r.alterarEncontro(autor, slug, '"4-gzip"', { title: 'Nao deve gravar' }).catch((e: unknown) => e);
    assert.equal(codigo(velha), 'precondition-failed');
    const linha = await banco.db.selectFrom('network_events').select(['title', 'version']).where('slug', '=', slug).executeTakeFirstOrThrow();
    assert.deepEqual(linha, { title: 'Titulo pela borda zstd', version: 5 });
  });

  void it('publico que vira privado ganha slug novo e o antigo some da leitura publica', async () => {
    const criado = await criar();
    const antigo = criado.recurso.slug;
    const mudado = await r.mudarAcesso(autor, antigo, criado.etag, { visibility: 'private', reason: 'Fechado.' });
    slugs.push(mudado.recurso.slug);
    assert.notEqual(mudado.recurso.slug, antigo);
    const publica = criarNetworkRepository(banco.db, ids, (c) => c);
    assert.equal(await publica.buscarEncontro(antigo), undefined);
  });
});

void describe('a galeria do encontro e a conta do administrador', () => {
  void it('galeria em network_event_images; a leitura publica so mostra imagem pronta, e a capa e a posicao 0', async () => {
    const upload = await envio('network_event', autor.adminAccountId);
    // O ESTADO `processing` E LIDO NO RASCUNHO, e nao na publicacao. A criacao
    // comita a imagem e o trabalho `media.process_catalog_image` juntos; na
    // esteira o `worker` da pilha esta de pe sobre o MESMO banco, pega o
    // trabalho entre a criacao e a publicacao, nao acha o original (este caso
    // nunca envia bytes) e marca a imagem `rejected` (`imagem_ilegivel`). Lido
    // na publicacao, o estado dependia de quem chegava primeiro (esteira de
    // 19/12: `rejected` no lugar de `processing`). Lido no rascunho, ele sai de
    // dentro da propria transacao da criacao, antes de o trabalho existir para
    // alguem.
    const rascunho = await criarRascunho({ images: [{ upload_id: upload, alt_text: 'Caes correndo no gramado' }] });
    assert.equal(rascunho.recurso.images[0]?.status, 'processing');
    const criado = await r.publicarEncontro(autor, rascunho.recurso.slug, rascunho.etag);
    const id = await idDoEncontro(criado.recurso.slug);
    const galeria = await banco.db.selectFrom('network_event_images').selectAll().where('event_id', '=', id).execute();
    assert.equal(galeria.length, 1);

    // `processing` ou, se o worker ja passou, `rejected`: nenhum dos dois sai.
    const publica = criarNetworkRepository(banco.db, ids, (c) => `https://midia.exemplo.invalid/${c}`);
    assert.deepEqual((await publica.buscarEncontro(criado.recurso.slug))?.imagens, [], 'imagem que nao esta pronta saiu');

    // `rejection_reason = null` junto: se o worker recusou antes, `ready` com
    // motivo de recusa seria uma linha que o produto nunca grava. Depois deste
    // `UPDATE` o worker nao a toca mais: ele so escreve sobre `processing`.
    const imagemId = galeria[0]?.image_id ?? '';
    await sql`update catalog_images set status = 'ready', public_key = 'card/capa-1.webp', rejection_reason = null where id = ${imagemId}::uuid`.execute(banco.db);
    const pronta = await publica.buscarEncontro(criado.recurso.slug);
    // AS TRES DERIVADAS, E AS DUAS NOVAS SAO NULAS AQUI DE PROPOSITO.
    //
    // `ImagemDoEncontro` tem `urlDaMiniatura` e `urlDoBanner` desde as tres
    // derivadas (`encontro-da-rede.ts` linhas 124-132), e o contrato as publica
    // como `thumb_url` e `cover_banner_url` (`api/openapi.yaml` linhas 11922 e
    // 11977). Elas sao ANULAVEIS, e o `UPDATE` acima e exatamente o caso
    // documentado: preenche so `public_key`, que e "a imagem gravada antes
    // destas derivadas existirem". `urlDeMidia` sobre nulo montaria o endereco
    // de um objeto que ninguem gravou.
    //
    // O `deepEqual` continua EXATO -- nao foi afrouxado para `deepInclude`. O
    // que faltava eram as duas chaves: este caso e de 17/10 e a suite nao
    // rodou.
    assert.deepEqual(pronta?.imagens, [
      {
        url: 'https://midia.exemplo.invalid/card/capa-1.webp',
        urlDaMiniatura: null,
        urlDoBanner: null,
        textoAlternativo: 'Caes correndo no gramado',
      },
    ]);

    // E A METADE POSITIVA: com as chaves das derivadas gravadas, as tres URLs
    // saem compostas. Sem ela, o nulo acima passaria tambem num servidor que
    // nunca soubesse montar miniatura nem banner.
    await sql`update catalog_images set thumb_key = 'card/capa-1-thumb.webp', banner_key = 'card/capa-1-banner.webp' where id = ${imagemId}::uuid`.execute(banco.db);
    assert.deepEqual((await publica.buscarEncontro(criado.recurso.slug))?.imagens, [
      {
        url: 'https://midia.exemplo.invalid/card/capa-1.webp',
        urlDaMiniatura: 'https://midia.exemplo.invalid/card/capa-1-thumb.webp',
        urlDoBanner: 'https://midia.exemplo.invalid/card/capa-1-banner.webp',
        textoAlternativo: 'Caes correndo no gramado',
      },
    ]);
  });

  // =========================================================================
  // DUAS IMAGENS SAEM NA ORDEM DA POSICAO (27/10/2026)
  // =========================================================================
  // O cliente, 26/10: *"as fotos dos eventos, quando tem mais do que uma nao
  // esta trocando, nao tem a seta que eu pedi para avancar e retroceder"*.
  //
  // **O defeito era do app** -- a capa abria o visualizador com UMA url e as
  // miniaturas nao tinham alvo de toque --, e a correcao e la. **Mas o caso de
  // cima media a galeria com UMA imagem**, e com uma imagem a ordem nao existe:
  // qualquer `ORDER BY` passa, inclusive nenhum. A tela agora depende de a
  // leitura publica devolver as imagens na ordem da POSICAO, porque e o indice
  // dela que `abrirVarias(inicial: i)` recebe -- fora de ordem, tocar na
  // terceira miniatura abriria outra foto.
  //
  // **A ISCA ESTA DENTRO DO CASO, e e a ordem de INSERCAO ao contrario**: a
  // posicao 1 e gravada primeiro e a posicao 0 depois. Uma leitura sem
  // `ORDER BY position` devolveria a ordem fisica da tabela e reprovaria aqui;
  // com `ORDER BY` ela devolve a capa primeiro, que e o que o contrato promete
  // (*"a primeira da lista e a capa"*).
  void it('a leitura publica devolve DUAS imagens na ordem da posicao, nao na de insercao', async () => {
    const primeiro = await envio('network_event', autor.adminAccountId);
    const segundo = await envio('network_event', autor.adminAccountId);
    const criado = await criar({
      images: [
        { upload_id: primeiro, alt_text: 'A capa, na posicao 0' },
        { upload_id: segundo, alt_text: 'A segunda, na posicao 1' },
      ],
    });
    const id = await idDoEncontro(criado.recurso.slug);

    const galeria = await banco.db
      .selectFrom('network_event_images')
      .select(['image_id', 'position'])
      .where('event_id', '=', id)
      .orderBy('position', 'asc')
      .execute();
    assert.equal(galeria.length, 2, 'as duas linhas de galeria nasceram');
    assert.deepEqual(
      galeria.map((l) => l.position),
      [0, 1],
      'as posicoes sao 0 e 1, e e sobre elas que a ordem da leitura se apoia',
    );

    // As duas ficam prontas, e a de posicao 1 PRIMEIRO -- a isca da ordem.
    const daPosicao1 = galeria[1]?.image_id ?? '';
    const daPosicao0 = galeria[0]?.image_id ?? '';
    await sql`update catalog_images set status = 'ready', public_key = 'card/segunda.webp', thumb_key = 'card/segunda-thumb.webp' where id = ${daPosicao1}::uuid`.execute(
      banco.db,
    );
    await sql`update catalog_images set status = 'ready', public_key = 'card/capa.webp', thumb_key = 'card/capa-thumb.webp' where id = ${daPosicao0}::uuid`.execute(
      banco.db,
    );

    const publica = criarNetworkRepository(banco.db, ids, (c) => `https://midia.exemplo.invalid/${c}`);
    const lida = await publica.buscarEncontro(criado.recurso.slug);
    assert.equal(lida?.imagens.length, 2, 'as DUAS saem na leitura publica');
    assert.deepEqual(
      lida?.imagens.map((i) => i.textoAlternativo),
      ['A capa, na posicao 0', 'A segunda, na posicao 1'],
      'REPROVA: a leitura publica nao ordenou por `position`. O indice da ' +
        'faixa `Fotos` do app e o desta lista, e fora de ordem tocar numa ' +
        'miniatura abre outra foto.',
    );
    // E a MINIATURA de cada uma e a dela, e nao a da vizinha: e `thumb_url`
    // que a faixa do detalhe pede, e trocadas elas desenhariam a foto errada
    // ANTES de alguem tocar.
    assert.deepEqual(
      lida?.imagens.map((i) => i.urlDaMiniatura),
      [
        'https://midia.exemplo.invalid/card/capa-thumb.webp',
        'https://midia.exemplo.invalid/card/segunda-thumb.webp',
      ],
    );
  });

  // =========================================================================
  // TEXTO ALTERNATIVO OPCIONAL (21/10/2026, decisao do cliente)
  // =========================================================================
  // O espelho exato do caso da `Loja`
  // (`catalogo-administrativo.test.ts`, "TEXTO ALTERNATIVO OPCIONAL"), agora que
  // a `Rede` recebeu o mesmo afrouxamento.
  //
  // AS TRES COISAS QUE ESTE CASO FIXA, e as duas ultimas sao iscas:
  //  1. ausente grava NULO na coluna (que perdeu o `NOT NULL` na
  //     `20261020000013`) e sai NULO na leitura DO PAINEL;
  //  2. presente e CURTO continua `400` -- opcional nao quer dizer que
  //     qualquer coisa serve, e o `CHECK` de tamanho ficou de pe;
  //  3. **a leitura DO APP nao devolve nulo**: ela cai no titulo do encontro.
  //     Sem esta terceira assercao o `alt_text: null` chegaria ao APK em campo,
  //     onde `ImagemDoEncontro.doJson` (`app/lib/api/modelos_rede.dart`) exige
  //     `alt is String` e DESCARTA a imagem inteira -- a capa sumiria da agenda
  //     em vez de so perder o nome acessivel.
  void it('TEXTO ALTERNATIVO OPCIONAL: ausente grava nulo e o painel le nulo; o app cai no titulo; uma letra e 400', async () => {
    const upload = await envio('network_event', autor.adminAccountId);
    const criado = await criar({ images: [{ upload_id: upload }] });
    const id = await idDoEncontro(criado.recurso.slug);

    const galeria = await banco.db.selectFrom('network_event_images').selectAll().where('event_id', '=', id).execute();
    assert.equal(galeria[0]?.alt_text, null, 'ausente grava NULO na coluna, que perdeu o NOT NULL');
    assert.equal(criado.recurso.images[0]?.alt_text, null, 'o PAINEL le o nulo cru, para o formulario reabrir com o campo vazio');

    // A leitura do app, com a imagem pronta: o titulo do encontro no lugar do
    // nulo. `criar()` usa o titulo do `corpo()` do arquivo.
    const imagemId = galeria[0]?.image_id ?? '';
    await sql`update catalog_images set status = 'ready', public_key = 'card/sem-alt.webp' where id = ${imagemId}::uuid`.execute(banco.db);
    const publica = criarNetworkRepository(banco.db, ids, (c) => `https://midia.exemplo.invalid/${c}`);
    const doApp = await publica.buscarEncontro(criado.recurso.slug);
    assert.equal(doApp?.imagens[0]?.textoAlternativo, null, 'o DOMINIO carrega o nulo');
    assert.equal(
      (projetarEncontro(doApp as never, relogio.now()) as unknown as { images: { alt_text: string | null }[] }).images[0]
        ?.alt_text,
      doApp?.title,
      'a PROJECAO do app cai no titulo: nulo aqui faria a imagem desaparecer no APK em campo',
    );

    // A ISCA DA MEIA-DESCRICAO: uma letra continua reprovando.
    const outro = await envio('network_event', autor.adminAccountId);
    const erro = await r.criarEncontro(autor, corpo({ images: [{ upload_id: outro, alt_text: 'a' }] }) as never).catch((e: unknown) => e);
    assert.equal(codigo(erro), 'length', 'presente e curto continua erro de campo');
  });

  void it('T9: envio de imagem de produto nao serve para encontro', async () => {
    const upload = await envio('store_item', autor.adminAccountId);
    const erro = await r.criarEncontro(autor, corpo({ images: [{ upload_id: upload, alt_text: 'Produto' }] }) as never).catch((e: unknown) => e);
    assert.equal(codigo(erro), 'upload_not_usable');
  });

  void it('apagar a intencao de envio NAO leva a imagem do encontro; a conta do painel que enviou nao se apaga', async () => {
    const outro = await novaContaDoPainel('Outro admin');
    const upload = await envio('network_event', outro);
    const criado = await criar({ images: [{ upload_id: upload, alt_text: 'Capa do encontro' }] });
    const apagarConta = await banco.db.deleteFrom('admin_accounts').where('id', '=', outro).execute().catch((e: unknown) => e);
    assert.equal((apagarConta as { code?: string }).code, '23503', 'a conta do painel sumiu por baixo do envio');
    await banco.db.deleteFrom('catalog_upload_intents').where('id', '=', upload).execute();
    const imagem = await sql<{ upload_intent_id: string | null }>`
      select c.upload_intent_id from network_event_images i join catalog_images c on c.id = i.image_id
       where i.event_id = ${await idDoEncontro(criado.recurso.slug)}::uuid`.execute(banco.db);
    assert.equal(imagem.rows.length, 1, 'a imagem saiu do encontro com a conta');
    assert.equal(imagem.rows[0]?.upload_intent_id, null);
  });
});

void describe('a fila de pedidos, contra Postgres (D53 a D56)', () => {
  void it('ISCA: a leitura grava admin.network_join_request.listed com a quantidade e sem nomes; D53 na projecao', async () => {
    const privado = await criar({ visibility: 'private' });
    const evento = await idDoEncontro(privado.recurso.slug);
    await pedir(evento, tutor);
    const pagina = await r.listarFila(autor, { eventoSlug: privado.recurso.slug, page: 1, limit: 50 });
    assert.equal(pagina.items.length, 1);
    assert.deepEqual(pagina.items[0]?.requester, { display_name: null, member_since: '2025-03', email_verified: true });
    const linha = await banco.db
      .selectFrom('audit.events')
      .select(['metadata'])
      .where('action', '=', 'admin.network_join_request.listed')
      .where('actor_admin_id', '=', autor.adminAccountId)
      .orderBy('occurred_at', 'desc')
      .executeTakeFirst();
    assert.ok(linha !== undefined, 'a leitura da fila nao foi gravada na trilha (D55)');
    const metadata = linha.metadata as Record<string, unknown>;
    assert.equal(metadata['rows_returned'], 1);
    assert.ok(!JSON.stringify(metadata).includes('rede-adm-'), 'a trilha da leitura levou dado de pessoa');
  });

  void it('D56: com 300 linhas na hora somadas da trilha, a leitura responde 429', async () => {
    const outro = await novaContaDoPainel('Admin do teto');
    const autorDoTeto: Autor = { ...autor, adminAccountId: outro };
    const trilha = criarTrilhaTransacional({ ids, clock: relogio, ipHmacKey: config.ipHmacKey });
    await banco.db.transaction().execute((trx) =>
      trilha.recordIn(trx, {
        actorKind: 'admin',
        actorAdminId: outro,
        action: 'admin.network_join_request.listed',
        resourceKind: 'network_join_request',
        metadata: { rows_returned: 300 },
      }),
    );
    const erro = await r.listarFila(autorDoTeto, { page: 1, limit: 50 }).catch((e: unknown) => e);
    assert.ok(erro instanceof AppError, String(erro));
    assert.equal(erro.status, 429);
  });

  void it('aprovar grava quem decidiu e enfileira o push; ISCA: aprovado -> recusado e recusado', async () => {
    const privado = await criar({ visibility: 'private' });
    const evento = await idDoEncontro(privado.recurso.slug);
    const ref = await pedir(evento, tutor);
    const aprovado = await r.aprovarPedido(autor, ref);
    assert.equal(aprovado.status, 'approved');
    const linha = await sql<{ decided_by_admin_id: string; status: string }>`
      select decided_by_admin_id, status from network_event_join_requests where ref = ${ref}`.execute(banco.db);
    assert.equal(linha.rows[0]?.decided_by_admin_id, autor.adminAccountId);
    const trabalhos = await sql<{ n: string }>`
      select count(*) as n from jobs where kind = 'network.join_request_approved'
         and payload ->> 'join_request_id' = (select id::text from network_event_join_requests where ref = ${ref})`.execute(banco.db);
    assert.equal(Number(trabalhos.rows[0]?.n), 1);

    const erro = await r.recusarPedido(autor, ref).catch((e: unknown) => e);
    assert.equal(codigo(erro), 'request_not_pending');
    assert.equal((await sql<{ status: string }>`select status from network_event_join_requests where ref = ${ref}`.execute(banco.db)).rows[0]?.status, 'approved');

    const publica = criarNetworkRepository(banco.db, ids, (c) => c);
    assert.ok((await publica.buscarDetalhesPrivados(privado.recurso.slug, tutor)) !== undefined, 'o aprovado nao ve o encontro');
  });

  void it('recusar nao enfileira nada, e o recusado pode ser revertido para aprovado', async () => {
    const privado = await criar({ visibility: 'private' });
    const evento = await idDoEncontro(privado.recurso.slug);
    const conta = await novaConta();
    const ref = await pedir(evento, conta);
    await r.recusarPedido(autor, ref);
    const antes = await sql<{ n: string }>`select count(*) as n from jobs where kind = 'network.join_request_approved'
      and payload ->> 'join_request_id' = (select id::text from network_event_join_requests where ref = ${ref})`.execute(banco.db);
    assert.equal(Number(antes.rows[0]?.n), 0);
    assert.equal((await r.aprovarPedido(autor, ref)).status, 'approved');
  });

  void it('ISCA (QA 28/09): pedido de encontro cancelado ou removido responde 409, e nao 404 nem aprovacao', async () => {
    for (const estado of ['cancelled', 'removed'] as const) {
      const privado = await criar({ visibility: 'private' });
      const evento = await idDoEncontro(privado.recurso.slug);
      const ref = await pedir(evento, await novaConta());
      await sql`update network_events set publication_status = ${estado}, cancelled_at = now() where id = ${evento}::uuid`.execute(banco.db);
      const erro = await r.aprovarPedido(autor, ref).catch((e: unknown) => e);
      assert.ok(erro instanceof AppError, String(erro));
      assert.equal(erro.problemType, 'event-not-open', estado);
      assert.equal(erro.status, 409);
      const linha = await sql<{ status: string }>`select status from network_event_join_requests where ref = ${ref}`.execute(banco.db);
      assert.equal(linha.rows[0]?.status, 'pending');
    }
  });

  void it('member_since sai no mes de Sao Paulo: conta criada 01/04 02h UTC e de marco', async () => {
    const privado = await criar({ visibility: 'private' });
    const evento = await idDoEncontro(privado.recurso.slug);
    const conta = await novaConta();
    await sql`update users set created_at = '2026-04-01T02:00:00Z' where id = ${conta}::uuid`.execute(banco.db);
    await pedir(evento, conta);
    const pagina = await r.listarFila(autor, { eventoSlug: privado.recurso.slug, page: 1, limit: 50 });
    assert.equal(pagina.items[0]?.requester.member_since, '2026-03');
  });

  void it('D54: pedido de encontro que terminou ha mais de 30 dias sai; o recente fica', async () => {
    const velho = await criar();
    const recente = await criar({ visibility: 'private' });
    const idVelho = await idDoEncontro(velho.recurso.slug);
    const idRecente = await idDoEncontro(recente.recurso.slug);
    await sql`update network_events set visibility = 'private', starts_at = now() - interval '40 days',
              ends_at = now() - interval '40 days' + interval '2 hours' where id = ${idVelho}::uuid`.execute(banco.db);
    const conta = await novaConta();
    const refVelho = await pedir(idVelho, conta, 'approved');
    const refRecente = await pedir(idRecente, conta, 'declined');
    await expurgarPedidosVencidos(banco.db, new Date(relogio.now()), 30);
    const sobraram = await sql<{ ref: string }>`select ref from network_event_join_requests where ref in (${refVelho}, ${refRecente})`.execute(banco.db);
    assert.deepEqual(sobraram.rows.map((x) => x.ref), [refRecente]);
  });
});

void describe('o aviso a todos os administradores (D52, D60), contra Postgres', () => {
  void it('vai para toda conta ativa do painel, e nunca para conta do app nem para conta desativada', async () => {
    const desativada = await novaContaDoPainel('Desativada');
    await banco.db
      .updateTable('admin_accounts')
      .set({ status: 'disabled', disabled_at: new Date() })
      .where('id', '=', desativada)
      .execute();
    const enviados: { para: string; assunto: string }[] = [];
    const aviso = criarAvisoAosAdministradores({
      db: banco.db,
      mailer: {
        enviar: (m) => {
          enviados.push({ para: m.para, assunto: m.assunto });
          return Promise.resolve();
        },
      },
      registrarOcorrencia: () => undefined,
    });
    await aviso.avisar({ assunto: 'Encontro criado: teste', linhas: ['linha'] });
    const doAutor = await banco.db.selectFrom('admin_accounts').select('email').where('id', '=', autor.adminAccountId).executeTakeFirstOrThrow();
    const doTutor = await banco.db.selectFrom('users').select('email').where('id', '=', tutor).executeTakeFirstOrThrow();
    const doDesativado = await banco.db.selectFrom('admin_accounts').select('email').where('id', '=', desativada).executeTakeFirstOrThrow();
    assert.ok(enviados.some((e) => e.para === doAutor.email), 'o administrador nao recebeu o aviso');
    assert.ok(!enviados.some((e) => e.para === doTutor.email), 'a conta do app recebeu o aviso do painel');
    assert.ok(!enviados.some((e) => e.para === doDesativado.email), 'a conta desativada do painel recebeu o aviso');
    assert.match(enviados[0]?.assunto ?? '', /^\[Bichu painel\] Encontro criado/);
  });

  void it('se nenhum envio sai, o aviso falha alto (o caso de uso registra, e a escrita fica)', async () => {
    const ocorrencias: unknown[] = [];
    const aviso = criarAvisoAosAdministradores({
      db: banco.db,
      mailer: { enviar: () => Promise.reject(new Error('smtp fora do ar')) },
      registrarOcorrencia: (dados) => {
        ocorrencias.push(dados);
      },
    });
    await assert.rejects(() => aviso.avisar({ assunto: 'x', linhas: [] }), /nenhum administrador recebeu/);
    assert.ok(ocorrencias.length > 0);
  });
});

void describe('o cancelado sem ends_at na agenda publica (decisao de 28/09)', () => {
  void it('ISCA (regra antiga): segue no recorte upcoming ate 23:59:59 do dia no fuso dele, e so depois vai para past', async () => {
    const criado = await criar({ ends_at: undefined });
    const id = await idDoEncontro(criado.recurso.slug);
    await sql`update network_events set starts_at = '2026-10-10T15:00:00Z', ends_at = null,
              publication_status = 'cancelled', cancelled_at = now(), time_zone = 'America/Sao_Paulo'
              where id = ${id}::uuid`.execute(banco.db);
    const publica = criarNetworkRepository(banco.db, ids, (c) => c);
    const recorte = (when: 'upcoming' | 'past', agora: string) =>
      publica.listarAgenda({ q: criado.recurso.title, when, sort: 'proximos', agora: Date.parse(agora) as Instant, page: 1, limit: 20 });
    // 17h em Sao Paulo, horas depois do inicio: a regra antiga ja dava `ended`.
    assert.equal((await recorte('upcoming', '2026-10-10T20:00:00Z')).total, 1);
    assert.equal((await recorte('past', '2026-10-10T20:00:00Z')).total, 0);
    // 23:59:59 local ainda e o dia; 00:00:01 local do dia seguinte ja nao e.
    assert.equal((await recorte('upcoming', '2026-10-11T02:59:59Z')).total, 1);
    assert.equal((await recorte('upcoming', '2026-10-11T03:00:01Z')).total, 0);
    assert.equal((await recorte('past', '2026-10-11T03:00:01Z')).total, 1);
  });
});
