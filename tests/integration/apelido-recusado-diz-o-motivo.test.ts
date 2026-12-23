/**
 * O APELIDO RECUSADO DIZ O MOTIVO REAL, contra um Postgres de verdade
 * (cliente, 23/12/2026).
 *
 * *"precisamos melhorar tambem a mensagem de erro do apelido, com o motivo real
 * do porque nao esta aceitando aquele apelido"*. Com 43 pessoas na plataforma,
 * ele leu "Esse apelido nao esta disponivel" como "ja e de alguem", e na maior
 * parte das vezes nao era.
 *
 * ## O DEFEITO QUE ESTE ARQUIVO PEGOU ANTES DE MEDIR O TEXTO
 *
 * A colisao no indice de `handles` **nunca virava recusa de campo**: a funcao
 * que traduzia o `23505` existia e nao era chamada por ninguem. No cadastro a
 * colisao caia no `catch` da unicidade do e-mail e saia como **"E-mail ja
 * cadastrado"**; na edicao do perfil saia como **erro de servidor (500)**. Os
 * dois primeiros casos abaixo sao os que reprovam com aquele codigo de volta.
 *
 * ## O QUE SE MEDE
 *
 * Por HTTP, com as rotas de identidade e o banco de verdade, cada motivo chega
 * com o seu `code` e a sua frase: igual (`taken`, por especie do ocupante),
 * parecido (`similar`, sem citar o parecido), contem bichu (`contains_bichu`),
 * reservada (`reserved`) e a forma recusada pelo ESQUEMA do contrato (`format`,
 * `too_short`), que antes saia com a frase em ingles do validador.
 *
 * ## CONTROLE POSITIVO
 *
 * Cada recusa da edicao tem o par: a mesma conta grava um apelido livre pela
 * mesma rota e recebe 200. Sem ele, um 400 de outra causa (autenticacao,
 * corpo) aprovaria os casos.
 *
 * ## O que sobrevive a execucao
 *
 * Nada: as contas saem no `after`, e com elas as linhas de `handles` que este
 * arquivo criou (inclusive as que viraram `reservado`).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';

import { loadAppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type Db } from '../../src/shared/db/pool.js';
import { hmacDeEnderecoIp } from '../../src/shared/crypto/digest.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import { systemClock } from '../../src/shared/time/clock.js';
import { carregarContrato } from '../../src/shared/http/contract.js';
import { criarServidor } from '../../src/shared/http/server.js';
import { tetoDeTeste } from '../../src/shared/http/teto-de-teste.js';
import type { UserId } from '../../src/shared/types/brands.js';
import { sufixoDeTeste } from '../../src/shared/texto/sufixo-de-teste.js';
import { TEXTOS_DO_APELIDO } from '../../src/shared/apelido/apelido.js';
import { criarTrilhaDeAuditoria } from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import { criarTokenSigner } from '../../src/modules/identity/adapters/external/rs256-token-signer.js';
import { criarIdentityRepository } from '../../src/modules/identity/adapters/persistence/kysely-identity-repository.js';
import {
  criarVerificadorDeReautenticacao,
  registrarRotasDeIdentidade,
  type DependenciasDasRotas,
} from '../../src/modules/identity/adapters/http/routes.js';
import type { VerificadorDeReautenticacao } from '../../src/shared/http/registrar-rota.js';
import { criarAuthService } from '../../src/modules/identity/application/auth-service.js';
import { criarAvisoDeReusoAoTitular } from '../../src/modules/identity/application/aviso-de-reuso.js';
import { criarRegistroDeAparelhos } from '../../src/modules/notifications/adapters/persistence/kysely-registro-de-aparelhos.js';
import { RegistroDeAparelhosService } from '../../src/modules/notifications/application/registro-de-aparelhos-service.js';
import type { Mailer } from '../../src/modules/identity/ports/mailer.js';
import type { RegistradorDeRotas } from '../../src/shared/http/registrar-rota.js';
import { criarLocalizacaoDeReferenciaRepository } from '../../src/modules/identity/adapters/persistence/kysely-localizacao-de-referencia.js';

const PREFIXO_DA_API = '/v1';
const DOMINIO = 'exemplo.invalid';
const SENHA = 'chuva-morna-no-telhado-47';
const DIA_MS = 86_400_000;

let app: RegistradorDeRotas;
let banco: { db: Db; close: () => Promise<void> };
let base: string;

const contas: UserId[] = [];
const apelidosCriados: string[] = [];

/** Oito letras sem vogal: nada aqui cai em reservada nem em `bichu` por acaso. */
const SUFIXO = sufixoDeTeste(8);

interface Resposta {
  readonly status: number;
  readonly corpo: unknown;
}

interface CampoRecusado {
  readonly field: string;
  readonly code: string;
  readonly message: string;
}

async function chamar(
  caminho: string,
  opcoes: { metodo: 'POST' | 'PATCH'; corpo: unknown; token?: string },
): Promise<Resposta> {
  const cabecalhos: Record<string, string> = {
    accept: 'application/json',
    'content-type': 'application/json',
  };
  if (opcoes.token !== undefined) cabecalhos['authorization'] = `Bearer ${opcoes.token}`;
  const resposta = await fetch(`${base}${PREFIXO_DA_API}${caminho}`, {
    method: opcoes.metodo,
    headers: cabecalhos,
    body: JSON.stringify(opcoes.corpo),
  });
  const texto = await resposta.text();
  return { status: resposta.status, corpo: texto === '' ? undefined : JSON.parse(texto) };
}

function cadastrar(email: string, handle?: string): Promise<Resposta> {
  return chamar('/auth/register', {
    metodo: 'POST',
    corpo: {
      email,
      password: SENHA,
      display_name: 'Conta de Teste',
      birth_date: '1990-01-01',
      ...(handle === undefined ? {} : { handle }),
    },
  });
}

async function criarConta(handle?: string): Promise<{ id: UserId; token: string }> {
  const email = `apelido-motivo-${randomUUID().slice(0, 8)}@${DOMINIO}`;
  const resposta = await cadastrar(email, handle);
  assert.equal(
    resposta.status,
    201,
    `a conta nao foi criada (${String(resposta.status)}): ${JSON.stringify(resposta.corpo)}`,
  );
  const corpo = resposta.corpo as { access_token: string; user: { id: string } };
  const id = corpo.user.id as UserId;
  contas.push(id);
  if (handle !== undefined) apelidosCriados.push(handle);
  return { id, token: corpo.access_token };
}

function trocar(token: string, handle: string): Promise<Resposta> {
  return chamar('/me', { metodo: 'PATCH', token, corpo: { handle } });
}

function campoDoApelido(resposta: Resposta): CampoRecusado {
  assert.equal(
    resposta.status,
    400,
    `a recusa do apelido devia ser 400 validation-failed e veio ${String(resposta.status)}: ` +
      JSON.stringify(resposta.corpo),
  );
  const corpo = resposta.corpo as { type?: string; errors?: readonly CampoRecusado[] };
  assert.ok(
    (corpo.type ?? '').endsWith('/validation-failed'),
    `o tipo devia ser validation-failed e veio ${String(corpo.type)}`,
  );
  const campo = corpo.errors?.find((e) => e.field === 'handle');
  assert.ok(campo !== undefined, `a recusa nao nomeou \`handle\`: ${JSON.stringify(corpo)}`);
  return campo;
}

before(async () => {
  const config = loadAppConfig();
  const contrato = carregarContrato(config.openapiSpecPath);

  banco = createDb(config.databaseUrl);
  const db = banco.db;
  const ids = criarIdGenerator(() => systemClock.now());
  const assinador = criarTokenSigner(config.token);

  let verificarReautenticacao: VerificadorDeReautenticacao = () => {
    throw new Error('verificador de reautenticacao chamado antes da fiacao terminar');
  };

  app = criarServidor({
    problemBaseUrl: config.problemBaseUrl,
    isProduction: config.isProduction,
    teto: tetoDeTeste(),
    reautenticacao: (request, escopo) => verificarReautenticacao(request, escopo),
  });

  const trilha = criarTrilhaDeAuditoria({
    db,
    ids,
    clock: systemClock,
    ipHmacKey: config.ipHmacKey,
    onFailure: (erro) => {
      console.error('trilha de auditoria nao gravou:', erro);
    },
  });

  const repositorio = criarIdentityRepository(db, ids);
  const mailer: Mailer = { enviar: () => Promise.resolve() };
  const aparelhos = new RegistroDeAparelhosService({
    repositorio: criarRegistroDeAparelhos(db, ids),
    clock: systemClock,
    trilha,
  });

  const auth = criarAuthService({
    urlDeMidia: (chave: string) => `https://midia.invalido/${chave}`,
    apagarLocalizacaoDaSessao: (dono, familia) =>
      criarLocalizacaoDeReferenciaRepository(db).apagar(dono, familia),
    repositorio,
    removerPushDaConta: (dono) => aparelhos.removerTodosDaConta(dono),
    assinador,
    trilha,
    ids,
    clock: systemClock,
    janelas: config.session,
    hmacDeIp: (ip) => hmacDeEnderecoIp(ip, config.ipHmacKey),
    mailer,
    registrarOcorrencia: () => undefined,
    baseDaWeb: config.publicBaseUrl,
    avisarTitular: criarAvisoDeReusoAoTitular({
      repositorio,
      mailer,
      ids,
      baseDaWeb: config.publicBaseUrl,
      registrarOcorrencia: () => undefined,
    }),
  });

  const dependenciasDasRotas: DependenciasDasRotas = {
    auth,
    assinador,
    contrato,
    issuer: config.token.issuer,
    apiBaseUrl: config.apiBaseUrl,
    urlDeMidia: (chave: string) => `https://midia.invalido/${chave}`,
  };
  verificarReautenticacao = criarVerificadorDeReautenticacao(dependenciasDasRotas);

  await app.register(
    (escopo, _opcoes, pronto) => {
      registrarRotasDeIdentidade(escopo, dependenciasDasRotas);
      pronto();
    },
    { prefix: PREFIXO_DA_API },
  );

  await app.listen({ port: 0, host: '127.0.0.1' });
  const endereco = app.server.address() as AddressInfo;
  base = `http://127.0.0.1:${String(endereco.port)}`;
});

after(async () => {
  if (app !== undefined) await app.close();
  if (banco !== undefined) {
    for (const id of contas) {
      await banco.db.deleteFrom('users').where('id', '=', id).execute();
    }
    if (apelidosCriados.length > 0) {
      await banco.db.deleteFrom('handles').where('handle', 'in', apelidosCriados).execute();
    }
    await banco.close();
  }
});

void describe('o apelido recusado diz o motivo real, por HTTP e contra Postgres', () => {
  const daAna = `ana-${SUFIXO}`;
  const parecidoComAna = `ana${SUFIXO}`;
  let quemEdita: { id: UserId; token: string };

  before(async () => {
    await criarConta(daAna);
    quemEdita = await criarConta();
  });

  void it('cadastro com apelido IGUAL ao de outra pessoa: `taken`, e NAO "e-mail ja cadastrado"', async () => {
    const email = `apelido-igual-${randomUUID().slice(0, 8)}@${DOMINIO}`;
    const campo = campoDoApelido(await cadastrar(email, daAna));
    assert.equal(campo.code, 'taken');
    assert.equal(campo.message, `@${daAna} já é de outro usuário.`);

    const criadas = await banco.db
      .selectFrom('users')
      .select('id')
      .where('email', '=', email)
      .execute();
    assert.equal(criadas.length, 0, 'a recusa do apelido nao pode deixar a conta criada');
  });

  void it('cadastro com apelido PARECIDO: `similar`, com a regra e sem citar o parecido', async () => {
    const email = `apelido-parecido-${randomUUID().slice(0, 8)}@${DOMINIO}`;
    const campo = campoDoApelido(await cadastrar(email, parecidoComAna));
    assert.equal(campo.code, 'similar');
    assert.equal(campo.message, TEXTOS_DO_APELIDO.parecido);
    assert.ok(!campo.message.includes(daAna), 'o parecido nao pode ser citado');
  });

  void it('controle positivo: a mesma conta grava um apelido livre pela mesma rota', async () => {
    const livre = `livre-${SUFIXO}`;
    const resposta = await trocar(quemEdita.token, livre);
    assert.equal(resposta.status, 200, JSON.stringify(resposta.corpo));
    apelidosCriados.push(livre);
    // Volta a "sem troca recente" para os casos de baixo nao medirem a carencia.
    await banco.db
      .updateTable('handles')
      .set({ claimed_at: new Date(Date.now() - 61 * DIA_MS) })
      .where('user_id', '=', quemEdita.id)
      .where('kind', '=', 'pessoa')
      .execute();
  });

  void it('edicao com apelido IGUAL ao de outra pessoa: 400 `taken`, e nao 500', async () => {
    const campo = campoDoApelido(await trocar(quemEdita.token, daAna));
    assert.equal(campo.code, 'taken');
    assert.equal(campo.message, `@${daAna} já é de outro usuário.`);
  });

  void it('edicao com apelido PARECIDO: 400 `similar`', async () => {
    const campo = campoDoApelido(await trocar(quemEdita.token, parecidoComAna));
    assert.equal(campo.code, 'similar');
    assert.equal(campo.message, TEXTOS_DO_APELIDO.parecido);
  });

  void it('edicao com o apelido de um PET: `taken`, dizendo que e de um pet', async () => {
    const doPet = `bidu-${SUFIXO}`;
    await banco.db.insertInto('handles').values({ handle: doPet, kind: 'pet' }).execute();
    apelidosCriados.push(doPet);
    const campo = campoDoApelido(await trocar(quemEdita.token, doPet));
    assert.equal(campo.code, 'taken');
    assert.equal(campo.message, `@${doPet} já é o apelido de um pet no Bichu.`);
  });

  void it('edicao com o PROPRIO apelido anterior: diz que ele fica guardado', async () => {
    const anterior = `livre-${SUFIXO}`;
    const novo = `novo-${SUFIXO}`;
    const troca = await trocar(quemEdita.token, novo);
    assert.equal(troca.status, 200, JSON.stringify(troca.corpo));
    apelidosCriados.push(novo);
    await banco.db
      .updateTable('handles')
      .set({ claimed_at: new Date(Date.now() - 61 * DIA_MS) })
      .where('user_id', '=', quemEdita.id)
      .where('kind', '=', 'pessoa')
      .execute();

    const campo = campoDoApelido(await trocar(quemEdita.token, anterior));
    assert.equal(campo.code, 'taken');
    assert.equal(
      campo.message,
      `@${anterior} foi o seu apelido anterior e fica guardado: não dá para voltar a ele.`,
    );
  });

  void it('contem bichu: `contains_bichu`, com a frase da equipe', async () => {
    const campo = campoDoApelido(await trocar(quemEdita.token, `oi-bichu-${SUFIXO.slice(0, 4)}`));
    assert.equal(campo.code, 'contains_bichu');
    assert.equal(campo.message, TEXTOS_DO_APELIDO.contemBichu);
  });

  void it('palavra reservada: `reserved`, dizendo qual palavra', async () => {
    const campo = campoDoApelido(await trocar(quemEdita.token, 'suporte'));
    assert.equal(campo.code, 'reserved');
    assert.equal(campo.message, '“suporte” é uma palavra reservada do Bichu. Escolha outro apelido.');
  });

  void it('forma recusada pelo ESQUEMA do contrato: a frase real, nao a do validador', async () => {
    const ponto = campoDoApelido(await trocar(quemEdita.token, 'maria.silva'));
    assert.equal(ponto.code, 'format');
    assert.equal(ponto.message, TEXTOS_DO_APELIDO.ponto);

    const curto = campoDoApelido(await trocar(quemEdita.token, 'abc'));
    assert.equal(curto.code, 'too_short');
    assert.equal(curto.message, TEXTOS_DO_APELIDO.curto);

    const maiuscula = campoDoApelido(await trocar(quemEdita.token, 'Maria'));
    assert.equal(maiuscula.message, TEXTOS_DO_APELIDO.maiuscula);
  });
});
