/**
 * OS RECADOS DO SITE, CONTRA POSTGRES: o formulario grava, a fila do painel le,
 * marca atendido com rastro, e o prazo apaga.
 *
 * ## POR QUE ESTE ARQUIVO EXISTE
 *
 * `kysely-recados-do-site.ts` nao aparecia em relatorio de cobertura nenhum. O
 * unico importador de valor dele e `src/bin/api.ts` (e `src/bin/worker.ts`, para
 * os dois expurgos), e nenhum dos dois pontos de entrada roda sob
 * instrumentacao. `rastro-de-toda-escrita-administrativa.test.ts` exercita as
 * duas marcacoes de atendido, mas por HTTP contra o conteiner `api`: a execucao
 * existe e a medicao dela nao. O caminho deste arquivo e o que
 * `infra/verificacao/verificar-cobertura-lcov.mjs` nomeia para adaptador
 * `kysely-*`: a suite de integracao importar o adaptador DIRETO.
 *
 * ## POR QUE ELE PRECISA DE BANCO
 *
 * Porque quase tudo aqui e do banco, e duble nao reproduz: os `CHECK` de forma
 * do `ref`, a ordem `created_at desc` e o `offset`, o `left join` que traz o
 * nome de quem atendeu, a transacao que VOLTA ATRAS quando a marcacao nao muda
 * nada (so `throw` desfaz no Kysely, `return` comita), e o `DELETE` por prazo.
 *
 * ## O BANCO E COMPARTILHADO COM OS OUTROS ARQUIVOS, E OS CASOS CONTAM COM ISSO
 *
 * A suite roda arquivos em paralelo no MESMO banco, e o arquivo do rastro grava
 * nas duas tabelas daqui. Tres decisoes saem disso:
 *
 * - **As linhas da fila nascem no FUTURO** (`FUTURO`, ano 2090). A porta recebe
 *   o instante como parametro, entao isso e so um valor; e como a fila ordena
 *   por `created_at desc`, as linhas deste arquivo sao sempre as primeiras, e a
 *   paginacao pode ser conferida linha por linha.
 * - **As linhas do expurgo nascem no PASSADO** (`PASSADO`, ano 2001), e o corte
 *   tambem. Um corte de verdade apagaria as linhas que o arquivo do rastro
 *   gravou agora; um corte em 2001 so alcanca as daqui.
 * - **As contagens sao lidas EM SILENCIO** (`emSilencio`): conta direto antes,
 *   chama a porta, conta direto depois, e so compara quando as duas contagens
 *   diretas concordam. E o que permite cobrar o numero EXATO sem que a escrita
 *   de outro arquivo no meio da medicao vire reprovacao falsa.
 *
 * ## A PROVA E POR DESLIGAMENTO
 *
 * Cada caso diz o que se troca em `kysely-recados-do-site.ts` para ele ficar
 * vermelho.
 *
 * ## O que sobrevive a execucao
 *
 * As linhas de `audit.events` das marcacoes (a trilha nao se apaga pela
 * aplicacao). Recados, pedidos e as duas contas do painel saem no `after`.
 *
 * Todo nome, e-mail e negocio deste arquivo e ficticio.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import {
  criarEscritaAuditada,
  criarTrilhaTransacional,
} from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import type { AtorAdministrativo } from '../../src/modules/audit/ports/trilha-administrativa.js';
import {
  criarRecadosDoSite,
  expurgarContatosDoSiteVencidos,
  expurgarInteressesDoSiteVencidos,
} from '../../src/modules/public-forms/adapters/persistence/kysely-recados-do-site.js';
import type {
  ContatoParaRegistrar,
  InteresseParaRegistrar,
  RecadosDoSite,
} from '../../src/modules/public-forms/ports/recados-do-site.js';
import { loadAppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type Db } from '../../src/shared/db/pool.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import { systemClock } from '../../src/shared/time/clock.js';
import type { AdminAccountId, Instant } from '../../src/shared/types/brands.js';

const UM_MINUTO = 60_000;
/** Onde nascem as linhas da fila: sempre as primeiras de `created_at desc`. */
const FUTURO = Date.UTC(2090, 0, 1);
/** Onde nascem as linhas do expurgo: so um corte em 2001 as alcanca. */
const PASSADO = Date.UTC(2001, 0, 1);

const FORMA_DO_REF = /^[A-Za-z0-9_-]{22}$/;
const FORMA_DO_UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let banco: { db: Db; close: () => Promise<void> };
let db: Db;
let recados: RecadosDoSite;
/** As duas operadoras do painel: a segunda existe para a marcacao repetida. */
let rita: AtorAdministrativo;
let joana: AtorAdministrativo;
const contas: string[] = [];
/** Todo `ref` gravado aqui, para o `after` apagar so o que e deste arquivo. */
const contatosGravados: string[] = [];
const interessesGravados: string[] = [];

/**
 * Cada chamada devolve um instante NOVO e mais recente que o anterior, um
 * minuto a frente. E o que deixa a ordem entre as linhas deste arquivo
 * determinada sem depender do relogio da maquina.
 */
let passo = 0;
function proximoInstante(): Instant {
  passo += 1;
  return (FUTURO + passo * UM_MINUTO) as Instant;
}

function contato(marca: string, mudancas: Partial<ContatoParaRegistrar> = {}): ContatoParaRegistrar {
  return {
    motivo: 'collar_tag',
    nome: `Pessoa de Teste ${marca}`,
    email: `pessoa-${marca}@exemplo.invalid`,
    mensagem: `Recado de teste ${marca}.`,
    ...mudancas,
  };
}

function interesse(marca: string, mudancas: Partial<InteresseParaRegistrar> = {}): InteresseParaRegistrar {
  return {
    nome: `Clinica de Teste ${marca}`,
    atividade: 'clinic',
    tipoDeEntidade: 'professional',
    cidade: 'Cidade de Teste',
    uf: 'SP',
    contatoTipo: 'instagram',
    contatoValor: `@clinica.${marca}`,
    contatoEmail: `clinica-${marca}@exemplo.invalid`,
    ...mudancas,
  };
}

async function gravarContato(c: ContatoParaRegistrar, agora: Instant = proximoInstante()): Promise<string> {
  const recibo = await recados.registrarContato(c, agora);
  contatosGravados.push(recibo.ref);
  return recibo.ref;
}

async function gravarInteresse(i: InteresseParaRegistrar, agora: Instant = proximoInstante()): Promise<string> {
  const recibo = await recados.registrarInteresse(i, agora);
  interessesGravados.push(recibo.ref);
  return recibo.ref;
}

type TabelaDeRecado = 'site_contact_messages' | 'site_establishment_interest';

/** Abertas e atendidas, contadas direto na tabela, sem passar pelo adaptador. */
async function contarDireto(tabela: TabelaDeRecado): Promise<{ abertas: number; atendidas: number }> {
  const linha = await db
    .selectFrom(tabela)
    .select((eb) => [
      eb.fn.countAll<number>().filterWhere('attended_at', 'is', null).as('abertas'),
      eb.fn.countAll<number>().filterWhere('attended_at', 'is not', null).as('atendidas'),
    ])
    .executeTakeFirstOrThrow();
  return { abertas: Number(linha.abertas), atendidas: Number(linha.atendidas) };
}

/**
 * Mede com a tabela PARADA. Outro arquivo da suite grava nestas tabelas em
 * paralelo; a medicao so vale quando a contagem direta de antes e a de depois
 * concordam. Insercao sobe `abertas`, marcacao sobe `atendidas`, e ninguem
 * alem do expurgo deste arquivo apaga: par igual e tabela que nao mexeu.
 */
async function emSilencio<T>(
  tabela: TabelaDeRecado,
  medir: () => Promise<T>,
): Promise<{ direto: { abertas: number; atendidas: number }; medido: T }> {
  for (let tentativa = 0; tentativa < 40; tentativa += 1) {
    const antes = await contarDireto(tabela);
    const medido = await medir();
    const depois = await contarDireto(tabela);
    if (antes.abertas === depois.abertas && antes.atendidas === depois.atendidas) {
      return { direto: antes, medido };
    }
    await new Promise((resolver) => setTimeout(resolver, 50));
  }
  throw new Error(`a tabela ${tabela} nao parou de mudar em 40 tentativas; a contagem nao foi medida`);
}

async function eventosDaTrilha(acao: string, ref: string) {
  return db
    .selectFrom('audit.events')
    .select(['action', 'resource_kind', 'resource_id', 'actor_kind', 'actor_admin_id', 'before', 'after'])
    .where('action', '=', acao)
    .where('resource_id', '=', ref)
    .execute();
}

before(async () => {
  const config = loadAppConfig();
  banco = createDb(config.databaseUrl);
  db = banco.db;
  const ids = criarIdGenerator(() => systemClock.now());

  // AS DUAS CONTAS DO PAINEL precisam existir: `attended_by_admin_id` tem FK
  // para `admin_accounts`, e o nome de quem atendeu sai do `left join` nela.
  const criarConta = async (nome: string): Promise<AtorAdministrativo> => {
    const id = ids.uuidv7();
    await db
      .insertInto('admin_accounts')
      .values({
        id,
        email: `operadora-${randomUUID().slice(0, 8)}@exemplo.invalid`,
        display_name: nome,
        role: 'admin',
        password_phc: '$pbkdf2-sha512$i=1$YWFhYWFhYWFhYWFhYWFhYQ$YWFhYQ',
        password_updated_at: new Date(),
      })
      .execute();
    contas.push(id);
    return {
      adminAccountId: id as AdminAccountId,
      ip: undefined,
      correlationId: randomUUID(),
      sessao: 'aaaaaaaa',
    };
  };
  rita = await criarConta('Rita da Operacao');
  joana = await criarConta('Joana da Operacao');

  // A ESCRITA AUDITADA DE VERDADE, a mesma de `src/bin/api.ts`: a marcacao e o
  // evento da trilha na MESMA transacao. E ela que faz o `throw` de "nada
  // mudou" desfazer a transacao em vez de comitar.
  recados = criarRecadosDoSite(
    db,
    ids,
    criarEscritaAuditada({
      db,
      trilha: criarTrilhaTransacional({ ids, clock: systemClock, ipHmacKey: config.ipHmacKey }),
    }),
  );
});

after(async () => {
  if (banco === undefined) return;
  // Os recados ANTES das contas: a FK de `attended_by_admin_id` e `NO ACTION`.
  if (contatosGravados.length > 0) {
    await db.deleteFrom('site_contact_messages').where('ref', 'in', contatosGravados).execute();
  }
  if (interessesGravados.length > 0) {
    await db.deleteFrom('site_establishment_interest').where('ref', 'in', interessesGravados).execute();
  }
  for (const id of contas) {
    await db.deleteFrom('admin_accounts').where('id', '=', id).execute();
  }
  await banco.close();
});

void describe('o formulario de contato do site, contra Postgres', () => {
  void it('GRAVA: o recibo traz `ref` opaco e o instante recebido, e a linha tem o que foi escrito', async () => {
    const agora = proximoInstante();
    const recibo = await recados.registrarContato(
      {
        motivo: 'privacy_data',
        nome: 'Pessoa de Teste',
        email: 'pessoa-grava@exemplo.invalid',
        mensagem: 'Quero saber o que voces guardam.',
      },
      agora,
    );
    contatosGravados.push(recibo.ref);

    assert.match(
      recibo.ref,
      FORMA_DO_REF,
      'REPROVA: o `ref` do recibo nao tem 22 simbolos base64url. E ele que sai para o ' +
        'painel e para quem preencheu; o `id` e UUIDv7 e nunca sai (SEC-001/SEC-002).',
    );
    assert.equal(recibo.criadoEm, agora, 'REPROVA: o instante do recibo nao e o que o servico entregou.');

    const linha = await db
      .selectFrom('site_contact_messages')
      .selectAll()
      .where('ref', '=', recibo.ref)
      .executeTakeFirst();
    assert.ok(linha !== undefined, 'REPROVA: o recibo saiu e a linha nao esta na tabela.');
    assert.match(linha.id, FORMA_DO_UUID_V7, 'REPROVA: o `id` nao e UUIDv7.');
    assert.notEqual(linha.id, recibo.ref);
    assert.deepEqual(
      {
        reason: linha.reason,
        name: linha.name,
        email: linha.email,
        message: linha.message,
        created_at: linha.created_at.getTime(),
        attended_at: linha.attended_at,
        attended_by_admin_id: linha.attended_by_admin_id,
      },
      {
        reason: 'privacy_data',
        name: 'Pessoa de Teste',
        email: 'pessoa-grava@exemplo.invalid',
        message: 'Quero saber o que voces guardam.',
        created_at: agora,
        attended_at: null,
        attended_by_admin_id: null,
      },
      'REPROVA: a linha gravada nao e o recado mandado, ou nasceu ja atendida. ' +
        '`created_at` e o instante RECEBIDO, e nao o `now()` do banco: e dele que o ' +
        'prazo de apagamento conta.',
    );
  });

  void it('dois recados do mesmo e-mail tem `ref` diferentes', async () => {
    const marca = randomUUID().slice(0, 8);
    const primeiro = await gravarContato(contato(marca));
    const segundo = await gravarContato(contato(marca));

    assert.notEqual(
      primeiro,
      segundo,
      'REPROVA: dois recados sairam com o mesmo `ref`. Ele e por recado e nao por ' +
        'pessoa; `ref` derivado do e-mail deixaria o painel ligar recados entre si.',
    );
  });

  void it('A FILA LE: a mais nova primeiro, com os campos da porta e sem os do atendimento', async () => {
    const marca = randomUUID().slice(0, 8);
    const instanteDaPrimeira = proximoInstante();
    const primeira = await gravarContato(contato(marca, { mensagem: 'Mandada antes.' }), instanteDaPrimeira);
    const segunda = await gravarContato(contato(marca, { mensagem: 'Mandada depois.' }));

    const pagina = await recados.listarContatos('open', undefined, 1, 2);

    assert.deepEqual(
      pagina.itens.map((i) => i.ref),
      [segunda, primeira],
      'REPROVA: a fila nao veio da mais nova para a mais velha. Trocar ' +
        "`orderBy('c.created_at', 'desc')` por `'asc'` poe o que chegou hoje no fim de " +
        'uma lista que ninguem rola ate o fim.',
    );
    assert.deepEqual(
      pagina.itens[1],
      {
        ref: primeira,
        motivo: 'collar_tag',
        nome: `Pessoa de Teste ${marca}`,
        email: `pessoa-${marca}@exemplo.invalid`,
        mensagem: 'Mandada antes.',
        criadoEm: instanteDaPrimeira,
      },
      'REPROVA: a linha ABERTA nao e o recado gravado, ou carrega campo de ' +
        'atendimento. `atendidoEm` e `atendidoPor` so existem depois de alguem marcar.',
    );
  });

  void it('A FILA PAGINA: a pagina 2 continua de onde a 1 parou, sem repetir linha', async () => {
    const marca = randomUUID().slice(0, 8);
    const refs: string[] = [];
    for (let i = 1; i <= 3; i += 1) refs.push(await gravarContato(contato(marca, { mensagem: `Texto ${String(i)}.` })));

    const primeira = await recados.listarContatos('open', undefined, 1, 2);
    const segunda = await recados.listarContatos('open', undefined, 2, 2);

    assert.deepEqual(
      primeira.itens.map((i) => i.ref),
      [refs[2], refs[1]],
      'REPROVA: `limit` nao recortou a pagina 1 nas duas mais novas.',
    );
    assert.equal(
      segunda.itens[0]?.ref,
      refs[0],
      'REPROVA: a pagina 2 nao comeca na terceira linha. Sem `offset`, o painel ' +
        'desenharia a mesma pagina para sempre e a fila teria fundo falso.',
    );
  });

  void it('O FILTRO POR MOTIVO recorta a lista e o `total`, e NAO recorta `abertas`', async () => {
    const marca = randomUUID().slice(0, 8);
    const doAcesso = await gravarContato(contato(marca, { motivo: 'account_access' }));
    await gravarContato(contato(marca, { motivo: 'found_pet' }));

    // `account_access` so e gravado por este caso em toda a suite, entao o
    // `total` do filtro e EXATO sem depender de mais nada.
    const { direto, medido } = await emSilencio('site_contact_messages', () =>
      recados.listarContatos('open', 'account_access', 1, 50),
    );

    assert.deepEqual(
      medido.itens.map((i) => i.ref),
      [doAcesso],
      'REPROVA: o filtro por motivo deixou passar recado de outro motivo.',
    );
    assert.equal(medido.total, 1, 'REPROVA: `total` nao seguiu o filtro por motivo.');
    assert.equal(
      medido.abertas,
      direto.abertas,
      'REPROVA: `abertas` seguiu o filtro. Ele e o numero do menu e responde "quanto ' +
        'trabalho esta esperando", de TODOS os motivos.',
    );
    assert.ok(medido.abertas >= 2, 'a bancada gravou dois abertos; `abertas` nao pode ser menor');
  });

  void it('`total` conta a FILA do recorte e nao a pagina; `abertas` nao muda com a aba', async () => {
    const marca = randomUUID().slice(0, 8);
    for (let i = 0; i < 2; i += 1) await gravarContato(contato(marca));
    const atendido = await gravarContato(contato(marca));
    await recados.marcarContatoAtendido(rita, atendido, proximoInstante());

    const abertas = await emSilencio('site_contact_messages', () =>
      recados.listarContatos('open', undefined, 1, 1),
    );
    assert.equal(abertas.medido.itens.length, 1);
    assert.equal(
      abertas.medido.total,
      abertas.direto.abertas,
      'REPROVA: o `total` da aba aberta nao e a contagem das abertas. Contar a pagina ' +
        'em vez de perguntar ao banco faz o painel desenhar UMA pagina.',
    );

    const atendidas = await emSilencio('site_contact_messages', () =>
      recados.listarContatos('attended', undefined, 1, 1),
    );
    assert.equal(
      atendidas.medido.total,
      atendidas.direto.atendidas,
      'REPROVA: o `total` da aba das atendidas nao e a contagem das atendidas.',
    );
    assert.equal(
      atendidas.medido.abertas,
      atendidas.direto.abertas,
      'REPROVA: na aba das atendidas, `abertas` deixou de contar as abertas. Com o ' +
        'filtro da aba aplicado nos dois, o menu anunciaria o numero errado toda vez ' +
        'que alguem abrisse a aba dos atendidos.',
    );
    assert.ok(atendidas.direto.abertas >= 2 && atendidas.direto.atendidas >= 1);
  });

  void it('ATENDER: muda de aba, NAO sai da tabela, e guarda quando e quem', async () => {
    const marca = randomUUID().slice(0, 8);
    const instanteDoRecado = proximoInstante();
    const ref = await gravarContato(contato(marca), instanteDoRecado);
    const quando = proximoInstante();

    const marcado = await recados.marcarContatoAtendido(rita, ref, quando);

    assert.deepEqual(
      marcado,
      {
        ref,
        motivo: 'collar_tag',
        nome: `Pessoa de Teste ${marca}`,
        email: `pessoa-${marca}@exemplo.invalid`,
        mensagem: `Recado de teste ${marca}.`,
        criadoEm: instanteDoRecado,
        atendidoEm: quando,
        atendidoPor: 'Rita da Operacao',
      },
      'REPROVA: a marcacao nao devolveu a linha ja atendida, com o instante recebido ' +
        'e o NOME de quem marcou. O painel nao le a trilha: a coluna e o unico lugar ' +
        'onde a autoria aparece para quem opera.',
    );

    const linha = await db
      .selectFrom('site_contact_messages')
      .select(['attended_at', 'attended_by_admin_id'])
      .where('ref', '=', ref)
      .executeTakeFirst();
    assert.equal(linha?.attended_at?.getTime(), quando);
    assert.equal(linha?.attended_by_admin_id, rita.adminAccountId);

    const abertas = await recados.listarContatos('open', undefined, 1, 100);
    assert.ok(
      !abertas.itens.some((i) => i.ref === ref),
      'REPROVA: o recado atendido continua na aba aberta.',
    );
    const atendidas = await recados.listarContatos('attended', undefined, 1, 100);
    assert.deepEqual(
      atendidas.itens.find((i) => i.ref === ref),
      marcado,
      'REPROVA: o recado atendido sumiu das duas abas, ou a aba das atendidas o le ' +
        'diferente do que a marcacao devolveu. Marcar e MUDANCA DE ESTADO, nunca `DELETE`.',
    );
  });

  void it('ATENDER grava na TRILHA, na mesma transacao, com o ator do painel', async () => {
    const ref = await gravarContato(contato(randomUUID().slice(0, 8)));

    await recados.marcarContatoAtendido(rita, ref, proximoInstante());

    assert.deepEqual(
      await eventosDaTrilha('admin.site_contact_message.attended', ref),
      [
        {
          action: 'admin.site_contact_message.attended',
          resource_kind: 'site_contact_message',
          resource_id: ref,
          actor_kind: 'admin',
          actor_admin_id: rita.adminAccountId,
          before: { status: 'open' },
          after: { status: 'attended' },
        },
      ],
      'REPROVA: a marcacao mudou a coluna e a trilha nao tem UMA linha para este ref, ' +
        'com o ator do painel e a transicao aberta -> atendida.',
    );
  });

  void it('ATENDER DE NOVO nao troca quem nem quando, e NAO grava segundo evento', async () => {
    const ref = await gravarContato(contato(randomUUID().slice(0, 8)));
    const quando = proximoInstante();
    const primeira = await recados.marcarContatoAtendido(rita, ref, quando);

    const segunda = await recados.marcarContatoAtendido(joana, ref, proximoInstante());

    assert.deepEqual(
      segunda,
      primeira,
      'REPROVA: a segunda marcacao mudou a linha. Duas operadoras na mesma fila e uso ' +
        'normal; sobrepor a autoria faria a segunda apagar o registro da primeira. ' +
        "Tirar o `.where('attended_at', 'is', null)` do `UPDATE` produz isto.",
    );
    assert.equal(segunda?.atendidoEm, quando);
    assert.equal(segunda?.atendidoPor, 'Rita da Operacao');
    assert.equal(
      (await eventosDaTrilha('admin.site_contact_message.attended', ref)).length,
      1,
      'REPROVA: a marcacao que nao mudou nada gravou evento na trilha. A transacao ' +
        'tem de VOLTAR ATRAS: trocar o `throw new NadaMudou` por `return` comita um ' +
        'evento de transicao que nao aconteceu.',
    );
  });

  void it('ATENDER um `ref` que nao existe devolve `undefined` e nao grava nada', async () => {
    const inexistente = `ZZ${randomUUID().replaceAll('-', '').slice(0, 20)}`;
    assert.match(inexistente, FORMA_DO_REF);

    const marcado = await recados.marcarContatoAtendido(rita, inexistente, proximoInstante());

    assert.equal(marcado, undefined, 'REPROVA: a marcacao de um ref inexistente devolveu linha.');
    assert.equal((await eventosDaTrilha('admin.site_contact_message.attended', inexistente)).length, 0);
  });

  void it('ATENDER um contato com o `ref` de um PEDIDO nao acha nada: as tabelas nao se cruzam', async () => {
    const refDoPedido = await gravarInteresse(interesse(randomUUID().slice(0, 8)));

    const marcado = await recados.marcarContatoAtendido(rita, refDoPedido, proximoInstante());

    assert.equal(marcado, undefined);
    const pedido = await db
      .selectFrom('site_establishment_interest')
      .select('attended_at')
      .where('ref', '=', refDoPedido)
      .executeTakeFirst();
    assert.equal(pedido?.attended_at, null, 'REPROVA: atender contato marcou um pedido de estabelecimento.');
  });
});

void describe('o "quero cadastrar meu negocio" do site, contra Postgres', () => {
  void it('GRAVA o minimo: os opcionais ausentes viram NULL, e a fila os le como AUSENTES', async () => {
    const marca = randomUUID().slice(0, 8);
    const agora = proximoInstante();
    const recibo = await recados.registrarInteresse(interesse(marca), agora);
    interessesGravados.push(recibo.ref);

    assert.match(recibo.ref, FORMA_DO_REF);
    assert.equal(recibo.criadoEm, agora);

    const linha = await db
      .selectFrom('site_establishment_interest')
      .select(['id', 'neighborhood', 'postal_code', 'note', 'attended_at', 'created_at'])
      .where('ref', '=', recibo.ref)
      .executeTakeFirst();
    assert.ok(linha !== undefined, 'REPROVA: o recibo saiu e o pedido nao esta na tabela.');
    assert.match(linha.id, FORMA_DO_UUID_V7);
    assert.deepEqual(
      {
        neighborhood: linha.neighborhood,
        postal_code: linha.postal_code,
        note: linha.note,
        attended_at: linha.attended_at,
        created_at: linha.created_at.getTime(),
      },
      { neighborhood: null, postal_code: null, note: null, attended_at: null, created_at: agora },
      'REPROVA: opcional ausente nao virou NULL, ou `created_at` nao e o instante recebido.',
    );

    const pagina = await recados.listarInteresses('open', 1, 1);
    assert.deepEqual(
      pagina.itens[0],
      {
        ref: recibo.ref,
        nome: `Clinica de Teste ${marca}`,
        atividade: 'clinic',
        tipoDeEntidade: 'professional',
        cidade: 'Cidade de Teste',
        uf: 'SP',
        contatoTipo: 'instagram',
        contatoValor: `@clinica.${marca}`,
        contatoEmail: `clinica-${marca}@exemplo.invalid`,
        criadoEm: agora,
      },
      'REPROVA: a fila nao le o pedido como ele foi gravado, ou devolve `bairro`, ' +
        '`cep` ou `recado` de um pedido que nao os tem. NULL no banco e chave AUSENTE ' +
        'na porta, e nao `null` nem texto vazio.',
    );
  });

  void it('GRAVA o completo: bairro, CEP, recado, site e organizacao voltam como foram', async () => {
    const marca = randomUUID().slice(0, 8);
    const completo = interesse(marca, {
      tipoDeEntidade: 'organization',
      atividade: 'hospital',
      bairro: 'Bairro de Teste',
      cep: '01001000',
      recado: 'Atendemos de segunda a sabado.',
      contatoTipo: 'website',
      contatoValor: `https://clinica-${marca}.exemplo.invalid`,
    });
    const agora = proximoInstante();
    const ref = await gravarInteresse(completo, agora);

    const pagina = await recados.listarInteresses('open', 1, 1);

    assert.deepEqual(
      pagina.itens[0],
      {
        ref,
        nome: completo.nome,
        atividade: 'hospital',
        tipoDeEntidade: 'organization',
        cidade: 'Cidade de Teste',
        uf: 'SP',
        bairro: 'Bairro de Teste',
        cep: '01001000',
        contatoTipo: 'website',
        contatoValor: `https://clinica-${marca}.exemplo.invalid`,
        contatoEmail: `clinica-${marca}@exemplo.invalid`,
        recado: 'Atendemos de segunda a sabado.',
        criadoEm: agora,
      },
      'REPROVA: algum campo do pedido nao fez a ida e a volta. Coluna trocada no ' +
        '`INSERT` ou no mapeamento da leitura aparece aqui.',
    );
  });

  void it('A FILA LE a mais nova primeiro, e PAGINA sem repetir linha', async () => {
    const marca = randomUUID().slice(0, 8);
    const refs: string[] = [];
    for (let i = 1; i <= 3; i += 1) refs.push(await gravarInteresse(interesse(`${marca}${String(i)}`)));

    const primeira = await recados.listarInteresses('open', 1, 2);
    const segunda = await recados.listarInteresses('open', 2, 2);

    assert.deepEqual(
      primeira.itens.map((i) => i.ref),
      [refs[2], refs[1]],
      'REPROVA: a pagina 1 nao sao os dois pedidos mais novos, do mais novo para o ' +
        'mais velho.',
    );
    assert.equal(segunda.itens[0]?.ref, refs[0], 'REPROVA: a pagina 2 nao continua de onde a 1 parou.');
  });

  void it('`total` conta a aba pedida e `abertas` conta as abertas, nas DUAS abas', async () => {
    const marca = randomUUID().slice(0, 8);
    for (let i = 0; i < 2; i += 1) await gravarInteresse(interesse(`${marca}${String(i)}`));
    const atendido = await gravarInteresse(interesse(`${marca}x`));
    await recados.marcarInteresseAtendido(rita, atendido, proximoInstante());

    const abertas = await emSilencio('site_establishment_interest', () =>
      recados.listarInteresses('open', 1, 1),
    );
    assert.equal(abertas.medido.itens.length, 1);
    assert.equal(abertas.medido.total, abertas.direto.abertas, 'REPROVA: o `total` da aba aberta nao e a contagem das abertas.');
    assert.equal(abertas.medido.abertas, abertas.direto.abertas);

    const atendidas = await emSilencio('site_establishment_interest', () =>
      recados.listarInteresses('attended', 1, 1),
    );
    assert.equal(
      atendidas.medido.total,
      atendidas.direto.atendidas,
      'REPROVA: o `total` da aba dos atendidos nao e a contagem dos atendidos.',
    );
    assert.equal(
      atendidas.medido.abertas,
      atendidas.direto.abertas,
      'REPROVA: na aba dos atendidos, `abertas` deixou de contar os abertos.',
    );
    assert.ok(atendidas.direto.abertas >= 2 && atendidas.direto.atendidas >= 1);
    assert.notEqual(
      atendidas.direto.abertas,
      atendidas.direto.atendidas,
      'a bancada precisa de contagens DIFERENTES nas duas abas, senao trocar uma pela outra passaria',
    );
  });

  void it('ATENDER: muda de aba, guarda quando e quem, e grava na TRILHA', async () => {
    const marca = randomUUID().slice(0, 8);
    const instanteDoPedido = proximoInstante();
    const ref = await gravarInteresse(interesse(marca, { bairro: 'Bairro de Teste' }), instanteDoPedido);
    const quando = proximoInstante();

    const marcado = await recados.marcarInteresseAtendido(joana, ref, quando);

    assert.deepEqual(marcado, {
      ref,
      nome: `Clinica de Teste ${marca}`,
      atividade: 'clinic',
      tipoDeEntidade: 'professional',
      cidade: 'Cidade de Teste',
      uf: 'SP',
      bairro: 'Bairro de Teste',
      contatoTipo: 'instagram',
      contatoValor: `@clinica.${marca}`,
      contatoEmail: `clinica-${marca}@exemplo.invalid`,
      criadoEm: instanteDoPedido,
      atendidoEm: quando,
      atendidoPor: 'Joana da Operacao',
    });

    const abertas = await recados.listarInteresses('open', 1, 100);
    assert.ok(!abertas.itens.some((i) => i.ref === ref), 'REPROVA: o pedido atendido continua na aba aberta.');
    const atendidas = await recados.listarInteresses('attended', 1, 100);
    assert.deepEqual(
      atendidas.itens.find((i) => i.ref === ref),
      marcado,
      'REPROVA: o pedido atendido sumiu das duas abas. Marcar e MUDANCA DE ESTADO.',
    );

    assert.deepEqual(
      await eventosDaTrilha('admin.site_establishment_interest.attended', ref),
      [
        {
          action: 'admin.site_establishment_interest.attended',
          resource_kind: 'site_establishment_interest',
          resource_id: ref,
          actor_kind: 'admin',
          actor_admin_id: joana.adminAccountId,
          before: { status: 'open' },
          after: { status: 'attended' },
        },
      ],
      'REPROVA: a trilha nao tem UMA linha desta marcacao, com a acao do PEDIDO (e ' +
        'nao a do contato) e o ator do painel.',
    );
  });

  void it('ATENDER DE NOVO nao troca quem nem quando, e NAO grava segundo evento', async () => {
    const ref = await gravarInteresse(interesse(randomUUID().slice(0, 8)));
    const quando = proximoInstante();
    const primeira = await recados.marcarInteresseAtendido(joana, ref, quando);

    const segunda = await recados.marcarInteresseAtendido(rita, ref, proximoInstante());

    assert.deepEqual(segunda, primeira, 'REPROVA: a segunda marcacao mudou o pedido.');
    assert.equal(segunda?.atendidoEm, quando);
    assert.equal(segunda?.atendidoPor, 'Joana da Operacao');
    assert.equal(
      (await eventosDaTrilha('admin.site_establishment_interest.attended', ref)).length,
      1,
      'REPROVA: a marcacao que nao mudou nada gravou evento. A transacao tem de voltar atras.',
    );
  });

  void it('ATENDER um `ref` que nao existe devolve `undefined` e nao grava nada', async () => {
    const inexistente = `ZZ${randomUUID().replaceAll('-', '').slice(0, 20)}`;

    const marcado = await recados.marcarInteresseAtendido(rita, inexistente, proximoInstante());

    assert.equal(marcado, undefined);
    assert.equal(
      (await eventosDaTrilha('admin.site_establishment_interest.attended', inexistente)).length,
      0,
    );
  });
});

void describe('o apagamento por prazo dos recados do site (ADR-0034)', () => {
  /**
   * O corte, em 2001. Cada caso usa uma janela propria, um dia ANTES da
   * anterior, e a direcao importa: os casos deixam linha vencida na OUTRA
   * tabela de proposito (para provar que um expurgo nao alcanca a tabela do
   * outro), e um corte mais novo no caso seguinte apagaria essa sobra e
   * contaria a mais. Andando para tras, toda sobra fica DEPOIS do corte novo.
   */
  let janela = 0;
  function proximoCorte(): number {
    janela += 1;
    return PASSADO - janela * 24 * 60 * UM_MINUTO;
  }

  void it('CONTATOS: apaga o que e ANTERIOR ao corte, poupa o que esta no corte, e conta', async () => {
    const corte = proximoCorte();
    const marca = randomUUID().slice(0, 8);
    const vencido = await gravarContato(contato(marca), (corte - 1) as Instant);
    const outroVencido = await gravarContato(contato(marca), (corte - UM_MINUTO) as Instant);
    const noCorte = await gravarContato(contato(marca), corte as Instant);
    const recente = await gravarContato(contato(marca));
    // Um PEDIDO vencido pelo mesmo corte: o expurgo de contatos nao e dele.
    const pedidoVencido = await gravarInteresse(interesse(marca), (corte - 1) as Instant);

    const apagados = await recados.expurgarContatosVencidos(new Date(corte));

    assert.equal(
      apagados,
      2,
      'REPROVA: o expurgo nao devolveu o numero de linhas que apagou. O worker so ' +
        'registra o apagamento quando o numero e maior que zero.',
    );
    const restantes = await db
      .selectFrom('site_contact_messages')
      .select('ref')
      .where('ref', 'in', [vencido, outroVencido, noCorte, recente])
      .execute();
    assert.deepEqual(
      restantes.map((l) => l.ref).sort(),
      [noCorte, recente].sort(),
      'REPROVA: o expurgo nao apagou exatamente o que e ANTERIOR ao corte. A linha ' +
        "criada no instante do corte fica: a comparacao e `<`, e trocar por `<=` a " +
        'apaga um instante antes do prazo. Trocar por `>` apaga a fila viva.',
    );
    const pedido = await db
      .selectFrom('site_establishment_interest')
      .select('ref')
      .where('ref', '=', pedidoVencido)
      .executeTakeFirst();
    assert.ok(pedido !== undefined, 'REPROVA: o expurgo de CONTATOS apagou um pedido de estabelecimento.');
  });

  void it('PEDIDOS: apaga o que e ANTERIOR ao corte, poupa o que esta no corte, e conta', async () => {
    const corte = proximoCorte();
    const marca = randomUUID().slice(0, 8);
    const vencido = await gravarInteresse(interesse(`${marca}a`), (corte - 1) as Instant);
    const noCorte = await gravarInteresse(interesse(`${marca}b`), corte as Instant);
    const recente = await gravarInteresse(interesse(`${marca}c`));
    const contatoVencido = await gravarContato(contato(marca), (corte - 1) as Instant);

    const apagados = await recados.expurgarInteressesVencidos(new Date(corte));

    assert.equal(apagados, 1);
    const restantes = await db
      .selectFrom('site_establishment_interest')
      .select('ref')
      .where('ref', 'in', [vencido, noCorte, recente])
      .execute();
    assert.deepEqual(
      restantes.map((l) => l.ref).sort(),
      [noCorte, recente].sort(),
      'REPROVA: o expurgo de pedidos nao apagou exatamente o que e anterior ao corte.',
    );
    const contatoQueFica = await db
      .selectFrom('site_contact_messages')
      .select('ref')
      .where('ref', '=', contatoVencido)
      .executeTakeFirst();
    assert.ok(contatoQueFica !== undefined, 'REPROVA: o expurgo de PEDIDOS apagou um recado de contato.');
  });

  void it('O ATENDIDO TAMBEM VENCE: o prazo conta da chegada, e nao do atendimento', async () => {
    const corte = proximoCorte();
    const ref = await gravarContato(contato(randomUUID().slice(0, 8)), (corte - 1) as Instant);
    await recados.marcarContatoAtendido(rita, ref, proximoInstante());

    const apagados = await recados.expurgarContatosVencidos(new Date(corte));

    assert.equal(
      apagados,
      1,
      'REPROVA: o recado atendido sobreviveu ao prazo. O nome e o e-mail de quem ' +
        'escreveu continuam na linha depois do atendimento, e e por eles que o prazo existe.',
    );
  });

  void it('AS FUNCOES SOLTAS, que o worker chama sem o repositorio: zero quando nada venceu', async () => {
    const corte = proximoCorte();
    const marca = randomUUID().slice(0, 8);
    const refDoContato = await gravarContato(contato(marca), corte as Instant);
    const refDoPedido = await gravarInteresse(interesse(marca), corte as Instant);

    assert.equal(
      await expurgarContatosDoSiteVencidos(db, new Date(corte)),
      0,
      'REPROVA: o expurgo de contatos contou linha sem nada vencido. O numero tem de ' +
        'ser um `number` zero, e nao `0n` nem `NaN`: o worker o compara com `> 0`.',
    );
    assert.equal(await expurgarInteressesDoSiteVencidos(db, new Date(corte)), 0);

    assert.equal(await expurgarContatosDoSiteVencidos(db, new Date(corte + 1)), 1);
    assert.equal(await expurgarInteressesDoSiteVencidos(db, new Date(corte + 1)), 1);

    const sobrou = await db
      .selectFrom('site_contact_messages')
      .select('ref')
      .where('ref', '=', refDoContato)
      .executeTakeFirst();
    const sobrouPedido = await db
      .selectFrom('site_establishment_interest')
      .select('ref')
      .where('ref', '=', refDoPedido)
      .executeTakeFirst();
    assert.equal(sobrou, undefined);
    assert.equal(sobrouPedido, undefined);
  });
});
