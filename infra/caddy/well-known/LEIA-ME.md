> **Status:** rascunho
> **Atualizado:** 2026-10-27

# Os arquivos de associacao de deep link

Servidos pela borda em `/.well-known/`, estaticos, com `application/json` e
**sem redirecionamento**. Quem os busca e o sistema operacional do aparelho, nao
o navegador: o Android e a Apple exigem 200 direto, e um redirecionamento aqui
invalida a associacao nas duas plataformas **sem produzir erro em lugar nenhum**.

Nao sao servidos pela aplicacao (ADR-0017: o back-end nao serve HTML nem
estatico do dominio da plaquinha). Pelo ADR-0028 item 6 os arquivos ficam AQUI,
servidos pela borda e fora da imagem do site, e o trecho `(associacao_deep_link)`
do `Caddyfile` e importado por TRES blocos -- a origem da aplicacao, o apex do
site e o host da tag -- para que as copias nao possam divergir.

## 2026-10-27, BICHUS-301: este arquivo deixou de servir so deep link

O passkey entrou (credencial digital depois do cadastro). Duas mudancas no
`assetlinks.json`, e as duas sao necessarias:

### 1. A relacao `get_login_creds`

`delegate_permission/common.handle_all_urls` e **deep link e so isso**. Ela nao
habilita passkey. Quem habilita o Android a entregar credencial WebAuthn ao app
e `delegate_permission/common.get_login_creds`. As duas convivem no MESMO
enunciado (um objeto, duas relacoes) e nao em dois objetos.

Isso foi deliberado: `infra/verificacao/verificar_borda_local.py` le a digital
por INDICE -- `d[0]["target"]["sha256_cert_fingerprints"]`. Dois objetos
separados fariam o verificador conferir um e ignorar o outro, e as duas copias
divergiriam exatamente como o ADR-0028 item 6 existe para impedir. Um objeto com
duas relacoes mantem o verificador correto e a digital escrita uma unica vez.

### 2. A digital de DEBUG entrou, e o que isso custa

```
5D:7A:C5:50:5F:C6:C4:77:28:F9:86:75:F8:F9:7E:9A:64:27:AB:95:4A:2E:B7:74:B8:FF:72:6F:CA:3F:12:55
```

**De onde ela saiu, medido em 27/10 e nao deduzido.** Os APKs sao assinados por
`APK Signature Scheme v2` e **nao tem assinatura v1**: `keytool -printcert
-jarfile` responde `Not a signed jar file` nos 31 arquivos de
`workspace/artefatos-app/`. A digital foi extraida parseando o *APK Signing
Block* (par de id `0x7109871a`), pegando o primeiro certificado do
`signed data` e tirando o SHA-256 do DER. Duas conferencias independentes
fecharam no mesmo valor:

- `openssl x509 -inform DER -noout -fingerprint -sha256` sobre o certificado
  extraido (controle positivo do parser: o certificado decodifica, e
  `subject=CN=Android Debug, O=Android, C=US`);
- `keytool -list -v -keystore ~/.android/debug.keystore -storepass android`,
  alias `androiddebugkey`.

**Os 31 APKs tem UMA unica digital.** Medido, nao suposto: a extracao rodou nos
31 e `sort -u` devolve uma linha. Isso confirma o que o cliente afirmou em 25/10
("os dez tem o mesmo certificado") e e o que torna o passkey utilizavel nos
APKs que ele ja instalou.

**A ressalva de 22/09 CONTINUA VERDADE, e agora tem fronteira medida.** O texto
anterior deste arquivo dizia para nao preencher porque a digital de debug nao e
estavel: `~/.android/debug.keystore` e gerado pela cadeia de ferramentas em cada
maquina, com senha e DN fixos mas **par RSA sorteado** (medido em 22/09: tres
`keytool -genkeypair` identicos, tres digitais diferentes). Isso nao foi
refutado. O que a medicao de 27/10 acrescenta e o alcance:

- os 31 APKs ja distribuidos **batem** com esta digital, porque todos sairam
  desta mesma maquina;
- um APK construido em OUTRA maquina **nao vai bater**, e ali o deep link e o
  passkey falham **em silencio**, sem erro em lugar nenhum.

Preencher foi escolhido porque a BICHUS-106 ja autorizou em 17/09 registrar a
digital de debug e troca-la pela de release no dia da publicacao, e porque o
caminho de distribuicao real hoje e APK construido aqui e instalado a mao. O
preco e o de cima, e esta escrito para nao virar surpresa: **enquanto nao houver
keystore de debug compartilhado, quem construir o app noutra maquina tem de
trocar esta linha pela digital dela, ou o passkey nao funciona no aparelho dele.**

### 3. A digital de RELEASE FALTA

O array `sha256_cert_fingerprints` tem **uma** entrada e precisa de **duas**.
A segunda e a do certificado de publicacao, que **ainda nao existe**:

- `app/android/app/build.gradle.kts` ainda tem `buildTypes.release` usando
  `signingConfigs.getByName("debug")` -- o APK de release e assinado com a chave
  de DEPURACAO;
- nao existe keystore de release, e o `.gitignore` exclui `*.keystore`;
- a dispensa `apk-assinado` em `.github/quality-gates.yml` descreve isso.

JSON nao aceita comentario, entao o lugar de registrar a vaga e aqui. **No dia
da publicacao, acrescente a digital de release como SEGUNDO elemento do array e
nao remova a de debug** enquanto houver APK de debug instalado em campo: o
Android aceita qualquer digital da lista, e remover a primeira tranca o passkey
de quem ja cadastrou credencial. Se a publicacao usar *Play App Signing*, a
digital que entra e a do certificado que o Google gera, nao a do upload key.

### 4. O criterio 8 da BICHUS-39 ficou sem efeito AQUI, e segue de pe no outro

O criterio 8 pedia que, sem digital, o arquivo respondesse **503** e nunca 200
com lista vazia, porque o sistema operacional **cacheia a associacao quebrada**.
Para o `assetlinks.json` isso virou discussao sem objeto: a lista nao esta mais
vazia.

**Para o `apple-app-site-association` o conflito continua exatamente onde
estava** -- a borda serve 200 com `applinks.details` vazio, que e o que o
criterio 8 proibe. Nao foi resolvido aqui porque iOS esta dormente por decisao
do cliente (so Android, BICHUS-253) e porque escolher entre os dois desenhos e
de quem coordena. Fica dito para nao sumir.

## `webcredentials.apps` E `applinks.details` CONTINUAM VAZIOS: o iOS esta PENDENTE da conta Apple do cliente

**Estado em 28/10/2026, dito por extenso.** O app ja esta inteiramente fiado
para passkey no iOS (ver "O par do lado do app", abaixo). O que falta nao e
codigo: e **o Team ID**, e ele depende de uma identidade de equipe no Apple
Developer que **o cliente ainda nao conseguiu criar**. Ele pediu, nesta data,
para **deixar o iOS pendente**.

```json
"webcredentials": { "apps": [] }
```

**O valor que entra aqui quando a conta existir** e um so, nesta forma:

```json
"webcredentials": { "apps": ["<TEAM_ID>.app.bichu"] }
```

onde `<TEAM_ID>` e o Team ID de verdade da conta Apple Developer do cliente, e
`app.bichu` e o `PRODUCT_BUNDLE_IDENTIFIER` do alvo `Runner` -- o mesmo
`app.bichu` que o `assetlinks.json` usa como `package_name` no Android.

### SEM ESSA LINHA O PASSKEY NO iOS FALHA EM SILENCIO

E a parte que mais importa deste arquivo, e por isso esta em voz alta: com
`webcredentials.apps` vazio, **nao ha erro e nao ha log**. O
`ASAuthorizationPlatformPublicKeyCredentialProvider` simplesmente **nao abre
folha nenhuma**, e do lado do app esse desfecho e
`SemCredencialNoAparelho` -- exatamente o mesmo que "esta pessoa nunca
cadastrou uma passkey". O app nao tem como distinguir os dois, e **nao deve**:
e o mesmo caminho que leva quem usa senha de volta ao formulario, intacto.

Ou seja: nao existe sintoma. Nao ha nada na tela, nada no console e nada no
canal de observabilidade que diga "o iOS esta sem associacao". A unica forma de
saber e conferir **este arquivo**, servido, no host do `RP ID`.

### POR QUE VAZIO, E NAO UM VALOR DE ESPERA

Houve um valor aqui por algumas horas em 28/10/2026 -- `B7N53534HS.app.bichu`,
lido do `project.pbxproj` nao comitado da pasta de trabalho do cliente. **Ele
nao e um Team ID valido**: sobrou de alguma tentativa, e o cliente confirmou que
a identidade de equipe nao existe. O valor foi retirado, e a razao vale escrita
porque a tentacao de repetir isso e grande:

**arquivo servido declarando um Team ID que nao existe e PIOR que arquivo
vazio.** O vazio e honesto -- ele diz "o iOS nao esta ligado", e e o que este
texto confirma. O preenchido com valor falso **parece configurado**: o proximo a
olhar conclui que o iOS esta pronto, e so descobre o contrario depois de gastar
uma tarde atras de uma falha que, como esta dito acima, **nao tem sintoma**.

Nao ha valor de espera aceitavel aqui. Ou e o Team ID de verdade, ou e vazio.

### `applinks.details` continua vazio por OUTRO motivo, e nao pelo mesmo

Deep link no iOS e outra frente e continua dormente por decisao do cliente. O
conflito descrito acima -- a borda servindo 200 com `applinks.details` vazio,
que o criterio 8 proibe -- segue exatamente onde estava, e escolher entre os
dois desenhos continua sendo de quem coordena.

### O par do lado do app JA ESTA FEITO, e nao e trabalho a refazer

`webcredentials.apps` sozinho nunca bastaria: o binario precisa declarar o
Associated Domains, e o app precisa chamar a API nativa. As duas coisas estao
prontas e comitadas (BICHUS-301):

- `app/ios/Runner/Runner.entitlements` declara
  `com.apple.developer.associated-domains` com `webcredentials:hml.bichu.app` e
  `webcredentials:bichu.app` -- os dois hosts num binario so, porque o `RP ID` e
  o hostname de `WEB_BASE_URL` e portanto muda por ambiente;
- `CODE_SIGN_ENTITLEMENTS` aponta para ele nos dois xcconfig
  (`app/ios/Flutter/Debug.xcconfig` e `Release.xcconfig`), e nao no
  `project.pbxproj` -- ver o comentario la, que explica a colisao com a
  assinatura nao comitada do cliente;
- o pacote `passkeys` 2.23.1 e federado, e o lado iOS dele
  (`passkeys_darwin` 0.4.5) fala com o
  `ASAuthorizationPlatformPublicKeyCredentialProvider`. O app chama a MESMA
  funcao nas duas plataformas.

**Entao o caminho de ligar o iOS, quando a conta Apple existir, e: UMA LINHA
neste arquivo e um deploy da borda.** Nada de codigo. Nada de build diferente.
O entitlement ja esta no binario e a chamada nativa ja esta no Dart.

**E o Android nao e afetado por nada disto.** O `assetlinks.json` ao lado tem a
digital de debug **de verdade**, medida, com
`delegate_permission/common.get_login_creds`, e esta servido em
`hml.bichu.app` -- que e o host do `RP ID` de homologacao. O Android nao le este
arquivo.

## O `RP ID` do passkey, e por que ele e o HOSTNAME

O `RP ID` e o unico parametro do WebAuthn que **nao pode mudar depois**: trocar
invalida toda credencial ja emitida. Por isso ele foi escolhido antes da tela e
nao depois.

Ele e o **hostname de `WEB_BASE_URL`**, e a escolha custou uma volta que vale
registrar, porque a resposta obvia estava errada.

**Quem busca este arquivo e o Android, e ele busca NO HOST DO `RP ID`.** A
primeira versao usava o *dominio registravel* (`bichu.app` sempre), com o
argumento de que credencial do apex vale em qualquer subdominio. O argumento e
verdadeiro e a escolha era ruim: em homologacao `WEB_BASE_URL` e
`https://hml.bichu.app`, o `RP ID` sairia `bichu.app`, e o Android iria buscar o
`assetlinks.json` **no apex** -- que ainda responde pelos quatro registros A da
Squarespace (ver `infra/verificacao/associacao.yml`). O passkey **nao
funcionaria no ambiente em que o cliente testa**, e a falha seria silenciosa.

Com o hostname, cada ambiente busca no proprio host, e os tres blocos da borda
que importam `(associacao_deep_link)` ja servem o arquivo: a origem da aplicacao
(que em homologacao **e** `hml.bichu.app`), o apex do site e o host da tag
(ADR-0028 item 6).

**E producao nao perde nada**, porque la o hostname JA E o apex
(`WEB_BASE_URL=https://bichu.app`): o `RP ID` de producao continua sendo
`bichu.app`, que e o que faz a credencial valer em `www` e em `admin`, e o que
serve iOS depois por `webcredentials:bichu.app` com o
`apple-app-site-association` no mesmo apex -- o par que esta pasta serve.

**A guarda que impede o unico jeito de isso dar errado:** em `prod` e
`preprod`, `loadAppConfig` **recusa subir** se o hostname da web nao for o
proprio dominio registravel. Producao servindo de `www.bichu.app` emitiria
credencial que nao sobe para o apex, e corrigir depois exigiria invalidar todas.

O que foi **rejeitado**: `tag.bichu.app` prenderia a credencial ao host da
plaquinha, e um `RP ID` fixo de ambiente (`hml.bichu.app` em producao) seria
armadilha de via unica. A diferenca entre isso e o que esta feito e que aqui o
valor **acompanha** o ambiente e, em producao, e o apex por construcao.

**Consequencia que fica em aberto, e nao e de codigo:** credencial cadastrada em
homologacao tem `RP ID` `hml.bichu.app` e **nao vale** em producao. Isso e o
correto -- sao ambientes diferentes, e credencial de teste nao deve atravessar
--, mas quem testar em homologacao e depois instalar o APK de producao vai
precisar cadastrar de novo. Nao e defeito; e o que ter ambientes separados
significa.

## 2026-11-23: o portao conferia SE a lista tinha valor, nunca QUAL

O paragrafo que estava aqui dizia: *"com a digital preenchida, o caso
`assetlinks.json` passa a sair limpo"*. Estava certo e era o problema. Preencher
com a digital de DEBUG em 28/10 deixou o caso `assetlinks.json` **limpo**, e
limpo era mentira: o julgamento de `verificar_borda_local.py` era
`if valores: continue`, isto e, ele reclamava so de lista VAZIA. Medido em
23/11/2026 com o `apple-app-site-association` como controle positivo: o caso
`assetlinks.json` **nao produzia achado em data nenhuma** -- nem em 23/11, nem em
31/12/2026, nem em 01/01/2027, nem em 15/06/2030 --, porque a dispensa
`apk-assinado` nunca chegava a ser consultada; o `continue` vinha antes.

**E e exatamente o desfecho que a secao do Team ID deste arquivo previu por
escrito**, uma secao acima: "arquivo servido declarando um Team ID que nao existe
e PIOR que arquivo vazio... o preenchido com valor falso **parece
configurado**". Aconteceu com o Android, pela outra porta, e por 26 dias.

O conserto (decisao do cliente em 23/11/2026, verbatim: *"Sim, e passa a exigir a
digital certa"*) poe o ancora **fora** do arquivo que esta sendo conferido:
`infra/verificacao/digitais-de-associacao-por-destino.txt` declara, por destino,
a **impressao** da digital aceitavel -- nunca a digital. Sao tres estados no
lugar de dois: lista vazia, digital que casa com a declarada (**passa**) e
digital que nao casa com nenhuma (tratada como a vazia). Leia aquele arquivo
antes de mexer em qualquer um destes dois JSON.

**O QUE MUDA PARA QUEM FOR PREENCHER.** No dia da publicacao nao e mais uma
edicao, sao duas, e a segunda nao e opcional: a digital de release entra como
segundo elemento de `sha256_cert_fingerprints` **e** a impressao dela entra na
declaracao, nas linhas `DIGITAL ... digital-do-apk`. So o JSON nao deixa o portao
verde -- de proposito, porque era assim que ele ficava verde com a chave errada.

**E A CONSEQUENCIA ESTA PROGRAMADA.** A dispensa `apk-assinado` passou a ser
consultada de verdade: enquanto ela valer sai `[aviso]`, e no dia seguinte ao
`vence_em` dela o portao REPROVA, derrubando `make verificar` e o job da esteira.
A data que vale e a de `.github/quality-gates.yml` e **nao esta repetida** em
codigo nenhum (dois prazos para o mesmo insumo divergem, e o mais frouxo vence).
Medido em 23/11/2026: `apk-assinado` e `ios` estao em `vence_em: 2026-11-30`,
logo o vermelho comeca em **01/12/2026**; o cliente disse nesta data que a
dispensa vai para 31/12/2026, e quando essa redatacao entrar no
`quality-gates.yml` o vermelho anda para 01/01/2027 sozinho. **Quem vier achar
esse vermelho: ele foi programado, nao e regressao.** O caso
`apple-app-site-association` continua saindo como aviso pela mesma mecanica, pela
dispensa `ios`.

## 2026-12-18: as digitais do Play entraram, e a de debug ficou

O `sha256_cert_fingerprints` passou a servir exatamente a lista do JSON que o
Play Console gerou para `app.bichu`, colado pelo cliente nesta data, na ordem
do console: a de DEBUG desta maquina primeiro (a mesma de 28/10, que NAO saiu)
e tres digitais da Google depois. As relacoes continuam as duas de sempre,
`handle_all_urls` e `get_login_creds`, no mesmo objeto.

A secao 3 acima ("A digital de RELEASE FALTA") e de 28/10 e fica como esta:
ela descreve o estado daquele dia. O que mudou e que o segundo elemento que
ela pedia chegou, e chegou como tres, porque o console associa mais de uma
chave ao pacote e o JSON nao diz qual e qual. A chave de UPLOAD nao esta entre
elas, e nao deveria: o aparelho nunca a ve.

As impressoes das tres foram declaradas em
`infra/verificacao/digitais-de-associacao-por-destino.txt` para `local`, `hml`
e `prod`, e o portao `verificar_borda_local.py` passa a aprovar o caso
`assetlinks.json`. A dispensa `apk-assinado` SAIU de `.github/quality-gates.yml`
no mesmo dia (o registro do porque esta la, onde ela vivia), e o caso deixou de
ter dispensa: servir de novo uma lista sem as digitais do Play reprova duro, e
nao vira aviso. O caso da Apple continua com a dispensa `ios`.

No mesmo dia o app passou a declarar o filtro de App Links com
`android:autoVerify="true"` para `bichu.app` e `tag.bichu.app` (ver o
comentario no `AndroidManifest.xml`). Sem `www.bichu.app`: ele responde 308
tambem aqui, e associacao redirecionada nao vale.

## 2026-12-18, mais tarde: o Team ID chegou, e o arquivo da Apple deixou de estar vazio

O cliente abriu a conta Apple Developer e registrou o App ID `app.bichu` sob o
Team ID `PMGLXX95PP`, com as capabilities Associated Domains e Push
Notifications. As secoes de 28/10 acima ("CONTINUAM VAZIOS", "POR QUE VAZIO")
descrevem o estado daquele dia e ficam como estao. O de hoje:

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["PMGLXX95PP.app.bichu"],
        "components": [
          { "/": "/t/?*" },
          { "/": "/encontro/?*" },
          { "/": "/p/?*" }
        ]
      }
    ]
  },
  "webcredentials": { "apps": ["PMGLXX95PP.app.bichu"] }
}
```

(o arquivo servido leva tambem um `comment` por componente.)

**Os caminhos sao os do Android, no formato atual da Apple.** `components`
substitui o `paths` antigo (iOS 13 em diante). `?*` e "um caractere ou mais",
o equivalente exato do `..*` do `pathPattern` do Android: `/t/` sozinho e a
pagina de procurar codigo do site, que o app nao tem, e continua abrindo no
navegador.

**A unica diferenca para o Android, e ela e estrutural.** O Android separa os
hospedeiros em dois filtros (`tag.bichu.app` so com `/t/`), e o arquivo da
Apple nao tem como dizer hospedeiro: ele e lido EM cada hospedeiro, e este
arquivo e um so para os tres blocos da borda (ADR-0028 item 6). Entao no iOS
`tag.bichu.app/encontro/<x>` e `tag.bichu.app/p/<x>` tambem abrem o app, que
os manda para a tela inicial (`rotaDoLinkDoSite` em
`app/lib/roteamento/links_do_site.dart`). No navegador esses enderecos sao 404
na borda, e nenhum link nosso os gera. Separar exigiria um arquivo por
hospedeiro, que e a divergencia que o ADR proibe.

**O par do lado do app.** `app/ios/Runner/Runner.entitlements` ganhou
`applinks:bichu.app` e `applinks:tag.bichu.app` (os hospedeiros do Android;
`hml.bichu.app` fica de fora como la) e `aps-environment`. O
`project.pbxproj` ganhou `DEVELOPMENT_TEAM = PMGLXX95PP` nos tres blocos do
`Runner`, com assinatura automatica.

**O portao.** A impressao de `PMGLXX95PP.app.bichu` foi declarada para os tres
destinos em `infra/verificacao/digitais-de-associacao-por-destino.txt`, e
`verificar_borda_local.py` passou a julgar as DUAS listas deste arquivo, cada
uma como caso proprio e sem dispensa: a `ios` saiu de
`.github/quality-gates.yml`. O `--autoteste` tambem julga os dois arquivos
desta pasta, lidos do disco, contra a declaracao, nos tres destinos.

**O que isto ainda nao prova.** Que o iOS baixou e aceitou a associacao. A
Apple busca este arquivo pela CDN dela
(`app-site-association.cdn-apple.com`), com cache proprio, e so depois do
deploy da borda; a conferencia e num iPhone com o app instalado pelo
TestFlight, tocando num link `https://tag.bichu.app/t/<codigo>`.
