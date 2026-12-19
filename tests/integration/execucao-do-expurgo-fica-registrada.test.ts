/**
 * A RODADA DO EXPURGO FICA REGISTRADA, E O PAINEL A LÊ (decisão do cliente de
 * 19/12/2026), com banco de verdade.
 *
 * O que estes casos afirmam:
 *
 * - a **simulação** grava UMA linha em `account_purge_runs`, com `dry_run`, e a
 *   leitura do painel a devolve como a última rodada;
 * - a rodada **real** grava `live`, e passa a ser a última;
 * - a linha da rodada **não leva conta nenhuma**: nem id, nem e-mail, nem
 *   apelido;
 * - a **lista de contas em exclusão** lê só apelido e datas, mostra a lápide
 *   como expurgada e com o apelido nulo, e **grava a trilha** com a quantidade
 *   devolvida, sem apelido (D55);
 * - as **contagens** classificam pela data do pedido: menos de 30 dias,
 *   vencida, expurgada.
 *
 * O expurgo varre o banco inteiro e a suíte roda arquivos em paralelo: as
 * candidatas são recortadas para as contas DESTE arquivo, como em
 * `expurgo-de-conta-conclui.test.ts`. Só este arquivo grava rodadas na tabela.
 *
 * Como rodar: `npm run test:integration`, de dentro do worktree.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { sql } from 'kysely';

import { createDb, type Db, type DbHandle } from '../../src/shared/db/pool.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import {
  criarContagemNaTrilha,
  criarTrilhaTransacional,
} from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import { criarExpurgoDeConta } from '../../src/modules/identity/adapters/persistence/kysely-expurgo-de-conta.js';
import { criarRegistroDeExecucoesDoExpurgo } from '../../src/modules/identity/adapters/persistence/kysely-execucoes-do-expurgo.js';
import { criarContasEmExclusaoRepository } from '../../src/modules/identity/adapters/persistence/kysely-contas-em-exclusao.js';
import {
  expurgarContasExcluidas,
  type ModoDoExpurgo,
} from '../../src/modules/identity/application/expurgar-contas-excluidas.js';
import { ContasEmExclusaoAdministrativa } from '../../src/modules/identity/application/contas-em-exclusao-administrativa.js';
import type { ExpurgoDeContaRepository } from '../../src/modules/identity/ports/expurgo-de-conta.js';
import type { AdminAccountId, Instant, UserId } from '../../src/shared/types/brands.js';

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];

const DIA = 24 * 60 * 60 * 1000;
const AGORA = Date.now() as Instant;
const CONTA_DO_PAINEL = randomUUID() as AdminAccountId;

let banco: DbHandle;
let db: Db;
const contasDesteArquivo = new Set<string>();

async function novaConta(apelido: string | null, pedidoHa: number): Promise<UserId> {
  const id = randomUUID() as UserId;
  const pedido = new Date(AGORA - pedidoHa);
  await sql`insert into users (id, email, public_ref, display_name, phone_e164, reference_city,
                               status, deletion_requested_at, deleted_at)
            values (${id}, ${`rodada-${randomUUID().slice(0, 8)}@expurgo.test`},
                    ${randomUUID().replace(/-/g, '').slice(0, 22)}, 'Nome Pessoal', '+5511999990000',
                    'Cidade do Expurgo', 'deletion_requested', ${pedido}, ${pedido})`.execute(db);
  if (apelido !== null) {
    await sql`insert into handles (handle, handle_esqueleto, kind, user_id)
              values (${apelido}::citext, handle_esqueleto(${apelido}::text), 'pessoa', ${id})`.execute(db);
    await sql`update users set handle = ${apelido} where id = ${id}`.execute(db);
  }
  contasDesteArquivo.add(id);
  return id;
}

function expurgoDesteArquivo(): ExpurgoDeContaRepository {
  const real = criarExpurgoDeConta(db);
  return {
    ...real,
    candidatas: async (corte, limite) =>
      (await real.candidatas(corte, 1_000_000)).filter((c) => contasDesteArquivo.has(c)).slice(0, limite),
  };
}

function rodar(modo: ModoDoExpurgo) {
  const ids = criarIdGenerator(() => Date.now());
  return expurgarContasExcluidas({
    modo,
    expurgo: expurgoDesteArquivo(),
    apagarObjeto: () => Promise.resolve(),
    trilha: { record: () => Promise.resolve() },
    clock: { now: () => AGORA },
    registrarFalha: (conta, erro) => {
      throw new Error(`o expurgo falhou na conta ${conta}: ${String(erro)}`);
    },
    execucoes: criarRegistroDeExecucoesDoExpurgo(db, ids),
    registrarFalhaDoRegistro: (erro) => {
      throw new Error(`o registro da rodada falhou: ${String(erro)}`);
    },
  });
}

function painel(): ContasEmExclusaoAdministrativa {
  const ids = criarIdGenerator(() => Date.now());
  return new ContasEmExclusaoAdministrativa({
    repositorio: criarContasEmExclusaoRepository({
      db,
      trilha: criarTrilhaTransacional({ ids, clock: { now: () => Date.now() as Instant }, ipHmacKey: Buffer.alloc(32, 7) }),
      contagem: criarContagemNaTrilha(),
      execucoes: criarRegistroDeExecucoesDoExpurgo(db, ids),
    }),
    clock: { now: () => AGORA },
    expurgoLigado: false,
    registrarOcorrencia: () => undefined,
  });
}

before(async () => {
  if (CONEXAO === undefined || CONEXAO === '') {
    throw new Error('DATABASE_URL não está definida. Rode `npm run test:integration`.');
  }
  banco = createDb(CONEXAO);
  db = banco.db;
  await db
    .insertInto('admin_accounts')
    .values({
      id: CONTA_DO_PAINEL,
      email: `operadora-${randomUUID().slice(0, 8)}@exemplo.invalido`,
      display_name: 'Operadora do Expurgo',
      role: 'admin',
      password_phc: '$pbkdf2-sha512$i=1$YWFhYWFhYWFhYWFhYWFhYQ$YWFhYQ',
      password_updated_at: new Date(),
    })
    .execute();
});

after(async () => {
  if (banco === undefined) return;
  await sql`delete from audit.events where actor_admin_id = ${CONTA_DO_PAINEL}::uuid`.execute(db).catch(() => undefined);
  await db.deleteFrom('admin_accounts').where('id', '=', CONTA_DO_PAINEL).execute();
  await banco.close();
});

void describe('a rodada do expurgo fica registrada e o painel a lê (19/12/2026)', () => {
  void it('a simulação grava dry_run, a real grava live, e a última é a que o painel devolve', async () => {
    const sufixo = randomUUID().slice(0, 6);
    const vencida = await novaConta(`rodada-${sufixo}`, 31 * DIA);

    const simulada = await rodar('simulacao');
    assert.equal(simulada.expurgadas, 1);
    const depoisDaSimulacao = await painel().estado();
    assert.ok(depoisDaSimulacao.last_run !== null, 'REPROVA: a simulação não ficou registrada');
    assert.equal(depoisDaSimulacao.last_run.mode, 'dry_run');
    assert.equal(depoisDaSimulacao.last_run.examined, 1);
    assert.equal(depoisDaSimulacao.last_run.purged, 1);
    assert.equal(depoisDaSimulacao.enabled, false);
    assert.ok(
      depoisDaSimulacao.last_run.steps.some((p) => p.step === 'users:lapide' && p.rows === 1),
      'REPROVA: a simulação não registrou o que faria com a linha de users',
    );
    assert.equal(
      depoisDaSimulacao.last_run.steps[0]?.step,
      'handles.pet:apagar',
      'REPROVA: os passos saíram fora da ordem do plano',
    );

    const real = await rodar('ligado');
    assert.equal(real.expurgadas, 1);
    const depoisDaReal = await painel().estado();
    assert.equal(depoisDaReal.last_run?.mode, 'live', 'REPROVA: a rodada real não virou a última');
    assert.equal(depoisDaReal.last_run.purged, 1);

    // A linha da rodada nao leva conta nenhuma.
    const { rows } = await sql<{ linha: string }>`select row_to_json(r)::text as linha from account_purge_runs r`.execute(db);
    assert.ok(rows.length >= 2);
    for (const { linha } of rows) {
      assert.ok(!linha.includes(vencida), 'REPROVA: a rodada registrada leva o id da conta');
      assert.ok(!linha.includes(`rodada-${sufixo}`), 'REPROVA: a rodada registrada leva o apelido');
      assert.ok(!linha.includes('@expurgo.test'), 'REPROVA: a rodada registrada leva e-mail');
    }
  });

  void it('a lista lê só apelido e datas, mostra a lápide, e grava a trilha sem apelido', async () => {
    const sufixo = randomUUID().slice(0, 6);
    const apelido = `aguarda-${sufixo}`;
    await novaConta(apelido, 2 * DIA);
    const lapide = await novaConta(`lapide-${sufixo}`, 45 * DIA);
    await sql`update users set purged_at = ${new Date(AGORA - 10 * DIA)}, handle = null where id = ${lapide}`.execute(db);
    await sql`delete from handles where user_id = ${lapide}`.execute(db);

    const leitor = { adminAccountId: CONTA_DO_PAINEL, ip: undefined, correlationId: randomUUID(), sessao: 'aaaaaaaa' };
    const pendentes = await painel().listar(leitor, { estado: 'pending', page: 1, limit: 50 });
    const minha = pendentes.items.find((i) => i.handle === apelido);
    assert.ok(minha !== undefined, `a conta ${apelido} não apareceu na primeira página das pendentes`);
    assert.deepEqual(Object.keys(minha).sort(), ['handle', 'purge_due_at', 'purged_at', 'requested_at']);
    assert.equal(minha.purged_at, null);
    assert.equal(
      Date.parse(minha.purge_due_at) - Date.parse(minha.requested_at),
      30 * DIA,
      'REPROVA: a data prevista do expurgo não é o pedido mais 30 dias',
    );

    const expurgadas = await painel().listar(leitor, { estado: 'purged', page: 1, limit: 50 });
    assert.ok(expurgadas.items.every((i) => i.purged_at !== null));
    assert.ok(
      expurgadas.items.some((i) => i.handle === null && Date.parse(i.purged_at ?? '') === AGORA - 10 * DIA),
      'REPROVA: a lápide não apareceu como expurgada, com o apelido nulo',
    );

    const trilha = await sql<{ metadata: Record<string, unknown> }>`
      select metadata from audit.events
       where actor_admin_id = ${CONTA_DO_PAINEL}::uuid and action = 'admin.account_deletion.listed'
       order by occurred_at`.execute(db);
    assert.equal(trilha.rows.length, 2, 'REPROVA: a leitura de pessoa saiu sem trilha (D55)');
    assert.equal(trilha.rows[0]?.metadata['rows_returned'], pendentes.items.length);
    assert.deepEqual(trilha.rows[0]?.metadata['filters'], { state: 'pending', page: 1, limit: 50 });
    assert.ok(!JSON.stringify(trilha.rows).includes(apelido), 'REPROVA: a trilha guardou o apelido');

    const estado = await painel().estado();
    assert.ok(estado.counts.waiting >= 1);
    assert.ok(estado.counts.purged >= 1);
  });
});
