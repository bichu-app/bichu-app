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

/**
 * Uma rodada do expurgo, como fica registrada para o painel (decisão do cliente
 * de 19/12/2026). Só números: nenhuma conta é identificada aqui.
 */
export interface ExecucaoDoExpurgo {
  readonly modo: 'simulacao' | 'ligado';
  readonly inicio: Instant;
  readonly fim: Instant;
  readonly examinadas: number;
  /** Na simulação, quantas SERIAM expurgadas. */
  readonly expurgadas: number;
  readonly falhas: number;
  /** Arquivos apagados (ou que seriam, na simulação). */
  readonly objetos: number;
  /** Linhas por passo, na ordem do plano, somadas entre as contas. */
  readonly passos: readonly PassoDoExpurgo[];
}

/**
 * Onde a rodada fica registrada. Até 19/12/2026 o resultado só existia na linha
 * `privacy.account_purge` do log do worker, que ninguém do cliente lê.
 */
export interface RegistroDeExecucoesDoExpurgo {
  /** Grava a rodada, inclusive a que não achou conta nenhuma. */
  registrar(execucao: ExecucaoDoExpurgo): Promise<void>;
  /** A rodada mais recente, ou `null` antes da primeira. */
  ultima(): Promise<ExecucaoDoExpurgo | null>;
}
