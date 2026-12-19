/**
 * AS CONTAS EM EXCLUSÃO E O ESTADO DO EXPURGO NO PAINEL (decisão do cliente de
 * 19/12/2026), pela borda de verdade: escopo administrativo, guarda de papel,
 * caso de uso e projeção. Só o repositório é de mentira.
 *
 * | mexa em | reprova |
 * |---|---|
 * | tirar `adminRoles` ou trocar o papel | `sem o papel admin é 403` |
 * | projetar id, e-mail, nome ou cidade | `a linha sai com quatro campos e nenhum outro` |
 * | preencher o apelido nulo no servidor | `o apelido nulo fica nulo` |
 * | não gravar a trilha, ou gravar apelido nela | `toda leitura grava na trilha, sem apelido` |
 * | tirar o teto por linhas | `estourado o teto de linhas é 429` |
 * | ler o modo da rodada errado | `o estado diz se está ligado e o que a última rodada fez` |
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { criarContadorEmMemoria } from '../../../../shared/http/rate-limit.js';
import {
  CABECALHO_DA_SUPERFICIE,
  COOKIE_DA_SESSAO_ADMINISTRATIVA,
  escoparRotasAdministrativas,
  VALOR_DA_SUPERFICIE_ADMINISTRATIVA,
  type PortaDaSessaoAdministrativa,
  type SessaoAdministrativaConferida,
} from '../../../../shared/http/superficie-administrativa.js';
import { escoparRotas, zerarInventario } from '../../../../shared/http/registrar-rota.js';
import { criarServidor } from '../../../../shared/http/server.js';
import { tetoDeTeste } from '../../../../shared/http/teto-de-teste.js';
import type { AbsoluteUrl, Instant } from '../../../../shared/types/brands.js';
import type { AuditEvent } from '../../../audit/ports/audit-log.js';
import { ContasEmExclusaoAdministrativa } from '../../application/contas-em-exclusao-administrativa.js';
import type {
  ContaEmExclusao,
  ContasEmExclusaoRepository,
  EstadoDaExclusao,
} from '../../ports/contas-em-exclusao.js';
import type { ExecucaoDoExpurgo } from '../../ports/expurgo-de-conta.js';
import { registrarRotasDasContasEmExclusao } from './admin-account-deletion-routes.js';

const BASE_DE_PROBLEMA = 'https://api.bichu.test/problems' as AbsoluteUrl;
const ORIGEM = 'https://painel.exemplo.test';
const AGORA = Date.parse('2026-12-19T12:00:00.000Z') as Instant;
const DIA = 24 * 60 * 60 * 1000;

const CONTAS: readonly ContaEmExclusao[] = [
  { apelido: 'maria.pet', pedidaEm: (AGORA - 2 * DIA) as Instant, expurgadaEm: null },
  { apelido: null, pedidaEm: (AGORA - 40 * DIA) as Instant, expurgadaEm: (AGORA - 9 * DIA) as Instant },
];

const RODADA: ExecucaoDoExpurgo = {
  modo: 'simulacao',
  inicio: (AGORA - 60_000) as Instant,
  fim: (AGORA - 59_000) as Instant,
  examinadas: 3,
  expurgadas: 3,
  falhas: 0,
  objetos: 7,
  passos: [
    { passo: 'pets.owner_user_id:apagar', linhas: 4 },
    { passo: 'users:lapide', linhas: 3 },
  ],
};

interface Bancada {
  trilha: AuditEvent[];
  pedidos: { estado: EstadoDaExclusao | undefined; page: number; limit: number }[];
  ocorrencias: string[];
}

function repositorio(b: Bancada, linhasJaLidas = 0): ContasEmExclusaoRepository {
  return {
    emTransacao: (trabalho) =>
      trabalho({
        travarLeitura: () => Promise.resolve(),
        linhasDevolvidasDesde: () =>
          Promise.resolve({ total: linhasJaLidas, maisAntiga: linhasJaLidas > 0 ? ((AGORA - 30 * 60_000) as Instant) : null }),
        listar: (recorte) => {
          b.pedidos.push({ estado: recorte.estado, page: recorte.page, limit: recorte.limit });
          const itens = CONTAS.filter((c) =>
            recorte.estado === undefined ? true : recorte.estado === 'purged' ? c.expurgadaEm !== null : c.expurgadaEm === null,
          );
          return Promise.resolve({ itens, total: itens.length });
        },
        registrarNaTrilha: (evento) => {
          b.trilha.push(evento);
          return Promise.resolve();
        },
      }),
    contar: () => Promise.resolve({ aguardando: 4, vencidas: 2, expurgadas: 9 }),
    ultimaExecucao: () => Promise.resolve(RODADA),
  };
}

function sessao(papeis: string[]): SessaoAdministrativaConferida {
  return {
    sessionId: 'sessao-de-teste',
    adminAccountId: '018f3a2b-0000-7000-8000-0000000000ad',
    displayName: 'Operadora de Teste',
    papeis,
    csrfTokenHash: Buffer.alloc(32),
    etiqueta: 'aaaaaaaa',
    instanteDaSenha: new Date(0),
  } as unknown as SessaoAdministrativaConferida;
}

function montar(opcoes: { papeis?: string[]; linhasJaLidas?: number; ligado?: boolean } = {}) {
  zerarInventario();
  const b: Bancada = { trilha: [], pedidos: [], ocorrencias: [] };
  const sessoes = {
    conferir: () => Promise.resolve(sessao(opcoes.papeis ?? ['admin'])),
    registrarRecusa: () => Promise.resolve(),
  } as unknown as PortaDaSessaoAdministrativa;
  const contas = new ContasEmExclusaoAdministrativa({
    repositorio: repositorio(b, opcoes.linhasJaLidas ?? 0),
    clock: { now: () => AGORA },
    expurgoLigado: opcoes.ligado ?? false,
    registrarOcorrencia: (_dados, mensagem) => b.ocorrencias.push(mensagem),
  });
  const app = criarServidor({
    problemBaseUrl: BASE_DE_PROBLEMA,
    isProduction: false,
    teto: tetoDeTeste(criarContadorEmMemoria(() => Date.now())),
    bodyLimitBytes: 1_048_576,
  });
  void escoparRotas(app, '', (v1) => {
    escoparRotasAdministrativas(v1, { origem: ORIGEM, sessoes }, (adm) => {
      registrarRotasDasContasEmExclusao(adm, { contas });
    });
  });
  return { app, b };
}

const DO_PAINEL = {
  [CABECALHO_DA_SUPERFICIE]: VALOR_DA_SUPERFICIE_ADMINISTRATIVA,
  cookie: `${COOKIE_DA_SESSAO_ADMINISTRATIVA}=valor-de-teste`,
  origin: ORIGEM,
};

void describe('contas em exclusão no painel (19/12/2026)', () => {
  void it('sem o papel admin é 403, nas duas rotas, e nada é lido', async () => {
    const { app, b } = montar({ papeis: [] });
    try {
      for (const url of ['/admin/account-deletions', '/admin/account-purge']) {
        const r = await app.inject({ method: 'GET', url, headers: DO_PAINEL });
        assert.equal(r.statusCode, 403, `REPROVA: ${url} respondeu ${String(r.statusCode)} sem o papel admin`);
      }
      assert.deepEqual(b.pedidos, [], 'REPROVA: a lista foi lida antes da guarda do papel');
      assert.deepEqual(b.trilha, []);
    } finally {
      await app.close();
    }
  });

  void it('a linha sai com quatro campos e nenhum outro', async () => {
    const { app } = montar();
    try {
      const r = await app.inject({ method: 'GET', url: '/admin/account-deletions', headers: DO_PAINEL });
      assert.equal(r.statusCode, 200, r.body);
      const corpo = JSON.parse(r.body) as { items: Record<string, unknown>[]; total: number; page: number; limit: number };
      assert.equal(corpo.total, 2);
      assert.equal(corpo.items.length, 2);
      for (const item of corpo.items) {
        assert.deepEqual(
          Object.keys(item).sort(),
          ['handle', 'purge_due_at', 'purged_at', 'requested_at'],
          'REPROVA: a linha da conta em exclusão saiu com campo a mais. D53: o apelido e as datas, ' +
            'nada de id, e-mail, nome, telefone, cidade nem endereço.',
        );
      }
      for (const proibido of ['email', '@', 'user_id', '018f3a2b', 'display_name', 'phone']) {
        assert.ok(!r.body.includes(proibido), `REPROVA: a resposta leva "${proibido}"`);
      }
      assert.deepEqual(corpo.items[0], {
        handle: 'maria.pet',
        requested_at: new Date(AGORA - 2 * DIA).toISOString(),
        purge_due_at: new Date(AGORA + 28 * DIA).toISOString(),
        purged_at: null,
      });
    } finally {
      await app.close();
    }
  });

  void it('o apelido nulo fica nulo: o rótulo "Conta excluída" é do painel', async () => {
    const { app } = montar();
    try {
      const r = await app.inject({ method: 'GET', url: '/admin/account-deletions?state=purged', headers: DO_PAINEL });
      assert.equal(r.statusCode, 200, r.body);
      const corpo = JSON.parse(r.body) as { items: { handle: string | null; purged_at: string | null }[] };
      assert.deepEqual(corpo.items, [
        {
          handle: null,
          requested_at: new Date(AGORA - 40 * DIA).toISOString(),
          purge_due_at: new Date(AGORA - 10 * DIA).toISOString(),
          purged_at: new Date(AGORA - 9 * DIA).toISOString(),
        },
      ]);
    } finally {
      await app.close();
    }
  });

  void it('toda leitura grava na trilha a quantidade e o filtro, sem apelido', async () => {
    const { app, b } = montar();
    try {
      const r = await app.inject({ method: 'GET', url: '/admin/account-deletions?state=pending&limit=10', headers: DO_PAINEL });
      assert.equal(r.statusCode, 200, r.body);
      assert.deepEqual(b.pedidos, [{ estado: 'pending', page: 1, limit: 10 }]);
      assert.equal(b.trilha.length, 1, 'REPROVA: a leitura de pessoa saiu sem trilha (D55)');
      const evento = b.trilha[0];
      assert.equal(evento?.action, 'admin.account_deletion.listed');
      assert.equal(evento.actorKind, 'admin');
      assert.equal(evento.metadata?.['rows_returned'], 1);
      assert.deepEqual(evento.metadata?.['filters'], { state: 'pending', page: 1, limit: 10 });
      assert.ok(!JSON.stringify(evento).includes('maria.pet'), 'REPROVA: a trilha guardou o apelido');
    } finally {
      await app.close();
    }
  });

  void it('estourado o teto de linhas é 429, sem ler a lista (D56)', async () => {
    const { app, b } = montar({ linhasJaLidas: 300 });
    try {
      const r = await app.inject({ method: 'GET', url: '/admin/account-deletions', headers: DO_PAINEL });
      assert.equal(r.statusCode, 429, r.body);
      assert.ok(Number(r.headers['retry-after']) > 0, 'o 429 tem de dizer quando tentar de novo');
      assert.deepEqual(b.pedidos, [], 'REPROVA: a lista foi lida com o teto estourado');
      assert.equal(b.ocorrencias.length, 1, 'REPROVA: o estouro do teto não alertou');
    } finally {
      await app.close();
    }
  });

  void it('o estado diz se está ligado e o que a última rodada fez, sem pessoa', async () => {
    for (const ligado of [false, true]) {
      const { app, b } = montar({ ligado });
      try {
        const r = await app.inject({ method: 'GET', url: '/admin/account-purge', headers: DO_PAINEL });
        assert.equal(r.statusCode, 200, r.body);
        assert.deepEqual(JSON.parse(r.body), {
          enabled: ligado,
          counts: { waiting: 4, due: 2, purged: 9 },
          last_run: {
            mode: 'dry_run',
            started_at: new Date(AGORA - 60_000).toISOString(),
            finished_at: new Date(AGORA - 59_000).toISOString(),
            examined: 3,
            purged: 3,
            failed: 0,
            objects: 7,
            steps: [
              { step: 'pets.owner_user_id:apagar', rows: 4 },
              { step: 'users:lapide', rows: 3 },
            ],
          },
        });
        assert.deepEqual(b.trilha, [], 'o estado é só número e não grava trilha');
      } finally {
        await app.close();
      }
    }
  });
});
