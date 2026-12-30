/**
 * **A escrita administrativa da `Loja` contra Postgres de verdade** (BICHUS-266
 * e BICHUS-267; ADR-0027 itens 8 e 14).
 *
 * O caso de uso roda com o repositorio Kysely e a trilha transacional reais. O
 * que so o banco responde, e que o dublê de `catalogo-administrativo.test.ts`
 * so imita:
 *
 * - **a linha de trilha e gravada na mesma transacao**, com o `id` interno,
 *   e some junto quando a escrita e desfeita;
 * - **a versao no `WHERE`**: duas edicoes com o mesmo `If-Match` em paralelo, e
 *   exatamente uma passa;
 * - **o `slug` ocupado vem do indice unico** e vira 409;
 * - **`published_at` nao e reescrito** (`coalesce` no `UPDATE`);
 * - **o rascunho nao aparece na vitrine publica**, e o publicado aparece;
 * - **o preco consultado ha 31 dias NAO aparece em `GET /v1/store/items`**, e
 *   aparece no painel com `valid_until`. Esta e a isca do briefing, pela rota
 *   publica de verdade.
 *
 * As rotas `/v1/admin/store/...` (guarda, CSRF, reautenticacao, corpo fechado)
 * sao provadas em `escrita-da-loja-pelo-http.test.ts`, que depende da sessao
 * administrativa.
 *
 * ## Este arquivo REPROVA quando nao consegue verificar
 *
 * Sem banco, falha ruidosa. Sem nenhuma linha de trilha encontrada onde se
 * esperava uma, falha nomeando a operacao.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';

import { loadAppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type Db } from '../../src/shared/db/pool.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import type { AbsoluteUrl, AdminAccountId, Instant } from '../../src/shared/types/brands.js';
import { chaveDoOriginalDeCatalogo } from '../../src/modules/media/domain/chave-de-objeto.js';
import type { Clock } from '../../src/shared/time/clock.js';
import { criarServidor } from '../../src/shared/http/server.js';
import { tetoDeTeste } from '../../src/shared/http/teto-de-teste.js';
import { escoparRotas, type RegistradorDeRotas } from '../../src/shared/http/registrar-rota.js';
import { criarTrilhaTransacional } from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import type { TrilhaTransacional } from '../../src/modules/audit/ports/audit-log.js';
import { registroDeImagemDeCatalogo } from '../../src/modules/media/adapters/persistence/kysely-imagem-de-catalogo.js';
import type { PreparadorDeEnvioDeCatalogo } from '../../src/modules/media/ports/imagem-de-catalogo.js';
import { criarCatalogoAdministrativoRepository } from '../../src/modules/store/adapters/persistence/kysely-catalogo-administrativo.js';
import { criarStoreRepository } from '../../src/modules/store/adapters/persistence/kysely-store-repository.js';
import { criarTaxonomiaDaVitrineRepository } from '../../src/modules/store/adapters/persistence/kysely-taxonomia-da-vitrine.js';
import { registrarRotasDaVitrine } from '../../src/modules/store/adapters/http/store-routes.js';
import {
  CatalogoAdministrativo,
  type Autor,
} from '../../src/modules/store/application/catalogo-administrativo.js';
import { AppError } from '../../src/shared/http/errors.js';

const DIA = 86_400_000;

/** O relogio desta suite: hoje, e movel para frente nos casos de vencimento. */
let deslocamento = 0;
const relogio: Clock = { now: () => (Date.now() + deslocamento) as Instant };

let banco: { db: Db; close: () => Promise<void> };
let app: RegistradorDeRotas;
let base: string;
let autor: Autor;
const parceirosCriados: string[] = [];

function sufixo(): string {
  return randomUUID().slice(0, 8);
}

function catalogo(trilha: TrilhaTransacional): CatalogoAdministrativo {
  const ids = criarIdGenerator(() => relogio.now());
  // A assinatura e do armazenamento, que esta suite nao sobe: a politica volta
  // fixa, e a chave e a de verdade (128 bits, prefixo do catalogo).
  const preparador: PreparadorDeEnvioDeCatalogo = {
    preparar: (contentType) =>
      Promise.resolve({
        uploadId: ids.uuidv7(),
        chave: chaveDoOriginalDeCatalogo(ids.random128()),
        contentType,
        maxBytes: 10 * 1024 * 1024,
        autorizacao: {
          metodo: 'POST',
          url: 'https://armazenamento.exemplo.invalid/envio' as AbsoluteUrl,
          campos: {},
          expiraEm: new Date(relogio.now() + 600_000),
          maxBytes: 10 * 1024 * 1024,
        },
      }),
  };
  return new CatalogoAdministrativo({
    repositorio: criarCatalogoAdministrativoRepository({
      db: banco.db,
      trilha,
      imagens: registroDeImagemDeCatalogo,
    }),
    envios: preparador,
    ids,
    clock: relogio,
    urlDeMidia: (chave) => `https://midia.exemplo.invalid/${chave}`,
  });
}

let loja: CatalogoAdministrativo;

/** A foto de pet do app, semeada so para a isca de T9 (e limpa no `after`). */
let fotoDePet: { tutor: string; pet: string; intencao: string } | undefined;

async function trilhaDe(
  resourceId: string,
): Promise<{ action: string; metadata: unknown; actorKind: string; actorAdminId: string | null; actorUserId: string | null }[]> {
  const linhas = await banco.db
    .selectFrom('audit.events')
    .select(['action', 'metadata', 'actor_kind', 'actor_admin_id', 'actor_user_id'])
    .where('resource_id', '=', resourceId)
    .orderBy('occurred_at', 'asc')
    .execute();
  return linhas.map((l) => ({
    action: l.action,
    metadata: l.metadata,
    actorKind: l.actor_kind,
    actorAdminId: l.actor_admin_id,
    actorUserId: l.actor_user_id,
  }));
}

async function idDoItem(slug: string): Promise<string> {
  const l = await banco.db.selectFrom('store_items').select('id').where('slug', '=', slug).executeTakeFirstOrThrow();
  return l.id;
}

async function idDoParceiro(slug: string): Promise<string> {
  const l = await banco.db
    .selectFrom('store_partners')
    .select('id')
    .where('slug', '=', slug)
    .executeTakeFirstOrThrow();
  return l.id;
}

async function novoParceiro(): Promise<{ slug: string; host: string; etag: string }> {
  const slug = `bo-p-${sufixo()}`;
  const host = `${slug}.exemplo.com.br`;
  const criado = await loja.criarParceiro(autor, { slug, name: `Parceiro ${slug}`, site_url: `https://${host}` });
  parceirosCriados.push(slug);
  return { slug, host, etag: criado.etag };
}

interface ItemPublico {
  slug: string;
  price_amount: number | null;
  price_status: string;
  image_url: string | null;
  image_alt_text: string | null;
  species: string[];
  tags: { slug: string; label: string }[];
}

async function vitrinePublica(q: string, extra = ''): Promise<ItemPublico[]> {
  const resposta = await fetch(`${base}/v1/store/items?q=${encodeURIComponent(q)}&limit=20${extra}`);
  assert.equal(resposta.status, 200, await resposta.clone().text());
  const corpo = (await resposta.json()) as { items: ItemPublico[] };
  return corpo.items;
}

async function detalhePublico(slug: string): Promise<{ status: number; corpo: Record<string, unknown> }> {
  const resposta = await fetch(`${base}/v1/store/items/${slug}`);
  return { status: resposta.status, corpo: (await resposta.json()) as Record<string, unknown> };
}

async function envioDeItem(): Promise<string> {
  const r = await loja.autorizarEnvioDeCatalogo(autor, {
    purpose: 'store_item',
    content_type: 'image/webp',
    byte_size: 1000,
  });
  return r.uploadId;
}

/** O que o worker faria: a derivada no bucket publico e `ready`. Aqui, so o estado. */
async function marcarPronta(uploadId: string, chave: string): Promise<void> {
  await sql`
    update catalog_images set status = 'ready', public_key = ${chave}
     where upload_intent_id = ${uploadId}::uuid
  `.execute(banco.db);
}

before(async () => {
  const config = loadAppConfig();
  banco = createDb(config.databaseUrl);
  const ids = criarIdGenerator(() => relogio.now());

  // A conta do painel, em `admin_accounts` (ADR-0027 item 20): nada de `users`.
  // O hash e de teste e nunca confere com senha nenhuma.
  const adminAccountId = ids.uuidv7() as AdminAccountId;
  await banco.db.insertInto('admin_accounts').values({
    id: adminAccountId,
    email: `bo-loja-${sufixo()}@exemplo.invalid`,
    display_name: 'Operacao',
    password_phc: '$pbkdf2-sha512$i=1$c2Fs$aGFzaA',
    password_updated_at: new Date(),
  }).execute();
  autor = { adminAccountId, sessao: 'a1b2c3d4e5f60718', ip: '203.0.113.7', correlationId: randomUUID() };

  loja = catalogo(criarTrilhaTransacional({ ids, clock: relogio, ipHmacKey: config.ipHmacKey }));

  app = criarServidor({
    problemBaseUrl: config.problemBaseUrl,
    isProduction: config.isProduction,
    teto: tetoDeTeste(),
  });
  await escoparRotas(app, '/v1', (escopo) => {
    registrarRotasDaVitrine(escopo, {
      vitrine: criarStoreRepository(banco.db, (chave) => `https://midia.exemplo.invalid/${chave}`),
      taxonomia: criarTaxonomiaDaVitrineRepository(banco.db),
      clock: relogio,
    });
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${String((app.server.address() as AddressInfo).port)}`;
});

after(async () => {
  if (app !== undefined) await app.close();
  if (banco !== undefined) {
    for (const slug of parceirosCriados) {
      const id = await banco.db.selectFrom('store_partners').select('id').where('slug', '=', slug).executeTakeFirst();
      if (id === undefined) continue;
      await banco.db.deleteFrom('store_items').where('partner_id', '=', id.id).execute();
      await banco.db.deleteFrom('store_partners').where('id', '=', id.id).execute();
    }
    // As imagens de teste saem antes das intencoes, para nao sobrarem linhas
    // orfas na pilha; a conta do painel sai por ultimo (nada a referencia).
    await sql`
      delete from catalog_images
       where upload_intent_id in (select id from catalog_upload_intents where admin_account_id = ${autor.adminAccountId}::uuid)
    `.execute(banco.db);
    await banco.db.deleteFrom('catalog_upload_intents').where('admin_account_id', '=', autor.adminAccountId).execute();
    await banco.db.deleteFrom('store_tags').where('label', 'like', 'Tg %').execute();
    if (fotoDePet !== undefined) {
      // ========================================================================
      // 21/10: A ORDEM DE CADEADOS ABAIXO NÃO RESOLVEU, E NÃO TINHA COMO
      // ========================================================================
      // O que está escrito depois desta cerca continua verdadeiro sobre as
      // tabelas e sobre a ordem — e continua **insuficiente**, e isso foi
      // medido: o `deadlock detected` (40P01) voltou em 4 de 9 reprovações de
      // uma execução de 21/10, com a assinatura idêntica, já com esta ordem de
      // pé.
      //
      // O motivo de não ter como: a ordem inversa não está em UM arquivo, está
      // em quase todos. Dois arquivos fazem DDL em tabela que o resto escreve
      // (`chave-estrangeira-contra-restricao` trava
      // `conversation_messages, users` em ACCESS EXCLUSIVE e derruba uma chave
      // estrangeira; `cadastros-separados` derruba a restrição de
      // `user_roles` e cria tabela que referencia `users`), e ACCESS
      // EXCLUSIVE conflita com TUDO — inclusive com quem só lê. Do outro lado
      // está o `delete from users` de limpeza de **42 dos 51 arquivos** (contado
      // em 21/10; 43 escrevem em `users`). Ordenar cadeado aqui conserta um par
      // de dezenas.
      //
      // O que resolveu foi tirar a simultaneidade: desde 21/10 a suíte roda
      // **um arquivo de cada vez** (`CONCORRENCIA_PADRAO` em
      // `infra/integracao/executar-suite.mjs`, que registra a medição). Sem
      // duas sessões não há ciclo, e a classe deixou de existir em vez de ficar
      // mais rara — rara é pior aqui, porque foi assim que uma reprovação
      // fantasma foi atribuída a uma mudança inocente.
      //
      // O `lock table` abaixo fica: ele não custa nada com um arquivo de cada
      // vez, e é a única coisa de pé se alguém voltar a subir a concorrência.
      // Mas quem voltar a ver 40P01 aqui **não deve** mexer na ordem de novo —
      // já se tentou duas vezes. Leia o cabeçalho de `CONCORRENCIA_PADRAO`.
      // ========================================================================
      //
      // ORDEM FIXA DE CADEADOS, e nao repeticao. O `delete from users` cascateia
      // para as filhas de `users` e toma o cadeado delas DEPOIS do de `users`
      // (pai -> filha). Dois arquivos que rodam em paralelo tomam na ordem
      // inversa (filha -> pai): `chave-estrangeira-contra-restricao` trava
      // `conversation_messages, users` e `cadastros-separados` altera
      // `user_roles` e depois insere em `users`. Era esse o ciclo do
      // `deadlock detected` intermitente desta limpeza (40P01, tres vezes).
      //
      // Numa transacao, as duas filhas disputadas sao travadas PRIMEIRO, na
      // ordem dos outros arquivos, e so depois `users`: quem segura uma filha
      // nunca espera por quem segura `users`, entao nao ha ciclo -- no maximo
      // uma espera curta pelo fim da transacao do outro. Erro de verdade sobe.
      const dados = fotoDePet;
      await banco.db.transaction().execute(async (trx) => {
        await sql`lock table conversation_messages, user_roles in row exclusive mode`.execute(trx);
        await trx.deleteFrom('upload_intents').where('id', '=', dados.intencao).execute();
        await trx.deleteFrom('pets').where('id', '=', dados.pet).execute();
        await trx.deleteFrom('users').where('id', '=', dados.tutor).execute();
      });
    }
    await sql`delete from audit.events where actor_admin_id = ${autor.adminAccountId}::uuid`.execute(banco.db).catch(() => undefined);
    await banco.db.deleteFrom('admin_accounts').where('id', '=', autor.adminAccountId).execute();
    await banco.close();
  }
});

void describe('a escrita administrativa da Loja, contra Postgres', () => {
  void it('ISCA (hml 05/10): If-Match com o sufixo da borda passa; versao velha com sufixo continua 412', async () => {
    const p = await novoParceiro();
    const slug = `bo-e-${sufixo()}`;
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: p.slug,
      title: 'Racao pela borda',
      summary: 'Racao seca.',
      category: 'food',
      species: ['dog'],
      target_url: `https://${p.host}/racao-borda`,
    });
    const sufixado = criado.etag.replace(/"$/, '-gzip"');
    const editado = await loja.alterarItem(autor, slug, sufixado, { summary: 'Racao seca, pela borda.' });
    const deNovo = await loja.alterarItem(autor, slug, editado.etag.replace(/"$/, '-zstd"'), { summary: 'De novo.' });
    assert.notEqual(deNovo.etag, editado.etag);
    const velha = await loja.alterarItem(autor, slug, sufixado, { summary: 'Nao deve gravar.' }).catch((e: unknown) => e);
    assert.ok(velha instanceof AppError && velha.problemType === 'precondition-failed', String(velha));
  });

  void it('ISCA: cada escrita grava UMA linha de trilha, pelo id interno, com a sessao', async () => {
    const p = await novoParceiro();
    const slug = `bo-i-${sufixo()}`;
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: p.slug,
      title: 'Racao para cao adulto',
      summary: 'Racao seca, porte medio.',
      category: 'food',
      species: ['dog'],
      target_url: `https://${p.host}/racao`,
    });
    const editado = await loja.alterarItem(autor, slug, criado.etag, { summary: 'Racao seca, 10 kg.' });
    const publicado = await loja.publicarItem(autor, slug, editado.etag);
    await loja.retirarItem(autor, slug, publicado.etag);

    const doItem = await trilhaDe(await idDoItem(slug));
    assert.deepEqual(
      doItem.map((e) => e.action),
      ['admin.store_item.created', 'admin.store_item.updated', 'admin.store_item.published', 'admin.store_item.retired'],
    );
    for (const e of doItem) {
      assert.deepEqual(e.metadata, { surface: 'admin', session: autor.sessao });
      // ADR-0027 20.7 fatia 6: a trilha do painel e `actor_kind = 'admin'`,
      // com o id em `actor_admin_id`, e nunca em `actor_user_id`.
      assert.equal(e.actorKind, 'admin');
      assert.equal(e.actorAdminId, autor.adminAccountId);
      assert.equal(e.actorUserId, null);
    }

    const doParceiro = await trilhaDe(await idDoParceiro(p.slug));
    assert.deepEqual(doParceiro.map((e) => e.action), ['admin.store_partner.created']);

    // O `slug` nunca e a chave da trilha: nenhuma linha aponta para ele.
    const peloSlug = await banco.db.selectFrom('audit.events').select('id').where('resource_id', '=', slug).execute();
    assert.equal(peloSlug.length, 0);
  });

  void it('ISCA: com a trilha falhando, o parceiro NAO e gravado', async () => {
    const quebrada: TrilhaTransacional = {
      recordIn: () => Promise.reject(new Error('trilha fora do ar')),
    };
    const slug = `bo-p-${sufixo()}`;
    await assert.rejects(
      () => catalogo(quebrada).criarParceiro(autor, { slug, name: 'Sem trilha', site_url: 'https://semtrilha.com.br' }),
      /trilha fora do ar/,
    );
    const linha = await banco.db.selectFrom('store_partners').select('id').where('slug', '=', slug).executeTakeFirst();
    assert.equal(linha, undefined, 'o parceiro ficou gravado sem linha de trilha');
  });

  void it('duas edicoes com o mesmo If-Match em paralelo: exatamente uma passa, a outra e 412', async () => {
    const p = await novoParceiro();
    const resultados = await Promise.allSettled([
      loja.alterarParceiro(autor, p.slug, p.etag, { name: 'Primeira edicao' }),
      loja.alterarParceiro(autor, p.slug, p.etag, { name: 'Segunda edicao' }),
    ]);
    const passaram = resultados.filter((r) => r.status === 'fulfilled');
    const recusadas = resultados.filter(
      (r) => r.status === 'rejected' && r.reason instanceof AppError && r.reason.problemType === 'precondition-failed',
    );
    assert.equal(passaram.length, 1);
    assert.equal(recusadas.length, 1);
    assert.equal((await trilhaDe(await idDoParceiro(p.slug))).length, 2, 'criado + UMA edicao');
  });

  void it('slug ocupado vem do indice unico e vira 409', async () => {
    const p = await novoParceiro();
    const erro = await loja
      .criarParceiro(autor, { slug: p.slug, name: 'Outro', site_url: 'https://outro.com.br' })
      .catch((e: unknown) => e);
    assert.ok(erro instanceof AppError && erro.problemType === 'slug-taken', String(erro));
  });

  void it('rascunho fica fora da vitrine publica; publicado aparece; published_at nao e reescrito', async () => {
    const p = await novoParceiro();
    const slug = `bo-i-${sufixo()}`;
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: p.slug,
      title: `Brinquedo ${slug}`,
      summary: 'Bola de borracha.',
      category: 'toy',
      species: ['dog'],
      target_url: `https://${p.host}/bola`,
    });
    assert.deepEqual(await vitrinePublica(slug), [], 'o rascunho apareceu no app');

    const pub = await loja.publicarItem(autor, slug, criado.etag);
    assert.deepEqual((await vitrinePublica(slug)).map((i) => i.slug), [slug]);

    const ret = await loja.retirarItem(autor, slug, pub.etag);
    assert.deepEqual(await vitrinePublica(slug), [], 'o retirado continuou no app');
    const repub = await loja.publicarItem(autor, slug, ret.etag);
    assert.equal(repub.recurso.published_at, pub.recurso.published_at);
  });

  void it('ISCA: preco consultado ha 31 dias NAO aparece em GET /v1/store/items; o painel o ve', async () => {
    const p = await novoParceiro();
    const slug = `bo-i-${sufixo()}`;
    const hoje = new Date(relogio.now()).toISOString().slice(0, 10);
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: p.slug,
      title: `Racao ${slug}`,
      summary: 'Racao seca.',
      category: 'food',
      species: ['dog'],
      target_url: `https://${p.host}/racao`,
      price: { amount: 18990, currency: 'BRL', checked_at: hoje },
    });
    await loja.publicarItem(autor, slug, criado.etag);

    // A isca negativa primeiro: consultado hoje, o valor APARECE. Sem ela, uma
    // vitrine que nunca mostrasse preco passaria no caso de baixo.
    const vigente = await vitrinePublica(slug);
    assert.equal(vigente[0]?.price_amount, 18990);
    assert.equal(vigente[0]?.price_status, 'vigente');

    // 31 dias depois, pela mesma rota publica.
    deslocamento = 31 * DIA;
    try {
      const vencido = await vitrinePublica(slug);
      assert.equal(vencido[0]?.price_status, 'vencido');
      assert.equal(vencido[0]?.price_amount, null, 'a rota publica entregou o valor vencido');

      const painel = await loja.lerItem(slug);
      assert.equal(painel.recurso.price_status, 'vencido');
      assert.equal(painel.recurso.price?.amount, 18990, 'o painel precisa do numero antigo');
      assert.equal(painel.recurso.price?.checked_at, hoje);

      const filtrado = await loja.listarItens({
        partnerSlug: p.slug,
        priceStatus: 'vencido',
        sort: 'validade',
        page: 1,
        limit: 50,
      });
      assert.deepEqual(filtrado.items.map((i) => i.slug), [slug]);
    } finally {
      deslocamento = 0;
    }
  });

  // O campo "Ordem na Selecao do Bichu" do painel (cliente, 30/12/2026): o
  // numero que o painel grava em `sort_order` e o que ordena a vitrine
  // `curadoria` do app, com o endereco como desempate. A isca negativa e a
  // ordem `nome`, que no mesmo recorte sai alfabetica: sem ela, uma vitrine que
  // ordenasse sempre pelo endereco passaria se as duas ordens coincidissem.
  void it('ORDEM NA SELECAO DO BICHU: sort_order gravado pelo painel ordena a vitrine curadoria', async () => {
    const p = await novoParceiro();
    const prefixo = `bo-ord-${sufixo()}`;
    const criar = async (letra: string, ordem: number): Promise<{ slug: string; etag: string }> => {
      const slug = `${prefixo}-${letra}`;
      const criado = await loja.criarItem(autor, {
        slug,
        partner_slug: p.slug,
        title: `Brinquedo ${slug}`,
        category: 'toy',
        species: ['dog'],
        target_url: `https://${p.host}/${letra}`,
        sort_order: ordem,
      });
      assert.equal(criado.recurso.sort_order, ordem);
      const pub = await loja.publicarItem(autor, slug, criado.etag);
      return { slug, etag: pub.etag };
    };
    const a = await criar('a', 30);
    const b = await criar('b', 10);
    const c = await criar('c', 20);

    const curadoria = async (): Promise<string[]> => (await vitrinePublica(prefixo, '&sort=curadoria')).map((i) => i.slug);
    assert.deepEqual(await curadoria(), [b.slug, c.slug, a.slug], 'a vitrine curadoria ignorou sort_order');
    assert.deepEqual(
      (await vitrinePublica(prefixo, '&sort=nome')).map((i) => i.slug),
      [a.slug, b.slug, c.slug],
    );

    // A edicao do painel troca a ordem, e a vitrine acompanha.
    const editado = await loja.alterarItem(autor, a.slug, a.etag, { sort_order: 5 });
    assert.equal(editado.recurso.sort_order, 5);
    assert.equal((await loja.lerItem(a.slug)).recurso.sort_order, 5);
    assert.deepEqual(await curadoria(), [a.slug, b.slug, c.slug]);

    // Empate: o endereco desempata.
    await loja.alterarItem(autor, c.slug, c.etag, { sort_order: 10 });
    assert.deepEqual(await curadoria(), [a.slug, b.slug, c.slug]);

    const painel = await loja.listarItens({ partnerSlug: p.slug, sort: 'curadoria', page: 1, limit: 50 });
    assert.deepEqual(
      painel.items.map((i) => [i.slug, i.sort_order]),
      [[a.slug, 5], [b.slug, 10], [c.slug, 10]],
    );
  });

  void it('o painel lista rascunho, publicado e retirado, e filtra por estado', async () => {
    const p = await novoParceiro();
    const mk = async (rotulo: string): Promise<{ slug: string; etag: string }> => {
      const slug = `bo-${rotulo}-${sufixo()}`;
      const r = await loja.criarItem(autor, {
        slug,
        partner_slug: p.slug,
        title: `Item ${rotulo}`,
        summary: 'Resumo.',
        category: 'bed',
        species: ['dog'],
        target_url: `https://${p.host}/${rotulo}`,
      });
      return { slug, etag: r.etag };
    };
    const rascunho = await mk('d');
    const publicado = await mk('p');
    const retirado = await mk('r');
    await loja.publicarItem(autor, publicado.slug, publicado.etag);
    const x = await loja.publicarItem(autor, retirado.slug, retirado.etag);
    await loja.retirarItem(autor, retirado.slug, x.etag);

    const estados = async (estado: 'draft' | 'published' | 'retired'): Promise<string[]> =>
      (
        await loja.listarItens({ partnerSlug: p.slug, publicationState: estado, sort: 'nome', page: 1, limit: 50 })
      ).items.map((i) => i.slug);
    assert.deepEqual(await estados('draft'), [rascunho.slug]);
    assert.deepEqual(await estados('published'), [publicado.slug]);
    assert.deepEqual(await estados('retired'), [retirado.slug]);

    const parceiro = await loja.lerParceiro(p.slug);
    assert.equal(parceiro.recurso.item_count, 3);
  });

  void it('ISCA: o detalhe publico responde o MESMO 404 para rascunho, retirado e inexistente', async () => {
    const p = await novoParceiro();
    const slug = `bo-d-${sufixo()}`;
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: p.slug,
      title: 'Cama para gato',
      summary: 'Cama redonda.',
      category: 'bed',
      species: ['cat'],
      target_url: `https://${p.host}/cama`,
    });
    const rascunho = await detalhePublico(slug);
    const pub = await loja.publicarItem(autor, slug, criado.etag);
    assert.equal((await detalhePublico(slug)).status, 200);
    await loja.retirarItem(autor, slug, pub.etag);
    const retirado = await detalhePublico(slug);
    const inexistente = await detalhePublico(`bo-x-${sufixo()}`);
    for (const r of [rascunho, retirado, inexistente]) assert.equal(r.status, 404);
    assert.equal(rascunho.corpo['type'], inexistente.corpo['type']);
    assert.equal(retirado.corpo['title'], inexistente.corpo['title']);
  });

  void it('galeria contra o banco: reordenar com unicidade DIFERIDA, e so imagem pronta chega ao app', async () => {
    const p = await novoParceiro();
    const slug = `bo-g-${sufixo()}`;
    const a = await envioDeItem();
    const b = await envioDeItem();
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: p.slug,
      title: `Racao ${slug}`,
      summary: 'Racao seca.',
      category: 'food',
      species: ['dog', 'cat'],
      target_url: `https://${p.host}/racao`,
      images: [
        { upload_id: a, alt_text: 'Saco de racao em pe' },
        { upload_id: b, alt_text: 'Tabela nutricional' },
      ],
    });
    const trabalhos = await banco.db
      .selectFrom('jobs')
      .select('payload')
      .where('kind', '=', 'media.process_catalog_image')
      .execute();
    assert.ok(trabalhos.length >= 2, 'a confirmacao nao enfileirou o processamento');

    // Reordenar troca as posicoes 0 e 1 na mesma transacao. Sem o DEFERRABLE,
    // o banco recusaria no meio (23505 em store_item_images_ordem_unica).
    const reordenado = await loja.alterarItem(autor, slug, criado.etag, {
      images: [
        { upload_id: b, alt_text: 'Tabela nutricional' },
        { upload_id: a, alt_text: 'Saco de racao em pe' },
      ],
    });
    assert.deepEqual(reordenado.recurso.images.map((i) => i.upload_id), [b, a]);
    await loja.publicarItem(autor, slug, reordenado.etag);

    // Nada pronto: a vitrine nao mostra imagem nenhuma.
    let [naLista] = await vitrinePublica(slug);
    assert.equal(naLista?.image_url, null, 'imagem em processamento chegou ao app');
    assert.deepEqual((await detalhePublico(slug)).corpo['images'], []);

    // So a de posicao 1 fica pronta: ela e a unica que aparece, e vira a principal.
    await marcarPronta(a, 'card/imagem-a.webp');
    [naLista] = await vitrinePublica(slug);
    assert.equal(naLista?.image_url, 'https://midia.exemplo.invalid/card/imagem-a.webp');
    assert.equal(naLista?.image_alt_text, 'Saco de racao em pe');
    assert.deepEqual(naLista?.species, ['dog', 'cat']);
    assert.deepEqual((await detalhePublico(slug)).corpo['images'], [
      { url: 'https://midia.exemplo.invalid/card/imagem-a.webp', alt_text: 'Saco de racao em pe' },
    ]);

    await marcarPronta(b, 'card/imagem-b.webp');
    const detalhe = await detalhePublico(slug);
    assert.deepEqual(
      (detalhe.corpo['images'] as { url: string }[]).map((i) => i.url),
      ['https://midia.exemplo.invalid/card/imagem-b.webp', 'https://midia.exemplo.invalid/card/imagem-a.webp'],
    );
  });

  void it('ISCA T9 contra o banco: envio de capa de encontro nao vira imagem de produto', async () => {
    const p = await novoParceiro();
    const capa = await loja.autorizarEnvioDeCatalogo(autor, {
      purpose: 'network_event',
      content_type: 'image/jpeg',
      byte_size: 1000,
    });
    const slug = `bo-t9-${sufixo()}`;
    const erro = await loja
      .criarItem(autor, {
        slug,
        partner_slug: p.slug,
        title: 'Item com capa errada',
        summary: 'Nao deve nascer.',
        category: 'toy',
        species: ['dog'],
        target_url: `https://${p.host}/x`,
        images: [{ upload_id: capa.uploadId, alt_text: 'Capa de encontro' }],
      })
      .catch((e: unknown) => e);
    assert.ok(erro instanceof AppError && erro.problemType === 'validation-failed', String(erro));
    const linha = await banco.db.selectFrom('store_items').select('id').where('slug', '=', slug).executeTakeFirst();
    assert.equal(linha, undefined);
    const imagens = await banco.db
      .selectFrom('catalog_images')
      .select('id')
      .where('upload_intent_id', '=', capa.uploadId)
      .execute();
    assert.equal(imagens.length, 0, 'a capa virou imagem de catalogo mesmo recusada');
  });

  void it('ISCA T9 contra o banco: foto de pet do app (upload_intents) na escrita do item e 400', async () => {
    const tutor = randomUUID();
    const pet = randomUUID();
    const intencao = randomUUID();
    fotoDePet = { tutor, pet, intencao };
    await sql`insert into users (id, email, display_name, email_verified_at, created_at, updated_at, public_ref)
              values (${tutor}::uuid, ${`bo-loja-tutor-${sufixo()}@exemplo.invalid`}, 'Tutor', now(), now(), now(),
                      translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_'))`.execute(banco.db);
    await sql`insert into pets (id, owner_user_id, name, species_code, size_code)
              values (${pet}::uuid, ${tutor}::uuid, 'Rex', 'dog', 'M')`.execute(banco.db);
    await sql`insert into upload_intents (id, user_id, pet_id, kind, object_key, declared_type, max_bytes, expires_at)
              values (${intencao}::uuid, ${tutor}::uuid, ${pet}::uuid, 'pet_photo', ${`t9/${intencao}`}, 'image/jpeg', 1000, now() + interval '1 hour')`.execute(banco.db);

    const p = await novoParceiro();
    const slug = `bo-t9p-${sufixo()}`;
    const erro = await loja
      .criarItem(autor, {
        slug,
        partner_slug: p.slug,
        title: 'Item com foto de pet',
        summary: 'Nao deve nascer.',
        category: 'toy',
        species: ['dog'],
        target_url: `https://${p.host}/x`,
        images: [{ upload_id: intencao, alt_text: 'Foto de pet' }],
      })
      .catch((e: unknown) => e);
    assert.ok(erro instanceof AppError && erro.problemType === 'validation-failed', String(erro));
    assert.equal(erro.status, 400);
    const linha = await banco.db.selectFrom('store_items').select('id').where('slug', '=', slug).executeTakeFirst();
    assert.equal(linha, undefined);
    const confirmada = await banco.db.selectFrom('upload_intents').select('confirmed_at').where('id', '=', intencao).executeTakeFirstOrThrow();
    assert.equal(confirmada.confirmed_at, null, 'a foto de pet foi confirmada pelo painel');
  });

  void it('tags e especie filtram a vitrine publica; tag inativa some do item e do vocabulario', async () => {
    const p = await novoParceiro();
    const rotulo = `Tg ${sufixo()}`;
    const tag = await loja.criarTag(autor, { label: rotulo });
    const slug = `bo-tg-${sufixo()}`;
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: p.slug,
      title: `Brinquedo ${slug}`,
      summary: 'Bola.',
      category: 'toy',
      species: ['cat'],
      tag_slugs: [tag.recurso.slug],
      target_url: `https://${p.host}/bola`,
    });

    const tagsAntes = await (await fetch(`${base}/v1/store/tags`)).json() as { items: { slug: string }[] };
    assert.equal(tagsAntes.items.some((t) => t.slug === tag.recurso.slug), false, 'tag sem item publicado apareceu');

    await loja.publicarItem(autor, slug, criado.etag);
    assert.deepEqual((await vitrinePublica(slug, `&tag=${tag.recurso.slug}`)).map((i) => i.slug), [slug]);
    assert.deepEqual((await vitrinePublica(slug, '&species=cat')).map((i) => i.slug), [slug]);
    assert.deepEqual(await vitrinePublica(slug, '&species=dog'), []);
    const tagsDepois = await (await fetch(`${base}/v1/store/tags`)).json() as { items: { slug: string }[] };
    assert.equal(tagsDepois.items.some((t) => t.slug === tag.recurso.slug), true);

    await loja.alterarTag(autor, tag.recurso.slug, tag.etag, { active: false });
    const [item] = await vitrinePublica(slug);
    assert.deepEqual(item?.tags, [], 'tag inativa continuou no app');
    assert.deepEqual(await vitrinePublica(slug, `&tag=${tag.recurso.slug}`), [], 'tag inativa continuou filtrando');
    const painel = await loja.lerItem(slug);
    assert.equal(painel.recurso.tags[0]?.active, false, 'o painel precisa ver a tag inativa ligada');
  });

  // -------------------------------------------------------------------------
  // Os pedidos do cliente de 17/10/2026, contra o banco de verdade
  // -------------------------------------------------------------------------

  void it('a ORDEM da galeria sobrevive: o banco grava position pelo indice, e a capa e a que o cartao usa', async () => {
    const parceiro = await novoParceiro();
    const [a, b, c] = [await envioDeItem(), await envioDeItem(), await envioDeItem()];
    const slug = `bo-i-${sufixo()}`;
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: parceiro.slug,
      // O SLUG VAI NO TITULO, e nao e enfeite: `vitrinePublica` busca por
      // `?q=`, e `q` casa `i.title` e `i.summary` -- NUNCA `i.slug`
      // (`kysely-store-repository.ts`, linhas 178-186). Este caso nasceu em
      // 17/10 com o titulo `Racao com galeria`, nunca foi executado, e a busca
      // devolvia ZERO itens: `publico` era `undefined`, e por isso
      // `publico?.image_alt_text` era `undefined` em vez de `Terceira`. Nao
      // havia campo ausente nenhum na resposta -- nao havia resposta. A
      // convencao esta nos casos vizinhos que passam, como
      // `galeria contra o banco` (`title: \`Racao ${slug}\``).
      title: `Racao com galeria ${slug}`,
      summary: 'Tres imagens, em ordem.',
      category: 'food',
      species: ['dog'],
      target_url: `https://${parceiro.host}/racao`,
      images: [
        { upload_id: a, alt_text: 'Primeira' },
        { upload_id: b, alt_text: 'Segunda' },
        { upload_id: c, alt_text: 'Terceira' },
      ],
    });

    // Reordenar: a terceira passa a ser a capa. A unicidade de `(item_id,
    // position)` e DIFERIDA, e e por isso que o conjunto de escritas na mesma
    // transacao nao colide no meio -- se ela fosse imediata, este caso
    // reprovaria com `unique_violation`.
    const depois = await loja.alterarItem(autor, slug, criado.etag, {
      images: [
        { upload_id: c, alt_text: 'Terceira' },
        { upload_id: a, alt_text: 'Primeira' },
        { upload_id: b, alt_text: 'Segunda' },
      ],
    });
    assert.deepEqual(
      depois.recurso.images.map((i) => [i.position, i.alt_text]),
      [
        [0, 'Terceira'],
        [1, 'Primeira'],
        [2, 'Segunda'],
      ],
    );

    // As tres prontas, e o cartao publico passa a mostrar a capa.
    await marcarPronta(a, 'card/imagem-capa-a.webp');
    await marcarPronta(b, 'card/imagem-capa-b.webp');
    await marcarPronta(c, 'card/imagem-capa-c.webp');
    await loja.publicarItem(autor, slug, depois.etag);

    const [publico] = await vitrinePublica(slug);
    assert.equal(
      publico?.image_alt_text,
      'Terceira',
      'a imagem do cartao da vitrine e a position 0, que e a capa que o painel escolheu',
    );
    const detalhe = await detalhePublico(slug);
    assert.deepEqual(
      (detalhe.corpo['images'] as { alt_text: string }[]).map((i) => i.alt_text),
      ['Terceira', 'Primeira', 'Segunda'],
      'a ORDEM tambem sai na leitura publica -- que hoje nenhuma tela do app chama',
    );
  });

  void it('TEXTO ALTERNATIVO OPCIONAL: o banco aceita nulo, e a leitura publica o devolve nulo', async () => {
    const parceiro = await novoParceiro();
    const envio = await envioDeItem();
    const slug = `bo-i-${sufixo()}`;
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: parceiro.slug,
      // O slug no titulo, pelo mesmo motivo do caso acima: `q` casa titulo e
      // resumo, nao o slug. Sem ele a busca nao achava o item, `publico` era
      // `undefined`, e o `undefined` era lido como "o servidor omitiu o campo
      // em vez de mandar nulo" -- diagnostico errado. Com o item na mao, o que
      // o caso mede e o que ele diz medir: `image_alt_text` sai `null`
      // EXPLICITO, como `api/openapi.yaml` linha 11565 declara (`nullable:
      // true`), e e esse nulo que faz o app cair no nome do produto.
      title: `Racao sem descricao de imagem ${slug}`,
      summary: 'Uma imagem, sem texto alternativo.',
      category: 'food',
      species: ['dog'],
      target_url: `https://${parceiro.host}/racao`,
      images: [{ upload_id: envio }],
    });
    assert.equal(criado.recurso.images[0]?.alt_text, null);

    await marcarPronta(envio, 'card/imagem-sem-alt.webp');
    await loja.publicarItem(autor, slug, criado.etag);
    const [publico] = await vitrinePublica(slug);
    assert.equal(
      publico?.image_alt_text,
      null,
      'nulo na resposta e o que faz o app cair no nome do produto (ItemDaLoja.nomeDaImagem)',
    );
  });

  void it('RASCUNHO SO COM O NOME cabe no banco, e CONTINUA fora da vitrine publica', async () => {
    const criado = await loja.criarItem(autor, { title: `Rascunho incompleto ${sufixo()}` });
    const slug = criado.recurso.slug;
    assert.equal(criado.recurso.publication_state, 'draft');

    const linha = await banco.db
      .selectFrom('store_items')
      .select(['partner_id', 'summary', 'category', 'target_path'])
      .where('slug', '=', slug)
      .executeTakeFirstOrThrow();
    assert.deepEqual(linha, { partner_id: null, summary: null, category: null, target_path: null });

    assert.deepEqual(await vitrinePublica(slug), [], 'rascunho nao aparece em GET /v1/store/items');
    assert.equal((await detalhePublico(slug)).status, 404, 'nem em GET /v1/store/items/{slug}');
    // E continua visivel NO PAINEL: a juncao com o parceiro e externa, e por
    // isso o rascunho sem parceiro nao desaparece da lista.
    const noPainel = await loja.lerItem(slug);
    assert.equal(noPainel.recurso.partner, null);
    // `summary` SAIU desta lista em 16/12/2026: a Descricao deixou de ser
    // obrigatoria para publicar, por decisao do cliente. O rascunho continua
    // guardando a coluna nula, o que o `assert.deepEqual` da linha acima mede.
    assert.deepEqual(noPainel.recurso.missing_to_publish, [
      'category',
      'species',
      'partner_slug',
      'target_url',
    ]);
  });

  void it('ISCA: o banco RECUSA publicar incompleto, mesmo que o caso de uso deixasse passar', async () => {
    const criado = await loja.criarItem(autor, { title: `Rascunho incompleto ${sufixo()}` });
    const id = await idDoItem(criado.recurso.slug);

    // O caso de uso ja recusa (`*_required`); isto aqui e a rede embaixo dele.
    // Um `UPDATE` direto, pelo caminho que ninguem previu, bate no
    // `store_items_publicado_esta_completo`.
    await assert.rejects(
      () =>
        sql`update store_items set active = true, published_at = now() where id = ${id}::uuid`.execute(banco.db),
      /store_items_publicado_esta_completo/,
      'sem este CHECK, produto incompleto entraria na vitrine do app por fora do caso de uso',
    );
  });

  // -------------------------------------------------------------------------
  // A DESCRICAO SAIU DO CHECK (16/12/2026), E AS OUTRAS TRES FICARAM
  // -------------------------------------------------------------------------
  //
  // Os tres casos abaixo medem a `20261216000002` NO BANCO, e nao no arquivo.
  // A licao de 22/09 (ver `conjunto-exato-dos-checks.test.ts`) e exatamente
  // essa: ler a migracao para saber o que o banco faz reproduz o defeito que o
  // portao existe para impedir. Aqui quem responde e o `UPDATE`.
  //
  // O primeiro caso e a isca da migracao: REVERTA a `20261216000002` (ou
  // devolva `summary` ao CHECK a mao) e ele reprova com `23514`, que e
  // justamente o erro que nao tem tratamento em `src/shared/http` e que viraria
  // um `500`. Os dois seguintes sao o controle do outro lado: afrouxar a
  // descricao NAO podia afrouxar o resto, e um CHECK apagado em vez de recriado
  // deixaria os dois verdes por nada.

  void it('ISCA: o banco ACEITA publicar SEM descricao, com as outras tres preenchidas', async () => {
    const parceiro = await novoParceiro();
    const criado = await loja.criarItem(autor, {
      partner_slug: parceiro.slug,
      title: `Sem descricao ${sufixo()}`,
      category: 'food',
      target_url: `https://${parceiro.host}/produto`,
    });
    const id = await idDoItem(criado.recurso.slug);

    // `summary` fica NULO de proposito: o caso de uso nem o recebeu.
    const antes = await banco.db
      .selectFrom('store_items')
      .select('summary')
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    assert.equal(antes.summary, null, 'o item nasceu sem descricao');

    await sql`update store_items set active = true, published_at = now() where id = ${id}::uuid`.execute(banco.db);

    const depois = await banco.db
      .selectFrom('store_items')
      .select(['active', 'summary'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    assert.equal(depois.active, true, 'REPROVA: o CHECK ainda exige a descricao para publicar');
    assert.equal(depois.summary, null, 'e continua sem descricao depois de publicado');
  });

  void it('o CHECK recriado AINDA recusa publicar sem categoria', async () => {
    const parceiro = await novoParceiro();
    const criado = await loja.criarItem(autor, {
      partner_slug: parceiro.slug,
      title: `Sem categoria ${sufixo()}`,
      summary: 'Tem descricao, e e a categoria que falta.',
      target_url: `https://${parceiro.host}/produto`,
    });
    const id = await idDoItem(criado.recurso.slug);

    await assert.rejects(
      () =>
        sql`update store_items set active = true, published_at = now() where id = ${id}::uuid`.execute(banco.db),
      /store_items_publicado_esta_completo/,
      'REPROVA: tirar `summary` do CHECK tirou tambem `category`, ou o CHECK foi APAGADO em vez de recriado',
    );
  });

  void it('o CHECK recriado AINDA recusa publicar sem parceiro e sem link', async () => {
    const criado = await loja.criarItem(autor, {
      title: `So titulo e descricao ${sufixo()}`,
      summary: 'Tem descricao, e faltam parceiro e link.',
      category: 'food',
    });
    const id = await idDoItem(criado.recurso.slug);

    await assert.rejects(
      () =>
        sql`update store_items set active = true, published_at = now() where id = ${id}::uuid`.execute(banco.db),
      /store_items_publicado_esta_completo/,
      'REPROVA: `partner_id` ou `target_path` saiu do CHECK junto com `summary`',
    );
  });

  void it('a DESCRICAO com quebra de linha atravessa o banco e volta igual na leitura publica', async () => {
    const parceiro = await novoParceiro();
    const slug = `bo-i-${sufixo()}`;
    const comParagrafo = 'Primeira linha.\nSegunda linha.';
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: parceiro.slug,
      title: 'Racao com paragrafos',
      summary: comParagrafo,
      category: 'food',
      species: ['dog'],
      target_url: `https://${parceiro.host}/racao`,
    });
    assert.equal(criado.recurso.summary, comParagrafo);
    await loja.publicarItem(autor, slug, criado.etag);
    const detalhe = await detalhePublico(slug);
    assert.equal(detalhe.corpo['summary'], comParagrafo, 'nenhuma camada trocou o \\n por espaco');
  });

  void it('A DESCRICAO DE 3000 atravessa o banco; 3001 bate no CHECK novo', async () => {
    const parceiro = await novoParceiro();
    const slug = `bo-i-${sufixo()}`;
    const criado = await loja.criarItem(autor, {
      slug,
      partner_slug: parceiro.slug,
      title: 'Racao com descricao longa',
      summary: 'a'.repeat(3000),
      category: 'food',
      species: ['dog'],
      target_url: `https://${parceiro.host}/racao`,
    });
    assert.equal(criado.recurso.summary?.length, 3000, 'o teto virou 3000 em 17/10/2026 (era 180)');
    await loja.publicarItem(autor, slug, criado.etag);
    const detalhe = await detalhePublico(slug);
    assert.equal((detalhe.corpo['summary'] as string).length, 3000, 'a leitura publica devolve os 3000');

    // O caso de uso ja recusa 3001 (`length`); isto aqui e a rede embaixo dele,
    // pelo caminho que ninguem previu.
    const id = await idDoItem(slug);
    await assert.rejects(
      () => sql`update store_items set summary = ${'a'.repeat(3001)} where id = ${id}::uuid`.execute(banco.db),
      /store_items_resumo_tem_tamanho/,
    );
  });
});
