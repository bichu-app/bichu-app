-- A DESCRICAO DEIXA DE SER EXIGIDA PARA PUBLICAR (pedido do cliente,
-- 16/12/2026).
--
-- Ele pediu para tirar a obrigatoriedade da **Descricao** no cadastro de
-- produto da Loja e, na mesma frase, escolheu "frente propria, com migracao"
-- depois que outra frente parou ao descobrir que o pedido tinha mais camadas do
-- que o cartao dizia. Esta e a terceira das cinco, e a unica que mexe no banco.
--
-- ===========================================================================
-- O CAMPO SE CHAMA `summary`, E NAO `description`
-- ===========================================================================
-- Quem procurar `description` nesta tabela nao acha nada e conclui que nao ha
-- o que soltar. A coluna da Descricao do painel e `store_items.summary`, e o
-- rotulo "Descricao" so existe na tela.
--
-- ===========================================================================
-- O QUE ESTA MIGRACAO FAZ, E O QUE ELA NAO FAZ
-- ===========================================================================
-- A coluna `summary` JA E ANULAVEL desde a `20261017000002`, que tirou o
-- `NOT NULL` das quatro colunas para o rascunho poder guardar trabalho
-- incompleto. O que ainda exigia a descricao era a SEGUNDA REGUA, o
-- `CHECK store_items_publicado_esta_completo`, que a mesma migracao criou:
--
--   NOT active OR (partner_id IS NOT NULL AND summary IS NOT NULL
--                  AND category IS NOT NULL AND target_path IS NOT NULL)
--
-- Ele e recriado aqui SEM `summary`. As outras tres colunas continuam
-- exigidas: produto sem parceiro, sem categoria ou sem link continua fora da
-- vitrine, e a rede embaixo da mensagem campo por campo continua armada para
-- elas. **A restricao e RECRIADA, e nao apagada** -- apaga-la para "simplificar"
-- deixaria publicar um item vazio, que e um pedido que ninguem fez.
--
-- NENHUMA MIGRACAO POSTERIOR A DERRUBOU, e isso foi CONFERIDO e nao suposto:
-- `20261017000003` e `20261017000011` citam este CHECK, mas as duas so o
-- mencionam em PROSA, explicando por que NAO mexeram nele. Esta e a primeira
-- migracao a toca-lo desde que ele nasceu.
--
-- POR QUE SEM `summary` ELE NAO PRECISA DE `NOT VALID`
-- ---------------------------------------------------------------------------
-- A restricao nova e implicada pela antiga: toda linha que satisfazia
-- `A AND B AND C AND D` satisfaz `A AND C AND D`. Como ela e estritamente mais
-- FRACA, nenhuma linha existente pode reprova-la, em nenhum destino, e por isso
-- ela entra VALIDADA. Este e o oposto do caso da `20261017000011`, onde a
-- tentacao era COPIAR este CHECK para outra tabela: la a restricao seria NOVA
-- sobre massa que nasceu com outra regua, e descobrir isso no job de migracao
-- de hml seria o pior momento. Aqui o sentido da mudanca e o que torna a
-- validacao gratuita.
--
-- ===========================================================================
-- O 23514 QUE ESTA MIGRACAO EVITA
-- ===========================================================================
-- Sem soltar este CHECK, publicar sem descricao viraria violacao `23514`, e NAO
-- HA TRATAMENTO DE `23514` em `src/shared/http` (conferido: o codigo so aparece
-- em testes de outros modulos). A recusa do painel, que o cliente quer tirar,
-- viraria um `500` -- pior que a recusa de hoje, porque troca uma mensagem de
-- campo por uma falha sem explicacao. Por isso a ordem dos commits desta frente
-- poe esta migracao DEPOIS do app e do contrato, e ANTES do painel parar de
-- cobrar o campo: o painel so pode afrouxar quando o banco ja aceita.
--
-- ===========================================================================
-- CARIMBO: POR QUE `000002` E NAO `000001`
-- ===========================================================================
-- `20261216000001` JA EXISTE, em `frente/perto-cadastro-16-12` e ja em
-- `origin/lote/16-12`
-- (`20261216000001_canais-horario-especie-e-servicos-do-perto.sql`). O portao
-- de carimbo compara contra `origin/development`, que ainda nao carrega aquela
-- frente, entao ele APROVARIA a colisao em silencio e as duas migracoes se
-- encontrariam so na uniao. Conferido em 827 refs (`refs/heads` e
-- `refs/remotes`): `20261216000002` nao aparece em nenhuma.

-- Up Migration

ALTER TABLE store_items
  DROP CONSTRAINT store_items_publicado_esta_completo;

ALTER TABLE store_items
  ADD CONSTRAINT store_items_publicado_esta_completo
    CHECK (
      NOT active
      OR (
        partner_id  IS NOT NULL
        AND category    IS NOT NULL
        AND target_path IS NOT NULL
      )
    );

COMMENT ON CONSTRAINT store_items_publicado_esta_completo ON store_items IS
  'A segunda regua: o rascunho pode estar incompleto, o publicado nao. A mensagem campo por campo e do caso de uso (publishAdminStoreItem); este CHECK e a rede embaixo dela. `summary` SAIU desta lista em 16/12/2026, por decisao do cliente de tirar a obrigatoriedade da Descricao no cadastro: item publicado sem descricao passou a ser estado normal. As outras tres continuam exigidas.';

COMMENT ON COLUMN store_items.summary IS
  'A Descricao do painel, texto puro, ate 3000 caracteres (store_items_resumo_tem_tamanho, que sempre aceitou NULL). Anulavel desde 17/10/2026 para o rascunho caber; desde 16/12/2026 ela NAO e mais exigida para publicar, por decisao do cliente, e nulo em item publicado e estado normal. Quem desenha trata a ausencia: a tela de detalhe do app esconde a secao inteira, icone e titulo junto, em vez de deixar cabecalho sobre texto vazio.';

-- Down Migration

-- A DESCIDA REPROVA EM VOZ ALTA EM VEZ DE DESCARTAR TRABALHO EM SILENCIO,
-- na mesma forma da `20261017000001` e da `20261017000003`.
--
-- Reverter com item publicado SEM descricao teria de escolher entre dois
-- estragos: apagar o produto (perder cadastro que alguem fez) ou despublica-lo
-- (tirar da vitrine, calado, um item que o cliente pos la). Inventar texto para
-- preencher a coluna seria pior que os dois, porque poria no banco uma
-- descricao que ninguem escreveu com a aparencia de ter sido escrita.
--
-- `RAISE EXCEPTION`, e nao `RAISE NOTICE`: o node-pg-migrate DESCARTA NOTICE e
-- WARNING, entao um aviso aqui desceria sem ninguem ler e a migracao ficaria
-- registrada como bem-sucedida -- exatamente o desfecho de 22/09 que
-- `conjunto-exato-dos-checks.test.ts` existe para impedir.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM store_items WHERE active AND summary IS NULL) THEN
    RAISE EXCEPTION
      'ha item PUBLICADO sem descricao: reverter exigiria apagar o produto ou tira-lo da vitrine em silencio. Preencha `store_items.summary` nos itens com `active`, ou despublique-os a mao, antes de descer.';
  END IF;
END
$$;

ALTER TABLE store_items
  DROP CONSTRAINT store_items_publicado_esta_completo;

ALTER TABLE store_items
  ADD CONSTRAINT store_items_publicado_esta_completo
    CHECK (
      NOT active
      OR (
        partner_id  IS NOT NULL
        AND summary     IS NOT NULL
        AND category    IS NOT NULL
        AND target_path IS NOT NULL
      )
    );

COMMENT ON CONSTRAINT store_items_publicado_esta_completo ON store_items IS
  'A segunda regua: o rascunho pode estar incompleto, o publicado nao. A mensagem campo por campo e do caso de uso (publishAdminStoreItem); este CHECK e a rede embaixo dela.';

COMMENT ON COLUMN store_items.summary IS NULL;
