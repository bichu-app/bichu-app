import type { FastifyReply, FastifyRequest } from 'fastify';

import { defineRoute, type RateLimitEntry } from '../../../../shared/http/route-definition.js';
import { corpoDe, type Contrato } from '../../../../shared/http/contract.js';
import { registrarRota, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { atorAdministrativoDe } from '../../../../shared/http/superficie-administrativa.js';
import type { CasosNoPainel, PedidoDeEncerramento } from '../../application/casos-no-painel.js';
import type { CasoNoPainel, EstadoNoPainel } from '../../ports/casos-no-painel.js';

const BALDE_DE_ESCRITA = {
  bucket: 'admin_write',
  dimension: ['account'],
  limit: 120,
  window: '10m',
  onExceed: 'deny_429',
} as const satisfies RateLimitEntry;

const ADMIN = ['admin'] as const;

export const rotaDeListarCasosNoPainel = defineRoute({
  operationId: 'listAdminLostCases',
  method: 'get',
  path: '/admin/lost-cases',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [{ dimension: ['account'], limit: 300, window: '1h', onExceed: 'deny_429' }],
});

export const rotaDeLerCasoNoPainel = defineRoute({
  operationId: 'getAdminLostCase',
  method: 'get',
  path: '/admin/lost-cases/:caseId',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [{ dimension: ['account'], limit: 300, window: '1h', onExceed: 'deny_429' }],
});

/** A equipe ENCERRA o caso: espelho do encerramento do tutor, com motivo na trilha. */
export const rotaDeEncerrarCasoNoPainel = defineRoute({
  operationId: 'closeAdminLostCase',
  method: 'post',
  path: '/admin/lost-cases/:caseId/closure',
  effects: [],
  adminRoles: ADMIN,
  audit: { action: 'admin.lost_case.closed', resourceKind: 'lost_case' },
  rateLimit: [BALDE_DE_ESCRITA],
});

export interface DependenciasDasRotasDeCasosNoPainel {
  readonly casos: CasosNoPainel;
  /** De onde sai o schema do corpo. */
  readonly contrato: Contrato;
}

const PAGINA_INICIAL = 1;
const TAMANHO_PADRAO = 50;

const contaDoTeto = (request: FastifyRequest): string | undefined => {
  const conta = request.sessaoAdministrativa?.adminAccountId;
  return conta === undefined ? undefined : `admin:${conta}`;
};

function idDoCaso(request: FastifyRequest): string {
  return (request.params as Record<string, string>)['caseId'] ?? '';
}

interface QueryDosCasos {
  readonly state?: EstadoNoPainel;
  readonly q?: string;
  readonly page?: number;
  readonly limit?: number;
}

/** `AdminLostCase` do contrato. */
export function comoAdminLostCase(caso: CasoNoPainel): Record<string, unknown> {
  return {
    id: caso.id,
    status: caso.status,
    pet: { name: caso.petNome, species: caso.petEspecie },
    owner_handle: caso.apelidoDoTutor,
    area_label: caso.rotuloDaArea,
    has_location: caso.temPonto,
    description: caso.descricao,
    share_to_public_list: caso.naListaPublica,
    last_seen_at: caso.vistoEm.toISOString(),
    opened_at: caso.abertoEm.toISOString(),
    closed_at: caso.encerradoEm === null ? null : caso.encerradoEm.toISOString(),
    reopen_deadline:
      caso.prazoDeReabertura === null ? null : caso.prazoDeReabertura.toISOString(),
    resolution:
      caso.desfecho === null
        ? null
        : { outcome: caso.desfecho, reunion_channel: caso.canal, note: caso.nota },
  };
}

export function registrarRotasDosCasosNoPainel(
  app: RegistradorDeRotas,
  deps: DependenciasDasRotasDeCasosNoPainel,
): void {
  const { casos, contrato } = deps;
  const resolvedores = { account: contaDoTeto };

  registrarRota(
    app,
    rotaDeListarCasosNoPainel,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const query = (request.query ?? {}) as QueryDosCasos;
      const page = query.page ?? PAGINA_INICIAL;
      const limit = query.limit ?? TAMANHO_PADRAO;
      const pagina = await casos.listar({ estado: query.state, busca: query.q, page, limit });
      return reply.send({
        items: pagina.itens.map(comoAdminLostCase),
        page,
        limit,
        total: pagina.total,
      });
    },
  );

  registrarRota(
    app,
    rotaDeLerCasoNoPainel,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      return reply.send(comoAdminLostCase(await casos.ler(idDoCaso(request))));
    },
  );

  registrarRota(
    app,
    rotaDeEncerrarCasoNoPainel,
    {
      schema: { body: corpoDe(contrato, rotaDeEncerrarCasoNoPainel.operationId) },
      resolvedores,
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const encerrado = await casos.encerrar(
        rotaDeEncerrarCasoNoPainel.audit,
        atorAdministrativoDe(request),
        idDoCaso(request),
        request.body as PedidoDeEncerramento,
      );
      return reply.send(comoAdminLostCase(encerrado));
    },
  );
}
