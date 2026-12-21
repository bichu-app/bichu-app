// GERADO por src/tools/gerar-tipos-de-problema.mjs a partir de api/openapi.yaml.
// NÃO EDITE À MÃO: a próxima geração desfaz a edição em silêncio.
//
// `type` é sempre `https://{domínio}/problems/<slug>` e o cliente decide por
// ele, nunca pelo texto. A lista é fechada no contrato: tipo novo entra lá
// antes de existir aqui.
//
// O número ao lado é o **único** status HTTP com que o tipo pode sair.

export const STATUS_DO_PROBLEMA = {
  'validation-failed':               400,
  'passkey-attestation-invalid':     400, // a atestacao devolvida pelo aparelho nao foi verificada: assinatura, `clientDataJSON`, origem, `rpIdHash` ou `challenge` nao conferem. Separado de `validation-failed`: ali o corpo esta malformado e a saida e corrigir o formulario; aqui o corpo esta bem formado e a saida e tentar de novo ou seguir sem passkey -- e o passo e DISPENSAVEL, entao a tela nao pode tratar isso como erro de cadastro
  'unauthenticated':                 401, // sem token, token ausente ou assinatura invalida
  'invalid-credentials':             401, // e-mail ou senha nao conferem. Corpo IDENTICO para conta inexistente e senha errada
  'token-expired':                   401, // token de acesso, de renovacao ou de uso unico expirado, ja usado ou revogado
  'reauthentication-required':       401, // a sessao continua valida; falta a janela de reautenticacao
  'forbidden':                       403, // SOMENTE 403. Recurso de outro tutor responde 404, nao 403
  'not-found':                       404,
  'email-already-registered':        409,
  'slug-taken':                      409,
  'event-not-open':                  409, // o pedido de participacao nao pode ser decidido porque o encontro foi cancelado, removido ou ja terminou (BICHUS-292). Separado de `validation-failed`/`request_not_pending`: ali o problema e o PEDIDO; aqui e o ENCONTRO, e nenhuma decisao sobre esse pedido vai valer
  'pet-already-lost':                409, // este pet ja tem caso aberto. O banco impoe (indice unico parcial), e o tipo existe para a tela dizer 'voce ja marcou' em vez de 'erro'
  'community-event-limit-reached':   409, // teto de 3 encontros ATIVOS (ainda nao encerrados) criados pela comunidade, por conta (ADR-0025 emenda 3). O mesmo numero de `open-case-limit-reached`, e de proposito: as duas perguntas sao a mesma -- quantas acoes de peso uma conta mantem em aberto -- e dois numeros para ela obrigariam a defender os dois. Sem revisao humana, este teto e o de chamada sao a unica contencao de volume
  'open-case-limit-reached':         409, // teto de 3 casos ABERTOS SIMULTANEOS por conta (BICHUS-21 criterio 8). Separado de `pet-already-lost`: um diz 'este pet ja esta perdido' e o outro 'voce ja tem tres animais perdidos'. A saida e diferente -- no primeiro a pessoa abre o caso que ja existe, no segundo ela precisa encerrar um. Alem de produto, e privacidade: a lista publica mostra bairro e data, e sem teto uma conta entregaria uma SERIE de pontos no tempo e no espaco da mesma pessoa
  'pet-limit-reached':               409, // teto de pets DA CONTA
  'broadcast-daily-cap-reached':     409, // teto de 3 comunicados por dia, contado da meia-noite UTC e aplicado no banco na mesma transacao da gravacao. 409 e nao 429: 429 e teto de CHAMADA, aplicado pela borda e que passa em um minuto; este e teto de PRODUTO, e a saida da pessoa e esperar amanha ou nao mandar -- tratar os dois com o mesmo tipo faria o painel oferecer 'tentar de novo' para o unico caso em que tentar de novo nao resolve
  'tag-limit-reached':               409, // teto de tags ativas DO PET (ADR-0004). Separado de `pet-limit-reached` porque sao dois tetos diferentes: um app que decida por `type` tratava o teto de plaquinhas como limite de pets da conta, e oferecia a saida errada
  'contact-channel-unverified':      409,
  'passkey-already-registered':      409, // este aparelho ja tem credencial nesta conta: o `credential_id` devolvido pela atestacao ja existe. 409 e nao 400 porque nada esta errado no pedido -- a pessoa apertou duas vezes, ou o aparelho ja havia cadastrado -- e a tela diz 'este aparelho ja esta cadastrado' em vez de 'erro'. O banco impoe pelo indice unico de `credential_id`
  'passkey-limit-reached':           409, // teto de credenciais ATIVAS por conta. Separado de `passkey-already-registered`: um diz 'este aparelho ja esta aqui' e o outro 'esta conta ja tem credenciais demais', e a saida e diferente -- no primeiro nao ha nada a fazer, no segundo e preciso revogar uma. Revogar MARCA revogada e nao apaga (decisao do cliente de 26/10), entao o teto conta `revoked_at IS NULL`
  'pet-photo-missing':               409,
  'transfer-not-for-this-account':   409,
  'transfer-already-in-progress':    409, // BICHUS-66: este pet ja tem transferencia viva. O banco impoe (indice unico parcial `pet_transfers_uma_viva_por_pet`), e o tipo existe para a tela oferecer a SAIDA -- cancelar a que esta em andamento -- em vez de 'erro'. Separado de `pet-already-lost`, que e o OUTRO 409 da mesma operacao e tem saida oposta: ali a pessoa encerra o caso de perdido, aqui ela cancela um convite
  'transfer-already-effective':      409, // BICHUS-66: a transferencia ja se consumou, e depois disso o caminho e transferir de volta, nao cancelar. E 409 e nao 410 de proposito: a rota EXIGE conta e o tutor tem direito de saber em que pe esta a propria transferencia -- o 410 sem distincao e da superficie PUBLICA do token, onde dizer qual dos tres casos ocorreu entregaria a um estranho o estado de uma transferencia alheia
  'conversation-closed':             410, // BICHUS-41: nas rotas do achador sem conta, o token existiu e venceu. O corpo e FIXO: nao conta o desfecho do caso, pela mesma regra de `lost-case-closed`
  'lost-case-closed':                410, // o link publico do caso (`/p/`, `/cartaz/`, destino do push) nao leva mais a caso aberto: pet excluido, falecido ou arquivado, token desconhecido, e caso encerrado SEM reencontro. Continuam a MESMA resposta de proposito -- distinguir contaria a um estranho o que aconteceu com o animal de outra pessoa, ou se aquele token existiu. Desde 28/10/2026 o encerramento COM reencontro saiu deste grupo e tem tipo proprio (`lost-case-reunited`); nada mais saiu. Separado de `conversation-closed` porque a tela e outra: quem abre o cartaz nao esta numa conversa, e o site e o app decidem pelo `type`
  'lost-case-reunited':              410, // BICHUS-76: o link publico do caso (`/p/`) leva a um caso que terminou PORQUE O ANIMAL VOLTOU, e o pet continua de pe. UNICO dos motivos de `lost-case-closed` que ganhou nome, por autorizacao do cliente de 28/10/2026: *"crie uma pagina padrao, agradecendo a preocupacao do usuario e avisando-o que aquele pet ja foi encontrado, que ele nao precisa mais se preocupar"*. E tipo e nao campo dentro do corpo de `lost-case-closed`: um booleano opcional ali faria a AUSENCIA dele significar 'um dos outros', e ler ausencia e o oraculo que a fusao existe para negar. Exige desfecho `closed_reunited` E pet nao excluido, nao falecido e nao arquivado -- um pet que voltou e depois morreu NAO responde este tipo. Sem `next_action`: quem le nao tem achado para registrar, e empurra-la ao formulario era o defeito relatado. So `getPublicLostCase`; `getLostCasePoster` nao emite e nao declara. O fato 'este pet voltou' ja era legivel sem conta desde 20/10/2026 em `found_by_community` (Emenda 4 do ADR-0010)
  'finder-link-invalid':             401, // BICHUS-41: token do achador ausente, malformado ou desconhecido, com o MESMO corpo. E 401 porque falta credencial que autentique, e nao `unauthenticated` porque este tipo manda entrar, e quem tem este link nao tem conta. Nunca `forbidden`: nao ha ninguem autenticado para ser recusado
  'tag-revoked':                     410, // tag revogada e SEMPRE 410 com `next_action`, nunca 404 (ADR-0004)
  'tag-code-not-found':              404,
  'tag-code-malformed':              400,
  'unsupported-media-type':          415, // quatro operacoes ja respondiam 415 e nenhum slug significava isso: o corpo do problema saia com um `type` fora desta lista fechada, que e exatamente o que ela existe para impedir
  'verification-token-expired':      410, // token de USO UNICO (verificacao de e-mail, redefinicao de senha) expirado, ja usado ou inexistente. Separado de `token-expired`, que e 401: as duas operacoes declaram 410 e o slug de 401 nao podia responder por elas. Os tres casos sao a MESMA resposta de proposito -- distinguir contaria a um estranho se aquele token existiu
  'upload-not-received':             409, // o cliente confirmou um envio cujos bytes nao chegaram ao armazenamento. Sem este estado, a foto nascia `processing` para sempre: um cartao de pet carregando eternamente, que ninguem sabe explicar. BICHUS-35: tambem responde o envio de mensagem cuja foto anexada ficou em `sanitize_status = 'ausente'` -- a intencao foi assinada e os bytes nunca chegaram, que e o MESMO fato
  'photo-not-ready':                 409, // BICHUS-35: a foto anexada a mensagem da conversa mediada existe e a higiene dela ainda nao terminou (`sanitize_status = 'pendente'`). Tipo PROPRIO e nao `validation-failed`: o corpo esta correto, nada precisa ser corrigido, e a saida e tentar de novo em segundos mostrando 'preparando a foto'. Separado de `photo-rejected`, que e a outra saida da mesma anexacao e nunca melhora com o tempo. A mensagem NAO e gravada: gravar o texto sem a foto deixaria a pessoa achando que a foto entrou
  'photo-rejected':                  409, // BICHUS-35: a higiene RECUSOU a foto anexada (`sanitize_status = 'recusada'`), porque os BYTES nao sao imagem que o produto abra, ou a imagem e grande demais, ou e animada. O `detail` carrega o motivo que o trabalhador ja gravou em `sanitize_rejection_reason`, e nao um texto redigido de novo nesta borda -- duas redacoes do mesmo motivo divergem. Separado de `photo-not-ready`: tentar de novo com a MESMA foto nunca vai passar, e a saida e escolher outra
  'precondition-failed':             412, // ADR-0027: `If-Match` nao corresponde a versao atual do recurso do backoffice. Outra pessoa salvou depois da leitura, e nada foi gravado
  'captcha-rejected':                403, // ADR-0027 / D41: login administrativo sem X-Captcha-Token ou com nota abaixo de 0,5. Desde 19/12/2026 (cliente, ADR-0034 emenda 1) responde tambem os dois formularios publicos do site, `submitContactMessage` e `submitEstablishmentInterest`, pelo mesmo verificador: token ausente, invalido, de outra acao, de outro host ou com nota abaixo de 0,5, e NADA e gravado. No login do tutor a ausencia do token continua nunca recusando (ADR-0020)
  'method-not-allowed':              405, // ADR-0027 item 20.5: metodo que a rota administrativa nao aceita (o `GET` do "nao fui eu", que so existe por `POST`). Vem com `Allow`. So na superficie administrativa, e so com `X-Internal-Surface: admin`: sem ele a resposta continua 404 (D33)
  'weak-password':                   422,
  'image-too-small':                 422, // a imagem de catalogo declarada no pedido de envio e menor que a dimensao minima do proposito (600 x 338 no encontro da Rede, 800 x 800 no produto da Loja). Separado de `validation-failed`: o corpo esta bem formado, e a saida e outra -- escolher outra imagem, nao corrigir o formulario. A dimensao real continua conferida pelo worker nos bytes
  'precondition-required':           428, // ADR-0027: escrita sobre recurso existente do backoffice sem `If-Match`
  'rate-limited':                    429,
  'internal':                        500,
  'postal-code-lookup-unavailable':  503, // BICHUS-9.2: os dois servicos publicos de CEP (ViaCEP e a reserva BrasilAPI) falharam ou nao responderam no prazo. Separado de `not-found`, que e 404, porque a saida da tela e a MESMA -- digitar o endereco a mao -- e a FRASE nao e: `not-found` diz 'este CEP nao existe' e este diz 'nao conseguimos consultar agora, tente de novo'. Nenhum dos dois impede salvar o cadastro
} as const;

/** União fechada dos 45 tipos declarados no contrato. */
export type ProblemType = keyof typeof STATUS_DO_PROBLEMA;

/** O status é consequência do tipo, nunca um argumento de quem chama. */
export type StatusDoProblema<T extends ProblemType> = (typeof STATUS_DO_PROBLEMA)[T];
