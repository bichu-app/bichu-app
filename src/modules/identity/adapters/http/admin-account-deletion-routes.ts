import type { FastifyReply, FastifyRequest } from 'fastify';

import { registrarRota, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { defineRoute } from '../../../../shared/http/route-definition.js';
import { atorAdministrativoDe } from '../../../../shared/http/superficie-administrativa.js';
import type { ContasEmExclusaoAdministrativa } from '../../application/contas-em-exclusao-administrativa.js';
import type { EstadoDaExclusao } from '../../ports/contas-em-exclusao.js';

const ADMIN = ['admin'] as const;

const PAGINA_INICIAL = 1;
const TAMANHO_PADRAO = 50;

/**
 * As contas em exclusão (decisão do cliente de 19/12/2026). É LEITURA DE PESSOA
 * (o apelido), e por isso tem o desenho da fila de pedidos de encontro: trilha
 * em toda chamada (D55) e teto por linhas devolvidas (D56), aplicado no caso de
 * uso. `registrarRota` recusa GET administrativo com `audit` sem
 * `rows_returned`, e o contrário.
 */
export const rotaDeListarContasEmExclusao = defineRoute({
  operationId: 'listAdminAccountDeletions',
  method: 'get',
  path: '/admin/account-deletions',
  effects: [],
  adminRoles: ADMIN,
  audit: { action: 'admin.account_deletion.listed', resourceKind: 'account_deletion' },
  rateLimit: [
    { dimension: ['account'], counts: 'rows_returned', limit: 300, window: '1h', onExceed: 'deny_429' },
  ],
});

/** O estado do expurgo e a última rodada: só números, sem pessoa, sem trilha. */
export const rotaDoEstadoDoExpurgo = defineRoute({
  operationId: 'getAdminAccountPurgeStatus',
  method: 'get',
  path: '/admin/account-purge',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [{ dimension: ['account'], limit: 300, window: '1h', onExceed: 'deny_429' }],
});

export interface DependenciasDasRotasDasContasEmExclusao {
  readonly contas: ContasEmExclusaoAdministrativa;
}

interface QueryDaLista {
  readonly state?: EstadoDaExclusao;
  readonly page?: number | string;
  readonly limit?: number | string;
}

/** A conta do painel, como as outras rotas administrativas a resolvem para o teto. */
const contaDoTeto = (request: FastifyRequest): string | undefined => {
  const conta = request.sessaoAdministrativa?.adminAccountId;
  return conta === undefined ? undefined : `admin:${conta}`;
};

function inteiroDaConsulta(valor: number | string | undefined, padrao: number): number {
  if (valor === undefined) return padrao;
  const numero = typeof valor === 'number' ? valor : Number.parseInt(valor, 10);
  return Number.isFinite(numero) && numero >= 1 ? numero : padrao;
}

export function registrarRotasDasContasEmExclusao(
  app: RegistradorDeRotas,
  deps: DependenciasDasRotasDasContasEmExclusao,
): void {
  const resolvedores = { account: contaDoTeto };

  registrarRota(app, rotaDeListarContasEmExclusao, { resolvedores }, async (request: FastifyRequest, reply: FastifyReply) => {
    const query = (request.query ?? {}) as QueryDaLista;
    const estado = query.state === 'pending' || query.state === 'purged' ? query.state : undefined;
    const pagina = await deps.contas.listar(atorAdministrativoDe(request), {
      estado,
      page: inteiroDaConsulta(query.page, PAGINA_INICIAL),
      limit: inteiroDaConsulta(query.limit, TAMANHO_PADRAO),
    });
    return reply.send(pagina);
  });

  registrarRota(app, rotaDoEstadoDoExpurgo, { resolvedores }, async (_request: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await deps.contas.estado());
  });
}
