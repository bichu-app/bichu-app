-- O INDICE DA LINHA DO TEMPO GLOBAL DO MURAL.
--
-- POR QUE ESTA MIGRACAO EXISTE, EM UMA FRASE: desde 02/11/2026 o Mural e
-- global (`MURAL_SO_ENTRE_CONEXOES = false`, em
-- `src/shared/db/audiencia-da-publicacao.ts`), a linha do tempo deixou de ter
-- recorte por autor, e o unico indice de `user_publications` para ela comeca
-- por `author_user_id`.
--
-- A consulta e `construtorDaLinhaDoTempo`
-- (`src/modules/publications/adapters/persistence/kysely-publicacoes.ts`):
--
--     WHERE p.deleted_at IS NULL
--       AND <audiencia, bloqueio, ocultacao por denuncia>
--     ORDER BY p.created_at DESC, p.public_ref DESC
--     LIMIT $n
--
-- e, da segunda pagina em diante, o predicado do cursor (`antesDoCursor`):
--
--     AND (p.created_at, p.public_ref) < ($1::timestamptz, $2)
--
-- `user_publications_da_linha_do_tempo` e
-- `(author_user_id, created_at DESC, public_ref DESC)`. Sem igualdade em
-- `author_user_id` a arvore nao entrega a ordem: o banco le TODA publicacao
-- viva, ordena e joga fora tudo menos a pagina.
--
-- ---------------------------------------------------------------------------
-- MEDIDO, E NAO DEDUZIDO
-- ---------------------------------------------------------------------------
-- Postgres 16 (a imagem do `compose.yaml`), banco descartavel migrado do zero,
-- 60.000 publicacoes sinteticas (54.000 vivas) de 20.000 contas, `EXPLAIN
-- (ANALYZE)` da consulta COMPILADA pelo construtor, pagina de 20:
--
--   antes:  Index Scan em `user_publications_da_linha_do_tempo` devolvendo
--           54.000 linhas, juncoes sobre as 54.000, `Sort` top-N no fim.
--   depois: Index Scan em `user_publications_do_mural_global` devolvendo 21
--           linhas (limite + 1), SEM no de `Sort`. Com o planejador livre
--           (`enable_seqscan` ligado) a escolha e a mesma.
--
-- O CURSOR ENTRA NA ARVORE. A pagina seguinte sai com
--
--     Index Cond: (ROW(created_at, public_ref) < ROW($16, $17))
--
-- no plano generico e no plano com parametros. A comparacao de linha so vira
-- condicao de indice porque as DUAS colunas estao na arvore, na MESMA ordem do
-- `ORDER BY` e no MESMO sentido (`DESC, DESC`). Trocar o sentido de uma delas,
-- aqui ou na consulta, devolve o cursor a filtro sobre a tabela inteira, sem
-- erro nenhum.
--
-- ---------------------------------------------------------------------------
-- PARCIAL EM `deleted_at IS NULL`, E AQUI O PARCIAL E SEGURO
-- ---------------------------------------------------------------------------
-- A `20261019000006` recusou um indice parcial porque o predicado da consulta
-- vinha com PARAMETRO (`status = $1`), e o plano generico nao prova a
-- implicacao. Este caso e o outro: a consulta escreve `p.deleted_at IS NULL`
-- como texto fixo, sem parametro, e a implicacao vale em qualquer plano. O
-- plano GENERICO foi medido (`EXPLAIN (GENERIC_PLAN)`) e usa este indice.
--
-- ---------------------------------------------------------------------------
-- O QUE ESTA MIGRACAO NAO TOCA
-- ---------------------------------------------------------------------------
-- `user_publications_da_linha_do_tempo` FICA. Ela continua servindo o recorte
-- por autor: `GET /me/publications` (`construtorDasMinhasPublicacoes`) e as
-- publicacoes no perfil de uma pessoa. Sao duas perguntas diferentes, e a
-- arvore de uma nao responde a outra.
--
-- O preco, dito: um segundo indice e escrita paga em todo `INSERT` de
-- publicacao. A linha do tempo e a leitura mais frequente do produto, e a
-- publicacao e rara perto dela.
--
-- SEM `CONCURRENTLY`, como nenhuma migracao deste repositorio:
-- `node-pg-migrate` roda cada migracao em transacao, e `CREATE INDEX
-- CONCURRENTLY` nao executa dentro de uma.

-- Up Migration

CREATE INDEX user_publications_do_mural_global
  ON user_publications (created_at DESC, public_ref DESC)
  WHERE deleted_at IS NULL;

COMMENT ON INDEX user_publications_do_mural_global IS
  'Atende a linha do tempo GLOBAL do Mural (construtorDaLinhaDoTempo): ORDER BY created_at DESC, public_ref DESC com LIMIT, sem recorte por autor, e o cursor (created_at, public_ref) < ($1, $2) como condicao de indice. As duas colunas, a ordem e o sentido sao os do ORDER BY da consulta; mudar um lado sem o outro deixa a leitura correta e LENTA, sem erro nenhum. O indice por autor (user_publications_da_linha_do_tempo) continua servindo as publicacoes de UMA pessoa.';

-- Down Migration

DROP INDEX user_publications_do_mural_global;
