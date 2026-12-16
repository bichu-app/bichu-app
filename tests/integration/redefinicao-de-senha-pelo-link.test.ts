/**
 * A redefinição de senha pelo link, de ponta a ponta contra o banco de verdade.
 *
 * Por que este arquivo existe (15/12/2026): o cliente relatou que o link do
 * e-mail abria a página e, ao salvar a senha nova, a página dizia "este link
 * expirou", mesmo segundos depois do pedido. A causa medida: a confirmação
 * consumia o token e SÓ DEPOIS procurava a credencial local da conta; a conta
 * sem credencial local recebia 410 `verification-token-expired` com o link já
 * queimado. Conta assim existe: as levadas de um banco para outro sem as
 * tabelas de autenticação (`users` foi, `user_identities` e `local_credentials`
 * não).
 *
 * O que fica travado aqui, pela porta HTTP e lendo o banco depois:
 *
 * - conta com credencial local: a senha troca, como sempre trocou;
 * - conta só com vínculo de provedor externo: ganha o vínculo `local` e a
 *   senha, e o vínculo externo fica intacto;
 * - conta sem vínculo nenhum (o caso das levadas): idem;
 * - conta que deixou de estar viva: 410, e o consumo do token é DESFEITO, que
 *   é a prova de que consumo e gravação moram na mesma transação.
 *
 * E a expiração por pedido novo, que o contrato de `requestPasswordReset`
 * promete ("pedir de novo invalida o token anterior") e o código não cumpria:
 * medido em 15/12/2026, o primeiro link continuava valendo depois do segundo
 * pedido.
 *
 * O servidor sobe dentro do processo do teste, com o repositório de verdade e
 * um carteiro que só guarda as mensagens. Cada caso cria a própria conta, com
 * endereço aleatório em domínio reservado, e todas são apagadas no fim.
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
import { criarContadorDesligado } from '../../src/shared/http/rate-limit.js';
import { tetoDeTeste } from '../../src/shared/http/teto-de-teste.js';
import type { RegistradorDeRotas, VerificadorDeReautenticacao } from '../../src/shared/http/registrar-rota.js';
import { criarTrilhaDeAuditoria } from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import { criarTokenSigner } from '../../src/modules/identity/adapters/external/rs256-token-signer.js';
import { criarIdentityRepository } from '../../src/modules/identity/adapters/persistence/kysely-identity-repository.js';
import { criarLocalizacaoDeReferenciaRepository } from '../../src/modules/identity/adapters/persistence/kysely-localizacao-de-referencia.js';
import {
  criarVerificadorDeReautenticacao,
  registrarRotasDeIdentidade,
  type DependenciasDasRotas,
} from '../../src/modules/identity/adapters/http/routes.js';
import { criarAuthService } from '../../src/modules/identity/application/auth-service.js';
import { criarAvisoDeReusoAoTitular } from '../../src/modules/identity/application/aviso-de-reuso.js';
import type { Mailer, Mensagem } from '../../src/modules/identity/ports/mailer.js';

const PREFIXO_DA_API = '/v1';
const DOMINIO_DE_TESTE = 'exemplo.invalid';
const SENHA_DO_CADASTRO = 'girassol-de-agosto-no-muro-9';
const SENHA_NOVA = 'chuva-morna-no-telhado-de-zinco-7';

let app: RegistradorDeRotas;
let banco: { db: Db; close: () => Promise<void> };
let base: string;
const caixaDeEntrada: Mensagem[] = [];
const contasCriadas: string[] = [];
/** Quando definido, o carteiro LANÇA para a mensagem que casar, como um provedor fora do ar. */
let carteiroForaDoArPara: ((mensagem: Mensagem) => boolean) | undefined;
const ocorrencias: Record<string, unknown>[] = [];

interface Resposta {
  readonly status: number;
  readonly corpo: unknown;
}

async function chamar(
  caminho: string,
  opcoes: { metodo: 'GET' | 'POST'; corpo?: unknown },
): Promise<Resposta> {
  const cabecalhos: Record<string, string> = { accept: 'application/json' };
  if (opcoes.corpo !== undefined) cabecalhos['content-type'] = 'application/json';
  const resposta = await fetch(`${base}${PREFIXO_DA_API}${caminho}`, {
    method: opcoes.metodo,
    headers: cabecalhos,
    ...(opcoes.corpo === undefined ? {} : { body: JSON.stringify(opcoes.corpo) }),
  });
  const texto = await resposta.text();
  return { status: resposta.status, corpo: texto === '' ? undefined : JSON.parse(texto) };
}

function tipoDoProblema(resposta: Resposta): string {
  return String((resposta.corpo as { type?: unknown } | undefined)?.type);
}

interface ContaDeTeste {
  readonly id: string;
  readonly email: string;
}

async function criarConta(rotulo: string): Promise<ContaDeTeste> {
  const email = `redefinicao-${rotulo}-${randomUUID().slice(0, 8)}@${DOMINIO_DE_TESTE}`;
  const cadastro = await chamar('/auth/register', {
    metodo: 'POST',
    corpo: {
      email,
      password: SENHA_DO_CADASTRO,
      display_name: 'Conta de Teste',
      birth_date: '1990-01-01',
    },
  });
  assert.equal(
    cadastro.status,
    201,
    `a conta "${rotulo}" não foi criada (${String(cadastro.status)}): ${JSON.stringify(cadastro.corpo)}`,
  );
  const id = (cadastro.corpo as { user: { id: string } }).user.id;
  contasCriadas.push(id);
  return { id, email };
}

/** Pede a redefinição e devolve o token que saiu NESTE pedido, lido do e-mail. */
async function pedirLink(conta: ContaDeTeste): Promise<string> {
  const antes = caixaDeEntrada.length;
  const pedido = await chamar('/auth/password-reset', { metodo: 'POST', corpo: { email: conta.email } });
  assert.equal(pedido.status, 202, 'o pedido de redefinição não foi aceito');
  const mensagem = caixaDeEntrada
    .slice(antes)
    .find((m) => m.para === conta.email && m.corpo.includes('/redefinir-senha?token='));
  assert.ok(
    mensagem !== undefined,
    'nenhuma mensagem de redefinição saiu para a conta: o pedido tem de mandar o link ' +
      'tenha a conta senha ou não, senão a conta sem senha não tem como voltar.',
  );
  const token = /redefinir-senha\?token=([A-Za-z0-9_-]+)/.exec(mensagem.corpo)?.[1];
  assert.ok(token !== undefined, 'o corpo da mensagem não traz o link no formato esperado');
  return token;
}

const conferirLink = (token: string): Promise<Resposta> =>
  chamar(`/public/password-reset/${token}`, { metodo: 'GET' });

const salvarSenha = (token: string, senha: string): Promise<Resposta> =>
  chamar('/auth/password-reset/confirm', { metodo: 'POST', corpo: { token, new_password: senha } });

const entrar = (email: string, senha: string): Promise<Resposta> =>
  chamar('/auth/login', { metodo: 'POST', corpo: { email, password: senha, stay_signed_in: false } });

async function vinculosDe(userId: string): Promise<{ provider: string; temCredencial: boolean }[]> {
  const linhas = await banco.db
    .selectFrom('user_identities')
    .leftJoin('local_credentials', 'local_credentials.identity_id', 'user_identities.id')
    .select(['user_identities.provider as provider', 'local_credentials.identity_id as credencial'])
    .where('user_identities.user_id', '=', userId)
    .orderBy('user_identities.provider')
    .execute();
  return linhas.map((l) => ({ provider: l.provider, temCredencial: l.credencial !== null }));
}

async function tokensPendentes(
  userId: string,
  proposito: 'password_reset' | 'email_verify',
): Promise<number> {
  const linha = await banco.db
    .selectFrom('verification_tokens')
    .select((eb) => eb.fn.countAll<string>().as('quantos'))
    .where('user_id', '=', userId)
    .where('purpose', '=', proposito)
    .where('consumed_at', 'is', null)
    .executeTakeFirstOrThrow();
  return Number(linha.quantos);
}

const tokensDeRedefinicaoPendentes = (userId: string): Promise<number> =>
  tokensPendentes(userId, 'password_reset');

async function trilhaDaRedefinicao(userId: string): Promise<unknown[]> {
  const linhas = await banco.db
    .selectFrom('audit.events')
    .select(['metadata'])
    .where('actor_user_id', '=', userId)
    .where('action', '=', 'auth.password_reset_completed')
    .execute();
  return linhas.map((l) => l.metadata);
}

/** Deixa a conta como as levadas de um banco para outro: sem vínculo nenhum. */
async function tirarTodosOsVinculos(userId: string): Promise<void> {
  await banco.db.deleteFrom('user_identities').where('user_id', '=', userId).execute();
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
    // Teto desligado: cada caso cria a própria conta, e o teto de cadastro por
    // IP não é o assunto deste arquivo.
    teto: tetoDeTeste(criarContadorDesligado()),
    reautenticacao: (request, escopo) => verificarReautenticacao(request, escopo),
  });

  const trilha = criarTrilhaDeAuditoria({
    db,
    ids,
    clock: systemClock,
    ipHmacKey: config.ipHmacKey,
    onFailure: (erro) => {
      console.error('trilha de auditoria não gravou durante o teste:', erro);
    },
  });
  const repositorio = criarIdentityRepository(db, ids);
  const mailer: Mailer = {
    enviar: (mensagem: Mensagem) => {
      if (carteiroForaDoArPara?.(mensagem) === true) {
        return Promise.reject(new Error('provedor de e-mail fora do ar (teste)'));
      }
      caixaDeEntrada.push(mensagem);
      return Promise.resolve();
    },
  };
  const auth = criarAuthService({
    urlDeMidia: (chave: string) => `https://midia.invalido/${chave}`,
    removerPushDaConta: () => Promise.resolve(0),
    apagarLocalizacaoDaSessao: (dono, familia) =>
      criarLocalizacaoDeReferenciaRepository(db).apagar(dono, familia),
    repositorio,
    assinador,
    trilha,
    ids,
    clock: systemClock,
    janelas: config.session,
    hmacDeIp: (ip) => hmacDeEnderecoIp(ip, config.ipHmacKey),
    mailer,
    registrarOcorrencia: (campos) => {
      ocorrencias.push(campos);
    },
    baseDaWeb: config.publicBaseUrl,
    avisarTitular: criarAvisoDeReusoAoTitular({
      repositorio,
      mailer,
      ids,
      baseDaWeb: config.publicBaseUrl,
      registrarOcorrencia: () => {},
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
    if (contasCriadas.length > 0) {
      await banco.db.deleteFrom('users').where('id', 'in', contasCriadas).execute();
    }
    await banco.close();
  }
});

void describe('redefinição pelo link: a senha é gravada tenha a conta credencial local ou não', () => {
  void it('conta com credencial local: a senha troca e a antiga deixa de entrar', async () => {
    const conta = await criarConta('com-credencial');
    const token = await pedirLink(conta);

    assert.equal((await conferirLink(token)).status, 200);
    const salvar = await salvarSenha(token, SENHA_NOVA);
    assert.equal(salvar.status, 204, `a redefinição não completou: ${JSON.stringify(salvar.corpo)}`);

    assert.equal((await entrar(conta.email, SENHA_NOVA)).status, 200, 'a senha nova tem de entrar');
    assert.equal((await entrar(conta.email, SENHA_DO_CADASTRO)).status, 401, 'a antiga não entra mais');
    assert.deepEqual(await vinculosDe(conta.id), [{ provider: 'local', temCredencial: true }]);
    assert.deepEqual(
      await trilhaDaRedefinicao(conta.id),
      [null],
      'credencial que já existia é regravada: a trilha não diz que ela nasceu aqui',
    );
  });

  void it('conta só com vínculo de provedor externo: ganha o vínculo local e a senha, e o externo fica', async () => {
    const conta = await criarConta('so-externo');
    await tirarTodosOsVinculos(conta.id);
    await banco.db
      .insertInto('user_identities')
      .values({
        id: randomUUID(),
        user_id: conta.id,
        provider: 'google',
        provider_subject: `sub-de-teste-${randomUUID()}`,
        email_at_provider: conta.email,
        linked_at: new Date(),
      })
      .execute();
    assert.equal((await entrar(conta.email, SENHA_DO_CADASTRO)).status, 401, 'sem senha, não entra');

    const token = await pedirLink(conta);
    assert.equal((await conferirLink(token)).status, 200);
    const salvar = await salvarSenha(token, SENHA_NOVA);
    assert.equal(
      salvar.status,
      204,
      `a conta sem credencial local recebeu ${String(salvar.status)} ${tipoDoProblema(salvar)}: ` +
        'é o defeito de 15/12/2026 de volta ("este link expirou" ao salvar a senha).',
    );

    assert.equal((await entrar(conta.email, SENHA_NOVA)).status, 200);
    assert.deepEqual(await vinculosDe(conta.id), [
      { provider: 'google', temCredencial: false },
      { provider: 'local', temCredencial: true },
    ]);
    assert.deepEqual(await trilhaDaRedefinicao(conta.id), [{ credential_created: true }]);
  });

  void it('conta sem vínculo nenhum (levada sem as tabelas de autenticação): ganha o vínculo local e a senha', async () => {
    const conta = await criarConta('sem-vinculo');
    await tirarTodosOsVinculos(conta.id);
    assert.deepEqual(await vinculosDe(conta.id), []);

    const token = await pedirLink(conta);
    assert.equal((await conferirLink(token)).status, 200, 'a página abre: o link vale');
    const salvar = await salvarSenha(token, SENHA_NOVA);
    assert.equal(
      salvar.status,
      204,
      `a conta sem vínculo recebeu ${String(salvar.status)} ${tipoDoProblema(salvar)}: ` +
        'é o defeito de 15/12/2026 de volta ("este link expirou" ao salvar a senha).',
    );

    assert.equal((await entrar(conta.email, SENHA_NOVA)).status, 200, 'a conta volta a entrar');
    assert.deepEqual(await vinculosDe(conta.id), [{ provider: 'local', temCredencial: true }]);
    assert.deepEqual(await trilhaDaRedefinicao(conta.id), [{ credential_created: true }]);
    assert.equal(await tokensDeRedefinicaoPendentes(conta.id), 0);

    const deNovo = await salvarSenha(token, 'outra-frase-bem-comprida-3');
    assert.equal(deNovo.status, 410, 'o link continua de uso único');
    assert.match(tipoDoProblema(deNovo), /verification-token-expired$/);
  });

  void it('a redefinição não marca o e-mail como verificado', async () => {
    const conta = await criarConta('nao-verifica');
    await tirarTodosOsVinculos(conta.id);
    const token = await pedirLink(conta);
    assert.equal((await salvarSenha(token, SENHA_NOVA)).status, 204);

    const linha = await banco.db
      .selectFrom('users')
      .select(['email_verified_at'])
      .where('id', '=', conta.id)
      .executeTakeFirstOrThrow();
    assert.equal(
      linha.email_verified_at,
      null,
      'só a confirmação de e-mail marca o endereço como verificado; a redefinição nunca marcou',
    );
  });

  void it('conta que deixou de estar viva: 410, e o consumo do token é desfeito', async () => {
    const conta = await criarConta('apagada');
    const token = await pedirLink(conta);
    await banco.db.updateTable('users').set({ deleted_at: new Date() }).where('id', '=', conta.id).execute();

    const salvar = await salvarSenha(token, SENHA_NOVA);
    assert.equal(salvar.status, 410);
    assert.match(tipoDoProblema(salvar), /verification-token-expired$/);
    assert.equal(
      await tokensDeRedefinicaoPendentes(conta.id),
      1,
      'o token voltou a pendente: consumo e gravação moram na mesma transação, e a ' +
        'recusa desfaz os dois. Com o consumo fora da transação ele ficaria queimado.',
    );
    assert.deepEqual(await trilhaDaRedefinicao(conta.id), [], 'nada aconteceu, nada é registrado');
  });

  void it('senha recusada não gasta o link: a pessoa corrige e salva com o mesmo', async () => {
    const conta = await criarConta('senha-fraca');
    await tirarTodosOsVinculos(conta.id);
    const token = await pedirLink(conta);

    const fraca = await salvarSenha(token, '            ');
    assert.equal(fraca.status, 422);
    assert.match(tipoDoProblema(fraca), /weak-password$/);
    assert.equal(await tokensDeRedefinicaoPendentes(conta.id), 1);

    assert.equal((await salvarSenha(token, SENHA_NOVA)).status, 204);
  });
});

void describe('o aviso de senha alterada sai depois de gravar e não derruba a troca', () => {
  void it('provedor de e-mail fora do ar no aviso: 204, a senha nova entra e a falha fica no log', async () => {
    const conta = await criarConta('aviso-fora-do-ar');
    const token = await pedirLink(conta);
    const ocorrenciasAntes = ocorrencias.length;

    // Só o AVISO falha: o e-mail do link já saiu, e é ele que trouxe o token.
    carteiroForaDoArPara = (m) => m.para === conta.email && m.assunto === 'Sua senha do Bichu foi alterada';
    let salvar: Resposta;
    try {
      salvar = await salvarSenha(token, SENHA_NOVA);
    } finally {
      carteiroForaDoArPara = undefined;
    }

    assert.equal(
      salvar.status,
      204,
      'a senha já estava gravada quando o aviso falhou: a resposta tem de ser sucesso, ' +
        `e veio ${String(salvar.status)} ${JSON.stringify(salvar.corpo)}`,
    );
    assert.equal((await entrar(conta.email, SENHA_NOVA)).status, 200, 'a senha nova tem de entrar');
    assert.equal((await entrar(conta.email, SENHA_DO_CADASTRO)).status, 401, 'a antiga não entra mais');
    assert.equal((await conferirLink(token)).status, 410, 'o link foi gasto uma vez só');
    assert.equal((await trilhaDaRedefinicao(conta.id)).length, 1, 'a trilha registra a troca');

    const falhas = ocorrencias.slice(ocorrenciasAntes).filter((o) => o['evento'] === 'email.send_failed');
    assert.equal(falhas.length, 1);
    assert.equal(falhas[0]?.['proposito'], 'password_reset_done');
    assert.equal(falhas[0]?.['userId'], conta.id);
  });
});

void describe('pedir de novo invalida o link anterior (promessa de requestPasswordReset)', () => {
  void it('o primeiro link recusa na conferência e ao salvar; o segundo funciona', async () => {
    const conta = await criarConta('dois-pedidos');
    const primeiro = await pedirLink(conta);
    assert.equal((await conferirLink(primeiro)).status, 200, 'antes do segundo pedido, o primeiro vale');

    const segundo = await pedirLink(conta);
    assert.notEqual(primeiro, segundo);

    const conferencia = await conferirLink(primeiro);
    assert.equal(
      conferencia.status,
      410,
      'o primeiro link continuou valendo depois do segundo pedido: o contrato diz que ' +
        'pedir de novo invalida o token anterior.',
    );
    assert.match(tipoDoProblema(conferencia), /verification-token-expired$/);

    const salvarComOPrimeiro = await salvarSenha(primeiro, SENHA_NOVA);
    assert.equal(salvarComOPrimeiro.status, 410);
    assert.match(tipoDoProblema(salvarComOPrimeiro), /verification-token-expired$/);
    assert.equal((await entrar(conta.email, SENHA_DO_CADASTRO)).status, 200, 'a senha não mudou');

    assert.equal((await conferirLink(segundo)).status, 200);
    assert.equal((await salvarSenha(segundo, SENHA_NOVA)).status, 204);
    assert.equal((await entrar(conta.email, SENHA_NOVA)).status, 200);
  });

  void it('só um link de redefinição fica pendente por conta, e o de outro propósito não é tocado', async () => {
    const conta = await criarConta('um-pendente');
    assert.equal(await tokensPendentes(conta.id, 'email_verify'), 1, 'o cadastro emitiu a confirmação de e-mail');

    await pedirLink(conta);
    await pedirLink(conta);
    await pedirLink(conta);

    assert.equal(await tokensDeRedefinicaoPendentes(conta.id), 1);
    assert.equal(
      await tokensPendentes(conta.id, 'email_verify'),
      1,
      'pedir a redefinição não invalida o link de confirmação de e-mail: a promessa é ' +
        'por propósito',
    );
  });

  void it('pedidos simultâneos deixam um link vivo só', async () => {
    const conta = await criarConta('simultaneos');
    const respostas = await Promise.all(
      [1, 2, 3].map(() =>
        chamar('/auth/password-reset', { metodo: 'POST', corpo: { email: conta.email } }),
      ),
    );
    assert.deepEqual(respostas.map((r) => r.status), [202, 202, 202]);
    assert.equal(await tokensDeRedefinicaoPendentes(conta.id), 1);
  });
});
