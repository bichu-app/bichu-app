import { sql } from 'kysely';

import type { Db, DbExecutor, DbTransaction } from '../../../../shared/db/pool.js';
import type { TrilhaTransacional } from '../../../audit/ports/audit-log.js';
import type { Instant } from '../../../../shared/types/brands.js';
import { temFormaDeUuid, TEXTO_DA_FOTO_REMOVIDA } from '../../domain/fila-de-moderacao.js';
import type {
  ArtefatoDoPerfil,
  DecisaoDaModeracao,
  ItemDaFila,
  OrigemDaDenuncia,
  OrigemDecidivel,
} from '../../domain/fila-de-moderacao.js';
import type {
  AlvoRemovido,
  FilaDeModeracaoRepository,
  PaginaDaFila,
  RecorteDaFila,
  TransacaoDaModeracao,
} from '../../ports/fila-de-moderacao.js';

export interface DependenciasDaFilaDeModeracao {
  readonly db: Db;
  readonly trilha: TrilhaTransacional;
}

const DENUNCIANTE_ATIVO = sql<boolean>`f.reporter_active`;

const COLUNAS = sql`
  f.origin,
  f.target_ref,
  min(f.target_subject)                                       AS subject,
  min(f.target_body)                                          AS content,
  min(f.target_rating)                                        AS rating,
  (array_agg(f.reason ORDER BY f.created_at, f.report_id))[1]  AS reason,
  array_agg(DISTINCT f.reason)                                 AS reasons,
  (array_agg(f.detail  ORDER BY f.created_at, f.report_id))[1] AS detail,
  count(*)::int                                                AS report_count,
  sum(f.repeat_count)::int                                     AS repeat_total,
  min(f.created_at)                                            AS first_reported_at,
  max(f.last_reported_at)                                      AS last_reported_at,
  bool_or(f.target_removed)                                    AS content_removed,
  min(f.target_photo_key)                                      AS photo_key,
  (array_agg(f.resolution        ORDER BY f.resolved_at DESC NULLS LAST))[1] AS resolution,
  (array_agg(f.resolution_reason ORDER BY f.resolved_at DESC NULLS LAST))[1] AS resolution_reason,
  max(f.resolved_at)                                           AS resolved_at`;

interface LinhaDoItem {
  origin: string;
  target_ref: string;
  /** Nulo quando a conta denunciada foi expurgada (`LEFT JOIN users` na visao). */
  subject: string | null;
  content: string | null;
  rating: number | null;
  reason: string;
  reasons: string[];
  detail: string | null;
  report_count: number;
  repeat_total: number;
  first_reported_at: Date;
  last_reported_at: Date;
  content_removed: boolean;
  photo_key: string | null;
  resolution: DecisaoDaModeracao | null;
  resolution_reason: string | null;
  resolved_at: Date | null;
}

function comoItem(l: LinhaDoItem): ItemDaFila {
  return {
    origem: l.origin as OrigemDaDenuncia,
    targetRef: l.target_ref,
    assunto: l.subject,
    conteudo: l.content,
    nota: l.rating,
    motivo: l.reason,
    motivos: l.reasons,
    detalhe: l.detail,
    reportCount: l.report_count,
    repeatTotal: l.repeat_total,
    primeiraEm: l.first_reported_at,
    ultimaEm: l.last_reported_at,
    chaveDaFoto: l.photo_key,
    conteudoRemovido: l.content_removed,
    decisao: l.resolution,
    motivoDaDecisao: l.resolution_reason,
    decididaEm: l.resolved_at,
  };
}

async function lerItem(
  db: DbExecutor,
  origem: OrigemDaDenuncia,
  targetRef: string,
  apenasAbertas: boolean,
): Promise<ItemDaFila | null> {
  const r = await sql<LinhaDoItem>`
    SELECT ${COLUNAS}
      FROM fila_de_moderacao f
     WHERE f.origin = ${origem}
       AND f.target_ref = ${targetRef}
       AND ${DENUNCIANTE_ATIVO}
       ${apenasAbertas ? sql`AND f.resolved_at IS NULL` : sql``}
     GROUP BY f.origin, f.target_ref`.execute(db);
  const linha = r.rows[0];
  return linha === undefined ? null : comoItem(linha);
}

async function lerItemTravado(
  db: DbExecutor,
  origem: OrigemDecidivel,
  targetRef: string,
): Promise<ItemDaFila | null> {
  if (origem === 'conversation' && !temFormaDeUuid(targetRef)) return null;
  await travarDenuncias(db, origem, targetRef);
  return lerItem(db, origem, targetRef, true);
}

/**
 * As tres tabelas de denuncia das origens de CONTA (`20261018000032`), e a
 * coluna de cada uma que guarda o `target_ref` em copia. As tres tem as mesmas
 * colunas de decisao, e por isso travar e resolver sao um caminho so.
 */
const DENUNCIAS_DE_CONTA = {
  profile: { tabela: 'profile_reports', alvo: 'subject_ref' },
  photo: { tabela: 'photo_reports', alvo: 'image_public_key' },
  publication: { tabela: 'publication_reports', alvo: 'publication_ref' },
} as const satisfies Record<Exclude<OrigemDecidivel, 'review' | 'conversation'>, unknown>;

type OrigemDeConta = keyof typeof DENUNCIAS_DE_CONTA;

function denunciasDeConta(origem: OrigemDeConta) {
  const { tabela, alvo } = DENUNCIAS_DE_CONTA[origem];
  return { tabela: sql.table(tabela), alvo: sql.ref(`d.${alvo}`) };
}

async function travarDenuncias(
  db: DbExecutor,
  origem: OrigemDecidivel,
  targetRef: string,
): Promise<void> {
  switch (origem) {
    case 'review':
      await sql`
        SELECT d.id
          FROM professional_review_reports d
          JOIN professional_reviews r ON r.id = d.review_id
         WHERE r.ref = ${targetRef} AND d.resolved_at IS NULL
           FOR UPDATE OF d`.execute(db);
      return;
    case 'conversation':
      await sql`
        SELECT d.id
          FROM conversation_reports d
         WHERE d.conversation_id = ${targetRef}::uuid AND d.resolved_at IS NULL
           FOR UPDATE OF d`.execute(db);
      return;
    case 'profile':
    case 'photo':
    case 'publication': {
      const { tabela, alvo } = denunciasDeConta(origem);
      await sql`
        SELECT d.id
          FROM ${tabela} d
         WHERE ${alvo} = ${targetRef} AND d.resolved_at IS NULL
           FOR UPDATE OF d`.execute(db);
      return;
    }
  }
}

/**
 * **A FOTO SAI DO AR**: `status = 'rejected'`, o mesmo estado que a esteira de
 * imagem grava quando recusa um envio. Toda leitura de imagem serve so
 * `status = 'ready'`, entao a foto sai de todas as superficies de uma vez, e a
 * derivada continua no balde para quem auditar. `rejection_reason` e o texto
 * que o dono le na propria tela; o motivo de quem moderou fica na denuncia e
 * na trilha.
 */
async function tirarFotoDoAr(
  trx: DbTransaction,
  onde: { readonly id: string } | { readonly chave: string },
): Promise<string | null> {
  let consulta = trx
    .updateTable('catalog_images')
    .set({ status: 'rejected', rejection_reason: TEXTO_DA_FOTO_REMOVIDA })
    .where('status', '=', 'ready');
  consulta =
    'id' in onde ? consulta.where('id', '=', onde.id) : consulta.where('public_key', '=', onde.chave);
  const linha = await consulta.returning('id').executeTakeFirst();
  return linha === undefined ? null : linha.id;
}

/**
 * **UM ARTEFATO DO PERFIL SAI DO AR**, e nunca a conta. Ver `ArtefatoDoPerfil`
 * para o que cada um faz e de onde vem cada caminho.
 */
async function removerArtefatoDoPerfil(
  trx: DbTransaction,
  targetRef: string,
  artefato: ArtefatoDoPerfil,
  agora: Instant,
): Promise<AlvoRemovido | null> {
  const conta = await trx
    .selectFrom('users')
    .select(['id', 'photo_image_id'])
    .where('public_ref', '=', targetRef)
    .where('deleted_at', 'is', null)
    .forUpdate()
    .executeTakeFirst();
  if (conta === undefined) return null;
  const quando = new Date(agora);

  switch (artefato) {
    case 'display_name': {
      const linha = await trx
        .updateTable('users')
        .set({ display_name: null, updated_at: quando })
        .where('id', '=', conta.id)
        .where('display_name', 'is not', null)
        .returning('id')
        .executeTakeFirst();
      return linha === undefined ? null : { id: linha.id, notaAntes: null };
    }
    case 'handle': {
      // O perfil publico desliga junto: `users_perfil_publico_exige_apelido`
      // nao deixa perfil publico sem apelido.
      // SQL cru porque o tipo de `users.handle` so aceita texto na escrita: a
      // unica outra escrita que o anula e a lapide do expurgo, tambem crua.
      const r = await sql<{ id: string }>`
        UPDATE users
           SET handle = NULL, public_profile_enabled = false, updated_at = ${quando}
         WHERE id = ${conta.id} AND handle IS NOT NULL
        RETURNING id`.execute(trx);
      const linha = r.rows[0];
      if (linha === undefined) return null;
      // O MESMO passo da troca de apelido: a linha vira `reservado` e o nome
      // nao volta ao pool. A pessoa escolhe outro apelido pelo app.
      await trx
        .updateTable('handles')
        .set({ kind: 'reservado' })
        .where('user_id', '=', conta.id)
        .where('kind', '=', 'pessoa')
        .execute();
      return { id: linha.id, notaAntes: null };
    }
    case 'photo': {
      if (conta.photo_image_id === null) return null;
      const imagem = await tirarFotoDoAr(trx, { id: conta.photo_image_id });
      return imagem === null ? null : { id: conta.id, notaAntes: null };
    }
  }
}

async function removerConteudo(
  trx: DbTransaction,
  origem: OrigemDecidivel,
  targetRef: string,
  motivo: string,
  agora: Instant,
  artefato: ArtefatoDoPerfil | undefined,
): Promise<AlvoRemovido | null> {
  switch (origem) {
    case 'review': {
      const linha = await trx
        .updateTable('professional_reviews')
        .set({ status: 'removed', moderation_reason: motivo, moderated_at: new Date(agora) })
        .where('ref', '=', targetRef)
        .where('status', '=', 'published')
        .returning(['id', 'rating'])
        .executeTakeFirst();
      return linha === undefined ? null : { id: linha.id, notaAntes: linha.rating };
    }
    case 'conversation': {
      const linha = await trx
        .updateTable('conversations')
        .set({ moderation_removed_at: new Date(agora), moderation_reason: motivo })
        .where('id', '=', targetRef)
        .where('moderation_removed_at', 'is', null)
        .returning('id')
        .executeTakeFirst();
      return linha === undefined ? null : { id: linha.id, notaAntes: null };
    }
    case 'publication': {
      // A MESMA exclusao logica do autor (`construtorDoApagar`), que toda
      // leitura do Mural ja filtra, com o motivo na propria linha.
      const linha = await trx
        .updateTable('user_publications')
        .set({ deleted_at: new Date(agora), moderation_reason: motivo })
        .where('public_ref', '=', targetRef)
        .where('deleted_at', 'is', null)
        .returning('id')
        .executeTakeFirst();
      return linha === undefined ? null : { id: linha.id, notaAntes: null };
    }
    case 'photo': {
      const imagem = await tirarFotoDoAr(trx, { chave: targetRef });
      return imagem === null ? null : { id: imagem, notaAntes: null };
    }
    case 'profile':
      // O servico ja recusou o perfil sem artefato (`erroDoArtefato`); chegar
      // aqui sem ele e defeito de quem chama, e nao alvo inexistente.
      if (artefato === undefined) throw new Error('remocao de perfil sem artefato');
      return removerArtefatoDoPerfil(trx, targetRef, artefato, agora);
  }
}

async function resolverDenuncias(
  trx: DbTransaction,
  origem: OrigemDecidivel,
  targetRef: string,
  decisao: DecisaoDaModeracao,
  motivo: string,
  agora: Instant,
): Promise<{ quantidade: number; decididaEm: Date }> {
  const quando = new Date(agora);
  let r: { rows: { id: string }[] };
  switch (origem) {
    case 'review':
      r = await sql<{ id: string }>`
        UPDATE professional_review_reports d
           SET resolved_at = ${quando},
               resolution = ${decisao},
               resolution_reason = ${motivo}
         WHERE d.resolved_at IS NULL
           AND d.review_id = (SELECT r.id FROM professional_reviews r WHERE r.ref = ${targetRef})
        RETURNING d.id`.execute(trx);
      break;
    case 'conversation':
      r = await sql<{ id: string }>`
        UPDATE conversation_reports d
           SET resolved_at = ${quando},
               resolution = ${decisao},
               resolution_reason = ${motivo}
         WHERE d.resolved_at IS NULL
           AND d.conversation_id = ${targetRef}::uuid
        RETURNING d.id`.execute(trx);
      break;
    case 'profile':
    case 'photo':
    case 'publication': {
      const { tabela, alvo } = denunciasDeConta(origem);
      r = await sql<{ id: string }>`
        UPDATE ${tabela} d
           SET resolved_at = ${quando},
               resolution = ${decisao},
               resolution_reason = ${motivo}
         WHERE d.resolved_at IS NULL
           AND ${alvo} = ${targetRef}
        RETURNING d.id`.execute(trx);
      break;
    }
  }
  return { quantidade: r.rows.length, decididaEm: quando };
}

export function criarFilaDeModeracaoRepository(
  deps: DependenciasDaFilaDeModeracao,
): FilaDeModeracaoRepository {
  const { db } = deps;

  return {
    emTransacao: (trabalho) =>
      db.transaction().execute((trx) => {
        const transacao: TransacaoDaModeracao = {
          itemPorAlvo: (origem, ref) => lerItemTravado(trx, origem, ref),
          removerConteudo: (origem, ref, motivo, agora, artefato) =>
            removerConteudo(trx, origem, ref, motivo, agora, artefato),
          resolverDenuncias: (origem, ref, decisao, motivo, agora) =>
            resolverDenuncias(trx, origem, ref, decisao, motivo, agora),
          registrarNaTrilha: (evento) => deps.trilha.recordIn(trx, evento),
        };
        return trabalho(transacao);
      }),

    async listar(recorte: RecorteDaFila): Promise<PaginaDaFila> {
      const aberta = (recorte.estado ?? 'open') === 'open';
      const estado = aberta ? sql`f.resolved_at IS NULL` : sql`f.resolved_at IS NOT NULL`;
      const origem =
        recorte.origem === undefined ? sql`` : sql`AND f.origin = ${recorte.origem}`;

      const contagem = await sql<{ total: string }>`
        SELECT count(*) AS total FROM (
          SELECT 1
            FROM fila_de_moderacao f
           WHERE ${estado} AND ${DENUNCIANTE_ATIVO} ${origem}
           GROUP BY f.origin, f.target_ref) g`.execute(db);

      const linhas = await sql<LinhaDoItem>`
        SELECT ${COLUNAS}
          FROM fila_de_moderacao f
         WHERE ${estado} AND ${DENUNCIANTE_ATIVO} ${origem}
         GROUP BY f.origin, f.target_ref
         ORDER BY min(f.created_at) ASC, f.target_ref ASC
         LIMIT ${recorte.limit} OFFSET ${(recorte.page - 1) * recorte.limit}`.execute(db);

      const pendentes = await sql<{ total: string }>`
        SELECT count(*) AS total FROM (
          SELECT 1
            FROM fila_de_moderacao f
           WHERE f.resolved_at IS NULL AND ${DENUNCIANTE_ATIVO}
           GROUP BY f.origin, f.target_ref) g`.execute(db);

      return {
        itens: linhas.rows.map(comoItem),
        total: Number(contagem.rows[0]?.total ?? 0),
        pendentes: Number(pendentes.rows[0]?.total ?? 0),
      };
    },

    itemPorAlvo: (origem, ref) => lerItem(db, origem, ref, false),
  };
}
