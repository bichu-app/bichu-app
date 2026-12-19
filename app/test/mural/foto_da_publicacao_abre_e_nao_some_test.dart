// A FOTO DA PUBLICACAO NO MURAL (Trello, MURAL | APP, 18/12/2026).
//
// Cliente, literal: *"A publicação aparece mas sem a foto - e mesmo se clica
// em cima, ela não abre pra mostrar a foto"*.
//
// Tres caminhos medidos aqui, cada um com o seu caso:
//
//   1. O TOQUE NA FOTO. O cartao do Mural nao tinha toque nenhum na foto: o
//      `VisualizadorDeImagem` que o evento, a vitrine e o perfil usam nunca foi
//      ligado aqui. Tocar nao abria nada.
//   2. A FOTO QUE DEMORA. A tela relia a linha do tempo 5 vezes, de 2 em 2 s,
//      enquanto a propria publicacao estava `processing`, e depois desistia
//      calada. Uma foto que ficasse pronta depois de ~10 s nunca subia ao
//      cartao sem a pessoa arrastar a lista, e o cartao mostrava so o texto.
//   3. A FOTO RECUSADA. O worker recusa foto abaixo do piso de 600 px (um
//      recorte muito ampliado chega la) e grava o motivo; a linha do tempo so
//      traz foto `ready`, e a tela tinha o motivo em `GET /me/publications` e
//      nao desenhava. A publicacao aparecia "sem a foto", sem explicacao.

import 'package:bichu/telas/mural/tela_do_mural.dart';
import 'package:bichu/widgets/imagem_da_rede.dart';
import 'package:bichu/widgets/visualizador_de_imagem.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';

const String _urlDaFoto = 'https://img.exemplo/people/card/bbbb.jpeg';
const String _ref = 'AaBbCcDdEeFfGgHhIiJjK2';
const String _motivo = 'A imagem precisa ter pelo menos 600 por 600 pixels.';

Map<String, dynamic> _naLinha({String? url}) => <String, dynamic>{
      'ref': _ref,
      'body': 'o Bidu no parque',
      'created_at': '2026-12-18T12:00:00.000Z',
      'image': url == null
          ? null
          : <String, dynamic>{'url': url, 'alt_text': null},
      'author': <String, dynamic>{
        'handle': 'marina-vet',
        'display_name': 'Marina',
        'photo_icon_url': null,
      },
      'mine': true,
    };

Map<String, dynamic> _minha({
  required String estado,
  String? url,
  String? motivo,
}) =>
    <String, dynamic>{
      'ref': _ref,
      'body': 'o Bidu no parque',
      'created_at': '2026-12-18T12:00:00.000Z',
      'image': <String, dynamic>{
        'upload_id': '01a15c10-9fe5-70a5-a87a-2e8a8b30bdab',
        'status': estado,
        'url': url,
        'rejection_reason': motivo,
        'alt_text': null,
      },
    };

Finder _aFoto() => find.byWidgetPredicate(
      (w) => w is ImagemDaRede && w.url == _urlDaFoto,
    );

/// A rede do Mural: a foto fica `processing` nas primeiras [rodadasProcessando]
/// leituras de `GET /me/publications` e depois vira [estadoFinal].
Future<http.Response> Function(http.Request) _rede({
  required int rodadasProcessando,
  String estadoFinal = 'ready',
}) {
  var rodada = 0;
  return (http.Request req) async {
    final caminho = req.url.path;
    // A linha do tempo e lida ANTES de `GET /me/publications` em cada rodada;
    // ela responde pela rodada que esta para acontecer, como o servidor real,
    // que responde as duas no mesmo instante.
    final pronta = rodada + 1 > rodadasProcessando;
    if (caminho == '/v1/timeline' && req.method == 'GET') {
      return json200(<String, dynamic>{
        'items': <Map<String, dynamic>>[
          _naLinha(url: pronta && estadoFinal == 'ready' ? _urlDaFoto : null),
        ],
        'next_cursor': null,
      });
    }
    if (caminho == '/v1/me/publications' && req.method == 'GET') {
      rodada += 1;
      final agora = rodada > rodadasProcessando;
      return json200(<String, dynamic>{
        'items': <Map<String, dynamic>>[
          if (!agora)
            _minha(estado: 'processing')
          else if (estadoFinal == 'ready')
            _minha(estado: 'ready', url: _urlDaFoto)
          else
            _minha(estado: 'rejected', motivo: _motivo),
        ],
        'next_cursor': null,
      });
    }
    return problema('not-found', 404);
  };
}

void main() {
  testWidgets('(1) tocar na foto da publicacao abre a foto ampliada',
      (tester) async {
    await abrirOApp(
      tester,
      deposito: depositoLogado(),
      rede: _rede(rodadasProcessando: 0),
    );
    await abrirAAba(tester, 'Mural');
    expect(_aFoto(), findsOneWidget);

    await tester.tap(_aFoto());
    await tester.pumpAndSettle();

    expect(
      find.byType(VisualizadorDeImagem),
      findsOneWidget,
      reason: 'REPROVA: tocar na foto da publicacao nao abriu nada.',
    );
    final visor = tester.widget<VisualizadorDeImagem>(
      find.byType(VisualizadorDeImagem),
    );
    expect(visor.urls, <String>[_urlDaFoto]);
  });

  testWidgets(
      '(2) a foto que fica pronta depois de 10 s ainda sobe ao cartao sozinha',
      (tester) async {
    // 7 leituras `processing`: com a releitura de 2 s, a foto fica pronta
    // perto de 14 s depois de abrir o Mural.
    await abrirOApp(
      tester,
      deposito: depositoLogado(),
      rede: _rede(rodadasProcessando: 7),
    );
    await abrirAAba(tester, 'Mural');
    expect(find.text('o Bidu no parque'), findsOneWidget);
    expect(_aFoto(), findsNothing);
    expect(
      find.text(CorpoDoMural.fotoEmPreparo),
      findsOneWidget,
      reason: 'REPROVA: a publicacao com foto em preparo aparece so com o '
          'texto, como se nao tivesse foto.',
    );

    for (var i = 0; i < 12; i++) {
      await tester.pump(const Duration(seconds: 2));
    }
    await tester.pumpAndSettle();

    expect(
      _aFoto(),
      findsOneWidget,
      reason: 'REPROVA: a foto ficou pronta e o cartao continuou sem ela. A '
          'tela desistiu de reler antes de a foto ficar pronta.',
    );
    expect(find.text(CorpoDoMural.fotoEmPreparo), findsNothing);
  });

  testWidgets('(3) a foto RECUSADA diz o motivo no cartao de quem publicou',
      (tester) async {
    await abrirOApp(
      tester,
      deposito: depositoLogado(),
      rede: _rede(rodadasProcessando: 0, estadoFinal: 'rejected'),
    );
    await abrirAAba(tester, 'Mural');
    expect(find.text('o Bidu no parque'), findsOneWidget);
    expect(_aFoto(), findsNothing);
    expect(
      find.textContaining(_motivo),
      findsOneWidget,
      reason: 'REPROVA: a foto foi recusada e o cartao mostra so o texto, '
          'sem dizer por que a foto nao esta la.',
    );
  });
}
