/**
 * A DRENAGEM DA FILA: uma passada toma UM trabalho, trata, e toma o seguinte,
 * até a fila voltar vazia.
 *
 * ## O que ela troca
 *
 * Até 12/12/2026 a passada do worker tomava um trabalho e terminava, e a
 * seguinte só vinha no próximo tique do temporizador (2 s). O teto era um
 * trabalho a cada 2 s **com a fila cheia**: quem enviasse a décima foto de uma
 * série esperava 18 s parado atrás de um worker ocioso.
 *
 * ## O que ela NÃO troca: UM trabalho por vez
 *
 * A guarda de memória do worker é não decodificar duas imagens ao mesmo tempo
 * (`compose.yaml`, serviço `worker`: três decodificações simultâneas matam o
 * processo nos 448m). A drenagem é um laço SEQUENCIAL: o trabalho seguinte só é
 * tomado depois que o anterior terminou. Ela aumenta a vazão tirando a espera
 * entre trabalhos, e não pondo dois lado a lado. Quem chama continua embrulhando
 * a passada em `criarPassadaSemReentrada`, que é o que impede DUAS drenagens.
 *
 * ## Por que o laço TERMINA
 *
 * Quatro saídas, e nenhuma depende de sorte:
 *
 *  1. **fila vazia**: `tomar` devolveu zero.
 *  2. **parada**: `deveParar()` é lido ANTES de cada tomada. O sinal de
 *     encerramento interrompe a drenagem ENTRE trabalhos, e nunca depois de
 *     reservar um: reservar e sair deixaria a linha em `running` até a varredura
 *     de órfãos.
 *  3. **teto de tempo**: ver [LimitesDaDrenagem].
 *  4. **erro que `tratar` deixa escapar**: propaga, a passada falha e quem
 *     chama registra. O trabalho já reservado fica `running` e é a varredura de
 *     órfãos que o devolve; ele NÃO volta para esta drenagem.
 *
 * Um trabalho que FALHA não vira laço quente porque a fila o devolve com
 * `run_after` no futuro (`kysely-job-queue.ts`, `proximaTentativaEmMs`: no
 * mínimo 60 s) e `claim` só reserva `run_after <= now()`. O teto de tempo de
 * quem chama fica abaixo desses 60 s: a passada para de tomar antes de o
 * trabalho que falhou ficar pronto de novo.
 *
 * ## Por que os outros temporizadores do processo não passam fome
 *
 * Um laço de `await` sobre promessas já resolvidas roda inteiro em microtarefas,
 * e microtarefa não cede a vez a `setInterval`. Em produção cada volta faz E/S
 * de verdade (a tomada é um `UPDATE` no banco), mas a propriedade não pode
 * depender de quem implementa `tomar`: entre um trabalho e o seguinte a
 * drenagem CEDE O LAÇO DE EVENTOS de forma explícita ([cederOLacoDeEventos]).
 * Os temporizadores vencidos (expurgos, varreduras, órfãos, o próprio sinal de
 * parada) rodam nesse intervalo.
 */

/** Por que a drenagem terminou. */
export type MotivoDoFimDaDrenagem = 'fila_vazia' | 'parada' | 'teto_de_tempo';

export interface DesfechoDaDrenagem {
  /** Quantos trabalhos esta passada tomou e tratou. */
  readonly tratados: number;
  readonly motivo: MotivoDoFimDaDrenagem;
}

export interface LimitesDaDrenagem {
  /**
   * Quanto tempo uma passada pode ficar tomando trabalho NOVO. Lido entre
   * trabalhos: o que está em curso termina, então a passada passa do teto por,
   * no máximo, a duração de um trabalho.
   */
  readonly tetoDeTempoEmMs: number;
}

export interface DependenciasDaDrenagem<T> {
  /** Reserva o próximo trabalho pronto. Lista vazia é "a fila esvaziou". */
  readonly tomar: () => Promise<readonly T[]>;
  /**
   * Trata UM trabalho, do começo ao fim, incluindo o registro de sucesso ou de
   * falha na fila. Erro que escapar daqui encerra a drenagem.
   */
  readonly tratar: (trabalho: T) => Promise<void>;
  /** `true` depois do sinal de encerramento. */
  readonly deveParar: () => boolean;
  /** O relógio, em milissegundos. Parâmetro para o teste não depender de espera. */
  readonly agora: () => number;
  readonly limites: LimitesDaDrenagem;
  /** Como ceder o laço de eventos. Padrão: `setImmediate`. */
  readonly ceder?: () => Promise<void>;
}

/** Devolve o controle ao laço de eventos e volta na fase seguinte. */
export function cederOLacoDeEventos(): Promise<void> {
  return new Promise<void>((retomar) => {
    setImmediate(retomar);
  });
}

export async function drenarFila<T>(deps: DependenciasDaDrenagem<T>): Promise<DesfechoDaDrenagem> {
  const ceder = deps.ceder ?? cederOLacoDeEventos;
  const inicio = deps.agora();
  let tratados = 0;

  for (;;) {
    if (deps.deveParar()) return { tratados, motivo: 'parada' };
    if (deps.agora() - inicio >= deps.limites.tetoDeTempoEmMs) {
      return { tratados, motivo: 'teto_de_tempo' };
    }

    const tomados = await deps.tomar();
    if (tomados.length === 0) return { tratados, motivo: 'fila_vazia' };

    // O que foi reservado É tratado, mesmo que o sinal de parada chegue no meio:
    // a alternativa é largar a linha em `running`.
    for (const trabalho of tomados) {
      await deps.tratar(trabalho);
      tratados += 1;
    }

    await ceder();
  }
}
