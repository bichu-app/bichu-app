// A CONVERSA ABRE NA MENSAGEM MAIS NOVA E CARREGA DE 10 EM 10 (23/12/2026).
//
// ===========================================================================
// O DEFEITO, MEDIDO ANTES DA CORRECAO
// ===========================================================================
// Numa conversa de 25 mensagens, contra uma API falsa que fazia o que o
// servidor fazia ate 23/12 (ordem ascendente, cursor andando para as mais
// novas), a tela abria com `msg 01..20` e, depois de "Carregar mensagens
// anteriores", ficava `msg 21..25` ACIMA da `msg 01`. Medido tambem no
// servidor de verdade: `tests/integration/conversa-abre-nas-mensagens-mais-novas.test.ts`.
//
// ===========================================================================
// A REGRA AGORA
// ===========================================================================
// Decisao do cliente de 23/12/2026: "o app deve mostrar as ultimas 10
// mensagens, e conforme o usuario rolar para as ultimas mensagens trazer de 10
// em 10 mensagens". A API falsa abaixo se comporta como o servidor corrigido:
// a primeira pagina e a das `limit` mais NOVAS, o `next_cursor` traz as
// `limit` ANTERIORES, a pagina sai cronologica e o cursor so vem quando a
// pagina veio cheia.
//
// Como cada caso reprova com o mecanismo desligado:
// - `limit=20` na `ConversasApi`: o primeiro caso reprova no `limit=10`.
// - sem `_encherATelaDepoisDoQuadro`: a conversa curta fica so com dez.
// - sem `_anterioresFalharam`: depois da falha cada arrasto e um pedido.
// - lista sem `reverse: true`: a conversa abre no topo e `msg 25` nao esta na
//   janela.
// - sem o `NotificationListener`: rolar ate o topo nao pede pagina nenhuma.
// - lista que nao ancora no fundo: a `msg 16` muda de lugar quando a pagina
//   chega.

import 'dart:async';
import 'dart:convert';

import 'package:bichu/api/api_client.dart';
import 'package:bichu/api/conversas_api.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/avisos_recebidos.dart';
import 'package:bichu/telas/mensagens/tela_da_conversa.dart';
import 'package:bichu/theme/bichu_theme.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const String idDaConversa = '0192f3a1-7b2c-7def-8a01-000000000001';
const String refDaConversa = 'Qx7pZr3XmBvNs2TdLk9wAa';

String _rotulo(int i) => 'msg ${i.toString().padLeft(2, '0')}';

/// Um recado de tamanho de gente, de duas a tres linhas: com corpos de seis
/// letras as dez mensagens cabem na tela e nao ha rolagem para medir.
String _corpo(int i) =>
    '${_rotulo(i)}: vi o cachorro perto da praca, ele estava com a coleira '
    'azul e parecia bem, mas assustado com o barulho dos carros';

List<String> _faixa(int de, int ate) =>
    <String>[for (var i = de; i <= ate; i++) _rotulo(i)];

Map<String, dynamic> _mensagem(int i, {String? corpo}) => <String, dynamic>{
      'id': '0192f3a1-7b2c-7def-8a01-0000000000${i.toString().padLeft(2, '0')}',
      'sender_role': i.isEven ? 'finder' : 'tutor',
      'body': corpo ?? _corpo(i),
      'redactions': <Map<String, dynamic>>[],
      'photo_url': null,
      'created_at': DateTime.utc(2026, 12, 1, 10, i).toIso8601String(),
    };

/// O servidor corrigido: as `limit` mais novas antes do cursor, cronologicas.
Map<String, dynamic> _pagina(Uri url, int total) {
  final limite = int.parse(url.queryParameters['limit'] ?? '20');
  final cursor = url.queryParameters['cursor'];
  final antesDe = cursor == null
      ? total + 1
      : int.parse(utf8.decode(base64Url.decode(cursor)));
  final ids = <int>[
    for (var i = antesDe - 1; i >= 1 && i >= antesDe - limite; i--) i,
  ].reversed.toList();
  final cheia = ids.length == limite;
  return <String, dynamic>{
    'id': idDaConversa,
    'ref': refDaConversa,
    'origin': 'found_report',
    'case_id': null,
    'pet_display_name': 'Pet',
    'status': 'open',
    'viewer_role': 'tutor',
    'photo_reaches_other_side': true,
    'participants': <Map<String, dynamic>>[
      <String, dynamic>{
        'role': 'tutor',
        'display_name': 'Tutor',
        'handle': null,
        'photo_icon_url': null,
      },
      <String, dynamic>{
        'role': 'finder',
        'display_name': 'Achador',
        'handle': null,
        'photo_icon_url': null,
      },
    ],
    'messages': <Map<String, dynamic>>[for (final i in ids) _mensagem(i)],
    'unread': false,
    'last_message_preview': null,
    'last_message_at': null,
    'next_cursor': cheia ? base64Url.encode(utf8.encode('${ids.first}')) : null,
  };
}

const Map<String, String> _json = <String, String>{
  'content-type': 'application/json; charset=utf-8',
};

class _Servidor {
  final List<Uri> leituras = <Uri>[];

  /// Quantas mensagens a conversa tem: o push faz subir para 26.
  int total = 25;

  /// Quando nao nulo, a leitura COM cursor espera por ele.
  Completer<void>? segurarAnteriores;

  /// A leitura COM cursor responde 503.
  bool falharAnteriores = false;

  ConversasApi api() {
    AppConfig.limparParaTeste();
    return ConversasApi(
      ApiClient(
        config:
            AppConfig.carregar(apiBaseUrlDeTeste: 'https://api.teste.bichu'),
        cliente: MockClient((http.Request req) async {
          if (req.method == 'GET' &&
              req.url.path == '/v1/conversations/$idDaConversa') {
            leituras.add(req.url);
            if (req.url.queryParameters.containsKey('cursor') &&
                falharAnteriores) {
              return http.Response(
                jsonEncode(<String, dynamic>{
                  'type': 'https://api.bichu.app/problems/unavailable',
                  'title': 'Indisponivel',
                  'status': 503,
                }),
                503,
                headers: const <String, String>{
                  'content-type': 'application/problem+json; charset=utf-8',
                },
              );
            }
            final segurar = segurarAnteriores;
            if (req.url.queryParameters.containsKey('cursor') &&
                segurar != null) {
              await segurar.future;
            }
            return http.Response(jsonEncode(_pagina(req.url, total)), 200,
                headers: _json);
          }
          if (req.method == 'POST' &&
              req.url.path == '/v1/conversations/$idDaConversa/messages') {
            return http.Response(
              jsonEncode(_mensagem(26, corpo: 'enviada agora')),
              201,
              headers: _json,
            );
          }
          return http.Response('', 204);
        }),
        tokenDeAcesso: () async => 'token-de-teste',
      ),
    );
  }
}

bool _ehMensagem(Widget w) =>
    w is Text &&
    ((w.data ?? '').startsWith('msg ') || w.data == 'enviada agora');

/// `msg NN` de um corpo longo, ou o proprio texto da enviada.
String _chave(String texto) =>
    texto.startsWith('msg ') ? texto.substring(0, 6) : texto;

/// As mensagens CONSTRUIDAS, de cima para baixo na tela.
List<String> _naTela(WidgetTester tester) {
  final itens = <(double, String)>[];
  for (final e in find.byWidgetPredicate(_ehMensagem).evaluate()) {
    final texto = _chave((e.widget as Text).data!);
    itens.add((tester.getTopLeft(find.byWidget(e.widget)).dy, texto));
  }
  itens.sort((a, b) => a.$1.compareTo(b.$1));
  return <String>[for (final i in itens) i.$2];
}

/// As que estao DENTRO da janela da lista.
List<String> _naJanela(WidgetTester tester) {
  final lista = tester.getRect(find.byKey(const ValueKey<String>('lista-da-conversa')));
  final itens = <(double, String)>[];
  for (final e in find.byWidgetPredicate(_ehMensagem).evaluate()) {
    final r = tester.getRect(find.byWidget(e.widget));
    if (r.bottom > lista.top && r.top < lista.bottom) {
      itens.add((r.top, _chave((e.widget as Text).data!)));
    }
  }
  itens.sort((a, b) => a.$1.compareTo(b.$1));
  return <String>[for (final i in itens) i.$2];
}

/// TODAS as mensagens que a lista tem, de cima para baixo na tela, pelas
/// chaves `mensagem-<id>` dos filhos (o `ListView` so constroi o que esta
/// perto da janela; os filhos declarados sao todos). A lista e invertida, entao
/// a ordem na tela e a inversa da dos filhos.
List<String> _naLista(WidgetTester tester) {
  final lista = tester.widget<ListView>(_lista);
  final filhos = (lista.childrenDelegate as SliverChildListDelegate).children;
  final rotulos = <String>[];
  for (final filho in filhos) {
    final chave = filho.key;
    if (chave is ValueKey<String> && chave.value.startsWith('mensagem-')) {
      final id = chave.value.substring('mensagem-'.length);
      rotulos.add(_rotulo(int.parse(id.substring(id.length - 2))));
    }
  }
  return lista.reverse ? rotulos.reversed.toList() : rotulos;
}

/// A ordem inteira da lista, de cima para baixo, rolando do topo ao fundo.
Future<List<String>> _ordemInteira(WidgetTester tester) async {
  final lista = find.byKey(const ValueKey<String>('lista-da-conversa'));
  for (var k = 0; k < 40; k++) {
    await tester.drag(lista, const Offset(0, 400));
    await tester.pumpAndSettle();
  }
  final sequencia = <String>[];
  void juntar() {
    for (final t in _naTela(tester)) {
      if (!sequencia.contains(t)) sequencia.add(t);
    }
  }

  juntar();
  for (var k = 0; k < 40; k++) {
    await tester.drag(lista, const Offset(0, -250));
    await tester.pumpAndSettle();
    juntar();
  }
  return sequencia;
}

/// A porta do FCM, falsa: o teste empurra o push com o app aberto.
class _PortaDoPush implements MensagensDePush {
  final _aberto = StreamController<RemoteMessage>.broadcast();
  final _toque = StreamController<RemoteMessage>.broadcast();

  @override
  Stream<RemoteMessage> get comOAppAberto => _aberto.stream;

  @override
  Stream<RemoteMessage> get aoTocarNoAviso => _toque.stream;

  @override
  Future<RemoteMessage?> oAvisoQueAbriuOApp() async => null;

  void chegou() => _aberto.add(
        const RemoteMessage(
          notification: RemoteNotification(title: 'Achador', body: 'msg 26'),
          data: <String, dynamic>{'tipo': 'mensagemNova', 'ref': refDaConversa},
        ),
      );

  Future<void> encerrar() async {
    await _aberto.close();
    await _toque.close();
  }
}

Future<_Servidor> _abrir(
  WidgetTester tester, {
  double altura = 812,
  OuvinteDeAvisos? avisos,
}) async {
  tester.view.physicalSize = Size(375 * 3, altura * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final servidor = _Servidor();
  await tester.pumpWidget(
    MaterialApp(
      theme: BichuTheme.claro,
      home: TelaDaConversa(
        conversaId: idDaConversa,
        conversas: servidor.api(),
        avisos: avisos,
      ),
    ),
  );
  await tester.pumpAndSettle();
  return servidor;
}

final Finder _lista = find.byKey(const ValueKey<String>('lista-da-conversa'));

void main() {
  testWidgets('abre com as DEZ mais novas (16 a 25), e a 25 esta na janela, no fundo',
      (tester) async {
    final servidor = await _abrir(tester);

    expect(servidor.leituras, hasLength(1));
    expect(servidor.leituras.single.queryParameters['limit'], '10');
    expect(servidor.leituras.single.queryParameters.containsKey('cursor'), isFalse);
    expect(_naLista(tester), _faixa(16, 25));
    final janela = _naJanela(tester);
    expect(janela.last, 'msg 25',
        reason: 'a conversa tem de abrir na mensagem mais nova, e nao no topo');
    expect(janela, _faixa(26 - janela.length, 25),
        reason: 'na tela, cronologica de cima para baixo');
  });

  testWidgets(
      'rolar ate o topo traz 06 a 15, depois 01 a 05, de 10 em 10, e a ordem fica cronologica',
      (tester) async {
    final servidor = await _abrir(tester);

    // Arrastar o dedo para BAIXO sobe a conversa. Nenhum toque no botao.
    for (var k = 0; k < 10 && servidor.leituras.length < 2; k++) {
      await tester.drag(_lista, const Offset(0, 300));
      await tester.pumpAndSettle();
    }
    expect(servidor.leituras, hasLength(2),
        reason: 'chegar perto do topo tem de pedir as anteriores sozinho');
    expect(servidor.leituras[1].queryParameters['limit'], '10');
    expect(servidor.leituras[1].queryParameters.containsKey('cursor'), isTrue);
    expect(_naLista(tester), _faixa(6, 25));

    for (var k = 0; k < 10 && servidor.leituras.length < 3; k++) {
      await tester.drag(_lista, const Offset(0, 300));
      await tester.pumpAndSettle();
    }
    expect(servidor.leituras, hasLength(3));
    expect(servidor.leituras[2].queryParameters['limit'], '10');
    expect(_naLista(tester), _faixa(1, 25));

    // Sem cursor depois da msg 01: nenhum pedido a mais, e o botao some.
    for (var k = 0; k < 5; k++) {
      await tester.drag(_lista, const Offset(0, 300));
      await tester.pumpAndSettle();
    }
    expect(servidor.leituras, hasLength(3));
    expect(find.text('Carregar mensagens anteriores'), findsNothing);

    expect(_naLista(tester), _faixa(1, 25));
    expect(await _ordemInteira(tester), _faixa(1, 25),
        reason: 'pintada na tela, de cima para baixo, tambem');
  });

  testWidgets('a pagina anterior que chega NAO move o que a pessoa esta lendo',
      (tester) async {
    final servidor = await _abrir(tester);
    servidor.segurarAnteriores = Completer<void>();

    // Sem `pumpAndSettle` enquanto a pagina esta segurada: o relogio falso
    // andaria ate o prazo de 20 s do `ApiClient` e a leitura cairia por tempo.
    for (var k = 0; k < 10 && servidor.leituras.length < 2; k++) {
      await tester.drag(_lista, const Offset(0, 300));
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(servidor.leituras, hasLength(2));
    // Deixa a rolagem parar (o arrasto solta com velocidade).
    for (var k = 0; k < 20; k++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    final msg16 = find.text(_corpo(16));
    final antes = tester.getTopLeft(msg16).dy;
    final janelaAntes = _naJanela(tester);

    servidor.segurarAnteriores!.complete();
    await tester.pump();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    expect(tester.getTopLeft(msg16).dy, antes);
    // O que estava na janela continua nela, no mesmo lugar. A janela pode
    // ganhar a `msg 15` no alto, onde antes estava o botao.
    expect(_naJanela(tester), containsAllInOrder(janelaAntes));
    expect(_naLista(tester), _faixa(6, 25),
        reason: 'as anteriores tinham de ter entrado acima');
  });

  testWidgets(
      'conversa curta que cabe na tela: as anteriores vem sozinhas ate encher ou acabar',
      (tester) async {
    // Tela alta: dez mensagens nao enchem e a lista nao rola, entao nenhuma
    // rolagem dispararia a carga. A tela traz as anteriores sozinha.
    final servidor = await _abrir(tester, altura: 4000);
    expect(servidor.leituras.length, greaterThan(1));
    for (final leitura in servidor.leituras) {
      expect(leitura.queryParameters['limit'], '10');
    }
    expect(_naLista(tester).last, 'msg 25');
    expect(_naJanela(tester).last, 'msg 25');
  });

  testWidgets(
      'a carga das anteriores falhou: a rolagem para de insistir e o botao tenta de novo',
      (tester) async {
    final servidor = await _abrir(tester);
    servidor.falharAnteriores = true;
    for (var k = 0; k < 10 && servidor.leituras.length < 2; k++) {
      await tester.drag(_lista, const Offset(0, 300));
      await tester.pumpAndSettle();
    }
    expect(servidor.leituras, hasLength(2));
    // Desce um pouco e volta ao topo: no topo parado, arrastar mais para
    // baixo nao muda a posicao e nao gera rolagem nenhuma.
    for (var k = 0; k < 3; k++) {
      await tester.drag(_lista, const Offset(0, -200));
      await tester.pumpAndSettle();
      await tester.drag(_lista, const Offset(0, 300));
      await tester.pumpAndSettle();
    }
    expect(servidor.leituras, hasLength(2),
        reason: 'depois da falha, rolar nao pode virar um pedido por quadro');

    servidor.falharAnteriores = false;
    final botao = find.text('Carregar mensagens anteriores');
    await tester.ensureVisible(botao);
    await tester.pumpAndSettle();
    await tester.tap(botao);
    await tester.pumpAndSettle();
    expect(servidor.leituras, hasLength(3));
    expect(servidor.leituras[2].queryParameters['limit'], '10');
    expect(_naLista(tester), _faixa(6, 25));
  });

  testWidgets('a mensagem enviada entra no FIM, abaixo da 25, e fica na janela',
      (tester) async {
    await _abrir(tester);
    await tester.enterText(find.byType(TextField), 'enviada agora');
    await tester.tap(find.byTooltip('Enviar a mensagem'));
    await tester.pumpAndSettle();

    final tela = _naTela(tester);
    expect(tela.last, 'enviada agora');
    expect(tela[tela.length - 2], 'msg 25');
    expect(_naJanela(tester).last, 'enviada agora');
  });

  group('ISCA: mensagem que chega por push com a conversa aberta (uniao com o PR #273)', () {
    Future<(OuvinteDeAvisos, _PortaDoPush)> ouvinteLigado(WidgetTester tester) async {
      final porta = _PortaDoPush();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();
      return (ouvinte, porta);
    }

    testWidgets(
        'duas paginas carregadas (06 a 25), chega a 26: a lista fica com 06 a 26, '
        'as antigas intactas, o cursor intacto, e quem le la em cima nao sai do lugar',
        (tester) async {
      final (ouvinte, porta) = await ouvinteLigado(tester);
      final servidor = await _abrir(tester, avisos: ouvinte);
      for (var k = 0; k < 10 && servidor.leituras.length < 2; k++) {
        await tester.drag(_lista, const Offset(0, 300));
        await tester.pumpAndSettle();
      }
      expect(servidor.leituras, hasLength(2));
      expect(_naLista(tester), _faixa(6, 25));

      // A pessoa esta lendo LA EM CIMA, longe do fundo.
      final lendo = find.text(_corpo(10));
      await tester.dragUntilVisible(lendo, _lista, const Offset(0, 100));
      await tester.pumpAndSettle();
      expect(servidor.leituras, hasLength(2),
          reason: 'a 10 ainda tem quatro acima: a terceira pagina nao veio');
      expect(_naJanela(tester), contains('msg 10'));
      final leituras = servidor.leituras.length;
      final antes = tester.getTopLeft(lendo).dy;

      servidor.total = 26;
      porta.chegou();
      await tester.pumpAndSettle();

      expect(servidor.leituras.length, leituras + 1);
      expect(servidor.leituras.last.queryParameters.containsKey('cursor'), isFalse,
          reason: 'o push le a pagina mais NOVA');
      expect(_naLista(tester), _faixa(6, 26),
          reason: 'REPROVA: o push trocou a lista pela primeira pagina e apagou '
              'as anteriores que a pessoa ja tinha carregado');
      expect(tester.getTopLeft(lendo).dy, closeTo(antes, 0.5),
          reason: 'a mensagem nova entra no fundo e nao pode empurrar o que '
              'a pessoa le la em cima');

      // O cursor continua apontando para antes da 06: subir traz 01 a 05.
      for (var k = 0; k < 15 && servidor.leituras.length < leituras + 2; k++) {
        await tester.drag(_lista, const Offset(0, 300));
        await tester.pumpAndSettle();
      }
      expect(servidor.leituras.length, leituras + 2);
      expect(_naLista(tester), _faixa(1, 26));
    });

    testWidgets('no FIM da conversa, a mensagem que chega aparece e a tela acompanha',
        (tester) async {
      final (ouvinte, porta) = await ouvinteLigado(tester);
      final servidor = await _abrir(tester, avisos: ouvinte);
      expect(_naJanela(tester).last, 'msg 25');

      servidor.total = 26;
      porta.chegou();
      await tester.pumpAndSettle();

      expect(_naLista(tester), _faixa(16, 26));
      expect(_naJanela(tester).last, 'msg 26');
    });
  });
}
