import type { FastifyReply, FastifyRequest } from 'fastify';

import { corpoDe, type Contrato } from '../../../../shared/http/contract.js';
import { registrarRota, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { defineRoute } from '../../../../shared/http/route-definition.js';
import {
  resolvedorDoTokenDoPedido,
  tokenDoPedidoDeInteresse,
} from '../../../../shared/http/token-do-interesse.js';
import {
  TETO_DE_BYTES_DO_CATALOGO,
  type AutorizacaoDeCapa,
} from '../../../media/ports/imagem-de-catalogo.js';
import type {
  CorpoDaIntencaoDoPedido,
  CorpoDasImagensDoPedido,
  PedidoDeInteresse,
} from '../../application/pedido-de-interesse.js';
import type { CorpoDoPedidoDeInteresse } from '../../domain/pedido-de-interesse.js';

/**
 * O PEDIDO DE INTERESSE, sem conta nenhuma (cliente, 28/11/2026).
 *
 * **Os tetos sao os do contrato, COPIADOS dele**, entrada por entrada e na mesma
 * ordem: `rotas-registradas-contra-o-contrato.test.ts` compara os dois sentidos.
 */
export const rotaDoPedidoDeInteresse = defineRoute({
  operationId: 'submitDirectoryInterestRequest',
  method: 'post',
  path: '/directory/interest-requests',
  effects: ['human_work'],
  rateLimit: [
    { dimension: ['ip'], limit: 5, window: '1h', onExceed: 'deny_429' },
    { dimension: ['ip'], limit: 20, window: '24h', onExceed: 'deny_429' },
  ],
});

/** Teto VITALICIO de um logotipo por pedido, e o indice unico o impoe junto. */
export const rotaDoLogotipoDoPedido = defineRoute({
  operationId: 'createDirectoryInterestLogoUploadIntent',
  method: 'post',
  path: '/media/directory-interest-logo-intents',
  effects: ['irreversible_write'],
  rateLimit: [
    { dimension: ['interest_token'], limit: 1, window: 'lifetime', onExceed: 'deny_429' },
  ],
});

/** Teto VITALICIO de uma capa por pedido. */
export const rotaDaCapaDoPedido = defineRoute({
  operationId: 'createDirectoryInterestPhotoUploadIntent',
  method: 'post',
  path: '/media/directory-interest-photo-intents',
  effects: ['irreversible_write'],
  rateLimit: [
    { dimension: ['interest_token'], limit: 1, window: 'lifetime', onExceed: 'deny_429' },
  ],
});

export const rotaDasImagensDoPedido = defineRoute({
  operationId: 'attachDirectoryInterestRequestImages',
  method: 'patch',
  path: '/directory/interest-request/images',
  effects: ['irreversible_write'],
  rateLimit: [
    { dimension: ['interest_token'], limit: 10, window: '1h', onExceed: 'deny_429' },
  ],
});

const SEM_CACHE = 'private, no-store';

/**
 * `DirectoryInterestUploadIntent`, campo a campo.
 *
 * **Sem `upload_id` e sem `upload_ref`**, e a ausencia e o desenho: `upload_id` e
 * `catalog_upload_intents.id`, gerado por `uuidv7`, e carrega o instante de
 * criacao dentro; devolve-lo a um chamador anonimo entregaria a taxa de escrita
 * da plataforma (ADR-0010 item 6).
 *
 * E nao precisa de um ref opaco como o do achador, porque o envio ja nasce
 * amarrado ao pedido e o par (pedido, proposito) e unico: a confirmacao acha o
 * envio sem que ninguem lhe diga qual.
 */
export function comoIntencaoDoPedido(autorizada: AutorizacaoDeCapa): Record<string, unknown> {
  const { autorizacao } = autorizada;
  return {
    method: autorizacao.metodo,
    url: autorizacao.url,
    ...(autorizacao.campos === undefined ? {} : { fields: autorizacao.campos }),
    ...(autorizacao.cabecalhos === undefined ? {} : { headers: autorizacao.cabecalhos }),
    expires_at: autorizacao.expiraEm.toISOString(),
    /**
     * `max_bytes` sai do teto UNICO da aplicacao (5 MiB), que e o mesmo valor que
     * a politica assinada carrega. Ele vem de `TETO_DE_BYTES_DO_CATALOGO` e nao
     * de `AutorizacaoDeCapa`, porque aquela estrutura devolve so o `upload_id` e
     * a autorizacao: o teto nao viaja nela.
     */
    max_bytes: TETO_DE_BYTES_DO_CATALOGO,
  };
}

export interface DependenciasDasRotasDoPedidoDeInteresse {
  readonly pedidos: PedidoDeInteresse;
  /** De onde sai o esquema do corpo: a declaracao e a do contrato. */
  readonly contrato: Contrato;
}

export function registrarRotasDoPedidoDeInteresse(
  app: RegistradorDeRotas,
  deps: DependenciasDasRotasDoPedidoDeInteresse,
): void {
  registrarRota(
    app,
    rotaDoPedidoDeInteresse,
    { schema: { body: corpoDe(deps.contrato, rotaDoPedidoDeInteresse.operationId) } },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const recibo = await deps.pedidos.pedir(request.body as CorpoDoPedidoDeInteresse);
      /**
       * `no-store` e obrigatorio e nao zelo: o corpo carrega a CREDENCIAL do
       * pedido em claro, e e a unica vez que ela existe assim. Cache
       * intermediario guardando isto entregaria a credencial a quem passar
       * depois pelo mesmo caminho.
       */
      return reply.status(201).header('cache-control', SEM_CACHE).send(recibo);
    },
  );

  registrarRota(
    app,
    rotaDoLogotipoDoPedido,
    {
      schema: { body: corpoDe(deps.contrato, rotaDoLogotipoDoPedido.operationId) },
      resolvedores: { interest_token: resolvedorDoTokenDoPedido },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const autorizada = await deps.pedidos.autorizarLogotipo(
        tokenDoPedidoDeInteresse(request),
        request.body as CorpoDaIntencaoDoPedido,
      );
      return reply
        .status(201)
        .header('cache-control', SEM_CACHE)
        .send(comoIntencaoDoPedido(autorizada));
    },
  );

  registrarRota(
    app,
    rotaDaCapaDoPedido,
    {
      schema: { body: corpoDe(deps.contrato, rotaDaCapaDoPedido.operationId) },
      resolvedores: { interest_token: resolvedorDoTokenDoPedido },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const autorizada = await deps.pedidos.autorizarCapa(
        tokenDoPedidoDeInteresse(request),
        request.body as CorpoDaIntencaoDoPedido,
      );
      return reply
        .status(201)
        .header('cache-control', SEM_CACHE)
        .send(comoIntencaoDoPedido(autorizada));
    },
  );

  registrarRota(
    app,
    rotaDasImagensDoPedido,
    {
      schema: { body: corpoDe(deps.contrato, rotaDasImagensDoPedido.operationId) },
      resolvedores: { interest_token: resolvedorDoTokenDoPedido },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const vagas = await deps.pedidos.confirmarImagens(
        tokenDoPedidoDeInteresse(request),
        request.body as CorpoDasImagensDoPedido,
      );
      return reply.status(200).header('cache-control', SEM_CACHE).send(vagas);
    },
  );
}
