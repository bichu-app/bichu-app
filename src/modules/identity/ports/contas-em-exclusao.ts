import type { AuditEvent } from '../../audit/ports/audit-log.js';
import type { AdminAccountId, Instant } from '../../../shared/types/brands.js';
import type { ExecucaoDoExpurgo } from './expurgo-de-conta.js';

/**
 * Uma conta em exclusão, como o painel a vê (decisão do cliente de 19/12/2026).
 *
 * A projeção é mínima e FECHADA (D53, o desenho da fila de pedidos de encontro):
 * o apelido e as datas. Nada de id, e-mail, nome, telefone nem cidade, nem
 * aqui, nem na consulta que monta isto.
 */
export interface ContaEmExclusao {
  /** Nulo quando a conta nunca escolheu apelido, ou já foi expurgada. */
  readonly apelido: string | null;
  readonly pedidaEm: Instant;
  readonly expurgadaEm: Instant | null;
}

export type EstadoDaExclusao = 'pending' | 'purged';

/** A ação da trilha de cada leitura da lista (D55), e a chave do teto por linhas (D56). */
export const ACAO_DA_LEITURA = 'admin.account_deletion.listed' as const;

export interface ContagemDaExclusao {
  /** Pediram há menos de 30 dias. */
  readonly aguardando: number;
  /** Passaram dos 30 dias e ainda não foram expurgadas. */
  readonly vencidas: number;
  readonly expurgadas: number;
}

/** A transação da leitura auditada (D55/D56). */
export interface TransacaoDasContasEmExclusao {
  /** Serializa as leituras da mesma conta do painel, para o teto não ser furado em paralelo. */
  travarLeitura(conta: AdminAccountId): Promise<void>;
  /** Quantas linhas esta conta do painel já leu desde `desde`, pela trilha. */
  linhasDevolvidasDesde(
    conta: AdminAccountId,
    desde: Instant,
  ): Promise<{ readonly total: number; readonly maisAntiga: Instant | null }>;
  listar(recorte: {
    readonly estado?: EstadoDaExclusao | undefined;
    readonly page: number;
    readonly limit: number;
  }): Promise<{ readonly itens: readonly ContaEmExclusao[]; readonly total: number }>;
  registrarNaTrilha(evento: AuditEvent): Promise<void>;
}

export interface ContasEmExclusaoRepository {
  emTransacao<T>(trabalho: (tx: TransacaoDasContasEmExclusao) => Promise<T>): Promise<T>;
  /** As três contagens, com `corte` = agora menos 30 dias. */
  contar(corte: Instant): Promise<ContagemDaExclusao>;
  ultimaExecucao(): Promise<ExecucaoDoExpurgo | null>;
}
