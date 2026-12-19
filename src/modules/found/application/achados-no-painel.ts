import { problemas } from '../../../shared/http/errors.js';
import { termoDaBusca } from '../../../shared/texto/termo-da-busca.js';
import type { EscritaAuditada } from '../../audit/ports/audit-log.js';
import {
  eventoAdministrativo,
  type AtorAdministrativo,
  type DeclaracaoDeTrilha,
} from '../../audit/ports/trilha-administrativa.js';
import {
  MAXIMO_DO_MOTIVO,
  MINIMO_DO_MOTIVO,
  type ConferenciasDeTexto,
} from '../domain/encerramento-pela-equipe.js';
import type {
  AchadoNoPainel,
  AchadosNoPainelRepository,
  EstadoNoPainel,
  PaginaDeAchadosNoPainel,
} from '../ports/achados-no-painel.js';

export interface DependenciasDosAchadosNoPainel {
  readonly repositorio: AchadosNoPainelRepository;
  readonly escrita: EscritaAuditada;
  readonly conferencias: ConferenciasDeTexto;
}

export interface PedidoDeEncerramentoDoAchado {
  readonly reason: string;
}

/** O aviso ja estava encerrado: a transacao desfaz, e a trilha nao ganha linha. */
class NadaMudou extends Error {
  constructor(readonly achado: AchadoNoPainel) {
    super('o aviso ja estava encerrado');
  }
}

/**
 * Os avisos de achado no painel (cliente, 19/12/2026): ler e ENCERRAR. Encerrar e
 * `status = 'closed'`, o estado que as rotas de quem registrou ja tratam como fim.
 */
export class AchadosNoPainel {
  constructor(private readonly deps: DependenciasDosAchadosNoPainel) {}

  listar(recorte: {
    readonly estado?: EstadoNoPainel | undefined;
    readonly busca?: string | undefined;
    readonly page: number;
    readonly limit: number;
  }): Promise<PaginaDeAchadosNoPainel> {
    return this.deps.repositorio.listar({
      estado: recorte.estado ?? 'open',
      busca: termoDaBusca(recorte.busca),
      page: recorte.page,
      limit: recorte.limit,
    });
  }

  async ler(id: string): Promise<AchadoNoPainel> {
    const achado = await this.deps.repositorio.ler(id);
    if (achado === undefined) throw problemas.naoEncontrado();
    return achado;
  }

  /** **Idempotente**: aviso ja encerrado volta como esta, sem linha na trilha. */
  async encerrar(
    declaracao: DeclaracaoDeTrilha,
    ator: AtorAdministrativo,
    id: string,
    pedido: PedidoDeEncerramentoDoAchado,
  ): Promise<AchadoNoPainel> {
    const motivo = this.motivoConferido(pedido.reason);
    try {
      return await this.deps.escrita.executar(async (trx) => {
        const atual = await this.deps.repositorio.lerParaEncerrar(trx, id);
        if (atual === undefined) throw problemas.naoEncontrado();
        if (atual.status === 'closed') throw new NadaMudou(atual);

        const encerrado = await this.deps.repositorio.encerrar(trx, id);
        if (encerrado === undefined) throw new NadaMudou(atual);

        return {
          resultado: encerrado,
          evento: eventoAdministrativo(declaracao, ator, {
            resourceId: atual.id,
            before: { status: atual.status },
            after: { status: encerrado.status, reason: motivo },
            metadata: { origin: atual.origem },
          }),
        };
      });
    } catch (erro) {
      if (erro instanceof NadaMudou) return erro.achado;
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
