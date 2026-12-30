-- O ESTADO FINAL que a massa de `20261230000301` tem de produzir.
--
-- Afirma por `RAISE EXCEPTION` dentro do SQL, e nao por mensagem no log: o
-- `node-pg-migrate` descarta `NOTICE`.

DO $$
DECLARE
  n          bigint;
  atividades text[];
BEGIN
  -- 0. A MASSA ESTA LA. Sem este controle, um `WHERE` que nao casasse nada faria
  --    as afirmacoes abaixo passarem sobre zero linha.
  SELECT count(*) INTO n FROM directory_suggestions WHERE ref LIKE 'massa-atividades-%';
  IF n <> 2 THEN
    RAISE EXCEPTION 'esperava as 2 indicacoes da massa, achei %', n;
  END IF;

  -- 1. A PENDENTE vale exatamente `ARRAY[kind]`: nem valor fixo, nem lista vazia.
  SELECT kinds INTO atividades FROM directory_suggestions WHERE ref = 'massa-atividades-pendente-0001';
  IF atividades IS DISTINCT FROM ARRAY['groomer']::text[] THEN
    RAISE EXCEPTION 'a indicacao pendente deveria ter kinds {groomer} e tem %', atividades;
  END IF;

  -- 2. A DECIDIDA tambem: a conversao nao e so da fila aberta.
  SELECT kinds INTO atividades FROM directory_suggestions WHERE ref = 'massa-atividades-recusada-001';
  IF atividades IS DISTINCT FROM ARRAY['clinic']::text[] THEN
    RAISE EXCEPTION 'a indicacao recusada deveria ter kinds {clinic} e tem %', atividades;
  END IF;

  -- 3. NENHUMA linha da tabela inteira ficou com lista diferente de `[kind]`. As
  --    massas de outras migracoes tambem semeiam indicacao, e todas sao de uma
  --    atividade so.
  SELECT count(*) INTO n FROM directory_suggestions WHERE kinds IS DISTINCT FROM ARRAY[kind];
  IF n <> 0 THEN
    RAISE EXCEPTION '% indicacao(oes) ficaram com kinds diferente de ARRAY[kind]', n;
  END IF;
END $$;
