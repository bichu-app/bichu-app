import type { DbExecutor } from '../../../shared/db/pool.js';
import type { Instant } from '../../../shared/types/brands.js';
import type { PropositoDaImagem } from '../../media/ports/imagem-de-catalogo.js';
import type { PapelDeQuemPede } from '../domain/pedido-de-interesse.js';
import type { TipoDeEntidade, TipoDeProfissional } from '../domain/entrada-do-diretorio.js';

/** O que o caso de uso manda gravar, já validado e já resolvido. */
export interface NovoPedidoDeInteresse {
  readonly id: string;
  readonly ref: string;
  /** SHA-256 de 32 bytes do token. **O token em claro nunca chega aqui.** */
  readonly tokenHash: Buffer;
  /** `Instant` e nao `Date`: quem constroi `Date` e o ADAPTADOR, nunca a aplicacao. */
  readonly tokenExpiraEm: Instant;
  readonly displayName: string;
  readonly kinds: readonly TipoDeProfissional[];
  readonly entityKind: TipoDeEntidade;
  readonly about: string | null;
  readonly postalCode: string | null;
  readonly street: string | null;
  readonly streetNumber: string | null;
  readonly complement: string | null;
  readonly neighborhood: string | null;
  readonly city: string;
  readonly state: string;
  readonly phoneE164: string;
  readonly siteUrl: string | null;
  readonly submitterName: string;
  readonly submitterEmail: string;
  readonly submitterRole: PapelDeQuemPede | null;
  readonly consentAt: Instant;
  /** A VERSÃO que a tela exibiu, como o cliente a declarou. */
  readonly consentVersion: string;
  /** O texto que o SERVIDOR publica para aquela versão, resolvido no domínio. */
  readonly consentText: string;
}

/**
 * O que a gravação devolve, e é só o que o recibo precisa.
 *
 * `Date` na SAÍDA e `Instant` na entrada, e isso não é incoerência: construir
 * `Date` é privilégio do adaptador, e LER uma que o banco devolveu é o que a
 * projeção do domínio já faz com `createdAt`.
 */
export interface PedidoGravado {
  readonly ref: string;
  readonly createdAt: Date;
  /** A validade como ela ficou GRAVADA, para o recibo não recalcular nada. */
  readonly tokenExpiraEm: Date;
}

/** O pedido alcançado pela credencial, como as rotas de imagem precisam dele. */
export interface PedidoPelaCredencial {
  readonly id: string;
  readonly ref: string;
  readonly logoImageId: string | null;
  readonly photoImageId: string | null;
}

/**
 * O envio que o pedido abriu para aquele propósito, com trava de linha: duas
 * confirmações com o mesmo par (pedido, propósito) não podem as duas achá-lo
 * aberto e criar duas imagens.
 */
export interface EnvioDoPedido {
  readonly id: string;
  /**
   * Anulável porque `EnvioDeCatalogo` o declara assim: a coluna é anulável na
   * tabela, que serve às duas esteiras. Aqui ele nunca vem nulo de fato, porque
   * a busca é POR propósito, e deixar o tipo honesto é melhor que afirmar o que
   * a origem não garante.
   */
  readonly purpose: PropositoDaImagem | null;
  readonly expiresAt: Date;
  readonly confirmedAt: Date | null;
  /** A imagem que já nasceu deste envio, quando ele já foi confirmado. */
  readonly catalogImageId: string | null;
}

export interface TransacaoDoPedidoDeInteresse {
  /** O envio daquele propósito, travado para escrita. */
  envioDoProposito(pedidoId: string, purpose: PropositoDaImagem): Promise<EnvioDoPedido | null>;
  /** Imagem em `processing`, envio confirmado e trabalho enfileirado, os três juntos. */
  confirmarEnvio(entrada: {
    readonly imagemId: string;
    readonly trabalhoId: string;
    readonly envioId: string;
    readonly purpose: PropositoDaImagem;
    readonly agora: Instant;
  }): Promise<void>;
  /** Liga a imagem confirmada à vaga do pedido. */
  ligarImagemAoPedido(entrada: {
    readonly pedidoId: string;
    readonly purpose: PropositoDaImagem;
    readonly imagemId: string;
  }): Promise<void>;
  /** O pedido como ele está DENTRO da transação, depois das ligações. */
  pedido(pedidoId: string): Promise<PedidoPelaCredencial | null>;
}

export interface PedidoDeInteresseRepository {
  /**
   * Grava o pedido. **Não há função de banco aqui**, ao contrário de
   * `directory_suggestions_registrar`: aquela existe porque
   * `suggested_by_user_id` é coluna proibida para o SQL da aplicação, e esta
   * tabela não tem coluna marcada. O `INSERT` mora no adaptador, como de regra.
   */
  registrar(novo: NovoPedidoDeInteresse): Promise<PedidoGravado>;

  /**
   * O pedido que aquela credencial alcança, ou `null`.
   *
   * **A conferência é por HASH e com a validade na cláusula `WHERE`**: token
   * vencido e token desconhecido são o MESMO `null`, e por isso a rota responde
   * o mesmo `401` nos dois casos.
   */
  pelaCredencial(tokenHash: Buffer, agora: Instant): Promise<PedidoPelaCredencial | null>;

  /** Grava a intenção de envio com autor no PEDIDO, e propósito fechado no literal. */
  registrarIntencao(nova: {
    readonly id: string;
    readonly pedidoId: string;
    readonly purpose: PropositoDaImagem;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Instant;
  }): Promise<void>;

  emTransacao<T>(acao: (tx: TransacaoDoPedidoDeInteresse) => Promise<T>): Promise<T>;
}

/**
 * O que o pedido de interesse precisa da esteira de imagem, **declarado aqui e
 * não importado de `media/adapters`**.
 *
 * Módulo só conversa com módulo por porta, e a regra tem dente: o `eslint` deste
 * repositório reprova `import` de `modules/<outro>/adapters`. A primeira versão
 * deste arquivo importava o adaptador de mídia direto, e a mensagem do lint diz a
 * saída com todas as letras: *"ou declare a porta no módulo que precisa dela"*.
 *
 * As quatro funções são ligadas na raiz de composição, que é o único lugar
 * autorizado a conhecer os dois lados. É o mesmo arranjo de
 * `FotoDaIndicacao.registrarIntencao`, que recebe a função por dependência.
 */
export interface MidiaDoPedidoDeInteresse {
  /** O propósito fica FECHADO no tipo de cada uma, e não viaja em variável. */
  registrarIntencaoDoLogotipo(
    db: DbExecutor,
    nova: {
      readonly id: string;
      readonly pedidoId: string;
      readonly objectKey: string;
      readonly declaredType: string;
      readonly maxBytes: number;
      readonly expiresAt: Date;
      readonly purpose: 'directory_interest_logo';
    },
  ): Promise<void>;

  registrarIntencaoDaCapa(
    db: DbExecutor,
    nova: {
      readonly id: string;
      readonly pedidoId: string;
      readonly objectKey: string;
      readonly declaredType: string;
      readonly maxBytes: number;
      readonly expiresAt: Date;
      readonly purpose: 'directory_interest_photo';
    },
  ): Promise<void>;

  /** O envio daquele par (pedido, propósito), com trava de linha. */
  envioDoProposito(
    db: DbExecutor,
    pedidoId: string,
    purpose: PropositoDaImagem,
  ): Promise<EnvioDoPedido | null>;

  /** Imagem em `processing`, envio confirmado e trabalho enfileirado, os três juntos. */
  confirmarEnvio(
    db: DbExecutor,
    entrada: {
      readonly imagemId: string;
      readonly trabalhoId: string;
      readonly envioId: string;
      readonly purpose: PropositoDaImagem;
      readonly agora: Instant;
    },
  ): Promise<void>;
}
