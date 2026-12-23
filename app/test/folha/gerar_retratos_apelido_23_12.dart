// GERADOR DOS RETRATOS DA FRENTE apelido-motivo-real-23-12.
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/apelido-motivo-real-23-12 \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_apelido_23_12.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/claro/<nome>-<largura>x<altura>.png`.
//
// O app INTEIRO (`BichuApp`) roda sobre a rede dos retratos, com a conta SEM
// apelido: ele abre na escolha do apelido. Cada retrato digita um apelido e
// mostra a recusa com o motivo real (cliente, 23/12/2026). As recusas do
// servidor (`taken`, `similar`) chegam pelo `PATCH /v1/me` desta rede, com as
// mesmas frases de `TEXTOS_DO_APELIDO` em `src/shared/apelido/apelido.ts`.

import 'dart:convert';

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

const Size _tela = Size(412, 915);

const String _parecido =
    'Parecido demais com um apelido que já existe. No apelido, o hífen não conta, e '
    '“0” e “o”, “1”, “i” e “l”, “5” e “s”, “3” e “e” contam como a mesma letra.';

/// A rede dos retratos com a conta sem apelido e, quando [recusa] vem, o
/// `PATCH /v1/me` recusando o apelido com aquele codigo e aquela frase.
Future<http.Response> Function(http.Request) _rede({
  ({String codigo, String Function(String) frase})? recusa,
}) {
  final base = redeDosRetratos();
  return (http.Request req) async {
    if (req.url.path == '/v1/me' && req.method == 'GET') {
      final resposta = await base(req);
      final corpo = jsonDecode(resposta.body) as Map<String, dynamic>;
      corpo.remove('handle');
      return json200(corpo);
    }
    if (req.url.path == '/v1/me' && req.method == 'PATCH' && recusa != null) {
      final pedido = (jsonDecode(req.body) as Map<String, dynamic>)['handle'] as String;
      return http.Response(
        jsonEncode(<String, dynamic>{
          'type': 'https://api.bichu.app/problems/validation-failed',
          'title': 'Confira os dados enviados.',
          'status': 400,
          'errors': <Map<String, dynamic>>[
            <String, dynamic>{
              'field': 'handle',
              'code': recusa.codigo,
              'message': recusa.frase(pedido),
            },
          ],
        }),
        400,
        headers: const <String, String>{
          'content-type': 'application/problem+json; charset=utf-8',
        },
      );
    }
    return base(req);
  };
}

Future<void> _abrir(
  WidgetTester tester, {
  ({String codigo, String Function(String) frase})? recusa,
}) async {
  ligarOTema(tester);
  prepararAJanela(
    tester,
    largura: _tela.width,
    altura: _tela.height,
    densidade: densidadeDasTelas,
  );
  await abrirOApp(
    tester,
    rede: _rede(recusa: recusa),
    deposito: depositoLogado(
      nome: 'Marina Duarte',
      fotoUrl: foto('avatar-1.webp'),
      apelido: null,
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

Future<void> _digitar(WidgetTester tester, String apelido, {bool continuar = true}) async {
  await tester.enterText(find.byType(TextField), apelido);
  await _pulsar(tester);
  if (continuar) {
    await tester.tap(find.text('Continuar'));
    await _pulsar(tester);
  }
  // O retrato e da tela, nao do teclado: tira o foco do campo.
  FocusManager.instance.primaryFocus?.unfocus();
  await _pulsar(tester);
}

Future<void> _retratar(WidgetTester tester, String nome) async {
  await _pulsar(tester);
  await deixarAsImagensChegarem(tester, assentar: false);
  await capturar(
    tester,
    subpasta: '.',
    nome: '$nome-${_tela.width.toInt()}x${_tela.height.toInt()}',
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

  testWidgets('01 contem bichu', (tester) async {
    await _abrir(tester);
    await _digitar(tester, 'oi-bichu');
    await _retratar(tester, '01-contem-bichu');
    await _desmontar(tester);
  });

  testWidgets('02 contem bichu escrito diferente', (tester) async {
    await _abrir(tester);
    await _digitar(tester, 'b1chu-fan');
    await _retratar(tester, '02-contem-bichu-escrito-b1chu');
    await _desmontar(tester);
  });

  testWidgets('03 palavra reservada', (tester) async {
    await _abrir(tester);
    await _digitar(tester, 'suporte');
    await _retratar(tester, '03-palavra-reservada');
    await _desmontar(tester);
  });

  testWidgets('04 parecido com um que existe', (tester) async {
    await _abrir(tester, recusa: (codigo: 'similar', frase: (_) => _parecido));
    await _digitar(tester, 'mariasilva');
    await _retratar(tester, '04-parecido-com-um-que-existe');
    await _desmontar(tester);
  });

  testWidgets('05 igual ao de outra pessoa', (tester) async {
    await _abrir(
      tester,
      recusa: (codigo: 'taken', frase: (pedido) => '@$pedido já é de outro usuário.'),
    );
    await _digitar(tester, 'maria-silva');
    await _retratar(tester, '05-igual-ao-de-outra-pessoa');
    await _desmontar(tester);
  });

  testWidgets('06 formato: ponto', (tester) async {
    await _abrir(tester);
    await _digitar(tester, 'maria.silva', continuar: false);
    await _retratar(tester, '06-formato-ponto');
    await _desmontar(tester);
  });

  testWidgets('07 formato: hifen na ponta', (tester) async {
    await _abrir(tester);
    await _digitar(tester, 'maria-silva-');
    await _retratar(tester, '07-formato-hifen-na-ponta');
    await _desmontar(tester);
  });
}
