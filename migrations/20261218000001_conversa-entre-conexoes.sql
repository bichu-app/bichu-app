-- A CONVERSA ENTRE CONEXOES (decisao do cliente de 06/12/2026, construida em
-- 18/12/2026). Ver `adr/ADR-0035-conversa-entre-conexoes.md`.
--
-- ## O que mudou na decisao
--
-- A `20260922000012` fez `found_report_id NOT NULL UNIQUE` e escreveu o porque:
-- a conversa nasce de um aviso "e de nada mais", e isso eliminava "por
-- construcao a classe inteira de abrir conversa com um tutor qualquer". Em
-- 06/12/2026 o cliente decidiu que pessoas CONECTADAS conversam pela
-- plataforma, e o site ja anuncia isso. A classe que a decisao original
-- eliminava continua eliminada: a conversa nova nao e "com qualquer um", e com
-- quem ja e conexao ACEITA, e o recorte mora na clausula `WHERE` do `INSERT`
-- (ADR-0021), nao num `if` de borda.
--
-- ## Por que a MESMA tabela, e nao uma segunda
--
-- Tudo o que as duas conversas tem em comum ja esta pendurado em
-- `conversations.id`: as mensagens e a redacao delas, a leitura por lado
-- (`conversation_reads`), o contador do sino, o bloqueio por lado
-- (`blocked_by_role`), a denuncia por lado (`conversation_reports`), a fila do
-- painel (`fila_de_moderacao`), a remocao por moderacao e a retencao para
-- revisao. Uma segunda tabela duplicaria cada uma dessas pecas ou as
-- obrigaria a um `UNION` em toda leitura -- e a primeira copia que esquecesse
-- uma regra (bloqueio, conta desabilitada) seria o vazamento. A lista do app e
-- UMA, ordenada pela ultima mensagem, e a mesma consulta serve as duas.
--
-- ## `origin`, e o CHECK que exige exatamente uma origem
--
-- `found_report_id` e `pet_id` deixam de ser `NOT NULL`, e quem passa a dizer
-- se eles sao exigidos e `origin`:
--
--   * `found_report` -- aviso e pet obrigatorios, como sempre. O `DEFAULT` e
--     este valor, e e de proposito: os caminhos que ja inserem conversa
--     (`abrirPorAviso` e as massas de teste) continuam valendo sem mudar uma
--     linha, e um `INSERT` de conexao que esquecesse `origin` cairia aqui e
--     seria RECUSADO pelo CHECK (sem aviso), em vez de nascer meio-achado.
--   * `connection` -- sem aviso, sem pet e sem caso. Os dois lados TEM conta.
--
-- ## Os dois lados, e por que eles continuam se chamando tutor e finder
--
-- A conversa tem dois lados humanos e o banco ja os nomeia: `tutor_user_id` e
-- `finder_user_id`, e o PAPEL (`tutor` / `finder`) e a chave de
-- `conversation_reads`, de `blocked_by_role`, de `sender_role` e de
-- `conversation_reports.reporter_role`. Renomear seria reescrever cinco
-- tabelas e o contrato (`viewer_role`, `participants[].role`) por um nome. Na
-- conversa de conexao os dois valores sao POSICOES, e o contrato diz isso em
-- `Conversation.origin`: a tela le o papel so para saber qual lado e o seu.
--
-- **A posicao e o PAR ORDENADO**: `tutor_user_id` e o menor dos dois ids e
-- `finder_user_id` o maior (`CHECK` abaixo). E isso que torna a unicidade do par
-- um indice comum sobre duas colunas, sem expressao: os dois lados abrindo ao
-- mesmo tempo produzem a MESMA linha, e o segundo `INSERT` cai no
-- `ON CONFLICT`. Quem abriu primeiro nao fica gravado como "dono": a conversa
-- e dos dois, e a trilha (`conversation.opened`) guarda quem abriu.
--
-- ## O que NAO foi preciso mudar, e por que
--
-- `finder_user_id` continua `ON DELETE SET NULL` e `tutor_user_id` continua
-- `ON DELETE CASCADE`. O CHECK abaixo NAO exige `finder_user_id` preenchido na
-- conversa de conexao, porque o `SET NULL` de um `DELETE FROM users` seria
-- recusado (23514) e o apagamento da conta reprovaria por causa de uma
-- conversa. A exclusao que o produto executa hoje e a LOGICA
-- (`users.deleted_at`, `conta_habilitada`), e com ela a conversa de conexao se
-- comporta como a do achado: trava e despersonaliza. O apagamento definitivo
-- de 30 dias ainda nao corta as cascatas da conversa (memoria da decisao de
-- 28/11/2026, sub-decisao 7), e esta migracao nao muda isso.
--
-- A fila do painel (`fila_de_moderacao`) juntava `pets` com `JOIN` interno na
-- perna da conversa: a denuncia de uma conversa de conexao SUMIRIA da fila,
-- calada. A visao e recriada com `LEFT JOIN`, as dezessete colunas na mesma
-- ordem e com os mesmos tipos (`CREATE OR REPLACE`), e so essa perna muda.

-- Up Migration

ALTER TABLE conversations
  ADD COLUMN origin text NOT NULL DEFAULT 'found_report'
    CONSTRAINT conversations_origin_conhecida
    CHECK (origin IN ('found_report', 'connection'));

ALTER TABLE conversations ALTER COLUMN found_report_id DROP NOT NULL;
ALTER TABLE conversations ALTER COLUMN pet_id DROP NOT NULL;

-- Exatamente uma origem, e cada uma com o que ela exige.
ALTER TABLE conversations
  ADD CONSTRAINT conversations_uma_origem
    CHECK (
      (origin = 'found_report'
        AND found_report_id IS NOT NULL
        AND pet_id IS NOT NULL)
      OR
      (origin = 'connection'
        AND found_report_id IS NULL
        AND pet_id IS NULL
        AND case_id IS NULL
        AND (finder_user_id IS NULL OR tutor_user_id < finder_user_id))
    );

-- Uma conversa por PAR de pessoas, na conversa de conexao. Parcial porque a do
-- achado admite varias entre as mesmas duas contas (um aviso, uma conversa).
CREATE UNIQUE INDEX conversations_uma_por_par_de_conexao
  ON conversations (tutor_user_id, finder_user_id)
  WHERE origin = 'connection';

COMMENT ON COLUMN conversations.origin IS
  'De onde a conversa nasceu: found_report (o aviso de quem achou o pet; aviso e pet obrigatorios) ou connection (aberta por uma das duas pessoas de uma conexao aceita, decisao do cliente de 06/12/2026; sem aviso, sem pet, sem caso). Na de conexao tutor_user_id e finder_user_id sao POSICOES do par ordenado (menor id, maior id), e nao papeis de produto.';
COMMENT ON COLUMN conversations.found_report_id IS
  'O aviso que abriu a conversa do ACHADO. UNIQUE: o reenvio da fila offline encontra a que existe em vez de criar a segunda. Nulo, e so entao, na conversa de conexao (origin = connection).';
COMMENT ON INDEX conversations_uma_por_par_de_conexao IS
  'Uma conversa de conexao por par de pessoas. O par e ORDENADO pelo CHECK conversations_uma_origem, entao os dois lados abrindo ao mesmo tempo caem na mesma linha.';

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
         -- Conversa entre conexoes (20261218000001) nao tem pet: o assunto
         -- da linha no painel cai para um rotulo, e nunca para o nome de
         -- uma das duas pessoas -- quem modera le a conversa, nao o perfil.
         coalesce(pet.name::text, 'Conversa entre conexoes'),
         -- `false`, E NAO A FUNCAO, e a decisao e desta uniao e nao herdada.
         --
         -- `conversation_reports` NAO TEM coluna de denunciante: quem avisa de
         -- um achado pode nao ter conta, e nao ha a quem perguntar se a
         -- denuncia pesa. A alternativa -- resolver o papel em conta, como a
         -- perna da avaliacao faz -- faria o achador ANONIMO nunca pesar, e
         -- isso e pior do que nenhuma das duas origens antigas pesar: trataria
         -- a falta de conta como sinal de abuso, quando o produto inteiro
         -- existe para aceitar quem avisa sem conta.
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

-- Down Migration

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
         pet.name::text,
         -- `false`, E NAO A FUNCAO, e a decisao e desta uniao e nao herdada.
         --
         -- `conversation_reports` NAO TEM coluna de denunciante: quem avisa de
         -- um achado pode nao ter conta, e nao ha a quem perguntar se a
         -- denuncia pesa. A alternativa -- resolver o papel em conta, como a
         -- perna da avaliacao faz -- faria o achador ANONIMO nunca pesar, e
         -- isso e pior do que nenhuma das duas origens antigas pesar: trataria
         -- a falta de conta como sinal de abuso, quando o produto inteiro
         -- existe para aceitar quem avisa sem conta.
         false
    FROM conversation_reports d
    JOIN conversations c   ON c.id   = d.conversation_id
    JOIN pets          pet ON pet.id = c.pet_id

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

DROP INDEX IF EXISTS conversations_uma_por_par_de_conexao;
-- A conversa de conexao nao cabe no esquema anterior (sem aviso e sem pet).
-- Descer apaga as conversas de conexao, e com elas as mensagens, as leituras
-- e as denuncias, pela cascata de `conversations.id`.
DELETE FROM conversations WHERE origin = 'connection';
ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_uma_origem;
ALTER TABLE conversations ALTER COLUMN pet_id SET NOT NULL;
ALTER TABLE conversations ALTER COLUMN found_report_id SET NOT NULL;
ALTER TABLE conversations DROP COLUMN origin;
COMMENT ON COLUMN conversations.found_report_id IS
  'A conversa nasce de um aviso e so dele. UNIQUE: o reenvio da fila offline encontra a que existe em vez de criar a segunda.';
