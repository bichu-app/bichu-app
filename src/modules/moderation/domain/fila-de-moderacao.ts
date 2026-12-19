import type { ProblemFieldError } from '../../../shared/http/problem.js';
import type { DecisaoDaModeracao } from '../../../shared/db/schema.js';

export type { DecisaoDaModeracao };

/**
 * De onde a denuncia veio -- **os CINCO valores de `ModerationOrigin`**.
 *
 * A visao `fila_de_moderacao` tem cinco pernas de `UNION ALL` (migracao
 * `20261018000032`), e a LEITURA responde pelas cinco: a fila lista denuncia
 * de perfil, de foto e de publicacao, e `getAdminModerationReport` devolve
 * cada uma. Por isso este tipo tem cinco, e nao dois: ele e o tipo do que o
 * painel LE.
 */
export type OrigemDaDenuncia = 'review' | 'conversation' | 'profile' | 'photo' | 'publication';

export const ORIGENS: readonly OrigemDaDenuncia[] = [
  'review',
  'conversation',
  'profile',
  'photo',
  'publication',
];

export function ehOrigem(valor: string): valor is OrigemDaDenuncia {
  return (ORIGENS as readonly string[]).includes(valor);
}

/**
 * **As origens que `src/` DECIDE: as cinco**, desde a decisao do cliente de
 * 19/12/2026 (itens 3 e 4 da revisao do backoffice).
 *
 * Ate ali eram duas, e o tipo era separado de `OrigemDaDenuncia` para a troca
 * nao compilar: o ramo `else` da conversa comparava `targetRef` com coluna
 * `uuid` e respondia 500 (medido em 31/10). As tres origens novas tem agora o
 * proprio ramo em cada passo da transacao (travar, remover, resolver), e o
 * `switch` exaustivo do adaptador e quem garante que uma sexta origem nao cai
 * no ramo de outra.
 */
export type OrigemDecidivel = OrigemDaDenuncia;

/**
 * **O ARTEFATO do perfil que sai do ar**, um de cada vez.
 *
 * `reportUserProfile` declara desde 18/10/2026 o que o administrador faz com
 * uma denuncia de perfil: "remove o artefato ofensivo -- apelido, nome de
 * exibicao ou capa, um de cada vez, com motivo obrigatorio --, nunca a
 * conta". O produto nao tem suspensao de conta, e nada aqui a inventa:
 *
 * - `display_name`: o nome de exibicao vira nulo, o estado que o app ja trata
 *   como campo pendente do perfil;
 * - `handle`: o apelido vira `reservado`, o mesmo passo da troca de apelido
 *   (nao volta ao pool), e o perfil publico desliga porque o `CHECK`
 *   `users_perfil_publico_exige_apelido` o exige;
 * - `photo`: a foto do perfil sai pelo mesmo caminho da origem `photo`.
 */
export type ArtefatoDoPerfil = 'display_name' | 'handle' | 'photo';

export const ARTEFATOS_DO_PERFIL: readonly ArtefatoDoPerfil[] = ['display_name', 'handle', 'photo'];

/**
 * O texto que o DONO da foto le na propria tela, em `rejection_reason`, quando
 * a moderacao a tira do ar. O contrato declara esse campo como "texto pronto
 * para a tela"; o motivo de quem moderou fica na denuncia e na trilha, e nao
 * chega ao dono.
 */
export const TEXTO_DA_FOTO_REMOVIDA = 'Esta foto foi retirada do ar pela moderação.';

const FORMA_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * **`targetRef` tem a forma de UUID?**
 *
 * `ModerationTargetRef` aceita de 20 a 64 simbolos de `[A-Za-z0-9_-]`, e uma
 * cadeia opaca de 22 simbolos satisfaz o contrato sem ser UUID. Na origem
 * `conversation` o alvo e `conversations.id`, que E `uuid`: comparar os dois
 * fazia o Postgres lancar `22P02` e a rota responder 500 a um `targetRef` que
 * o contrato declara valido. Alvo de forma impossivel nao existe, e nao
 * existir e 404.
 */
export function temFormaDeUuid(valor: string): boolean {
  return FORMA_DE_UUID.test(valor);
}

/** O recorte da fila: na fila, ou ja decidida. */
export type EstadoDaFila = 'open' | 'resolved';

export const ESTADOS: readonly EstadoDaFila[] = ['open', 'resolved'];

export function ehEstado(valor: string): valor is EstadoDaFila {
  return (ESTADOS as readonly string[]).includes(valor);
}

/**
 * O motivo da decisao: 3 a 500, o MESMO par de
 * `professional_reviews.moderation_reason`.
 */
export const MINIMO_DO_MOTIVO = 3;
export const MAXIMO_DO_MOTIVO = 500;

/**
 * Um item da fila, como o servidor o carrega: um ALVO com as denuncias abertas (ou
 * resolvidas) agregadas.
 */
export interface ItemDaFila {
  readonly origem: OrigemDaDenuncia;
  /** O identificador PUBLICO do alvo. */
  readonly targetRef: string;
  /**
   * O nome do local (avaliacao), o nome do pet (conversa) ou o nome da conta
   * (perfil, foto e publicacao): o que identifica o alvo. **Nulo** quando a
   * conta denunciada foi expurgada: o expurgo de 30 dias anula
   * `subject_user_id`, `owner_user_id` e `author_user_id` das tres tabelas, e
   * a visao `fila_de_moderacao` le o nome por `LEFT JOIN users`.
   */
  readonly assunto: string | null;
  /** O conteudo denunciado, quando ele e **publicado**. */
  readonly conteudo: string | null;
  /** A nota da avaliacao. Nula na conversa, que nao tem nota. */
  readonly nota: number | null;
  /** O motivo da denuncia MAIS ANTIGA aberta deste alvo. */
  readonly motivo: string;
  /** Os motivos distintos de todas as denuncias deste recorte, para a triagem. */
  readonly motivos: readonly string[];
  /** O que o denunciante escreveu para quem modera. */
  readonly detalhe: string | null;
  /** Quantas denuncias (de pessoas diferentes) este alvo tem neste recorte. */
  readonly reportCount: number;
  /** A soma de `repeat_count`: a insistencia somada. */
  readonly repeatTotal: number;
  readonly primeiraEm: Date;
  readonly ultimaEm: Date;
  /**
   * A chave da derivada publica da foto que quem modera precisa ver: a
   * denunciada (origem `photo`) ou a do perfil (origem `profile`).
   */
  readonly chaveDaFoto: string | null;
  /** O conteudo ja esta fora do ar? */
  readonly conteudoRemovido: boolean;
  /** Nula enquanto na fila. */
  readonly decisao: DecisaoDaModeracao | null;
  readonly motivoDaDecisao: string | null;
  readonly decididaEm: Date | null;
}

/** `AdminModerationItem` do contrato. */
export interface ItemProjetado {
  readonly origin: OrigemDaDenuncia;
  readonly target_ref: string;
  readonly subject: string;
  readonly content: string | null;
  readonly rating: number | null;
  readonly reason: string;
  readonly reasons: readonly string[];
  readonly detail: string | null;
  readonly report_count: number;
  readonly repeat_total: number;
  readonly first_reported_at: string;
  readonly last_reported_at: string;
  readonly photo_url: string | null;
  readonly content_removed: boolean;
  readonly resolution: DecisaoDaModeracao | null;
  readonly resolution_reason: string | null;
  readonly resolved_at: string | null;
}

/**
 * O assunto de um alvo cuja conta foi expurgada. O contrato declara `subject`
 * como texto obrigatorio, e o painel o usa na linha, no dialogo e na busca: o
 * nulo saia cru e quebrava a busca da fila.
 */
export const ASSUNTO_DE_CONTA_EXPURGADA = 'Conta excluída';

/**
 * O item como o contrato o declara. `urlDeMidia` e a MESMA montagem de toda
 * imagem do painel (`MEDIA_PUBLIC_BASE_URL` + chave), recebida pronta de
 * `src/bin/api.ts`.
 */
export function projetarItem(i: ItemDaFila, urlDeMidia: (chave: string) => string): ItemProjetado {
  return {
    origin: i.origem,
    target_ref: i.targetRef,
    subject: i.assunto ?? ASSUNTO_DE_CONTA_EXPURGADA,
    content: i.conteudo,
    rating: i.nota,
    reason: i.motivo,
    reasons: i.motivos,
    detail: i.detalhe,
    report_count: i.reportCount,
    repeat_total: i.repeatTotal,
    first_reported_at: i.primeiraEm.toISOString(),
    last_reported_at: i.ultimaEm.toISOString(),
    photo_url: i.chaveDaFoto === null ? null : urlDeMidia(i.chaveDaFoto),
    content_removed: i.conteudoRemovido,
    resolution: i.decisao,
    resolution_reason: i.motivoDaDecisao,
    resolved_at: i.decididaEm === null ? null : i.decididaEm.toISOString(),
  };
}

/** **A MESMA DENUNCIA NAO SE RESOLVE DUAS VEZES.** */
export function erroSeJaResolvido(i: ItemDaFila): ProblemFieldError | null {
  if (i.decisao === null) return null;
  return {
    field: 'resolution',
    code: 'report_already_resolved',
    message:
      i.decisao === 'content_removed'
        ? 'Esta denúncia já foi resolvida: o conteúdo já foi removido, com motivo registrado.'
        : 'Esta denúncia já foi resolvida: ela foi descartada, com motivo registrado.',
  };
}

/** O retrato do item para a trilha. */
export function retratoDoItem(i: ItemDaFila): Record<string, unknown> {
  return {
    origin: i.origem,
    content_removed: i.conteudoRemovido,
    resolution: i.decisao,
    report_count: i.reportCount,
    repeat_total: i.repeatTotal,
    reasons: i.motivos,
  };
}

/**
 * **O artefato e exigido no perfil, e recusado nas outras quatro origens.**
 *
 * No perfil, "remover" sem dizer o que deixaria a escolha para o servidor, e
 * a escolha e de quem modera. Nas outras origens o alvo ja e um conteudo so, e
 * um artefato ali seria um campo que nada le: aceita-lo calado ensinaria ao
 * painel que ele significa alguma coisa.
 */
export function erroDoArtefato(
  origem: OrigemDaDenuncia,
  artefato: ArtefatoDoPerfil | undefined,
): ProblemFieldError | null {
  if (origem === 'profile' && artefato === undefined) {
    return {
      field: 'artifact',
      code: 'artifact_required',
      message: 'Diga o que sai do ar neste perfil: o nome de exibição, o apelido ou a foto.',
    };
  }
  if (origem !== 'profile' && artefato !== undefined) {
    return {
      field: 'artifact',
      code: 'artifact_not_applicable',
      message: 'O artefato só existe na denúncia de perfil.',
    };
  }
  return null;
}
