import type { TransacaoDeEscrita } from '../../audit/ports/audit-log.js';
import type { Especie, Porte } from '../domain/cruzamento.js';

/** O recorte da lista do painel: `open` inclui `matched`. */
export type EstadoNoPainel = 'open' | 'closed';

export type StatusDoAchado = 'open' | 'matched' | 'closed';

/**
 * O aviso de achado como a EQUIPE o le. Nada do achador (nome, e-mail, recado,
 * foto) e nenhuma coordenada.
 */
export interface AchadoNoPainel {
  readonly id: string;
  readonly origem: 'tag_scan' | 'stray_report';
  readonly status: StatusDoAchado;
  /** O pet da plaquinha lida; nulo no achado avulso. */
  readonly pet: { readonly nome: string; readonly especie: Especie } | null;
  readonly especie: Especie | null;
  readonly porte: Porte | null;
  readonly rotuloDaArea: string | null;
  readonly temPonto: boolean;
  readonly temFoto: boolean;
  readonly apelidoDoRelator: string | null;
  readonly apelidoDoTutor: string | null;
  readonly achadoEm: Date;
  readonly criadoEm: Date;
}

export interface RecorteDosAchadosNoPainel {
  readonly estado: EstadoNoPainel;
  /** Ja limpo: sem espaco nas pontas e sem `@`. */
  readonly busca: string | undefined;
  readonly page: number;
  readonly limit: number;
}

export interface PaginaDeAchadosNoPainel {
  readonly itens: readonly AchadoNoPainel[];
  readonly total: number;
}

export interface AchadosNoPainelRepository {
  listar(recorte: RecorteDosAchadosNoPainel): Promise<PaginaDeAchadosNoPainel>;
  /** `undefined` quando nao existe ou e de conta desabilitada. */
  ler(id: string): Promise<AchadoNoPainel | undefined>;
  /** A mesma leitura, travando a linha (`FOR UPDATE`) dentro da transacao. */
  lerParaEncerrar(trx: TransacaoDeEscrita, id: string): Promise<AchadoNoPainel | undefined>;
  /** So escreve em aviso nao encerrado; `undefined` quando ele ja estava. */
  encerrar(trx: TransacaoDeEscrita, id: string): Promise<AchadoNoPainel | undefined>;
}
