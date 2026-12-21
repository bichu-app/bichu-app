# ADR-0034: dois formulários públicos do site, sem conta, com dado pessoal guardado por prazo

**Status:** aceito
**Data:** 2026-12-06

## Contexto

Em 28/11/2026 o cliente fechou o modelo das seções do produto e, junto, decidiu
que o site institucional teria dois caminhos de entrada que **não exigem conta**:

> "o formulário de contato é público, aceita sem conta, com uma lista fechada de
> motivos; e quem tem um negócio pode pedir para entrar no Perto pelo próprio
> site, também sem conta"

São dois formulários com propósitos distintos:

1. **Interesse de estabelecimento** (página `estabelecimentos.astro`, botão "Quero
   cadastrar meu negócio"). Um dono de negócio pede para entrar no diretório
   `Perto`. Ele descreve o **próprio** negócio: nome, tipo, bairro, cidade,
   estado, CEP, um contato público (site ou Instagram) e um e-mail de resposta.
2. **Contato geral** (página `contato.astro`). Nome, e-mail, mensagem e um
   **motivo** de uma lista fechada de oito valores.

A máquina de ajuda que já existe (`createMyHelpRequest`, tabela `help_requests`)
**não serve**, e isso é medição e não preferência: ela exige sessão de conta
(`bearerAuth`), e os dois formulários são de quem ainda não tem conta nenhuma. A
dúvida de ajuda nasce logada; o contato do site nasce anônimo.

### O que a decisão obriga

Formulário público sem conta, com e-mail de resposta, guarda **dado pessoal** de
quem não tem conta. É a primeira vez no produto que o backend guarda nome e
e-mail de uma pessoa que nunca abriu conta. Isso aciona três obrigações que
andam juntas:

- **Retenção declarada.** As duas tabelas novas entram em
  `src/tools/portao-de-retencao-declarada.ts`, cada uma com janela de prazo e
  com esta ADR como decisão que a sustenta.
- **Privacidade publicada.** A política em
  `web/src/conteudo/juridico/privacidade.md` ganha as duas linhas, com prazo
  concreto na coluna "Por quanto tempo", nunca vago.
- **Teto por IP.** Sem conta não há ator a quem cobrar limite, então o teto é por
  endereço de origem (`dimension:[ip]`, `on_exceed:deny_429`), a dimensão
  genérica que `aplicacao-de-teto.ts` resolve sem credencial.

## Decisão

### 1. Dois endpoints públicos, sem `security`, caindo numa fila de trabalho humano

`POST /public/establishment-interest` e `POST /public/contact`, ambos sem
`bearerAuth`, ambos com `x-effects:[human_work]` (abrem trabalho para o painel,
não mudam dado do público) e teto por IP em duas janelas (5 por hora, 20 por
dia). A resposta é **202** com um recibo que traz só `reference` (o `ref` opaco)
e `created_at`. Nunca devolve o `id`, nunca ecoa o e-mail de volta: o portão de
contrato público (`portao-contrato-publico.ts`) proíbe e-mail, CEP e UUID interno
em resposta sem conta, e o recibo respeita isso de fábrica.

### 2. Lista fechada de oito motivos, exatamente a que o cliente aprovou

O enum `ContactReason` tem os oito valores aprovados em 28/11, palavra por
palavra: perdi meu pet, achei um pet, plaquinha da coleira, conta e acesso, sou
profissional e quero entrar, denunciar algo, privacidade e meus dados, outro
assunto. A migração grava o motivo como `text` com `CHECK IN (...)` dos oito
códigos, e o contrato o fecha no enum. Motivo fora da lista é recusado na borda,
não guardado para triar depois.

### 3. Interesse de estabelecimento é sobre o PRÓPRIO negócio, sem documento e sem terceiro

O formulário de interesse se inspira em `DirectorySuggestionInput`, mas é outra
coisa: lá a comunidade **sugere** um terceiro; aqui o dono fala do **próprio**
negócio e sem conta. Por isso não há CNPJ, não há CRMV, não há dado de pessoa
terceira e **não há imagem**. O que entra é o que um revisor do painel precisa
para decidir se o negócio entra no `Perto`: nome, tipo (os dez de
`ProfessionalKind`), cidade e estado, bairro e CEP opcionais, um contato público
(site ou Instagram) e o e-mail de resposta. O CEP é guardado **para o revisor**,
não para o público, e por isso não é marcado como coluna que nunca sai do
servidor.

### 4. A retenção é de 180 dias, e esse prazo está escrito aqui

As duas tabelas guardam dado pessoal de quem não tem conta, e esse dado não pode
viver para sempre. O worker de expurgo apaga por prazo:

- **as mensagens de contato do site são apagadas 180 dias** depois de criadas;
- **os pedidos de estabelecimento do site são apagados 180 dias** depois de
  criados.

Cento e oitenta dias é a janela que cobre o ciclo de triagem do painel com folga
(um pedido de estabelecimento pode esperar semanas por um revisor) e ainda assim
não acumula dado pessoal indefinidamente. O corte é `now - 180 dias`, calculado
no worker a partir do relógio, e o `deleteFrom` com predicado de tempo vive numa
função solta por tabela (`expurgarContatosDoSiteVencidos`,
`expurgarInteressesDoSiteVencidos`), para que o portão de retenção encontre
exatamente um expurgo por tabela declarada.

Quando o item é atendido pelo painel, `attended_at` é preenchido, mas a linha
**não** é apagada no ato: ela segue o mesmo prazo de 180 dias. Atender é marcar
trabalho feito, não é expurgo.

### 5. Fica FORA desta rodada, de propósito

- **Ligar as páginas do site aos endpoints.** O contrato e os tipos gerados
  ficam prontos; quem conecta `contato.astro` e `estabelecimentos.astro` é a
  frente do site, depois da mescla. Esta frente é só a máquina de trás.
- **Guardar o texto legal aceito.** Estes formulários não pedem aceite de termos;
  não há `terms_version` a guardar.
- **Imagem.** Nenhum dos dois aceita arquivo. Interesse de estabelecimento é
  texto; o revisor pede foto depois, por fora, se precisar.

## Consequências

**O que fica melhor.** O site passa a ter dois caminhos de entrada sem atrito,
que era o que o cliente pediu: quem perdeu um pet ou tem um negócio fala com a
Bichu sem precisar abrir conta primeiro. O trabalho cai numa fila do painel, no
mesmo desenho da `FilaDeAjuda`, então o backoffice não ganha paradigma novo.

**O que custa.** Duas tabelas novas com dado pessoal de pessoa sem conta, a
primeira vez que o produto guarda isso; duas entradas novas no portão de
retenção; duas linhas novas na política de privacidade. O teto por IP protege
contra abuso de formulário aberto, mas IP não identifica pessoa: um prédio
inteiro atrás de um NAT divide o mesmo teto, e isso é aceito, porque a alternativa
(exigir conta) mataria o propósito.

**O que continua aberto.** Não foi medido em produção quantos recados por dia
chegam, então o teto de 5 por hora por IP é palpite informado, não número
calibrado. Se o volume legítimo esbarrar no teto, o número se afrouxa sem mexer
em tabela nem em contrato, só na definição da rota.

## Emenda 1 (19/12/2026): desafio anti-robô nos dois formulários

**Contexto.** Chegaram ao painel, em "Recados do site", recados de robô pelo
formulário de contato. O teto de 5 por hora por IP não segura robô que troca de
IP. O cliente pediu, nas palavras dele, "o recaptcha nos dois formulários de
contato e indicação". "Indicação" aqui é o formulário de estabelecimento
(`/estabelecimentos#cadastro`, `site_establishment_interest`), que é o outro
recado que o painel lista. A sugestão de estabelecimento de dentro do app
(`suggestDirectoryEntry`) exige conta e fica fora.

**Decisão.**

1. **O mesmo desenho do login do painel, e o mesmo verificador.** Cabeçalho
   `X-Captcha-Token`, **obrigatório** nas duas operações, avaliado pelo
   `VerificadorDeCaptcha` do `admin-access` (reCAPTCHA Enterprise, chave de
   pontuação, invisível) ANTES de qualquer conferência de campo e antes de
   gravar. Ação esperada `site_contact` e `site_establishment_interest`, uma
   por formulário: token de um formulário não vale no outro nem no painel.
   Nota mínima 0,5, a mesma do painel. Token ausente, inválido, de outra ação,
   de outro host ou de nota baixa responde 403 `captcha-rejected` e nada é
   gravado nem avisado. A recusa vai ao log (`site.form.captcha_rejected`, com
   o formulário e a nota), sem token e sem dado do formulário.
2. **O host também é conferido, aqui e não no painel.** O verificador ganhou o
   `hostEsperado` opcional: os formulários exigem que o token tenha sido
   colhido no host de `WEB_BASE_URL`. A chave aceita `bichu.app` e todos os
   subdomínios, então sem isso um token colhido em outra página nossa valeria
   aqui. O login do painel segue sem a conferência, como estava.
3. **A chave é a do destino, a mesma do painel.** As duas chaves do projeto
   (`bichu-app-hml`, `bichu-app`) já admitem o domínio `bichu.app`, que cobre
   `hml.bichu.app`: não há chave nova nem domínio novo a cadastrar. O site
   lê `CAPTCHA_SITE_KEY` em tempo de execução, a MESMA variável com que a
   `api` avalia, repassada pelo `compose.yaml`: as duas não têm como divergir,
   e a imagem do site continua promovida por digest sem chave assada.
4. **O Google só entra nas duas páginas, e só quando a pessoa começa a
   preencher.** A CSP de `/contato` e `/estabelecimentos` ganha
   `https://www.google.com/recaptcha/` e `https://www.gstatic.com/recaptcha/`
   em `script-src` e os dois endereços do reCAPTCHA em `frame-src`, por página
   e só com chave. Nenhuma outra página muda, e a regra do ADR-0028 (nenhum
   script de terceiro em página que carrega token) segue intacta: estas duas
   não carregam. O script do site baixa o do Google no primeiro foco ou toque
   no formulário, ou no envio. O selo flutuante fica escondido, e o aviso
   obrigatório do Google aparece em português ao pé do botão, com os links.
5. **Sem script não há token, e a recusa não é muda.** Quem envia sem
   JavaScript, ou com o Google bloqueado, recebe a página de volta preenchida,
   com o aviso do que aconteceu e o e-mail de contato como saída. É o preço
   aceito: o ADR-0020 (ausência de token nunca recusa) vale para as entradas do
   produto, e estes dois formulários são abertos a quem não tem conta, que é
   exatamente o alvo do robô.

**Pendente, e é do cliente.** A Política de Privacidade (item 6) diz hoje que
o reCAPTCHA "não é usada no app nem no site". O texto novo foi proposto ao
cliente e NÃO entra por esta frente: esta mudança não pode ir ao ar antes de a
política nova ser publicada.
