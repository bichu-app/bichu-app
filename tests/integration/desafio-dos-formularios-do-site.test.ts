/**
 * O DESAFIO ANTI-ROBO DOS DOIS FORMULARIOS PUBLICOS DO SITE, PELA ROTA E
 * CONTRA POSTGRES (cliente, 19/12/2026; ADR-0034 emenda 1).
 *
 * Chegaram a producao recados de robo pelo formulario de contato. O pedido
 * foi o reCAPTCHA nos dois formularios, e o desenho e o do login do painel:
 * `X-Captcha-Token` obrigatorio, verificado no servidor ANTES de gravar.
 *
 * ## O que este arquivo prova, e por que precisa de banco
 *
 * O teste do servico prova a ORDEM com portas em duble. Aqui a prova e o
 * DESFECHO: pela rota HTTP de verdade (o mesmo `registrarRotasPublicasDoSite`
 * da raiz de composicao, com o esquema do contrato), o token bom GRAVA a linha
 * em `site_contact_messages` / `site_establishment_interest`, e token faltando,
 * invalido, de outra acao, de outro host ou de nota baixa responde 403
 * `captcha-rejected` e a linha NAO EXISTE no banco. "Nada gravado" so se
 * prova contando a tabela.
 *
 * ## O verificador e duble, e e o unico
 *
 * Nada aqui chama o Google. O duble tem a regra do adaptador de verdade
 * (`recaptcha-enterprise.ts`): so ha nota para o token conhecido, colhido na
 * acao e no host esperados. O adaptador em si tem teste proprio.
 *
 * ## Prova por desligamento
 *
 * - tirar `exigirPessoa` de `registrarContato`: os casos de recusa do contato
 *   gravam a linha e reprovam pela contagem;
 * - a rota deixar de repassar `X-Captcha-Token`: o caso do token bom reprova
 *   com 403;
 * - o servico passar outro host ao verificador: o caso do token bom reprova.
 *
 * Todo nome, e-mail e negocio deste arquivo e ficticio, e cada linha leva uma
 * marca propria: o `after` apaga so o que este arquivo gravou.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';

import {
  criarEscritaAuditada,
  criarTrilhaTransacional,
} from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import type { VerificadorDeCaptcha } from '../../src/modules/admin-access/ports/verificador-de-captcha.js';
import { registrarRotasPublicasDoSite } from '../../src/modules/public-forms/adapters/http/rotas-publicas-do-site.js';
import { criarRecadosDoSite } from '../../src/modules/public-forms/adapters/persistence/kysely-recados-do-site.js';
import { criarRecadosDoSiteService } from '../../src/modules/public-forms/application/recados-do-site-service.js';
import { errosDeTextoDeUsuario } from '../../src/modules/network/domain/encontro-da-comunidade.js';
import { handleDoInstagram } from '../../src/modules/network/domain/escrita-do-encontro.js';
import { loadAppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type Db } from '../../src/shared/db/pool.js';
import { carregarContrato } from '../../src/shared/http/contract.js';
import { escoparRotas } from '../../src/shared/http/registrar-rota.js';
import { criarServidor } from '../../src/shared/http/server.js';
import { tetoDeTeste } from '../../src/shared/http/teto-de-teste.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import { systemClock } from '../../src/shared/time/clock.js';

const HOST_DO_SITE = 'site.exemplo.test';

/** Os tokens que o duble do provedor conhece, e onde cada um foi colhido. */
const TOKENS: Readonly<Record<string, { acao: string; host: string; nota: number }>> = {
  'token-bom-do-contato-0123456789': { acao: 'site_contact', host: HOST_DO_SITE, nota: 0.9 },
  'token-bom-do-interesse-0123456789': { acao: 'site_establishment_interest', host: HOST_DO_SITE, nota: 0.9 },
  'token-de-nota-baixa-do-contato-01': { acao: 'site_contact', host: HOST_DO_SITE, nota: 0.2 },
  'token-de-nota-baixa-do-interesse-1': { acao: 'site_establishment_interest', host: HOST_DO_SITE, nota: 0.2 },
  'token-colhido-no-painel-012345678': { acao: 'admin_login', host: HOST_DO_SITE, nota: 0.9 },
  'token-colhido-em-outro-host-01234': { acao: 'site_contact', host: 'admin.exemplo.test', nota: 0.9 },
};

const provedor: VerificadorDeCaptcha = {
  avaliar: (token, acao, host) => {
    const conhecido = token === undefined ? undefined : TOKENS[token];
    if (conhecido === undefined || conhecido.acao !== acao || conhecido.host !== host) return Promise.resolve(undefined);
    return Promise.resolve(conhecido.nota);
  },
};

let banco: { db: Db; close: () => Promise<void> };
let db: Db;
let base: string;
let fechar: () => Promise<void>;
const marcas: string[] = [];

before(async () => {
  const config = loadAppConfig();
  banco = createDb(config.databaseUrl);
  db = banco.db;
  const ids = criarIdGenerator(() => systemClock.now());
  const escrita = criarEscritaAuditada({
    db,
    trilha: criarTrilhaTransacional({ ids, clock: systemClock, ipHmacKey: config.ipHmacKey }),
  });
  const recados = criarRecadosDoSiteService(
    criarRecadosDoSite(db, ids, escrita),
    { errosDeTextoDeUsuario, handleDoInstagram },
    systemClock,
    { avisar: () => Promise.resolve() },
    { verificador: provedor, hostDoSite: HOST_DO_SITE },
  );

  const app = criarServidor({
    problemBaseUrl: config.problemBaseUrl,
    isProduction: false,
    teto: tetoDeTeste(),
    destinoDoLog: { write: () => {} },
  });
  const contrato = carregarContrato(config.openapiSpecPath);
  await escoparRotas(app, '/v1', (v1) => {
    registrarRotasPublicasDoSite(v1, { recados, contrato });
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${String((app.server.address() as AddressInfo).port)}`;
  fechar = () => app.close();
});

after(async () => {
  await fechar?.();
  if (marcas.length > 0) {
    await db.deleteFrom('site_contact_messages').where('name', 'in', marcas).execute();
    await db.deleteFrom('site_establishment_interest').where('display_name', 'in', marcas).execute();
  }
  await banco?.close();
});

/** Um nome que so este caso usa: e por ele que a linha e contada e apagada. */
function marca(): string {
  const m = `Teste do desafio ${randomUUID().slice(0, 8)}`;
  marcas.push(m);
  return m;
}

/** A faixa /24 muda a cada chamada: o teto por IP (5 por hora) nao entra na conta. */
function ipQualquer(): string {
  const octeto = () => String(Math.floor(Math.random() * 250) + 1);
  return `10.${octeto()}.${octeto()}.7`;
}

async function enviar(
  caminho: '/public/contact' | '/public/establishment-interest',
  corpo: unknown,
  token: string | undefined,
): Promise<{ status: number; tipo: string | undefined }> {
  const resposta = await fetch(`${base}/v1${caminho}`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'x-forwarded-for': ipQualquer(),
      ...(token === undefined ? {} : { 'x-captcha-token': token }),
    },
    body: JSON.stringify(corpo),
  });
  const json = (await resposta.json().catch(() => undefined)) as { type?: unknown } | undefined;
  const tipo = typeof json?.type === 'string' ? json.type.slice(json.type.lastIndexOf('/') + 1) : undefined;
  return { status: resposta.status, tipo };
}

async function contatosCom(nome: string): Promise<number> {
  const linha = await db
    .selectFrom('site_contact_messages')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .where('name', '=', nome)
    .executeTakeFirstOrThrow();
  return Number(linha.n);
}

async function interessesCom(nome: string): Promise<number> {
  const linha = await db
    .selectFrom('site_establishment_interest')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .where('display_name', '=', nome)
    .executeTakeFirstOrThrow();
  return Number(linha.n);
}

const contato = (nome: string) => ({
  reason: 'found_pet',
  name: nome,
  email: 'pessoa@exemplo.invalid',
  message: 'Achei um cachorro caramelo na praca, ele esta comigo.',
});

const interesse = (nome: string) => ({
  display_name: nome,
  kind: 'clinic',
  city: 'Cidade de Teste',
  state: 'SP',
  public_contact: { kind: 'instagram', value: '@clinica.de.teste' },
  contact_email: 'clinica@exemplo.invalid',
});

void describe('o formulario de contato do site, com o desafio (ADR-0034 emenda 1)', () => {
  void it('token bom, da acao e do host certos: 202, e a linha esta no banco', async () => {
    const nome = marca();
    const r = await enviar('/public/contact', contato(nome), 'token-bom-do-contato-0123456789');
    assert.equal(r.status, 202);
    assert.equal(await contatosCom(nome), 1);
  });

  const recusas: [string, string | undefined][] = [
    ['sem X-Captcha-Token', undefined],
    ['X-Captcha-Token vazio', ''],
    ['token que o provedor nao conhece', 'token-inventado-pelo-robo-0123456789'],
    ['token colhido no OUTRO formulario', 'token-bom-do-interesse-0123456789'],
    ['token colhido no login do painel', 'token-colhido-no-painel-012345678'],
    ['token colhido em outro host', 'token-colhido-em-outro-host-01234'],
    ['nota abaixo de 0,5', 'token-de-nota-baixa-do-contato-01'],
  ];
  for (const [caso, token] of recusas) {
    void it(`${caso}: 403 captcha-rejected, e NADA no banco`, async () => {
      const nome = marca();
      const r = await enviar('/public/contact', contato(nome), token);
      assert.deepEqual(r, { status: 403, tipo: 'captcha-rejected' });
      assert.equal(await contatosCom(nome), 0, `REPROVA (${caso}): o recado foi gravado sem pessoa confirmada`);
    });
  }
});

void describe('o formulario de estabelecimento do site, com o desafio (ADR-0034 emenda 1)', () => {
  void it('token bom, da acao e do host certos: 202, e a linha esta no banco', async () => {
    const nome = marca();
    const r = await enviar('/public/establishment-interest', interesse(nome), 'token-bom-do-interesse-0123456789');
    assert.equal(r.status, 202);
    assert.equal(await interessesCom(nome), 1);
  });

  const recusas: [string, string | undefined][] = [
    ['sem X-Captcha-Token', undefined],
    ['token que o provedor nao conhece', 'token-inventado-pelo-robo-0123456789'],
    ['token colhido no formulario de CONTATO', 'token-bom-do-contato-0123456789'],
    ['token colhido no login do painel', 'token-colhido-no-painel-012345678'],
    ['nota abaixo de 0,5', 'token-de-nota-baixa-do-interesse-1'],
  ];
  for (const [caso, token] of recusas) {
    void it(`${caso}: 403 captcha-rejected, e NADA no banco`, async () => {
      const nome = marca();
      const r = await enviar('/public/establishment-interest', interesse(nome), token);
      assert.deepEqual(r, { status: 403, tipo: 'captcha-rejected' });
      assert.equal(await interessesCom(nome), 0, `REPROVA (${caso}): o pedido foi gravado sem pessoa confirmada`);
    });
  }

  void it('o desafio vem ANTES do campo: corpo invalido sem token e 403, e nao 400 com a lista dos erros', async () => {
    const nome = marca();
    // O contato do Instagram sem `@` passa pelo esquema do contrato e e o
    // SERVICO que o recusa (400 com `public_contact_instagram_invalid`).
    const corpo = { ...interesse(nome), public_contact: { kind: 'instagram', value: 'clinica.sem.arroba' } };
    const r = await enviar('/public/establishment-interest', corpo, undefined);
    assert.deepEqual(r, { status: 403, tipo: 'captcha-rejected' });
    // CONTRAPESO: com token bom, o MESMO corpo e recusado pelo campo, e nao pelo desafio.
    const comToken = await enviar('/public/establishment-interest', corpo, 'token-bom-do-interesse-0123456789');
    assert.deepEqual(comToken, { status: 400, tipo: 'validation-failed' });
    assert.equal(await interessesCom(nome), 0);
  });
});
