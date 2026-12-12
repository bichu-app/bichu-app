// A AGENDA PINTA A LISTA ANTES DE BUSCAR AS DISTANCIAS (12/12/2026).
//
// Para a conta com regiao cadastrada, a carga da agenda fazia
// `GET /v1/network/events` e, ANTES de pintar, ate tres rodadas de
// `GET /v1/network/events/nearby` para guardar a distancia de cada evento. O
// cartao nao desenha distancia desde 19/10/2026 (*"so a foto e o titulo"*): ela
// so viaja para a pagina do evento no toque. A pessoa esperava a rede por um
// numero que a lista nem mostra.
//
// Agora a lista entra assim que a primeira resposta chega, e as distancias sao
// preenchidas quando chegarem.
//
// ===========================================================================
// O QUE ESTE ARQUIVO MEDE, E POR ONDE ELE ENXERGA A DISTANCIA
// ===========================================================================
//
// A distancia nao esta no cartao, entao nao ha o que ler na agenda. Ela e lida
// onde a pessoa a ve: na pagina do evento, na linha
// `A cerca de N km da sua região`, depois de tocar no cartao.
//
// ===========================================================================
// COMO VER CADA ISCA REPROVANDO (em `lib/telas/rede/agenda_da_rede.dart`)
// ===========================================================================
//
// | o que desligar | reprova |
// |---|---|
// | em `_carregar`, no ramo de `rede.listar` da agenda do que vem, devolver o `await _garantirMedidas(...)` antes de montar `itens` | `ISCA: a lista pinta com a pergunta de distancias AINDA PENDENTE` e `Carregar mais soma os cartoes sem esperar a medicao` |
// | em `_garantirMedidas`, apagar o `if (epoca != _epocaDasMedidas) return;` que vem logo depois do `await rede.listarPorPerto` | `ISCA: resposta de distancias de uma pergunta antiga nao entra na lista nova` |
// | em `_medirDepoisDePintar`, apagar `geracao != _geracao` do primeiro `if` | `ISCA: distancia de uma carga antiga nao e aplicada a lista de outra geracao` |

import 'dart:async';

import 'package:bichu/telas/rede/cartao_do_encontro.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'fixtures_da_rede.dart';

const String _lista = 'GET /v1/network/events';
const String _perto = 'GET /v1/network/events/nearby';
const String _titulo = 'Passeio matinal na Benedito Calixto';

/// A rede deste arquivo: como `RedeDeTeste`, mas a resposta pode ser um FUTURO.
///
/// E o futuro que deixa uma pergunta PENDENTE enquanto a tela anda, que e o
/// estado que estes casos medem. `RedeDeTeste` responde na hora e nao tem como
/// representa-lo.
class _RedeComEspera {
  _RedeComEspera(this.respostas);

  final Map<String, FutureOr<http.Response> Function(http.Request)> respostas;
  final List<http.Request> chamadas = <http.Request>[];

  List<http.Request> chamadasA(String metodoECaminho) => chamadas
      .where((r) => '${r.method} ${r.url.path}' == metodoECaminho)
      .toList();

  Future<http.Response> call(http.Request req) async {
    final chave = '${req.method} ${req.url.path}';
    if (chave.contains('/network/')) chamadas.add(req);
    final resposta = respostas[chave];
    if (resposta == null) return problema('not-found', 404);
    return resposta(req);
  }
}

Future<void> _abrirAAgenda(WidgetTester tester, _RedeComEspera rede) async {
  // Tela alta: a pagina do evento fica montada inteira, e a AUSENCIA da linha
  // de distancia nao passa por a linha estar fora da janela de rolagem.
  tester.view.devicePixelRatio = 1;
  tester.view.physicalSize = const Size(400, 4000);
  addTearDown(tester.view.reset);

  await abrirOApp(
    tester,
    rede: rede.call,
    deposito: depositoLogado(regiaoDeReferencia: regiaoDeTeste),
  );
  await tester.tap(find.widgetWithText(NavigationDestination, 'Rede'));
  await tester.pumpAndSettle();
}

http.Response _distancias(Map<String, int> metrosPorSlug) => json200(
      paginaPorPerto(<Map<String, dynamic>>[
        for (final e in metrosPorSlug.entries)
          porPerto(encontroPublico(slug: e.key), e.value),
      ]),
    );

/// As rotas da pagina do evento, para o toque no cartao ter onde chegar.
Map<String, FutureOr<http.Response> Function(http.Request)> _paginaDoEvento([
  String slug = slugPublico,
  String titulo = _titulo,
]) =>
    <String, FutureOr<http.Response> Function(http.Request)>{
      'GET /v1/network/events/$slug': (_) =>
          json200(encontroPublico(slug: slug, title: titulo)),
      'GET /v1/network/events/$slug/location': (_) => json200(localizacao()),
    };

void main() {
  testWidgets('ISCA: a lista pinta com a pergunta de distancias AINDA PENDENTE',
      (tester) async {
    final presa = Completer<http.Response>();
    final rede = _RedeComEspera(
      <String, FutureOr<http.Response> Function(http.Request)>{
        _lista: (_) => json200(pagina(<Map<String, dynamic>>[encontroPublico()])),
        _perto: (_) => presa.future,
        ..._paginaDoEvento(),
      },
    );
    await _abrirAAgenda(tester, rede);

    // O CONTROLE: a pergunta saiu e esta sem resposta.
    expect(
      rede.chamadasA(_perto),
      hasLength(1),
      reason: 'REPROVA (controle): a pergunta de distancias nao saiu, e o caso '
          'perdeu o que ele existe para medir.',
    );
    expect(presa.isCompleted, isFalse);

    // A MEDIDA.
    expect(
      find.byType(CartaoDoEncontro),
      findsOneWidget,
      reason: 'REPROVA: com `/nearby` sem resposta a agenda nao pintou a lista. '
          'A carga voltou a esperar a distancia, que o cartao nem desenha.',
    );
    expect(find.text('Mostrando 1 a 1 de 1'), findsOneWidget);
    expect(find.bySemanticsLabel('Carregando eventos'), findsNothing);

    // E A DISTANCIA CHEGA DEPOIS, e vale no toque.
    presa.complete(_distancias(<String, int>{slugPublico: 2600}));
    await tester.pumpAndSettle();
    await abrirCartao(tester, _titulo);
    expect(
      find.text('A cerca de 3 km da sua região'),
      findsOneWidget,
      reason: 'REPROVA: a distancia chegou depois da lista e nao foi aplicada '
          'a ela -- a pagina do evento abriu sem a linha.',
    );
  });

  testWidgets(
      'ISCA: resposta de distancias de uma pergunta antiga nao entra na lista '
      'nova', (tester) async {
    final presas = <Completer<http.Response>>[
      Completer<http.Response>(),
      Completer<http.Response>(),
    ];
    var perguntas = 0;
    final rede = _RedeComEspera(
      <String, FutureOr<http.Response> Function(http.Request)>{
        // O mesmo evento nas duas perguntas: e o que torna a distancia velha
        // APLICAVEL por engano -- o slug bate.
        _lista: (_) => json200(pagina(<Map<String, dynamic>>[encontroPublico()])),
        _perto: (_) => presas[perguntas++].future,
        ..._paginaDoEvento(),
      },
    );
    await _abrirAAgenda(tester, rede);
    expect(rede.chamadasA(_perto), hasLength(1));

    // OUTRA PERGUNTA, com a medicao da primeira ainda no ar. `Valor` entra na
    // assinatura das distancias: o deposito e zerado.
    await aplicarNaFolha(tester, <String>['Gratuito']);
    expect(rede.chamadasA(_lista).last.url.queryParameters['admission'], 'free');
    expect(find.byType(CartaoDoEncontro), findsOneWidget);
    expect(
      rede.chamadasA(_perto),
      hasLength(2),
      reason: 'REPROVA (controle): a medicao da pergunta nova nao saiu. Ela '
          'nao pode ficar na fila atras da resposta de uma pergunta que ja nao '
          'interessa.',
    );

    // A resposta VELHA chega (9,9 km), e a nova falha: se a velha tiver
    // escrito no deposito, e ela que sobra para a lista nova.
    presas[0].complete(_distancias(<String, int>{slugPublico: 9900}));
    await tester.pumpAndSettle();
    presas[1].complete(problema('internal-error', 500));
    await tester.pumpAndSettle();

    await abrirCartao(tester, _titulo);
    expect(
      find.text('Praça Benedito Calixto'),
      findsWidgets,
      reason: 'REPROVA (controle): a pagina do evento nao abriu, e a ausencia '
          'abaixo passaria no vazio.',
    );
    expect(
      find.textContaining('da sua região', skipOffstage: false),
      findsNothing,
      reason: 'REPROVA: a distancia medida para a pergunta ANTIGA foi parar na '
          'lista da pergunta nova.',
    );
  });

  testWidgets(
      'ISCA: distancia de uma carga antiga nao e aplicada a lista de outra '
      'geracao', (tester) async {
    final presa = Completer<http.Response>();
    final rede = _RedeComEspera(
      <String, FutureOr<http.Response> Function(http.Request)>{
        _lista: (req) {
          if (req.url.queryParameters['when'] == 'past') {
            // **`upcoming` de proposito, numa lista de encerrados.** A pagina
            // do evento esconde a distancia de evento encerrado, e com o
            // status coerente a ausencia abaixo passaria por ESSE motivo, e
            // nao pelo contador de geracao que este caso mede.
            return json200(
              pagina(
                <Map<String, dynamic>>[encontroPublico()],
                ordemEfetiva: 'recentes',
                quandoEfetivo: 'past',
              ),
            );
          }
          return json200(pagina(<Map<String, dynamic>>[encontroPublico()]));
        },
        _perto: (_) => presa.future,
        ..._paginaDoEvento(),
      },
    );
    await _abrirAAgenda(tester, rede);
    expect(rede.chamadasA(_perto), hasLength(1));

    // CARGA NOVA que NAO mede (encerrados), com a medicao da antiga no ar. O
    // deposito nao e zerado aqui -- quem segura e so o contador de geracao.
    await aplicarNaFolha(tester, <String>['Encerrados']);
    expect(rede.chamadasA(_lista).last.url.queryParameters['when'], 'past');
    expect(find.byType(CartaoDoEncontro), findsOneWidget);
    expect(rede.chamadasA(_perto), hasLength(1));

    presa.complete(_distancias(<String, int>{slugPublico: 9900}));
    await tester.pumpAndSettle();

    await abrirCartao(tester, _titulo);
    expect(find.text('Praça Benedito Calixto'), findsWidgets);
    expect(
      find.textContaining('da sua região', skipOffstage: false),
      findsNothing,
      reason: 'REPROVA: a distancia que chegou da carga ANTIGA foi aplicada a '
          'lista que a carga nova pintou.',
    );
  });

  testWidgets('Carregar mais soma os cartoes sem esperar a medicao',
      (tester) async {
    List<Map<String, dynamic>> encontros(int de, int ate) =>
        <Map<String, dynamic>>[
          for (var i = de; i <= ate; i++)
            encontroPublico(slug: 'encontro-$i', title: 'Encontro $i'),
        ];
    final segundaPresa = Completer<http.Response>();
    final rede = _RedeComEspera(
      <String, FutureOr<http.Response> Function(http.Request)>{
        _lista: (req) {
          if (req.url.queryParameters['page'] == '2') {
            return json200(<String, dynamic>{
              ...pagina(encontros(21, 25), total: 25),
              'page': 2,
            });
          }
          return json200(pagina(encontros(1, 20), total: 25));
        },
        _perto: (req) {
          if (req.url.queryParameters['page'] == '2') return segundaPresa.future;
          return json200(<String, dynamic>{
            ...paginaPorPerto(<Map<String, dynamic>>[
              for (final e in encontros(1, 20)) porPerto(e, 1500),
            ]),
            'total': 25,
          });
        },
        ..._paginaDoEvento('encontro-21', 'Encontro 21'),
      },
    );
    await _abrirAAgenda(tester, rede);
    expect(find.text('Mostrando 1 a 20 de 25'), findsOneWidget);

    await tester.ensureVisible(find.text('Carregar mais eventos'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Carregar mais eventos'));
    await tester.pumpAndSettle();

    final perto = rede.chamadasA(_perto);
    expect(perto, hasLength(2));
    expect(perto.last.url.queryParameters['page'], '2');
    expect(segundaPresa.isCompleted, isFalse);
    expect(
      find.text('Mostrando 1 a 25 de 25'),
      findsOneWidget,
      reason: 'REPROVA: a pagina 2 da lista chegou e os cartoes esperaram a '
          'pagina 2 das distancias.',
    );
    expect(find.text('Carregar mais eventos'), findsNothing);

    segundaPresa.complete(
      json200(<String, dynamic>{
        ...paginaPorPerto(<Map<String, dynamic>>[
          for (final e in encontros(21, 25)) porPerto(e, 4200),
        ]),
        'page': 2,
        'total': 25,
      }),
    );
    await tester.pumpAndSettle();
    await abrirCartao(tester, 'Encontro 21');
    expect(find.text('A cerca de 4 km da sua região'), findsOneWidget);
  });
}
