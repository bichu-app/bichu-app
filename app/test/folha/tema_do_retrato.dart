// O TEMA DOS GERADORES DE RETRATO (visual de 17/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`.
//
// Os geradores (`gerar_folha_de_componentes.dart`, `gerar_telas_da_casca.dart`
// e `gerar_retratos_do_app.dart`) leem `BICHU_TEMA` do ambiente (`claro` ou
// `escuro`), chamam [ligarOTema] antes de montar qualquer widget e gravam em
// `$BICHU_PREVIAS_DIR/<tema>/`. Os dois temas saem do MESMO gerador, com a
// MESMA massa de dados, ou a comparacao mede o gerador e nao a tela.
//
// O app nao tem chave de visual: o tema e o que o `BichuApp` instala, e o
// escuro e o que o aparelho pede (`ThemeMode.system`). Por isso o escuro aqui
// e o brilho da plataforma, e nao um tema montado a mao.

import 'dart:io';

import 'package:bichu/theme/bichu_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Os temas que os geradores sabem pintar.
const List<String> temasConhecidos = <String>['claro', 'escuro'];

/// O tema pedido por `BICHU_TEMA`. Ausente, `claro`.
String get temaPedido {
  final pedido = Platform.environment['BICHU_TEMA'];
  if (pedido == null || pedido.isEmpty) return 'claro';
  return pedido;
}

/// `true` quando o retrato e do tema escuro.
bool get retratoEscuro => temaPedido == 'escuro';

/// Liga o tema pedido antes de qualquer widget ser montado.
///
/// REPROVA com nome desconhecido: pintar o claro numa pasta chamada `escuro`
/// entregaria duas imagens iguais com nomes diferentes.
///
/// SOMBRA. O `flutter test` liga `debugDisableShadows`, e com ele toda
/// `BoxShadow` sai como um bloco chapado, sem desfoque: bom para golden, ruim
/// para quem vai julgar acabamento. Aqui a sombra e a de verdade, porque no
/// claro e ela, e nao o contorno, que separa cartao de pagina.
void ligarOTema(WidgetTester tester) {
  if (!temasConhecidos.contains(temaPedido)) {
    throw StateError(
      'REPROVA: `BICHU_TEMA` veio "$temaPedido", e os geradores so sabem '
      'pintar ${temasConhecidos.join(', ')}.',
    );
  }
  tester.platformDispatcher.platformBrightnessTestValue =
      retratoEscuro ? Brightness.dark : Brightness.light;
  addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
  debugDisableShadows = false;
  addTearDown(() => debugDisableShadows = true);
}

/// Religa a sombra de verdade para a SEGUNDA captura de um mesmo teste.
///
/// `capturar` devolve `debugDisableShadows` ao lugar depois de cada imagem (a
/// conferencia do framework roda antes dos `addTearDown`). Um teste que tira
/// duas imagens pintava a segunda com a sombra chapada.
void religarASombra() {
  debugDisableShadows = false;
}

/// O tema da bancada de componentes: o que o app instala no tema pedido.
ThemeData temaDaFolha() => retratoEscuro ? BichuTheme.escuro : BichuTheme.claro;
