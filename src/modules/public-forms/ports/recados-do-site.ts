import type { AtorAdministrativo } from '../../audit/ports/trilha-administrativa.js';
import type { Instant } from '../../../shared/types/brands.js';

/** O MOTIVO do contato, lista fechada do contrato (`ContactReason`). */
export type MotivoDoContato =
  | 'lost_pet'
  | 'found_pet'
  | 'collar_tag'
  | 'account_access'
  | 'professional_interest'
  | 'report_something'
  | 'privacy_data'
  | 'other';

/** `website` ou `instagram`: o contato publico do negocio (site ou Instagram). */
export type TipoDeContatoDoNegocio = 'website' | 'instagram';

/** O que a pessoa escreveu no contato, ja aparado e dentro dos tetos. */
export interface ContatoParaRegistrar {
  readonly motivo: MotivoDoContato;
  readonly nome: string;
  readonly email: string;
  readonly mensagem: string;
}

/** O pedido de estabelecimento, ja aparado e dentro dos tetos. */
export interface InteresseParaRegistrar {
  readonly nome: string;
  readonly atividade: string;
  readonly tipoDeEntidade: string;
  readonly cidade: string;
  readonly uf: string;
  readonly bairro?: string;
  readonly cep?: string;
  readonly contatoTipo: TipoDeContatoDoNegocio;
  readonly contatoValor: string;
  readonly contatoEmail: string;
  readonly recado?: string;
}

/** O recibo: endereco opaco e instante, e nada do conteudo (ADR-0010 item 6). */
export interface ReciboDoRecado {
  readonly ref: string;
  readonly criadoEm: Instant;
}

/** O recorte da fila. Derivado de `attended_at`, e nao uma coluna de texto. */
export type SituacaoDoRecado = 'open' | 'attended';

/** Uma mensagem de contato, **como o painel a le**. */
export interface ContatoNaFila {
  readonly ref: string;
  readonly motivo: MotivoDoContato;
  readonly nome: string;
  readonly email: string;
  readonly mensagem: string;
  readonly criadoEm: Instant;
  readonly atendidoEm?: Instant;
  readonly atendidoPor?: string;
}

/** Um pedido de estabelecimento, **como o painel o le**. */
export interface InteresseNaFila {
  readonly ref: string;
  readonly nome: string;
  readonly atividade: string;
  readonly tipoDeEntidade: string;
  readonly cidade: string;
  readonly uf: string;
  readonly bairro?: string;
  readonly cep?: string;
  readonly contatoTipo: TipoDeContatoDoNegocio;
  readonly contatoValor: string;
  readonly contatoEmail: string;
  readonly recado?: string;
  readonly criadoEm: Instant;
  readonly atendidoEm?: Instant;
  readonly atendidoPor?: string;
}

export interface PaginaDeContatos {
  readonly itens: readonly ContatoNaFila[];
  readonly total: number;
  readonly abertas: number;
}

export interface PaginaDeInteresses {
  readonly itens: readonly InteresseNaFila[];
  readonly total: number;
  readonly abertas: number;
}

/**
 * A porta dos dois recados publicos do site. Grava, le a fila, marca atendido
 * e **apaga por PRAZO** -- os dois expurgos vivem aqui, e sao os que o portao
 * `src/tools/portao-de-retencao-declarada.ts` declara (ADR-0034).
 */
export interface RecadosDoSite {
  /** Grava a mensagem de contato. **Nao notifica ninguem.** */
  registrarContato(contato: ContatoParaRegistrar, agora: Instant): Promise<ReciboDoRecado>;

  /** Grava o pedido de estabelecimento. **Nao publica e nao notifica.** */
  registrarInteresse(interesse: InteresseParaRegistrar, agora: Instant): Promise<ReciboDoRecado>;

  listarContatos(
    situacao: SituacaoDoRecado,
    motivo: MotivoDoContato | undefined,
    pagina: number,
    limite: number,
  ): Promise<PaginaDeContatos>;

  listarInteresses(
    situacao: SituacaoDoRecado,
    pagina: number,
    limite: number,
  ): Promise<PaginaDeInteresses>;

  marcarContatoAtendido(
    ator: AtorAdministrativo,
    ref: string,
    agora: Instant,
  ): Promise<ContatoNaFila | undefined>;

  marcarInteresseAtendido(
    ator: AtorAdministrativo,
    ref: string,
    agora: Instant,
  ): Promise<InteresseNaFila | undefined>;

  /** O expurgo por prazo das mensagens de contato. So o worker o chama. */
  expurgarContatosVencidos(corte: Date): Promise<number>;

  /** O expurgo por prazo dos pedidos de estabelecimento. So o worker o chama. */
  expurgarInteressesVencidos(corte: Date): Promise<number>;
}
