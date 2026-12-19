// GERADOR DOS RETRATOS DE PERTO E LOJA (Trello do cliente, 18/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/trello-perto-loja-18-12 \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_perto_e_loja.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/claro/<largura>-<nome>.png`, nas duas
// larguras pedidas (360 x 780 e 412 x 915 dp), a 3x.
//
// O app inteiro (`BichuApp`) roda sobre a rede dos retratos de
// `massa_dos_retratos.dart`; a unica diferenca e que a pagina da Clinica Vila
// Bichos ganha os cinco campos que o painel preenche desde 16/12/2026
// (WhatsApp, horario, Instagram, especies e servicos), e que o Instagram e o
// WhatsApp tem telefone para existir.

import 'dart:convert';

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_da_casca.dart' show pedidosSemResposta;
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

/// A rede dos retratos, com a pagina do local completa.
Future<http.Response> Function(http.Request) _rede() {
  final base = redeDosRetratos();
  return (http.Request req) async {
    final resposta = await base(req);
    if (req.method == 'GET' &&
        req.url.path == '/v1/directory/entries/clinica-vila-bichos') {
      final corpo = jsonDecode(utf8.decode(resposta.bodyBytes))
          as Map<String, dynamic>;
      corpo
        ..['phone_e164'] = '+5511988887777'
        ..['phone_is_whatsapp'] = true
        ..['opening_hours'] = 'Seg a Sex, 8h às 19h · Sáb, 9h às 13h'
        ..['instagram_url'] = 'https://www.instagram.com/clinicavilabichos'
        ..['species'] = <String>['dog', 'cat']
        ..['services'] = <Map<String, String>>[
          <String, String>{'code': 'leva_e_traz', 'label': 'Leva e traz'},
        ];
      return json200(corpo);
    }
    return resposta;
  };
}

/// As duas larguras pedidas, com a altura de cada aparelho.
const List<Size> _aparelhos = <Size>[Size(360, 780), Size(412, 915)];

Future<void> _abrir(WidgetTester tester, Size aparelho) async {
  ligarOTema(tester);
  prepararAJanela(
    tester,
    largura: aparelho.width,
    altura: aparelho.height,
    densidade: densidadeDasTelas,
  );
  await abrirOApp(
    tester,
    rede: _rede(),
    deposito: depositoLogado(
      nome: 'Marina Duarte',
      fotoUrl: foto('avatar-1.webp'),
      apelido: 'marina-duarte',
    ),
    localizacao: LocalizacaoDeTeste(PermissaoDeLocalizacao.negada),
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

Future<void> _empilhar(WidgetTester tester, String rota) async {
  final contexto = tester.element(find.byType(Scaffold).first);
  GoRouter.of(contexto).push(rota);
  await _pulsar(tester);
}

Future<void> _tocar(WidgetTester tester, Finder alvo) async {
  await tester.ensureVisible(alvo);
  await _pulsar(tester);
  await tester.tap(alvo);
  await _pulsar(tester);
}

Future<void> _retratar(WidgetTester tester, Size aparelho, String nome) async {
  await _pulsar(tester);
  await deixarAsImagensChegarem(tester, assentar: false);
  await capturar(
    tester,
    subpasta: '.',
    nome: '${aparelho.width.toInt()}-$nome',
  );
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

  for (final aparelho in _aparelhos) {
    final largura = aparelho.width.toInt();

    testWidgets('$largura: pagina do local, topo', (tester) async {
      await _abrir(tester, aparelho);
      await _empilhar(tester, Rotas.localDoPertoDe('clinica-vila-bichos'));
      await _retratar(tester, aparelho, '01-local-topo');
      await _desmontar(tester);
    });

    testWidgets('$largura: pagina do local, servicos e especies',
        (tester) async {
      await _abrir(tester, aparelho);
      await _empilhar(tester, Rotas.localDoPertoDe('clinica-vila-bichos'));
      // Rola por saltos (`jumpTo`), sem arrasto: o arrasto embala e passa do
      // ponto, e a medida sai de um quadro que ainda esta andando.
      final rolagem = tester
          .state<ScrollableState>(
            find
                .byWidgetPredicate(
                  (w) =>
                      w is Scrollable && w.axisDirection == AxisDirection.down,
                )
                .first,
          )
          .position;
      while (find.text('Serviços').evaluate().isEmpty &&
          rolagem.pixels < rolagem.maxScrollExtent) {
        rolagem.jumpTo(rolagem.pixels + 200);
        await tester.pump();
      }
      final topo = tester.getRect(find.text('Serviços')).top;
      rolagem.jumpTo(rolagem.pixels + topo - 90);
      await tester.pump();
      await _retratar(tester, aparelho, '02-local-servicos-e-especies');
      await _desmontar(tester);
    });

    testWidgets('$largura: pagina do local, horario e instagram',
        (tester) async {
      await _abrir(tester, aparelho);
      await _empilhar(tester, Rotas.localDoPertoDe('clinica-vila-bichos'));
      await tester.scrollUntilVisible(
        find.text('Leva e traz'),
        300,
        scrollable: find.byType(Scrollable).last,
      );
      await tester.drag(
        find.byType(Scrollable).last,
        const Offset(0, -120),
      );
      await _retratar(tester, aparelho, '03-local-horario-e-instagram');
      await _desmontar(tester);
    });

    testWidgets('$largura: indicar profissional ou estabelecimento',
        (tester) async {
      await _abrir(tester, aparelho);
      await _empilhar(tester, Rotas.sugerirProfissional);
      await _retratar(tester, aparelho, '07-indicar');
      await _desmontar(tester);
    });

    testWidgets('$largura: loja, cartoes', (tester) async {
      await _abrir(tester, aparelho);
      await abrirAAba(tester, 'Loja');
      await _pulsar(tester);
      await _retratar(tester, aparelho, '04-loja-cartoes');
      await _desmontar(tester);
    });

    testWidgets('$largura: loja, folha de filtros aberta', (tester) async {
      await _abrir(tester, aparelho);
      await abrirAAba(tester, 'Loja');
      await _pulsar(tester);
      await _tocar(tester, find.byIcon(Icons.tune));
      await _retratar(tester, aparelho, '05-loja-filtro-aberto');
      await _desmontar(tester);
    });

    testWidgets('$largura: loja, categoria escolhida dentro da folha',
        (tester) async {
      await _abrir(tester, aparelho);
      await abrirAAba(tester, 'Loja');
      await _pulsar(tester);
      await _tocar(tester, find.byIcon(Icons.tune));
      await _tocar(tester, find.text('Gato'));
      await _tocar(tester, find.text('Passeio'));
      await _retratar(tester, aparelho, '06-loja-filtro-subcategoria-na-hora');
      await _desmontar(tester);
    });
  }

  test('o que a massa nao cobriu', () {
    for (final pedido in pedidosSemResposta.toList()..sort()) {
      // ignore: avoid_print
      print('REDE SEM RESPOSTA: $pedido');
    }
  });
}
