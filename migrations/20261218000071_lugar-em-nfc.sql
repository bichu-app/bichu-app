-- O TEXTO DE LUGAR JA GRAVADO PASSA PARA NFC.
--
-- POR QUE ESTA MIGRACAO EXISTE, EM UMA FRASE: em 18/12/2026 havia encontro com
-- a cidade gravada em NFD (o "a" seguido do til COMBINANTE, U+0303, no lugar
-- do "a com til" composto, U+00E3), e as duas formas desenham igual e nao sao
-- iguais para `=`, `lower()` nem para um B-tree.
--
-- Daqui para a frente a escrita normaliza no servidor
-- (`src/shared/lugar/texto-de-lugar.ts`: `normalize('NFC')` e `trim()`). Esta
-- migracao alcanca o que entrou antes. So mexe nas colunas de LUGAR (cidade,
-- bairro, estado) das cinco tabelas onde pessoa ou painel as escreve.
--
-- ---------------------------------------------------------------------------
-- IDEMPOTENTE, E SO TOCA LINHA QUE PRECISA
-- ---------------------------------------------------------------------------
-- Cada `UPDATE` tem `WHERE col IS NOT NFC NORMALIZED` (Postgres 13 em diante).
-- Linha ja em NFC nao e reescrita, e rodar a subida de novo nao acha nada. O
-- teste `lugar-em-nfc.test.ts` aplica esta subida duas vezes sobre uma linha
-- em NFD e confere o valor e as outras colunas.
--
-- GATILHOS, CONFERIDOS NO CATALOGO DO BANCO MIGRADO (pg_trigger, 18/12/2026):
-- o unico BEFORE UPDATE destas tabelas e `network_events_fuso_existe`, que so
-- RECUSA fuso inexistente e devolve NEW intacto. Os AFTER UPDATE sao
-- `OF publication_status`, `OF review_status` e `OF deleted_at`, colunas que
-- nenhum `SET` daqui toca, entao nao disparam. Nao ha coluna gerada nestas
-- tabelas. `updated_at` e a versao do encontro NAO mudam: o texto e o mesmo
-- para quem le, e mudar a versao invalidaria `If-Match` de quem esta editando.
--
-- `texto_para_busca` ja casava as duas formas (o `unaccent` tira a marca
-- combinante, medido: `texto_para_busca(E'Sa\u0303o Paulo') = 'sao paulo'`).
-- O que esta migracao conserta e o resto: exibicao, comparacao direta, e o
-- indice da `20261218000072` construido sobre texto ja uniforme.
--
-- ---------------------------------------------------------------------------
-- A DESCIDA NAO DESFAZ
-- ---------------------------------------------------------------------------
-- Desfazer exigiria saber qual linha estava em NFD, e isso nao foi guardado
-- (guardar seria uma tabela so para devolver um defeito). NFC e a forma que o
-- servidor escreve desde esta versao, entao a versao anterior le o mesmo texto
-- do mesmo jeito. A descida e vazia de proposito.

-- Up Migration

UPDATE network_events SET city = normalize(city, NFC) WHERE city IS NOT NFC NORMALIZED;
UPDATE network_events SET neighborhood = normalize(neighborhood, NFC) WHERE neighborhood IS NOT NFC NORMALIZED;
UPDATE network_events SET state = normalize(state, NFC) WHERE state IS NOT NFC NORMALIZED;

UPDATE professionals SET city = normalize(city, NFC) WHERE city IS NOT NFC NORMALIZED;
UPDATE professionals SET neighborhood = normalize(neighborhood, NFC) WHERE neighborhood IS NOT NFC NORMALIZED;
UPDATE professionals SET state = normalize(state, NFC) WHERE state IS NOT NFC NORMALIZED;

UPDATE directory_suggestions SET city = normalize(city, NFC) WHERE city IS NOT NFC NORMALIZED;
UPDATE directory_suggestions SET neighborhood = normalize(neighborhood, NFC) WHERE neighborhood IS NOT NFC NORMALIZED;
UPDATE directory_suggestions SET state = normalize(state, NFC) WHERE state IS NOT NFC NORMALIZED;

UPDATE lost_cases SET last_seen_city = normalize(last_seen_city, NFC) WHERE last_seen_city IS NOT NFC NORMALIZED;
UPDATE lost_cases SET last_seen_neighborhood = normalize(last_seen_neighborhood, NFC) WHERE last_seen_neighborhood IS NOT NFC NORMALIZED;
UPDATE lost_cases SET last_seen_state = normalize(last_seen_state, NFC) WHERE last_seen_state IS NOT NFC NORMALIZED;

UPDATE users SET reference_city = normalize(reference_city, NFC) WHERE reference_city IS NOT NFC NORMALIZED;
UPDATE users SET reference_neighborhood = normalize(reference_neighborhood, NFC) WHERE reference_neighborhood IS NOT NFC NORMALIZED;
UPDATE users SET reference_state = normalize(reference_state, NFC) WHERE reference_state IS NOT NFC NORMALIZED;

-- Down Migration

-- Vazia de proposito: ver "A DESCIDA NAO DESFAZ" no topo.
SELECT 1;
