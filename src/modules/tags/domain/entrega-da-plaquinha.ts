import type {
  DecisaoDoPedidoDePlaquinha,
  PassoAlcancavelDoPedido,
  PassoDaEntrega,
} from '../ports/pedido-de-plaquinha.js';

/** O teto do codigo de rastreio, e o mesmo numero do `CHECK` do banco. */
export const TAMANHO_MAXIMO_DO_RASTREIO = 64;
/** O piso. Tres simbolos nao e formato de transportadora: e "nao e vazio". */
export const TAMANHO_MINIMO_DO_RASTREIO = 3;

const TRANSICOES: ReadonlyMap<PassoDaEntrega, readonly PassoDaEntrega[]> = new Map([
  ['requested', ['in_transit'] as const],
  ['in_transit', ['in_transit', 'arrived'] as const],
  ['arrived', ['arrived'] as const],
]);

/**
 * Os passos que a rota aceita como ALVO, como VALOR -- o tipo
 * [PassoAlcancavelDoPedido] mora na porta.
 */
export const PASSOS_ALCANCAVEIS = ['in_transit', 'arrived'] as const satisfies readonly PassoAlcancavelDoPedido[];

/** A transicao e permitida? */
export function transicaoDeEntregaPermitida(de: PassoDaEntrega, para: PassoDaEntrega): boolean {
  return TRANSICOES.get(de)?.includes(para) ?? false;
}

/** O pedido pode ter a entrega mexida? */
export function entregaPodeAndar(status: DecisaoDoPedidoDePlaquinha): boolean {
  return status === 'fulfilled';
}

/**
 * O pedido esta no momento de GRAVAR o chip da plaquinha? (decisao do cliente,
 * 19/12/2026). Aceito e ainda nao despachado: antes disso ninguem decidiu enviar,
 * e depois disso o objeto ja saiu. Recusado nunca.
 */
export function plaquinhaPodeSerGravada(
  status: DecisaoDoPedidoDePlaquinha,
  passo: PassoDaEntrega,
): boolean {
  return status === 'fulfilled' && passo === 'requested';
}

/** O codigo de rastreio como ele vai para o banco. */
export type RastreioPedido =
  | { readonly tipo: 'manter' }
  | { readonly tipo: 'apagar' }
  | { readonly tipo: 'definir'; readonly codigo: string };

export type SaneamentoDoRastreio =
  | { readonly ok: true; readonly pedido: RastreioPedido }
  | { readonly ok: false; readonly code: 'blank_tracking_code' | 'tracking_code_too_long' };

/**
 * O rastreio como o banco o aceita: APARADO, e de 3 a 64 CARACTERES.
 *
 * A regua e o caractere, e nao a unidade UTF-16. O contrato conta
 * `minLength`/`maxLength` por caractere (o Ajv do Fastify usa `ucs2length`) e o
 * `CHECK collar_tag_requests_rastreio_tamanho` usa `char_length`; `valor.length`
 * conta unidades, e um caractere fora do plano basico (um emoji) vale DUAS.
 * Medido por HTTP em 13/12/2026: 64 emojis, que o contrato e o banco aceitam,
 * eram recusados com `tracking_code_too_long`. No piso, `" \u{1F600}a"` passa
 * pelo contrato (tres caracteres), sobra com DOIS no aparo e valia 3 aqui.
 *
 * `codigo` e o valor que vai para a coluna. Quem grava usa ELE, e nunca o texto
 * que chegou: ver [rastreioAGravar].
 */
export function sanearRastreio(bruto: string | null | undefined): SaneamentoDoRastreio {
  if (bruto === undefined) return { ok: true, pedido: { tipo: 'manter' } };
  if (bruto === null) return { ok: true, pedido: { tipo: 'apagar' } };

  const limpo = bruto.trim();
  const tamanho = [...limpo].length;
  if (tamanho < TAMANHO_MINIMO_DO_RASTREIO) return { ok: false, code: 'blank_tracking_code' };
  if (tamanho > TAMANHO_MAXIMO_DO_RASTREIO) {
    return { ok: false, code: 'tracking_code_too_long' };
  }
  return { ok: true, pedido: { tipo: 'definir', codigo: limpo } };
}

/**
 * O que a escrita recebe: ausente MANTEM, `null` APAGA, texto DEFINE.
 *
 * O texto e o SANEADO. Medido por HTTP em 13/12/2026: o servico conferia o
 * rastreio aparado e gravava o que tinha chegado, entao `" BR123456789XX "`
 * passava pela conferencia e o banco recusava a linha em
 * `collar_tag_requests_rastreio_sem_borda_em_branco` -- **500** para um codigo
 * colado com um espaco, que o contrato promete aparar ("espaco nas bordas e
 * removido antes de gravar").
 */
export function rastreioAGravar(pedido: RastreioPedido): string | null | undefined {
  if (pedido.tipo === 'manter') return undefined;
  if (pedido.tipo === 'apagar') return null;
  return pedido.codigo;
}
