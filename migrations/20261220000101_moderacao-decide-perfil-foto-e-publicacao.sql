-- O PAINEL DECIDE AS DENUNCIAS DE PERFIL, DE FOTO E DE PUBLICACAO (decisao do
-- cliente de 19/12/2026, itens 3, 4 e 7 da revisao do backoffice).
--
-- Ate aqui a fila listava as cinco origens e decidia duas (`review` e
-- `conversation`); as outras tres respondiam `400 origin_not_supported`. A
-- decisao nova espelha as duas que existem: remover tira o conteudo do ar pelo
-- MESMO caminho que o produto ja usa para tira-lo, e as leituras ja filtram;
-- descartar fecha a denuncia sem tocar o conteudo. Nada e apagado de verdade.
--
-- ## O que "remover" faz, por origem
--
--   * `publication` -- `user_publications.deleted_at`, a mesma exclusao logica
--     que o autor usa para apagar a propria publicacao, e que toda leitura do
--     Mural ja filtra. A coluna NOVA `moderation_reason` guarda o motivo na
--     propria linha, como `professional_reviews.moderation_reason` e
--     `conversations.moderation_reason` ja guardam, e e ela que separa "o
--     autor apagou" de "a moderacao tirou do ar".
--   * `photo` -- `catalog_images.status = 'rejected'`, o mesmo estado que a
--     esteira de imagem grava quando recusa um envio. Toda leitura de imagem
--     serve so `status = 'ready'`, entao a foto sai de todas as superficies de
--     uma vez. `rejection_reason` recebe um texto fixo para a tela do dono (e
--     o contrato que diz que esse campo e "texto pronto para a tela"); o
--     motivo do moderador fica na denuncia e na trilha, e nao chega ao dono.
--   * `profile` -- remove UM artefato, escolhido por quem modera: o nome de
--     exibicao, o apelido ou a foto do perfil. E o que `reportUserProfile`
--     declara desde 18/10 ("remove o artefato ofensivo, um de cada vez, com
--     motivo obrigatorio, nunca a conta"), e o produto NAO TEM suspensao de
--     conta: nada aqui desabilita, suspende ou marca a pessoa. O nome vira
--     nulo (o estado que o app ja trata como campo pendente), o apelido vira
--     `reservado` (o mesmo passo da troca de apelido, que nao devolve o nome
--     ao pool) e a foto segue o caminho da origem `photo`.
--
-- Nenhuma das tres precisa de coluna nova alem de
-- `user_publications.moderation_reason`: as outras duas ja tem onde gravar.
--
-- ## A visao `fila_de_moderacao`
--
-- `CREATE OR REPLACE`, as dezessete colunas na mesma ordem e com os mesmos
-- tipos, e UMA coluna nova no fim (`target_photo_key`), que e a unica mudanca
-- de forma que `REPLACE` aceita. O que muda dentro das pernas:
--
--   1. o rotulo da conversa entre conexoes ganha o acento (item 7);
--   2. `target_photo_key`: a chave da derivada publica da foto denunciada na
--      perna `photo`, e da foto PRONTA do perfil na perna `profile`. E por
--      ela que o painel mostra a foto a quem modera (item 4), pela mesma
--      montagem `MEDIA_PUBLIC_BASE_URL` + chave de todas as outras imagens do
--      painel. Nenhum balde muda de visibilidade: a derivada ja e publica
--      (ADR-0007) e ja foi servida a quem denunciou;
--   3. `target_removed` passa a ler o ALVO nas pernas `photo` e `publication`
--      (imagem fora de `ready`, publicacao com `deleted_at`), e nao so a
--      decisao: publicacao que o autor apagou ja esta fora do ar, e o painel
--      deixa de oferecer "remover" sobre ela;
--   4. o `target_body` do perfil passa a ser o nome e o `@`: quem decide qual
--      artefato remover precisa ler os dois;
--   5. `target_subject` das tres pernas de conta deixa de ser nulo para conta
--      VIVA sem nome de exibicao. Nulo continua significando conta expurgada,
--      que a API escreve como "Conta excluída"; sem esta mudanca, remover o
--      nome de alguem faria a fila chama-lo de conta excluida.

-- Up Migration

ALTER TABLE user_publications
  ADD COLUMN moderation_reason text
    CONSTRAINT user_publications_motivo_da_moderacao_tamanho
    CHECK (moderation_reason IS NULL OR char_length(moderation_reason) BETWEEN 3 AND 500),
  ADD CONSTRAINT user_publications_motivo_da_moderacao_exige_exclusao
    CHECK (moderation_reason IS NULL OR deleted_at IS NOT NULL);

COMMENT ON COLUMN user_publications.moderation_reason IS
  'O motivo de quem moderou, quando a publicacao saiu do ar pela fila do painel (removeAdminModerationContent, origem publication, decisao do cliente de 19/12/2026). A remocao e a MESMA exclusao logica do autor (deleted_at), e esta coluna e o que separa as duas. 3 a 500, o mesmo par de professional_reviews.moderation_reason. Nunca sai em resposta do app.';

CREATE OR REPLACE VIEW fila_de_moderacao AS
  SELECT 'review'::text                                     AS origin,
         r.ref::text                                        AS target_ref,
         d.id                                               AS report_id,
         d.reason::text                                     AS reason,
         d.detail                                           AS detail,
         d.repeat_count                                     AS repeat_count,
         d.created_at                                       AS created_at,
         d.last_reported_at                                 AS last_reported_at,
         d.resolved_at                                      AS resolved_at,
         d.resolution                                       AS resolution,
         d.resolution_reason                                AS resolution_reason,
         denuncia_de_avaliacao_com_denunciante_ativo(d.id)  AS reporter_active,
         (r.status <> 'published')                          AS target_removed,
         r.rating                                           AS target_rating,
         r.body                                             AS target_body,
         p.display_name::text                               AS target_subject,
         denunciante_ordena_a_fila(d.reporter_user_id)      AS reporter_weighs,
         NULL::text                                         AS target_photo_key
    FROM professional_review_reports d
    JOIN professional_reviews r ON r.id = d.review_id
    JOIN professionals        p ON p.id = r.professional_id

  UNION ALL

  SELECT 'conversation'::text,
         c.id::text,
         d.id,
         d.reason::text,
         d.detail,
         d.repeat_count,
         d.created_at,
         d.last_reported_at,
         d.resolved_at,
         d.resolution,
         d.resolution_reason,
         denuncia_de_conversa_com_denunciante_ativo(d.id),
         (c.moderation_removed_at IS NOT NULL),
         NULL::integer,
         NULL::text,
         -- Conversa entre conexoes (20261218000001) nao tem pet: o assunto
         -- da linha no painel cai para um rotulo, e nunca para o nome de
         -- uma das duas pessoas. Com acento desde 20261220000101.
         coalesce(pet.name::text, 'Conversa entre conexões'),
         -- `false`, E NAO A FUNCAO: `conversation_reports` nao tem coluna de
         -- denunciante (ver 20261018000032).
         false,
         NULL::text
    FROM conversation_reports d
    JOIN conversations c   ON c.id   = d.conversation_id
    LEFT JOIN pets     pet ON pet.id = c.pet_id

  UNION ALL

  SELECT 'profile'::text,
         d.subject_ref,
         d.id, d.reason::text, d.detail, d.repeat_count,
         d.created_at, d.last_reported_at, d.resolved_at,
         d.resolution, d.resolution_reason,
         denuncia_de_perfil_com_denunciante_ativo(d.id),
         (d.resolution = 'content_removed'),
         NULL::integer,
         -- Os dois artefatos de texto, lado a lado: quem decide qual remover
         -- precisa ler os dois. Nulo quando a conta nao existe mais.
         nullif(concat_ws(' · ', u.display_name::text, '@' || u.handle::text), ''),
         CASE WHEN u.id IS NULL THEN NULL
              ELSE coalesce(u.display_name::text, '@' || u.handle::text, 'Sem nome de exibição')
         END,
         denunciante_ordena_a_fila(d.reporter_user_id),
         foto.public_key
    FROM profile_reports d
    LEFT JOIN users          u    ON u.id = d.subject_user_id
    LEFT JOIN catalog_images foto ON foto.id = u.photo_image_id
                                 AND foto.status = 'ready'

  UNION ALL

  SELECT 'photo'::text,
         d.image_public_key,
         d.id, d.reason::text, d.detail, d.repeat_count,
         d.created_at, d.last_reported_at, d.resolved_at,
         d.resolution, d.resolution_reason,
         denuncia_de_foto_com_denunciante_ativo(d.id),
         (d.image_id IS NULL
          OR img.status IS DISTINCT FROM 'ready'
          OR d.resolution = 'content_removed'),
         NULL::integer,
         d.image_public_key,
         CASE WHEN u.id IS NULL THEN NULL
              ELSE coalesce(u.display_name::text, '@' || u.handle::text, 'Sem nome de exibição')
         END,
         denunciante_ordena_a_fila(d.reporter_user_id),
         -- A COPIA que a denuncia guardou: e a imagem que quem denunciou viu.
         d.image_public_key
    FROM photo_reports d
    LEFT JOIN users          u   ON u.id   = d.owner_user_id
    LEFT JOIN catalog_images img ON img.id = d.image_id

  UNION ALL

  SELECT 'publication'::text,
         d.publication_ref,
         d.id, d.reason::text, d.detail, d.repeat_count,
         d.created_at, d.last_reported_at, d.resolved_at,
         d.resolution, d.resolution_reason,
         denuncia_de_publicacao_com_denunciante_ativo(d.id),
         (d.publication_id IS NULL
          OR pub.deleted_at IS NOT NULL
          OR d.resolution = 'content_removed'),
         NULL::integer,
         d.publication_body,
         CASE WHEN u.id IS NULL THEN NULL
              ELSE coalesce(u.display_name::text, '@' || u.handle::text, 'Sem nome de exibição')
         END,
         denunciante_ordena_a_fila(d.reporter_user_id),
         NULL::text
    FROM publication_reports d
    LEFT JOIN users             u   ON u.id   = d.author_user_id
    LEFT JOIN user_publications pub ON pub.id = d.publication_id;

COMMENT ON COLUMN fila_de_moderacao.target_photo_key IS
  'A chave da derivada PUBLICA da foto que quem modera precisa ver: a foto denunciada na perna photo (a copia guardada na denuncia) e a foto pronta do perfil na perna profile. Nula nas outras. O painel monta a URL com MEDIA_PUBLIC_BASE_URL, como toda imagem que ele mostra; nenhum balde muda de visibilidade. Decisao do cliente de 19/12/2026 (item 4).';

-- Down Migration

-- Descer com publicacao removida pela moderacao apagaria o motivo gravado na
-- linha dela. A forma e a da `20261018000009`: a descida reprova em voz alta em
-- vez de descartar o juizo de uma pessoa em silencio.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM user_publications WHERE moderation_reason IS NOT NULL) THEN
    RAISE EXCEPTION
      'ha publicacao removida pela moderacao: reverter apagaria o motivo gravado na linha dela. Exporte antes, e a decisao nao e de quem roda o comando.';
  END IF;
END
$$;

-- `DROP` e `CREATE`, e nao `REPLACE`: `REPLACE` nao remove coluna, e
-- `target_photo_key` tem de sair. A definicao abaixo e a da `20261218000001`.
DROP VIEW IF EXISTS fila_de_moderacao;

CREATE VIEW fila_de_moderacao AS
  SELECT 'review'::text                                     AS origin,
         r.ref::text                                        AS target_ref,
         d.id                                               AS report_id,
         d.reason::text                                     AS reason,
         d.detail                                           AS detail,
         d.repeat_count                                     AS repeat_count,
         d.created_at                                       AS created_at,
         d.last_reported_at                                 AS last_reported_at,
         d.resolved_at                                      AS resolved_at,
         d.resolution                                       AS resolution,
         d.resolution_reason                                AS resolution_reason,
         denuncia_de_avaliacao_com_denunciante_ativo(d.id)  AS reporter_active,
         (r.status <> 'published')                          AS target_removed,
         r.rating                                           AS target_rating,
         r.body                                             AS target_body,
         p.display_name::text                               AS target_subject,
         denunciante_ordena_a_fila(d.reporter_user_id)      AS reporter_weighs
    FROM professional_review_reports d
    JOIN professional_reviews r ON r.id = d.review_id
    JOIN professionals        p ON p.id = r.professional_id

  UNION ALL

  SELECT 'conversation'::text,
         c.id::text,
         d.id,
         d.reason::text,
         d.detail,
         d.repeat_count,
         d.created_at,
         d.last_reported_at,
         d.resolved_at,
         d.resolution,
         d.resolution_reason,
         denuncia_de_conversa_com_denunciante_ativo(d.id),
         (c.moderation_removed_at IS NOT NULL),
         NULL::integer,
         NULL::text,
         coalesce(pet.name::text, 'Conversa entre conexoes'),
         false
    FROM conversation_reports d
    JOIN conversations c   ON c.id   = d.conversation_id
    LEFT JOIN pets     pet ON pet.id = c.pet_id

  UNION ALL

  SELECT 'profile'::text,
         d.subject_ref,
         d.id, d.reason::text, d.detail, d.repeat_count,
         d.created_at, d.last_reported_at, d.resolved_at,
         d.resolution, d.resolution_reason,
         denuncia_de_perfil_com_denunciante_ativo(d.id),
         (d.resolution = 'content_removed'),
         NULL::integer,
         u.display_name::text,
         u.display_name::text,
         denunciante_ordena_a_fila(d.reporter_user_id)
    FROM profile_reports d
    LEFT JOIN users u ON u.id = d.subject_user_id

  UNION ALL

  SELECT 'photo'::text,
         d.image_public_key,
         d.id, d.reason::text, d.detail, d.repeat_count,
         d.created_at, d.last_reported_at, d.resolved_at,
         d.resolution, d.resolution_reason,
         denuncia_de_foto_com_denunciante_ativo(d.id),
         (d.image_id IS NULL OR d.resolution = 'content_removed'),
         NULL::integer,
         d.image_public_key,
         u.display_name::text,
         denunciante_ordena_a_fila(d.reporter_user_id)
    FROM photo_reports d
    LEFT JOIN users u ON u.id = d.owner_user_id

  UNION ALL

  SELECT 'publication'::text,
         d.publication_ref,
         d.id, d.reason::text, d.detail, d.repeat_count,
         d.created_at, d.last_reported_at, d.resolved_at,
         d.resolution, d.resolution_reason,
         denuncia_de_publicacao_com_denunciante_ativo(d.id),
         (d.resolution = 'content_removed'),
         NULL::integer,
         d.publication_body,
         u.display_name::text,
         denunciante_ordena_a_fila(d.reporter_user_id)
    FROM publication_reports d
    LEFT JOIN users u ON u.id = d.author_user_id;

COMMENT ON VIEW fila_de_moderacao IS
  'A FILA DE MODERACAO do painel, uma linha por denuncia, juntando as cinco origens por UNION ALL (20261018000009, 20261018000032). A visao nao agrega de proposito; a agregacao por alvo mora na consulta, com GROUP BY (origin, target_ref). target_body e target_rating saem NULOS na perna da conversa porque a conversa e privada entre duas pessoas e nada neste produto autoriza o administrador a le-la.';

COMMENT ON COLUMN fila_de_moderacao.reporter_weighs IS
  'Esta denuncia PESA na ordem da fila? Sai de denunciante_ordena_a_fila(reporter_user_id) em QUATRO pernas e e `false` fixo na perna da conversa, que nao tem coluna de denunciante -- o achador pode nao ter conta. NAO e filtro: a denuncia que nao pesa ENTRA na fila igual, porque descartar seria julgar sem olhar. Quem filtra e reporter_active.';

ALTER TABLE user_publications
  DROP CONSTRAINT IF EXISTS user_publications_motivo_da_moderacao_exige_exclusao,
  DROP COLUMN IF EXISTS moderation_reason;
