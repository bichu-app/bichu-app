// GERADOR DOS RETRATOS DA CIDADE EM USO NA `Rede` (pedido de 18/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/rede-cidade-18-12 \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_da_cidade_na_rede.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/claro/<nome>.png`, 390 x 844 dp a 3x.
//
// O CENARIO E O DO RELATO: o aparelho resolve LINS, e Lins nao tem evento nem
// profissional. O app inteiro (`BichuApp`) roda sobre a rede dos retratos de
// `massa_dos_retratos.dart`; a unica diferenca e que as listas da `Rede`
// respondem vazio quando o recorte e Lins, como o servidor responde. Sem
// recorte, a massa de sempre.

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/widgets/cidade_por_localizacao.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../rede/fixtures_da_rede.dart' show pagina, paginaPorPerto;
import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

/// A rede dos retratos, com Lins vazia nas tres listas da `Rede`.
Future<http.Response> Function(http.Request) redeComLinsVazia() {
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
      }
    }
    return base(req);
  };
}

Future<void> _abrirEmLins(
  WidgetTester tester, {
  double largura = larguraDoCelular,
  double altura = alturaDoCelular,
}) async {
  ligarOTema(tester);
  prepararAJanela(
    tester,
    largura: largura,
    altura: altura,
    densidade: densidadeDasTelas,
  );
  await abrirOApp(
    tester,
    rede: redeComLinsVazia(),
    deposito: depositoLogado(nome: 'Marina Duarte', fotoUrl: foto('avatar-1.webp')),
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

Future<void> _pulsar(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _tocar(WidgetTester tester, Finder alvo) async {
  await tester.ensureVisible(alvo);
  await _pulsar(tester);
  await tester.tap(alvo);
  await _pulsar(tester);
}

Future<void> _irParaComunidade(WidgetTester tester) async {
  final aba = find.widgetWithText(Tab, 'Comunidade');
  await tester.ensureVisible(aba);
  await _pulsar(tester);
  await tester.tap(aba);
  await _pulsar(tester);
}

Future<void> _retratar(WidgetTester tester, String nome) async {
  await _pulsar(tester);
  await deixarAsImagensChegarem(tester, assentar: false);
  await capturar(tester, subpasta: '.', nome: nome);
}

/// A folga minima entre o pe do botao `Ver de todas as cidades` e o alto do
/// botao flutuante, na ABERTURA da tela, sem rolar (cliente, 18/12/2026).
const double _folgaMinima = 16;

/// Mede, imprime e REPROVA abaixo de [_folgaMinima]. Roda antes de cada
/// retrato do vazio: a imagem nao sai se o botao estiver coberto.
Future<void> _conferirAFolga(
  WidgetTester tester,
  String onde, {
  bool exigir = true,
}) async {
  await _pulsar(tester);
  final flutuante = tester.getRect(find.byType(FloatingActionButton));
  final botao = tester.getRect(
    find.widgetWithText(OutlinedButton, rotuloDeVerDeTodasAsCidades),
  );
  final folga = flutuante.top - botao.bottom;
  // ignore: avoid_print
  print(
    'MEDIDA $onde: botao do vazio ${botao.top.toStringAsFixed(1)} a '
    '${botao.bottom.toStringAsFixed(1)}, flutuante ${flutuante.top} a '
    '${flutuante.bottom}, folga ${folga.toStringAsFixed(1)} dp',
  );
  if (exigir && folga < _folgaMinima) {
    throw StateError(
      'REPROVA: em $onde o botao `Ver de todas as cidades` termina a '
      '${folga.toStringAsFixed(1)} dp do botao flutuante, abaixo dos '
      '$_folgaMinima pedidos.',
    );
  }
}

Future<void> _desmontar(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  setUpAll(() async {
    await carregarAsFontes();
    instalarAsFotos();
  });

  testWidgets('eventos', (tester) async {
    await _abrirEmLins(tester);
    await abrirAAba(tester, 'Rede');
    await _conferirAFolga(tester, 'Eventos, 390 x 844');
    await _retratar(tester, '01-eventos-em-lins');

    await _tocar(tester, find.text(rotuloDeVerDeTodasAsCidades));
    await tester.dragFrom(const Offset(195, 500), const Offset(0, 800));
    await _retratar(tester, '02-eventos-todas-as-cidades');
    await _desmontar(tester);
  });

  testWidgets('folha da cidade', (tester) async {
    await _abrirEmLins(tester);
    await abrirAAba(tester, 'Rede');
    await tester.tap(find.text(CidadeEmUso.rotulo('Lins')));
    await _retratar(tester, '03-folha-da-cidade');
    await _desmontar(tester);
  });

  testWidgets('comunidade', (tester) async {
    await _abrirEmLins(tester);
    await abrirAAba(tester, 'Rede');
    await _irParaComunidade(tester);
    await _conferirAFolga(tester, 'Comunidade, 390 x 844');
    await _retratar(tester, '04-comunidade-em-lins');

    await _tocar(tester, find.text(rotuloDeVerDeTodasAsCidades));
    await tester.dragFrom(const Offset(195, 500), const Offset(0, 800));
    await _retratar(tester, '05-comunidade-todas-as-cidades');
    await _desmontar(tester);
  });

  // A TELA MENOR, so MEDIDA e impressa, sem reprovar e sem imagem: em 360 x
  // 780 nenhuma altura de recorte da cena tira o botao de baixo do
  // flutuante (medido em 18/12/2026; ver o relatorio da frente).
  testWidgets('folga em 360 x 780', (tester) async {
    await _abrirEmLins(tester, largura: 360, altura: 780);
    await abrirAAba(tester, 'Rede');
    await _conferirAFolga(tester, 'Eventos, 360 x 780', exigir: false);
    await _irParaComunidade(tester);
    await _conferirAFolga(tester, 'Comunidade, 360 x 780', exigir: false);
    await _desmontar(tester);
    // Sem `capturar`, ninguem devolve a sombra ao lugar, e o `flutter test`
    // reprova o caso que termina com ela fora (ver `capturar`).
    debugDisableShadows = true;
  });
}
