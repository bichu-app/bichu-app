import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  TRABALHO_DO_AVISO_DE_MENSAGEM,
  type MensagemGravadaParaAviso,
  type MensagemParaAviso,
} from '../ports/aviso-de-mensagem.js';
import type { ConversaDoChamador } from '../ports/conversation-repository.js';
import type { ConversationId, Instant, UserId } from '../../../shared/types/brands.js';
import { avisarMensagemNova, criarLeituraDaMensagemParaAviso } from './avisar-mensagem-nova.js';
import { enfileirarAvisoDeMensagem } from './enfileirar-aviso-de-mensagem.js';
import { comoData } from '../../../shared/time/clock.js';

const ZERO = comoData(0 as Instant);
const UM = comoData(1 as Instant);

const CONVERSA = '018f3a2b-0000-7000-8000-0000000000cc' as ConversationId;
const TUTOR = '018f3a2b-0000-7000-8000-0000000000a1' as UserId;
const ACHADOR = '018f3a2b-0000-7000-8000-0000000000b2' as UserId;
const REF = 'Qx7pZr3XmBvNs2TdLk9wAa';

function gravada(ajuste: Partial<MensagemGravadaParaAviso> = {}): MensagemGravadaParaAviso {
  return {
    conversa: CONVERSA,
    papelDoRemetente: 'tutor',
    texto: 'Oi, ele está bem?',
    temFoto: false,
    contaDoTutor: TUTOR,
    contaDoAchador: ACHADOR,
    retidaParaRevisao: false,
    ...ajuste,
  };
}

/** A conversa como `buscarDoChamador` a devolve PARA [chamador]. */
function vistaPor(chamador: UserId, ajuste: Partial<ConversaDoChamador> = {}): ConversaDoChamador {
  return {
    id: CONVERSA,
    ref: REF,
    origem: 'found_report',
    foundReportId: null,
    caseId: null,
    petDisplayName: 'Thor',
    abertaEm: ZERO,
    papelDoChamador: chamador === TUTOR ? 'tutor' : 'finder',
    encerradaEm: null,
    motivoDoEncerramento: null,
    bloqueadaEm: null,
    casoEncerrado: false,
    nomeDoTutor: 'Leandro Panegassi',
    nomeDoAchador: 'Josiane Souza',
    achadorTemConta: true,
    tutorDesabilitado: false,
    achadorDesabilitado: false,
    naoLida: true,
    corpoDaUltima: 'Oi, ele está bem?',
    ultimaMensagemEm: ZERO,
    apelidoDoOutro: null,
    chaveDaFotoDoOutro: null,
    conexaoViva: true,
    ...ajuste,
  };
}

function leitura(
  mensagem: MensagemGravadaParaAviso | undefined,
  conversa: (chamador: UserId) => ConversaDoChamador | undefined = (c) => vistaPor(c),
) {
  const consultadosPor: UserId[] = [];
  const l = criarLeituraDaMensagemParaAviso({
    origem: { mensagem: () => Promise.resolve(mensagem) },
    conversas: {
      buscarDoChamador: (_conversa, chamador) => {
        consultadosPor.push(chamador);
        return Promise.resolve(conversa(chamador));
      },
    },
  });
  return { l, consultadosPor };
}

void describe('quem recebe o push de mensagem nova', () => {
  void it('o tutor envia: recebe a conta do achador, e a leitura é feita COMO o achador', async () => {
    const { l, consultadosPor } = leitura(gravada({ papelDoRemetente: 'tutor' }));
    const r = await l.mensagemParaAviso('m1');
    assert.equal(r.tipo, 'avisar');
    assert.equal(r.tipo === 'avisar' ? r.mensagem.destinatario : null, ACHADOR);
    assert.deepEqual(consultadosPor, [ACHADOR]);
  });

  void it('o achador envia: recebe o tutor', async () => {
    const { l } = leitura(gravada({ papelDoRemetente: 'finder' }));
    const r = await l.mensagemParaAviso('m1');
    assert.equal(r.tipo === 'avisar' ? r.mensagem.destinatario : null, TUTOR);
  });

  void it('ISCA: quem enviou NUNCA é o destinatário, nos dois sentidos', async () => {
    for (const [papel, remetente] of [
      ['tutor', TUTOR],
      ['finder', ACHADOR],
    ] as const) {
      const { l } = leitura(gravada({ papelDoRemetente: papel }));
      const r = await l.mensagemParaAviso('m1');
      assert.ok(r.tipo === 'avisar');
      assert.notEqual(r.mensagem.destinatario, remetente);
    }
  });

  void it('ISCA: se a leitura voltasse com o papel de quem enviou, nada sai', async () => {
    const { l } = leitura(gravada({ papelDoRemetente: 'tutor' }), () => vistaPor(TUTOR));
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'conversa_fechada' });
  });

  void it('o achador sem conta não recebe push: lê pelo link', async () => {
    const { l } = leitura(gravada({ papelDoRemetente: 'tutor', contaDoAchador: null }));
    assert.deepEqual(await l.mensagemParaAviso('m1'), {
      tipo: 'nao_avisar',
      motivo: 'sem_conta_do_outro_lado',
    });
  });

  void it('mensagem do Bichu (sistema) não gera push', async () => {
    const { l } = leitura(gravada({ papelDoRemetente: 'system' }));
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'sem_mensagem' });
  });

  void it('mensagem que sumiu não gera push', async () => {
    const { l } = leitura(undefined);
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'sem_mensagem' });
  });

  void it('ISCA: conversa bloqueada não avisa (o bloqueio veio depois da mensagem)', async () => {
    const { l } = leitura(gravada(), (c) => vistaPor(c, { bloqueadaEm: UM }));
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'conversa_fechada' });
  });

  void it('ISCA: conversa de conexão com bloqueio entre as contas (conexão não viva) não avisa', async () => {
    const { l } = leitura(gravada(), (c) =>
      vistaPor(c, { origem: 'connection', petDisplayName: null, conexaoViva: false }),
    );
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'conversa_fechada' });
  });

  void it('conversa que a leitura de quem recebe não alcança (removida, recorte) não avisa', async () => {
    const { l } = leitura(gravada(), () => undefined);
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'conversa_fechada' });
  });

  void it('conta de quem recebe desabilitada não avisa', async () => {
    const { l } = leitura(gravada(), (c) => vistaPor(c, { achadorDesabilitado: true }));
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'conversa_fechada' });
  });

  void it('conversa retida para revisão não avisa: o contrato manda reter sem notificar', async () => {
    const { l, consultadosPor } = leitura(gravada({ retidaParaRevisao: true }));
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'conversa_retida' });
    assert.deepEqual(consultadosPor, []);
  });

  void it('quem já leu (estava na conversa) não recebe', async () => {
    const { l } = leitura(gravada(), (c) => vistaPor(c, { naoLida: false }));
    assert.deepEqual(await l.mensagemParaAviso('m1'), { tipo: 'nao_avisar', motivo: 'ja_lida' });
  });
});

void describe('o título é o nome que a conversa de quem recebe mostra', () => {
  void it('primeiro nome de quem enviou, nunca o sobrenome', async () => {
    const { l } = leitura(gravada({ papelDoRemetente: 'finder' }));
    const r = await l.mensagemParaAviso('m1');
    assert.equal(r.tipo === 'avisar' ? r.mensagem.nomeDoRemetente : null, 'Josiane');
  });

  void it('achador sem nome sai com o rótulo da conversa: "Quem achou"', async () => {
    const { l } = leitura(gravada({ papelDoRemetente: 'finder' }), (c) =>
      vistaPor(c, { nomeDoAchador: null }),
    );
    const r = await l.mensagemParaAviso('m1');
    assert.equal(r.tipo === 'avisar' ? r.mensagem.nomeDoRemetente : null, 'Quem achou');
  });

  void it('conversa de conexão sem nome sai com "Conexão"', async () => {
    const { l } = leitura(gravada({ papelDoRemetente: 'tutor' }), (c) =>
      vistaPor(c, { origem: 'connection', petDisplayName: null, nomeDoTutor: null }),
    );
    const r = await l.mensagemParaAviso('m1');
    assert.equal(r.tipo === 'avisar' ? r.mensagem.nomeDoRemetente : null, 'Conexão');
  });

  void it('o resto do aviso: texto, foto e a referência opaca da conversa', async () => {
    const { l } = leitura(gravada({ texto: 'veja', temFoto: true }));
    const r = await l.mensagemParaAviso('m1');
    assert.ok(r.tipo === 'avisar');
    assert.deepEqual(
      { texto: r.mensagem.texto, temFoto: r.mensagem.temFoto, ref: r.mensagem.refDaConversa },
      { texto: 'veja', temFoto: true, ref: REF },
    );
  });
});

void describe('o trabalho do worker', () => {
  void it('o tipo do trabalho é o nome estável da fila', () => {
    assert.equal(TRABALHO_DO_AVISO_DE_MENSAGEM, 'conversation.message_notify');
  });

  void it('sem push, o desfecho diz o motivo e a entrega não é chamada', async () => {
    let chamadas = 0;
    const desfecho = await avisarMensagemNova(
      {
        leitura: { mensagemParaAviso: () => Promise.resolve({ tipo: 'nao_avisar', motivo: 'ja_lida' }) },
        entrega: {
          avisar: () => {
            chamadas += 1;
            return Promise.resolve({ aceitos: 0, falhos: 0, semAparelho: true });
          },
        },
      },
      'm1',
    );
    assert.deepEqual(desfecho, { tipo: 'ja_lida' });
    assert.equal(chamadas, 0);
  });

  void it('com push, o desfecho traz o resultado da entrega', async () => {
    const recebidas: MensagemParaAviso[] = [];
    const mensagem: MensagemParaAviso = {
      destinatario: TUTOR,
      nomeDoRemetente: 'Josiane',
      texto: 'oi',
      temFoto: false,
      refDaConversa: REF,
    };
    const desfecho = await avisarMensagemNova(
      {
        leitura: { mensagemParaAviso: () => Promise.resolve({ tipo: 'avisar', mensagem }) },
        entrega: {
          avisar: (m) => {
            recebidas.push(m);
            return Promise.resolve({ aceitos: 2, falhos: 0, semAparelho: false });
          },
        },
      },
      'm1',
    );
    assert.deepEqual(desfecho, { tipo: 'avisado', aceitos: 2, falhos: 0, semAparelho: false });
    assert.deepEqual(recebidas, [mensagem]);
  });
});

void describe('o enfileiramento nunca derruba o envio', () => {
  void it('ISCA: a fila estoura, e a função resolve mesmo assim', async () => {
    await enfileirarAvisoDeMensagem(
      { enfileirar: () => Promise.reject(new Error('banco fora')) },
      'm1',
    );
  });

  void it('entrega o id da mensagem à fila', async () => {
    const ids: string[] = [];
    await enfileirarAvisoDeMensagem(
      {
        enfileirar: (id) => {
          ids.push(id);
          return Promise.resolve();
        },
      },
      'm1',
    );
    assert.deepEqual(ids, ['m1']);
  });
});
