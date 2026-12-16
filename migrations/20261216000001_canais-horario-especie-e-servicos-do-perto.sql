-- O CADASTRO DE `Perto` GANHA QUATRO CAMPOS E UM EIXO NOVO
-- (decisoes do cliente de 16/12/2026).
--
-- ===========================================================================
-- O QUE ELE DECIDIU, E O QUE ELE RECUSOU
-- ===========================================================================
--
-- Ele escolheu a **versao simples** dos quatro campos e um **eixo novo** para o
-- "leva e traz". As duas escolhas sao dele, e cada uma fecha uma porta:
--
--   1. WhatsApp e MARCACAO no telefone que ja existe, e nao um numero novo. Uma
--      coluna booleana, e nao uma segunda coluna de telefone com o mesmo
--      formato: duas colunas de telefone produziriam duas verdades sobre o
--      mesmo canal e a tela teria de escolher uma.
--   2. Horario e TEXTO LIVRE DE UMA LINHA ("Seg a Sex, 8h as 18h"), e nao uma
--      estrutura por dia da semana. Sem feriado, sem intervalo de almoco, sem
--      fuso: o que existe e a frase que o estabelecimento ditou.
--   3. Instagram e CAMPO DE LINK, pelo padrao do cliente de 17/10/2026 ("todo
--      campo de site/url, o usuario deve preencher completo o endereco
--      completo, inclusive com o https"). Nao e `@handle`.
--   4. Especie atendida e ETIQUETA, **e nao filtro de busca**. Por isso nao ha
--      indice pensado para recorte nesta migracao alem do que a chave
--      estrangeira ja exige.
--
-- E ele recusou explicitamente transformar "leva e traz" em mais uma atividade
-- de `ProfessionalKind`. O enum das atividades continua com DEZ valores e
-- continua espelhado nos mesmos oito lugares; quem e clinica, pet shop ou banho
-- e tosa agora MARCA que **tambem oferece** determinados servicos.
--
-- ===========================================================================
-- 1. `phone_is_whatsapp`: A MARCACAO, E O CHECK QUE A AMARRA AO TELEFONE
-- ===========================================================================
--
-- `boolean NOT NULL DEFAULT false`. Toda linha que existia passa a valer
-- `false`, que e a verdade: ninguem declarou que aquele telefone recebe
-- mensagem, e assumir que recebe mandaria gente para uma conversa que nao
-- existe.
--
-- O `CHECK professionals_whatsapp_tem_telefone` cobra a coerencia que o nome do
-- campo promete: **nao ha "este telefone e WhatsApp" sem telefone**. Sem ele, um
-- `PATCH` que apagasse `phone_e164` deixaria a marca de pe sozinha, e a tela
-- desenharia um botao de mensagem para lugar nenhum. O caso de uso tambem
-- recusa, e este CHECK e a rede embaixo dele -- sem literal de texto, entao fica
-- fora do registro de `conjunto-exato-dos-checks.test.ts`.
--
-- ===========================================================================
-- 2. `opening_hours`: UMA LINHA, E O TETO E 120
-- ===========================================================================
--
-- `text` anulavel. Nulo quer dizer "nao informou", que e o estado normal.
--
-- 120 caracteres: "Segunda a sexta, das 8h as 18h; sabado, das 9h as 13h" tem
-- 54, e o dobro disso cabe uma frase com excecao declarada sem virar paragrafo.
-- Teto maior convidaria a escrever a estrutura por dia da semana dentro de um
-- campo de texto, que e exatamente a versao que o cliente NAO escolheu.
--
-- O CHECK e so de TAMANHO, numerico, pela mesma razao de
-- `professionals_site_tamanho` (`20261020000014`): regex no banco entraria no
-- registro de `conjunto-exato-dos-checks.test.ts` e passaria a viver em dois
-- lugares que divergiriam. Nao ha formato a conferir aqui de qualquer modo:
-- texto livre e texto livre.
--
-- ===========================================================================
-- 3. `instagram_url`: A URL INTEIRA, COMO `site_url`
-- ===========================================================================
--
-- `text` anulavel, com CHECK de TAMANHO de 9 a 120 -- `length('https://') + 1`
-- no piso e o mesmo 120 de `NetworkEventInstagramUrlInput` no teto, que ja e a
-- base do perfil mais os 30 do handle com folga.
--
-- **Guarda a URL, e nao o handle**, e esta e a diferenca deliberada em relacao a
-- `network_events.instagram_handle` (`20260928000004`), que guarda o handle e
-- monta a URL na saida a partir de `INSTAGRAM_PROFILE_BASE_URL`. Aqui a escolha
-- e a de `professionals.site_url`, que esta na MESMA tabela e na MESMA tela: o
-- painel reabre o campo com o texto que foi aprovado, e o app ABRE o endereco
-- como esta. Duas colunas de link na mesma linha com dois idiomas diferentes --
-- uma crua e outra montada -- seria a armadilha, e nao a consistencia.
--
-- O formato (`https://`, host do instagram.com, perfil no fim) e conferido na
-- APLICACAO, onde ha uma definicao so (`src/shared/url/endereco-completo.ts`,
-- espelhada no painel por `admin/src/endereco/enderecos.ts`).
--
-- ### O DEFEITO QUE ESTA COLUNA CONSERTA, e ele e o mesmo de 21/10
--
-- `directory_suggestions.contact_kind` aceita `instagram` desde 17/10
-- (`20261017000004`), a tela do app oferece, o servidor VALIDA o `@perfil`, e a
-- aprovacao **joga o valor fora**: `criarEntradaDaIndicacao` nao tinha onde
-- grava-lo. E literalmente o argumento que criou `site_url` em 21/10, com o
-- outro valor do mesmo enum. Agora ha destino, e a aprovacao passa a transporta-
-- lo -- montando a URL a partir do handle, porque e handle que a fila guarda.
--
-- **Nao copia retroativamente.** As indicacoes de `contact_kind = 'instagram'`
-- ja aprovadas perderam o dado no momento da aprovacao e ele nao esta em
-- `professionals` para ser recuperado; o que existe em `directory_suggestions`
-- continua la. Passar a copiar vale da aprovacao de agora em diante.
--
-- ===========================================================================
-- 4. `professional_species`: A ESPECIE ATENDIDA, EM TABELA DE LIGACAO
-- ===========================================================================
--
-- O precedente esta na `Loja` e o trabalho foi copia-lo: `store_item_species`
-- (`20260928000003`) e a MESMA forma -- duas colunas, chave primaria composta,
-- chave estrangeira para `ref_species (code)`, que e a forma que o criterio 2 da
-- BICHUS-19 admite para dado de referencia.
--
-- **Nenhum enum novo e nenhuma especie nova.** O cliente pediu cachorro, gato e
-- outros, que sao exatamente os tres valores que `ref_species` ja tem desde
-- `20260917000003`. Ave, roedor e exotico NAO entram: acrescentar valor a um
-- vocabulario que o cadastro de pet tambem usa mudaria o cadastro de pet sem
-- ninguem pedir.
--
-- Conjunto, e por isso tabela de ligacao e nao coluna. `professionals.kinds` e
-- `text[]`, e a diferenca nao e inconsistencia: aquela lista e fechada e
-- espelhada em CHECK, esta aponta para uma tabela de referencia com rotulo e
-- ordem que o produto ja mantem.
--
-- ===========================================================================
-- 5. O EIXO NOVO DOS SERVICOS, E POR QUE ELE NAO E UM ENUM
-- ===========================================================================
--
-- `ref_directory_services` e um VOCABULARIO, na forma de `ref_species`,
-- `ref_sizes` e `ref_colors`: `code`, `label`, `sort_order`, `active`. Ele nasce
-- com UM valor, `leva_e_traz`, que e o que o cliente pediu.
--
-- O codigo e em portugues pelo precedente de `ref_colors` (`caramelo`,
-- `tigrado`) e pela regra da casa; a lista fechada em enum de contrato e que e
-- em ingles, e esta justamente NAO e enum.
--
-- **POR QUE VOCABULARIO EM TABELA, E NAO VALOR EM `CHECK`:** acrescentar um
-- servico amanha ("atende em domicilio", "aceita emergencia") e um `INSERT` de
-- UMA linha. Nao ha `CHECK` para reescrever em tres migracoes, nao ha enum de
-- contrato para crescer -- e portanto nao ha `response-property-enum-value-added`
-- chegando a um APK que nao desenha o valor novo --, nao ha oito lugares para
-- espelhar e nao ha `text[]` para reescrever. Foi medido o custo do outro
-- caminho: o enum das atividades tem DEZ valores e vive em oito arquivos, tres
-- deles CHECK de migracao.
--
-- **E O ROTULO SAI DO SERVIDOR**, e e isso que fecha o desenho: a leitura
-- devolve `{code, label}` e nao so o codigo. Servico novo aparece no aplicativo
-- e na pagina do local **sem release de cliente nenhum** -- quem desenha mostra
-- o `label` que chegou. Sem o rotulo na resposta, cada cliente precisaria de uma
-- tabela propria de traducao e a promessa de "sem migracao de estrutura" viraria
-- "sem migracao de estrutura, mas com release de app".
--
-- `active` existe para APOSENTAR sem apagar: servico desativado some da escolha
-- e continua ligado as entradas que ja o tinham, igual ao que `store_tags.active`
-- resolve na `Loja`. Apagar a linha do vocabulario arrastaria o vinculo junto e
-- reescreveria a historia das entradas.
--
-- `professional_services` e a ligacao, na MESMA forma de `professional_species`.
--
-- ===========================================================================
-- O QUE ESTA MIGRACAO NAO FAZ
-- ===========================================================================
--
-- - **Nao mexe na regua de publicacao.** `phone_e164` continua sendo o unico
--   canal que `AdminDirectoryEntryMissingField` cobra. Nem Instagram nem horario
--   nem WhatsApp entram nela, e "site OU telefone" continua sendo a disjuncao
--   que ninguem decidiu (ver a nota naquele schema, de 21/10).
-- - **Nao cria filtro de busca por especie nem por servico.** O cliente disse
--   "so etiqueta por enquanto". O indice por especie e por servico existe para a
--   leitura DE UMA entrada e para a integridade, e nao para recorte de listagem.
-- - **Nao acrescenta valor a `ProfessionalKind`.** Decisao explicita do cliente.
-- - **Nao reescreve linha nenhuma.** As tres colunas novas entram anulaveis ou
--   com `DEFAULT`, os CHECKs entram VALIDADOS -- `NULL` satisfaz o primeiro ramo
--   de cada um -- e as quatro tabelas novas nascem vazias.

-- Up Migration

-- ---------------------------------------------------------------------------
-- 1. O TELEFONE QUE TAMBEM E WHATSAPP
-- ---------------------------------------------------------------------------

ALTER TABLE professionals
  ADD COLUMN phone_is_whatsapp boolean NOT NULL DEFAULT false;

ALTER TABLE professionals
  ADD CONSTRAINT professionals_whatsapp_tem_telefone
    CHECK (NOT phone_is_whatsapp OR phone_e164 IS NOT NULL);

COMMENT ON COLUMN professionals.phone_is_whatsapp IS
  'O telefone comercial desta entrada tambem recebe mensagem no WhatsApp (decisao do cliente de 16/12/2026: a versao SIMPLES, marcacao no telefone que ja existe e nao um numero novo). Padrao false em toda linha que existia, porque ninguem declarou o contrario e assumir o contrario mandaria gente para uma conversa que nao existe. NAO entra na regua de publicacao: phone_e164 segue o unico canal que missing_to_publish cobra. Amarrado ao telefone por professionals_whatsapp_tem_telefone: apagar phone_e164 com a marca de pe e recusado pelo banco, alem de pelo caso de uso.';

COMMENT ON CONSTRAINT professionals_whatsapp_tem_telefone ON professionals IS
  'Nao ha "este telefone e WhatsApp" sem telefone. Rede embaixo do caso de uso: sem ele um PATCH que apagasse phone_e164 deixaria a marca sozinha e a tela desenharia botao de mensagem para lugar nenhum. Sem literal de texto, de proposito, para ficar fora do registro de conjunto-exato-dos-checks.test.ts.';

-- ---------------------------------------------------------------------------
-- 2. O HORARIO DE FUNCIONAMENTO, EM UMA LINHA
-- ---------------------------------------------------------------------------

ALTER TABLE professionals
  ADD COLUMN opening_hours text
    CONSTRAINT professionals_horario_tamanho
    CHECK (opening_hours IS NULL OR char_length(btrim(opening_hours)) BETWEEN 2 AND 120);

COMMENT ON COLUMN professionals.opening_hours IS
  'O horario de funcionamento, TEXTO LIVRE DE UMA LINHA ("Seg a Sex, 8h as 18h") -- a versao simples, escolhida pelo cliente em 16/12/2026. Sem estrutura por dia da semana, sem feriado, sem intervalo e sem fuso: o que existe e a frase que o estabelecimento ditou. Opcional; NULL quer dizer "nao informou", que e o estado normal. O teto de 120 cabe uma frase com excecao declarada e nao cabe a estrutura por dia disfarcada de texto, que e a versao que ele NAO escolheu. CHECK so de tamanho e numerico, pela razao de professionals_site_tamanho: regex no banco viveria em dois lugares que divergiriam -- e aqui nao ha formato a conferir.';

COMMENT ON CONSTRAINT professionals_horario_tamanho ON professionals IS
  'So TAMANHO, e sobre o texto APARADO, que e o que o caso de uso grava: recusa " a " e aceita a ausencia sem reescrita (em Postgres um CHECK que resulta NULL conta como SATISFEITO).';

-- ---------------------------------------------------------------------------
-- 3. O INSTAGRAM, A URL INTEIRA
-- ---------------------------------------------------------------------------

ALTER TABLE professionals
  ADD COLUMN instagram_url text
    CONSTRAINT professionals_instagram_tamanho
    CHECK (instagram_url IS NULL OR char_length(instagram_url) BETWEEN 9 AND 120);

COMMENT ON COLUMN professionals.instagram_url IS
  'O perfil do Instagram da entidade, a URL INTEIRA e com https:// (padrao do cliente de 17/10/2026, confirmado para este campo em 16/12/2026: todo campo de link e link completo, nunca @handle). Opcional; NULL e o estado normal. GUARDA A URL E NAO O HANDLE, ao contrario de network_events.instagram_handle: a escolha aqui e a de professionals.site_url, que esta na MESMA tabela e na MESMA tela -- o painel reabre o campo com o texto aprovado e o app abre o endereco como esta. Formato (https, host do instagram.com, perfil no fim) conferido na APLICACAO, onde ha uma definicao so: src/shared/url/endereco-completo.ts, espelhado no painel por admin/src/endereco/enderecos.ts. EXISTE porque directory_suggestions.contact_kind ja aceita instagram desde 17/10 e a aprovacao nao tinha onde copiar o valor -- o mesmo defeito, com o mesmo argumento, que criou site_url em 21/10. NAO copia retroativamente as indicacoes ja aprovadas.';

COMMENT ON CONSTRAINT professionals_instagram_tamanho ON professionals IS
  'So TAMANHO, e numerico: 9 = length(https://) + 1 e 120 = o mesmo teto de NetworkEventInstagramUrlInput (a base do perfil mais os 30 do handle, com folga). Esquema, host e perfil sao conferidos na APLICACAO. Sem literal de texto, para ficar fora do registro de conjunto-exato-dos-checks.test.ts.';

-- ---------------------------------------------------------------------------
-- 4. A ESPECIE ATENDIDA
-- ---------------------------------------------------------------------------

CREATE TABLE professional_species (
  professional_id uuid NOT NULL REFERENCES professionals (id) ON DELETE CASCADE,
  species         text NOT NULL REFERENCES ref_species (code),
  PRIMARY KEY (professional_id, species)
);

CREATE INDEX professional_species_por_especie
  ON professional_species (species, professional_id);

COMMENT ON TABLE professional_species IS
  'A que especies a entrada do diretorio atende (cachorro, gato, outros), de 1 a 3. MESMA forma de store_item_species (20260928000003), que e o precedente completo: duas colunas, chave primaria composta e chave estrangeira para ref_species (code), a forma que o criterio 2 da BICHUS-19 admite para dado de referencia. ETIQUETA, e nao filtro de busca: o cliente disse "so etiqueta por enquanto" em 16/12/2026, e nenhuma consulta de listagem recorta por aqui. Nenhum enum novo e nenhuma especie nova -- ave, roedor e exotico nao entram, porque ref_species tambem serve o cadastro de pet e crescer esse vocabulario mudaria o cadastro de pet sem ninguem pedir.';

COMMENT ON COLUMN professional_species.professional_id IS
  'Aponta para professionals.id, a identidade interna, e nunca para o slug -- chave estrangeira sobre endereco publico e o que o criterio 2 da BICHUS-19 proibe (ADR-0024). ON DELETE CASCADE por simetria com professional_images; nenhuma entrada se apaga na pratica, porque retirar e status = removed.';

COMMENT ON COLUMN professional_species.species IS
  'Valor de ref_species.code: dog, cat ou other. O MESMO vocabulario do cadastro de pet e da Loja, de proposito -- traduzir uma lista na outra e o que produz divergencia.';

-- ---------------------------------------------------------------------------
-- 5. O EIXO NOVO: O VOCABULARIO DOS SERVICOS E A LIGACAO
-- ---------------------------------------------------------------------------

CREATE TABLE ref_directory_services (
  code        text     PRIMARY KEY
              CONSTRAINT ref_directory_services_codigo_tem_tamanho
              CHECK (char_length(code) BETWEEN 2 AND 40),
  label       text     NOT NULL
              CONSTRAINT ref_directory_services_rotulo_tem_tamanho
              CHECK (char_length(btrim(label)) BETWEEN 2 AND 40),
  sort_order  smallint NOT NULL,
  active      boolean  NOT NULL DEFAULT true
);

COMMENT ON TABLE ref_directory_services IS
  'O vocabulario dos SERVICOS que uma entrada do diretorio tambem oferece -- o eixo NOVO que o cliente escolheu em 16/12/2026, no lugar de transformar "leva e traz" em mais uma atividade de ProfessionalKind. Forma copiada de ref_species, ref_sizes e ref_colors (20260917000003): code, label, sort_order, active. POR QUE TABELA E NAO ENUM: servico novo e um INSERT de uma linha, sem CHECK para reescrever, sem enum de contrato para crescer (e portanto sem response-property-enum-value-added chegando a um APK que nao desenha o valor novo), sem oito lugares para espelhar e sem text[] para reescrever -- o custo do outro caminho foi medido, e e o enum de atividades, com dez valores em oito arquivos, tres deles CHECK de migracao. O ROTULO SAI DO SERVIDOR na leitura ({code, label}), e e isso que faz servico novo aparecer no aplicativo sem release de cliente nenhum. O CHECK do codigo e so de TAMANHO, numerico, para ficar fora do registro de conjunto-exato-dos-checks.test.ts: o formato e conferido na aplicacao, como em site_url.';

COMMENT ON COLUMN ref_directory_services.code IS
  'O codigo, em portugues pelo precedente de ref_colors (caramelo, tigrado) e pela regra da casa. Nao e enum de contrato: o contrato declara DirectoryServiceCode como texto com padrao, e e por isso que valor novo nao e quebra para nenhum cliente.';

COMMENT ON COLUMN ref_directory_services.active IS
  'APOSENTAR sem apagar, como store_tags.active: servico desativado some da escolha do painel e continua ligado as entradas que ja o tinham. Apagar a linha do vocabulario arrastaria o vinculo junto e reescreveria a historia das entradas.';

INSERT INTO ref_directory_services (code, label, sort_order) VALUES
  ('leva_e_traz', 'Leva e traz', 1);

CREATE TABLE professional_services (
  professional_id uuid NOT NULL REFERENCES professionals (id) ON DELETE CASCADE,
  service_code    text NOT NULL REFERENCES ref_directory_services (code),
  PRIMARY KEY (professional_id, service_code)
);

CREATE INDEX professional_services_por_servico
  ON professional_services (service_code, professional_id);

COMMENT ON TABLE professional_services IS
  'Quais servicos do vocabulario a entrada TAMBEM OFERECE -- o eixo separado da ATIVIDADE (decisao do cliente de 16/12/2026). Quem ja e clinica, pet shop ou banho e tosa marca aqui que tambem faz leva e traz, e professionals.kinds nao muda. MESMA forma de professional_species e de store_item_species. ETIQUETA por enquanto: nenhuma consulta de listagem recorta por aqui.';

COMMENT ON COLUMN professional_services.professional_id IS
  'professionals.id, nunca o slug (criterio 2 da BICHUS-19, ADR-0024). ON DELETE CASCADE por simetria com professional_species e professional_images.';

COMMENT ON COLUMN professional_services.service_code IS
  'ref_directory_services.code. SEM cascata na descida do vocabulario de proposito: apagar um servico que esta ligado a entradas e recusado pelo banco (23503), e aposentar e active = false.';

-- Down Migration

DROP TABLE IF EXISTS professional_services;

DROP TABLE IF EXISTS ref_directory_services;

-- A DESCIDA APAGA AS ETIQUETAS, E ISSO ESTA DITO EM VOZ ALTA.
--
-- Diferente da `20261029000001`, que PARA COM ERRO quando a galeria tem linha,
-- aqui a descida segue. A diferenca nao e descuido: la o que se perderia eram
-- bytes num balde com ordem e descricao que nenhuma outra coluna guarda; aqui
-- sao de uma a tres marcacoes por entrada, que quem cadastra remarca na tela em
-- segundos. Uma descida que se recusa a rodar por causa de etiqueta e uma
-- descida que ninguem consegue usar, e o repositorio ja tem duas dessas.
DROP TABLE IF EXISTS professional_species;

ALTER TABLE professionals
  DROP CONSTRAINT professionals_instagram_tamanho;

ALTER TABLE professionals
  DROP COLUMN instagram_url;

ALTER TABLE professionals
  DROP CONSTRAINT professionals_horario_tamanho;

ALTER TABLE professionals
  DROP COLUMN opening_hours;

ALTER TABLE professionals
  DROP CONSTRAINT professionals_whatsapp_tem_telefone;

ALTER TABLE professionals
  DROP COLUMN phone_is_whatsapp;
