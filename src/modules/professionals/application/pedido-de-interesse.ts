import { hashDeToken } from '../../../shared/crypto/digest.js';
import { problemas } from '../../../shared/http/errors.js';
import type { Clock, IdGenerator } from '../../../shared/ports/index.js';
import type { Instant } from '../../../shared/types/brands.js';
import {
  recusarDimensaoDeclaradaPequena,
  PROPOSITO_DA_CAPA_DO_PEDIDO,
  PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
  type AutorizacaoDeCapa,
  type PreparadorDeEnvioDeCatalogo,
  type PropositoDaImagem,
} from '../../media/ports/imagem-de-catalogo.js';
import { resolverConsentimentoDoPedido } from '../domain/consentimento-do-pedido-de-interesse.js';
import {
  errosDoPedidoDeInteresse,
  projetarReciboDoPedido,
  projetarVagasDeImagem,
  type CorpoDoPedidoDeInteresse,
  type ReciboDoPedidoDeInteresse,
  type VagasDeImagemProjetadas,
} from '../domain/pedido-de-interesse.js';
import type { ConferenciasDeTexto } from '../ports/conferencias-de-texto.js';
import type {
  PedidoDeInteresseRepository,
  PedidoPelaCredencial,
} from '../ports/pedido-de-interesse.js';

/**
 * A validade da credencial do pedido.
 *
 * **Duas horas, e o numero tem motivo:** ela serve ao formulario que esta ABERTO
 * na tela, e nao a uma sessao. Uma pessoa preenchendo no telefone, recortando
 * duas imagens e esperando o envio dos bytes cabe com folga; uma credencial
 * guardada para usar amanha nao cabe, e nao deve.
 *
 * Mais curta que isso arriscaria perder quem foi atender o telefone no meio do
 * formulario, e esse e justamente o profissional que nos queremos.
 */
export const VALIDADE_DA_CREDENCIAL_EM_SEGUNDOS = 7200;

/** O corpo de `DirectoryInterestLogoIntentInput` e do gemeo da capa. */
export interface CorpoDaIntencaoDoPedido {
  readonly content_type: string;
  readonly byte_size: number;
  readonly width?: number;
  readonly height?: number;
}

/** O corpo de `DirectoryInterestImagesInput`. */
export interface CorpoDasImagensDoPedido {
  readonly logo?: true;
  readonly photo?: true;
}

export interface DependenciasDoPedidoDeInteresse {
  readonly repositorio: PedidoDeInteresseRepository;
  readonly conferencias: ConferenciasDeTexto;
  readonly envios: PreparadorDeEnvioDeCatalogo;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}

function aparado(valor: string | undefined): string | null {
  const texto = valor?.trim();
  return texto === undefined || texto === '' ? null : texto;
}

export class PedidoDeInteresse {
  constructor(private readonly deps: DependenciasDoPedidoDeInteresse) {}

  /**
   * O instante, como NUMERO. **A aplicacao nao constroi `Date`**, e o `eslint`
   * reprova se ela tentar: quem converte e o adaptador, e o relogio e injetado.
   * Foi assim que a fila de indicacoes resolveu o mesmo problema.
   */
  private agora(): Instant {
    return this.deps.clock.now();
  }

  /**
   * O pedido entra na fila. **Nada e publicado**, e o recibo nao devolve o que
   * foi enviado: devolve-lo faria a tela parecer que algo foi publicado.
   */
  async pedir(corpo: CorpoDoPedidoDeInteresse): Promise<ReciboDoPedidoDeInteresse> {
    const erros = errosDoPedidoDeInteresse(corpo, this.deps.conferencias);
    if (erros.length > 0) throw problemas.validacao(erros);

    /**
     * O CONSENTIMENTO e resolvido AQUI, e nao no adaptador.
     *
     * O servidor grava o texto que ELE publica para a versao declarada, e nunca
     * texto que o cliente mande: o cliente e a parte interessada, e texto dele
     * nao provaria nada. `errosDoPedidoDeInteresse` ja recusou versao
     * desconhecida, entao este `undefined` e impossivel por construcao; o
     * `throw` existe para que ele continue impossivel se um dia alguem mexer na
     * ordem.
     */
    const consentimento = resolverConsentimentoDoPedido(corpo.consent.consent_version);
    if (consentimento === undefined) {
      throw problemas.validacao([
        { field: 'consent.consent_version', code: 'unknown_consent_version' },
      ]);
    }

    const agora = this.agora();
    const token = this.deps.ids.opaqueToken();
    const gravado = await this.deps.repositorio.registrar({
      id: this.deps.ids.uuidv7(),
      ref: Buffer.from(this.deps.ids.random128()).toString('base64url'),
      tokenHash: hashDeToken(token),
      tokenExpiraEm: (agora + VALIDADE_DA_CREDENCIAL_EM_SEGUNDOS * 1000) as Instant,
      displayName: corpo.display_name.trim(),
      kinds: corpo.kinds,
      entityKind: corpo.entity_kind ?? 'professional',
      about: aparado(corpo.about),
      postalCode: aparado(corpo.postal_code),
      street: aparado(corpo.street),
      streetNumber: aparado(corpo.street_number),
      complement: aparado(corpo.complement),
      neighborhood: aparado(corpo.neighborhood),
      city: corpo.city.trim(),
      state: corpo.state.trim().toUpperCase(),
      phoneE164: corpo.phone_e164.trim(),
      siteUrl: aparado(corpo.site_url),
      submitterName: corpo.submitter.name.trim(),
      submitterEmail: corpo.submitter.email.trim(),
      submitterRole: corpo.submitter.role ?? null,
      consentAt: agora,
      consentVersion: consentimento.versao,
      consentText: consentimento.texto,
    });

    /**
     * A validade vem do que foi GRAVADO, e nao de um segundo calculo: duas
     * contas da mesma coisa divergem no dia em que uma delas mudar, e o recibo
     * passaria a prometer um prazo que a linha nao tem.
     */
    return projetarReciboDoPedido({
      ref: gravado.ref,
      token,
      tokenExpiraEm: gravado.tokenExpiraEm,
      createdAt: gravado.createdAt,
    });
  }

  /**
   * O pedido que aquela credencial alcanca, ou `401`.
   *
   * **Token vencido e token desconhecido sao a MESMA resposta**, porque a
   * validade entra na clausula `WHERE` do repositorio: distinguir diria a quem
   * tenta que chegou perto.
   */
  private async pedidoDaCredencial(token: string): Promise<PedidoPelaCredencial> {
    const pedido = await this.deps.repositorio.pelaCredencial(hashDeToken(token), this.agora());
    if (pedido === null) throw problemas.credencialDoPedidoInvalida();
    return pedido;
  }

  /** As credenciais de upload do logotipo. Uma por pedido, para sempre. */
  async autorizarLogotipo(
    token: string,
    corpo: CorpoDaIntencaoDoPedido,
  ): Promise<AutorizacaoDeCapa> {
    return this.autorizarImagem(token, corpo, PROPOSITO_DO_LOGOTIPO_DO_PEDIDO);
  }

  /** As credenciais de upload da capa. Uma por pedido, para sempre. */
  async autorizarCapa(
    token: string,
    corpo: CorpoDaIntencaoDoPedido,
  ): Promise<AutorizacaoDeCapa> {
    return this.autorizarImagem(token, corpo, PROPOSITO_DA_CAPA_DO_PEDIDO);
  }

  private async autorizarImagem(
    token: string,
    corpo: CorpoDaIntencaoDoPedido,
    proposito: PropositoDaImagem,
  ): Promise<AutorizacaoDeCapa> {
    const pedido = await this.pedidoDaCredencial(token);
    recusarDimensaoDeclaradaPequena(proposito, corpo.width, corpo.height);
    const envio = await this.deps.envios.preparar(corpo.content_type, corpo.byte_size, proposito);
    await this.deps.repositorio.registrarIntencao({
      id: envio.uploadId,
      pedidoId: pedido.id,
      purpose: proposito,
      objectKey: envio.chave,
      declaredType: envio.contentType,
      maxBytes: envio.maxBytes,
      expiresAt: envio.autorizacao.expiraEm.getTime() as Instant,
    });
    return { uploadId: envio.uploadId, autorizacao: envio.autorizacao };
  }

  /**
   * Confirma as vagas que o cliente diz ter enviado, e devolve o estado das duas.
   *
   * **O corpo nao carrega `upload_id` e nao poderia**: nenhuma das rotas de
   * intencao devolve identificador, e o envio e achado pelo par
   * (pedido, proposito), que e unico por indice.
   */
  async confirmarImagens(
    token: string,
    corpo: CorpoDasImagensDoPedido,
  ): Promise<VagasDeImagemProjetadas> {
    const pedido = await this.pedidoDaCredencial(token);

    return this.deps.repositorio.emTransacao(async (tx) => {
      const vagas: readonly { readonly campo: 'logo' | 'photo'; readonly purpose: PropositoDaImagem }[] = [
        { campo: 'logo', purpose: PROPOSITO_DO_LOGOTIPO_DO_PEDIDO },
        { campo: 'photo', purpose: PROPOSITO_DA_CAPA_DO_PEDIDO },
      ];

      for (const vaga of vagas) {
        if (corpo[vaga.campo] !== true) continue;

        const envio = await tx.envioDoProposito(pedido.id, vaga.purpose);
        if (envio === null) {
          /**
           * O cliente diz que mandou, e nao ha envio autorizado para aquela
           * vaga. Nao e `409 upload-not-received`: ali a intencao EXISTE e os
           * bytes nao chegaram. Aqui nao houve nem intencao, entao o corpo esta
           * errado e a saida e corrigir a chamada.
           */
          throw problemas.validacao([
            {
              field: vaga.campo,
              code: 'upload_not_usable',
              message: 'Essa imagem não serve para este pedido. Envie-a de novo.',
            },
          ]);
        }

        /**
         * JA CONFIRMADO NAO E ERRO, e repetir a chamada e previsto: quem perdeu
         * a resposta por queda de rede repete, e o envio ja foi consumido. O que
         * recusamos e o envio confirmado SEM imagem, que e estado que nao
         * deveria existir.
         */
        if (envio.confirmedAt !== null) {
          if (envio.catalogImageId === null) {
            throw problemas.validacao([{ field: vaga.campo, code: 'upload_not_usable' }]);
          }
          await tx.ligarImagemAoPedido({
            pedidoId: pedido.id,
            purpose: vaga.purpose,
            imagemId: envio.catalogImageId,
          });
          continue;
        }

        const agora = this.agora();
        if (envio.expiresAt.getTime() <= agora) {
          /**
           * A intencao venceu sem ninguem confirmar, e o varredor vai recolhe-la.
           * `409 upload-not-received` e o tipo certo: a intencao existiu, os
           * bytes nao chegaram em tempo, e sem este estado a imagem nasceria
           * `processing` para sempre.
           */
          throw problemas.envioNaoChegou();
        }

        const imagemId = this.deps.ids.uuidv7();
        await tx.confirmarEnvio({
          imagemId,
          trabalhoId: this.deps.ids.uuidv7(),
          envioId: envio.id,
          purpose: vaga.purpose,
          agora,
        });
        await tx.ligarImagemAoPedido({
          pedidoId: pedido.id,
          purpose: vaga.purpose,
          imagemId,
        });
      }

      const depois = await tx.pedido(pedido.id);
      if (depois === null) throw problemas.credencialDoPedidoInvalida();
      return projetarVagasDeImagem(depois);
    });
  }
}
