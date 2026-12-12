// A REGRA DE QUANDO A CAMERA DO LEITOR RODA (12/12/2026).
//
// O visor do leitor de QR criava um controlador de camera novo dentro do
// `build`, a cada reconstrucao, e ninguem o parava nem o descartava. A camera e
// a analise de codigo seguiam rodando embaixo da ficha do pet que o proprio
// leitor abria, e com o app em segundo plano.
//
// `VisorAoVivo` (`lib/dispositivo/leitor_de_qr.dart`) passou a ser o dono: cria
// a camera UMA vez, e a mantem ligada so enquanto a tela diz `ativo` E o app
// esta na frente. Este arquivo mede essa regra.
//
// ===========================================================================
// O QUE ESTE ARQUIVO NAO MEDE, E NAO FINGE MEDIR
// ===========================================================================
//
// **Camera nenhuma.** O plugin nao roda em teste de widget. A camera daqui e
// uma lista de ordens recebidas ([_CameraDeMentira]), e o que se prova e que
// `VisorAoVivo` da as ordens certas, na ordem certa. Que `start()`, `stop()` e
// `dispose()` do `mobile_scanner` facam no aparelho o que o nome diz e leitura
// do codigo do plugin na versao travada -- nao foi medido em aparelho.
//
// ===========================================================================
// COMO VER CADA ISCA REPROVANDO (em `lib/dispositivo/leitor_de_qr.dart`)
// ===========================================================================
//
// | o que desligar | reprova |
// |---|---|
// | em `didUpdateWidget`, apagar a chamada de `_acertar()` | `ISCA: ativo falso PARA a camera, e verdadeiro a retoma` |
// | em `initState`, apagar `WidgetsBinding.instance.addObserver(this)` | `ISCA: o app em segundo plano PARA a camera, e a volta a retoma` |
// | em `dispose`, apagar o `_naFila(...)` que desliga e descarta | `ISCA: sair da arvore para e DESCARTA a camera` |
// | em `_acertar`, ler `_deveRodar` FORA do `_naFila` (antes de entrar na fila) | `cobrir e descobrir durante a partida nao manda ordem a toa` |

import 'dart:async';

import 'package:bichu/dispositivo/leitor_de_qr.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

/// A camera que so anota o que mandaram.
class _CameraDeMentira implements CameraDoVisor {
  final List<String> ordens = <String>[];

  /// Quando presente, `ligar` so termina quando ela completar: e a camera que
  /// demora a partir.
  Completer<void>? partidaPresa;

  /// `ligar` lanca na proxima chamada, uma vez.
  bool lancarAoLigar = false;

  /// O `aoLer` da PRIMEIRA chamada de [imagem], e so o dela -- como o widget do
  /// plugin, que assina `onDetect` uma vez na montagem e ignora os seguintes.
  ValueChanged<LeituraDeQr>? _aoLerDaMontagem;

  @override
  Widget imagem({required ValueChanged<LeituraDeQr> aoLer}) {
    _aoLerDaMontagem ??= aoLer;
    return const SizedBox.expand();
  }

  void ler(String conteudo) => _aoLerDaMontagem!(LeituraDeQr(conteudo));

  @override
  Future<void> ligar() async {
    ordens.add('ligar');
    if (lancarAoLigar) {
      lancarAoLigar = false;
      throw StateError('a camera recusou a partida');
    }
    final presa = partidaPresa;
    if (presa != null) await presa.future;
  }

  @override
  Future<void> desligar() async => ordens.add('desligar');

  @override
  Future<void> descartar() async => ordens.add('descartar');
}

void main() {
  late _CameraDeMentira camera;
  late int criadas;

  setUp(() {
    camera = _CameraDeMentira();
    criadas = 0;
  });

  Future<void> montar(
    WidgetTester tester, {
    required bool ativo,
    ValueChanged<LeituraDeQr>? aoLer,
  }) async {
    await tester.pumpWidget(
      Directionality(
        textDirection: TextDirection.ltr,
        child: VisorAoVivo(
          aoLer: aoLer ?? (_) {},
          ativo: ativo,
          criarCamera: () {
            criadas += 1;
            return camera;
          },
        ),
      ),
    );
    await tester.pump();
  }

  Future<void> desmontar(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  }

  Future<void> cicloDeVida(WidgetTester tester, AppLifecycleState estado) async {
    tester.binding.handleAppLifecycleStateChanged(estado);
    await tester.pump();
  }

  /// Todo caso comeca e termina com o app na frente: o estado do ciclo de vida
  /// e do BINDING, e vaza de um caso para o seguinte.
  Future<void> naFrente(WidgetTester tester) async {
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    addTearDown(
      () => tester.binding
          .handleAppLifecycleStateChanged(AppLifecycleState.resumed),
    );
  }

  testWidgets('montado e ativo, liga a camera uma vez', (tester) async {
    await naFrente(tester);
    await montar(tester, ativo: true);
    expect(camera.ordens, <String>['ligar']);
  });

  testWidgets('a camera e criada UMA vez, por mais que o visor reconstrua',
      (tester) async {
    await naFrente(tester);
    await montar(tester, ativo: true);
    for (var i = 0; i < 5; i++) {
      await montar(tester, ativo: true);
    }
    expect(
      criadas,
      1,
      reason: 'REPROVA: a camera foi criada $criadas vezes em seis '
          'reconstrucoes. Era o defeito: um controlador novo a cada `build`, '
          'sem ninguem para descarta-lo.',
    );
    expect(
      camera.ordens,
      <String>['ligar'],
      reason: 'REPROVA: reconstruir o visor sem mudar nada mandou ordem a '
          'camera.',
    );
  });

  testWidgets('ISCA: ativo falso PARA a camera, e verdadeiro a retoma',
      (tester) async {
    await naFrente(tester);
    await montar(tester, ativo: true);

    await montar(tester, ativo: false);
    expect(
      camera.ordens,
      <String>['ligar', 'desligar'],
      reason: 'REPROVA: a tela disse que o visor foi coberto e a camera nao '
          'recebeu a ordem de parar.',
    );

    await montar(tester, ativo: true);
    expect(
      camera.ordens,
      <String>['ligar', 'desligar', 'ligar'],
      reason: 'REPROVA: o visor voltou a ser a tela de cima e a camera nao foi '
          'retomada.',
    );
    expect(criadas, 1);
  });

  testWidgets('montado ja coberto, a camera nem parte', (tester) async {
    await naFrente(tester);
    await montar(tester, ativo: false);
    expect(camera.ordens, isEmpty);

    await montar(tester, ativo: true);
    expect(camera.ordens, <String>['ligar']);
  });

  testWidgets('ISCA: o app em segundo plano PARA a camera, e a volta a retoma',
      (tester) async {
    await naFrente(tester);
    await montar(tester, ativo: true);

    await cicloDeVida(tester, AppLifecycleState.inactive);
    expect(
      camera.ordens,
      <String>['ligar', 'desligar'],
      reason: 'REPROVA: o app saiu da frente e a camera continuou ligada.',
    );

    // `hidden` e `paused` vem depois de `inactive`: nao ha segunda ordem.
    await cicloDeVida(tester, AppLifecycleState.hidden);
    await cicloDeVida(tester, AppLifecycleState.paused);
    expect(camera.ordens, <String>['ligar', 'desligar']);

    await cicloDeVida(tester, AppLifecycleState.hidden);
    await cicloDeVida(tester, AppLifecycleState.inactive);
    await cicloDeVida(tester, AppLifecycleState.resumed);
    expect(
      camera.ordens,
      <String>['ligar', 'desligar', 'ligar'],
      reason: 'REPROVA: o app voltou para a frente e a camera nao foi '
          'retomada.',
    );
  });

  testWidgets('o app volta para a frente com o visor COBERTO: a camera fica '
      'parada', (tester) async {
    await naFrente(tester);
    await montar(tester, ativo: true);
    await montar(tester, ativo: false);
    await cicloDeVida(tester, AppLifecycleState.inactive);
    await cicloDeVida(tester, AppLifecycleState.resumed);
    expect(
      camera.ordens,
      <String>['ligar', 'desligar'],
      reason: 'REPROVA: voltar do segundo plano ligou a camera embaixo da '
          'rota que cobre o leitor.',
    );

    await montar(tester, ativo: true);
    expect(camera.ordens, <String>['ligar', 'desligar', 'ligar']);
  });

  testWidgets('ISCA: sair da arvore para e DESCARTA a camera', (tester) async {
    await naFrente(tester);
    await montar(tester, ativo: true);
    await desmontar(tester);
    expect(
      camera.ordens,
      <String>['ligar', 'desligar', 'descartar'],
      reason: 'REPROVA: o visor saiu da tela e a camera nao foi parada e '
          'descartada, nessa ordem.',
    );

    // E o observador saiu junto: o ciclo de vida nao acorda camera descartada.
    await cicloDeVida(tester, AppLifecycleState.inactive);
    await cicloDeVida(tester, AppLifecycleState.resumed);
    expect(camera.ordens, <String>['ligar', 'desligar', 'descartar']);
  });

  testWidgets('cobrir durante a partida: a ordem de parar espera a camera '
      'ligar', (tester) async {
    await naFrente(tester);
    camera.partidaPresa = Completer<void>();
    await montar(tester, ativo: true);
    expect(camera.ordens, <String>['ligar']);

    // O plugin ignora `stop()` enquanto a partida anda, e a camera terminaria
    // ligada embaixo da outra rota. A ordem tem de esperar a vez.
    await montar(tester, ativo: false);
    expect(
      camera.ordens,
      <String>['ligar'],
      reason: 'REPROVA: a ordem de parar saiu com a partida em curso, que e '
          'quando o plugin a descarta.',
    );

    camera.partidaPresa!.complete();
    await tester.pump();
    expect(camera.ordens, <String>['ligar', 'desligar']);
  });

  testWidgets('cobrir e descobrir durante a partida nao manda ordem a toa',
      (tester) async {
    await naFrente(tester);
    camera.partidaPresa = Completer<void>();
    await montar(tester, ativo: true);
    await montar(tester, ativo: false);
    await montar(tester, ativo: true);

    camera.partidaPresa!.complete();
    await tester.pump();
    expect(
      camera.ordens,
      <String>['ligar'],
      reason: 'REPROVA: a camera foi parada e religada por um vai e volta que '
          'terminou antes de ela ligar.',
    );
  });

  testWidgets('sair durante a partida: para e descarta DEPOIS de ela ligar',
      (tester) async {
    await naFrente(tester);
    camera.partidaPresa = Completer<void>();
    await montar(tester, ativo: true);
    await desmontar(tester);
    expect(camera.ordens, <String>['ligar']);

    camera.partidaPresa!.complete();
    await tester.pump();
    expect(camera.ordens, <String>['ligar', 'desligar', 'descartar']);
  });

  testWidgets('a partida que LANCA e relatada, e a fila continua viva',
      (tester) async {
    await naFrente(tester);
    camera.lancarAoLigar = true;
    await montar(tester, ativo: true);
    expect(
      tester.takeException(),
      isStateError,
      reason: 'REPROVA: a falha da partida sumiu calada.',
    );

    await desmontar(tester);
    expect(
      camera.ordens,
      <String>['ligar', 'desligar', 'descartar'],
      reason: 'REPROVA: a falha de uma ordem matou a fila, e a camera nunca '
          'foi descartada.',
    );
  });

  testWidgets('a leitura chega ao `aoLer` MAIS RECENTE', (tester) async {
    await naFrente(tester);
    final primeiro = <String>[];
    final segundo = <String>[];
    await montar(tester, ativo: true, aoLer: (l) => primeiro.add(l.conteudo));
    await montar(tester, ativo: true, aoLer: (l) => segundo.add(l.conteudo));

    camera.ler('https://bichu.app/t/7K2MQ1D4B8NV3XZ0');
    expect(primeiro, isEmpty);
    expect(segundo, <String>['https://bichu.app/t/7K2MQ1D4B8NV3XZ0']);
  });
}
