// A CHAVE DE DIRECAO DOS GERADORES DA FOLHA (17/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`.
//
// Este arquivo existe para ser o UNICO ponto que muda quando uma direcao
// visual for ligada. Os dois geradores (`gerar_folha_de_componentes.dart` e
// `gerar_telas_da_casca.dart`) leem `BICHU_DIRECAO` do ambiente, chamam
// [ligarADirecao] antes de montar qualquer widget e gravam em
// `$BICHU_PREVIAS_DIR/<direcao>/`. O "antes" e o "depois" saem do MESMO
// gerador, com a MESMA massa de dados, ou a comparacao mede o gerador e nao a
// tela.
//
// ---------------------------------------------------------------------------
// COMO LIGAR UMA DIRECAO
// ---------------------------------------------------------------------------
// Nesta branch so existe `hoje`: `app/lib` nao tem chave nenhuma, e qualquer
// outro nome REPROVA em vez de gerar uma segunda copia do "hoje" com nome de
// "depois".
//
// A frente `frente/app-campos-17-12` guarda a chave em
// `app/lib/theme/direcao_de_previa.dart` (`BancadaDePrevia.direcao`, enum
// `DirecaoDePrevia { hoje, a, b, c }`). Numa branch que tenha aquele arquivo,
// o encaixe sao tres linhas aqui, e nada nos geradores:
//
//   import 'package:bichu/theme/direcao_de_previa.dart';
//   ...
//   BancadaDePrevia.direcao = DirecaoDePrevia.values.byName(nome);
//   addTearDown(() => BancadaDePrevia.direcao = DirecaoDePrevia.hoje);
//
// A chave e estatica e lida pelos widgets no `build`, entao vale tanto para a
// bancada de componentes (que monta `MaterialApp` com [temaDaFolha]) quanto
// para as telas (que montam o `BichuApp` inteiro, com o tema dele).
//
// Se a direcao for um `ThemeData` novo, e nao uma chave lida pelos widgets,
// [temaDaFolha] e o segundo ponto de troca, e so a bancada de componentes o
// enxerga: as telas pintam o tema que o `BichuApp` instala.

import 'dart:io';

import 'package:bichu/theme/bichu_theme.dart';
import 'package:bichu/theme/direcao_de_previa.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// As direcoes que esta branch sabe pintar NOS GERADORES DA FOLHA: o app de
/// hoje, o sistema H, que o cliente escolheu em 17/12/2026, e a hc, a mesma H
/// com o Carmim da marca no lugar da terra (pedido dele no mesmo dia). As
/// outras
/// direcoes de `DirecaoDePrevia` (a, b, c, i, j) so foram desenhadas para as
/// duas telas de formulario e nao tem sistema inteiro para pintar aqui.
const List<String> direcoesConhecidas = <String>['hoje', 'h', 'hc'];

/// A direcao pedida por `BICHU_DIRECAO`. Ausente, `hoje`.
String get direcaoPedida {
  final pedida = Platform.environment['BICHU_DIRECAO'];
  if (pedida == null || pedida.isEmpty) return 'hoje';
  return pedida;
}

/// Liga a direcao [nome] antes de qualquer widget ser montado.
///
/// REPROVA com nome desconhecido: gerar o tema de hoje numa pasta chamada `a`
/// seria entregar um "depois" identico ao "antes", e imagem identica com nome
/// diferente e lida como "a direcao nao muda nada".
void ligarADirecao(String nome) {
  if (!direcoesConhecidas.contains(nome)) {
    throw StateError(
      'REPROVA: `BICHU_DIRECAO` veio "$nome", e esta branch so sabe pintar '
      '${direcoesConhecidas.join(', ')}. Ligar uma direcao e trocar o corpo '
      'de `ligarADirecao` em `app/test/folha/direcao.dart` (ver a prosa do '
      'topo do arquivo) numa branch cujo `app/lib` tenha a chave.',
    );
  }
  // O encaixe descrito na prosa do topo: a chave e a `BancadaDePrevia` de
  // `app/lib/theme/direcao_de_previa.dart`, lida pelo tema e pelos widgets.
  BancadaDePrevia.direcao = DirecaoDePrevia.values.byName(nome);
  addTearDown(() => BancadaDePrevia.direcao = DirecaoDePrevia.hoje);

  // SOMBRA. O `flutter test` liga `debugDisableShadows`, e com ele toda
  // `BoxShadow` sai como um bloco chapado, sem desfoque: bom para golden, ruim
  // para quem vai julgar acabamento. O retrato `hoje` FICA como foi gerado
  // (byte a byte); a direcao nova pinta a sombra de verdade, porque no sistema
  // H e a sombra, e nao o contorno, que separa cartao de pagina.
  if (nome != 'hoje') {
    debugDisableShadows = false;
    addTearDown(() => debugDisableShadows = true);
  }
}

/// Religa a sombra de verdade para a SEGUNDA captura de um mesmo teste.
///
/// `capturar` devolve `debugDisableShadows` ao lugar depois de cada imagem (a
/// conferencia do framework roda antes dos `addTearDown`). Um teste que tira
/// duas imagens pintava a segunda com a sombra chapada: na tela 09 a sombra
/// da barra de baixo saia como duas faixas cinza. No retrato `hoje` nao faz
/// nada, e a imagem continua byte a byte igual.
void religarASombraDaDirecao() {
  if (BancadaDePrevia.direcao != DirecaoDePrevia.hoje) {
    debugDisableShadows = false;
  }
}

/// O tema da bancada de componentes. Tema claro, o que o app instala.
ThemeData temaDaFolha() => BichuTheme.claro;
