// O LEITOR MANDA PARAR A CAMERA QUANDO OUTRA TELA O COBRE (12/12/2026).
//
// **A TELA DE CIMA TROCOU EM 16/12/2026, E A MEDIDA NAO.** Eram duas (a ficha
// do pet da plaquinha e o perfil do convite) e sobrou uma: o leitor de
// plaquinha saiu do app, e o que resta abre o perfil de quem emitiu o convite.
// O que este arquivo mede -- a tela pedir o visor ativo ao abrir, inativo ao
// empilhar, e ativo de novo ao voltar -- e exatamente o mesmo mecanismo, no
// mesmo `_abrirSobreposta`.
//
// O leitor de QR abre o perfil do convite POR CIMA de si mesmo, com `push`, e
// continua montado embaixo. Ate esta data a camera e a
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
// | em `_corpo`, trocar `ativo: !_rotaSobreposta` por `ativo: true` | `ISCA: o perfil do convite por cima PARA a camera, e voltar a RETOMA` |
// | em `_abrirSobreposta`, apagar o `setState(() => _rotaSobreposta = false)` | o mesmo caso, na metade da volta |

import 'dart:convert';

import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/telas/escanear/tela_leitor_de_qr.dart';
import 'package:bichu/telas/pessoa/tela_perfil_de_pessoa.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

void main() {
  /// Um token como `opaqueToken` o produz: 32 bytes em base64url.
  const String tokenDeConvite = 'AbC1dEf2GhI3jKl4MnO5pQr6StU7vWx8YzA9bCd0eF-';

  /// A chamada que a resolucao do convite faz, e que os casos CONTAM.
  const String resolucaoDoConvite =
      'POST /v1/connection-invites/resolution';

  final List<String> pedidos = <String>[];

  Map<String, dynamic> perfil() => <String, dynamic>{
    'handle': 'marina-vet',
    'public_ref': 'ABCDEFGHIJKLMNOPQRSTUV',
    'display_name': 'Marina',
    'pets_count': 2,
    'connections_count': 38,
    'connection_state': 'none',
    'is_self': false,
  };

  Future<http.Response> rede(http.Request req) async {
    pedidos.add('${req.method} ${req.url.path}');
    final caminho = req.url.path;
    if (req.method == 'POST' &&
        caminho.endsWith('/connection-invites/resolution')) {
      final corpo = jsonDecode(req.body) as Map<String, dynamic>;
      if (corpo['invite_token'] == tokenDeConvite) return json200(perfil());
      return http.Response('', 404);
    }
    // A TELA DE PERFIL RECARREGA POR APELIDO depois de o leitor empurrar a
    // rota.
    if (caminho.contains('/people/')) return json200(perfil());
    if (caminho == '/v1/pets' && req.method == 'GET') {
      return json200(<String, dynamic>{'items': <dynamic>[]});
    }
    if (caminho.endsWith('/reference-data')) {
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
      deposito: depositoLogado(),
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

  testWidgets(
      'ISCA: o perfil do convite por cima PARA a camera, e voltar a RETOMA',
      (tester) async {
    final leitor = await abrirOLeitor(tester);

    leitor.ler(tokenDeConvite);
    await tester.pumpAndSettle();

    expect(
      find.byType(TelaDePerfilDePessoa),
      findsOneWidget,
      reason: 'REPROVA: o perfil de quem emitiu o convite nao abriu, e o caso '
          'nao chega ao que mede.',
    );
    expect(
      leitor.pedidosDeAtivo,
      <bool>[true, false],
      reason: 'REPROVA: o perfil esta por cima do leitor e ele continua '
          'pedindo a camera ligada. E o defeito: camera e analise de codigo '
          'rodando embaixo de outra tela.',
    );
    expect(leitor.vezesQueMandouParar, 1);
    expect(leitor.vezesQueMandouRetomar, 0);

    await tester.tap(find.byTooltip('Voltar'));
    await tester.pumpAndSettle();

    expect(find.byType(TelaDePerfilDePessoa), findsNothing);
    expect(
      leitor.pedidosDeAtivo,
      <bool>[true, false, true],
      reason: 'REPROVA: o leitor voltou a ser a tela de cima e nao pediu a '
          'camera de volta. A pessoa ficaria diante de um visor parado.',
    );
    expect(leitor.vezesQueMandouParar, 1);
    expect(leitor.vezesQueMandouRetomar, 1);
  });

  testWidgets('a guarda continua: leitura com o perfil por cima nao vai a rede',
      (tester) async {
    // A ordem de parar e assincrona no aparelho, e um simbolo que ja estava a
    // caminho ainda pode chegar. Quem o descarta e a guarda de `_aoLer`, que
    // esta frente manteve.
    //
    // **E com o convite isto pesa mais que com a plaquinha**: o servidor tem
    // teto de 20 tentativas invalidas por hora, e uma rajada embaixo de outra
    // tela gastaria o teto de quem nem errou.
    final leitor = await abrirOLeitor(tester);
    leitor.ler(tokenDeConvite);
    await tester.pumpAndSettle();
    expect(find.byType(TelaDePerfilDePessoa), findsOneWidget);

    final antes = pedidos.where((p) => p == resolucaoDoConvite).length;
    leitor.ler(tokenDeConvite);
    await tester.pumpAndSettle();

    expect(
      pedidos.where((p) => p == resolucaoDoConvite).length,
      antes,
      reason: 'REPROVA: uma leitura que chegou com o perfil por cima foi '
          'resolvida de novo. A guarda `_resolvendo || _rotaSobreposta` saiu '
          'de `_aoLer`.',
    );
    expect(find.byType(TelaDePerfilDePessoa), findsOneWidget);
  });

  testWidgets('depois de voltar, o leitor LE de novo', (tester) async {
    final leitor = await abrirOLeitor(tester);
    leitor.ler(tokenDeConvite);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Voltar'));
    await tester.pumpAndSettle();

    final antes = pedidos.where((p) => p == resolucaoDoConvite).length;
    leitor.ler(tokenDeConvite);
    await tester.pumpAndSettle();

    expect(
      pedidos.where((p) => p == resolucaoDoConvite).length,
      antes + 1,
      reason: 'REPROVA: a camera foi retomada e a leitura seguinte nao foi '
          'resolvida.',
    );
    expect(leitor.pedidosDeAtivo, <bool>[true, false, true, false]);
  });
}
