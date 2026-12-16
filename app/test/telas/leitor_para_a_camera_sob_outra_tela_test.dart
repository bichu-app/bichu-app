// O LEITOR MANDA PARAR A CAMERA QUANDO OUTRA TELA O COBRE (12/12/2026).
//
// O leitor de QR abre a ficha do pet (ou o perfil do convite) POR CIMA de si
// mesmo, com `push`, e continua montado embaixo. Ate esta data a camera e a
// analise de codigo seguiam rodando ali, sem ninguem olhando: a unica coisa que
// existia era a guarda de `_aoLer`, que joga fora o que a camera le, e nao a
// camera.
//
// Agora a tela declara `ativo` ao pedir o visor a porta, e quem liga e desliga
// a camera e `VisorAoVivo` (`lib/dispositivo/leitor_de_qr.dart`).
//
// ===========================================================================
// O QUE ESTE ARQUIVO MEDE, E O QUE NAO MEDE
// ===========================================================================
//
// Mede a TELA: que ela pede o visor ativo ao abrir, inativo ao empilhar a
// outra rota, e ativo de novo ao voltar. O dublê (`LeitorDeQrDeTeste`) anota
// cada troca.
//
// NAO mede a camera. Que `ativo: false` vire `stop()` e medido, com camera de
// mentira, em `test/dispositivo/visor_ao_vivo_test.dart`; que `stop()` do
// plugin apague a camera do aparelho nao foi medido em lugar nenhum.
//
// ===========================================================================
// COMO VER A ISCA REPROVANDO (em `lib/telas/escanear/tela_leitor_de_qr.dart`)
// ===========================================================================
//
// | o que desligar | reprova |
// |---|---|
// | em `_corpo`, trocar `ativo: !_rotaSobreposta` por `ativo: true` | `ISCA: a ficha do pet por cima PARA a camera, e voltar a RETOMA` |
// | em `_abrirSobreposta`, apagar o `setState(() => _rotaSobreposta = false)` | o mesmo caso, na metade da volta |

import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/telas/escanear/tela_do_pet_da_tag.dart';
import 'package:bichu/telas/escanear/tela_leitor_de_qr.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

void main() {
  const String codigo = '7K2MQ1D4B8NV3XZ0';
  const String qrDaPlaquinha = 'https://bichu.app/t/$codigo';

  final List<String> pedidos = <String>[];

  Future<http.Response> rede(http.Request req) async {
    pedidos.add('${req.method} ${req.url.path}');
    if (req.url.path == '/v1/tags/$codigo' && req.method == 'GET') {
      return json200(<String, dynamic>{
        'viewer': 'anonymous',
        'pet': <String, dynamic>{
          'display_name': 'Thor',
          'species': 'dog',
          'size': 'M',
          'breed_label': 'Vira-lata (SRD)',
          'primary_color': 'preto e branco',
          'distinctive_marks': 'Coleira vermelha.',
          'care_notes': null,
          'photo_url': null,
        },
        'lost': <String, dynamic>{'is_lost': false, 'since': null},
        'already_notified': false,
      });
    }
    if (req.url.path == '/v1/pets' && req.method == 'GET') {
      return json200(<String, dynamic>{'items': <dynamic>[]});
    }
    if (req.url.path.endsWith('/reference-data')) {
      return json200(referenciaDeTeste());
    }
    return http.Response('', 404);
  }

  setUp(pedidos.clear);

  Future<LeitorDeQrDeTeste> abrirOLeitor(WidgetTester tester) async {
    final leitor = LeitorDeQrDeTeste();
    await abrirOApp(
      tester,
      rede: rede,
      camera: CameraDeTeste(EstadoDaPermissao.concedida),
      leitorDeQr: leitor,
    );
    await irAoLeitorDeQr(tester);
    return leitor;
  }

  testWidgets('aberto e sem nada por cima, o leitor pede a camera LIGADA',
      (tester) async {
    final leitor = await abrirOLeitor(tester);

    expect(find.byType(TelaLeitorDeQr), findsOneWidget);
    expect(
      leitor.pedidosDeAtivo,
      <bool>[true],
      reason: 'REPROVA: o leitor abriu, com permissao, e nao pediu a camera '
          'ligada (ou pediu e desistiu sem ninguem cobrir a tela).',
    );
  });

  testWidgets('ISCA: a ficha do pet por cima PARA a camera, e voltar a RETOMA',
      (tester) async {
    final leitor = await abrirOLeitor(tester);

    leitor.ler(qrDaPlaquinha);
    await tester.pumpAndSettle();

    expect(
      find.byType(TelaDoPetDaTag),
      findsOneWidget,
      reason: 'REPROVA: a ficha do pet nao abriu, e o caso nao chega ao que '
          'mede.',
    );
    expect(
      leitor.pedidosDeAtivo,
      <bool>[true, false],
      reason: 'REPROVA: a ficha do pet esta por cima do leitor e ele continua '
          'pedindo a camera ligada. E o defeito: camera e analise de codigo '
          'rodando embaixo de outra tela.',
    );
    expect(leitor.vezesQueMandouParar, 1);
    expect(leitor.vezesQueMandouRetomar, 0);

    await tester.tap(find.byTooltip('Voltar'));
    await tester.pumpAndSettle();

    expect(find.byType(TelaDoPetDaTag), findsNothing);
    expect(
      leitor.pedidosDeAtivo,
      <bool>[true, false, true],
      reason: 'REPROVA: o leitor voltou a ser a tela de cima e nao pediu a '
          'camera de volta. A pessoa ficaria diante de um visor parado.',
    );
    expect(leitor.vezesQueMandouParar, 1);
    expect(leitor.vezesQueMandouRetomar, 1);
  });

  testWidgets('a guarda continua: leitura com a ficha por cima nao vai a rede',
      (tester) async {
    // A ordem de parar e assincrona no aparelho, e um simbolo que ja estava a
    // caminho ainda pode chegar. Quem o descarta e a guarda de `_aoLer`, que
    // esta frente manteve.
    final leitor = await abrirOLeitor(tester);
    leitor.ler(qrDaPlaquinha);
    await tester.pumpAndSettle();
    expect(find.byType(TelaDoPetDaTag), findsOneWidget);

    final antes = pedidos.where((p) => p == 'GET /v1/tags/$codigo').length;
    leitor.ler(qrDaPlaquinha);
    await tester.pumpAndSettle();

    expect(
      pedidos.where((p) => p == 'GET /v1/tags/$codigo').length,
      antes,
      reason: 'REPROVA: uma leitura que chegou com a ficha por cima foi '
          'resolvida de novo. A guarda `_resolvendo || _rotaSobreposta` saiu '
          'de `_aoLer`.',
    );
    expect(find.byType(TelaDoPetDaTag), findsOneWidget);
  });

  testWidgets('depois de voltar, o leitor LE de novo', (tester) async {
    final leitor = await abrirOLeitor(tester);
    leitor.ler(qrDaPlaquinha);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Voltar'));
    await tester.pumpAndSettle();

    final antes = pedidos.where((p) => p == 'GET /v1/tags/$codigo').length;
    leitor.ler(qrDaPlaquinha);
    await tester.pumpAndSettle();

    expect(
      pedidos.where((p) => p == 'GET /v1/tags/$codigo').length,
      antes + 1,
      reason: 'REPROVA: a camera foi retomada e a leitura seguinte nao foi '
          'resolvida.',
    );
    expect(leitor.pedidosDeAtivo, <bool>[true, false, true, false]);
  });
}
