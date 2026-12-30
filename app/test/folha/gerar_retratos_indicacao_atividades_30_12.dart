// GERADOR DOS RETRATOS DA FRENTE indicacao-atividades-30-12.
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/indicacao-atividades-30-12 \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_indicacao_atividades_30_12.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/claro/`:
//  - `01-atividades-tela-<largura>x<altura>.png`: a tela "Indicar" com o campo
//    de atividade na janela e TRES atividades marcadas;
//  - `02-atividades-recorte.png`: so o campo, na mesma densidade;
//  - `03-atividades-vazio-tela-<largura>x<altura>.png`: o campo antes de marcar.
//
// O app INTEIRO (`BichuApp`) roda sobre a rede dos retratos, com a conta logada
// e de e-mail confirmado, e a tela e aberta pela rota de verdade.

import 'dart:ui' as ui;
import 'dart:io';

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/perto/sugerir_profissional.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

const Size _tela = Size(412, 915);

final Finder _campo = find.byKey(const ValueKey<String>('indicar/atividade'));

Future<void> _abrir(WidgetTester tester) async {
  ligarOTema(tester);
  prepararAJanela(
    tester,
    largura: _tela.width,
    altura: _tela.height,
    densidade: densidadeDasTelas,
  );
  await abrirOApp(
    tester,
    rede: redeDosRetratos(),
    deposito: depositoLogado(
      nome: 'Marina Duarte',
      fotoUrl: foto('avatar-1.webp'),
    ),
    localizacao: LocalizacaoDeTeste(PermissaoDeLocalizacao.negada),
  );
  AppConfig.carregar(
    apiBaseUrlDeTeste: urlBaseDeTeste,
    versaoDosTermosDeTeste: '2026-09-01',
  );
  addTearDown(AppConfig.limparParaTeste);
  await irPara(tester, Rotas.sugerirProfissional);
  expect(find.byType(TelaSugerirProfissional), findsOneWidget);
}

/// Poe o campo de atividade no meio da janela, como a pessoa o veria ao rolar.
Future<void> _mostrarOCampo(WidgetTester tester) async {
  await rolarAteDeCimaOuDeBaixo(
    tester,
    _campo,
    scrollable: find
        .descendant(
          of: find.byType(TelaSugerirProfissional),
          matching: find.byType(Scrollable),
        )
        .first,
  );
  await Scrollable.ensureVisible(
    tester.element(_campo),
    alignment: 0.4,
  );
  await tester.pumpAndSettle();
}

Future<void> _marcar(WidgetTester tester, String rotulo) async {
  await tester.tap(
    find.descendant(
      of: _campo,
      matching: find.widgetWithText(FilterChip, rotulo),
    ),
  );
  await tester.pumpAndSettle();
}

/// Captura SO o retangulo do campo, com uma margem de 16 dp.
Future<void> _recortar(WidgetTester tester, String nome) async {
  final densidade = tester.view.devicePixelRatio;
  final r = tester.getRect(_campo).inflate(16);
  final emPixel = Rect.fromLTRB(
    (r.left * densidade).clamp(0, tester.view.physicalSize.width),
    (r.top * densidade).clamp(0, tester.view.physicalSize.height),
    (r.right * densidade).clamp(0, tester.view.physicalSize.width),
    (r.bottom * densidade).clamp(0, tester.view.physicalSize.height),
  );
  late final List<int> bytes;
  await tester.runAsync(() async {
    final vista = tester.binding.renderViews.first;
    // ignore: invalid_use_of_protected_member
    final camada = vista.layer! as OffsetLayer;
    final imagem = await camada.toImage(emPixel, pixelRatio: 1);
    final dados = await imagem.toByteData(format: ui.ImageByteFormat.png);
    bytes = dados!.buffer.asUint8List();
  });
  debugDisableShadows = true;
  final pasta = pastaDoTema;
  Directory(pasta).createSync(recursive: true);
  final destino = '$pasta/$nome.png';
  File(destino).writeAsBytesSync(bytes);
  // ignore: avoid_print
  print('IMAGEM ESCRITA: $destino (${bytes.length} bytes)');
}

Future<void> _desmontar(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump(const Duration(seconds: 1));
}

String get _sufixo => '${_tela.width.toInt()}x${_tela.height.toInt()}';

void main() {
  setUpAll(() async {
    await carregarAsFontes();
    instalarAsFotos();
  });

  testWidgets('01 e 02: tres atividades marcadas', (tester) async {
    await _abrir(tester);
    await _mostrarOCampo(tester);
    for (final rotulo in <String>['Veterinário', 'Banho e tosa', 'Creche']) {
      await _marcar(tester, rotulo);
    }
    await deixarAsImagensChegarem(tester);
    await capturar(tester, subpasta: '.', nome: '01-atividades-tela-$_sufixo');
    await _recortar(tester, '02-atividades-recorte');
    await _desmontar(tester);
  });

  testWidgets('03: o campo antes de marcar', (tester) async {
    await _abrir(tester);
    await _mostrarOCampo(tester);
    await deixarAsImagensChegarem(tester);
    await capturar(
      tester,
      subpasta: '.',
      nome: '03-atividades-vazio-tela-$_sufixo',
    );
    await _desmontar(tester);
  });
}
