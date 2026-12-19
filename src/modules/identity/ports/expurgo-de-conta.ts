import type { Instant, UserId } from '../../../shared/types/brands.js';

/** Um arquivo do armazenamento que o expurgo apaga. */
export interface ObjetoDoExpurgo {
  readonly classe: 'privado' | 'publico';
  readonly chave: string;
}

/** Quantas linhas um passo do plano apagou (ou apagaria, na simulação). */
export interface PassoDoExpurgo {
  /** `tabela.coluna:acao`, estável, para somar entre contas e ler no log. */
  readonly passo: string;
  readonly linhas: number;
}

/**
 * O expurgo de conta em 30 dias (decisão do cliente de 28/11/2026).
 *
 * O plano, passo a passo, e o critério do que fica, moram no adaptador
 * (`kysely-expurgo-de-conta.ts`). A porta só separa as quatro perguntas que o
 * serviço faz, para que a simulação e a execução leiam o MESMO plano.
 */
export interface ExpurgoDeContaRepository {
  /** Desabilitadas até `corte` e ainda não expurgadas, as mais antigas primeiro. */
  candidatas(corte: Instant, limite: number): Promise<readonly UserId[]>;

  /** Os arquivos do armazenamento que são da conta e saem com ela. */
  objetos(conta: UserId): Promise<readonly ObjetoDoExpurgo[]>;

  /** Só conta, passo a passo, o que a execução apagaria. Não escreve nada. */
  simular(conta: UserId): Promise<readonly PassoDoExpurgo[]>;

  /**
   * Executa o plano numa transação só. `undefined` quando a conta deixou de ser
   * candidata entre a busca e a execução (já expurgada, ou fora do prazo).
   */
  executar(conta: UserId, corte: Instant, agora: Instant): Promise<readonly PassoDoExpurgo[] | undefined>;
}
