import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '../../../shared/http/errors.js';
import { selarContador, TETO_DA_PREVIA } from '../domain/conversa-mediada.js';
import { comoData } from '../../../shared/time/clock.js';
import { decodificarCursor } from '../domain/paginacao.js';
import { ConversationService, type Chamador } from './conversation-service.js';
import type { AuditEvent, AuditLog } from '../../audit/ports/audit-log.js';
import type { Clock, IdGenerator } from '../../../shared/ports/index.js';
import type {
  AberturaPorConexao,
  ConversaDaConexao,
  ConversaDoChamador,
  ConversationRepository,
  MensagemGravada,
  NovaDenuncia,
  NovaMensagem,
} from '../ports/conversation-repository.js';
import type { FotoDaConversa, FotoParaAMensagem } from '../ports/foto-da-conversa.js';
import type {
  ConversationId,
  FoundReportId,
  Instant,
  OpaqueToken,
  PetId,
  UserId,
} from '../../../shared/types/brands.js';

const AGORA = 1_790_000_000_000 as Instant;
const TUTOR = '018f3a2b-0000-7000-8000-0000000000aa' as UserId;
const ACHADOR = '018f3a2b-0000-7000-8000-0000000000bb' as UserId;
const CONVERSA = '018f3a2b-0000-7000-8000-0000000000cc' as ConversationId;
const PET = '018f3a2b-0000-7000-8000-0000000000dd' as PetId;
const AVISO = '018f3a2b-0000-7000-8000-0000000000ee' as FoundReportId;

const UPLOAD = '018f3a2b-0000-7000-8000-00000000f001';
const UPLOAD_DE_OUTRO_AVISO = '018f3a2b-0000-7000-8000-00000000f002';
const CHAVE_DO_ORIGINAL = 'found-reports/aviso/original/abc.jpg';
const CHAVE_HIGIENIZADA = 'found-reports/aviso/sanitized/def.webp';

interface Estado {
  readonly conversa?: Partial<ConversaDoChamador> | undefined;
  readonly foto?: FotoParaAMensagem | undefined;
  readonly invarianteDesligada?: boolean | undefined;
  readonly mensagensDoParticipante?: number | undefined;
  readonly casosDistintos?: number | undefined;
  readonly conversaDoAviso?: ConversationId | undefined;
  readonly naoLidasNoSino?: number | undefined;
  readonly lista?: readonly Partial<ConversaDoChamador>[] | undefined;
  readonly totalDoRecorte?: number | undefined;
  /** O que `abrirPorConexao` devolve: `undefined` e o recorte que nao deixou passar. */
  readonly conexao?: ConversaDaConexao | undefined;
  /** As evidencias de canal de quem chama. Ausente: e-mail confirmado. */
  readonly emailVerificado?: boolean | undefined;
  /** A fila do push de mensagem nova recusa o trabalho. */
  readonly filaDoAvisoFalha?: boolean | undefined;
}

function conversaAberta(parcial: Partial<ConversaDoChamador> = {}): ConversaDoChamador {
  return {
    id: CONVERSA,
    ref: 'RefDaConversaDeTeste01',
    origem: 'found_report',
    foundReportId: AVISO,
    achadorTemConta: true,
    caseId: null,
    petDisplayName: 'Aurora',
    abertaEm: comoData(AGORA),
    papelDoChamador: 'tutor',
    tutorDesabilitado: false,
    achadorDesabilitado: false,
    encerradaEm: null,
    motivoDoEncerramento: null,
    bloqueadaEm: null,
    casoEncerrado: false,
    nomeDoTutor: 'Leandro Panegassi',
    nomeDoAchador: 'Ana Paula Ribeiro',
    naoLida: false,
    corpoDaUltima: null,
    ultimaMensagemEm: null,
    apelidoDoOutro: null,
    chaveDaFotoDoOutro: null,
    conexaoViva: true,
    ...parcial,
  };
}

function bancada(estado: Estado = {}) {
  const gravadas: NovaMensagem[] = [];
  const aberturas: unknown[] = [];
  const retencoes: { conversa: ConversationId; motivo: string }[] = [];
  const bloqueios: { conversa: ConversationId; chamador: UserId; agora: Instant }[] = [];
  const denuncias: NovaDenuncia[] = [];
  const eventos: AuditEvent[] = [];
  const listasVistas: { chamador: UserId; agora: Instant }[] = [];
  const conversasLidas: { conversa: ConversationId; chamador: UserId; agora: Instant }[] = [];
  const aberturasPorConexao: AberturaPorConexao[] = [];
  const evidenciasLidas: UserId[] = [];
  const avisosEnfileirados: string[] = [];
  const recortesDaLista: (string | undefined)[] = [];
  const recortesDaContagem: (string | undefined)[] = [];

  const conversa = estado.conversa === undefined ? undefined : conversaAberta(estado.conversa);
  const lista: readonly ConversaDoChamador[] =
    estado.lista === undefined
      ? conversa === undefined
        ? []
        : [conversa]
      : estado.lista.map((parcial) => conversaAberta(parcial));

  const repositorio: ConversationRepository = {
    divulgarContatoSobConsentimento: () => {
      throw new Error('a divulgacao do contato do achador nao passa pelo servico com conta');
    },
    abrirPorAviso: (abertura) => {
      aberturas.push(abertura);
      return Promise.resolve();
    },
    porAviso: () => Promise.resolve(estado.conversaDoAviso ?? CONVERSA),
    abrirPorConexao: (abertura) => {
      aberturasPorConexao.push(abertura);
      return Promise.resolve(estado.conexao);
    },
    contarParaOSino: () => Promise.resolve(estado.naoLidasNoSino ?? 0),
    marcarListaVista: (chamador, agora) => {
      listasVistas.push({ chamador, agora });
      return Promise.resolve();
    },
    marcarConversaLida: (conversa_, chamador, agora) => {
      conversasLidas.push({ conversa: conversa_, chamador, agora });
      return Promise.resolve();
    },
    listarDoChamador: (_chamador, pagina) => {
      recortesDaLista.push(pagina.ref);
      return Promise.resolve(lista);
    },
    contarDoChamador: (_chamador, _termo, ref) => {
      recortesDaContagem.push(ref);
      return Promise.resolve(estado.totalDoRecorte ?? (conversa === undefined ? 0 : 1));
    },
    buscarDoChamador: () => Promise.resolve(conversa),
    mensagens: () => Promise.resolve([]),
    gravarMensagem: (mensagem) => {
      gravadas.push(mensagem);
      return Promise.resolve(comoGravada(mensagem));
    },
    gravarMensagemDeSistema: (mensagem) => {
      const completa: NovaMensagem = { ...mensagem, senderRole: 'system', senderUserId: null };
      gravadas.push(completa);
      return Promise.resolve(comoGravada(completa));
    },
    contarMensagensDoParticipante: () => Promise.resolve(estado.mensagensDoParticipante ?? 1),
    contarCasosDistintosDaConta: () => Promise.resolve(estado.casosDistintos ?? 1),
    reterParaRevisao: (alvo, motivo) => {
      retencoes.push({ conversa: alvo, motivo });
      return Promise.resolve();
    },
    buscarPeloTokenDoAchador: () => Promise.reject(new Error('fora desta bancada')),
    mensagensPeloTokenDoAchador: () => Promise.reject(new Error('fora desta bancada')),
    bloquearPeloAchador: () => Promise.reject(new Error('fora desta bancada')),
    bloquearPeloChamador: (alvo, quem, agora) => {
      bloqueios.push({ conversa: alvo, chamador: quem, agora });
      return Promise.resolve();
    },
    registrarDenuncia: (denuncia) => {
      denuncias.push(denuncia);
      return Promise.resolve();
    },
  };

  let sequencia = 0;
  const ids: IdGenerator = {
    uuidv7: () => {
      sequencia += 1;
      return `018f3a2b-0000-7000-8000-00000000${String(sequencia).padStart(4, '0')}`;
    },
    opaqueToken: () => 'token' as OpaqueToken,
    random128: () => new Uint8Array(16),
    random80: () => new Uint8Array(10),
  };
  const clock: Clock = { now: () => AGORA };
  const trilha: AuditLog = {
    record: (evento) => {
      eventos.push(evento);
      return Promise.resolve();
    },
  };

  const fotos: FotoDaConversa = {
    porUploadId: (_conversa, _chamador, uploadId): Promise<FotoParaAMensagem> =>
      Promise.resolve(
        uploadId !== UPLOAD
          ? { situacao: 'nao-encontrada' }
          : (estado.foto ?? {
              situacao: 'pronta',
              chaveHigienizada:
                estado.invarianteDesligada === true
                  ? CHAVE_DO_ORIGINAL
                  : CHAVE_HIGIENIZADA,
            }),
      ),
    pelaReferenciaDoAchador: () => Promise.reject(new Error('fora desta bancada')),
  };

  return {
    servico: new ConversationService({
      repositorio,
      evidencias: {
        evidenciasDaConta: (conta) => {
          evidenciasLidas.push(conta);
          return Promise.resolve({
            emailVerifiedAt: estado.emailVerificado === false ? null : comoData(AGORA),
            phoneVerifiedAt: null,
          });
        },
      },
      fotos,
      ids,
      clock,
      trilha,
      avisoDeMensagem: {
        enfileirar: (mensagemId) => {
          if (estado.filaDoAvisoFalha === true) {
            return Promise.reject(new Error('fila fora do ar nesta bancada'));
          }
          avisosEnfileirados.push(mensagemId);
          return Promise.resolve();
        },
      },
    }),
    avisosEnfileirados,
    recortesDaLista,
    recortesDaContagem,
    aberturasPorConexao,
    evidenciasLidas,
    gravadas,
    aberturas,
    retencoes,
    bloqueios,
    denuncias,
    eventos,
    listasVistas,
    conversasLidas,
  };
}

function comoGravada(mensagem: NovaMensagem): MensagemGravada {
  return {
    id: mensagem.id,
    senderRole: mensagem.senderRole,
    body: mensagem.body,
    redactions: mensagem.redactions,
    photoObjectKey: null,
    createdAt: comoData(AGORA),
  };
}

function chamador(userId: UserId): Chamador {
  return { userId, correlationId: 'corr-1', ip: '203.0.113.7' };
}

const PAGINA = { limit: 20, depoisDe: undefined, termo: undefined };

void describe('BICHUS-35: a foto entra na mensagem, e so a HIGIENIZADA', () => {
  void it('a chave da foto CHEGA na mensagem gravada', async () => {
    const { servico, gravadas } = bancada({ conversa: { papelDoChamador: 'tutor' } });
    await servico.enviar(CONVERSA, 'Achei ela!', chamador(TUTOR), UPLOAD);

    const doTutor = gravadas.find((m) => m.senderRole === 'tutor');
    assert.ok(doTutor !== undefined, 'a mensagem do tutor nao foi gravada');
    assert.equal(
      doTutor.photoObjectKey,
      CHAVE_HIGIENIZADA,
      'a mensagem foi gravada sem a chave da foto',
    );
  });

  void it('a chave gravada e a HIGIENIZADA, e nunca a do ORIGINAL', async () => {
    const { servico, gravadas } = bancada({ conversa: { papelDoChamador: 'tutor' } });
    await servico.enviar(CONVERSA, 'Achei ela!', chamador(TUTOR), UPLOAD);

    const doTutor = gravadas.find((m) => m.senderRole === 'tutor');
    assert.equal(doTutor?.photoObjectKey, CHAVE_HIGIENIZADA);
    assert.notEqual(
      doTutor?.photoObjectKey,
      CHAVE_DO_ORIGINAL,
      'a chave do ORIGINAL foi gravada: o EXIF com a coordenada de GPS de quem ' +
        'achou o animal seria servido a outra parte da conversa',
    );
  });

  void it('ISCA: com a invariante desligada, a chave gravada e a do ORIGINAL', async () => {
    const { servico, gravadas } = bancada({
      conversa: { papelDoChamador: 'tutor' },
      invarianteDesligada: true,
    });
    await servico.enviar(CONVERSA, 'Achei ela!', chamador(TUTOR), UPLOAD);

    const doTutor = gravadas.find((m) => m.senderRole === 'tutor');
    assert.equal(doTutor?.photoObjectKey, CHAVE_DO_ORIGINAL);
  });

  void it('higiene `pendente`: recusa com `photo-not-ready` e NADA e gravado', async () => {
    const { servico, gravadas } = bancada({
      conversa: { papelDoChamador: 'tutor' },
      foto: { situacao: 'pendente' },
    });

    await assert.rejects(
      () => servico.enviar(CONVERSA, 'Achei ela!', chamador(TUTOR), UPLOAD),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'photo-not-ready');
        assert.equal(erro.status, 409);
        return true;
      },
    );
    assert.deepEqual(gravadas, [], 'gravou a mensagem apesar de a foto nao ter entrado');
  });

  void it('higiene `recusada`: devolve o motivo JA GRAVADO, e nada e gravado', async () => {
    const MOTIVO = 'Essa foto e uma animacao. Envie uma imagem parada.';
    const { servico, gravadas } = bancada({
      conversa: { papelDoChamador: 'tutor' },
      foto: { situacao: 'recusada', motivo: MOTIVO },
    });

    await assert.rejects(
      () => servico.enviar(CONVERSA, 'Achei ela!', chamador(TUTOR), UPLOAD),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'photo-rejected');
        assert.equal(erro.detail, MOTIVO);
        return true;
      },
    );
    assert.deepEqual(gravadas, []);
  });

  void it('higiene `ausente`: `upload-not-received`, o tipo que ja existia', async () => {
    const { servico, gravadas } = bancada({
      conversa: { papelDoChamador: 'tutor' },
      foto: { situacao: 'ausente' },
    });
    await assert.rejects(
      () => servico.enviar(CONVERSA, 'Oi', chamador(TUTOR), UPLOAD),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'upload-not-received');
        return true;
      },
    );
    assert.deepEqual(gravadas, []);
  });

  void it('a intencao de OUTRO aviso nao entra nesta conversa, e nada e gravado', async () => {
    const { servico, gravadas } = bancada({ conversa: { papelDoChamador: 'tutor' } });

    await assert.rejects(
      () => servico.enviar(CONVERSA, 'Oi', chamador(TUTOR), UPLOAD_DE_OUTRO_AVISO),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'validation-failed');
        assert.equal(erro.status, 400);
        return true;
      },
    );
    assert.deepEqual(gravadas, []);
  });

  void it('conversa BLOQUEADA recusa envio COM foto, com o 410 da conversa', async () => {
    const { servico, gravadas } = bancada({
      conversa: { papelDoChamador: 'tutor', bloqueadaEm: comoData(AGORA) },
    });

    await assert.rejects(
      () => servico.enviar(CONVERSA, 'Achei ela!', chamador(TUTOR), UPLOAD),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(
          erro.problemType,
          'conversation-closed',
          'a conversa bloqueada respondeu sobre a FOTO: a resolucao da foto ' +
            'correu antes do guarda de estado',
        );
        return true;
      },
    );
    assert.deepEqual(gravadas, [], 'gravou mensagem com foto numa conversa bloqueada');
  });

  void it('conversa BLOQUEADA com foto PENDENTE responde pelo BLOQUEIO, e não pela foto', async () => {
    const { servico, gravadas } = bancada({
      conversa: { papelDoChamador: 'tutor', bloqueadaEm: comoData(AGORA) },
      foto: { situacao: 'pendente' },
    });

    await assert.rejects(
      () => servico.enviar(CONVERSA, 'Achei ela!', chamador(TUTOR), UPLOAD),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(
          erro.problemType,
          'conversation-closed',
          'a resolução da foto correu ANTES do guarda de estado: a conversa ' +
            'bloqueada respondeu `' +
            erro.problemType +
            '`, mandando a pessoa tentar de novo um envio que nunca será aceito',
        );
        return true;
      },
    );
    assert.deepEqual(gravadas, []);
  });

  void it('CONTROLE POSITIVO: envio SEM foto passa em qualquer estado de higiene', async () => {
    for (const foto of [
      { situacao: 'pendente' } as const,
      { situacao: 'ausente' } as const,
      { situacao: 'nao-encontrada' } as const,
    ]) {
      const { servico, gravadas } = bancada({
        conversa: { papelDoChamador: 'tutor' },
        foto,
      });
      await servico.enviar(CONVERSA, 'So texto', chamador(TUTOR), undefined);
      const doTutor = gravadas.find((m) => m.senderRole === 'tutor');
      assert.ok(doTutor !== undefined, `o envio sem foto reprovou em ${foto.situacao}`);
      assert.equal(doTutor.photoObjectKey ?? null, null);
    }
  });

  void it('CONTROLE NEGATIVO: conversa ENCERRADA recusa com e sem foto', async () => {
    for (const anexo of [undefined, UPLOAD]) {
      const { servico, gravadas } = bancada({
        conversa: { papelDoChamador: 'tutor', encerradaEm: comoData(AGORA) },
      });
      await assert.rejects(
        () => servico.enviar(CONVERSA, 'Oi', chamador(TUTOR), anexo),
        (erro: unknown) => {
          assert.ok(erro instanceof AppError);
          assert.equal(erro.problemType, 'conversation-closed');
          return true;
        },
      );
      assert.deepEqual(gravadas, []);
    }
  });
});

void describe('critério 13 — a redação roda ANTES de gravar, nos dois sentidos', () => {
  void it('o telefone que o tutor digitou não chega ao banco', async () => {
    const { servico, gravadas } = bancada({ conversa: { papelDoChamador: 'tutor' } });
    const mensagem = await servico.enviar(CONVERSA, 'me liga 11 98765-4321', chamador(TUTOR));

    const doTutor = gravadas.find((m) => m.senderRole === 'tutor');
    assert.ok(doTutor !== undefined, 'a mensagem do tutor não foi gravada');
    assert.doesNotMatch(doTutor.body, /9876/, `o telefone foi gravado: ${doTutor.body}`);
    assert.deepEqual(
      doTutor.redactions.map((r) => r.kind),
      ['phone'],
    );
    assert.doesNotMatch(mensagem.body, /9876/, 'o telefone voltou na resposta');
  });

  void it('o mesmo vale no sentido contrário, do achador para o tutor', async () => {
    const { servico, gravadas } = bancada({ conversa: { papelDoChamador: 'finder' } });
    await servico.enviar(CONVERSA, 'estou na Rua das Acacias, 120', chamador(ACHADOR));

    const doAchador = gravadas.find((m) => m.senderRole === 'finder');
    assert.ok(doAchador !== undefined);
    assert.doesNotMatch(doAchador.body, /Acacias, 120/, `o endereço foi gravado: ${doAchador.body}`);
    assert.deepEqual(
      doAchador.redactions.map((r) => r.kind),
      ['address'],
    );
  });

  void it('critério 16 — o sistema explica, em vez de o texto sumir sozinho', async () => {
    const { servico, gravadas } = bancada({ conversa: {} });
    await servico.enviar(CONVERSA, 'moro na Rua X, 10', chamador(TUTOR));

    const aviso = gravadas.find((m) => m.senderRole === 'system');
    assert.ok(aviso !== undefined, 'nenhuma mensagem de sistema explicou o que saiu');
    assert.match(aviso.body, /não entrega telefone, e-mail nem endereço/);
  });

  void it('ISCA NEGATIVA — mensagem sem contato não ganha aviso nem perde texto', async () => {
    const { servico, gravadas } = bancada({ conversa: {} });
    const texto = 'consigo te encontrar amanhã de manhã na praça central';
    const mensagem = await servico.enviar(CONVERSA, texto, chamador(TUTOR));

    assert.equal(mensagem.body, texto, 'a redação comeu texto que não devia');
    assert.deepEqual(mensagem.redactions, []);
    assert.equal(
      gravadas.filter((m) => m.senderRole === 'system').length,
      0,
      'apareceu aviso de dado retirado numa mensagem que não teve nada retirado',
    );
  });
});

void describe('ADR-0021 — conversa que não é sua responde 404, nunca 403', () => {
  void it('a busca de uma conversa que o repositório não devolve é 404', async () => {
    const { servico } = bancada({ conversa: undefined });
    await assert.rejects(
      () => servico.buscar(CONVERSA, chamador(TUTOR), PAGINA),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'not-found');
        return true;
      },
    );
  });

  void it('o envio para uma conversa que não é sua é 404, e nada é gravado', async () => {
    const { servico, gravadas } = bancada({ conversa: undefined });
    await assert.rejects(() => servico.enviar(CONVERSA, 'oi', chamador(TUTOR)));
    assert.deepEqual(gravadas, []);
  });
});

void describe('critério 8 — conversa em modo leitura não recebe mensagem', () => {
  void it('encerrada responde 410 `conversation-closed`', async () => {
    const { servico, gravadas } = bancada({
      conversa: { encerradaEm: comoData(AGORA), motivoDoEncerramento: 'pet_returned' },
    });
    await assert.rejects(
      () => servico.enviar(CONVERSA, 'oi', chamador(TUTOR)),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'conversation-closed');
        return true;
      },
    );
    assert.deepEqual(gravadas, [], 'gravou mensagem numa conversa fechada');
  });

  void it('caso encerrado fecha a conversa mesmo sem `closed_at` próprio', async () => {
    const { servico } = bancada({ conversa: { casoEncerrado: true } });
    await assert.rejects(() => servico.enviar(CONVERSA, 'oi', chamador(TUTOR)));
  });

  void it('ISCA: tutor desabilitado trava o envio do OUTRO lado, com 410', async () => {
    const { servico, gravadas } = bancada({ conversa: { tutorDesabilitado: true } });
    await assert.rejects(
      () => servico.enviar(CONVERSA, 'oi', chamador(TUTOR)),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'conversation-closed');
        return true;
      },
    );
    assert.deepEqual(gravadas, [], 'gravou mensagem numa conversa de conta desabilitada');
  });

  void it('ISCA: achador com conta desabilitada trava o envio igual', async () => {
    const { servico, gravadas } = bancada({ conversa: { achadorDesabilitado: true } });
    await assert.rejects(() => servico.enviar(CONVERSA, 'oi', chamador(TUTOR)));
    assert.deepEqual(gravadas, []);
  });

  void it('bloqueada também recusa, e com o MESMO problema', async () => {
    const { servico } = bancada({ conversa: { bloqueadaEm: comoData(AGORA) } });
    await assert.rejects(
      () => servico.enviar(CONVERSA, 'oi', chamador(TUTOR)),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'conversation-closed');
        return true;
      },
    );
  });
});

void describe('critérios 10 e 11 — reter para revisão, sem notificar ninguém', () => {
  void it('a 201ª mensagem retém por volume, e a mensagem É gravada', async () => {
    const { servico, retencoes, gravadas } = bancada({
      conversa: {},
      mensagensDoParticipante: 201,
    });
    await servico.enviar(CONVERSA, 'oi', chamador(TUTOR));
    assert.deepEqual(
      retencoes.map((r) => r.motivo),
      ['message_volume'],
    );
    assert.equal(gravadas.length, 1, 'a mensagem que estourou o teto precisa ser gravada');
  });

  void it('três casos distintos retêm por falso achador em série', async () => {
    const { servico, retencoes } = bancada({ conversa: {}, casosDistintos: 3 });
    await servico.enviar(CONVERSA, 'oi', chamador(ACHADOR));
    assert.deepEqual(
      retencoes.map((r) => r.motivo),
      ['serial_finder'],
    );
  });

  void it('a retenção NÃO produz mensagem, nem muda o que o remetente recebe', async () => {
    const { servico, gravadas } = bancada({ conversa: {}, casosDistintos: 3 });
    const mensagem = await servico.enviar(CONVERSA, 'oi', chamador(ACHADOR));
    assert.equal(gravadas.length, 1, 'a retenção gerou mensagem visível');
    assert.equal(mensagem.body, 'oi');
  });

  void it('a trilha registra o MOTIVO, e nunca o texto da mensagem', async () => {
    const { servico, eventos } = bancada({ conversa: {}, casosDistintos: 3 });
    await servico.enviar(CONVERSA, 'me liga 11987654321', chamador(ACHADOR));
    const retido = eventos.find((e) => e.action === 'conversation.held_for_review');
    assert.ok(retido !== undefined, 'a retenção não foi auditada');
    assert.deepEqual(retido.metadata, { reason: 'serial_finder' });
    assert.doesNotMatch(JSON.stringify(retido), /9876/, 'o texto entrou na trilha');
  });

  void it('conversa dentro dos tetos não é retida', async () => {
    const { servico, retencoes } = bancada({
      conversa: {},
      mensagensDoParticipante: 200,
      casosDistintos: 2,
    });
    await servico.enviar(CONVERSA, 'oi', chamador(TUTOR));
    assert.deepEqual(retencoes, []);
  });
});

void describe('a conversa que sai do servidor', () => {
  void it('não carrega tutor_user_id, retenção, nem nada que identifique o outro lado', async () => {
    const { servico } = bancada({
      conversa: { nomeDoTutor: 'Leandro Panegassi', nomeDoAchador: 'Ana Paula Ribeiro' },
    });
    const conversa = await servico.buscar(CONVERSA, chamador(TUTOR), PAGINA);
    const serializado = JSON.stringify(conversa);

    assert.ok(!serializado.includes(TUTOR), 'o id do tutor saiu na resposta');
    assert.doesNotMatch(serializado, /held|review|retid/i, 'a marca de retenção saiu');
    assert.doesNotMatch(serializado, /Panegassi|Ribeiro/, 'o sobrenome atravessou');
    assert.deepEqual(
      conversa.participants.map((p) => p.displayName),
      ['Leandro', 'Ana'],
    );
  });

  void it('a lista não carrega mensagens, e isso é o valor verdadeiro da vista', async () => {
    const { servico } = bancada({ conversa: {} });
    const pagina = await servico.listar(chamador(TUTOR), PAGINA);
    assert.equal(pagina.items.length, 1);
    assert.deepEqual(pagina.items[0]?.messages, []);
    assert.equal(pagina.nextCursor, null, 'página curta não tem próxima');
  });
});

void describe('o cursor da lista sai da ÚLTIMA MENSAGEM, e não da abertura', () => {
  const ABERTA_EM = comoData(1_780_000_000_000 as Instant);
  const ULTIMA_EM = comoData(1_789_000_000_000 as Instant);
  const OUTRA = '018f3a2b-0000-7000-8000-0000000000f1' as ConversationId;

  const DUAS = [
    { id: CONVERSA, abertaEm: ABERTA_EM, ultimaMensagemEm: ULTIMA_EM },
    { id: OUTRA, abertaEm: ABERTA_EM, ultimaMensagemEm: ULTIMA_EM },
  ];
  const CHEIA = { limit: 2, depoisDe: undefined, termo: undefined };

  void it('ISCA -- o cursor carrega o instante da última mensagem da última linha', async () => {
    const { servico } = bancada({ conversa: {}, lista: DUAS });
    const pagina = await servico.listar(chamador(TUTOR), CHEIA);

    assert.ok(pagina.nextCursor !== null, 'página cheia tem próxima, e ela sumiu');
    const posicao = decodificarCursor(pagina.nextCursor);
    assert.ok(posicao !== undefined, `cursor ilegível: ${String(pagina.nextCursor)}`);
    assert.equal(
      posicao.criadaEm.toISOString(),
      ULTIMA_EM.toISOString(),
      'o cursor carrega a ABERTURA da conversa, e a consulta ordena pela última ' +
        'mensagem. As duas divergindo, a página seguinte continua de um lugar que ' +
        'não é onde a ordem parou: linhas são PULADAS e outras REPETIDAS. Com a ' +
        'rolagem infinita de 10 em 10 isso acontece a cada dez linhas, e o sintoma ' +
        'só aparece depois de a pessoa rolar.',
    );
    assert.equal(posicao.id, OUTRA, 'o cursor saiu da linha errada da página');
  });

  void it('conversa sem mensagem nenhuma cai na abertura, que é o único instante que ela tem', async () => {
    const { servico } = bancada({
      conversa: {},
      lista: [
        { id: CONVERSA, abertaEm: ABERTA_EM, ultimaMensagemEm: null },
        { id: OUTRA, abertaEm: ABERTA_EM, ultimaMensagemEm: null },
      ],
    });
    const pagina = await servico.listar(chamador(TUTOR), CHEIA);
    assert.ok(pagina.nextCursor !== null, 'página cheia tem próxima, e ela sumiu');
    const posicao = decodificarCursor(pagina.nextCursor);
    assert.ok(posicao !== undefined, 'cursor ausente para página cheia');
    assert.equal(
      posicao.criadaEm.toISOString(),
      ABERTA_EM.toISOString(),
      'sem mensagem, o cursor ficou com instante nulo (ou inválido). O `coalesce` ' +
        'da ordem tem a abertura como reserva, e o cursor precisa da MESMA reserva.',
    );
  });
});

void describe('o total do recorte vem do repositório, e nunca da página', () => {
  void it('ISCA -- `total` é a contagem do repositório, e não `items.length`', async () => {
    const { servico } = bancada({ conversa: {}, totalDoRecorte: 57 });
    const pagina = await servico.listar(chamador(TUTOR), PAGINA);

    assert.equal(pagina.items.length, 1, 'a bancada entrega UMA linha de propósito');
    assert.equal(
      pagina.total,
      57,
      'o `total` saiu com o tamanho da PÁGINA. A linha de resumo da listagem no ' +
        'aplicativo (`<n> conversas`) diria 10 a quem tem 57, e a pessoa leria que a ' +
        'busca não achou o resto.',
    );
  });

  void it('`total` e `unread_count` são números diferentes, e não se confundem', async () => {
    const { servico } = bancada({ conversa: {}, totalDoRecorte: 12, naoLidasNoSino: 3 });
    const pagina = await servico.listar(chamador(TUTOR), PAGINA);
    assert.equal(pagina.total, 12, 'o total do recorte foi trocado pelo contador do sino');
    assert.equal(pagina.naoLidas, 3, 'o contador do sino foi trocado pelo total do recorte');
  });
});

void describe('a conversa nasce de um aviso, e só dele', () => {
  void it('abrir grava a mensagem de sistema do critério 2', async () => {
    const { servico, gravadas, aberturas } = bancada({ conversaDoAviso: undefined });
    await servico.abrirPorAviso({
      foundReportId: AVISO,
      petId: PET,
      nomeDoPet: 'Aurora',
      escaneadoEm: AGORA,
      rotuloDaArea: 'Pinheiros, São Paulo',
      recado: 'achei ela, me liga 11987654321',
      achadorComConta: null,
      avisoAnteriorId: null,
      especie: 'scan_notice',
    });

    assert.equal(aberturas.length, 1, 'a conversa não foi aberta');
    const sistema = gravadas.find((m) => m.senderRole === 'system');
    assert.ok(sistema !== undefined);
    assert.match(sistema.body, /Alguém escaneou a tag da Aurora/);
    assert.doesNotMatch(sistema.body, /9876/, 'o telefone do recado entrou na conversa');
  });

  void it('aviso agrupado NÃO abre a segunda conversa', async () => {
    const { servico, aberturas, gravadas } = bancada({});
    await servico.abrirPorAviso({
      foundReportId: AVISO,
      petId: PET,
      nomeDoPet: 'Aurora',
      escaneadoEm: AGORA,
      rotuloDaArea: null,
      recado: null,
      achadorComConta: null,
      avisoAnteriorId: '018f3a2b-0000-7000-8000-00000000ffff' as FoundReportId,
      especie: 'scan_notice',
    });
    assert.deepEqual(aberturas, [], 'abriu a segunda conversa para um aviso agrupado');
    assert.equal(gravadas.length, 1, 'o aviso agrupado precisa virar mensagem na que existe');
  });
});

async function capturar(executar: () => Promise<unknown>): Promise<AppError> {
  try {
    await executar();
  } catch (erro) {
    assert.ok(erro instanceof AppError, `esperava AppError e veio ${String(erro)}`);
    return erro;
  }
  throw new Error('a operação não recusou, e deveria ter recusado');
}

void describe('blockConversation: o lado com conta também bloqueia', () => {
  void it('o tutor bloqueia, e a escrita recebe a conversa e o chamador', async () => {
    const { servico, bloqueios } = bancada({ conversa: {} });

    await servico.bloquear(CONVERSA, chamador(TUTOR));

    assert.deepEqual(bloqueios, [{ conversa: CONVERSA, chamador: TUTOR, agora: AGORA }]);
  });

  void it('a trilha grava o PAPEL lido da consulta, e não um argumento de quem chama', async () => {
    const { servico, eventos } = bancada({ conversa: { papelDoChamador: 'finder' } });

    await servico.bloquear(CONVERSA, chamador(ACHADOR));

    const evento = eventos.find((e) => e.action === 'conversation.blocked');
    assert.ok(evento !== undefined, 'o bloqueio precisa aparecer na trilha');
    assert.equal((evento.metadata as { by_role?: string }).by_role, 'finder');
  });

  void it('conversa de TERCEIRO responde 404, e nunca 403', async () => {
    const { servico, bloqueios } = bancada({});

    const erro = await capturar(() => servico.bloquear(CONVERSA, chamador(TUTOR)));

    assert.equal(erro.problemType, 'not-found');
    assert.notEqual(erro.status, 403);
    assert.deepEqual(bloqueios, [], 'nada pode ser escrito quando a conversa não é do chamador');
  });

  void it('repetir o bloqueio NÃO recusa: quem se protege não recebe erro', async () => {
    const { servico, bloqueios } = bancada({ conversa: { bloqueadaEm: comoData(AGORA) } });

    await servico.bloquear(CONVERSA, chamador(TUTOR));

    assert.equal(bloqueios.length, 1);
  });

  void it('conversa ENCERRADA ainda pode ser bloqueada', async () => {
    const { servico, bloqueios } = bancada({ conversa: { encerradaEm: comoData(AGORA) } });

    await servico.bloquear(CONVERSA, chamador(TUTOR));

    assert.equal(bloqueios.length, 1);
  });
});

void describe('reportConversation: a denúncia do lado com conta', () => {
  void it('a denúncia entra na fila com o papel de QUEM denuncia', async () => {
    const { servico, denuncias } = bancada({ conversa: { papelDoChamador: 'tutor' } });

    await servico.denunciar(CONVERSA, 'extortion', 'Pediu PIX para devolver.', chamador(TUTOR));

    assert.equal(denuncias.length, 1);
    assert.equal(denuncias[0]?.papel, 'tutor');
    assert.equal(denuncias[0]?.motivo, 'extortion');
    assert.equal(denuncias[0]?.detalhe, 'Pediu PIX para devolver.');
  });

  void it('detalhe vazio ou só com espaço vira `null`, e não string vazia', async () => {
    const { servico, denuncias } = bancada({ conversa: {} });

    await servico.denunciar(CONVERSA, 'harassment', '   ', chamador(TUTOR));

    assert.equal(denuncias[0]?.detalhe, null);
  });

  void it('a denúncia NÃO age sobre o alvo: não bloqueia, não encerra, não retém', async () => {
    const { servico, bloqueios, retencoes, gravadas } = bancada({ conversa: {} });

    await servico.denunciar(CONVERSA, 'extortion', undefined, chamador(TUTOR));

    assert.deepEqual(bloqueios, []);
    assert.deepEqual(retencoes, []);
    assert.deepEqual(gravadas, []);
  });

  void it('a trilha guarda o MOTIVO, e nunca o texto da denúncia', async () => {
    const { servico, eventos } = bancada({ conversa: {} });

    await servico.denunciar(CONVERSA, 'extortion', 'Pediu PIX de 300 reais.', chamador(TUTOR));

    const evento = eventos.find((e) => e.action === 'conversation.reported');
    assert.ok(evento !== undefined, 'a denúncia precisa aparecer na trilha');
    assert.equal((evento.metadata as { reason?: string }).reason, 'extortion');
    assert.doesNotMatch(JSON.stringify(evento.metadata), /PIX|300/);
  });

  void it('conversa de TERCEIRO responde 404, e nada entra na fila', async () => {
    const { servico, denuncias } = bancada({});

    const erro = await capturar(() =>
      servico.denunciar(CONVERSA, 'extortion', undefined, chamador(TUTOR)),
    );

    assert.equal(erro.problemType, 'not-found');
    assert.notEqual(erro.status, 403);
    assert.deepEqual(denuncias, []);
  });

  void it('o alvo do teto é o papel OPOSTO ao de quem denuncia', async () => {
    const doTutor = bancada({ conversa: { papelDoChamador: 'tutor' } });
    const doAchador = bancada({ conversa: { papelDoChamador: 'finder' } });

    assert.equal(
      await doTutor.servico.alvoDaDenuncia(CONVERSA, chamador(TUTOR)),
      `${CONVERSA}:finder`,
    );
    assert.equal(
      await doAchador.servico.alvoDaDenuncia(CONVERSA, chamador(ACHADOR)),
      `${CONVERSA}:tutor`,
    );
  });

  void it('conversa que não é do chamador não conta NINGUÉM no teto', async () => {
    const { servico } = bancada({});

    assert.equal(await servico.alvoDaDenuncia(CONVERSA, chamador(TUTOR)), undefined);
  });
});

void describe('BICHUS-278 — abrir a lista NÃO é abrir as conversas', () => {
  void it('ISCA: `listar` não marca conversa nenhuma como lida', async () => {
    const { servico, conversasLidas } = bancada({
      conversa: { papelDoChamador: 'tutor', naoLida: true },
    });
    await servico.listar(chamador(TUTOR), PAGINA);
    assert.deepEqual(
      conversasLidas,
      [],
      'listar marcou conversa como lida; isso apaga a única pista de QUAL conversa guarda o recado',
    );
  });

  void it('ISCA: `listar` também não marca a LISTA como vista', async () => {
    const { servico, listasVistas } = bancada({ conversa: {} });
    await servico.listar(chamador(TUTOR), PAGINA);
    assert.deepEqual(listasVistas, [], 'o GET da lista zerou o contador');
  });

  void it('o contador da página vem do repositório, e não da contagem dos itens', async () => {
    const { servico } = bancada({
      conversa: { naoLida: true },
      naoLidasNoSino: 23,
    });
    const pagina = await servico.listar(chamador(TUTOR), PAGINA);
    assert.equal(pagina.naoLidas, 23, 'o contador não veio do repositório');
    assert.equal(pagina.items.length, 1);
  });

  void it('ISCA: `buscar` MARCA a conversa como lida — abrir o item é o que significa "lido"', async () => {
    const { servico, conversasLidas } = bancada({
      conversa: { papelDoChamador: 'tutor', naoLida: true },
    });
    await servico.buscar(CONVERSA, chamador(TUTOR), PAGINA);
    assert.equal(conversasLidas.length, 1, 'abrir a conversa não marcou nada como lido');
    assert.equal(conversasLidas[0]?.conversa, CONVERSA);
    assert.equal(conversasLidas[0]?.chamador, TUTOR, 'marcou a leitura de outra conta');
  });

  void it('ISCA: paginar para TRÁS não marca como lida', async () => {
    const { servico, conversasLidas } = bancada({ conversa: {} });
    await servico.buscar(CONVERSA, chamador(TUTOR), {
      limit: 20,
      depoisDe: { criadaEm: comoData(AGORA), id: 'm-1' },
    });
    assert.deepEqual(
      conversasLidas,
      [],
      'paginar para trás marcou como lida; o contador zeraria sem a pessoa ver a mensagem nova',
    );
  });

  void it('`marcarListaVista` do serviço zera o contador e NÃO toca em item', async () => {
    const { servico, listasVistas, conversasLidas } = bancada({ conversa: {} });
    await servico.marcarListaVista(chamador(TUTOR));
    assert.equal(listasVistas.length, 1, 'não marcou a lista como vista');
    assert.equal(listasVistas[0]?.chamador, TUTOR);
    assert.deepEqual(
      conversasLidas,
      [],
      'marcar a lista como vista marcou itens como lidos — é exatamente o defeito que a regra proíbe',
    );
  });

  void it('conversa de TERCEIRO responde 404 e não grava leitura nenhuma', async () => {
    const { servico, conversasLidas } = bancada({});
    await assert.rejects(() => servico.buscar(CONVERSA, chamador(TUTOR), PAGINA));
    assert.deepEqual(conversasLidas, [], 'gravou leitura de uma conversa que não é do chamador');
  });
});

void describe('BICHUS-278 — a prévia não desfaz a redação', () => {
  void it('a prévia sai do corpo JÁ REDIGIDO, com o marcador no lugar do telefone', async () => {
    const { servico } = bancada({
      conversa: {
        corpoDaUltima: 'me liga no [telefone removido] que eu levo',
        ultimaMensagemEm: comoData(AGORA),
      },
    });
    const pagina = await servico.listar(chamador(TUTOR), PAGINA);
    const previa = pagina.items[0]?.previaDaUltima ?? '';
    assert.match(previa, /\[telefone removido\]/u);
    assert.doesNotMatch(previa, /\d{4,}/u, 'a prévia trouxe de volta uma sequência de dígitos');
  });

  void it('ISCA: a prévia é CORTADA, e o corte não devolve o corpo inteiro', async () => {
    const longo = `${'a'.repeat(400)} FIM`;
    const { servico } = bancada({ conversa: { corpoDaUltima: longo } });
    const pagina = await servico.listar(chamador(TUTOR), PAGINA);
    const previa = pagina.items[0]?.previaDaUltima ?? '';
    assert.ok(previa.length <= TETO_DA_PREVIA, `prévia com ${previa.length} caracteres`);
    assert.doesNotMatch(previa, /FIM/u, 'a prévia trouxe o fim de um corpo de 400 caracteres');
  });

  void it('CONTRAPESO: conversa sem mensagem devolve prévia NULA, e não string vazia', async () => {
    const { servico } = bancada({ conversa: { corpoDaUltima: null } });
    const pagina = await servico.listar(chamador(TUTOR), PAGINA);
    assert.equal(pagina.items[0]?.previaDaUltima, null);
    assert.equal(pagina.items[0]?.ultimaMensagemEm, null);
  });

  void it('`selarContador` corta em 9+, e zero não desenha nada', () => {
    assert.equal(selarContador(0), null, 'zero virou selo; um `0` pintado chama o olho para nada');
    assert.equal(selarContador(-3), null);
    assert.equal(selarContador(1), '1');
    assert.equal(selarContador(9), '9');
    assert.equal(selarContador(10), '9+');
    assert.equal(selarContador(237), '9+', 'três dígitos comem o espaço do título na barra');
  });
});

void describe('BICHUS-278 — a espécie do aviso chega ao banco', () => {
  void it('ISCA: a mensagem de abertura é gravada COM a espécie do aviso', async () => {
    const { servico, gravadas } = bancada({ conversa: {} });
    await servico.abrirPorAviso({
      foundReportId: AVISO,
      petId: PET,
      nomeDoPet: 'Aurora',
      escaneadoEm: AGORA,
      rotuloDaArea: 'Centro',
      recado: 'está comigo',
      achadorComConta: null,
      avisoAnteriorId: null,
      especie: 'scan_notice',
    });
    const abertura = gravadas.at(-1) as { especie?: string } | undefined;
    assert.equal(abertura?.especie, 'scan_notice', 'a abertura foi gravada sem espécie');
  });

  void it('ISCA: o achado confirmado grava `found_notice`, e não `scan_notice`', async () => {
    const { servico, gravadas } = bancada({ conversa: {} });
    await servico.abrirPorAviso({
      foundReportId: AVISO,
      petId: PET,
      nomeDoPet: 'Aurora',
      escaneadoEm: AGORA,
      rotuloDaArea: null,
      recado: null,
      achadorComConta: null,
      avisoAnteriorId: null,
      especie: 'found_notice',
    });
    const abertura = gravadas.at(-1) as { especie?: string } | undefined;
    assert.equal(abertura?.especie, 'found_notice');
  });

  void it('CONTRAPESO: o aviso de dado retirado é `redaction_warning`, e NÃO aviso', async () => {
    const { servico, gravadas } = bancada({
      conversa: { papelDoChamador: 'tutor' },
    });
    await servico.enviar(CONVERSA, 'me liga no 11 98765-4321', chamador(TUTOR));
    const sistema = gravadas.find(
      (m) => (m as { senderRole?: string }).senderRole === 'system',
    ) as { especie?: string } | undefined;
    assert.equal(
      sistema?.especie,
      'redaction_warning',
      'o aviso de dado retirado foi marcado como aviso de plaquinha/achado',
    );
  });
});

/**
 * A CONVERSA ENTRE CONEXÕES (cliente, 06/12/2026; `ADR-0035`).
 *
 * O recorte de QUEM pode abrir mora na cláusula `WHERE` do repositório, e é medido
 * em `abertura-por-conexao-na-clausula-where.test.ts` e na integração. Aqui mora o
 * que o SERVIÇO decide: a exigência de canal, a ordem dela, o 404 do recorte que
 * não deixou passar, a trilha só na criação, e o estado só leitura.
 */
void describe('a conversa entre conexões: abrir, reabrir e o que o serviço decide', () => {
  const DE_CONEXAO: Partial<ConversaDoChamador> = {
    origem: 'connection',
    foundReportId: null,
    petDisplayName: null,
    caseId: null,
    nomeDoTutor: 'Leandro Panegassi',
    nomeDoAchador: 'Marina Souza',
  };

  void it('abrir pela primeira vez devolve a conversa, `criada`, e grava a trilha', async () => {
    const { servico, eventos, aberturasPorConexao, conversasLidas } = bancada({
      conexao: { id: CONVERSA, criada: true },
      conversa: DE_CONEXAO,
    });
    const r = await servico.abrirPorConexao('marina-souza', chamador(TUTOR), PAGINA);
    assert.equal(r.criada, true);
    assert.equal(r.conversa.origem, 'connection');
    assert.equal(r.conversa.status, 'open');
    assert.deepEqual(aberturasPorConexao.map((a) => [a.chamador, a.apelido]), [
      [TUTOR, 'marina-souza'],
    ]);
    const abertas = eventos.filter((e) => e.action === 'conversation.opened');
    assert.equal(abertas.length, 1);
    assert.deepEqual(abertas[0]?.metadata, { origin: 'connection' });
    assert.equal(conversasLidas.length, 1, 'abrir é ler: a conversa sai marcada como lida');
  });

  void it('reabrir devolve a MESMA conversa, sem `criada` e sem trilha nova', async () => {
    const { servico, eventos } = bancada({
      conexao: { id: CONVERSA, criada: false },
      conversa: DE_CONEXAO,
    });
    const r = await servico.abrirPorConexao('marina-souza', chamador(TUTOR), PAGINA);
    assert.equal(r.criada, false);
    assert.equal(r.conversa.id, CONVERSA);
    assert.equal(eventos.filter((e) => e.action === 'conversation.opened').length, 0);
  });

  void it('o recorte que não deixa passar vira 404, e nada é gravado', async () => {
    const { servico, eventos } = bancada({ conexao: undefined, conversa: DE_CONEXAO });
    await assert.rejects(
      () => servico.abrirPorConexao('quem-nao-e-conexao', chamador(TUTOR), PAGINA),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.status, 404);
        return true;
      },
    );
    assert.equal(eventos.length, 0);
  });

  void it('sem canal verificado: 409 ANTES do recorte, que nem chega a ser consultado', async () => {
    const { servico, aberturasPorConexao } = bancada({
      emailVerificado: false,
      conexao: { id: CONVERSA, criada: true },
      conversa: DE_CONEXAO,
    });
    await assert.rejects(
      () => servico.abrirPorConexao('marina-souza', chamador(TUTOR), PAGINA),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'contact-channel-unverified');
        assert.equal(erro.status, 409);
        return true;
      },
    );
    assert.equal(
      aberturasPorConexao.length,
      0,
      'o 409 dependeria do apelido se o recorte viesse antes: viraria oráculo de conexão',
    );
  });

  void it('enviar na conversa de CONEXÃO sem canal verificado: 409, e nada é gravado', async () => {
    const { servico, gravadas } = bancada({ emailVerificado: false, conversa: DE_CONEXAO });
    await assert.rejects(
      () => servico.enviar(CONVERSA, 'Oi, Marina!', chamador(TUTOR)),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.problemType, 'contact-channel-unverified');
        return true;
      },
    );
    assert.equal(gravadas.length, 0);
  });

  void it('a conversa do ACHADO continua livre: sem canal verificado, a mensagem entra', async () => {
    const { servico, gravadas, evidenciasLidas } = bancada({
      emailVerificado: false,
      conversa: { papelDoChamador: 'finder' },
    });
    await servico.enviar(CONVERSA, 'Ela está comigo.', chamador(ACHADOR));
    assert.equal(gravadas.length, 1);
    assert.equal(evidenciasLidas.length, 0, 'a conversa do achado nem consulta as evidências');
  });

  void it('conexão desfeita ou bloqueio entre os dois: `closed`, e enviar responde 410', async () => {
    const { servico, gravadas } = bancada({ conversa: { ...DE_CONEXAO, conexaoViva: false } });
    const lida = await servico.buscar(CONVERSA, chamador(TUTOR), PAGINA);
    assert.equal(lida.status, 'closed', 'o mesmo valor para desfeita e bloqueio: sem oráculo');
    await assert.rejects(
      () => servico.enviar(CONVERSA, 'Oi?', chamador(TUTOR)),
      (erro: unknown) => {
        assert.ok(erro instanceof AppError);
        assert.equal(erro.status, 410);
        return true;
      },
    );
    assert.equal(gravadas.length, 0);
  });

  void it('na conversa do ACHADO, `conexaoViva` falso não fecha nada', async () => {
    const { servico } = bancada({ conversa: { conexaoViva: false } });
    const lida = await servico.buscar(CONVERSA, chamador(TUTOR), PAGINA);
    assert.equal(lida.status, 'open', 'o bloqueio entre pessoas não fecha o canal do pet achado');
  });

  void it('conta desabilitada do outro lado: `closed`, e o rótulo neutro é o da conexão', async () => {
    const { servico } = bancada({ conversa: { ...DE_CONEXAO, achadorDesabilitado: true } });
    const lida = await servico.buscar(CONVERSA, chamador(TUTOR), PAGINA);
    assert.equal(lida.status, 'closed');
    const outro = lida.participants.find((p) => p.role === 'finder');
    assert.equal(outro?.displayName, 'Conexão', 'ninguém achou pet nenhum numa conversa de conexão');
  });

  void it('a conversa de conexão não promete foto ao outro lado', async () => {
    const { servico } = bancada({ conversa: DE_CONEXAO });
    const lida = await servico.buscar(CONVERSA, chamador(TUTOR), PAGINA);
    assert.equal(lida.fotoAlcancaOutroLado, false);
    assert.equal(lida.foundReportId, null);
    assert.equal(lida.petDisplayName, null);
  });
});

void describe('o push de mensagem nova: o envio só enfileira (cliente, 23/12/2026)', () => {
  void it('a mensagem aceita entrega o id GRAVADO à fila, uma vez', async () => {
    const { servico, avisosEnfileirados, gravadas } = bancada({ conversa: {} });
    const mensagem = await servico.enviar(CONVERSA, 'oi', chamador(TUTOR));
    assert.deepEqual(avisosEnfileirados, [mensagem.id]);
    assert.equal(gravadas[0]?.id, mensagem.id);
  });

  void it('com dado retirado, só a mensagem da PESSOA vai à fila, e não o aviso do Bichu', async () => {
    const { servico, avisosEnfileirados, gravadas } = bancada({ conversa: {} });
    const mensagem = await servico.enviar(CONVERSA, 'me liga 11987654321', chamador(TUTOR));
    assert.equal(gravadas.length, 2, 'a bancada devia gravar a mensagem e o aviso de redação');
    assert.deepEqual(avisosEnfileirados, [mensagem.id]);
  });

  void it('ISCA: a fila fora do ar não derruba o envio, e a mensagem continua gravada', async () => {
    const { servico, gravadas } = bancada({ conversa: {}, filaDoAvisoFalha: true });
    const mensagem = await servico.enviar(CONVERSA, 'oi', chamador(TUTOR));
    assert.equal(mensagem.body, 'oi');
    assert.equal(gravadas.length, 1);
  });

  void it('ISCA: envio recusado (conversa bloqueada) não enfileira nada', async () => {
    const { servico, avisosEnfileirados } = bancada({ conversa: { bloqueadaEm: comoData(AGORA) } });
    await assert.rejects(() => servico.enviar(CONVERSA, 'oi', chamador(TUTOR)));
    assert.deepEqual(avisosEnfileirados, []);
  });

  void it('a conversa que sai do servidor leva a referência pública', async () => {
    const { servico } = bancada({ conversa: {} });
    const conversa = await servico.buscar(CONVERSA, chamador(TUTOR), PAGINA);
    assert.equal(conversa.ref, 'RefDaConversaDeTeste01');
  });

  void it('`ref` da lista chega à página E à contagem: o total é do mesmo recorte', async () => {
    const { servico, recortesDaLista, recortesDaContagem } = bancada({ conversa: {} });
    await servico.listar(chamador(TUTOR), { ...PAGINA, termo: undefined, ref: 'RefDaConversaDeTeste01' });
    assert.deepEqual(recortesDaLista, ['RefDaConversaDeTeste01']);
    assert.deepEqual(recortesDaContagem, ['RefDaConversaDeTeste01']);
  });
});
