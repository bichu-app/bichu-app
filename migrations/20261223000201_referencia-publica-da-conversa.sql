-- A REFERENCIA PUBLICA E OPACA DA CONVERSA, para o push de mensagem nova
-- (pedido do cliente de 23/12/2026: "precisamos implementar a notificacao
-- nativa no ios e android quando estiver mensagem").
--
-- ## Por que a conversa precisa de um endereco que nao e o id
--
-- O toque no push `mensagemNova` tem de abrir A conversa, e o push nao pode
-- levar o id dela: `conversations.id` e UUID interno, e a porteira de
-- `src/modules/notifications/domain/conteudo-do-push.ts` recusa UUID e a chave
-- `conversation_id` em qualquer campo que sai (ADR-0010 item 6; o contrato diz
-- o mesmo em `NotificationItem.destination_ref`: "O push NAO adota esta chave.
-- Ele segue `{tipo, ref}` com token publico"). Push aparece sem desbloqueio,
-- passa por terceiro (Google, Apple) e fica no historico do aparelho.
--
-- A referencia e sorteada por linha, no formato de `users.public_ref` e de
-- `network_event_join_requests.ref`: 128 bits em base64url, 22 simbolos. Um
-- segundo formato seria um segundo validador para divergir.
--
-- ## O valor padrao e por linha
--
-- `gen_random_uuid()` e volatil, e o Postgres calcula um valor padrao volatil
-- POR LINHA ao acrescentar a coluna: as conversas que ja existem recebem cada
-- uma a sua. A mesma expressao serve as insercoes novas, entao nenhum caminho
-- de escrita (abertura por aviso, abertura por conexao) precisa mudar.
-- `pgcrypto` NAO esta instalada neste banco (ver `20261018000031`), e por isso
-- a fonte e `gen_random_uuid()`, do nucleo desde o Postgres 13.
--
-- ## O que ela NAO e
--
-- Nao e credencial: so resolve conversa para quem ja e participante dela, com
-- o chamador no `WHERE` (`listConversations?ref=`). Imutavel: nao ha caminho
-- de escrita que a troque.

-- Up Migration

ALTER TABLE conversations
  ADD COLUMN ref text NOT NULL
    DEFAULT translate(
      encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'),
      '+/=', '-_')
    CONSTRAINT conversations_ref_forma CHECK (ref ~ '^[A-Za-z0-9_-]{22}$');

CREATE UNIQUE INDEX conversations_ref_unica ON conversations (ref);

COMMENT ON COLUMN conversations.ref IS
  'A REFERENCIA PUBLICA E OPACA DA CONVERSA (128 bits em base64url, 22 simbolos), sorteada por linha. Existe para o push de mensagem nova (`data.ref` do tipo `mensagemNova`): o id e UUID interno e a porteira do push o recusa (ADR-0010 item 6). Resolve conversa so para participante, com o chamador no WHERE (`listConversations?ref=`). Imutavel.';

-- Down Migration

DROP INDEX IF EXISTS conversations_ref_unica;
ALTER TABLE conversations DROP COLUMN IF EXISTS ref;
