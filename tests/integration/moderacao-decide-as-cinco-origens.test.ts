/**
 * **O PAINEL DECIDE AS DENUNCIAS DE PERFIL, DE FOTO E DE PUBLICACAO** (decisao
 * do cliente de 19/12/2026, itens 3 e 4 da revisao do backoffice).
 *
 * Este arquivo substitui `moderacao-nao-responde-500-por-origem.test.ts`, que
 * cobrava a RECUSA (`400 origin_not_supported`) das tres origens. A recusa era
 * a resposta certa enquanto o servidor nao sabia decidir; agora ele sabe, e o
 * que se cobra e o EFEITO de cada decisao no banco, medido pela API de verdade
 * (`http://api:3000`), e nao por duble: a decisao mora na transacao do
 * repositorio de producao.
 *
 * O que cada caso trava:
 *
 * - remover tira o conteudo do ar pelo caminho que o produto ja usa, e nunca
 *   por `DELETE`: `user_publications.deleted_at` (com `moderation_reason`),
 *   `catalog_images.status = 'rejected'`, e no perfil UM artefato (nome,
 *   apelido ou foto), nunca a conta;
 * - descartar fecha as denuncias e nao toca o conteudo;
 * - cada decisao grava UMA linha de trilha, e a recusa nao grava nenhuma;
 * - a segunda decisao sobre o mesmo alvo nao passa e nao muda nada;
 * - sem sessao administrativa, nada acontece;
 * - quem modera recebe `photo_url` (item 4), e a foto se endereça mesmo com `/`
 *   na chave.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';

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

/** A guarda compara a origem EXATA (ADR-0027 item 3); ausente, reprova aqui. */
const ORIGEM_ADMIN = (() => {
  const origem = config.adminOrigin;
  if (origem === undefined || origem === '') {
    throw new Error(
      'ADMIN_ORIGIN nao esta no ambiente. A guarda administrativa recusaria toda ' +
        'chamada deste arquivo com 403 de origem, e o relatorio diria "a rota ' +
        'responde 403" onde o problema e ambiente.',
    );
  }
  return origem;
})();

const MOTIVO = 'Motivo da decisao, com mais de tres simbolos.';
const TEXTO_DA_FOTO_REMOVIDA = 'Esta foto foi retirada do ar pela moderação.';

let banco: { db: Db; close: () => Promise<void> };
let sessao: { cookie: string; csrf: string };
const ids = criarIdGenerator(() => systemClock.now());

function sufixo(): string {
  return randomUUID().replace(/-/g, '').slice(0, 10);
}

/** 22 simbolos de base64url: a forma de `public_ref`. */
function refOpaca(): string {
  return randomBytes(16).toString('base64url');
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

/** O caminho do item, com a referencia CODIFICADA (a chave da foto tem `/`). */
function caminhoDo(origem: string, ref: string, acao?: 'removal' | 'dismissal'): string {
  const base = `/admin/moderation/reports/${origem}/${encodeURIComponent(ref)}`;
  return acao === undefined ? base : `${base}/${acao}`;
}

function codigoDoCampo(resposta: Resposta, campo: string): string | undefined {
  const erros = resposta.corpo?.['errors'];
  if (!Array.isArray(erros)) return undefined;
  for (const erro of erros as Record<string, unknown>[]) {
    if (erro['field'] === campo) return typeof erro['code'] === 'string' ? erro['code'] : undefined;
  }
  return undefined;
}

async function trilha(correlacao: string) {
  return banco.db
    .selectFrom('audit.events')
    .select(['action', 'after'])
    .where('correlation_id', '=', correlacao)
    .execute();
}

// ---------------------------------------------------------------------------
// A massa: contas, foto, apelido, publicacao e as denuncias
// ---------------------------------------------------------------------------

interface Conta {
  readonly id: string;
  readonly ref: string;
}

async function contaDoApp(nome = 'Tutora da fila de moderacao'): Promise<Conta> {
  const id = ids.uuidv7();
  const ref = refOpaca();
  await banco.db
    .insertInto('users')
    .values({
      id,
      email: `moderacao-${sufixo()}@exemplo.invalid`,
      display_name: nome,
      public_ref: ref,
      email_verified_at: new Date(),
      birth_date: '1990-05-12',
      sessions_invalid_before: new Date(0),
    })
    .execute();
  return { id, ref };
}

/** Apelido de pessoa e perfil publico ligado, como o app grava. */
async function comApelido(conta: Conta): Promise<string> {
  const apelido = `mod-${sufixo()}`;
  await banco.db
    .insertInto('handles')
    .values({ handle: apelido, kind: 'pessoa', user_id: conta.id, claimed_at: new Date() })
    .execute();
  await banco.db
    .updateTable('users')
    .set({ handle: apelido, public_profile_enabled: true })
    .where('id', '=', conta.id)
    .execute();
  return apelido;
}

/** Uma foto PRONTA, com chave no formato da esteira (com `/` e `.`). */
async function fotoPronta(): Promise<{ id: string; chave: string }> {
  const id = ids.uuidv7();
  const chave = `user-photo/card/${refOpaca()}.webp`;
  await banco.db
    .insertInto('catalog_images')
    .values({ id, purpose: 'user_photo', status: 'ready', public_key: chave, thumb_key: null })
    .execute();
  return { id, chave };
}

async function comFotoDoPerfil(conta: Conta): Promise<{ id: string; chave: string }> {
  const foto = await fotoPronta();
  await banco.db.updateTable('users').set({ photo_image_id: foto.id }).where('id', '=', conta.id).execute();
  return foto;
}

async function denunciaDePerfil(denunciado: Conta, denunciante?: Conta): Promise<void> {
  const quem = denunciante ?? (await contaDoApp('Quem denunciou'));
  await banco.db
    .insertInto('profile_reports')
    .values({
      id: ids.uuidv7(),
      subject_user_id: denunciado.id,
      subject_ref: denunciado.ref,
      reporter_user_id: quem.id,
      reason: 'impersonation',
      detail: 'Diz ser a clinica do bairro.',
    })
    .execute();
}

async function denunciaDeFoto(dono: Conta, foto: { id: string; chave: string }): Promise<void> {
  const quem = await contaDoApp('Quem denunciou a foto');
  await banco.db
    .insertInto('photo_reports')
    .values({
      id: ids.uuidv7(),
      image_id: foto.id,
      image_public_key: foto.chave,
      owner_user_id: dono.id,
      reporter_user_id: quem.id,
      reason: 'i_am_in_it',
      detail: null,
    })
    .execute();
}

async function publicacaoDenunciada(): Promise<{ id: string; ref: string }> {
  const autor = await contaDoApp('Autor da publicacao');
  const id = ids.uuidv7();
  const ref = refOpaca();
  const corpo = 'Vendo filhotes, chama no privado.';
  await banco.db
    .insertInto('user_publications')
    .values({ id, author_user_id: autor.id, public_ref: ref, body: corpo })
    .execute();
  for (let n = 0; n < 2; n += 1) {
    const quem = await contaDoApp(`Denunciante ${String(n)}`);
    // SQL cru: `author_user_id` nao esta no tipo de `schema.ts` (so o
    // `safety` a escreve, tambem por SQL cru).
    await sql`
      INSERT INTO publication_reports
        (id, publication_id, publication_ref, publication_body, author_user_id,
         reporter_user_id, reason)
      VALUES (${ids.uuidv7()}::uuid, ${id}::uuid, ${ref}, ${corpo}, ${autor.id}::uuid,
              ${quem.id}::uuid, 'scam_or_animal_sale')`.execute(banco.db);
  }
  return { id, ref };
}

async function denunciasDa(
  tabela: 'profile_reports' | 'photo_reports' | 'publication_reports',
  coluna: 'subject_ref' | 'image_public_key' | 'publication_ref',
  ref: string,
) {
  const r = await sql<{ resolution: string | null; resolution_reason: string | null }>`
    SELECT resolution, resolution_reason FROM ${sql.table(tabela)}
     WHERE ${sql.ref(coluna)} = ${ref}`.execute(banco.db);
  return r.rows;
}

before(async () => {
  banco = createDb(config.databaseUrl);
  const admin = randomUUID() as AdminAccountId;
  await banco.db
    .insertInto('admin_accounts')
    .values({
      id: admin,
      email: `moderacao-${sufixo()}@exemplo.invalid`,
      display_name: 'Operacao da fila de moderacao',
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

void describe('o painel decide as denuncias de publicacao', () => {
  void it('controle positivo: a API de verdade esta de pe', async () => {
    const resposta = await fetch(`${BASE}/v1/health`);
    assert.equal(resposta.status, 200, `a API nao respondeu em ${BASE}`);
  });

  void it('remover: exclusao LOGICA com motivo, as duas denuncias resolvidas, UMA linha de trilha', async () => {
    const pub = await publicacaoDenunciada();
    const correlacao = randomUUID();
    const r = await chamar('POST', caminhoDo('publication', pub.ref, 'removal'), {
      corpo: { reason: MOTIVO },
      correlacao,
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo?.['content_removed'], true);
    assert.equal(r.corpo?.['resolution'], 'content_removed');

    const linha = await banco.db
      .selectFrom('user_publications')
      .select(['deleted_at', 'moderation_reason'])
      .where('id', '=', pub.id)
      .executeTakeFirst();
    assert.ok(linha !== undefined, 'a publicacao foi APAGADA: a remocao e logica, nunca DELETE');
    assert.notEqual(linha.deleted_at, null, 'a publicacao continua no ar');
    assert.equal(linha.moderation_reason, MOTIVO);

    const denuncias = await denunciasDa('publication_reports', 'publication_ref', pub.ref);
    assert.equal(denuncias.length, 2);
    for (const d of denuncias) {
      assert.equal(d.resolution, 'content_removed');
      assert.equal(d.resolution_reason, MOTIVO);
    }
    const eventos = await trilha(correlacao);
    assert.deepEqual(eventos.map((e) => e.action), ['admin.moderation_report.content_removed']);
  });

  void it('a segunda decisao nao passa, nao muda o motivo e nao grava trilha', async () => {
    const pub = await publicacaoDenunciada();
    await chamar('POST', caminhoDo('publication', pub.ref, 'removal'), { corpo: { reason: MOTIVO } });
    const correlacao = randomUUID();
    const r = await chamar('POST', caminhoDo('publication', pub.ref, 'dismissal'), {
      corpo: { reason: 'Outra decisao, depois da primeira.' },
      correlacao,
    });
    assert.ok(
      r.status === 400 || r.status === 404,
      `a segunda decisao respondeu ${String(r.status)}: ${JSON.stringify(r.corpo)}`,
    );
    for (const d of await denunciasDa('publication_reports', 'publication_ref', pub.ref)) {
      assert.equal(d.resolution, 'content_removed', 'a segunda decisao sobrescreveu a primeira');
    }
    assert.equal((await trilha(correlacao)).length, 0);
  });

  void it('descartar: as denuncias fecham e a publicacao CONTINUA no ar', async () => {
    const pub = await publicacaoDenunciada();
    const correlacao = randomUUID();
    const r = await chamar('POST', caminhoDo('publication', pub.ref, 'dismissal'), {
      corpo: { reason: 'Anuncio de adocao, sem venda.' },
      correlacao,
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const linha = await banco.db
      .selectFrom('user_publications')
      .select(['deleted_at', 'moderation_reason'])
      .where('id', '=', pub.id)
      .executeTakeFirstOrThrow();
    assert.equal(linha.deleted_at, null, 'descartar tirou a publicacao do ar');
    assert.equal(linha.moderation_reason, null);
    for (const d of await denunciasDa('publication_reports', 'publication_ref', pub.ref)) {
      assert.equal(d.resolution, 'dismissed');
    }
    assert.deepEqual((await trilha(correlacao)).map((e) => e.action), ['admin.moderation_report.dismissed']);
  });

  void it('publicacao que o AUTOR ja apagou aparece fora do ar, e remover responde 404', async () => {
    const pub = await publicacaoDenunciada();
    await banco.db
      .updateTable('user_publications')
      .set({ deleted_at: new Date() })
      .where('id', '=', pub.id)
      .execute();
    const item = await chamar('GET', caminhoDo('publication', pub.ref));
    assert.equal(item.status, 200);
    assert.equal(item.corpo?.['content_removed'], true, 'o painel ofereceria remover o que ja saiu');
    const r = await chamar('POST', caminhoDo('publication', pub.ref, 'removal'), { corpo: { reason: MOTIVO } });
    assert.equal(r.status, 404);
  });

  void it('`artifact` fora do perfil: 400 `artifact_not_applicable`, e nada muda', async () => {
    const pub = await publicacaoDenunciada();
    const correlacao = randomUUID();
    const r = await chamar('POST', caminhoDo('publication', pub.ref, 'removal'), {
      corpo: { reason: MOTIVO, artifact: 'handle' },
      correlacao,
    });
    assert.equal(r.status, 400);
    assert.equal(codigoDoCampo(r, 'artifact'), 'artifact_not_applicable');
    const linha = await banco.db
      .selectFrom('user_publications')
      .select('deleted_at')
      .where('id', '=', pub.id)
      .executeTakeFirstOrThrow();
    assert.equal(linha.deleted_at, null);
    assert.equal((await trilha(correlacao)).length, 0);
  });

  void it('sem sessao administrativa: 401, e nada muda', async () => {
    const pub = await publicacaoDenunciada();
    const r = await chamar('POST', caminhoDo('publication', pub.ref, 'removal'), {
      corpo: { reason: MOTIVO },
      semSessao: true,
    });
    assert.equal(r.status, 401);
    const linha = await banco.db
      .selectFrom('user_publications')
      .select('deleted_at')
      .where('id', '=', pub.id)
      .executeTakeFirstOrThrow();
    assert.equal(linha.deleted_at, null);
  });
});

void describe('o painel decide as denuncias de foto, e quem modera ve a foto', () => {
  void it('a leitura entrega `photo_url`, e a chave com `/` se endereça', async () => {
    const dono = await contaDoApp('Dona da foto');
    const foto = await comFotoDoPerfil(dono);
    await denunciaDeFoto(dono, foto);
    const r = await chamar('GET', caminhoDo('photo', foto.chave));
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const url = r.corpo?.['photo_url'];
    assert.equal(typeof url, 'string');
    assert.ok(
      String(url).endsWith(`/${foto.chave}`),
      `photo_url nao aponta para a derivada denunciada: ${String(url)}`,
    );
  });

  void it('remover: a imagem vira `rejected` (sai de toda leitura) e NAO e apagada', async () => {
    const dono = await contaDoApp('Dona da foto removida');
    const foto = await comFotoDoPerfil(dono);
    await denunciaDeFoto(dono, foto);
    const correlacao = randomUUID();
    const r = await chamar('POST', caminhoDo('photo', foto.chave, 'removal'), {
      corpo: { reason: MOTIVO },
      correlacao,
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const imagem = await banco.db
      .selectFrom('catalog_images')
      .select(['status', 'rejection_reason', 'public_key'])
      .where('id', '=', foto.id)
      .executeTakeFirst();
    assert.ok(imagem !== undefined, 'a imagem foi APAGADA');
    assert.equal(imagem.status, 'rejected');
    assert.equal(imagem.rejection_reason, TEXTO_DA_FOTO_REMOVIDA, 'o motivo do moderador chegou ao dono');
    for (const d of await denunciasDa('photo_reports', 'image_public_key', foto.chave)) {
      assert.equal(d.resolution, 'content_removed');
    }
    const eventos = await trilha(correlacao);
    assert.deepEqual(eventos.map((e) => e.action), ['admin.moderation_report.content_removed']);
  });

  void it('descartar: a imagem continua `ready`', async () => {
    const dono = await contaDoApp('Dona da foto mantida');
    const foto = await comFotoDoPerfil(dono);
    await denunciaDeFoto(dono, foto);
    const r = await chamar('POST', caminhoDo('photo', foto.chave, 'dismissal'), {
      corpo: { reason: 'A pessoa da foto e a propria dona.' },
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const imagem = await banco.db
      .selectFrom('catalog_images')
      .select('status')
      .where('id', '=', foto.id)
      .executeTakeFirstOrThrow();
    assert.equal(imagem.status, 'ready');
    for (const d of await denunciasDa('photo_reports', 'image_public_key', foto.chave)) {
      assert.equal(d.resolution, 'dismissed');
    }
  });
});

void describe('o painel decide as denuncias de perfil: UM artefato, nunca a conta', () => {
  void it('a leitura do perfil entrega o nome, o `@` e a foto', async () => {
    const pessoa = await contaDoApp('Marina Perfil');
    const apelido = await comApelido(pessoa);
    const foto = await comFotoDoPerfil(pessoa);
    await denunciaDePerfil(pessoa);
    const r = await chamar('GET', caminhoDo('profile', pessoa.ref));
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo?.['content'], `Marina Perfil · @${apelido}`);
    assert.ok(String(r.corpo?.['photo_url']).endsWith(`/${foto.chave}`));
  });

  void it('sem artefato: 400 `artifact_required`, e nada muda', async () => {
    const pessoa = await contaDoApp('Sem artefato');
    await denunciaDePerfil(pessoa);
    const correlacao = randomUUID();
    const r = await chamar('POST', caminhoDo('profile', pessoa.ref, 'removal'), {
      corpo: { reason: MOTIVO },
      correlacao,
    });
    assert.equal(r.status, 400);
    assert.equal(codigoDoCampo(r, 'artifact'), 'artifact_required');
    const linha = await banco.db
      .selectFrom('users')
      .select('display_name')
      .where('id', '=', pessoa.id)
      .executeTakeFirstOrThrow();
    assert.equal(linha.display_name, 'Sem artefato');
    assert.equal((await trilha(correlacao)).length, 0);
  });

  void it('`display_name`: o nome vira nulo, a conta continua, e a trilha diz o artefato', async () => {
    const pessoa = await contaDoApp('Nome Ofensivo');
    await denunciaDePerfil(pessoa);
    const correlacao = randomUUID();
    const r = await chamar('POST', caminhoDo('profile', pessoa.ref, 'removal'), {
      corpo: { reason: MOTIVO, artifact: 'display_name' },
      correlacao,
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const linha = await banco.db
      .selectFrom('users')
      .select(['display_name', 'status', 'deleted_at'])
      .where('id', '=', pessoa.id)
      .executeTakeFirstOrThrow();
    assert.equal(linha.display_name, null);
    assert.equal(linha.deleted_at, null, 'a remocao do artefato mexeu na CONTA');
    assert.equal(linha.status, 'active', 'a remocao do artefato mexeu na CONTA');
    const eventos = await trilha(correlacao);
    assert.equal(eventos.length, 1);
    assert.equal((eventos[0]?.after as Record<string, unknown>)['artifact'], 'display_name');
    for (const d of await denunciasDa('profile_reports', 'subject_ref', pessoa.ref)) {
      assert.equal(d.resolution, 'content_removed');
    }

    // A fila nao chama de "Conta excluída" quem so perdeu o nome.
    const lida = await chamar('GET', caminhoDo('profile', pessoa.ref));
    assert.equal(lida.status, 200);
    assert.notEqual(lida.corpo?.['subject'], 'Conta excluída');
  });

  void it('`handle`: o apelido fica reservado e o perfil publico desliga', async () => {
    const pessoa = await contaDoApp('Dono do apelido');
    const apelido = await comApelido(pessoa);
    await denunciaDePerfil(pessoa);
    const r = await chamar('POST', caminhoDo('profile', pessoa.ref, 'removal'), {
      corpo: { reason: MOTIVO, artifact: 'handle' },
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const conta = await banco.db
      .selectFrom('users')
      .select(['handle', 'public_profile_enabled', 'display_name'])
      .where('id', '=', pessoa.id)
      .executeTakeFirstOrThrow();
    assert.equal(conta.handle, null);
    assert.equal(conta.public_profile_enabled, false);
    assert.equal(conta.display_name, 'Dono do apelido', 'o nome saiu junto com o apelido');
    const linha = await banco.db
      .selectFrom('handles')
      .select('kind')
      .where('handle', '=', apelido)
      .executeTakeFirst();
    assert.equal(linha?.kind, 'reservado', 'o apelido voltou ao pool, ou foi apagado');
  });

  void it('`photo`: a foto do perfil vira `rejected`, e o nome e o apelido ficam', async () => {
    const pessoa = await contaDoApp('Dona da foto do perfil');
    const apelido = await comApelido(pessoa);
    const foto = await comFotoDoPerfil(pessoa);
    await denunciaDePerfil(pessoa);
    const r = await chamar('POST', caminhoDo('profile', pessoa.ref, 'removal'), {
      corpo: { reason: MOTIVO, artifact: 'photo' },
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo?.['photo_url'], null);
    const imagem = await banco.db
      .selectFrom('catalog_images')
      .select('status')
      .where('id', '=', foto.id)
      .executeTakeFirstOrThrow();
    assert.equal(imagem.status, 'rejected');
    const conta = await banco.db
      .selectFrom('users')
      .select(['handle', 'display_name'])
      .where('id', '=', pessoa.id)
      .executeTakeFirstOrThrow();
    assert.equal(conta.handle, apelido);
    assert.equal(conta.display_name, 'Dona da foto do perfil');
  });

  void it('`photo` sem foto no perfil: 404, e a denuncia continua aberta', async () => {
    const pessoa = await contaDoApp('Sem foto nenhuma');
    await denunciaDePerfil(pessoa);
    const r = await chamar('POST', caminhoDo('profile', pessoa.ref, 'removal'), {
      corpo: { reason: MOTIVO, artifact: 'photo' },
    });
    assert.equal(r.status, 404);
    for (const d of await denunciasDa('profile_reports', 'subject_ref', pessoa.ref)) {
      assert.equal(d.resolution, null, 'a denuncia foi fechada sem que nada saisse do ar');
    }
  });

  void it('descartar: o perfil fica inteiro', async () => {
    const pessoa = await contaDoApp('Perfil mantido');
    const apelido = await comApelido(pessoa);
    await denunciaDePerfil(pessoa);
    const r = await chamar('POST', caminhoDo('profile', pessoa.ref, 'dismissal'), {
      corpo: { reason: 'Nao imita ninguem.' },
    });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const conta = await banco.db
      .selectFrom('users')
      .select(['handle', 'display_name', 'public_profile_enabled'])
      .where('id', '=', pessoa.id)
      .executeTakeFirstOrThrow();
    assert.equal(conta.handle, apelido);
    assert.equal(conta.display_name, 'Perfil mantido');
    assert.equal(conta.public_profile_enabled, true);
    for (const d of await denunciasDa('profile_reports', 'subject_ref', pessoa.ref)) {
      assert.equal(d.resolution, 'dismissed');
    }
  });
});
