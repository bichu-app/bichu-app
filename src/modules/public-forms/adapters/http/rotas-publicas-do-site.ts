import type { FastifyReply, FastifyRequest } from 'fastify';

import { corpoDe, type Contrato } from '../../../../shared/http/contract.js';
import { recusarCampoDesconhecido } from '../../../../shared/http/corpo-fechado.js';
import { registrarRota, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { defineRoute } from '../../../../shared/http/route-definition.js';
import type {
  CorpoDoContato,
  CorpoDoInteresse,
  RecadosDoSiteService,
} from '../../application/recados-do-site-service.js';
import type { ReciboDoRecado } from '../../ports/recados-do-site.js';

/**
 * OS DOIS FORMULARIOS PUBLICOS DO SITE (cliente, 28/11/2026).
 *
 * **Sem `autenticador`**, e a ausencia e decisao: quem preenche o formulario
 * do site nao tem conta. O teto e por `ip` -- dimensao generica que a borda
 * resolve sozinha (`aplicacao-de-teto.ts`), sem credencial propria. Os tetos
 * sao os do contrato, COPIADOS dele, entrada por entrada e na mesma ordem:
 * `rotas-registradas-contra-o-contrato.test.ts` compara os dois sentidos.
 */
export const rotaDoInteresseDeEstabelecimento = defineRoute({
  operationId: 'submitEstablishmentInterest',
  method: 'post',
  path: '/public/establishment-interest',
  effects: ['human_work', 'notifies'],
  rateLimit: [
    { dimension: ['ip'], limit: 5, window: '1h', onExceed: 'deny_429' },
    { dimension: ['ip'], limit: 20, window: '24h', onExceed: 'deny_429' },
  ],
});

export const rotaDoContato = defineRoute({
  operationId: 'submitContactMessage',
  method: 'post',
  path: '/public/contact',
  effects: ['human_work', 'notifies'],
  rateLimit: [
    { dimension: ['ip'], limit: 5, window: '1h', onExceed: 'deny_429' },
    { dimension: ['ip'], limit: 20, window: '24h', onExceed: 'deny_429' },
  ],
});

/**
 * O `X-Captcha-Token` como a rota o recebe. Repetido (duas linhas do mesmo
 * cabecalho) vira lista no Node, e lista nao e token: vai como ausente, e o
 * servico recusa.
 */
function tokenDoDesafio(request: FastifyRequest): string | undefined {
  const valor = request.headers['x-captcha-token'];
  return typeof valor === 'string' ? valor : undefined;
}

export interface DependenciasDasRotasPublicasDoSite {
  readonly recados: RecadosDoSiteService;
  /** De onde sai o esquema do corpo: a declaracao e a do contrato. */
  readonly contrato: Contrato;
}

/**
 * O recibo. `reference` e nada mais do conteudo (ADR-0010 item 6) -- devolver o
 * que foi escrito faria a tela parecer que algo foi publicado.
 */
function comoRecibo(recibo: ReciboDoRecado): Record<string, unknown> {
  return {
    reference: recibo.ref,
    created_at: new Date(recibo.criadoEm).toISOString(),
  };
}

export function registrarRotasPublicasDoSite(
  app: RegistradorDeRotas,
  deps: DependenciasDasRotasPublicasDoSite,
): void {
  registrarRota(
    app,
    rotaDoInteresseDeEstabelecimento,
    {
      schema: { body: corpoDe(deps.contrato, rotaDoInteresseDeEstabelecimento.operationId) },
      preValidation: [
        recusarCampoDesconhecido(
          corpoDe(deps.contrato, rotaDoInteresseDeEstabelecimento.operationId),
          rotaDoInteresseDeEstabelecimento.operationId,
        ),
      ],
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const recibo = await deps.recados.registrarInteresse(request.body as CorpoDoInteresse, tokenDoDesafio(request));
      return reply.status(202).send(comoRecibo(recibo));
    },
  );

  registrarRota(
    app,
    rotaDoContato,
    {
      schema: { body: corpoDe(deps.contrato, rotaDoContato.operationId) },
      preValidation: [
        recusarCampoDesconhecido(
          corpoDe(deps.contrato, rotaDoContato.operationId),
          rotaDoContato.operationId,
        ),
      ],
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const recibo = await deps.recados.registrarContato(request.body as CorpoDoContato, tokenDoDesafio(request));
      return reply.status(202).send(comoRecibo(recibo));
    },
  );
}
