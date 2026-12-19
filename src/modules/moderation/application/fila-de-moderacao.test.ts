import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { comoData } from '../../../shared/time/clock.js';
import type { AdminAccountId, Instant } from '../../../shared/types/brands.js';
import type { AuditEvent } from '../../audit/ports/audit-log.js';
import {
  ASSUNTO_DE_CONTA_EXPURGADA,
  ORIGENS,
  type ArtefatoDoPerfil,
  type ItemDaFila,
  type OrigemDaDenuncia,
} from '../domain/fila-de-moderacao.js';
import type {
  AlvoRemovido,
  FilaDeModeracaoRepository,
  TransacaoDaModeracao,
} from '../ports/fila-de-moderacao.js';
import { FilaDeModeracao, type Autor } from './fila-de-moderacao.js';

const AGORA = 1_760_000_000_000 as Instant;
const ALVO = 'yjJwZ3hBc0RmR2hKa0xtTg';
const URL_DE_MIDIA = 'https://midia.exemplo.invalid';

const AUTOR: Autor = {
  adminAccountId: '0192f3a1-0000-7000-8000-000000000001' as AdminAccountId,
  ip: '203.0.113.7',
  correlationId: 'corr-1',
  sessao: 'a1b2c3d4',
};

const MOTIVO = 'Ataque pessoal ao dono do local; nao descreve servico nenhum.';

function itemDeExemplo(parcial: Partial<ItemDaFila> = {}): ItemDaFila {
  return {
    origem: 'review',
    targetRef: ALVO,
    assunto: 'Clinica Sao Jorge',
    conteudo: 'texto da avaliacao',
    nota: 1,
    motivo: 'offensive',
    motivos: ['offensive', 'spam'],
    detalhe: 'o texto fala do dono e nao do servico',
    reportCount: 3,
    repeatTotal: 7,
    primeiraEm: comoData((AGORA - 86_400_000) as Instant),
    ultimaEm: comoData(AGORA),
    chaveDaFoto: null,
    conteudoRemovido: false,
    decisao: null,
    motivoDaDecisao: null,
    decididaEm: null,
    ...parcial,
  };
}

function bancada(inicial: Partial<ItemDaFila> = {}) {
  const estado = {
    item: itemDeExemplo(inicial),
    denuncias: [
      { id: 'd1', resolvida: null as string | null, motivo: null as string | null },
      { id: 'd2', resolvida: null as string | null, motivo: null as string | null },
      { id: 'd3', resolvida: null as string | null, motivo: null as string | null },
    ],
    motivoNoConteudo: null as string | null,
    artefatoRemovido: undefined as ArtefatoDoPerfil | undefined,
    eventos: [] as AuditEvent[],
  };

  const lerPublico = (): string | null => (estado.item.conteudoRemovido ? null : estado.item.conteudo);

  const transacao: TransacaoDaModeracao = {
    itemPorAlvo: () => {
      const abertas = estado.denuncias.filter((d) => d.resolvida === null);
      if (abertas.length === 0 && estado.item.decisao === null) return Promise.resolve(null);
      return Promise.resolve({ ...estado.item, reportCount: abertas.length });
    },

    removerConteudo: (
      _origem: OrigemDaDenuncia,
      _ref: string,
      motivo: string,
      _agora: Instant,
      artefato: ArtefatoDoPerfil | undefined,
    ): Promise<AlvoRemovido | null> => {
      if (estado.item.conteudoRemovido) return Promise.resolve(null);
      estado.item = { ...estado.item, conteudoRemovido: true };
      estado.motivoNoConteudo = motivo;
      estado.artefatoRemovido = artefato;
      return Promise.resolve({ id: 'review-interno-1', notaAntes: 1 });
    },

    resolverDenuncias: (_origem, _ref, decisao, motivo) => {
      const abertas = estado.denuncias.filter((d) => d.resolvida === null);
      for (const d of abertas) {
        d.resolvida = decisao;
        d.motivo = motivo;
      }
      estado.item = { ...estado.item, decisao, motivoDaDecisao: motivo };
      return Promise.resolve({ quantidade: abertas.length, decididaEm: comoData(AGORA) });
    },

    registrarNaTrilha: (evento: AuditEvent) => {
      estado.eventos.push(evento);
      return Promise.resolve();
    },
  };

  const repositorio: FilaDeModeracaoRepository = {
    emTransacao: (trabalho) => trabalho(transacao),
    listar: () => Promise.resolve({ itens: [estado.item], total: 1, pendentes: 1 }),
    itemPorAlvo: () => Promise.resolve(estado.item),
  };

  const fila = new FilaDeModeracao({
    repositorio,
    conferencias: {
      errosDeTextoDeUsuario: (campo, valor, minimo, maximo) =>
        valor.trim().length >= minimo && valor.trim().length <= maximo
          ? []
          : [{ field: campo, code: 'required', message: 'motivo invalido' }],
    },
    clock: { now: () => AGORA },
    urlDeMidia: (chave) => `${URL_DE_MIDIA}/${chave}`,
  });

  return { fila, estado, lerPublico };
}

void describe('(a) remover conteudo esconde das leituras publicas E registra motivo na trilha', () => {
  void it('1a. CONTRAPESO: antes de remover, o conteudo APARECE na leitura publica', () => {
    const { lerPublico } = bancada();
    assert.equal(
      lerPublico(),
      'texto da avaliacao',
      'o contrapeso falhou: se o conteudo ja estivesse escondido antes da remocao, o caso 1a ' +
        'passaria sobre uma funcao vazia e nao mediria nada.',
    );
  });

  void it('1a. depois de remover, o conteudo NAO aparece mais -- e nada foi apagado', async () => {
    const { fila, estado, lerPublico } = bancada();
    await fila.remover(AUTOR, 'review', ALVO, { reason: MOTIVO });

    assert.equal(
      lerPublico(),
      null,
      'o conteudo continua visivel depois da remocao: a exclusao logica nao chegou as leituras.',
    );
    assert.equal(
      estado.item.conteudo,
      'texto da avaliacao',
      'o conteudo foi APAGADO. A remocao e logica: a trilha aponta para esta linha, e trilha que ' +
        'aponta para linha apagada nao e trilha.',
    );
    assert.equal(
      estado.motivoNoConteudo,
      MOTIVO,
      'o motivo nao foi gravado na linha do conteudo (`moderation_reason`), e o `CHECK` cruzado da ' +
        'migracao exige os dois juntos.',
    );
  });

  void it('1b. o MOTIVO chega a trilha, e o conteudo denunciado NAO chega', async () => {
    const { fila, estado } = bancada();
    await fila.remover(AUTOR, 'review', ALVO, { reason: MOTIVO });

    const evento = estado.eventos[0];
    assert.ok(evento !== undefined, 'nenhum evento de trilha foi gravado na remocao.');
    assert.equal(evento.action, 'admin.moderation_report.content_removed');
    assert.equal(evento.resourceKind, 'moderation_report');
    assert.equal(evento.actorKind, 'admin');
    assert.equal(
      (evento.after as Record<string, unknown>).reason,
      MOTIVO,
      'o motivo nao chegou ao `after` da trilha: sem ele, a trilha registra que alguem removeu e ' +
        'nao registra por que, que e a diferenca entre moderacao e arbitrio.',
    );
    assert.equal((evento.after as Record<string, unknown>).content_removed, true);
    assert.equal((evento.before as Record<string, unknown>).rating, 1);
    const trilhaInteira = JSON.stringify(evento);
    assert.ok(
      !trilhaInteira.includes('texto da avaliacao'),
      'o TEXTO DENUNCIADO foi copiado para a trilha. A trilha sobrevive a exclusao da conta de ' +
        'proposito, e o texto ficaria gravado onde nao tem o mesmo controle de acesso ' +
        `(docs/04-seguranca.md 9). Evento: ${trilhaInteira}`,
    );
    assert.ok(
      !trilhaInteira.includes('o texto fala do dono'),
      `o RELATO DE QUEM DENUNCIOU foi copiado para a trilha. Evento: ${trilhaInteira}`,
    );
    assert.equal((evento.before as Record<string, unknown>).repeat_total, 7);
  });
});

void describe('(b) descartar NAO apaga a denuncia', () => {
  void it('2. a denuncia fica, com a decisao e o motivo -- e o conteudo continua no ar', async () => {
    const { fila, estado, lerPublico } = bancada();
    const antes = estado.denuncias.length;

    await fila.descartar(AUTOR, 'review', ALVO, { reason: 'Desentendimento; nao quebra regra.' });

    assert.equal(
      estado.denuncias.length,
      antes,
      'uma denuncia deixou de existir: descartar virou `DELETE`. Nada e apagado de verdade nesta ' +
        'fila, e o `down` da migracao recusa a propria descida justamente para que a linha continue.',
    );
    for (const d of estado.denuncias) {
      assert.equal(d.resolvida, 'dismissed', `a denuncia ${d.id} nao recebeu a decisao.`);
      assert.equal(
        d.motivo,
        'Desentendimento; nao quebra regra.',
        `a denuncia ${d.id} foi resolvida SEM motivo gravado.`,
      );
    }
    assert.equal(
      lerPublico(),
      'texto da avaliacao',
      'descartar escondeu o conteudo. Descartar quer dizer que a denuncia nao procedia: o conteudo ' +
        'fica no ar, e e isso que o distingue de remover.',
    );
    const evento = estado.eventos[0];
    assert.ok(evento !== undefined, 'nenhum evento de trilha foi gravado no descarte.');
    assert.equal(evento.action, 'admin.moderation_report.dismissed');
    assert.equal(
      (evento.after as Record<string, unknown>).content_removed,
      false,
      'a trilha do descarte diz que o conteudo saiu do ar. Quem auditar precisa ver que ele NAO foi tocado.',
    );
  });
});

void describe('(d) a mesma denuncia nao se resolve duas vezes', () => {
  void it('4a. o segundo REMOVER sobre item ja resolvido e recusado', async () => {
    const { fila, estado } = bancada();
    await fila.remover(AUTOR, 'review', ALVO, { reason: MOTIVO });

    await assert.rejects(
      () => fila.remover(AUTOR, 'review', ALVO, { reason: 'outro motivo qualquer' }),
      (erro: unknown) => {
        const status = (erro as { statusCode?: number; status?: number }).statusCode
          ?? (erro as { status?: number }).status;
        assert.ok(
          status === 400 || status === 404,
          `esperava 400 (ja resolvida) ou 404 (nada aberto); veio ${String(status)}`,
        );
        return true;
      },
      'o segundo remover foi ACEITO: o motivo da decisao que valeu seria sobrescrito, e a memoria ' +
        'de quem decidiu o que desapareceria.',
    );

    assert.equal(
      estado.motivoNoConteudo,
      MOTIVO,
      'o motivo da PRIMEIRA remocao foi sobrescrito pela segunda tentativa.',
    );
    assert.equal(estado.eventos.length, 1, 'a segunda tentativa gravou um segundo evento de trilha.');
  });

  void it('4b. o segundo DESCARTAR sobre item ja resolvido e recusado', async () => {
    const { fila, estado } = bancada();
    await fila.descartar(AUTOR, 'review', ALVO, { reason: 'nao procede' });

    await assert.rejects(
      () => fila.descartar(AUTOR, 'review', ALVO, { reason: 'segunda tentativa' }),
      'o segundo descarte foi ACEITO sobre denuncia ja resolvida.',
    );
    assert.equal(estado.eventos.length, 1, 'a segunda tentativa gravou um segundo evento de trilha.');
    assert.equal(
      estado.denuncias[0]?.motivo,
      'nao procede',
      'o motivo da primeira decisao foi sobrescrito.',
    );
  });

  void it('4c. CONTRAPESO: a PRIMEIRA decisao passa -- a recusa nao e sempre', async () => {
    const { fila, estado } = bancada();
    const item = await fila.descartar(AUTOR, 'review', ALVO, { reason: 'nao procede' });
    assert.equal(item.resolution, 'dismissed');
    assert.equal(
      estado.eventos.length,
      1,
      'o contrapeso falhou: se a primeira decisao tambem fosse recusada, os casos 4a e 4b ' +
        'passariam sobre um metodo que recusa tudo.',
    );
  });
});

void describe('o motivo e obrigatorio nas DUAS acoes', () => {
  void it('5. remover sem motivo e recusado, e nada e escondido', async () => {
    const { fila, estado, lerPublico } = bancada();
    await assert.rejects(() => fila.remover(AUTOR, 'review', ALVO, { reason: '  ' }));
    assert.equal(lerPublico(), 'texto da avaliacao', 'o conteudo foi escondido sem motivo escrito.');
    assert.equal(estado.eventos.length, 0);
  });

  void it('6. descartar sem motivo e recusado, e nenhuma denuncia e marcada', async () => {
    const { fila, estado } = bancada();
    await assert.rejects(() => fila.descartar(AUTOR, 'review', ALVO, { reason: '' }));
    assert.equal(estado.denuncias[0]?.resolvida, null, 'a denuncia foi resolvida sem motivo escrito.');
    assert.equal(estado.eventos.length, 0);
  });
});

void describe('nenhuma acao sobre a conta da pessoa', () => {
  void it('7. a transacao da fila nao oferece metodo que toque conta nenhuma', () => {
    const { fila } = bancada();
    const metodos = [
      ...Object.getOwnPropertyNames(Object.getPrototypeOf(fila) as object),
      ...Object.keys(fila),
    ];
    const suspeitos = metodos.filter((m) => /conta|account|user|desabilit|disable|suspend|ban/iu.test(m));
    assert.deepEqual(
      suspeitos,
      [],
      'apareceu metodo de conta na fila de moderacao. Desabilitar conta e OUTRO poder, com outro ' +
        `evento de trilha, e nao entra nesta fila: ${suspeitos.join(', ')}`,
    );
  });
});

void describe('o assunto de conta expurgada', () => {
  // O expurgo de 30 dias anula a conta nas tres tabelas de denuncia de pessoa, e
  // a visao le o nome por `LEFT JOIN users`: o assunto chega nulo. O contrato
  // declara `subject` como texto obrigatorio, e o painel o usa na busca.
  void it('8. assunto nulo sai como "Conta excluída", e nunca nulo', async () => {
    const { fila } = bancada({ origem: 'profile', assunto: null, conteudo: null, nota: null });
    const pagina = await fila.listar({ page: 1, limit: 50 });
    assert.equal(pagina.items[0]?.subject, ASSUNTO_DE_CONTA_EXPURGADA);
    assert.equal(ASSUNTO_DE_CONTA_EXPURGADA, 'Conta excluída');
  });

  void it('8. CONTRAPESO: o assunto presente sai como veio', async () => {
    const { fila } = bancada({ origem: 'profile', assunto: 'Marina', conteudo: 'Marina', nota: null });
    const pagina = await fila.listar({ page: 1, limit: 50 });
    assert.equal(pagina.items[0]?.subject, 'Marina');
  });
});

/** O `code` do primeiro erro de campo de um problema de validacao. */
function codigoDo(erro: unknown): string | undefined {
  const erros = (erro as { errors?: { code?: string }[] }).errors
    ?? (erro as { problema?: { errors?: { code?: string }[] } }).problema?.errors;
  return erros?.[0]?.code;
}

void describe('as CINCO origens decidem (decisao do cliente de 19/12/2026)', () => {
  for (const origem of ORIGENS) {
    const artefato: ArtefatoDoPerfil | undefined = origem === 'profile' ? 'display_name' : undefined;

    void it(`${origem}: remover tira do ar, resolve as denuncias e grava UMA linha de trilha`, async () => {
      const { fila, estado } = bancada({ origem });
      const item = await fila.remover(AUTOR, origem, ALVO, {
        reason: MOTIVO,
        ...(artefato === undefined ? {} : { artifact: artefato }),
      });
      assert.equal(item.content_removed, true);
      assert.equal(item.resolution, 'content_removed');
      assert.ok(estado.denuncias.every((d) => d.resolvida === 'content_removed'));
      assert.equal(estado.eventos.length, 1);
      assert.equal(estado.eventos[0]?.action, 'admin.moderation_report.content_removed');
      assert.equal((estado.eventos[0]?.metadata as Record<string, unknown>).origin, origem);
    });

    void it(`${origem}: descartar fecha a denuncia e NAO toca o conteudo`, async () => {
      const { fila, estado, lerPublico } = bancada({ origem });
      const item = await fila.descartar(AUTOR, origem, ALVO, { reason: 'Nao procede.' });
      assert.equal(item.resolution, 'dismissed');
      assert.equal(item.content_removed, false);
      assert.equal(lerPublico(), 'texto da avaliacao');
      assert.ok(estado.denuncias.every((d) => d.resolvida === 'dismissed'));
      assert.equal(estado.eventos[0]?.action, 'admin.moderation_report.dismissed');
    });

    void it(`${origem}: a segunda decisao e recusada, e a trilha nao ganha segunda linha`, async () => {
      const { fila, estado } = bancada({ origem });
      await fila.descartar(AUTOR, origem, ALVO, { reason: 'Nao procede.' });
      await assert.rejects(() =>
        fila.remover(AUTOR, origem, ALVO, {
          reason: MOTIVO,
          ...(artefato === undefined ? {} : { artifact: artefato }),
        }),
      );
      assert.equal(estado.eventos.length, 1);
      assert.equal(estado.item.conteudoRemovido, false, 'a remocao tardia tirou do ar mesmo assim');
    });
  }
});

void describe('o ARTEFATO do perfil: exigido ali, recusado nas outras', () => {
  void it('perfil sem artefato: 400 `artifact_required`, e nada sai do ar', async () => {
    const { fila, estado } = bancada({ origem: 'profile' });
    await assert.rejects(
      () => fila.remover(AUTOR, 'profile', ALVO, { reason: MOTIVO }),
      (erro: unknown) => {
        assert.equal(codigoDo(erro), 'artifact_required');
        return true;
      },
    );
    assert.equal(estado.item.conteudoRemovido, false);
    assert.equal(estado.eventos.length, 0);
  });

  void it('artefato fora do perfil: 400 `artifact_not_applicable`', async () => {
    const { fila, estado } = bancada({ origem: 'publication' });
    await assert.rejects(
      () => fila.remover(AUTOR, 'publication', ALVO, { reason: MOTIVO, artifact: 'handle' }),
      (erro: unknown) => {
        assert.equal(codigoDo(erro), 'artifact_not_applicable');
        return true;
      },
    );
    assert.equal(estado.eventos.length, 0);
  });

  for (const artefato of ['display_name', 'handle', 'photo'] as const) {
    void it(`perfil, \`${artefato}\`: o artefato chega a transacao e a trilha`, async () => {
      const { fila, estado } = bancada({ origem: 'profile' });
      await fila.remover(AUTOR, 'profile', ALVO, { reason: MOTIVO, artifact: artefato });
      assert.equal(estado.artefatoRemovido, artefato);
      assert.equal((estado.eventos[0]?.after as Record<string, unknown>).artifact, artefato);
    });
  }

  void it('remover a foto do perfil tira `photo_url` da resposta', async () => {
    const { fila } = bancada({ origem: 'profile', chaveDaFoto: 'user-photo/card/abc.webp' });
    const item = await fila.remover(AUTOR, 'profile', ALVO, { reason: MOTIVO, artifact: 'photo' });
    assert.equal(item.photo_url, null);
  });
});

void describe('quem modera VE a foto (item 4 de 19/12/2026)', () => {
  void it('`photo_url` e a montagem de midia + a chave da derivada', async () => {
    const { fila } = bancada({ origem: 'photo', chaveDaFoto: 'user-photo/card/abc.webp' });
    const pagina = await fila.listar({ page: 1, limit: 50 });
    assert.equal(pagina.items[0]?.photo_url, `${URL_DE_MIDIA}/user-photo/card/abc.webp`);
  });

  void it('CONTRAPESO: sem chave, `photo_url` e nulo, e nao a raiz da midia', async () => {
    const { fila } = bancada();
    const item = await fila.ler('review', ALVO);
    assert.equal(item.photo_url, null);
  });
});
