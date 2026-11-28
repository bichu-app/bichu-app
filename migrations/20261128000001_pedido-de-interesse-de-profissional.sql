-- O PEDIDO DE INTERESSE DO PROFISSIONAL (pedido do cliente, 28/11/2026):
-- *"na pagina de profissionais precisamos criar um formulario de cadastro para
-- que os profissionais liberais, clinicas, etc possam demonstrar o interesse
-- que querem estar dentro da plataforma. Nesse cenario o time da bichu ira
-- cadastrar esses dados no app."*
--
-- ====================================================================
-- O QUE ESTA TABELA E, E POR QUE ELA NAO E `directory_suggestions`
-- ====================================================================
--
-- As duas sao fila de revisao de `Perto`, e param aqui as semelhancas. Seis
-- diferencas foram medidas antes de esta tabela existir, e a quarta e a que
-- decide:
--
--  1. QUEM MANDA. A indicacao vem de um tutor com conta e contato verificado.
--     O pedido de interesse vem do proprio estabelecimento, SEM CONTA NENHUMA.
--     Por isso nao ha `suggested_by_user_id` aqui, e por isso esta tabela nao
--     precisa da funcao de registro que a outra tem: nao ha coluna de autoria
--     marcada como proibida em `src/`.
--  2. QUANTO ELE MANDA. A indicacao tem nove campos, uma atividade e um
--     contato. O pedido tem dezesseis campos do estabelecimento, ate dez
--     atividades, telefone e site, mais o endereco de rua inteiro.
--  3. QUEM E O ASSUNTO. Na indicacao o assunto e um terceiro, e o painel
--     esconde de proposito quem indicou. Aqui o assunto e quem escreveu, e a
--     equipe PRECISA saber quem e para poder responder. Daqui saem
--     `submitter_name`, `submitter_email` e `submitter_role`, que a indicacao
--     nao tem e nao poderia ter.
--  4. AS IMAGENS. A indicacao aceita logotipo e fotos que NUNCA viram o
--     perfil: a aprovacao grava `logo_image_id` e `photo_image_id` da entrada
--     como nulos (`fila-de-indicacoes.ts`). Aqui o ponto inteiro do pedido do
--     cliente e que o logotipo e a capa que o profissional enviou SEJAM o
--     logotipo e a capa do perfil.
--  5. O DIREITO SOBRE A IMAGEM. O tutor nao e dono do logotipo que ele mandou.
--     O profissional e, e pode autorizar o uso. Daqui sai `consent_at`.
--  6. A CONTENCAO DE ABUSO. A indicacao se segura em cinco por conta a cada
--     vinte e quatro horas, e isso funciona porque existe conta. Aqui nao
--     existe, e o teto e por faixa de rede mais o teto vitalicio de imagem por
--     pedido, no molde do achador sem conta.
--
-- REUSAR `directory_suggestions` custaria mais que esta tabela, e foi medido:
-- `suggested_by_user_id` e `NOT NULL` com chave estrangeira para `users`, e o
-- profissional nao tem conta. Seria preciso afrouxar uma coluna de uma tabela
-- em uso, acrescentar seis colunas novas, e fazer a aprovacao copiar as
-- imagens quando o pedido vem de um lado e nao do outro. Isso mexe no fluxo do
-- tutor, que funciona hoje.
--
-- ====================================================================
-- NADA AQUI E PUBLICO ANTES DA APROVACAO, E ISSO E A TABELA INTEIRA
-- ====================================================================
--
-- Esta tabela **nao publica nada**, nem agora nem automaticamente depois. Ela
-- e demonstracao de interesse, e nao autocadastro: a equipe do bichu le, e e a
-- equipe que cadastra o perfil. Nenhuma operacao publica de leitura toca esta
-- tabela, e nenhuma coluna dela sai em superficie publica.
--
-- Isso vale tambem para as duas imagens, e e por isso que elas tem proposito
-- PROPRIO (abaixo): imagem que ninguem revisou nao aparece para ninguem.
--
-- ====================================================================
-- OS DOIS PROPOSITOS NOVOS DE IMAGEM, E O QUE ELES AINDA NAO FAZEM
-- ====================================================================
--
-- `directory_interest_logo` e `directory_interest_photo` entram como o decimo
-- segundo e o decimo terceiro propositos da esteira de imagem de catalogo
-- (ADR-0007, ADR-0027 item 10). Nao e esteira nova: teto de bytes, formato de
-- saida, higiene de EXIF, escada de qualidade, derivadas por layout e
-- varredura de vencidos ja moram la.
--
-- Eles reusam `DERIVADAS_DA_LOGO` e `DERIVADAS_DA_FOTO_DO_LOCAL`, as MESMAS
-- constantes do painel e nao copias dos numeros, porque a geometria e a mesma:
-- um quadrado ao lado do nome, e a faixa do topo da ficha. A consequencia
-- pratica importa: a imagem sai desta esteira com derivadas identicas as que o
-- painel produz, entao adotar o ponteiro depois nao exige reprocessar nada.
--
-- **MAS O PROPOSITO E SEPARADO DE `directory_logo` E DE `directory_photo`**,
-- pela MESMA razao, escrita por extenso, que separou
-- `directory_suggestion_logo` de `directory_logo` na `20261029000004`: o que
-- impede a imagem de um pedido nao revisado de chegar ao `Perto` nao e prosa, e
-- o T9, o proposito que amarra o envio ao destino. `imagemDoEnvio` exige
-- `purpose = 'directory_logo'` para aceitar um `upload_id` em
-- `professionals.logo_image_id`, e um envio desta rota nao casa esse proposito.
--
-- **E A EXCECAO A ESSA CERCA E NOMEADA, E NAO IMPLICITA.** A aprovacao de um
-- pedido de interesse ADOTA o ponteiro da imagem para a entrada, e isso
-- atravessa a LETRA do T9. Atravessa a letra e cumpre o PROPOSITO dela: a cerca
-- existe para exigir que um HUMANO decida antes de imagem de usuario ir para
-- superficie publica, e na aprovacao o administrador e exatamente esse humano.
--
-- A excecao vale so por esse caminho, so para imagem que pertence ao pedido que
-- aquele administrador esta aprovando, e e cobrada nas DUAS metades por teste
-- de integracao: o ponteiro aceito naquele caso, e RECUSADO em qualquer outro.
-- Isca que so prova o lado que passa nao vale. O motivo inteiro esta na emenda 2
-- do ADR-0011.
--
-- **O QUE ESTA MIGRACAO NAO FAZ, e cada ausencia e decisao de 28/11/2026:**
--
--  - **nao escreve `professionals.source` nem `professionals.claim_status`, e
--    isso e DECISAO DO CLIENTE e nao pendencia.** Ele escolheu, em 28/11/2026,
--    guardar o consentimento so na linha do pedido, como historico: a entrada
--    aprovada continua nascendo `source = 'import'` e
--    `claim_status = 'unclaimed'`, exatamente como hoje. Nenhum valor novo
--    entra em `professionals_source_check`, e o `'self'` que existe ali desde a
--    `20260921000002` continua sem porta.
--
--    O CUSTO FOI DITO A ELE E ACEITO, e fica escrito aqui para ninguem o
--    descobrir sozinho depois: quem olha uma entrada do diretorio **nao
--    distingue** o negocio que pediu para entrar do negocio que foi importado,
--    e o site **nao pode** dizer que o profissional pediu para estar la, porque
--    o dado que sustentaria a frase nao vive na entrada. Ele vive aqui, nesta
--    tabela, e so aqui. Ver a emenda 2 do ADR-0011;
--  - **nao toca `directory_suggestions`.** A fila do tutor fica exatamente
--    como esta;
--  - **nao mexe em `sanitize_status`.** Aquela e a outra esteira
--    (`upload_intents`, foto de pet e de achado), e mexer nela seria criar o
--    segundo caminho que o proposito separado existe para nao criar.
--
-- ====================================================================
-- REGRAS DA CASA QUE ESTA MIGRACAO SEGUE, E NAO REINVENTA
-- ====================================================================
--
-- - **`CHECK` e nunca `enum` nativo**, pelo motivo 3 do cabecalho da
--   `20260921000002`: acrescentar valor a `enum` nativo e DDL, e o ponto e nao
--   precisar de DDL com produto no ar.
-- - **A coluna de estado se chama `review_status`, e nao `state`.** `state`
--   aqui e a UF, como em `professionals`, em `network_events` e em
--   `directory_suggestions`. Duas colunas com o mesmo nome e sentidos
--   diferentes e defeito esperando quem leia rapido.
-- - **`kinds` e `text[]` com `<@`**, e nao texto grudado com separador nem
--   tabela de ligacao: a forma e a da `20261020000015`, e o `CHECK` de
--   pertinencia e o dela, caractere a caractere. `cardinality` de 1 a 10
--   acompanha o tamanho da lista fechada, pela regra de
--   `professionals_atividades_tamanho`.
-- - **O site tem `CHECK` so de TAMANHO**, e isso e deliberado: a decisao esta
--   escrita em `professionals.site_url` (`20261020000014`). Regex no banco
--   viveria em dois lugares que divergiriam, e a autoridade do formato e
--   `src/shared/url/endereco-completo.ts`.
-- - **`RAISE NOTICE` nao serve de aviso neste projeto**: `node-pg-migrate`
--   descarta `NOTICE` e `WARNING`, e ninguem le. O que precisa ser recusado e
--   recusado com `RAISE EXCEPTION`.
--
-- ====================================================================
-- A CREDENCIAL DO PEDIDO, E POR QUE ELA NAO E A DO ACHADOR
-- ====================================================================
--
-- O formulario precisa mandar imagem sem conta, e foi medido que **nao existe
-- upload aberto neste contrato**: a varredura das trinta operacoes com
-- `security: []` nao acha nenhuma de upload. O unico caminho de quem nao tem
-- conta e o do achador, e ele e autorizado por `finderToken`, um token opaco
-- emitido so por `POST /tags/{code}/found-reports`, preso a uma conversa.
--
-- Entao aquele desenho serve de MOLDE e a peca nao serve: o pedido precisa da
-- propria credencial. Ela mora aqui, nas duas colunas `interest_token_*`, com a
-- forma de `found_reports.finder_token_hash` (`20260917000007`): so o SHA-256
-- de 32 bytes e guardado, nunca o token, e a validade e explicita.

-- Up Migration

-- ---------------------------------------------------------------------------
-- 1. OS DOIS PROPOSITOS NOVOS, nas duas tabelas da esteira
-- ---------------------------------------------------------------------------
--
-- Os dois `CHECK` sao REESCRITOS e os TREZE valores ficam listados um a um nas
-- duas tabelas: a primeira versao de uma migracao de vitrine deste projeto
-- APAGOU tres valores ao reescrever, e e por isso que
-- `tests/integration/conjunto-exato-dos-checks.test.ts` fixa o conjunto exato
-- nas duas.

ALTER TABLE catalog_upload_intents
  DROP CONSTRAINT catalog_upload_intents_proposito;
ALTER TABLE catalog_upload_intents
  ADD CONSTRAINT catalog_upload_intents_proposito
  CHECK (purpose IN ('store_item', 'network_event',
                     'directory_logo', 'directory_photo', 'directory_gallery',
                     'directory_suggestion_logo', 'directory_suggestion_photo',
                     'directory_interest_logo', 'directory_interest_photo',
                     'user_photo', 'user_showcase', 'user_publication',
                     'pet_cover'));

ALTER TABLE catalog_images
  DROP CONSTRAINT catalog_images_proposito;
ALTER TABLE catalog_images
  ADD CONSTRAINT catalog_images_proposito
  CHECK (purpose IN ('store_item', 'network_event',
                     'directory_logo', 'directory_photo', 'directory_gallery',
                     'directory_suggestion_logo', 'directory_suggestion_photo',
                     'directory_interest_logo', 'directory_interest_photo',
                     'user_photo', 'user_showcase', 'user_publication',
                     'pet_cover'));

COMMENT ON COLUMN catalog_upload_intents.purpose IS
  'O proposito, gravado no envio: a escrita que confirma exige o MESMO (T9). `directory_interest_logo` e `directory_interest_photo` entraram em 28/11/2026 (pedido do cliente: precisamos que eles enviem o nome, foto de capa, logotipo e todas as informacoes necessarias que tem no cadastro do backoffice) e sao as duas imagens do PEDIDO DE INTERESSE de um estabelecimento sem conta, confirmadas em directory_interest_requests.logo_image_id e .photo_image_id. Sao SEPARADOS de directory_logo e directory_photo pela MESMA razao que separou directory_suggestion_logo de directory_logo: imagem de pedido que ninguem revisou nao aparece em superficie publica, e o proposito e a conferencia que nao depende de ninguem lembrar. O AUTOR DELES E O PROPRIO PEDIDO (`interest_request_id`), que e o TERCEIRO autor desta tabela desde 28/11/2026: nao ha conta de usuario nem sessao de painel, porque quem preenche o formulario publico nao tem nenhuma das duas. Autor nulo nao era opcao, e isso foi medido e nao suposto: `catalog_upload_intents_um_autor` exigia EXATAMENTE UM entre `admin_account_id` e `user_id`, entao envio sem autor era recusado pelo banco. O ponteiro para o pedido e melhor que a ausencia por uma razao de seguranca e nao de arrumacao: e ele que permite a confirmacao conferir, na clausula WHERE, que aquele `upload_id` pertence AQUELE pedido, do mesmo jeito que a indicacao confere a conta. `pet_cover` entrou em 06/11/2026 e e a FOTO DE CAPA 16:9 da ficha do pet, confirmada em pets.cover_image_id, com derivadas PROPRIAS e piso de LARGURA 1280. `directory_suggestion_photo` entrou em 30/10/2026 e `directory_suggestion_logo` em 29/10/2026, os dois com autor de usuario. `directory_logo`, `directory_photo` e `directory_gallery` tem autor em `admin_account_id`: quem sobe e o administrador no painel.';

COMMENT ON COLUMN catalog_images.purpose IS
  'O proposito da imagem, copiado do envio que a originou. `directory_interest_logo` e `directory_interest_photo` (28/11/2026) sao as duas imagens do pedido de interesse: o logotipo reusa DERIVADAS_DA_LOGO (card 512 quadrado, piso de largura 256) e a capa reusa DERIVADAS_DA_FOTO_DO_LOCAL (banner 1280 x 720 e card 1024 x 576, piso de largura 600). As constantes sao as MESMAS do painel e nao copias dos numeros, e a consequencia e deliberada: a imagem sai desta esteira com derivadas identicas as que o painel produz, entao adotar o ponteiro na aprovacao nao exige reprocessar nada. `pet_cover` (06/11/2026) e a foto de capa 16:9 da ficha do pet: derivadas `banner` 1280 x 720 e `card` 1024 x 576, as duas cortadas em 16:9. SEM `thumb`: nenhuma lista de pets mostra a capa, e derivada que ninguem baixa e byte pago sem leitor.';

-- ---------------------------------------------------------------------------
-- 2. A TABELA DO PEDIDO
-- ---------------------------------------------------------------------------

CREATE TABLE directory_interest_requests (
  id                        uuid        PRIMARY KEY,

  -- O identificador que o pedido devolve no recibo, e o numero que a tela
  -- manda a pessoa guardar: 128 bits aleatorios em base64url, porque um UUIDv7
  -- carrega o instante de criacao dentro (ADR-0010 item 6). Mesmo desenho e
  -- mesmo formato de `directory_suggestions.ref`.
  ref                       text        NOT NULL
                            CONSTRAINT directory_interest_requests_ref_formato
                            CHECK (ref ~ '^[A-Za-z0-9_-]{20,32}$'),

  -- A CREDENCIAL DO PEDIDO. Ela existe porque o formulario e publico e precisa
  -- autorizar o envio das duas imagens, e nao ha conta nem sessao de painel
  -- para fazer isso. Forma copiada de `found_reports.finder_token_hash`
  -- (`20260917000007`): so o SHA-256 de 32 bytes, nunca o token.
  --
  -- A validade e EXPLICITA e nao derivada de `created_at`: janela calculada a
  -- partir de outra coluna vira duas definicoes no dia em que o numero muda.
  interest_token_hash       bytea       NOT NULL
                            CONSTRAINT directory_interest_requests_token_sha256
                            CHECK (octet_length(interest_token_hash) = 32),

  interest_token_expires_at timestamptz NOT NULL,

  -- ------------------------------------------------------------------
  -- O ESTABELECIMENTO. Os tetos sao os de `AdminDirectoryEntryInput`, campo
  -- por campo, porque o formulario publico pede o MESMO cadastro que o painel
  -- ja usa. Nenhum limite foi escolhido aqui.
  -- ------------------------------------------------------------------

  display_name              text        NOT NULL
                            CONSTRAINT directory_interest_requests_nome_tamanho
                            CHECK (char_length(display_name) BETWEEN 2 AND 120),

  -- A MESMA forma de `professionals.kinds` (`20261020000015`): `text[]` com
  -- `<@`, e nao texto grudado com separador. A lista fechada e a de dez valores
  -- da `20261029000002`, caractere a caractere.
  --
  -- `<@` aceita a lista VAZIA, e quem a proibe e o `CHECK` de cardinalidade,
  -- exatamente como em `professionals`.
  kinds                     text[]      NOT NULL
                            CONSTRAINT directory_interest_requests_atividades_conhecidas
                            CHECK (kinds <@ ARRAY['vet', 'groomer', 'walker',
                                                  'sitter', 'trainer', 'clinic',
                                                  'store', 'hospital',
                                                  'boarding', 'daycare']::text[]),

  -- O teto E o tamanho da lista fechada, e nao um numero redondo: deixa-lo
  -- abaixo recusaria um estabelecimento que legitimamente faz todas as
  -- atividades, com a recusa vindo do teto e nao do vocabulario.
  CONSTRAINT directory_interest_requests_atividades_tamanho
  CHECK (cardinality(kinds) BETWEEN 1 AND 10),

  -- Os MESMOS dois valores, na mesma ordem, de `professionals_entity_kind_check`
  -- e de `directory_suggestions_tipo_de_entidade_conhecido`. `DEFAULT` em vez
  -- de obrigatorio, como no contrato: ausente vale `professional`.
  entity_kind               text        NOT NULL DEFAULT 'professional'
                            CONSTRAINT directory_interest_requests_tipo_de_entidade_conhecido
                            CHECK (entity_kind IN ('professional', 'organization')),

  about                     text
                            CONSTRAINT directory_interest_requests_apresentacao_tamanho
                            CHECK (about IS NULL OR char_length(about) BETWEEN 2 AND 2000),

  -- ------------------------------------------------------------------
  -- ONDE ELE ATENDE. Rotulo de texto, nunca ponto no mapa (ADR-0006): nao ha
  -- geocodificacao neste caminho, e o CEP nao vira coordenada. O ponto do mapa
  -- e trabalho do painel.
  --
  -- CIDADE, UF E TELEFONE SAO `NOT NULL`, e os outros nao, e a razao e medida:
  -- os tres sao exatamente o que `AdminDirectoryEntryMissingField` cobra para
  -- um perfil poder ir ao ar. Sem eles a equipe nao consegue publicar sem
  -- voltar a falar com quem pediu, e e por isso que o formulario os marca como
  -- obrigatorios e os outros nao.
  -- ------------------------------------------------------------------

  postal_code               text
                            CONSTRAINT directory_interest_requests_cep_formato
                            CHECK (postal_code IS NULL OR postal_code ~ '^[0-9]{8}$'),

  street                    text
                            CONSTRAINT directory_interest_requests_logradouro_tamanho
                            CHECK (street IS NULL OR char_length(street) BETWEEN 2 AND 120),

  -- Texto, e nao inteiro: `s/n`, `120A` e `KM 32` sao numeros de porta. Mesma
  -- decisao de `professionals.street_number`.
  street_number             text
                            CONSTRAINT directory_interest_requests_numero_tamanho
                            CHECK (street_number IS NULL OR char_length(street_number) BETWEEN 1 AND 20),

  complement                text
                            CONSTRAINT directory_interest_requests_complemento_tamanho
                            CHECK (complement IS NULL OR char_length(complement) BETWEEN 1 AND 80),

  neighborhood              text
                            CONSTRAINT directory_interest_requests_bairro_tamanho
                            CHECK (neighborhood IS NULL OR char_length(neighborhood) BETWEEN 2 AND 80),

  city                      text        NOT NULL
                            CONSTRAINT directory_interest_requests_cidade_tamanho
                            CHECK (char_length(city) BETWEEN 2 AND 80),

  state                     text        NOT NULL
                            CONSTRAINT directory_interest_requests_uf_tamanho
                            CHECK (char_length(state) = 2),

  -- ------------------------------------------------------------------
  -- COMO O TUTOR FALA COM ELE. Contato PUBLICO da entidade, divulgado por ela
  -- para ser contratada, e nunca o de uma pessoa fisica: o contato da pessoa
  -- que preencheu fica nas colunas `submitter_*`, que nao saem em lugar nenhum.
  -- ------------------------------------------------------------------

  phone_e164                text        NOT NULL
                            CONSTRAINT directory_interest_requests_telefone_formato
                            CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),

  -- `CHECK` so de TAMANHO, de proposito: a decisao esta escrita em
  -- `professionals.site_url`. A autoridade do formato e
  -- `src/shared/url/endereco-completo.ts`, e regex aqui seria a segunda
  -- definicao, que divergiria.
  site_url                  text
                            CONSTRAINT directory_interest_requests_site_tamanho
                            CHECK (site_url IS NULL OR char_length(site_url) BETWEEN 9 AND 261),

  -- ------------------------------------------------------------------
  -- AS DUAS IMAGENS. Singulares e com unicidade global, pela razao de
  -- `directory_suggestions.logo_image_id`: a logo e UMA porque e a marca, a
  -- capa e UMA porque e a faixa do topo, e a mesma imagem de catalogo nao serve
  -- a dois pedidos. A unicidade e o que da rede embaixo da recusa
  -- `400 upload_not_usable` em vez de deixa-la virar `500` numa colisao.
  --
  -- `ON DELETE` nao e declarado, e o padrao `NO ACTION` e o desfecho certo:
  -- apagar a imagem com o pedido de pe recusa. O pedido nao se apaga na
  -- pratica, ele e decidido, e o estado fica.
  --
  -- ANULAVEIS e sem `DEFAULT`: pedido sem imagem e estado normal, e as duas
  -- sao opcionais no formulario. Perfil sem imagem entra no aplicativo igual.
  -- ------------------------------------------------------------------

  logo_image_id             uuid
                            CONSTRAINT directory_interest_requests_logotipo_unico UNIQUE
                            REFERENCES catalog_images (id),

  photo_image_id            uuid
                            CONSTRAINT directory_interest_requests_capa_unica UNIQUE
                            REFERENCES catalog_images (id),

  -- ------------------------------------------------------------------
  -- QUEM A EQUIPE PROCURA. Estas quatro colunas nao existem no cadastro do
  -- backoffice, e sao a diferenca de audiencia em relacao a
  -- `directory_suggestions`: la quem indicou e escondido de proposito, porque o
  -- assunto e um terceiro. Aqui o assunto e quem escreveu, e a equipe precisa
  -- do nome e do e-mail para poder responder sobre ESTE pedido.
  --
  -- Elas nao saem em superficie publica, e nunca saem no recibo: o que a pessoa
  -- recebe de volta e o `ref` e mais nada.
  -- ------------------------------------------------------------------

  submitter_name            text        NOT NULL
                            CONSTRAINT directory_interest_requests_contato_nome_tamanho
                            CHECK (char_length(submitter_name) BETWEEN 2 AND 120),

  -- `citext`, como `users.email`: caixa nao distingue endereco de e-mail, e
  -- guardar em coluna sensivel a caixa faria a mesma pessoa virar duas.
  -- Sem `CHECK` de formato, pela mesma decisao de `users.email`: a conferencia
  -- e da aplicacao, e regex de e-mail no banco e a segunda definicao.
  submitter_email           citext      NOT NULL
                            CONSTRAINT directory_interest_requests_contato_email_tamanho
                            CHECK (char_length(submitter_email) BETWEEN 3 AND 254),

  -- Lista fechada, e ANULAVEL porque "prefiro nao dizer" e resposta legitima
  -- do formulario. Campo livre aqui nao tria fila nenhuma.
  submitter_role            text
                            CONSTRAINT directory_interest_requests_papel_conhecido
                            CHECK (submitter_role IN ('owner', 'manager', 'staff', 'other')),

  -- ------------------------------------------------------------------
  -- O CONSENTIMENTO, em TRES colunas, e nenhuma delas e um booleano
  -- ------------------------------------------------------------------
  --
  -- Ele existe porque o direito sobre o logotipo e de quem o manda, e porque o
  -- que o profissional autoriza aqui e a exibicao do nome, das atividades, do
  -- bairro, da cidade, da UF, do telefone, do site e das imagens. Telefone de
  -- profissional autonomo e dado pessoal, e e isso que esta sendo autorizado.
  --
  -- **POR QUE O TEXTO, E NAO SO O INSTANTE NEM UM PONTEIRO PARA A VERSAO.** A
  -- primeira versao desta migracao tinha so `consent_at`, e estava abaixo do
  -- padrao que este repositorio ja fixou para o UNICO outro consentimento de
  -- quem nao tem conta. A razao esta escrita em `FinderContactShareConsent` do
  -- contrato e vale palavra por palavra aqui:
  --
  --   quem consente nao tem conta, entao nao ha perfil onde reconsultar o que
  --   ele aceitou, e este registro e a unica evidencia que existe. Ponteiro
  --   passa a mentir sobre todo consentimento antigo no dia em que o texto
  --   mudar, e mente em silencio.
  --
  -- E o reforco que decide: em 28/11/2026 o cliente escolheu guardar o
  -- consentimento SO na linha do pedido, como historico. Isso torna a qualidade
  -- deste registro mais importante e nao menos, porque ele e a unica prova que
  -- vai existir. `consent_at` sozinho provaria que alguem marcou uma caixa, nao
  -- o que essa pessoa leu.
  --
  -- **O SERVIDOR NAO GRAVA TEXTO QUE O CLIENTE MANDE.** O cliente informa a
  -- VERSAO que exibiu, e o servidor resolve essa versao para o texto que ele
  -- mesmo publica (`src/modules/professionals/domain/consentimento-do-pedido-de-interesse.ts`,
  -- que e APENDA) e grava ESSE. Texto vindo do cliente nao provaria nada,
  -- porque o cliente e a parte interessada. Versao desconhecida e `400`.
  --
  -- **Nao ha coluna `purpose` aqui**, ao contrario de `finder_contact_consents`,
  -- e a ausencia e decisao: la a tabela guarda consentimentos de finalidades
  -- possivelmente diferentes, e a finalidade e o limite do consentimento. Aqui a
  -- TABELA e a finalidade: existir uma linha em `directory_interest_requests`
  -- quer dizer "pedi para aparecer no Perto", e nao ha segunda finalidade que
  -- caiba nela. Uma coluna de um valor so seria vocabulario sem escolha.
  --
  -- Os tres sao `NOT NULL` porque pedido sem consentimento nao e pedido: a caixa
  -- e obrigatoria no formulario, e uma linha sem ela seria dado pessoal guardado
  -- sem base.

  -- QUANDO. E o quando que prova o consentimento depois.
  consent_at                timestamptz NOT NULL,

  -- A VERSAO do texto exibido. Rotulo de versao, nunca texto: mesmo teto de
  -- `terms_acceptances.version` e de `FinderContactShareConsent.consent_version`.
  consent_version           text        NOT NULL
                            CONSTRAINT directory_interest_requests_versao_do_consentimento_nao_vazia
                            CHECK (btrim(consent_version) <> ''),

  -- O TEXTO EXATO que a pessoa leu, naquele dia. Quem recusa o vazio e o
  -- Postgres, e nao a disciplina de quem escreve o repositorio.
  consent_text              text        NOT NULL
                            CONSTRAINT directory_interest_requests_texto_do_consentimento_nao_vazio
                            CHECK (btrim(consent_text) <> ''),

  -- ------------------------------------------------------------------
  -- A REVISAO. Nasce `pending` pelo `DEFAULT` da tabela, e nao por parametro de
  -- quem chama: estado inicial que viaja no corpo e estado que um dia chega
  -- diferente.
  --
  -- `approved` NAO quer dizer que a entrada esta no ar. Quer dizer que a
  -- revisao aceitou seguir, e o que acontece depois disso e o caminho de
  -- aprovacao, que esta migracao deliberadamente nao cria.
  -- ------------------------------------------------------------------

  review_status             text        NOT NULL DEFAULT 'pending'
                            CONSTRAINT directory_interest_requests_revisao_conhecida
                            CHECK (review_status IN ('pending', 'approved', 'declined')),

  created_at                timestamptz NOT NULL DEFAULT now(),

  -- Nulo ENQUANTO pendente, preenchido quando alguem decidiu. As duas andam
  -- juntas por restricao e nao por combinado: um pedido decidido sem instante,
  -- ou pendente com instante, e estado que nenhuma tela sabe desenhar.
  decided_at                timestamptz,

  -- O motivo da recusa, escrito pelo administrador. Nao e publicado e nao
  -- chega a quem pediu por este campo. Mesmo teto de
  -- `directory_suggestions.decline_reason`.
  decline_reason            text
                            CONSTRAINT directory_interest_requests_motivo_tamanho
                            CHECK (decline_reason IS NULL OR char_length(decline_reason) BETWEEN 2 AND 280),

  -- A entrada do diretorio que a aprovacao produziu. Nula em tudo que nao foi
  -- aprovado. Sem `ON DELETE` de proposito (`NO ACTION`): nao ha apagar entrada
  -- neste produto (retirar e `status = 'removed'`), e se alguem escrever um
  -- `DELETE` um dia o banco vai recusar em vez de apagar a memoria de uma
  -- revisao.
  --
  -- Ela existe desde o primeiro dia porque e ela que diz que aprovar nao e
  -- publicar: a entrada pode nascer em rascunho, e o pedido aponta para a
  -- entrada e nao para a publicacao dela.
  approved_entry_id         uuid        REFERENCES professionals (id),

  CONSTRAINT directory_interest_requests_ref_unico UNIQUE (ref),

  CONSTRAINT directory_interest_requests_decisao_tem_instante
  CHECK ((review_status = 'pending') = (decided_at IS NULL)),

  -- De UMA VIA, como em `directory_suggestions`: que o recusado TENHA motivo e
  -- garantido pelo corpo obrigatorio da operacao de recusa, e nao por `CHECK`.
  CONSTRAINT directory_interest_requests_motivo_so_na_recusa
  CHECK (decline_reason IS NULL OR review_status = 'declined'),

  CONSTRAINT directory_interest_requests_entrada_so_na_aprovacao
  CHECK (approved_entry_id IS NULL OR review_status = 'approved'),

  -- A MESMA imagem nao pode ser o logotipo E a capa do mesmo pedido. As duas
  -- colunas tem `UNIQUE` proprio, e nenhum dos dois alcanca o par: `UNIQUE` em
  -- `logo_image_id` nao sabe o que ha em `photo_image_id`. Sem este `CHECK`, um
  -- pedido com o quadrado de 256 nos dois campos passaria, e o painel desenharia
  -- a logo como faixa do topo.
  CONSTRAINT directory_interest_requests_logotipo_nao_e_a_capa
  CHECK (logo_image_id IS NULL
         OR photo_image_id IS NULL
         OR logo_image_id <> photo_image_id)
);

COMMENT ON TABLE directory_interest_requests IS
  'A DEMONSTRACAO DE INTERESSE de um estabelecimento que quer estar no bichu (pedido do cliente, 28/11/2026). Nao e autocadastro e nao publica nada: a equipe do bichu le o pedido e e ela que cadastra o perfil. Nenhuma coluna desta tabela sai em superficie publica, e nenhuma operacao publica de leitura a toca. Nao e directory_suggestions: la quem manda e um tutor com conta e o assunto e um terceiro, aqui quem manda e o proprio estabelecimento sem conta nenhuma, e as imagens que ele envia existem para VIRAR a logo e a capa do perfil, ao contrario da indicacao, que as aceita e grava nulos na aprovacao. Sem coordenada e sem geocodificacao (ADR-0006), e sem documento (CNPJ e registro profissional ficaram deliberadamente fora, decisao do cliente de 28/11/2026): eles nao existem nem no backoffice nem no contrato, e pedi-los no formulario publico seria decisao nova.';

COMMENT ON COLUMN directory_interest_requests.ref IS
  'O identificador opaco que sai no recibo, e o numero que a tela manda a pessoa guardar: 128 bits aleatorios em base64url, porque um UUIDv7 carregaria o instante de criacao dentro (ADR-0010 item 6). Mesmo desenho e mesmo formato de directory_suggestions.ref.';

COMMENT ON COLUMN directory_interest_requests.interest_token_hash IS
  'A CREDENCIAL DO PEDIDO, guardada so como SHA-256 de 32 bytes, nunca o token. Ela existe porque foi MEDIDO que nao ha upload aberto neste contrato: a varredura das operacoes com security vazio nao acha nenhuma de upload, e o unico caminho de quem nao tem conta e o do achador, autorizado por finderToken e preso a uma conversa. Aquele desenho serve de molde e a peca nao serve, entao o pedido tem a propria credencial. Forma copiada de found_reports.finder_token_hash. O token autoriza APENAS as duas intencoes de envio de imagem deste pedido, e nao da leitura de nada: nao existe operacao publica que devolva o conteudo de um pedido.';

COMMENT ON COLUMN directory_interest_requests.interest_token_expires_at IS
  'A validade da credencial, EXPLICITA e nao derivada de created_at: janela calculada a partir de outra coluna vira duas definicoes no dia em que o numero muda. Mesma forma de found_reports.finder_token_expires_at.';

COMMENT ON COLUMN directory_interest_requests.kinds IS
  'As ATIVIDADES do estabelecimento, de 1 a 10, na MESMA forma de professionals.kinds (text[] com <@, nunca texto grudado com separador) e com a MESMA lista fechada de dez valores. ONG nao e atividade e nao esta aqui: o que a entrada E fica em entity_kind, que e o outro eixo. O <@ aceita lista vazia, e quem a proibe e directory_interest_requests_atividades_tamanho.';

COMMENT ON COLUMN directory_interest_requests.city IS
  'Rotulo de texto, nunca endereco e nunca origem de ponto (ADR-0006). NOT NULL porque cidade e um dos tres campos que AdminDirectoryEntryMissingField cobra para um perfil poder ir ao ar: sem ele a equipe nao consegue publicar sem voltar a falar com quem pediu.';

COMMENT ON COLUMN directory_interest_requests.state IS
  'A UF, duas letras. E por ESTA coluna que a de estado da revisao se chama review_status, como em professionals, network_events e directory_suggestions. NOT NULL pela mesma razao de city.';

COMMENT ON COLUMN directory_interest_requests.phone_e164 IS
  'O telefone COMERCIAL em E.164, publicado de proposito pela entidade que quer aparecer para ser contratada. NOT NULL porque ele e o UNICO canal que a publicacao cobra (AdminDirectoryEntryMissingField), e site_url nao entra naquela lista: entrada com site e sem telefone continua nao publicavel. Deliberadamente diferente do telefone de conta de usuario, que aceita so Brasil.';

COMMENT ON COLUMN directory_interest_requests.site_url IS
  'O site do estabelecimento, a URL INTEIRA e nao o host, como professionals.site_url. NAO E NORMALIZADA: o texto aprovado na tela e o texto gravado, e o servidor nao acrescenta esquema, nao tira www e nao corta caminho. O CHECK daqui e so de TAMANHO, de proposito, pela decisao escrita em professionals.site_url: a autoridade do formato e src/shared/url/endereco-completo.ts e NAO HA segunda definicao.';

COMMENT ON COLUMN directory_interest_requests.logo_image_id IS
  'O logotipo que O PROPRIO ESTABELECIMENTO enviou. catalog_images.id, com purpose = directory_interest_logo, conferido pelo caso de uso porque um CHECK nao alcanca coluna de outra tabela. ANULAVEL: pedido sem logotipo e estado normal. UNIQUE pela razao de directory_suggestions.logo_image_id: a mesma imagem de catalogo nao serve a dois pedidos, e e isso que faz a recusa 400 upload_not_usable ter rede embaixo em vez de virar 500. **Este UUID nunca sai em resposta** (ADR-0010 item 6): quem le recebe a URL da derivada. AO CONTRARIO da indicacao de tutor, esta imagem EXISTE para virar a logo do perfil, e e esse o pedido do cliente de 28/11/2026. Como ela chega la: a aprovacao ADOTA este ponteiro para professionals.logo_image_id, o que atravessa a LETRA do T9 e cumpre o proposito dela, porque a cerca existe para exigir revisao humana e o administrador que aprova e essa revisao. A excecao e nomeada na emenda 2 do ADR-0011 e cobrada nas duas metades por teste de integracao: aceita para a imagem do pedido que aquele administrador esta aprovando, RECUSADA em qualquer outro caso.';

COMMENT ON COLUMN directory_interest_requests.photo_image_id IS
  'A FOTO DE CAPA que o proprio estabelecimento enviou: a faixa 16:9 do topo da ficha. catalog_images.id, com purpose = directory_interest_photo. Mesmas regras de logo_image_id, inclusive a de nunca sair em resposta. O piso de LARGURA e 600, e a altura e DERIVADA da proporcao da banner (600 / (16/9) = 338): o par 600 x 338 nunca e escrito a mao, porque par escrito a mao foi exatamente como o defeito de 02/11/2026 nasceu.';

COMMENT ON COLUMN directory_interest_requests.submitter_name IS
  'O nome de QUEM PREENCHEU o formulario, que nao e o nome do estabelecimento. Nao existe no cadastro do backoffice, e e a diferenca de audiencia em relacao a directory_suggestions: la quem indicou e escondido de proposito, porque o assunto e um terceiro; aqui o assunto e quem escreveu, e a equipe precisa saber com quem falar sobre ESTE pedido. Nao sai em superficie publica e nao sai no recibo.';

COMMENT ON COLUMN directory_interest_requests.submitter_email IS
  'O e-mail por onde a equipe responde, e por onde o numero do pedido chega a quem pediu. citext como users.email, porque caixa nao distingue endereco de e-mail. Sem CHECK de formato, pela mesma decisao de users.email: a conferencia e da aplicacao, e regex de e-mail no banco seria a segunda definicao. Nao sai em superficie publica. NAO ha confirmacao de e-mail nesta versao, e a ausencia e deliberada: travar a fila esperando o clique de um link perde profissional de boa fe que nao achou o e-mail, e o pedido entra na fila na hora.';

COMMENT ON COLUMN directory_interest_requests.submitter_role IS
  'O papel de quem preencheu, dentro do estabelecimento. Lista fechada e ANULAVEL: "prefiro nao dizer" e resposta legitima do formulario, e campo livre aqui nao tria fila nenhuma. Nao sai em superficie publica.';

COMMENT ON COLUMN directory_interest_requests.consent_at IS
  'QUANDO a pessoa confirmou que pode falar por este estabelecimento, que o logotipo e a foto sao dela ou que ela tem o direito de usa-los, e que o bichu pode exibir nome, atividades, bairro, cidade, UF, telefone, site e imagens. Anda com consent_version e consent_text, e os tres juntos sao a prova: instante sozinho diria que alguem marcou uma caixa, e nao o que leu. ESTAS TRES COLUNAS SAO O UNICO LUGAR DO PRODUTO ONDE O CONSENTIMENTO DO PROFISSIONAL EXISTE, por decisao do cliente de 28/11/2026: ele escolheu guardar o consentimento so no pedido, como historico, e a entrada aprovada continua nascendo import e unclaimed. A consequencia foi dita a ele e aceita: quem olha a entrada nao distingue negocio que pediu de negocio que foi importado, e o site nao pode afirmar que o profissional pediu para estar la. Ver a emenda 2 do ADR-0011.';

COMMENT ON COLUMN directory_interest_requests.consent_version IS
  'A VERSAO do texto que a tela exibiu. Rotulo de versao e nunca texto, com o mesmo teto de terms_acceptances.version. O servidor NAO grava texto que o cliente mande: ele resolve esta versao para o texto que ele mesmo publica e grava aquele, porque texto vindo do cliente nao provaria nada, sendo o cliente a parte interessada. Versao desconhecida e 400, porque gravar "consentiu" sem saber o que a pessoa leu e gravar nada.';

COMMENT ON COLUMN directory_interest_requests.consent_text IS
  'O TEXTO EXATO que a pessoa leu, naquele dia. A fonte unica e src/modules/professionals/domain/consentimento-do-pedido-de-interesse.ts, que e APENDA: versao antiga continua resolvendo para o texto que era exibido quando ela era a atual. Guardar o texto e nao um ponteiro para a versao e a MESMA decisao de finder_contact_consents.consent_text, pela mesma razao, escrita no contrato: quem consente NAO TEM CONTA, entao nao ha perfil onde reconsultar o que ele aceitou, e este registro e a unica evidencia que existe; ponteiro passa a mentir sobre todo consentimento antigo no dia em que o texto mudar, e mente em silencio. A copia que a TELA exibe mora em web/src/conteudo/consentimento-do-pedido-de-interesse.json, e ela e COPIA: a fonte e o servidor.';

COMMENT ON COLUMN directory_interest_requests.review_status IS
  'O estado da revisao, sempre pending ao nascer pelo DEFAULT da tabela. approved NAO quer dizer que a entrada esta no ar: quer dizer que a revisao aceitou seguir. Nao se chama state porque state aqui e a UF.';

COMMENT ON COLUMN directory_interest_requests.decided_at IS
  'Nulo ENQUANTO pendente. Anda junto de review_status pelo CHECK directory_interest_requests_decisao_tem_instante, e nao por combinado.';

COMMENT ON COLUMN directory_interest_requests.decline_reason IS
  'O motivo da recusa, escrito pelo administrador PARA O PROXIMO REVISOR: o mesmo estabelecimento pode pedir outra vez, e sem o motivo gravado a checagem e refeita. Nao e publicado e nao chega a quem pediu por este campo. Nulo em tudo que nao foi recusado, pelo CHECK directory_interest_requests_motivo_so_na_recusa; que recusado TENHA motivo e garantido pelo corpo obrigatorio da operacao de recusa, e nao por CHECK, pela mesma razao de directory_suggestions.';

COMMENT ON COLUMN directory_interest_requests.approved_entry_id IS
  'A entrada do diretorio que a aprovacao produziu, OU a entrada que ja existia e a que o pedido foi ligado, que e o caso da duplicata. Nula em tudo que nao foi aprovado. Sem ON DELETE de proposito (NO ACTION): nao ha apagar entrada neste produto (retirar e status = removed), e se alguem escrever um DELETE um dia o banco vai recusar em vez de apagar a memoria de uma revisao. O painel nunca ve este UUID: a resposta devolve o slug da entrada (ADR-0010 item 6). Ela existe desde o primeiro dia porque e ela que diz que aprovar nao e publicar.';

COMMENT ON CONSTRAINT directory_interest_requests_logotipo_nao_e_a_capa ON directory_interest_requests IS
  'A mesma imagem de catalogo nao pode ser o logotipo E a capa do mesmo pedido. Os dois UNIQUE de coluna nao alcancam o par: UNIQUE em logo_image_id nao sabe o que ha em photo_image_id. Sem este CHECK, um pedido com o quadrado de 256 nos dois campos passaria, e o painel desenharia a logo como faixa do topo.';

-- ---------------------------------------------------------------------------
-- 3. OS DOIS INDICES
-- ---------------------------------------------------------------------------
--
-- A FILA, parcial em `review_status = 'pending'`: a pergunta do painel e sempre
-- "o que esta na fila, do mais antigo para o mais novo", e o indice parcial e do
-- tamanho da fila e nao do tamanho da tabela. O decidido nao sai da tabela (ele
-- e a memoria de que alguem olhou) e tambem nao precisa de indice.
--
-- `created_at` entra na chave e nao so `review_status`: sem ela a fila ordenaria
-- por ordenacao fisica, e "o mais antigo primeiro", que e a unica ordem justa
-- numa fila de trabalho humano, custaria uma ordenacao a cada abertura. Mesma
-- forma de `directory_suggestions_fila_de_revisao`.

CREATE INDEX directory_interest_requests_fila_de_revisao
  ON directory_interest_requests (review_status, created_at)
  WHERE review_status = 'pending';

-- A CREDENCIAL. Indice UNICO sobre o hash, como
-- `found_reports_finder_token_unico`: a busca por token e a unica leitura que a
-- credencial faz, e ela tem de ser por indice e nao por varredura. Unico, e nao
-- so indice: dois pedidos com o mesmo hash seriam dois pedidos com a mesma
-- credencial, e a resolucao do token passaria a depender de qual linha o banco
-- devolvesse primeiro.

CREATE UNIQUE INDEX directory_interest_requests_credencial_unica
  ON directory_interest_requests (interest_token_hash);

-- ---------------------------------------------------------------------------
-- 4. O TERCEIRO AUTOR DA INTENCAO DE ENVIO, depois da tabela que ele aponta
-- ---------------------------------------------------------------------------
--
-- `catalog_upload_intents` tinha DOIS autores e exigia exatamente um:
-- `admin_account_id` (painel, ADR-0027 A.3) ou `user_id` (conta do app,
-- ADR-0025 emenda 3), pelo `CHECK catalog_upload_intents_um_autor` da
-- `20261001000005`.
--
-- **Quem preenche o formulario publico nao tem nenhum dos dois**, e autor nulo
-- nao era opcao: o `CHECK` recusava. Entao entra o terceiro,
-- `interest_request_id`, e o `CHECK` passa a exigir exatamente um dos TRES.
--
-- PONTEIRO PARA O PEDIDO, E NAO AUSENCIA DE AUTOR, e a escolha e de seguranca:
-- e ele que permite a confirmacao conferir na clausula `WHERE` que aquele
-- `upload_id` pertence AQUELE pedido. Sem isso, confirmar a imagem de outro
-- pedido seria adivinhar um `upload_id`, que e exactamente o furo que a
-- `20261029000004` fechou para a indicacao conferindo a conta.
--
-- A FORMA DO `CHECK` muda de `<>` para soma, e nao por gosto: `(a IS NULL) <>
-- (b IS NULL)` nao se estende a tres termos, e a versao com `<>` encadeado da o
-- resultado ERRADO para "os tres preenchidos". A soma de booleanos convertidos
-- diz o que a frase diz.
--
-- **ESTA SECAO E A QUARTA, E NAO A SEGUNDA, DE PROPOSITO.** A coluna aponta
-- para `directory_interest_requests`, e chave estrangeira exige que o alvo ja
-- exista: declarada antes do `CREATE TABLE` acima, ela recusa com `42P01`. A
-- descida inverte a ordem pela mesma razao, e o comentario de la diz por que.
--
-- `ON DELETE CASCADE`, como `user_id` e pela mesma razao: a intencao e
-- descartavel, vence em dez minutos e o varredor a recolhe. Nao ha perda, e nao
-- ha violacao do `CHECK` na cascata, porque a linha inteira some.

ALTER TABLE catalog_upload_intents
  ADD COLUMN interest_request_id uuid
             REFERENCES directory_interest_requests (id) ON DELETE CASCADE;

ALTER TABLE catalog_upload_intents
  DROP CONSTRAINT catalog_upload_intents_um_autor;
ALTER TABLE catalog_upload_intents
  ADD CONSTRAINT catalog_upload_intents_um_autor
  CHECK ((admin_account_id IS NOT NULL)::int
         + (user_id IS NOT NULL)::int
         + (interest_request_id IS NOT NULL)::int = 1);

-- UNICO, e nao so indice de busca: o teto vitalicio de UM logotipo mais UMA
-- capa por pedido passa a ser fato do banco, e nao esperanca do limitador.
--
-- POR QUE ISSO IMPORTA MAIS DO QUE PARECE. A resposta destas duas rotas **nao
-- devolve identificador nenhum** (ADR-0010 item 6): `catalog_upload_intents.id`
-- e UUIDv7 e carrega o instante de criacao dentro, e devolve-lo a um chamador
-- anonimo entregaria a taxa de escrita da plataforma. O achador resolveu o mesmo
-- problema com `upload_intents.upload_ref`, opaco; aqui a saida e melhor: nao ha
-- o que devolver, porque o envio ja esta amarrado ao pedido por
-- `interest_request_id`, e o par (pedido, proposito) e UNICO.
--
-- E e esse par unico que torna a confirmacao sem ambiguidade: "o logotipo DESTE
-- pedido" e uma linha so, por restricao. Se o teto vivesse apenas no limitador,
-- um dia em que ele falhasse abriria duas intencoes do mesmo proposito e a
-- confirmacao teria de escolher uma, sem criterio.
CREATE UNIQUE INDEX catalog_upload_intents_um_envio_por_proposito_do_pedido
  ON catalog_upload_intents (interest_request_id, purpose)
  WHERE interest_request_id IS NOT NULL;

COMMENT ON COLUMN catalog_upload_intents.interest_request_id IS
  'O PEDIDO DE INTERESSE que pediu o envio, quando o envio vem do formulario publico do profissional (28/11/2026). E o TERCEIRO autor desta tabela, e exatamente um dos tres e preenchido. Existe porque quem preenche o formulario publico nao tem conta de app nem sessao de painel, e autor NULO nao era opcao: o CHECK catalog_upload_intents_um_autor recusava. Ponteiro e nao ausencia por seguranca: e ele que permite a confirmacao conferir na clausula WHERE que o upload_id pertence AQUELE pedido, como a indicacao confere a conta. ON DELETE CASCADE porque a intencao e descartavel, vence em dez minutos e o varredor a recolhe.';

COMMENT ON TABLE catalog_upload_intents IS
  'Intencao de envio de imagem de catalogo. Autor e uma conta do painel (admin_account_id, ADR-0027 A.3), uma conta do app (user_id, ADR-0025 emenda 3) OU um pedido de interesse de profissional (interest_request_id, 28/11/2026), exatamente um dos tres. Separada de upload_intents, que e a da foto de pet e do achador.';

-- Down Migration

-- ---------------------------------------------------------------------------
-- 1. A DESCIDA PARA COM ERRO quando ha pedido gravado
-- ---------------------------------------------------------------------------
--
-- Descer com pedido dentro APAGA trabalho de pessoa: o que o estabelecimento
-- escreveu, o consentimento que ele deu, e nas decididas o registro de que
-- alguem revisou. Mesma forma da `20261017000004` e da `20261029000004`: a
-- descida reprova em voz alta em vez de descartar trabalho em silencio.
--
-- `RAISE EXCEPTION` e nunca `RAISE NOTICE`: `node-pg-migrate` DESCARTA `NOTICE`
-- e `WARNING`, entao um aviso aqui nao chegaria a ninguem e a descida
-- concluiria apagando tudo.
DO $$
DECLARE
  total     bigint;
  pendentes bigint;
  comImagem bigint;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE review_status = 'pending'),
         count(*) FILTER (WHERE logo_image_id IS NOT NULL OR photo_image_id IS NOT NULL)
    INTO total, pendentes, comImagem
    FROM directory_interest_requests;

  IF total > 0 THEN
    RAISE EXCEPTION
      'ha % pedido(s) de interesse gravado(s), % ainda PENDENTE(S) de revisao e % com imagem: reverter apagaria o que o estabelecimento escreveu, o consentimento que ele deu e a memoria de quem revisou, e nao ha onde recolher o ponteiro das imagens (catalog_images guarda a imagem e nao guarda a qual pedido ela pertence). Exporte antes, e a decisao nao e de quem roda o comando.',
      total, pendentes, comImagem;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. O TERCEIRO AUTOR DA INTENCAO SAI, E ELE SAI ANTES DA TABELA
-- ---------------------------------------------------------------------------
--
-- **A ORDEM AQUI NAO E ARRUMACAO.** `catalog_upload_intents.interest_request_id`
-- tem chave estrangeira para `directory_interest_requests`, e o Postgres RECUSA
-- `DROP TABLE` de uma tabela referenciada por chave estrangeira de outra, com
-- `2BP01` ("cannot drop table because other objects depend on it"), a menos que
-- se escreva `CASCADE`. Entao a coluna precisa cair primeiro.
--
-- `DROP TABLE ... CASCADE` seria o atalho, e ele e pior: derrubaria junto
-- qualquer outra dependencia que alguem tenha criado no futuro, sem dizer qual.
-- Nomear o que sai e o ponto.
--
-- Nao ha perda de dado: a intencao de envio e descartavel, vence em dez minutos
-- e o varredor a recolhe. O que havia de imagem CONFIRMADA ja nao mora aqui, e
-- em `catalog_images`, e aquela tabela nao e tocada pela descida.
--
-- A FORMA DO `CHECK` volta de soma para `<>`, que e a de dois termos.

ALTER TABLE catalog_upload_intents
  DROP CONSTRAINT catalog_upload_intents_um_autor;

DROP INDEX catalog_upload_intents_um_envio_por_proposito_do_pedido;

ALTER TABLE catalog_upload_intents
  DROP COLUMN interest_request_id;

ALTER TABLE catalog_upload_intents
  ADD CONSTRAINT catalog_upload_intents_um_autor
  CHECK ((admin_account_id IS NULL) <> (user_id IS NULL));

COMMENT ON TABLE catalog_upload_intents IS
  'Intencao de envio de imagem de catalogo (Loja e Rede). Autor e uma conta do painel (admin_account_id, ADR-0027 A.3) OU uma conta do app (user_id, ADR-0025 emenda 3), nunca os dois. Separada de upload_intents, que e a da foto de pet e do achador.';

-- ---------------------------------------------------------------------------
-- 3. A TABELA E OS INDICES DELA
-- ---------------------------------------------------------------------------

DROP INDEX directory_interest_requests_credencial_unica;

DROP INDEX directory_interest_requests_fila_de_revisao;

DROP TABLE directory_interest_requests;

-- ---------------------------------------------------------------------------
-- 4. Os dois `CHECK` voltam aos ONZE propositos
-- ---------------------------------------------------------------------------
--
-- Isto pode falhar de proposito: imagem de catalogo ja gravada com
-- `purpose = 'directory_interest_logo'` ou `'directory_interest_photo'`, por
-- exemplo a de um envio confirmado cujo pedido acabou de ser apagado pelo
-- `DROP TABLE` acima, nao cabe na restricao antiga, e `ADD CONSTRAINT` recusa
-- com 23514. E o desfecho certo, pela mesma razao da `20261029000004`:
-- `DELETE` em `catalog_images` apagaria o ponteiro da derivada que esta no
-- balde.

ALTER TABLE catalog_upload_intents
  DROP CONSTRAINT catalog_upload_intents_proposito;
ALTER TABLE catalog_upload_intents
  ADD CONSTRAINT catalog_upload_intents_proposito
  CHECK (purpose IN ('store_item', 'network_event',
                     'directory_logo', 'directory_photo', 'directory_gallery',
                     'directory_suggestion_logo', 'directory_suggestion_photo',
                     'user_photo', 'user_showcase', 'user_publication',
                     'pet_cover'));

ALTER TABLE catalog_images
  DROP CONSTRAINT catalog_images_proposito;
ALTER TABLE catalog_images
  ADD CONSTRAINT catalog_images_proposito
  CHECK (purpose IN ('store_item', 'network_event',
                     'directory_logo', 'directory_photo', 'directory_gallery',
                     'directory_suggestion_logo', 'directory_suggestion_photo',
                     'user_photo', 'user_showcase', 'user_publication',
                     'pet_cover'));
