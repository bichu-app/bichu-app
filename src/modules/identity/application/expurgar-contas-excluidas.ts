import type { Clock } from '../../../shared/time/clock.js';
import type { Instant, UserId } from '../../../shared/types/brands.js';
import type { AuditLog } from '../../audit/ports/audit-log.js';
import type {
  ExpurgoDeContaRepository,
  ObjetoDoExpurgo,
  RegistroDeExecucoesDoExpurgo,
} from '../ports/expurgo-de-conta.js';
import { PRAZO_DE_EXPURGO_EM_MS } from './auth-service.js';

/**
 * `simulacao`: só conta o que faria e devolve os números. Não apaga nada, nem no
 * banco, nem no balde, e não grava na trilha; a única escrita é a linha da
 * rodada em `account_purge_runs`, que é só números (decisão do cliente de
 * 19/12/2026: ele lê a simulação no painel antes de decidir ligar). É o modo de
 * quando `ACCOUNT_PURGE_ENABLED` não é `true`, e é o padrão.
 *
 * `ligado`: apaga de verdade. Ligar é decisão do cliente, depois de ler a
 * simulação em produção.
 */
export type ModoDoExpurgo = 'simulacao' | 'ligado';

/** Quantas contas por rodada. O resto fica para a próxima, 15 minutos depois. */
export const CONTAS_POR_RODADA = 50;

export interface DependenciasDoExpurgo {
  readonly modo: ModoDoExpurgo;
  readonly expurgo: ExpurgoDeContaRepository;
  /** Apaga um arquivo do armazenamento. Apagar o que não existe não é erro. */
  readonly apagarObjeto: (objeto: ObjetoDoExpurgo) => Promise<void>;
  readonly trilha: AuditLog;
  readonly clock: Clock;
  /** Uma linha por conta que falhou, sem dado pessoal: só o identificador interno. */
  readonly registrarFalha: (conta: UserId, erro: unknown) => void;
  /** Onde a rodada fica registrada para o painel (19/12/2026). */
  readonly execucoes: RegistroDeExecucoesDoExpurgo;
  /**
   * A rodada aconteceu e o REGISTRO dela falhou. Não desfaz nada: no modo
   * ligado as contas já foram expurgadas, e a próxima rodada grava de novo.
   */
  readonly registrarFalhaDoRegistro: (erro: unknown) => void;
}

export interface ResultadoDoExpurgo {
  readonly modo: ModoDoExpurgo;
  readonly examinadas: number;
  /** Na simulação, quantas SERIAM expurgadas. */
  readonly expurgadas: number;
  readonly falhas: number;
  /** Arquivos apagados do armazenamento (ou que seriam, na simulação). */
  readonly objetos: number;
  /** Linhas por passo do plano, somadas entre as contas. */
  readonly linhas: Readonly<Record<string, number>>;
}

/**
 * O expurgo de conta em 30 dias (decisão do cliente de 28/11/2026). O worker
 * chama a cada 15 minutos.
 *
 * Para cada conta desabilitada há mais de 30 dias e ainda não expurgada: lista
 * os arquivos dela, apaga os arquivos, e só então roda o plano do banco numa
 * transação. Os arquivos vão PRIMEIRO porque é o banco que sabe quais são: se a
 * transação falhar, a próxima rodada relê as mesmas chaves e apaga de novo (o
 * apagamento é idempotente); na ordem inversa, uma falha no balde deixaria
 * arquivos que ninguém mais saberia achar.
 *
 * Idempotente: a conta expurgada ganha `purged_at` e sai das candidatas.
 */
export async function expurgarContasExcluidas(
  deps: DependenciasDoExpurgo,
): Promise<ResultadoDoExpurgo> {
  const agora = deps.clock.now();
  const corte = (agora - PRAZO_DE_EXPURGO_EM_MS) as Instant;
  // `agora` e o relogio de toda a rodada (corte, lapide, trilha); o fim e lido
  // de novo no final, so para o registro.
  const candidatas = await deps.expurgo.candidatas(corte, CONTAS_POR_RODADA);

  const linhas: Record<string, number> = {};
  let expurgadas = 0;
  let falhas = 0;
  let objetos = 0;

  const somar = (passos: readonly { readonly passo: string; readonly linhas: number }[]): void => {
    for (const p of passos) linhas[p.passo] = (linhas[p.passo] ?? 0) + p.linhas;
  };

  for (const conta of candidatas) {
    try {
      const arquivos = await deps.expurgo.objetos(conta);

      if (deps.modo === 'simulacao') {
        somar(await deps.expurgo.simular(conta));
        objetos += arquivos.length;
        expurgadas += 1;
        continue;
      }

      for (const arquivo of arquivos) await deps.apagarObjeto(arquivo);

      const passos = await deps.expurgo.executar(conta, corte, agora);
      if (passos === undefined) continue;

      somar(passos);
      objetos += arquivos.length;
      expurgadas += 1;

      await deps.trilha.record({
        actorKind: 'system',
        action: 'privacy.account_purged',
        resourceKind: 'user',
        resourceId: conta,
        metadata: {
          objects_deleted: arquivos.length,
          rows: Object.fromEntries(passos.filter((p) => p.linhas > 0).map((p) => [p.passo, p.linhas])),
        },
      });
    } catch (erro: unknown) {
      falhas += 1;
      deps.registrarFalha(conta, erro);
    }
  }

  const resultado: ResultadoDoExpurgo = {
    modo: deps.modo,
    examinadas: candidatas.length,
    expurgadas,
    falhas,
    objetos,
    linhas,
  };

  // TODA rodada grava, inclusive a que nao achou conta: "rodou e nao havia o que
  // fazer" e o que distingue, no painel, um expurgo parado de um expurgo sem
  // trabalho. A ordem de `linhas` e a da primeira conta, que e a do plano.
  try {
    await deps.execucoes.registrar({
      modo: deps.modo,
      inicio: agora,
      fim: deps.clock.now(),
      examinadas: resultado.examinadas,
      expurgadas,
      falhas,
      objetos,
      passos: Object.entries(linhas).map(([passo, n]) => ({ passo, linhas: n })),
    });
  } catch (erro: unknown) {
    deps.registrarFalhaDoRegistro(erro);
  }

  return resultado;
}
