-- OS DOIS FORMULARIOS PUBLICOS DO SITE -- DUAS FILAS GRAVADAS, E NENHUM AVISO.
--
-- Pedido do cliente, 28/11/2026, literal: "esta faltando tambem o formulario
-- de contato geral do site, traga um campo de motivo com as principais
-- sugestoes de contato", e, respondendo as minhas duas perguntas: "sim, aceita
-- sem conta, e os motivos estao bons". O "Quero cadastrar meu negocio" e o
-- irmao: dono de negocio pedindo para entrar no `Perto`, tambem sem conta.
--
-- ====================================================================
-- POR QUE NAO A TABELA `help_requests`, E O QUE ISSO OBRIGA
-- ====================================================================
--
-- `help_requests` existe e e a fila do botao `Ajuda` do APP. Ela NAO serve
-- aqui, por tres medicoes de 28/11:
--   1. exige conta (`POST /v1/me/help-requests` so com `Bearer`), e quem usa o
--      contato do site muitas vezes e justamente quem NAO consegue entrar;
--   2. o assunto e texto livre, e o cliente pediu MOTIVO de lista fechada;
--   3. ela diz, por escrito, "nenhum dado pessoal aqui", porque a conta ja
--      identifica quem perguntou.
--
-- Sem conta, o autor E um campo: o e-mail de resposta e a UNICA forma de
-- devolver. Isso faz destas DUAS tabelas as primeiras filas publicas com DADO
-- PESSOAL em coluna. E por isso elas NASCEM com apagamento por prazo, ao
-- contrario de toda a casa: ver ADR-0034, o worker de expurgo
-- (`src/bin/worker.ts`) e o item 4.20 da politica publicada. O portao
-- `src/tools/portao-de-retencao-declarada.ts` lista as duas, e o apagamento
-- so sobrevive enquanto a ADR carregar o trecho literal de cada uma.
--
-- ====================================================================
-- O QUE ELAS GUARDAM, E O QUE NAO
-- ====================================================================
--
-- Nenhuma tem imagem: o pedido do cliente e de formulario, nao ha esteira de
-- catalogo nem credencial de envio nesta porta publica, e carregar imagem de
-- origem anonima para perto da superficie publica e risco que a decisao nao
-- cobre. Sem arquivo, `purpose` nao e tocado.
--
-- O `ref` e o endereco OPACO que o painel usa -- 128 bits de CSPRNG em
-- base64url, 22 simbolos, a MESMA forma de `help_requests.ref` e das filas
-- administrativas. NUNCA o `id`, que e UUIDv7 e entrega a taxa de criacao
-- (SEC-001/SEC-002). E por RECADO e nao por pessoa: duas mensagens do mesmo
-- e-mail tem `ref` sem relacao, entao o painel nao monta "todos os recados da
-- Maria".
--
-- O estado e `attended_at` + `attended_by_admin_id`, que andam juntos por
-- `CHECK`, como em `help_requests`. MUDANCA DE ESTADO E NUNCA `DELETE` pela
-- porta do painel: a linha atendida fica e so sai da aba aberta. O unico
-- apagamento e o do worker, por PRAZO.
--
-- `attended_by_admin_id` aponta para `admin_accounts` e NUNCA para `users`:
-- quem marca e a operadora do painel, e o painel ja mostra o nome dela.

-- Up Migration

CREATE TABLE site_contact_messages (
  -- UUIDv7 da aplicacao, sem `DEFAULT`: quem cria a linha conhece o instante.
  id                   uuid        PRIMARY KEY,

  -- O endereco OPACO da mensagem. 128 bits em base64url, 22 simbolos. E ele
  -- que sai para o painel, e NUNCA o `id`.
  ref                  text        NOT NULL
                                   CONSTRAINT site_contact_messages_ref_unico UNIQUE
                                   CONSTRAINT site_contact_messages_ref_forma
                                   CHECK (ref ~ '^[A-Za-z0-9_-]{22}$'),

  -- O MOTIVO, lista FECHADA (cliente, 28/11/2026). Os oito valores sao os
  -- mesmos de `ContactReason` em `api/openapi.yaml`, e e la que o valor fora
  -- da lista vira 400. Este `CHECK` e a terceira linha: escrita fora da rota
  -- tambem nao cabe.
  reason               text        NOT NULL
                                   CONSTRAINT site_contact_messages_motivo
                                   CHECK (reason IN (
                                     'lost_pet', 'found_pet', 'collar_tag', 'account_access',
                                     'professional_interest', 'report_something', 'privacy_data', 'other'
                                   )),

  -- QUEM ESCREVEU. Dado pessoal, porque e sem conta. Entra na linha e sai para
  -- o painel: sem ele a mensagem e um recado que ninguem consegue devolver.
  name                 text        NOT NULL
                                   CONSTRAINT site_contact_messages_nome_tamanho
                                   CHECK (char_length(name) BETWEEN 2 AND 120),

  -- O E-MAIL de resposta. Dado pessoal, apagado por PRAZO (ADR-0034). `@` e um
  -- piso grosseiro: o formato fino e cobrado por `format: email` no contrato,
  -- antes de chegar aqui.
  email                text        NOT NULL
                                   CONSTRAINT site_contact_messages_email_tamanho
                                   CHECK (char_length(email) BETWEEN 3 AND 254
                                          AND position('@' IN email) > 1),

  -- A MENSAGEM. 4000 folgado, como em `help_requests.body`: o teto recusa com
  -- mensagem e nunca trunca.
  message              text        NOT NULL
                                   CONSTRAINT site_contact_messages_mensagem_tamanho
                                   CHECK (char_length(message) BETWEEN 2 AND 4000),

  created_at           timestamptz NOT NULL DEFAULT now(),

  -- O ESTADO. As duas colunas andam juntas por `CHECK`, como em `help_requests`.
  attended_at          timestamptz,
  attended_by_admin_id uuid        REFERENCES admin_accounts (id),
  CONSTRAINT site_contact_messages_atendida_tem_autor
    CHECK ((attended_at IS NULL) = (attended_by_admin_id IS NULL))
);

-- A FILA DO PAINEL: da mais nova para a mais velha.
CREATE INDEX site_contact_messages_da_fila ON site_contact_messages (created_at DESC);

CREATE TABLE site_establishment_interest (
  id                   uuid        PRIMARY KEY,

  ref                  text        NOT NULL
                                   CONSTRAINT site_establishment_interest_ref_unico UNIQUE
                                   CONSTRAINT site_establishment_interest_ref_forma
                                   CHECK (ref ~ '^[A-Za-z0-9_-]{22}$'),

  -- O nome do negocio, como ele se anuncia. Mesmo teto de
  -- `directory_suggestions.display_name`.
  display_name         text        NOT NULL
                                   CONSTRAINT site_establishment_interest_nome_tamanho
                                   CHECK (char_length(display_name) BETWEEN 2 AND 120),

  -- A ATIVIDADE. Os dez valores sao os de `ProfessionalKind` no contrato e de
  -- `professionals.professionals_atividades_conhecidas`; UM valor, porque o
  -- pedido publico nao tem o campo de atividades multiplas do app.
  kind                 text        NOT NULL
                                   CONSTRAINT site_establishment_interest_atividade
                                   CHECK (kind IN (
                                     'vet', 'groomer', 'walker', 'sitter', 'trainer',
                                     'clinic', 'store', 'hospital', 'boarding', 'daycare'
                                   )),

  -- O QUE a entidade E, eixo separado de `kind`. `DEFAULT 'professional'` pelo
  -- mesmo motivo de `directory_suggestions.entity_kind`.
  entity_kind          text        NOT NULL DEFAULT 'professional'
                                   CONSTRAINT site_establishment_interest_tipo_de_entidade
                                   CHECK (entity_kind IN ('professional', 'organization')),

  city                 text        NOT NULL
                                   CONSTRAINT site_establishment_interest_cidade_tamanho
                                   CHECK (char_length(city) BETWEEN 2 AND 80),

  -- A UF, duas maiusculas. Mesma forma do contrato.
  state                text        NOT NULL
                                   CONSTRAINT site_establishment_interest_uf_forma
                                   CHECK (state ~ '^[A-Z]{2}$'),

  neighborhood         text        CONSTRAINT site_establishment_interest_bairro_tamanho
                                   CHECK (neighborhood IS NULL OR char_length(neighborhood) BETWEEN 2 AND 80),

  -- O CEP, oito digitos, sem mascara. OPCIONAL. Guardado para o REVISOR e
  -- NUNCA publicado -- a mesma regra de `directory_suggestions.postal_code`
  -- (cliente, 18/10). `postal_code` ja e nome proibido em resposta sem conta
  -- (`portao-contrato-publico.ts`), e sai so para a fila do painel. ESTA
  -- COLUNA NAO LEVA A MARCA `NUNCA sai do servidor`, pelo mesmo motivo escrito
  -- na `20261017000015`: marca-la reprovaria o corpo de REQUISICAO, e o portao
  -- de colunas nao distingue entrada de saida.
  postal_code          text        CONSTRAINT site_establishment_interest_cep_forma
                                   CHECK (postal_code IS NULL OR postal_code ~ '^[0-9]{8}$'),

  -- UM contato publico do negocio: site ou Instagram (pedido do cliente). O
  -- formato de `contact_value` e conferido contra `contact_kind` na rota.
  contact_kind         text        NOT NULL
                                   CONSTRAINT site_establishment_interest_contato_tipo
                                   CHECK (contact_kind IN ('website', 'instagram')),
  contact_value        text        NOT NULL
                                   CONSTRAINT site_establishment_interest_contato_tamanho
                                   CHECK (char_length(contact_value) BETWEEN 3 AND 120),

  -- O E-MAIL de quem pede, para a revisao responder e convidar. Dado pessoal,
  -- apagado por PRAZO (ADR-0034).
  contact_email        text        NOT NULL
                                   CONSTRAINT site_establishment_interest_email_tamanho
                                   CHECK (char_length(contact_email) BETWEEN 3 AND 254
                                          AND position('@' IN contact_email) > 1),

  -- Opcional, para quem revisa. Nao e publicado.
  note                 text        CONSTRAINT site_establishment_interest_recado_tamanho
                                   CHECK (note IS NULL OR char_length(note) BETWEEN 2 AND 280),

  created_at           timestamptz NOT NULL DEFAULT now(),

  attended_at          timestamptz,
  attended_by_admin_id uuid        REFERENCES admin_accounts (id),
  CONSTRAINT site_establishment_interest_atendido_tem_autor
    CHECK ((attended_at IS NULL) = (attended_by_admin_id IS NULL))
);

CREATE INDEX site_establishment_interest_da_fila ON site_establishment_interest (created_at DESC);

COMMENT ON TABLE site_contact_messages IS
  'O FORMULARIO DE CONTATO GERAL DO SITE (cliente, 28/11/2026: "esta faltando tambem o formulario de contato geral do site, traga um campo de motivo com as principais sugestoes de contato", e "sim, aceita sem conta"). SEM CONTA: o autor e um campo (name, email), ao contrario de help_requests. QUEM ESCREVE: qualquer um, por POST /v1/public/contact, com teto por IP. QUEM LE: o painel, pela fila ordenada por created_at DESC. NAO HA DISPARO: nenhum aviso, e-mail ou push nasce daqui. DADO PESSOAL EM COLUNA (name, email), apagado por PRAZO -- ver ADR-0034, o worker e o item 4.20 da politica. MOTIVO DE LISTA FECHADA (reason), oito valores dados pelo cliente. MUDANCA DE ESTADO E NUNCA DELETE pela porta do painel: o unico apagamento e o do worker, por prazo.';

COMMENT ON COLUMN site_contact_messages.ref IS
  'O endereco opaco da mensagem: 128 bits de CSPRNG em base64url, 22 simbolos. E ELE que sai para o painel, e NUNCA o id (UUIDv7, SEC-001/SEC-002). Por recado e nao por pessoa: dois recados do mesmo e-mail tem refs sem relacao.';

COMMENT ON COLUMN site_contact_messages.email IS
  'O e-mail de resposta de quem escreveu. DADO PESSOAL, guardado porque e sem conta e e o unico canal de volta. Apagado por PRAZO (ADR-0034). Nunca aparece em superficie publica. Ela SAI, para o painel, para a revisao poder responder, e por isso NAO recebe o marcador de coluna reservada ao servidor: a frase-marca de portao-colunas-que-nao-saem fica FORA deste comentario de proposito, porque aquele portao a casa por substring e nao le negacao (escreve-la aqui, mesmo negada, marcaria email e reprovaria toda projecao legitima do nome no contrato).';

COMMENT ON COLUMN site_contact_messages.reason IS
  'O motivo do contato, lista FECHADA dada pelo cliente em 28/11/2026. Os oito valores sao os de ContactReason em api/openapi.yaml. Fechada e nao texto livre porque e isso que deixa a fila do painel filtrar por assunto.';

COMMENT ON COLUMN site_contact_messages.attended_at IS
  'Quando alguem do painel marcou como atendida. NULA = na fila. Coluna de DATA e nao booleano, como em help_requests. MUDANCA DE ESTADO E NUNCA DELETE pela porta do painel. Anda junto com attended_by_admin_id, e o CHECK site_contact_messages_atendida_tem_autor cobra as duas.';

COMMENT ON TABLE site_establishment_interest IS
  'O "QUERO CADASTRAR MEU NEGOCIO" DO SITE (cliente, 28/11/2026). O proprio dono pede, sem conta, para entrar no Perto. E o irmao sem conta de suggestDirectoryEntry: aquela e a comunidade indicando um terceiro, com conta; esta e o dono falando de si, sem conta, e por isso coleta contact_email -- o canal de volta. NAO PUBLICA NADA: grava fila de revisao, e a entrada do diretorio continua sendo trabalho do painel (ADR-0011, convite e aceite). SEM documento (CNPJ/CRMV), SEM pessoa fisica de terceiro, SEM imagem. QUEM ESCREVE: qualquer um, por POST /v1/public/establishment-interest, com teto por IP. QUEM LE: o painel. DADO PESSOAL EM COLUNA (contact_email), apagado por PRAZO (ADR-0034). O CEP e guardado para o revisor e nunca publicado.';

COMMENT ON COLUMN site_establishment_interest.postal_code IS
  'O CEP do negocio, oito digitos sem mascara. OPCIONAL. Guardado para o REVISOR e NUNCA publicado (cliente, 18/10: "pode armazenar o cep sim!"). Mesma regra de directory_suggestions.postal_code. NAO recebe o marcador de coluna reservada ao servidor, pelo mesmo motivo da 20261017000015: esse marcador reprovaria o corpo de requisicao, e o portao de colunas nao distingue entrada de saida (a frase-marca fica FORA deste comentario de proposito, porque o portao a casa por substring e nao le negacao). A regra de superficie publica continua inteira: postal_code ja e nome proibido em resposta sem conta.';

COMMENT ON COLUMN site_establishment_interest.contact_email IS
  'O e-mail de quem pede, para a revisao responder e convidar. DADO PESSOAL, apagado por PRAZO (ADR-0034). Nunca aparece em superficie publica. SAI para o painel, entao NAO recebe o marcador de coluna reservada ao servidor (a frase-marca fica FORA deste comentario de proposito, porque o portao a casa por substring e nao le negacao).';

COMMENT ON COLUMN site_establishment_interest.attended_at IS
  'Quando alguem do painel marcou como atendido. NULA = na fila. MUDANCA DE ESTADO E NUNCA DELETE pela porta do painel. Anda junto com attended_by_admin_id pelo CHECK site_establishment_interest_atendido_tem_autor.';

-- Down Migration

DROP INDEX site_establishment_interest_da_fila;
DROP TABLE site_establishment_interest;
DROP INDEX site_contact_messages_da_fila;
DROP TABLE site_contact_messages;
