-- O filtro de cidade dos ENCONTROS passa a comparar SEM ACENTO E SEM CAIXA,
-- como o diretorio (`20261019000006`) e os perdidos, e este indice e o que
-- impede a correcao de virar uma varredura.
--
-- POR QUE ESTA MIGRACAO EXISTE, EM UMA FRASE: o predicado de `city` da agenda
-- (`recorteOculto` em `kysely-network-repository.ts`, que tambem serve a
-- agenda por distancia) e o do painel (`kysely-rede-administrativa.ts`)
-- deixaram de ser `lower(e.city) = lower($1)` e passaram a ser
-- `texto_para_busca(e.city) = texto_para_busca($1)`. Em 18/12/2026 o cliente
-- estava em Lins e a aba Rede veio vazia: o aplicativo filtra pela cidade do
-- aparelho, e `lower()` nao tira acento.
--
-- ---------------------------------------------------------------------------
-- O INDICE NAO E PARCIAL. MEDIDO.
-- ---------------------------------------------------------------------------
-- O reflexo seria copiar o `WHERE publication_status IN ('published',
-- 'cancelled')` do indice antigo. A consulta base (`consultaBase`) escreve
-- `"e"."publication_status" in ($1, $2)`, com PARAMETRO, e no plano generico o
-- planejador nao prova que `in ($1, $2)` implica o predicado do indice. Medido
-- no mesmo banco, com `PREPARE` da consulta compilada:
--
--   parcial, plano com parametros ligados ... Bitmap Index Scan (usado)
--   parcial, plan_cache_mode = force_generic_plan ... Seq Scan (IGNORADO)
--   inteiro, nos dois modos ..................... Bitmap Index Scan (usado)
--
-- E a mesma conclusao da `20261019000006`. Custo de nao ser parcial: cobre
-- rascunho e removido, poucas linhas; `publication_status` continua no
-- `WHERE`, como filtro.
--
-- `starts_at, id` seguem a cidade como seguiam no indice antigo: o recorte
-- `next_30_days` estreita por `starts_at` dentro da cidade.
--
-- ---------------------------------------------------------------------------
-- O INDICE ANTIGO SAI. TAMBEM MEDIDO.
-- ---------------------------------------------------------------------------
-- `network_events_por_cidade` (`20260928000001`) e B-tree sobre `city` CRUA.
-- Nenhuma consulta de `src/` compara `e.city` crua, e o predicado anterior
-- (`lower(e.city) = lower(...)`) ja nao o usava: com a massa abaixo, o plano do
-- predicado antigo era `Seq Scan` com `Rows Removed by Filter: 49914`. Ele so
-- custava escrita. A descida o recria como era.
--
-- ---------------------------------------------------------------------------
-- MEDIDO, E NAO DEDUZIDO
-- ---------------------------------------------------------------------------
-- Postgres 16 (a imagem do `compose.yaml`), banco descartavel migrado do zero,
-- 50.000 encontros sinteticos em 500 cidades, 86 visiveis em "Sao Paulo".
-- `EXPLAIN (ANALYZE)` da contagem que `listarAgenda` gera, capturada do
-- repositorio real com `city=sao paulo`:
--
--   antes:  Bitmap Index Scan em `network_events_agenda` (49.499 linhas) e
--           Filter com `texto_para_busca(city)`, Rows Removed by Filter: 44.914;
--           no plano generico, Seq Scan.
--   depois: Bitmap Index Scan em `network_events_cidade_normalizada` com
--           Index Cond: (texto_para_busca(city) = 'sao paulo'::text), 86
--           linhas; no plano generico (`EXPLAIN (GENERIC_PLAN)`) o mesmo
--           indice, com Index Cond: (texto_para_busca(city) = texto_para_busca($3)).
--
-- SEM `CONCURRENTLY`, como nenhuma migracao deste repositorio:
-- `node-pg-migrate` roda cada migracao em transacao.

-- Up Migration

CREATE INDEX network_events_cidade_normalizada
  ON network_events (texto_para_busca(city), starts_at, id);

COMMENT ON INDEX network_events_cidade_normalizada IS
  'Atende `city` da agenda (listNetworkEvents, listNearbyNetworkEvents) e da listagem do painel. A expressao indexada e identica a do predicado; mudar uma sem a outra deixa o filtro correto e lento, sem erro nenhum. Nao e parcial de proposito: a consulta filtra publication_status por parametro, e no plano generico o planejador nao provaria a implicacao (medido).';

DROP INDEX network_events_por_cidade;

-- Down Migration

CREATE INDEX network_events_por_cidade
  ON network_events (city, starts_at, id)
  WHERE publication_status IN ('published', 'cancelled');

DROP INDEX network_events_cidade_normalizada;
