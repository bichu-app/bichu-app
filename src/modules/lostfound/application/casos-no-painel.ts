import { problemas } from '../../../shared/http/errors.js';
import type { Clock } from '../../../shared/ports/index.js';
import { termoDaBusca } from '../../../shared/texto/termo-da-busca.js';
import { comoData } from '../../../shared/time/clock.js';
import type { Instant } from '../../../shared/types/brands.js';
import type { EscritaAuditada } from '../../audit/ports/audit-log.js';
import {
  eventoAdministrativo,
  type AtorAdministrativo,
  type DeclaracaoDeTrilha,
} from '../../audit/ports/trilha-administrativa.js';
import {
  DESFECHO_PADRAO_DA_EQUIPE,
  MAXIMO_DO_MOTIVO,
  MINIMO_DO_MOTIVO,
  NOTA_DO_ENCERRAMENTO_PELA_EQUIPE,
  PRAZO_DE_REABERTURA_EM_MS,
  type ConferenciasDeTexto,
} from '../domain/encerramento-pela-equipe.js';
import type {
  CasoNoPainel,
  CasosNoPainelRepository,
  EstadoNoPainel,
  PaginaDeCasosNoPainel,
} from '../ports/casos-no-painel.js';
import type { DesfechoDoCaso } from '../ports/lost-case-repository.js';

export interface DependenciasDosCasosNoPainel {
  readonly repositorio: CasosNoPainelRepository;
  readonly escrita: EscritaAuditada;
  readonly clock: Clock;
  readonly conferencias: ConferenciasDeTexto;
}

export interface PedidoDeEncerramento {
  readonly outcome?: DesfechoDoCaso | undefined;
  readonly reason: string;
}

/** O caso ja nao estava aberto: a transacao desfaz, e a trilha nao ganha linha. */
class NadaMudou extends Error {
  constructor(readonly caso: CasoNoPainel) {
    super('o caso ja estava encerrado');
  }
}

/**
 * Os casos de pet perdido no painel (cliente, 19/12/2026): ler e ENCERRAR. O
 * encerramento espelha o do tutor (`LostCaseService.encerrar`) e grava a trilha na
 * mesma transacao.
 */
export class CasosNoPainel {
  constructor(private readonly deps: DependenciasDosCasosNoPainel) {}

  listar(recorte: {
    readonly estado?: EstadoNoPainel | undefined;
    readonly busca?: string | undefined;
    readonly page: number;
    readonly limit: number;
  }): Promise<PaginaDeCasosNoPainel> {
    return this.deps.repositorio.listar({
      estado: recorte.estado ?? 'open',
      busca: termoDaBusca(recorte.busca),
      page: recorte.page,
      limit: recorte.limit,
    });
  }

  async ler(id: string): Promise<CasoNoPainel> {
    const caso = await this.deps.repositorio.ler(id);
    if (caso === undefined) throw problemas.naoEncontrado();
    return caso;
  }

  /**
   * **Idempotente**: caso ja encerrado (pelo tutor ou pela equipe) volta como
   * esta, sem trocar o desfecho que alguem ja gravou e sem linha na trilha.
   */
  async encerrar(
    declaracao: DeclaracaoDeTrilha,
    ator: AtorAdministrativo,
    id: string,
    pedido: PedidoDeEncerramento,
  ): Promise<CasoNoPainel> {
    const motivo = this.motivoConferido(pedido.reason);
    const desfecho = pedido.outcome ?? DESFECHO_PADRAO_DA_EQUIPE;
    const agora = this.deps.clock.now();

    try {
      return await this.deps.escrita.executar(async (trx) => {
        const atual = await this.deps.repositorio.lerParaEncerrar(trx, id);
        if (atual === undefined) throw problemas.naoEncontrado();
        if (atual.status !== 'open') throw new NadaMudou(atual);

        const encerrado = await this.deps.repositorio.encerrar(trx, id, {
          desfecho,
          nota: NOTA_DO_ENCERRAMENTO_PELA_EQUIPE,
          agora: comoData(agora),
          prazoDeReabertura: comoData((Number(agora) + PRAZO_DE_REABERTURA_EM_MS) as Instant),
        });
        if (encerrado === undefined) throw new NadaMudou(atual);

        return {
          resultado: encerrado,
          evento: eventoAdministrativo(declaracao, ator, {
            resourceId: atual.id,
            before: { status: atual.status },
            after: { status: encerrado.status, outcome: desfecho, reason: motivo },
          }),
        };
      });
    } catch (erro) {
      if (erro instanceof NadaMudou) return erro.caso;
      throw erro;
    }
  }

  private motivoConferido(bruto: string): string {
    const erros = this.deps.conferencias.errosDeTextoDeUsuario(
      'reason',
      bruto,
      MINIMO_DO_MOTIVO,
      MAXIMO_DO_MOTIVO,
    );
    if (erros.length > 0) throw problemas.validacao(erros);
    return bruto.trim();
  }
}
