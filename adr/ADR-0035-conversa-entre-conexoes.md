# ADR-0035: a conversa entre conexões mora na mesma tabela da conversa do achado

**Status:** aceito
**Data:** 2026-12-18

## Contexto

Em 06/12/2026 o cliente decidiu que pessoas **conectadas** conversam pela
plataforma, além da conversa de quem encontra o pet e aciona o tutor: *"agora temos
a parte de adicionar os usuários, eles podem se conectar e conversar pela
plataforma"*. O site já anuncia isso. Em 18/12/2026 ele aprovou a construção: abrir
(ou reabrir) a conversa entre duas pessoas com conexão aceita, um botão + na aba de
mensagens que abre a lista das conexões com busca, e um botão "Mensagem" no perfil.

Até aqui isso era impossível por construção. A migração `20260922000012` fez
`conversations.found_report_id NOT NULL UNIQUE` e escreveu o porquê: a conversa
nasce de um aviso "e de nada mais", e o contrato não tinha operação que criasse
conversa. A matriz de capacidades declarou `conversa_entre_pessoas` em 02/11/2026 e
a deixou desligada, porque não havia conversa entre pessoas para travar.

## Decisão

1. **Mesma tabela, coluna `origin`.** `conversations.origin` vale `found_report`
   (o aviso do achado) ou `connection`. `found_report_id` e `pet_id` deixam de ser
   `NOT NULL`, e o `CHECK conversations_uma_origem` exige exatamente uma origem: a
   do achado com aviso e pet, a de conexão sem aviso, sem pet e sem caso. O
   `DEFAULT` é `found_report`, então os caminhos que já inserem conversa continuam
   valendo sem mudança, e um `INSERT` de conexão que esquecesse a origem seria
   recusado pelo `CHECK`.

   Uma segunda tabela foi descartada porque tudo o que as duas conversas têm em
   comum já está pendurado em `conversations.id`: mensagens e redação, leitura por
   lado, contador do sino, bloqueio por lado, denúncia por lado, fila do painel,
   remoção por moderação e retenção para revisão. Duplicar essas peças, ou juntá-las
   por `UNION` em toda leitura, abriria um lugar por regra onde uma cópia podia
   esquecer o bloqueio ou a conta desabilitada.

2. **Os lados continuam `tutor` e `finder`, como POSIÇÕES.** Na conversa de
   conexão `tutor_user_id` é o menor id do par e `finder_user_id` o maior (`CHECK`).
   O papel é a chave de `conversation_reads`, `blocked_by_role`, `sender_role` e
   `conversation_reports.reporter_role`; renomear seria reescrever cinco tabelas e
   o contrato por um nome. O contrato diz em `Conversation.origin` que ali os papéis
   são posições, e o app nunca escreve "tutor" ou "quem achou" numa conversa de
   conexão. O rótulo neutro de quem não tem nome a mostrar é `Conexão`.

3. **Uma conversa por par.** Índice único parcial `(tutor_user_id, finder_user_id)
   WHERE origin = 'connection'`. Como o par é ordenado, os dois lados abrindo ao
   mesmo tempo caem na mesma linha (`ON CONFLICT DO NOTHING`), e a segunda chamada
   devolve a que existe.

4. **Abrir: `POST /v1/conversations` com `{ handle }`** (`openConnectionConversation`,
   etiqueta `conversations`). O apelido é o endereço que o app já tem nas duas
   portas (`ConnectedPerson.handle` e `PersonProfile.handle`). O recorte inteiro
   mora no `WHERE` do `INSERT` e da leitura da conversa existente (ADR-0021):
   conexão aceita, contas habilitadas dos dois lados, sem bloqueio em sentido
   nenhum, perfil não denunciado por quem chama, apelido de pessoa e não o próprio.
   Qualquer falha é o mesmo 404. `201` quando nasce, `200` quando já existia.

   Não foi possível usar `/people/{handle}/...` nem pôr a operação na etiqueta
   `connections`: os portões `perfil-de-terceiro-nao-expoe-pet-nem-timeline` (dois
   caminhos `/people`, quatro operações) e `conexao-nao-expoe-lista-nem-identificador`
   (seis operações, nenhuma endereçada a pessoa) fecham as duas formas, e as duas
   razões continuam valendo.

5. **Conexão desfeita ou bloqueio entre os dois: só leitura, `status: closed`.** A
   conversa continua na lista dos dois, o histórico continua legível e a denúncia
   continua aceita. Os dois motivos saem com o mesmo valor da conta desabilitada, e
   não `blocked`: desfazer não avisa ninguém e bloquear é silencioso. Quando a
   conexão volta a ser aceita, abrir devolve a mesma conversa, aberta. Na conversa
   do achado nada disso muda: o bloqueio entre pessoas continua não fechando o canal
   de um pet achado (`20261018000031`).

6. **A exigência de canal de 02/11/2026 é ligada, e só aqui.** `conversa_entre_pessoas`
   (e-mail ou telefone verificado) passa a valer ao abrir a conversa de conexão e ao
   enviar mensagem nela, por `exigencia-da-conversa-de-conexao.ts`, que recorta a
   origem antes de consultar a matriz. A conversa do achado continua livre do início
   ao fim, e `portao-conversa-do-achado-e-livre` mede isso.

7. **Sem foto na mensagem da conversa de conexão.** A intenção de envio de foto é
   endereçada pelo aviso, que essa conversa não tem; `photo_reaches_other_side` sai
   `false` e o app esconde o botão.

## Consequências

- A fila do painel (`fila_de_moderacao`) juntava `pets` com junção interna na perna
  da conversa, e a denúncia de uma conversa de conexão sumiria da fila calada. A
  visão é recriada com `LEFT JOIN`, e o assunto da linha cai para "Conversa entre
  conexoes".
- A contagem do "falso achador em série" (`contarCasosDistintosDaConta`) passa a
  recortar `origin = 'found_report'`: na conversa de conexão `finder_user_id` é
  posição, e quem conversa com três conexões num dia seria retido.
- **Conexão sem apelido não pode ser endereçada.** Em 03/11/2026 eram 22 de 61
  contas. A pessoa aparece na lista de escolha do app, sem toque, como já aparece
  em "Minhas conexões". Dar endereço a ela pede ou apelido obrigatório, ou o `ref`
  da aresta em `ConnectedPerson`, que o portão de conexões proíbe hoje. As duas são
  decisão do cliente.
- O apagamento definitivo de 30 dias continua sem cortar as cascatas da conversa
  (sub-decisão 7 de 28/11/2026, pendente). O `CHECK` não exige `finder_user_id`
  preenchido na conversa de conexão, para que um `DELETE FROM users` não seja
  recusado por causa dela.

## Adendo de 18/12/2026: apelido obrigatório

O cliente aprovou as telas, manteve a exigência de canal confirmado e escolheu a
opção (a) para a conexão sem apelido: *"segue com a opção a"*. O apelido passa
a ser obrigatório, e quem não tem é convidado a criar um ao abrir o app.

- **O app exige, o contrato não muda.** O cadastro recusa o apelido vazio. A
  conta sem apelido, depois de entrar ou ao abrir o app já logada, só anda pela
  tela "Escolha seu apelido", que grava por `updateMe` (a mesma rota de "Dados
  pessoais", com a mesma faixa, o mesmo filtro e as mesmas três sugestões
  derivadas do que foi digitado). Quem põe a tela na frente é o `redirect` do
  roteador, e não um `if` em cada tela.
- **Bloqueia, não se adia.** Saem dela só duas coisas: sair da conta, e o
  socorro ao pet achado (plaquinha, leitor, caso público, aviso de achado), que
  funciona até sem conta e não pode esperar um apelido.
- **`registerUser` continua com `handle` opcional.** O app 1.0.0 publicado cria
  conta sem a chave, e torná-la obrigatória seria quebra de contrato para quem
  ainda não atualizou. Essas contas caem na tela de escolha quando a pessoa
  atualizar. Quando o 1.0.0 sair de circulação, o caminho é o nomeado: `required`
  com dispensa datada.
- **Sem sugestão a partir do nome.** O produto sugere apelido a partir do que
  foi digitado, nunca do nome: o apelido *"não tem relação com informações
  pessoais"* (cliente, 18/10/2026).
- Na "Nova mensagem", a conexão sem apelido continua sem toque, com a linha
  "Ainda sem apelido". O estado é de passagem.
