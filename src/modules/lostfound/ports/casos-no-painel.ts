import type { TransacaoDeEscrita } from '../../audit/ports/audit-log.js';
import type { CanalDoReencontro, DesfechoDoCaso, StatusDoCaso } from './lost-case-repository.js';

/** O recorte da lista do painel: aberto, ou qualquer `closed_*`. */
export type EstadoNoPainel = 'open' | 'closed';

/**
 * O caso como a EQUIPE o le. Sem contato e sem coordenada: o tutor sai pelo
 * apelido, o lugar pelo rotulo de bairro e cidade.
 */
export interface CasoNoPainel {
  readonly id: string;
  readonly status: StatusDoCaso;
  readonly petNome: string;
  readonly petEspecie: 'dog' | 'cat' | 'other';
  readonly apelidoDoTutor: string | null;
  readonly rotuloDaArea: string | null;
  readonly temPonto: boolean;
  readonly descricao: string | null;
  readonly naListaPublica: boolean;
  readonly vistoEm: Date;
  readonly abertoEm: Date;
  readonly encerradoEm: Date | null;
  readonly prazoDeReabertura: Date | null;
  readonly desfecho: DesfechoDoCaso | null;
  readonly canal: CanalDoReencontro | null;
  readonly nota: string | null;
}

export interface RecorteDosCasosNoPainel {
  readonly estado: EstadoNoPainel;
  /** Ja limpo: sem espaco nas pontas e sem `@`. */
  readonly busca: string | undefined;
  readonly page: number;
  readonly limit: number;
}

export interface PaginaDeCasosNoPainel {
  readonly itens: readonly CasoNoPainel[];
  readonly total: number;
}

export interface EncerramentoPelaEquipe {
  readonly desfecho: DesfechoDoCaso;
  readonly nota: string;
  readonly agora: Date;
  readonly prazoDeReabertura: Date;
}

export interface CasosNoPainelRepository {
  listar(recorte: RecorteDosCasosNoPainel): Promise<PaginaDeCasosNoPainel>;
  /** `undefined` quando nao existe, e de conta desabilitada ou de pet excluido. */
  ler(id: string): Promise<CasoNoPainel | undefined>;
  /** A mesma leitura, travando a linha (`FOR UPDATE`) dentro da transacao. */
  lerParaEncerrar(trx: TransacaoDeEscrita, id: string): Promise<CasoNoPainel | undefined>;
  /**
   * O encerramento. So escreve em caso ABERTO; `undefined` quando a linha ja nao
   * estava aberta.
   */
  encerrar(
    trx: TransacaoDeEscrita,
    id: string,
    encerramento: EncerramentoPelaEquipe,
  ): Promise<CasoNoPainel | undefined>;
}
