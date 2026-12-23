import type { TrechoRedigido } from '../../../shared/redaction/redigir.js';
import type { CasoDaConversa } from '../domain/acesso-do-achador.js';
import type { OrigemDaConversa, Papel } from '../domain/conversa-mediada.js';
import type { MotivoDeRetencao } from '../domain/retencao-para-revisao.js';
import type {
  ConsentimentoGravado,
  ContatoDivulgado,
  FinalidadeDaDivulgacao,
} from '../domain/divulgacao-de-contato.js';
import type {
  CaseId,
  ConversationId,
  FoundReportId,
  Instant,
  PetId,
  UserId,
} from '../../../shared/types/brands.js';

export type MotivoDeEncerramento = 'case_closed' | 'pet_returned' | 'retention';

/** O aviso que abre (ou reabre a conversa de) um escaneamento. */
export interface AberturaPorAviso {
  /** UUIDv7 da conversa nova. */
  readonly id: ConversationId;
  readonly foundReportId: FoundReportId;
  readonly petId: PetId;
  /** A conta de quem achou, quando ela existe. */
  readonly achadorComConta: UserId | null;
}

/** A abertura da conversa entre conexões (`openConnectionConversation`). */
export interface AberturaPorConexao {
  /** UUIDv7 da conversa, usado só se ela nascer agora. */
  readonly id: ConversationId;
  /** Quem chama: uma das duas pontas. */
  readonly chamador: UserId;
  /** O apelido da outra ponta, como o corpo da requisição o trouxe. */
  readonly apelido: string;
}

/** O que a abertura por conexão devolve quando o recorte deixa passar. */
export interface ConversaDaConexao {
  readonly id: ConversationId;
  /** `true` quando a linha nasceu nesta chamada (`201`); `false` quando já existia. */
  readonly criada: boolean;
}

/** A conversa como as duas rotas autenticadas a leem. */
export interface ConversaDoChamador {
  readonly id: ConversationId;
  /**
   * A referência PÚBLICA e opaca (`conversations.ref`, `20261223000201`): o
   * `data.ref` do push `mensagemNova`, e o `Conversation.ref` do contrato.
   */
  readonly ref: string;
  /** De onde ela nasceu (`20261218000001`). */
  readonly origem: OrigemDaConversa;
  /** O AVISO que abriu esta conversa. Nulo na conversa de conexão. */
  readonly foundReportId: FoundReportId | null;
  readonly caseId: CaseId | null;
  /** O nome do pet do achado. Nulo na conversa de conexão, que não é sobre pet. */
  readonly petDisplayName: string | null;
  /** Quando ela nasceu. */
  readonly abertaEm: Date;
  /** De que lado está quem chamou. */
  readonly papelDoChamador: Exclude<Papel, 'system'>;
  readonly encerradaEm: Date | null;
  readonly motivoDoEncerramento: MotivoDeEncerramento | null;
  readonly bloqueadaEm: Date | null;
  /** O caso ligado deixou de estar aberto. */
  readonly casoEncerrado: boolean;
  readonly nomeDoTutor: string | null;
  readonly nomeDoAchador: string | null;
  /** O achador tem conta (`conversations.finder_user_id IS NOT NULL`). */
  readonly achadorTemConta: boolean;
  /** As duas pontas desabilitaram a conta? */
  readonly tutorDesabilitado: boolean;
  readonly achadorDesabilitado: boolean;
  /** Há mensagem que ESTE lado ainda não leu (BICHUS-278). */
  readonly naoLida: boolean;
  /** O corpo da última mensagem, **como está no banco** — isto é, já redigido. */
  readonly corpoDaUltima: string | null;
  readonly ultimaMensagemEm: Date | null;
  /**
   * **O APELIDO DO OUTRO LADO, e so quando ele e CONEXAO ACEITA de quem chama**
   * (emenda 3 do ADR-0010, decisao do cliente de 19/10/2026).
   */
  readonly apelidoDoOutro: string | null;
  /**
   * **A CHAVE da derivada `thumb` (176 x 176) da foto do OUTRO LADO**, pela mesma
   * regra e no mesmo `WHERE` de [apelidoDoOutro].
   */
  readonly chaveDaFotoDoOutro: string | null;
  /**
   * **Só na conversa de conexão:** a conexão continua aceita, sem bloqueio entre os
   * dois e com as duas contas habilitadas. O mesmo predicado de [apelidoDoOutro],
   * projetado pela consulta. Sempre `true` na conversa do achado.
   */
  readonly conexaoViva: boolean;
}

export interface MensagemGravada {
  readonly id: string;
  readonly senderRole: Papel;
  /** Já redigido: é o que está no banco. */
  readonly body: string;
  readonly redactions: readonly TrechoRedigido[];
  /** Chave de objeto da foto do achado, quando houver. */
  readonly photoObjectKey: string | null;
  readonly createdAt: Date;
}

export interface NovaMensagem {
  readonly id: string;
  readonly conversationId: ConversationId;
  readonly senderRole: Papel;
  readonly senderUserId: UserId | null;
  /** Já redigido pelo serviço. */
  readonly body: string;
  readonly redactions: readonly TrechoRedigido[];
  /** A CHAVE HIGIENIZADA da foto do achado, ou `null`. */
  readonly photoObjectKey?: string | null;
}

/**
 * As espécies de mensagem do Bichu (BICHUS-278, e `finder_contact` em 03/11/2026).
 *
 * Espelha o `CHECK` `conversation_messages_system_kind_conhecido` e
 * `EspecieDaMensagemDoSistema` em `shared/db/schema.ts`.
 */
export type EspecieDoSistema =
  | 'scan_notice'
  | 'found_notice'
  | 'redaction_warning'
  | 'finder_contact';

/** O consentimento e o contato a divulgar, como o módulo `found` os entrega. */
export interface DivulgacaoDeContatoPedida {
  readonly id: string;
  readonly mensagemId: string;
  readonly foundReportId: FoundReportId;
  readonly finalidade: FinalidadeDaDivulgacao;
  readonly versaoDoConsentimento: string;
  /** O texto que o SERVIDOR publica para aquela versão. */
  readonly textoDoConsentimento: string;
  readonly contato: ContatoDivulgado;
  readonly nomeDoPet: string | null;
}

/** A conversa como o achador SEM CONTA a lê, resolvida pelo token (BICHUS-41). */
export interface ConversaDoAchador {
  readonly id: ConversationId;
  readonly petDisplayName: string;
  readonly encerradaEm: Date | null;
  readonly bloqueadaEm: Date | null;
  readonly nomeDoTutor: string | null;
  readonly nomeDoAchador: string | null;
  /** Ver `ConversaDoChamador`: as duas pontas desabilitadas (17/10). */
  readonly tutorDesabilitado: boolean;
  readonly achadorDesabilitado: boolean;
  /** O resumo GRAVADO do token do aviso. */
  readonly resumoDoToken: Uint8Array;
  readonly tokenExpiraEm: Date;
  readonly caso: CasoDaConversa | null;
}

/** Janela de leitura do achador: posição, e não id (ver `acesso-do-achador.ts`). */
export interface PaginaDoAchador {
  readonly limit: number;
  readonly deslocamento: number;
}

export type MotivoDaDenuncia = 'extortion' | 'harassment' | 'spam' | 'impersonation' | 'other';

export interface NovaDenuncia {
  readonly id: string;
  readonly conversationId: ConversationId;
  /** Quem denuncia. O alvo é o outro papel. */
  readonly papel: Exclude<Papel, 'system'>;
  readonly motivo: MotivoDaDenuncia;
  readonly detalhe: string | null;
  readonly agora: Instant;
}

/** Janela de leitura. `limit` já veio limitado pelo teto do contrato. */
export interface Pagina {
  readonly limit: number;
  /**
   * `created_at` e `id` de onde a página anterior parou. Na lista de conversas
   * e nas mensagens a caminhada é da mais nova para a mais antiga, então a
   * página seguinte é a das linhas ESTRITAMENTE anteriores a esta posição.
   */
  readonly depoisDe: { readonly criadaEm: Date; readonly id: string } | undefined;
}

/** A janela da LISTA de conversas: a de [Pagina], mais o recorte da busca. */
export interface PaginaDaLista extends Pagina {
  /** O termo da busca, já sem espaço nas pontas, ou `undefined`. */
  readonly termo: string | undefined;
  /**
   * A referência pública de UMA conversa (`listConversations?ref=`), ou
   * `undefined`. É como o toque no push `mensagemNova` chega à conversa: o push
   * leva a referência, e nunca o id.
   */
  readonly ref?: string | undefined;
}

export interface ConversationRepository {
  /** Abre a conversa do aviso, uma vez. */
  abrirPorAviso(abertura: AberturaPorAviso): Promise<void>;

  /**
   * **Abre, ou encontra, a conversa entre duas conexões aceitas.**
   *
   * O recorte inteiro mora na cláusula `WHERE` (ADR-0021): o apelido resolve para
   * uma conta habilitada que não é quem chama, a conexão entre os dois está aceita,
   * não há bloqueio em sentido nenhum e quem chama não denunciou aquele perfil.
   * `undefined` para qualquer um que falhe, e todos viram o mesmo 404.
   */
  abrirPorConexao(abertura: AberturaPorConexao): Promise<ConversaDaConexao | undefined>;

  /** A conversa daquele aviso, para anexar o segundo escaneamento do mesmo achador. */
  porAviso(foundReportId: FoundReportId): Promise<ConversationId | undefined>;

  listarDoChamador(
    chamador: UserId,
    pagina: PaginaDaLista,
  ): Promise<readonly ConversaDoChamador[]>;

  /** Quantas conversas o recorte tem, **sem `limit`** (`ConversationPage.total`). */
  contarDoChamador(
    chamador: UserId,
    termo: string | undefined,
    ref?: string,
  ): Promise<number>;

  buscarDoChamador(
    conversa: ConversationId,
    chamador: UserId,
  ): Promise<ConversaDoChamador | undefined>;

  /**
   * As mensagens, com o chamador no `WHERE` da própria consulta: as `limit`
   * mais NOVAS antes de `pagina.depoisDe` (ou as mais novas de todas, sem
   * cursor), devolvidas em ordem CRONOLÓGICA. O cursor da página seguinte é a
   * PRIMEIRA da lista, que é a mais antiga da página.
   */
  mensagens(
    conversa: ConversationId,
    chamador: UserId,
    pagina: Pagina,
  ): Promise<readonly MensagemGravada[]>;

  gravarMensagem(mensagem: NovaMensagem): Promise<MensagemGravada>;

  /** Mensagem do Bichu. Sem remetente humano, e por isso sem chamador. */
  gravarMensagemDeSistema(
    mensagem: Omit<NovaMensagem, 'senderRole' | 'senderUserId'> & {
      readonly especie: EspecieDoSistema;
    },
  ): Promise<MensagemGravada>;

  /**
   * **NUMA TRANSAÇÃO SÓ:** grava o consentimento e entrega o contato do achador
   * na conversa, e devolve a prova como ela ficou gravada.
   *
   * As duas escritas são uma operação de propósito. O estado perigoso é a
   * mensagem existir sem a linha de consentimento — contato divulgado sem prova
   * de que foi autorizado —, e transação é o que o torna impossível. O recado é
   * montado AQUI DENTRO, a partir da linha lida de volta, e não pelo chamador:
   * assim não existe caminho em que o recado seja montado sem a prova.
   *
   * `undefined` quando o resumo não resolve para conversa nenhuma.
   */
  divulgarContatoSobConsentimento(
    resumo: Uint8Array,
    pedido: DivulgacaoDeContatoPedida,
  ): Promise<{ readonly consentimento: ConsentimentoGravado; readonly conversa: ConversationId } | undefined>;

  /** Quantas mensagens este papel mandou nesta conversa desde o instante dado. */
  contarMensagensDoParticipante(
    conversa: ConversationId,
    papel: Papel,
    desde: Instant,
  ): Promise<number>;

  /** Em quantos CASOS DISTINTOS esta conta escreveu **como achadora**. */
  contarCasosDistintosDaConta(conta: UserId, desde: Instant): Promise<number>;

  /** O chamador COM CONTA bloqueia a outra parte (BICHUS-40). */
  bloquearPeloChamador(
    conversa: ConversationId,
    chamador: UserId,
    agora: Instant,
  ): Promise<void>;

  /** Marca a conversa para revisão humana. */
  reterParaRevisao(
    conversa: ConversationId,
    motivo: MotivoDeRetencao,
    agora: Instant,
  ): Promise<void>;

  /**
   * A conversa do aviso cujo token tem este resumo, ou a do aviso ao qual ele foi
   * agrupado.
   */
  buscarPeloTokenDoAchador(resumo: Uint8Array): Promise<ConversaDoAchador | undefined>;

  /**
   * As mensagens, com o resumo do token no `WHERE` da própria consulta. A
   * posição conta a partir da mais NOVA, e a página sai em ordem cronológica.
   */
  mensagensPeloTokenDoAchador(
    resumo: Uint8Array,
    pagina: PaginaDoAchador,
  ): Promise<readonly MensagemGravada[]>;

  /** O achador bloqueia o tutor. */
  bloquearPeloAchador(resumo: Uint8Array, agora: Instant): Promise<void>;

  /**
   * Põe a denúncia na fila, ou soma à que o mesmo lado já tem aberta nesta conversa
   * (`accept_and_deduplicate`).
   */
  registrarDenuncia(denuncia: NovaDenuncia): Promise<void>;

  /** Quantas conversas entram no contador do sino AGORA. */
  contarParaOSino(chamador: UserId): Promise<number>;

  /** A CONTA viu a área de mensagens. */
  marcarListaVista(chamador: UserId, agora: Instant): Promise<void>;

  /** ESTE LADO abriu a conversa: marca o item como lido até `agora`. */
  marcarConversaLida(
    conversa: ConversationId,
    chamador: UserId,
    agora: Instant,
  ): Promise<void>;
}
