// TODA FOLHA MODAL ABRE POR CIMA DA BARRA DE BAIXO (defeito de 18/12/2026).
//
// O RELATO: em Lins, sem evento, profissional nem pet perdido, o filtro de
// `Eventos`, `Comunidade` e `Pets` abria "quebrado", e o cliente achou o mesmo
// em todas as janelas que abrem por cima da pagina, `Sair da conta` incluido.
//
// A CAUSA: `showModalBottomSheet` abre no navegador mais proximo, que nas
// abas e o do ramo do `StatefulShellRoute`. A barra de baixo mora FORA dele
// (`CascaComAbas`): a folha nascia acima da barra, o veu nao a cobria e as
// abas continuavam tocaveis com o modal aberto. A folha de sair, alem disso,
// ficava presa a 9/16 da tela e sem rolagem: em 360 x 780 com a fonte em 1,3
// o botao `Sair` ficava abaixo da tela.
//
// A CORRECAO: `abrirFolha` (`lib/widgets/folha_por_cima.dart`), a unica porta
// de folha do app, abre sempre no navegador raiz e com `isScrollControlled`.
//
// DESLIGAR PARA VER REPROVAR (medido): em `folha_por_cima.dart`, troque
// `useRootNavigator: true` por `false` -> reprovam os casos de `Eventos`,
// `Comunidade`, `Pets`, a folha da cidade e `Sair da conta`, com "a folha
// nasceu no navegador do ramo". Tire o `ConteudoDaFolha` da folha de
// sair -> reprova `Sair da conta` com o botao fora da tela.

import 'dart:io';

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/widgets/cidade_por_localizacao.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../folha/massa_da_casca.dart' show perdidos;
import '../folha/massa_dos_retratos.dart';
import '../rede/fixtures_da_rede.dart' show pagina, paginaPorPerto;
import '../telas/ajuda_de_tela.dart';

/// A rede dos retratos, com Lins vazia nas listas da `Rede` e de `Pets`.
Future<http.Response> Function(http.Request) _redeComLinsVazia() {
  final base = redeDosRetratos();
  return (http.Request req) async {
    final cidade = req.url.queryParameters['city'];
    final emLins = cidade != null && chaveDaCidade(cidade) == 'lins';
    if (emLins && req.method == 'GET') {
      switch (req.url.path) {
        case '/v1/network/events':
          return json200(pagina(const <Map<String, dynamic>>[]));
        case '/v1/network/events/nearby':
          return json200(paginaPorPerto(const <Map<String, dynamic>>[]));
        case '/v1/directory/entries':
        case '/v1/public/directory/entries':
          return json200(<String, dynamic>{
            'items': const <Map<String, dynamic>>[],
            'page': 1,
            'limit': 20,
            'total': 0,
            'distance_available': false,
            'applied_filters': const <String, String>{'scope': 'all'},
          });
        case '/v1/public/lost-pets':
          return json200(perdidos(vazio: true));
      }
    }
    return base(req);
  };
}

/// Um Android de ponta a ponta: barra de status em cima, barra de tres botoes
/// em baixo.
const double _barraDeCima = 24;
const double _barraDeBaixo = 48;

Future<void> _abrirEmLins(
  WidgetTester tester, {
  required Size tela,
  required double escala,
}) async {
  const densidade = 3.0;
  tester.view.physicalSize = tela * densidade;
  tester.view.devicePixelRatio = densidade;
  const cima = _barraDeCima * densidade;
  const baixo = _barraDeBaixo * densidade;
  tester.view.padding = const FakeViewPadding(top: cima, bottom: baixo);
  tester.view.viewPadding = const FakeViewPadding(top: cima, bottom: baixo);
  addTearDown(tester.view.reset);
  // A fonte do SISTEMA, como no aparelho: o app a le de `MediaQuery` e a
  // limita entre 1 e 2. O `escala:` de `abrirOApp` troca o `MediaQueryData`
  // inteiro e apagaria as barras do sistema medidas aqui.
  tester.platformDispatcher.textScaleFactorTestValue = escala;
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

  await abrirOApp(
    tester,
    rede: _redeComLinsVazia(),
    deposito: depositoLogado(nome: 'Marina Duarte', apelido: 'marina-duarte'),
    localizacao: LocalizacaoDeTeste(
      PermissaoDeLocalizacao.concedida,
      resultadoDaCidade: CidadeResolvida('Lins'),
    ),
  );
  AppConfig.carregar(
    apiBaseUrlDeTeste: urlBaseDeTeste,
    versaoDosTermosDeTeste: '2026-09-01',
  );
  addTearDown(AppConfig.limparParaTeste);
}

/// A massa dos retratos tem esqueleto e foto que nunca assentam: pulsa em vez
/// de `pumpAndSettle`.
Future<void> _pulsar(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _tocar(WidgetTester tester, Finder alvo) async {
  await tester.ensureVisible(alvo.first);
  await _pulsar(tester);
  await tester.tap(alvo.first);
  await _pulsar(tester);
}

Finder _naFolha(String texto) =>
    find.descendant(of: find.byType(BottomSheet), matching: find.text(texto));

/// O que vale para TODA folha aberta: nasce no navegador raiz, o veu cobre a
/// barra de baixo, a barra nao recebe toque e [botao] cabe inteiro na tela.
void _conferirAFolha(WidgetTester tester, String onde, {String? botao}) {
  final folha = find.byType(BottomSheet);
  expect(folha, findsOneWidget, reason: 'REPROVA: em $onde a folha nao abriu.');

  final navegador = Navigator.of(tester.element(folha));
  final raiz = Navigator.of(tester.element(folha), rootNavigator: true);
  expect(
    identical(navegador, raiz),
    isTrue,
    reason:
        'REPROVA: em $onde a folha nasceu no navegador do ramo, e nao no '
        'raiz: a barra de baixo fica fora do modal.',
  );

  final barra = find.byType(NavigationBar);
  expect(barra, findsOneWidget);
  final retanguloDaBarra = tester.getRect(barra);
  final resultado = tester.hitTestOnBinding(retanguloDaBarra.center);
  final daBarra = <RenderObject>{
    for (final e
        in find
            .descendant(of: barra, matching: find.byType(NavigationDestination))
            .evaluate())
      e.renderObject!,
  };
  final tocouABarra = resultado.path.any((e) => daBarra.contains(e.target));
  expect(
    tocouABarra,
    isFalse,
    reason:
        'REPROVA: em $onde a barra de baixo recebeu o toque com a folha '
        'aberta. Ela tem de ficar sob o veu do modal.',
  );
  final veus = find.byType(ModalBarrier).evaluate().where((e) {
    final caixa = e.renderObject! as RenderBox;
    if (!caixa.hasSize) return false;
    final r = caixa.localToGlobal(Offset.zero) & caixa.size;
    return r.contains(retanguloDaBarra.center);
  });
  expect(
    veus,
    isNotEmpty,
    reason: 'REPROVA: em $onde nenhum veu de modal cobre a barra de baixo.',
  );

  if (botao != null) {
    final alvo = _naFolha(botao);
    expect(alvo, findsOneWidget);
    final r = tester.getRect(alvo);
    final altura =
        tester.view.physicalSize.height / tester.view.devicePixelRatio;
    expect(
      r.bottom <= altura - _barraDeBaixo,
      isTrue,
      reason:
          'REPROVA: em $onde o botao `$botao` termina em ${r.bottom} dp, '
          'abaixo da area visivel (${altura - _barraDeBaixo} dp).',
    );
  }
  expect(tester.takeException(), isNull);
}

const List<(Size, double)> _medidas = <(Size, double)>[
  (Size(360, 780), 1.0),
  (Size(360, 780), 1.3),
  (Size(393, 852), 1.0),
  (Size(412, 915), 1.3),
];

String _nome(Size s, double e) =>
    '${s.width.toInt()} x ${s.height.toInt()}, fonte ${e.toStringAsFixed(1)}';

Future<void> _desmontar(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  test('nenhum `showModalBottomSheet` em lib/ fora de `abrirFolha`', () {
    final fora = <String>[];
    for (final arquivo
        in Directory('lib')
            .listSync(recursive: true)
            .whereType<File>()
            .where((f) => f.path.endsWith('.dart'))) {
      if (arquivo.path.endsWith('folha_por_cima.dart')) continue;
      final linhas = arquivo.readAsLinesSync();
      for (var i = 0; i < linhas.length; i++) {
        final l = linhas[i].trimLeft();
        if (l.startsWith('//')) continue;
        if (l.contains('showModalBottomSheet') ||
            l.contains('useRootNavigator: false')) {
          fora.add('${arquivo.path}:${i + 1}');
        }
      }
    }
    expect(
      fora,
      isEmpty,
      reason:
          'REPROVA: folha aberta fora de `abrirFolha` nasce no navegador '
          'do ramo, por baixo da barra de baixo.',
    );
  });

  for (final (tela, escala) in _medidas) {
    final medida = _nome(tela, escala);

    testWidgets('Eventos em Lins, filtro aberto e aplicado ($medida)', (
      tester,
    ) async {
      await _abrirEmLins(tester, tela: tela, escala: escala);
      await abrirAAba(tester, 'Rede');
      await _pulsar(tester);
      await _tocar(tester, find.byIcon(Icons.tune));
      _conferirAFolha(tester, 'Eventos', botao: 'Aplicar');
      await _tocar(tester, _naFolha('Gratuito'));
      await _tocar(tester, _naFolha('Aplicar'));
      expect(find.byType(BottomSheet), findsNothing);
      expect(find.text('Nenhum evento com esses filtros'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await _desmontar(tester);
    });

    testWidgets('Comunidade em Lins, filtro aberto e aplicado ($medida)', (
      tester,
    ) async {
      await _abrirEmLins(tester, tela: tela, escala: escala);
      await abrirAAba(tester, 'Rede');
      await _tocar(tester, find.widgetWithText(Tab, 'Comunidade'));
      await _tocar(tester, find.byIcon(Icons.tune));
      _conferirAFolha(tester, 'Comunidade', botao: 'Aplicar');
      await _tocar(tester, _naFolha('Veterinário'));
      await _tocar(tester, _naFolha('Aplicar'));
      expect(find.byType(BottomSheet), findsNothing);
      expect(find.text('Nada com esses filtros'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await _desmontar(tester);
    });

    testWidgets('Pets em Lins, filtro aberto e aplicado ($medida)', (
      tester,
    ) async {
      await _abrirEmLins(tester, tela: tela, escala: escala);
      await abrirAAba(tester, 'Pets');
      await _pulsar(tester);
      await _tocar(tester, find.byIcon(Icons.tune));
      _conferirAFolha(tester, 'Pets', botao: 'Aplicar');
      await _tocar(tester, _naFolha('Cachorro'));
      await _tocar(tester, _naFolha('Aplicar'));
      expect(find.byType(BottomSheet), findsNothing);
      expect(find.text('Nenhum pet perdido com esse recorte.'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await _desmontar(tester);
    });

    testWidgets('A folha da cidade, pelo `Em Lins` ($medida)', (tester) async {
      await _abrirEmLins(tester, tela: tela, escala: escala);
      await abrirAAba(tester, 'Rede');
      await _tocar(tester, find.text(CidadeEmUso.rotulo('Lins')));
      _conferirAFolha(tester, 'folha da cidade', botao: 'Aplicar');
      await _desmontar(tester);
    });

    testWidgets('Sair da conta ($medida)', (tester) async {
      await _abrirEmLins(tester, tela: tela, escala: escala);
      GoRouter.of(tester.element(find.byType(Scaffold).first)).go(Rotas.perfil);
      await _pulsar(tester);
      final item = find.text('Sair da conta');
      await tester.scrollUntilVisible(
        item,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await _tocar(tester, item);
      _conferirAFolha(tester, 'Sair da conta', botao: 'Sair');
      // O `Sair` recebe o toque e a folha fecha. A massa dos retratos nao
      // serve a rota de encerrar a sessao: o 404 dela e da bancada.
      await tester.tap(_naFolha('Sair'));
      await _pulsar(tester);
      expect(find.byType(BottomSheet), findsNothing);
      final erro = tester.takeException();
      expect(
        erro == null || '$erro'.contains('status: 404'),
        isTrue,
        reason: '$erro',
      );
      await _desmontar(tester);
    });
  }
}
