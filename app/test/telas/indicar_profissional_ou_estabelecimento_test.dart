// A TELA DE INDICAR: TITULO E AVISO (Trello do cliente, 18/12/2026).
//
//   12. *"aqui nao deveria ser profissional ou estabelecimento?"*: o titulo
//       passa a ser `Indicar profissional ou estabelecimento`, inteiro, sem
//       reticencias, na largura de 360 dp.
//   13. *"no aviso fala que o estabelecimento e avisado e decide se quer
//       aparecer, acho que precisa retirar isso"*: a frase sai, e fica so
//       `A gente confere antes de publicar.`, que continua verdadeira.

import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'sugerir_profissional_test.dart'
    show abrirAPorta, abrirPerto, redeDaIndicacao;

/// O `RenderParagraph` do titulo da barra de topo.
RenderParagraph _paragrafoDoTitulo(WidgetTester tester) => tester
    .renderObject<RenderParagraph>(
      find.descendant(
        of: find.byType(AppBar),
        matching: find.text('Indicar profissional ou estabelecimento'),
      ),
    );

/// Carrega a `Inter` de verdade: a fonte sintetica do ambiente de teste desenha
/// cada glifo com a largura do tamanho, e o titulo mediria o dobro do que mede
/// no aparelho (o mesmo cuidado de `loja_cupom_chamativo_test.dart`).
Future<void> _carregarAInter() async {
  final carregador = FontLoader('Inter');
  for (final nome in <String>[
    'Inter-Regular.ttf',
    'Inter-Medium.ttf',
    'Inter-SemiBold.ttf',
    'Inter-Bold.ttf',
  ]) {
    final arquivo = File('assets/fonts/$nome');
    if (!arquivo.existsSync()) {
      fail('REPROVA: nao achei "assets/fonts/$nome"; sem a `Inter` real a '
          'medida do titulo e da fonte sintetica.');
    }
    carregador.addFont(
      Future<ByteData>.value(
        ByteData.sublistView(arquivo.readAsBytesSync()),
      ),
    );
  }
  await carregador.load();
}

void main() {
  setUpAll(_carregarAInter);

  group('item 12: o titulo diz profissional OU estabelecimento', () {
    testWidgets('ISCA -- o titulo inteiro cabe a 360 dp, sem reticencias',
        (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `sugerir_profissional.dart`, tire o
      // `linhasDoTitulo: 2` da `BarraDeConta`. O titulo volta a uma linha e
      // sai cortado: `didExceedMaxLines` vira verdadeiro.
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(360, 780);
      addTearDown(tester.view.reset);

      await abrirPerto(
        tester,
        rede: redeDaIndicacao(enviados: <Map<String, dynamic>>[]),
      );
      await abrirAPorta(tester);

      final paragrafo = _paragrafoDoTitulo(tester);
      expect(
        paragrafo.didExceedMaxLines,
        isFalse,
        reason: 'REPROVA: o titulo da tela de indicar saiu cortado a 360 dp.',
      );
      // E coube DENTRO da barra de 64 dp, sem vazar para o corpo.
      final barra = tester.getRect(find.byType(AppBar));
      final titulo = tester.getRect(
        find.descendant(
          of: find.byType(AppBar),
          matching: find.text('Indicar profissional ou estabelecimento'),
        ),
      );
      expect(titulo.bottom, lessThanOrEqualTo(barra.bottom));
    });
  });

  group('item 13: o aviso nao promete que o estabelecimento decide', () {
    testWidgets('a frase do aviso e so a da conferencia', (tester) async {
      await abrirPerto(
        tester,
        rede: redeDaIndicacao(enviados: <Map<String, dynamic>>[]),
      );
      await abrirAPorta(tester);

      expect(find.text('A gente confere antes de publicar.'), findsOneWidget);
      expect(find.textContaining('é avisado'), findsNothing);
      expect(find.textContaining('decide se quer aparecer'), findsNothing);
    });
  });
}
