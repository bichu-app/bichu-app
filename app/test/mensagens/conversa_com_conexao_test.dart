// A CONVERSA ENTRE CONEXOES (pedido do cliente, 18/12/2026): o `+` da area de
// mensagens, a escolha de conexao com busca, o `Mensagem` do perfil e a
// conversa sem pet.
//
// A rede e sempre um `MockClient` atravessando o caminho de verdade (tela ->
// api -> `ApiClient` -> traducao de `Problem`). Todo esperado esta escrito por
// extenso, com acento: nenhum `expect` compara o texto da tela com a constante
// que o produz.

import 'dart:convert';

import 'package:bichu/api/api_client.dart';
import 'package:bichu/api/conexoes_api.dart';
import 'package:bichu/api/conversas_api.dart';
import 'package:bichu/api/modelos_conversa.dart';
import 'package:bichu/api/pessoas_api.dart';
import 'package:bichu/api/seguranca_api.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/telas/mensagens/area_de_mensagens.dart';
import 'package:bichu/telas/mensagens/tela_da_conversa.dart';
import 'package:bichu/telas/mensagens/tela_de_nova_mensagem.dart';
import 'package:bichu/telas/pessoa/tela_perfil_de_pessoa.dart';
import 'package:bichu/theme/bichu_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const String _idDaConversa = '0192f3a1-7b2c-7def-8a01-00000000c0c0';

http.Response _json(Object corpo, {int status = 200}) => http.Response(
      jsonEncode(corpo),
      status,
      headers: const <String, String>{
        'content-type': 'application/json; charset=utf-8',
      },
    );

/// Um `Problem`. O `title` e enganoso de proposito: a tela decide pelo `type`.
http.Response _problema(String slug, int status) => http.Response(
      jsonEncode(<String, dynamic>{
        'type': 'https://api.bichu.app/problems/$slug',
        'title': 'Nao foi possivel concluir',
        'status': status,
      }),
      status,
      headers: const <String, String>{
        'content-type': 'application/problem+json; charset=utf-8',
      },
    );

Map<String, dynamic> _pessoa(String? apelido, String? nome) => <String, dynamic>{
      'handle': apelido,
      'display_name': nome,
      'pets_count': 1,
      'connections_count': 3,
      'photo_icon_url': null,
    };

Map<String, dynamic> _paginaDeConexoes(
  List<Map<String, dynamic>> itens, {
  int pagina = 1,
  int? total,
}) =>
    <String, dynamic>{
      'items': itens,
      'total': total ?? itens.length,
      'page': pagina,
      'limit': 20,
    };

/// Uma `Conversation` de CONEXAO como o contrato de 18/12/2026 a descreve: sem
/// `found_report_id`, sem `case_id`, sem `pet_display_name`, e com os papeis
/// so como POSICOES.
Map<String, dynamic> _conversaDeConexao({
  String nomeDoOutro = 'João Silva',
  String status = 'open',
  List<Map<String, dynamic>> mensagens = const <Map<String, dynamic>>[],
}) =>
    <String, dynamic>{
      'id': _idDaConversa,
      'origin': 'connection',
      'status': status,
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
          'display_name': nomeDoOutro,
          'handle': 'joao-silva',
          'photo_icon_url': null,
        },
      ],
      'messages': mensagens,
      'unread': false,
      'last_message_preview': mensagens.isEmpty ? null : 'Oi, tudo bem?',
      'last_message_at': mensagens.isEmpty ? null : '2026-12-18T12:00:00.000Z',
      'next_cursor': null,
    };

/// O servidor de teste: rotas por `METODO /caminho`, e o registro do que foi
/// pedido.
class _Servidor {
  _Servidor(this.respostas);

  final Map<String, http.Response Function(http.Request)> respostas;
  final List<http.Request> chamadas = <http.Request>[];

  List<http.Request> chamadasA(String chave) =>
      chamadas.where((r) => '${r.method} ${r.url.path}' == chave).toList();

  Future<http.Response> call(http.Request req) async {
    chamadas.add(req);
    final chave = '${req.method} ${req.url.path}';
    if (chave == 'POST /v1/me/conversations-seen') return http.Response('', 204);
    final resposta = respostas[chave];
    if (resposta == null) return _problema('not-found', 404);
    return resposta(req);
  }
}

ApiClient _api(_Servidor servidor) {
  AppConfig.limparParaTeste();
  return ApiClient(
    config: AppConfig.carregar(apiBaseUrlDeTeste: 'https://api.teste.bichu'),
    cliente: MockClient(servidor.call),
    tokenDeAcesso: () async => 'token-de-teste',
  );
}

/// A area de mensagens, a escolha de conexao e a conversa, com roteador de
/// verdade: o `+` navega com `push` e a escolha TROCA a si mesma pela conversa.
Future<void> _montarArea(
  WidgetTester tester,
  _Servidor servidor, {
  String inicio = RotasDeMensagens.area,
}) async {
  final api = _api(servidor);
  final roteador = GoRouter(
    initialLocation: inicio,
    routes: <RouteBase>[
      GoRoute(
        path: RotasDeMensagens.area,
        builder: (context, estado) => AreaDeMensagens(conversas: ConversasApi(api)),
      ),
      GoRoute(
        path: RotasDeMensagens.novaMensagem,
        builder: (context, estado) => TelaDeNovaMensagem(
          conexoes: ConexoesApi(api),
          conversas: ConversasApi(api),
        ),
      ),
      GoRoute(
        path: RotasDeMensagens.conversa,
        builder: (context, estado) => TelaDaConversa(
          conversaId:
              estado.pathParameters[RotasDeMensagens.parametroDaConversa] ?? '',
          conversas: ConversasApi(api),
        ),
      ),
    ],
  );
  addTearDown(roteador.dispose);
  await tester.pumpWidget(
    MaterialApp.router(theme: BichuTheme.claro, routerConfig: roteador),
  );
  await tester.pumpAndSettle();
}

/// As conexoes de sempre: com acento, sem acento, e uma SEM apelido.
Map<String, http.Response Function(http.Request)> _comConexoes({
  Map<String, http.Response Function(http.Request)> mais =
      const <String, http.Response Function(http.Request)>{},
}) =>
    <String, http.Response Function(http.Request)>{
      'GET /v1/conversations': (r) => _json(<String, dynamic>{
            'items': <Object>[],
            'unread_count': 0,
            'total': 0,
            'next_cursor': null,
          }),
      'GET /v1/connections': (r) => _json(
            _paginaDeConexoes(<Map<String, dynamic>>[
              _pessoa('joao-silva', 'João Silva'),
              _pessoa('marina-vet', 'Marina Couto'),
              _pessoa(null, 'Pessoa Sem Apelido'),
            ]),
          ),
      ...mais,
    };

Future<void> _buscar(WidgetTester tester, String termo) async {
  await tester.enterText(find.byType(TextField).first, termo);
  await tester.testTextInput.receiveAction(TextInputAction.search);
  await tester.pumpAndSettle();
}

void main() {
  group('modelo', () {
    test('le `origin: connection` e aceita a ausencia de pet, caso e aviso', () {
      final conversa = Conversa.doJson(_conversaDeConexao())!;
      expect(conversa.origem, OrigemDaConversa.conexao);
      expect(conversa.ehDeConexao, isTrue);
      expect(conversa.petDisplayName, isNull);
      expect(conversa.foundReportId, isNull);
      expect(conversa.caseId, isNull);
      expect(conversa.fotoAlcancaOOutroLado, isFalse);
    });

    test('sem `origin` (servidor antigo) a conversa e a do achado', () {
      final corpo = _conversaDeConexao()
        ..remove('origin')
        ..['pet_display_name'] = 'Tobias'
        ..['found_report_id'] = '0192f3a1-7b2c-7def-8a01-0000000000aa';
      final conversa = Conversa.doJson(corpo)!;
      expect(conversa.origem, OrigemDaConversa.achado);
      expect(conversa.ehDeConexao, isFalse);
      expect(conversa.petDisplayName, 'Tobias');
    });

    test('rotulo da linha da conversa de conexao nao fala de pet', () {
      expect(
        TextosDasMensagens.rotuloDaLinha(quem: 'João Silva', pet: null, naoLida: false),
        'Conversa com João Silva',
      );
      expect(
        TextosDasMensagens.rotuloDaLinha(quem: 'Marina', pet: 'Tobias', naoLida: false),
        'Conversa com Marina sobre Tobias',
      );
    });

    test('a busca dobra acento e caixa', () {
      expect(dobrarParaBusca('  JOÃO Conceição '), 'joao conceicao');
    });
  });

  group('api', () {
    test('`abrirComConexao` manda POST /v1/conversations com o apelido sem @', () async {
      final servidor = _Servidor(<String, http.Response Function(http.Request)>{
        'POST /v1/conversations': (r) => _json(_conversaDeConexao(), status: 201),
      });
      final conversa = await ConversasApi(_api(servidor)).abrirComConexao('@joao-silva');
      final pedido = servidor.chamadasA('POST /v1/conversations').single;
      expect(jsonDecode(pedido.body), <String, dynamic>{'handle': 'joao-silva'});
      expect(conversa.id, _idDaConversa);
      expect(conversa.ehDeConexao, isTrue);
    });
  });

  group('o + da area e a escolha de conexao', () {
    testWidgets('o + abre a lista das conexoes', (tester) async {
      final servidor = _Servidor(_comConexoes());
      await _montarArea(tester, servidor);

      final mais = find.byTooltip('Nova mensagem');
      expect(mais, findsOneWidget);
      await tester.tap(mais);
      await tester.pumpAndSettle();

      expect(find.text('Nova mensagem'), findsWidgets);
      expect(find.text('João Silva'), findsOneWidget);
      expect(find.text('@joao-silva'), findsOneWidget);
      expect(find.text('Marina Couto'), findsOneWidget);
      expect(find.text('Pessoa Sem Apelido'), findsOneWidget);
      expect(servidor.chamadasA('GET /v1/connections'), hasLength(1));
    });

    testWidgets('a busca filtra por nome SEM acento e por apelido', (tester) async {
      final servidor = _Servidor(_comConexoes());
      await _montarArea(tester, servidor, inicio: RotasDeMensagens.novaMensagem);

      await _buscar(tester, 'joao');
      expect(find.text('João Silva'), findsOneWidget);
      expect(find.text('Marina Couto'), findsNothing);
      expect(find.text('Pessoa Sem Apelido'), findsNothing);

      await _buscar(tester, 'MARINA-VET');
      expect(find.text('Marina Couto'), findsOneWidget);
      expect(find.text('João Silva'), findsNothing);
    });

    testWidgets('a busca que nao casa diz isso, e nao a lista vazia', (tester) async {
      final servidor = _Servidor(_comConexoes());
      await _montarArea(tester, servidor, inicio: RotasDeMensagens.novaMensagem);

      await _buscar(tester, 'zzzz');
      expect(find.text('Nenhuma conexão com esse termo.'), findsOneWidget);
      expect(find.text('Você ainda não tem conexões.'), findsNothing);
    });

    testWidgets('sem conexoes, a lista vazia diz o que falta', (tester) async {
      final servidor = _Servidor(_comConexoes(mais: <String, http.Response Function(http.Request)>{
        'GET /v1/connections': (r) => _json(_paginaDeConexoes(<Map<String, dynamic>>[])),
      }));
      await _montarArea(tester, servidor, inicio: RotasDeMensagens.novaMensagem);

      expect(find.text('Você ainda não tem conexões.'), findsOneWidget);
      expect(find.byType(TextField), findsNothing);
    });

    testWidgets('le TODAS as paginas antes de buscar', (tester) async {
      final servidor = _Servidor(_comConexoes(mais: <String, http.Response Function(http.Request)>{
        'GET /v1/connections': (r) {
          final pagina = int.parse(r.url.queryParameters['page']!);
          return _json(_paginaDeConexoes(
            <Map<String, dynamic>>[
              _pessoa('pessoa-$pagina', 'Pessoa da página $pagina'),
            ],
            pagina: pagina,
            total: 3,
          ));
        },
      }));
      await _montarArea(tester, servidor, inicio: RotasDeMensagens.novaMensagem);

      expect(servidor.chamadasA('GET /v1/connections'), hasLength(3));
      await _buscar(tester, 'pagina 3');
      expect(find.text('Pessoa da página 3'), findsOneWidget);
    });

    testWidgets('o toque abre a conversa pelo apelido e troca a tela', (tester) async {
      final servidor = _Servidor(_comConexoes(mais: <String, http.Response Function(http.Request)>{
        'POST /v1/conversations': (r) => _json(_conversaDeConexao(), status: 201),
        'GET /v1/conversations/$_idDaConversa': (r) => _json(_conversaDeConexao()),
      }));
      await _montarArea(tester, servidor, inicio: RotasDeMensagens.novaMensagem);

      await tester.tap(find.bySemanticsLabel('Mandar mensagem para João Silva'));
      await tester.pumpAndSettle();

      final pedido = servidor.chamadasA('POST /v1/conversations').single;
      expect(jsonDecode(pedido.body), <String, dynamic>{'handle': 'joao-silva'});
      expect(find.byType(TelaDaConversa), findsOneWidget);
      expect(find.byType(TelaDeNovaMensagem), findsNothing);
      // A conversa de conexao nao tem pet no titulo nem botao de foto.
      expect(find.text('João Silva'), findsWidgets);
      expect(find.byIcon(Icons.photo_camera_outlined), findsNothing);
      expect(find.byIcon(Icons.add_a_photo_outlined), findsNothing);
    });

    testWidgets('a conexao SEM apelido nao abre nada', (tester) async {
      final servidor = _Servidor(_comConexoes());
      await _montarArea(tester, servidor, inicio: RotasDeMensagens.novaMensagem);

      await tester.tap(find.text('Pessoa Sem Apelido'));
      await tester.pumpAndSettle();

      expect(servidor.chamadasA('POST /v1/conversations'), isEmpty);
      expect(find.byType(TelaDeNovaMensagem), findsOneWidget);
    });

    testWidgets('404 deixa a pessoa na escolha com um aviso curto', (tester) async {
      final servidor = _Servidor(_comConexoes(mais: <String, http.Response Function(http.Request)>{
        'POST /v1/conversations': (r) => _problema('not-found', 404),
      }));
      await _montarArea(tester, servidor, inicio: RotasDeMensagens.novaMensagem);

      await tester.tap(find.bySemanticsLabel('Mandar mensagem para João Silva'));
      await tester.pumpAndSettle();

      expect(find.text('Não é possível conversar com este usuário agora.'), findsOneWidget);
      expect(find.byType(TelaDeNovaMensagem), findsOneWidget);
    });

    testWidgets('409 sem e-mail confirmado pede a confirmacao', (tester) async {
      final servidor = _Servidor(_comConexoes(mais: <String, http.Response Function(http.Request)>{
        'POST /v1/conversations': (r) => _problema('contact-channel-unverified', 409),
      }));
      await _montarArea(tester, servidor, inicio: RotasDeMensagens.novaMensagem);

      await tester.tap(find.bySemanticsLabel('Mandar mensagem para João Silva'));
      await tester.pumpAndSettle();

      expect(
        find.text(
          'Confirme seu e-mail antes de mandar mensagem. É a confirmação do '
          'e-mail que libera conversar com as suas conexões.',
        ),
        findsOneWidget,
      );
      expect(find.text('Confirmar meu e-mail'), findsOneWidget);
    });
  });

  group('a linha da conversa de conexao na lista', () {
    testWidgets('mostra a pessoa e nao fala de pet', (tester) async {
      final servidor = _Servidor(<String, http.Response Function(http.Request)>{
        'GET /v1/conversations': (r) => _json(<String, dynamic>{
              'items': <Object>[
                _conversaDeConexao(mensagens: <Map<String, dynamic>>[
                  <String, dynamic>{
                    'id': '0192f3a1-7b2c-7def-8a01-00000000aaaa',
                    'sender_role': 'finder',
                    'body': 'Oi, tudo bem?',
                    'redactions': <Object>[],
                    'photo_url': null,
                    'created_at': '2026-12-18T12:00:00.000Z',
                  },
                ]),
              ],
              'unread_count': 0,
              'total': 1,
              'next_cursor': null,
            }),
      });
      await _montarArea(tester, servidor);

      final linha = tester.getSemantics(find.byType(LinhaDaConversa));
      expect(linha.label, startsWith('Conversa com João Silva'));
      expect(linha.label, isNot(contains('sobre')));
      expect(find.textContaining('·'), findsNothing);
    });
  });

  group('o Mensagem do perfil', () {
    Future<_Servidor> montarPerfil(
      WidgetTester tester, {
      required String estado,
      bool souEu = false,
    }) async {
      final servidor = _Servidor(<String, http.Response Function(http.Request)>{
        'GET /v1/people/joao-silva': (r) => _json(<String, dynamic>{
              'handle': 'joao-silva',
              'public_ref': 'AbCdEfGhIjKlMnOpQrStUv',
              'display_name': 'João Silva',
              'pets_count': 1,
              'connections_count': 3,
              'connection_state': estado,
              'contact_channel_verified': true,
              'is_self': souEu,
              'connection_ref': estado == 'connected' ? 'r1' : null,
            }),
        'POST /v1/conversations': (r) => _json(_conversaDeConexao()),
      });
      final api = _api(servidor);
      final roteador = GoRouter(
        initialLocation: '/pessoa/joao-silva',
        routes: <RouteBase>[
          GoRoute(
            path: '/pessoa/:apelido',
            builder: (context, estado) => TelaDePerfilDePessoa(
              apelido: 'joao-silva',
              pessoas: PessoasApi(api),
              conexoes: ConexoesApi(api),
              seguranca: SegurancaApi(api),
              conversas: ConversasApi(api),
              podeAgirNaComunidade: true,
            ),
          ),
          GoRoute(
            path: RotasDeMensagens.conversa,
            builder: (context, estado) => Text(
              'CONVERSA ${estado.pathParameters[RotasDeMensagens.parametroDaConversa]}',
            ),
          ),
        ],
      );
      addTearDown(roteador.dispose);
      await tester.pumpWidget(
        MaterialApp.router(theme: BichuTheme.claro, routerConfig: roteador),
      );
      await tester.pumpAndSettle();
      return servidor;
    }

    testWidgets('conexao aceita tem Mensagem, e ele abre a conversa', (tester) async {
      final servidor = await montarPerfil(tester, estado: 'connected');

      expect(find.text('Mensagem'), findsOneWidget);
      await tester.tap(find.text('Mensagem'));
      await tester.pumpAndSettle();

      final pedido = servidor.chamadasA('POST /v1/conversations').single;
      expect(jsonDecode(pedido.body), <String, dynamic>{'handle': 'joao-silva'});
      expect(find.text('CONVERSA $_idDaConversa'), findsOneWidget);
    });

    testWidgets('sem conexao aceita nao ha Mensagem', (tester) async {
      for (final estado in <String>['none', 'pending_sent', 'pending_received']) {
        await montarPerfil(tester, estado: estado);
        expect(find.text('Mensagem'), findsNothing, reason: estado);
      }
    });

    testWidgets('o proprio perfil nao tem Mensagem', (tester) async {
      await montarPerfil(tester, estado: 'connected', souEu: true);
      expect(find.text('Mensagem'), findsNothing);
      // Contrapeso: a tela desenhou o perfil.
      expect(find.text('João Silva'), findsOneWidget);
    });
  });
}
