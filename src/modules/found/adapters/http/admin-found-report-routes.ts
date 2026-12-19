import type { FastifyReply, FastifyRequest } from 'fastify';

import { defineRoute, type RateLimitEntry } from '../../../../shared/http/route-definition.js';
import { corpoDe, type Contrato } from '../../../../shared/http/contract.js';
import { registrarRota, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { atorAdministrativoDe } from '../../../../shared/http/superficie-administrativa.js';
import type {
  AchadosNoPainel,
  PedidoDeEncerramentoDoAchado,
} from '../../application/achados-no-painel.js';
import type { AchadoNoPainel, EstadoNoPainel } from '../../ports/achados-no-painel.js';

const BALDE_DE_ESCRITA = {
  bucket: 'admin_write',
  dimension: ['account'],
  limit: 120,
  window: '10m',
  onExceed: 'deny_429',
} as const satisfies RateLimitEntry;

const ADMIN = ['admin'] as const;

export const rotaDeListarAchadosNoPainel = defineRoute({
  operationId: 'listAdminFoundReports',
  method: 'get',
  path: '/admin/found-reports',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [{ dimension: ['account'], limit: 300, window: '1h', onExceed: 'deny_429' }],
});

export const rotaDeLerAchadoNoPainel = defineRoute({
  operationId: 'getAdminFoundReport',
  method: 'get',
  path: '/admin/found-reports/:foundReportId',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [{ dimension: ['account'], limit: 300, window: '1h', onExceed: 'deny_429' }],
});

/** A equipe ENCERRA o aviso: `status = 'closed'`, com motivo na trilha. */
export const rotaDeEncerrarAchadoNoPainel = defineRoute({
  operationId: 'closeAdminFoundReport',
  method: 'post',
  path: '/admin/found-reports/:foundReportId/closure',
  effects: [],
  adminRoles: ADMIN,
  audit: { action: 'admin.found_report.closed', resourceKind: 'found_report' },
  rateLimit: [BALDE_DE_ESCRITA],
});

export interface DependenciasDasRotasDeAchadosNoPainel {
  readonly achados: AchadosNoPainel;
  /** De onde sai o schema do corpo. */
  readonly contrato: Contrato;
}

const PAGINA_INICIAL = 1;
const TAMANHO_PADRAO = 50;

const contaDoTeto = (request: FastifyRequest): string | undefined => {
  const conta = request.sessaoAdministrativa?.adminAccountId;
  return conta === undefined ? undefined : `admin:${conta}`;
};

function idDoAchado(request: FastifyRequest): string {
  return (request.params as Record<string, string>)['foundReportId'] ?? '';
}

interface QueryDosAchados {
  readonly state?: EstadoNoPainel;
  readonly q?: string;
  readonly page?: number;
  readonly limit?: number;
}

/** `AdminFoundReport` do contrato. */
export function comoAdminFoundReport(achado: AchadoNoPainel): Record<string, unknown> {
  return {
    id: achado.id,
    origin: achado.origem,
    status: achado.status,
    pet: achado.pet === null ? null : { name: achado.pet.nome, species: achado.pet.especie },
    species: achado.especie,
    size: achado.porte,
    area_label: achado.rotuloDaArea,
    has_location: achado.temPonto,
    has_photo: achado.temFoto,
    reporter_handle: achado.apelidoDoRelator,
    owner_handle: achado.apelidoDoTutor,
    found_at: achado.achadoEm.toISOString(),
    created_at: achado.criadoEm.toISOString(),
  };
}

export function registrarRotasDosAchadosNoPainel(
  app: RegistradorDeRotas,
  deps: DependenciasDasRotasDeAchadosNoPainel,
): void {
  const { achados, contrato } = deps;
  const resolvedores = { account: contaDoTeto };

  registrarRota(
    app,
    rotaDeListarAchadosNoPainel,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const query = (request.query ?? {}) as QueryDosAchados;
      const page = query.page ?? PAGINA_INICIAL;
      const limit = query.limit ?? TAMANHO_PADRAO;
      const pagina = await achados.listar({ estado: query.state, busca: query.q, page, limit });
      return reply.send({
        items: pagina.itens.map(comoAdminFoundReport),
        page,
        limit,
        total: pagina.total,
      });
    },
  );

  registrarRota(
    app,
    rotaDeLerAchadoNoPainel,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      return reply.send(comoAdminFoundReport(await achados.ler(idDoAchado(request))));
    },
  );

  registrarRota(
    app,
    rotaDeEncerrarAchadoNoPainel,
    {
      schema: { body: corpoDe(contrato, rotaDeEncerrarAchadoNoPainel.operationId) },
      resolvedores,
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const encerrado = await achados.encerrar(
        rotaDeEncerrarAchadoNoPainel.audit,
        atorAdministrativoDe(request),
        idDoAchado(request),
        request.body as PedidoDeEncerramentoDoAchado,
      );
      return reply.send(comoAdminFoundReport(encerrado));
    },
  );
}
