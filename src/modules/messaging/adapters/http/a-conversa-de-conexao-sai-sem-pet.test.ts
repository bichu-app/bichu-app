import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse as parseYaml } from 'yaml';

import { comoResposta } from './conversation-routes.js';
import type { ConversaVisivel } from '../../application/conversation-service.js';
import { participantesVisiveis } from '../../domain/conversa-mediada.js';
import { fotoAlcancaOutroLado } from '../../domain/leitura-da-foto.js';
import type { AbsoluteUrl, ConversationId } from '../../../../shared/types/brands.js';

const CONVERSA = '018f3a2b-0000-7000-8000-0000000000cc' as ConversationId;
const BASE_DE_MIDIA = 'https://midia.test' as AbsoluteUrl;

function conversaDeConexao(): ConversaVisivel {
  return {
    id: CONVERSA,
    ref: 'RefDaConversaDeTeste01',
    origem: 'connection',
    foundReportId: null,
    fotoAlcancaOutroLado: fotoAlcancaOutroLado({ achadorTemConta: true, origem: 'connection' }),
    caseId: null,
    petDisplayName: null,
    status: 'open',
    papelDoChamador: 'tutor',
    participants: participantesVisiveis({
      origem: 'connection',
      nomeDoTutor: 'Leandro',
      nomeDoAchador: 'Marina Souza',
      tutorDesabilitado: false,
      achadorDesabilitado: false,
      papelDoChamador: 'tutor',
      apelidoDoOutro: 'marina-souza',
      chaveDaFotoDoOutro: 'thumb/marina-176.jpg',
    }),
    messages: [],
    nextCursor: null,
    naoLida: false,
    previaDaUltima: null,
    ultimaMensagemEm: null,
  };
}

const responder = (): Promise<Record<string, unknown>> =>
  comoResposta(conversaDeConexao(), BASE_DE_MIDIA, () =>
    Promise.resolve('https://privado.invalid/x' as AbsoluteUrl),
  );

void describe('a conversa de CONEXÃO sai sem pet, sem aviso e sem caso', () => {
  void it('`origin` sai, e é `connection`', async () => {
    assert.equal((await responder())['origin'], 'connection');
  });

  void it('os três campos do achado NÃO saem (nem nulos: o contrato não os declara anuláveis)', async () => {
    const corpo = await responder();
    for (const campo of ['found_report_id', 'case_id', 'pet_display_name']) {
      assert.ok(!(campo in corpo), `\`${campo}\` saiu numa conversa de conexão: ${JSON.stringify(corpo)}`);
    }
  });

  void it('a foto não é prometida ao outro lado', async () => {
    assert.equal((await responder())['photo_reaches_other_side'], false);
  });

  void it('o outro lado sai com nome, apelido e foto (é conexão aceita)', async () => {
    const corpo = await responder();
    const outro = (corpo['participants'] as { role: string; display_name: string; handle: string | null; photo_icon_url: string | null }[])
      .find((p) => p.role === 'finder');
    assert.deepEqual(outro, {
      role: 'finder',
      display_name: 'Marina',
      handle: 'marina-souza',
      photo_icon_url: 'https://midia.test/thumb/marina-176.jpg',
    });
  });

  void it('todo campo obrigatório de `Conversation` sai, `origin` inclusive', async () => {
    const spec = parseYaml(readFileSync('api/openapi.yaml', 'utf8')) as {
      components: { schemas: Record<string, { required?: readonly string[] }> };
    };
    const obrigatorios = spec.components.schemas['Conversation']?.required ?? [];
    assert.ok(obrigatorios.includes('origin'));
    const corpo = await responder();
    for (const campo of obrigatorios) {
      assert.ok(campo in corpo, `\`${campo}\` é obrigatório no contrato e não saiu`);
    }
  });
});
