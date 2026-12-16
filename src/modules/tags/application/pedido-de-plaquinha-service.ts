import { problemas } from '../../../shared/http/errors.js';
import { recusaPorExigenciaDeCanal } from '../../../shared/autorizacao/matriz-de-capacidades.js';
import type { LeitorDeEvidenciasDeCanal } from '../../../shared/autorizacao/leitor-de-evidencias-de-canal.js';
import type { PetId, UserId } from '../../../shared/types/brands.js';
import type { Clock, IdGenerator } from '../../../shared/ports/index.js';
import { comoData } from '../../../shared/time/clock.js';
import type { EscritaAuditada } from '../../audit/ports/audit-log.js';
import {
  eventoAdministrativo,
  type AtorAdministrativo,
  type DeclaracaoDeTrilha,
} from '../../audit/ports/trilha-administrativa.js';
import type {
  EnderecoDeEntrega,
  PaginaDaFilaDePlaquinhas,
  PassoAlcancavelDoPedido,
  PedidoDePlaquinhaRepository,
  PedidoDoTutor,
  PedidoNaFilaDePlaquinhas,
  RecorteDaFilaDePlaquinhas,
} from '../ports/pedido-de-plaquinha.js';
import {
  entregaPodeAndar,
  rastreioAGravar,
  sanearRastreio,
  transicaoDeEntregaPermitida,
} from '../domain/entrega-da-plaquinha.js';

function refDoPedido(ids: IdGenerator): string {
  return Buffer.from(ids.random128()).toString('base64url');
}

/** O pedido do tutor. */
export class PedidoDePlaquinhaService {
  constructor(
    private readonly deps: {
      readonly repositorio: PedidoDePlaquinhaRepository;
      readonly ids: IdGenerator;
      /**
       * As DUAS evidencias de canal de quem pede (cliente, 02/11/2026).
       *
       * **Precisa das duas, e nao do booleano da regua:** a exigencia e
       * conjuncao (`os_dois_canais`), e de "tem algum canal" nao sai "tem os
       * dois". A matriz LANCA se receber a disjuncao, em vez de decidir sobre
       * dado que este ponto nao mediu.
       */
      readonly evidencias: LeitorDeEvidenciasDeCanal;
    },
  ) {}

  /**
   * **404 e nao 403 para pet de outra pessoa**, e a decisao nao e desta camada: ela
   * esta na clausula `WHERE` do repositorio, que nao encontra linha nenhuma.
   */
  async pedir(
    petId: PetId,
    solicitante: UserId,
    endereco: EnderecoDeEntrega,
    observacao: string | null,
  ): Promise<PedidoDoTutor> {
    /**
     * **A EXIGENCIA DOS DOIS CANAIS, E ELA NASCE INERTE** (cliente, 02/11/2026:
     * *"outra coisa que o usuario tambem nao consegue fazer se ele nao tiver o
     * e-mail e o telefone validado e solicitar a criacao da tag que enviamos
     * para o endereco dele"*).
     *
     * **HOJE ESTA CHAMADA NAO RECUSA NINGUEM**, e isso e proposital:
     * `EXIGENCIA_DOS_DOIS_CANAIS_EM_VIGOR` esta `false`. Leia o comentario
     * daquela constante antes de ligar -- em resumo: nada neste repositorio
     * grava `users.phone_verified_at`, entao com a exigencia em vigor **NINGUEM
     * conseguiria pedir plaquinha, nem quem confirmou o e-mail**, e a plaquinha
     * e o produto FISICO que o cliente vende. Nao e inconveniencia: e parar a
     * venda.
     *
     * **A trava esta AQUI e nao ausente** porque o dia de ligar a exigencia tem
     * de ser o dia de trocar UM booleano, e nao o dia de descobrir onde a regra
     * deveria morar. A leitura das evidencias acontece de verdade desde hoje --
     * o que esta desligado e a consequencia dela.
     *
     * **Ela nao e a regra dos 15 dias**, e a diferenca importa: esta IMPEDE
     * ENTRAR sem as duas evidencias, e o prazo BLOQUEIA quem ja esta dentro.
     * Interruptores separados, por isso.
     */
    const evidencias = await this.deps.evidencias.evidenciasDaConta(solicitante);
    if (evidencias === undefined) throw problemas.naoEncontrado();
    if (recusaPorExigenciaDeCanal('solicitar_plaquinha', evidencias) !== null) {
      throw problemas.osDoisCanaisNaoVerificadosParaPlaquinha();
    }

    const pedido = await this.deps.repositorio.criarOuDevolverPendente({
      id: this.deps.ids.uuidv7(),
      ref: refDoPedido(this.deps.ids),
      petId,
      solicitante,
      endereco,
      observacao,
    });
    if (pedido === undefined) throw problemas.naoEncontrado();
    return pedido;
  }

  /** Os pedidos de um pet do chamador, para a pagina de acompanhamento. */
  async listarDoPet(petId: PetId, solicitante: UserId): Promise<readonly PedidoDoTutor[]> {
    const pedidos = await this.deps.repositorio.listarDoPet(petId, solicitante);
    if (pedidos === undefined) throw problemas.naoEncontrado();
    return pedidos;
  }
}

/** A fila do painel: listar e decidir. */
export class FilaDePlaquinhasAdministrativa {
  constructor(
    private readonly deps: {
      readonly repositorio: PedidoDePlaquinhaRepository;
      readonly escrita: EscritaAuditada;
      readonly clock: Clock;
    },
  ) {}

  listar(recorte: RecorteDaFilaDePlaquinhas): Promise<PaginaDaFilaDePlaquinhas> {
    return this.deps.repositorio.listarFila(recorte);
  }

  /** UM pedido, para a tela de entrega. */
  async ler(ref: string): Promise<PedidoNaFilaDePlaquinhas> {
    const pedido = await this.deps.repositorio.pedidoParaLeitura(ref);
    if (pedido === undefined) throw problemas.naoEncontrado();
    return pedido;
  }

  /**
   * A ATUALIZACAO DA ENTREGA: o passo e o codigo de rastreio, numa escrita so --
   * como o cliente pediu em 18/10, numa frase so.
   */
  async atualizarEntrega(
    declaracao: DeclaracaoDeTrilha,
    ator: AtorAdministrativo,
    ref: string,
    passo: PassoAlcancavelDoPedido,
    rastreio: string | null | undefined,
  ): Promise<PedidoNaFilaDePlaquinhas> {
    const saneado = sanearRastreio(rastreio);
    const agora = comoData(this.deps.clock.now());

    return this.deps.escrita.executar(async (trx) => {
      const atual = await this.deps.repositorio.pedidoPorRef(trx, ref);
      if (atual === undefined) throw problemas.naoEncontrado();

      if (!entregaPodeAndar(atual.status)) {
        throw problemas.validacao([
          {
            field: 'delivery_state',
            code: 'request_not_fulfilled',
            message: 'Atenda o pedido antes de registrar a entrega.',
          },
        ]);
      }

      if (!transicaoDeEntregaPermitida(atual.passoDaEntrega, passo)) {
        throw problemas.validacao([
          {
            field: 'delivery_state',
            code: 'invalid_delivery_transition',
            message: 'Este passo não pode ser alcançado a partir do atual.',
          },
        ]);
      }

      if (!saneado.ok) {
        throw problemas.validacao([
          {
            field: 'tracking_code',
            code: saneado.code,
            message: 'Informe um código de rastreio válido, ou nenhum.',
          },
        ]);
      }

      // O SANEADO, e nunca o `rastreio` que chegou: o banco recusa borda em
      // branco, e o que foi conferido acima e o texto aparado.
      const atualizado = await this.deps.repositorio.atualizarEntrega(
        trx,
        atual.id,
        { passo, rastreio: rastreioAGravar(saneado.pedido) },
        agora,
      );

      return {
        resultado: atualizado,
        evento: eventoAdministrativo(declaracao, ator, {
          resourceId: atual.id,
          before: {
            delivery_state: atual.passoDaEntrega,
            tracking_code: atual.codigoDeRastreio,
          },
          after: {
            delivery_state: atualizado.passoDaEntrega,
            tracking_code: atualizado.codigoDeRastreio,
          },
          metadata: { ref: atual.ref },
        }),
      };
    });
  }

  atender(
    declaracao: DeclaracaoDeTrilha,
    ator: AtorAdministrativo,
    ref: string,
  ): Promise<PedidoNaFilaDePlaquinhas> {
    return this.decidir(declaracao, ator, ref, 'fulfilled');
  }

  recusar(
    declaracao: DeclaracaoDeTrilha,
    ator: AtorAdministrativo,
    ref: string,
  ): Promise<PedidoNaFilaDePlaquinhas> {
    return this.decidir(declaracao, ator, ref, 'declined');
  }

  /**
   * A escrita e o evento da trilha na MESMA transacao, pela unidade de trabalho de
   * `EscritaAuditada`: falha da trilha desfaz a decisao (D49).
   */
  private async decidir(
    declaracao: DeclaracaoDeTrilha,
    ator: AtorAdministrativo,
    ref: string,
    decisao: 'fulfilled' | 'declined',
  ): Promise<PedidoNaFilaDePlaquinhas> {
    const agora = comoData(this.deps.clock.now());
    return this.deps.escrita.executar(async (trx) => {
      const atual = await this.deps.repositorio.pedidoPorRef(trx, ref);
      if (atual === undefined) throw problemas.naoEncontrado();
      if (atual.status !== 'pending') {
        throw problemas.validacao([
          {
            field: 'status',
            code: 'request_not_pending',
            message: 'Este pedido não pode mais receber esta decisão.',
          },
        ]);
      }
      const decidido = await this.deps.repositorio.decidir(
        trx,
        atual.id,
        decisao,
        ator.adminAccountId,
        agora,
      );
      return {
        resultado: decidido,
        evento: eventoAdministrativo(declaracao, ator, {
          resourceId: atual.id,
          before: { status: atual.status },
          after: { status: decisao },
          metadata: { ref: atual.ref },
        }),
      };
    });
  }
}
