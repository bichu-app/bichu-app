// O PUSH DE MENSAGEM NOVA (pedido do cliente, 23/12/2026).
//
// O servidor manda `data: {tipo: mensagemNova, ref: <Conversation.ref>}` junto
// do `notification`. Aqui se mede o que o app faz com ele nos tres estados:
//
//   * app ABERTO dentro da propria conversa: nenhuma faixa, a conversa rele;
//   * app ABERTO em outra tela: NENHUMA faixa (decisao do cliente de
//     23/12/2026: "com o app aberto, nao deve enviar a notificacao pro
//     usuario, pois ele consegue visualizar na tela"); o contador de nao
//     lidas e a lista de conversas releem. Os outros tipos mantem a faixa;
//   * TOQUE (segundo plano ou encerrado): abre a conversa direto.
//
// A rede e um `MockClient` atravessando o caminho de verdade (tela -> api ->
// `ApiClient`).

import 'dart:async';
import 'dart:convert';

import 'package:bichu/api/api_client.dart';
import 'package:bichu/api/conversas_api.dart';
import 'package:bichu/api/modelos_conversa.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/avisos_recebidos.dart';
import 'package:bichu/telas/mensagens/area_de_mensagens.dart';
import 'package:bichu/telas/mensagens/tela_da_conversa.dart';
import 'package:bichu/theme/bichu_theme.dart';
import 'package:bichu/widgets/aviso_que_chegou.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import '../telas/ajuda_de_tela.dart';

const String _ref = 'Qx7pZr3XmBvNs2TdLk9wAa';
const String _outraRef = 'Bb2kLm9QwErTyUiOpAsDfG';
const String _id = '0192f3a1-7b2c-7def-8a01-00000000c0c0';

class _Porta implements MensagensDePush {
  _Porta({this.queAbriu});

  final RemoteMessage? queAbriu;
  final _aberto = StreamController<RemoteMessage>.broadcast();
  final _toque = StreamController<RemoteMessage>.broadcast();

  @override
  Stream<RemoteMessage> get comOAppAberto => _aberto.stream;

  @override
  Stream<RemoteMessage> get aoTocarNoAviso => _toque.stream;

  @override
  Future<RemoteMessage?> oAvisoQueAbriuOApp() async => queAbriu;

  void aberto(RemoteMessage m) => _aberto.add(m);
  void tocaram(RemoteMessage m) => _toque.add(m);

  Future<void> encerrar() async {
    await _aberto.close();
    await _toque.close();
  }
}

/// O push como `fcm-http-v1.ts` o monta para mensagem nova.
RemoteMessage _push({String ref = _ref, String tipo = 'mensagemNova'}) =>
    RemoteMessage(
      notification: const RemoteNotification(
        title: 'Josiane',
        body: 'Oi, ele está bem?',
      ),
      data: <String, dynamic>{'tipo': tipo, 'ref': ref},
    );

Future<void> _giro() => Future<void>.delayed(Duration.zero);

http.Response _json(Object corpo) => http.Response(
      jsonEncode(corpo),
      200,
      headers: const <String, String>{
        'content-type': 'application/json; charset=utf-8',
      },
    );

Map<String, dynamic> _conversa({
  String? ref = _ref,
  List<Map<String, dynamic>> mensagens = const <Map<String, dynamic>>[],
}) =>
    <String, dynamic>{
      'id': _id,
      'ref': ?ref,
      'origin': 'connection',
      'status': 'open',
      'viewer_role': 'tutor',
      'photo_reaches_other_side': false,
      'participants': <Map<String, dynamic>>[
        <String, dynamic>{
          'role': 'tutor',
          'display_name': 'Leandro',
          'handle': null,
          'photo_icon_url': null,
        },
        <String, dynamic>{
          'role': 'finder',
          'display_name': 'Josiane',
          'handle': 'josi',
          'photo_icon_url': null,
        },
      ],
      'messages': mensagens,
      'unread': false,
      'last_message_preview': null,
      'last_message_at': null,
      'next_cursor': null,
    };

Map<String, dynamic> _mensagem(String id, String corpo) => <String, dynamic>{
      'id': id,
      'sender_role': 'finder',
      'body': corpo,
      'redactions': <Object>[],
      'created_at': '2026-12-23T12:00:00.000Z',
      'photo_url': null,
    };

ApiClient _api(Future<http.Response> Function(http.Request) rede) {
  AppConfig.limparParaTeste();
  return ApiClient(
    config: AppConfig.carregar(apiBaseUrlDeTeste: 'https://api.teste.bichu'),
    cliente: MockClient(rede),
    tokenDeAcesso: () async => 'token-de-teste',
  );
}

void main() {
  group('o tipo e o destino', () {
    test('`mensagemNova` e reconhecido, e nao cai em `desconhecido`', () {
      expect(TipoDeAvisoRecebido.de('mensagemNova'), TipoDeAvisoRecebido.mensagemNova);
    });

    test('com referencia, o destino e a conversa', () {
      expect(
        OuvinteDeAvisos.destinoDe(
          const AvisoRecebido(tipo: TipoDeAvisoRecebido.mensagemNova, referencia: _ref),
        ),
        DestinoDoAviso.conversa,
      );
    });

    test('sem referencia, o destino e a lista de mensagens', () {
      expect(
        OuvinteDeAvisos.destinoDe(
          const AvisoRecebido(tipo: TipoDeAvisoRecebido.mensagemNova, referencia: ''),
        ),
        DestinoDoAviso.areaDeMensagens,
      );
    });

    test('o toque fica marcado no aviso; com o app aberto, nao', () async {
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();

      porta.aberto(_push(tipo: 'tagEscaneada'));
      await _giro();
      expect(ouvinte.ultimoAviso?.porToque, isFalse);
      ouvinte.reconhecer();

      porta.tocaram(_push());
      await _giro();
      expect(ouvinte.ultimoAviso?.porToque, isTrue);
    });
  });

  group('app ABERTO', () {
    test('ISCA: dentro da PROPRIA conversa, nenhuma faixa e a conversa rele', () async {
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();
      var releituras = 0;
      ouvinte.entrarNaConversa(_ref, () => releituras += 1);

      porta.aberto(_push());
      await _giro();

      expect(ouvinte.ultimoAviso, isNull, reason: 'a faixa cobriria a conversa que ja esta aberta');
      expect(releituras, 1);
      expect(ouvinte.ignoradosNaConversaEmTela, 1);
    });

    test('ISCA: em OUTRA conversa, nenhuma faixa: o sinal de reler sobe', () async {
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();
      var releituras = 0;
      ouvinte.entrarNaConversa(_outraRef, () => releituras += 1);

      porta.aberto(_push());
      await _giro();

      expect(
        ouvinte.ultimoAviso,
        isNull,
        reason: 'decisao de 23/12/2026: com o app aberto, mensagem nova nao vira faixa',
      );
      expect(releituras, 0, reason: 'a conversa aberta e outra e nao rele');
      expect(ouvinte.silenciadosComOAppAberto, 1);
      expect(ouvinte.mensagemNovaComOAppAberto.value, 1);
    });

    test('a conversa que saiu nao segura mais o aviso: o sinal sobe, e nao a releitura dela', () async {
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();
      var releituras = 0;
      ouvinte
        ..entrarNaConversa(_ref, () => releituras += 1)
        ..sairDaConversa(_ref);

      porta.aberto(_push());
      await _giro();
      expect(ouvinte.ultimoAviso, isNull);
      expect(releituras, 0);
      expect(ouvinte.ignoradosNaConversaEmTela, 0);
      expect(ouvinte.mensagemNovaComOAppAberto.value, 1);
    });

    test('dentro da propria conversa, o sinal da lista NAO sobe', () async {
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();
      ouvinte.entrarNaConversa(_ref, () {});

      porta.aberto(_push());
      await _giro();
      expect(ouvinte.mensagemNovaComOAppAberto.value, 0);
      expect(ouvinte.ignoradosNaConversaEmTela, 1);
    });

    test('CONTRAPROVA: os outros tipos com o app aberto continuam virando faixa', () async {
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();

      for (final tipo in <String>[
        'tagEscaneada',
        'alertaDeVizinhanca',
        'possivelCorrespondencia',
        'lembreteDeDesfecho',
      ]) {
        porta.aberto(_push(tipo: tipo, ref: 'st_abc'));
        await _giro();
        expect(ouvinte.ultimoAviso?.tipo.valorDoServidor, tipo, reason: '`$tipo` perdeu a faixa');
        ouvinte.reconhecer();
      }
      expect(ouvinte.mensagemNovaComOAppAberto.value, 0);
    });

    test('ISCA: a tela antiga que sai DEPOIS da nova entrar nao apaga a nova', () {
      final ouvinte = OuvinteDeAvisos(mensagens: _Porta());
      addTearDown(ouvinte.dispose);
      ouvinte
        ..entrarNaConversa(_outraRef, () {})
        ..entrarNaConversa(_ref, () {})
        ..sairDaConversa(_outraRef);
      expect(
        ouvinte.ehDaConversaEmTela(
          const AvisoRecebido(tipo: TipoDeAvisoRecebido.mensagemNova, referencia: _ref),
        ),
        isTrue,
      );
    });

    test('outro tipo de aviso com a mesma referencia nao e confundido com a conversa', () async {
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();
      ouvinte.entrarNaConversa(_ref, () {});

      porta.aberto(_push(tipo: 'tagEscaneada'));
      await _giro();
      expect(ouvinte.ultimoAviso?.tipo, TipoDeAvisoRecebido.tagEscaneada);
    });
  });

  group('o TOQUE abre a conversa', () {
    ({OuvinteDeAvisos ouvinte, _Porta porta, List<String> abertas, List<String> refs, List<int> areas})
        montar({
      RemoteMessage? queAbriu,
      Future<String?> Function(String ref)? idDaConversa,
    }) {
      final porta = _Porta(queAbriu: queAbriu);
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      final abertas = <String>[];
      final refs = <String>[];
      final areas = <int>[];
      final abertura = AberturaDaConversaPeloToque(
        ouvinte: ouvinte,
        idDaConversa: idDaConversa ??
            (ref) async {
              refs.add(ref);
              return ref == _ref ? _id : null;
            },
        abrirConversa: abertas.add,
        abrirArea: () => areas.add(1),
      )..ligar();
      addTearDown(abertura.desligar);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      return (ouvinte: ouvinte, porta: porta, abertas: abertas, refs: refs, areas: areas);
    }

    test('segundo plano: o toque resolve a referencia e abre a conversa, sem faixa', () async {
      final b = montar();
      await b.ouvinte.ligar();
      b.porta.tocaram(_push());
      await _giro();
      await _giro();

      expect(b.refs, <String>[_ref]);
      expect(b.abertas, <String>[_id]);
      expect(b.ouvinte.ultimoAviso, isNull, reason: 'o toque ja decidiu: nada de faixa depois');
    });

    test('encerrado: o aviso que abriu o app abre a conversa', () async {
      final b = montar(queAbriu: _push());
      await b.ouvinte.ligar();
      await _giro();
      await _giro();
      expect(b.abertas, <String>[_id]);
    });

    test('referencia que nao e minha cai na lista de mensagens', () async {
      final b = montar();
      await b.ouvinte.ligar();
      b.porta.tocaram(_push(ref: _outraRef));
      await _giro();
      await _giro();
      expect(b.abertas, isEmpty);
      expect(b.areas, <int>[1]);
    });

    test('ISCA: a rede falhando ao resolver nao trava: cai na lista', () async {
      final b = montar(idDaConversa: (_) async => throw Exception('sem rede'));
      await b.ouvinte.ligar();
      b.porta.tocaram(_push());
      await _giro();
      await _giro();
      expect(b.areas, <int>[1]);
    });

    test('com a conversa ja aberta, o toque so rele a conversa', () async {
      final b = montar();
      await b.ouvinte.ligar();
      var releituras = 0;
      b.ouvinte.entrarNaConversa(_ref, () => releituras += 1);
      b.porta.tocaram(_push());
      await _giro();
      await _giro();
      expect(b.abertas, isEmpty);
      expect(releituras, 1);
    });

    test('com o app aberto, a mensagem nova nao abre nada sozinha e nao vira faixa', () async {
      final b = montar();
      await b.ouvinte.ligar();
      b.porta.aberto(_push());
      await _giro();
      await _giro();
      expect(b.ouvinte.ultimoAviso, isNull);
      expect(b.abertas, isEmpty, reason: 'chegar com o app aberto nao e toque');
      expect(b.areas, isEmpty);
    });

    test('`abrirPeloToque` segue o mesmo caminho do toque no sistema', () async {
      final b = montar();
      await b.ouvinte.ligar();
      b.ouvinte.abrirPeloToque(
        const AvisoRecebido(tipo: TipoDeAvisoRecebido.mensagemNova, referencia: _ref),
      );
      await _giro();
      await _giro();
      expect(b.abertas, <String>[_id]);
    });

    test('o toque em OUTRO tipo de aviso continua com a faixa', () async {
      final b = montar();
      await b.ouvinte.ligar();
      b.porta.tocaram(_push(tipo: 'tagEscaneada'));
      await _giro();
      expect(b.ouvinte.ultimoAviso?.tipo, TipoDeAvisoRecebido.tagEscaneada);
      expect(b.abertas, isEmpty);
    });
  });

  group('ISCA: a abertura pelo toque e DESLIGADA com o app', () {
    test('depois de `desligar()`, o toque nao abre mais nada', () async {
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      final abertas = <String>[];
      final abertura = AberturaDaConversaPeloToque(
        ouvinte: ouvinte,
        idDaConversa: (_) async => _id,
        abrirConversa: abertas.add,
        abrirArea: () {},
      )..ligar();
      await ouvinte.ligar();
      abertura.desligar();

      porta.tocaram(_push());
      await _giro();
      await _giro();
      expect(abertas, isEmpty, reason: 'o app saiu e o toque ainda navegou');
    });
  });

  group('a referencia na API', () {
    test('`Conversation.ref` e lida pelo modelo', () {
      expect(Conversa.doJson(_conversa())!.ref, _ref);
      expect(Conversa.doJson(_conversa(ref: null))!.ref, isNull);
    });

    test('`porReferencia` pede `?ref=` com limite 1 e devolve a conversa', () async {
      final pedidas = <Uri>[];
      final api = ConversasApi(
        _api((req) async {
          pedidas.add(req.url);
          return _json(<String, dynamic>{
            'items': <Object>[_conversa()],
            'unread_count': 0,
            'total': 1,
            'next_cursor': null,
          });
        }),
      );
      final conversa = await api.porReferencia(_ref);
      expect(conversa?.id, _id);
      expect(pedidas.single.path, '/v1/conversations');
      expect(pedidas.single.queryParameters['ref'], _ref);
      expect(pedidas.single.queryParameters['limit'], '1');
    });

    test('lista vazia (conversa de outra pessoa) devolve nulo', () async {
      final api = ConversasApi(
        _api((req) async => _json(<String, dynamic>{
              'items': <Object>[],
              'unread_count': 0,
              'total': 0,
              'next_cursor': null,
            })),
      );
      expect(await api.porReferencia(_outraRef), isNull);
    });
  });

  group('a tela da conversa', () {
    testWidgets('registra a propria referencia, e o push dela traz a mensagem nova', (tester) async {
      var leituras = 0;
      final api = _api((req) async {
        if (req.method == 'GET' && req.url.path == '/v1/conversations/$_id') {
          leituras += 1;
          return _json(
            _conversa(
              mensagens: <Map<String, dynamic>>[
                _mensagem('m1', 'Primeira'),
                if (leituras > 1) _mensagem('m2', 'Chegou agora pelo push'),
              ],
            ),
          );
        }
        if (req.method == 'POST' && req.url.path == '/v1/me/conversations-seen') {
          return http.Response('', 204);
        }
        return http.Response('', 404);
      });
      final porta = _Porta();
      final ouvinte = OuvinteDeAvisos(mensagens: porta);
      addTearDown(ouvinte.dispose);
      addTearDown(porta.encerrar);
      await ouvinte.ligar();

      await tester.pumpWidget(
        MaterialApp(
          theme: BichuTheme.claro,
          home: TelaDaConversa(
            conversaId: _id,
            conversas: ConversasApi(api),
            avisos: ouvinte,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Primeira'), findsOneWidget);
      expect(find.text('Chegou agora pelo push'), findsNothing);

      porta.aberto(_push());
      await tester.pumpAndSettle();

      expect(find.text('Chegou agora pelo push'), findsOneWidget);
      expect(ouvinte.ultimoAviso, isNull);
      expect(leituras, 2);

      await tester.pumpWidget(const SizedBox.shrink());
      expect(
        ouvinte.ehDaConversaEmTela(
          const AvisoRecebido(tipo: TipoDeAvisoRecebido.mensagemNova, referencia: _ref),
        ),
        isFalse,
        reason: 'a tela saiu e continuou registrada: o aviso dela nunca mais viraria faixa',
      );
    });
  });

  group('ISCA: app ABERTO em outra aba (decisao do cliente de 23/12/2026)', () {
    testWidgets(
      'chega `mensagemNova`: nenhuma faixa, e o contador de nao lidas rele; '
      'CONTRAPROVA: um aviso de outro tipo ainda mostra a faixa',
      (tester) async {
        var contagens = 0;
        Future<http.Response> rede(http.Request req) async {
          if (req.method == 'GET' && req.url.path == '/v1/conversations') {
            contagens += 1;
            return _json(<String, dynamic>{
              'items': <Object>[],
              'unread_count': contagens,
              'total': 0,
              'next_cursor': null,
            });
          }
          if (req.method == 'GET' && req.url.path == '/v1/pets') {
            return json200(<String, dynamic>{'items': <dynamic>[]});
          }
          if (req.url.path.endsWith('/reference-data')) {
            return json200(referenciaDeTeste());
          }
          return http.Response('', 404);
        }

        final porta = _Porta();
        addTearDown(porta.encerrar);
        await abrirOApp(
          tester,
          deposito: depositoLogado(),
          rede: rede,
          mensagensDePush: porta,
        );
        await tester.pumpAndSettle();
        final contagensAntes = contagens;

        porta.aberto(_push());
        await tester.pumpAndSettle();

        expect(
          find.text('Josiane'),
          findsNothing,
          reason: 'REPROVA: com o app aberto, a mensagem nova virou faixa. O '
              'cliente decidiu em 23/12/2026 que nao: a pessoa ve na tela.',
        );
        expect(find.text('Oi, ele está bem?'), findsNothing);
        expect(find.text(AvisoQueChegou.rotuloDeVerAMensagem), findsNothing);
        expect(
          contagens,
          greaterThan(contagensAntes),
          reason: 'REPROVA: sem faixa, o contador de nao lidas tem de reler, '
              'ou a mensagem nova some calada.',
        );

        porta.aberto(_push(tipo: 'tagEscaneada', ref: 'st_abc'));
        await tester.pumpAndSettle();
        expect(
          find.text('Josiane'),
          findsOneWidget,
          reason: 'CONTRAPROVA: o aviso de outro tipo perdeu a faixa; o '
              'silencio e so para `mensagemNova`.',
        );
      },
    );
  });

  group('a lista de conversas', () {
    testWidgets(
      'rele sozinha quando chega mensagem nova com o app aberto, sem marcar a '
      'lista como vista',
      (tester) async {
        var listagens = 0;
        var vistas = 0;
        final api = _api((req) async {
          if (req.method == 'GET' && req.url.path == '/v1/conversations') {
            listagens += 1;
            return _json(<String, dynamic>{
              'items': <Object>[if (listagens > 1) _conversa()],
              'unread_count': listagens > 1 ? 1 : 0,
              'total': listagens > 1 ? 1 : 0,
              'next_cursor': null,
            });
          }
          if (req.method == 'POST' &&
              req.url.path == '/v1/me/conversations-seen') {
            vistas += 1;
            return http.Response('', 204);
          }
          return http.Response('', 404);
        });
        final porta = _Porta();
        final ouvinte = OuvinteDeAvisos(mensagens: porta);
        addTearDown(ouvinte.dispose);
        addTearDown(porta.encerrar);
        await ouvinte.ligar();
        final naoLidas = <int>[];

        await tester.pumpWidget(
          MaterialApp(
            theme: BichuTheme.claro,
            home: AreaDeMensagens(
              conversas: ConversasApi(api),
              avisos: ouvinte,
              aoContarNaoLidas: naoLidas.add,
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Josiane'), findsNothing);
        expect(listagens, 1);
        expect(vistas, 1);

        porta.aberto(_push());
        await tester.pumpAndSettle();

        expect(listagens, 2, reason: 'a lista nao releu com a mensagem nova');
        expect(find.text('Josiane'), findsOneWidget);
        expect(naoLidas.last, 1);
        expect(
          vistas,
          1,
          reason: 'a releitura do push nao e a pessoa vendo a lista',
        );
        expect(find.byType(CircularProgressIndicator), findsNothing);
      },
    );
  });
}
