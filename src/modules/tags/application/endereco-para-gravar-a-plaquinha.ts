import { problemas } from '../../../shared/http/errors.js';
import type { SecretCipher } from '../../../shared/ports/index.js';
import type { AbsoluteUrl } from '../../../shared/types/brands.js';
import type { EscritaAuditada } from '../../audit/ports/audit-log.js';
import {
  eventoAdministrativo,
  type AtorAdministrativo,
  type DeclaracaoDeTrilha,
} from '../../audit/ports/trilha-administrativa.js';
import { plaquinhaPodeSerGravada } from '../domain/entrega-da-plaquinha.js';
import { urlDaTag } from '../domain/qr-da-tag.js';
import { normalizarCodigoDaTag, sufixoDoCodigo } from '../domain/tag-code.js';
import type { PedidoDePlaquinhaRepository } from '../ports/pedido-de-plaquinha.js';
import type { LeitorDaTagParaGravar } from '../ports/tag-para-gravar.js';

/** O que vai para o chip, e o sufixo que diz qual plaquinha e qual. */
export interface EnderecoParaGravar {
  readonly url: AbsoluteUrl;
  readonly sufixo: string;
}

/**
 * **A TERCEIRA SUPERFICIE QUE REVELA O CODIGO DA PLAQUINHA** (decisao do cliente,
 * 19/12/2026; ADR-0004, emenda da mesma data).
 *
 * A plaquinha e NFC pura desde 16/12, e quem despacha grava no chip o endereco
 * `{TAG_BASE_URL}/t/{codigo}`. As outras duas superficies sao do tutor (a emissao e
 * a imagem do QR); esta e do painel, e foi desenhada para expor o minimo:
 *
 * - um pedido por chamada, e nunca a listagem;
 * - so pedido aceito e ainda nao despachado;
 * - so a tag ativa do pet enquanto ele e de quem pediu;
 * - a trilha na MESMA transacao, e sem o codigo: falha da trilha desfaz a resposta,
 *   e entao o codigo nao sai (D49).
 *
 * **Nao emite codigo.** Emitir continua sendo `issuePetTag`, do tutor.
 */
export class EnderecoParaGravarAPlaquinha {
  constructor(
    private readonly deps: {
      readonly pedidos: Pick<PedidoDePlaquinhaRepository, 'pedidoPorRef'>;
      readonly tags: LeitorDaTagParaGravar;
      readonly cifra: SecretCipher;
      /** `TAG_BASE_URL`: o host vem da configuracao do ambiente, nunca de texto fixo. */
      readonly baseDaTag: AbsoluteUrl;
      readonly escrita: EscritaAuditada;
    },
  ) {}

  revelar(
    declaracao: DeclaracaoDeTrilha,
    ator: AtorAdministrativo,
    ref: string,
  ): Promise<EnderecoParaGravar> {
    return this.deps.escrita.executar(async (trx) => {
      const pedido = await this.deps.pedidos.pedidoPorRef(trx, ref);
      if (pedido === undefined) throw problemas.naoEncontrado();

      if (!plaquinhaPodeSerGravada(pedido.status, pedido.passoDaEntrega)) {
        throw problemas.validacao([
          {
            field: 'status',
            code: 'request_not_ready_for_engraving',
            message: 'Só se grava a plaquinha de pedido atendido que ainda não saiu.',
          },
        ]);
      }

      const tag = await this.deps.tags.tagAtivaDoPedido(trx, pedido.id);
      if (tag === undefined) {
        throw problemas.validacao([
          {
            field: 'pet',
            code: 'no_active_tag',
            message: 'O tutor não tem plaquinha ativa para este pet.',
          },
        ]);
      }

      const decifrado = await this.deps.cifra.decrypt(tag.codeCiphertext);
      const codigo = normalizarCodigoDaTag(decifrado);
      if (codigo === undefined || codigo !== decifrado) {
        // A mensagem nomeia a TAG e nunca o codigo: ela vai para log.
        throw new Error(
          'O código decifrado de uma tag ativa não normaliza para ele mesmo. Gravar ' +
            'este endereço no chip produziria uma plaquinha que esta plataforma não ' +
            `resolve, e o que vai no chip é irreversível (ADR-0004). Tag ${tag.tagId}.`,
        );
      }

      return {
        resultado: { url: urlDaTag(this.deps.baseDaTag, codigo), sufixo: sufixoDoCodigo(codigo) },
        // QUEM e QUANDO saem do ator e do instante da trilha; QUAL pedido e QUAL tag
        // vao aqui, com o retrato do pedido no momento da revelacao (nenhuma coluna
        // muda, e e por isso que so ha `before`). O codigo, nem inteiro nem em
        // parte, e o endereco de entrega tambem nao.
        evento: eventoAdministrativo(declaracao, ator, {
          resourceId: pedido.id,
          before: { status: pedido.status, delivery_state: pedido.passoDaEntrega },
          metadata: { ref: pedido.ref, tag_id: tag.tagId },
        }),
      };
    });
  }
}
