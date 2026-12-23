// O CAMPO DA CONVERSA TEM PLACEHOLDER E FICA ALINHADO COM O ENVIAR
// (23/12/2026).
//
// Relato do cliente: "nao sei se e o placeholder do input de mensagem, mas ele
// ta estranho, esta por cima da linha e parece desalinhado". Medido antes da
// correcao (previas em docs/previas/conversa-campo-23-12/antes-*.png): o campo
// usava `labelText`, o rotulo flutuante subia para cima da borda no foco, e a
// altura reservada para ele punha o centro do campo fora do centro do botao de
// enviar (`Row` com `crossAxisAlignment.end`).
//
// Como cada caso reprova com o mecanismo desligado:
// - voltar a `labelText`: reprova a isca do placeholder.
// - tirar a caixa da altura do campo em volta do botao: os centros divergem
//   (o botao tem 40 dp de alvo visual e o campo, 56). No codigo de antes, com
//   a `Inter` de verdade a 375 dp, o centro do botao ficava 4 dp abaixo do
//   centro do campo nos tres estados (medido).
// - tirar o `Semantics`: reprova o caso do leitor de tela quando ha texto.

import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:bichu/api/api_client.dart';
import 'package:bichu/api/conversas_api.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/telas/mensagens/tela_da_conversa.dart';
import 'package:bichu/theme/bichu_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show FontLoader;
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const String idDaConversa = '0192f3a1-7b2c-7def-8a01-000000000001';

Map<String, dynamic> _conversa() => <String, dynamic>{
      'id': idDaConversa,
      'origin': 'connection',
      'status': 'open',
      'viewer_role': 'tutor',
      'photo_reaches_other_side': false,
      'participants': <Map<String, dynamic>>[
        <String, dynamic>{
          'role': 'tutor',
          'display_name': 'Tutor',
          'handle': null,
          'photo_icon_url': null,
        },
        <String, dynamic>{
          'role': 'finder',
          'display_name': 'Maria',
          'handle': null,
          'photo_icon_url': null,
        },
      ],
      'messages': <Map<String, dynamic>>[],
      'unread': false,
      'last_message_preview': null,
      'last_message_at': null,
      'next_cursor': null,
    };

ConversasApi _api() {
  AppConfig.limparParaTeste();
  return ConversasApi(
    ApiClient(
      config: AppConfig.carregar(apiBaseUrlDeTeste: 'https://api.teste.bichu'),
      cliente: MockClient((http.Request req) async {
        if (req.url.path == '/v1/conversations/$idDaConversa') {
          return http.Response(
            jsonEncode(_conversa()),
            200,
            headers: const <String, String>{
              'content-type': 'application/json; charset=utf-8',
            },
          );
        }
        return http.Response('', 204);
      }),
      tokenDeAcesso: () async => 'token-de-teste',
    ),
  );
}

final Finder _campo = find.byKey(const ValueKey<String>('campo-da-conversa'));
final Finder _enviar = find.byKey(const ValueKey<String>('enviar-da-conversa'));

/// A caixa DESENHADA do campo (a borda), e nao o `TextField` inteiro.
Rect _caixaDoCampo(WidgetTester tester) => tester.getRect(
      find.descendant(of: _campo, matching: find.byType(InputDecorator)),
    );

/// A `Inter` de verdade, que e a fonte do texto digitado e do placeholder.
/// Com a fonte de largura uniforme dos testes cada letra mede 16 dp, e o
/// placeholder mediria o dobro do que mede no telefone.
Future<void> _carregarAInter() async {
  final carregador = FontLoader('Inter');
  for (final peso in <String>['Regular', 'Medium', 'SemiBold', 'Bold']) {
    final arquivo = File('assets/fonts/Inter-$peso.ttf');
    if (!arquivo.existsSync()) {
      fail('REPROVA: nao achei "${arquivo.path}" a partir de '
          '"${Directory.current.path}"; sem ela a medida e da fonte sintetica.');
    }
    carregador.addFont(Future<ByteData>.value(
      ByteData.sublistView(Uint8List.fromList(arquivo.readAsBytesSync())),
    ));
  }
  await carregador.load();
}

Future<void> _abrir(WidgetTester tester) async {
  await _carregarAInter();
  tester.view.physicalSize = const Size(375 * 3, 812 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      theme: BichuTheme.claro,
      home: TelaDaConversa(conversaId: idDaConversa, conversas: _api()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('o campo tem PLACEHOLDER (hintText), e nao rotulo flutuante',
      (tester) async {
    await _abrir(tester);
    final decoracao = tester.widget<TextField>(_campo).decoration!;
    expect(decoracao.labelText, isNull,
        reason: 'labelText e o rotulo que sobe para cima da borda no foco');
    expect(decoracao.label, isNull);
    expect(decoracao.hintText, 'Escreva uma mensagem');
  });

  testWidgets('campo vazio: o centro do campo e o do botao de enviar coincidem',
      (tester) async {
    await _abrir(tester);
    final campo = _caixaDoCampo(tester);
    final botao = tester.getRect(_enviar);
    // ignore: avoid_print
    print('MEDIDO vazio campo=$campo botao=$botao');
    expect((campo.center.dy - botao.center.dy).abs(), lessThanOrEqualTo(1));
  });

  testWidgets('com foco: continua alinhado, e o texto nao sobe para a borda',
      (tester) async {
    await _abrir(tester);
    final antes = _caixaDoCampo(tester);
    await tester.tap(_campo);
    await tester.pumpAndSettle();
    final campo = _caixaDoCampo(tester);
    final botao = tester.getRect(_enviar);
    // ignore: avoid_print
    print('MEDIDO foco campo=$campo botao=$botao');
    expect(campo.height, antes.height, reason: 'o foco nao pode mudar a altura');
    expect((campo.center.dy - botao.center.dy).abs(), lessThanOrEqualTo(1));
    expect(
      find.descendant(of: _campo, matching: find.text('Escreva uma mensagem')),
      findsOneWidget,
    );
  });

  testWidgets('com tres linhas: o campo cresce e o botao fica EMBAIXO, na ultima linha',
      (tester) async {
    await _abrir(tester);
    final umaLinha = _caixaDoCampo(tester);
    await tester.tap(_campo);
    await tester.enterText(_campo, 'primeira linha\nsegunda linha\nterceira linha');
    await tester.pumpAndSettle();
    final campo = _caixaDoCampo(tester);
    final botao = tester.getRect(_enviar);
    // ignore: avoid_print
    print('MEDIDO tres-linhas campo=$campo botao=$botao');
    // Duas linhas a mais, de 24 dp cada (`bodyLarge` 16/24).
    expect(campo.height, closeTo(umaLinha.height + 48, 1));
    expect(campo.bottom, umaLinha.bottom, reason: 'o campo cresce para cima');
    // O botao fica no centro da faixa de UMA linha, colada ao fundo do campo.
    final centroDaUltimaFaixa = campo.bottom - umaLinha.height / 2;
    expect((botao.center.dy - centroDaUltimaFaixa).abs(), lessThanOrEqualTo(1));
  });

  testWidgets('o leitor de tela ouve o nome do campo, com ou sem texto',
      (tester) async {
    final semantica = tester.ensureSemantics();
    await _abrir(tester);
    expect(
      find.bySemanticsLabel(RegExp('Escreva uma mensagem')),
      findsWidgets,
    );
    await tester.enterText(_campo, 'oi');
    await tester.pumpAndSettle();
    expect(
      find.bySemanticsLabel(RegExp('Escreva uma mensagem')),
      findsWidgets,
      reason: 'com texto o placeholder some da tela, e o nome do campo nao pode '
          'sumir do leitor de tela junto',
    );
    semantica.dispose();
  });
}
