-- O EXPURGO DE CONTA EM 30 DIAS (decisao do cliente de 28/11/2026): a marca de
-- que a conta ja foi expurgada.
--
-- Decisao, literal: "vamos seguir com o desativamente inicial e apos 30 dias se
-- o usuario nao se manifestar, sera deletado definitivamente". Ela reverte a
-- emenda 6 da ADR-0010 (26/10, "nao apague nada").
--
-- ## Por que a linha de `users` FICA, como lapide
--
-- `DELETE FROM users` cascatearia por `pets` e `found_reports` ate
-- `conversations`, e a conversa e a UNICA coisa que o cliente mandou manter
-- (sub-decisao 7 de 28/11: "pode manter a conversa"), porque ela e a prova da
-- OUTRA pessoa contra o golpe do falso achador. `found_reports_avulso_tem_conta`
-- tambem exige `reporter_user_id` no aviso avulso, entao o aviso que sustenta a
-- conversa nao pode perder a referencia.
--
-- O expurgo, portanto, apaga o que e da pessoa tabela por tabela e esvazia a
-- linha de `users` de todo dado pessoal (e-mail, nome, apelido, nascimento,
-- telefone, cidade, foto). O que sobra e um identificador interno sem nada
-- pendurado que diga quem era. `deleted_at` continua preenchido, entao
-- `conta_habilitada()` continua falsa e todas as leituras continuam a esconde-la.
--
-- ## Por que uma coluna nova
--
-- `deleted_at` ja quer dizer "desabilitada" e esta em 200 lugares. O expurgo
-- precisa saber quem JA foi expurgada para ser idempotente: a segunda execucao
-- nao pode reprocessar a lapide. `purged_at` e essa marca, e nada mais a le.
--
-- Aditiva: so acrescenta coluna e indice. O codigo que roda o expurgo nasce
-- DESLIGADO (`ACCOUNT_PURGE_ENABLED`, padrao falso, que so simula).

-- Up Migration

ALTER TABLE users ADD COLUMN purged_at timestamptz;

COMMENT ON COLUMN users.purged_at IS
  'Quando o expurgo de 30 dias (decisao do cliente de 28/11/2026) apagou os dados pessoais da conta. Nulo em conta viva e em conta desabilitada ainda dentro do prazo. Preenchido, a linha e LAPIDE: sem e-mail, nome, apelido, nascimento, telefone nem foto, e mantida so para as conversas e os registros de prova que apontam para ela. Ver src/modules/identity/adapters/persistence/kysely-expurgo-de-conta.ts.';

-- `users_a_expurgar` (20260922000020) ja existe e indexa todas as
-- desabilitadas. Este e parcial nas que ainda faltam expurgar, na ordem em que
-- o expurgo as busca.
CREATE INDEX users_expurgo_pendente
  ON users (deletion_requested_at)
  WHERE status = 'deletion_requested' AND deleted_at IS NOT NULL AND purged_at IS NULL;

COMMENT ON INDEX users_expurgo_pendente IS
  'Atende a busca de candidatas do expurgo de conta: pedidas, desabilitadas e ainda nao expurgadas, por ordem do pedido.';

-- Down Migration

DROP INDEX users_expurgo_pendente;
ALTER TABLE users DROP COLUMN purged_at;
