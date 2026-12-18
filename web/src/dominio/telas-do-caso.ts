import type { components } from '../api/generated/api.ts';
import type { Resultado } from './resultado.ts';

export type CasoPublico = components['schemas']['PublicLostCase'];

/**
 * A PAGINA PUBLICA DO CASO, `/p/{shareToken}`: o `share_url` que o servidor
 * gera para o caso de pet perdido (`PublicLostCase.share_url` e
 * `LostCasePoster.short_url`, o QR do cartaz). Le `getPublicLostCase`
 * (`GET /v1/public/lost-cases/{shareToken}`), a mesma operacao que a tela
 * `TelaDoCasoPublico` do app usa, e SEM conta: o site nao manda
 * `Authorization`, entao a leitura e a anonima e nao ha 401.
 *
 * O 410 tem dois `type` e a tela decide por eles, como o app:
 *
 * - `lost-case-reunited`: o caso terminou porque o animal voltou. A tela
 *   agradece e diz que nao precisa mais se preocupar (cliente, 28/10/2026);
 * - `lost-case-closed`: todos os outros motivos, fundidos de proposito (pet
 *   excluido, falecido ou arquivado, token desconhecido, encerrado sem
 *   reencontro). Qualquer outro 410 cai aqui tambem, como no app.
 *
 * O 400 de `ShareToken` fora da faixa de tamanho cai na MESMA tela do
 * encerrado, com o mesmo 410: o contrato diz que token dentro da faixa e
 * desconhecido ja e 410, e dois status distinguiriam o que a fusao existe para
 * nao distinguir. E a regua de `telas-do-encontro.ts`.
 */
export type TelaDoCaso =
  | { tela: 'caso'; http: 200; caso: CasoPublico }
  | { tela: 'reencontrado'; http: 410 }
  | { tela: 'encerrado'; http: 410 }
  | { tela: 'espere'; http: 429; esperaSegundos: number | null }
  | { tela: 'nao-abriu'; http: 503 }
  | { tela: 'fora-do-ar'; http: 503 }
  | { tela: 'erro'; http: number; correlationId: string | null };

/** GET /v1/public/lost-cases/{shareToken} (getPublicLostCase), chamado sem conta. */
export function telaDoCaso(r: Resultado<CasoPublico>): TelaDoCaso {
  if (r.tipo === 'ok') return { tela: 'caso', http: 200, caso: r.dados };
  if (r.tipo === 'falha') return { tela: 'nao-abriu', http: 503 };
  if (r.slug === null && r.problema === null && r.status >= 500) return { tela: 'nao-abriu', http: 503 };
  switch (r.slug) {
    case 'lost-case-reunited':
      return { tela: 'reencontrado', http: 410 };
    case 'lost-case-closed':
    case 'validation-failed':
      return { tela: 'encerrado', http: 410 };
    case 'rate-limited':
      return { tela: 'espere', http: 429, esperaSegundos: r.esperaSegundos };
    case 'internal':
      return { tela: 'fora-do-ar', http: 503 };
    default:
      if (r.status === 410) return { tela: 'encerrado', http: 410 };
      return { tela: 'erro', http: r.status >= 400 && r.status < 600 ? r.status : 502, correlationId: r.problema?.correlation_id ?? null };
  }
}
