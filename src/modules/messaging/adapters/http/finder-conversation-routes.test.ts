import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';

import { carregarContrato } from '../../../../shared/http/contract.js';
import { criarServidor } from '../../../../shared/http/server.js';
import { tetoDeTeste } from '../../../../shared/http/teto-de-teste.js';
import {
  criarContadorDesligado,
  criarContadorEmMemoria,
} from '../../../../shared/http/rate-limit.js';
import { hashDeToken } from '../../../../shared/crypto/digest.js';
import type { RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import type { RateLimitStore } from '../../../../shared/ports/rate-limit-store.js';
import type { AuditEvent } from '../../../audit/ports/audit-log.js';
import type { Clock, IdGenerator } from '../../../../shared/ports/index.js';
import type { AbsoluteUrl, ConversationId, Instant, OpaqueToken } from '../../../../shared/types/brands.js';
import { ConversaDoAchadorService } from '../../application/conversa-do-achador.js';
import type {
  ConversaDoAchador,
  ConversationRepository,
  MensagemGravada,
  NovaDenuncia,
  NovaMensagem,
} from '../../ports/conversation-repository.js';
import { registrarRotasDoAchador } from './finder-conversation-routes.js';
import { problemaDaResposta, respostaDeclarada } from '../../../../shared/http/problema-do-contrato.js';

const BASE_DE_PROBLEMA = 'https://api.bichu.test/problems' as AbsoluteUrl;
const DIA = 24 * 60 * 60 * 1000;
const AGORA = Date.parse('2026-09-23T12:00:00Z') as Instant;

const TOKEN = 'T'.repeat(21) + 'o'.repeat(22);
const OUTRO_TOKEN = 'X'.repeat(43);

const CONVERSA = '018f3a2b-0000-7000-8000-0000000000cc' as ConversationId;

const DO_TUTOR = {
  userId: '018f3a2b-0000-7000-8000-0000000000aa',
  email: 'leandro.tutor@exemplo.invalid',
  telefone: '+5511987654321',
  telefoneLocal: '11987654321',
  endereco: 'Rua das Acácias, 742',
  cep: '05422-030',
  sobrenome: 'Panegassi',
  caseId: '018f3a2b-0000-7000-8000-00000000ca5e',
  petId: '018f3a2b-0000-7000-8000-000000000be7',
};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

interface Cenario {
  readonly contador?: RateLimitStore;
  readonly bloqueada?: boolean;
  readonly encerrada?: boolean;
  readonly tokenVencidoPeloAviso?: boolean;
  readonly caso?: ConversaDoAchador['caso'];
  readonly bancoSemFiltro?: boolean;
  readonly mensagensDoAchadorEm24h?: number;
  readonly tutorDesabilitado?: boolean;
  /** A fila do push de mensagem nova recusa: o envio tem de sair `201` mesmo assim. */
  readonly filaDoAvisoFalha?: boolean;
}

interface Bancada {
  readonly app: RegistradorDeRotas;
  readonly argumentos: unknown[];
  readonly gravadas: NovaMensagem[];
  readonly denuncias: NovaDenuncia[];
  readonly bloqueios: number[];
  readonly retencoes: string[];
  readonly eventos: AuditEvent[];
  /** Os ids de mensagem que o envio entregou a fila do push. */
  readonly avisosEnfileirados: string[];
}

function mensagemComExtras(parcial: Partial<MensagemGravada>): MensagemGravada {
  return {
    id: '018f3a2b-0000-7000-8000-00000000e001',
    senderRole: 'tutor',
    body: 'Oi! Sou o tutor. Onde você está?',
    redactions: [],
    photoObjectKey: `found-reports/${DO_TUTOR.caseId}/original/abc`,
    createdAt: new Date(AGORA - 60_000),
    ...parcial,
    ...{ senderUserId: DO_TUTOR.userId, emailDoRemetente: DO_TUTOR.email },
  };
}

function bancada(cenario: Cenario = {}): Bancada {
  const argumentos: unknown[] = [];
  const gravadas: NovaMensagem[] = [];
  const denuncias: NovaDenuncia[] = [];
  const bloqueios: number[] = [];
  const retencoes: string[] = [];
  const eventos: AuditEvent[] = [];
  const avisosEnfileirados: string[] = [];
  const resumoCerto = hashDeToken(TOKEN);

  const conversa = {
    id: CONVERSA,
    petDisplayName: 'Aurora',
    encerradaEm: cenario.encerrada === true ? new Date(AGORA - DIA) : null,
    bloqueadaEm: cenario.bloqueada === true ? new Date(AGORA - DIA) : null,
    nomeDoTutor: `Leandro ${DO_TUTOR.sobrenome}`,
    nomeDoAchador: null,
    tutorDesabilitado: cenario.tutorDesabilitado === true,
    achadorDesabilitado: false,
    resumoDoToken: new Uint8Array(resumoCerto),
    tokenExpiraEm:
      cenario.tokenVencidoPeloAviso === true ? new Date(AGORA - DIA) : new Date(AGORA + 29 * DIA),
    caso: cenario.caso ?? null,
    ...{
      tutorUserId: DO_TUTOR.userId,
      emailDoTutor: DO_TUTOR.email,
      telefoneDoTutor: DO_TUTOR.telefone,
      enderecoDoTutor: `${DO_TUTOR.endereco}, CEP ${DO_TUTOR.cep}`,
      caseId: DO_TUTOR.caseId,
      petId: DO_TUTOR.petId,
    },
  } as ConversaDoAchador;

  const eDoToken = (resumo: Uint8Array): boolean =>
    cenario.bancoSemFiltro === true || Buffer.from(resumo).equals(resumoCerto);

  const historico: MensagemGravada[] = [
    mensagemComExtras({ senderRole: 'system', body: 'Alguém escaneou a plaquinha da Aurora.' }),
    mensagemComExtras({ id: '018f3a2b-0000-7000-8000-00000000e002' }),
    mensagemComExtras({
      id: '018f3a2b-0000-7000-8000-00000000e003',
      body: 'Me chama no [telefone removido].',
      redactions: [{ kind: 'phone', hint: 'telefone' }],
    }),
  ];

  const repositorio: ConversationRepository = {
    divulgarContatoSobConsentimento: () => {
      throw new Error('a divulgacao do contato e de `enrichFinderFoundReport`, nao destas rotas');
    },
    contarParaOSino: () => {
      throw new Error('as rotas do achador nao contam o sino de ninguem');
    },
    marcarListaVista: () => {
      throw new Error('o achador sem conta nao tem area de mensagens');
    },
    marcarConversaLida: () => {
      throw new Error('a leitura do achador sem conta nao e gravada por aqui');
    },
    buscarPeloTokenDoAchador: (resumo) => {
      argumentos.push(resumo);
      return Promise.resolve(eDoToken(resumo) ? conversa : undefined);
    },
    mensagensPeloTokenDoAchador: (resumo, pagina) => {
      argumentos.push(resumo, pagina);
      if (!eDoToken(resumo)) return Promise.resolve([]);
      return Promise.resolve(historico.slice(pagina.deslocamento, pagina.deslocamento + pagina.limit));
    },
    bloquearPeloChamador: () => Promise.reject(new Error('esta bancada é só do achador sem conta')),
    bloquearPeloAchador: (resumo, agora) => {
      argumentos.push(resumo, agora);
      bloqueios.push(agora);
      return Promise.resolve();
    },
    registrarDenuncia: (denuncia) => {
      argumentos.push(denuncia);
      denuncias.push(denuncia);
      return Promise.resolve();
    },
    gravarMensagem: (mensagem) => {
      argumentos.push(mensagem);
      gravadas.push(mensagem);
      return Promise.resolve(
        mensagemComExtras({
          id: mensagem.id,
          senderRole: mensagem.senderRole,
          body: mensagem.body,
          redactions: mensagem.redactions,
          createdAt: new Date(AGORA),
        }),
      );
    },
    gravarMensagemDeSistema: (mensagem) => {
      argumentos.push(mensagem);
      gravadas.push({ ...mensagem, senderRole: 'system', senderUserId: null });
      return Promise.resolve(mensagemComExtras({ id: mensagem.id, senderRole: 'system', body: mensagem.body }));
    },
    contarMensagensDoParticipante: (conversaId, papel, desde) => {
      argumentos.push(conversaId, papel, desde);
      return Promise.resolve(cenario.mensagensDoAchadorEm24h ?? 1);
    },
    reterParaRevisao: (conversaId, motivo) => {
      argumentos.push(conversaId, motivo);
      retencoes.push(motivo);
      return Promise.resolve();
    },
    abrirPorAviso: () => Promise.reject(new Error('fora desta bancada')),
    abrirPorConexao: () => Promise.reject(new Error('fora desta bancada')),
    porAviso: () => Promise.reject(new Error('fora desta bancada')),
    listarDoChamador: () => Promise.reject(new Error('fora desta bancada')),
    contarDoChamador: () => Promise.reject(new Error('fora desta bancada')),
    buscarDoChamador: () => Promise.reject(new Error('fora desta bancada')),
    mensagens: () => Promise.reject(new Error('fora desta bancada')),
    contarCasosDistintosDaConta: () => Promise.reject(new Error('o token não tem série de casos')),
  };

  let sequencia = 0;
  const ids: IdGenerator = {
    uuidv7: () => `018f3a2b-0000-7000-8000-0000000${String(10_000 + (sequencia += 1))}`,
    opaqueToken: () => 'nao-usado' as OpaqueToken,
    random128: () => new Uint8Array(16),
    random80: () => new Uint8Array(10),
  };
  const clock: Clock = { now: () => AGORA };

  const app = criarServidor({
    problemBaseUrl: BASE_DE_PROBLEMA,
    isProduction: false,
    teto: tetoDeTeste(cenario.contador ?? criarContadorEmMemoria(() => AGORA)),
    bodyLimitBytes: 1_048_576,
  });
  registrarRotasDoAchador(app, {
    conversas: new ConversaDoAchadorService({
      repositorio,
      fotos: {
        porUploadId: () => Promise.reject(new Error('fora desta bancada')),
        pelaReferenciaDoAchador: () => Promise.reject(new Error('fora desta bancada')),
      },
      ids,
      clock,
      trilha: {
        record: (evento) => {
          eventos.push(evento);
          return Promise.resolve();
        },
      },
      avisoDeMensagem: {
        enfileirar: (mensagemId) => {
          if (cenario.filaDoAvisoFalha === true) {
            return Promise.reject(new Error('fila fora do ar nesta bancada'));
          }
          avisosEnfileirados.push(mensagemId);
          return Promise.resolve();
        },
      },
    }),
    contrato: carregarContrato('api/openapi.yaml'),
    idempotencia: {
      reservar: () => Promise.resolve(undefined),
      concluir: () => Promise.resolve(),
      liberar: () => Promise.resolve(),
    },
    assinarFoto: (chave: string) =>
      Promise.resolve(`https://privado.invalid/${chave}` as AbsoluteUrl),
    clock,
  });

  return { app, argumentos, gravadas, denuncias, bloqueios, retencoes, eventos, avisosEnfileirados };
}

interface Resposta {
  readonly status: number;
  readonly corpo: Record<string, unknown>;
  readonly bruto: string;
  readonly cabecalhos: Record<string, unknown>;
}

async function pedir(
  app: RegistradorDeRotas,
  opcoes: { metodo?: 'GET' | 'POST'; url: string; token?: string | null; corpo?: unknown },
): Promise<Resposta> {
  const token = opcoes.token === undefined ? TOKEN : opcoes.token;
  const base = {
    method: opcoes.metodo ?? 'GET',
    url: opcoes.url,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  };
  const resposta = await app.inject(
    opcoes.corpo === undefined ? base : { ...base, payload: opcoes.corpo as object },
  );
  return {
    status: resposta.statusCode,
    corpo: resposta.body === '' ? {} : (JSON.parse(resposta.body) as Record<string, unknown>),
    bruto: resposta.body,
    cabecalhos: resposta.headers,
  };
}

function tipoDe(corpo: Record<string, unknown>): string | undefined {
  const { type } = corpo;
  return typeof type === 'string' ? type.slice(type.lastIndexOf('/') + 1) : undefined;
}

const OPERACOES: readonly {
  readonly operationId: string;
  readonly pedido: { metodo?: 'GET' | 'POST'; url: string; corpo?: unknown };
}[] = [
  { operationId: 'getFinderConversation', pedido: { url: '/finder/conversation' } },
  {
    operationId: 'postFinderMessage',
    pedido: { metodo: 'POST', url: '/finder/conversation/messages', corpo: { body: 'Oi' } },
  },
  { operationId: 'blockFinderConversation', pedido: { metodo: 'POST', url: '/finder/conversation/block' } },
  {
    operationId: 'reportFinderConversation',
    pedido: { metodo: 'POST', url: '/finder/conversation/report', corpo: { reason: 'spam' } },
  },
];

function corpoSemCorrelacao(resposta: Resposta): string {
  const resto = { ...resposta.corpo };
  delete resto['correlation_id'];
  delete resto['instance'];
  return JSON.stringify(resto);
}

function propriedadesDoContrato(nome: string): Set<string> {
  const spec = parseYaml(readFileSync('api/openapi.yaml', 'utf8')) as {
    components: { schemas: Record<string, { properties?: Record<string, unknown> }> };
  };
  const schema = spec.components.schemas[nome];
  assert.ok(schema?.properties !== undefined, `o contrato não declara ${nome}`);
  return new Set(Object.keys(schema.properties));
}

function exigirQueNaoVaza(resposta: Resposta, onde: string): void {
  const bruto = resposta.bruto;
  for (const proibido of [
    DO_TUTOR.email,
    DO_TUTOR.telefone,
    DO_TUTOR.telefoneLocal,
    '98765-4321',
    DO_TUTOR.endereco,
    DO_TUTOR.cep,
    DO_TUTOR.sobrenome,
    'found-reports/',
  ]) {
    assert.ok(!bruto.includes(proibido), `${onde}: \`${proibido}\` vazou para o achador: ${bruto}`);
  }
  const semCorrelacao = { ...resposta.corpo };
  delete semCorrelacao['correlation_id'];
  const texto = JSON.stringify(semCorrelacao);
  assert.doesNotMatch(texto, UUID, `${onde}: um UUID interno saiu para o achador: ${texto}`);
  for (const chave of ['"id"', '"case_id"', '"pet_id"', '"user_id"', '"tutor_user_id"', '"email"', '"phone"']) {
    assert.ok(!texto.includes(`${chave}:`), `${onde}: a chave ${chave} saiu para o achador: ${texto}`);
  }
}

void describe('getFinderConversation: a conversa pelo token, e só o que o contrato declara', () => {
  void it('200 com `FinderConversation` exato: sem id, sem case_id, participantes com dois campos', async () => {
    const { app } = bancada();
    const resposta = await pedir(app, { url: '/finder/conversation' });
    await app.close();

    assert.equal(resposta.status, 200);
    const declaradas = propriedadesDoContrato('FinderConversation');
    for (const chave of Object.keys(resposta.corpo)) {
      assert.ok(declaradas.has(chave), `\`${chave}\` não está em FinderConversation`);
    }
    assert.equal(resposta.corpo['pet_display_name'], 'Aurora');
    assert.equal(resposta.corpo['status'], 'open');
    assert.deepEqual(resposta.corpo['participants'], [
      { role: 'tutor', display_name: 'Leandro' },
      { role: 'finder', display_name: 'Quem achou' },
    ]);

    const daMensagem = propriedadesDoContrato('FinderMessage');
    const mensagens = resposta.corpo['messages'] as Record<string, unknown>[];
    assert.equal(mensagens.length, 3);
    for (const mensagem of mensagens) {
      for (const chave of Object.keys(mensagem)) {
        assert.ok(daMensagem.has(chave), `\`${chave}\` não está em FinderMessage`);
      }
    }
  });

  void it('NÃO VAZA: nem contato, nem sobrenome, nem id do tutor, nem UUID nenhum', async () => {
    const { app } = bancada();
    const resposta = await pedir(app, { url: '/finder/conversation' });
    await app.close();
    exigirQueNaoVaza(resposta, 'GET /finder/conversation');
  });

  void it('o cursor da próxima página é a posição, sem UUID dentro', async () => {
    const { app } = bancada();
    const primeira = await pedir(app, { url: '/finder/conversation?limit=2' });
    const cursor = primeira.corpo['next_cursor'];
    assert.equal(typeof cursor, 'string');
    assert.doesNotMatch(Buffer.from(cursor as string, 'base64url').toString('utf8'), UUID);

    const segunda = await pedir(app, {
      url: `/finder/conversation?limit=2&cursor=${encodeURIComponent(cursor as string)}`,
    });
    await app.close();
    const corpos = (segunda.corpo['messages'] as { body: string }[]).map((m) => m.body);
    assert.deepEqual(corpos, ['Me chama no [telefone removido].']);
    assert.equal(segunda.corpo['next_cursor'], null);
  });

  void it('com o caso encerrado e o token ainda válido: 200 em modo leitura, `closed`', async () => {
    const { app } = bancada({
      caso: { aberto: false, encerradoEm: new Date(AGORA - DIA) },
    });
    const resposta = await pedir(app, { url: '/finder/conversation' });
    await app.close();
    assert.equal(resposta.status, 200);
    assert.equal(resposta.corpo['status'], 'closed');
  });

  void it('com o caso ABERTO, o token vale depois dos 30 dias do aviso', async () => {
    const { app } = bancada({
      tokenVencidoPeloAviso: true,
      caso: { aberto: true, encerradoEm: null },
    });
    const resposta = await pedir(app, { url: '/finder/conversation' });
    await app.close();
    assert.equal(resposta.status, 200);
  });

});

void describe('o token, pelo que o CONTRATO declara (status e `type` lidos de api/openapi.yaml)', () => {
  const invalido = problemaDaResposta('FinderLinkInvalid');
  const vencido = problemaDaResposta('FinderAccessEnded');

  void it('as quatro operações declaram FinderLinkInvalid e FinderAccessEnded nos status do contrato', () => {
    for (const operacao of OPERACOES) {
      assert.equal(respostaDeclarada(operacao.operationId, invalido.status), 'FinderLinkInvalid');
      const doVencido = respostaDeclarada(operacao.operationId, vencido.status);
      if (operacao.operationId !== 'postFinderMessage') assert.equal(doVencido, 'FinderAccessEnded');
    }
  });

  void it('ausente, malformado, desconhecido e que não confere: o MESMO corpo de FinderLinkInvalid, nas quatro', async () => {
    const casos: { rotulo: string; token: string | null; cenario?: Cenario }[] = [
      { rotulo: 'ausente', token: null },
      { rotulo: 'malformado', token: 'curto' },
      { rotulo: 'desconhecido', token: OUTRO_TOKEN },
      { rotulo: 'que não confere', token: OUTRO_TOKEN, cenario: { bancoSemFiltro: true } },
    ];
    const corpos = new Set<string>();
    for (const operacao of OPERACOES) {
      for (const caso of casos) {
        const { app, gravadas, bloqueios, denuncias } = bancada(caso.cenario);
        const resposta = await pedir(app, { ...operacao.pedido, token: caso.token });
        await app.close();
        const onde = `${operacao.operationId}, token ${caso.rotulo}`;
        assert.equal(resposta.status, invalido.status, `${onde}: ${resposta.bruto}`);
        assert.equal(tipoDe(resposta.corpo), invalido.slug, onde);
        if (invalido.cabecalhos.includes('www-authenticate')) {
          assert.equal(resposta.cabecalhos['www-authenticate'], 'Bearer', `${onde}: sem WWW-Authenticate`);
        }
        assert.equal(gravadas.length + bloqueios.length + denuncias.length, 0, `${onde}: algo foi gravado`);
        corpos.add(corpoSemCorrelacao(resposta));
        exigirQueNaoVaza(resposta, onde);
      }
    }
    assert.equal(corpos.size, 1, `os corpos de ${invalido.slug} diferem entre os casos: ${[...corpos].join(' | ')}`);
  });

  void it('token vencido: FinderAccessEnded nas quatro, com corpo FIXO, sem o desfecho do caso', async () => {
    const desfechos = ['reunited', 'not_found', 'false_alarm'] as const;
    const corpos = new Set<string>();
    for (const operacao of OPERACOES) {
      for (const desfecho of desfechos) {
        const { app, gravadas, bloqueios, denuncias } = bancada({
          tokenVencidoPeloAviso: true,
          caso: { aberto: false, encerradoEm: new Date(AGORA - 40 * DIA), ...{ desfecho } },
        });
        const resposta = await pedir(app, operacao.pedido);
        await app.close();
        const onde = `${operacao.operationId}, desfecho ${desfecho}`;
        assert.equal(resposta.status, vencido.status, `${onde}: ${resposta.bruto}`);
        assert.equal(tipoDe(resposta.corpo), vencido.slug, onde);
        assert.ok(!resposta.bruto.includes('Aurora'), `${onde}: o nome do pet saiu no 410`);
        assert.doesNotMatch(resposta.bruto, /voltou|encontrad|alarme/i, `${onde}: o 410 conta o desfecho`);
        assert.equal(gravadas.length + bloqueios.length + denuncias.length, 0, `${onde}: algo foi gravado`);
        corpos.add(corpoSemCorrelacao(resposta));
        exigirQueNaoVaza(resposta, onde);
      }
    }
    assert.equal(corpos.size, 1, `o corpo do 410 varia: ${[...corpos].join(' | ')}`);
  });

  void it('o token em claro nunca chega à persistência: só o resumo', async () => {
    const bancadaDoCaso = bancada();
    const { app, argumentos } = bancadaDoCaso;
    await pedir(app, { url: '/finder/conversation' });
    await pedir(app, { metodo: 'POST', url: '/finder/conversation/messages', corpo: { body: 'Oi' } });
    await pedir(app, { metodo: 'POST', url: '/finder/conversation/block' });
    await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/report',
      corpo: { reason: 'spam' },
    });
    await app.close();

    assert.ok(argumentos.length > 0, 'o dublê não registrou argumento nenhum: o caso não mediu nada');
    const tudo = JSON.stringify(argumentos, (_chave, valor: unknown) =>
      valor instanceof Uint8Array ? Buffer.from(valor).toString('utf8') : valor,
    );
    assert.ok(!tudo.includes(TOKEN), 'o token em claro chegou ao repositório');
    assert.ok(
      argumentos.some((a) => a instanceof Uint8Array && Buffer.from(a).equals(hashDeToken(TOKEN))),
      'o resumo do token não chegou ao repositório: a consulta não está filtrando por ele',
    );
  });
});

void describe('postFinderMessage: canal mediado, redigido nos dois sentidos', () => {
  void it('201 com `FinderMessage` exato, e o telefone do achador retirado antes de gravar', async () => {
    const { app, gravadas } = bancada();
    const resposta = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      corpo: { body: 'Estou com ela! Me liga 11 99876-5432 ou achador@exemplo.invalid' },
    });
    await app.close();

    assert.equal(resposta.status, 201);
    const declaradas = propriedadesDoContrato('FinderMessage');
    for (const chave of Object.keys(resposta.corpo)) {
      assert.ok(declaradas.has(chave), `\`${chave}\` não está em FinderMessage`);
    }
    assert.equal(resposta.corpo['sender_role'], 'finder');
    assert.ok(!resposta.bruto.includes('99876-5432'), 'o telefone voltou na resposta');
    assert.ok(!resposta.bruto.includes('achador@exemplo.invalid'), 'o e-mail voltou na resposta');
    const tipos = (resposta.corpo['redactions'] as { kind: string }[]).map((r) => r.kind).sort();
    assert.deepEqual(tipos, ['email', 'phone']);

    const doAchador = gravadas.find((g) => g.senderRole === 'finder');
    assert.ok(doAchador !== undefined);
    assert.ok(!doAchador.body.includes('99876-5432'), 'o telefone foi gravado em claro');
    assert.equal(doAchador.senderUserId, null, 'quem escreve pelo token não é afirmado como conta');
    assert.ok(
      gravadas.some((g) => g.senderRole === 'system'),
      'o aviso do sistema sobre o dado retirado não foi gravado',
    );
    exigirQueNaoVaza(resposta, 'POST /finder/conversation/messages');
  });

  void it('conversa bloqueada ou encerrada: 410 `conversation-closed`, a mesma resposta', async () => {
    const corpos: string[] = [];
    for (const cenario of [{ bloqueada: true }, { encerrada: true }]) {
      const { app, gravadas } = bancada(cenario);
      const resposta = await pedir(app, {
        metodo: 'POST',
        url: '/finder/conversation/messages',
        corpo: { body: 'Oi' },
      });
      await app.close();
      assert.equal(resposta.status, 410);
      assert.equal(tipoDe(resposta.corpo), 'conversation-closed');
      assert.equal(gravadas.length, 0);
      corpos.push(`${String(resposta.corpo['title'])}|${String(resposta.corpo['detail'])}`);
    }
    assert.equal(corpos[0], corpos[1]);
  });

  void it('ISCA: tutor desabilitado trava o envio do ACHADOR por token, 410', async () => {
    const { app, gravadas } = bancada({ tutorDesabilitado: true });
    const resposta = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      corpo: { body: 'Oi' },
    });
    await app.close();
    assert.equal(resposta.status, 410);
    assert.equal(tipoDe(resposta.corpo), 'conversation-closed');
    assert.equal(
      gravadas.length,
      0,
      'gravou mensagem numa conversa cujo tutor desabilitou a conta',
    );
  });

  void it('ISCA: o nome do tutor desabilitado NÃO sai na resposta do achador', async () => {
    const { app } = bancada({ tutorDesabilitado: true });
    const resposta = await pedir(app, { metodo: 'GET', url: '/finder/conversation' });
    await app.close();
    assert.doesNotMatch(
      JSON.stringify(resposta.corpo),
      new RegExp(DO_TUTOR.sobrenome, 'u'),
      'o nome do tutor desabilitado continua saindo na resposta do achador. O cliente pediu ' +
        'que o nome também não identifique.',
    );
  });

  void it('INVARIANTE 1: a 201ª mensagem em 24 h é GRAVADA, e a conversa é retida em silêncio', async () => {
    const { app, gravadas, retencoes } = bancada({ mensagensDoAchadorEm24h: 201 });
    const resposta = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      corpo: { body: 'Ainda estou aqui com ela.' },
    });
    await app.close();
    assert.equal(resposta.status, 201);
    assert.equal(gravadas.length, 1);
    assert.deepEqual(retencoes, ['message_volume']);
    assert.ok(!resposta.bruto.includes('review'), 'a resposta avisou o remetente da retenção');
  });

  void it('a 31ª mensagem da hora é recusada com 429 e `Retry-After`', async () => {
    const { app } = bancada();
    for (let i = 0; i < 30; i += 1) {
      const ok = await pedir(app, {
        metodo: 'POST',
        url: '/finder/conversation/messages',
        corpo: { body: `mensagem ${String(i)}` },
      });
      assert.equal(ok.status, 201, `a ${String(i + 1)}ª foi recusada cedo demais`);
    }
    const estourou = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      corpo: { body: 'a trigésima primeira' },
    });
    await app.close();
    assert.equal(estourou.status, 429);
    assert.equal(tipoDe(estourou.corpo), 'rate-limited');
  });

  void it('ISCA: com o contador desligado, a 31ª passa, e o caso acima reprovaria', async () => {
    const { app } = bancada({ contador: criarContadorDesligado() });
    for (let i = 0; i < 30; i += 1) {
      await pedir(app, { metodo: 'POST', url: '/finder/conversation/messages', corpo: { body: 'x' } });
    }
    const trigesimaPrimeira = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      corpo: { body: 'x' },
    });
    await app.close();
    assert.equal(trigesimaPrimeira.status, 201);
  });

  void it('o teto é por TOKEN: estourar num não cala o achador de outra conversa', async () => {
    const contador = criarContadorEmMemoria(() => AGORA);
    const { app } = bancada({ contador });
    for (let i = 0; i <= 30; i += 1) {
      await pedir(app, { metodo: 'POST', url: '/finder/conversation/messages', corpo: { body: 'x' } });
    }
    await app.close();
    const { app: outra } = bancada({ contador });
    const resposta = await pedir(outra, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      token: OUTRO_TOKEN,
      corpo: { body: 'x' },
    });
    await outra.close();
    assert.equal(resposta.status, problemaDaResposta('FinderLinkInvalid').status);
  });
});

void describe('blockFinderConversation e reportFinderConversation', () => {
  void it('bloquear responde 204 sem corpo, e a trilha registra o papel e não a pessoa', async () => {
    const { app, bloqueios, eventos } = bancada();
    const resposta = await pedir(app, { metodo: 'POST', url: '/finder/conversation/block' });
    await app.close();
    assert.equal(resposta.status, 204);
    assert.equal(resposta.bruto, '');
    assert.equal(bloqueios.length, 1);
    const evento = eventos.find((e) => e.action === 'conversation.blocked');
    assert.equal(evento?.actorKind, 'anonymous');
    assert.deepEqual(evento?.metadata, { by_role: 'finder' });
  });

  void it('denunciar responde 202 `{ status: accepted }`, vai para a fila e não age sobre o alvo', async () => {
    const { app, denuncias, bloqueios, eventos } = bancada();
    const resposta = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/report',
      corpo: { reason: 'extortion', detail: 'Pediu PIX para devolver.' },
    });
    await app.close();
    assert.equal(resposta.status, 202);
    assert.deepEqual(resposta.corpo, { status: 'accepted' });
    assert.equal(denuncias.length, 1);
    assert.equal(denuncias[0]?.papel, 'finder');
    assert.equal(denuncias[0]?.motivo, 'extortion');
    assert.equal(bloqueios.length, 0, 'a denúncia agiu sobre o alvo');
    const evento = eventos.find((e) => e.action === 'conversation.reported');
    assert.ok(
      !JSON.stringify(evento).includes('PIX'),
      'o texto da denúncia entrou na trilha, que sobrevive à exclusão da conta',
    );
  });

  void it('motivo fora da lista é recusado pelo schema do contrato', async () => {
    const { app, denuncias } = bancada();
    const resposta = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/report',
      corpo: { reason: 'nao-existe' },
    });
    await app.close();
    assert.equal(resposta.status, 400);
    assert.equal(denuncias.length, 0);
  });
});

void describe('postFinderMessage enfileira o push ao tutor (cliente, 23/12/2026)', () => {
  void it('a mensagem do achador vai à fila pelo id gravado, e o aviso do Bichu não vai', async () => {
    const { app, gravadas, avisosEnfileirados } = bancada();
    const resposta = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      corpo: { body: 'Estou com ela! Me liga 11 99876-5432' },
    });
    await app.close();
    assert.equal(resposta.status, 201);
    const doAchador = gravadas.find((g) => g.senderRole === 'finder');
    assert.ok(doAchador !== undefined);
    assert.deepEqual(avisosEnfileirados, [doAchador.id]);
  });

  void it('ISCA: a fila fora do ar não derruba o envio: 201 e a mensagem gravada', async () => {
    const { app, gravadas } = bancada({ filaDoAvisoFalha: true });
    const resposta = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      corpo: { body: 'Oi' },
    });
    await app.close();
    assert.equal(resposta.status, 201);
    assert.equal(gravadas.filter((g) => g.senderRole === 'finder').length, 1);
  });

  void it('ISCA: conversa bloqueada recusa e não enfileira', async () => {
    const { app, avisosEnfileirados } = bancada({ bloqueada: true });
    const resposta = await pedir(app, {
      metodo: 'POST',
      url: '/finder/conversation/messages',
      corpo: { body: 'Oi' },
    });
    await app.close();
    assert.equal(resposta.status, 410);
    assert.deepEqual(avisosEnfileirados, []);
  });
});
