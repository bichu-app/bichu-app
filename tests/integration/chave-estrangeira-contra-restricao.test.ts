/**
 * A ação de deleção de cada chave estrangeira, cruzada com o que as restrições
 * da mesma tabela permitem.
 *
 * ===========================================================================
 * A CLASSE DE DEFEITO QUE ESTE ARQUIVO VIGIA
 * ===========================================================================
 * Uma chave estrangeira `ON DELETE SET NULL` sobre uma coluna que um `CHECK`
 * torna obrigatória é uma contradição entre duas declarações do mesmo banco.
 * Ela não aparece em teste unitário (dublê não tem chave estrangeira), não
 * aparece na criação (a linha nasce válida) e não aparece em uso normal.
 * Aparece quando alguém apaga a linha do outro lado — e o caminho que apaga
 * linha do outro lado é a **exclusão de conta**, que é direito da pessoa e
 * obrigação legal. O Postgres tenta pôr o nulo, o `CHECK` recusa, e a exclusão
 * falha com `23514`.
 *
 * Em 22/09 apareceram três ocorrências em um dia:
 * `found_reports.reporter_user_id`, `match_candidates.decided_by_user_id` e
 * `found_reports.tag_id`. Três não é coincidência: é uma classe, e classe se
 * vigia com portão, não com atenção.
 *
 * A classe é maior que o `SET NULL`. São quatro combinações, e a terceira é a
 * mais perigosa porque não falha:
 *
 * 1. `SET NULL` sobre coluna `NOT NULL` — decidível pelo catálogo, sem opinião.
 * 2. `SET NULL` sobre coluna que um `CHECK` exige — o defeito de 22/09. Não é
 *    decidível mecanicamente (depende do valor das OUTRAS colunas da linha),
 *    então o par é DESCOBERTO mecanicamente e o veredito é ESCRITO à mão.
 * 3. `SET DEFAULT` sem default declarado, ou com default que o `CHECK` recusa.
 * 4. `CASCADE` que apaga mais do que a pessoa esperaria. Este não estoura: ele
 *    apaga em silêncio, e o silêncio é o que o torna pior. Por isso toda
 *    `CASCADE` do banco está declarada aqui com **de quem é a linha que some**.
 *
 * ===========================================================================
 * TRÊS DECISÕES DE FORMA, E O MOTIVO DE CADA UMA
 * ===========================================================================
 * Mesma forma de `conjunto-exato-dos-checks.test.ts`, e pelos mesmos motivos.
 *
 * 1. **A descoberta é no catálogo, nunca nas migrações.** A lição de 22/09 é
 *    literal: uma migração dizia uma coisa e o banco tinha outra, e quem leu o
 *    arquivo concluiu errado. Quem responde qual é a ação de deleção é
 *    `pg_constraint.confdeltype`, porque é ele que o Postgres executa.
 *
 * 2. **O esperado está escrito aqui, por extenso.** Derivar o esperado do
 *    próprio banco compara o banco com ele mesmo e fica verde com qualquer
 *    coisa.
 *
 * 3. **Chave estrangeira ou par que apareça sem entrada aqui REPROVA,
 *    nomeando.** O defeito que se quer impedir é o silêncio: FK nova entra com
 *    a ação errada, ninguém declara, ninguém vê. O passo extra de escrever a
 *    entrada é o único momento em que alguém olha para a ação de deleção em vez
 *    de para a coluna que está acrescentando.
 *
 * ===========================================================================
 * POR QUE O VEREDITO DO PAR É ESCRITO À MÃO
 * ===========================================================================
 * "Este `CHECK` torna o nulo impossível nesta coluna?" não tem resposta
 * mecânica. `CHECK ((origin <> 'tag_scan') OR (tag_id IS NOT NULL AND pet_id IS
 * NOT NULL))` só proíbe o nulo quando `origin = 'tag_scan'`; decidir isso é
 * procurar uma atribuição das outras colunas que falsifique a expressão, que é
 * satisfatibilidade, não consulta.
 *
 * O que É mecânico, e é o que o portão faz: descobrir o PAR (chave estrangeira
 * que põe nulo, restrição que nomeia a coluna que recebe o nulo) e exigir que
 * alguém tenha escrito o veredito. Par sem veredito reprova. É de propósito:
 * quem escreve o veredito precisa abrir o banco e tentar o DELETE, e é isso que
 * transforma "olhei e concordei" em evidência.
 *
 * Os dois vereditos deste banco foram medidos assim, com `DELETE` de verdade na
 * pilha efêmera, e o segundo bloco deste arquivo (`o efeito, e não só a
 * declaração`) reexecuta a medição a cada rodada.
 *
 * Como rodar: `npm run test:integration`, de dentro do worktree. A pilha é
 * efêmera e migra do zero: este arquivo afirma o esquema que as migrações
 * PRODUZEM, e não o que elas dizem produzir. Só o banco pega isto.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Client } from 'pg';

/**
 * Os mesmos esquemas de produto que `esquema.test.ts` inspeciona. `tiger`,
 * `tiger_data` e `topology` são do PostGIS e têm chave estrangeira própria, que
 * não é nossa e não responde às nossas regras.
 */
const ESQUEMAS_DO_PRODUTO = ['public', 'audit'];

type Acao = 'NO ACTION' | 'RESTRICT' | 'CASCADE' | 'SET NULL' | 'SET DEFAULT';

interface ChaveDeclarada {
  /** As colunas da chave, na ordem em que a restrição as declara. */
  readonly colunas: readonly string[];
  /** `esquema.tabela` do lado referenciado. */
  readonly referencia: string;
  /** O que o Postgres faz quando a linha referenciada é apagada. */
  readonly aoApagar: Acao;
  /**
   * De quem é a linha que some, para as `CASCADE`. É a única pergunta que
   * importa na classe silenciosa, e ela não tem resposta no catálogo: o
   * catálogo sabe que a linha some, não sabe de quem ela é.
   */
  readonly levaJunto?: string;
}

/**
 * TODA chave estrangeira dos esquemas do produto, pela chave
 * `esquema.tabela.nome_da_restrição`.
 *
 * Mudar a ação de deleção de qualquer uma exige mudar a linha aqui junto com a
 * migração. É de propósito.
 */
const CHAVES_ESTRANGEIRAS: Readonly<Record<string, ChaveDeclarada>> = {
  // -------------------------------------------------------------------------
  // alertas
  // -------------------------------------------------------------------------
  'public.alert_dispatches.alert_dispatches_case_id_fkey': {
    colunas: ['case_id'],
    referencia: 'public.lost_cases',
    aoApagar: 'CASCADE',
    levaJunto:
      'o disparo do alerta do caso apagado, e com ele os destinatários por ' +
      '`alert_recipients.dispatch_id`. O caso é do tutor.',
  },
  'public.alert_recipients.alert_recipients_dispatch_id_fkey': {
    colunas: ['dispatch_id'],
    referencia: 'public.alert_dispatches',
    aoApagar: 'CASCADE',
    levaJunto:
      'a linha de destinatário do disparo apagado, que sem o disparo não é nada. Mas a linha ' +
      'é sobre OUTRA pessoa, o vizinho que foi avisado, e é por aqui que apagar a conta do ' +
      'tutor apaga o registro de que um terceiro foi notificado. Ver o caso "a cascata ' +
      'atravessa pessoas".',
  },
  'public.alert_recipients.alert_recipients_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'o registro de que a própria pessoa foi avisada. Da própria pessoa.',
  },

  // -------------------------------------------------------------------------
  // conversa mediada
  // -------------------------------------------------------------------------
  'public.conversation_messages.conversation_messages_conversation_id_fkey': {
    colunas: ['conversation_id'],
    referencia: 'public.conversations',
    aoApagar: 'CASCADE',
    levaJunto:
      'as mensagens da conversa apagada, dos DOIS lados. Conversa que deixou de existir ' +
      'deixou de existir para ambos, e é por aqui que a exclusão de uma conta leva embora o ' +
      'que a outra pessoa escreveu. Ver o caso "a cascata atravessa pessoas".',
  },
  'public.conversation_reports.conversation_reports_conversation_id_fkey': {
    colunas: ['conversation_id'],
    referencia: 'public.conversations',
    aoApagar: 'CASCADE',
    levaJunto:
      'as denúncias da conversa apagada (BICHUS-41). CASCADE e não SET NULL: a denúncia sem a ' +
      'conversa não aponta para nada que a moderação possa abrir, e um SET NULL seria o UPDATE ' +
      'que revalida as outras chaves da linha no meio da cascata, a forma de 22/09.',
  },
  'public.conversation_messages.conversation_messages_sender_user_id_fkey': {
    colunas: ['sender_user_id'],
    referencia: 'public.users',
    // Era `SET NULL`, e era a QUINTA ocorrência de 22/09: a primeira que não
    // cabe dentro de uma tabela só. O `SET NULL` é um UPDATE, e todo UPDATE
    // revalida as OUTRAS chaves da linha. `conversation_id` era revalidada
    // contra uma conversa que a cascata `found_reports -> conversations`
    // acabara de apagar na mesma instrução: 23503, e não 23514.
    //
    // `CASCADE` porque neste caminho a conversa vai embora de qualquer jeito.
    // "A mensagem fica, a identidade sai" foi escrito para o caso em que a
    // conversa SOBREVIVE, e ali a intenção continua valendo; ali esta chave
    // nunca chega a ser exercida. Ver
    // `20260922000005_mensagem-cede-para-a-cascata-do-aviso.sql`.
    aoApagar: 'CASCADE',
    levaJunto: 'a mensagem que a própria pessoa escreveu.',
  },
  'public.conversations.conversations_case_id_fkey': {
    colunas: ['case_id'],
    referencia: 'public.lost_cases',
    aoApagar: 'SET NULL',
  },
  'public.conversations.conversations_finder_user_id_fkey': {
    colunas: ['finder_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },
  'public.conversations.conversations_found_report_id_fkey': {
    colunas: ['found_report_id'],
    referencia: 'public.found_reports',
    aoApagar: 'CASCADE',
    levaJunto:
      'a conversa mediada do aviso apagado, e com ela as mensagens dos dois lados. O aviso é ' +
      'de quem achou; o outro lado da conversa é o tutor. Ver o caso "a cascata atravessa ' +
      'pessoas".',
  },
  'public.conversations.conversations_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto:
      'a conversa sobre o pet apagado, e as mensagens dela. O pet é do tutor; o que o achador ' +
      'escreveu vai junto. Ver o caso "a cascata atravessa pessoas".',
  },
  'public.conversations.conversations_tutor_user_id_fkey': {
    colunas: ['tutor_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'a conversa do tutor, e dentro dela as mensagens do ACHADOR. Ver o caso "a cascata ' +
      'atravessa pessoas".',
  },

  // -------------------------------------------------------------------------
  // entity_verifications
  // -------------------------------------------------------------------------
  'public.entity_verifications.entity_verifications_claimant_user_id_fkey': {
    colunas: ['claimant_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'a evidência de verificação que a própria pessoa enviou. Some com a conta dela, e o ' +
      'nível de verificação do profissional (`professionals.verification_level`) NÃO some ' +
      'junto — `entity_verifications.entity_id` é polimórfico e não tem FK. Ver Riscos.',
  },
  'public.entity_verifications.entity_verifications_reviewed_by_user_id_fkey': {
    colunas: ['reviewed_by_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },

  // -------------------------------------------------------------------------
  // found_reports
  // -------------------------------------------------------------------------
  'public.found_reports.found_reports_case_id_fkey': {
    colunas: ['case_id'],
    referencia: 'public.lost_cases',
    aoApagar: 'SET NULL',
  },
  'public.found_reports.found_reports_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto: 'o aviso de achado sobre o pet apagado. Pet e aviso são da mesma pessoa.',
  },
  'public.found_reports.found_reports_photo_upload_id_fkey': {
    colunas: ['photo_upload_id'],
    referencia: 'public.upload_intents',
    aoApagar: 'SET NULL',
  },
  'public.found_reports.found_reports_reporter_user_id_fkey': {
    colunas: ['reporter_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'o aviso de achado inteiro, e com ele os `match_candidates` que o citam — que estão ' +
      'nos casos de perdido de OUTRAS pessoas. Ver o caso "a cascata atravessa pessoas".',
  },
  'public.found_reports.found_reports_tag_id_fkey': {
    colunas: ['tag_id'],
    referencia: 'public.pet_tags',
    // Era `SET NULL`, e era a terceira ocorrência de 22/09: o nulo que a ação
    // mandava pôr é exatamente o que `found_reports_scan_tem_tag_e_pet` proíbe
    // enquanto `origin = 'tag_scan'`. Corrigida em
    // `20260922000004_tag-apagada-nao-contradiz-o-achado.sql`.
    //
    // `RESTRICT` e não `CASCADE` porque o achado por escaneamento é registro
    // histórico: a plaquinha sumir depois não desfaz o encontro, e o aviso
    // ainda carrega a conversa mediada com o tutor. `RESTRICT` e não um CHECK
    // mais frouxo porque a invariante é verdadeira no NASCIMENTO da linha —
    // afrouxar fecharia o caso raro (a tag some depois) abrindo o caso comum
    // (um serviço com defeito grava `tag_scan` sem tag, e nada acusa).
    aoApagar: 'RESTRICT',
  },

  // -------------------------------------------------------------------------
  // identidade e sessão
  // -------------------------------------------------------------------------
  'public.local_credentials.local_credentials_identity_id_fkey': {
    colunas: ['identity_id'],
    referencia: 'public.user_identities',
    aoApagar: 'CASCADE',
    levaJunto: 'a senha da identidade apagada. Da própria pessoa.',
  },
  // BICHUS-48. A janela de reautenticação de 5 minutos.
  //
  // A cascata é o comportamento certo, e ela já está provada por medição: o caso
  // "a linha da janela morre junto com a conta" de
  // `reautenticacao-pelo-http.test.ts` abre a janela, apaga a conta e conta as
  // linhas que sobraram. A migração `20260922000005_reautenticacao-com-senha.sql`
  // declara `REFERENCES users (id) ON DELETE CASCADE`.
  //
  // O que faltava era a linha AQUI. O veredito deste registro é escrito à mão —
  // o catálogo sabe que a linha some, não sabe de quem ela é — e sem ela o caso
  // "toda chave estrangeira do banco está declarada aqui" reprovava a suíte.
  // BICHUS-259 (ADR-0027 item 20, forma de 28/09). As chaves do cadastro do
  // painel apontam para `admin_accounts`, e NUNCA para `users`: o caso "nenhuma
  // tabela admin_* aponta para users", no fim deste arquivo, reprova se alguma
  // voltar. Conta do painel nao se apaga, desativa, entao as cascatas abaixo so
  // correm num expurgo operacional; e nenhuma delas guarda memoria, porque quem
  // agiu esta em `audit.events`, que nao referencia nenhuma das duas tabelas.
  'public.admin_sessions.admin_sessions_admin_account_id_fkey': {
    colunas: ['admin_account_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'CASCADE',
    levaJunto:
      'as sessoes da propria conta do painel. Uma sessao que sobrevivesse a conta seria uma ' +
      'credencial sem dono lida a cada requisicao.',
  },
  'public.admin_reauth_tokens.admin_reauth_tokens_admin_account_id_fkey': {
    colunas: ['admin_account_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'CASCADE',
    levaJunto: 'a janela de reautenticacao da propria conta do painel, pelo mesmo motivo de reauth_tokens.',
  },
  'public.admin_reauth_tokens.admin_reauth_tokens_session_id_fkey': {
    colunas: ['session_id'],
    referencia: 'public.admin_sessions',
    aoApagar: 'CASCADE',
    levaJunto:
      'a janela aberta dentro da sessao. Ela so vale presa a sessao que a pediu, entao nao ha ' +
      'o que guardar sem ela.',
  },
  'public.admin_session_alerts.admin_session_alerts_admin_account_id_fkey': {
    colunas: ['admin_account_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'CASCADE',
    levaJunto: 'os links "nao fui eu" da propria conta do painel, que sem ela nao tem o que derrubar.',
  },
  // `SET NULL`: o expurgo de sessoes vencidas ha 30 dias nao pode apagar o
  // remedio de quem ainda nao leu o e-mail (o link vale 7 dias, mas a sessao
  // que ele anunciou pode ter sido rotacionada e expurgada antes). Nenhum CHECK
  // cobre `session_id`, entao o nulo cabe.
  'public.admin_session_alerts.admin_session_alerts_session_id_fkey': {
    colunas: ['session_id'],
    referencia: 'public.admin_sessions',
    aoApagar: 'SET NULL',
  },
  'public.reauth_tokens.reauth_tokens_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'a janela de reautenticação da própria pessoa (BICHUS-48). A linha vale cinco minutos ' +
      'e é de uso único, então a cascata não leva embora prova de nada: a conta que sumiu ' +
      'não tem mais finalidade a reautenticar. O caso que mede isto contra o banco é ' +
      '"a linha da janela morre junto com a conta (`ON DELETE CASCADE`)", em ' +
      'tests/integration/reautenticacao-pelo-http.test.ts.',
  },
  'public.refresh_tokens.refresh_tokens_rotated_to_id_fkey': {
    colunas: ['rotated_to_id'],
    referencia: 'public.refresh_tokens',
    aoApagar: 'SET NULL',
  },
  'public.refresh_tokens.refresh_tokens_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'as sessões da própria pessoa.',
  },
  'public.terms_acceptances.terms_acceptances_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'a trilha do aceite dos termos da própria pessoa (migração `20261101000001`). Da ' +
      'própria pessoa, e o oposto do `CASCADE` aqui seria guardar o consentimento de quem ' +
      'pediu exclusão depois de a conta sair — e a trilha existe para provar consentimento, ' +
      'não para sobreviver a quem a deu. As colunas `users.accepted_terms_version`/`_at` ' +
      'saem na mesma linha da conta.',
  },
  'public.finder_contact_consents.finder_contact_consents_found_report_id_fkey': {
    colunas: ['found_report_id'],
    referencia: 'public.found_reports',
    aoApagar: 'CASCADE',
    levaJunto:
      'o consentimento de divulgar o contato DAQUELE aviso (migração `20261103000001`). ' +
      '`CASCADE` porque a finalidade declarada é "o tutor entrar em contato para recuperar ' +
      'este pet": sem o aviso a finalidade deixou de existir, e guardar o consentimento ' +
      'depois dela seria guarda sem finalidade — o oposto do que ADR-0010 emenda 6 decidiu. ' +
      'Note que NÃO há `CASCADE` a partir de `users`, e é essa a diferença entre esta tabela ' +
      'e `terms_acceptances`: o achador não tem conta, e é justamente por isso que esta ' +
      'linha é a única evidência do consentimento dele.',
  },
  'public.user_devices.user_devices_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'os aparelhos registrados da própria pessoa, e com eles o token de push. Da própria ' +
      'pessoa.',
  },
  'public.user_identities.user_identities_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'as identidades da própria pessoa.',
  },
  'public.user_reference_locations.user_reference_locations_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'a localização de referência da própria pessoa.',
  },
  'public.user_roles.user_roles_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'os papéis da própria pessoa.',
  },
  'public.verification_tokens.verification_tokens_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'os tokens de verificação da própria pessoa.',
  },

  // -------------------------------------------------------------------------
  // lost_cases e match_candidates
  // -------------------------------------------------------------------------
  'public.lost_cases.lost_cases_owner_user_id_fkey': {
    colunas: ['owner_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'o caso de perdido da própria pessoa, e os candidatos dele por `case_id`.',
  },
  'public.lost_cases.lost_cases_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto: 'o caso do pet apagado. Pet e caso são da mesma pessoa.',
  },
  'public.match_candidates.match_candidates_case_id_fkey': {
    colunas: ['case_id'],
    referencia: 'public.lost_cases',
    aoApagar: 'CASCADE',
    levaJunto: 'a sugestão, que sem o caso não é nada. Do dono do caso.',
  },
  'public.match_candidates.match_candidates_decided_by_user_id_fkey': {
    colunas: ['decided_by_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'a sugestão inteira. A migração justifica com "quem decide é o tutor, e o caso é dele". ' +
      'O BANCO não exige isso: nada impede `decided_by_user_id` de ser diferente do dono do ' +
      'caso, e nesse dia apagar a conta de quem decidiu apaga a linha do caso de outra ' +
      'pessoa. Ver o caso "a cascata atravessa pessoas".',
  },
  'public.match_candidates.match_candidates_found_report_id_fkey': {
    colunas: ['found_report_id'],
    referencia: 'public.found_reports',
    aoApagar: 'CASCADE',
    levaJunto:
      'a sugestão, que sem o aviso não é nada. Mas o caso é de outra pessoa que não a do ' +
      'aviso: é por aqui que a exclusão de conta atravessa.',
  },

  // -------------------------------------------------------------------------
  // pets, fotos e tags
  // -------------------------------------------------------------------------
  'public.pet_photos.pet_photos_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto: 'as fotos do pet apagado. Da própria pessoa.',
  },
  'public.pet_photos.pet_photos_upload_intent_id_fkey': {
    colunas: ['upload_intent_id'],
    referencia: 'public.upload_intents',
    aoApagar: 'RESTRICT',
  },
  'public.pet_tags.pet_tags_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto: 'as tags do pet apagado, e com elas os `tag_scans` delas. Da própria pessoa.',
  },
  // -------------------------------------------------------------------------
  // transferência de pet
  //
  // As três chegaram com `20260922000005_transferencia-de-pet.sql` e ficaram
  // sem entrada aqui até o fechamento da segunda integração de 22/09 — que é
  // precisamente o silêncio que este arquivo existe para quebrar. A
  // `to_user_id` é ainda a ponta da QUINTA forma nova deste banco: leia o
  // veredito em `NULOS_CONTRA_CASCATA_DE_TERCEIRO` antes de mexer em qualquer
  // uma das três.
  // -------------------------------------------------------------------------
  'public.pet_transfers.pet_transfers_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto:
      'a transferência do pet apagado. O pet é do tutor, e a linha também é sobre o ' +
      'DESTINATÁRIO: com ela some o registro de que um convite foi feito a ele, e ele não é ' +
      'avisado por nada. É esta a chave que o UPDATE da quinta forma revalida.',
  },
  'public.pet_transfers.pet_transfers_from_user_id_fkey': {
    colunas: ['from_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as transferências que a própria pessoa iniciou. É o SEGUNDO caminho até a mesma ' +
      'linha: o primeiro é `users -> pets -> pet_transfers`, e ele só alcança enquanto o pet ' +
      'ainda for dela. Depois da consumação o pet é do outro, e sem esta chave a linha ' +
      'sobreviveria apontando para uma conta que não existe mais.',
  },
  'public.pet_transfers.pet_transfers_to_user_id_fkey': {
    colunas: ['to_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },

  'public.pets.pets_owner_user_id_fkey': {
    colunas: ['owner_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'os pets da própria pessoa, e tudo que pende deles.',
  },
  'public.tag_scans.tag_scans_tag_id_fkey': {
    colunas: ['tag_id'],
    referencia: 'public.pet_tags',
    aoApagar: 'CASCADE',
    levaJunto: 'as leituras da tag apagada. A tag é da pessoa; quem leu foi outra.',
  },

  // -------------------------------------------------------------------------
  // a FOTO DE CAPA do pet (`20261106000001`, 06/11/2026)
  //
  // Pedido do cliente do dia: *"gostei muito da forma como ele apresenta o
  // perfil do pet, com a foto de capa, como fazemos na pagina de eventos e
  // profissionais"*.
  //
  // Aponta para `catalog_images` e não para uma tabela de foto nova: a esteira
  // de imagem deste produto é UMA (ADR-0007, ADR-0027 A.3). O propósito é
  // `pet_cover`, e ele **não** entra em `pet_photos` — o `CHECK`
  // `pet_photos_pronta_tem_derivadas` exige `thumb_key` E `card_key`, as duas
  // de RETRATO (1 : 1,1), e faixa 16:9 não gera miniatura de retrato.
  //
  // `NO ACTION` É ESCOLHA, e o molde é `directory_suggestions.logo_image_id`
  // (`20261029000004`), que é a análoga mais próxima: coluna SINGULAR na
  // entidade, apontando para uma imagem de catálogo que uma PESSOA enviou.
  // Apagar a imagem com a capa de pé seria apagar o arquivo que o tutor subiu
  // enquanto a ficha ainda o mostra, e recusar é o desfecho certo.
  //
  // **DIVERGE de `professionals.photo_image_id` e de `users.photo_image_id`,
  // que são `SET NULL`**, e a diferença é de significado e não de descuido:
  // naquelas, retirar a imagem de uma superfície PÚBLICA é operação normal do
  // painel, e a entrada continua existindo sem foto. Aqui quem apagaria seria
  // uma varredura, e um `SET NULL` deixaria a ficha perder a capa sem ninguém
  // ter decidido isso.
  //
  // **A EXCLUSÃO DO PET NÃO ESBARRA NISTO**, e é o que impede o `NO ACTION` de
  // virar uma trava para quem sai da conta: `pets` é exclusão LÓGICA
  // (`deleted_at`), e `pets_owner_user_id_fkey` é `CASCADE` — quando a conta
  // vai embora, o pet vai com ela por aquela chave, e esta nunca é consultada
  // porque ninguém apaga `catalog_images` naquele caminho.
  //
  // O NOME é o automático do Postgres: a migração escreve
  // `ADD COLUMN cover_image_id uuid REFERENCES catalog_images (id)` sem nomear
  // nada, e a chave herda `<tabela>_<coluna>_fkey`. Este teste lê
  // `pg_constraint`, e não o texto da migração.
  //
  // MEDIDO NO CATÁLOGO e não deduzido do SQL, na pilha efêmera migrada do zero:
  // `pg_constraint.confdeltype` desta chave é `'a'` (NO ACTION), `condeferrable`
  // é falso, a coluna é `cover_image_id` e a referência é
  // `public.catalog_images`. A mesma consulta leu as duas vizinhas como
  // CONTROLE POSITIVO, e as duas reproduziram o que este registro já declarava:
  // `directory_suggestions_logo_image_id_fkey` deu `'a'` e
  // `professionals_photo_image_id_fkey` deu `'n'` (SET NULL).
  // -------------------------------------------------------------------------
  'public.pets.pets_cover_image_id_fkey': {
    colunas: ['cover_image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'NO ACTION',
  },

  // -------------------------------------------------------------------------
  // dados de referência: NO ACTION de propósito
  //
  // Apagar uma raça, cor, porte, espécie ou versão de referência com pet
  // apontando para ela precisa FALHAR, e não apagar o pet nem apagar a raça do
  // pet em silêncio. `NO ACTION` é a ação certa aqui, e é a única classe deste
  // banco em que ela é escolha e não descuido.
  // -------------------------------------------------------------------------
  'public.pets.pets_primary_color_code_fkey': {
    colunas: ['primary_color_code'],
    referencia: 'public.ref_colors',
    aoApagar: 'NO ACTION',
  },
  'public.pets.pets_raca_e_da_especie': {
    colunas: ['breed_code', 'species_code'],
    referencia: 'public.ref_breeds',
    aoApagar: 'NO ACTION',
  },
  'public.pets.pets_ref_data_version_fkey': {
    colunas: ['ref_data_version'],
    referencia: 'public.ref_data_versions',
    aoApagar: 'NO ACTION',
  },
  'public.pets.pets_secondary_color_code_fkey': {
    colunas: ['secondary_color_code'],
    referencia: 'public.ref_colors',
    aoApagar: 'NO ACTION',
  },
  'public.pets.pets_size_code_fkey': {
    colunas: ['size_code'],
    referencia: 'public.ref_sizes',
    aoApagar: 'NO ACTION',
  },
  'public.pets.pets_species_code_fkey': {
    colunas: ['species_code'],
    referencia: 'public.ref_species',
    aoApagar: 'NO ACTION',
  },
  'public.ref_breeds.ref_breeds_species_code_fkey': {
    colunas: ['species_code'],
    referencia: 'public.ref_species',
    aoApagar: 'NO ACTION',
  },

  // -------------------------------------------------------------------------
  // a secao `Rede` (ADR-0025, emendada pela secao 12 do ADR-0027)
  // -------------------------------------------------------------------------
  //
  // Uma chave so. A presenca e a galeria sairam desta versao (ADR-0027 12.4),
  // com as quatro chaves que elas tinham; quando voltarem, voltam apontando
  // para `network_events.id`, e nunca para o `slug` (criterio 2 da BICHUS-19).
  //
  // O `SET NULL` e DELIBERADO, pela mesma razao da coluna homonima de
  // `professionals`: quem criou o encontro e dado de trilha, a exclusao da conta
  // do administrador nao pode apagar um encontro publico nem ser travada por
  // ele. O nulo CABE: a coluna e anulavel, e nenhum CHECK de `network_events` a
  // nomeia -- por isso nao ha par em PARES_DE_NULO_CONTRA_RESTRICAO.
  //
  // A quinta forma nao alcanca esta chave: `network_events` nao tem outra chave
  // estrangeira nesta migracao (`cover_image_id` nasce na do backoffice), entao
  // o UPDATE do `SET NULL` nao revalida vizinha nenhuma.
  // As listas do encontro vao junto com ele: nao sao de ninguem.
  'public.network_event_bring_items.network_event_bring_items_event_id_fkey': {
    colunas: ['event_id'],
    referencia: 'public.network_events',
    aoApagar: 'CASCADE',
    levaJunto: 'o que levar do encontro apagado, que e atributo dele e de mais ninguem.',
  },
  'public.network_event_amenities.network_event_amenities_event_id_fkey': {
    colunas: ['event_id'],
    referencia: 'public.network_events',
    aoApagar: 'CASCADE',
    levaJunto: 'a estrutura do local do encontro apagado, atributo dele.',
  },
  'public.network_event_sizes.network_event_sizes_event_id_fkey': {
    colunas: ['event_id'],
    referencia: 'public.network_events',
    aoApagar: 'CASCADE',
    levaJunto: 'os portes aceitos no encontro apagado, atributo dele.',
  },
  // Chave para `code` de dado de referencia, a forma que a BICHUS-19 admite.
  'public.network_event_sizes.network_event_sizes_size_fkey': {
    colunas: ['size'],
    referencia: 'public.ref_sizes',
    aoApagar: 'NO ACTION',
  },
  // O pedido: apagar o encontro leva os pedidos dele, que so existem por ele;
  // apagar a conta leva o pedido DA PROPRIA conta, e so ele (sem `pet_id` e
  // sem nada sobre terceiro). Quem decidiu e trilha: `SET NULL`, como a autoria
  // do encontro, e nenhum CHECK nomeia a coluna.
  'public.network_event_join_requests.network_event_join_requests_event_id_fkey': {
    colunas: ['event_id'],
    referencia: 'public.network_events',
    aoApagar: 'CASCADE',
    levaJunto:
      'os pedidos para participar do encontro apagado. Cada um e de uma pessoa, e so faz ' +
      'sentido com o encontro; o produto nao apaga encontro (marca `removed`), e o expurgo ' +
      'de D54 e quem apaga pedido.',
  },
  'public.network_event_join_requests.network_event_join_requests_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'os pedidos da PROPRIA conta, e so eles. A tabela nao tem coluna sobre terceiro, entao a ' +
      'cascata nao alcanca a experiencia de mais ninguem.',
  },
  // ADR-0027 item 20.2 (20260928000005). Quem decide o pedido e quem cria o
  // encontro do painel sao contas de `admin_accounts`, e nunca de `users`. Sem
  // `ON DELETE`: conta do painel nao se apaga, desativa; a trava (`NO ACTION`)
  // e o que faz um expurgo operacional parar em vez de apagar a autoria.
  'public.network_event_join_requests.network_event_join_requests_decided_by_admin_id_fkey': {
    colunas: ['decided_by_admin_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'NO ACTION',
  },
  'public.network_events.network_events_created_by_admin_id_fkey': {
    colunas: ['created_by_admin_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'NO ACTION',
  },
  'public.network_events.network_events_created_by_user_id_fkey': {
    colunas: ['created_by_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },

  // -------------------------------------------------------------------------
  // professionals
  // -------------------------------------------------------------------------
  'public.professionals.professionals_claimed_by_user_id_fkey': {
    colunas: ['claimed_by_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },
  'public.professionals.professionals_created_by_user_id_fkey': {
    colunas: ['created_by_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },

  // -------------------------------------------------------------------------
  // vitrine da Loja (BICHUS-185 / BICHUS-189, migração 20260922000009)
  //
  // A PERGUNTA QUE ESTA ENTRADA OBRIGA A RESPONDER: quando o parceiro sai, o
  // que acontece com os itens dele?
  //
  // As três ações eram defensáveis e nenhuma é óbvia:
  //
  // - `CASCADE` apagaria a vitrine inteira do parceiro. É a mais destrutiva, e
  //   é silenciosa: ninguém fica sabendo que doze itens sumiram junto.
  // - `SET NULL` está fora antes de qualquer opinião, e é decidível pelo
  //   catálogo: `partner_id` é `NOT NULL`. É o caso 1 da taxonomia do topo
  //   deste arquivo, e seria contradição entre duas declarações do mesmo banco.
  // - `NO ACTION` recusa apagar o parceiro enquanto houver item apontando para
  //   ele. Não destrói nada e obriga quem apaga a olhar para a vitrine antes.
  //
  // `NO ACTION` é a escolha, e ela é a MESMA classe do dado de referência logo
  // acima: `store_partners` é catálogo curado (a forma da migração é copiada de
  // `dados-de-referencia.sql`), não identidade de pessoa. Apagar um parceiro
  // com item apontando para ele precisa FALHAR, exatamente como apagar uma raça
  // com pet apontando para ela.
  //
  // E o produto já diz que a exclusão não é o caminho: as duas tabelas têm
  // `active boolean`, e o item retirado é marcado inativo em vez de apagado.
  // Parceiro que sai do programa vira `active = false`, a vitrine dele some da
  // leitura pelo índice parcial, e nenhuma linha é destruída. `NO ACTION` é a
  // rede embaixo de uma operação que o desenho já diz que não deve acontecer.
  //
  // POR QUE ELA APONTA PARA `partner_id` E NÃO PARA `partner_slug` (ADR-0024):
  // a primeira versão desta migração apontava para `store_partners.slug`, e era
  // a ÚNICA chave estrangeira sobre `slug` do esquema inteiro. O critério 2 da
  // BICHUS-19 proíbe isso, e por dois motivos, não um: slug é valor que o
  // usuário troca, e é valor que sai público. `store_partners` ganhou
  // identidade interna — o desenho que `pets` e `professionals` já tinham —, e
  // a chave estrangeira passou a apontar para ela. O `slug` continua sendo o
  // que sai na resposta, e nenhum campo do contrato mudou.
  // -------------------------------------------------------------------------
  'public.store_items.store_items_partner_id_fkey': {
    colunas: ['partner_id'],
    referencia: 'public.store_partners',
    aoApagar: 'NO ACTION',
  },
  // ADR-0027 A.3 (BICHUS-267), com a decisao da coordenacao de 28/09: a
  // referencia ao envio e SET NULL. `upload_intents.user_id` e CASCADE, e com
  // NO ACTION apagar a conta de um administrador que enviou imagem seria
  // RECUSADO. A imagem fica no produto ou no encontro; some so a ligacao.
  // ADR-0027 A.2.1 (BICHUS-267). Especie, tags e imagens do item. As tres
  // ligacoes a partir do ITEM sao CASCADE, e o que some junto e so a ligacao:
  // o item nunca e apagado pelo painel (retirar nao apaga), entao a cascata so
  // anda num expurgo operacional. As ligacoes para o OUTRO lado (especie, tag,
  // imagem) sao NO ACTION: apagar uma especie, uma tag ou uma imagem que um
  // item usa precisa falhar, como apagar uma raca com pet apontando.
  'public.store_item_species.store_item_species_item_id_fkey': {
    colunas: ['item_id'],
    referencia: 'public.store_items',
    aoApagar: 'CASCADE',
    levaJunto: 'as especies do item apagado. Catalogo, sem dado de pessoa.',
  },
  'public.store_item_species.store_item_species_species_fkey': {
    colunas: ['species'],
    referencia: 'public.ref_species',
    aoApagar: 'NO ACTION',
  },
  'public.store_item_tags.store_item_tags_item_id_fkey': {
    colunas: ['item_id'],
    referencia: 'public.store_items',
    aoApagar: 'CASCADE',
    levaJunto: 'as ligacoes do item apagado com o vocabulario. A tag fica.',
  },
  'public.store_item_tags.store_item_tags_tag_id_fkey': {
    colunas: ['tag_id'],
    referencia: 'public.store_tags',
    aoApagar: 'NO ACTION',
  },
  'public.store_item_images.store_item_images_item_id_fkey': {
    colunas: ['item_id'],
    referencia: 'public.store_items',
    aoApagar: 'CASCADE',
    levaJunto: 'a ordem e o texto alternativo das imagens do item apagado. A imagem em catalog_images fica.',
  },
  'public.store_item_images.store_item_images_image_id_fkey': {
    colunas: ['image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'NO ACTION',
  },
  // ADR-0027 A.4.2 (BICHUS-273). A galeria do encontro, na forma da do item:
  // a ligacao a partir do ENCONTRO e CASCADE, a imagem de catalogo e NO ACTION.
  'public.network_event_images.network_event_images_event_id_fkey': {
    colunas: ['event_id'],
    referencia: 'public.network_events',
    aoApagar: 'CASCADE',
    levaJunto: 'a ordem e o texto alternativo das imagens do encontro apagado. A imagem em catalog_images fica.',
  },
  'public.network_event_images.network_event_images_image_id_fkey': {
    colunas: ['image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'NO ACTION',
  },
  // A GALERIA DO PARCEIRO (`20261029000001`, decisao do cliente de 29/10/2026:
  // *"implemente a tabela de galeria entao"*). **O MESMO par da galeria do
  // encontro**, e nao uma escolha nova: a ligacao a partir da ENTRADA e
  // `CASCADE`, e a imagem de catalogo e `NO ACTION`.
  //
  // `CASCADE` na entrada e seguro aqui por uma razao que vale escrita: nenhuma
  // entrada do diretorio se apaga na pratica -- retirar e `status = 'removed'`,
  // e a propria porta administrativa nao oferece `apagarEntrada` justamente
  // porque `entity_verifications` referencia a entidade sem chave estrangeira.
  // Entao o `CASCADE` existe para o caso em que alguem apague a linha por SQL, e
  // o que ele leva junto e a ORDEM e o TEXTO, nunca a imagem.
  //
  // `NO ACTION` na imagem e o freio que se quer: apagar uma imagem presa numa
  // galeria reprova com 23503, e quem tira a imagem tira a ligacao primeiro. E
  // o mesmo veredito de `store_item_images.image_id`,
  // `network_event_images.image_id` e `user_showcase_images.image_id` -- as
  // tres galerias que esta copia.
  'public.professional_images.professional_images_professional_id_fkey': {
    colunas: ['professional_id'],
    referencia: 'public.professionals',
    aoApagar: 'CASCADE',
    levaJunto:
      'a ordem e o texto alternativo das fotos da galeria da entrada apagada. A imagem em catalog_images fica.',
  },
  'public.professional_images.professional_images_image_id_fkey': {
    colunas: ['image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'NO ACTION',
  },
  // `professional_species` e `professional_services`, da migracao
  // `20261216000001` (a especie atendida e o eixo de servicos do Perto, decisao
  // do cliente de 16/12/2026). As duas tabelas sao de LIGACAO, na mesma forma de
  // `store_item_species` e `store_item_tags`, e o veredito e o mesmo das duas:
  //
  // a ligacao a partir da ENTRADA e `CASCADE`, e o que some junto e so a
  // ligacao. Vale aqui a mesma razao escrita acima para
  // `professional_images.professional_id`: nenhuma entrada do diretorio se apaga
  // na pratica, porque retirar e `status = 'removed'`, entao a cascata so anda
  // num expurgo por SQL.
  //
  // a ligacao para o VOCABULARIO (`ref_species`, `ref_directory_services`) e
  // `NO ACTION`, e esse e o freio que se quer: apagar uma especie ou um servico
  // que uma entrada usa tem de reprovar com 23503. Aposentar servico e
  // `ref_directory_services.active = false`, nunca apagar a linha -- apagar
  // arrastaria o vinculo junto e reescreveria a historia das entradas. E o mesmo
  // veredito de `store_item_species.species` e de `store_item_tags.tag_id`.
  'public.professional_species.professional_species_professional_id_fkey': {
    colunas: ['professional_id'],
    referencia: 'public.professionals',
    aoApagar: 'CASCADE',
    levaJunto:
      'as especies atendidas pela entrada apagada. Etiqueta de catalogo, sem dado de pessoa; o vocabulario em ref_species fica.',
  },
  'public.professional_species.professional_species_species_fkey': {
    colunas: ['species'],
    referencia: 'public.ref_species',
    aoApagar: 'NO ACTION',
  },
  'public.professional_services.professional_services_professional_id_fkey': {
    colunas: ['professional_id'],
    referencia: 'public.professionals',
    aoApagar: 'CASCADE',
    levaJunto:
      'os servicos que a entrada apagada tambem oferecia. Etiqueta de catalogo, sem dado de pessoa; o vocabulario em ref_directory_services fica.',
  },
  'public.professional_services.professional_services_service_code_fkey': {
    colunas: ['service_code'],
    referencia: 'public.ref_directory_services',
    aoApagar: 'NO ACTION',
  },
  // ADR-0027 A.3 (item 20.2): a imagem de catalogo nasce de uma intencao do
  // PAINEL, em tabela propria, e nao de `upload_intents`, que e do app.
  'public.catalog_images.catalog_images_upload_intent_id_fkey': {
    colunas: ['upload_intent_id'],
    referencia: 'public.catalog_upload_intents',
    aoApagar: 'SET NULL',
  },
  'public.catalog_upload_intents.catalog_upload_intents_admin_account_id_fkey': {
    colunas: ['admin_account_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'NO ACTION',
  },
  // A SEGUNDA autoria da mesma tabela, de `users`, da `20261001000005` (linha
  // 107): a capa do encontro da comunidade e de USUARIO, e o CHECK
  // `catalog_upload_intents_um_autor` exige exatamente um dos dois. CASCADE
  // porque a intencao e descartavel -- vence em dez minutos e o varredor a
  // recolhe --, e e o que o `COMMENT ON COLUMN` da migracao diz por extenso.
  'public.catalog_upload_intents.catalog_upload_intents_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'a intencao de envio da capa do encontro da propria pessoa. Descartavel: ela vence em ' +
      'dez minutos, e a imagem que ja virou `catalog_images` fica (aquela ligacao e SET NULL).',
  },

  // -------------------------------------------------------------------------
  // a taxonomia da Loja em dois niveis (`20261017000003`)
  // -------------------------------------------------------------------------
  // Vocabulario curado, sem dado de pessoa nenhum, e por isso a regra e a mesma
  // de `ref_species` e de `store_partners`: NO ACTION para cima. Categoria e
  // subcategoria retiradas ficam `active = false`, nunca apagadas -- o
  // `COMMENT ON COLUMN store_categories.active` diz que apagar "arrastaria os
  // itens pela chave estrangeira", e NO ACTION e a rede que faz o DELETE
  // reprovar em voz alta em vez de arrastar.
  'public.store_subcategories.store_subcategories_category_code_fkey': {
    colunas: ['category_code'],
    referencia: 'public.store_categories',
    aoApagar: 'NO ACTION',
  },
  // A unica CASCADE desta arvore, e ela desce DENTRO do vocabulario: apagar uma
  // subcategoria leva as especies para as quais ela foi levantada, que sao
  // atributo dela e de mais ninguem.
  'public.store_subcategory_species.store_subcategory_species_category_code_code_fkey': {
    colunas: ['category_code', 'code'],
    referencia: 'public.store_subcategories',
    aoApagar: 'CASCADE',
    levaJunto:
      'as especies levantadas para a subcategoria apagada. Vocabulario curado, sem dado de ' +
      'pessoa.',
  },
  'public.store_subcategory_species.store_subcategory_species_species_code_fkey': {
    colunas: ['species_code'],
    referencia: 'public.ref_species',
    aoApagar: 'NO ACTION',
  },
  // As duas do ITEM para a arvore. Nomes proprios, e nao `_fkey`, porque as
  // duas entraram por `ALTER TABLE ... ADD CONSTRAINT` nomeado (linhas 358 e
  // 371 da migracao). A segunda e COMPOSTA, e e ela que faz "a subcategoria
  // pertence a categoria escolhida" ser invariante de banco e nao `if` de
  // aplicacao -- ver o `COMMENT ON TABLE store_subcategories`.
  'public.store_items.store_items_categoria_existe': {
    colunas: ['category'],
    referencia: 'public.store_categories',
    aoApagar: 'NO ACTION',
  },
  'public.store_items.store_items_subcategoria_e_da_categoria': {
    colunas: ['category', 'subcategory'],
    referencia: 'public.store_subcategories',
    aoApagar: 'NO ACTION',
  },

  // -------------------------------------------------------------------------
  // o pedido da plaquinha da coleira (`20261017000012`)
  // -------------------------------------------------------------------------
  // As duas CASCADE daqui sao a mesma decisao vista de dois lados, e as duas
  // apagam ENDERECO: a tabela guarda o endereco de entrega, e o item 5 do
  // cabecalho da migracao diz que a cascata do pet "e o endereco saindo do
  // banco quando o pet sai".
  'public.collar_tag_requests.collar_tag_requests_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto:
      'o pedido de plaquinha do pet apagado, e com ele o endereco de entrega. Pet e pedido ' +
      'sao da mesma pessoa, e um pedido sobrevivente mandaria o painel prensar o codigo de ' +
      'um pet que nao existe mais (ADR-0004).',
  },
  'public.collar_tag_requests.collar_tag_requests_requested_by_fkey': {
    colunas: ['requested_by'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'os pedidos de plaquinha da propria pessoa, com o endereco de entrega. A coluna existe ' +
      'alem de `pets.owner_id` porque a transferencia do pet troca o dono sem reescrever ' +
      'quem fez o pedido -- e por isso ela alcanca pedido de pet que hoje e de OUTRA pessoa.',
  },
  'public.collar_tag_requests.collar_tag_requests_decided_by_admin_id_fkey': {
    colunas: ['decided_by_admin_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'SET NULL',
  },

  // -------------------------------------------------------------------------
  // o endereco de entrega GUARDADO NA CONTA (`20261020000016`)
  // -------------------------------------------------------------------------
  // Autorizado pelo cliente em 21/10/2026: *"um endereco de entrega salvo na
  // conta, reusado em todo pedido e editavel num lugar so"*.
  //
  // **ESTA CASCATA E A RETENCAO, e nao so integridade.** Ela e a UNICA forma de
  // apagamento que este endereco tem, e isso e decisao do cliente de 17/10/2026,
  // nas palavras dele: *"voce so deve apagar as informacoes, caso o usuario
  // remova o pet ou delete a conta"*. Nao existe coluna de prazo, nao existe
  // varredura e nao existe constante de prazo nesta frente -- quem apaga e esta
  // linha. Trocar este `CASCADE` por `SET NULL` ou `RESTRICT` deixaria a
  // residencia de quem fechou a conta no banco, e e por isso que ele esta
  // declarado aqui com o motivo e nao so com a acao.
  //
  // **NAO atravessa pessoas**: `user_id` e a chave primaria e ha uma linha por
  // conta, entao apagar a conta leva o endereco DELA e de mais ninguem --
  // diferente de `collar_tag_requests_requested_by_fkey`, que alcanca pedido de
  // pet que hoje e de outra pessoa.
  //
  // **Remover um PET nao apaga este endereco**, e nao deveria: ele e da conta e
  // nao do pet, e quem tem dois pets nao perde o endereco ao soltar um deles. O
  // endereco do PEDIDO, esse sim, cai com o pet -- e e a FK de cima.
  'public.user_delivery_addresses.user_delivery_addresses_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'o endereco de entrega guardado da propria pessoa -- a residencia dela. E a UNICA ' +
      'forma de apagamento que este endereco tem, por decisao do cliente de 17/10/2026 ' +
      '("voce so deve apagar as informacoes, caso o usuario remova o pet ou delete a ' +
      'conta"): nao ha prazo, nao ha expiracao e nao ha varredura. Uma linha por conta, ' +
      'entao nao atravessa pessoas.',
  },

  'public.pet_delivery_addresses.pet_delivery_addresses_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto:
      'o endereco de entrega guardado DO PET -- a residencia do tutor. Autorizado pelo ' +
      'cliente em 27/10/2026 ("endereco um por pet"), decisao que SUPERA a de 21/10/2026 ' +
      '("um endereco de entrega salvo na conta"), cuja chave esta logo acima e nao foi ' +
      'apagada (decisao dele de 26/10/2026, "nao apague nada"). ' +
      'ESTA CLAUSULA CUMPRE A FRASE DELE DE 17/10/2026 POR INTEIRO, e e a primeira que o ' +
      'faz: "voce so deve apagar as informacoes, caso o usuario remova o pet ou delete a ' +
      'conta". Remover o PET cai aqui; apagar a CONTA cai aqui em cadeia, porque ' +
      '`pets.owner_user_id` ja cascateia de `users`. No modelo da conta, "remova o pet" ' +
      'nao apagava endereco nenhum. ' +
      'Nao ha prazo, nao ha expiracao e nao ha varredura. Uma linha por pet (`pet_id` e a ' +
      'chave primaria), entao nao atravessa pets nem pessoas.',
  },

  // -------------------------------------------------------------------------
  // a indicacao do diretorio e a fila dela (`20261017000004`, `20261017000016`)
  // -------------------------------------------------------------------------
  'public.directory_suggestions.directory_suggestions_suggested_by_user_id_fkey': {
    colunas: ['suggested_by_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as indicacoes que a propria pessoa fez. A ENTRADA aprovada fica: ela aponta para ' +
      '`professionals`, e aquela ligacao e NO ACTION no outro sentido.',
  },
  // NO ACTION escrito por extenso na migracao da fila (linha 72): apagar a
  // entrada do diretorio passa a ser RECUSADO enquanto houver indicacao
  // aprovada apontando para ela. `CASCADE` apagaria a indicacao, que e
  // trabalho de pessoa, e `SET NULL` deixaria a indicacao `approved` sem
  // entrada -- que e o que o CHECK `entrada_so_na_aprovacao` existe para
  // impedir.
  'public.directory_suggestions.directory_suggestions_approved_entry_id_fkey': {
    colunas: ['approved_entry_id'],
    referencia: 'public.professionals',
    aoApagar: 'NO ACTION',
  },
  // O LOGOTIPO DA INDICACAO (`20261029000004`, 29/10/2026). `NO ACTION`, e e o
  // PADRAO do Postgres e nao uma escolha escrita: a migracao nao declara `ON
  // DELETE` nenhum. **E diferente de `professionals.logo_image_id`, que e `SET
  // NULL`**, e a diferenca e de significado: lá a entrada continua existindo sem
  // logo (retirar a imagem de uma entrada publicada e operacao normal do
  // painel); aqui apagar a imagem com a indicacao de pe seria apagar o que a
  // pessoa mandou enquanto alguem ainda vai revisar, e recusar e o desfecho
  // certo. A indicacao nao se apaga na pratica -- ela e decidida, e o estado
  // fica.
  //
  // O NOME da restricao e o automatico do Postgres: a migracao nomeia
  // explicitamente so o `UNIQUE` (`directory_suggestions_logotipo_unico`), e a
  // chave estrangeira herda `<tabela>_<coluna>_fkey`. Este teste le
  // `pg_constraint`, e nao o texto da migracao.
  'public.directory_suggestions.directory_suggestions_logo_image_id_fkey': {
    colunas: ['logo_image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'NO ACTION',
  },
  // AS FOTOS DO ESTABELECIMENTO NA INDICACAO (`20261030000002`, 30/10/2026:
  // *"so tem o campo para subir a foto do logotipo da empresa, mas nao as fotos
  // do estabelecimento que fica no topo da pagina"*). **DUAS chaves, e o par e o
  // MESMO das tres galerias irmas** (`network_event_images`,
  // `professional_images`, `store_item_images`): a ligacao a partir do PAI e
  // `CASCADE`, e a imagem de catalogo e `NO ACTION`.
  //
  // `CASCADE` no `suggestion_id` DIVERGE de `directory_suggestions.
  // logo_image_id` (que e `NO ACTION`) de proposito, e a migracao escreve a
  // razao: aquela e uma coluna NA indicacao, e esta e uma tabela FILHA -- a linha
  // nao tem vida propria sem a indicacao, e `NO ACTION` aqui tornaria qualquer
  // remocao de indicacao um erro de chave estrangeira em vez de uma decisao.
  //
  // **A cascata NAO atravessa pessoas**, e e por isso que nenhuma das duas esta
  // em `CASCATAS_QUE_ATRAVESSAM_PESSOAS`: a indicacao e as fotos dela sao da
  // MESMA pessoa (quem indicou), e apagar a conta dela leva as duas por
  // `directory_suggestions.suggested_by_user_id`. Nao ha terceiro no caminho.
  'public.directory_suggestion_images.directory_suggestion_images_suggestion_id_fkey': {
    colunas: ['suggestion_id'],
    referencia: 'public.directory_suggestions',
    aoApagar: 'CASCADE',
    levaJunto:
      'a ORDEM das fotos do estabelecimento da indicacao apagada, e so ela. De quem indicou -- ' +
      'a mesma pessoa de quem e a indicacao. A imagem em `catalog_images` e a derivada no ' +
      'balde FICAM: o que sai e o vinculo.',
  },
  // `NO ACTION` (o PADRAO do Postgres: a migracao nao declara `ON DELETE` nesta),
  // e e o freio que se quer -- apagar uma imagem presa numa indicacao reprova com
  // 23503, e quem tira a imagem tira o vinculo primeiro. O MESMO veredito de
  // `professional_images.image_id` e de `network_event_images.image_id`.
  'public.directory_suggestion_images.directory_suggestion_images_image_id_fkey': {
    colunas: ['image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'NO ACTION',
  },

  // -------------------------------------------------------------------------
  // a avaliacao do local e a denuncia dela (`20261017000017`)
  // -------------------------------------------------------------------------
  // QUATRO CASCADE, e DUAS delas atravessam pessoas -- estao em
  // `CASCATAS_QUE_ATRAVESSAM_PESSOAS`. A avaliacao e de quem escreveu; a
  // denuncia sobre ela e de um TERCEIRO. Apagar a conta de quem escreveu leva
  // a avaliacao e, por `review_id`, as denuncias que outras pessoas fizeram
  // sobre ela.
  'public.professional_reviews.professional_reviews_professional_id_fkey': {
    colunas: ['professional_id'],
    referencia: 'public.professionals',
    aoApagar: 'CASCADE',
    levaJunto:
      'as avaliacoes da entrada apagada, que sao de OUTRAS pessoas. Nao ha `apagarEntrada` ' +
      "neste produto -- retirar e `status = 'removed'` --, entao a cascata so anda num " +
      'expurgo operacional.',
  },
  'public.professional_reviews.professional_reviews_author_user_id_fkey': {
    colunas: ['author_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as avaliacoes que a propria pessoa escreveu, e com elas -- por ' +
      '`professional_review_reports.review_id` -- as denuncias que TERCEIROS fizeram sobre ' +
      'elas. A denuncia de outra pessoa some com a avaliacao denunciada.',
  },
  'public.professional_review_reports.professional_review_reports_review_id_fkey': {
    colunas: ['review_id'],
    referencia: 'public.professional_reviews',
    aoApagar: 'CASCADE',
    levaJunto:
      'as denuncias sobre a avaliacao apagada. A avaliacao e de uma pessoa e a denuncia e de ' +
      'outra: e por aqui que a exclusao de uma conta alcanca a fila de moderacao de um ' +
      'terceiro.',
  },
  'public.professional_review_reports.professional_review_reports_reporter_user_id_fkey': {
    colunas: ['reporter_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as denuncias que a propria pessoa fez. A avaliacao denunciada FICA, e ela e de outra ' +
      'pessoa: a fila de moderacao perde o pedido, nao o conteudo.',
  },

  // -------------------------------------------------------------------------
  // upload_intents
  // -------------------------------------------------------------------------
  'public.upload_intents.upload_intents_found_report_id_fkey': {
    colunas: ['found_report_id'],
    referencia: 'public.found_reports',
    aoApagar: 'CASCADE',
    levaJunto: 'a intenção de upload da foto do aviso apagado. De quem registrou o aviso.',
  },
  'public.upload_intents.upload_intents_pet_id_fkey': {
    colunas: ['pet_id'],
    referencia: 'public.pets',
    aoApagar: 'CASCADE',
    levaJunto: 'a intenção de upload do pet apagado. Da própria pessoa.',
  },
  'public.upload_intents.upload_intents_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as intenções de upload da própria pessoa. Atravessa `pet_photos.upload_intent_id`, ' +
      'que é RESTRICT: a exclusão de conta só não trava porque a cascata de `pets` apaga a ' +
      'foto antes. Ver Riscos.',
  },

  // =========================================================================
  // O LOTE DE 18/10/2026: VINTE E QUATRO CHAVES QUE ENTRARAM COM A SUITE CEGA
  // =========================================================================
  // Elas nao escaparam deste registro por descuido: entre 18/10 e 19/10 o `tsc`
  // da suite de integracao estourava de memoria e NENHUM caso rodava, entao o
  // portao que obriga a declarar a acao de delecao estava calado. O escopo de
  // compilacao da branch base devolveu a execucao, e e por isso que as vinte e
  // quatro aparecem no mesmo dia.
  //
  // A acao de cada uma foi LIDA DO CATALOGO (`confdeltype`) em 19/10, e nao da
  // migracao: em 22/09 a migracao dizia uma coisa e o banco tinha outra.

  // --- a caixa de notificacoes (20261018000020) ----------------------------
  'public.notification_items.notification_items_recipient_user_id_fkey': {
    colunas: ['recipient_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'os itens da caixa de quem saiu. A linha e da PROPRIA pessoa: a caixa nao ' +
      'existe sem o destinatario, e nada de terceiro mora nela.',
  },
  'public.notification_items.notification_items_author_user_id_fkey': {
    colunas: ['author_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },
  'public.notification_counter_state.notification_counter_state_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'o contador de nao-lidas da propria pessoa, que e derivado e nao e fato.',
  },
  // O comunicado e do PAINEL, e o autor dele e uma conta de `admin_accounts` --
  // nao de `users`. `RESTRICT` e nao `SET NULL`: comunicado sem autor seria
  // mensagem que alcancou todos e nao tem de quem cobrar. A conta do painel que
  // disparou um comunicado nao se apaga; ela se DESATIVA
  // (`admin_accounts.status`).
  'public.notification_broadcasts.notification_broadcasts_dispatched_by_admin_fkey': {
    colunas: ['dispatched_by_admin'],
    referencia: 'public.admin_accounts',
    aoApagar: 'RESTRICT',
  },

  // --- a leitura da conversa por participante (20261018000014) -------------
  'public.conversation_reads.conversation_reads_conversation_id_fkey': {
    colunas: ['conversation_id'],
    referencia: 'public.conversations',
    aoApagar: 'CASCADE',
    levaJunto:
      'a marca de leitura da conversa que sumiu. Ela nao e fato proprio: sem a ' +
      'conversa nao ha o que estar lido. A conversa, por sua vez, some pela cascata ' +
      'de `conversations_tutor_user_id_fkey`, que ESTA na lista de cascatas que ' +
      'atravessam pessoas.',
  },
  'public.conversation_list_views.conversation_list_views_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'a marca de "abri a lista de conversas" da propria pessoa.',
  },

  // --- o espaco de nomes do @ (20261018000021) -----------------------------
  // `SET NULL` e NAO `CASCADE`, e a escolha esta escrita na migracao: apelido de
  // conta que sai NAO volta ao pool na hora (plano 4-C.7), porque um estranho
  // pegaria `@maria` e herdaria o que a vizinhanca associava a ela.
  //
  // O `SET NULL` sozinho CONTRADIZIA o `CHECK handles_pessoa_tem_dono` da mesma
  // tabela -- medido em 19/10, 23514 em `DELETE FROM users`. A `20261019000004`
  // poe um gatilho que transforma o apelido orfao em `reservado` ANTES de o
  // CHECK ser avaliado: o apelido continua fora do pool, e a exclusao conclui.
  // O veredito medido do par esta em PARES_DE_NULO_CONTRA_RESTRICAO.
  'public.handles.handles_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },
  // A outra ponta: `users.handle` tem chave estrangeira PARA `handles.handle`, e
  // nao o contrario. `NO ACTION` porque a linha de `users` e o lado dependente:
  // apagar a conta apaga a referencia, e nao ha nada para propagar.
  'public.users.users_handle_no_espaco_de_nomes': {
    colunas: ['handle'],
    referencia: 'public.handles',
    aoApagar: 'NO ACTION',
  },

  // --- bloquear alguem (20261018000031) ------------------------------------
  // AS DUAS PONTAS SAO CASCADE, e as duas ATRAVESSAM PESSOAS. Apagar a conta de
  // quem FOI bloqueado apaga a decisao de quem bloqueou: a protecao de A
  // desaparece por um ato de B. E aceitavel porque sem B nao ha de quem se
  // proteger -- mas e cascata entre pessoas e esta nomeada como tal na lista.
  'public.user_blocks.user_blocks_blocker_user_id_fkey': {
    colunas: ['blocker_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'os bloqueios que a propria pessoa criou. A decisao e dela e vai com ela.',
  },
  'public.user_blocks.user_blocks_blocked_user_id_fkey': {
    colunas: ['blocked_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'os bloqueios que OUTRAS pessoas fizeram contra quem saiu. A linha e de um ' +
      'terceiro, e e por aqui que apagar uma conta apaga a protecao que alguem ' +
      'montou contra ela. Ver o caso "a cascata atravessa pessoas".',
  },

  // --- a conexao simetrica com aceite (20261018000030) ---------------------
  // Um convite e UMA linha com os dois lados. Apagar qualquer um dos dois leva a
  // linha, e a linha era das DUAS pessoas: a lista de conexoes do que fica perde
  // uma entrada por um ato do outro.
  'public.user_connections.user_connections_requester_user_id_fkey': {
    colunas: ['requester_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'o convite que a pessoa enviou -- e, com ele, a conexao do OUTRO lado, que ' +
      'nao pediu nada. Ver o caso "a cascata atravessa pessoas".',
  },
  'public.user_connections.user_connections_addressee_user_id_fkey': {
    colunas: ['addressee_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'o convite que a pessoa recebeu -- e a conexao de quem o enviou. Mesmo ' +
      'desenho da outra ponta, e mesma travessia.',
  },

  // --- o convite que alimenta o link e o QR (20261020000012) ---------------
  // CASCADE, e esta e a UNICA FK desta migracao.
  //
  // **Ela NAO atravessa pessoas**, e e por isso que nao entra na lista
  // `ATRAVESSA_PESSOAS` abaixo -- diferente das duas de `user_connections`, que
  // estao la justamente porque uma linha de conexao e das DUAS pessoas. O
  // convite e de UMA: ele resolve para o perfil de quem o emitiu, e nao guarda
  // nenhuma referencia a quem o usou (de proposito -- isso seria a lista de quem
  // viu o perfil de alguem, que ninguem pediu). Apagar a conta leva o proprio
  // convite dela, e o unico efeito sobre terceiros e o link deixar de resolver
  // -- que e o mesmo efeito de a conta ter sido apagada, e nao um dado perdido.
  //
  // **Por que nao `SET NULL`:** `owner_user_id` e `NOT NULL`, e precisa ser --
  // um convite sem dono nao resolve para perfil nenhum e so ocuparia a vaga do
  // indice parcial unico. Guardar o resumo do token de uma conta que nao existe
  // mais nao serve a investigacao nenhuma: a trilha (`audit.events`) ja registra
  // a emissao e a revogacao, e ela sobrevive por conta propria.
  'public.connection_invites.connection_invites_owner_user_id_fkey': {
    colunas: ['owner_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'o convite que a propria pessoa emitiu. O link e o QR dela param de ' +
      'resolver, e nenhuma linha de OUTRA pessoa sai -- o convite nao guarda ' +
      'quem o usou.',
  },

  // --- as tres filas de denuncia (20261018000032) --------------------------
  // O PADRAO E O MESMO NAS TRES, e ele e deliberado:
  //
  //   denunciante -> CASCADE   (a denuncia e o ato DELE, e vai com ele)
  //   alvo/autor  -> SET NULL  (a denuncia SOBREVIVE ao alvo: a fila precisa
  //                             continuar lendo o que foi decidido, e o alvo
  //                             tambem esta em COPIA opaca -- `subject_ref`,
  //                             `publication_ref` -- justamente para isso)
  //
  // O CASCADE do denunciante atravessa pessoas: a fila de quem MODERA perde o
  // pedido, em silencio, pelo ato de quem o abriu. Mesma classe de
  // `professional_review_reports_review_id_fkey`, e nomeada na mesma lista.
  'public.profile_reports.profile_reports_reporter_user_id_fkey': {
    colunas: ['reporter_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as denuncias de perfil que a pessoa abriu. A linha e o ato dela, mas ela ' +
      'estava NA FILA de quem modera: a fila perde o pedido sem nada acusar.',
  },
  'public.profile_reports.profile_reports_subject_user_id_fkey': {
    colunas: ['subject_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },
  'public.photo_reports.photo_reports_reporter_user_id_fkey': {
    colunas: ['reporter_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'as denuncias de foto que a pessoa abriu, e o lugar delas na fila de moderacao.',
  },
  'public.photo_reports.photo_reports_owner_user_id_fkey': {
    colunas: ['owner_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },
  'public.photo_reports.photo_reports_image_id_fkey': {
    colunas: ['image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'SET NULL',
  },
  'public.publication_reports.publication_reports_reporter_user_id_fkey': {
    colunas: ['reporter_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as denuncias de publicacao que a pessoa abriu, e o lugar delas na fila de ' +
      'moderacao.',
  },
  'public.publication_reports.publication_reports_author_user_id_fkey': {
    colunas: ['author_user_id'],
    referencia: 'public.users',
    aoApagar: 'SET NULL',
  },

  // --- a imagem do profissional e a foto do usuario (20261018000008) -------
  // As TRES apontam para `catalog_images`, e nao para uma tabela de foto nova:
  // a esteira de imagem deste produto e UMA (ADR-0007, ADR-0027 A.3). `SET NULL`
  // nas tres porque as tres colunas sao ANULAVEIS e a ausencia e o estado
  // normal: profissional sem logo e usuario sem foto funcionam.
  'public.professionals.professionals_logo_image_id_fkey': {
    colunas: ['logo_image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'SET NULL',
  },
  'public.professionals.professionals_photo_image_id_fkey': {
    colunas: ['photo_image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'SET NULL',
  },
  'public.users.users_photo_image_id_fkey': {
    colunas: ['photo_image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'SET NULL',
  },

  // --- a vitrine de fotos do usuario (20261018000040) ----------------------
  // `image_id` e `NO ACTION`, e isso e o MOLDE e nao esquecimento: medido em
  // 19/10, `store_item_images.image_id` e `network_event_images.image_id` -- as
  // duas galerias que esta tabela copia -- tambem sao `NO ACTION`. Apagar uma
  // imagem presa numa galeria reprova com 23503, e e o freio que se quer: quem
  // tira a imagem tira a ligacao primeiro.
  'public.user_showcase_images.user_showcase_images_image_id_fkey': {
    colunas: ['image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'NO ACTION',
  },
  'public.user_showcase_images.user_showcase_images_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'a ligacao entre a conta e as fotos da vitrine dela. A vitrine e visivel so ' +
      'ao dono, entao nada de terceiro sai por aqui; os objetos do balde saem pelo ' +
      'expurgo, que le as chaves ANTES do DELETE.',
  },

  // -------------------------------------------------------------------------
  // marcador de "ja vi" por secao (20261020000001, 20/10/2026)
  // -------------------------------------------------------------------------
  // -------------------------------------------------------------------------
  // duvida de ajuda do menu do usuario (20261029000010, 29/10/2026)
  // -------------------------------------------------------------------------
  // 30/10/2026: quem MARCOU a duvida como atendida. Conta de `admin_accounts` e
  // nunca de `users` (ADR-0027 item 20.2). Sem `ON DELETE`, logo `NO ACTION`,
  // pelo mesmo motivo de `network_events.created_by_admin_id`: conta do painel
  // nao se apaga, desativa, e a trava e o que faz um expurgo operacional parar
  // em vez de apagar a autoria.
  'public.help_requests.help_requests_attended_by_admin_id_fkey': {
    colunas: ['attended_by_admin_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'NO ACTION',
  },
  'public.help_requests.help_requests_author_user_id_fkey': {
    colunas: ['author_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'a duvida que a propria pessoa mandou para a ajuda. Da propria pessoa, e de mais ' +
      'ninguem: a tabela nao fala de terceiro e nao guarda copia de nada. `SET NULL` foi ' +
      'recusado -- duvida sem autor nao e respondivel, e o texto orfao seria dado do ' +
      'titular retido depois do expurgo dele.',
  },

  // OS DOIS FORMULARIOS PUBLICOS DO SITE (`20261206000001`). Quem MARCOU o
  // recado como atendido: conta de `admin_accounts`, nunca de `users` (o caso
  // "nenhuma tabela admin_* aponta para users" nao se aplica porque estas nao
  // sao admin_*, mas a regra de autoria e a mesma). Sem `ON DELETE`, logo
  // `NO ACTION`, pelo MESMO motivo de `help_requests_attended_by_admin_id_fkey`:
  // conta do painel nao se apaga, desativa, e a trava faz um expurgo
  // operacional parar em vez de apagar a autoria. Sem `levaJunto`: `NO ACTION`
  // nao leva nada junto.
  'public.site_contact_messages.site_contact_messages_attended_by_admin_id_fkey': {
    colunas: ['attended_by_admin_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'NO ACTION',
  },
  'public.site_establishment_interest.site_establishment_interest_attended_by_admin_id_fkey': {
    colunas: ['attended_by_admin_id'],
    referencia: 'public.admin_accounts',
    aoApagar: 'NO ACTION',
  },

  'public.section_list_views.section_list_views_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'o marcador de "ja vi esta secao" da propria pessoa. Da propria pessoa, e de mais ' +
      'ninguem: a tabela guarda UMA linha por (conta, secao) e nao fala de terceiro.',
  },

  // -------------------------------------------------------------------------
  // o Mural: publicacao, curtida e comentario (20261020000002 e 20261020000006)
  // -------------------------------------------------------------------------
  'public.user_publications.user_publications_author_user_id_fkey': {
    colunas: ['author_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as publicacoes da propria pessoa, e com elas as curtidas e os comentarios que ' +
      'PENDEM delas por cascata -- inclusive os de TERCEIROS. A curtida e o comentario de ' +
      'outra pessoa somem com a publicacao que comentavam, e e por aqui que apagar uma ' +
      'conta leva embora o que um terceiro escreveu. Ver o caso "a cascata atravessa ' +
      'pessoas". A denuncia NAO vem junto: `publication_reports_publicacao` poe nulo.',
  },
  'public.user_publications.user_publications_image_id_fkey': {
    colunas: ['image_id'],
    referencia: 'public.catalog_images',
    aoApagar: 'SET NULL',
  },
  'public.publication_likes.publication_likes_publication_id_fkey': {
    colunas: ['publication_id'],
    referencia: 'public.user_publications',
    aoApagar: 'CASCADE',
    levaJunto:
      'as curtidas da publicacao apagada, que sem ela nao sao nada. A linha e sobre OUTRA ' +
      'pessoa -- quem curtiu --, e sai junto.',
  },
  'public.publication_likes.publication_likes_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto: 'o registro de que a propria pessoa curtiu. Da propria pessoa.',
  },
  'public.publication_comments.publication_comments_publication_id_fkey': {
    colunas: ['publication_id'],
    referencia: 'public.user_publications',
    aoApagar: 'CASCADE',
    levaJunto:
      'os comentarios da publicacao apagada, dos DOIS lados. A migracao escreve a razao: ' +
      'comentario de publicacao inexistente nao tem contexto. A exclusao LOGICA da ' +
      'publicacao (um UPDATE de `deleted_at`) NAO dispara esta cascata.',
  },
  'public.publication_comments.publication_comments_author_user_id_fkey': {
    colunas: ['author_user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'os comentarios que a propria pessoa escreveu, inclusive em publicacao de OUTRA ' +
      'pessoa. Da propria pessoa, e e o que o expurgo deve levar.',
  },
  'public.publication_reports.publication_reports_publicacao': {
    colunas: ['publication_id'],
    referencia: 'public.user_publications',
    aoApagar: 'SET NULL',
  },
  // -------------------------------------------------------------------------
  // credencial digital / passkey (BICHUS-301, migracao 20261027000020)
  // -------------------------------------------------------------------------
  // As duas sao CASCADE, e a decisao nao e de gosto: a credencial e a conta.
  // `SET NULL` seria pior aqui do que no resto do banco -- `passkey_credentials`
  // nao tem `CHECK` que torne `user_id` obrigatoria, entao o nulo ENTRARIA, e o
  // resultado seria uma chave publica WebAuthn valida sem dono: ninguem para
  // revogar, e ela continuaria verificando assercao. `NO ACTION` impediria a
  // exclusao da conta, que e direito da pessoa.
  //
  // CASCADE tambem e o que o resto do esquema faz com o que pertence a conta
  // (42 das 58 referencias a `users (id)`), e `expurgar-contas-excluidas` ja
  // conta com isso. Revogar passkey MARCA revogada e nunca apaga (decisao do
  // cliente de 26/10); o que apaga aqui e o EXPURGO da conta, que e outro ato.
  'public.passkey_credentials.passkey_credentials_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'as credenciais digitais da propria pessoa, com a chave publica de cada uma. Sao dela, ' +
      'e sem a conta nao ha o que autenticar.',
  },
  'public.passkey_challenges.passkey_challenges_user_id_fkey': {
    colunas: ['user_id'],
    referencia: 'public.users',
    aoApagar: 'CASCADE',
    levaJunto:
      'os desafios de CADASTRO em aberto da propria pessoa. Os de ENTRADA tem `user_id` nulo ' +
      'de proposito e nao sao alcancados por esta cascata -- eles vencem em cinco minutos.',
  },
};

type VereditoDoPar = 'compativel' | 'contradiz';

interface ParDeclarado {
  /** A coluna que recebe o nulo (ou o default) quando o pai é apagado. */
  readonly coluna: string;
  readonly veredito: VereditoDoPar;
  /**
   * Como o veredito foi MEDIDO. Não é comentário decorativo: é o que separa
   * "olhei a expressão e concordei" de evidência. O segundo bloco deste arquivo
   * reexecuta a medição contra o banco a cada rodada.
   */
  readonly medicao: string;
}

/**
 * Todo par (chave estrangeira que põe nulo ou default, restrição CHECK que
 * nomeia a coluna que recebe o nulo) do banco.
 *
 * Par que aparecer sem entrada aqui REPROVA, nomeando os dois lados. É o único
 * momento em que alguém é obrigado a abrir o banco e perguntar se o nulo cabe.
 */
const PARES_DE_NULO_CONTRA_RESTRICAO: Readonly<Record<string, ParDeclarado>> = {
  // =========================================================================
  // A TERCEIRA OCORRÊNCIA DE 22/09 SAIU DAQUI, E O LUGAR VAZIO É A PROVA.
  // =========================================================================
  // `found_reports.found_reports_tag_id_fkey + found_reports_scan_tem_tag_e_pet`
  // era a entrada `contradiz` deste objeto. Ela não foi apagada por
  // conveniência: ela deixou de EXISTIR no banco.
  //
  // A descoberta só enxerga par cuja chave estrangeira põe nulo ou default.
  // `20260922000004_tag-apagada-nao-contradiz-o-achado.sql` trocou a ação por
  // `RESTRICT`, então a chave parou de pôr nulo, o par sumiu da consulta, e o
  // caso "par declarado que o banco não tem mais" passaria a reprovar se a
  // entrada continuasse escrita aqui. Manter a linha seria afirmar uma
  // contradição que o banco não tem.
  //
  // O que sobrou no lugar dela é a medição, e ela está viva em
  // "apagar a tag agora reprova pela chave estrangeira": o que era 23514 num
  // CHECK virou 23503 na chave, e apagar pet e conta continua concluindo.

  // =========================================================================
  // O lado permissivo, e ele é permissivo de verdade.
  // =========================================================================
  // O ramo não-`unclaimed` do CHECK exige `claimed_at IS NOT NULL`, e NÃO exige
  // `claimed_by_user_id IS NOT NULL`. O nulo cabe: a linha sobrevive como
  // `claimed` com o marco temporal e sem o reivindicante.
  //
  // Portão que reprovasse isto é portão desligado na primeira semana. A
  // frouxidão (profissional `claimed` sem titular) é assunto de modelo de
  // dados, não de contradição declarativa, e está em Riscos.
  // ADR-0027 A.4 (20260928000005). `network_events_autor_da_comunidade` e
  // `created_by_user_id IS NULL OR origin = 'community'`: o nulo satisfaz o
  // PRIMEIRO ramo, entao apagar o tutor que criou o encontro da comunidade
  // conclui, e o encontro fica sem autor.
  'public.network_events.network_events_created_by_user_id_fkey + network_events_autor_da_comunidade': {
    coluna: 'created_by_user_id',
    veredito: 'compativel',
    medicao:
      "o CHECK e `created_by_user_id IS NULL OR origin = 'community'`; com o nulo o primeiro " +
      'ramo e verdadeiro, e o SET NULL da exclusao do tutor nao o viola.',
  },
  'public.professionals.professionals_claimed_by_user_id_fkey + professionals_titularidade_tem_marco':
    {
      coluna: 'claimed_by_user_id',
      veredito: 'compativel',
      medicao:
        'DELETE FROM users de quem reivindicou conclui; a linha fica ' +
        "claim_status = 'claimed', claimed_by_user_id = NULL, claimed_at preenchido.",
    },

  // =========================================================================
  // O lado permissivo da conversa mediada, medido e não lido.
  // =========================================================================
  // `conversations_dois_lados_distintos` é
  // `finder_user_id IS NULL OR finder_user_id <> tutor_user_id`. O nulo
  // satisfaz o PRIMEIRO ramo, então ele cabe: a restrição existe para impedir
  // que os dois lados sejam a mesma pessoa, e uma conversa sem achador
  // identificado não viola isso.
  //
  // A entrada que ESTAVA prevista para
  // `conversation_messages_sender_user_id_fkey + conversation_messages_sistema_sem_remetente`
  // não está aqui, e a ausência é a mesma prova que a de `found_reports.tag_id`
  // acima: a chave deixou de pôr nulo. `20260922000005` a passou para
  // `CASCADE`, o par sumiu da consulta de descoberta, e escrever a linha faria
  // o caso "par declarado que o banco não tem mais" reprovar. O veredito dela
  // foi medido antes de a migração existir, e sobrevive na isca da quinta
  // forma: o nulo CABIA no CHECK (`sender_role <> 'system' OR sender_user_id
  // IS NULL`), e mesmo assim a exclusão falhava — por um motivo que nenhum
  // CHECK desta tabela poderia explicar.
  // A conversa entre conexoes (`20261218000001`, ADR-0035). `conversations_uma_origem`
  // nomeia `finder_user_id` e `case_id`, e as duas chaves poem nulo. Nenhum ramo
  // exige as duas preenchidas: o do achado nao fala delas, e o de conexao exige
  // `case_id IS NULL` e aceita `finder_user_id IS NULL` de proposito.
  'public.conversations.conversations_finder_user_id_fkey + conversations_uma_origem': {
    coluna: 'finder_user_id',
    veredito: 'compativel',
    medicao:
      'medido em 18/12/2026 num Postgres 16 migrado do zero, em BEGIN/ROLLBACK: conversa de ' +
      "conexao entre duas contas, DELETE FROM users da conta na posicao `finder` conclui, e a " +
      "linha fica origin = 'connection' com finder_user_id = NULL. Na do achado o CHECK nao " +
      'menciona a coluna em ramo nenhum.',
  },
  'public.conversations.conversations_case_id_fkey + conversations_uma_origem': {
    coluna: 'case_id',
    veredito: 'compativel',
    medicao:
      'o ramo do achado nao menciona `case_id`, e o de conexao EXIGE `case_id IS NULL`: o nulo ' +
      'que a chave poe satisfaz os dois, e a conversa de conexao nunca tem caso para perder.',
  },
  'public.conversations.conversations_finder_user_id_fkey + conversations_dois_lados_distintos': {
    coluna: 'finder_user_id',
    veredito: 'compativel',
    medicao:
      'DELETE FROM users de quem achou, com o aviso registrado por um TERCEIRO (para isolar ' +
      'o par da cascata de `found_reports.reporter_user_id`): conclui, e a conversa sobrevive ' +
      'com finder_user_id = NULL e tutor_user_id preenchido.',
  },

  // =========================================================================
  // O APELIDO: O PAR QUE ERA `contradiz` E DEIXOU DE SER, PELA MIGRACAO
  // =========================================================================
  // A `20261018000021` poe `ON DELETE SET NULL` em `handles.user_id` e, seis
  // linhas abaixo, `CHECK (kind <> 'pessoa' OR user_id IS NOT NULL)`. As duas
  // declaracoes tem razao escrita e NAO PODIAM VALER JUNTAS: em 19/10, medido
  // em BEGIN/ROLLBACK, `DELETE FROM users` de quem tinha `@` reprovava com
  // 23514 `handles_pessoa_tem_dono` -- verdadeiro para TODA conta com apelido,
  // e nao para um caso de teste.
  //
  // A `20261019000004` nao mexeu em nenhuma das duas: ela poe o gatilho
  // `handles_orfao_reservado` (`BEFORE UPDATE OF user_id`, `WHEN OLD.kind =
  // 'pessoa' AND NEW.user_id IS NULL`) que transforma o apelido orfao em
  // `reservado` antes de o CHECK ser avaliado. As duas intencoes sobrevivem: o
  // apelido nao volta ao pool, e nao ha linha `pessoa` sem dono.
  //
  // O veredito abaixo e `compativel` por MEDICAO, e a medicao esta viva em
  // "apagar a conta de quem tinha @ CONCLUI", mais abaixo neste arquivo, com a
  // isca que derruba o gatilho e exige o 23514 de volta.
  'public.handles.handles_user_id_fkey + handles_pessoa_tem_dono': {
    coluna: 'user_id',
    veredito: 'compativel',
    medicao:
      'ANTES da 20261019000004: DELETE FROM users de quem tinha @ reprovava com 23514 ' +
      "handles_pessoa_tem_dono (Failing row: handle, esqueleto, 'pessoa', null). DEPOIS: " +
      "o DELETE conclui e a linha fica kind = 'reservado', user_id = NULL, claimed_at " +
      'preenchido -- o gatilho handles_orfao_reservado reescreve `kind` antes do CHECK.',
  },

  // =========================================================================
  // A FOTO DA PUBLICACAO DO MURAL: NASCEU `contradiz`, FOI CONSERTADA, E O
  // `compativel` ABAIXO E REMEDIDO -- NAO AJUSTADO.
  // =========================================================================
  // Par trazido pela `20261020000002`. Durante a mescla do terceiro lote de
  // 20/10/2026 ele foi medido e declarado `contradiz`, e o caso central deste
  // arquivo reprovou -- que e o portao fazendo o trabalho dele.
  //
  // As duas decisoes da `20261020000002` nao cabiam juntas no banco:
  //   - a chave: `image_id ... REFERENCES catalog_images ON DELETE SET NULL`,
  //     escrita como *"imagem apagada deixa o TEXTO de pe"*;
  //   - o CHECK: `user_publications_texto_alternativo_pede_imagem`,
  //     `CHECK (image_id IS NOT NULL OR alt_text IS NULL)`, escrito como
  //     *"texto alternativo sem imagem nao descreve nada"*.
  //
  // Publicacao com foto E rotulo era estado legitimo; apagar a imagem punha o
  // nulo, o rotulo continuava la, e o CHECK recusava. A imagem ficava
  // INAPAGAVEL, e **quem escrevia descricao de acessibilidade era justamente
  // quem criava a linha presa**.
  //
  // **O CONSERTO VEIO DA FRENTE DONA, e nao de quem mesclou** -- a
  // `20261020000007`, gatilho `user_publications_texto_sai_com_a_imagem`,
  // `BEFORE UPDATE` com `WHEN` por transicao `OLD` -> `NEW`. `BEFORE` e o que
  // resolve: a acao referencial e um `UPDATE` e o `CHECK` e avaliado DEPOIS dos
  // gatilhos de linha `BEFORE`. Mesma forma e mesmo motivo de
  // `handles_orfao_vira_reservado` (`20261019000004`), que e o precedente desta
  // casa para exatamente este impasse.
  //
  // **Nada foi afrouxado para o par caber**, e isso esta medido na `medicao`
  // abaixo: o CHECK continua proibindo `alt_text` orfao, e a FK continua
  // `SET NULL` (trocar por `CASCADE` apagaria a publicacao inteira e levaria o
  // texto que a pessoa escreveu -- o oposto da razao escrita na linha).
  //
  // **O `WHEN` fecha DOIS caminhos**, e o segundo nao estava previsto quando o
  // par foi declarado: a exclusao LOGICA e um `UPDATE`, nao dispara `ON DELETE`
  // de nada, e sem aquele ramo a imagem de uma publicacao apagada ficaria presa
  // para sempre.
  'public.user_publications.user_publications_image_id_fkey + user_publications_texto_alternativo_pede_imagem':
    {
      coluna: 'image_id',
      veredito: 'compativel',
      medicao:
        'CONSERTADO pela 20261020000007 (gatilho `user_publications_texto_sai_com_a_imagem`, ' +
        '`BEFORE UPDATE` com `WHEN` por transicao OLD -> NEW), e REMEDIDO em 20/10/2026 ' +
        'depois da mescla dele, em banco postgis/postgis:16-3.4 subido do zero com as 84 ' +
        'migracoes, BEGIN/ROLLBACK, lendo o catalogo e o erro do Postgres e nunca NOTICE.\n' +
        '  ANTES (so a 20261020000002): DELETE FROM catalog_images reprovava com 23514 em ' +
        '`user_publications_texto_alternativo_pede_imagem`, CONTEXT ' +
        '`UPDATE ONLY "public"."user_publications" SET "image_id" = NULL`.\n' +
        '  DEPOIS, caminho 1 (apagar a imagem): o DELETE CONCLUI; a linha fica image_id NULL, ' +
        'alt_text NULL, `body` INTACTO e a publicacao VIVA -- que e a razao escrita na linha ' +
        '("imagem apagada deixa o TEXTO de pe").\n' +
        '  DEPOIS, caminho 2 (exclusao LOGICA, o segundo ramo do WHEN): o UPDATE de ' +
        'deleted_at anula image_id E alt_text, e a imagem passa a ser APAGAVEL (0 linhas em ' +
        'catalog_images depois do DELETE). Sem esse ramo ela ficaria presa para sempre, ' +
        'porque exclusao logica e UPDATE e nao dispara ON DELETE de nada.\n' +
        '  E O GATILHO NAO E LARGO DEMAIS, medido tambem, porque o risco oposto seria apagar ' +
        'rotulo de acessibilidade em edicao comum: editar so o `body` preserva o alt_text; ' +
        'trocar de UMA imagem para OUTRA preserva; reescrever o alt_text com a imagem de pe ' +
        'vale; e um segundo UPDATE numa linha JA apagada nao dispara de novo.\n' +
        '  O CHECK continua `((image_id IS NOT NULL) OR (alt_text IS NULL))` e a FK continua ' +
        "`confdeltype = 'n'` (SET NULL) -- nenhum dos dois foi afrouxado para o par caber.",
},
};

// ===========================================================================
// A QUINTA FORMA, E POR QUE ELA NÃO CABIA NAS QUATRO
// ===========================================================================
// As quatro combinações do cabeçalho vivem DENTRO de uma tabela: a ação de
// deleção de uma chave contra as restrições da própria tabela. A quinta
// atravessa TRÊS, e por isso o bloco de pares acima é cego para ela por
// construção — ele só olha `CHECK` da mesma tabela.
//
// Ela apareceu em 22/09, na integração, e não podia ter aparecido antes:
// `conversa-mediada` e `dominio-de-achado-avulso` chegaram por branches
// diferentes, e as três tabelas só se encontraram quando as duas foram
// mescladas. Medido:
//
//   users         --CASCADE--> found_reports.reporter_user_id
//   found_reports --CASCADE--> conversations.found_report_id
//   users         --SET NULL-> conversation_messages.sender_user_id
//
//   DELETE FROM users da achadora
//     => 23503 / conversation_messages_conversation_id_fkey
//        Key (conversation_id)=(...) is not present in table "conversations"
//
// O MECANISMO, que é o que torna isto invisível: `SET NULL` não apaga, ele
// ATUALIZA. E todo `UPDATE` revalida TODAS as chaves estrangeiras da linha
// atualizada, inclusive as que nada têm a ver com a coluna que mudou. Quando o
// gatilho do `SET NULL` roda depois da cascata que já levou o avô, ele
// revalida contra um pai que não existe mais.
//
// Nenhuma das três declarações está errada lida sozinha. O defeito só existe
// na interseção — e é exatamente por isso que ele precisa de portão, e não de
// atenção de quem revisa uma migração.
//
// A DESCOBERTA É MECÂNICA E O VEREDITO É ESCRITO, pelo mesmo motivo dos pares:
// se a linha do meio sobrevive ao `DELETE` depende da ORDEM em que o Postgres
// dispara os gatilhos de ação referencial, e ordem de gatilho não se lê no
// catálogo. Então a consulta abaixo DESCOBRE o formato de risco (um nulo que
// corre junto com uma cascata que alcança o outro pai da mesma linha) e exige
// que alguém abra o banco, apague, e escreva o que aconteceu.
//
// A consulta reporta A MAIS de propósito: formato de risco que na prática
// conclui entra aqui como `compativel` medido, e não some da lista. Portão que
// só mostra o que já quebrou não avisa antes da próxima vez.

interface NuloContraCascataDeclarado {
  readonly veredito: VereditoDoPar;
  /** Como foi MEDIDO. Mesma exigência do registro de pares: evidência, não leitura. */
  readonly medicao: string;
}

/**
 * Todo par (chave que põe nulo, chave vizinha da MESMA linha cujo pai a mesma
 * instrução de `DELETE` apaga por cascata).
 *
 * Formato novo sem entrada aqui REPROVA, nomeando as três tabelas e o caminho
 * da cascata. "Há um risco no esquema" não conserta nada; `A -> B -> C` sim.
 */
const NULOS_CONTRA_CASCATA_DE_TERCEIRO: Readonly<Record<string, NuloContraCascataDeclarado>> = {
  'public.conversations.conversations_finder_user_id_fkey + conversations_found_report_id_fkey': {
    veredito: 'compativel',
    medicao:
      'DELETE FROM users de quem achou, sendo ela também quem registrou o aviso: conclui, ' +
      'sem linha sobrando. A conversa é apagada pela cascata `found_reports -> conversations` ' +
      'ANTES de o SET NULL precisar dela, e o nulo sobre uma linha que já saiu é operação ' +
      'sobre zero linhas, não erro. Difere do caso da mensagem porque aqui a linha do nulo e ' +
      'a linha apagada são A MESMA: não há neto para revalidar nada.',
  },
  // =========================================================================
  // A TERCEIRA OCORRÊNCIA DA QUINTA FORMA, E A PRIMEIRA QUE CONCLUI POR ORDEM
  // DE GATILHO. LEIA ISTO ANTES DE MEXER EM `pet_transfers`.
  // =========================================================================
  // `conclui` aqui NÃO quer dizer que o desenho garante que conclua, e a
  // diferença é a coisa mais importante escrita neste objeto.
  //
  // Medido com gatilho de trilha (`after insert or update or delete ... for
  // each row`) nas duas tabelas, apagando a conta de quem RECEBEU o pet e
  // depois da consumação passou a ser dono dele. A ordem dos eventos dentro da
  // MESMA instrução `DELETE FROM users`:
  //
  //   1. DELETE em pets            (cascata `users -> pets`)
  //   2. UPDATE em pet_transfers   (o SET NULL de `to_user_id`) -- a linha
  //                                AINDA EXISTE, e o pet dela já não existe
  //   3. DELETE em pet_transfers   (cascata `pets -> pet_transfers`)
  //
  // O passo 2 é exatamente a situação que produz `23503` em
  // `conversation_messages`: um UPDATE que revalida uma chave estrangeira
  // contra um pai que a mesma instrução já apagou. Aqui ele não estoura porque
  // o passo 3 chega ANTES de a verificação diferida de
  // `pet_transfers_pet_id_fkey` rodar, e verificação de linha que deixou de
  // existir não roda. **É ordem de gatilho, e ordem de gatilho não é desenho.**
  //
  // O que sustenta a ordem é `pet_id` ser `CASCADE`: é ela que garante que a
  // linha atualizada some na mesma instrução. Trocar `pet_transfers.pet_id`
  // para `RESTRICT` ou `NO ACTION` — que é a correção natural do dia em que
  // alguém decidir que apagar um pet não deve apagar o histórico de
  // transferência dele — deixa a linha de pé depois do passo 2, e este veredito
  // vira `contradiz` sem que ninguém tenha tocado em `to_user_id`. Registrado
  // em Riscos.
  'public.pet_transfers.pet_transfers_to_user_id_fkey + pet_transfers_pet_id_fkey': {
    veredito: 'compativel',
    medicao:
      'DELETE FROM users de quem RECEBEU o pet e virou dono dele: conclui, sem linha ' +
      'sobrando em `pet_transfers`. Medido também o caso em que o pet é de OUTRA pessoa ' +
      '(convite aceito e ainda não consumado): conclui, e a linha sobrevive com ' +
      '`to_user_id = NULL`, que é o nulo que `cancellation_reason = recipient_gone` lê. ' +
      'O que fazia o primeiro concluir era ORDEM DE GATILHO, e isso foi RESOLVIDO pela ' +
      'migração `20260922000008`: `pet_transfers_pet_id_fkey` é DEFERRABLE INITIALLY ' +
      'DEFERRED, então a conferência de `pet_id` sai do meio da instrução e roda no fim da ' +
      'transação, quando a linha já foi apagada pela cascata em QUALQUER ordem. Medido nas ' +
      'duas ordens, com a inversão forçada: conclui nas duas. O caso ' +
      '`ISCA — a chave de pet_id é DIFERÍVEL` é quem cobra isso.',
  },
  'public.conversations.conversations_finder_user_id_fkey + conversations_pet_id_fkey': {
    veredito: 'compativel',
    medicao:
      'DELETE FROM users do TUTOR (dono do pet): conclui. A cascata `pets -> conversations` ' +
      'apaga a mesma linha que o SET NULL de `finder_user_id` tocaria, e pela mesma razão do ' +
      'par acima não há revalidação de neto.',
  },
};

/**
 * As chaves estrangeiras por onde a exclusão de uma conta alcança linha que
 * pertence à experiência de OUTRA pessoa.
 *
 * Esta lista existe porque a cascata não falha: ela apaga e fica quieta. Um
 * caminho novo entrando aqui sem ninguém declarar é a coisa mais cara que este
 * arquivo pode deixar passar, então o caso abaixo exige que a lista e o banco
 * concordem, e o segundo bloco exercita o caminho com `DELETE` de verdade.
 */
const CASCATAS_QUE_ATRAVESSAM_PESSOAS: readonly string[] = [
  'public.alert_recipients.alert_recipients_dispatch_id_fkey',
  'public.conversation_messages.conversation_messages_conversation_id_fkey',
  'public.conversations.conversations_found_report_id_fkey',
  'public.conversations.conversations_pet_id_fkey',
  'public.conversations.conversations_tutor_user_id_fkey',
  'public.found_reports.found_reports_reporter_user_id_fkey',
  'public.match_candidates.match_candidates_decided_by_user_id_fkey',
  'public.match_candidates.match_candidates_found_report_id_fkey',
  // 18/10, com a avaliacao do local (`20261017000017`): apagar a conta de quem
  // ESCREVEU uma avaliacao leva a avaliacao por `author_user_id`, e a cascata
  // segue por `review_id` para as denuncias que TERCEIROS fizeram sobre ela.
  // A fila de moderacao de outra pessoa perde o pedido, em silencio, e e
  // exatamente a classe de caminho que esta lista existe para nomear.
  'public.professional_review_reports.professional_review_reports_review_id_fkey',
  // 19/10, lendo o lote de 18/10 com a suite de volta. Os cinco abaixo foram
  // MEDIDOS no catalogo como CASCADE e cada um apaga linha que tambem e de
  // outra pessoa:
  //
  //   `user_blocks.blocked_user_id`  -- apagar B apaga a protecao que A montou
  //                                     contra B.
  //   `user_connections.*_user_id`   -- o convite e UMA linha com dois donos;
  //                                     qualquer dos dois a leva.
  //   `*_reports.reporter_user_id`   -- a denuncia e o ato do denunciante, mas
  //                                     ela estava na fila de quem MODERA, e a
  //                                     fila perde o pedido sem nada acusar.
  'public.user_blocks.user_blocks_blocked_user_id_fkey',
  'public.user_connections.user_connections_requester_user_id_fkey',
  'public.user_connections.user_connections_addressee_user_id_fkey',
  'public.photo_reports.photo_reports_reporter_user_id_fkey',
  'public.profile_reports.profile_reports_reporter_user_id_fkey',
  'public.publication_reports.publication_reports_reporter_user_id_fkey',
];

const ACAO_POR_CODIGO: Readonly<Record<string, Acao>> = {
  a: 'NO ACTION',
  r: 'RESTRICT',
  c: 'CASCADE',
  n: 'SET NULL',
  d: 'SET DEFAULT',
};

interface ChaveDoBanco {
  readonly chave: string;
  readonly tabela: string;
  readonly nome: string;
  readonly colunas: string[];
  readonly referencia: string;
  readonly aoApagar: Acao;
  /**
   * As colunas que RECEBEM o nulo ou o default. Não é sempre o conjunto
   * inteiro: desde o Postgres 15 existe `ON DELETE SET NULL (coluna)`, e usar
   * `conkey` no lugar de `confdelsetcols` faria o portão inspecionar coluna que
   * a ação nem toca.
   */
  readonly colunasAfetadas: { nome: string; naoNula: boolean; padrao: string | null }[];
}

interface ParDoBanco {
  readonly chave: string;
  readonly fk: string;
  readonly restricao: string;
  readonly coluna: string;
  readonly definicao: string;
}

interface NuloContraCascataDoBanco {
  /** `tabela.fk_que_poe_nulo + fk_revalidada`. */
  readonly chave: string;
  readonly tabela: string;
  readonly fkQuePoeNulo: string;
  readonly tabelaApagada: string;
  readonly fkRevalidada: string;
  readonly paiQueSome: string;
  /** `A -> B -> C`, e todos eles separados por ` | `: por onde a cascata chega ao pai que some. */
  readonly caminho: string;
}

/**
 * A descoberta da quinta forma. É uma FUNÇÃO, e não um trecho dentro do
 * `before`, por um motivo só: a isca precisa reexecutá-la depois de devolver o
 * `SET NULL` de 22/09 ao banco. Descoberta que só roda uma vez não pode ser
 * provada, e verificação não provada vale pela confiança do dia em que foi
 * escrita.
 */
async function descobrirNulosContraCascata(
  conexao: Client,
): Promise<NuloContraCascataDoBanco[]> {
  const r = await conexao.query<{
    tabela: string;
    fk_que_poe_nulo: string;
    tabela_apagada: string;
    fk_revalidada: string;
    pai_que_some: string;
    caminho: string;
  }>(
    `with recursive fks as (
        select con.oid,
               ns.nspname  || '.' || rel.relname  as tabela,
               con.conname                        as nome,
               fns.nspname || '.' || frel.relname as referencia,
               con.confdeltype                    as acao
          from pg_constraint con
          join pg_class rel     on rel.oid  = con.conrelid
          join pg_namespace ns  on ns.oid   = rel.relnamespace
          join pg_class frel    on frel.oid = con.confrelid
          join pg_namespace fns on fns.oid  = frel.relnamespace
         where con.contype = 'f' and ns.nspname = any($1::text[])),
      -- Aresta de cascata: apagar uma linha de \`pai\` apaga linhas de \`filho\`.
      cascata as (select referencia as pai, tabela as filho from fks where acao = 'c'),
      -- Fecho transitivo, com o caminho junto. O \`position\` corta ciclo: sem
      -- ele uma cascata circular faria a recursão não terminar, e portão que
      -- trava é portão que alguém desliga.
      alcance as (
        select pai as origem, filho as alvo, filho::text as caminho from cascata
        union all
        select a.origem, c.filho, a.caminho || ' -> ' || c.filho
          from alcance a join cascata c on c.pai = a.alvo
         where position(c.filho in a.caminho) = 0)
     select nulo.tabela            as tabela,
            nulo.nome              as fk_que_poe_nulo,
            nulo.referencia        as tabela_apagada,
            vizinha.nome           as fk_revalidada,
            vizinha.referencia     as pai_que_some,
            -- TODOS os caminhos, e nao o mais curto. Duas cascatas diferentes
            -- podem alcancar o mesmo pai, e quem for consertar precisa ver as
            -- duas: fechar so a que a mensagem citou deixa a outra de pe.
            string_agg(distinct a.origem || ' -> ' || a.caminho, ' | '
                       order by a.origem || ' -> ' || a.caminho) as caminho
       from fks nulo
       join fks vizinha on vizinha.tabela = nulo.tabela and vizinha.oid <> nulo.oid
       join alcance a   on a.origem = nulo.referencia and a.alvo = vizinha.referencia
      -- \`nulo\` é quem ATUALIZA (e portanto revalida a linha inteira).
      -- \`vizinha\` só entra se o sumiço do pai dela puder reprovar essa
      -- revalidação: se ela também pusesse nulo, o nulo satisfaria a si mesmo.
      where nulo.acao in ('n', 'd') and vizinha.acao in ('c', 'r', 'a')
      group by 1, 2, 3, 4, 5
      order by 1, 2, 4`,
    [ESQUEMAS_DO_PRODUTO],
  );

  return r.rows.map((l) => ({
    chave: `${l.tabela}.${l.fk_que_poe_nulo} + ${l.fk_revalidada}`,
    tabela: l.tabela,
    fkQuePoeNulo: l.fk_que_poe_nulo,
    tabelaApagada: l.tabela_apagada,
    fkRevalidada: l.fk_revalidada,
    paiQueSome: l.pai_que_some,
    caminho: l.caminho,
  }));
}

/** Uma linha da descoberta, escrita do jeito que conserta: três tabelas e o caminho. */
function descrever(n: NuloContraCascataDoBanco): string {
  return (
    `\n  ${n.tabela}.${n.fkQuePoeNulo} põe nulo quando ${n.tabelaApagada} sai;` +
    `\n    na MESMA instrução ${n.paiQueSome} some por ${n.caminho},` +
    `\n    e o UPDATE do nulo revalida ${n.tabela}.${n.fkRevalidada} contra ele.`
  );
}

const CONEXAO = process.env['DATABASE_URL'] ?? process.env['TEST_DATABASE_URL'];

let cliente: Client;
let chaves: ChaveDoBanco[] = [];
let pares: ParDoBanco[] = [];
let nulosContraCascata: NuloContraCascataDoBanco[] = [];

before(async () => {
  if (CONEXAO === undefined || CONEXAO === '') {
    throw new Error(
      'DATABASE_URL não está definida. Este arquivo cruza a ação de deleção de cada chave ' +
        'estrangeira com as restrições da tabela, e sem banco ele não confere nada. Passar ' +
        'verde sem conferir é o desfecho que ele existe para impedir. Rode ' +
        '`npm run test:integration`.',
    );
  }

  cliente = new Client({ connectionString: CONEXAO });
  try {
    await cliente.connect();
  } catch (erro) {
    throw new Error(
      `Não consegui conectar em ${CONEXAO.replace(/:[^:@/]*@/, ':***@')}: ` +
        `${erro instanceof Error ? erro.message : String(erro)}`,
    );
  }

  // A DESCOBERTA É AQUI, e é no catálogo. Nenhuma migração é lida.
  const r = await cliente.query<{
    tabela: string;
    nome: string;
    colunas: string[];
    referencia: string;
    codigo: string;
    afetadas: { nome: string; naoNula: boolean; padrao: string | null }[];
  }>(
    `select ns.nspname || '.' || rel.relname as tabela,
            con.conname                      as nome,
            (select array_agg(a.attname::text order by k.ord)
               from unnest(con.conkey) with ordinality k(attnum, ord)
               join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum)
                                             as colunas,
            fns.nspname || '.' || frel.relname as referencia,
            con.confdeltype::text            as codigo,
            (select coalesce(
                      json_agg(json_build_object(
                        'nome', a.attname,
                        'naoNula', a.attnotnull,
                        'padrao', pg_get_expr(ad.adbin, ad.adrelid)
                      ) order by k.ord), '[]'::json)
               from unnest(coalesce(con.confdelsetcols, con.conkey)) with ordinality k(attnum, ord)
               join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum
               left join pg_attrdef ad on ad.adrelid = a.attrelid and ad.adnum = a.attnum)
                                             as afetadas
       from pg_constraint con
       join pg_class rel     on rel.oid  = con.conrelid
       join pg_namespace ns  on ns.oid   = rel.relnamespace
       join pg_class frel    on frel.oid = con.confrelid
       join pg_namespace fns on fns.oid  = frel.relnamespace
      where con.contype = 'f'
        and ns.nspname = any($1::text[])
      order by 1, 2`,
    [ESQUEMAS_DO_PRODUTO],
  );

  chaves = r.rows.map((linha) => {
    const acao = ACAO_POR_CODIGO[linha.codigo];
    if (acao === undefined) {
      throw new Error(
        `confdeltype '${linha.codigo}' desconhecido em ${linha.tabela}.${linha.nome}. O ` +
          'catálogo passou a devolver um código que este arquivo não sabe ler, e classificar ' +
          'errado é pior que não classificar.',
      );
    }
    // O `pg` só devolve array de verdade para tipo que ele sabe analisar:
    // `attname` é do tipo `name`, e `array_agg` sem `::text` chega aqui como a
    // string crua `{col}`. Sem esta guarda, o caso que compara colunas quebra
    // com TypeError em vez de reprovar pela regra — falha com a cor errada.
    if (!Array.isArray(linha.colunas) || !Array.isArray(linha.afetadas)) {
      throw new Error(
        `${linha.tabela}.${linha.nome}: o catálogo devolveu coluna fora de array. A consulta ` +
          'de descoberta deixou de ser analisável, e comparar contra isto daria falha de tipo ' +
          'no lugar de veredito.',
      );
    }
    return {
      chave: `${linha.tabela}.${linha.nome}`,
      tabela: linha.tabela,
      nome: linha.nome,
      colunas: linha.colunas,
      referencia: linha.referencia,
      aoApagar: acao,
      colunasAfetadas: linha.afetadas,
    };
  });

  if (chaves.length === 0) {
    throw new Error(
      'Nenhuma chave estrangeira encontrada nos esquemas do produto. Verificação que não ' +
        'consegue verificar precisa reprovar: banco sem as migrações aplicadas reprova aqui, ' +
        'e nunca passa por não ter achado nada.',
    );
  }

  // Os PARES, também do catálogo: FK que põe nulo ou default, cruzada com toda
  // restrição CHECK da mesma tabela que NOMEIA a coluna que recebe o nulo.
  const p = await cliente.query<{
    tabela: string;
    fk: string;
    restricao: string;
    coluna: string;
    definicao: string;
  }>(
    `with fk as (
        select con.oid, con.conrelid,
               ns.nspname || '.' || rel.relname                as tabela,
               con.conname                                     as fk,
               coalesce(con.confdelsetcols, con.conkey)        as afetadas
          from pg_constraint con
          join pg_class rel    on rel.oid = con.conrelid
          join pg_namespace ns on ns.oid  = rel.relnamespace
         where con.contype = 'f'
           and ns.nspname = any($1::text[])
           and con.confdeltype in ('n', 'd'))
     select fk.tabela, fk.fk, ck.conname as restricao, a.attname as coluna,
            pg_get_constraintdef(ck.oid) as definicao
       from fk
       join unnest(fk.afetadas) k(attnum) on true
       join pg_attribute a  on a.attrelid  = fk.conrelid and a.attnum = k.attnum
       join pg_constraint ck on ck.conrelid = fk.conrelid
                            and ck.contype  = 'c'
                            and a.attnum    = any(ck.conkey)
      order by 1, 2, 4, 3`,
    [ESQUEMAS_DO_PRODUTO],
  );

  pares = p.rows.map((linha) => ({
    chave: `${linha.tabela}.${linha.fk} + ${linha.restricao}`,
    fk: `${linha.tabela}.${linha.fk}`,
    restricao: linha.restricao,
    coluna: linha.coluna,
    definicao: linha.definicao,
  }));

  // A quinta forma, que atravessa três tabelas e por isso não cabe na consulta
  // de pares acima.
  nulosContraCascata = await descobrirNulosContraCascata(cliente);
});

after(async () => {
  if (cliente !== undefined) await cliente.end();
});

void describe('o registro cobre o banco: chave nova sem entrada reprova, nomeando', () => {
  void it('toda chave estrangeira do banco está declarada aqui, e toda declarada existe', () => {
    const noBanco = chaves.map((c) => c.chave).sort();
    const declaradas = Object.keys(CHAVES_ESTRANGEIRAS).sort();

    assert.deepEqual(
      noBanco.filter((c) => !declaradas.includes(c)),
      [],
      'chave estrangeira no banco sem entrada em CHAVES_ESTRANGEIRAS. Declare a ação de ' +
        'deleção dela lá, e pergunte ao banco se ela cabe: FK que entra sem ninguém olhar ' +
        'para o ON DELETE é exatamente como as três de 22/09 entraram.',
    );
    assert.deepEqual(
      declaradas.filter((c) => !noBanco.includes(c)),
      [],
      'chave declarada em CHAVES_ESTRANGEIRAS que o banco não tem mais. Ou a migração a ' +
        'derrubou, ou ela mudou de nome — nos dois casos alguém precisa olhar.',
    );
  });

  void it('cada chave tem exatamente a ação de deleção declarada', () => {
    for (const c of chaves) {
      const esperada = CHAVES_ESTRANGEIRAS[c.chave];
      if (esperada === undefined) continue; // o caso acima já reprovou, com nome.
      assert.equal(
        c.aoApagar,
        esperada.aoApagar,
        `${c.chave}: o banco executa ON DELETE ${c.aoApagar} e aqui está declarado ` +
          `${esperada.aoApagar}. Ação de deleção é o que decide se apagar uma conta funciona, ` +
          'falha com 23514 ou apaga em silêncio o que ninguém pediu.',
      );
    }
  });

  void it('cada chave aponta para a tabela e as colunas declaradas', () => {
    for (const c of chaves) {
      const esperada = CHAVES_ESTRANGEIRAS[c.chave];
      if (esperada === undefined) continue;
      assert.deepEqual(
        c.colunas,
        [...esperada.colunas],
        `${c.chave} é sobre as colunas ${c.colunas.join(', ')}, e aqui está declarada sobre ` +
          `${esperada.colunas.join(', ')}.`,
      );
      assert.equal(
        c.referencia,
        esperada.referencia,
        `${c.chave} referencia ${c.referencia}, e aqui está declarada contra ` +
          `${esperada.referencia}.`,
      );
    }
  });

  void it('a inspeção tem o que inspecionar', () => {
    // Verificação que não consegue verificar precisa reprovar. Se a consulta
    // parar de casar, os casos acima passariam percorrendo lista vazia.
    assert.ok(
      chaves.length >= Object.keys(CHAVES_ESTRANGEIRAS).length,
      `só ${String(chaves.length)} chaves estrangeiras lidas do catálogo, contra ` +
        `${String(Object.keys(CHAVES_ESTRANGEIRAS).length)} declaradas: a consulta de ` +
        'descoberta deixou de casar e os casos deste arquivo passariam percorrendo lista vazia',
    );
    assert.ok(
      chaves.some((c) => c.aoApagar === 'SET NULL'),
      'nenhuma FK SET NULL reconhecida. A classificação por confdeltype deixou de casar, e ' +
        'o defeito que este arquivo vigia é justamente o SET NULL: sem reconhecer nenhum, ' +
        'todo o bloco de contradição fica verde por não ter olhado para nada.',
    );
    assert.ok(
      chaves.some((c) => c.aoApagar === 'CASCADE'),
      'nenhuma FK CASCADE reconhecida: a classificação por confdeltype deixou de casar',
    );
  });
});

void describe('a contradição entre a ação de deleção e a restrição da tabela', () => {
  void it('nenhum SET NULL ou SET DEFAULT recai sobre coluna NOT NULL', () => {
    // Esta metade é decidível sem opinião: o catálogo sabe que a coluna é NOT
    // NULL e sabe que a ação põe nulo nela. Não existe leitura em que isso
    // funcione.
    const acusadas = chaves
      .filter((c) => c.aoApagar === 'SET NULL')
      .flatMap((c) => c.colunasAfetadas.filter((a) => a.naoNula).map((a) => `${c.chave} -> ${a.nome}`))
      .sort();

    assert.deepEqual(
      acusadas,
      [],
      'ON DELETE SET NULL sobre coluna NOT NULL. A exclusão da linha referenciada vai falhar ' +
        'com 23502 no momento em que o Postgres tentar pôr o nulo, e o caminho que apaga ' +
        'linha referenciada é a exclusão de conta.',
    );
  });

  void it('nenhum SET DEFAULT recai sobre coluna sem DEFAULT declarado', () => {
    // `SET DEFAULT` sem default é `SET NULL` disfarçado, com a agravante de
    // que quem lê a migração acredita que há um valor de reposição.
    const acusadas = chaves
      .filter((c) => c.aoApagar === 'SET DEFAULT')
      .flatMap((c) =>
        c.colunasAfetadas.filter((a) => a.padrao === null).map((a) => `${c.chave} -> ${a.nome}`),
      )
      .sort();

    assert.deepEqual(
      acusadas,
      [],
      'ON DELETE SET DEFAULT sobre coluna sem DEFAULT declarado. O Postgres põe NULL, que é ' +
        'o oposto do que a declaração promete a quem lê. Declare o default, ou use SET NULL ' +
        'e assuma o nulo.',
    );
  });

  void it('todo par (chave que põe nulo, restrição sobre a coluna) tem veredito escrito', () => {
    // O defeito que se quer impedir é o silêncio. Par novo entrando sem
    // veredito reprova nomeando os DOIS lados, porque é preciso abrir o banco e
    // perguntar se o nulo cabe — e ninguém pergunta o que não sabe que existe.
    const noBanco = pares.map((p) => p.chave).sort();
    const declarados = Object.keys(PARES_DE_NULO_CONTRA_RESTRICAO).sort();

    assert.deepEqual(
      noBanco.filter((c) => !declarados.includes(c)),
      [],
      'par (chave estrangeira que põe nulo, restrição CHECK que nomeia a coluna que recebe o ' +
        'nulo) sem entrada em PARES_DE_NULO_CONTRA_RESTRICAO. Abra o banco, apague a linha ' +
        'referenciada e escreva o que aconteceu: se der 23514, o veredito é `contradiz`.',
    );
    assert.deepEqual(
      declarados.filter((c) => !noBanco.includes(c)),
      [],
      'par declarado em PARES_DE_NULO_CONTRA_RESTRICAO que o banco não tem mais. Ou a ação ' +
        'de deleção mudou, ou a restrição saiu — nos dois casos alguém precisa olhar, e não ' +
        'é para isto ficar verde.',
    );
  });

  void it('nenhum par em contradição sobreviveu no banco', () => {
    // A ASSERÇÃO CENTRAL. Ela nomeia: quem revisar precisa saber QUAL chave e
    // QUAL restrição se contradizem, porque "há uma contradição no esquema" não
    // conserta nada.
    const contradizem = pares
      .filter((p) => PARES_DE_NULO_CONTRA_RESTRICAO[p.chave]?.veredito === 'contradiz')
      .map((p) => {
        const declarado = PARES_DE_NULO_CONTRA_RESTRICAO[p.chave];
        return (
          `\n  ${p.fk} põe NULL em ${p.coluna}, e ${p.restricao} o proíbe.` +
          `\n    ${p.definicao}` +
          `\n    medido: ${declarado?.medicao ?? '(sem medição declarada)'}`
        );
      });

    assert.deepEqual(
      contradizem,
      [],
      'chave estrangeira e restrição se contradizem: a exclusão da linha referenciada falha ' +
        'com 23514 no momento em que o Postgres tenta pôr o nulo. Em caminho de exclusão de ' +
        'conta isto é dado pessoal que não se consegue apagar.' +
        `${contradizem.join('')}`,
    );
  });
});

void describe('a quinta forma: o nulo que corre junto com a cascata de um terceiro', () => {
  void it('todo formato de risco do banco tem veredito escrito, e todo escrito existe', () => {
    const semVeredito = nulosContraCascata
      .filter((n) => NULOS_CONTRA_CASCATA_DE_TERCEIRO[n.chave] === undefined)
      .map(descrever);

    assert.deepEqual(
      semVeredito,
      [],
      'formato de risco da quinta forma sem entrada em NULOS_CONTRA_CASCATA_DE_TERCEIRO. ' +
        'Abra o banco, apague a linha referenciada e escreva o que aconteceu: se der 23503 ' +
        'numa chave que a linha do nulo NÃO estava mudando, o veredito é `contradiz`.' +
        `${semVeredito.join('')}`,
    );

    // O outro sentido. Entrada que sobrevive à chave que a justificava afirma
    // um risco que o banco não tem, e foi exatamente assim que a entrada de
    // `found_reports.tag_id` precisou sair do registro de pares.
    const noBanco = new Set(nulosContraCascata.map((n) => n.chave));
    assert.deepEqual(
      Object.keys(NULOS_CONTRA_CASCATA_DE_TERCEIRO)
        .filter((c) => !noBanco.has(c))
        .sort(),
      [],
      'veredito declarado para um formato que o banco não tem mais. Se a ação de deleção ' +
        'mudou, apague a linha: registro que não corresponde ao banco é pior que registro ' +
        'nenhum, porque ele é lido como se correspondesse.',
    );
  });

  void it('nenhum nulo em contradição com cascata de terceiro sobreviveu no banco', () => {
    const contradizem = nulosContraCascata
      .filter((n) => NULOS_CONTRA_CASCATA_DE_TERCEIRO[n.chave]?.veredito === 'contradiz')
      .map(
        (n) =>
          `${descrever(n)}` +
          `\n    medido: ${NULOS_CONTRA_CASCATA_DE_TERCEIRO[n.chave]?.medicao ?? '(sem medição)'}`,
      );

    assert.deepEqual(
      contradizem,
      [],
      'o UPDATE do SET NULL revalida uma chave contra um pai que a cascata já apagou na mesma ' +
        'instrução: 23503, e em caminho de exclusão de conta isto é dado pessoal que não se ' +
        'consegue apagar.' +
        `${contradizem.join('')}`,
    );
  });
});

void describe('a cascata, que não falha: ela apaga em silêncio', () => {
  void it('toda CASCADE declara de quem é a linha que some', () => {
    const semNota = chaves
      .filter((c) => c.aoApagar === 'CASCADE')
      .filter((c) => {
        const declarada = CHAVES_ESTRANGEIRAS[c.chave];
        return declarada !== undefined && (declarada.levaJunto ?? '').trim() === '';
      })
      .map((c) => c.chave)
      .sort();

    assert.deepEqual(
      semNota,
      [],
      'CASCADE sem `levaJunto`. A cascata não estoura: ela apaga e fica quieta, e a única ' +
        'pergunta que importa — de quem é a linha que some — não tem resposta no catálogo. ' +
        'Escreva a resposta.',
    );
  });

  void it('a lista de cascatas que atravessam pessoas e o banco concordam', () => {
    const declaradas = [...CASCATAS_QUE_ATRAVESSAM_PESSOAS].sort();
    const noBanco = chaves.map((c) => c.chave);

    assert.deepEqual(
      declaradas.filter((c) => !noBanco.includes(c)),
      [],
      'caminho de cascata entre pessoas declarado que o banco não tem mais. Se ele sumiu, ' +
        'apague a linha da lista — lista que não corresponde ao banco é pior que lista nenhuma.',
    );

    for (const chave of declaradas) {
      const atual = chaves.find((c) => c.chave === chave);
      assert.ok(atual, `${chave} não existe no banco`);
      assert.equal(
        atual.aoApagar,
        'CASCADE',
        `${chave} está na lista de cascatas entre pessoas mas hoje é ${atual.aoApagar}. Se ` +
          'alguém corrigiu o caminho, tire-o da lista junto.',
      );
    }
  });
});

// ===========================================================================
// O EFEITO, E NÃO SÓ A DECLARAÇÃO
// ===========================================================================
// Os casos acima perguntam se as declarações combinam. Estes perguntam se a
// exclusão FUNCIONA, que é a pergunta que a pessoa faz quando pede a conta de
// volta. É a prova mais forte disponível, e é a que mede o veredito de cada par
// em vez de aceitá-lo escrito.
//
// Tudo dentro de uma transação que termina em ROLLBACK: nada sobrevive à
// execução, e a ordem dos arquivos da suíte não muda o resultado.

const CONTA = '9e1f0000-0000-4000-8000-000000000001';
const CONTA_DONA = '9e1f0000-0000-4000-8000-000000000002';
const CONTA_TERCEIRA = '9e1f0000-0000-4000-8000-000000000003';
const PET = '9e1f0000-0000-4000-8000-00000000000a';
const PET_DA_DONA = '9e1f0000-0000-4000-8000-00000000000b';
const TAG = '9e1f0000-0000-4000-8000-00000000001a';
const AVISO_DE_SCAN = '9e1f0000-0000-4000-8000-00000000002a';
const AVISO_AVULSO = '9e1f0000-0000-4000-8000-00000000002b';
const CASO = '9e1f0000-0000-4000-8000-00000000003a';
const CANDIDATO = '9e1f0000-0000-4000-8000-00000000004a';
const PROFISSIONAL = '9e1f0000-0000-4000-8000-00000000005a';
const INTENCAO = '9e1f0000-0000-4000-8000-00000000006a';
const FOTO = '9e1f0000-0000-4000-8000-00000000007a';

/** Erro do `pg` com o `code` do Postgres, que é o que interessa aqui. */
function codigoDoErro(erro: unknown): string {
  return typeof erro === 'object' && erro !== null && 'code' in erro
    ? String(erro.code)
    : `(sem code) ${erro instanceof Error ? erro.message : String(erro)}`;
}

void describe('o efeito, e não só a declaração: apagar uma conta de verdade', () => {
  /** Monta a massa dentro de um SAVEPOINT e devolve o controle ao caso. */
  async function comMassa(corpo: () => Promise<void>): Promise<void> {
    await cliente.query('BEGIN');
    try {
      await cliente.query(
        `insert into users (id, email, public_ref) values
           ($1, 'achadora@efeito.test',  translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_')),
           ($2, 'dona@efeito.test',      translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_')),
           ($3, 'terceira@efeito.test',  translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_'))`,
        [CONTA, CONTA_DONA, CONTA_TERCEIRA],
      );
      await cliente.query(
        `insert into pets (id, owner_user_id, name, species_code, size_code) values
           ($1, $2, 'Rex', 'dog', 'M'),
           ($3, $4, 'Mel', 'dog', 'M')`,
        [PET, CONTA, PET_DA_DONA, CONTA_DONA],
      );
      await cliente.query(
        `insert into pet_tags (id, pet_id, code_hash, code_suffix)
         values ($1, $2, sha256('efeito'::bytea), 'EFE7')`,
        [TAG, PET],
      );
      // Aviso nascido de leitura de QR: é ele que carrega `origin = tag_scan`,
      // e portanto o `CHECK` que proíbe o nulo em `tag_id`.
      await cliente.query(
        `insert into found_reports
           (id, origin, tag_id, pet_id, found_at, finder_token_hash, finder_token_expires_at)
         values ($1, 'tag_scan', $2, $3, now(), sha256('achador'::bytea), now() + interval '7 days')`,
        [AVISO_DE_SCAN, TAG, PET],
      );
      // Caso de perdido da DONA, com candidato apontando para um aviso avulso
      // registrado pela ACHADORA: o par que faz a cascata atravessar pessoas.
      await cliente.query(
        `insert into lost_cases (id, pet_id, owner_user_id, last_seen_at, last_seen_city, share_token)
         values ($1, $2, $3, now(), 'Sao Paulo', 'tok-do-caso-do-efeito')`,
        [CASO, PET_DA_DONA, CONTA_DONA],
      );
      await cliente.query(
        `insert into found_reports
           (id, origin, reporter_user_id, found_at, species, size, found_city, retention_until)
         values ($1, 'stray_report', $2, now(), 'dog', 'M', 'Sao Paulo', now() + interval '90 days')`,
        [AVISO_AVULSO, CONTA],
      );
      await cliente.query(
        `insert into match_candidates
           (id, case_id, found_report_id, score, link_origin, strategy_version)
         values ($1, $2, $3, 0.800, 'attribute_match', 'v1')`,
        [CANDIDATO, CASO, AVISO_AVULSO],
      );
      await cliente.query(
        `insert into professionals
           (id, kinds, display_name, source, claim_status, claimed_by_user_id, claimed_at)
         values ($1, ARRAY['vet'], 'Clinica do Efeito', 'self', 'claimed', $2, now())`,
        [PROFISSIONAL, CONTA_TERCEIRA],
      );
      // O par que torna a exclusão de conta dependente de ORDEM:
      // `upload_intents.user_id` é CASCADE e `pet_photos.upload_intent_id` é
      // RESTRICT. A conta só sai porque a cascata de `pets` apaga a foto antes
      // de a cascata de `upload_intents` chegar na intenção. Sem estas duas
      // linhas na massa, o caso de exclusão passaria sem nunca tocar o RESTRICT.
      await cliente.query(
        `insert into upload_intents
           (id, user_id, pet_id, kind, object_key, declared_type, max_bytes, expires_at)
         values ($1, $2, $3, 'pet_photo', 'efeito/1', 'image/jpeg', 1000000,
                 now() + interval '1 hour')`,
        [INTENCAO, CONTA, PET],
      );
      await cliente.query(
        `insert into pet_photos
           (id, pet_id, upload_intent_id, status, original_key, is_primary, created_at)
         values ($1, $2, $3, 'processing', 'efeito/1', false, now())`,
        [FOTO, PET, INTENCAO],
      );
      await corpo();
    } finally {
      await cliente.query('ROLLBACK');
    }
  }

  void it('a exclusão de conta CONCLUI, e leva embora o que é da própria pessoa', async () => {
    await comMassa(async () => {
      // A pergunta que nenhuma comparação de declaração responde: funciona?
      try {
        await cliente.query('delete from users where id = $1', [CONTA]);
      } catch (erro) {
        assert.fail(
          `a exclusão de conta FALHOU com ${codigoDoErro(erro)}. Este é o desfecho que a ` +
            'classe inteira produz: 23514 quando um CHECK proíbe o nulo que a FK manda pôr, ' +
            '23502 quando a coluna é NOT NULL, 23503 quando um RESTRICT no meio do caminho ' +
            `trava. Mensagem: ${erro instanceof Error ? erro.message : String(erro)}`,
        );
      }

      const { rows } = await cliente.query<{
        pets: string;
        tags: string;
        avisos_de_scan: string;
        avisos_avulsos: string;
        intencoes: string;
        fotos: string;
      }>(
        `select (select count(*) from pets           where id = $1) as pets,
                (select count(*) from pet_tags       where id = $2) as tags,
                (select count(*) from found_reports  where id = $3) as avisos_de_scan,
                (select count(*) from found_reports  where id = $4) as avisos_avulsos,
                (select count(*) from upload_intents where id = $5) as intencoes,
                (select count(*) from pet_photos     where id = $6) as fotos`,
        [PET, TAG, AVISO_DE_SCAN, AVISO_AVULSO, INTENCAO, FOTO],
      );
      assert.deepEqual(
        rows[0],
        {
          pets: '0',
          tags: '0',
          avisos_de_scan: '0',
          avisos_avulsos: '0',
          intencoes: '0',
          fotos: '0',
        },
        'a exclusão concluiu mas deixou linha da própria pessoa para trás. Exclusão de conta ' +
          'que conclui sem apagar não é exclusão: é a promessa quebrada em silêncio.',
      );
    });
  });

  void it('a cascata atravessa pessoas: o caso da dona perde o candidato, e nada acusa', async () => {
    await comMassa(async () => {
      await cliente.query('delete from users where id = $1', [CONTA]);

      const { rows } = await cliente.query<{ candidatos: string; caso: string }>(
        `select (select count(*) from match_candidates where id = $1) as candidatos,
                (select count(*) from lost_cases       where id = $2) as caso`,
        [CANDIDATO, CASO],
      );

      // Este caso AFIRMA o comportamento de hoje em vez de exigir outro: ele
      // existe para que a mudança apareça. Se algum dia o candidato passar a
      // sobreviver — porque alguém trocou a cascata por anonimização —, este
      // caso reprova e a pessoa que fez a troca lê aqui por quê.
      assert.equal(
        rows[0]?.caso,
        '1',
        'o caso de perdido da DONA sumiu quando a ACHADORA apagou a conta dela. Isto seria ' +
          'exclusão de conta apagando o caso de outra pessoa, e é incidente, não defeito.',
      );
      assert.equal(
        rows[0]?.candidatos,
        '0',
        'o candidato sobreviveu ao aviso que ele cita. `match_candidates.found_report_id` é ' +
          'NOT NULL com ON DELETE CASCADE: se a linha ficou, a cascata mudou e o registro ' +
          'deste arquivo está desatualizado.',
      );
    });
  });

  void it('o par compatível é compatível de verdade: o nulo cabe e a linha sobrevive', async () => {
    // O LADO PERMISSIVO, medido. Portão que reprova quem está certo é desligado
    // na primeira semana, e o jeito de não reprovar quem está certo é provar
    // que o certo passa — não afirmar que passa.
    await comMassa(async () => {
      await cliente.query('delete from users where id = $1', [CONTA_TERCEIRA]);

      const { rows } = await cliente.query<{
        claim_status: string;
        claimed_by_user_id: string | null;
        tem_marco: boolean;
      }>(
        `select claim_status, claimed_by_user_id, claimed_at is not null as tem_marco
           from professionals where id = $1`,
        [PROFISSIONAL],
      );
      assert.deepEqual(
        rows[0],
        { claim_status: 'claimed', claimed_by_user_id: null, tem_marco: true },
        'professionals.claimed_by_user_id está declarado como par COMPATÍVEL, e a medição ' +
          'discorda. Ou o CHECK apertou, ou a ação mudou: o veredito escrito em ' +
          'PARES_DE_NULO_CONTRA_RESTRICAO deixou de valer.',
      );
    });
  });

  void it('apagar a tag reprova pela chave estrangeira, e o achado de escaneamento sobrevive', async () => {
    // ESTE CASO AFIRMAVA A FALHA. Até 22/09 ele exigia `23514` em
    // `found_reports_scan_tem_tag_e_pet`, e foi escrito assim de propósito:
    // para reprovar no dia em que a migração chegasse, com o arquivo inteiro na
    // mão de quem consertasse.
    //
    // `20260922000004_tag-apagada-nao-contradiz-o-achado.sql` chegou. O que
    // mudou não é "a tag passou a poder ser apagada": ela continua não podendo,
    // e isso é a decisão. O que mudou é QUEM recusa e QUANDO.
    //
    //   antes  23514 / found_reports_scan_tem_tag_e_pet
    //          O CHECK recusa a linha que o `SET NULL` acabou de fabricar. O
    //          erro aponta para uma restrição da tabela errada, num `UPDATE`
    //          que ninguém escreveu, e não diz o que está no caminho.
    //   agora  23503 / found_reports_tag_id_fkey
    //          A chave recusa a exclusão antes de fabricar linha nenhuma, e
    //          nomeia a tabela que segura a tag.
    //
    // Mesma recusa, contada pelo lado que explica. A comparação dos dois
    // códigos é o caso: se voltar a ser 23514, o `SET NULL` voltou.
    await comMassa(async () => {
      await cliente.query('SAVEPOINT tentativa');
      let codigo = '(não falhou)';
      let restricao = '(nenhuma)';
      try {
        await cliente.query('delete from pet_tags where id = $1', [TAG]);
      } catch (erro) {
        codigo = codigoDoErro(erro);
        restricao =
          typeof erro === 'object' && erro !== null && 'constraint' in erro
            ? String(erro.constraint)
            : '(sem constraint)';
      }
      await cliente.query('ROLLBACK TO SAVEPOINT tentativa');

      assert.equal(
        codigo,
        '23503',
        'apagar uma tag citada por um aviso de leitura de QR devia reprovar com 23503, que é ' +
          'a chave estrangeira segurando. 23514 significa que `found_reports.tag_id` voltou a ' +
          'ser ON DELETE SET NULL e a contradição de 22/09 ressuscitou. "(não falhou)" é pior: ' +
          'a tag passou a ser apagável e a procedência do achado some em silêncio.',
      );
      assert.equal(
        restricao,
        'found_reports_tag_id_fkey',
        'a exclusão da tag falhou por outra restrição que não a chave estrangeira. Sintoma ' +
          'que reaparece com outro nome é cadeia, não recaída: olhe a mensagem crua antes de ' +
          'mexer no registro.',
      );

      // A METADE DE PRODUTO DA DECISÃO, e ela não sai do código de erro: o
      // aviso é a prova de que alguém achou o animal e leu a plaquinha, e ele
      // continua de pé — com a tag, com o pet e com o token da conversa
      // mediada, que é por onde tutor e achador combinam a devolução.
      //
      // `CASCADE` teria passado nas duas asserções acima por outro caminho (a
      // exclusão simplesmente concluiria) e apagado exatamente isto. É esta
      // conferência que separa as duas formas.
      const { rows } = await cliente.query<{
        avisos: string;
        com_tag: string;
        com_token: string;
        tags: string;
      }>(
        `select (select count(*) from found_reports where id = $1) as avisos,
                (select count(*) from found_reports
                  where id = $1 and tag_id = $2 and pet_id = $3) as com_tag,
                (select count(*) from found_reports
                  where id = $1 and finder_token_hash is not null) as com_token,
                (select count(*) from pet_tags where id = $2) as tags`,
        [AVISO_DE_SCAN, TAG, PET],
      );
      assert.deepEqual(
        rows[0],
        { avisos: '1', com_tag: '1', com_token: '1', tags: '1' },
        'o aviso de leitura de QR não sobreviveu inteiro à tentativa de apagar a tag. Se ele ' +
          'sumiu, a ação virou CASCADE e o produto passou a apagar a prova de um resgate ' +
          'porque a plaquinha foi descartada. Se `tag_id` ficou nulo, o SET NULL voltou.',
      );
    });
  });

  // =======================================================================
  // O APELIDO: A MEDICAO DO PAR `handles_user_id_fkey + handles_pessoa_tem_dono`
  // =======================================================================
  // O par esta declarado `compativel` em PARES_DE_NULO_CONTRA_RESTRICAO, e um
  // veredito escrito nao prova nada: e esta medicao que o sustenta. Ela foi
  // `contradiz` em 19/10 e deixou de ser pela `20261019000004` -- e por isso o
  // caso vem com a ISCA ao lado, que derruba o gatilho dentro da transacao e
  // exige o 23514 de volta. Sem a isca, este caso passaria igual num banco onde
  // nada segurasse nada.
  void it('apagar a conta de quem tinha @ CONCLUI, e o apelido fica RESERVADO', async () => {
    await comMassa(async () => {
      await cliente.query(
        `insert into handles (handle, handle_esqueleto, kind, user_id)
         values ('dona-do-efeito', 'dona-do-efeito', 'pessoa', $1)`,
        [CONTA_DONA],
      );
      await cliente.query('update users set handle = $1 where id = $2', [
        'dona-do-efeito',
        CONTA_DONA,
      ]);

      await cliente.query('delete from users where id = $1', [CONTA_DONA]);

      const { rows } = await cliente.query<{
        kind: string;
        sem_dono: boolean;
        com_marco: boolean;
      }>(
        `select kind, user_id is null as sem_dono, claimed_at is not null as com_marco
           from handles where handle = 'dona-do-efeito'`,
      );
      assert.deepEqual(
        rows[0],
        { kind: 'reservado', sem_dono: true, com_marco: true },
        'o apelido de uma conta apagada devia FICAR, sem dono e como `reservado`. Linha que ' +
          'sumiu significa que a chave virou CASCADE e `@maria` voltou ao pool no instante da ' +
          'exclusao -- um estranho pega o apelido e herda o que a vizinhanca associava a ela ' +
          '(o motivo que a 20261018000021 escreveu para NAO usar CASCADE). `kind` ainda ' +
          '`pessoa` significa que o gatilho da 20261019000004 nao rodou.',
      );
    });
  });

  void it('ISCA: sem o gatilho da 20261019000004, a MESMA exclusao reprova com 23514', async () => {
    await comMassa(async () => {
      await cliente.query('drop trigger handles_orfao_reservado on handles');
      await cliente.query(
        `insert into handles (handle, handle_esqueleto, kind, user_id)
         values ('isca-do-apelido', 'isca-do-apelido', 'pessoa', $1)`,
        [CONTA_DONA],
      );

      let codigo = '(nao falhou)';
      let restricao = '(nenhuma)';
      try {
        await cliente.query('delete from users where id = $1', [CONTA_DONA]);
      } catch (erro) {
        codigo = codigoDoErro(erro);
        restricao =
          typeof erro === 'object' && erro !== null && 'constraint' in erro
            ? String(erro.constraint)
            : '(sem constraint)';
      }

      assert.equal(
        codigo,
        '23514',
        'com o gatilho fora, apagar a conta de quem tinha @ TINHA de reprovar: e o defeito ' +
          'que a 20261019000004 conserta, e uma isca que nao reprova mede outra coisa. ' +
          '"(nao falhou)" aqui significa que o `ON DELETE SET NULL` ou o CHECK ' +
          '`handles_pessoa_tem_dono` sairam do banco, e o caso de cima passou a nao provar nada.',
      );
      assert.equal(
        restricao,
        'handles_pessoa_tem_dono',
        'reprovou por outra restricao: olhe a mensagem crua antes de mexer no registro.',
      );
    });
  });

  // O lado permissivo do gatilho, e ele existe porque gatilho que reescreve
  // `kind` em escrita demais seria pior que a contradicao que ele conserta.
  void it('o gatilho NAO toca apelido de pet, nem troca de dono entre contas', async () => {
    await comMassa(async () => {
      // 1. Apelido de `pet`: o `UPDATE` poe nulo onde ja era nulo, e `kind`
      //    continua `pet`. O `WHEN` do gatilho exige `OLD.kind = 'pessoa'`.
      await cliente.query(
        `insert into handles (handle, handle_esqueleto, kind, user_id)
         values ('pet-do-efeito', 'pet-do-efeito', 'pet', null)`,
      );
      await cliente.query(`update handles set user_id = null where handle = 'pet-do-efeito'`);

      // 2. Apelido de pessoa que MUDA de dono (A -> B, nunca para nulo):
      //    continua `pessoa`, porque o `WHEN` exige `NEW.user_id IS NULL`.
      await cliente.query(
        `insert into handles (handle, handle_esqueleto, kind, user_id)
         values ('troca-de-dono', 'troca-de-dono', 'pessoa', $1)`,
        [CONTA_DONA],
      );
      await cliente.query(`update handles set user_id = $1 where handle = 'troca-de-dono'`, [
        CONTA_TERCEIRA,
      ]);

      const { rows } = await cliente.query<{ handle: string; kind: string }>(
        `select handle, kind from handles
          where handle in ('pet-do-efeito', 'troca-de-dono') order by handle`,
      );
      assert.deepEqual(
        rows,
        [
          { handle: 'pet-do-efeito', kind: 'pet' },
          { handle: 'troca-de-dono', kind: 'pessoa' },
        ],
        'o gatilho da 20261019000004 reescreveu `kind` fora do caso que ele existe para ' +
          'cobrir (apelido de PESSOA que acabou de perder o dono). Um pet que virasse ' +
          '`reservado`, ou um apelido que virasse reservado ao trocar de dono, apagaria o ' +
          'apelido de alguem que esta usando.',
      );
    });
  });
});

// ===========================================================================
// A ISCA DA QUINTA FORMA
// ===========================================================================
// Verificação que nunca reprovou não é verificação, e a única prova disponível
// aqui é o defeito de 22/09 em si. Este bloco DEVOLVE o `SET NULL` ao banco,
// dentro de uma transação que termina em `ROLLBACK`, e exige duas coisas do
// portão: que ele acuse, e que a acusação diga ONDE.
//
// "O portão acusa" sozinho não bastaria. Uma mensagem como "há um risco no
// esquema" reprova igual e não conserta nada: quem ler daqui a um mês precisa
// das três tabelas e do caminho da cascata para saber o que abrir. Por isso a
// asserção abaixo confere o TEXTO, e não só a quantidade.
//
// A DDL dentro da transação é de propósito, e é segura: o Postgres tem DDL
// transacional, então o `ROLLBACK` devolve a chave ao `CASCADE` mesmo se uma
// asserção estourar no meio. A alternativa — medir num banco à parte — mediria
// outro esquema, que é precisamente o erro que este arquivo existe para não
// cometer.

const ACHADORA = '9e1f0000-0000-4000-8000-0000000000c1';
const TUTORA = '9e1f0000-0000-4000-8000-0000000000c2';
const PET_DA_TUTORA = '9e1f0000-0000-4000-8000-0000000000cb';
const AVISO_DA_ACHADORA = '9e1f0000-0000-4000-8000-0000000000cc';
const CONVERSA = '9e1f0000-0000-4000-8000-0000000000cd';
const MENSAGEM = '9e1f0000-0000-4000-8000-0000000000ce';

const DE = '9e1f0000-0000-4000-8000-0000000000e1';
const PARA = '9e1f0000-0000-4000-8000-0000000000e2';
const PET_TRANSFERIDO = '9e1f0000-0000-4000-8000-0000000000eb';
const TRANSFERENCIA = '9e1f0000-0000-4000-8000-0000000000ec';

/**
 * A MEDIÇÃO do veredito de `pet_transfers`, reexecutada a cada rodada.
 *
 * O veredito escrito em `NULOS_CONTRA_CASCATA_DE_TERCEIRO` é `compativel`, e
 * ele conclui por ORDEM DE GATILHO e não por garantia de desenho. Veredito que
 * depende de ordem e vive só num comentário é veredito que envelhece calado: no
 * dia em que `pet_transfers.pet_id` deixar de ser `CASCADE`, o comentário
 * continua dizendo `compativel` e o banco passa a responder `23503`.
 *
 * Por isso os dois lados são medidos aqui, com `DELETE` de verdade:
 * o caminho que a ordem salva, e o caminho em que o nulo é o desfecho normal.
 */
void describe('a quinta forma de `pet_transfers`, medida e não lida', () => {
  async function comTransferencia(
    dono: string,
    corpo: () => Promise<void>,
  ): Promise<void> {
    await cliente.query('BEGIN');
    try {
      await cliente.query(
        `insert into users (id, email, public_ref) values
           ($1, 'de@transfere.test',   translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_')),
           ($2, 'para@transfere.test', translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_'))`,
        [DE, PARA],
      );
      await cliente.query(
        `insert into pets (id, owner_user_id, name, species_code, size_code)
         values ($1, $2, 'Rex', 'dog', 'M')`,
        [PET_TRANSFERIDO, dono],
      );
      await cliente.query(
        `insert into pet_transfers
           (id, pet_id, from_user_id, recipient_email, to_user_id, invite_token_hash,
            status, invite_expires_at, accepted_at, effective_at)
         values ($1, $2, $3, 'para@transfere.test', $4, sha256('transfere'::bytea),
                 $5, now() + interval '72 hours', now(), now() + interval '24 hours')`,
        [TRANSFERENCIA, PET_TRANSFERIDO, DE, PARA, dono === PARA ? 'effective' : 'accepted'],
      );
      await corpo();
    } finally {
      await cliente.query('ROLLBACK');
    }
  }

  void it('apagar a conta de quem RECEBEU e virou dono do pet CONCLUI', async () => {
    // O caminho que a descoberta acusou. `dono === PARA` é o que faz a cascata
    // `users -> pets` alcançar a MESMA linha que o `SET NULL` de `to_user_id`
    // está atualizando, que é a condição inteira do defeito.
    await comTransferencia(PARA, async () => {
      try {
        await cliente.query('delete from users where id = $1', [PARA]);
      } catch (erro) {
        assert.fail(
          `a exclusão da conta do destinatário FALHOU com ${codigoDoErro(erro)}. O veredito ` +
            '`compativel` de `pet_transfers_to_user_id_fkey + pet_transfers_pet_id_fkey` ' +
            'deixou de valer, e isto é defeito VIVO na exclusão de conta: o UPDATE do SET ' +
            'NULL revalidou `pet_id` contra um pet que a cascata já apagou. A causa mais ' +
            'provável é `pet_transfers.pet_id` ter deixado de ser CASCADE — era ela que ' +
            'apagava a linha antes de a revalidação rodar. ' +
            `Mensagem: ${erro instanceof Error ? erro.message : String(erro)}`,
        );
      }

      const { rows } = await cliente.query<{ n: string }>(
        'select count(*)::text as n from pet_transfers where id = $1',
        [TRANSFERENCIA],
      );
      assert.equal(
        rows[0]?.n,
        '0',
        'a conta saiu e a transferência ficou. A linha aponta para um pet que não existe ' +
          'mais: ou a cascata de `pet_id` mudou, ou alguém a desligou.',
      );
    });
  });

  void it('apagar a conta de quem RECEBEU sem ser dono deixa o nulo, e a linha sobrevive', async () => {
    // O lado permissivo, e ele é permissivo de verdade: o convite aceito e
    // ainda não consumado. Aqui o `SET NULL` é o desfecho NORMAL, e é este nulo
    // que `cancellation_reason = 'recipient_gone'` lê. Sem este caso, o anterior
    // continuaria passando num banco que apagasse a linha por engano.
    await comTransferencia(DE, async () => {
      await cliente.query('delete from users where id = $1', [PARA]);

      const { rows } = await cliente.query<{
        to_user_id: string | null;
        status: string;
      }>('select to_user_id, status from pet_transfers where id = $1', [TRANSFERENCIA]);
      assert.deepEqual(
        rows[0],
        { to_user_id: null, status: 'accepted' },
        'o destinatário saiu e a transferência não ficou com `to_user_id` nulo. É por esse ' +
          'nulo que a consumação sabe que não há para quem entregar o pet.',
      );
    });
  });

  void it('ISCA — `pet_transfers_pet_id_fkey` é DIFERÍVEL, e é isso que tira a ordem de gatilho do caminho', async () => {
    // ====================================================================
    // POR QUE ESTE CASO LÊ O CATÁLOGO EM VEZ DE INVERTER A ORDEM
    // ====================================================================
    // A prova behavioral existe e foi feita: inverter a ordem de gatilho
    // dentro da transação (recriar `pets_owner_user_id_fkey`, que a torna a
    // mais nova das ações que `users` dispara) e apagar a conta. Medido na
    // pilha efêmera, com a chave NÃO diferível:
    //
    //   ERROR: insert or update on table "pet_transfers" violates foreign key
    //          constraint "pet_transfers_pet_id_fkey"
    //   DETAIL: Key (pet_id)=(...) is not present in table "pets".
    //
    // e, com ela diferível, conclui. Matriz completa, cenário "apaga quem
    // recebeu o pet e virou dono", com COMMIT de verdade:
    //
    //   ordem       CASCADE  CASCADE DEFER  RESTRICT  NO ACTION  NO ACTION DEFER
    //   atual       conclui  conclui        23503     23503      23503 (no commit)
    //   invertida   23503    conclui        23503     23503      23503 (no commit)
    //
    // Esse caso NÃO ficou no repositório, e a razão é medida e não estética:
    // `ALTER TABLE pets` toma ACCESS EXCLUSIVE, os arquivos desta suíte rodam
    // em paralelo e todos tocam `pets`. Na execução em que a isca foi
    // exercitada, ela reprovou por `deadlock detected` em vez do 23503 que
    // devia mostrar. Caso que reprova pelo motivo errado é caso que um dia
    // reprova sem motivo nenhum, e teste intermitente custa mais do que a
    // cobertura que ele traz.
    //
    // O que fica aqui é a condição que sustenta o resultado, lida do catálogo:
    // a conferência de `pet_id` roda no FIM DA TRANSAÇÃO, quando a cascata já
    // apagou a linha em qualquer ordem. Descer a migração `20260922000008`
    // reprova este caso — exercitado: com a subida devolvendo a chave não
    // diferível, foi o único caso das 350 a reprovar.
    const { rows } = await cliente.query<{
      condeferrable: boolean;
      condeferred: boolean;
      confdeltype: string;
    }>(
      `select condeferrable, condeferred, confdeltype
         from pg_constraint
        where conrelid = 'pet_transfers'::regclass
          and conname = 'pet_transfers_pet_id_fkey'`,
    );

    const chave = rows[0];
    assert.ok(chave, 'a chave `pet_transfers_pet_id_fkey` não existe mais');
    assert.equal(
      chave.confdeltype,
      'c',
      'a ação de `pet_transfers.pet_id` deixou de ser CASCADE. `RESTRICT` e `NO ACTION` foram ' +
        'medidos e reprovam a exclusão de conta nas DUAS ordens de gatilho: os dois deixam a ' +
        'linha de pé apontando para um pet apagado, que é exatamente o que a chave recusa.',
    );
    assert.equal(
      chave.condeferrable,
      true,
      'a chave deixou de ser DEFERRABLE. Sem diferir, a conferência de `pet_id` volta para o ' +
        'meio do `DELETE FROM users`, e a exclusão de conta volta a concluir por ORDEM DE ' +
        'GATILHO — que muda sozinha na próxima migração que recriar uma chave de `pets`.',
    );
    assert.equal(
      chave.condeferred,
      true,
      'a chave é diferível mas não está INITIALLY DEFERRED, e diferível sem estar diferida não ' +
        'difere nada: seria preciso `SET CONSTRAINTS` em cada transação que apaga conta, que é ' +
        'o passo a lembrar que este esquema existe para não ter.',
    );
  });

  void it('apagar a conta de quem ENVIOU leva a transferência junto', async () => {
    // A outra CASCADE declarada, medida. `from_user_id` é o segundo caminho até
    // a linha, e ele existe para o caso em que o pet já não é de quem enviou.
    await comTransferencia(PARA, async () => {
      await cliente.query('delete from users where id = $1', [DE]);

      const { rows } = await cliente.query<{ n: string }>(
        'select count(*)::text as n from pet_transfers where id = $1',
        [TRANSFERENCIA],
      );
      assert.equal(
        rows[0]?.n,
        '0',
        'a conta de quem enviou saiu e a transferência ficou, apontando para uma conta que ' +
          'não existe mais.',
      );
    });
  });
});

void describe('a isca da quinta forma: com o SET NULL de volta, o portão precisa acusar', () => {
  /**
   * A massa mínima do defeito: a achadora registra o aviso, a conversa nasce
   * desse aviso, e a achadora escreve UMA mensagem. Sem a mensagem não há neto
   * para revalidar nada, e o caminho conclui — foi assim que o defeito passou
   * despercebido nas duas branches de origem.
   */
  /**
   * Quantas vezes a montagem é tentada antes de desistir.
   *
   * Limitado de propósito: `40P01` que não passa em cinco tentativas não é mais
   * contenção, é contenção permanente, e aí o caso precisa reprovar dizendo
   * isso. Repetição sem teto transformaria impedimento em teste pendurado.
   */
  const TENTATIVAS = 5;

  /**
   * Os codigos com que o Postgres diz "duas transacoes se atrapalharam, tente de
   * novo", e nenhum outro.
   *
   * `55P03` entrou junto com o `lock_timeout` de {@link montarERodar}: sem o teto,
   * a fila parada nao produzia codigo nenhum, so demora; com ele, o mesmo desfecho
   * passa a ter nome e a ser repetivel.
   */
  const DISPUTA_DE_TRAVA = new Set([
    '40P01', // deadlock detected
    '55P03', // lock not available -- o teto de `lock_timeout` estourou
  ]);

  async function comConversa(corpo: () => Promise<void>): Promise<void> {
    // ========================================================================
    // POR QUE ISTO TEM CADEADO EXPLÍCITO **E** REPETIÇÃO
    // ========================================================================
    // A isca reprovava com `deadlock detected` (40P01) em 4 de 31 execuções da
    // suíte inteira, sem defeito nenhum atrás. Medido, e não deduzido:
    //
    //   Process 119 waits for AccessExclusiveLock on relation 19812 (users);
    //     blocked by process 133.
    //   Process 133 waits for RowExclusiveLock on relation 20495
    //     (conversation_messages); blocked by process 119.
    //
    // O pedaço que não é óbvio: `alter table conversation_messages drop
    // constraint ..._sender_user_id_fkey` toma `AccessExclusiveLock` nas DUAS
    // tabelas, e não só na que ela nomeia — a chave estrangeira tem gatilho dos
    // dois lados, e derrubá-la mexe em `users` também. Conferido em `pg_locks`
    // nesta pilha:
    //
    //   conversation_messages | AccessExclusiveLock
    //   users                 | AccessExclusiveLock
    //
    // `node --test` roda os quinze arquivos de integração em paralelo contra o
    // MESMO banco, então essa DDL disputa com o que os outros estão escrevendo.
    //
    // **E não existe ordem de cadeado que resolva isto sozinha.** Essa era a
    // saída óbvia, e ela está errada; as duas ordens já convivem na suíte, e as
    // duas foram medidas em `pg_locks` com uma sessão segurando a outra tabela:
    //
    //   insert into conversation_messages ...
    //     -> SEGURA conversation_messages (RowExclusive), ESPERA users (RowShare)
    //   delete from users ...          (o `after` dos outros arquivos)
    //     -> SEGURA users (RowExclusive), ESPERA conversation_messages (RowExclusive)
    //
    // Filha→pai numa, pai→filha na outra. Qualquer ordem que esta função
    // escolhesse fecharia ciclo com uma das duas.
    //
    // **E o outro lado não é um arquivo: são 42.** Contado em 21/10 em
    // `tests/integration/`: 42 dos 51 arquivos apagam `users` na limpeza e 43
    // escrevem nela. Ordenar cadeado aqui, ou lá, conserta um par de dezenas —
    // e foi essa a tentativa registrada no `after` de
    // `escrita-administrativa-da-loja.test.ts`, que não resolveu porque não
    // tinha como. Quem for mexer em ordem de trava de novo, leia aquele
    // comentário primeiro: a tentativa já foi feita duas vezes.
    //
    // **O que resolveu foi tirar a simultaneidade, e isso não é o mesmo que a
    // causa ter sumido.** Desde 21/10 a suíte roda um arquivo de cada vez
    // (`CONCORRENCIA_PADRAO` em `infra/integracao/executar-suite.mjs`, com a
    // medição no cabeçalho). Sem duas sessões não há ciclo. O ciclo continua
    // exprimível no banco: no dia em que alguém voltar a paralelizar arquivo,
    // ele volta no primeiro dia, e a repetição abaixo é o que ainda segura. Pedir as duas num `lock table`
    // só também não é atômico: ele adquire em sequência e pode ficar segurando a
    // primeira enquanto espera a segunda.
    //
    // Então são duas medidas, e cada uma faz uma coisa:
    //
    // 1. `lock table` como PRIMEIRA instrução encolhe a janela: em vez de
    //    disputar durante o segundo inteiro que a montagem mais a DDL levam, a
    //    disputa fica restrita à aquisição dos dois cadeados.
    // 2. A repetição cobre o resto. Impasse é transitório por definição — o
    //    Postgres mata um dos participantes e **garante que o outro conclui** —
    //    e repetir a transação vítima é o remédio que a própria documentação do
    //    Postgres indica. Como tudo aqui termina em `ROLLBACK`, repetir parte do
    //    mesmo estado.
    //
    // A repetição NÃO afrouxa a isca: só `40P01` e `55P03` são repetidos, e os dois
    // são disputa de trava e não resultado de medição. Falha de asserção
    // sobe na primeira vez, e `23503`, `23514` ou qualquer outro código do
    // Postgres também — que é o que a isca existe para ver.
    for (let tentativa = 1; ; tentativa += 1) {
      try {
        await montarERodar(corpo);
        return;
      } catch (erro) {
        if (!DISPUTA_DE_TRAVA.has(codigoDoErro(erro)) || tentativa >= TENTATIVAS) throw erro;
      }
    }
  }

  async function montarERodar(corpo: () => Promise<void>): Promise<void> {
    await cliente.query('BEGIN');
    try {
      // O pedido de `ACCESS EXCLUSIVE` abaixo pode nao achar ciclo nenhum e mesmo
      // assim custar caro: enquanto ele espera na fila, ele bloqueia ate quem so
      // queria ler as duas tabelas. Esse desfecho nao e impasse, ninguem morre,
      // `40P01` nunca sai e a repeticao abaixo nunca dispararia. Dois segundos e
      // folga larga para travar duas tabelas de dezenas de linhas; estourar vira
      // `55P03`, que e uma das voltas de `comConversa`.
      //
      // `SET LOCAL` e nao `SET`: ele so vale porque ja estamos dentro do `BEGIN`
      // acima, e volta sozinho no `ROLLBACK`. Fora de bloco de transacao o
      // Postgres recusa com aviso e segue com o valor de antes.
      await cliente.query("SET LOCAL lock_timeout = '2s'");
      await cliente.query('lock table conversation_messages, users in access exclusive mode');
      await cliente.query(
        `insert into users (id, email, public_ref) values
           ($1, 'achadora@isca.test', translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_')), ($2, 'tutora@isca.test', translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_'))`,
        [ACHADORA, TUTORA],
      );
      await cliente.query(
        `insert into pets (id, owner_user_id, name, species_code, size_code)
         values ($1, $2, 'Mel', 'dog', 'M')`,
        [PET_DA_TUTORA, TUTORA],
      );
      await cliente.query(
        `insert into found_reports
           (id, origin, reporter_user_id, found_at, species, size, found_city, retention_until)
         values ($1, 'stray_report', $2, now(), 'dog', 'M', 'Sao Paulo',
                 now() + interval '90 days')`,
        [AVISO_DA_ACHADORA, ACHADORA],
      );
      await cliente.query(
        `insert into conversations (id, found_report_id, pet_id, tutor_user_id, finder_user_id)
         values ($1, $2, $3, $4, $5)`,
        [CONVERSA, AVISO_DA_ACHADORA, PET_DA_TUTORA, TUTORA, ACHADORA],
      );
      await cliente.query(
        `insert into conversation_messages
           (id, conversation_id, sender_role, sender_user_id, body)
         values ($1, $2, 'finder', $3, 'achei seu cachorro')`,
        [MENSAGEM, CONVERSA, ACHADORA],
      );
      await corpo();
    } finally {
      await cliente.query('ROLLBACK');
    }
  }

  /** Devolve `conversation_messages.sender_user_id` ao `SET NULL` de antes de 22/09. */
  async function reporOSetNull(): Promise<void> {
    await cliente.query(
      `alter table conversation_messages
         drop constraint conversation_messages_sender_user_id_fkey`,
    );
    await cliente.query(
      `alter table conversation_messages
         add constraint conversation_messages_sender_user_id_fkey
         foreign key (sender_user_id) references users (id) on delete set null`,
    );
  }

  void it('com o SET NULL de volta, a descoberta acusa nomeando as três tabelas e o caminho', async () => {
    await comConversa(async () => {
      await reporOSetNull();

      const achados = await descobrirNulosContraCascata(cliente);
      const chave =
        'public.conversation_messages.conversation_messages_sender_user_id_fkey + ' +
        'conversation_messages_conversation_id_fkey';
      const achado = achados.find((n) => n.chave === chave);

      assert.ok(
        achado,
        'o SET NULL de 22/09 está de volta no banco e a descoberta da quinta forma NÃO o ' +
          'encontrou. O portão parou de enxergar a classe inteira, e o defeito que custou ' +
          'uma exclusão de conta passaria de novo.\nachou: ' +
          `${achados.map((n) => n.chave).join(', ') || '(nada)'}`,
      );

      // A acusação precisa CONSERTAR, e para isso ela nomeia as três tabelas e
      // o caminho. Medir só a quantidade deixaria a mensagem apodrecer.
      const texto = descrever(achado);
      for (const exigido of [
        'public.conversation_messages',
        'conversation_messages_sender_user_id_fkey',
        'public.users',
        'conversation_messages_conversation_id_fkey',
        'public.conversations',
        // Os DOIS caminhos, porque os dois existem: apagar o tutor leva a
        // conversa direto, e apagar quem registrou o aviso a leva pelo aviso.
        // Exigir só um deixaria a agregação apodrecer sem ninguém ver.
        'public.users -> public.conversations',
        'public.users -> public.found_reports -> public.conversations',
      ]) {
        assert.ok(
          texto.includes(exigido),
          `a acusação da quinta forma não diz "${exigido}". Quem ler daqui a um mês precisa ` +
            'das três tabelas e do caminho da cascata para saber o que abrir; sem isso a ' +
            `reprovação é ruído.\nacusação:${texto}`,
        );
      }

      // E ela precisa cair no lado que reprova, não só aparecer na lista.
      assert.equal(
        NULOS_CONTRA_CASCATA_DE_TERCEIRO[chave],
        undefined,
        'o formato que a migração 20260922000005 eliminou voltou a estar declarado no ' +
          'registro. Ele não deve ter entrada: com o CASCADE de pé ele não existe no banco.',
      );
    });
  });

  void it('com o SET NULL de volta, apagar a conta de quem achou FALHA com 23503', async () => {
    await comConversa(async () => {
      await reporOSetNull();
      await cliente.query('SAVEPOINT tentativa');

      try {
        await cliente.query('delete from users where id = $1', [ACHADORA]);
        assert.fail(
          'com o SET NULL de 22/09 de volta, apagar a conta de quem achou o animal CONCLUIU. ' +
            'Ou a ordem dos gatilhos de cascata mudou, ou o esquema mudou: o defeito que a ' +
            'migração 20260922000005 corrige deixou de ser reproduzível, e o portão passou a ' +
            'vigiar uma classe que ninguém consegue mais provar que existe.',
        );
      } catch (erro) {
        if (erro instanceof assert.AssertionError) throw erro;
        assert.equal(
          codigoDoErro(erro),
          '23503',
          'esperava 23503 na revalidação da chave do neto. Outro código significa que a ' +
            'falha mudou de natureza, e a medição escrita na migração deixou de valer.',
        );
      } finally {
        await cliente.query('ROLLBACK TO tentativa');
      }
    });
  });

  void it('com o CASCADE de hoje, a mesma exclusão CONCLUI e não sobra linha órfã', async () => {
    // A outra metade da isca. Portão que reprova o caminho certo junto com o
    // errado é portão desligado na primeira semana, e o jeito de não reprovar
    // quem está certo é provar que o certo passa.
    await comConversa(async () => {
      await cliente.query('delete from users where id = $1', [ACHADORA]);

      const { rows } = await cliente.query<{
        conversas: string;
        mensagens: string;
        avisos: string;
        tutora: string;
      }>(
        `select (select count(*) from conversations where id = $1)          as conversas,
                (select count(*) from conversation_messages where id = $2) as mensagens,
                (select count(*) from found_reports where id = $3)         as avisos,
                (select count(*) from users where id = $4)                 as tutora`,
        [CONVERSA, MENSAGEM, AVISO_DA_ACHADORA, TUTORA],
      );
      assert.deepEqual(
        rows[0],
        { conversas: '0', mensagens: '0', avisos: '0', tutora: '1' },
        'a exclusão concluiu mas o que sobrou não é o esperado. A conversa e a mensagem saem ' +
          'junto com o aviso, pela cascata; a conta da TUTORA não é tocada. Se a tutora sumiu, ' +
          'alguma cascata passou a atravessar para o lado errado.',
      );
    });
  });
});
