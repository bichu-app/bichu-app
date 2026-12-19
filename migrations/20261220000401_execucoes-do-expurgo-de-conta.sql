-- AS EXECUCOES DO EXPURGO DE CONTA, para o painel ler (decisao do cliente de
-- 19/12/2026).
--
-- Ate aqui o resultado de cada rodada do expurgo de 30 dias (decisao de
-- 28/11/2026, `src/modules/identity/application/expurgar-contas-excluidas.ts`)
-- so existia numa linha de log do worker (`privacy.account_purge`), e a linha
-- so saia quando havia conta candidata. Quem decide LIGAR o expurgo
-- (`ACCOUNT_PURGE_ENABLED`) e o cliente, depois de ler a simulacao, e ele nao
-- le log de worker: le o painel.
--
-- ## Uma linha por rodada, inclusive a que nao achou ninguem
--
-- "Rodou as 14h15 e nao havia conta vencida" e informacao: sem a linha, o
-- painel nao distingue isso de "o worker parou". Por isso a rodada vazia
-- tambem grava.
--
-- ## Nenhum dado de pessoa
--
-- So numeros e o modo. A tabela NAO tem chave para `users` e nao guarda id,
-- apelido nem e-mail de conta nenhuma: o que a rodada fez com cada conta ja
-- esta na trilha (`privacy.account_purged`, por conta, so no modo real). Por
-- isso ela tambem fica fora do plano do expurgo e da lista `O_QUE_FICA`: nao
-- ha o que apontar.
--
-- ## Sem prazo de guarda
--
-- O worker roda a cada 15 minutos: 96 linhas de numeros por dia. Nada as
-- apaga: apagar por prazo exige decisao escrita (portao da retencao
-- declarada), e o cliente nao decidiu um. O painel le a ultima.
--
-- Aditiva: so cria a tabela e o indice. A descida apaga os dois.

-- Up Migration

CREATE TABLE account_purge_runs (
  id uuid PRIMARY KEY,
  mode text NOT NULL,
  started_at timestamptz NOT NULL,
  finished_at timestamptz NOT NULL,
  examined_count integer NOT NULL,
  purged_count integer NOT NULL,
  failed_count integer NOT NULL,
  objects_count integer NOT NULL,
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT account_purge_runs_modo CHECK (mode IN ('dry_run', 'live')),
  CONSTRAINT account_purge_runs_tempo CHECK (finished_at >= started_at),
  CONSTRAINT account_purge_runs_contagens CHECK (
    examined_count >= 0 AND purged_count >= 0 AND failed_count >= 0 AND objects_count >= 0
    AND purged_count + failed_count <= examined_count
  ),
  CONSTRAINT account_purge_runs_passos_sao_lista CHECK (jsonb_typeof(steps) = 'array')
);

COMMENT ON TABLE account_purge_runs IS
  'Uma linha por rodada do expurgo de conta em 30 dias (decisao do cliente de 28/11/2026), real ou simulada, inclusive a que nao achou conta. So numeros: nenhuma chave para users, nenhum dado de pessoa. Sem prazo de guarda decidido. Lida por getAdminAccountPurgeStatus (decisao de 19/12/2026).';
COMMENT ON COLUMN account_purge_runs.mode IS
  'dry_run: ACCOUNT_PURGE_ENABLED nao era true, a rodada so contou o que faria. live: apagou de verdade.';
COMMENT ON COLUMN account_purge_runs.examined_count IS
  'Contas candidatas que a rodada examinou (no maximo CONTAS_POR_RODADA, 50).';
COMMENT ON COLUMN account_purge_runs.purged_count IS
  'Contas expurgadas na rodada; na simulacao, as que SERIAM.';
COMMENT ON COLUMN account_purge_runs.objects_count IS
  'Arquivos do armazenamento apagados na rodada; na simulacao, os que SERIAM.';
COMMENT ON COLUMN account_purge_runs.steps IS
  'Lista de {step, rows}, na ordem do plano (PLANO_DO_EXPURGO), com as linhas que cada passo apagou ou anulou somadas entre as contas; na simulacao, as que apagaria. step e o rotulo estavel tabela.coluna:acao.';

CREATE INDEX account_purge_runs_recentes ON account_purge_runs (started_at DESC);

COMMENT ON INDEX account_purge_runs_recentes IS
  'Atende a leitura da ultima rodada pelo painel.';

-- Down Migration

DROP INDEX account_purge_runs_recentes;
DROP TABLE account_purge_runs;
