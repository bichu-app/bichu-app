#!/bin/bash
#
# REFAZ O SUBSET LATINO DAS QUATRO `Inter-*.ttf` DE `app/assets/fonts/`.
#
# Por que este arquivo existe. Ate 12/12/2026 o app embarcava a Inter 4.001
# COMPLETA: 2.849 codepoints por peso (latim, grego, cirilico, vietnamita, IPA
# e 744 glifos de uso privado), ~325 KB cada, 626 KB comprimidas no APK. O app
# e em portugues. O subset deixa o latim e os simbolos de interface e derruba
# o resto: ~108 KB cada, ~202 KB comprimidas (medido com deflate 9).
#
# Uso, de qualquer diretorio:
#
#   app/tool/subsetar_inter.sh             regrava as quatro fontes
#   app/tool/subsetar_inter.sh --conferir  refaz num temporario e compara byte
#                                          a byte com o que esta versionado;
#                                          sai 1 se alguma diferir
#
# DE ONDE VEM OS ORIGINAIS. Eles NAO ficam mais na arvore, e nao precisam ser
# baixados: continuam no historico do git, no commit que os trouxe
# (181db876, de 17/09/2026). O script os tira de la e confere o sha256 antes
# de usar. O que o repositorio registra sobre a origem e so isto:
#
#   - `app/assets/fonts/OFL.txt`, linha 1: "The Inter Project Authors
#     (https://github.com/rsms/inter)";
#   - a tabela `name` dos proprios arquivos: "Version 4.001;git-66647c0bb",
#     identificador "4.001;RSMS;Inter-Regular".
#
# A URL exata do download de setembro NAO foi registrada em lugar nenhum. Se o
# historico nao estiver disponivel (clone raso), aponte `INTER_ORIGINAIS` para
# uma pasta com os quatro arquivos: o sha256 abaixo diz se sao os mesmos.
#
# LICENCA. SIL OFL 1.1. Subset e "Modified Version", e a OFL so exige trocar o
# nome da familia quando o autor declara "Reserved Font Name". A Inter nao
# declara: nem o `OFL.txt` embarcado nem a tabela `name` trazem a expressao
# (conferido em 12/12/2026). Por isso a familia continua `Inter`. A tabela
# `name` vai inteira para o subset (`--name-IDs='*'`), com o copyright e a URL
# da licenca, e o `OFL.txt` continua declarado como asset no pubspec.
#
# O QUE NAO PODE MUDAR, e o que confere cada coisa:
#
#   - metricas verticais (hhea e OS/2), senao a altura de linha do app inteiro
#     muda. O `hb-subset` nao as recalcula; `app/test/tema/inter_subset_test.dart`
#     trava os numeros.
#   - features OpenType e kerning (`--layout-features='*'`). O app usa
#     algarismo tabular (`BichuTipografia.tabular`): `tnum` e os glifos
#     `*.tf` tem de sobreviver. O mesmo teste cobra, no motor de verdade.
#   - todo caractere que `app/lib` escreve e que a Inter original cobria. O
#     mesmo teste varre `app/lib` a cada execucao.
#
# AO ACRESCENTAR CARACTERE: ponha a faixa em `UNICODES`, rode este script e
# rode `flutter test test/tema/inter_subset_test.dart`. Caractere que a Inter
# ORIGINAL nao tem (emoji, por exemplo) nao adianta listar: ele ja caia na
# fonte do sistema antes do subset.
#
# RISCO ACEITO: texto de USUARIO em outro alfabeto (nome de pet em cirilico ou
# grego, vietnamita) deixa de sair em Inter e cai na fonte do sistema.

set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DESTINO="$RAIZ/app/assets/fonts"

# O commit que trouxe os originais. Hash completo de proposito: abreviado, ele
# passa a ser ambiguo no dia em que o repositorio crescer.
COMMIT_DOS_ORIGINAIS="181db87675c52dd9f2a8f51da327e111d27c5c06"

# A versao com que os arquivos versionados foram gerados. Outra versao pode
# produzir bytes diferentes com o mesmo conteudo: o `--conferir` avisa.
HB_SUBSET_MEDIDO="14.2.0"

PESOS=(Regular Medium SemiBold Bold)

sha_do_original() {
  case "$1" in
    Regular)  echo "1b08e7fc267a5c7e1d614100f604b83e7e8a0be241f0f288faa2b3ac93a683ba" ;;
    Medium)   echo "8c883f63b2c4157d997319f2c8bc6995ed4357ef371940d31ca159004a4aae63" ;;
    SemiBold) echo "e7a1aaf7eda9f2fad4131725fa556265ec75ca7b2d756260173a040363e8d4f7" ;;
    Bold)     echo "b37284b5701b6b168dfc770aa1a4ac492106422fd3ba76bc7641e37434e8019c" ;;
  esac
}

# O conjunto. Faixa pedida ao `hb-subset` so entra onde a Inter tem glifo, por
# isso as faixas sao largas e o resultado sao 606 codepoints.
UNICODES=""
UNICODES+="0020-007E,"   # Basic Latin
UNICODES+="00A0-00FF,"   # Latin-1: acentos do portugues, º ª ° × ÷ ± § © «»
UNICODES+="0100-017F,"   # Latin Extended-A
UNICODES+="0218-021B,"   # Ș ș Ț ț: o romeno correto (a forma com cedilha esta acima)
UNICODES+="02BB-02BC,02C6-02C7,02C9,02D8-02DD,"  # apostrofos e acentos soltos
# Acentos combinantes. Texto colado de iOS/macOS chega DECOMPOSTO (`a` + U+0303
# em vez de `ã`). Sem estes, `ccmp`, `mark` e `mkmk` somem da fonte por nao
# terem sobre o que agir. Custam ~9 KB comprimidos por peso (medido).
UNICODES+="0300-0338,"
UNICODES+="2000-206F,"   # pontuacao geral: aspas curvas, reticencias, travessoes, marcador
UNICODES+="2070-209F,"   # sobrescritos e subscritos
UNICODES+="20A0-20CF,"   # moedas: euro e as demais
UNICODES+="2113,2116-2117,2120,2122,2126,212A-212B,212E,"  # ℓ № ℗ ℠ ™ Ω K Å ℮
UNICODES+="2150-215F,"   # fracoes
UNICODES+="2190-21FF,"   # setas
UNICODES+="2200-22FF,"   # operadores: − ∞ ≈ ≠ ≤ ≥ √ ∑
UNICODES+="25A0-25FF,"   # formas: ● ○ ■ ▲ ▼ ◆
UNICODES+="2600-26FF,"   # ☀ ★ ☆ ♡ ♥ ⚠
UNICODES+="2713,2717,2764,"  # ✓ ✗ ❤
UNICODES+="FEFF"

reprova() {
  echo "REPROVA: $1" >&2
  exit 1
}

sha256_de() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d' ' -f1
  else
    sha256sum "$1" | cut -d' ' -f1
  fi
}

MODO="gerar"
case "${1:-}" in
  "") ;;
  --conferir) MODO="conferir" ;;
  *) reprova "argumento desconhecido '$1'. Use sem argumento ou com --conferir." ;;
esac

command -v hb-subset >/dev/null 2>&1 \
  || reprova "nao achei o hb-subset no PATH. No macOS: brew install harfbuzz."
HB_VERSAO="$(hb-subset --version | head -1 | sed 's/.*) //')"

# Temporario dentro de `app/build/`, que e ignorado pelo git e nao e limpo por
# faxina do sistema no meio da execucao.
mkdir -p "$RAIZ/app/build"
TRABALHO="$(mktemp -d "$RAIZ/app/build/subset-inter.XXXXXX")"
trap 'rm -rf "$TRABALHO"' EXIT
mkdir "$TRABALHO/original" "$TRABALHO/subset"

for peso in "${PESOS[@]}"; do
  original="$TRABALHO/original/Inter-$peso.ttf"
  if [ -n "${INTER_ORIGINAIS:-}" ]; then
    [ -f "$INTER_ORIGINAIS/Inter-$peso.ttf" ] \
      || reprova "INTER_ORIGINAIS='$INTER_ORIGINAIS' nao tem Inter-$peso.ttf."
    cp "$INTER_ORIGINAIS/Inter-$peso.ttf" "$original"
  else
    git -C "$RAIZ" show "$COMMIT_DOS_ORIGINAIS:app/assets/fonts/Inter-$peso.ttf" \
      > "$original" 2>/dev/null \
      || reprova "nao consegui tirar Inter-$peso.ttf do commit $COMMIT_DOS_ORIGINAIS. Clone raso? Aponte INTER_ORIGINAIS para a pasta com os quatro originais (Inter 4.001)."
  fi

  esperado="$(sha_do_original "$peso")"
  medido="$(sha256_de "$original")"
  [ "$medido" = "$esperado" ] \
    || reprova "Inter-$peso.ttf nao e o original da Inter 4.001 que o app embarcava: sha256 $medido, esperado $esperado."

  hb-subset "$original" \
    --unicodes="$UNICODES" \
    --layout-features='*' \
    --name-IDs='*' \
    --name-languages='*' \
    --notdef-outline \
    --output-file="$TRABALHO/subset/Inter-$peso.ttf" \
    || reprova "o hb-subset falhou em Inter-$peso.ttf."
  [ -s "$TRABALHO/subset/Inter-$peso.ttf" ] \
    || reprova "o hb-subset saiu 0 e nao escreveu Inter-$peso.ttf."
done

if [ "$MODO" = "conferir" ]; then
  diferentes=0
  for peso in "${PESOS[@]}"; do
    if cmp -s "$TRABALHO/subset/Inter-$peso.ttf" "$DESTINO/Inter-$peso.ttf"; then
      echo "igual:     Inter-$peso.ttf"
    else
      echo "DIFERENTE: Inter-$peso.ttf"
      diferentes=$((diferentes + 1))
    fi
  done
  if [ "$diferentes" -ne 0 ]; then
    if [ "$HB_VERSAO" != "$HB_SUBSET_MEDIDO" ]; then
      echo "aviso: este hb-subset e $HB_VERSAO e os arquivos foram gerados com $HB_SUBSET_MEDIDO; a diferenca pode ser so da ferramenta." >&2
    fi
    reprova "$diferentes arquivo(s) em app/assets/fonts/ nao sao o que este script produz."
  fi
  echo "APROVA: as quatro fontes versionadas sao exatamente o que este script produz (hb-subset $HB_VERSAO)."
  exit 0
fi

echo "hb-subset $HB_VERSAO (arquivos versionados gerados com $HB_SUBSET_MEDIDO)"
for peso in "${PESOS[@]}"; do
  antes="$(wc -c < "$TRABALHO/original/Inter-$peso.ttf" | tr -d ' ')"
  depois="$(wc -c < "$TRABALHO/subset/Inter-$peso.ttf" | tr -d ' ')"
  cp "$TRABALHO/subset/Inter-$peso.ttf" "$DESTINO/Inter-$peso.ttf"
  echo "Inter-$peso.ttf: $antes -> $depois bytes, sha256 $(sha256_de "$DESTINO/Inter-$peso.ttf")"
done
echo "Agora rode, de app/: flutter test test/tema/inter_subset_test.dart"
