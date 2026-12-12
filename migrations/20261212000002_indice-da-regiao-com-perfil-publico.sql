-- O INDICE DA LISTAGEM DE PESSOAS DA REGIAO (`GET /v1/region/people`).
--
-- POR QUE ESTA MIGRACAO EXISTE, EM UMA FRASE: a listagem recorta `users` por
-- cidade E estado normalizados, e `users` nao tinha indice nenhum por cidade.
--
-- A consulta e `construtorDaListaDaRegiao`
-- (`src/modules/people/adapters/persistence/kysely-lista-da-regiao.ts`). Do
-- lado de quem APARECE (`u`), os predicados que este indice atende sao tres:
--
--     texto_para_busca(u.reference_city)  = texto_para_busca(eu.reference_city)
--     texto_para_busca(u.reference_state) = texto_para_busca(eu.reference_state)
--     u.public_profile_enabled            (de `apareceNaListagemNoSql('u')`)
--
-- `eu` e a conta de quem chama, uma linha so, achada pela chave primaria. O
-- plano que se quer e o laco aninhado: `eu` por fora, e `u` por dentro lido
-- por este indice com os dois valores de `eu` ja na mao.
--
-- ---------------------------------------------------------------------------
-- A EXPRESSAO E A DA CONSULTA, E NAO UMA PARECIDA
-- ---------------------------------------------------------------------------
-- As duas colunas sao `texto_para_busca(...)`, a funcao da `20260928000006`
-- (`IMMUTABLE`, e por isso indexavel). Um B-tree sobre `reference_city` crua
-- nao serviria: o planejador nao sabe inverter a funcao. `reference_state` e
-- `char(2)` e a funcao recebe `text`; o banco escreve o mesmo
-- `texto_para_busca((reference_state)::text)` no indice e no predicado, e o
-- `Index Cond` medido abaixo mostra as duas colunas casando.
--
-- Igualdade nas duas, por isso B-tree. A cidade vem primeiro por ser a mais
-- seletiva; com igualdade nas duas a ordem nao muda o que o indice atende.
--
-- ---------------------------------------------------------------------------
-- PARCIAL EM `public_profile_enabled`, E SO NELE. MEDIDO.
-- ---------------------------------------------------------------------------
-- O interruptor e `false` por padrao (`20261102000002`), entao a arvore so
-- carrega quem ligou o perfil publico: conta com o perfil desligado nao tem
-- entrada aqui e nao paga esta escrita.
--
-- `deleted_at IS NULL` NAO ESTA NO `WHERE` DESTE INDICE, e a ausencia e o
-- ponto: a consulta NAO escreve `u.deleted_at IS NULL`. Ela cobra a conta
-- habilitada por `conta_habilitada(u.id)`, que e `STABLE` e nao pode entrar em
-- predicado de indice. Para usar um indice parcial o planejador precisa PROVAR
-- que o `WHERE` da consulta implica o do indice, e ele nao prova
-- `deleted_at IS NULL` a partir de uma chamada de funcao. Foi medido com as
-- duas formas, na mesma massa:
--
--   WHERE public_profile_enabled ......................... USADO
--   WHERE public_profile_enabled AND deleted_at IS NULL .. IGNORADO (a leitura
--     continuou varrendo as 16.000 contas com foto)
--
-- `handle IS NOT NULL` tambem fica fora: o `CHECK`
-- `users_perfil_publico_exige_apelido` ja garante que perfil ligado tem
-- apelido, e repetir a condicao so estreitaria a prova sem tirar linha.
--
-- A FOTO PRONTA e a terceira condicao de "aparece" e mora em `catalog_images`:
-- predicado de indice nao enxerga outra tabela. Ela continua no `WHERE` da
-- consulta, como filtro sobre as linhas que este indice devolve.
--
-- ---------------------------------------------------------------------------
-- `display_name` NAO ENTRA, E TAMBEM FOI MEDIDO
-- ---------------------------------------------------------------------------
-- A consulta ordena por `u.display_name, h.handle`, e o reflexo seria por o
-- nome como terceira coluna para a arvore entregar a ordem. Nao entrega, por
-- duas razoes que estao na consulta:
--
--  1. `count(*) OVER ()` obriga a ler TODAS as linhas do recorte antes do
--     `LIMIT`, entao nao existe parada antecipada para a ordem aproveitar;
--  2. o desempate e `h.handle`, de OUTRA tabela, e `u` e o lado de dentro do
--     laco aninhado, cuja ordem o planejador nao propaga.
--
-- Com `(estado, cidade, display_name)` o plano medido manteve o MESMO no de
-- `Sort` (top-N sobre as linhas da cidade). A terceira coluna seria so indice
-- maior e escrita a mais em toda troca de nome.
--
-- ---------------------------------------------------------------------------
-- MEDIDO, E NAO DEDUZIDO
-- ---------------------------------------------------------------------------
-- Postgres 16 (a imagem do `compose.yaml`), banco descartavel migrado do zero,
-- 20.000 contas sinteticas em 200 cidades, 16.000 com foto pronta, 6.000 com
-- perfil publico. `EXPLAIN (ANALYZE)` da consulta COMPILADA pelo construtor:
--
--   antes:  Bitmap Index Scan em `users_foto_unica` (16.000 linhas), filtro
--           ate as 4.799 com perfil publico, e so entao `Hash Join` por regiao.
--   depois: Index Scan em `users_regiao_normalizada_com_perfil_publico`
--           devolvendo as 99 contas da cidade de quem chama, com
--           Index Cond: ((texto_para_busca(reference_city) =
--             texto_para_busca(eu.reference_city)) AND
--             (texto_para_busca((reference_state)::text) =
--             texto_para_busca((eu.reference_state)::text)))
--
-- O mesmo no aparece no plano GENERICO (`EXPLAIN (GENERIC_PLAN)`) e com o
-- planejador livre (`enable_seqscan` ligado).
--
-- SEM `CONCURRENTLY`, como nenhuma migracao deste repositorio:
-- `node-pg-migrate` roda cada migracao em transacao, e `CREATE INDEX
-- CONCURRENTLY` nao executa dentro de uma.

-- Up Migration

CREATE INDEX users_regiao_normalizada_com_perfil_publico
  ON users (texto_para_busca(reference_city), texto_para_busca(reference_state))
  WHERE public_profile_enabled;

COMMENT ON INDEX users_regiao_normalizada_com_perfil_publico IS
  'Atende GET /v1/region/people (construtorDaListaDaRegiao): cidade e estado normalizados por texto_para_busca, so de quem ligou o perfil publico. As expressoes e o WHERE sao identicos aos do predicado da consulta; mudar um lado sem o outro deixa a listagem correta e LENTA, sem erro nenhum. Nao leva deleted_at IS NULL no WHERE de proposito: a consulta cobra conta_habilitada(u.id), que e STABLE, e o planejador nao provaria a implicacao (medido: com deleted_at no WHERE o indice e ignorado).';

-- Down Migration

DROP INDEX users_regiao_normalizada_com_perfil_publico;
