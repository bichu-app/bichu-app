-- AS ATIVIDADES DA INDICACAO (pedido do cliente, 30/12/2026, cartao PERTO do
-- Trello): a tela "Indicar um lugar/profissional" deixava escolher UMA
-- atividade, e um lugar pode ter mais de uma -- veterinario E banho e tosa.
--
-- ## O DIRETORIO JA TEM A LISTA; A FILA NAO TINHA
--
-- `professionals.kinds` e lista desde a `20261020000015` (decisao do cliente de
-- 21/10/2026), com teto 10 desde a `20261029000002`. A fila de indicacao ficou
-- com `kind text`, um valor so, e a aprovacao criava a entrada com
-- `kinds: [indicacao.kind]`. Esta migracao da a fila a MESMA forma da entrada:
-- **mesmo nome de coluna, mesmo tipo, mesma lista fechada, mesmo teto**. Uma
-- segunda convencao para o mesmo conceito e a que diverge.
--
-- ## `kind` FICA, e passa a ser a PRIMEIRA de `kinds`
--
-- Diferente da `20261020000015`, que trocou `professionals.kind` por `kinds`,
-- aqui `kind` NAO sai. Dois motivos, e o segundo manda:
--
-- 1. o contrato continua publicando `kind` em `MyDirectorySuggestion` e em
--    `AdminDirectorySuggestion`, para o APK publicado (1.0.4) e para o painel
--    ja carregado no navegador. O valor e a primeira atividade, e a coluna o
--    guarda de graca;
-- 2. **a descida fica sem perda para toda indicacao de UMA atividade**, que e
--    toda linha gravada antes desta migracao: `kind` ja tem o valor, e descer e
--    so apagar `kinds`.
--
-- O que impede as duas colunas de divergirem e um `CHECK` (`kind = kinds[1]`),
-- e nao a boa vontade da funcao de registro. Sem ele, um `UPDATE` que mexesse
-- numa so deixaria a fila mostrando uma atividade em `kind` e outra em
-- `kinds[1]`, e nada reprovaria.
--
-- ## AS LINHAS QUE JA EXISTEM: `kinds = ARRAY[kind]`
--
-- Toda indicacao gravada antes de hoje tem exatamente uma atividade, porque nao
-- havia como dizer outra coisa. `ARRAY[kind]` e a conversao exata, linha a
-- linha, e nenhuma indicacao perde nem ganha atividade -- a mesma conversao da
-- `20261020000015` em `professionals`. A massa
-- `infra/migracao/massa/20261230000301_atividades-da-indicacao.sql` semeia
-- indicacoes antes desta migracao e o `.depois.sql` cobra o resultado.
--
-- ## A FUNCAO DE REGISTRO TROCA `p_kind text` POR `p_kinds text[]`
--
-- `directory_suggestions_registrar` existe porque `suggested_by_user_id` e
-- coluna proibida para o SQL da aplicacao. Continua com QUATORZE argumentos, e
-- `p_kinds` fica NA POSICAO de `p_kind` -- ao lado de `p_entity_kind`, os dois
-- eixos do mesmo par. `kind` e gravado como `p_kinds[1]` pela propria funcao.
--
-- **DROP e CREATE, e nunca `CREATE OR REPLACE`**, pelo motivo escrito na
-- `20261017000015`: no Postgres assinatura diferente e OUTRA funcao, e deixar a
-- de `text` de pe a deixaria gravando indicacao sem a lista para sempre -- e com
-- o `NOT NULL` desta migracao, recusando no banco com `500`.
--
-- ## `indicacoes_do_autor` DEVOLVE `kinds`
--
-- A tela `Minhas indicacoes` le por esta funcao, e o contrato passa a devolver
-- `kinds` em `MyDirectorySuggestion`. Mudar o `RETURNS TABLE` muda o tipo de
-- retorno, e o Postgres nao deixa `CREATE OR REPLACE` mudar tipo de retorno:
-- DROP e CREATE, com o corpo e o `COMMENT` da `20261018000003` palavra por
-- palavra, mais a coluna.
--
-- ## A UNICIDADE DOS ITENS E DA APLICACAO
--
-- Como em `professionals.kinds`: `CHECK` nao aceita subconsulta, e
-- `SELECT DISTINCT unnest` precisa de uma. O contrato declara `uniqueItems`, o
-- esquema do corpo recusa `[vet, vet]` com `400`, e o caso de uso recusa de
-- novo com `code: duplicate_kind`.
--
-- ## O QUE ESTA MIGRACAO NAO FAZ
--
-- - **Nao toca `professionals`.** A entrada ja tem a lista; o que muda e a
--   aprovacao, no codigo, que passa a levar `kinds` inteira em vez de `[kind]`.
-- - **Nao toca o FLUXO da fila.** A indicacao continua nascendo `pending`.
-- - **Nao cria indice.** A fila le por `review_status` e o autor por
--   `suggested_by_user_id`; ninguem filtra indicacao por atividade.

-- Up Migration

ALTER TABLE directory_suggestions
  ADD COLUMN kinds text[];

UPDATE directory_suggestions
   SET kinds = ARRAY[kind];

ALTER TABLE directory_suggestions
  ALTER COLUMN kinds SET NOT NULL;

ALTER TABLE directory_suggestions
  ADD CONSTRAINT directory_suggestions_atividades_tamanho
    CHECK (cardinality(kinds) BETWEEN 1 AND 10);

ALTER TABLE directory_suggestions
  ADD CONSTRAINT directory_suggestions_atividades_conhecidas
    CHECK (kinds <@ ARRAY['vet', 'groomer', 'walker', 'sitter', 'trainer', 'clinic', 'store', 'hospital', 'boarding', 'daycare']::text[]);

ALTER TABLE directory_suggestions
  ADD CONSTRAINT directory_suggestions_atividade_e_a_primeira
    CHECK (kind = kinds[1]);

COMMENT ON COLUMN directory_suggestions.kinds IS
  'As ATIVIDADES da indicacao, de 1 a 10, na ordem em que quem indicou as escolheu (pedido do cliente de 30/12/2026: um lugar pode ter mais de uma atividade). MESMA forma de professionals.kinds (20261020000015): lista de verdade, mesma lista fechada, mesmo teto. A aprovacao leva a lista INTEIRA para professionals.kinds, e a ordem atravessa junto. As linhas gravadas antes de 30/12/2026 valem ARRAY[kind], a conversao exata: nao havia como dizer outra coisa. A unicidade dos itens e conferida na APLICACAO, porque CHECK nao aceita subconsulta.';

COMMENT ON COLUMN directory_suggestions.kind IS
  'A PRIMEIRA atividade de kinds, garantida pelo CHECK directory_suggestions_atividade_e_a_primeira e gravada pela propria directory_suggestions_registrar. Fica porque o contrato continua publicando kind para o APK publicado e para o painel ja carregado, e porque mante-la deixa a descida da 20261230000301 sem perda para toda indicacao de uma atividade so.';

COMMENT ON CONSTRAINT directory_suggestions_atividades_tamanho ON directory_suggestions IS
  'De 1 a 10, o mesmo de professionals_atividades_tamanho. CARDINALITY e nao array_length: array_length da lista vazia e NULL, e CHECK que resulta NULL conta como satisfeito (medido na 20261020000015). Faixa numerica pura, sem literal de texto, entao fica FORA do registro de conjunto-exato-dos-checks.test.ts.';

COMMENT ON CONSTRAINT directory_suggestions_atividades_conhecidas ON directory_suggestions IS
  'A LISTA FECHADA, os mesmos dez de professionals_atividades_conhecidas e de directory_suggestions_atividade_conhecida, na mesma ordem. Menciona literal de texto, entao ESTA no registro de conjunto-exato-dos-checks.test.ts.';

COMMENT ON CONSTRAINT directory_suggestions_atividade_e_a_primeira ON directory_suggestions IS
  'kind e kinds[1], sempre. Sem isto as duas colunas podiam divergir por um UPDATE em uma so, e a fila mostraria uma atividade em kind e outra na lista sem nada reprovar. Sem literal de texto: fica fora do registro de conjunto-exato-dos-checks.test.ts.';

-- A FUNCAO DE REGISTRO: `p_kind text` vira `p_kinds text[]`, na mesma posicao.
DROP FUNCTION directory_suggestions_registrar(uuid, text, uuid, text, text, text, text, text, text, text, text, text, text, uuid);

CREATE FUNCTION directory_suggestions_registrar(
  p_id            uuid,
  p_ref           text,
  p_autor         uuid,
  p_display_name  text,
  p_kinds         text[],
  p_entity_kind   text,
  p_city          text,
  p_state         text,
  p_neighborhood  text,
  p_postal_code   text,
  p_contact_kind  text,
  p_contact_value text,
  p_note          text,
  p_logo_image_id uuid
) RETURNS timestamptz AS $$
  INSERT INTO directory_suggestions (
    id, ref, suggested_by_user_id, display_name, kind, kinds, entity_kind,
    city, state, neighborhood, postal_code, contact_kind, contact_value, note,
    logo_image_id
  ) VALUES (
    p_id, p_ref, p_autor, p_display_name, p_kinds[1], p_kinds, coalesce(p_entity_kind, 'professional'),
    p_city, p_state, p_neighborhood, p_postal_code, p_contact_kind, p_contact_value, p_note,
    p_logo_image_id
  )
  RETURNING created_at;
$$ LANGUAGE sql;

COMMENT ON FUNCTION directory_suggestions_registrar(uuid, text, uuid, text, text[], text, text, text, text, text, text, text, text, uuid) IS
  'Grava a indicacao da comunidade. Existe porque suggested_by_user_id e coluna proibida para o SQL da aplicacao (portao-colunas-que-nao-saem): o nome dela fica aqui dentro e o repositorio chama a funcao pelo nome. QUATORZE argumentos; desde 30/12/2026 o quinto e p_kinds text[] (as atividades, na ordem escolhida) no lugar de p_kind text, e kind e gravado como p_kinds[1] -- o CHECK directory_suggestions_atividade_e_a_primeira cobra a mesma coisa do lado da tabela. A de p_kind text foi DERRUBADA e nao substituida com CREATE OR REPLACE: assinatura diferente e outra funcao, e as duas de pe deixariam a antiga gravando indicacao sem a lista.';

-- `indicacoes_do_autor` passa a devolver `kinds`. Corpo e `COMMENT` da
-- `20261018000003`, com a coluna a mais logo depois de `kind`.
DROP FUNCTION indicacoes_do_autor(uuid);

CREATE FUNCTION indicacoes_do_autor(p_usuario uuid)
RETURNS TABLE (
  ref            text,
  display_name   text,
  kind           text,
  kinds          text[],
  city           text,
  state          text,
  neighborhood   text,
  contact_kind   text,
  contact_value  text,
  review_status  text,
  created_at     timestamptz,
  decided_at     timestamptz,
  decline_reason text,
  entry_slug     text
)
LANGUAGE sql STABLE AS $$
  SELECT s.ref, s.display_name, s.kind, s.kinds, s.city, s.state, s.neighborhood,
         s.contact_kind, s.contact_value, s.review_status,
         s.created_at, s.decided_at, s.decline_reason,
         -- O `slug` SO SAI PUBLICADO: ver a `20261018000003`.
         (SELECT p.slug FROM professionals p
           WHERE p.id = s.approved_entry_id
             AND p.status = 'published') AS entry_slug
    FROM directory_suggestions s
   WHERE s.suggested_by_user_id = p_usuario
     AND conta_habilitada(p_usuario)
$$;

COMMENT ON FUNCTION indicacoes_do_autor(uuid) IS
  'AS INDICACOES DE UMA CONTA, para a tela `Minhas indicacoes`. Existe como FUNCAO porque src/ nao pode escrever o nome da coluna de autoria -- ela leva a marca NUNCA sai do servidor e portao-colunas-que-nao-saem.ts varre todo .ts de src/ pelo nome literal dela, inclusive em comentario. Devolve TABELA, e nao booleano como indicacao_com_autor_ativo: predicado opaco no WHERE impediria o planejador de usar o indice directory_suggestions_do_autor, e esta consulta e justamente por autoria. LANGUAGE sql STABLE para ser inlinada. A AUTORIZACAO E O PROPRIO WHERE: nao ha caminho por aqui para a indicacao de outra conta, e por isso a rota responde 404 e nunca 403 (ADR-0021). Conta desabilitada devolve ZERO linhas, delegando a conta_habilitada(uuid) (20261017000013), que e o ponto unico da definicao -- uma avaliacao por consulta, porque o autor de toda linha candidata e p_usuario por construcao. NAO projeta a coluna de autoria: ela e parametro e filtro, nunca saida. Devolve kinds desde 30/12/2026 (20261230000301).';

-- Down Migration

-- ---------------------------------------------------------------------------
-- A DESCIDA PARA COM ERRO quando alguma indicacao tem MAIS DE UMA atividade
-- ---------------------------------------------------------------------------
--
-- Descer apaga `kinds`, e `kind` so guarda a primeira. Para a indicacao de UMA
-- atividade -- toda linha anterior a esta migracao -- nada se perde. Para a de
-- duas ou mais, a segunda em diante SUMIRIA, e a lista foi escrita por uma
-- pessoa que nao esta aqui para reescreve-la. `RAISE EXCEPTION` e nao `NOTICE`,
-- porque `node-pg-migrate` descarta `NOTICE` (mesmo desfecho da `20261029000004`).
DO $$
DECLARE
  total     bigint;
  pendentes bigint;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE review_status = 'pending')
    INTO total, pendentes
    FROM directory_suggestions
   WHERE cardinality(kinds) > 1;

  IF total > 0 THEN
    RAISE EXCEPTION
      'a descida apagaria a segunda atividade em diante de % indicacao(oes), % ainda PENDENTE(S) de revisao: kind guarda so a primeira. Decida o que fazer com essas listas ANTES de descer',
      total, pendentes;
  END IF;
END $$;

DROP FUNCTION indicacoes_do_autor(uuid);

CREATE FUNCTION indicacoes_do_autor(p_usuario uuid)
RETURNS TABLE (
  ref            text,
  display_name   text,
  kind           text,
  city           text,
  state          text,
  neighborhood   text,
  contact_kind   text,
  contact_value  text,
  review_status  text,
  created_at     timestamptz,
  decided_at     timestamptz,
  decline_reason text,
  entry_slug     text
)
LANGUAGE sql STABLE AS $$
  SELECT s.ref, s.display_name, s.kind, s.city, s.state, s.neighborhood,
         s.contact_kind, s.contact_value, s.review_status,
         s.created_at, s.decided_at, s.decline_reason,
         (SELECT p.slug FROM professionals p
           WHERE p.id = s.approved_entry_id
             AND p.status = 'published') AS entry_slug
    FROM directory_suggestions s
   WHERE s.suggested_by_user_id = p_usuario
     AND conta_habilitada(p_usuario)
$$;

COMMENT ON FUNCTION indicacoes_do_autor(uuid) IS
  'AS INDICACOES DE UMA CONTA, para a tela `Minhas indicacoes`. Existe como FUNCAO porque src/ nao pode escrever o nome da coluna de autoria -- ela leva a marca NUNCA sai do servidor e portao-colunas-que-nao-saem.ts varre todo .ts de src/ pelo nome literal dela, inclusive em comentario. Devolve TABELA, e nao booleano como indicacao_com_autor_ativo: predicado opaco no WHERE impediria o planejador de usar o indice directory_suggestions_do_autor, e esta consulta e justamente por autoria. LANGUAGE sql STABLE para ser inlinada. A AUTORIZACAO E O PROPRIO WHERE: nao ha caminho por aqui para a indicacao de outra conta, e por isso a rota responde 404 e nunca 403 (ADR-0021). Conta desabilitada devolve ZERO linhas, delegando a conta_habilitada(uuid) (20261017000013), que e o ponto unico da definicao -- uma avaliacao por consulta, porque o autor de toda linha candidata e p_usuario por construcao. NAO projeta a coluna de autoria: ela e parametro e filtro, nunca saida.';

-- A funcao de registro volta a `p_kind text`, a forma da `20261029000004`.
DROP FUNCTION directory_suggestions_registrar(uuid, text, uuid, text, text[], text, text, text, text, text, text, text, text, uuid);

CREATE FUNCTION directory_suggestions_registrar(
  p_id            uuid,
  p_ref           text,
  p_autor         uuid,
  p_display_name  text,
  p_kind          text,
  p_entity_kind   text,
  p_city          text,
  p_state         text,
  p_neighborhood  text,
  p_postal_code   text,
  p_contact_kind  text,
  p_contact_value text,
  p_note          text,
  p_logo_image_id uuid
) RETURNS timestamptz AS $$
  INSERT INTO directory_suggestions (
    id, ref, suggested_by_user_id, display_name, kind, entity_kind,
    city, state, neighborhood, postal_code, contact_kind, contact_value, note,
    logo_image_id
  ) VALUES (
    p_id, p_ref, p_autor, p_display_name, p_kind, coalesce(p_entity_kind, 'professional'),
    p_city, p_state, p_neighborhood, p_postal_code, p_contact_kind, p_contact_value, p_note,
    p_logo_image_id
  )
  RETURNING created_at;
$$ LANGUAGE sql;

COMMENT ON FUNCTION directory_suggestions_registrar(uuid, text, uuid, text, text, text, text, text, text, text, text, text, text, uuid) IS
  'Grava a indicacao da comunidade. Existe porque suggested_by_user_id e coluna proibida para o SQL da aplicacao (portao-colunas-que-nao-saem): o nome dela fica aqui dentro e o repositorio chama a funcao pelo nome. QUATORZE argumentos desde 29/10/2026, com p_logo_image_id NO FIM -- diferente de p_entity_kind, que entrou depois de p_kind porque e o outro eixo do mesmo par; o logotipo nao faz par com coluna nenhuma, e o lugar dele e depois do recado, que e o ultimo campo da tela. Sem coalesce em p_logo_image_id: nulo e o valor certo, e nao um padrao a repor -- indicacao sem logotipo e o estado normal. A de TREZE foi DERRUBADA e nao substituida com CREATE OR REPLACE: assinatura diferente e outra funcao, e as duas de pe deixariam a antiga gravando indicacao sem logotipo para sempre.';

-- O `COMMENT` de `kind` volta ao da `20261017000004`, palavra por palavra.
COMMENT ON COLUMN directory_suggestions.kind IS
  'A MESMA lista fechada de professionals.kind. CHECK e nao enum nativo pelo motivo 3 do cabecalho da 20260921000002: esta lista vai crescer, e crescer nao pode custar DDL com produto no ar.';

ALTER TABLE directory_suggestions
  DROP CONSTRAINT directory_suggestions_atividade_e_a_primeira;

ALTER TABLE directory_suggestions
  DROP CONSTRAINT directory_suggestions_atividades_conhecidas;

ALTER TABLE directory_suggestions
  DROP CONSTRAINT directory_suggestions_atividades_tamanho;

ALTER TABLE directory_suggestions
  DROP COLUMN kinds;
