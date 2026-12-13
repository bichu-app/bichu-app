#!/usr/bin/env python3
"""Portao do VALOR das `--dart-define` DENTRO do APK.

POR QUE ESTE ARQUIVO EXISTE
===========================

Em 19/10/2026 o cliente pediu *"um metodo que force a atualizacao do app quando
realizarmos um novo deployment em producao"*. O mecanismo foi construido e
provado: tabela `app_version_policy`, rota `GET /v1/app/version-status`,
veredito de tres valores, tela de bloqueio que nao fecha, e falha de rede
LIBERANDO o uso.

So que o app nao mandava a propria versao. `--dart-define=APP_VERSION` nao
entrava em comando de build nenhum: `verificar-apk.sh` passava `API_BASE_URL`,
`ENVIRONMENT`, `TERMS_VERSION`, `TERMS_URL` e `PRIVACY_URL`, e nada mais. Sem a
versao, `PortaoDeVersao._perguntar` cai no `if (versao == null ...) return;` e o
mecanismo fica **inerte em silencio** -- lado seguro, mas desligado. Interruptor
de emergencia que nao esta ligado em nada e pior que nao ter interruptor,
porque alguem vai contar com ele.

MEDIDO em 19/10/2026, com o script como estava: `sh verificar-apk.sh` saiu
`exit 0`, imprimiu "APROVA", e `1.0.0` aparecia **zero** vezes nos tres
`libapp.so` do pacote. O portao de APK que existia confere zip, manifesto, dex
e `libapp.so` -- nada disso olha para DENTRO do Dart compilado.

POR QUE O PORTAO MEDE O VALOR, E NUNCA O NOME DA CHAVE
======================================================

O instinto e procurar `APP_VERSION` no binario. Isso nao prova nada, por duas
razoes opostas, e as duas foram MEDIDAS no `libapp.so` de release de
19/10/2026:

- `API_BASE_URL` aparece **2** vezes mesmo quando o valor esta certo, porque
  `app_config.dart` usa a constante da chave numa mensagem de erro de runtime
  (`'Passe --dart-define=$variavel=<url> ...'`). Presenca da chave nao diz nada
  sobre o valor.
- `APP_VERSION` aparece **0** vezes, mesmo quando o define E passado: ela so
  aparece como argumento de `String.fromEnvironment`, que o compilador dobra em
  constante, e o nome e descartado. Ausencia da chave tambem nao diz nada.

Entao o portao procura **o valor**, byte a byte, com `bytes.count` -- e nao com
`grep` nem com `iconv -t UTF-16LE | grep -c`, que devolve numeros absurdos por
casamento espurio e NAO serve de prova.

A STRING DE CONTROLE, E POR QUE ELA E OBRIGATORIA
=================================================

Sem uma string que se SABE presente, o portao nao distingue "o valor nao entrou
no binario" de "a minha busca nao funciona" -- e a segunda hipotese aprova um
binario vazio ou reprova um binario correto, as duas em silencio. O controle e
o valor de `API_BASE_URL` (`hml.bichu.app`), MEDIDO presente (1 vez) no mesmo
`libapp.so` em que `1.0.0` estava ausente. Controle ausente e REPROVA com outra
mensagem, de proposito: o diagnostico e diferente.

O PARAMETRO DO MAPA, E A CICATRIZ QUE ELE FECHA
===============================================

Em 19/10/2026, gerando APK e iOS, os seis `--dart-define` foram passados por uma
VARIAVEL DE SHELL e o `--dart-define-from-file=config/mapa.json` se perdeu em
SILENCIO: build `exit 0`, `hml.bichu.app` presente, parametro do mapa AUSENTE.
Refeito com os parametros literais, apareceu. Por isso o portao tambem cobra o
valor de `config/mapa.json` dentro do binario: a familia nao e "esqueci o
APP_VERSION", e "um define se perdeu e o build nao reclamou".

O MANIFESTO, E O QUE ELE FECHA
==============================

O valor de `APP_VERSION` tem de ser o MESMO que o `versionName` do pacote --
duas origens divergem no dia em que alguem passar `--build-name` diferente. O
`AndroidManifest.xml` de dentro do APK e XML BINARIO, e a reserva de strings
dele e UTF-16LE: `1.0.0` aparece 1 vez em `utf-16-le` e 0 vezes em `utf-8`
(medido). O portao cobra a versao na reserva de strings do manifesto, o que
prova que o Gradle estampou a MESMA cadeia que foi para o Dart.

LIMITE HONESTO: o portao confere a presenca da cadeia na reserva de strings, e
nao a amarracao do atributo `android:versionName` a ela. Parsear o chunk de
atributos do XML binario pediria um analisador completo de AXML; a presenca na
reserva ja reprova o caso que interessa (Gradle estampou OUTRA versao, entao a
nossa nao esta la).

Uso:
  python3 infra/verificacao/verificar_versao_no_apk.py --apk <apk> \
      --versao <versao> --controle <cadeia> --mapa app/config/mapa.json
  python3 infra/verificacao/verificar_versao_no_apk.py --autoteste

Saida: 0 aprovado, 1 reprovado.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

# O Dart compilado em AOT viaja em `lib/<abi>/libapp.so`. O build de release
# produz tres ABIs (arm64-v8a, armeabi-v7a, x86_64 -- medido em 19/10/2026), e o
# portao cobra o valor em TODAS: aprovar porque uma delas tem o valor deixaria
# passar um pacote que bloqueia num aparelho e nao noutro.
PADRAO_DO_LIBAPP = "libapp.so"
MANIFESTO = "AndroidManifest.xml"

# O BUNDLE DE LOJA (`.aab`), 12/12/2026. O mesmo conferidor mede os dois
# pacotes, porque o que ele le e o MESMO `libapp.so`: so muda onde ele mora.
#
# MEDIDO no bundle de producao de 10/12/2026
# (`bichu-prod-1.0.0-2008-e9320cf8.aab`): o Dart viaja em
# `base/lib/<abi>/libapp.so`, nas mesmas tres ABIs, e o manifesto fica em
# `base/manifest/AndroidManifest.xml`. Esse manifesto NAO e o XML binario do
# APK: e protobuf, e as cadeias dele sao UTF-8 -- `1.0.0` aparece 1x em `utf-8`
# e 0x em `utf-16-le`, o inverso exato do APK. Procurar UTF-16LE num bundle
# reprovaria todo bundle correto.
#
# O pacote e tratado como bundle SO quando nao tem nenhum `lib/<abi>/libapp.so`
# na raiz: APK continua sendo lido exatamente como era.
PREFIXO_NO_AAB = "base/lib/"
MANIFESTO_NO_AAB = "base/manifest/AndroidManifest.xml"


# ---------------------------------------------------------------------------
# A ARMADILHA DO `localhost` (03/11/2026), E AS DUAS PECAS QUE ELA EXIGIU AQUI
# ===========================================================================
#
# Esta e a MESMA armadilha fechada no portao do iOS no mesmo dia, e ela estava
# aberta aqui pelo mesmo motivo -- e com uma entrega errada no historico, nao
# so com um risco teorico.
#
# MEDIDO em 03/11/2026 no banco de dados do `make` deste repositorio:
#
#   make -pn | grep '^API_BASE_URL'                  -> http://localhost:<porta>
#   API_BASE_URL=... make -pn | grep '^API_BASE_URL'  -> http://localhost:<porta>
#   make -pn API_BASE_URL=... | grep '^API_BASE_URL'  -> o valor passado
#
# A PORTA NAO E FIXA, E ISSO REFORCA O CONSERTO. Ela vem de `portas.local.mk`,
# gerado por `infra/escolher-portas.py`, e muda por maquina E por worktree --
# MEDIDO em 03/11/2026, na mesma maquina e no mesmo dia: `3200` num worktree e
# `3400` noutro. Um controle positivo tirado dessa variavel nao e so
# autoaprovacao: ele concorda com um valor que nem e estavel entre duas copias
# do mesmo repositorio.
#
# O `Makefile` atribui com `:=`, entao o AMBIENTE NAO SOBREPOE e so a LINHA DE
# COMANDO vence. E `verificar-apk.sh` montava a cadeia de CONTROLE POSITIVO a
# partir de `$API_BASE_URL`, a MESMA variavel que o build usara: com
# `localhost:<porta>` ali, o controle positivo era `localhost:<porta>`, ele era
# achado no `libapp.so` e o portao APROVAVA um APK apontado para a maquina
# local. Controle que sai do valor medido nao e controle: e autoaprovacao.
#
# AS DUAS PECAS NOVAS, e as duas precisam existir:
#
# `--controle-negativo` -- ele NAO EXISTIA neste portao. Sem ele, a hipotese "a
#   minha busca casa qualquer coisa" nunca foi medida aqui, e e justamente ela
#   que invalidaria todo achado de PRESENCA -- inclusive o de endereco
#   proibido. A conferencia nova nao teria valor sem esta.
#
# `--proibido` -- mede o BINARIO e nao depende de variavel nenhuma. E a unica
#   das duas travas que funciona em `--conferir <apk pronto>`, onde nao existe
#   variavel de build para comparar com nada.
#
# A ORDEM, por `libapp.so`: NEGATIVO -> PROIBIDOS -> POSITIVO -> versao...
#
# Nenhuma conclusao de AUSENCIA vale antes do controle positivo -- essa regra
# continua. Mas achado de PRESENCA nao precisa dele: encontrar bytes que ESTAO
# no arquivo se valida sozinho, e o unico jeito de mentir e a busca casar o que
# nao esta, que e o que o controle NEGATIVO mede.
#
# ISSO TROCA O DIAGNOSTICO NO CASO QUE IMPORTA. Um APK compilado para
# `localhost` nao tem o host esperado dentro: na ordem antiga ele reprovava por
# "a STRING DE CONTROLE nao esta em <libapp.so>", que diz "a medicao nao vale"
# e manda procurar defeito na medicao. Agora reprova por endereco de maquina
# local, que e o que realmente aconteceu.
#
# POR QUE A FORMA DE URL, E NUNCA A PALAVRA PELADA
# ================================================
#
# MEDIDO em 03/11/2026 em `bichu-hml-fb8e5c2d-02-11.apk`, um APK CORRETO de
# homologacao, nos TRES `libapp.so` (e nao num deles e extrapolado):
#
#   lib/arm64-v8a/libapp.so    (10.945.416 b): 'localhost' 1x, 'http://localhost' 0x
#   lib/armeabi-v7a/libapp.so  (12.304.968 b): 'localhost' 1x, 'http://localhost' 0x
#   lib/x86_64/libapp.so       (11.207.560 b): 'localhost' 1x, 'http://localhost' 0x
#
# A palavra pelada esta na tabela de simbolos do runtime do Dart (no binario de
# iOS do mesmo commit ela aparece vizinha de `BackdropFilter` e `get:isEven`),
# e nao e a URL do produto. `127.0.0.1` da 0x nos tres.
#
# Proibir a palavra pelada reprovaria TODOS os APKs corretos do projeto, nas
# tres ABIs. Por isso o que se proibe e a FORMA DE URL, e existe uma isca que
# guarda exatamente este falso positivo -- para que ninguem "conserte" o portao
# proibindo a palavra.
#
# POR QUE SO UTF-8 AQUI, e nao UTF-8 + Latin-1 como no portao do iOS: os
# enderecos proibidos sao ASCII puro, e ASCII tem os MESMOS bytes nas duas
# codificacoes. Medir duas vezes daria o mesmo numero. O portao do iOS mede nas
# duas porque la ha alvo ACENTUADO (o `MAP_USER_AGENT` da isca dele); aqui essa
# diferenca de semantica de medicao ja existia antes deste conserto e NAO foi
# mexida, porque mudar como o portao do APK conta e outro assunto, com outra
# medicao.
# ---------------------------------------------------------------------------


class Reprova(Exception):
    """Reprovacao com motivo legivel. Quem chama imprime e sai 1."""


def _bytes_do_zip(apk: str) -> tuple[dict[str, bytes], bytes, str, str]:
    """Devolve `{caminho: conteudo}` dos `libapp.so`, o manifesto bruto, o
    caminho do manifesto dentro do pacote e a codificacao das cadeias dele.

    **Reprova quando nao acha.** Portao que nao encontra o que conferir fica
    verde por vazio, e e assim que esta classe de defeito passa despercebida.
    """
    if not os.path.isfile(apk):
        raise Reprova(
            f"nao existe arquivo em {apk}. Sem o pacote nao ha o que medir, e "
            "portao que nao consegue medir precisa reprovar, nunca aprovar"
        )
    try:
        with zipfile.ZipFile(apk) as z:
            nomes = z.namelist()
            libapps = {
                n: z.read(n)
                for n in nomes
                if n.startswith("lib/") and n.endswith("/" + PADRAO_DO_LIBAPP)
            }
            nome_do_manifesto, codificacao = MANIFESTO, "utf-16-le"
            if not libapps:
                libapps = {
                    n: z.read(n)
                    for n in nomes
                    if n.startswith(PREFIXO_NO_AAB)
                    and n.endswith("/" + PADRAO_DO_LIBAPP)
                }
                if libapps:
                    nome_do_manifesto, codificacao = MANIFESTO_NO_AAB, "utf-8"
            manifesto = (
                z.read(nome_do_manifesto) if nome_do_manifesto in nomes else b""
            )
    except zipfile.BadZipFile as erro:
        raise Reprova(
            f"{apk} nao abre como zip ({erro}). APK e um zip; o que esta ali "
            "nao e um APK"
        ) from erro
    if not libapps:
        raise Reprova(
            f"{apk} nao contem nenhum lib/<abi>/{PADRAO_DO_LIBAPP} (APK) nem "
            f"{PREFIXO_NO_AAB}<abi>/{PADRAO_DO_LIBAPP} (bundle). O codigo "
            "Dart compilado nao entrou no pacote, e e nele que os valores de "
            "`--dart-define` moram"
        )
    if not manifesto:
        raise Reprova(
            f"{apk} nao contem {nome_do_manifesto}. Sem ele nao ha como "
            "conferir que o `versionName` estampado pelo Gradle e o mesmo que "
            "foi para o Dart"
        )
    return libapps, manifesto, nome_do_manifesto, codificacao


def _valores_do_mapa(caminho: str) -> dict[str, str]:
    """Os valores de `--dart-define-from-file`, lidos do MESMO arquivo que o build passa."""
    if not os.path.isfile(caminho):
        raise Reprova(
            f"nao existe {caminho}, que e o arquivo de "
            "`--dart-define-from-file` do comando de build. Sem ele o portao "
            "nao sabe quais valores cobrar"
        )
    with open(caminho, encoding="utf-8") as f:
        dados = json.load(f)
    valores = {k: v for k, v in dados.items() if isinstance(v, str) and v}
    if not valores:
        raise Reprova(
            f"{caminho} nao tem nenhum valor de texto. O portao cobraria zero "
            "coisas e ficaria verde por vazio"
        )
    return valores


def conferir(
    apk: str,
    versao: str,
    controle: str,
    mapa: str,
    chaves: tuple[str, ...] = (),
    valor_dos_termos: str = "",
    *,
    controle_negativo: str,
    proibidos: tuple[str, ...],
) -> list[str]:
    """Mede os valores DENTRO do pacote. Devolve as linhas do laudo, ou levanta [Reprova]."""
    if not valor_dos_termos:
        raise Reprova(
            "o valor de `TERMS_VERSION` chegou vazio. O portao procuraria a "
            "cadeia vazia, que esta em qualquer binario, e aprovaria sempre -- "
            "e o que esta em jogo nesta cadeia e o `accepted_terms_version` "
            "que o cadastro grava no banco"
        )
    if not versao:
        raise Reprova(
            "a versao esperada chegou vazia. O portao procuraria a cadeia "
            "vazia, que esta em qualquer binario, e aprovaria sempre -- que e "
            "exatamente o portao cego que ele existe para nao ser"
        )
    if not controle:
        raise Reprova(
            "a string de controle chegou vazia. Sem controle o portao nao "
            "distingue 'o valor nao entrou' de 'a minha busca nao funciona'"
        )
    if not controle_negativo or not controle_negativo.strip():
        raise Reprova(
            "o controle NEGATIVO chegou vazio. Ele e a cadeia inventada que NAO "
            "pode existir no binario, e sem ela a hipotese 'a minha busca casa "
            "qualquer coisa' nunca e medida -- e e ela que invalidaria todo "
            "achado de presenca deste portao, inclusive o de endereco proibido"
        )
    proibidos = tuple(dict.fromkeys(p for p in proibidos if p and p.strip()))
    if not proibidos:
        raise Reprova(
            "a lista de enderecos PROIBIDOS chegou vazia. Sem ela este portao "
            "nao reprova APK apontado para `localhost`, e foi exatamente assim "
            "que a armadilha de 03/11/2026 passou: portao que confere zero "
            "coisas fica verde por vazio"
        )

    libapps, manifesto, nome_do_manifesto, codificacao = _bytes_do_zip(apk)
    do_mapa = _valores_do_mapa(mapa)
    # As chaves do arquivo de `--dart-define-from-file` entram sempre: elas sao
    # defines como as outras, e o amontoado as engole igual.
    chaves = tuple(dict.fromkeys(tuple(chaves) + tuple(sorted(do_mapa))))
    if not chaves:
        raise Reprova(
            "nenhuma chave de `--dart-define` chegou ao portao. Ele conferiria "
            "zero bandeiras engolidas e ficaria verde por vazio"
        )
    laudo: list[str] = []

    alvo_versao = versao.encode("utf-8")
    alvo_controle = controle.encode("utf-8")
    alvo_termos = valor_dos_termos.encode("utf-8")
    alvo_negativo = controle_negativo.encode("utf-8")

    for nome in sorted(libapps):
        corpo = libapps[nome]

        # O CONTROLE NEGATIVO PRIMEIRO: ele e o que diz que a busca nao casa
        # o que nao esta. Sem ele, todo achado de PRESENCA abaixo (endereco
        # proibido, bandeira engolida) poderia ser um falso.
        quantas_negativo = corpo.count(alvo_negativo)
        if quantas_negativo != 0:
            raise Reprova(
                f"o CONTROLE NEGATIVO {controle_negativo!r} ESTA em {nome} "
                f"({quantas_negativo}x, {len(corpo)} bytes). Ele foi inventado "
                "para nao existir. Se ele aparece, a busca casa coisa que nao "
                "esta la e TODO resultado deste portao sobre este binario e "
                "falso. Nao conserte abaixando o controle: descubra por que a "
                "busca casou"
            )

        # OS ENDERECOS PROIBIDOS, DEPOIS do negativo e ANTES do positivo.
        # Achado de PRESENCA, e por isso nao depende do controle positivo --
        # ver a nota de ordem no cabecalho deste arquivo.
        for proibido in proibidos:
            quantas_proibido = corpo.count(proibido.encode("utf-8"))
            if quantas_proibido != 0:
                raise Reprova(
                    f"{nome} contem {quantas_proibido}x a cadeia {proibido!r}, "
                    "que e endereco de maquina LOCAL. ISTO NAO E 'a medicao "
                    "falhou': o controle NEGATIVO passou, entao a busca nao "
                    "casa o que nao esta -- este endereco esta MESMO dentro do "
                    "binario. Um APK apontado para `localhost` nao fala com "
                    "servidor nenhum no aparelho de quem o instala, e o "
                    "aparelho nao tem como dizer isso: a tela so nao carrega.\n"
                    "  A CAUSA, MEDIDA EM 03/11/2026: o `Makefile` atribui "
                    "`API_BASE_URL := http://localhost:<porta>` com `:=`, entao "
                    "o AMBIENTE NAO SOBREPOE e so a LINHA DE COMANDO vence. "
                    "Compilar sem `API_BASE_URL=` na linha de comando produz "
                    "exatamente este APK -- e ate 03/11/2026 este portao o "
                    "APROVAVA, porque montava o controle positivo a partir da "
                    "MESMA variavel que o build usou.\n"
                    "  Conserto: `make apk API_BASE_URL=https://hml.bichu.app`.\n"
                    "  NAO conserte tirando este endereco de `--proibido`, e "
                    "NAO o troque pela palavra `localhost` pelada: medido nos "
                    "tres `libapp.so` de um APK CORRETO, a palavra aparece 1x em "
                    "cada (simbolo do runtime do Dart) e `http://localhost` "
                    "aparece 0x. Proibir a palavra reprovaria todo APK do projeto"
                )

        # O CONTROLE POSITIVO. Se ele falta, nao se pode concluir nada sobre a
        # AUSENCIA de valor abaixo: ou o binario nao e o que se pensa, ou a
        # busca nao funciona.
        quantas_controle = corpo.count(alvo_controle)
        if quantas_controle == 0:
            raise Reprova(
                f"a STRING DE CONTROLE {controle!r} nao esta em {nome} "
                f"({len(corpo)} bytes). Isto NAO e 'a versao faltou': e 'a "
                "medicao nao vale'. Ou o pacote nao e o build deste "
                "repositorio, ou `--dart-define=API_BASE_URL` tambem se perdeu "
                "-- e nos dois casos o resultado sobre a versao nao prova nada"
            )
        laudo.append(
            f"  {nome}: controle NEGATIVO ausente, os {len(proibidos)} enderecos "
            "PROIBIDOS ausentes -- como tem de ser"
        )

        quantas_versao = corpo.count(alvo_versao)
        if quantas_versao == 0:
            raise Reprova(
                f"a VERSAO {versao!r} nao esta em {nome} ({len(corpo)} bytes), "
                f"e a string de controle {controle!r} esta ({quantas_controle}x) "
                "-- entao a busca funciona e o valor REALMENTE nao entrou. O "
                "build saiu sem `--dart-define=APP_VERSION`, e o bloqueio por "
                "versao minima deste APK esta DESLIGADO: `PortaoDeVersao` nao "
                "chama `GET /v1/app/version-status` e nunca bloqueia nada. "
                "Nao procure o NOME `APP_VERSION` no binario: ele nao esta la "
                "nem quando o define e passado, porque "
                "`String.fromEnvironment` e dobrado em constante"
            )
        laudo.append(
            f"  {nome}: versao {versao!r} {quantas_versao}x, "
            f"controle {controle!r} {quantas_controle}x"
        )

        # NENHUM VALOR DE DEFINE PODE CONTER OUTRA BANDEIRA `--dart-define=`.
        #
        # Esta e a OUTRA metade da cicatriz da variavel de shell, e ela foi
        # MEDIDA em 19/10/2026 passando por este portao sem ser vista.
        # Expandindo a variavel ENTRE ASPAS
        # (`flutter build apk "$DEFINES" ...`), o shell entrega UM argumento so,
        # e o Flutter o aceita: a chave fica `APP_VERSION` e o valor fica o
        # amontoado inteiro --
        # `1.0.0 --dart-define=API_BASE_URL=https://hml.bichu.app --dart-define=ENVIRONMENT=hml`
        # --, que foi lido no `libapp.so` desta forma exata. O build saiu 0.
        #
        # As conferencias de cima APROVAVAM esse pacote, porque `1.0.0` e
        # `hml.bichu.app` estao la -- como PEDACOS do amontoado. E o app nasce
        # sem `API_BASE_URL` e nem abre.
        #
        # Medido nos dois binarios: `--dart-define=API_BASE_URL=` aparece 0
        # vezes no build correto e 1 vez no amontoado. A ocorrencia legitima de
        # `--dart-define` (a mensagem `'Passe --dart-define=$variavel=<url>'` de
        # `app_config.dart`) nao tem o nome da chave colado, porque ele e
        # interpolado em runtime: 1 vez nos dois, e nao atrapalha.
        for chave in chaves:
            marca = f"--dart-define={chave}=".encode("utf-8")
            engolidas = corpo.count(marca)
            if engolidas:
                raise Reprova(
                    f"{nome} contem {engolidas}x a cadeia "
                    f"'--dart-define={chave}=' DENTRO do Dart compilado. Isso "
                    "nao e um valor: e uma BANDEIRA que virou valor, porque o "
                    "comando entregou varios defines como UM argumento -- o "
                    "caso de `flutter build apk \"$DEFINES\"`, com a variavel "
                    "entre aspas, MEDIDO em 19/10/2026 saindo `exit 0`. O "
                    f"define de {chave} nao chegou; chegou um amontoado em que "
                    "ele e texto. Escreva as bandeiras LITERAIS no comando"
                )

        # Os valores de `--dart-define-from-file`. Esta e a cicatriz de
        # 19/10/2026: define perdido em silencio, build `exit 0`.
        for chave, valor in sorted(do_mapa.items()):
            quantas = corpo.count(valor.encode("utf-8"))
            if quantas == 0:
                raise Reprova(
                    f"o valor de {chave} ({valor!r}), que vem de "
                    f"`--dart-define-from-file={mapa}`, nao esta em {nome}, e a "
                    f"string de controle {controle!r} esta ({quantas_controle}x). "
                    "SAO DUAS CAUSAS POSSIVEIS, e elas pedem consertos "
                    "OPOSTOS:\n"
                    "  (1) O DEFINE SE PERDEU NO CAMINHO. Medido em "
                    "19/10/2026: os defines foram passados por VARIAVEL DE "
                    "SHELL e o `--dart-define-from-file` desapareceu calado, "
                    "com o build saindo 0. Conserto: escreva os parametros "
                    "LITERAIS no comando.\n"
                    f"  (2) NINGUEM LE {chave} NO DART. Define que o codigo nao "
                    "le nao e compilado para dentro do binario, entao esta "
                    "conferencia nao tem como passar -- nao por um build mal "
                    "feito, mas POR CONSTRUCAO. Aconteceu em 20/10/2026 com as "
                    "chaves do mapa: o unico leitor "
                    "(`app/lib/telas/rede/local_do_encontro.dart`) saiu em "
                    "`be057793`, com a pagina de detalhe do evento, e o "
                    "arquivo de valores ficou orfao. (Voltou no mesmo dia, em "
                    "`65dfcb99`, e a cobranca voltou a ser legitima -- a "
                    "familia e real mesmo quando o caso de hoje nao e ela.) "
                    "Conserto: ou entra o consumidor da chave, ou a chave sai "
                    "do arquivo E a bandeira sai do comando junto. NAO se "
                    "inventa um leitor so para o portao ficar verde, e nao se "
                    "tira a chave sem conferir que ninguem a le -- as duas "
                    "coisas sao o inverso do que este portao existe para "
                    "fazer.\n"
                    f"  PARA SABER QUAL: `git grep -n {chave} -- app/lib`. Sem "
                    "nenhuma ocorrencia, e (2); com leitor, e (1)"
                )
            laudo.append(f"  {nome}: {chave} {quantas}x")

        # O VALOR DA VERSAO DOS TERMOS (01/11/2026).
        #
        # POR QUE ELE ENTROU NA LISTA: `TERMS_VERSION` ja era passada no comando
        # de build, mas so o NOME dela era cobrado (na conferencia de bandeira
        # engolida, acima). O valor nao era medido por ninguem -- e esse valor
        # vai para `users.accepted_terms_version` no cadastro, ou seja, e o que
        # identifica QUAL texto a pessoa aceitou. Aceite que aponta para versao
        # errada nao prova o que precisa provar.
        #
        # MEDIDO em 01/11/2026 no APK de homologacao
        # `bichu-hml-d03d1a6c-31-10.apk`, antes do conserto: `2026-09-17`
        # aparecia 1x em cada um dos tres `lib/<abi>/libapp.so`, com o controle
        # `hml.bichu.app` presente (1x) e o NOME `TERMS_VERSION` ausente (0x).
        # Ou seja: a cadeia E mensuravel pelo mesmo mecanismo da versao do app,
        # e a medicao nao e teorica. O site publicava 23/09/2026.
        #
        # Esta conferencia pega o binario; quem pega a DECLARACAO (o script
        # resolvendo um valor que o site nao publica) e
        # `verificar-versao-dos-termos.mjs`. As duas sao necessarias: um valor
        # esperado errado faz esta aprovar com folga.
        quantas_termos = corpo.count(alvo_termos)
        if quantas_termos == 0:
            raise Reprova(
                f"a VERSAO DOS TERMOS {valor_dos_termos!r} nao esta em {nome} "
                f"({len(corpo)} bytes), e a string de controle {controle!r} "
                f"esta ({quantas_controle}x) -- entao a busca funciona e o "
                "valor REALMENTE nao entrou. O cadastro deste APK gravaria "
                "`accepted_terms_version` sem a versao que o site publica, e a "
                "tela de criar conta RECUSA criar conta quando "
                "`TERMS_VERSION` nao chega "
                "(`app/lib/telas/conta/tela_criar_conta.dart`). Confira o "
                "`--dart-define=TERMS_VERSION` do comando de build e a fonte "
                "unica `web/src/conteudo/versao-legal.json`. Nao procure o NOME "
                "`TERMS_VERSION` no binario: ele nao esta la nem quando o "
                "define e passado (medido 0x), porque `String.fromEnvironment` "
                "e dobrado em constante"
            )
        laudo.append(
            f"  {nome}: TERMS_VERSION {valor_dos_termos!r} {quantas_termos}x"
        )

    # O MANIFESTO. No APK, XML binario com a reserva de strings em UTF-16LE;
    # no bundle, protobuf com as cadeias em UTF-8 (ver `MANIFESTO_NO_AAB`).
    quantas_manifesto = manifesto.count(versao.encode(codificacao))
    if quantas_manifesto == 0:
        raise Reprova(
            f"a versao {versao!r} nao esta nas cadeias de "
            f"{nome_do_manifesto} ({len(manifesto)} bytes, {codificacao}). O "
            f"Dart recebeu "
            f"{versao!r} e o Gradle estampou OUTRO `versionName` -- que e "
            "precisamente a divergencia de duas origens que este portao existe "
            "para impedir. Olhe o `--build-name` do comando de build e o "
            "`version:` de app/pubspec.yaml"
        )
    laudo.append(
        f"  {nome_do_manifesto}: versao {versao!r} {quantas_manifesto}x em "
        f"{codificacao}"
    )
    return laudo


# ---------------------------------------------------------------------------
# AUTOTESTE. Sem ele a conferencia acima valeria pela confianca do dia em que
# foi escrita, e ficaria verde para sempre no dia em que cegasse.
#
# As iscas sao GERADAS aqui, e nao versionadas: sao pacotes de brinquedo, e a
# geracao e deterministica. Elas NAO sao APK de verdade -- nao precisam ser: o
# que esta conferencia le e `lib/<abi>/libapp.so` e `AndroidManifest.xml`, e os
# dois sao bytes quaisquer dentro de um zip.
# ---------------------------------------------------------------------------

_VERSAO = "9.9.9"
_CONTROLE = "hml.bichu.app"
_MAPA = {"MAP_TILES_URL": "https://exemplo/{z}.png", "MAP_USER_AGENT": "Isca/9.9"}
_CHAVES = ("APP_VERSION", "API_BASE_URL", "ENVIRONMENT")
_NEGATIVO = "api-de-producao-que-nunca-existiu.bichu.invalido"
_PROIBIDOS = ("http://localhost", "https://localhost",
              "http://127.0.0.1", "https://127.0.0.1", "http://0.0.0.0")
# O endereco local da isca, na forma que `make apk` puro produz. A PORTA ALI E
# EXEMPLO: o portao casa o PREFIXO `http://localhost`, e a porta real vem de
# `portas.local.mk` e muda por maquina e por worktree.
_ENDERECO_LOCAL = "http://localhost:3200"

# A versao dos termos das iscas. Os NUMEROS sao os do defeito medido em
# 01/11/2026 de proposito: `_TERMOS` e o que o site publicava e `_TERMOS_VELHA`
# e o que o aplicativo gravava.
_TERMOS = "2026-09-23"
_TERMOS_VELHA = "2026-09-17"

# O amontoado, copiado da FORMA exata que foi medida no `libapp.so` de
# 19/10/2026 com `flutter build apk "$DEFINES"`: a versao, e colado nela o resto
# das bandeiras como texto.
_AMONTOADO = (
    f"{_VERSAO} --dart-define=API_BASE_URL=https://{_CONTROLE}"
    " --dart-define=ENVIRONMENT=hml"
)


def _montar_apk(
    destino: str,
    *,
    versao_no_dart: str | None,
    controle: bool,
    do_mapa: bool,
    versao_no_manifesto: str | None,
    abis: tuple[str, ...] = ("arm64-v8a",),
    sem_libapp: bool = False,
    sem_manifesto: bool = False,
    termos: str | None = _TERMOS,
    endereco_local_em: tuple[str, ...] = (),
    simbolo_localhost: bool = False,
    negativo: bool = False,
    bundle: bool = False,
) -> str:
    # `bundle=True` monta o pacote na forma do `.aab`: o Dart em
    # `base/lib/<abi>/` e o manifesto em protobuf, com a versao em UTF-8.
    raiz_das_libs = PREFIXO_NO_AAB if bundle else "lib/"
    with zipfile.ZipFile(destino, "w") as z:
        if not sem_libapp:
            for abi in abis:
                corpo = b"\x7fELF" + os.urandom(64)
                if controle:
                    corpo += b"\x00" + _CONTROLE.encode()
                if abi in endereco_local_em:
                    corpo += b"\x00" + _ENDERECO_LOCAL.encode()
                if simbolo_localhost:
                    # A VIZINHANCA MEDIDA, e nao a palavra solta: no binario
                    # correto ela aparece na tabela de simbolos do runtime.
                    corpo += b"\x00BackdropFilter\x00localhost\x00get:isEven"
                if negativo:
                    corpo += b"\x00" + _NEGATIVO.encode()
                if versao_no_dart:
                    corpo += b"\x00" + versao_no_dart.encode()
                if do_mapa:
                    for v in _MAPA.values():
                        corpo += b"\x00" + v.encode()
                if termos:
                    corpo += b"\x00" + termos.encode()
                z.writestr(f"{raiz_das_libs}{abi}/libapp.so", corpo)
        if not sem_manifesto and bundle:
            # A forma MEDIDA no bundle de 10/12/2026: o nome do atributo, e
            # logo depois o valor como cadeia UTF-8 com o comprimento na frente.
            corpo = b"\x12\x0bversionName"
            if versao_no_manifesto:
                valor = versao_no_manifesto.encode("utf-8")
                corpo += b"\x1a" + bytes([len(valor)]) + valor
            z.writestr(MANIFESTO_NO_AAB, corpo)
        elif not sem_manifesto:
            corpo = b"\x03\x00\x08\x00"
            if versao_no_manifesto:
                corpo += versao_no_manifesto.encode("utf-16-le")
            corpo += "versionName".encode("utf-16-le")
            z.writestr(MANIFESTO, corpo)
        z.writestr("classes.dex", b"dex\n035\x00")
    return destino


def autoteste() -> int:
    falhou = False
    tmp = tempfile.mkdtemp(prefix="bichu-isca-versao-")
    mapa = os.path.join(tmp, "mapa.json")
    with open(mapa, "w", encoding="utf-8") as f:
        json.dump(_MAPA, f)

    def esperar_reprova(
        motivo: str,
        apk: str,
        versao: str = _VERSAO,
        termos: str = _TERMOS,
        negativo: str = _NEGATIVO,
        proibidos: tuple[str, ...] = _PROIBIDOS,
    ) -> None:
        nonlocal falhou
        try:
            conferir(apk, versao, _CONTROLE, mapa, _CHAVES, termos,
                     controle_negativo=negativo, proibidos=proibidos)
        except Reprova as erro:
            print(f"isca reprovada como deveria: {motivo}")
            print(f"    motivo dado: {str(erro)[:120]}...")
            return
        print(
            f"REPROVA: a isca '{motivo}' PASSOU. A conferencia do valor da "
            "versao parou de enxergar esta familia",
            file=sys.stderr,
        )
        falhou = True

    # --- iscas que PRECISAM ser reprovadas ---------------------------------
    esperar_reprova("pacote inexistente", os.path.join(tmp, "nao-existe.apk"))

    naozip = os.path.join(tmp, "naozip.apk")
    with open(naozip, "wb") as f:
        f.write(b"nao sou um zip" * 100)
    esperar_reprova("arquivo que nao e zip", naozip)

    esperar_reprova(
        "zip SEM lib/<abi>/libapp.so",
        _montar_apk(
            os.path.join(tmp, "sem-libapp.apk"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
            sem_libapp=True,
        ),
    )

    esperar_reprova(
        "zip SEM AndroidManifest.xml",
        _montar_apk(
            os.path.join(tmp, "sem-manifesto.apk"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
            sem_manifesto=True,
        ),
    )

    # A ISCA CENTRAL: o build de 19/10/2026 como estava. Tudo no lugar, menos o
    # VALOR da versao dentro do Dart.
    esperar_reprova(
        "APP_VERSION AUSENTE no Dart (o defeito medido em 19/10/2026)",
        _montar_apk(
            os.path.join(tmp, "sem-versao.apk"),
            versao_no_dart=None,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
        ),
    )

    # Versao presente, mas OUTRA. `--build-name` divergente do define, ou
    # pubspec mexido sem refazer o build.
    esperar_reprova(
        "APP_VERSION com valor DIVERGENTE do esperado",
        _montar_apk(
            os.path.join(tmp, "versao-outra.apk"),
            versao_no_dart="1.2.3",
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
        ),
    )

    # A cicatriz do define perdido por variavel de shell.
    esperar_reprova(
        "define de `--dart-define-from-file` PERDIDO (a cicatriz da variavel de shell)",
        _montar_apk(
            os.path.join(tmp, "sem-mapa.apk"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=False,
            versao_no_manifesto=_VERSAO,
        ),
    )

    # O AMONTOADO: `flutter build apk "$DEFINES"`, com a variavel ENTRE ASPAS.
    #
    # Esta isca existe porque o caso PASSOU por este portao em 19/10/2026, com
    # um APK de verdade: a versao e o controle estavam la, como PEDACOS do
    # amontoado, e as conferencias de valor aprovaram. O que o denuncia e a
    # BANDEIRA dentro do binario.
    amontoado = os.path.join(tmp, "amontoado.apk")
    with zipfile.ZipFile(amontoado, "w") as z:
        corpo = b"\x7fELF" + b"\x00" + _AMONTOADO.encode()
        for v in _MAPA.values():
            corpo += b"\x00" + v.encode()
        corpo += b"\x00" + _TERMOS.encode()
        z.writestr("lib/arm64-v8a/libapp.so", corpo)
        z.writestr(MANIFESTO, _VERSAO.encode("utf-16-le"))
    esperar_reprova(
        'bandeira ENGOLIDA por valor de define (`flutter build apk "$DEFINES"`)',
        amontoado,
    )

    # Divergencia entre Dart e Gradle.
    esperar_reprova(
        "versao no Dart e OUTRA no manifesto (duas origens divergindo)",
        _montar_apk(
            os.path.join(tmp, "manifesto-outro.apk"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto="1.2.3",
        ),
    )

    # O CONTROLE AUSENTE tem de reprovar com OUTRO diagnostico, e nao com
    # "a versao faltou": medicao que nao vale nao e defeito de versao.
    sem_controle = _montar_apk(
        os.path.join(tmp, "sem-controle.apk"),
        versao_no_dart=_VERSAO,
        controle=False,
        do_mapa=True,
        versao_no_manifesto=_VERSAO,
    )
    try:
        conferir(sem_controle, _VERSAO, _CONTROLE, mapa, _CHAVES, _TERMOS,
                 controle_negativo=_NEGATIVO, proibidos=_PROIBIDOS)
        print(
            "REPROVA: a isca 'string de controle ausente' PASSOU. Sem controle "
            "a medicao nao vale e o portao tem de dizer isso",
            file=sys.stderr,
        )
        falhou = True
    except Reprova as erro:
        if "CONTROLE" not in str(erro):
            print(
                "REPROVA: a isca 'string de controle ausente' reprovou com o "
                f"diagnostico ERRADO: {erro}",
                file=sys.stderr,
            )
            falhou = True
        else:
            print("isca reprovada como deveria, e pelo motivo certo: controle ausente")

    # Versao esperada VAZIA: a cadeia vazia esta em qualquer binario, e um
    # portao que a procurasse aprovaria sempre.
    completo = _montar_apk(
        os.path.join(tmp, "completo.apk"),
        versao_no_dart=_VERSAO,
        controle=True,
        do_mapa=True,
        versao_no_manifesto=_VERSAO,
        abis=("arm64-v8a", "armeabi-v7a", "x86_64"),
    )
    esperar_reprova("versao esperada VAZIA (aprovaria sempre)", completo, versao="")

    # UMA ABI com a versao e as outras SEM: o pacote bloquearia num aparelho e
    # nao noutro.
    uma_abi_sem = os.path.join(tmp, "uma-abi-sem.apk")
    with zipfile.ZipFile(uma_abi_sem, "w") as z:
        bom = b"\x7fELF" + _CONTROLE.encode() + _VERSAO.encode()
        for v in _MAPA.values():
            bom += b"\x00" + v.encode()
        bom += b"\x00" + _TERMOS.encode()
        z.writestr("lib/arm64-v8a/libapp.so", bom)
        ruim = b"\x7fELF" + _CONTROLE.encode()
        for v in _MAPA.values():
            ruim += b"\x00" + v.encode()
        ruim += b"\x00" + _TERMOS.encode()
        z.writestr("lib/armeabi-v7a/libapp.so", ruim)
        z.writestr(MANIFESTO, _VERSAO.encode("utf-16-le"))
    esperar_reprova("so UMA das ABIs tem a versao", uma_abi_sem)

    # --- iscas da VERSAO DOS TERMOS (01/11/2026) ---------------------------
    # Nos dois sentidos, e com os numeros do defeito de verdade: o aplicativo
    # gravava `2026-09-17` e o site publicava `2026-09-23`.

    esperar_reprova(
        "VERSAO DOS TERMOS ausente no Dart (aceite gravado sem identificar o texto)",
        _montar_apk(
            os.path.join(tmp, "sem-termos.apk"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
            termos=None,
        ),
    )

    # A ISCA CENTRAL DESTA FAMILIA: o pacote carrega uma versao de termos, mas
    # NAO a que o site publica. Foi o estado medido em
    # `bichu-hml-d03d1a6c-31-10.apk`.
    esperar_reprova(
        "VERSAO DOS TERMOS divergente: o binario traz 2026-09-17 e o site publica 2026-09-23",
        _montar_apk(
            os.path.join(tmp, "termos-divergente.apk"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
            termos=_TERMOS_VELHA,
        ),
    )

    esperar_reprova(
        "VERSAO DOS TERMOS esperada VAZIA (procuraria a cadeia vazia e aprovaria sempre)",
        completo,
        termos="",
    )

    # Uma ABI com a versao dos termos e a outra sem: o aparelho A gravaria
    # aceite e o aparelho B recusaria criar conta, com o MESMO pacote.
    termos_uma_abi = os.path.join(tmp, "termos-uma-abi.apk")
    with zipfile.ZipFile(termos_uma_abi, "w") as z:
        bom = b"\x7fELF" + _CONTROLE.encode() + _VERSAO.encode()
        for v in _MAPA.values():
            bom += b"\x00" + v.encode()
        bom += b"\x00" + _TERMOS.encode()
        z.writestr("lib/arm64-v8a/libapp.so", bom)
        ruim = b"\x7fELF" + _CONTROLE.encode() + _VERSAO.encode()
        for v in _MAPA.values():
            ruim += b"\x00" + v.encode()
        z.writestr("lib/armeabi-v7a/libapp.so", ruim)
        z.writestr(MANIFESTO, _VERSAO.encode("utf-16-le"))
    esperar_reprova("so UMA das ABIs tem a versao dos termos", termos_uma_abi)

    # --- iscas da ARMADILHA DO `localhost` (03/11/2026) --------------------

    # A ISCA QUE DECIDE. O endereco local em UMA das tres ABIs: ela prova a
    # conferencia E prova que ela e por `libapp.so`, e nao do pacote em bloco.
    esperar_reprova(
        "ENDERECO DE MAQUINA LOCAL (http://localhost:<porta>) em uma das tres ABIs",
        _montar_apk(
            os.path.join(tmp, "endereco-local.apk"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
            abis=("arm64-v8a", "armeabi-v7a", "x86_64"),
            endereco_local_em=("armeabi-v7a",),
        ),
    )

    # O CONTROLE NEGATIVO PRESENTE: a busca casa o que nao esta, e ai nada
    # abaixo vale -- inclusive a conferencia de endereco proibido.
    esperar_reprova(
        "CONTROLE NEGATIVO presente (a busca casa o que nao esta)",
        _montar_apk(
            os.path.join(tmp, "com-negativo.apk"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
            negativo=True,
        ),
    )

    # As duas listas vazias: portao que confere zero coisas fica verde por
    # vazio, e foi assim que esta armadilha passou.
    esperar_reprova(
        "lista de enderecos PROIBIDOS vazia", completo, proibidos=()
    )
    esperar_reprova(
        "controle NEGATIVO vazio", completo, negativo=""
    )

    # --- as iscas do BUNDLE DE LOJA (12/12/2026) ---------------------------
    # O `.aab` guarda o Dart em outro caminho e o manifesto em outra
    # codificacao. Sem estas, o conferidor poderia "aprovar" um bundle sem ter
    # aberto `libapp.so` nenhum -- ou reprovar todo bundle correto por procurar
    # UTF-16LE num manifesto que e UTF-8.
    esperar_reprova(
        "BUNDLE com endereco de maquina local em uma das tres ABIs",
        _montar_apk(
            os.path.join(tmp, "bundle-endereco-local.aab"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
            abis=("arm64-v8a", "armeabi-v7a", "x86_64"),
            endereco_local_em=("x86_64",),
            bundle=True,
        ),
    )
    esperar_reprova(
        "BUNDLE com OUTRA versao no manifesto (protobuf, UTF-8)",
        _montar_apk(
            os.path.join(tmp, "bundle-manifesto-divergente.aab"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto="1.2.3",
            abis=("arm64-v8a", "armeabi-v7a", "x86_64"),
            bundle=True,
        ),
    )
    esperar_reprova(
        "BUNDLE sem o manifesto em base/manifest/",
        _montar_apk(
            os.path.join(tmp, "bundle-sem-manifesto.aab"),
            versao_no_dart=_VERSAO,
            controle=True,
            do_mapa=True,
            versao_no_manifesto=_VERSAO,
            sem_manifesto=True,
            bundle=True,
        ),
    )
    bundle_completo = _montar_apk(
        os.path.join(tmp, "bundle-completo.aab"),
        versao_no_dart=_VERSAO,
        controle=True,
        do_mapa=True,
        versao_no_manifesto=_VERSAO,
        abis=("arm64-v8a", "armeabi-v7a", "x86_64"),
        bundle=True,
    )
    try:
        laudo_do_bundle = conferir(
            bundle_completo, _VERSAO, _CONTROLE, mapa, _CHAVES, _TERMOS,
            controle_negativo=_NEGATIVO, proibidos=_PROIBIDOS,
        )
        # Tres ABIs e o manifesto: laudo menor que isso e bundle "aprovado"
        # sem ter sido aberto.
        if len(laudo_do_bundle) < 4:
            print(
                "REPROVA: o bundle completo passou com laudo de "
                f"{len(laudo_do_bundle)} linha(s). Conferencia que aprova sem "
                "medir e o mesmo portao cego",
                file=sys.stderr,
            )
            falhou = True
        else:
            print("isca aprovada como deveria: bundle completo nas tres ABIs")
    except Reprova as erro:
        print(
            f"REPROVA: a isca do BUNDLE completo foi REPROVADA ({erro}). O "
            "conferidor nao le a forma do `.aab`, e reprovaria todo bundle de "
            "loja correto",
            file=sys.stderr,
        )
        falhou = True

    # --- isca que PRECISA ser aprovada -------------------------------------
    # Sem esta, uma conferencia que reprovasse tudo passaria no autoteste
    # inteiro e derrubaria a esteira para sempre, com as linhas acima dizendo
    # que estava tudo certo.
    try:
        laudo = conferir(completo, _VERSAO, _CONTROLE, mapa, _CHAVES, _TERMOS,
                         controle_negativo=_NEGATIVO, proibidos=_PROIBIDOS)
        if len(laudo) < 3:
            print(
                f"REPROVA: o pacote completo passou com laudo de {len(laudo)} "
                "linha(s). Conferencia que aprova sem medir e o mesmo portao cego",
                file=sys.stderr,
            )
            falhou = True
        else:
            print("isca aprovada como deveria: pacote completo nas tres ABIs")
    except Reprova as erro:
        print(
            "REPROVA: a isca do pacote completo foi REPROVADA "
            f"({erro}). A conferencia reprova tudo, e um portao assim nao diz "
            "nada sobre o APK de verdade",
            file=sys.stderr,
        )
        falhou = True

    # A ISCA DO FALSO POSITIVO, e ela guarda a medicao de 03/11/2026: nos TRES
    # `libapp.so` de um APK correto a palavra `localhost` aparece 1x, na tabela
    # de simbolos do runtime do Dart, e `http://localhost` aparece 0x. Um portao
    # que proibisse a palavra pelada reprovaria TODO APK do projeto. Este pacote
    # tem de APROVAR, nas tres ABIs.
    simbolo = _montar_apk(
        os.path.join(tmp, "simbolo-localhost.apk"),
        versao_no_dart=_VERSAO,
        controle=True,
        do_mapa=True,
        versao_no_manifesto=_VERSAO,
        abis=("arm64-v8a", "armeabi-v7a", "x86_64"),
        simbolo_localhost=True,
    )
    try:
        conferir(simbolo, _VERSAO, _CONTROLE, mapa, _CHAVES, _TERMOS,
                 controle_negativo=_NEGATIVO, proibidos=_PROIBIDOS)
        print(
            "isca aprovada como deveria: a palavra `localhost` solta (simbolo "
            "do runtime) nas tres ABIs nao dispara a conferencia de endereco"
        )
    except Reprova as erro:
        print(
            "REPROVA: a isca do FALSO POSITIVO foi reprovada "
            f"({erro}). A conferencia de endereco proibido esta casando a "
            "palavra `localhost` pelada, e nessa forma ela reprova TODO APK "
            "correto do projeto -- medido nos tres `libapp.so` de "
            "`bichu-hml-fb8e5c2d-02-11.apk`",
            file=sys.stderr,
        )
        falhou = True

    shutil.rmtree(tmp, ignore_errors=True)
    if falhou:
        return 1
    print("autoteste: a conferencia do valor da versao enxerga nos dois sentidos")
    return 0


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(add_help=True, description=__doc__)
    p.add_argument("--autoteste", action="store_true")
    p.add_argument("--apk")
    p.add_argument("--versao")
    p.add_argument("--controle")
    p.add_argument("--mapa")
    p.add_argument(
        "--chave",
        action="append",
        default=[],
        help="nome de uma chave de `--dart-define` que o comando de build passa; "
        "repetivel. O portao cobra que nenhuma delas apareca como BANDEIRA "
        "dentro do binario, que e a marca do amontoado por variavel de shell.",
    )
    p.add_argument(
        "--controle-negativo",
        dest="controle_negativo",
        help="cadeia INVENTADA que nao pode existir no binario. OBRIGATORIA: e "
        "ela que mede a hipotese 'a minha busca casa qualquer coisa', sem a "
        "qual nenhum achado de PRESENCA deste portao vale.",
    )
    p.add_argument(
        "--proibido",
        action="append",
        default=[],
        help="endereco que NAO pode estar dentro do binario, em forma de URL "
        "(`http://localhost`); repetivel e OBRIGATORIO. Nunca a palavra "
        "`localhost` pelada: medido em 03/11/2026, ela aparece 1x em cada um "
        "dos tres `libapp.so` de um APK correto, como simbolo do runtime.",
    )
    p.add_argument(
        "--valor-dos-termos",
        dest="valor_dos_termos",
        help="o valor de `--dart-define=TERMS_VERSION` que o comando de build "
        "passa. OBRIGATORIO: e a cadeia que o cadastro grava em "
        "`users.accepted_terms_version`, e ela sai da fonte unica "
        "`web/src/conteudo/versao-legal.json`.",
    )
    args = p.parse_args(argv)

    if args.autoteste:
        return autoteste()

    faltando = [
        nome
        for nome in ("apk", "versao", "controle", "mapa", "valor_dos_termos",
                     "controle_negativo", "proibido")
        if not getattr(args, nome)
    ]
    if faltando:
        print(
            "REPROVA: faltou "
            + ", ".join("--" + n.replace("_", "-") for n in faltando)
            + ". "
            "Portao chamado pela metade conferiria menos do que anuncia",
            file=sys.stderr,
        )
        return 1

    try:
        laudo = conferir(
            args.apk,
            args.versao,
            args.controle,
            args.mapa,
            tuple(args.chave),
            args.valor_dos_termos,
            controle_negativo=args.controle_negativo,
            proibidos=tuple(args.proibido),
        )
    except Reprova as erro:
        print(f"REPROVA: {erro}", file=sys.stderr)
        return 1
    print(
        f"APROVA: {args.apk} carrega a versao {args.versao!r} e a versao dos "
        f"termos {args.valor_dos_termos!r} DENTRO do Dart compilado, e a "
        "versao tambem no manifesto"
    )
    for linha in laudo:
        print(linha)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
