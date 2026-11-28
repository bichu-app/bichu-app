import type { FastifyRequest } from 'fastify';

import { problemas } from './errors.js';
import type { ResolvedorDeDimensao } from './aplicacao-de-teto.js';

/**
 * `Authorization: Bearer`, que é o que o esquema `interestToken` (`http`,
 * `bearer`) declara.
 *
 * Gêmeo de `token-do-achador.ts`, e arquivo PRÓPRIO e não um parâmetro daquele:
 * os dois tokens resolvem para registros diferentes, e um não resolve para o do
 * outro. Uma função só, com a família vindo por argumento, deixaria a credencial
 * de um formulário de profissional valer numa conversa de pet achado no dia em
 * que alguém passasse o argumento errado, e esse dia não dá sinal nenhum.
 */
export function tokenDoPedidoDeInteresse(request: FastifyRequest): string {
  const cabecalho = request.headers.authorization;
  if (typeof cabecalho !== 'string' || !cabecalho.startsWith('Bearer ')) {
    throw problemas.credencialDoPedidoInvalida();
  }
  const token = cabecalho.slice('Bearer '.length).trim();
  if (token === '') throw problemas.credencialDoPedidoInvalida();
  return token;
}

/**
 * A dimensão `interest_token` do teto: o HMAC do token, com a chave de
 * pseudonimização da borda, e **nunca o token**.
 *
 * Mesma forma de `resolvedorDoTokenDoAchador`, inclusive o `catch` que devolve
 * `undefined`: requisição sem credencial não tem balde, e o `401` que ela vai
 * levar é decidido pelo handler, não pelo limitador.
 */
export const resolvedorDoTokenDoPedido: ResolvedorDeDimensao = (request, sigilo) => {
  try {
    return sigilo.hmac(tokenDoPedidoDeInteresse(request));
  } catch {
    return undefined;
  }
};
