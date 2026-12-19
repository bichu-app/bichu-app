/**
 * O EXPURGO DE CONTA EM 30 DIAS: o plano, e o critério do que fica.
 *
 * Decisão do cliente de 28/11/2026, literal: "vamos seguir com o desativamente
 * inicial e após 30 dias se o usuário não se manifestar, será deletado
 * definitivamente". Na mesma conversa: apagar tudo, inclusive evento, endereço,
 * denúncias que a pessoa fez e os arquivos de foto; liberar o apelido; a
 * plaquinha cai em 404 porque o pet deixa de existir. E a exceção, também dele:
 * "pode manter a conversa".
 *
 * ## A linha de `users` fica, como lápide
 *
 * `DELETE FROM users` cascatearia por `pets` e `found_reports` até
 * `conversations`, e a conversa é a prova da OUTRA pessoa contra o golpe do
 * falso achador. Então o plano apaga o que é da pessoa tabela por tabela e
 * esvazia a linha de `users` de todo dado pessoal. `deleted_at` continua
 * preenchido: `conta_habilitada()` segue falsa e toda leitura segue escondendo.
 *
 * ## O que FICA, e por quê
 *
 * - **Conversas e mensagens** (`conversations`, `conversation_messages`), com as
 *   fotos das mensagens: decisão de 28/11. Elas continuam escondidas para os dois
 *   lados pela conta desabilitada.
 * - **O pet que sustenta uma conversa** (`pets` referenciado por
 *   `conversations.pet_id`): sem ele a conversa cairia por cascata. Ele fica
 *   ANONIMIZADO (nome trocado por "Pet", sem sinais, notas, microchip, slug,
 *   capa nem fotos) e fora do ar; a plaquinha dele já está revogada.
 * - **O aviso de achado que sustenta uma conversa** (`found_reports`
 *   referenciado por `conversations.found_report_id`), com a foto: é o registro
 *   do caso da outra pessoa. Quando o aviso é da própria conta, saem o nome e o
 *   e-mail de quem achou; `reporter_user_id` fica porque o banco o exige no
 *   aviso avulso, e aponta para a lápide.
 * - **O aceite dos termos** (`terms_acceptances`): prova de qual versão foi
 *   aceita. Fica com o identificador e a versão, sem nada que diga quem era.
 * - **A trilha de auditoria** (`audit.events`): não tem chave para `users`, é
 *   apagada em 24 meses pelo expurgo próprio dela, e é a prova de que o pedido
 *   foi atendido. Este plano não a toca.
 * - **Denúncias que OUTRAS pessoas fizeram** sobre esta conta: ficam, com o
 *   apontador para a conta anulado (`subject_user_id`, `owner_user_id`,
 *   `author_user_id`), como o próprio esquema declara (`ON DELETE SET NULL`).
 *   A imagem denunciada fica no armazenamento, porque a denúncia guarda a chave
 *   dela como prova.
 * - **Imagem que passou a ser de um estabelecimento ou da loja**
 *   (`professional_images`, `professionals`, `store_item_images`): a indicação
 *   aprovada levou a foto para o diretório, e ela deixou de ser da pessoa.
 * - **Foto de pet que foi transferido** para outra conta: a intenção de envio é
 *   desta conta, mas a foto é hoje do pet de outra pessoa.
 *
 * Tudo o mais que aponta para a conta é APAGADO, inclusive as denúncias que ela
 * fez (decisão de 28/11), ou tem o apontador ANULADO onde o registro é de
 * terceiro (estabelecimento que ela cadastrou, verificação que ela revisou,
 * transferência que ela recebeu, notificação que ela causou).
 *
 * ## A simulação lê o MESMO plano
 *
 * Cada passo tem um predicado só, e ele serve às duas formas: `SELECT count(*)`
 * na simulação e `DELETE`/`UPDATE` na execução. Os predicados não dependem da
 * ordem dos passos (o que protege o pet e o aviso é a conversa, e a conversa
 * nunca é apagada), então a contagem da simulação é a da execução, linha a
 * linha direta, sem as cascatas.
 *
 * `tests/integration/expurgo-de-conta-conclui.test.ts` confere que todo
 * `REFERENCES users` do banco está neste plano ou na lista do que fica, e
 * reprova quando nasce tabela nova que ninguém classificou.
 */
import { sql, type RawBuilder } from 'kysely';

import type { Db, DbExecutor } from '../../../../shared/db/pool.js';
import type { Instant, UserId } from '../../../../shared/types/brands.js';
import type {
  ExpurgoDeContaRepository,
  ObjetoDoExpurgo,
  PassoDoExpurgo,
} from '../../ports/expurgo-de-conta.js';

type Predicado = (conta: UserId) => RawBuilder<unknown>;

interface Passo {
  readonly tabela: string;
  readonly rotulo: string;
  readonly onde: Predicado;
  /** Ausente: o passo APAGA. Presente: o passo atualiza com este `SET`. */
  readonly definir?: (conta: UserId, agora: Instant) => RawBuilder<unknown>;
}

const AVISOS_DE_CONVERSA = sql`(SELECT found_report_id FROM conversations WHERE found_report_id IS NOT NULL)`;
const PETS_DE_CONVERSA = sql`(SELECT pet_id FROM conversations WHERE pet_id IS NOT NULL)`;

const petsDa = (c: UserId): RawBuilder<unknown> => sql`(SELECT id FROM pets WHERE owner_user_id = ${c})`;
const tagsDa = (c: UserId): RawBuilder<unknown> =>
  sql`(SELECT t.id FROM pet_tags t JOIN pets p ON p.id = t.pet_id WHERE p.owner_user_id = ${c})`;

/** A intenção de envio que fica: foto do aviso que sustenta conversa, ou foto de pet que é de outra conta. */
const intencaoQueFica = (c: UserId): RawBuilder<unknown> => sql`(
  (found_report_id IS NOT NULL AND found_report_id IN ${AVISOS_DE_CONVERSA})
  OR id IN (SELECT photo_upload_id FROM found_reports
             WHERE photo_upload_id IS NOT NULL AND id IN ${AVISOS_DE_CONVERSA})
  OR id IN (SELECT pp.upload_intent_id FROM pet_photos pp JOIN pets p ON p.id = pp.pet_id
             WHERE p.owner_user_id <> ${c})
)`;

/** Apaga as linhas em que `coluna` é a conta. */
function apagarPor(tabela: string, coluna: string): Passo {
  return {
    tabela,
    rotulo: `${tabela}.${coluna}:apagar`,
    onde: (c) => sql`${sql.ref(coluna)} = ${c}`,
  };
}

/** Anula `coluna` onde ela é a conta: o registro é de outra pessoa e fica. */
function anularEm(tabela: string, coluna: string): Passo {
  return {
    tabela,
    rotulo: `${tabela}.${coluna}:anular`,
    onde: (c) => sql`${sql.ref(coluna)} = ${c}`,
    definir: () => sql`${sql.ref(coluna)} = NULL`,
  };
}

/**
 * O PLANO, na ordem em que executa. A ordem importa para as chaves sem cascata
 * (`pet_photos.upload_intent_id` e `found_reports.tag_id` são `RESTRICT`;
 * `users.handle` não tem `ON DELETE`), e não importa para a contagem.
 */
export const PLANO_DO_EXPURGO: readonly Passo[] = [
  {
    // O apelido de cada pet mora em `handles` (`pets_slug_reivindica_handle`),
    // sem chave para `pets`. Sai ANTES do pet, enquanto o slug ainda diz qual é.
    tabela: 'handles',
    rotulo: 'handles.pet:apagar',
    onde: (c) => sql`kind = 'pet' AND handle IN (SELECT slug FROM pets WHERE owner_user_id = ${c} AND slug IS NOT NULL)`,
  },
  // Os passos até `pets` vêm antes dele porque o pet os levaria por cascata, e
  // a contagem da simulação deixaria de ser a da execução.
  apagarPor('match_candidates', 'decided_by_user_id'),
  { tabela: 'tag_scans', rotulo: 'tag_scans:apagar', onde: (c) => sql`tag_id IN ${tagsDa(c)}` },
  { tabela: 'pet_photos', rotulo: 'pet_photos:apagar', onde: (c) => sql`pet_id IN ${petsDa(c)}` },
  {
    tabela: 'pet_delivery_addresses',
    rotulo: 'pet_delivery_addresses:apagar',
    onde: (c) => sql`pet_id IN ${petsDa(c)}`,
  },
  {
    // Depois de `pet_photos` (`pet_photos.upload_intent_id` é `RESTRICT`).
    tabela: 'upload_intents',
    rotulo: 'upload_intents.user_id:apagar',
    onde: (c) => sql`user_id = ${c} AND NOT ${intencaoQueFica(c)}`,
  },
  {
    tabela: 'found_reports',
    rotulo: 'found_reports:apagar',
    onde: (c) => sql`(reporter_user_id = ${c} OR pet_id IN ${petsDa(c)} OR tag_id IN ${tagsDa(c)})
                     AND id NOT IN ${AVISOS_DE_CONVERSA}`,
  },
  {
    tabela: 'found_reports',
    rotulo: 'found_reports.reporter_user_id:anonimizar',
    onde: (c) => sql`reporter_user_id = ${c} AND id IN ${AVISOS_DE_CONVERSA}`,
    definir: () => sql`finder_display_name = NULL, finder_email = NULL, finder_identity_hash = NULL`,
  },
  apagarPor('lost_cases', 'owner_user_id'),
  apagarPor('collar_tag_requests', 'requested_by'),
  apagarPor('pet_transfers', 'from_user_id'),
  {
    tabela: 'pets',
    rotulo: 'pets.owner_user_id:apagar',
    onde: (c) => sql`owner_user_id = ${c} AND id NOT IN ${PETS_DE_CONVERSA}`,
  },
  {
    tabela: 'pets',
    rotulo: 'pets.owner_user_id:anonimizar',
    onde: (c) => sql`owner_user_id = ${c} AND id IN ${PETS_DE_CONVERSA}`,
    definir: (_c, agora) => sql`name = 'Pet', breed_free_text = NULL, distinctive_marks = NULL,
      care_notes = NULL, care_notes_redactions = '[]'::jsonb, microchip_number = NULL,
      sinpatinhas_id = NULL, birth_date_approx = NULL, public_profile_enabled = false,
      slug = NULL, cover_image_id = NULL, deleted_at = COALESCE(deleted_at, ${new Date(agora)}),
      updated_at = ${new Date(agora)}`,
  },
  apagarPor('catalog_upload_intents', 'user_id'),
  apagarPor('entity_verifications', 'claimant_user_id'),
  apagarPor('network_event_join_requests', 'user_id'),
  // Decisão de 28/11: "Apaga o evento", inclusive o futuro com gente confirmada.
  // O esquema diz `SET NULL` (o encontro sobreviveria órfão); o cliente decidiu
  // o contrário, e este passo é a decisão dele.
  apagarPor('network_events', 'created_by_user_id'),
  apagarPor('directory_suggestions', 'suggested_by_user_id'),
  apagarPor('professional_review_reports', 'reporter_user_id'),
  apagarPor('professional_reviews', 'author_user_id'),
  {
    tabela: 'user_connections',
    rotulo: 'user_connections:apagar',
    onde: (c) => sql`requester_user_id = ${c} OR addressee_user_id = ${c}`,
  },
  {
    tabela: 'user_blocks',
    rotulo: 'user_blocks:apagar',
    onde: (c) => sql`blocker_user_id = ${c} OR blocked_user_id = ${c}`,
  },
  apagarPor('profile_reports', 'reporter_user_id'),
  apagarPor('photo_reports', 'reporter_user_id'),
  apagarPor('publication_reports', 'reporter_user_id'),
  apagarPor('user_showcase_images', 'user_id'),
  apagarPor('publication_likes', 'user_id'),
  apagarPor('publication_comments', 'author_user_id'),
  apagarPor('user_publications', 'author_user_id'),
  apagarPor('connection_invites', 'owner_user_id'),
  apagarPor('help_requests', 'author_user_id'),
  apagarPor('notification_items', 'recipient_user_id'),
  apagarPor('notification_counter_state', 'user_id'),
  apagarPor('conversation_list_views', 'user_id'),
  apagarPor('section_list_views', 'user_id'),
  apagarPor('alert_recipients', 'user_id'),
  apagarPor('user_devices', 'user_id'),
  apagarPor('user_reference_locations', 'user_id'),
  apagarPor('user_delivery_addresses', 'user_id'),
  apagarPor('passkey_credentials', 'user_id'),
  apagarPor('passkey_challenges', 'user_id'),
  apagarPor('refresh_tokens', 'user_id'),
  apagarPor('reauth_tokens', 'user_id'),
  apagarPor('verification_tokens', 'user_id'),
  apagarPor('user_identities', 'user_id'),
  apagarPor('user_roles', 'user_id'),
  {
    // Sem chave estrangeira: a coluna guarda o id da conta como texto, e a
    // resposta guardada pode ter dado dela.
    tabela: 'idempotency_keys',
    rotulo: 'idempotency_keys.user_or_token_ref:apagar',
    onde: (c) => sql`user_or_token_ref = ${c}::text`,
  },
  anularEm('professionals', 'created_by_user_id'),
  anularEm('professionals', 'claimed_by_user_id'),
  anularEm('entity_verifications', 'reviewed_by_user_id'),
  anularEm('pet_transfers', 'to_user_id'),
  anularEm('notification_items', 'author_user_id'),
  anularEm('profile_reports', 'subject_user_id'),
  anularEm('photo_reports', 'owner_user_id'),
  anularEm('publication_reports', 'author_user_id'),
  {
    // A LÁPIDE. O e-mail é `NOT NULL` e vira um endereço que não entrega
    // (`.invalid` é reservado) e que só repete o identificador interno.
    tabela: 'users',
    rotulo: 'users:lapide',
    onde: (c) => sql`id = ${c}`,
    definir: (_c, agora) => sql`email = 'expurgada-' || id::text || '@expurgo.invalid',
      pending_email = NULL, email_verified_at = NULL, email_deliverable = false,
      display_name = NULL, birth_date = NULL, handle = NULL, public_profile_enabled = false,
      phone_e164 = NULL, phone_verified_at = NULL, reference_postal_code = NULL,
      reference_neighborhood = NULL, reference_city = NULL, reference_state = NULL,
      photo_image_id = NULL, purged_at = ${new Date(agora)}, updated_at = ${new Date(agora)}`,
  },
  // Depois da lápide, que soltou `users.handle`. Apagar a linha (e não anular
  // `user_id`) é o que LIBERA o apelido: decisão de 28/11, "liberar o apelido
  // para novo registro". Anular dispararia `handles_orfao_reservado`.
  apagarPor('handles', 'user_id'),
];

/**
 * As tabelas e colunas que apontam para `users` e que o plano deixa como estão,
 * de propósito. O teste de integração soma esta lista ao plano e exige que a
 * união cubra todo `REFERENCES users` do banco.
 */
export const O_QUE_FICA: readonly string[] = [
  'conversations.tutor_user_id',
  'conversations.finder_user_id',
  'conversation_messages.sender_user_id',
  'terms_acceptances.user_id',
  // Só as linhas protegidas sobrevivem ao plano, e elas ficam apontando para a lápide.
  'pets.owner_user_id',
  'found_reports.reporter_user_id',
  'upload_intents.user_id',
];

/** As imagens de catálogo que são da conta e saem com ela. */
function imagensDa(c: UserId): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    SELECT img.id FROM (
      SELECT photo_image_id AS id FROM users WHERE id = ${c} AND photo_image_id IS NOT NULL
      UNION SELECT image_id FROM user_showcase_images WHERE user_id = ${c}
      UNION SELECT image_id FROM user_publications WHERE author_user_id = ${c} AND image_id IS NOT NULL
      UNION SELECT cover_image_id FROM pets WHERE owner_user_id = ${c} AND cover_image_id IS NOT NULL
      UNION SELECT i.image_id FROM network_event_images i
              JOIN network_events e ON e.id = i.event_id WHERE e.created_by_user_id = ${c}
      UNION SELECT logo_image_id FROM directory_suggestions
             WHERE suggested_by_user_id = ${c} AND logo_image_id IS NOT NULL
      UNION SELECT i.image_id FROM directory_suggestion_images i
              JOIN directory_suggestions s ON s.id = i.suggestion_id WHERE s.suggested_by_user_id = ${c}
    ) img
    WHERE NOT EXISTS (SELECT 1 FROM professional_images x WHERE x.image_id = img.id)
      AND NOT EXISTS (SELECT 1 FROM professionals x WHERE x.logo_image_id = img.id OR x.photo_image_id = img.id)
      AND NOT EXISTS (SELECT 1 FROM store_item_images x WHERE x.image_id = img.id)
      AND NOT EXISTS (SELECT 1 FROM photo_reports x WHERE x.image_id = img.id)`;
}

const ROTULO_DAS_IMAGENS = 'catalog_images:apagar';

async function contarPasso(db: DbExecutor, passo: Passo, conta: UserId): Promise<number> {
  const r = await sql<{ n: number }>`SELECT count(*)::int AS n FROM ${sql.table(passo.tabela)}
    WHERE ${passo.onde(conta)}`.execute(db);
  return r.rows[0]?.n ?? 0;
}

async function executarPasso(
  db: DbExecutor,
  passo: Passo,
  conta: UserId,
  agora: Instant,
): Promise<number> {
  const r =
    passo.definir === undefined
      ? await sql`DELETE FROM ${sql.table(passo.tabela)} WHERE ${passo.onde(conta)}`.execute(db)
      : await sql`UPDATE ${sql.table(passo.tabela)} SET ${passo.definir(conta, agora)}
          WHERE ${passo.onde(conta)}`.execute(db);
  return Number(r.numAffectedRows ?? 0n);
}

export function criarExpurgoDeConta(db: Db): ExpurgoDeContaRepository {
  return {
    async candidatas(corte, limite) {
      const linhas = await db
        .selectFrom('users')
        .select('id')
        .where('status', '=', 'deletion_requested')
        .where('deleted_at', 'is not', null)
        .where('deletion_requested_at', '<=', new Date(corte))
        .where('purged_at', 'is', null)
        .orderBy('deletion_requested_at', 'asc')
        .limit(limite)
        .execute();
      return linhas.map((l) => l.id as UserId);
    },

    async objetos(conta) {
      const r = await sql<{ classe: 'privado' | 'publico'; chave: string }>`
        WITH imagens AS (${imagensDa(conta)})
        SELECT 'privado' AS classe, object_key AS chave FROM upload_intents
         WHERE user_id = ${conta} AND NOT ${intencaoQueFica(conta)}
        UNION SELECT 'privado', sanitized_key FROM upload_intents
         WHERE user_id = ${conta} AND sanitized_key IS NOT NULL AND NOT ${intencaoQueFica(conta)}
        UNION SELECT 'privado', original_key FROM pet_photos WHERE pet_id IN ${petsDa(conta)}
        UNION SELECT 'publico', thumb_key FROM pet_photos WHERE pet_id IN ${petsDa(conta)} AND thumb_key IS NOT NULL
        UNION SELECT 'publico', card_key FROM pet_photos WHERE pet_id IN ${petsDa(conta)} AND card_key IS NOT NULL
        UNION SELECT 'publico', public_key FROM catalog_images
         WHERE id IN (SELECT id FROM imagens) AND public_key IS NOT NULL
        UNION SELECT 'publico', thumb_key FROM catalog_images
         WHERE id IN (SELECT id FROM imagens) AND thumb_key IS NOT NULL
        UNION SELECT 'publico', banner_key FROM catalog_images
         WHERE id IN (SELECT id FROM imagens) AND banner_key IS NOT NULL
        UNION SELECT 'privado', u.object_key FROM catalog_upload_intents u
         WHERE u.user_id = ${conta}
           AND NOT EXISTS (SELECT 1 FROM catalog_images ci
                            WHERE ci.upload_intent_id = u.id AND ci.id NOT IN (SELECT id FROM imagens))
        ORDER BY 1, 2`.execute(db);
      return r.rows.map((l): ObjetoDoExpurgo => ({ classe: l.classe, chave: l.chave }));
    },

    async simular(conta) {
      const passos: PassoDoExpurgo[] = [];
      for (const passo of PLANO_DO_EXPURGO) {
        passos.push({ passo: passo.rotulo, linhas: await contarPasso(db, passo, conta) });
      }
      const imagens = await imagensDa(conta).execute(db);
      passos.push({ passo: ROTULO_DAS_IMAGENS, linhas: imagens.rows.length });
      return passos;
    },

    async executar(conta, corte, agora) {
      return db.transaction().execute(async (trx) => {
        const alvo = await sql<{ id: string }>`SELECT id FROM users
          WHERE id = ${conta} AND status = 'deletion_requested' AND deleted_at IS NOT NULL
            AND deletion_requested_at <= ${new Date(corte)} AND purged_at IS NULL
          FOR UPDATE`.execute(trx);
        if (alvo.rows.length === 0) return undefined;

        // Lidas ANTES: os passos apagam as linhas que dizem quais imagens são dela.
        const imagens = (await imagensDa(conta).execute(trx)).rows.map((l) => l.id);

        const passos: PassoDoExpurgo[] = [];
        for (const passo of PLANO_DO_EXPURGO) {
          passos.push({ passo: passo.rotulo, linhas: await executarPasso(trx, passo, conta, agora) });
        }

        const apagadas =
          imagens.length === 0
            ? 0
            : Number(
                (await sql`DELETE FROM catalog_images WHERE id = ANY(${imagens}::uuid[])`.execute(trx))
                  .numAffectedRows ?? 0n,
              );
        passos.push({ passo: ROTULO_DAS_IMAGENS, linhas: apagadas });
        return passos;
      });
    },
  };
}
