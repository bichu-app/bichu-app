/**
 * O encerramento de aviso de achado PELA EQUIPE (cliente, 19/12/2026).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '../../../shared/http/errors.js';
import { comoData } from '../../../shared/time/clock.js';
import type { AdminAccountId, Instant } from '../../../shared/types/brands.js';
import type { AuditEvent, EscritaAuditada } from '../../audit/ports/audit-log.js';
import type { AtorAdministrativo } from '../../audit/ports/trilha-administrativa.js';
import { rotaDeEncerrarAchadoNoPainel } from '../adapters/http/admin-found-report-routes.js';
import type {
  AchadoNoPainel,
  AchadosNoPainelRepository,
  StatusDoAchado,
} from '../ports/achados-no-painel.js';
import { AchadosNoPainel } from './achados-no-painel.js';

const ID = '018f3a2b-0000-7000-8000-0000000000f1';
const AGORA = 1_800_000_000_000 as Instant;
const ATOR: AtorAdministrativo = {
  adminAccountId: '018f3a2b-0000-7000-8000-00000000ad01' as AdminAccountId,
  ip: '203.0.113.7',
  correlationId: 'corr-1',
  sessao: 'a1b2c3d4',
};

function achado(status: StatusDoAchado): AchadoNoPainel {
  return {
    id: ID,
    origem: 'tag_scan',
    status,
    pet: { nome: 'Bidu', especie: 'dog' },
    especie: null,
    porte: null,
    rotuloDaArea: 'Centro, Curitiba',
    temPonto: false,
    temFoto: false,
    apelidoDoRelator: null,
    apelidoDoTutor: 'marina-rocha',
    achadoEm: comoData(AGORA),
    criadoEm: comoData(AGORA),
  };
}

function bancada(estado: StatusDoAchado | 'ausente') {
  const eventos: AuditEvent[] = [];
  let escritas = 0;
  let atual = estado === 'ausente' ? undefined : achado(estado);
  const repositorio: AchadosNoPainelRepository = {
    listar: () => Promise.resolve({ itens: [], total: 0 }),
    ler: (id) => Promise.resolve(id === ID ? atual : undefined),
    lerParaEncerrar: (_trx, id) => Promise.resolve(id === ID ? atual : undefined),
    encerrar: () => {
      escritas++;
      atual = achado('closed');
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
  const achados = new AchadosNoPainel({
    repositorio,
    escrita,
    conferencias: {
      errosDeTextoDeUsuario: (campo, valor, minimo) =>
        valor.trim().length < minimo
          ? [{ field: campo, code: 'too_short', message: 'curto' }]
          : [],
    },
  });
  return { achados, eventos, escritas: () => escritas };
}

const DECLARACAO = rotaDeEncerrarAchadoNoPainel.audit;

void describe('a equipe encerra o aviso de achado', () => {
  for (const estado of ['open', 'matched'] as const) {
    void it(`aviso ${estado} vira closed, com trilha`, async () => {
      const b = bancada(estado);
      const encerrado = await b.achados.encerrar(DECLARACAO, ATOR, ID, { reason: 'aviso de teste' });
      assert.equal(encerrado.status, 'closed');
      assert.equal(b.escritas(), 1);
      const evento = b.eventos[0];
      assert.ok(evento !== undefined);
      assert.equal(evento.action, 'admin.found_report.closed');
      assert.equal(evento.actorKind, 'admin');
      assert.equal(evento.resourceKind, 'found_report');
      assert.equal(evento.resourceId, ID);
      assert.deepEqual(evento.before, { status: estado });
      assert.deepEqual(evento.after, { status: 'closed', reason: 'aviso de teste' });
    });
  }

  void it('aviso ja encerrado volta como esta: sem escrita e sem trilha', async () => {
    const b = bancada('closed');
    const resultado = await b.achados.encerrar(DECLARACAO, ATOR, ID, { reason: 'aviso de teste' });
    assert.equal(resultado.status, 'closed');
    assert.equal(b.escritas(), 0);
    assert.equal(b.eventos.length, 0);
  });

  void it('aviso que nao existe responde 404; motivo em branco, 400', async () => {
    await assert.rejects(
      bancada('ausente').achados.encerrar(DECLARACAO, ATOR, ID, { reason: 'aviso de teste' }),
      (erro: unknown) => erro instanceof AppError && erro.problemType === 'not-found',
    );
    const b = bancada('open');
    await assert.rejects(
      b.achados.encerrar(DECLARACAO, ATOR, ID, { reason: '  ' }),
      (erro: unknown) => erro instanceof AppError && erro.problemType === 'validation-failed',
    );
    assert.equal(b.escritas(), 0);
  });
});
