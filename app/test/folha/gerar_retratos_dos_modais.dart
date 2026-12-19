// GERADOR DOS RETRATOS DOS MODAIS (defeito de 18/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`. Roda so
// quando chamado pelo nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/filtro-vazio-18-12 \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_dos_modais.dart
//
// O cenario e o do relato: o aparelho resolve LINS, e Lins nao tem evento,
// profissional nem pet perdido. Cada caso abre um modal sobre o app de
// verdade (roteador e tema reais), retrata com ele aberto, escolhe e aplica,
// e retrata de novo. Erros de layout sao impressos, e nao interrompem.

import 'dart:io';

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/widgets/cidade_por_localizacao.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../rede/fixtures_da_rede.dart' show pagina, paginaPorPerto;
import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_da_casca.dart' show perdidos;
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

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

double get _largura =>
    double.tryParse(Platform.environment['BICHU_LARGURA'] ?? '') ?? 360;
double get _altura =>
    double.tryParse(Platform.environment['BICHU_ALTURA'] ?? '') ?? 780;
double get _escala =>
    double.tryParse(Platform.environment['BICHU_ESCALA'] ?? '') ?? 1.0;
double get _barraDeCima =>
    double.tryParse(Platform.environment['BICHU_BARRA_CIMA'] ?? '') ?? 24;
double get _barraDeBaixo =>
    double.tryParse(Platform.environment['BICHU_BARRA_BAIXO'] ?? '') ?? 48;
String get _sufixo =>
    '${_largura.toInt()}x${_altura.toInt()}-${_escala.toStringAsFixed(1)}';

Future<void> _abrirEmLins(WidgetTester tester) async {
  ligarOTema(tester);
  prepararAJanela(
    tester,
    largura: _largura,
    altura: _altura,
    densidade: densidadeDasTelas,
  );
  // As barras do sistema de um Android de ponta a ponta: a de status em cima
  // e a de navegacao em baixo.
  final cima = _barraDeCima * densidadeDasTelas;
  final baixo = _barraDeBaixo * densidadeDasTelas;
  tester.view.padding = FakeViewPadding(top: cima, bottom: baixo);
  tester.view.viewPadding = FakeViewPadding(top: cima, bottom: baixo);
  addTearDown(tester.view.resetPadding);
  addTearDown(tester.view.resetViewPadding);
  // A fonte do sistema, como no aparelho (o `escala:` de `abrirOApp` troca o
  // `MediaQueryData` inteiro e apagaria as barras do sistema).
  tester.platformDispatcher.textScaleFactorTestValue = _escala;
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  await abrirOApp(
    tester,
    rede: _redeComLinsVazia(),
    deposito: depositoLogado(
      nome: 'Marina Duarte',
      fotoUrl: foto('avatar-1.webp'),
      apelido: 'marina-duarte',
    ),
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

final List<String> _erros = <String>[];

void _relatarErro(WidgetTester tester) {
  final erro = tester.takeException();
  if (erro == null) return;
  final texto = '$erro'.split('\n').take(8).join(' | ');
  _erros.add(texto);
  // ignore: avoid_print
  print('ERRO: $texto');
}

Future<void> _pulsar(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
    _relatarErro(tester);
  }
}

Future<void> _retratar(WidgetTester tester, String nome) async {
  await _pulsar(tester);
  await deixarAsImagensChegarem(tester, assentar: false);
  _relatarErro(tester);
  religarASombra();
  await capturar(tester, subpasta: '.', nome: '$nome-$_sufixo');
}

Future<void> _tocar(WidgetTester tester, Finder alvo) async {
  await tester.ensureVisible(alvo.first);
  await _pulsar(tester);
  await tester.tap(alvo.first, warnIfMissed: false);
  await _pulsar(tester);
}

Future<void> _desmontar(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump(const Duration(seconds: 1));
  _relatarErro(tester);
  debugDisableShadows = true;
}

Finder _naFolha(String texto) =>
    find.descendant(of: find.byType(BottomSheet), matching: find.text(texto));

Future<void> _caso(
  WidgetTester tester,
  String nome, {
  required Future<void> Function() ir,
  required Future<void> Function() abrir,
  Future<void> Function()? escolher,
}) async {
  _erros.clear();
  await _abrirEmLins(tester);
  await ir();
  await _retratar(tester, '$nome-0-antes');
  await abrir();
  await _retratar(tester, '$nome-1-aberto');
  if (escolher != null) {
    await escolher();
    await _retratar(tester, '$nome-2-aplicado');
  }
  // ignore: avoid_print
  print('RESUMO $nome $_sufixo: ${_erros.length} erro(s)');
  await _desmontar(tester);
}

Future<void> _escolherEAplicar(WidgetTester tester, String opcao) async {
  await _tocar(tester, _naFolha(opcao));
  await _tocar(tester, _naFolha('Aplicar'));
}

void main() {
  setUpAll(() async {
    await carregarAsFontes();
    instalarAsFotos();
  });

  testWidgets('eventos', (tester) async {
    await _caso(
      tester,
      'eventos',
      ir: () => abrirAAba(tester, 'Rede'),
      abrir: () => _tocar(tester, find.byIcon(Icons.tune)),
      escolher: () => _escolherEAplicar(tester, 'Gratuito'),
    );
  });

  testWidgets('comunidade', (tester) async {
    await _caso(
      tester,
      'comunidade',
      ir: () async {
        await abrirAAba(tester, 'Rede');
        await _tocar(tester, find.widgetWithText(Tab, 'Comunidade'));
      },
      abrir: () => _tocar(tester, find.byIcon(Icons.tune)),
      escolher: () => _escolherEAplicar(tester, 'Veterinário'),
    );
  });

  testWidgets('pets', (tester) async {
    await _caso(
      tester,
      'pets',
      ir: () => abrirAAba(tester, 'Pets'),
      abrir: () => _tocar(tester, find.byIcon(Icons.tune)),
      escolher: () => _escolherEAplicar(tester, 'Cachorro'),
    );
  });

  testWidgets('cidade', (tester) async {
    await _caso(
      tester,
      'cidade',
      ir: () => abrirAAba(tester, 'Rede'),
      abrir: () => _tocar(tester, find.text(CidadeEmUso.rotulo('Lins'))),
    );
  });

  testWidgets('sair', (tester) async {
    await _caso(
      tester,
      'sair',
      ir: () async {
        final contexto = tester.element(find.byType(Scaffold).first);
        GoRouter.of(contexto).go(Rotas.perfil);
        await _pulsar(tester);
      },
      abrir: () async {
        await tester.scrollUntilVisible(
          find.text('Sair da conta'),
          300,
          scrollable: find.byType(Scrollable).first,
        );
        await _tocar(tester, find.text('Sair da conta'));
      },
    );
  });
}
