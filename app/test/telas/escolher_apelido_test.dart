// O APELIDO OBRIGATORIO (cliente, 18/12/2026: "segue com a opcao a").
//
// Pelo app montado e pelo roteador de verdade: quem tem conta sem apelido so
// ve `TelaEscolherApelido`, com duas saidas (sair da conta e o socorro ao pet
// achado). Toda a rede e um `MockClient` atravessando o caminho real (tela ->
// `MeApi` -> `ApiClient` -> traducao de `Problem`), e todo esperado esta escrito
// por extenso, com acento.
//
// Isca: apague o bloco "O APELIDO OBRIGATORIO" do `redirect` em `rotas.dart` e
// o primeiro caso reprova na rota (`/rede` em vez de `/escolher-apelido`).
import 'dart:convert';

import 'package:bichu/telas/conta/tela_entrar.dart';
import 'package:bichu/telas/conta/tela_escolher_apelido.dart';
import 'package:bichu/telas/escanear/tela_do_pet_da_tag.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

void main() {
  const String codigo = '7K2MQ1D4B8NV3XZ0';

  Map<String, dynamic> me({String? handle}) => <String, dynamic>{
        'id': 'u-1',
        'email': 'marina@exemplo.com.br',
        'email_verified': true,
        'contact_channel_verified': true,
        'display_name': 'Marina',
        'pending_profile_fields': const <String>[],
        'can_open_lost_case': true,
        'public_profile_enabled': false,
        'handle': handle,
      };

  http.Response problemaDoApelido() => http.Response(
        jsonEncode(<String, dynamic>{
          'type': 'https://api.bichu.app/problems/validation-failed',
          'title': 'Dados invalidos',
          'status': 400,
          'errors': <Map<String, dynamic>>[
            <String, dynamic>{
              'field': 'handle',
              'code': 'taken',
              'message': 'Esse apelido já está em uso. Escolha outro.',
            },
          ],
        }),
        400,
        headers: const <String, String>{
          'content-type': 'application/problem+json; charset=utf-8',
        },
      );

  /// O servidor: `GET /me` responde a conta como ela esta no servidor, e
  /// `PATCH /me` grava, ou recusa o apelido tomado.
  ({Future<http.Response> Function(http.Request) rede, List<String> gravados})
      servidor({String? apelidoNoServidor, bool apelidoTomado = false}) {
    final gravados = <String>[];
    String? atual = apelidoNoServidor;
    Future<http.Response> rede(http.Request req) async {
      final caminho = req.url.path;
      if (caminho == '/v1/me' && req.method == 'GET') return json200(me(handle: atual));
      if (caminho == '/v1/me' && req.method == 'PATCH') {
        final corpo = jsonDecode(req.body) as Map<String, dynamic>;
        gravados.add(corpo['handle'] as String);
        if (apelidoTomado) return problemaDoApelido();
        atual = corpo['handle'] as String;
        return json200(me(handle: atual));
      }
      if (caminho == '/v1/tags/$codigo') {
        return json200(<String, dynamic>{
          'viewer': 'anonymous',
          'pet': <String, dynamic>{
            'display_name': 'Thor',
            'species': 'dog',
            'size': 'M',
            'breed_label': 'Vira-lata (SRD)',
            'primary_color': 'preto e branco',
            'distinctive_marks': null,
            'care_notes': null,
            'photo_url': null,
          },
          'lost': <String, dynamic>{'is_lost': false, 'since': null},
          'already_notified': false,
        });
      }
      if (caminho.endsWith('/reference-data')) return json200(referenciaDeTeste());
      if (caminho == '/v1/auth/logout') return http.Response('', 204);
      return http.Response('', 404);
    }

    return (rede: rede, gravados: gravados);
  }

  String ondeEsta(WidgetTester tester) {
    final contexto = tester.element(find.byType(Navigator).first);
    return GoRouter.of(contexto).routerDelegate.currentConfiguration.uri.toString();
  }

  Future<void> digitarEContinuar(WidgetTester tester, String apelido) async {
    await tester.enterText(find.byType(TextField), apelido);
    await tester.tap(find.text('Continuar'));
    await tester.pumpAndSettle();
  }

  testWidgets('conta SEM apelido: o app abre na escolha, e nao na Rede', (tester) async {
    final s = servidor();
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado(apelido: null));

    expect(ondeEsta(tester), '/escolher-apelido');
    expect(find.byType(TelaEscolherApelido), findsOneWidget);
    expect(find.text('Escolha seu apelido'), findsOneWidget);
    expect(find.text('Sair da conta'), findsOneWidget);
    expect(find.text('Rede'), findsNothing, reason: 'a barra de abas nao pode estar ao alcance');
  });

  testWidgets('conta COM apelido: nada muda, o app abre na Rede', (tester) async {
    final s = servidor(apelidoNoServidor: 'marina-teste');
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado());

    expect(ondeEsta(tester), isNot('/escolher-apelido'));
    expect(find.byType(TelaEscolherApelido), findsNothing);
  });

  testWidgets('nao da para pular: ir para outra tela volta para a escolha', (tester) async {
    final s = servidor();
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado(apelido: null));

    final contexto = tester.element(find.byType(TelaEscolherApelido));
    GoRouter.of(contexto).go('/mensagens');
    await tester.pumpAndSettle();

    expect(ondeEsta(tester), '/escolher-apelido');
  });

  testWidgets('vazio: pede o apelido e nao grava nada', (tester) async {
    final s = servidor();
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado(apelido: null));

    await tester.tap(find.text('Continuar'));
    await tester.pumpAndSettle();

    expect(find.text('Escolha um apelido.'), findsOneWidget);
    expect(s.gravados, isEmpty);
  });

  testWidgets('apelido em uso: a recusa do servidor volta no campo, com sugestoes', (tester) async {
    final s = servidor(apelidoTomado: true);
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado(apelido: null));

    await digitarEContinuar(tester, 'marina');

    expect(s.gravados, <String>['marina']);
    expect(
      find.text('Esse apelido já está em uso. Escolha outro. Tente marina-01, marina-oi, marina-10.'),
      findsOneWidget,
    );
    expect(ondeEsta(tester), '/escolher-apelido');
  });

  testWidgets('pronto: grava por PATCH /me e solta a pessoa para onde ela ia', (tester) async {
    final s = servidor();
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado(apelido: null));

    await digitarEContinuar(tester, 'Marina-Souza');

    expect(s.gravados, <String>['marina-souza']);
    expect(find.byType(TelaEscolherApelido), findsNothing);
    expect(ondeEsta(tester), '/rede');
  });

  testWidgets('o apelido escolhido em OUTRO aparelho solta sem gravar por cima', (tester) async {
    final s = servidor(apelidoNoServidor: 'marina-souza');
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado(apelido: null));

    expect(find.byType(TelaEscolherApelido), findsNothing);
    expect(s.gravados, isEmpty, reason: 'gravar aqui trocaria o apelido que ela ja tem');
  });

  testWidgets('sair da conta continua possivel', (tester) async {
    final s = servidor();
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado(apelido: null));

    await tester.tap(find.text('Sair da conta'));
    await tester.pumpAndSettle();

    expect(find.byType(TelaEntrar), findsOneWidget);
    expect(find.byType(TelaEscolherApelido), findsNothing);
  });

  testWidgets('o socorro ao pet achado nao espera o apelido', (tester) async {
    final s = servidor();
    tester.binding.platformDispatcher.defaultRouteNameTestValue =
        'https://tag.bichu.app/t/$codigo';
    addTearDown(tester.binding.platformDispatcher.clearDefaultRouteNameTestValue);
    await abrirOApp(tester, rede: s.rede, deposito: depositoLogado(apelido: null));

    expect(ondeEsta(tester), '/t/$codigo');
    expect(find.byType(TelaDoPetDaTag), findsOneWidget);
  });
}
