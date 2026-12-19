import type { FastifyReply, FastifyRequest } from 'fastify';

import { defineRoute, type RateLimitEntry } from '../../../../shared/http/route-definition.js';
import { corpoDe, type Contrato } from '../../../../shared/http/contract.js';
import { registrarRota, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { atorAdministrativoDe } from '../../../../shared/http/superficie-administrativa.js';
import type {
  DecisaoDoPedidoDePlaquinha,
  PaginaDaFilaDePlaquinhas,
  PassoAlcancavelDoPedido,
  PassoDaEntrega,
  PedidoNaFilaDePlaquinhas,
} from '../../ports/pedido-de-plaquinha.js';
import { comoDeliveryAddress } from './endereco-de-entrega-no-contrato.js';
import type { FilaDePlaquinhasAdministrativa } from '../../application/pedido-de-plaquinha-service.js';
import type { EnderecoParaGravarAPlaquinha } from '../../application/endereco-para-gravar-a-plaquinha.js';

const BALDE_DE_ESCRITA = {
  bucket: 'admin_write',
  dimension: ['account'],
  limit: 120,
  window: '10m',
  onExceed: 'deny_429',
} as const satisfies RateLimitEntry;

const ADMIN = ['admin'] as const;

export const rotaDeListarPedidosDePlaquinha = defineRoute({
  operationId: 'listAdminCollarTagRequests',
  method: 'get',
  path: '/admin/tag-requests',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [{ dimension: ['account'], limit: 300, window: '1h', onExceed: 'deny_429' }],
});

export const rotaDeAtenderPedidoDePlaquinha = defineRoute({
  operationId: 'fulfillAdminCollarTagRequest',
  method: 'post',
  path: '/admin/tag-requests/:requestRef/fulfillment',
  effects: [],
  adminRoles: ADMIN,
  audit: { action: 'admin.collar_tag_request.fulfilled', resourceKind: 'collar_tag_request' },
  rateLimit: [BALDE_DE_ESCRITA],
});

export const rotaDeRecusarPedidoDePlaquinha = defineRoute({
  operationId: 'declineAdminCollarTagRequest',
  method: 'post',
  path: '/admin/tag-requests/:requestRef/decline',
  effects: [],
  adminRoles: ADMIN,
  audit: { action: 'admin.collar_tag_request.declined', resourceKind: 'collar_tag_request' },
  rateLimit: [BALDE_DE_ESCRITA],
});

/** A leitura de UM pedido, para a tela de entrega. */
export const rotaDeLerPedidoDePlaquinha = defineRoute({
  operationId: 'getAdminCollarTagRequest',
  method: 'get',
  path: '/admin/tag-requests/:requestRef',
  effects: [],
  adminRoles: ADMIN,
  rateLimit: [{ dimension: ['account'], limit: 300, window: '1h', onExceed: 'deny_429' }],
});

/** A ATUALIZACAO DA ENTREGA: passo e codigo de rastreio numa escrita so. */
export const rotaDeAtualizarEntregaDaPlaquinha = defineRoute({
  operationId: 'updateAdminCollarTagRequestDelivery',
  method: 'post',
  path: '/admin/tag-requests/:requestRef/delivery',
  effects: [],
  adminRoles: ADMIN,
  audit: {
    action: 'admin.collar_tag_request.delivery_updated',
    resourceKind: 'collar_tag_request',
  },
  rateLimit: [BALDE_DE_ESCRITA],
});

/**
 * **O ENDERECO PARA GRAVAR O CHIP DA PLAQUINHA** (decisao do cliente, 19/12/2026).
 *
 * `reveals_credential`: a resposta traz o codigo, credencial ao portador
 * (ADR-0004). Por isso `POST` com `adminCsrf` e trilha, e um teto PROPRIO de 30 por
 * hora por conta, fora do balde `admin_write`: dividir o balde com as escritas
 * comuns deixaria uma sessao roubada revelar 120 codigos em dez minutos.
 */
export const rotaDeRevelarEnderecoParaGravar = defineRoute({
  operationId: 'discloseAdminCollarTagUrl',
  method: 'post',
  path: '/admin/tag-requests/:requestRef/tag-url-disclosure',
  effects: ['reveals_credential'],
  adminRoles: ADMIN,
  audit: {
    action: 'admin.collar_tag_request.tag_url_disclosed',
    resourceKind: 'collar_tag_request',
  },
  rateLimit: [{ dimension: ['account'], limit: 30, window: '1h', onExceed: 'deny_429' }],
});

export interface DependenciasDaFilaDePlaquinhas {
  readonly fila: FilaDePlaquinhasAdministrativa;
  /** A revelacao do endereco para gravar, pedido a pedido. */
  readonly gravacao: EnderecoParaGravarAPlaquinha;
  /** De onde sai o schema do corpo da atualizacao de entrega. */
  readonly contrato: Contrato;
}

const PAGINA_INICIAL = 1;
const TAMANHO_PADRAO = 50;

const contaDoTeto = (request: FastifyRequest): string | undefined => {
  const conta = request.sessaoAdministrativa?.adminAccountId;
  return conta === undefined ? undefined : `admin:${conta}`;
};

function parametro(request: FastifyRequest, nome: string): string {
  return (request.params as Record<string, string>)[nome] ?? '';
}

interface QueryDaFila {
  readonly status?: DecisaoDoPedidoDePlaquinha;
  readonly delivery_state?: PassoDaEntrega;
  readonly page?: number;
  readonly limit?: number;
}

interface CorpoDaEntrega {
  readonly delivery_state: PassoAlcancavelDoPedido;
  readonly tracking_code?: string | null;
}

function comoAdminCollarTagRequest(pedido: PedidoNaFilaDePlaquinhas): Record<string, unknown> {
  return {
    ref: pedido.ref,
    pet: { display_name: pedido.petNome, species: pedido.petEspecie },
    delivery_address: comoDeliveryAddress(pedido.endereco),
    notes: pedido.observacao,
    status: pedido.status,
    requested_at: pedido.solicitadoEm.toISOString(),
    decided_at: pedido.decididoEm === null ? null : pedido.decididoEm.toISOString(),
    delivery_state: pedido.passoDaEntrega,
    tracking_code: pedido.codigoDeRastreio,
    shipped_at: pedido.despachadoEm === null ? null : pedido.despachadoEm.toISOString(),
    delivered_at: pedido.entregueEm === null ? null : pedido.entregueEm.toISOString(),
  };
}

function comoPagina(
  pagina: PaginaDaFilaDePlaquinhas,
  page: number,
  limit: number,
): Record<string, unknown> {
  return {
    items: pagina.itens.map(comoAdminCollarTagRequest),
    page,
    limit,
    total: pagina.total,
  };
}

export function registrarRotasDaFilaDePlaquinhas(
  app: RegistradorDeRotas,
  deps: DependenciasDaFilaDePlaquinhas,
): void {
  const { fila, contrato, gravacao } = deps;
  const resolvedores = { account: contaDoTeto };

  registrarRota(
    app,
    rotaDeListarPedidosDePlaquinha,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const query = (request.query ?? {}) as QueryDaFila;
      const page = query.page ?? PAGINA_INICIAL;
      const limit = query.limit ?? TAMANHO_PADRAO;
      const pagina = await fila.listar({
        status: query.status,
        passoDaEntrega: query.delivery_state,
        page,
        limit,
      });
      return reply.send(comoPagina(pagina, page, limit));
    },
  );

  registrarRota(
    app,
    rotaDeLerPedidoDePlaquinha,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const pedido = await fila.ler(parametro(request, 'requestRef'));
      return reply.send(comoAdminCollarTagRequest(pedido));
    },
  );

  registrarRota(
    app,
    rotaDeAtualizarEntregaDaPlaquinha,
    {
      schema: { body: corpoDe(contrato, rotaDeAtualizarEntregaDaPlaquinha.operationId) },
      resolvedores,
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const corpo = request.body as CorpoDaEntrega;
      const atualizado = await fila.atualizarEntrega(
        rotaDeAtualizarEntregaDaPlaquinha.audit,
        atorAdministrativoDe(request),
        parametro(request, 'requestRef'),
        corpo.delivery_state,
        corpo.tracking_code,
      );
      return reply.send(comoAdminCollarTagRequest(atualizado));
    },
  );

  registrarRota(
    app,
    rotaDeRevelarEnderecoParaGravar,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const endereco = await gravacao.revelar(
        rotaDeRevelarEnderecoParaGravar.audit,
        atorAdministrativoDe(request),
        parametro(request, 'requestRef'),
      );
      // A superficie inteira ja responde `no-store`; aqui ele e dito de novo porque a
      // resposta e uma credencial, e o teste desta rota o cobra pela propria rota.
      void reply.header('Cache-Control', 'no-store');
      return reply.send({ url: endereco.url, code_suffix: endereco.sufixo });
    },
  );

  registrarRota(
    app,
    rotaDeAtenderPedidoDePlaquinha,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const atendido = await fila.atender(
        rotaDeAtenderPedidoDePlaquinha.audit,
        atorAdministrativoDe(request),
        parametro(request, 'requestRef'),
      );
      return reply.send(comoAdminCollarTagRequest(atendido));
    },
  );

  registrarRota(
    app,
    rotaDeRecusarPedidoDePlaquinha,
    { resolvedores },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const recusado = await fila.recusar(
        rotaDeRecusarPedidoDePlaquinha.audit,
        atorAdministrativoDe(request),
        parametro(request, 'requestRef'),
      );
      return reply.send(comoAdminCollarTagRequest(recusado));
    },
  );
}
