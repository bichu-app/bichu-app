/**
 * O EXPURGO DE CONTA EM 30 DIAS, com massa de verdade e banco de verdade.
 *
 * Decisão do cliente de 28/11/2026: "vamos seguir com o desativamente inicial e
 * após 30 dias se o usuário não se manifestar, será deletado definitivamente".
 * Ela reverte a de 17/10 ("não delete os dados") e a emenda 6 da ADR-0010 (26/10).
 * Até 19/12 este arquivo era a isca do contrário: exigia que NADA saísse depois
 * do prazo. O histórico do git guarda aquela versão.
 *
 * O que estes casos afirmam, e por quê:
 *
 * - conta com pedido de **29 dias não é tocada**: o prazo é a janela de socorro
 *   de quem clicou errado;
 * - conta com **31 dias é expurgada**: o que era dela sai, a linha de `users`
 *   vira lápide sem dado pessoal, o apelido fica livre, e os arquivos dela saem
 *   do armazenamento;
 * - **dados de terceiros continuam íntegros**: a conversa (a do achado e a de
 *   conexão) e as mensagens da OUTRA pessoa, o pet e o aviso que sustentam a
 *   conversa, a publicação da outra pessoa, a denúncia que a outra pessoa fez;
 * - a **segunda execução não faz nada**: o expurgo é idempotente;
 * - a **simulação não escreve nada** e conta o mesmo que a execução apaga;
 * - **todo `REFERENCES users` do banco tem destino**: está no plano ou na lista
 *   do que fica. Tabela nova que aponte para `users` sem ninguém decidir o que
 *   acontece com ela no expurgo reprova aqui, com o nome dela.
 *
 * A massa é COMMITADA, e não isolada num `BEGIN`/`ROLLBACK`: o expurgo tem a
 * conexão dele (o pool do Kysely), e uma transação aberta neste cliente é
 * invisível de lá.
 *
 * Como rodar: `npm run test:integration`, de dentro do worktree.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { Client } from 'pg';

import { createDb, type Db, type DbHandle } from '../../src/shared/db/pool.js';
import { criarIdentityRepository } from '../../src/modules/identity/adapters/persistence/kysely-identity-repository.js';
import {
  O_QUE_FICA,
  PLANO_DO_EXPURGO,
  criarExpurgoDeConta,
} from '../../src/modules/identity/adapters/persistence/kysely-expurgo-de-conta.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import {
  expurgarContasExcluidas,
  type ModoDoExpurgo,
} from '../../src/modules/identity/application/expurgar-contas-excluidas.js';
import { PRAZO_DE_EXPURGO_EM_MS } from '../../src/modules/identity/application/auth-service.js';
import type {
  ExpurgoDeContaRepository,
  ObjetoDoExpurgo,
} from '../../src/modules/identity/ports/expurgo-de-conta.js';
import type { AuditEvent, AuditLog } from '../../src/modules/audit/ports/audit-log.js';
import type { Instant, UserId } from '../../src/shared/types/brands.js';

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];

const DIA = 24 * 60 * 60 * 1000;
/** O relógio do expurgo. As contas pedem a exclusão 31 e 29 dias antes dele. */
const AGORA = Date.parse('2026-12-19T12:00:00.000Z') as Instant;
const HA_31_DIAS = (AGORA - 31 * DIA) as Instant;
const HA_29_DIAS = (AGORA - 29 * DIA) as Instant;

let cliente: Client;
let banco: DbHandle;
let db: Db;

function refPublica(): string {
  return randomUUID().replace(/-/g, '').slice(0, 22);
}

/** Trilha que só anota. */
function trilhaQueAnota(): AuditLog & { eventos: AuditEvent[] } {
  const eventos: AuditEvent[] = [];
  return {
    eventos,
    record(evento) {
      eventos.push(evento);
      return Promise.resolve();
    },
  };
}

/** Armazenamento que só anota o que mandaram apagar. */
function balde(): { apagados: ObjetoDoExpurgo[]; apagar: (o: ObjetoDoExpurgo) => Promise<void> } {
  const apagados: ObjetoDoExpurgo[] = [];
  return {
    apagados,
    apagar: (o) => {
      apagados.push(o);
      return Promise.resolve();
    },
  };
}

async function n(sqlTexto: string, parametros: unknown[] = []): Promise<number> {
  const { rows } = await cliente.query<{ n: string }>(sqlTexto, parametros);
  return Number(rows[0]?.n ?? -1);
}

before(async () => {
  if (CONEXAO === undefined || CONEXAO === '') {
    throw new Error(
      'DATABASE_URL não está definida. Este arquivo apaga uma conta de verdade e exige que ' +
        'a operação CONCLUA. Rode `npm run test:integration`.',
    );
  }
  cliente = new Client({ connectionString: CONEXAO });
  await cliente.connect();
  banco = createDb(CONEXAO);
  db = banco.db;
});

after(async () => {
  await banco?.close();
  await cliente?.end();
});

interface Massa {
  /** Pediu a exclusão há 31 dias: é expurgada. */
  readonly saindo: UserId;
  /** Pediu a exclusão há 29 dias: não é tocada. */
  readonly recente: UserId;
  /** Conta viva, a outra pessoa das conversas. */
  readonly terceira: UserId;
  readonly apelidoDaSaindo: string;
  readonly petSemConversa: string;
  readonly petComConversa: string;
  readonly petDaTerceira: string;
  readonly tag: string;
  readonly avisoDaTerceira: string;
  readonly avisoDaSaindo: string;
  readonly conversaDoAchado: string;
  readonly conversaDaSaindoComoAchadora: string;
  readonly conversaDeConexao: string;
  readonly mensagemDaTerceira: string;
  readonly mensagemDaSaindo: string;
  readonly publicacaoDaSaindo: string;
  readonly publicacaoDaTerceira: string;
  readonly comentarioDaSaindo: string;
  readonly comentarioDaTerceiraNaDaSaindo: string;
  readonly denunciaDaTerceira: string;
  readonly evento: string;
  readonly imagemDaCapa: string;
}

async function novaConta(email: string, pedidoEm: Instant | null): Promise<UserId> {
  const id = randomUUID() as UserId;
  await cliente.query(
    `insert into users (id, email, public_ref, display_name, phone_e164, reference_city, email_verified_at,
                        status, deletion_requested_at, deleted_at)
     values ($1, $2, $3, 'Nome Pessoal', '+5511999990000', 'Cidade do Expurgo', now(),
             case when $4::timestamptz is null then 'active' else 'deletion_requested' end, $4, $4)`,
    [id, email, refPublica(), pedidoEm === null ? null : new Date(pedidoEm)],
  );
  contasDesteArquivo.add(id);
  return id;
}

/**
 * Tudo o que o expurgo precisa atravessar, e o que ele NÃO pode levar. Cada
 * chamada cria contas novas, com e-mail e apelido próprios: os casos não se
 * pisam e a pilha efêmera some no fim.
 */
async function semear(): Promise<Massa> {
  const sufixo = randomUUID().slice(0, 6);
  const saindo = await novaConta(`saindo-${sufixo}@expurgo.test`, HA_31_DIAS);
  const recente = await novaConta(`recente-${sufixo}@expurgo.test`, HA_29_DIAS);
  const terceira = await novaConta(`terceira-${sufixo}@expurgo.test`, null);

  const apelidoDaSaindo = `saindo-${sufixo}`;
  await cliente.query(
    `insert into handles (handle, handle_esqueleto, kind, user_id)
     values ($1::citext, handle_esqueleto($1::text), 'pessoa', $2)`,
    [apelidoDaSaindo, saindo],
  );
  await cliente.query('update users set handle = $2 where id = $1', [saindo, apelidoDaSaindo]);

  const petSemConversa = randomUUID();
  const petComConversa = randomUUID();
  const petDaTerceira = randomUUID();
  const petDaRecente = randomUUID();
  await cliente.query(
    `insert into pets (id, owner_user_id, name, species_code, size_code, distinctive_marks, microchip_number) values
       ($1, $2, 'Rex', 'dog', 'M', 'mancha na orelha', '123456'),
       ($3, $2, 'Mel', 'dog', 'M', 'rabo curto', '654321'),
       ($4, $5, 'Bob', 'cat', 'P', null, null),
       ($6, $7, 'Lua', 'cat', 'P', null, null)`,
    [petSemConversa, saindo, petComConversa, petDaTerceira, terceira, petDaRecente, recente],
  );

  const tag = randomUUID();
  await cliente.query(
    `insert into pet_tags (id, pet_id, code_hash, code_suffix, status, revoked_at, revocation_reason)
     values ($1, $2, sha256($3::bytea), 'EXP7', 'revoked', now(), 'owner_request')`,
    [tag, petSemConversa, sufixo],
  );

  // A foto do pet sem conversa, com a intenção de envio. A intenção nasce
  // CONFIRMADA, como a de uma foto pronta: aberta, ela entraria na varredura de
  // envios vencidos de outro arquivo da suíte, que roda em paralelo e confere a
  // forma de cada chave que lê.
  const intencao = randomUUID();
  await cliente.query(
    `insert into upload_intents (id, user_id, pet_id, kind, object_key, declared_type, max_bytes, expires_at,
                                 confirmed_at)
     values ($1, $2, $3, 'pet_photo', $4, 'image/jpeg', 1000000, now() + interval '1 hour', now())`,
    [intencao, saindo, petSemConversa, `expurgo/${sufixo}/original`],
  );
  await cliente.query(
    `insert into pet_photos (id, pet_id, upload_intent_id, status, original_key, thumb_key, card_key,
                             is_primary, created_at)
     values ($1, $2, $3, 'ready', $4, $5, $6, false, now())`,
    [
      randomUUID(), petSemConversa, intencao,
      `expurgo/${sufixo}/original`, `expurgo/${sufixo}/thumb`, `expurgo/${sufixo}/card`,
    ],
  );

  // A capa do pet: imagem de catálogo, com as derivadas no balde público.
  const imagemDaCapa = randomUUID();
  await cliente.query(
    `insert into catalog_images (id, purpose, status, public_key, thumb_key, banner_key)
     values ($1, 'pet_cover', 'ready', $2, $3, $4)`,
    [imagemDaCapa, `capa/${sufixo}/1024`, `capa/${sufixo}/480`, `capa/${sufixo}/1280`],
  );
  await cliente.query('update pets set cover_image_id = $2 where id = $1', [petSemConversa, imagemDaCapa]);

  // CONVERSA 1: a terceira achou o pet da saindo (aviso avulso da terceira).
  const avisoDaTerceira = randomUUID();
  await cliente.query(
    `insert into found_reports (id, origin, reporter_user_id, found_at, species, size, found_city, retention_until)
     values ($1, 'stray_report', $2, now(), 'dog', 'M', 'Cidade do Expurgo', now() + interval '90 days')`,
    [avisoDaTerceira, terceira],
  );
  const conversaDoAchado = randomUUID();
  await cliente.query(
    `insert into conversations (id, found_report_id, pet_id, tutor_user_id, finder_user_id)
     values ($1, $2, $3, $4, $5)`,
    [conversaDoAchado, avisoDaTerceira, petComConversa, saindo, terceira],
  );
  const mensagemDaTerceira = randomUUID();
  const mensagemDaSaindo = randomUUID();
  await cliente.query(
    `insert into conversation_messages (id, conversation_id, sender_role, sender_user_id, body) values
       ($1, $3, 'finder', $4, 'Achei o seu cachorro na praca'),
       ($2, $3, 'tutor',  $5, 'Obrigada, estou indo')`,
    [mensagemDaTerceira, mensagemDaSaindo, conversaDoAchado, terceira, saindo],
  );

  // CONVERSA 2: a saindo achou o pet da terceira (aviso avulso da saindo, com nome).
  const avisoDaSaindo = randomUUID();
  await cliente.query(
    `insert into found_reports (id, origin, reporter_user_id, finder_display_name, found_at, species, size,
                                found_city, retention_until)
     values ($1, 'stray_report', $2, 'Nome Pessoal', now(), 'cat', 'P', 'Cidade do Expurgo', now() + interval '90 days')`,
    [avisoDaSaindo, saindo],
  );
  const conversaDaSaindoComoAchadora = randomUUID();
  await cliente.query(
    `insert into conversations (id, found_report_id, pet_id, tutor_user_id, finder_user_id)
     values ($1, $2, $3, $4, $5)`,
    [conversaDaSaindoComoAchadora, avisoDaSaindo, petDaTerceira, terceira, saindo],
  );

  // CONVERSA 3: de conexão. O par é ordenado pelo CHECK.
  const [baixo, alto] = [saindo, terceira].sort();
  const conversaDeConexao = randomUUID();
  await cliente.query(
    `insert into conversations (id, origin, tutor_user_id, finder_user_id) values ($1, 'connection', $2, $3)`,
    [conversaDeConexao, baixo, alto],
  );
  await cliente.query(
    `insert into user_connections (id, ref, requester_user_id, addressee_user_id, pair_low, pair_high,
                                   state, origin, expires_at, responded_at)
     values ($1, $2, $3, $4, $5, $6, 'accepted', 'anchored_case', now() + interval '30 days', now())`,
    [randomUUID(), refPublica(), saindo, terceira, baixo, alto],
  );

  // O Mural: publicação de cada uma, comentários cruzados e curtida.
  const publicacaoDaSaindo = randomUUID();
  const publicacaoDaTerceira = randomUUID();
  await cliente.query(
    `insert into user_publications (id, author_user_id, public_ref, body) values
       ($1, $2, $3, 'Publicacao da saindo'), ($4, $5, $6, 'Publicacao da terceira')`,
    [publicacaoDaSaindo, saindo, refPublica(), publicacaoDaTerceira, terceira, refPublica()],
  );
  const comentarioDaSaindo = randomUUID();
  const comentarioDaTerceiraNaDaSaindo = randomUUID();
  await cliente.query(
    `insert into publication_comments (id, publication_id, author_user_id, public_ref, body) values
       ($1, $2, $3, $4, 'Comentario da saindo'), ($5, $6, $7, $8, 'Comentario da terceira')`,
    [
      comentarioDaSaindo, publicacaoDaTerceira, saindo, refPublica(),
      comentarioDaTerceiraNaDaSaindo, publicacaoDaSaindo, terceira, refPublica(),
    ],
  );
  await cliente.query('insert into publication_likes (publication_id, user_id) values ($1, $2)', [
    publicacaoDaTerceira,
    saindo,
  ]);

  // A denúncia que a TERCEIRA fez do perfil da saindo: fica, sem o apontador.
  const denunciaDaTerceira = randomUUID();
  await cliente.query(
    `insert into profile_reports (id, subject_user_id, subject_ref, reporter_user_id, reason)
     select $1, u.id, u.public_ref, $3, 'harassment' from users u where u.id = $2`,
    [denunciaDaTerceira, saindo, terceira],
  );

  // O encontro que a saindo criou: decisão de 28/11, "apaga o evento".
  const evento = randomUUID();
  await cliente.query(
    `insert into network_events (id, slug, title, summary, place_name, neighborhood, city, state,
                                 starts_at, origin, publication_status, published_at, created_by_user_id)
     values ($1, $2, 'Encontro', 'Resumo', 'Praca', 'Bairro', 'Cidade do Expurgo', 'SP',
             now() + interval '3 days', 'community', 'published', now(), $3)`,
    [evento, `expurgo-${sufixo}`, saindo],
  );

  // Aparelho, chave de acesso, aceite dos termos e a localização.
  await cliente.query(
    `insert into user_devices (id, user_id, platform, push_token, push_permission, registered_at, last_seen_at)
     values ($1, $2, 'android', $3, 'granted', now(), now())`,
    [randomUUID(), saindo, `token-de-teste-${sufixo}`],
  );
  await cliente.query(
    `insert into passkey_credentials (user_id, credential_id, public_key) values ($1, $2::bytea, $3::bytea)`,
    [saindo, `cred-${sufixo}`, 'chave-publica'],
  );
  await cliente.query(
    `insert into terms_acceptances (id, user_id, version, source) values (gen_random_uuid(), $1, '0.4', 'signup')`,
    [saindo],
  );

  return {
    saindo, recente, terceira, apelidoDaSaindo, petSemConversa, petComConversa, petDaTerceira, tag,
    avisoDaTerceira, avisoDaSaindo, conversaDoAchado, conversaDaSaindoComoAchadora, conversaDeConexao,
    mensagemDaTerceira, mensagemDaSaindo, publicacaoDaSaindo, publicacaoDaTerceira, comentarioDaSaindo,
    comentarioDaTerceiraNaDaSaindo, denunciaDaTerceira, evento, imagemDaCapa,
  };
}

/**
 * As contas que ESTE arquivo semeou. O expurgo de verdade varre o banco
 * inteiro, e a suíte roda arquivos em paralelo: sem o recorte, uma conta
 * desabilitada de outro arquivo seria expurgada no meio do caso dele.
 */
const contasDesteArquivo = new Set<string>();

function expurgoDesteArquivo(): ExpurgoDeContaRepository {
  const real = criarExpurgoDeConta(db);
  return {
    ...real,
    candidatas: async (corte, limite) =>
      (await real.candidatas(corte, 1_000_000)).filter((c) => contasDesteArquivo.has(c)).slice(0, limite),
  };
}

function rodar(modo: ModoDoExpurgo, apagar: (o: ObjetoDoExpurgo) => Promise<void>, trilha = trilhaQueAnota()) {
  return expurgarContasExcluidas({
    modo,
    expurgo: expurgoDesteArquivo(),
    apagarObjeto: apagar,
    trilha,
    clock: { now: () => AGORA },
    registrarFalha: (conta, erro) => {
      throw new Error(`o expurgo falhou na conta ${conta}: ${String(erro)}`);
    },
    // A rodada fica num registro em memoria: este arquivo mede o PLANO. O
    // registro de verdade, em `account_purge_runs`, e medido por
    // `execucao-do-expurgo-fica-registrada.test.ts`.
    execucoes: { registrar: () => Promise.resolve(), ultima: () => Promise.resolve(null) },
    registrarFalhaDoRegistro: (erro) => {
      throw new Error(`o registro da rodada falhou: ${String(erro)}`);
    },
  });
}

/** Tudo o que referencia a conta, por tabela e coluna, lido do catálogo. */
async function referenciasA(conta: UserId): Promise<Record<string, number>> {
  const { rows } = await cliente.query<{ tabela: string; coluna: string }>(
    `select c.conrelid::regclass::text as tabela, a.attname::text as coluna
       from pg_constraint c
       join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.confrelid = 'users'::regclass`,
  );
  const r: Record<string, number> = {};
  for (const { tabela, coluna } of rows) {
    const total = await n(`select count(*)::text as n from ${tabela} where ${coluna} = $1`, [conta]);
    if (total > 0) r[`${tabela}.${coluna}`] = total;
  }
  return r;
}

void describe('expurgo de conta em 30 dias (decisão do cliente de 28/11/2026)', () => {
  void it('todo `REFERENCES users` do banco está no plano ou na lista do que fica', async () => {
    const { rows } = await cliente.query<{ ref: string }>(
      `select c.conrelid::regclass::text || '.' || a.attname::text as ref
         from pg_constraint c
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
        where c.contype = 'f' and c.confrelid = 'users'::regclass
        order by 1`,
    );
    assert.ok(rows.length > 40, 'o catálogo devolveu poucas chaves: a consulta não mediu nada');

    const cobertas = new Set<string>(O_QUE_FICA);
    for (const passo of PLANO_DO_EXPURGO) {
      // `tabela.coluna:acao`, ou `tabela:acao` quando o passo cobre a tabela toda.
      const [alvo] = passo.rotulo.split(':');
      if (alvo !== undefined) cobertas.add(alvo);
    }
    const tabelasInteiras = new Set(
      PLANO_DO_EXPURGO.filter((p) => !p.rotulo.split(':')[0]!.includes('.')).map((p) => p.tabela),
    );

    const semDestino = rows
      .map((r) => r.ref)
      .filter((ref) => !cobertas.has(ref) && !tabelasInteiras.has(ref.split('.')[0]!));
    assert.deepEqual(
      semDestino,
      [],
      'tabela que aponta para `users` sem destino no expurgo. Decida se ela é apagada, anulada ' +
        'ou fica, e escreva em `PLANO_DO_EXPURGO` ou `O_QUE_FICA` (kysely-expurgo-de-conta.ts).',
    );
  });

  void it('29 dias não é tocada; 31 dias é expurgada; a segunda execução não faz nada', async () => {
    const m = await semear();
    const b = balde();
    const trilha = trilhaQueAnota();

    const primeira = await rodar('ligado', b.apagar, trilha);
    assert.equal(primeira.falhas, 0);
    assert.ok(primeira.expurgadas >= 1);

    // A RECENTE (29 dias) está intacta.
    assert.equal(
      await n(`select count(*)::text as n from users where id = $1 and purged_at is null
                 and email like 'recente-%' and display_name = 'Nome Pessoal'`, [m.recente]),
      1,
      'a conta com 29 dias foi tocada: o prazo é a janela de socorro de quem clicou errado',
    );
    assert.equal(await n('select count(*)::text as n from pets where owner_user_id = $1', [m.recente]), 1);

    // A SAINDO virou lápide: sem nenhum dado pessoal, ainda desabilitada.
    const { rows } = await cliente.query<Record<string, unknown>>(
      `select email, display_name, handle, phone_e164, reference_city, email_verified_at,
              purged_at is not null as expurgada, deleted_at is not null as desabilitada
         from users where id = $1`,
      [m.saindo],
    );
    assert.deepEqual(rows[0], {
      email: `expurgada-${m.saindo}@expurgo.invalid`,
      display_name: null,
      handle: null,
      phone_e164: null,
      reference_city: null,
      email_verified_at: null,
      expurgada: true,
      desabilitada: true,
    });

    // O que era dela saiu. Só restam as referências que o plano mantém.
    const restantes = await referenciasA(m.saindo);
    assert.deepEqual(restantes, {
      'conversation_messages.sender_user_id': 1,
      'conversations.finder_user_id': m.saindo > m.terceira ? 2 : 1,
      'conversations.tutor_user_id': m.saindo < m.terceira ? 2 : 1,
      'found_reports.reporter_user_id': 1,
      'pets.owner_user_id': 1,
      'terms_acceptances.user_id': 1,
    });

    // O apelido ficou livre.
    assert.equal(await n('select count(*)::text as n from handles where handle = $1', [m.apelidoDaSaindo]), 0);
    // O pet sem conversa e o encontro sumiram; o pet com conversa ficou anonimizado.
    assert.equal(await n('select count(*)::text as n from pets where id = $1', [m.petSemConversa]), 0);
    assert.equal(await n('select count(*)::text as n from network_events where id = $1', [m.evento]), 0);
    assert.equal(await n('select count(*)::text as n from catalog_images where id = $1', [m.imagemDaCapa]), 0);
    const pet = await cliente.query<Record<string, unknown>>(
      'select name, distinctive_marks, microchip_number from pets where id = $1',
      [m.petComConversa],
    );
    assert.deepEqual(pet.rows[0], { name: 'Pet', distinctive_marks: null, microchip_number: null });
    // O aviso que ela fez como achadora ficou, sem o nome dela.
    const aviso = await cliente.query<Record<string, unknown>>(
      'select finder_display_name from found_reports where id = $1',
      [m.avisoDaSaindo],
    );
    assert.deepEqual(aviso.rows[0], { finder_display_name: null });

    // Os arquivos dela saíram do balde: a foto do pet (original e duas derivadas) e as três da capa.
    const chaves = b.apagados.map((o) => `${o.classe}:${o.chave}`).sort();
    const sufixo = m.apelidoDaSaindo.replace('saindo-', '');
    assert.deepEqual(chaves, [
      `privado:expurgo/${sufixo}/original`,
      `publico:capa/${sufixo}/1024`,
      `publico:capa/${sufixo}/1280`,
      `publico:capa/${sufixo}/480`,
      `publico:expurgo/${sufixo}/card`,
      `publico:expurgo/${sufixo}/thumb`,
    ]);

    // A trilha registra o expurgo, sem dado pessoal.
    const registro = trilha.eventos.find((e) => e.action === 'privacy.account_purged' && e.resourceId === m.saindo);
    assert.ok(registro !== undefined, 'o expurgo não ficou registrado na trilha');
    assert.ok(!JSON.stringify(registro).includes('Nome Pessoal'));
    assert.ok(!JSON.stringify(registro).includes('@expurgo.test'));

    // SEGUNDA EXECUÇÃO: nada a fazer, nada apagado.
    const b2 = balde();
    const segunda = await rodar('ligado', b2.apagar);
    assert.equal(segunda.falhas, 0);
    assert.equal(
      await n('select count(*)::text as n from users where id = $1 and purged_at is not null', [m.saindo]),
      1,
    );
    assert.deepEqual(
      b2.apagados.filter((o) => o.chave.includes(sufixo)),
      [],
      'a segunda execução voltou a apagar arquivos da conta já expurgada',
    );
    assert.deepEqual(await referenciasA(m.saindo), restantes, 'a segunda execução mexeu na lápide');
  });

  void it('dados de terceiros continuam íntegros', async () => {
    const m = await semear();
    await rodar('ligado', balde().apagar);

    for (const [oQue, sqlTexto, parametros] of [
      ['a conversa do achado', 'select count(*)::text as n from conversations where id = $1', [m.conversaDoAchado]],
      ['a conversa em que ela achou', 'select count(*)::text as n from conversations where id = $1', [m.conversaDaSaindoComoAchadora]],
      ['a conversa de conexão', 'select count(*)::text as n from conversations where id = $1', [m.conversaDeConexao]],
      ['a mensagem da terceira', 'select count(*)::text as n from conversation_messages where id = $1', [m.mensagemDaTerceira]],
      ['a mensagem dela na conversa', 'select count(*)::text as n from conversation_messages where id = $1', [m.mensagemDaSaindo]],
      ['o aviso da terceira', 'select count(*)::text as n from found_reports where id = $1', [m.avisoDaTerceira]],
      ['o pet da terceira', 'select count(*)::text as n from pets where id = $1', [m.petDaTerceira]],
      ['a publicação da terceira', 'select count(*)::text as n from user_publications where id = $1', [m.publicacaoDaTerceira]],
      ['a denúncia que a terceira fez', 'select count(*)::text as n from profile_reports where id = $1 and subject_user_id is null', [m.denunciaDaTerceira]],
      ['a conta da terceira', `select count(*)::text as n from users where id = $1 and purged_at is null and display_name = 'Nome Pessoal'`, [m.terceira]],
    ] as readonly [string, string, unknown[]][]) {
      assert.equal(await n(sqlTexto, parametros), 1, `${oQue} não podia ter sido tocado pelo expurgo`);
    }

    // O que era DELA, inclusive dentro do conteúdo da terceira, saiu.
    for (const [oQue, sqlTexto, parametros] of [
      ['a publicação dela', 'select count(*)::text as n from user_publications where id = $1', [m.publicacaoDaSaindo]],
      ['o comentário dela na publicação da terceira', 'select count(*)::text as n from publication_comments where id = $1', [m.comentarioDaSaindo]],
      ['a curtida dela', 'select count(*)::text as n from publication_likes where user_id = $1', [m.saindo]],
      ['a conexão das duas', 'select count(*)::text as n from user_connections where requester_user_id = $1', [m.saindo]],
    ] as readonly [string, string, unknown[]][]) {
      assert.equal(await n(sqlTexto, parametros), 0, `${oQue} continuou no banco depois do expurgo`);
    }
  });

  void it('a simulação não escreve nada, e conta o que a execução apaga', async () => {
    const m = await semear();
    const b = balde();
    const trilha = trilhaQueAnota();
    const antes = await referenciasA(m.saindo);

    const simulada = await criarExpurgoDeConta(db).simular(m.saindo);
    const resultado = await rodar('simulacao', b.apagar, trilha);

    assert.equal(resultado.modo, 'simulacao');
    assert.ok(resultado.expurgadas >= 1);
    assert.deepEqual(b.apagados, [], 'a simulação apagou arquivo');
    assert.deepEqual(trilha.eventos, [], 'a simulação gravou na trilha');
    assert.deepEqual(await referenciasA(m.saindo), antes, 'a simulação mexeu no banco');
    assert.equal(await n('select count(*)::text as n from users where id = $1 and purged_at is null', [m.saindo]), 1);

    const executada = await criarExpurgoDeConta(db).executar(
      m.saindo,
      (AGORA - PRAZO_DE_EXPURGO_EM_MS) as Instant,
      AGORA,
    );
    assert.ok(executada !== undefined);
    assert.deepEqual(
      executada,
      simulada,
      'a simulação contou diferente do que a execução apagou: as duas não leem o mesmo plano',
    );
  });

  void it('o pedido de exclusão revoga as chaves de acesso e não apaga nada da conta', async () => {
    const viva = await novaConta(`viva-${randomUUID().slice(0, 6)}@expurgo.test`, null);
    await cliente.query(
      `insert into passkey_credentials (user_id, credential_id, public_key) values ($1, $2::bytea, 'k'::bytea)`,
      [viva, `cred-${viva}`],
    );
    const repo = criarIdentityRepository(db, criarIdGenerator(() => AGORA));

    const consequencias = await repo.registrarPedidoDeExclusao(viva, AGORA);

    assert.deepEqual(consequencias, { tagsRevogadas: 0, chavesDeAcessoRevogadas: 1 });
    assert.equal(
      await n(
        `select count(*)::text as n from passkey_credentials
          where user_id = $1 and revoked_reason = 'account_deleted' and revoked_at is not null`,
        [viva],
      ),
      1,
    );
    assert.equal(
      await n(`select count(*)::text as n from users where id = $1 and purged_at is null and email like 'viva-%'`, [viva]),
      1,
      'o pedido apagou dado da conta: o apagamento é do expurgo, 30 dias depois',
    );
  });
});
