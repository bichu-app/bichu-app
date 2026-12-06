import type { FastifyReply, FastifyRequest } from 'fastify';

import { registrarRota, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { defineRoute, type RateLimitEntry } from '../../../../shared/http/route-definition.js';
import { problemas } from '../../../../shared/http/errors.js';
import { atorAdministrativoDe } from '../../../../shared/http/superficie-administrativa.js';
import type {
  ContatoNaFila,
  InteresseNaFila,
  MotivoDoContato,
  PaginaDeContatos,
  PaginaDeInteresses,
  SituacaoDoRecado,
} from '../../ports/recados-do-site.js';
import type { FilaDeRecadosAdministrativa } from '../../application/fila-de-recados-service.js';

const ADMIN = ['admin'] as const;
const PAGINA_INICIAL = 1;
const TAMANHO_PADRAO = 50;
const SITUACAO_PADRAO: SituacaoDoRecado = 'open';

const BALDE_DE_ESCRITA = {
  bucket: 'admin_write',
  dimension: ['account'],
  limit: 120,
  window: '10m',
  onExceed: 'deny_429',
} as const satisfies RateLimitEntry;

const TETO_DE_LEITURA = { dimension: ['account'], limit: 300, window: '1h', onExceed: 'deny_429' } as const;

export const rotaDeListarInteresses = defineRoute({
  operationId: 'listAdminEstablishmentInterest',
  method: 'get',
  path: '/admin/site-establishment-interest',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [TETO_DE_LEITURA],
});

export const rotaDeAtenderInteresse = defineRoute({
  operationId: 'attendAdminEstablishmentInterest',
  method: 'post',
  path: '/admin/site-establishment-interest/:requestRef/attendance',
  effects: [],
  adminRoles: ADMIN,
  audit: { action: 'admin.site_establishment_interest.attended', resourceKind: 'site_establishment_interest' },
  rateLimit: [BALDE_DE_ESCRITA],
});

export const rotaDeListarContatos = defineRoute({
  operationId: 'listAdminSiteContactMessages',
  method: 'get',
  path: '/admin/site-contact-messages',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [TETO_DE_LEITURA],
});

export const rotaDeAtenderContato = defineRoute({
  operationId: 'attendAdminSiteContactMessage',
  method: 'post',
  path: '/admin/site-contact-messages/:messageRef/attendance',
  effects: [],
  adminRoles: ADMIN,
  audit: { action: 'admin.site_contact_message.attended', resourceKind: 'site_contact_message' },
  rateLimit: [BALDE_DE_ESCRITA],
});

export interface DependenciasDasRotasDaFilaDoSite {
  readonly fila: FilaDeRecadosAdministrativa;
}

interface QueryDaFila {
  status?: SituacaoDoRecado;
  reason?: MotivoDoContato;
  page?: number | string;
  limit?: number | string;
}

function parametro(request: FastifyRequest, nome: string): string {
  return (request.params as Record<string, string>)[nome] ?? '';
}

function inteiro(valor: number | string | undefined, padrao: number): number {
  if (valor === undefined) return padrao;
  const numero = typeof valor === 'number' ? valor : Number.parseInt(valor, 10);
  return Number.isFinite(numero) ? numero : padrao;
}

function estado(atendidoEm: number | undefined): 'open' | 'attended' {
  return atendidoEm === undefined ? 'open' : 'attended';
}

function comoContato(recado: ContatoNaFila): Record<string, unknown> {
  return {
    ref: recado.ref,
    reason: recado.motivo,
    name: recado.nome,
    email: recado.email,
    message: recado.mensagem,
    created_at: new Date(recado.criadoEm).toISOString(),
    status: estado(recado.atendidoEm),
    attended_at: recado.atendidoEm === undefined ? null : new Date(recado.atendidoEm).toISOString(),
    attended_by: recado.atendidoPor ?? null,
  };
}

function comoInteresse(pedido: InteresseNaFila): Record<string, unknown> {
  return {
    ref: pedido.ref,
    display_name: pedido.nome,
    kind: pedido.atividade,
    entity_kind: pedido.tipoDeEntidade,
    city: pedido.cidade,
    state: pedido.uf,
    neighborhood: pedido.bairro ?? null,
    postal_code: pedido.cep ?? null,
    public_contact: { kind: pedido.contatoTipo, value: pedido.contatoValor },
    contact_email: pedido.contatoEmail,
    note: pedido.recado ?? null,
    created_at: new Date(pedido.criadoEm).toISOString(),
    status: estado(pedido.atendidoEm),
    attended_at: pedido.atendidoEm === undefined ? null : new Date(pedido.atendidoEm).toISOString(),
    attended_by: pedido.atendidoPor ?? null,
  };
}

function paginaDeContatos(pagina: PaginaDeContatos, page: number, limit: number): Record<string, unknown> {
  return {
    items: pagina.itens.map(comoContato),
    page,
    limit,
    total: pagina.total,
    pending_total: pagina.abertas,
  };
}

function paginaDeInteresses(
  pagina: PaginaDeInteresses,
  page: number,
  limit: number,
): Record<string, unknown> {
  return {
    items: pagina.itens.map(comoInteresse),
    page,
    limit,
    total: pagina.total,
    pending_total: pagina.abertas,
  };
}

const contaDoTeto = (request: FastifyRequest): string | undefined => {
  const conta = request.sessaoAdministrativa?.adminAccountId;
  return conta === undefined ? undefined : `admin:${conta}`;
};

export function registrarRotasDaFilaDoSite(
  app: RegistradorDeRotas,
  deps: DependenciasDasRotasDaFilaDoSite,
): void {
  registrarRota(
    app,
    rotaDeListarInteresses,
    { resolvedores: { account: contaDoTeto } },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const query = (request.query ?? {}) as QueryDaFila;
      const page = inteiro(query.page, PAGINA_INICIAL);
      const limit = inteiro(query.limit, TAMANHO_PADRAO);
      const pagina = await deps.fila.listarInteresses(query.status ?? SITUACAO_PADRAO, page, limit);
      return reply.send(paginaDeInteresses(pagina, page, limit));
    },
  );

  registrarRota(
    app,
    rotaDeAtenderInteresse,
    { resolvedores: { account: contaDoTeto } },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const ator = atorAdministrativoDe(request);
      const pedido = await deps.fila.atenderInteresse(ator, parametro(request, 'requestRef'));
      if (pedido === undefined) throw problemas.naoEncontrado();
      return reply.send(comoInteresse(pedido));
    },
  );

  registrarRota(
    app,
    rotaDeListarContatos,
    { resolvedores: { account: contaDoTeto } },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const query = (request.query ?? {}) as QueryDaFila;
      const page = inteiro(query.page, PAGINA_INICIAL);
      const limit = inteiro(query.limit, TAMANHO_PADRAO);
      const pagina = await deps.fila.listarContatos(
        query.status ?? SITUACAO_PADRAO,
        query.reason,
        page,
        limit,
      );
      return reply.send(paginaDeContatos(pagina, page, limit));
    },
  );

  registrarRota(
    app,
    rotaDeAtenderContato,
    { resolvedores: { account: contaDoTeto } },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const ator = atorAdministrativoDe(request);
      const recado = await deps.fila.atenderContato(ator, parametro(request, 'messageRef'));
      if (recado === undefined) throw problemas.naoEncontrado();
      return reply.send(comoContato(recado));
    },
  );
}
