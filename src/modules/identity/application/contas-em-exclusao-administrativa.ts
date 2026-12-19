import { problemas } from '../../../shared/http/errors.js';
import { comoIso, type Clock } from '../../../shared/time/clock.js';
import type { AdminAccountId, Instant } from '../../../shared/types/brands.js';
import {
  ACAO_DA_LEITURA,
  type ContasEmExclusaoRepository,
  type ContaEmExclusao,
  type EstadoDaExclusao,
} from '../ports/contas-em-exclusao.js';
import type { ExecucaoDoExpurgo } from '../ports/expurgo-de-conta.js';
import { PRAZO_DE_EXPURGO_EM_MS } from './auth-service.js';

/** D56, o mesmo teto da fila de pedidos de encontro: 300 linhas por hora por conta do painel. */
export const TETO_DE_LINHAS_POR_HORA = 300;
export const JANELA_DO_TETO_EM_MS = 60 * 60 * 1000;
/** D56: páginas de no máximo 50. O contrato já recusa acima disso; isto é a segunda trava. */
export const TAMANHO_MAXIMO_DA_PAGINA = 50;

/** Quem leu, como `atorAdministrativoDe` o entrega. */
export interface LeitorDoPainel {
  readonly adminAccountId: AdminAccountId;
  readonly ip: string | undefined;
  readonly correlationId: string;
  readonly sessao: string;
}

export interface ContaEmExclusaoProjetada {
  readonly handle: string | null;
  readonly requested_at: string;
  readonly purge_due_at: string;
  readonly purged_at: string | null;
}

export interface RodadaProjetada {
  readonly mode: 'dry_run' | 'live';
  readonly started_at: string;
  readonly finished_at: string;
  readonly examined: number;
  readonly purged: number;
  readonly failed: number;
  readonly objects: number;
  readonly steps: readonly { readonly step: string; readonly rows: number }[];
}

export interface EstadoDoExpurgoProjetado {
  readonly enabled: boolean;
  readonly counts: { readonly waiting: number; readonly due: number; readonly purged: number };
  readonly last_run: RodadaProjetada | null;
}

export interface DependenciasDasContasEmExclusao {
  readonly repositorio: ContasEmExclusaoRepository;
  readonly clock: Clock;
  /** `ACCOUNT_PURGE_ENABLED === 'true'`, lido pela subida da API (a MESMA chave do worker). */
  readonly expurgoLigado: boolean;
  readonly registrarOcorrencia: (dados: Record<string, unknown>, mensagem: string) => void;
}

const iso = comoIso;

/**
 * A projeção FECHADA (D53): quatro campos, e o nulo do apelido fica nulo. O
 * rótulo "Conta excluída" é do painel; o servidor nunca preenche o nulo.
 */
export function projetarConta(c: ContaEmExclusao): ContaEmExclusaoProjetada {
  return {
    handle: c.apelido,
    requested_at: iso(c.pedidaEm),
    purge_due_at: iso((c.pedidaEm + PRAZO_DE_EXPURGO_EM_MS) as Instant),
    purged_at: c.expurgadaEm === null ? null : iso(c.expurgadaEm),
  };
}

export function projetarRodada(r: ExecucaoDoExpurgo): RodadaProjetada {
  return {
    mode: r.modo === 'ligado' ? 'live' : 'dry_run',
    started_at: iso(r.inicio),
    finished_at: iso(r.fim),
    examined: r.examinadas,
    purged: r.expurgadas,
    failed: r.falhas,
    objects: r.objetos,
    steps: r.passos.map((p) => ({ step: p.passo, rows: p.linhas })),
  };
}

/**
 * As contas em exclusão e o estado do expurgo, para o painel (decisão do
 * cliente de 19/12/2026). SÓ LEITURA: nada aqui reativa, adianta ou adia.
 */
export class ContasEmExclusaoAdministrativa {
  constructor(private readonly deps: DependenciasDasContasEmExclusao) {}

  /**
   * A lista, pelo desenho de D53 a D57: a leitura grava na trilha a quantidade e
   * o filtro, nunca os apelidos, e para no teto de linhas por hora. Se a trilha
   * falhar, a resposta não sai.
   */
  async listar(
    leitor: LeitorDoPainel,
    recorte: { readonly estado?: EstadoDaExclusao | undefined; readonly page: number; readonly limit: number },
  ): Promise<{ items: ContaEmExclusaoProjetada[]; page: number; limit: number; total: number }> {
    const agora = this.deps.clock.now();
    const limite = Math.min(recorte.limit, TAMANHO_MAXIMO_DA_PAGINA);
    return this.deps.repositorio.emTransacao(async (tx) => {
      await tx.travarLeitura(leitor.adminAccountId);
      const usadas = await tx.linhasDevolvidasDesde(
        leitor.adminAccountId,
        (agora - JANELA_DO_TETO_EM_MS) as Instant,
      );
      const restantes = TETO_DE_LINHAS_POR_HORA - usadas.total;
      if (restantes <= 0) {
        this.deps.registrarOcorrencia(
          { evento: 'admin.account_deletion.ceiling', correlationId: leitor.correlationId },
          'ALERTA: teto de linhas da lista de contas em exclusao estourado (D56)',
        );
        const liberaEm = (usadas.maisAntiga ?? agora) + JANELA_DO_TETO_EM_MS;
        throw problemas.limiteDeChamadas(Math.max(1, Math.ceil((liberaEm - agora) / 1000)));
      }
      const pagina = await tx.listar({ estado: recorte.estado, page: recorte.page, limit: limite });
      const devolvidas = pagina.itens.slice(0, restantes);
      await tx.registrarNaTrilha({
        actorKind: 'admin',
        actorAdminId: leitor.adminAccountId,
        actorIp: leitor.ip,
        correlationId: leitor.correlationId,
        action: ACAO_DA_LEITURA,
        resourceKind: 'account_deletion',
        metadata: {
          rows_returned: devolvidas.length,
          filters: { state: recorte.estado ?? null, page: recorte.page, limit: limite },
          surface: 'admin',
          session: leitor.sessao,
        },
      });
      return { items: devolvidas.map(projetarConta), page: recorte.page, limit: limite, total: pagina.total };
    });
  }

  /** O estado do expurgo: ligado ou simulando, as contagens e a última rodada. Só números. */
  async estado(): Promise<EstadoDoExpurgoProjetado> {
    const corte = (this.deps.clock.now() - PRAZO_DE_EXPURGO_EM_MS) as Instant;
    const [contagem, ultima] = await Promise.all([
      this.deps.repositorio.contar(corte),
      this.deps.repositorio.ultimaExecucao(),
    ]);
    return {
      enabled: this.deps.expurgoLigado,
      counts: { waiting: contagem.aguardando, due: contagem.vencidas, purged: contagem.expurgadas },
      last_run: ultima === null ? null : projetarRodada(ultima),
    };
  }
}
