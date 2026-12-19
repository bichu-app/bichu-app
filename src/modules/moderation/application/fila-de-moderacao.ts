import { problemas } from '../../../shared/http/errors.js';
import type { ProblemFieldError } from '../../../shared/http/problem.js';
import type { Clock } from '../../../shared/ports/index.js';
import type { Instant } from '../../../shared/types/brands.js';
import type { AuditEvent } from '../../audit/ports/audit-log.js';
import {
  erroDoArtefato,
  erroSeJaResolvido,
  MAXIMO_DO_MOTIVO,
  MINIMO_DO_MOTIVO,
  projetarItem,
  retratoDoItem,
  type ArtefatoDoPerfil,
  type DecisaoDaModeracao,
  type EstadoDaFila,
  type ItemDaFila,
  type ItemProjetado,
  type OrigemDaDenuncia,
  type OrigemDecidivel,
} from '../domain/fila-de-moderacao.js';
import type { FilaDeModeracaoRepository, TransacaoDaModeracao } from '../ports/fila-de-moderacao.js';

/** O corpo das duas escritas. */
export interface MotivoDaDecisao {
  readonly reason: string;
}

/**
 * O corpo da REMOCAO: o motivo, e na origem `profile` o artefato que sai do ar
 * (`AdminModerationRemoval` do contrato).
 */
export interface CorpoDaRemocao extends MotivoDaDecisao {
  readonly artifact?: ArtefatoDoPerfil | undefined;
}

/** Quem agiu, como a guarda do prefixo o identificou. */
export interface Autor {
  readonly adminAccountId: import('../../../shared/types/brands.js').AdminAccountId;
  readonly ip: string | undefined;
  readonly correlationId: string;
  readonly sessao: string;
}

export interface PaginaProjetada {
  readonly items: readonly ItemProjetado[];
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly pending_total: number;
}

/**
 * As conferencias de texto que este modulo **nao reimplementa**, recebidas como
 * porta -- mesmo arranjo e mesmo motivo de
 * `professionals/ports/conferencias-de-texto.ts`:
 * `arquitetura/fronteira-de-modulo` reprova importar `network/domain` daqui, e
 * escrever um segundo detector faria dois detectores que divergem calados.
 */
export interface ConferenciasDeTexto {
  errosDeTextoDeUsuario(
    campo: string,
    valor: string,
    minimo: number,
    maximo: number,
  ): ProblemFieldError[];
}

export interface DependenciasDaFilaDeModeracao {
  readonly repositorio: FilaDeModeracaoRepository;
  readonly conferencias: ConferenciasDeTexto;
  readonly clock: Clock;
  /**
   * `MEDIA_PUBLIC_BASE_URL` + chave: a montagem de toda imagem do painel, e e
   * por ela que quem modera ve a foto denunciada (item 4 de 19/12/2026).
   */
  readonly urlDeMidia: (chave: string) => string;
}

export interface RecortePedido {
  readonly estado?: EstadoDaFila | undefined;
  readonly origem?: OrigemDaDenuncia | undefined;
  readonly page: number;
  readonly limit: number;
}

export class FilaDeModeracao {
  constructor(private readonly deps: DependenciasDaFilaDeModeracao) {}

  private agora(): Instant {
    return this.deps.clock.now();
  }

  async listar(recorte: RecortePedido): Promise<PaginaProjetada> {
    const pagina = await this.deps.repositorio.listar(recorte);
    return {
      items: pagina.itens.map((i) => this.projetar(i)),
      page: recorte.page,
      limit: recorte.limit,
      total: pagina.total,
      pending_total: pagina.pendentes,
    };
  }

  async ler(origem: OrigemDaDenuncia, targetRef: string): Promise<ItemProjetado> {
    const item = await this.deps.repositorio.itemPorAlvo(origem, targetRef);
    if (item === null) throw problemas.naoEncontrado();
    return this.projetar(item);
  }

  private projetar(item: ItemDaFila): ItemProjetado {
    return projetarItem(item, this.deps.urlDeMidia);
  }

  /**
   * **Remove o conteudo do ar** (exclusao logica) e resolve as denuncias.
   *
   * Na origem `profile` sai UM artefato, o que quem modera escolheu; o
   * artefato e exigido ali e recusado nas outras (`erroDoArtefato`), antes de
   * abrir a transacao.
   */
  async remover(autor: Autor, origem: OrigemDecidivel, targetRef: string, corpo: CorpoDaRemocao) {
    const motivo = this.motivoConferido(corpo);
    const artefato = corpo.artifact;
    const erroDeArtefato = erroDoArtefato(origem, artefato);
    if (erroDeArtefato !== null) throw problemas.validacao([erroDeArtefato]);

    return this.deps.repositorio.emTransacao(async (tx: TransacaoDaModeracao) => {
      const item = await FilaDeModeracao.itemAberto(tx, origem, targetRef);

      const alvo = await tx.removerConteudo(origem, targetRef, motivo, this.agora(), artefato);
      if (alvo === null) throw problemas.naoEncontrado();

      const resolucao = await tx.resolverDenuncias(
        origem,
        targetRef,
        'content_removed',
        motivo,
        this.agora(),
      );

      await tx.registrarNaTrilha(
        FilaDeModeracao.evento(autor, 'admin.moderation_report.content_removed', alvo.id, {
          before: { ...retratoDoItem(item), rating: alvo.notaAntes },
          after: {
            origin: origem,
            content_removed: true,
            resolution: 'content_removed',
            reason: motivo,
            reports_resolved: resolucao.quantidade,
            ...(artefato === undefined ? {} : { artifact: artefato }),
          },
          metadata: { origin: origem, target_ref: targetRef },
        }),
      );

      return this.projetar({
        ...item,
        // A foto do perfil que saiu do ar nao e mais a foto pronta do perfil.
        ...(artefato === 'photo' ? { chaveDaFoto: null } : {}),
        conteudoRemovido: true,
        decisao: 'content_removed',
        motivoDaDecisao: motivo,
        decididaEm: resolucao.decididaEm,
      });
    });
  }

  /** **Descarta a denuncia, tambem com motivo. */
  async descartar(
    autor: Autor,
    origem: OrigemDecidivel,
    targetRef: string,
    corpo: MotivoDaDecisao,
  ) {
    const motivo = this.motivoConferido(corpo);

    return this.deps.repositorio.emTransacao(async (tx: TransacaoDaModeracao) => {
      const item = await FilaDeModeracao.itemAberto(tx, origem, targetRef);

      const resolucao = await tx.resolverDenuncias(
        origem,
        targetRef,
        'dismissed',
        motivo,
        this.agora(),
      );
      if (resolucao.quantidade === 0) throw problemas.naoEncontrado();

      await tx.registrarNaTrilha(
        FilaDeModeracao.evento(autor, 'admin.moderation_report.dismissed', targetRef, {
          before: retratoDoItem(item),
          after: {
            origin: origem,
            content_removed: item.conteudoRemovido,
            resolution: 'dismissed',
            reason: motivo,
            reports_resolved: resolucao.quantidade,
          },
          metadata: { origin: origem, target_ref: targetRef },
        }),
      );

      return this.projetar({
        ...item,
        decisao: 'dismissed',
        motivoDaDecisao: motivo,
        decididaEm: resolucao.decididaEm,
      });
    });
  }

  /** A leitura travada, com os dois juizos de "ainda da para decidir". */
  private static async itemAberto(
    tx: TransacaoDaModeracao,
    origem: OrigemDecidivel,
    targetRef: string,
  ) {
    const item = await tx.itemPorAlvo(origem, targetRef);
    if (item === null) throw problemas.naoEncontrado();
    const jaResolvido = erroSeJaResolvido(item);
    if (jaResolvido !== null) throw problemas.validacao([jaResolvido]);
    return item;
  }

  private motivoConferido(corpo: MotivoDaDecisao): string {
    const erros = this.deps.conferencias.errosDeTextoDeUsuario(
      'reason',
      corpo.reason,
      MINIMO_DO_MOTIVO,
      MAXIMO_DO_MOTIVO,
    );
    if (erros.length > 0) throw problemas.validacao(erros);
    return corpo.reason.trim();
  }

  /** O evento, montado de um jeito so. */
  private static evento(
    autor: Autor,
    action: 'admin.moderation_report.content_removed' | 'admin.moderation_report.dismissed',
    resourceId: string,
    dados: {
      before: Record<string, unknown>;
      after: Record<string, unknown>;
      metadata: Record<string, unknown>;
    },
  ): AuditEvent {
    return {
      actorKind: 'admin',
      actorAdminId: autor.adminAccountId,
      actorIp: autor.ip,
      correlationId: autor.correlationId,
      action,
      resourceKind: 'moderation_report',
      resourceId,
      before: dados.before,
      after: dados.after,
      metadata: { ...dados.metadata, surface: 'admin', session: autor.sessao },
    };
  }
}

export type { DecisaoDaModeracao };
