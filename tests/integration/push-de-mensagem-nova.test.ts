/**
 * **O PUSH DE MENSAGEM NOVA, contra o Postgres de verdade (cliente, 23/12/2026).**
 *
 * A cadeia inteira menos o FCM: o envio pelo serviço de verdade grava a
 * mensagem E o trabalho na fila; o trabalho é lido como o worker o lê (a
 * origem Kysely, o repositório de conversas visto por quem recebe, o registro
 * de aparelhos); e a entrega cai num remetente de push dublado, que é o único
 * dublê deste arquivo e o que registra a quem cada push foi.
 *
 * As iscas do pedido: quem envia não recebe; bloqueado não recebe; aparelho
 * revogado não recebe; a falha do FCM não derruba o envio da mensagem.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';

import { createDb, type Db, type DbHandle } from '../../src/shared/db/pool.js';
import { criarJobQueue } from '../../src/shared/queue/kysely-job-queue.js';
import { criarConversationRepository } from '../../src/modules/messaging/adapters/persistence/kysely-conversation-repository.js';
import { criarFotoDaConversa } from '../../src/modules/messaging/adapters/persistence/kysely-foto-da-conversa.js';
import { criarFilaDoAvisoDeMensagem } from '../../src/modules/messaging/adapters/persistence/fila-do-aviso-de-mensagem.js';
import { criarOrigemDaMensagemParaAviso } from '../../src/modules/messaging/adapters/persistence/kysely-origem-da-mensagem-para-aviso.js';
import { criarLeitorDeEvidenciasDeCanal } from '../../src/shared/db/canal-de-contato-confirmado.js';
import { ConversationService } from '../../src/modules/messaging/application/conversation-service.js';
import {
  avisarMensagemNova,
  criarLeituraDaMensagemParaAviso,
} from '../../src/modules/messaging/application/avisar-mensagem-nova.js';
import { TRABALHO_DO_AVISO_DE_MENSAGEM } from '../../src/modules/messaging/ports/aviso-de-mensagem.js';
import { criarAvisoDeMensagemPorPush } from '../../src/modules/notifications/adapters/external/aviso-de-mensagem-por-push.js';
import { criarRegistroDeAparelhos } from '../../src/modules/notifications/adapters/persistence/kysely-registro-de-aparelhos.js';
import {
  PushNaoEnviadoError,
  type MensagemDePush,
  type PushSender,
  type ResultadoDoEnvio,
} from '../../src/modules/notifications/ports/push-sender.js';
import type { AuditLog } from '../../src/modules/audit/ports/audit-log.js';
import { systemClock, type Clock } from '../../src/shared/time/clock.js';
import type {
  ConversationId,
  FoundReportId,
  Instant,
  OpaqueToken,
  PetId,
  UserId,
} from '../../src/shared/types/brands.js';

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];

/** `.invalid` é reservado por RFC 2606: nenhum e-mail sai daqui para o mundo. */
const DOMINIO_DE_TESTE = 'exemplo.invalid';
const AGORA = 1_790_000_000_000 as Instant;
const ALFABETO_DA_PLAQUINHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

let banco: DbHandle;
let db: Db;
let cliente: pg.Client;
let especie: string;
let porte: string;
const contasCriadas: UserId[] = [];
const avisosCriados: FoundReportId[] = [];
const trabalhosVistos: string[] = [];

const ids = {
  uuidv7: () => randomUUID(),
  opaqueToken: () => randomUUID().replace(/-/g, '').slice(0, 22) as unknown as OpaqueToken,
  random128: () => randomBytes(16),
  random80: () => randomBytes(10),
};

const trilhaInerte = {
  record: () => Promise.resolve(),
  recordIn: () => Promise.resolve(),
} as unknown as AuditLog;

function refPublica(): string {
  return randomUUID().replace(/-/g, '').slice(0, 22);
}

function chamador(userId: UserId) {
  return { userId, correlationId: 'corr-push', ip: '203.0.113.7' };
}

async function criarConta(nome: string | null): Promise<UserId> {
  const id = randomUUID() as UserId;
  await cliente.query(
    `INSERT INTO users (id, email, display_name, public_ref, email_verified_at)
     VALUES ($1, $2, $3, $4, now())`,
    [id, `push-msg-${id}@${DOMINIO_DE_TESTE}`, nome, refPublica()],
  );
  contasCriadas.push(id);
  return id;
}

async function criarPet(dono: UserId, nome: string): Promise<PetId> {
  const id = randomUUID() as PetId;
  await cliente.query(
    'INSERT INTO pets (id, owner_user_id, name, species_code, size_code) VALUES ($1,$2,$3,$4,$5)',
    [id, dono, nome, especie, porte],
  );
  return id;
}

async function abrirConversaDeAchado(
  pet: PetId,
  achadorComConta: UserId | null,
): Promise<ConversationId> {
  const aviso = randomUUID() as FoundReportId;
  const tag = randomUUID();
  const resumo = createHash('sha256').update(`tag-${tag}`).digest();
  const sufixo = [...resumo.subarray(0, 4)]
    .map((b) => ALFABETO_DA_PLAQUINHA[b % ALFABETO_DA_PLAQUINHA.length])
    .join('');
  await cliente.query(
    'INSERT INTO pet_tags (id, pet_id, code_hash, code_suffix) VALUES ($1,$2,$3,$4)',
    [tag, pet, resumo, sufixo],
  );
  await cliente.query(
    `INSERT INTO found_reports
       (id, origin, tag_id, pet_id, finder_display_name,
        finder_token_hash, finder_token_expires_at, found_at)
     VALUES ($1, 'tag_scan', $2, $3, 'Josiane', $4, now() + interval '30 days', now())`,
    [aviso, tag, pet, createHash('sha256').update(aviso).digest()],
  );
  avisosCriados.push(aviso);
  const conversa = randomUUID() as ConversationId;
  await cliente.query(
    `INSERT INTO conversations (id, found_report_id, pet_id, tutor_user_id, finder_user_id)
     SELECT $1, $2, p.id, p.owner_user_id, $3 FROM pets p WHERE p.id = $4`,
    [conversa, aviso, achadorComConta, pet],
  );
  return conversa;
}

/** Conexão aceita e a conversa dela, com o par na ordem que o índice cobra. */
async function abrirConversaDeConexao(a: UserId, b: UserId): Promise<ConversationId> {
  const [baixo, alto] = a < b ? [a, b] : [b, a];
  await cliente.query(
    `INSERT INTO user_connections
       (id, ref, requester_user_id, addressee_user_id, pair_low, pair_high,
        state, origin, expires_at, responded_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'accepted', 'anchored_case',
             now() + interval '30 days', now())`,
    [randomUUID(), refPublica(), a, b, baixo, alto],
  );
  const conversa = randomUUID() as ConversationId;
  await cliente.query(
    `INSERT INTO conversations (id, origin, tutor_user_id, finder_user_id)
     VALUES ($1, 'connection', $2, $3)`,
    [conversa, baixo, alto],
  );
  return conversa;
}

async function bloquear(quem: UserId, alvo: UserId): Promise<void> {
  await cliente.query(
    'INSERT INTO user_blocks (id, blocker_user_id, blocked_user_id) VALUES ($1,$2,$3)',
    [randomUUID(), quem, alvo],
  );
}

async function darAparelho(
  dono: UserId,
  rotulo: string,
  permissao: 'granted' | 'denied' = 'granted',
): Promise<{ id: string; token: string }> {
  const token = `fcm-${randomUUID()}-${rotulo}`;
  const r = await criarRegistroDeAparelhos(db, ids).registrar(
    dono,
    {
      plataforma: 'android',
      pushToken: token,
      permissao,
      versaoDoApp: '1.0.3',
      versaoDoSistema: '15',
    },
    AGORA,
  );
  return { id: r.aparelho.id, token };
}

function servico(relogio: Clock = { now: () => AGORA }): ConversationService {
  return new ConversationService({
    repositorio: criarConversationRepository(db),
    evidencias: criarLeitorDeEvidenciasDeCanal(db),
    fotos: criarFotoDaConversa(db),
    ids,
    clock: relogio,
    trilha: trilhaInerte,
    avisoDeMensagem: criarFilaDoAvisoDeMensagem(criarJobQueue(db, ids)),
  });
}

/** O remetente de push dublado: registra cada envio e responde pelo token. */
function remetente(
  resposta: (m: MensagemDePush) => ResultadoDoEnvio | Error = () => 'aceito',
): PushSender & { enviados: MensagemDePush[] } {
  const enviados: MensagemDePush[] = [];
  return {
    transporte: 'teste',
    enviados,
    enviar(m) {
      enviados.push(m);
      const r = resposta(m);
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
  };
}

/** O trabalho que o envio deixou na fila para esta mensagem. */
async function trabalhoDa(mensagemId: string): Promise<{ id: string; kind: string } | undefined> {
  const r = await cliente.query<{ id: string; kind: string }>(
    `SELECT id, kind FROM jobs WHERE payload->>'message_id' = $1`,
    [mensagemId],
  );
  for (const linha of r.rows) trabalhosVistos.push(linha.id);
  return r.rows[0];
}

/** O que o worker faz com o trabalho, com a fiação dele e o remetente dado. */
async function processar(mensagemId: string, push: PushSender) {
  const registro = criarRegistroDeAparelhos(db, ids);
  return avisarMensagemNova(
    {
      leitura: criarLeituraDaMensagemParaAviso({
        origem: criarOrigemDaMensagemParaAviso(db),
        conversas: criarConversationRepository(db),
      }),
      entrega: criarAvisoDeMensagemPorPush({
        aparelhos: registro,
        push,
        revogarPorTokenRecusado: async (token) => (await registro.revogarPorToken(token)) !== null,
      }),
    },
    mensagemId,
  );
}

async function refDa(conversa: ConversationId): Promise<string> {
  const r = await cliente.query<{ ref: string }>('SELECT ref FROM conversations WHERE id = $1', [
    conversa,
  ]);
  return r.rows[0]?.ref ?? '';
}

before(async () => {
  assert.ok(
    CONEXAO !== undefined && CONEXAO !== '',
    'DATABASE_URL não está definida. Esta suíte REPROVA sem banco em vez de se pular.',
  );
  banco = createDb(CONEXAO);
  db = banco.db;
  cliente = new pg.Client({ connectionString: CONEXAO });
  await cliente.connect();
  const especies = await cliente.query<{ code: string }>('SELECT code FROM ref_species LIMIT 1');
  const portes = await cliente.query<{ code: string }>('SELECT code FROM ref_sizes LIMIT 1');
  assert.ok(especies.rows[0] !== undefined && portes.rows[0] !== undefined);
  especie = especies.rows[0].code;
  porte = portes.rows[0].code;
});

after(async () => {
  if (trabalhosVistos.length > 0) {
    await cliente.query('DELETE FROM jobs WHERE id = ANY($1::uuid[])', [trabalhosVistos]);
  }
  if (contasCriadas.length > 0) {
    await cliente.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [contasCriadas]);
  }
  if (avisosCriados.length > 0) {
    await cliente.query('DELETE FROM found_reports WHERE id = ANY($1::uuid[])', [avisosCriados]);
  }
  await cliente.end();
  await banco.close();
});

void describe('a referência pública da conversa (migração 20261223000201)', () => {
  void it('toda conversa nasce com uma `ref` de 22 símbolos base64url, e cada uma é sua', async () => {
    const tutor = await criarConta('Leandro');
    const pet = await criarPet(tutor, 'Thor');
    const a = await abrirConversaDeAchado(pet, null);
    const b = await abrirConversaDeAchado(pet, null);
    const [refA, refB] = [await refDa(a), await refDa(b)];
    assert.match(refA, /^[A-Za-z0-9_-]{22}$/);
    assert.match(refB, /^[A-Za-z0-9_-]{22}$/);
    assert.notEqual(refA, refB);
  });

  void it('o índice único recusa a mesma `ref` em duas conversas', async () => {
    const tutor = await criarConta('Leandro');
    const pet = await criarPet(tutor, 'Thor');
    const a = await abrirConversaDeAchado(pet, null);
    const b = await abrirConversaDeAchado(pet, null);
    await assert.rejects(
      cliente.query('UPDATE conversations SET ref = (SELECT ref FROM conversations WHERE id = $1) WHERE id = $2', [a, b]),
      /conversations_ref_unica/,
    );
  });

  void it('`?ref=` acha a conversa para quem participa, e NADA para um terceiro', async () => {
    const tutor = await criarConta('Leandro');
    const achador = await criarConta('Josiane Souza');
    const intruso = await criarConta('Outra Pessoa');
    const pet = await criarPet(tutor, 'Thor');
    const conversa = await abrirConversaDeAchado(pet, achador);
    const ref = await refDa(conversa);
    const repo = criarConversationRepository(db);
    const pagina = { limit: 1, depoisDe: undefined, termo: undefined, ref };

    const doAchador = await repo.listarDoChamador(achador, pagina);
    assert.deepEqual(doAchador.map((c) => c.id), [conversa]);
    assert.equal(await repo.contarDoChamador(achador, undefined, ref), 1);

    assert.deepEqual(await repo.listarDoChamador(intruso, pagina), []);
    assert.equal(await repo.contarDoChamador(intruso, undefined, ref), 0);
  });
});

void describe('o envio enfileira, e o worker entrega a quem recebe', () => {
  void it('o tutor escreve: o trabalho nasce, e o push vai SÓ aos aparelhos do achador', async () => {
    const tutor = await criarConta('Leandro Panegassi');
    const achador = await criarConta('Josiane Souza');
    const pet = await criarPet(tutor, 'Thor');
    const conversa = await abrirConversaDeAchado(pet, achador);
    const doTutor = await darAparelho(tutor, 'tutor');
    const doAchador = await darAparelho(achador, 'achador');

    const mensagem = await servico().enviar(conversa, 'Oi, ele está bem?', chamador(tutor));
    const trabalho = await trabalhoDa(mensagem.id);
    assert.equal(trabalho?.kind, TRABALHO_DO_AVISO_DE_MENSAGEM);

    const push = remetente();
    const desfecho = await processar(mensagem.id, push);
    assert.deepEqual(desfecho, { tipo: 'avisado', aceitos: 1, falhos: 0, semAparelho: false });
    assert.deepEqual(push.enviados.map((m) => m.token), [doAchador.token]);
    assert.ok(
      !push.enviados.some((m) => m.token === doTutor.token),
      'ISCA: quem enviou recebeu o próprio push',
    );
    const [enviado] = push.enviados;
    assert.equal(enviado?.titulo, 'Leandro');
    assert.equal(enviado?.corpo, 'Oi, ele está bem?');
    assert.deepEqual(enviado?.dados, { tipo: 'mensagemNova', ref: await refDa(conversa) });
    assert.equal(enviado?.chaveDeAgrupamento, `mensagemNova:${await refDa(conversa)}`);
  });

  void it('na conversa de conexão o outro lado recebe, nos dois sentidos', async () => {
    const eu = await criarConta('Leandro');
    const ela = await criarConta('Marina Couto');
    const conversa = await abrirConversaDeConexao(eu, ela);
    const meu = await darAparelho(eu, 'eu');
    const dela = await darAparelho(ela, 'ela');

    const minha = await servico().enviar(conversa, 'Oi, Marina!', chamador(eu));
    await trabalhoDa(minha.id);
    const push1 = remetente();
    await processar(minha.id, push1);
    assert.deepEqual(push1.enviados.map((m) => m.token), [dela.token]);
    assert.equal(push1.enviados[0]?.titulo, 'Leandro');

    const resposta = await servico().enviar(conversa, 'Oi!', chamador(ela));
    await trabalhoDa(resposta.id);
    const push2 = remetente();
    await processar(resposta.id, push2);
    assert.deepEqual(push2.enviados.map((m) => m.token), [meu.token]);
    assert.equal(push2.enviados[0]?.titulo, 'Marina');
  });

  void it('o achador sem conta não tem aparelho: o trabalho termina sem push', async () => {
    const tutor = await criarConta('Leandro');
    const pet = await criarPet(tutor, 'Thor');
    const conversa = await abrirConversaDeAchado(pet, null);
    await darAparelho(tutor, 'tutor');
    const mensagem = await servico().enviar(conversa, 'Obrigado!', chamador(tutor));
    await trabalhoDa(mensagem.id);
    const push = remetente();
    assert.deepEqual(await processar(mensagem.id, push), { tipo: 'sem_conta_do_outro_lado' });
    assert.equal(push.enviados.length, 0);
  });

  void it('quem já abriu a conversa antes do worker não recebe', async () => {
    const tutor = await criarConta('Leandro');
    const achador = await criarConta('Josiane');
    const pet = await criarPet(tutor, 'Thor');
    const conversa = await abrirConversaDeAchado(pet, achador);
    await darAparelho(achador, 'achador');
    const mensagem = await servico().enviar(conversa, 'Oi', chamador(tutor));
    await trabalhoDa(mensagem.id);
    // O relogio do SISTEMA, e nao o fixo dos outros casos: `created_at` da
    // mensagem e o `now()` do banco, e a leitura gravada com o instante fixo
    // (anterior) deixaria a mensagem sempre nao lida.
    await servico(systemClock).buscar(conversa, chamador(achador), {
      limit: 20,
      depoisDe: undefined,
    });
    const push = remetente();
    assert.deepEqual(await processar(mensagem.id, push), { tipo: 'ja_lida' });
    assert.equal(push.enviados.length, 0);
  });
});

void describe('ISCA: bloqueio', () => {
  void it('bloqueio entre as contas depois da mensagem: o worker não manda', async () => {
    const eu = await criarConta('Leandro');
    const ela = await criarConta('Marina');
    const conversa = await abrirConversaDeConexao(eu, ela);
    await darAparelho(ela, 'ela');
    const mensagem = await servico().enviar(conversa, 'Oi', chamador(eu));
    await trabalhoDa(mensagem.id);
    await bloquear(ela, eu);
    const push = remetente();
    assert.deepEqual(await processar(mensagem.id, push), { tipo: 'conversa_fechada' });
    assert.equal(push.enviados.length, 0);
  });

  void it('bloqueio antes: o envio é recusado e nenhum trabalho nasce', async () => {
    const eu = await criarConta('Leandro');
    const ela = await criarConta('Marina');
    const conversa = await abrirConversaDeConexao(eu, ela);
    await bloquear(ela, eu);
    await assert.rejects(() => servico().enviar(conversa, 'Oi', chamador(eu)));
    const r = await cliente.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM jobs j
         JOIN conversation_messages m ON m.id::text = j.payload->>'message_id'
        WHERE m.conversation_id = $1`,
      [conversa],
    );
    assert.equal(r.rows[0]?.n, '0');
  });
});

void describe('ISCA: aparelhos e falha do FCM', () => {
  void it('aparelho revogado e aparelho sem permissão ficam de fora; o ativo recebe', async () => {
    const tutor = await criarConta('Leandro');
    const achador = await criarConta('Josiane');
    const pet = await criarPet(tutor, 'Thor');
    const conversa = await abrirConversaDeAchado(pet, achador);
    const ativo = await darAparelho(achador, 'ativo');
    const revogado = await darAparelho(achador, 'revogado');
    const negado = await darAparelho(achador, 'negado', 'denied');
    await criarRegistroDeAparelhos(db, ids).revogarDoDono(achador, revogado.id);

    const mensagem = await servico().enviar(conversa, 'Oi', chamador(tutor));
    await trabalhoDa(mensagem.id);
    const push = remetente();
    await processar(mensagem.id, push);
    const tokens = push.enviados.map((m) => m.token);
    assert.deepEqual(tokens, [ativo.token]);
    assert.ok(!tokens.includes(revogado.token), 'o aparelho revogado recebeu');
    assert.ok(!tokens.includes(negado.token), 'o aparelho sem permissão recebeu');
  });

  void it('o FCM falha num aparelho: os outros recebem e a mensagem continua gravada', async () => {
    const tutor = await criarConta('Leandro');
    const achador = await criarConta('Josiane');
    const pet = await criarPet(tutor, 'Thor');
    const conversa = await abrirConversaDeAchado(pet, achador);
    const quebrado = await darAparelho(achador, 'quebrado');
    const bom = await darAparelho(achador, 'bom');

    const mensagem = await servico().enviar(conversa, 'Oi', chamador(tutor));
    await trabalhoDa(mensagem.id);
    const push = remetente((m) =>
      m.token === quebrado.token
        ? new PushNaoEnviadoError('transporte_fora', true, 'dublê de falha')
        : 'aceito',
    );
    const desfecho = await processar(mensagem.id, push);
    assert.deepEqual(desfecho, { tipo: 'avisado', aceitos: 1, falhos: 1, semAparelho: false });
    assert.ok(push.enviados.some((m) => m.token === bom.token));
    const gravada = await cliente.query('SELECT 1 FROM conversation_messages WHERE id = $1', [
      mensagem.id,
    ]);
    assert.equal(gravada.rowCount, 1, 'a falha do push desfez a mensagem');
  });

  void it('o token que o FCM diz que sumiu é revogado, e não recebe o próximo', async () => {
    const tutor = await criarConta('Leandro');
    const achador = await criarConta('Josiane');
    const pet = await criarPet(tutor, 'Thor');
    const conversa = await abrirConversaDeAchado(pet, achador);
    const morto = await darAparelho(achador, 'morto');

    const primeira = await servico().enviar(conversa, 'Oi', chamador(tutor));
    await trabalhoDa(primeira.id);
    await processar(primeira.id, remetente(() => 'aparelho-sumiu'));

    const segunda = await servico().enviar(conversa, 'Ainda aí?', chamador(tutor));
    await trabalhoDa(segunda.id);
    const push = remetente();
    await processar(segunda.id, push);
    assert.ok(!push.enviados.some((m) => m.token === morto.token));
  });
});
