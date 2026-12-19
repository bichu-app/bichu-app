/**
 * O encerramento de caso de pet perdido PELA EQUIPE (cliente, 19/12/2026).
 *
 * | mexa em | reprova |
 * |---|---|
 * | trocar o desfecho padrao | `sem desfecho, vira alarme falso` |
 * | gravar o motivo em `closure_note` | `a nota e a frase fixa, e o motivo vai so para a trilha` |
 * | encerrar de novo caso ja encerrado | `caso ja encerrado volta como esta` |
 * | gravar trilha na corrida perdida | `a corrida perdida nao grava trilha` |
 * | prazo diferente de 7 dias | `o prazo de reabertura e o do tutor` |
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '../../../shared/http/errors.js';
import type { Clock } from '../../../shared/ports/index.js';
import { comoData } from '../../../shared/time/clock.js';
import type { AdminAccountId, Instant } from '../../../shared/types/brands.js';
import type { AuditEvent, EscritaAuditada } from '../../audit/ports/audit-log.js';
import type { AtorAdministrativo } from '../../audit/ports/trilha-administrativa.js';
import { rotaDeEncerrarCasoNoPainel } from '../adapters/http/admin-lost-case-routes.js';
import {
  NOTA_DO_ENCERRAMENTO_PELA_EQUIPE,
  PRAZO_DE_REABERTURA_EM_MS,
} from '../domain/encerramento-pela-equipe.js';
import type {
  CasoNoPainel,
  CasosNoPainelRepository,
  EncerramentoPelaEquipe,
  RecorteDosCasosNoPainel,
} from '../ports/casos-no-painel.js';
import type { StatusDoCaso } from '../ports/lost-case-repository.js';
import { CasosNoPainel } from './casos-no-painel.js';

const AGORA = 1_800_000_000_000 as Instant;
const ID = '018f3a2b-0000-7000-8000-0000000000c1';
const ATOR: AtorAdministrativo = {
  adminAccountId: '018f3a2b-0000-7000-8000-00000000ad01' as AdminAccountId,
  ip: '203.0.113.7',
  correlationId: 'corr-1',
  sessao: 'a1b2c3d4',
};

function caso(status: StatusDoCaso): CasoNoPainel {
  const encerrado = status !== 'open';
  return {
    id: ID,
    status,
    petNome: 'Bidu',
    petEspecie: 'dog',
    apelidoDoTutor: 'marina-rocha',
    rotuloDaArea: 'Savassi, Belo Horizonte',
    temPonto: true,
    descricao: 'coleira vermelha',
    naListaPublica: true,
    vistoEm: comoData(AGORA),
    abertoEm: comoData(AGORA),
    encerradoEm: encerrado ? comoData(AGORA) : null,
    prazoDeReabertura: null,
    desfecho: encerrado ? 'reunited' : null,
    canal: encerrado ? 'tag_scan' : null,
    nota: null,
  };
}

function bancada(estado: StatusDoCaso | 'ausente', opcoes: { corridaPerdida?: boolean } = {}) {
  const eventos: AuditEvent[] = [];
  const escritas: EncerramentoPelaEquipe[] = [];
  const recortes: RecorteDosCasosNoPainel[] = [];
  let atual = estado === 'ausente' ? undefined : caso(estado);

  const repositorio: CasosNoPainelRepository = {
    listar: (recorte) => {
      recortes.push(recorte);
      return Promise.resolve({ itens: [], total: 0 });
    },
    ler: (id) => Promise.resolve(id === ID ? atual : undefined),
    lerParaEncerrar: (_trx, id) => Promise.resolve(id === ID ? atual : undefined),
    encerrar: (_trx, _id, encerramento) => {
      escritas.push(encerramento);
      if (opcoes.corridaPerdida === true) return Promise.resolve(undefined);
      atual = {
        ...caso(`closed_${encerramento.desfecho}`),
        canal: null,
        nota: encerramento.nota,
        prazoDeReabertura: encerramento.prazoDeReabertura,
      };
      return Promise.resolve(atual);
    },
  };

  const escrita: EscritaAuditada = {
    executar: async (trabalho) => {
      const { resultado, evento } = await trabalho(
        undefined as unknown as Parameters<typeof trabalho>[0],
      );
      eventos.push(evento);
      return resultado;
    },
  };

  const clock: Clock = { now: () => AGORA };
  const casos = new CasosNoPainel({
    repositorio,
    escrita,
    clock,
    conferencias: {
      errosDeTextoDeUsuario: (campo, valor, minimo) =>
        valor.trim().length < minimo
          ? [{ field: campo, code: 'too_short', message: 'curto' }]
          : [],
    },
  });
  return { casos, eventos, escritas, recortes };
}

const DECLARACAO = rotaDeEncerrarCasoNoPainel.audit;

void describe('a equipe encerra o caso de pet perdido', () => {
  void it('sem desfecho, vira alarme falso', async () => {
    const b = bancada('open');
    const encerrado = await b.casos.encerrar(DECLARACAO, ATOR, ID, { reason: 'aviso de teste' });
    assert.equal(encerrado.status, 'closed_false_alarm');
    assert.equal(b.escritas[0]?.desfecho, 'false_alarm');
  });

  void it('o desfecho escolhido entre os do tutor e o que grava', async () => {
    const b = bancada('open');
    const encerrado = await b.casos.encerrar(DECLARACAO, ATOR, ID, {
      outcome: 'not_found',
      reason: 'o tutor pediu por telefone',
    });
    assert.equal(encerrado.status, 'closed_not_found');
  });

  void it('a nota e a frase fixa, e o motivo vai so para a trilha', async () => {
    const b = bancada('open');
    const encerrado = await b.casos.encerrar(DECLARACAO, ATOR, ID, { reason: '  aviso de teste  ' });
    assert.equal(b.escritas[0]?.nota, NOTA_DO_ENCERRAMENTO_PELA_EQUIPE);
    assert.equal(encerrado.nota, 'Encerrado pela equipe do bichu.');
    assert.equal(encerrado.canal, null);
    const evento = b.eventos[0];
    assert.ok(evento !== undefined, 'REPROVA: o encerramento nao gravou trilha');
    assert.equal(evento.action, 'admin.lost_case.closed');
    assert.equal(evento.actorKind, 'admin');
    assert.equal(evento.actorAdminId, ATOR.adminAccountId);
    assert.equal(evento.resourceKind, 'lost_case');
    assert.equal(evento.resourceId, ID);
    assert.deepEqual(evento.before, { status: 'open' });
    assert.deepEqual(evento.after, {
      status: 'closed_false_alarm',
      outcome: 'false_alarm',
      reason: 'aviso de teste',
    });
  });

  void it('o prazo de reabertura e o do tutor: 7 dias', async () => {
    const b = bancada('open');
    await b.casos.encerrar(DECLARACAO, ATOR, ID, { reason: 'aviso de teste' });
    assert.equal(PRAZO_DE_REABERTURA_EM_MS, 7 * 24 * 3600 * 1000);
    assert.equal(
      b.escritas[0]?.prazoDeReabertura.getTime(),
      Number(AGORA) + PRAZO_DE_REABERTURA_EM_MS,
    );
    assert.equal(b.escritas[0]?.agora.getTime(), Number(AGORA));
  });

  void it('caso ja encerrado volta como esta: sem escrita e sem trilha', async () => {
    const b = bancada('closed_reunited');
    const resultado = await b.casos.encerrar(DECLARACAO, ATOR, ID, {
      outcome: 'false_alarm',
      reason: 'aviso de teste',
    });
    assert.equal(resultado.status, 'closed_reunited', 'REPROVA: o desfecho do tutor foi trocado');
    assert.equal(b.escritas.length, 0);
    assert.equal(b.eventos.length, 0);
  });

  void it('a corrida perdida nao grava trilha e devolve o caso como estava', async () => {
    const b = bancada('open', { corridaPerdida: true });
    const resultado = await b.casos.encerrar(DECLARACAO, ATOR, ID, { reason: 'aviso de teste' });
    assert.equal(resultado.status, 'open');
    assert.equal(b.eventos.length, 0);
  });

  void it('caso que nao existe responde 404, sem trilha', async () => {
    const b = bancada('ausente');
    await assert.rejects(
      b.casos.encerrar(DECLARACAO, ATOR, ID, { reason: 'aviso de teste' }),
      (erro: unknown) => erro instanceof AppError && erro.problemType === 'not-found',
    );
    await assert.rejects(
      b.casos.ler(ID),
      (erro: unknown) => erro instanceof AppError && erro.problemType === 'not-found',
    );
    assert.equal(b.eventos.length, 0);
  });

  void it('motivo em branco responde 400 antes de abrir a transacao', async () => {
    const b = bancada('open');
    await assert.rejects(
      b.casos.encerrar(DECLARACAO, ATOR, ID, { reason: '     ' }),
      (erro: unknown) => erro instanceof AppError && erro.problemType === 'validation-failed',
    );
    assert.equal(b.escritas.length, 0);
    assert.equal(b.eventos.length, 0);
  });

  void it('a lista comeca nos abertos e busca sem o @ do apelido', async () => {
    const b = bancada('open');
    await b.casos.listar({ page: 1, limit: 50 });
    await b.casos.listar({ estado: 'closed', busca: ' @marina ', page: 2, limit: 10 });
    assert.deepEqual(b.recortes, [
      { estado: 'open', busca: undefined, page: 1, limit: 50 },
      { estado: 'closed', busca: 'marina', page: 2, limit: 10 },
    ]);
  });
});
